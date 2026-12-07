# -*- coding: utf-8 -*-
"""从 core.py 导出常量到 data/*.json。

这是**一次性迁移工具**：导出后人工核对 diff，再把 core.py 改成加载式。
以后改数据直接改 JSON，不再跑这个脚本。

用法:
    python _export_data.py          # 导出到 data/
    python _export_data.py --check  # 只比对，不写文件
"""
import io
import json
import os
import sys

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8")
ROOT = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ROOT)

import core  # noqa: E402

OUT = os.path.join(ROOT, "data")
os.makedirs(OUT, exist_ok=True)
CHECK_ONLY = "--check" in sys.argv


def dump(name, obj, note=""):
    path = os.path.join(OUT, name + ".json")
    text = json.dumps(obj, ensure_ascii=False, indent=2, sort_keys=False)
    if CHECK_ONLY:
        old = open(path, encoding="utf-8").read() if os.path.exists(path) else ""
        same = old.strip() == text.strip()
        print(f"{'✔' if same else '✘'} {name}.json  "
              f"{'一致' if same else '有差异'}")
        return same
    with open(path, "w", encoding="utf-8") as f:
        f.write(text + "\n")
    keys = len(obj)
    size = os.path.getsize(path)
    print(f"  {name}.json  {keys} 项  {size} 字节  {note}")
    return True


def class_consts(cls):
    """取类里所有大写常量（跳过私有）。"""
    return {n: getattr(cls, n) for n in vars(cls)
            if n.isupper() and not n.startswith("_")}


def spell_key(enum_member) -> str:
    """枚举做 JSON 键时用 name（值可能变，name 稳定）。"""
    return getattr(enum_member, "name", str(enum_member))


def convert_spells(book: dict) -> dict:
    """SPELL_BOOK -> 纯 JSON 结构。

    枚举转名字字符串，加载时再映射回来。加 `_enums` 段声明哪些字段是枚举，
    让加载器不用猜（猜错就会静默变成 None）。
    """
    out = {}
    for spell_enum, spec in book.items():
        item = dict(spec)
        effects = []
        for eff in item.get("effects", []):
            e = dict(eff)
            if "type" in e:
                e["type"] = spell_key(e["type"])
            effects.append(e)
        if effects:
            item["effects"] = effects
        out[spell_key(spell_enum)] = item
    return out


def convert_items(templates: dict) -> dict:
    """ITEM_TEMPLATES -> JSON。tuple 变 list（加载时还原）。

    scrolls 里的 spell_enum 也是枚举。
    """
    out = {}
    for cat, items in templates.items():
        rows = []
        for it in items:
            row = dict(it)
            if "spell_enum" in row:
                row["spell_enum"] = spell_key(row["spell_enum"])
            rows.append(row)
        out[cat] = rows
    return out


def main():
    ok = True
    print("导出常量 ->", OUT)

    # ---- 数值与结构 ----
    ok &= dump("balance", class_consts(core.BalanceConstants), "数值平衡")
    ok &= dump("game", class_consts(core.GameConstants), "结构性常量")

    # ---- 物品 ----
    ok &= dump("items", convert_items(core.ITEM_TEMPLATES), "4 类物品模板")

    # ---- 法术 ----
    ok &= dump("spells", convert_spells(core.SPELL_BOOK), "法术书")

    # ---- 敌人（合并成一个文件，它们互相关联）----
    enemies = {
        "common": list(core.COMMON_ENEMIES),
        "elite": list(core.ELITE_ENEMIES),
        "rare": list(core.RARE_ENEMIES),
        "undead": list(core.UNDEAD_ENEMIES),
        "families": dict(core.ENEMY_FAMILIES),
        "element": dict(core.ENEMY_ELEMENT),
        "traits": dict(core.ENEMY_TRAITS),
        "resists": dict(core.ENEMY_RESISTS),
        "element_status": dict(core.ELEMENT_STATUS),
    }
    ok &= dump("enemies", enemies, "敌人池/家族/特性/抗性")

    # ---- 文案 ----
    texts = {
        "tavern_messages": list(core.TAVERN_MESSAGES),
        "sign_stories": list(core.SIGN_STORIES),
        "sign_warnings": list(core.SIGN_WARNINGS),
        "contracts": dict(core.CONTRACTS),
        "set_names": dict(core.SET_NAMES),
        "set_bonuses": dict(core.SET_BONUSES),
        "special_labels": dict(core.SPECIAL_LABELS),
        "job_names": dict(core.JOB_NAMES),
        "element_names": dict(core.ELEMENT_NAMES),
        "element_styles": dict(core.ELEMENT_STYLES),
    }
    ok &= dump("texts", texts, "文案与显示名")

    # ---- 委托 ----
    ok &= dump("bounties", {"templates": list(core.BOUNTY_TEMPLATES),
                            "slots": core.BOUNTY_SLOTS}, "委托模板")

    print("\n完成" if ok else "\n有差异")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
