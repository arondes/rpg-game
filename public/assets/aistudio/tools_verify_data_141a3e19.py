# -*- coding: utf-8 -*-
"""一致性验证：JSON 加载版 vs 纯 Python 硬编码版，逐字段比对。

做法：同一进程里跑两次——一次从文件加载，一次强制 RPG_DATA_SOURCE=python，
把所有常量深度序列化后比对。这是「能不能删掉硬编码」的唯一判据。
"""
import io
import json
import os
import subprocess
import sys
import tempfile

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8")
ROOT = os.path.dirname(os.path.abspath(__file__))


def snapshot(env_extra):
    """在子进程里导入 core，导出全部常量快照。"""
    code = r'''
import io, json, sys
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8")
sys.path.insert(0, %r)
import core

def norm(o):
    """把枚举转成名字，tuple 转 list，方便跨进程比对。"""
    if hasattr(o, "name") and hasattr(o, "value"):
        return "ENUM:" + str(o.name)
    if isinstance(o, dict):
        return {str(k.name if hasattr(k, "name") else k): norm(v)
                for k, v in o.items()}
    if isinstance(o, (set, frozenset)):
        return {"__set__": sorted(norm(x) for x in o)}
    if isinstance(o, (list, tuple)):
        return [norm(x) for x in o]
    if isinstance(o, (str, int, float, bool)) or o is None:
        return o
    return repr(o)

snap = {
    "balance": {n: norm(getattr(core.BalanceConstants, n))
                for n in vars(core.BalanceConstants) if n.isupper()},
    "game": {n: norm(getattr(core.GameConstants, n))
             for n in vars(core.GameConstants) if n.isupper()},
    "items": norm(core.ITEM_TEMPLATES),
    "spells": norm(core.SPELL_BOOK),
    "enemies": {
        "common": norm(core.COMMON_ENEMIES), "elite": norm(core.ELITE_ENEMIES),
        "rare": norm(core.RARE_ENEMIES), "undead": norm(core.UNDEAD_ENEMIES),
        "families": norm(core.ENEMY_FAMILIES), "element": norm(core.ENEMY_ELEMENT),
        "traits": norm(core.ENEMY_TRAITS), "resists": norm(core.ENEMY_RESISTS),
        "element_status": norm(core.ELEMENT_STATUS),
    },
    "texts": {
        "tavern_messages": norm(core.TAVERN_MESSAGES),
        "sign_stories": norm(core.SIGN_STORIES),
        "sign_warnings": norm(core.SIGN_WARNINGS),
        "contracts": norm(core.CONTRACTS),
        "set_names": norm(core.SET_NAMES),
        "set_bonuses": norm(core.SET_BONUSES),
        "special_labels": norm(core.SPECIAL_LABELS),
        "job_names": norm(core.JOB_NAMES),
        "element_names": norm(core.ELEMENT_NAMES),
        "element_styles": norm(core.ELEMENT_STYLES),
    },
    "bounties": {"templates": norm(core.BOUNTY_TEMPLATES),
                 "slots": core.BOUNTY_SLOTS},
}
print(json.dumps(snap, ensure_ascii=False, sort_keys=True))
''' % ROOT

    env = dict(os.environ)
    env.update(env_extra)
    env["PYTHONIOENCODING"] = "utf-8"
    r = subprocess.run([sys.executable, "-c", code], cwd=ROOT, env=env,
                       capture_output=True, text=True, encoding="utf-8")
    if r.returncode != 0:
        print("子进程失败:", r.stderr[-800:])
        return None
    return json.loads(r.stdout.strip().split("\n")[-1])


def diff(a, b, path=""):
    """递归找差异。返回 [(路径, A 值, B 值)]。"""
    out = []
    if type(a) is not type(b):
        return [(path, a, b)]
    if isinstance(a, dict) and set(a) == {"__set__"} and a == b:
        return []          # 集合相等
    if isinstance(a, dict):
        for k in set(a) | set(b):
            if k not in a:
                out.append((path + "/" + str(k), "<缺失>", b[k]))
            elif k not in b:
                out.append((path + "/" + str(k), a[k], "<缺失>"))
            else:
                out += diff(a[k], b[k], path + "/" + str(k))
    elif isinstance(a, list):
        if len(a) != len(b):
            out.append((path + "/len", len(a), len(b)))
        for i in range(min(len(a), len(b))):
            out += diff(a[i], b[i], "%s[%d]" % (path, i))
    elif a != b:
        out.append((path, a, b))
    return out


print("=" * 60)
print("比对：JSON 加载版  vs  纯 Python 硬编码版")
print("=" * 60)

snap_file = snapshot({"RPG_DATA_SOURCE": "file"})
snap_py = snapshot({"RPG_DATA_SOURCE": "python"})

if snap_file is None or snap_py is None:
    sys.exit(1)

total = 0
bad = 0
for section in snap_py:
    d = diff(snap_py[section], snap_file.get(section), section)
    total += 1
    if d:
        bad += 1
        print("\n✘ %s: %d 处差异" % (section, len(d)))
        for path, x, y in d[:6]:
            print("    %s\n      python: %r\n      json  : %r" % (path, x, y))
    else:
        print("✔ %s 完全一致" % section)

print("\n" + "=" * 60)
if bad:
    print("结论：%d/%d 个区块有差异 —— 不能删硬编码" % (bad, total))
    sys.exit(1)
print("结论：全部 %d 个区块一致 —— JSON 与硬编码等价" % total)
