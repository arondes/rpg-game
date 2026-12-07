# -*- coding: utf-8 -*-
"""常量数据加载器（v29）。

设计原则：
  1. **加载失败必须响亮**，不能静默用空值——一个拼写错误变成默认 0，
     玩家只会看到「伤害永远是 0」，排查成本极高。
  2. **保留 Python 侧的访问方式**：加载后赋值给 `BalanceConstants.X` /
     `GameConstants.X` 等类属性，五千行调用点一行不改。
  3. **可回退**：`RPG_DATA_SOURCE=python` 时完全走硬编码，用于出问题时的
     应急开关与一致性测试的对照。
  4. **零第三方依赖**：只用 json / os / sys。

目录约定：
    data/balance.json     数值平衡（策划可改）
    data/game.json        结构性常量
    data/items.json       物品模板
    data/spells.json      法术书（枚举用名字字符串）
    data/enemies.json     敌人池 / 家族 / 特性 / 抗性
    data/texts.json       文案（酒馆 / 告示牌 / 契约 / 套装）
"""
from __future__ import annotations

import json
import os

# data 目录与本文件同级
_HERE = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(_HERE, "data")


class DataError(Exception):
    """数据文件损坏或字段缺失。故意用独立异常类型，便于启动时区分。"""


def data_dir() -> str:
    """数据目录。可用 RPG_DATA_DIR 环境变量覆盖（便于测试）。"""
    return os.environ.get("RPG_DATA_DIR") or DATA_DIR


def use_files() -> bool:
    """是否从文件加载常量。

    RPG_DATA_SOURCE=python  -> 走硬编码（应急回退 / 一致性测试）
    其它任何值（含未设置）  -> 走 data/*.json
    """
    return os.environ.get("RPG_DATA_SOURCE", "file").lower() != "python"


def load(name: str) -> dict:
    """读 data/<name>.json。任何问题都抛 DataError，绝不给空 dict。"""
    path = os.path.join(data_dir(), name + ".json")
    if not os.path.exists(path):
        raise DataError(f"缺少数据文件: {path}")
    try:
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
    except json.JSONDecodeError as e:
        raise DataError(f"{path} 不是合法 JSON: 第 {e.lineno} 行 {e.msg}") from e
    except OSError as e:
        raise DataError(f"读取 {path} 失败: {e}") from e
    if not isinstance(data, dict):
        raise DataError(f"{path} 顶层必须是对象，实际是 {type(data).__name__}")
    return data


def apply_to_class(cls, data: dict, *, required=()) -> list:
    """把 dict 的键值赋给类的同名属性。

    返回「文件里有、但类里没有」的键（通常是拼写错误，调用方应报警）。
    缺失 required 里的键直接抛异常——宁可启动失败，也不能带着半个配置跑。
    """
    missing = [k for k in required if k not in data]
    if missing:
        raise DataError(f"{cls.__name__} 缺少必需字段: {missing}")
    unknown = []
    known = {n for n in vars(cls) if n.isupper()}
    for key, value in data.items():
        if key in known:
            setattr(cls, key, value)
        else:
            unknown.append(key)
    return unknown


def as_tuple(value, size: int, field: str):
    """把 JSON 的 list 还原成 tuple。

    为什么需要：`random.randint(*x)` 对 list 也能工作，但
    `x == (1, 3)` 这类比较、以及将来可能的 hash/作为 dict 键，都要求 tuple。
    统一在加载层转掉，避免下游每处都写 t = tuple(...)。
    """
    if isinstance(value, list):
        if len(value) != size:
            raise DataError(f"{field} 需要 {size} 个元素，实际 {len(value)}: {value}")
        return tuple(value)
    if isinstance(value, tuple):
        return value
    raise DataError(f"{field} 应为数组，实际是 {type(value).__name__}: {value!r}")


def require_keys(data: dict, keys, where: str) -> None:
    """断言 dict 含全部键，缺失时一次性报全，别一个个试。"""
    missing = [k for k in keys if k not in data]
    if missing:
        raise DataError(f"{where} 缺少字段 {missing}（已提供: {sorted(data)[:8]}）")
