"""
文本 RPG · 混合版 (v17)
=======================
底本：hunyuan_rpg_v4.py（v16 战斗深化版，工程最干净的一份）。
吸收：doubao_rpg_v5.py 的玩法系统 + deepseek_rpg_v4.py 的内容量。

【为什么以 hunyuan 为底本】
  1. 状态模型是唯一「正交」的：kind 只表示类型（buff/debuff/dot/stun），
     属性走独立字段 stat，扩展一个新属性不用新增枚举值；
  2. 存档层最硬：原子写（临时文件 + flush + fsync + os.replace），
     migrate_save 显式迁移，三份里唯一断电安全；
  3. 量最薄：同样的功能面用 161 个函数做到，doubao 要 209 个。

【从 doubao_v5 吸收（玩法密度）】
  - 敌人意图预告：每回合先亮牌（蓄力/重击/施法/自愈），玩家再决定硬吃/格挡/抢输出；
  - 破绽槽：连续命中累计，满槽眩晕 1 回合 + 易伤 +35%；
  - 精英二阶段：半血进入狂暴形态，攻击 +25% 并解锁重击；
  - 元素反应：火打冻结=融化，火引爆毒，雷打冻结=感电，冰打感电=冻结，圣光克亡灵；
  - 元素抗性表：熔岩巨兽怕冰、冰霜女王怕火、石巨人怕物理……
  - 随机事件 10 种（祭坛/商人/受伤冒险者/诅咒宝箱/赌徒/迷雾/陷阱/篝火/古井/符文石板）；
  - 天赋三系（战斗/生存/专精），每级 1 点；
  - 套装 3 套（霜铁/血纹/秘银），2 件激活，词条参与结算；
  - 契约：神龛可选高风险高回报的永久契约，只能持有一个；
  - 精英战奖励三选一（卷轴 / 词条装备 / 金币+药水）；
  - 格挡动作 g（本回合 DEF +50%）；
  - 死亡不再清零：旅店苏醒，损失 30% 金币与一件装备，保留等级与法术。

【从 deepseek_v4 吸收（内容量）】
  - 法术 24 -> 31（补圣光护盾 / 雷霆一击 / 生命虹吸 / 裂地击 / 雷击 / 毒雾 / 圣光裁决）；
  - 武器 21 -> 30、护甲 18 -> 27、药水 7 -> 8、卷轴 23 -> 30；
  - 商店改为按名字索引（45 项），杜绝合并内容后下标漂移。

【内容量总览】法术 31 / 武器 30 / 护甲 27 / 药水 8 / 卷轴 30 / 商店 45 项 /
  敌人特性 8 种 / 家族映射 38 条 / 元素抗性 9 条 / 套装 3 套 / 随机事件 10 种 /
  契约 3 种 / 天赋 3 系。

【修掉的既有缺陷】
  a. hunyuan 把闪避判定塞进 Combatant.take_damage 并直接打印 UI —— 本版
     Combatant.take_damage 纯化为「算防御、扣血、返回实际伤害」，闪避上移到
     PlayerCharacter.take_incoming / BattleSystem 的攻击流程。域模型零 UI。
  b. hunyuan 的 cast_spell 用 self.ATK 计算法术伤害，武器 ATK 与增益完全不生效
     （面板写着 20 打出来还是 20）。本版统一走 get_total_atk() × 法术加成。
  c. hunyuan 的 get_physical_damage 在空手时直接返回武器的 (1,2)，
     面板 ATK 再高也打不出伤害。本版以 total_atk 为中心、按武器区间宽度展宽。
  d. doubao 的难度是模块级可变全局 DIFFICULTY，Enemy 构造时反向读取，
     且没有写进存档（读档后难度静默回落）。本版改为构造参数注入 + 存档持久化。
  e. doubao 的 save_game 直接 open(w) 覆盖，中途被杀即毁档。本版沿用原子写。
  f. 三份共用的 cast_spell 都是 80+ 行、7 个 elif。本版抽出
     SpellEffectResolver 分发表，cast_spell 回到 30 行以内。
  g. 三份都有的 "1. 1. 灼烧" 重复编号：调用方负责编号，display_formatted 不再代劳。
  h. heal / restore_mp 在 HP/MP 超过上限时返回负数增量（"回蓝 +-953"）：
     增量基于 clamp 后的旧值计算，且只有 > 0 才打印。
  i. 存档文件名改为 rpg_save_hybrid.json，避免与旧三版互相覆盖；
     若旧文件名存在则作为兜底只读迁移。
  j. Windows GBK 终端中文乱码：启动时切控制台代码页到 65001 并把 stdio
     重配置为 UTF-8，非 Windows / 重定向环境自动跳过。
  k. doubao 的「按 h 看帮助会重新掷敌方意图」，玩家可以借此反复刷新牌面。
     本版意图每回合只掷一次，帮助与无效输入都在内层循环里复用同一条意图。
  l. 破绽易伤倒计时原先写在 execute_intent 末尾，眩晕/蓄力/自愈的提前
     return 会跳过它，导致易伤永久挂住。改为回合末统一倒计时。
  m. 定身同时被 process_effects 和 consume_stun 倒计时，duration>=2 的
     眩晕会被扣两次。本版 stun 只由 consume_stun 独占计数。

存档：SAVE_VERSION = 4，新增 talents / talent_points / contract / difficulty，
      全部带默认值，v1~v3 旧档可直接读取（migrate_save 补齐字段）。
【v18 玩法扩充（吸收上一轮评审建议）】
  1. 敌意累积：连续打胜会提高敌人等级与精英率；旅店/泉水/死亡清零。
     只在「打赢」时累积，且 ≤2 级玩家不吃加成 —— 否则会形成
     「打不过 → 敌意涨 → 更强 → 更打不过」的死亡螺旋（已实测复现）。
  2. 法术冷却：23 个法术带 cooldown 字段，强招从「蓝够就放」变成
     「什么时候放」。冷却在扣蓝之前判定，放不出来不扣 MP。
  3. 敌人元素攻击：13 种敌人带 fire/ice/lightning 元素，会给玩家挂
     灼烧/冻结/感电。元素反应从此是双向的，玩家有动力主动清自己的标记。
  4. 多目标战斗：精英战带 2 个随从，按 t 切换目标；
     横扫/冰锥/陨石改为群体（对随从按 AOE_FALLOFF 折减）。
  5. 分区地图 + 锁门：按对角线划 outer/mid/core 三带；
     核心区入口有上锁的门（精英掉钥匙）；核心区敌人 +1 级、精英率 ×1.6
     （仅对 >2 级玩家生效）。
  6. 死亡惩罚加重：优先掉「已装备」的武器/护甲（旧版只掉背包，通常为空）。

【v18 平衡实测（40~80 场/格，战士与法师各 3 个等级档）】
  普通战  胜率 100%，残血 78~100%   —— 无压力
  精英战  胜率 86~100%，残血 60~88% —— 有消耗
  精英+随从 胜率 64~100%，残血 44~82% —— 有真实风险
  敌人改为「线性 + 二次」成长（HP 8l+1.8l²，ATK 2.0l+0.25l²），
  因为纯线性追不上玩家的复合成长（属性+武器+天赋+套装+契约）。

【v18 试玩中发现并修掉的 bug】
  a. 逃跑/被逼退后敌人格不清空 —— 玩家会卡在原地无限重撞同一只怪。
  b. r 重访空格可重复触发随机事件 —— 实测 50 次刷出 6 次。
  c. 反复走同一格空地可无限刷事件 —— 实测 400 步 68 次，等级刷到 119。
     改为「每格只掷一次」，存进 event_tiles 并写入存档。
  d. 格挡用「DEF +50%」实现，实际只减伤 10%（防御公式边际递减）。
     改为直接减伤 50%。
  e. 敌意累积把「打输」也算作连续作战，造成死亡螺旋。
  f. 精英随从不削弱时「精英+2随从」胜率 0% —— 随从是行动经济放大器，
     必须削弱到「一发群攻能清掉」（HP×0.5 / ATK×0.45）。
  g. 横扫 1.1 倍率对群体等于单体，战士中后期无法处理随从，提到 1.8。
  h. 逃跑/被逼退后敌人格不清空 -> 玩家卡在原地无限重撞（原 v18 引入）。
  i. 格挡用 DEF+50% 实现，实测只减伤 10% -> 改为直接减伤 50%。
  j. 法术全冷却时按 s 只能一路取消，被计入「空转」，连续 3 次判负。
     改为提前拦下并退回行动选择；主动取消施法/用物品也不再计入空转。
  k. 战斗内物品列表混了卷轴，选到学不会的卷轴等于白操作。
     提示语改为「使用哪个物品」，且失败操作退回行动而非计为空转。

【v19 换装预览】
  EquipPreview 用 deepcopy 造一个影子玩家，在上面执行换装后取属性快照，
  与当前快照逐项对比。展示内容：
    - 武器/护甲槽位替换说明（旧装备退回背包）
    - 10 项属性 前值 → 后值 + 变化量（涨绿跌红）
    - 套装失效 / 激活警告（最容易被玩家忽略的一点）
    - 词条差异（新装备带来什么、丢掉什么）
    - 一句话结论（按输出+生存+词条折算成战力百分比）
  背包列表、装备管理、商店购买、卸下确认四处都接了这个预览。
  不修改真实玩家，纯函数式。

运行：python hybrid_rpg.py
测试：python test_hybrid_rpg.py
试玩：python playtest_bot.py
"""
from __future__ import annotations

import copy
import json
import os
import random
import shutil
import sys
import traceback
import uuid
from enum import Enum, auto
from typing import Any, Callable, Dict, List, Optional, Tuple, Union
import time
import re



def _bootstrap_console() -> None:
    """Windows 中文终端默认 GBK，直接打印 █ ░ ⚔ 会乱码甚至抛 UnicodeEncodeError。

    两步处理：
      1. 把控制台代码页切到 65001（仅 Windows，失败静默跳过）；
      2. 把 stdout/stderr/stdin 重配置为 UTF-8。
    重定向到文件 / CI 环境不执行第 1 步，第 2 步失败也不影响运行。
    """
    if os.name == "nt":
        try:
            import ctypes
            ctypes.windll.kernel32.SetConsoleOutputCP(65001)
            ctypes.windll.kernel32.SetConsoleCP(65001)
        except Exception:
            pass
    for stream_name in ("stdout", "stderr", "stdin"):
        stream = getattr(sys, stream_name, None)
        reconfigure = getattr(stream, "reconfigure", None)
        if reconfigure is None:
            continue
        try:
            reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass


_bootstrap_console()


# =============== 终端着色 ===============

class Palette:
    """只在交互式终端生效；重定向、CI、测试环境自动退化为纯文本。"""

    # no-color.org 标准：NO_COLOR **存在即禁用**，包括空字符串。
    # 用 `is None` 会让 NO_COLOR="" 时颜色仍然开启，不符合标准。
    enabled = sys.stdout.isatty() and os.environ.get("NO_COLOR") is None

    RESET = "\033[0m"
    STYLES = {
        "title": "\033[1;36m", "good": "\033[1;32m", "bad": "\033[1;31m",
        "warn": "\033[1;33m", "dim": "\033[2m", "gold": "\033[1;33m",
        "hp": "\033[1;31m", "mp": "\033[1;34m", "xp": "\033[1;35m",
    }

    @classmethod
    def paint(cls, text: str, style: str) -> str:
        if not cls.enabled:
            return text
        return f"{cls.STYLES.get(style, '')}{text}{cls.RESET}"

    @classmethod
    def bar(cls, current: int, maximum: int, width: int = 12, style: str = "good") -> str:
        """字符血条：满格 █ / 空格 ░ / 右侧附数值。降级时仍是纯文本。"""
        maximum = max(1, maximum)
        ratio = max(0.0, min(1.0, current / maximum))
        filled = int(round(ratio * width))
        raw = "█" * filled + "░" * (width - filled)
        return f"{cls.paint(raw, style)} {current}/{maximum}"

    @classmethod
    def hr(cls, char: str = "─", width: int = 0) -> str:
        width = width or min(60, shutil.get_terminal_size((60, 20)).columns)
        return cls.paint(char * width, "dim")


# =============== 枚举定义 ===============

class Spell(Enum):
    """所有可用法术。新增一律追加在末尾，旧枚举值不变，老存档可直读。"""
    HEROIC_STRIKE = auto()
    BATTLEFIELD_BANDAGE = auto()
    FIRST_AID = auto()
    FIREBALL_IMPACT = auto()
    GLIMMER_HEAL = auto()
    FROST_BOLT = auto()
    GREATER_HEAL = auto()
    CONE_OF_COLD = auto()
    FULL_HEAL = auto()
    METEOR_STORM = auto()
    VAMPIRIC_BLAST = auto()
    CLEAVE = auto()
    IRON_WILL = auto()
    BLOODLETTING = auto()
    ARCANE_MISSILES = auto()
    MANA_SIPHON = auto()
    PHOENIX_FLAME = auto()
    GUARDIAN_LIGHT = auto()
    SHIELD_WALL = auto()
    WAR_CRY = auto()
    SCORCH = auto()
    ARMOR_BREAK = auto()
    FROST_PRISON = auto()
    ARCANE_EMPOWER = auto()
    # v17 吸收 deepseek_v4
    SHIELD_OF_LIGHT = auto()
    THUNDER_STRIKE = auto()
    SIPHON_LIFE = auto()
    # v17 吸收 doubao_v5
    SHATTER_STRIKE = auto()
    THUNDER_BOLT = auto()
    VENOM_CLOUD = auto()
    JUDGEMENT = auto()
    # v55 扩充
    FLAME_WAVE = auto()
    STATIC_FIELD = auto()
    EXECUTION = auto()
    BLOOD_PACT = auto()


class EffectType(Enum):
    DAMAGE = auto()
    HEAL = auto()
    RESTORE_MP = auto()
    BUFF = auto()
    DEBUFF = auto()
    DOT = auto()
    STUN = auto()
    STAGGER = auto()     # v17: 直接累积破绽槽


class MapTileType(Enum):
    EMPTY = "."
    PLAYER = "P"
    ENEMY = "E"
    ITEM = "!"
    SIGN = "?"
    UNEXPLORED = "·"
    SHOP = "$"
    INN = "Z"
    TAVERN = "T"
    SHRINE = "+"
    SPRING = "F"
    LOCKED = "#"      # v18: 上锁的门，需要钥匙（v56: 换窄字符防变形）
    CORE = "C"        # v18: 核心区入口（战胜守门精英后才出现）（v56: 换窄字符防变形）


# =============== 元素 ===============

ELEMENT_NAMES = {"physical": "物理", "fire": "火", "ice": "冰", "lightning": "雷",
                 "holy": "圣光", "poison": "毒", "shadow": "暗影"}
ELEMENT_STYLES = {"fire": "bad", "ice": "mp", "lightning": "warn", "holy": "good",
                  "poison": "good", "physical": "dim", "shadow": "xp"}


# =============== 状态效果（正交建模 + 施加当回合不结算） ===============

class StatusEffect:
    """战斗中的临时状态。三条正交轴，扩展新属性不需要新增 kind。

    kind:
      - buff / debuff : stat="ATK"|"DEF"|...，value_pct 为百分比增减
      - dot           : value 为每回合伤害（忽略防御）
      - stun          : 跳过 actions
      - chill / shock : 元素反应标记，本身不结算伤害
    element: 来源元素，用于火/冰/雷/圣光的联动
    added_this_turn: 施加当回合不结算也不倒计时，杜绝「一次施法白嫖两回合」
    """

    def __init__(self, name: str, kind: str, value: int = 0, duration: int = 1,
                 stat: Optional[str] = None, value_pct: float = 0.0,
                 element: Optional[str] = None):
        self.name = name
        self.kind = kind
        self.value = value
        self.duration = duration
        self.stat = stat
        self.value_pct = value_pct
        self.element = element
        self.added_this_turn = True

    def get_description(self) -> str:
        if self.kind == "dot":
            tag = f"{ELEMENT_NAMES.get(self.element, '')}" if self.element else ""
            return f"{self.name}{tag}(每回合{self.value}伤害,{self.duration}回合)"
        if self.kind == "stun":
            return f"{self.name}(定身,{self.duration}回合)"
        if self.kind == "chill":
            return f"{self.name}(冻结,{self.duration}回合)"
        if self.kind == "shock":
            return f"{self.name}(感电,{self.duration}回合)"
        if self.kind == "vulnerable":
            # value 是「受伤加成」的比例（0.3 = 受伤 +30%）
            return f"{self.name}(受伤+{int(self.value * 100)}%,{self.duration}回合)"
        if self.kind == "block":
            return (f"{self.name}(减伤"
                    f"{int(BalanceConstants.BLOCK_REDUCTION * 100)}%,"
                    f"{self.duration}回合)")
        sign = "+" if self.kind == "buff" else "-"
        pct = int(self.value_pct * 100)
        return f"{self.name}({self.stat}{sign}{pct}%,{self.duration}回合)"

    def serialize(self) -> Dict[str, Any]:
        return {"name": self.name, "kind": self.kind, "value": self.value,
                "duration": self.duration, "stat": self.stat,
                "value_pct": self.value_pct, "element": self.element,
                "added_this_turn": self.added_this_turn}

    @classmethod
    def deserialize(cls, data: Dict[str, Any]) -> "StatusEffect":
        e = cls(data.get("name", "状态"), data.get("kind", "buff"),
                data.get("value", 0), data.get("duration", 1),
                data.get("stat"), data.get("value_pct", 0.0),
                data.get("element"))
        e.added_this_turn = data.get("added_this_turn", True)
        return e


# =============== 常量 ===============

class GameConstants:
    """结构性常量"""
    MAP_WIDTH = 10
    MAP_HEIGHT = 10
    MAP_VIEW_RADIUS = 5
    ENEMY_COUNT = 26      # 常规敌人配额；核心区另有守门精英 +2（合计 28）
    ITEM_COUNT = 24
    SIGN_COUNT = 1       # v57：整图 1 个委托点（玩家反馈太密集）
    JOBS = ["warrior", "mage"]
    # v29: 容量从各 10 提到 20。实测一局能捡 25+ 件，10 格意味着
    # 打到中盘就要频繁回城卖货，「背包已满，折算成金币」会白白亏钱。
    # 20 格能覆盖一局的正常拾取，又还留得住「空间有限」这个权衡。
    INVENTORY_LIMITS = {"potions": 20, "scrolls": 20, "weapons": 20, "armors": 20}
    SPECIAL_LOCATION_COUNTS = {"SHOP": 3, "INN": 2, "TAVERN": 1,
                               "SHRINE": 2, "SPRING": 2}
    DEFENSE_SCALING_FACTOR = 15
    MAX_DAMAGE_REDUCTION = 0.75
    EXP_BASE = 80
    EXP_EXPONENT = 1.2
    STARTING_GOLD = 100
    STARTING_POTIONS = 2
    TALENT_POINTS_PER_LEVEL = 1
    # v18: 分区地图。地图按「距离起点的切比雪夫距离」划三环：
    #   外围 0~3 / 中层 4~6 / 核心 7+
    ZONE_MID_DEPTH = 7
    ZONE_CORE_DEPTH = 13
    CORE_ELITE_COUNT = 2      # 核心区守门精英数量
    KEY_DROP_CHANCE = 0.6     # 精英掉落钥匙的概率


class BalanceConstants:
    """游戏平衡数值。所有手感都从这里调，不散落在逻辑里。"""
    # 战斗
    FLEE_SUCCESS_RATE = 0.75
    CRIT_MULTIPLIER = 1.5
    EARLY_GAME_LEVEL_CAP = 2
    BATTLE_ELITE_RATE = 0.20
    RARE_BATTLE_RATE = 0.15

    # 状态 / 反应 / 破绽
    STAGGER_THRESHOLD = 4
    STAGGER_BONUS_DAMAGE = 0.35
    STAGGER_VULNERABLE_TURNS = 2
    MELT_BONUS = 0.5
    SUPERCONDUCT_BONUS = 0.3
    HOLY_UNDEAD_BONUS = 0.5
    IGNITE_MULTIPLIER = 2.0

    # 敌人行为
    CHARGE_CYCLE = 3
    HEALER_THRESHOLD = 0.35
    HEALER_RATIO = 0.25
    ELITE_PHASE_TWO_HP = 0.5
    ELITE_PHASE_TWO_ATK = 1.25
    CASTER_CYCLE = 3
    CASTER_MULTIPLIER = 1.6

    # 地图 / 事件
    MAP_ELITE_RATE = 0.22
    VALUABLE_TREASURE_RATE = 0.5
    EXPLORE_RADIUS = 2
    RANDOM_EVENT_RATE = 0.18
    VICTORY_EXPLORE_RATIO = 0.75

    # 服务
    INN_COST = 12
    TAVERN_INFO_COST = 5
    SPRING_RESTORE_RATIO = 0.4
    SHOP_PRICE_RATIO = 0.9
    SELL_PRICE_RATIO = 0.6

    # 神龛 / 契约
    SHRINE_HP_BONUS = 8
    SHRINE_MP_BONUS = 6
    SHRINE_ATK_BONUS = 1

    # 死亡
    DEATH_GOLD_LOSS_RATIO = 0.3
    DEATH_REVIVE_HP_RATIO = 0.5
    DEATH_REVIVE_MP_RATIO = 0.3
    DEATH_POOR_GUARD = 30

    # 敌人属性缩放
    # v18: 敌人成长改为「线性 + 二次」。
    # 纯线性 8×lv 追不上玩家的复合成长（基础属性 + 武器 + 天赋 + 套装 + 契约），
    # 实测 Lv5 之后玩家能一路碾压。二次项让敌人在中后期追上来。
    ENEMY_HP_BASE = 8
    ENEMY_HP_QUAD = 1.2
    ENEMY_HP_VARIANCE = 5
    ENEMY_ATK_BASE = 2.0
    ENEMY_ATK_QUAD = 0.15
    ENEMY_ATK_VARIANCE = (1, 3)
    ENEMY_DEF_BASE = 1
    ENEMY_DEF_VARIANCE = (0, 2)
    ENEMY_EXP_MULTIPLIER = 25
    ENEMY_GOLD_RANGE = (6, 12)

    # 精英 / 稀有
    ELITE_HP_MULTIPLIER = 1.35
    ELITE_ATK_MULTIPLIER = 1.2
    ELITE_DEF_MULTIPLIER = 1.2
    ELITE_EXP_MULTIPLIER = 1.8
    ELITE_GOLD_MULTIPLIER = 1.8
    RARE_HP_MULTIPLIER = 1.15
    RARE_ATK_MULTIPLIER = 1.10
    RARE_DEF_MULTIPLIER = 1.05
    RARE_EXP_MULTIPLIER = 1.35
    RARE_GOLD_MULTIPLIER = 1.40

    # 宝物 / 职业
    MAP_ELITE_ITEM_RATE = 0.1
    MAP_ELITE_ITEM_MIN_LEVEL = 4
    MAGE_MP_DISCOUNT = 0.7
    MAGE_MP_MIN_RATIO = 0.3
    WARRIOR_WEAPON_ATK_BONUS = 1.2

    # UI
    MAX_INPUT_RETRIES = 5

    # v18: 敌意累积。连续战斗让敌人变强，休息（旅店/泉水/死亡）后清空。
    # 目的：把「无脑刷怪攒经验」变成「趁状态好再打一场」的取舍。
    THREAT_PER_BATTLE = 1
    THREAT_LEVEL_PER = 4          # 每累积 3 点敌意，敌人等级 +1
    THREAT_MAX_LEVEL_BONUS = 3    # 敌意最多让敌人 +3 级
    THREAT_ELITE_BONUS = 0.05     # 每点敌意额外提高精英概率
    THREAT_ELITE_MAX_BONUS = 0.20

    # v18: 法术冷却。MP 之外再加一层「节奏」约束，
    # 让 31 个法术不是「蓝够就无脑放最高倍率那个」。
    SPELL_COOLDOWN_ENABLED = True

    # v18: 死亡惩罚。旧版只掉背包里的装备（通常是空的），实际等于没惩罚。
    DEATH_DROP_EQUIPPED = True    # 优先掉已装备的武器/护甲
    DEATH_THREAT_RESET = True

    BLOCK_REDUCTION = 0.5         # v18: 格挡直接减伤 50%

    # v18: 多目标战斗
    ELITE_ESCORT_COUNT = 2        # 精英战带 2 个随从
    AOE_FALLOFF = 0.65            # 群体法术对非主目标的伤害折减
    # 随从是「行动经济」放大器：3 个敌人 = 3 次攻击 × 更多回合。
    # 实测不削弱时精英+随从胜率只有 0%，削弱到「一发群攻能清掉」才成立。
    ESCORT_HP_RATIO = 0.5
    ESCORT_ATK_RATIO = 0.45
    ESCORT_REWARD_RATIO = 0.3

    # 难度档位（构造注入，不是全局）
    DIFFICULTY_PRESETS = {
        "easy":   {"name": "简单", "hp": 0.85, "atk": 0.85, "gold": 1.2, "exp": 1.2},
        "normal": {"name": "普通", "hp": 1.0, "atk": 1.0, "gold": 1.0, "exp": 1.0},
        "hard":   {"name": "困难", "hp": 1.2, "atk": 1.2, "gold": 0.9, "exp": 1.1},
    }


JOB_NAMES = {"warrior": "战士", "mage": "法师"}

# 契约：神龛的第三条路，高风险高回报，只能持有一个（doubao_v5 设计）
CONTRACTS: Dict[str, Dict[str, Any]] = {
    "blood": {"name": "血之契", "desc": "攻击 +25%，但受到伤害 +15%",
              "atk_mult": 0.25, "damage_taken": 0.15},
    "arcane": {"name": "奥术契", "desc": "法术伤害 +30%，但受到伤害 +10%",
               "spell_mult": 0.30, "damage_taken": 0.10},
    "iron": {"name": "铁之契", "desc": "受到伤害 -15%，但攻击 -10%",
             "atk_mult": -0.10, "damage_taken": -0.15},
}

# =============== 法术书（数据驱动：learn_level + jobs + element） ===============

SPELL_BOOK: Dict[Spell, Dict[str, Any]] = {
    Spell.HEROIC_STRIKE: {
        "name": "英勇打击", "mp_cost": 8, "min_mp": 3,
        "learn_level": 0, "jobs": ["warrior"],
        "effects": [{"type": EffectType.DAMAGE, "target": "enemy",
                     "multiplier": 1.2, "element": "physical"}],
    },
    Spell.FIREBALL_IMPACT: {
        "name": "火球冲击", "mp_cost": 10, "min_mp": 4,
        "learn_level": 0, "jobs": ["mage"],
        "effects": [{"type": EffectType.DAMAGE, "target": "enemy",
                     "multiplier": 1.6, "element": "fire"}],
    },
    Spell.GLIMMER_HEAL: {
        "name": "微光治疗", "mp_cost": 12, "min_mp": 5,
        "learn_level": 0, "jobs": ["mage"],
        "effects": [{"type": EffectType.HEAL, "target": "self", "multiplier": 0.3}],
    },
    Spell.GREATER_HEAL: {
        "name": "强效治疗", "mp_cost": 15, "min_mp": 6, "cooldown": 2,
        "learn_level": 2, "jobs": ["mage"],
        "effects": [{"type": EffectType.HEAL, "target": "self", "multiplier": 0.5}],
    },
    Spell.FROST_BOLT: {
        "name": "冰霜箭", "mp_cost": 15, "min_mp": 6, "cooldown": 2,
        "learn_level": 2, "jobs": ["mage"],
        "effects": [{"type": EffectType.DAMAGE, "target": "enemy",
                     "multiplier": 2.4, "element": "ice"}],
    },
    Spell.BATTLEFIELD_BANDAGE: {
        "name": "战场绷带", "mp_cost": 10, "min_mp": 4,
        "learn_level": 3, "jobs": ["warrior"],
        "effects": [{"type": EffectType.HEAL, "target": "self", "multiplier": 0.25}],
    },
    Spell.CONE_OF_COLD: {
        "name": "冰锥术", "mp_cost": 20, "min_mp": 8, "cooldown": 3,
        "learn_level": 3, "jobs": ["mage"],
        "effects": [{"type": EffectType.DAMAGE, "target": "all_enemies",
                     "multiplier": 2.2, "element": "ice"}],
    },
    Spell.FULL_HEAL: {
        "name": "完全治愈", "mp_cost": 25, "min_mp": 10, "cooldown": 3,
        "learn_level": 4, "jobs": ["mage"],
        "effects": [{"type": EffectType.HEAL, "target": "self", "multiplier": 1.0}],
    },
    Spell.FIRST_AID: {
        "name": "急救术", "mp_cost": 18, "min_mp": 7,
        "learn_level": 5, "jobs": ["warrior"],
        "effects": [{"type": EffectType.HEAL, "target": "self", "multiplier": 0.7}],
    },
    Spell.METEOR_STORM: {
        "name": "陨石天降", "mp_cost": 25, "min_mp": 10, "cooldown": 3,
        "learn_level": 5, "jobs": ["mage"],
        "effects": [{"type": EffectType.DAMAGE, "target": "all_enemies",
                     "multiplier": 3.0, "element": "fire"}],
    },
    Spell.VAMPIRIC_BLAST: {
        "name": "吸血冲击", "mp_cost": 20, "min_mp": 8,
        "learn_level": None, "jobs": None,
        "effects": [
            {"type": EffectType.DAMAGE, "target": "enemy",
             "multiplier": 1.8, "element": "shadow"},
            {"type": EffectType.HEAL, "target": "self", "based_on_damage_dealt": 0.5},
        ],
    },
    Spell.CLEAVE: {
        "name": "横扫", "mp_cost": 9, "min_mp": 4,
        "learn_level": 1, "jobs": ["warrior"],
        "effects": [
            # v18: 1.1 倍率对群体完全无意义（等于单体），战士在中后期
            # 面对随从毫无办法。提到 1.8，与法师的陨石 (3.0×0.65=1.95)
            # 大致齐平，同时保留「法师群体更强」的职业差异。
            {"type": EffectType.DAMAGE, "target": "all_enemies",
             "multiplier": 1.8, "element": "physical"},
        ],
    },
    Spell.IRON_WILL: {
        "name": "钢铁意志", "mp_cost": 12, "min_mp": 5, "cooldown": 2,
        "learn_level": 2, "jobs": ["warrior"],
        "effects": [{"type": EffectType.HEAL, "target": "self", "multiplier": 0.45}],
    },
    Spell.BLOODLETTING: {
        "name": "嗜血斩", "mp_cost": 16, "min_mp": 7, "cooldown": 1,
        "learn_level": 4, "jobs": ["warrior"],
        "effects": [
            {"type": EffectType.DAMAGE, "target": "enemy",
             "multiplier": 1.5, "element": "physical"},
            {"type": EffectType.HEAL, "target": "self", "based_on_damage_dealt": 0.6},
        ],
    },
    Spell.ARCANE_MISSILES: {
        "name": "奥术飞弹", "mp_cost": 9, "min_mp": 4,
        "learn_level": 1, "jobs": ["mage"],
        "effects": [
            {"type": EffectType.DAMAGE, "target": "enemy",
             "multiplier": 0.65, "element": "shadow"},
            {"type": EffectType.DAMAGE, "target": "enemy",
             "multiplier": 0.65, "element": "shadow"},
            {"type": EffectType.DAMAGE, "target": "enemy",
             "multiplier": 0.65, "element": "shadow"},
        ],
    },
    Spell.MANA_SIPHON: {
        "name": "法力虹吸", "mp_cost": 3, "min_mp": 3, "cooldown": 1,
        "learn_level": 3, "jobs": ["mage"],
        "effects": [
            {"type": EffectType.DAMAGE, "target": "enemy",
             "multiplier": 0.8, "element": "shadow"},
            {"type": EffectType.RESTORE_MP, "target": "self", "multiplier": 0.25},
        ],
    },
    Spell.PHOENIX_FLAME: {
        "name": "凤凰之焰", "mp_cost": 24, "min_mp": 9, "cooldown": 3,
        "learn_level": 5, "jobs": ["mage"],
        "effects": [
            {"type": EffectType.DAMAGE, "target": "enemy",
             "multiplier": 3.0, "element": "fire"},
            {"type": EffectType.HEAL, "target": "self", "multiplier": 0.3},
        ],
    },
    Spell.GUARDIAN_LIGHT: {
        "name": "守护之光", "mp_cost": 18, "min_mp": 7, "cooldown": 3,
        "learn_level": None, "jobs": None,
        "effects": [
            {"type": EffectType.HEAL, "target": "self", "multiplier": 0.85},
            {"type": EffectType.RESTORE_MP, "target": "self", "multiplier": 0.4},
        ],
    },
    Spell.SHIELD_WALL: {
        "name": "盾墙", "mp_cost": 10, "min_mp": 4, "cooldown": 2,
        "learn_level": 2, "jobs": ["warrior"],
        "effects": [{"type": EffectType.BUFF, "target": "self", "stat": "DEF",
                     "value_pct": 0.35, "duration": 3, "name": "盾墙"}],
    },
    Spell.WAR_CRY: {
        "name": "战吼", "mp_cost": 12, "min_mp": 5, "cooldown": 2,
        "learn_level": 4, "jobs": ["warrior"],
        "effects": [{"type": EffectType.BUFF, "target": "self", "stat": "ATK",
                     "value_pct": 0.30, "duration": 3, "name": "战吼"}],
    },
    Spell.SCORCH: {
        "name": "灼烧", "mp_cost": 12, "min_mp": 5, "cooldown": 1,
        "learn_level": 1, "jobs": ["mage"],
        "effects": [
            {"type": EffectType.DAMAGE, "target": "enemy",
             "multiplier": 1.1, "element": "fire"},
            {"type": EffectType.DOT, "target": "enemy", "value": 5,
             "duration": 3, "element": "fire", "name": "灼烧"},
        ],
    },
    Spell.ARMOR_BREAK: {
        "name": "破甲击", "mp_cost": 15, "min_mp": 6, "cooldown": 2,
        "learn_level": 4, "jobs": ["warrior"],
        "effects": [
            {"type": EffectType.DAMAGE, "target": "enemy",
             "multiplier": 1.5, "element": "physical"},
            {"type": EffectType.DEBUFF, "target": "enemy", "stat": "DEF",
             "value_pct": 0.30, "duration": 3, "name": "破甲"},
        ],
    },
    Spell.FROST_PRISON: {
        "name": "冰封", "mp_cost": 18, "min_mp": 7, "cooldown": 3,
        "learn_level": 5, "jobs": ["mage"],
        "effects": [
            {"type": EffectType.DAMAGE, "target": "enemy",
             "multiplier": 1.6, "element": "ice"},
            {"type": EffectType.STUN, "target": "enemy", "duration": 1, "name": "冰封"},
        ],
    },
    Spell.ARCANE_EMPOWER: {
        "name": "奥术强化", "mp_cost": 15, "min_mp": 6, "cooldown": 2,
        "learn_level": 5, "jobs": ["mage"],
        "effects": [{"type": EffectType.BUFF, "target": "self", "stat": "ATK",
                     "value_pct": 0.30, "duration": 3, "name": "奥术强化"}],
    },
    # ----- v17 吸收 deepseek_v4 -----
    Spell.SHIELD_OF_LIGHT: {
        "name": "圣光护盾", "mp_cost": 14, "min_mp": 6, "cooldown": 2,
        "learn_level": 2, "jobs": ["mage"],
        "effects": [{"type": EffectType.BUFF, "target": "self", "stat": "DEF",
                     "value_pct": 0.35, "duration": 3, "name": "圣光护盾"}],
    },
    Spell.THUNDER_STRIKE: {
        "name": "雷霆一击", "mp_cost": 22, "min_mp": 9, "cooldown": 3,
        "learn_level": 4, "jobs": ["mage"],
        "effects": [{"type": EffectType.DAMAGE, "target": "enemy",
                     "multiplier": 2.9, "element": "lightning"}],
    },
    Spell.SIPHON_LIFE: {
        "name": "生命虹吸", "mp_cost": 16, "min_mp": 6, "cooldown": 2,
        "learn_level": None, "jobs": None,
        "effects": [
            {"type": EffectType.DAMAGE, "target": "enemy",
             "multiplier": 1.5, "element": "shadow"},
            {"type": EffectType.HEAL, "target": "self", "based_on_damage_dealt": 0.6},
        ],
    },
    # ----- v17 吸收 doubao_v5 -----
    Spell.SHATTER_STRIKE: {
        "name": "裂地击", "mp_cost": 16, "min_mp": 6, "cooldown": 2,
        "learn_level": 4, "jobs": ["warrior"],
        "effects": [
            {"type": EffectType.DAMAGE, "target": "enemy",
             "multiplier": 1.9, "element": "physical"},
            {"type": EffectType.DEBUFF, "target": "enemy", "stat": "DEF",
             "value_pct": 0.25, "duration": 3, "name": "破甲"},
            {"type": EffectType.STAGGER, "target": "enemy", "value": 2},
        ],
    },
    Spell.THUNDER_BOLT: {
        "name": "雷击", "mp_cost": 11, "min_mp": 4, "cooldown": 1,
        "learn_level": 1, "jobs": ["mage"],
        "effects": [{"type": EffectType.DAMAGE, "target": "enemy",
                     "multiplier": 1.3, "element": "lightning"}],
    },
    Spell.VENOM_CLOUD: {
        "name": "毒雾", "mp_cost": 14, "min_mp": 5, "cooldown": 2,
        "learn_level": 3, "jobs": ["mage"],
        "effects": [
            {"type": EffectType.DAMAGE, "target": "enemy",
             "multiplier": 0.9, "element": "poison"},
            {"type": EffectType.DOT, "target": "enemy", "value": 7,
             "duration": 3, "element": "poison", "name": "中毒"},
        ],
    },
    Spell.JUDGEMENT: {
        "name": "圣光裁决", "mp_cost": 24, "min_mp": 10, "cooldown": 3,
        "learn_level": 6, "jobs": ["mage"],
        "effects": [{"type": EffectType.DAMAGE, "target": "enemy",
                     "multiplier": 2.2, "element": "holy"}],
    },
    # v55 扩充：元素策略向
    Spell.FLAME_WAVE: {
        "name": "烈焰波", "mp_cost": 22, "min_mp": 9, "cooldown": 3,
        "learn_level": 7, "jobs": ["mage"],
        "effects": [
            {"type": EffectType.DAMAGE, "target": "all_enemies",
             "multiplier": 1.6, "element": "fire"},
            {"type": EffectType.DOT, "target": "all_enemies", "value": 10,
             "duration": 3, "element": "fire", "name": "灼烧"},
        ],
    },
    Spell.STATIC_FIELD: {
        "name": "静电场", "mp_cost": 16, "min_mp": 6, "cooldown": 2,
        "learn_level": 6, "jobs": ["mage"],
        "effects": [
            {"type": EffectType.DAMAGE, "target": "enemy",
             "multiplier": 1.1, "element": "lightning"},
            {"type": EffectType.DEBUFF, "target": "enemy", "stat": "ATK",
             "value_pct": 0.25, "duration": 3, "name": "麻痹"},
        ],
    },
    Spell.EXECUTION: {
        "name": "斩杀", "mp_cost": 20, "min_mp": 8, "cooldown": 3,
        "learn_level": 7, "jobs": ["warrior"],
        "effects": [
            {"type": EffectType.DAMAGE, "target": "enemy",
             "multiplier": 2.4, "element": "physical"},
            {"type": EffectType.STAGGER, "target": "enemy", "value": 3},
        ],
    },
    Spell.BLOOD_PACT: {
        "name": "血之契约", "mp_cost": 6, "min_mp": 2, "cooldown": 2,
        "hp_cost": 0.15, "learn_level": 6, "jobs": ["warrior"],
        "effects": [
            {"type": EffectType.DAMAGE, "target": "enemy",
             "multiplier": 2.6, "element": "physical"},
        ],
    },
}


def get_spell_jobs(spell_enum: Spell) -> Optional[List[str]]:
    """单一数据源：某法术/卷轴允许学习的职业；None 表示不限职业。"""
    return SPELL_BOOK.get(spell_enum, {}).get("jobs")


def get_spells_for_level(job: str, level: int) -> List[Spell]:
    """数据驱动：获取指定职业在指定等级应自动学习的法术。"""
    result = []
    for spell_enum, data in SPELL_BOOK.items():
        learn_level = data.get("learn_level")
        jobs = data.get("jobs")
        if learn_level is None:
            continue
        if jobs is not None and job not in jobs:
            continue
        if learn_level <= level:
            result.append(spell_enum)
    return result


# =============== 物品模板 ===============

ITEM_TEMPLATES: Dict[str, List[Dict[str, Any]]] = {
    "weapons": [
        {"name": "木棍", "item_type": "weapon", "value": 5, "shop_value": 10,
         "ATK": 2, "damage_range": (1, 3), "job_restriction": None},
        {"name": "匕首", "item_type": "weapon", "value": 11, "shop_value": 22,
         "ATK": 3, "damage_range": (2, 4), "job_restriction": None},
        {"name": "短剑", "item_type": "weapon", "value": 29, "shop_value": 58,
         "ATK": 5, "damage_range": (3, 6), "job_restriction": ["warrior"]},
        {"name": "长剑", "item_type": "weapon", "value": 46, "shop_value": 92,
         "ATK": 7, "damage_range": (4, 8), "job_restriction": ["warrior"]},
        {"name": "战斧", "item_type": "weapon", "value": 59, "shop_value": 118,
         "ATK": 8, "damage_range": (5, 9), "job_restriction": ["warrior"]},
        {"name": "双手剑", "item_type": "weapon", "value": 90, "shop_value": 180,
         "ATK": 10, "damage_range": (7, 12), "job_restriction": ["warrior"]},
        {"name": "法杖", "item_type": "weapon", "value": 11, "shop_value": 22,
         "ATK": 3, "damage_range": (2, 4), "job_restriction": ["mage"]},
        {"name": "水晶法杖", "item_type": "weapon", "value": 29, "shop_value": 58,
         "ATK": 5, "damage_range": (3, 6), "job_restriction": ["mage"]},
        {"name": "奥术权杖", "item_type": "weapon", "value": 40, "shop_value": 80,
         "ATK": 6, "damage_range": (4, 7), "job_restriction": ["mage"]},
        {"name": "橡木法杖", "item_type": "weapon", "value": 19, "shop_value": 38,
         "ATK": 4, "damage_range": (3, 6), "job_restriction": ["mage"]},
        {"name": "淬炼战斧", "item_type": "weapon", "value": 74, "shop_value": 148,
         "ATK": 9, "damage_range": (6, 10), "job_restriction": ["warrior"]},
        {"name": "破甲长剑", "item_type": "weapon", "value": 59, "shop_value": 118,
         "ATK": 8, "damage_range": (5, 9), "job_restriction": ["warrior"]},
        {"name": "奥术之刃", "item_type": "weapon", "value": 46, "shop_value": 92,
         "ATK": 7, "damage_range": (4, 8), "job_restriction": ["mage"]},
        {"name": "猎人短弓", "item_type": "weapon", "value": 16, "shop_value": 32,
         "ATK": 4, "damage_range": (3, 7), "job_restriction": None},
        {"name": "符文战锤", "item_type": "weapon", "value": 74, "shop_value": 148,
         "ATK": 9, "damage_range": (5, 11), "job_restriction": ["warrior"],
         "special": {"lifesteal": 0.10}},
        {"name": "黎明长剑", "item_type": "weapon", "value": 59, "shop_value": 118,
         "ATK": 8, "damage_range": (6, 10), "job_restriction": ["warrior"]},
        {"name": "星辉法杖", "item_type": "weapon", "value": 46, "shop_value": 92,
         "ATK": 7, "damage_range": (5, 9), "job_restriction": ["mage"],
         "special": {"mp_regen": 3}},
        {"name": "学徒法杖", "item_type": "weapon", "value": 19, "shop_value": 38,
         "ATK": 4, "damage_range": (3, 5), "job_restriction": ["mage"]},
        {"name": "龙牙匕首", "item_type": "weapon", "value": 34, "shop_value": 68,
         "ATK": 6, "damage_range": (4, 9), "job_restriction": None,
         "special": {"crit": 0.12, "crit_damage": 0.10}},
        {"name": "破魔匕首", "item_type": "weapon", "value": 24, "shop_value": 48,
         "ATK": 5, "damage_range": (3, 7), "job_restriction": None,
         "special": {"crit": 0.08, "mp_regen": 1}},
        {"name": "血饮剑", "item_type": "weapon", "value": 46, "shop_value": 92,
         "ATK": 7, "damage_range": (5, 9), "job_restriction": ["warrior"],
         "special": {"lifesteal": 0.15}},
        # ----- v17 吸收 deepseek_v4 -----
        {"name": "刺客短刃", "item_type": "weapon", "value": 19, "shop_value": 38,
         "ATK": 4, "damage_range": (3, 6), "job_restriction": None,
         "special": {"crit": 0.12}},
        {"name": "吸血之刃", "item_type": "weapon", "value": 40, "shop_value": 80,
         "ATK": 6, "damage_range": (4, 7), "job_restriction": ["warrior"],
         "special": {"lifesteal": 0.12}},
        {"name": "巨人之锤", "item_type": "weapon", "value": 128, "shop_value": 256,
         "ATK": 12, "damage_range": (9, 15), "job_restriction": ["warrior"]},
        # ----- v17 吸收 doubao_v5 套装 -----
        {"name": "霜铁短剑", "item_type": "weapon", "value": 34, "shop_value": 68,
         "ATK": 6, "damage_range": (4, 8), "job_restriction": ["warrior"],
         "special": {"crit": 0.05}, "set": "frostiron"},
        {"name": "霜铁法杖", "item_type": "weapon", "value": 29, "shop_value": 58,
         "ATK": 5, "damage_range": (3, 6), "job_restriction": ["mage"],
         "special": {"mp_regen": 1}, "set": "frostiron"},
        {"name": "血纹战斧", "item_type": "weapon", "value": 59, "shop_value": 118,
         "ATK": 8, "damage_range": (5, 9), "job_restriction": ["warrior"],
         "special": {"lifesteal": 0.08}, "set": "bloodrune"},
        {"name": "血纹匕首", "item_type": "weapon", "value": 29, "shop_value": 58,
         "ATK": 5, "damage_range": (3, 6), "job_restriction": None,
         "special": {"lifesteal": 0.06, "crit": 0.05}, "set": "bloodrune"},
        {"name": "秘银长剑", "item_type": "weapon", "value": 74, "shop_value": 148,
         "ATK": 9, "damage_range": (6, 10), "job_restriction": ["warrior"],
         "special": {"mp_regen": 1}, "set": "mithril"},
        {"name": "秘银法杖", "item_type": "weapon", "value": 54, "shop_value": 108,
         "ATK": 7, "damage_range": (4, 7), "job_restriction": ["mage"],
         "special": {"mp_regen": 2}, "set": "mithril"},
        # v55: 龙魂套装（元素输出向，Lv10+ 终局定位）
        {"name": "龙魂之刃", "item_type": "weapon", "value": 155, "shop_value": 310,
         "ATK": 13, "damage_range": (8, 14), "job_restriction": ["warrior"],
         "special": {"crit": 0.10, "spell_fire": 0.15}, "set": "dragonheart"},
    ],
    "armors": [
        {"name": "布衣", "item_type": "armor", "value": 10, "shop_value": 20,
         "DEF": 1, "job_restriction": None},
        {"name": "粗布甲", "item_type": "armor", "value": 25, "shop_value": 50,
         "DEF": 2, "job_restriction": None},
        {"name": "皮甲", "item_type": "armor", "value": 44, "shop_value": 88,
         "DEF": 3, "job_restriction": ["warrior", "mage"]},
        {"name": "硬皮甲", "item_type": "armor", "value": 44, "shop_value": 88,
         "DEF": 3, "job_restriction": ["warrior", "mage"]},
        {"name": "鳞甲", "item_type": "armor", "value": 88, "shop_value": 176,
         "DEF": 5, "job_restriction": ["warrior"]},
        {"name": "锁子甲", "item_type": "armor", "value": 112, "shop_value": 224,
         "DEF": 6, "job_restriction": ["warrior"]},
        {"name": "秘银甲", "item_type": "armor", "value": 138, "shop_value": 276,
         "DEF": 7, "job_restriction": ["warrior"]},
        {"name": "板甲", "item_type": "armor", "value": 166, "shop_value": 332,
         "DEF": 8, "job_restriction": ["warrior"]},
        {"name": "龙鳞甲", "item_type": "armor", "value": 194, "shop_value": 388,
         "DEF": 9, "job_restriction": ["warrior"]},
        {"name": "龙魂铠甲", "item_type": "armor", "value": 220, "shop_value": 440,
         "DEF": 10, "job_restriction": ["warrior"],
         "special": {"thorns": 0.15, "spell_fire": 0.10}, "set": "dragonheart"},
        {"name": "丝质长袍", "item_type": "armor", "value": 25, "shop_value": 50,
         "DEF": 2, "job_restriction": ["mage"]},
        {"name": "法师袍", "item_type": "armor", "value": 44, "shop_value": 88,
         "DEF": 3, "job_restriction": ["mage"]},
        {"name": "星辰长袍", "item_type": "armor", "value": 65, "shop_value": 130,
         "DEF": 4, "job_restriction": ["mage"]},
        {"name": "旅者斗篷", "item_type": "armor", "value": 25, "shop_value": 50,
         "DEF": 2, "job_restriction": None,
         "special": {"dodge": 0.08}},
        {"name": "符文板甲", "item_type": "armor", "value": 166, "shop_value": 332,
         "DEF": 8, "job_restriction": ["warrior"],
         "special": {"thorns": 0.15}},
        {"name": "月纹长袍", "item_type": "armor", "value": 65, "shop_value": 130,
         "DEF": 4, "job_restriction": ["mage"]},
        {"name": "秘法护腕", "item_type": "armor", "value": 44, "shop_value": 88,
         "DEF": 3, "job_restriction": None,
         "special": {"mp_regen": 2}},
        {"name": "荆棘斗篷", "item_type": "armor", "value": 44, "shop_value": 88,
         "DEF": 3, "job_restriction": None,
         "special": {"thorns": 0.12, "dodge": 0.05}},
        {"name": "游侠皮甲", "item_type": "armor", "value": 65, "shop_value": 130,
         "DEF": 4, "job_restriction": ["warrior", "mage"],
         "special": {"dodge": 0.10}},
        # ----- v17 吸收 deepseek_v4 -----
        {"name": "猎人皮甲", "item_type": "armor", "value": 44, "shop_value": 88,
         "DEF": 3, "job_restriction": None, "special": {"thorns": 0.12}},
        {"name": "轻羽斗篷", "item_type": "armor", "value": 44, "shop_value": 88,
         "DEF": 3, "job_restriction": None, "special": {"dodge": 0.08}},
        {"name": "冥想长袍", "item_type": "armor", "value": 25, "shop_value": 50,
         "DEF": 2, "job_restriction": ["mage"], "special": {"mp_regen": 2}},
        {"name": "荆棘护甲", "item_type": "armor", "value": 65, "shop_value": 130,
         "DEF": 4, "job_restriction": ["warrior", "mage"], "special": {"thorns": 0.18}},
        {"name": "守护者板甲", "item_type": "armor", "value": 194, "shop_value": 388,
         "DEF": 9, "job_restriction": ["warrior"], "special": {"thorns": 0.10}},
        # ----- v17 吸收 doubao_v5 套装 -----
        {"name": "霜铁护甲", "item_type": "armor", "value": 65, "shop_value": 130,
         "DEF": 4, "job_restriction": ["warrior", "mage"],
         "special": {"crit": 0.03}, "set": "frostiron"},
        {"name": "血纹长袍", "item_type": "armor", "value": 44, "shop_value": 88,
         "DEF": 3, "job_restriction": ["warrior", "mage"],
         "special": {"lifesteal": 0.05}, "set": "bloodrune"},
        {"name": "秘银胸甲", "item_type": "armor", "value": 112, "shop_value": 224,
         "DEF": 6, "job_restriction": ["warrior"],
         "special": {"mp_regen": 1}, "set": "mithril"},
        {"name": "秘银兜帽", "item_type": "armor", "value": 44, "shop_value": 88,
         "DEF": 3, "job_restriction": ["mage"],
         "special": {"mp_regen": 2}, "set": "mithril"},
        {"name": "龙魂法袍", "item_type": "armor", "value": 210, "shop_value": 420,
         "DEF": 5, "job_restriction": ["mage"],
         "special": {"spell_fire": 0.15, "spell_lightning": 0.15}, "set": "dragonheart"},
    ],
    "potions": [
        {"name": "小型生命药水", "item_type": "potion", "value": 10, "shop_value": 15,
         "effect": "HP", "heal_value": 20, "min_level": 1},
        {"name": "中型生命药水", "item_type": "potion", "value": 30, "shop_value": 40,
         "effect": "HP", "heal_value": 50, "min_level": 3},
        {"name": "大型生命药水", "item_type": "potion", "value": 55, "shop_value": 75,
         "effect": "HP", "heal_value": 100, "min_level": 5},
        {"name": "魔法药剂", "item_type": "potion", "value": 20, "shop_value": 25,
         "effect": "MP", "heal_value": 30, "min_level": 2},
        {"name": "大型魔法药剂", "item_type": "potion", "value": 45, "shop_value": 60,
         "effect": "MP", "heal_value": 60, "min_level": 4},
        {"name": "旅行者补给", "item_type": "potion", "value": 25, "shop_value": 32,
         "effect": "BOTH", "heal_value": 45, "min_level": 1},
        {"name": "特效生命药水", "item_type": "potion", "value": 80, "shop_value": 100,
         "effect": "HP", "heal_value": 160, "min_level": 6},
        {"name": "全能药剂", "item_type": "potion", "value": 55, "shop_value": 80,
         "effect": "BOTH", "heal_value": 40, "min_level": 3},
    ],
    "scrolls": [
        {"name": "英勇打击卷轴", "item_type": "scroll", "value": 50, "shop_value": 75,
         "spell_enum": Spell.HEROIC_STRIKE},
        {"name": "火球冲击卷轴", "item_type": "scroll", "value": 60, "shop_value": 90,
         "spell_enum": Spell.FIREBALL_IMPACT},
        {"name": "微光治疗卷轴", "item_type": "scroll", "value": 65, "shop_value": 98,
         "spell_enum": Spell.GLIMMER_HEAL},
        {"name": "强效治疗卷轴", "item_type": "scroll", "value": 75, "shop_value": 113,
         "spell_enum": Spell.GREATER_HEAL},
        {"name": "冰霜箭卷轴", "item_type": "scroll", "value": 75, "shop_value": 113,
         "spell_enum": Spell.FROST_BOLT},
        {"name": "战场绷带卷轴", "item_type": "scroll", "value": 80, "shop_value": 120,
         "spell_enum": Spell.BATTLEFIELD_BANDAGE},
        {"name": "冰锥术卷轴", "item_type": "scroll", "value": 90, "shop_value": 135,
         "spell_enum": Spell.CONE_OF_COLD},
        {"name": "完全治愈卷轴", "item_type": "scroll", "value": 110, "shop_value": 165,
         "spell_enum": Spell.FULL_HEAL},
        {"name": "陨石天降卷轴", "item_type": "scroll", "value": 140, "shop_value": 210,
         "spell_enum": Spell.METEOR_STORM},
        {"name": "吸血冲击卷轴", "item_type": "scroll", "value": 160, "shop_value": 240,
         "spell_enum": Spell.VAMPIRIC_BLAST},
        {"name": "横扫卷轴", "item_type": "scroll", "value": 55, "shop_value": 82,
         "spell_enum": Spell.CLEAVE},
        {"name": "奥术飞弹卷轴", "item_type": "scroll", "value": 58, "shop_value": 87,
         "spell_enum": Spell.ARCANE_MISSILES},
        {"name": "钢铁意志卷轴", "item_type": "scroll", "value": 72, "shop_value": 108,
         "spell_enum": Spell.IRON_WILL},
        {"name": "嗜血斩卷轴", "item_type": "scroll", "value": 105, "shop_value": 158,
         "spell_enum": Spell.BLOODLETTING},
        {"name": "法力虹吸卷轴", "item_type": "scroll", "value": 88, "shop_value": 132,
         "spell_enum": Spell.MANA_SIPHON},
        {"name": "凤凰之焰卷轴", "item_type": "scroll", "value": 150, "shop_value": 225,
         "spell_enum": Spell.PHOENIX_FLAME},
        {"name": "守护之光卷轴", "item_type": "scroll", "value": 150, "shop_value": 225,
         "spell_enum": Spell.GUARDIAN_LIGHT},
        {"name": "盾墙卷轴", "item_type": "scroll", "value": 70, "shop_value": 105,
         "spell_enum": Spell.SHIELD_WALL},
        {"name": "战吼卷轴", "item_type": "scroll", "value": 100, "shop_value": 150,
         "spell_enum": Spell.WAR_CRY},
        {"name": "灼烧卷轴", "item_type": "scroll", "value": 62, "shop_value": 93,
         "spell_enum": Spell.SCORCH},
        {"name": "破甲击卷轴", "item_type": "scroll", "value": 100, "shop_value": 150,
         "spell_enum": Spell.ARMOR_BREAK},
        {"name": "冰封卷轴", "item_type": "scroll", "value": 125, "shop_value": 188,
         "spell_enum": Spell.FROST_PRISON},
        {"name": "奥术强化卷轴", "item_type": "scroll", "value": 135, "shop_value": 202,
         "spell_enum": Spell.ARCANE_EMPOWER},
        # ----- v17 新增 7 张（3 来自 deepseek_v4，4 来自 doubao_v5） -----
        {"name": "圣光护盾卷轴", "item_type": "scroll", "value": 78, "shop_value": 117,
         "spell_enum": Spell.SHIELD_OF_LIGHT},
        {"name": "雷霆一击卷轴", "item_type": "scroll", "value": 118, "shop_value": 177,
         "spell_enum": Spell.THUNDER_STRIKE},
        {"name": "生命虹吸卷轴", "item_type": "scroll", "value": 130, "shop_value": 195,
         "spell_enum": Spell.SIPHON_LIFE},
        {"name": "裂地击卷轴", "item_type": "scroll", "value": 108, "shop_value": 162,
         "spell_enum": Spell.SHATTER_STRIKE},
        {"name": "雷击卷轴", "item_type": "scroll", "value": 66, "shop_value": 99,
         "spell_enum": Spell.THUNDER_BOLT},
        {"name": "毒雾卷轴", "item_type": "scroll", "value": 86, "shop_value": 129,
         "spell_enum": Spell.VENOM_CLOUD},
        {"name": "圣光裁决卷轴", "item_type": "scroll", "value": 168, "shop_value": 252,
         "spell_enum": Spell.JUDGEMENT},
    ],
}

# 商店改按「名字」索引：合并三家内容后，硬编码下标极易漂移指向错的物品。
SHOP_ITEM_NAMES: List[Tuple[str, str]] = [
    ("potions", "小型生命药水"), ("potions", "中型生命药水"),
    ("potions", "大型生命药水"), ("potions", "魔法药剂"),
    ("potions", "大型魔法药剂"), ("potions", "旅行者补给"),
    ("potions", "全能药剂"),
    ("weapons", "匕首"), ("weapons", "短剑"), ("weapons", "长剑"),
    ("weapons", "法杖"), ("weapons", "学徒法杖"), ("weapons", "水晶法杖"),
    ("weapons", "猎人短弓"), ("weapons", "刺客短刃"), ("weapons", "破魔匕首"),
    ("weapons", "霜铁短剑"), ("weapons", "霜铁法杖"),
    ("weapons", "血纹匕首"), ("weapons", "血纹战斧"),
    ("weapons", "秘银长剑"), ("weapons", "秘银法杖"),
    ("armors", "布衣"), ("armors", "皮甲"), ("armors", "旅者斗篷"),
    ("armors", "丝质长袍"), ("armors", "鳞甲"),
    ("armors", "霜铁护甲"), ("armors", "血纹长袍"),
    ("armors", "秘银胸甲"), ("armors", "秘银兜帽"),
    ("scrolls", "火球冲击卷轴"), ("scrolls", "微光治疗卷轴"),
    ("scrolls", "强效治疗卷轴"), ("scrolls", "冰霜箭卷轴"),
    ("scrolls", "雷击卷轴"), ("scrolls", "灼烧卷轴"),
    ("scrolls", "横扫卷轴"), ("scrolls", "奥术飞弹卷轴"),
    ("scrolls", "盾墙卷轴"), ("scrolls", "圣光护盾卷轴"),
    ("scrolls", "破甲击卷轴"), ("scrolls", "毒雾卷轴"),
    ("scrolls", "裂地击卷轴"), ("scrolls", "冰封卷轴"),
]


def get_shop_inventory() -> List[Dict[str, Any]]:
    """按名字解析商店条目并深拷贝。

    深拷贝是必须的：模板里 job_restriction / damage_range / special 是容器，
    浅拷贝会让商店、掉落、背包共享同一份引用。
    """
    index = {(cat, t["name"]): t for cat, templates in ITEM_TEMPLATES.items()
             for t in templates}
    inventory: List[Dict[str, Any]] = []
    for cat, name in SHOP_ITEM_NAMES:
        template = index.get((cat, name))
        if template is not None:
            inventory.append(copy.deepcopy(template))
    return inventory


# =============== 敌人池 / 家族 / 特性 / 抗性 ===============

COMMON_ENEMIES = ["哥布林", "骷髅战士", "元素生物", "兽人", "暗影刺客",
                  "火焰蜥蜴", "地精掠夺者", "腐朽僵尸", "野生狼群", "剧毒蜘蛛",
                  "沼泽蛙人", "锈蚀傀儡", "盗墓贼", "荒原鬣狗", "枯木精", "迷雾幽魂",
                  "影狼", "腐沼巨蟾"]
ELITE_ENEMIES = ["巨魔首领", "石巨人守卫", "堕落骑士", "深渊蠕虫", "魔法构造体",
                 "精英兽人王", "暗影领主", "熔岩巨兽", "冰霜女王",
                 "雷霆巨像", "深渊主教", "霜狼王", "熔核机甲", "古墓守望者",
                 "蚀骨魔像", "幽冥执政官"]
RARE_ENEMIES = ["游荡骑士", "符文守卫", "沼泽巫医", "猎魔人残影", "水晶巨蝎",
                "荒原掠夺者首领", "秘法失控体", "月影猎豹", "赤瞳魔狼王"]

# 亡灵：圣光伤害 +50%
UNDEAD_ENEMIES = {"骷髅战士", "腐朽僵尸", "迷雾幽魂", "深渊主教",
                  "堕落骑士", "深渊蠕虫", "暗影领主", "古墓守望者",
                  "游荡骑士", "秘法失控体", "幽冥执政官"}

# 家族按名字确定性分配，同一只怪每次都是同一个特性（可复现）
ENEMY_FAMILIES: Dict[str, str] = {
    "哥布林": "swift", "地精掠夺者": "swift", "暗影刺客": "swift", "猎魔人残影": "swift",
    "野生狼群": "berserk", "荒原鬣狗": "berserk", "兽人": "berserk",
    "精英兽人王": "berserk", "火焰蜥蜴": "flame", "熔岩巨兽": "flame",
    "骷髅战士": "tough", "腐朽僵尸": "tough", "锈蚀傀儡": "tough",
    "石巨人守卫": "tough", "古墓守望者": "tough",
    "元素生物": "storm", "魔法构造体": "storm", "深渊主教": "flame",
    "迷雾幽魂": "caster", "冰霜女王": "frost", "秘法失控体": "storm",
    "巨魔首领": "charger", "熔核机甲": "flame", "雷霆巨像": "storm",
    "枯木精": "healer", "沼泽巫医": "healer",
    "深渊蠕虫": "regen", "霜狼王": "frost",
    "剧毒蜘蛛": "venom", "沼泽蛙人": "venom", "水晶巨蝎": "venom",
    "堕落骑士": "tough", "暗影领主": "swift", "游荡骑士": "tough",
    "盗墓贼": "swift", "符文守卫": "tough", "荒原掠夺者首领": "berserk",
    "月影猎豹": "swift",
    # v55 新敌人
    "影狼": "swift", "腐沼巨蟾": "venom", "蚀骨魔像": "tough",
    "幽冥执政官": "frost", "赤瞳魔狼王": "berserk",
}

# v18: 按名字赋予元素攻击，与「家族特性」正交（一只怪可以既狂暴又带火）。
# 这样元素反应变成双向博弈：敌人给你挂冻结，你再被火打会吃融化加成，
# 于是「主动清掉自己的冻结」变成一个有意义的操作。
ENEMY_ELEMENT: Dict[str, str] = {
    "火焰蜥蜴": "fire", "熔岩巨兽": "fire", "熔核机甲": "fire",
    "深渊主教": "fire",
    "冰霜女王": "ice", "霜狼王": "ice", "水晶巨蝎": "ice",
    "雷霆巨像": "lightning", "魔法构造体": "lightning", "元素生物": "lightning",
    "秘法失控体": "lightning", "迷雾幽魂": "shadow",
    # v55
    "影狼": "shadow", "腐沼巨蟾": "poison", "蚀骨魔像": "poison",
    "幽冥执政官": "shadow",
}

ENEMY_TRAITS: Dict[str, Dict[str, Any]] = {
    "swift":   {"name": "迅捷", "desc": "闪避 +12%，身形飘忽", "dodge": 0.12},
    "berserk": {"name": "狂暴", "desc": "血量低于 40% 时攻击 +25%",
                "berserk": True, "berserk_ratio": 0.40, "atk_bonus": 0.25},
    "tough":   {"name": "铁皮", "desc": "受到伤害 -15%", "dmg_reduction": 0.15},
    "caster":  {"name": "施法", "desc": "每 3 回合放一次无视护甲的法术", "caster": True},
    "regen":   {"name": "再生", "desc": "每回合恢复 4% 最大生命", "regen_ratio": 0.04},
    "venom":   {"name": "剧毒", "desc": "命中后给你挂 2 回合中毒", "venom": 3},
    "charger": {"name": "蓄力", "desc": "每 3 回合蓄力，下一击伤害翻倍", "charger": True},
    "healer":  {"name": "自愈", "desc": "残血时自我治疗，需要抢伤害", "healer": True},
    # v18: 元素化攻击。没有元素攻击时，元素反应表只有玩家能触发
    # （火打冻结永远要玩家自己先冰再火），雷/冰反应实际是死机制。
    "flame":   {"name": "烈焰", "desc": "火系攻击，会给你挂灼烧", "element": "fire"},
    "frost":   {"name": "霜寒", "desc": "冰系攻击，会给你挂冻结", "element": "ice"},
    "storm":   {"name": "雷暴", "desc": "雷系攻击，会给你挂感电", "element": "lightning"},
}

# 元素攻击给玩家挂什么标记（玩家可主动利用 / 必须规避）
ELEMENT_STATUS = {
    "fire": ("灼烧", "dot", 4, 2),
    "ice": ("冻结", "chill", 0, 2),
    "lightning": ("感电", "shock", 0, 2),
    # v57：补齐 v55 新元素——敌人攻击挂的状态要能落表
    "shadow": ("暗蚀", "dot", 3, 2),
    "poison": ("中毒", "dot", 5, 2),
}

# 元素抗性 / 弱点：<1 抗性，>1 弱点
ENEMY_RESISTS: Dict[str, Dict[str, float]] = {
    "熔岩巨兽": {"fire": 0.25, "ice": 1.40},
    "火焰蜥蜴": {"fire": 0.50, "ice": 1.25},
    "冰霜女王": {"ice": 0.35, "fire": 1.40},
    "石巨人守卫": {"physical": 0.85},
    "雷霆巨像": {"lightning": 0.40, "physical": 1.10},
    "熔核机甲": {"fire": 0.40, "lightning": 1.20},
    "元素生物": {"fire": 0.70, "ice": 0.70},
    "水晶巨蝎": {"physical": 0.90, "lightning": 1.15},
    "月影猎豹": {"shadow": 0.50, "holy": 1.20},
    "蚀骨魔像": {"physical": 0.75, "poison": 0.20, "holy": 1.40},
    "幽冥执政官": {"shadow": 0.30, "holy": 1.50, "physical": 1.10},
    "影狼": {"shadow": 0.50, "fire": 1.20},
    "腐沼巨蟾": {"poison": 0.20, "lightning": 1.25},
}


def trait_for_name(name: str) -> str:
    """确定性分配：同名怪永远是同一个特性，便于复现与测试。"""
    family = ENEMY_FAMILIES.get(name)
    if family in ENEMY_TRAITS:
        return family
    keys = list(ENEMY_TRAITS.keys())
    return keys[sum(ord(c) for c in name) % len(keys)]


# =============== 套装 ===============

SET_NAMES = {"frostiron": "霜铁", "bloodrune": "血纹", "mithril": "秘银",
             "dragonheart": "龙魂"}

# 只有武器 + 护甲两个槽位，因此统一按「2 件」触发
SET_BONUSES: Dict[str, Dict[str, Any]] = {
    "frostiron": {"name": "霜铁", "desc": "冰系法术伤害 +25%，暴击 +5%",
                  "special": {"spell_ice": 0.25, "crit": 0.05}},
    "bloodrune": {"name": "血纹", "desc": "吸血 +8%，暴击伤害 +20%",
                  "special": {"lifesteal": 0.08, "crit_damage": 0.20}},
    "mithril":   {"name": "秘银", "desc": "法术耗蓝 -10%，每回合回蓝 +2",
                  "special": {"mp_discount": 0.10, "mp_regen": 2}},
    # v55: 龙魂 —— 元素输出向终局套装
    "dragonheart": {"name": "龙魂", "desc": "火系法伤 +15%，暴击 +5%，每回合回蓝 +1",
                    "special": {"spell_fire": 0.15, "crit": 0.05, "mp_regen": 1}},
}

SPECIAL_LABELS = {
    "crit": "暴击", "crit_damage": "暴伤", "dodge": "闪避",
    "lifesteal": "吸血", "thorns": "荆棘", "mp_regen": "回蓝",
    "spell_dmg": "法伤", "spell_ice": "冰伤", "spell_fire": "火伤",
    "spell_lightning": "雷伤", "spell_holy": "圣伤", "spell_shadow": "暗伤",
    "spell_poison": "毒伤", "spell_physical": "武伤",
    "mp_discount": "减耗", "damage_taken": "承伤",
}


def describe_special(special: Optional[Dict[str, float]]) -> str:
    if not special:
        return ""
    parts = []
    for key, val in special.items():
        label = SPECIAL_LABELS.get(key, key)
        if key in ("mp_regen",):
            parts.append(f"{label}+{int(val)}")
        else:
            parts.append(f"{label}+{int(val * 100)}%")
    return "[" + ",".join(parts) + "]"


SAVE_FILE = "rpg_save_hybrid.json"
LEGACY_SAVE_FILES = ("rpg_save.json",)
SAVE_VERSION = 4
MIN_COMPAT_SAVE_VERSION = 1


# =============== 全程留痕日志（v27） ===============

class SessionRecorder:
    """把一局游戏的全部输入输出写进 logs/ 下两个文件。

    用法：
        SessionRecorder.start()     # 开局
        SessionRecorder.stop()      # 收尾（关文件）
        SessionRecorder.note("x")   # 手动标记（里程碑 / 异常）

    所有方法都是**尽力而为**：IO 出错只记一条 stderr，绝不抛给游戏。
    玩家不该因为磁盘满了就玩不下去。
    """

    enabled: bool = True
    _jsonl = None
    _text = None
    _path_jsonl: Optional[str] = None
    _path_text: Optional[str] = None
    _t0: float = 0.0
    _seq: int = 0

    # ---- 保留策略 ----
    # 环境变量 RPG_NOLOG=1 可整体关掉（夜间验证那种跑法不需要留痕）。
    KEEP_SESSIONS = 40        # 只保留最近 40 局，更早的删掉
    MAX_BYTES = 8 * 1024 * 1024   # 单个日志超过 8MB 就不再写

    @classmethod
    def _prune(cls, log_dir: str) -> None:
        """删掉最旧的对局日志，只留最近 KEEP_SESSIONS 组。

        每局写两个文件（.jsonl / .txt），按文件名里的时间戳成对删除。
        """
        try:
            names = [n for n in os.listdir(log_dir)
                     if n.startswith("session_")
                     and (n.endswith(".jsonl") or n.endswith(".txt"))]
            # 按「时间戳部分」分组
            groups: Dict[str, List[str]] = {}
            for n in names:
                key = n.rsplit(".", 1)[0]
                groups.setdefault(key, []).append(n)
            if len(groups) <= cls.KEEP_SESSIONS:
                return
            ordered = sorted(groups)
            for key in ordered[:len(ordered) - cls.KEEP_SESSIONS]:
                for n in groups[key]:
                    try:
                        os.remove(os.path.join(log_dir, n))
                    except OSError:
                        pass
        except OSError:
            pass

    @classmethod
    def start(cls, tag: str = "") -> None:
        """开新局日志。同一天多局会各自独立成文件（带时分数）。"""
        if not cls.enabled or os.environ.get("RPG_NOLOG"):
            return
        cls.stop()
        try:
            import datetime
            now = datetime.datetime.now()
            stamp = now.strftime("%Y%m%d_%H%M%S")
            log_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                                   "logs")
            os.makedirs(log_dir, exist_ok=True)
            cls._prune(log_dir)
            suffix = ("_" + tag) if tag else ""
            cls._path_jsonl = os.path.join(log_dir, f"session_{stamp}{suffix}.jsonl")
            cls._path_text = os.path.join(log_dir, f"session_{stamp}{suffix}.txt")
            cls._jsonl = open(cls._path_jsonl, "w", encoding="utf-8")
            cls._text = open(cls._path_text, "w", encoding="utf-8")
            cls._t0 = time.time()
            cls._seq = 0
            cls._text.write(f"# 文本 RPG 对局日志 {now:%Y-%m-%d %H:%M:%S}\n")
            cls._text.write(f"# 结构化版本: {os.path.basename(cls._path_jsonl)}\n\n")
            cls._text.flush()
            cls._write("session_start", {"jsonl": cls._path_jsonl})
        except Exception as e:      # noqa: BLE001 —— 日志失败绝不打断游戏
            print(f"[日志] 无法开启对局日志: {e}", file=sys.stderr)
            cls._jsonl = cls._text = None

    @classmethod
    def stop(cls) -> None:
        if cls._jsonl is None and cls._text is None:
            return
        try:
            cls._write("session_end", {})
        except Exception:
            pass
        for f in (cls._jsonl, cls._text):
            try:
                if f:
                    f.flush()
                    f.close()
            except Exception:
                pass
        cls._jsonl = cls._text = None

    @property
    def active(cls) -> bool:
        return cls._jsonl is not None

    @classmethod
    def _write(cls, event: str, data: Dict[str, Any]) -> None:
        if cls._jsonl is None:
            return
        # 单局日志有上限：跑几百小时的机器人模拟不该把磁盘吃满。
        # 超限后静默停止记录（游戏继续，只是不再留痕）。
        try:
            if cls._jsonl.tell() > cls.MAX_BYTES:
                cls._jsonl = cls._text = None
                return
        except Exception:
            pass
        cls._seq += 1
        rec = {
            "seq": cls._seq,
            "t": round(time.time() - cls._t0, 3),
            "event": event,
        }
        rec.update(data)
        cls._jsonl.write(json.dumps(rec, ensure_ascii=False) + "\n")
        cls._jsonl.flush()

    @classmethod
    def note(cls, text: str, **extra) -> None:
        """人类可读的一行（同时进 jsonl，便于和机器事件对齐）。"""
        if cls._jsonl is None:
            return
        try:
            cls._write("note", {"text": text, **extra})
            cls._text.write(f"[{time.time() - cls._t0:7.2f}s] {text}\n")
            cls._text.flush()
        except Exception:
            pass

    @classmethod
    def log_output(cls, kind: str, message: str) -> None:
        """界面输出（display_message / display_formatted 等）。"""
        if cls._jsonl is None:
            return
        try:
            cls._write("output", {"kind": kind, "text": message})
            # 纯文本版去掉 ANSI 颜色码，否则拿它 grep 会满屏 ESC
            clean = re.sub(r"\033\[[0-9;?]*[a-zA-Z]", "", str(message))
            for line in clean.split("\n"):
                cls._text.write(f"[{time.time() - cls._t0:7.2f}s] {line}\n")
            cls._text.flush()
        except Exception:
            pass

    @classmethod
    def log_input(cls, kind: str, prompt: str, raw: Any,
                  normalized: Any = None) -> None:
        """玩家输入。raw 是按键原样，normalized 是归一后的选项。"""
        if cls._jsonl is None:
            return
        try:
            cls._write("input", {"kind": kind, "prompt": str(prompt),
                                 "raw": raw, "normalized": normalized})
            cls._text.write(f"[{time.time() - cls._t0:7.2f}s] "
                            f">>> {prompt} = {normalized!r}"
                            f"{' (按键 ' + repr(raw) + ')' if raw != normalized else ''}\n")
            cls._text.flush()
        except Exception:
            pass

    @classmethod
    def log_state(cls, label: str, state: Dict[str, Any]) -> None:
        """关键状态快照（等级/血量/金币/位置），用于复盘时定位。"""
        if cls._jsonl is None:
            return
        try:
            cls._write("state", {"label": label, **state})
        except Exception:
            pass


# =============== 控制台 UI（可插拔） ===============

class ConsoleUI:
    """输入/输出的统一出口。**不含任何具体实现**。

    重构动机（v27）：原版和 2D 版各自复制了一份 5000 行的游戏逻辑，
    两版靠「同一套测试跑两遍」防漂移。评审提了两轮：「测两遍」发现不了
    「两遍都没测到的地方」——`python -m` 的 NameError 就是这么活了几小时的。

    现在逻辑只在 core.py 一份。界面差异通过两个钩子表达：

        ConsoleUI.presenter  —— 谁负责真输入输出
        ConsoleUI.on_event   —— 游戏事件回调（2D 版用它驱动 HUD）

    core.py 自己不知道有没有 2D 界面。
    """

    # 真正的输入输出实现。默认 `LinePresenter`（逐行打印）。
    presenter = None
    # 界面事件钩子对象：定义 begin_battle / sync_battle / end_battle /
    # sync_world 中的任意几个方法即可，没有的方法就是空操作。
    on_event = None
    # 是否固定版面模式。core 只在一个地方读它（Esc 的语义），
    # 其余差异全部走 presenter / on_event。
    mode_2d = False
    # display_map 每帧都调用，用它去重，避免日志被地图刷屏
    _last_map_pos = None

    @classmethod
    def emit(cls, event, *args, **kwargs):
        """向界面广播一个事件。没接钩子时是空操作。

        刻意做成「查找方法、没有就跳过」而不是「要求钩子实现全部方法」：
        2D 版只关心战斗与地图同步，将来别的界面可能只关心别的。
        """
        cb = cls.on_event
        if cb is None:
            return
        fn = getattr(cb, event, None)
        if fn is not None:
            fn(*args, **kwargs)

    # ----- 以下六个方法是**转发**，实现由 presenter 提供 -----
    # 保持与旧版同名同签名，五千行调用点一行都不用改。

    @classmethod
    def display_message(cls, message, style=""):
        SessionRecorder.log_output("message", message)
        cls.presenter.display_message(message, style)

    @classmethod
    def display_formatted(cls, title, items):
        SessionRecorder.log_output("formatted", title + ": " + " / ".join(
            str(x) for x in (items or [])))
        cls.presenter.display_formatted(title, items)

    # ----- 列表条目的着色辅助 -----
    #
    # 列表里哪些能用、哪些用不了，靠颜色一眼分辨比读括号文字快得多。
    # 但颜色只在**交互式终端**有意义：日志文件、重定向、测试都不该有 ANSI。
    # Palette.paint 在非 TTY 下自动退化，所以这里可以直接用。

    @classmethod
    def paint_item_line(cls, text, style):
        """给列表条目上色。style 为空则原样返回。"""
        return Palette.paint(text, style) if style else text

    @classmethod
    def item_style_for_scroll(cls, scroll, player):
        """卷轴的可用性着色。

        已学会 -> dim（灰，提示重复学没意义）
        职业不符 -> bad（红，完全不能用）
        可学 -> good（绿）
        """
        try:
            spell = scroll.spell_enum
            if spell in player.spells:
                return "dim"
            jobs = get_spell_jobs(spell)
            if jobs and player.job not in jobs:
                return "bad"
            return "good"
        except Exception:
            return ""

    @classmethod
    def item_style_for_equipment(cls, item, player):
        """装备的可用性着色：职业不符标红，其它按对比标记。"""
        try:
            if not item.can_equip(player.job):
                return "bad"
        except Exception:
            pass
        return ""

    @classmethod
    def display_map(cls, game_map, player_pos):
        # 地图每帧都画，逐帧记会把日志淹掉。只在位置变化时记一行。
        try:
            pos = tuple(player_pos)
            if pos != cls._last_map_pos:
                cls._last_map_pos = pos
                SessionRecorder.log_output("map", f"位置 {pos}")
        except Exception:
            pass
        cls.presenter.display_map(game_map, player_pos)

    @classmethod
    def get_choice(cls, prompt, valid_options, max_retries=None):
        result = cls.presenter.get_choice(prompt, valid_options, max_retries)
        # 记录「问了什么、允许什么、答了什么」——排查「按键无反应」
        # 时这三样缺一不可。
        SessionRecorder.log_input("choice", prompt, result, result)
        return result

    @classmethod
    def get_int(cls, prompt, min_val=1, max_val=10,
                max_retries=None, cancel_ok=True):
        result = cls.presenter.get_int(prompt, min_val, max_val,
                                       max_retries, cancel_ok)
        SessionRecorder.log_input("int", prompt, result, result)
        return result

    @classmethod
    def get_text(cls, prompt=""):
        result = cls.presenter.get_text(prompt)
        SessionRecorder.log_input("text", prompt, result, result)
        return result


# =============== 默认 presenter（逐行终端） ===============

class LinePresenter:
    """最朴素的输入输出：一行行打印，回车确认。原版行为就是它。"""

    mode_2d = False

    def display_message(self, message, style=""):
        print(Palette.paint(message, style) if style else message)

    def display_formatted(self, title, items):
        """条目由调用方自行编号；这里只负责标题与逐行输出。

        历史缺陷：旧版这里会再加一层 "N. "，导致输出 "1. 1. 灼烧"。
        """
        print(Palette.paint(chr(10) + "=== " + title + " ===", "title"))
        for item in items:
            print(item)

    def display_map(self, game_map, player_pos):
        game_map.render(player_pos, GameConstants.MAP_VIEW_RADIUS)

    def get_choice(self, prompt, valid_options, max_retries=None):
        retries = max_retries if max_retries is not None else 10
        for _ in range(retries):
            try:
                raw = input(prompt).strip().lower()
            except (EOFError, KeyboardInterrupt):
                return None
            if raw in valid_options:
                return raw
            if raw == "" and len(valid_options) == 1:
                return valid_options[0]
            print("无效输入，请重试。")
        return None

    def get_int(self, prompt, min_val=1, max_val=10,
                max_retries=None, cancel_ok=True):
        retries = max_retries if max_retries is not None else 10
        for _ in range(retries):
            try:
                raw = input(prompt).strip()
            except (EOFError, KeyboardInterrupt):
                return None
            if raw == "":
                if cancel_ok:
                    return None
                print("请输入 " + str(min_val) + "-" + str(max_val) + " 之间的数字。")
                continue
            try:
                val = int(raw)
            except ValueError:
                print("请输入数字。")
                continue
            if min_val <= val <= max_val:
                return val
            print("请输入 " + str(min_val) + "-" + str(max_val) + " 之间的数字。")
        return None

    def get_text(self, prompt=""):
        try:
            return input(prompt).strip()
        except (EOFError, KeyboardInterrupt):
            return ""


ConsoleUI.presenter = LinePresenter()

# =============== 伤害计算 ===============

class DamageCalculator:
    @staticmethod
    def calculate_damage(attack: int, defense: int) -> int:
        if defense <= 0:
            reduction = 0.0
        else:
            reduction = (defense / (defense + GameConstants.DEFENSE_SCALING_FACTOR)
                         * GameConstants.MAX_DAMAGE_REDUCTION)
        return max(1, int(attack * (1 - reduction)))


# =============== 战斗者基类 ===============

class Combatant:
    """统一战斗者。

    关键约束：本类**不打印任何 UI**。旧版把闪避判定和 display_message 塞进
    take_damage，导致域模型依赖控制台、事件/测试无法复用。本版把闪避上移到
    攻击方流程，伤害修正走 modify_damage_taken 钩子。
    """

    def __init__(self, name: str, hp: int, mp: int, atk: int, defense: int):
        self.name = name
        self.HP_MAX = hp
        self.MP_MAX = mp
        self.HP = hp
        self.MP = mp
        self.ATK = atk
        self.DEF = defense
        self.effects: List[StatusEffect] = []

    # ----- 状态施加 -----

    def add_effect(self, effect: StatusEffect) -> None:
        """同名同类型不叠加，取更强 / 更久。防止连续施法把倍率叠到爆。"""
        for existing in self.effects:
            if existing.name == effect.name and existing.kind == effect.kind:
                if effect.kind == "buff":
                    existing.value_pct = max(existing.value_pct, effect.value_pct)
                elif effect.kind == "debuff":
                    existing.value_pct = max(existing.value_pct, effect.value_pct)
                elif effect.kind == "dot":
                    existing.value = max(existing.value, effect.value)
                existing.duration = max(existing.duration, effect.duration)
                existing.added_this_turn = True
                return
        self.effects.append(effect)

    def has_kind(self, kind: str) -> bool:
        return any(e.kind == kind for e in self.effects)

    def consume_effect(self, kind: str) -> int:
        """按类型清空（元素反应消耗状态用），返回被移除项的强度总和。"""
        removed = 0
        keep = []
        for e in self.effects:
            if e.kind == kind:
                removed += e.value
            else:
                keep.append(e)
        self.effects = keep
        return int(removed)

    def remaining_dot(self) -> int:
        return sum(max(1, e.value) * max(0, e.duration)
                   for e in self.effects if e.kind == "dot")

    def is_stunned(self) -> bool:
        return self.has_kind("stun")

    def consume_stun(self) -> bool:
        for e in self.effects:
            if e.kind == "stun":
                e.duration -= 1
                if e.duration <= 0:
                    self.effects.remove(e)
                return True
        return False

    # ----- 结算 -----

    def _status_multiplier(self, stat: str) -> float:
        total = 1.0
        for e in self.effects:
            if e.stat == stat and e.kind in ("buff", "debuff"):
                total += e.value_pct if e.kind == "buff" else -e.value_pct
        return max(0.1, total)

    def process_effects(self) -> Tuple[int, List[str]]:
        """回合结束时结算：DOT 伤害 + 倒计时 + 移除到期项。

        added_this_turn 保证施加当回合既不结算也不倒计时 —— 否则描述写
        「3 回合」，实际只生效 2 回合，玩家会觉得被骗。
        返回 (本回合 DOT 总伤害, 到期状态名列表)。
        """
        dot_damage = 0
        expired: List[str] = []
        alive: List[StatusEffect] = []
        for e in self.effects:
            if e.kind == "stun":
                # 定身由 consume_stun 独占计数（敌人回合开始时消耗一次）。
                # 这里若也倒计时，duration≥2 的眩晕会被扣两次。
                alive.append(e)
                continue
            if e.added_this_turn:
                e.added_this_turn = False
                alive.append(e)
                continue
            if e.kind == "dot":
                dot_damage += max(1, e.value)
            e.duration -= 1
            if e.duration > 0:
                alive.append(e)
            else:
                expired.append(e.name)
        self.effects = alive
        if dot_damage > 0:
            self.HP = max(0, self.HP - dot_damage)
        return dot_damage, expired

    def get_effects_str(self) -> str:
        if not self.effects:
            return ""
        return " ".join(e.get_description() for e in self.effects)

    # ----- 基础战斗（无 UI） -----

    def modify_damage_taken(self, actual: int) -> int:
        """受伤后的最终修正钩子（减伤 / 易伤 / 契约）。子类覆盖。"""
        return actual

    def take_damage(self, amount: int, ignore_defense: bool = False) -> int:
        """纯计算：算防御 → 扣血 → 返回实际伤害。不打印、不掷闪避。

        ignore_defense=True 用于敌人的法术伤害：意图文案明确写了
        「无视护甲」，如果这里照常减伤，玩家基于错误信息做的
        格挡/开盾决策就是错的。格挡等 modify_damage_taken 的修正仍然生效。
        """
        if ignore_defense:
            actual = max(0, self.modify_damage_taken(max(1, amount)))
        else:
            _, defense = self.calculate_stats()
            actual = DamageCalculator.calculate_damage(max(1, amount), defense)
            actual = max(0, self.modify_damage_taken(actual))
        self.HP = max(0, self.HP - actual)
        return actual

    def heal(self, amount: int) -> int:
        old = min(max(self.HP, 0), self.HP_MAX)
        self.HP = min(self.HP_MAX, old + max(0, amount))
        return self.HP - old

    def restore_mp(self, amount: int) -> int:
        old = min(max(self.MP, 0), self.MP_MAX)
        self.MP = min(self.MP_MAX, old + max(0, amount))
        return self.MP - old

    def calculate_stats(self) -> Tuple[int, int]:
        return (max(1, int(self.ATK * self._status_multiplier("ATK"))),
                max(0, int(self.DEF * self._status_multiplier("DEF"))))

    def get_dodge_rate(self) -> float:
        return 0.0


# =============== 玩家角色 ===============

class Character(Combatant):
    _JOB_GROWTH = {
        "warrior": {
            "initial": ((48, 58), (14, 20), (10, 14), (7, 11)),
            # v54 平衡：升级增量随等级小幅递增（level_up 里 +level//2），
            # 对冲敌人的平方成长，避免 Lv7 后被碾压。
            "level_up": ((7, 12), (5, 10), (2, 4), (2, 4)),
        },
        "mage": {
            "initial": ((32, 42), (36, 48), (6, 10), (4, 6)),
            "level_up": ((6, 11), (10, 20), (1, 3), (2, 3)),
        },
    }

    def __init__(self, name: str, job: str, verbose: bool = True):
        self.job = job
        self.level = 1
        self.exp = 0
        self.exp_to_next = self._calculate_exp_requirement()
        self.gold = GameConstants.STARTING_GOLD
        self.inventory: Dict[str, List["Item"]] = {
            "potions": [], "scrolls": [], "weapons": [], "armors": []}
        self.spells: List[Spell] = []
        growth = self._JOB_GROWTH[job]["initial"]
        hp = random.randint(*growth[0])
        mp = random.randint(*growth[1])
        atk = random.randint(*growth[2])
        defense = random.randint(*growth[3])
        super().__init__(name, hp, mp, atk, defense)
        self.spells = get_spells_for_level(job, 0)
        # v17: 天赋
        self.talents: Dict[str, int] = {"battle": 0, "survival": 0, "focus": 0}
        self.talent_points = 0
        # v17: 契约
        self.contract: Optional[Dict[str, Any]] = None
        if verbose:
            ConsoleUI.display_message(f"创建了{JOB_NAMES.get(job, job)}: {name}")
            ConsoleUI.display_message(f"HP: {self.HP}/{self.HP_MAX}, MP: {self.MP}/{self.MP_MAX}")
            ConsoleUI.display_message(f"ATK: {self.ATK}, DEF: {self.DEF}")
            ConsoleUI.display_message(f"Gold: {self.gold}")

    def _calculate_exp_requirement(self) -> int:
        return int(GameConstants.EXP_BASE * (self.level ** GameConstants.EXP_EXPONENT))

    def gain_exp(self, amount: int):
        """while 循环支持连升多级。"""
        self.exp += amount
        ConsoleUI.display_message(f"获得了 {amount} 经验值 ({self.exp}/{self.exp_to_next})")
        while self.exp >= self.exp_to_next:
            self.level_up()

    def add_gold(self, amount: int) -> int:
        self.gold += amount
        return amount

    def spend_gold(self, amount: int) -> bool:
        if self.gold < amount:
            return False
        self.gold -= amount
        ConsoleUI.display_message(f"花费了 {amount} 金币 (剩余: {self.gold})")
        return True

    def level_up(self):
        self.level += 1
        SessionRecorder.note(f"升级到 Lv.{self.level}（{self.name}）")
        self.exp = max(0, self.exp - self.exp_to_next)
        self.exp_to_next = self._calculate_exp_requirement()
        growth = self._JOB_GROWTH[self.job]["level_up"]
        # v54 平衡：升级增量随等级小幅递增，对冲敌人平方成长
        quad = self.level // 2
        hp_gain = random.randint(*growth[0]) + quad
        mp_gain = random.randint(*growth[1])
        atk_gain = random.randint(*growth[2]) + self.level // 3
        def_gain = random.randint(*growth[3])
        self.HP_MAX += hp_gain
        self.MP_MAX += mp_gain
        self.ATK += atk_gain
        self.DEF += def_gain
        self.HP = self.HP_MAX
        self.MP = self.MP_MAX
        self.talent_points += GameConstants.TALENT_POINTS_PER_LEVEL
        expected = get_spells_for_level(self.job, self.level)
        for sp in expected:
            if sp not in self.spells:
                self.spells.append(sp)
                ConsoleUI.display_message(f"习得新法术: {SPELL_BOOK[sp]['name']}")
        ConsoleUI.display_message(f"升级了! 现在 {self.level} 级")
        ConsoleUI.display_message(f"HP: {self.HP}/{self.HP_MAX} (+{hp_gain})")
        ConsoleUI.display_message(f"MP: {self.MP}/{self.MP_MAX} (+{mp_gain})")
        ConsoleUI.display_message(f"ATK: {self.ATK} (+{atk_gain}), DEF: {self.DEF} (+{def_gain})")
        if self.talent_points > 0:
            ConsoleUI.display_message(
                Palette.paint(f"获得 {GameConstants.TALENT_POINTS_PER_LEVEL} 点天赋"
                              f"（待分配 {self.talent_points}）", "xp"))
            self.choose_talent()

    # ----- 天赋（doubao_v5） -----

    _TALENT_INFO = {
        "battle": "战斗系：ATK +1/点，暴击 +2%/点",
        "survival": "生存系：最大生命 +8/点，闪避 +2%/点",
        "focus": "专精系：战士武器加成 +4%/点（空手 +2 ATK/点）；法师法伤 +8%/点、耗蓝 -2%/点",
    }

    def choose_talent(self) -> None:
        if self.talent_points <= 0:
            return
        while self.talent_points > 0:
            ConsoleUI.display_message(Palette.paint(
                f"\n=== 天赋抉择（剩余 {self.talent_points} 点）===", "title"))
            for i, (key, desc) in enumerate(self._TALENT_INFO.items(), 1):
                ConsoleUI.display_message(f"{i}. {desc}（已投 {self.talents.get(key, 0)} 点）")
            ConsoleUI.display_message("4. 稍后再选")
            c = ConsoleUI.get_choice("选择(1-4): ", ["1", "2", "3", "4"])
            if c is None or c == "4" or c not in ("1", "2", "3"):
                return
            key = list(self._TALENT_INFO)[int(c) - 1]
            self.talents[key] = self.talents.get(key, 0) + 1
            self.talent_points -= 1
            if key == "survival":
                self.HP_MAX += 8
                self.HP += 8
            ConsoleUI.display_message(f"天赋已投入：{self._TALENT_INFO[key]}")
            if self.talent_points <= 0:
                return
            again = ConsoleUI.get_choice("继续分配天赋? (y/n): ", ["y", "n"])
            if again != "y":
                return

    def talent_special(self, key: str) -> float:
        battle = self.talents.get("battle", 0)
        focus = self.talents.get("focus", 0)
        if key == "crit":
            return battle * 0.02
        if key == "spell_dmg":
            # v54 平衡：6% -> 8%，抬高法师法伤天花板
            return focus * 0.08
        if key == "mp_discount":
            return focus * 0.02
        return 0.0


class PlayerCharacter(Character):
    _CATEGORY_DISPLAY = {"weapons": "武器", "armors": "护甲"}

    def __init__(self, name: str, job: str, verbose: bool = True):
        super().__init__(name, job, verbose)
        self.weapon: "Weapon" = EmptyWeapon()
        self.armor: "Armor" = EmptyArmor()
        # v18: 法术冷却。键是 Spell，值是「可再次施放的回合号」。
        # 只存在于战斗内，不进存档 —— 战斗状态本来就不跨存档。
        self.spell_ready_round: Dict[Spell, int] = {}

    # ----- 法术冷却 -----

    def spell_cooldown_left(self, spell_enum: Spell, round_no: int) -> int:
        """距离可再次施放还差几回合。0 表示现在就能放。"""
        ready = self.spell_ready_round.get(spell_enum, 0)
        return max(0, ready - round_no)

    def mark_spell_cast(self, spell_enum: Spell, round_no: int) -> None:
        cooldown = int(SPELL_BOOK.get(spell_enum, {}).get("cooldown", 0))
        if cooldown > 0:
            self.spell_ready_round[spell_enum] = round_no + cooldown + 1
        else:
            self.spell_ready_round[spell_enum] = 0

    def reset_spell_cooldowns(self) -> None:
        self.spell_ready_round.clear()

    # ----- 背包 -----

    def can_add_item(self, category: str) -> bool:
        limit = GameConstants.INVENTORY_LIMITS.get(category)
        return limit is not None and len(self.inventory[category]) < limit

    def add_item(self, item: "Item") -> bool:
        cat = item.get_category()
        if not self.can_add_item(cat):
            return False
        self.inventory[cat].append(item)
        return True

    # ----- 装备 -----

    def _equip(self, item: Any, slot: str, category: str, empty_cls: type) -> bool:
        if not item.can_equip(self.job):
            ConsoleUI.display_message(f"{JOB_NAMES.get(self.job, self.job)}无法装备{item.name}")
            return False
        current = getattr(self, slot)
        display = self._CATEGORY_DISPLAY.get(category, category)
        if not isinstance(current, empty_cls):
            if not self.can_add_item(category):
                ConsoleUI.display_message(f"{display}背包已满，无法卸下当前装备！")
                return False
            self.add_item(current)
        setattr(self, slot, item)
        ConsoleUI.display_message(f"已装备 {item.name}")
        return True

    def _unequip(self, slot: str, category: str, empty_cls: type) -> bool:
        display = self._CATEGORY_DISPLAY.get(category, category)
        current = getattr(self, slot)
        if isinstance(current, empty_cls):
            ConsoleUI.display_message(f"未装备{display}，无需卸下")
            return False
        if not self.can_add_item(category):
            ConsoleUI.display_message(f"{display}背包已满，无法卸下装备！")
            return False
        self.add_item(current)
        setattr(self, slot, empty_cls())
        ConsoleUI.display_message(f"已卸下{display}")
        return True

    def equip_weapon(self, weapon: "Weapon") -> bool:
        return self._equip(weapon, "weapon", "weapons", EmptyWeapon)

    def equip_armor(self, armor: "Armor") -> bool:
        return self._equip(armor, "armor", "armors", EmptyArmor)

    def unequip_weapon(self) -> bool:
        return self._unequip("weapon", "weapons", EmptyWeapon)

    def unequip_armor(self) -> bool:
        return self._unequip("armor", "armors", EmptyArmor)

    # ----- 属性 -----

    def calculate_stats(self) -> Tuple[int, int]:
        atk = int((self.ATK + self.weapon.ATK) * self._status_multiplier("ATK"))
        defense = int((self.DEF + self.armor.DEF) * self._status_multiplier("DEF"))
        return max(1, atk), max(0, defense)

    def set_pieces(self) -> Dict[str, int]:
        counts: Dict[str, int] = {}
        for equip in (self.weapon, self.armor):
            sid = getattr(equip, "set_id", None)
            if sid:
                counts[sid] = counts.get(sid, 0) + 1
        return counts

    def active_sets(self) -> List[Dict[str, Any]]:
        return [{"id": sid, **SET_BONUSES[sid]} for sid, n in self.set_pieces().items()
                if n >= 2 and sid in SET_BONUSES]

    def get_special(self, key: str) -> float:
        """汇总：武器/护甲词条 + 已激活套装 + 天赋。"""
        total = 0.0
        for equip in (self.weapon, self.armor):
            total += getattr(equip, "special", {}).get(key, 0.0)
        for active in self.active_sets():
            total += active["special"].get(key, 0.0)
        total += self.talent_special(key)
        return total

    def get_dodge_rate(self) -> float:
        return min(0.6, self.get_special("dodge") + self.talents.get("survival", 0) * 0.02)

    def get_dodge_bonus(self) -> float:
        return self.talents.get("survival", 0) * 0.02

    def get_crit_rate(self) -> float:
        return min(0.75, self.get_special("crit"))

    def crit_multiplier(self) -> float:
        return BalanceConstants.CRIT_MULTIPLIER + self.get_special("crit_damage")

    def get_total_atk(self) -> int:
        atk, _ = self.calculate_stats()
        atk += self.talents.get("battle", 0)
        if self.job == "warrior" and not isinstance(self.weapon, EmptyWeapon):
            bonus = (BalanceConstants.WARRIOR_WEAPON_ATK_BONUS
                     + self.talents.get("focus", 0) * 0.04)
            return int(atk * bonus)
        # v54 平衡：专精系战士空手时的基础收益（原先空手收益为 0）
        if self.job == "warrior":
            atk += self.talents.get("focus", 0) * 2
        return atk

    def get_physical_damage(self) -> Tuple[int, int]:
        """普通攻击区间。

        旧版空手时直接返回武器的 (1,2)，面板 ATK 再高也只有 1-2 点伤害。
        本版：以 total_atk 为中心，按武器区间宽度对称展宽，均值不变。
        """
        total_atk = self.get_total_atk()
        base_min = max(1, total_atk - 2)
        base_max = total_atk + 2
        if isinstance(self.weapon, EmptyWeapon):
            return base_min, base_max
        w_min, w_max = self.weapon.damage_range
        if w_max <= w_min:
            return base_min, base_max
        spread = (w_max - w_min) // 2
        return max(1, base_min - spread), base_max + spread

    def spell_power_multiplier(self, element: Optional[str]) -> float:
        mult = 1.0 + self.get_special("spell_dmg")
        if element:
            mult += self.get_special(f"spell_{element}")
        if self.contract:
            mult += self.contract.get("spell_mult", 0.0)
        return mult

    def mp_cost_ratio(self) -> float:
        """套装/天赋带来的法耗折扣（与法师职业折扣相乘）。"""
        return max(0.5, 1.0 - self.get_special("mp_discount"))

    def modify_damage_taken(self, actual: int) -> int:
        """承伤修正：契约 + 格挡。都在域模型内完成，不打印。

        v18: 格挡改为「直接减伤 50%」而不是「DEF +50%」。
        实测 DEF 18->27 只让伤害从 10 降到 9（减伤 10%）——防御是边际
        递减公式，加 DEF 对已经有一定 DEF 的玩家几乎无效，格挡形同虚设。
        """
        if self.contract:
            actual = int(actual * (1 + self.contract.get("damage_taken", 0.0)))
        # v22: 元素反应对玩家方向的兑现方式——「元素失衡」易伤。
        # 敌人的那一击已经结算完，反应加伤只能作用于后续攻击。
        vuln = sum(e.value for e in self.effects if e.kind == "vulnerable")
        if vuln:
            actual = int(actual * (1 + vuln))
        # v23: 用 kind 而不是名字做契约。以前写的是
        #   has_kind("buff") and any(e.name == "格挡" and e.kind == "buff")
        # 前件被后件完全覆盖（死条件），而且一旦有人改 StatusEffect.name
        # 的文案，格挡就静默失效——玩家不会收到任何报错，只是莫名其妙的
        # 减伤不见了。kind="block" 是第五种正交 kind，改名不影响行为。
        if self.has_kind("block"):
            actual = int(actual * (1 - BalanceConstants.BLOCK_REDUCTION))
        return max(0, actual)

    def total_atk_with_contract(self) -> int:
        atk = self.get_total_atk()
        if self.contract:
            atk = int(atk * (1 + self.contract.get("atk_mult", 0.0)))
        return max(1, atk)

    # ----- 施法（委托给分发表） -----

    def cast_spell(self, spell_enum: Spell,
                   enemy_target: Optional[Combatant] = None,
                   extra_targets: Optional[List[Combatant]] = None,
                   round_no: int = 0) -> Union[bool, str]:
        spell = SPELL_BOOK.get(spell_enum)
        if not spell:
            ConsoleUI.display_message("未知的法术!")
            return False
        # v18: 冷却在扣蓝之前判，避免「放不出来还白扣 MP」
        if BalanceConstants.SPELL_COOLDOWN_ENABLED:
            left = self.spell_cooldown_left(spell_enum, round_no)
            if left > 0:
                ConsoleUI.display_message(
                    f"{spell['name']} 冷却中，还需 {left} 回合。")
                return "on_cooldown"
        mp_cost = SpellSystem.get_mp_cost(spell_enum, self.job, self)
        if mp_cost > self.MP:
            ConsoleUI.display_message("MP不足!")
            return "mp_insufficient"
        self.MP -= mp_cost
        # v55: hp_cost —— 以生命为代价的法术（血之契约）。在效果结算前扣，
        # 且不会把自己扣死（至少留 1 点），失败感来自抉择而不是事故。
        hp_raw = spell.get("hp_cost", 0)
        hp_cost = int(hp_raw * self.HP_MAX) if hp_raw < 1 else int(hp_raw)
        if hp_cost > 0:
            paid = min(hp_cost, self.HP - 1)
            if paid > 0:
                self.HP -= paid
                ConsoleUI.display_message(
                    Palette.paint(f"你燃烧了 {paid} 点生命！", "warn"))
        self.mark_spell_cast(spell_enum, round_no)
        ConsoleUI.display_message(f"你施放了 {Palette.paint(spell['name'], 'title')}！")
        return SpellEffectResolver.resolve(self, spell, enemy_target,
                                           extra_targets or [])


# =============== 元素反应（doubao_v5 规则，纯函数） ===============

def has_element_reaction(target: Combatant, element: str,
                         for_player: bool = False) -> bool:
    """目标身上是否有能触发反应的标记（不产生副作用）。

    不能用 resolve_element_reaction 的「有没有 note」来判断：那个函数
    在**没触发反应**时也会输出「目标被冻住（火攻可触发融化）」这类
    铺标记的说明。两者必须分开，否则每次普通的冰攻都会被误判成反应。

    for_player=True 时排除两类只有敌人侧才该有的反应：
      - fire + dot：那是「引爆毒素」，用在玩家身上会无声引爆玩家自己
        的灼烧并扣血，而玩家侧没有任何清除手段，纯惩罚且没有决策价值；
      - lightning / ice 的 stun 分支：玩家的 stun 没有任何消费路径
        （_player_turn 不检查 is_stunned，process_effects 对 stun
        不倒计时），挂上去就是永久污染状态栏。
    """
    if element == "fire":
        if target.has_kind("chill"):
            return True
        return (not for_player) and target.has_kind("dot")
    if element == "lightning":
        return (not for_player) and target.has_kind("chill")
    if element == "ice":
        return (not for_player) and target.has_kind("shock")
    if element == "holy":
        return bool(getattr(target, "is_undead", False))
    return False


def resolve_element_reaction(target: Combatant, element: str, base_damage: int
                             ) -> Tuple[int, str]:
    """按目标身上的状态结算元素反应，返回 (最终伤害, 提示文案)。

    纯函数：只读目标状态并做最小副作用（消耗冻结/感电标记），不打印。
    规则刻意做得「看一次就懂」：
      火 打 冻结 → 融化：+50%
      火 打 中毒 → 引爆：剩余毒伤 ×2 立即结算
      雷 打 冻结 → 感电：+30% 且眩晕
      冰 打 感电 → 冻结：+30% 且眩晕
      圣光 打 亡灵 → 净化：+50%
      冰/雷 无标记时：铺冻结 / 感电，供下次反应
    """
    notes: List[str] = []
    damage = base_damage

    resist = target.element_resist(element) if hasattr(target, "element_resist") else 1.0
    if resist != 1.0:
        damage = int(damage * resist)
        label = ELEMENT_NAMES.get(element, element)
        if resist < 1:
            notes.append(f"抗性：{label}伤害 -{int((1 - resist) * 100)}%")
        else:
            notes.append(f"弱点：{label}伤害 +{int((resist - 1) * 100)}%")

    if element == "fire" and target.has_kind("chill"):
        damage = int(damage * (1 + BalanceConstants.MELT_BONUS))
        target.consume_effect("chill")
        notes.append(f"融化！火遇上冻结，伤害 +{int(BalanceConstants.MELT_BONUS * 100)}%")
    elif element == "fire" and target.has_kind("dot"):
        extra = int(target.remaining_dot() * BalanceConstants.IGNITE_MULTIPLIER)
        target.consume_effect("dot")
        damage += extra
        notes.append(f"引爆！毒素被点燃，额外 {extra} 点伤害")
    elif element == "lightning" and target.has_kind("chill"):
        damage = int(damage * (1 + BalanceConstants.SUPERCONDUCT_BONUS))
        target.consume_effect("chill")
        target.add_effect(StatusEffect("感电", "stun", duration=1))
        notes.append(f"感电！雷击冻结目标，伤害 "
                     f"+{int(BalanceConstants.SUPERCONDUCT_BONUS * 100)}% 且眩晕")
    elif element == "ice" and target.has_kind("shock"):
        damage = int(damage * (1 + BalanceConstants.SUPERCONDUCT_BONUS))
        target.consume_effect("shock")
        target.add_effect(StatusEffect("冻结", "stun", duration=1))
        notes.append("冻结！冰封感电目标，伤害提升且眩晕")
    elif element == "holy" and getattr(target, "is_undead", False):
        damage = int(damage * (1 + BalanceConstants.HOLY_UNDEAD_BONUS))
        notes.append(f"净化！圣光克制亡灵，伤害 "
                     f"+{int(BalanceConstants.HOLY_UNDEAD_BONUS * 100)}%")
    else:
        if element == "ice" and not target.has_kind("chill"):
            target.add_effect(StatusEffect("冻结", "chill", duration=2, element="ice"))
            notes.append("目标被冻住（火攻可触发融化）")
        elif element == "lightning" and not target.has_kind("shock"):
            target.add_effect(StatusEffect("感电", "shock", duration=2, element="lightning"))
            notes.append("目标感电（冰攻可触发冻结）")

    return damage, "；".join(notes)


# =============== 法术效果分发表 ===============

class SpellEffectResolver:
    """把 cast_spell 里的 7 段 if/elif 拆成一张分发表。

    旧版三份代码的 cast_spell 都是 80~93 行、7 个 elif、形状完全一样；
    每加一种新效果（本版就加了 STAGGER）都得再抄一遍。
    这里每个效果一个函数，注册进 _HANDLERS，cast_spell 只剩「遍历 + 派发」。
    """

    _HANDLERS: Dict[EffectType, Callable[..., int]] = {}

    @classmethod
    def register(cls, effect_type: EffectType):
        def deco(fn):
            cls._HANDLERS[effect_type] = fn
            return fn
        return deco

    @classmethod
    def resolve(cls, caster: "PlayerCharacter", spell: Dict[str, Any],
                enemy_target: Optional[Combatant],
                extra_targets: Optional[List[Combatant]] = None) -> bool:
        """遍历法术的所有效果并派发。

        v18: 支持 "target": "all_enemies"。群体效果对主目标全额、
        对随从按 AOE_FALLOFF 折减 —— 否则一个有 2 随从的精英战里，
        一发陨石就等于打三次满额，群体法术会直接失衡。
        """
        extra_targets = extra_targets or []
        damage_dealt = 0
        for effect_data in spell.get("effects", []):
            effect_type = effect_data.get("type")
            target_type = effect_data.get("target")
            if target_type == "self":
                targets_with_scale = [(caster, 1.0)]
            elif target_type == "enemy":
                if enemy_target is None:
                    ConsoleUI.display_message(f"错误：法术 {spell['name']} 需要敌方目标！")
                    continue
                targets_with_scale = [(enemy_target, 1.0)]
            elif target_type == "all_enemies":
                if enemy_target is None:
                    continue
                targets_with_scale = [(enemy_target, 1.0)]
                targets_with_scale += [(t, BalanceConstants.AOE_FALLOFF)
                                       for t in extra_targets if t.HP > 0]
            else:
                continue
            handler = cls._HANDLERS.get(effect_type)
            if handler is None:
                continue
            for actual_target, scale in targets_with_scale:
                damage_dealt = handler(caster, actual_target, effect_data, spell,
                                       enemy_target, damage_dealt, scale)
        return True


@SpellEffectResolver.register(EffectType.DAMAGE)
def _fx_damage(caster, target, data, spell, enemy_target, damage_dealt,
               scale: float = 1.0) -> int:
    element = data.get("element", "physical")
    base = int(caster.total_atk_with_contract()
               * data.get("multiplier", 0.0)
               * caster.spell_power_multiplier(element)
               * scale)
    base = max(1, base)
    base, note = resolve_element_reaction(target, element, base)
    if note:
        ConsoleUI.display_message(Palette.paint(f"  ✦ {note}", "warn"))
    actual = target.take_damage(base)
    if target is enemy_target:
        damage_dealt += actual
    elem_tag = ELEMENT_NAMES.get(element, element)
    ConsoleUI.display_message(
        f"对 {target.name} 造成了 {actual} 点{elem_tag}伤害！")
    return damage_dealt


@SpellEffectResolver.register(EffectType.HEAL)
def _fx_heal(caster, target, data, spell, enemy_target, damage_dealt,
                 scale: float = 1.0) -> int:
    if "based_on_damage_dealt" in data:
        heal_amount = int(damage_dealt * data["based_on_damage_dealt"])
    else:
        heal_amount = int(target.HP_MAX * data.get("multiplier", 0.0))
    if heal_amount > 0:
        actual = target.heal(heal_amount)
        if actual > 0:  # 满血时不打印 "恢复 0 点"
            ConsoleUI.display_message(f"{target.name} 恢复了 {actual} 点生命！")
    return damage_dealt


@SpellEffectResolver.register(EffectType.RESTORE_MP)
def _fx_restore_mp(caster, target, data, spell, enemy_target, damage_dealt,
                       scale: float = 1.0) -> int:
    mp_amount = int(target.MP_MAX * data.get("multiplier", 0.0))
    if mp_amount > 0:
        restored = target.restore_mp(mp_amount)
        if restored > 0:
            ConsoleUI.display_message(f"{target.name} 恢复了 {restored} 点魔力！")
    return damage_dealt


@SpellEffectResolver.register(EffectType.BUFF)
def _fx_buff(caster, target, data, spell, enemy_target, damage_dealt,
                 scale: float = 1.0) -> int:
    eff = StatusEffect(
        data.get("name", spell["name"]), "buff",
        duration=int(data.get("duration", 3)),
        stat=data.get("stat", "ATK"),
        value_pct=float(data.get("value_pct", 0.3)))
    target.add_effect(eff)
    ConsoleUI.display_message(
        Palette.paint(f"{target.name} 获得增益：{eff.get_description()}", "good"))
    return damage_dealt


@SpellEffectResolver.register(EffectType.DEBUFF)
def _fx_debuff(caster, target, data, spell, enemy_target, damage_dealt,
                   scale: float = 1.0) -> int:
    eff = StatusEffect(
        data.get("name", spell["name"]), "debuff",
        duration=int(data.get("duration", 3)),
        stat=data.get("stat", "DEF"),
        value_pct=float(data.get("value_pct", 0.3)))
    target.add_effect(eff)
    ConsoleUI.display_message(
        Palette.paint(f"{target.name} 被削弱：{eff.get_description()}", "warn"))
    return damage_dealt


@SpellEffectResolver.register(EffectType.DOT)
def _fx_dot(caster, target, data, spell, enemy_target, damage_dealt,
                scale: float = 1.0) -> int:
    eff = StatusEffect(
        data.get("name", "灼烧"), "dot",
        value=int(data.get("value", 5)),
        duration=int(data.get("duration", 3)),
        element=data.get("element", "fire"))
    target.add_effect(eff)
    ConsoleUI.display_message(
        Palette.paint(f"{target.name} 陷入持续伤害：{eff.get_description()}", "warn"))
    return damage_dealt


@SpellEffectResolver.register(EffectType.STUN)
def _fx_stun(caster, target, data, spell, enemy_target, damage_dealt,
                 scale: float = 1.0) -> int:
    duration = int(data.get("duration", 1))
    target.add_effect(StatusEffect(data.get("name", "定身"), "stun", duration=duration))
    ConsoleUI.display_message(
        Palette.paint(f"{target.name} 被定身 {duration} 回合！", "good"))
    return damage_dealt


@SpellEffectResolver.register(EffectType.STAGGER)
def _fx_stagger(caster, target, data, spell, enemy_target, damage_dealt,
                    scale: float = 1.0) -> int:
    if hasattr(target, "add_stagger"):
        target.add_stagger(int(data.get("value", 1)))
    return damage_dealt


# =============== 法术系统 ===============

class SpellSystem:
    @staticmethod
    def get_mp_cost(spell_enum: Spell, job: str, player_holder: Any = None) -> int:
        spell = SPELL_BOOK.get(spell_enum)
        if not spell:
            raise ValueError(f"无效法术: {spell_enum}")
        base = spell["mp_cost"]
        min_mp = spell.get("min_mp", max(1, int(base * BalanceConstants.MAGE_MP_MIN_RATIO)))
        ratio = 1.0
        if job == "mage":
            ratio *= BalanceConstants.MAGE_MP_DISCOUNT
        if hasattr(player_holder, "mp_cost_ratio"):
            ratio *= player_holder.mp_cost_ratio()
        return max(min_mp, int(round(base * ratio)))

    @staticmethod
    def get_description(spell_enum: Spell, player: "PlayerCharacter") -> str:
        spell = SPELL_BOOK.get(spell_enum)
        if not spell:
            return f"未知法术（{spell_enum}）"
        mp_cost = SpellSystem.get_mp_cost(spell_enum, player.job, player)
        head = f"{spell['name']} (消耗 {mp_cost} MP)"
        # v57 修复：血之契约的 HP 代价必须展示——这是施放的真实成本
        hp_raw = spell.get("hp_cost", 0)
        if hp_raw:
            hp_pct = int(hp_raw * 100) if hp_raw < 1 else int(hp_raw)
            head += f" + {hp_pct}% HP"
        cd = spell.get("cooldown", 0)
        if cd:
            head += f" [冷却{cd}回合]"
        lines = [head]
        for eff in spell.get("effects", []):
            # v57 修复：all_enemies 之前被映射成"自己"——群体法术详情全错
            tgt = eff.get("target")
            target_desc = {"enemy": "目标", "all_enemies": "全体敌人",
                           "self": "自己"}.get(tgt, "目标")
            etype = eff["type"]
            if etype == EffectType.DAMAGE:
                # 面板与实战同口径：含武器 / 天赋 / 套装 / 契约加成，
                # 避免旧版「写着 20 打出来 30」的偏差。
                dmg = int(player.total_atk_with_contract()
                          * eff.get("multiplier", 0.0)
                          * player.spell_power_multiplier(eff.get("element")))
                elem = ELEMENT_NAMES.get(eff.get("element", "physical"), "")
                lines.append(f"  - {elem}伤害 → {target_desc}: ~{dmg} "
                             f"(ATK×{eff['multiplier']})")
            elif etype == EffectType.HEAL:
                if "based_on_damage_dealt" in eff:
                    pct = int(eff["based_on_damage_dealt"] * 100)
                    lines.append(f"  - 吸血 → {target_desc}: 造成伤害的{pct}%")
                else:
                    pct = int(eff.get("multiplier", 0) * 100)
                    amt = int(player.HP_MAX * eff.get("multiplier", 0))
                    lines.append(f"  - 治疗 → {target_desc}: ~{amt}HP ({pct}%最大HP)")
            elif etype == EffectType.RESTORE_MP:
                pct = int(eff.get("multiplier", 0) * 100)
                amt = int(player.MP_MAX * eff.get("multiplier", 0))
                lines.append(f"  - 回蓝 → {target_desc}: ~{amt}MP ({pct}%最大MP)")
            elif etype == EffectType.BUFF:
                pct = int(eff.get("value_pct", 0) * 100)
                lines.append(f"  - 增益 → {target_desc}: {eff.get('stat')}+{pct}% "
                             f"({eff.get('duration', 3)}回合)")
            elif etype == EffectType.DEBUFF:
                pct = int(eff.get("value_pct", 0) * 100)
                lines.append(f"  - 减益 → {target_desc}: {eff.get('stat')}-{pct}% "
                             f"({eff.get('duration', 3)}回合)")
            elif etype == EffectType.DOT:
                lines.append(f"  - 持续伤害 → {target_desc}: 每回合{eff.get('value', 5)}伤害 "
                             f"({eff.get('duration', 3)}回合)")
            elif etype == EffectType.STUN:
                lines.append(f"  - 定身 → {target_desc}: 跳过{eff.get('duration', 1)}回合")
            elif etype == EffectType.STAGGER:
                lines.append(f"  - 破绽 → {target_desc}: +{eff.get('value', 1)} 槽")
        return "\n".join(lines)

    # ---------- v20：用途定位 / 学习状态 ----------

    # 每个法术的一句话定位。不是自动生成的 —— 自动生成只能拼出数值，
    # 拼不出「什么场合用它」。这张表是手写的，新增法术时补一行即可。
    ROLE_TEXT: Dict[Spell, str] = {
        Spell.HEROIC_STRIKE: "战士起手技，低耗蓝稳定输出，前期主要伤害来源。",
        Spell.BATTLEFIELD_BANDAGE: "战士早期治疗，回复量偏低，应急用。",
        Spell.FIRST_AID: "战士主力治疗，残血时一口回 70% 最大生命。",
        Spell.FIREBALL_IMPACT: "法师起手技，低耗蓝稳定输出，清小怪首选。",
        Spell.GLIMMER_HEAL: "法师早期治疗，回复量偏低，应急用。",
        Spell.FROST_BOLT: "法师单体高伤冰系，能挂冻结为后续火系融化铺路。",
        Spell.GREATER_HEAL: "法师中期治疗，回半血，续航核心。",
        Spell.CONE_OF_COLD: "法师群体冰伤，专门清精英战的小怪，单体伤害反而低。",
        Spell.FULL_HEAL: "法师满血回复，打精英前开一个等于多条命。",
        Spell.METEOR_STORM: "法师最高群体伤害，冷却长，留给带随从的精英。",
        Spell.VAMPIRIC_BLAST: "造成伤害并回复其中一半，持久战续航用。",
        Spell.CLEAVE: "战士群体攻击，专门处理精英战的两个随从。",
        Spell.IRON_WILL: "战士中等治疗，比战场绷带强、比急救术省蓝。",
        Spell.BLOODLETTING: "高伤 + 回 60% 伤害量，战士的主要续航手段。",
        Spell.ARCANE_MISSILES: "三段小伤害，总输出稳定，吃暴击词条收益高。",
        Spell.MANA_SIPHON: "低耗蓝回蓝，空蓝时的自救手段。",
        Spell.PHOENIX_FLAME: "火系大伤害并回血，攻守兼备的收尾技。",
        Spell.GUARDIAN_LIGHT: "大幅回血兼回蓝，续航最强，只能靠卷轴获得。",
        Spell.SHIELD_WALL: "三回合防御 +35%，预判到重击时提前开。",
        Spell.WAR_CRY: "三回合攻击 +30%，爆发窗口用。",
        Spell.SCORCH: "火伤 + 三回合灼烧，适合打血厚的敌人，也能被火系引爆。",
        Spell.ARMOR_BREAK: "打伤并削目标 30% 防御，配合高攻武器滚雪球。",
        Spell.FROST_PRISON: "冰伤 + 定身一回合，可以打断蓄力/自愈。",
        Spell.ARCANE_EMPOWER: "三回合攻击 +30%，与战吼同效，法师版。",
        Spell.SHIELD_OF_LIGHT: "三回合防御 +35%，法师唯一的硬减伤手段。",
        Spell.THUNDER_STRIKE: "雷系单体高伤，打冻结目标额外 +30% 并眩晕。",
        Spell.SIPHON_LIFE: "吸血版强击，回 60% 伤害量，只能靠卷轴获得。",
        Spell.SHATTER_STRIKE: "打伤 + 破甲 + 累积破绽，能更快打满破绽槽。",
        Spell.THUNDER_BOLT: "低耗蓝雷系，用来给敌人挂感电标记。",
        Spell.VENOM_CLOUD: "毒伤 + 三回合中毒，克制高防敌人（毒无视防御）。",
        Spell.JUDGEMENT: "圣光高伤，对亡灵额外 +50%（骷髅/幽灵/堕落骑士等）。",
        Spell.FLAME_WAVE: "群体火伤 + 三回合灼烧，烈焰版陨石，清随从最猛。",
        Spell.STATIC_FIELD: "雷伤 + 削目标 25% 攻击三回合，打高攻精英的安全牌。",
        Spell.EXECUTION: "高倍率斩击 + 大量破绽，残血收割或速开破绽用。",
        Spell.BLOOD_PACT: "以自身 HP 为薪柴的爆发技，威力巨大但代价是生命。",
    }

    @staticmethod
    def get_role(spell_enum: Spell) -> str:
        """法术的一句话用途定位。未登记时退回自动摘要。"""
        text = SpellSystem.ROLE_TEXT.get(spell_enum)
        if text:
            return text
        return SpellSystem._auto_role(spell_enum)

    @staticmethod
    def _auto_role(spell_enum: Spell) -> str:
        """兜底：按效果构成拼一句摘要，保证新加法术不会空着。"""
        spell = SPELL_BOOK.get(spell_enum, {})
        tags = []
        for eff in spell.get("effects", []):
            etype = eff.get("type")
            elem = ELEMENT_NAMES.get(eff.get("element"), "")
            if etype == EffectType.DAMAGE:
                tags.append(f"{elem}伤害")
            elif etype == EffectType.HEAL:
                tags.append("治疗")
            elif etype == EffectType.RESTORE_MP:
                tags.append("回蓝")
            elif etype == EffectType.BUFF:
                tags.append(f"{eff.get('stat')}增益")
            elif etype == EffectType.DEBUFF:
                tags.append(f"削{eff.get('stat')}")
            elif etype == EffectType.DOT:
                tags.append("持续伤害")
            elif etype == EffectType.STUN:
                tags.append("定身")
            elif etype == EffectType.STAGGER:
                tags.append("破绽")
        return "、".join(tags) if tags else "效果未知"

    @staticmethod
    def learn_status(spell_enum: Spell,
                     player: "PlayerCharacter") -> Tuple[str, str]:
        """返回 (状态文案, 配色)：已学会 / 升级会自动学 / 只能靠卷轴 / 别的职业。"""
        if spell_enum in player.spells:
            return "已学会，不用再买", "dim"
        jobs = get_spell_jobs(spell_enum)
        if jobs is None:
            return "全职业可学（只能靠卷轴获得）", "warn"
        if player.job not in jobs:
            allowed = "/".join(JOB_NAMES.get(j, j) for j in jobs)
            return f"仅限 {allowed} 学习", "bad"
        learn_level = SPELL_BOOK[spell_enum].get("learn_level")
        if learn_level is not None and learn_level <= player.level:
            return "你已达到学习等级，买下即可掌握", "good"
        if learn_level is not None:
            return (f"Lv{learn_level} 升级时自动学会 —— 现在买只能提前用，"
                    f"并不是必需", "warn")
        return "只能靠卷轴获得", "warn"

    @classmethod
    def describe_for_shop(cls, scroll_data: Dict[str, Any],
                          player: "PlayerCharacter") -> List[str]:
        """商店用：卷轴的完整说明（用途 + 数值 + 学习状态）。"""
        spell_enum = scroll_data["spell_enum"]
        lines = [f"  用途：{cls.get_role(spell_enum)}"]
        # 数值明细去掉首行（首行是「名字 (消耗 N MP)」，商店列表里已有）
        detail = cls.get_description(spell_enum, player).splitlines()[1:]
        lines.extend("  " + d.strip() for d in detail if d.strip())
        status, style = cls.learn_status(spell_enum, player)
        lines.append("  " + Palette.paint(f"学习状态：{status}", style))
        return lines


# =============== 敌人（意图预告 + 破绽 + 二阶段 + 抗性） ===============

class Enemy(Combatant):
    """敌人。

    为了让战斗从「互砍」变成「读牌」，本版吸收 doubao_v5 的三件事：
      1. 意图预告：每回合先亮下一手，玩家据此决定硬吃 / 格挡 / 抢输出；
      2. 破绽槽：连续命中累计，满槽眩晕 + 易伤，鼓励稳定输出；
      3. 精英二阶段：半血进狂暴形态，攻击提升并解锁重击。

    难度不再读模块级全局：由 EnemyFactory 构造时注入（diff 字典），
    存进实例并在存档里持久化，读档后手感一致。
    """

    def __init__(self, name: str, level: int, enemy_type: str = "common",
                 diff: Optional[Dict[str, float]] = None):
        self.level = max(1, level)
        self.enemy_type = enemy_type
        self.diff: Dict[str, float] = dict(diff or {"hp": 1.0, "atk": 1.0,
                                                   "gold": 1.0, "exp": 1.0})
        lv2 = self.level * self.level
        hp = int(BalanceConstants.ENEMY_HP_BASE * self.level
                 + BalanceConstants.ENEMY_HP_QUAD * lv2
                 + random.randint(0, BalanceConstants.ENEMY_HP_VARIANCE))
        atk = int(BalanceConstants.ENEMY_ATK_BASE * self.level
                  + BalanceConstants.ENEMY_ATK_QUAD * lv2
                  + random.randint(*BalanceConstants.ENEMY_ATK_VARIANCE))
        defense = (BalanceConstants.ENEMY_DEF_BASE * self.level
                   + random.randint(*BalanceConstants.ENEMY_DEF_VARIANCE))
        hp = int(hp * self.diff.get("hp", 1.0))
        atk = int(atk * self.diff.get("atk", 1.0))
        super().__init__(name, max(1, hp), 0, max(1, atk), max(0, defense))
        self.exp_value = int(BalanceConstants.ENEMY_EXP_MULTIPLIER * self.level
                             * self.diff.get("exp", 1.0))
        self.gold_drop = int(random.randint(*BalanceConstants.ENEMY_GOLD_RANGE)
                             * self.level * self.diff.get("gold", 1.0))
        self.loot: List["Item"] = []

        self.trait_key = trait_for_name(name)
        self.trait: Dict[str, Any] = ENEMY_TRAITS[self.trait_key]
        self.is_undead = name in UNDEAD_ENEMIES
        # v18: 元素攻击，与家族特性正交
        self.element: Optional[str] = ENEMY_ELEMENT.get(name)

        # 破绽 / 二阶段 / 意图
        self.stagger = 0
        self.vulnerable_turns = 0
        self.phase_two = False
        self.intent: Optional[Dict[str, Any]] = None
        self.charged = False
        # v26: 自愈打断的基准血量。掷出 heal 意图时记下，执行时若已掉血
        # 则打断。None = 本次意图不需要这个守卫。
        self._heal_guard_hp = None

        self._apply_type_multipliers()
        self.damage_range = (max(1, int(self.ATK - 2)), int(self.ATK + 2))

    def _apply_type_multipliers(self) -> None:
        """精英 / 稀有：属性倍率。与难度注入叠加，互不覆盖。"""
        if self.enemy_type == "elite":
            hp_m, atk_m, def_m = (BalanceConstants.ELITE_HP_MULTIPLIER,
                                  BalanceConstants.ELITE_ATK_MULTIPLIER,
                                  BalanceConstants.ELITE_DEF_MULTIPLIER)
            exp_m, gold_m = (BalanceConstants.ELITE_EXP_MULTIPLIER,
                             BalanceConstants.ELITE_GOLD_MULTIPLIER)
        elif self.enemy_type == "rare":
            hp_m, atk_m, def_m = (BalanceConstants.RARE_HP_MULTIPLIER,
                                  BalanceConstants.RARE_ATK_MULTIPLIER,
                                  BalanceConstants.RARE_DEF_MULTIPLIER)
            exp_m, gold_m = (BalanceConstants.RARE_EXP_MULTIPLIER,
                             BalanceConstants.RARE_GOLD_MULTIPLIER)
        else:
            return
        self.HP_MAX = int(self.HP_MAX * hp_m)
        self.HP = self.HP_MAX
        self.ATK = int(self.ATK * atk_m)
        self.DEF = int(self.DEF * def_m)
        self.exp_value = int(self.exp_value * exp_m)
        self.gold_drop = int(self.gold_drop * gold_m)

    # ----- 展示 -----

    def trait_name(self) -> str:
        return self.trait.get("name", "")

    def trait_desc(self) -> str:
        return self.trait.get("desc", "")

    def stagger_bar(self, width: int = 4) -> str:
        filled = min(width, self.stagger)
        return "▮" * filled + "▯" * (width - filled)

    def get_status_str(self) -> str:
        type_tag = {"elite": "精英", "rare": "稀有"}.get(self.enemy_type, "普通")
        trait_tag = f"·{self.trait_name()}" if self.trait_name() else ""
        phase = "·二阶段" if self.phase_two else ""
        vuln = "·破绽" if self.vulnerable_turns > 0 else ""
        return (f"{self.name} [{type_tag}{trait_tag}{phase}{vuln} Lv.{self.level}] "
                f"HP {Palette.bar(self.HP, self.HP_MAX, 10, 'bad')} "
                f"ATK {self.effective_atk()} DEF {self.DEF} "
                f"破绽 {self.stagger_bar()}")

    # ----- 抗性 / 特性带来的伤害修正 -----

    def element_resist(self, element: str) -> float:
        return ENEMY_RESISTS.get(self.name, {}).get(
            element, self.trait.get("resist", {}).get(element, 1.0))

    def modify_damage_taken(self, actual: int) -> int:
        if self.vulnerable_turns > 0:
            actual = int(actual * (1 + BalanceConstants.STAGGER_BONUS_DAMAGE))
        reduction = self.trait.get("dmg_reduction", 0.0)
        if reduction:
            actual = int(actual * (1 - reduction))
        return max(0, actual)

    def get_dodge_rate(self) -> float:
        return float(self.trait.get("dodge", 0.0))

    # ----- 破绽 -----

    def add_stagger(self, value: int = 1) -> None:
        if self.vulnerable_turns > 0:
            return
        self.stagger += value
        if self.stagger >= BalanceConstants.STAGGER_THRESHOLD:
            self.stagger = 0
            self.vulnerable_turns = BalanceConstants.STAGGER_VULNERABLE_TURNS
            self.add_effect(StatusEffect("破绽", "stun", duration=1))
            ConsoleUI.display_message(Palette.paint(
                "  ✦ 破绽！目标姿态被打散，眩晕 1 回合且承受伤害提升！", "warn"))

    # ----- 行为 -----

    def effective_atk(self) -> int:
        # v57 修复：走 _status_multiplier，让 ATK 类 Debuff（静电场麻痹等）
        # 真正生效。calculate_stats 已含 multiplier，直接复用。
        atk = self.calculate_stats()[0]
        if self.trait.get("berserk") and self.HP <= self.HP_MAX * 0.4:
            atk = int(atk * (1 + self.trait.get("atk_bonus", 0.25)))
        return atk

    def tick_trait_regen(self) -> int:
        ratio = self.trait.get("regen_ratio", 0)
        if ratio and self.HP > 0:
            return self.heal(max(1, int(self.HP_MAX * ratio)))
        return 0

    def _enter_phase_two(self) -> None:
        self.phase_two = True
        self.ATK = int(self.ATK * BalanceConstants.ELITE_PHASE_TWO_ATK)
        self.damage_range = (max(1, int(self.ATK - 2)), int(self.ATK + 2))
        ConsoleUI.display_message(Palette.paint(
            f"  ⚠ {self.name} 撕开伤口，进入第二阶段：攻击提升！", "bad"))

    def plan_intent(self, round_no: int) -> Dict[str, Any]:
        """回合开始时决定下一手，并返回可展示的意图（不产生副作用）。"""
        if (self.enemy_type == "elite" and not self.phase_two
                and self.HP > 0
                and self.HP <= self.HP_MAX * BalanceConstants.ELITE_PHASE_TWO_HP):
            self._enter_phase_two()

        if self.is_stunned():
            intent = {"kind": "stunned", "text": "无法行动（眩晕中）"}
            self.intent = intent
            return intent

        # 每轮重掷意图时先清掉上一轮的自愈守卫，避免残留基准造成误判
        # （例如上轮掷了 heal 但被定身跳过，这轮该正常攻击）。
        self._heal_guard_hp = None

        trait = self.trait
        if self.charged:
            self.charged = False
            lo, hi = self.damage_range
            intent = {"kind": "heavy",
                      "text": f"蓄力完成的重击（预计 {lo * 2}-{hi * 2} 伤害）"}
        elif trait.get("charger") and round_no % BalanceConstants.CHARGE_CYCLE == 0:
            self.charged = True
            intent = {"kind": "charge", "text": "蓄力（下回合重击，可趁机加盾/抢输出）"}
        elif trait.get("caster") and round_no % BalanceConstants.CASTER_CYCLE == 0:
            estimate = int(self.effective_atk() * BalanceConstants.CASTER_MULTIPLIER)
            # 「无视护甲」是实话（take_damage 走 ignore_defense），但玩家
            # 极容易读成「连格挡也没用」。实测格挡照常减 50%——不提这一句，
            # 法师怪就成了「看到就想跑」而不是「看到就想格挡」。
            intent = {"kind": "cast",
                      "text": (f"施放暗影箭（法术，约 {estimate} 伤害，无视护甲；"
                               f"格挡仍有效）")}
        elif trait.get("healer") and self.HP < self.HP_MAX * BalanceConstants.HEALER_THRESHOLD:
            heal = max(1, int(self.HP_MAX * BalanceConstants.HEALER_RATIO))
            # v26: 记下此时的 HP。「抢输出打断它」原来是句空话——
            # 实测打它一下，治疗照常结算，只有定身才跳得掉。玩家按提示
            # 全力输出，结果白打一轮。要么改文案要么改机制，这里选改机制：
            # 提示给出了可执行的策略，就应该真的可执行。
            self._heal_guard_hp = self.HP
            intent = {"kind": "heal",
                      "text": f"自愈（回复约 {heal} HP，本轮打掉它的血就能打断）"}
        elif trait.get("berserk") and self.HP <= self.HP_MAX * 0.4:
            lo, hi = self.damage_range
            bonus = 1 + trait.get("atk_bonus", 0.25)
            intent = {"kind": "attack",
                      "text": f"狂暴撕咬（预计 {int(lo * bonus)}-{int(hi * bonus)} 伤害）"}
        elif self.phase_two and round_no % 2 == 0:
            lo, hi = self.damage_range
            intent = {"kind": "heavy", "text": f"重击（预计 {lo * 2}-{hi * 2} 伤害）"}
        else:
            lo, hi = self.damage_range
            intent = {"kind": "attack", "text": f"普通攻击（预计 {lo}-{hi} 伤害）"}

        self.intent = intent
        return intent

    def execute_intent(self, player: "PlayerCharacter") -> None:
        """执行 plan_intent 决定的动作。所有随机与文案都在这里发生。"""
        intent = self.intent or {"kind": "attack"}
        kind = intent["kind"]

        if kind == "stunned":
            self.consume_stun()
            return
        if kind == "charge":
            ConsoleUI.display_message(
                Palette.paint(f"{self.name} 正在蓄力，护甲微微发亮…", "warn"))
            return
        if kind == "heal":
            # 打断判定：从掷出意图到执行之间，如果它掉了血（玩家打它、
            # DOT 灼烧、荆棘反伤都算），治疗就被打断。这才是「抢输出」。
            guard = getattr(self, "_heal_guard_hp", None)
            if guard is not None and self.HP < guard:
                self._heal_guard_hp = None
                ConsoleUI.display_message(Palette.paint(
                    f"{self.name} 的自愈被打断了（受到 {guard - self.HP} 点伤害）！",
                    "good"))
                return
            self._heal_guard_hp = None
            healed = self.heal(max(1, int(self.HP_MAX * BalanceConstants.HEALER_RATIO)))
            ConsoleUI.display_message(
                Palette.paint(f"{self.name} 回复了 {healed} 点生命。", "good"))
            return
        if kind == "cast":
            element = self.element or "shadow"
            taken = player.take_damage(
                int(self.effective_atk() * BalanceConstants.CASTER_MULTIPLIER),
                ignore_defense=True)     # 意图文案承诺「无视护甲」，必须兑现
            ConsoleUI.display_message(Palette.paint(
                f"{self.name} 施放{ELEMENT_NAMES.get(element, '暗影')}法术，"
                f"造成 {taken} 点法术伤害！", "bad"))
            self.apply_element_to(player, element, taken)
            return

        multiplier = 2.0 if kind == "heavy" else 1.0
        if self.trait.get("berserk") and self.HP <= self.HP_MAX * 0.4:
            multiplier *= 1 + self.trait.get("atk_bonus", 0.25)

        dodge = player.get_dodge_rate()
        if dodge > 0 and random.random() < dodge:
            ConsoleUI.display_message(
                Palette.paint(f"你侧身闪开了 {self.name} 的攻击！", "good"))
        else:
            # v57 修复：物理攻击实时按 effective_atk 展宽，ATK Debuff 生效
            atk_now = self.effective_atk()
            lo, hi = max(1, atk_now - 2), atk_now + 2
            raw = max(1, int(random.randint(lo, hi) * multiplier))
            taken = player.take_damage(raw)
            ConsoleUI.display_message(f"{self.name} 对你造成 {taken} 点伤害。")
            venom = int(self.trait.get("venom", 0))
            if venom and taken > 0:
                player.add_effect(StatusEffect(
                    "中毒", "dot", value=max(1, venom + self.level // 2),
                    duration=2, element="poison"))
                ConsoleUI.display_message(
                    Palette.paint("  毒液侵入：你中毒了（2 回合）。", "bad"))
            # v18: 元素攻击 —— 给玩家挂标记，让元素反应在「敌人→玩家」
            # 方向也生效。玩家因此有动力主动清掉自己身上的冻结/感电。
            if self.element and taken > 0:
                self.apply_element_to(player, self.element, taken)
            thorns = player.get_special("thorns")
            if thorns and taken > 0:
                reflected = self.take_damage(max(1, int(taken * thorns)))
                ConsoleUI.display_message(
                    Palette.paint(f"  荆棘护甲反伤 {reflected} 点。", "good"))
        # 注意：破绽易伤倒计时由 BattleSystem 在回合末统一处理。
        # 放在这里会漏掉「眩晕/蓄力/自愈」这些提前 return 的分支，
        # 导致易伤永久挂住。

    def apply_element_to(self, player: "PlayerCharacter", element: str,
                         dealt: int = 0) -> None:
        """把元素标记挂到玩家身上，并结算一次「对玩家的元素反应」。

        v22 修复：旧版只挂标记、从不结算反应，但 docstring 和 v18 的
        改动说明都宣称「元素反应从此双向」。玩家带着冻结再被火打时
        实际什么都不发生 —— 注释在说谎，这比少个功能更糟。

        现在的语义：
          1. 玩家侧只认「融化」（火打冻结）这一种有决策价值的反应：
             它不挂 stun、不引爆，纯粹是「你被冻着还挨火，更疼」；
          2. 加伤无法回溯到已结算的那一击，所以兑现成「元素失衡」易伤，
             影响接下来的 2 回合，并明确告知玩家；
          3. 其余情况（含火打中毒、雷打冻结、冰打感电）按原规则铺标记。

        刻意排除的：fire + dot（引爆毒素）和 lightning/ice 的 stun 分支。
        前者会让玩家的灼烧被自己的火攻无声引爆扣血，后者挂上的 stun
        玩家无法消费也永不过期——两者都是纯粹的副作用，没有博弈价值。
        """
        spec = ELEMENT_STATUS.get(element)
        if not spec:
            return
        name, kind, value, duration = spec

        # ---- 先结算反应（复用敌人侧同一套纯函数） ----
        # 判定必须用 has_element_reaction(for_player=True)：resolve 在
        # 没触发反应时也会输出「目标被冻住」这类铺标记文案，用「有没有
        # note」判断会把每次普通冰攻都误判成反应。
        if has_element_reaction(player, element, for_player=True):
            # 只走「融化」这一条：玩家身上的 chill 被火打中
            ConsoleUI.display_message(Palette.paint(
                f"  融化！你身上的冻结被火焰引爆，接下来更疼", "warn"))
            player.consume_effect("chill")
            if not player.has_kind("vulnerable"):
                player.add_effect(StatusEffect(
                    "元素失衡", "vulnerable", value=0.3, duration=2,
                    element=element))
                ConsoleUI.display_message(Palette.paint(
                    "  元素失衡：接下来 2 回合受到的伤害 +30%", "bad"))
            return

        # ---- 没触发反应：铺标记 ----
        if player.has_kind(kind):
            return
        player.add_effect(StatusEffect(name, kind, value=value,
                                       duration=duration, element=element))
        ConsoleUI.display_message(Palette.paint(
            f"  你被{ELEMENT_NAMES.get(element, element)}侵蚀：{name}"
            f"（{duration} 回合）", "bad"))



class EnemyFactory:
    @staticmethod
    def create_enemy(level: int, is_elite: bool = False, is_rare: bool = False,
                     diff: Optional[Dict[str, float]] = None) -> Enemy:
        if is_elite:
            enemy_type, pool = "elite", ELITE_ENEMIES
        elif is_rare:
            enemy_type, pool = "rare", RARE_ENEMIES
        else:
            enemy_type, pool = "common", COMMON_ENEMIES
        return Enemy(random.choice(pool), max(1, level), enemy_type, diff)

# =============== 物品系统（多态序列化） ===============

class Item:
    """所有物品的抽象基类，定义多态接口。"""

    def __init__(self, name: str, item_type: str, value: int = 0):
        self.name = name
        self.item_type = item_type
        self.value = value
        self.item_id = str(uuid.uuid4())

    def get_value(self) -> int:
        return self.value

    def get_category(self) -> str:
        raise NotImplementedError

    def get_description(self) -> str:
        raise NotImplementedError

    def serialize(self) -> Dict[str, Any]:
        raise NotImplementedError

    @classmethod
    def deserialize(cls, data: Dict[str, Any]) -> "Item":
        """全局唯一的反序列化入口：按 item_type 分发到具体子类。

        同时兼容两类输入：
          1. 存档 dict：spell_enum_name(str)、damage_range(list)、is_empty
          2. 物品模板 dict：spell_enum(Spell 枚举)、damage_range(tuple)
        """
        if cls is not Item:
            raise NotImplementedError("子类应实现自己的 deserialize，由 Item.deserialize 分发")

        raw = dict(data)
        if raw.get("is_empty"):
            return EmptyWeapon() if raw.get("item_type") == "weapon" else EmptyArmor()

        if raw.get("item_type") == "scroll":
            raw_spell = raw.get("spell_enum_name") or raw.get("spell_enum")
            if isinstance(raw_spell, Spell):
                raw["spell_enum_name"] = raw_spell.name
            elif isinstance(raw_spell, str):
                raw["spell_enum_name"] = raw_spell
            elif raw_spell is not None:
                raise ValueError(f"无法识别的卷轴法术字段: {raw_spell!r}")
            raw.pop("spell_enum", None)

        registry = {
            "potion": Potion.deserialize,
            "scroll": Scroll.deserialize,
            "weapon": Weapon.deserialize,
            "armor": Armor.deserialize,
            "gold": GoldPouch.deserialize,
        }
        item_type = raw.get("item_type")
        if item_type not in registry:
            raise ValueError(f"未知物品类型: {item_type!r}")
        item = registry[item_type](raw)
        if raw.get("item_id") is not None and hasattr(item, "item_id"):
            item.item_id = raw["item_id"]
        return item

    def use(self, target: Any) -> bool:
        return False


class Potion(Item):
    def __init__(self, name: str, effect: str, heal_value: int, value: int = 0):
        super().__init__(name, "potion", value)
        self.effect = effect
        self.heal_value = heal_value

    def get_category(self) -> str:
        return "potions"

    def get_description(self) -> str:
        eff = {"HP": "生命值", "MP": "魔法值", "BOTH": "生命与魔法"}.get(self.effect, "生命值")
        return f"{self.name} (恢复{self.heal_value}{eff})"

    def serialize(self) -> Dict[str, Any]:
        return {"item_type": "potion", "name": self.name, "effect": self.effect,
                "heal_value": self.heal_value, "value": self.value, "item_id": self.item_id}

    @classmethod
    def deserialize(cls, data: Dict[str, Any]) -> "Potion":
        p = cls(data["name"], data["effect"], data["heal_value"], data.get("value", 0))
        p.item_id = data.get("item_id", p.item_id)
        return p

    def use(self, target: Combatant) -> bool:
        """满值时不消耗（区分「用了没用」），由调用方保留物品。"""
        if self.effect == "HP":
            if target.HP >= target.HP_MAX:
                ConsoleUI.display_message(f"{self.name}：生命已满，留作后用。")
                return False
            restored = target.heal(self.heal_value)
            ConsoleUI.display_message(f"使用了 {self.name}, 恢复了 {restored} HP")
            return True
        if self.effect == "MP":
            if target.MP >= target.MP_MAX:
                ConsoleUI.display_message(f"{self.name}：魔力已满，留作后用。")
                return False
            restored = target.restore_mp(self.heal_value)
            ConsoleUI.display_message(f"使用了 {self.name}, 恢复了 {restored} MP")
            return True
        if self.effect == "BOTH":
            if target.HP >= target.HP_MAX and target.MP >= target.MP_MAX:
                ConsoleUI.display_message(f"{self.name}：状态已满，留作后用。")
                return False
            rh = target.heal(self.heal_value)
            rm = target.restore_mp(self.heal_value)
            ConsoleUI.display_message(f"使用了 {self.name}, 恢复了 {rh} HP 与 {rm} MP")
            return True
        return False


class Scroll(Item):
    def __init__(self, name: str, spell_enum: Spell, value: int = 0):
        super().__init__(name, "scroll", value)
        self.spell_enum = spell_enum

    def get_category(self) -> str:
        return "scrolls"

    def get_description(self) -> str:
        spell_name = SPELL_BOOK[self.spell_enum]["name"]
        return f"{self.name} (学习{spell_name})"

    def serialize(self) -> Dict[str, Any]:
        return {"item_type": "scroll", "name": self.name,
                "spell_enum_name": self.spell_enum.name,
                "value": self.value, "item_id": self.item_id}

    @classmethod
    def deserialize(cls, data: Dict[str, Any]) -> "Scroll":
        raw = data.get("spell_enum_name") or data.get("spell_enum")
        spell = raw if isinstance(raw, Spell) else Spell[raw]
        s = cls(data["name"], spell, data.get("value", 0))
        s.item_id = data.get("item_id", s.item_id)
        return s

    def use(self, target: Character) -> bool:
        """卷轴学习职业限制：直接读 SPELL_BOOK.jobs（单一数据源）。"""
        required_jobs = get_spell_jobs(self.spell_enum)
        if required_jobs and target.job not in required_jobs:
            required_names = "/".join(JOB_NAMES.get(j, j) for j in required_jobs)
            ConsoleUI.display_message(f"该卷轴仅限 {required_names} 学习。")
            return False
        if self.spell_enum not in target.spells:
            target.spells.append(self.spell_enum)
            ConsoleUI.display_message(f"你学会了 {SPELL_BOOK[self.spell_enum]['name']}!")
            return True
        ConsoleUI.display_message(
            f"你已经学会了 {SPELL_BOOK[self.spell_enum]['name']}，无需重复学习。")
        return False


class GoldPouch(Item):
    def __init__(self, amount: int):
        super().__init__(f"{amount}金币", "gold", amount)
        self.amount = amount

    def get_category(self) -> str:
        return "gold"

    def get_description(self) -> str:
        return f"{self.amount} 金币"

    def serialize(self) -> Dict[str, Any]:
        return {"item_type": "gold", "amount": self.amount, "value": self.value}

    @classmethod
    def deserialize(cls, data: Dict[str, Any]) -> "GoldPouch":
        return cls(data["amount"])


class Equipment(Item):
    def __init__(self, name: str, item_type: str, value: int = 0,
                 job_restriction: Optional[List[str]] = None,
                 special: Optional[Dict[str, float]] = None,
                 set_id: Optional[str] = None):
        super().__init__(name, item_type, value)
        self.job_restriction = job_restriction
        self.special: Dict[str, float] = dict(special or {})
        self.set_id = set_id

    def can_equip(self, job: str) -> bool:
        return self.job_restriction is None or job in self.job_restriction

    def set_tag(self) -> str:
        if not self.set_id:
            return ""
        return f"〔{SET_NAMES.get(self.set_id, self.set_id)}〕"


class Weapon(Equipment):
    def __init__(self, name: str, ATK: int,
                 job_restriction: Optional[List[str]] = None,
                 value: int = 0, damage_range: Tuple[int, int] = (0, 0),
                 special: Optional[Dict[str, float]] = None,
                 set_id: Optional[str] = None):
        super().__init__(name, "weapon", value, job_restriction, special, set_id)
        self.ATK = ATK
        self.damage_range = tuple(damage_range)

    def get_category(self) -> str:
        return "weapons"

    def get_description(self) -> str:
        base = (f"{self.set_tag()}{self.name} ATK+{self.ATK} "
                f"(伤害:{self.damage_range[0]}-{self.damage_range[1]})")
        extra = describe_special(self.special)
        return f"{base} {extra}" if extra else base

    def serialize(self) -> Dict[str, Any]:
        return {"item_type": "weapon", "name": self.name, "ATK": self.ATK,
                "damage_range": list(self.damage_range), "value": self.value,
                "job_restriction": self.job_restriction,
                "special": dict(self.special), "set": self.set_id,
                "item_id": self.item_id}

    @classmethod
    def deserialize(cls, data: Dict[str, Any]) -> "Weapon":
        w = cls(data["name"], data["ATK"],
                job_restriction=data.get("job_restriction"),
                value=data.get("value", 0),
                damage_range=tuple(data.get("damage_range", (0, 0))),
                special=data.get("special"), set_id=data.get("set"))
        w.item_id = data.get("item_id", w.item_id)
        return w


class Armor(Equipment):
    def __init__(self, name: str, DEF: int,
                 job_restriction: Optional[List[str]] = None, value: int = 0,
                 special: Optional[Dict[str, float]] = None,
                 set_id: Optional[str] = None):
        super().__init__(name, "armor", value, job_restriction, special, set_id)
        self.DEF = DEF

    def get_category(self) -> str:
        return "armors"

    def get_description(self) -> str:
        base = f"{self.set_tag()}{self.name} DEF+{self.DEF}"
        extra = describe_special(self.special)
        return f"{base} {extra}" if extra else base

    def serialize(self) -> Dict[str, Any]:
        return {"item_type": "armor", "name": self.name, "DEF": self.DEF,
                "value": self.value, "job_restriction": self.job_restriction,
                "special": dict(self.special), "set": self.set_id,
                "item_id": self.item_id}

    @classmethod
    def deserialize(cls, data: Dict[str, Any]) -> "Armor":
        a = cls(data["name"], data["DEF"],
                job_restriction=data.get("job_restriction"),
                value=data.get("value", 0),
                special=data.get("special"), set_id=data.get("set"))
        a.item_id = data.get("item_id", a.item_id)
        return a


class EmptyWeapon(Weapon):
    def __init__(self):
        super().__init__(name="空手", ATK=0, damage_range=(1, 2),
                         value=0, job_restriction=None)
        self.item_id = "EMPTY_WEAPON_ID"

    def can_equip(self, job: str) -> bool:
        return True

    def serialize(self) -> Dict[str, Any]:
        return {"item_type": "weapon", "name": "空手", "is_empty": True}


class EmptyArmor(Armor):
    def __init__(self):
        super().__init__(name="无护甲", DEF=0, value=0, job_restriction=None)
        self.item_id = "EMPTY_ARMOR_ID"

    def can_equip(self, job: str) -> bool:
        return True

    def serialize(self) -> Dict[str, Any]:
        return {"item_type": "armor", "name": "无护甲", "is_empty": True}


class ItemFactory:
    """反序列化逻辑全部收敛在 Item.deserialize；这里只保留薄委托。"""

    @staticmethod
    def create_item(data: Dict[str, Any]) -> Item:
        return Item.deserialize(data)

    @staticmethod
    def create_from_template(template: Dict[str, Any]) -> Item:
        return Item.deserialize(copy.deepcopy(template))


class LootGenerator:
    ENEMY_LOOT_TABLES = {
        "common": [
            ("potion", 0.60), ("gold", 0.80), ("weapon", 0.20),
            ("armor", 0.25), ("scroll", 0.15),
        ],
        "rare": [
            ("potion", 0.75), ("gold", 1.00), ("weapon", 0.30),
            ("armor", 0.35), ("scroll", 0.25),
        ],
        "elite": [
            ("potion", 0.80), ("gold", 1.00), ("weapon", 0.40),
            ("armor", 0.50), ("scroll", 0.40),
        ],
    }

    @staticmethod
    def _job_allows(template: Dict[str, Any], player_job: Optional[str]) -> bool:
        if not player_job:
            return True
        restriction = template.get("job_restriction")
        return not restriction or player_job in restriction

    @staticmethod
    def _filter_potions(level: int, elite: bool) -> List[Dict]:
        """候选药水池。

        旧实现的 `min_level < 3` 是个硬帽子：Lv1~8 的普通怪池子**恒定**只有
        「小型生命药水 / 旅行者补给」两个（Lv2 的魔法药剂被 <3 挡掉）。
        连打两场精英以下的仗，掉同一瓶药几乎是必然——玩家反馈的
        「两次奖品一样」主要就是这个。

        现在按等级放宽到 level+1：低等级能掉的仍是低级药水，
        但池子随等级自然变宽，不会出现「打了十场只见过两瓶药」。
        """
        all_p = ITEM_TEMPLATES["potions"]
        cap = max(3, level + 1) if not elite else max(5, level + 2)
        # 除了等级帽，再卡一道价值帽：否则 Lv1 就能掉 55 金的「全能药剂」，
        # 开局白捡大件。价值随等级线性放宽，池子宽度有保证但不失控。
        value_cap = 25 + level * 12 + (20 if elite else 0)
        return [p for p in all_p
                if p["min_level"] <= cap and p["value"] <= value_cap]

    @staticmethod
    def _filter_weapons(level: int, elite: bool) -> List[Dict]:
        # v57 修复：v54 调价后 value 阈值全部失真（皮甲 44>40、巨人之锤 155>60），
        # 改按装备属性（ATK/DEF）划档，价格只作参考。
        all_w = ITEM_TEMPLATES["weapons"]
        if not elite:
            return [w for w in all_w if w["ATK"] <= 3 + level * 2]
        # 精英掉落：不低于玩家当前武器水平（按预算线近似），不设死下限
        return [w for w in all_w if w["ATK"] >= max(4, 2 + level // 2)]

    @staticmethod
    def _filter_armors(level: int, elite: bool) -> List[Dict]:
        all_a = ITEM_TEMPLATES["armors"]
        if not elite:
            return [a for a in all_a if a["DEF"] <= 2 + level]
        return [a for a in all_a if a["DEF"] >= max(3, 2 + level // 2)]

    @staticmethod
    def _scroll_matches_level(scroll_data: Dict[str, Any], level: int) -> bool:
        spell = SPELL_BOOK[scroll_data["spell_enum"]]
        learn_level = spell.get("learn_level")
        if learn_level is None:
            return True
        return learn_level <= level + 1

    @staticmethod
    def _scroll_can_be_used(scroll_data: Dict[str, Any], player_job: str) -> bool:
        required_jobs = get_spell_jobs(scroll_data["spell_enum"])
        return not required_jobs or player_job in required_jobs

    @staticmethod
    def _filter_scrolls(level: int, elite: bool,
                        player_job: Optional[str] = None) -> List[Dict[str, Any]]:
        result = []
        for s in ITEM_TEMPLATES["scrolls"]:
            if not LootGenerator._scroll_matches_level(s, level):
                continue
            if elite and s["value"] <= 80:
                continue
            if not elite and s["value"] > 80:
                continue
            if player_job and not LootGenerator._scroll_can_be_used(s, player_job):
                continue
            result.append(s)
        return result

    @staticmethod
    def generate_enemy_loot(enemy: Enemy) -> List[Item]:
        loot = []
        seen_names = set()      # 同一场战利品里不重复给同名物品
        table = LootGenerator.ENEMY_LOOT_TABLES.get(
            enemy.enemy_type, LootGenerator.ENEMY_LOOT_TABLES["common"])
        for item_type, chance in table:
            if random.random() >= chance:
                continue
            if item_type == "gold":
                amt = random.randint(*BalanceConstants.ENEMY_GOLD_RANGE) * enemy.level
                loot.append(GoldPouch(amt))
                continue
            if item_type == "potion":
                pool = LootGenerator._filter_potions(enemy.level, enemy.enemy_type == "elite")
            elif item_type == "weapon":
                pool = LootGenerator._filter_weapons(enemy.level, enemy.enemy_type == "elite")
            elif item_type == "armor":
                pool = LootGenerator._filter_armors(enemy.level, enemy.enemy_type == "elite")
            else:
                pool = LootGenerator._filter_scrolls(enemy.level,
                                                     enemy.enemy_type == "elite")
            if not pool:
                continue
            # 先把「这一场已经掉过的」剔掉再抽，抽不到就跳过这件奖励。
            # 只做单场去重（跨场重复是正常的，roguelike 的乐趣之一），
            # 目的是避免「一场战斗掉两瓶同样的药」这种明显的偷懒感。
            fresh = [t for t in pool if t.get("name") not in seen_names]
            if not fresh:
                continue
            chosen = random.choice(fresh)
            seen_names.add(chosen.get("name"))
            loot.append(ItemFactory.create_from_template(chosen))
        return loot

    @staticmethod
    def generate_map_item(player_level: int, player_job: str,
                          is_valuable: bool = False) -> Tuple[Item, str]:
        """地图物品：区分普通 / 宝物，筛选玩家可用的物品。"""
        item_type = random.choice(["potion", "weapon", "armor", "gold", "scroll"])
        category_map = {"potion": "potions", "weapon": "weapons", "armor": "armors",
                        "scroll": "scrolls", "gold": "gold"}
        category = category_map[item_type]
        level_bonus = 2 if is_valuable else 0

        if item_type == "gold":
            base = 20 if is_valuable else 10
            amount = random.randint(base, base + 20) + player_level * 5
            return GoldPouch(amount), category

        if item_type == "potion":
            valid = [p for p in ITEM_TEMPLATES["potions"]
                     if p["min_level"] <= player_level + level_bonus]
            chosen = random.choice(valid) if valid else ITEM_TEMPLATES["potions"][0]
            return ItemFactory.create_from_template(chosen), category

        if item_type in ("weapon", "armor"):
            templates = ITEM_TEMPLATES["weapons" if item_type == "weapon" else "armors"]
            stat_key, stat_cap = (("ATK", 3 + player_level * 2 + level_bonus)
                                  if item_type == "weapon"
                                  else ("DEF", 2 + player_level + level_bonus))
            valid = [t for t in templates
                     if LootGenerator._job_allows(t, player_job)
                     and t[stat_key] <= stat_cap]
            if is_valuable and player_level >= BalanceConstants.MAP_ELITE_ITEM_MIN_LEVEL:
                elite = [t for t in templates
                         if t["value"] > (60 if item_type == "weapon" else 40)]
                if elite and random.random() < BalanceConstants.MAP_ELITE_ITEM_RATE:
                    return ItemFactory.create_from_template(random.choice(elite)), category
            chosen = random.choice(valid) if valid else templates[0]
            return ItemFactory.create_from_template(chosen), category

        valid = [s for s in ITEM_TEMPLATES["scrolls"]
                 if LootGenerator._scroll_matches_level(s, player_level)
                 and LootGenerator._scroll_can_be_used(s, player_job)]
        chosen = random.choice(valid) if valid else ITEM_TEMPLATES["scrolls"][0]
        return ItemFactory.create_from_template(chosen), category


# =============== 地图 ===============

_TILE_TYPE_MAP = {tile.value: tile for tile in MapTileType}


class MapSerializer:
    @staticmethod
    def grid_to_json(grid: List[List[MapTileType]]) -> List[List[str]]:
        return [[t.value for t in row] for row in grid]

    @staticmethod
    def json_to_grid(data: List[List[str]]) -> List[List[MapTileType]]:
        return [[_TILE_TYPE_MAP.get(c, MapTileType.EMPTY) for c in row] for row in data]


class GameMap:
    def __init__(self, width: int = GameConstants.MAP_WIDTH,
                 height: int = GameConstants.MAP_HEIGHT):
        self.width = width
        self.height = height
        self.elite_enemies: List[Tuple[int, int]] = []
        self.valuable_treasures: List[Tuple[int, int]] = []
        self.locked_gates: List[Tuple[int, int]] = []
        self.gate_pos: Optional[Tuple[int, int]] = None
        self.base_grid, self.grid = self._generate()
        self.explored = [[False] * width for _ in range(height)]
        self.visited = [[False] * width for _ in range(height)]
        # v18: 一次性事件点。走进去触发过就记下来，来回走同一格不再刷。
        self.event_tiles: set = set()

    @classmethod
    def from_saved_data(cls, width: int, height: int,
                        base_grid: List[List[MapTileType]],
                        grid: List[List[MapTileType]],
                        explored: List[List[bool]], visited: List[List[bool]],
                        elite_enemies: Optional[List[Tuple[int, int]]] = None,
                        valuable_treasures: Optional[List[Tuple[int, int]]] = None,
                        locked_gates: Optional[List[Tuple[int, int]]] = None,
                        event_tiles: Optional[List[Tuple[int, int]]] = None
                        ) -> "GameMap":
        obj = cls.__new__(cls)
        obj.width = width
        obj.height = height
        obj.base_grid = base_grid
        obj.grid = grid
        obj.explored = explored
        obj.visited = visited
        obj.elite_enemies = elite_enemies or []
        obj.valuable_treasures = valuable_treasures or []
        obj.locked_gates = locked_gates or []
        obj.gate_pos = obj.locked_gates[0] if obj.locked_gates else None
        obj.event_tiles = set(tuple(p) for p in (event_tiles or []))
        return obj

    @staticmethod
    def zone_of(x: int, y: int) -> str:
        """按「离起点的对角线深度」划三带：外围 / 中层 / 核心。

        用 x+y 而不是切比雪夫距离：10x10 里环状分带会把核心压成 9 格，
        敌人根本放不进去。对角线分带的分布是 28 / 51 / 21 格，
        且「越往东南越危险」的直觉与地图显示一致。
        """
        depth = x + y
        if depth >= GameConstants.ZONE_CORE_DEPTH:
            return "core"
        if depth >= GameConstants.ZONE_MID_DEPTH:
            return "mid"
        return "outer"

    def _generate(self) -> Tuple[List[List[MapTileType]], List[List[MapTileType]]]:
        """生成分区地图。

        v18 结构：
          outer(depth<7)：新手区，服务设施（商店/旅店/酒馆/泉水/神龛）都在这里；
          mid  (7..12) ：中级区，精英概率提高；
          core (>=13)  ：核心区，守门精英 + 稀有宝物，入口有上锁的门。
        「往深处走」= 高风险高回报，而不是满地图打扫。
        """
        base = [[MapTileType.EMPTY] * self.width for _ in range(self.height)]
        grid = [[MapTileType.EMPTY] * self.width for _ in range(self.height)]
        positions = [(x, y) for y in range(self.height) for x in range(self.width)
                     if (x, y) != (0, 0)]
        random.shuffle(positions)
        zone = self.zone_of

        def take(pred, n):
            picked = [p for p in positions if pred(p)][:n]
            for p in picked:
                positions.remove(p)
            return picked

        # 服务设施：全部放外围，保证新手期不会一出门就撞进高危区
        specials = []
        for loc_type, count in GameConstants.SPECIAL_LOCATION_COUNTS.items():
            specials.extend([MapTileType[loc_type]] * count)
        for st in specials:
            pool = take(lambda p: zone(*p) == "outer", 1)
            if not pool:
                break
            x, y = pool[0]
            base[y][x] = st
            grid[y][x] = st

        # 敌人：按区域配额，核心区密度最高
        quota = {"outer": 8, "mid": 10, "core": 8}
        elite_rate = {"outer": BalanceConstants.MAP_ELITE_RATE * 0.4,
                      "mid": BalanceConstants.MAP_ELITE_RATE,
                      "core": BalanceConstants.MAP_ELITE_RATE * 1.8}
        placed = 0
        for z in ("core", "mid", "outer"):
            for x, y in take(lambda p, _z=z: zone(*p) == _z, quota[z]):
                if placed >= GameConstants.ENEMY_COUNT:
                    break
                if random.random() < elite_rate[z]:
                    self.elite_enemies.append((x, y))
                base[y][x] = MapTileType.ENEMY
                grid[y][x] = MapTileType.ENEMY
                placed += 1

        # 核心区守门精英：确保深层有硬仗，不是空城
        for x, y in take(lambda p: zone(*p) == "core", GameConstants.CORE_ELITE_COUNT):
            base[y][x] = MapTileType.ENEMY
            grid[y][x] = MapTileType.ENEMY
            self.elite_enemies.append((x, y))

        # 宝物：按区域配额；越深越可能是贵重物品
        item_quota = {"outer": 8, "mid": 8, "core": 8}
        valuable_rate = {"outer": 0.2, "mid": 0.5, "core": 0.8}
        placed = 0
        for z in ("core", "mid", "outer"):
            for x, y in take(lambda p, _z=z: zone(*p) == _z, item_quota[z]):
                if placed >= GameConstants.ITEM_COUNT:
                    break
                if random.random() < valuable_rate[z]:
                    self.valuable_treasures.append((x, y))
                base[y][x] = MapTileType.ITEM
                grid[y][x] = MapTileType.ITEM
                placed += 1

        for x, y in take(lambda p: True, GameConstants.SIGN_COUNT):
            base[y][x] = MapTileType.SIGN
            grid[y][x] = MapTileType.SIGN

        # v31：门锁机制已取消。实测边界上的敌人/宝物格照常通行，
        # 30 张地图 100% 能绕开门——「挡路」从来就没成立过。
        # 核心区的高风险高回报靠分区密度本身实现，不靠人工关卡。
        return base, grid

    def explore_around(self, px: int, py: int):
        r = BalanceConstants.EXPLORE_RADIUS
        for dy in range(-r, r + 1):
            for dx in range(-r, r + 1):
                ny, nx = py + dy, px + dx
                if 0 <= ny < self.height and 0 <= nx < self.width:
                    self.explored[ny][nx] = True

    def render(self, player_pos, radius: int = 5) -> None:
        """逐行模式画地图。v56 引入：符号全部为确定窄字符。

        视野半径限制显示范围（超出半径的已探索格也画成未探索点），
        避免大地图在窄终端上折行。
        """
        px, py = player_pos
        tile_style = {
            MapTileType.ENEMY: "bad", MapTileType.ITEM: "warn",
            MapTileType.SHOP: "gold", MapTileType.INN: "mp",
            MapTileType.TAVERN: "mp", MapTileType.SHRINE: "xp",
            MapTileType.SPRING: "good", MapTileType.SIGN: "dim",
            MapTileType.LOCKED: "warn", MapTileType.CORE: "xp",
        }
        ConsoleUI.display_message(Palette.paint("\n地图:", "title"))
        for ry in range(self.height):
            if abs(ry - py) > radius:
                continue
            display_row = []
            for cx in range(self.width):
                if abs(cx - px) > radius:
                    continue
                if (cx, ry) == (px, py):
                    display_row.append(Palette.paint("@", "good"))
                elif self.explored[ry][cx]:
                    display_row.append(Palette.paint(
                        self.grid[ry][cx].value,
                        tile_style.get(self.grid[ry][cx], "dim")))
                else:
                    display_row.append(Palette.paint("·", "dim"))
            ConsoleUI.display_message(" ".join(display_row))
        legend = "  ".join([
            Palette.paint("@=你", "good"), Palette.paint("E=敌人", "bad"),
            Palette.paint("!=物品", "warn"), "?=告示牌",
            Palette.paint("$=商店", "gold"), Palette.paint("Z=旅店", "mp"),
            Palette.paint("T=酒馆", "mp"),
            Palette.paint("F=泉水", "good"), Palette.paint("+=神龛", "xp"),
            Palette.paint("#=锁门", "warn"), Palette.paint("C=核心区", "xp"),
            "·=未探索",
        ])
        ConsoleUI.display_message(legend)

    def total_tiles(self) -> int:
        return self.width * self.height

    def visited_count(self) -> int:
        return sum(sum(row) for row in self.visited)

    def victory_threshold(self) -> int:
        return max(1, int(self.total_tiles() * BalanceConstants.VICTORY_EXPLORE_RATIO))

# =============== 战斗系统（意图 → 应对） ===============

def _quiet_exp(player: "PlayerCharacter", enemy: "Enemy") -> None:
    """随从的经验直接累加，不刷「获得 X 经验」的刷屏。"""
    if enemy.exp_value <= 0:
        return
    player.exp += enemy.exp_value
    while player.exp >= player.exp_to_next:
        player.level_up()


class BattleSystem:
    # _player_turn 的返回值语义（v22 起）：
    #   True       = 消耗本回合，进入敌方回合
    #   HELP       = 看帮助 / 取消 / 无可用法术等「无副作用的重来」，不消耗回合
    #   IDLE       = 换目标这类「有效操作但不消耗回合」，不消耗回合
    #   FLED       = 脱离战斗
    #   False      = 输入连续无效（get_choice 重试耗尽），会计入 stalled
    #
    # 旧版把 IDLE 和 False 混为一谈，导致「s → 0」取消施法、按 t 换目标
    # 都被记为空转，连按 5 次就判「连续多次无效输入，你退出了战斗」。
    FLED = "fled"
    HELP = "help"
    IDLE = "idle"
    IDLE_LIMIT = 40     # 连续「不消耗回合」的操作上限，防死循环

    @staticmethod
    def _announce(player: PlayerCharacter, enemy: Enemy,
                  escorts: Optional[List[Enemy]] = None) -> None:
        ConsoleUI.display_message(Palette.paint("\n⚔ 遭遇敌人！", "bad"))
        ConsoleUI.display_message(enemy.get_status_str())
        elem = ELEMENT_NAMES.get(enemy.element) if enemy.element else ""
        elem_tag = f"·{elem}属性" if elem else ""
        ConsoleUI.display_message(
            f"  特性：{enemy.trait_name()}{elem_tag} —— {enemy.trait_desc()}")
        ConsoleUI.display_message(
            f"  伤害范围 {enemy.damage_range[0]}-{enemy.damage_range[1]}"
            f" | 奖励 {enemy.exp_value} EXP / {enemy.gold_drop} Gold")
        for mate in (escorts or []):
            ConsoleUI.display_message(
                f"  随从：{mate.name} Lv.{mate.level} "
                f"HP {Palette.bar(mate.HP, mate.HP_MAX, 8, 'bad')}")
        for active in player.active_sets():
            ConsoleUI.display_message(Palette.paint(
                f"  套装生效：{active['name']} —— {active['desc']}", "good"))

    def start_battle(player: PlayerCharacter, enemy: Enemy,
                     escorts: Optional[List[Enemy]] = None) -> bool:
        """返回是否击败敌人。

        结构要点：
          - 意图每回合只掷一次。旧版把 plan_intent 放在输入之前，玩家按 h
            看帮助或输错一次就会重新掷意图，可以借此反复刷新「蓄力」牌；
            本版内层循环复用同一条意图，只有真正消耗回合才推进轮次。
          - 回合一但真正结束，把「结算」拆到 _end_round，主循环保持线性。
        """
        escorts = [e for e in (escorts or []) if e.HP > 0]
        BattleSystem._announce(player, enemy, escorts)
        # 界面事件：进入战斗态（绑了钩子才有反应，逐行模式空操作）
        ConsoleUI.emit("begin_battle", enemy, escorts)
        battle_state = {"target": 0}
        round_no = 0
        stalled = 0
        idle = 0
        # v18: 战斗要打到「主目标 + 所有随从」全灭。
        # 目标选择放在 battle_state 里跨回合保持，不会每回合重置。
        while (enemy.HP > 0 or any(e.HP > 0 for e in escorts)) and player.HP > 0:
            round_no += 1
            foes_now = BattleSystem._alive_foes(enemy, escorts)
            if not foes_now:
                break
            battle_state["target"] = min(battle_state["target"], len(foes_now) - 1)
            acting = foes_now[battle_state["target"]]
            # v22: 每个存活敌人都要掷意图，不只是当前目标。
            # 旧实现只给 target 掷，而 _enemy_turn 会让**所有**存活敌人
            # 执行 execute_intent，于是：
            #   - 随从的 intent 永远是 None，蓄力/施法/自愈特性全部失效；
            #   - 玩家按 t 换目标后，原目标会反复执行上一条旧意图，
            #     蓄力完成的 heavy 会在没重新蓄力的情况下每回合打 2 倍。
            intents = {id(f): f.plan_intent(round_no) for f in foes_now}
            intent = intents[id(acting)]
            # 界面事件：敌人列表 / 当前目标 / 意图 / 回合数
            ConsoleUI.emit("sync_battle", foes_now,
                            battle_state["target"],
                            intent["text"], round_no)
            ConsoleUI.display_message(Palette.paint(
                f"\n» 第 {round_no} 回合 · {acting.name} 意图：{intent['text']}", "warn"))
            # 非目标敌人只给一行提示，让玩家知道它们在做什么（不刷屏）
            for foe in foes_now:
                if foe is acting:
                    continue
                other = intents[id(foe)]
                if other["kind"] != "attack":
                    ConsoleUI.display_message(Palette.paint(
                        f"  {foe.name}：{other['text']}", "dim"))

            # ---- 玩家决策：帮助 / 无效输入不掷新意图、不推进轮次 ----
            while True:
                turn = BattleSystem._player_turn(player, enemy, round_no, escorts,
                                                 battle_state)
                if turn == BattleSystem.FLED:
                    ConsoleUI.display_message("你脱离了战斗。")
                    BattleSystem._clear_battle_effects(player)
                    ConsoleUI.emit("end_battle")
                    return False
                if turn == BattleSystem.IDLE:
                    # 换目标：有效操作，既不消耗回合也不算空转。
                    # 但也要防死循环，所以共用 idle 预算（预算很宽）。
                    idle += 1
                    if idle >= BattleSystem.IDLE_LIMIT:
                        ConsoleUI.display_message("你反复查看，敌人失去了耐心——战斗结束。")
                        BattleSystem._clear_battle_effects(player)
                        ConsoleUI.emit("end_battle")
                        return False
                    continue
                if turn == BattleSystem.HELP:
                    # 看帮助 / 取消施法 / 换目标 / 全法术冷却：都不消耗回合，
                    # 也不计入空转（否则按两次 h 就会被判负）。
                    idle += 1
                    if idle >= BattleSystem.IDLE_LIMIT:
                        ConsoleUI.display_message("你反复查看，敌人失去了耐心——战斗结束。")
                        BattleSystem._clear_battle_effects(player)
                        ConsoleUI.emit("end_battle")
                        return False
                    continue
                if not turn:
                    # 走到这里只剩「输入连续无效（get_choice 重试耗尽）」这一种情况。
                    stalled += 1
                    if stalled >= 5:
                        ConsoleUI.display_message(
                            "连续多次无效输入，你退出了战斗。")
                        BattleSystem._clear_battle_effects(player)
                        ConsoleUI.emit("end_battle")
                        return False
                    continue
                break
            stalled = 0
            idle = 0

            # v57 修复：敌人全灭（本回合击杀最后一个）时直接结束，
            # 不再走 _end_round——否则玩家身上的 DOT 会多跳一次，
            # 出现「先拿到胜利结算、回到主循环又被 DOT 烧死」的矛盾。
            if not BattleSystem._alive_foes(enemy, escorts):
                break
            if BattleSystem._end_round(player, enemy, escorts):
                break

        ConsoleUI.emit("end_battle")
        return BattleSystem._settle(player, enemy, escorts)

    @staticmethod
    def _end_round(player: PlayerCharacter, enemy: Enemy,
                   escorts: Optional[List[Enemy]] = None) -> bool:
        """玩家回合末 → 敌方回合。返回 True 表示战斗应结束。"""
        p_dot, p_expired = player.process_effects()
        if p_dot:
            ConsoleUI.display_message(
                Palette.paint(f"[持续伤害] 你受到 {p_dot} 点伤害！", "bad"))
        if p_expired:
            ConsoleUI.display_message(Palette.paint(
                f"你的状态结束：{'、'.join(p_expired)}", "dim"))
        mp_regen = int(player.get_special("mp_regen"))
        if mp_regen:
            restored = player.restore_mp(mp_regen)
            if restored > 0:
                ConsoleUI.display_message(
                    Palette.paint(f"装备回蓝 +{restored} MP", "mp"))
        if player.HP <= 0:
            return True

        # v57 修复：主敌人 + 所有随从都要结算效果。旧版只结算主敌人，
        # 随从身上的 DOT/Debuff/元素标记永久冻结（烈焰波/静电场/毒雾打随从无效）。
        # 已倒下的敌人不再结算——0 血尸体跑 process_effects 会白打印。
        for foe in BattleSystem._alive_foes(enemy, escorts or []):
            f_dot, f_expired = foe.process_effects()
            if f_dot:
                ConsoleUI.display_message(
                    Palette.paint(f"[持续伤害] {foe.name} 受到 {f_dot} 点伤害！", "good"))
            if f_expired:
                ConsoleUI.display_message(Palette.paint(
                    f"{foe.name} 的状态结束：{'、'.join(f_expired)}", "dim"))
        BattleSystem._enemy_turn(player, enemy, escorts)

        # 破绽易伤只在回合末统一倒计时：放在 execute_intent 里会漏掉
        # 眩晕 / 蓄力 / 自愈这些提前 return 的分支，导致易伤永久挂住。
        for foe in BattleSystem._alive_foes(enemy, escorts or []):
            if foe.vulnerable_turns > 0:
                foe.vulnerable_turns -= 1
        # 只有敌人全灭才算战斗结束（主目标倒下但随从还站着要继续打）
        return player.HP <= 0 or not BattleSystem._alive_foes(enemy, escorts or [])

    @staticmethod
    def _clear_battle_effects(player: PlayerCharacter) -> None:
        """战斗结束（胜利 / 逃跑 / 被打退）时清掉身上的战斗状态。

        DOT / 冻结 / 感电只在战斗内的回合末结算，带着它们离开战斗意味着：
          - 灼烧/中毒会带进下一场战斗继续掉血；
          - added_this_turn 残留为 True，新战斗第一回合白嫖一次豁免。
        死亡路径本来就清了 effects，胜利和逃跑路径以前都没清。
        """
        player.effects = []

    @staticmethod
    def _settle(player: PlayerCharacter, enemy: Enemy,
                escorts: Optional[List[Enemy]] = None) -> bool:
        """战斗收尾：发奖励或宣布失败。"""
        BattleSystem._clear_battle_effects(player)
        if enemy.HP <= 0:
            ConsoleUI.display_message(Palette.paint(f"\n✔ 你击败了 {enemy.name}！", "good"))
            player.gain_exp(enemy.exp_value)
            if enemy.gold_drop > 0:
                player.add_gold(enemy.gold_drop)
                ConsoleUI.display_message(f"保底掉落 {enemy.gold_drop} 金币!")
            BattleSystem._handle_loot(player, enemy)
            for mate in (escorts or []):
                if mate.HP <= 0:
                    _quiet_exp(player, mate)
                    BattleSystem._handle_loot(player, mate)
            if enemy.enemy_type == "elite":
                BattleSystem._offer_reward(player, enemy)
            return True
        if player.HP <= 0:
            ConsoleUI.display_message(Palette.paint("战斗结束：你倒下了。", "bad"))
        else:
            ConsoleUI.display_message("战斗结束。")
        return False

    @staticmethod
    def _alive_foes(enemy: Enemy, escorts: List[Enemy]) -> List[Enemy]:
        """所有还活着的敌人，主目标优先排第 0 位。

        主目标已经倒下时必须把它剔除，否则「主目标血量为 0」会让调用方
        误判战斗结束，而随从还满血站着。
        """
        foes = []
        if enemy.HP > 0:
            foes.append(enemy)
        # v57 修复：调用方可能把「当前选中目标」当 enemy 传入（_player_turn
        # 的 t 键切换），它可能同时出现在 escorts 里——先去重，否则 AOE
        # 会对同一目标结算两次。
        for e in escorts:
            if e.HP > 0 and not any(f is e for f in foes):
                foes.append(e)
        return foes

    def _player_turn(player: PlayerCharacter, enemy: Enemy,
                     round_no: int = 1,
                     escorts: Optional[List[Enemy]] = None,
                     battle_state: Optional[Dict[str, int]] = None) -> Union[bool, str]:
        escorts = escorts or []
        battle_state = battle_state if battle_state is not None else {"target": 0}
        foes = BattleSystem._alive_foes(enemy, escorts)
        battle_state["target"] = min(battle_state["target"], len(foes) - 1)
        target = foes[battle_state["target"]]

        ConsoleUI.display_message(f"\n── 第 {round_no} 回合 · 你的行动 ──")
        ConsoleUI.display_message(
            f"{player.name}: HP {Palette.bar(player.HP, player.HP_MAX, 12, 'hp')} "
            f"MP {Palette.bar(player.MP, player.MP_MAX, 8, 'mp')}")
        buffs = player.get_effects_str()
        if buffs:
            ConsoleUI.display_message(Palette.paint(f"  你的状态：{buffs}", "warn"))
        # 目标信息集中显示：多目标时玩家最需要知道「现在打谁」
        ConsoleUI.display_message(Palette.paint(
            f"  ▶ 当前目标：{target.name} "
            f"HP {Palette.bar(target.HP, target.HP_MAX, 10, 'bad')} "
            f"破绽 {target.stagger_bar()}", "title"))
        for i, foe in enumerate(foes):
            if foe is target:
                continue
            ConsoleUI.display_message(
                f"     {foe.name} HP {Palette.bar(foe.HP, foe.HP_MAX, 8, 'bad')}")
        e_buffs = target.get_effects_str()
        if e_buffs:
            ConsoleUI.display_message(Palette.paint(f"  目标状态：{e_buffs}", "warn"))

        prompt = "攻击(a) 法术(s) 格挡(g) 物品(u) 逃跑(r) 帮助(h): "
        options = ["a", "s", "g", "u", "r", "h"]
        if len(foes) > 1:
            prompt = "攻击(a) 法术(s) 格挡(g) 物品(u) 逃跑(r) 换目标(t) 帮助(h): "
            options = ["a", "s", "g", "u", "r", "t", "h"]
        action = ConsoleUI.get_choice(prompt, options)
        if action is None:
            return False
        if action == "h":
            BattleSystem._show_help()
            return BattleSystem.HELP
        if action == "t":
            battle_state["target"] = (battle_state["target"] + 1) % len(foes)
            ConsoleUI.display_message(
                f"切换目标：{foes[battle_state['target']].name}")
            return BattleSystem.IDLE    # 换目标不消耗回合，但也不是无效输入
        if action == "a":
            return BattleSystem._player_attack(player, target)
        if action == "s":
            # v57 修复：把完整存活列表传给 _spell_menu——原实现只传
            # escorts，切换目标后主敌人（Boss）信息就丢了，AOE 会漏 Boss。
            return BattleSystem._spell_menu(player, target, round_no, escorts,
                                            all_foes=foes)
        if action == "g":
            player.add_effect(StatusEffect("格挡", "block", duration=1))
            ConsoleUI.display_message(Palette.paint(
                f"你举盾格挡，本回合受到的伤害 -"
                f"{int(BalanceConstants.BLOCK_REDUCTION * 100)}%。", "good"))
            return True
        if action == "u":
            if InventorySystem.use_item(player):
                return True
            # 取消 / 卷轴学不了 / 满血喝药，都不该被算成「空转」——
            # 旧实现里连续三次这种操作就会判「敌人逼退了你」，玩家
            # 会觉得莫名其妙输掉一场本来能赢的仗。
            return BattleSystem.HELP
        if action == "r":
            if random.random() < BalanceConstants.FLEE_SUCCESS_RATE:
                ConsoleUI.display_message("成功逃离战斗!")
                return BattleSystem.FLED
            ConsoleUI.display_message("逃跑失败，敌人趁机逼近！")
            return True
        return True

    @staticmethod
    def _player_attack(player: PlayerCharacter, enemy: Enemy) -> bool:
        # 闪避在攻击方流程判定，Combatant.take_damage 保持纯计算
        dodge = enemy.get_dodge_rate()
        if dodge > 0 and random.random() < dodge:
            ConsoleUI.display_message(f"{enemy.name} 身形一晃，躲开了你的攻击！")
            return True
        dmin, dmax = player.get_physical_damage()
        dmg = random.randint(dmin, dmax)
        is_crit = player.get_crit_rate() > 0 and random.random() < player.get_crit_rate()
        if is_crit:
            dmg = int(dmg * player.crit_multiplier())
        done = enemy.take_damage(dmg)
        if is_crit:
            ConsoleUI.display_message(Palette.paint(
                f"⚡ 暴击！对 {enemy.name} 造成 {done} 点伤害！", "gold"))
        else:
            ConsoleUI.display_message(f"对 {enemy.name} 造成 {done} 点伤害。")
        enemy.add_stagger(2 if is_crit else 1)
        lifesteal = player.get_special("lifesteal")
        if lifesteal and done > 0:
            healed = player.heal(max(1, int(done * lifesteal)))
            if healed:
                ConsoleUI.display_message(
                    Palette.paint(f"  吸血回复 {healed} HP。", "good"))
        return True

    @staticmethod
    def _show_help():
        ConsoleUI.display_message(Palette.paint("\n=== 战斗帮助 ===", "title"))
        ConsoleUI.display_message("a 普通攻击（可暴击 / 吸血，命中累积破绽）")
        ConsoleUI.display_message("s 施放法术（伤害 / 治疗 / 回蓝 / 增益 / 减益 / 灼烧 / 定身）")
        ConsoleUI.display_message("g 格挡（本回合受到伤害 -50%）  u 物品  r 逃跑  h 本帮助")
        ConsoleUI.display_message("打法：先看「敌方意图」再决定；蓄力回合适合抢输出，重击回合适合格挡。")
        ConsoleUI.display_message("元素：火打冻结=融化；火引爆毒；雷打冻结=感电；冰打感电=冻结；圣光克亡灵。")
        ConsoleUI.display_message("破绽：连续命中 4 次触发，目标眩晕且承受伤害 +35%。")
        ConsoleUI.display_message("冷却：强法术有冷却（列表中会标注剩余回合），不能一直刷同一个。")
        ConsoleUI.display_message("多目标：按 t 切换目标；横扫/冰锥/陨石是群体法术，对随从伤害折减。")
        ConsoleUI.display_message("持续效果在回合末结算，施加当回合不生效。")
        ConsoleUI.display_message(Palette.hr())

    @staticmethod
    def _spell_menu(player: PlayerCharacter, enemy: "Enemy",
                    round_no: int = 0,
                    escorts: Optional[List["Enemy"]] = None,
                    all_foes: Optional[List["Enemy"]] = None) -> Union[bool, str]:
        if not player.spells:
            ConsoleUI.display_message("没有可用法术!")
            # 没有法术是「状态」，不是玩家输错——不能计入空转被判负
            return BattleSystem.HELP
        escorts = escorts or []
        # 全部法术都在冷却或蓝不够时，直接拦下并退回行动选择。
        # 旧实现让玩家进菜单再一路取消，每次取消都被记为「空转」，
        # 连续 3 次就被判定「敌人逼退了你」——玩家会觉得莫名其妙掉一场仗。
        castable = [sp for sp in player.spells
                    if player.spell_cooldown_left(sp, round_no) == 0
                    and SpellSystem.get_mp_cost(sp, player.job, player) <= player.MP]
        if not castable:
            ConsoleUI.display_message(Palette.paint(
                "所有法术都在冷却或魔力不足，这一回合只能做别的。", "warn"))
            return BattleSystem.HELP   # 不算空转，退回行动选择
        while True:
            choices = []
            for i, sp in enumerate(player.spells, 1):
                head = SpellSystem.get_description(sp, player).splitlines()[0]
                left = player.spell_cooldown_left(sp, round_no)
                if left > 0:
                    status = f"  [冷却 {left} 回合]"
                elif SpellSystem.get_mp_cost(sp, player.job, player) > player.MP:
                    status = "  [MP不足]"
                else:
                    status = ""
                choices.append(f"{i}. {head}{status}")
            ConsoleUI.display_formatted("可用法术", choices)
            idx = ConsoleUI.get_int("选择法术(序号查看详情, 0返回): ", min_val=0,
                                    max_val=len(player.spells))
            if idx is None or idx == 0:
                # 在法术列表按 0 返回 = 主动取消，不消耗回合、不算空转。
                # 旧实现返回 False，被主循环归入 stalled，连按 5 次
                # 「s → 0」就会被判「连续多次无效输入，你退出了战斗」。
                return BattleSystem.HELP
            sp = player.spells[idx - 1]
            ConsoleUI.display_message("--- 法术详情 ---")
            ConsoleUI.display_message(SpellSystem.get_description(sp, player))
            if player.spell_cooldown_left(sp, round_no) > 0:
                ConsoleUI.display_message(Palette.paint(
                    f"该法术还需 {player.spell_cooldown_left(sp, round_no)} 回合冷却。",
                    "warn"))
            ConsoleUI.display_message("------------------")
            confirm = ConsoleUI.get_choice("施放? (y/n): ", ["y", "n"])
            if confirm is None or confirm != "y":
                # 主动取消施法：退回行动选择，不消耗回合，也不算空转
                return BattleSystem.HELP
            # 满额伤害应该落在玩家**选中的目标**上。注意 enemy 这个形参
            # 实际传进来的就是 _player_turn 里选中的那个 foe（不一定是主敌人）。
            # v57 修复：alive_foes 的第一个参数必须是「真正的主敌人」——
            # 用当前存活列表的 foes[0]（start_battle 排序保证主敌人优先），
            # 否则选中随从时主敌人会从 alive 里消失、AOE 漏掉 Boss。
            # 当前选中目标（enemy 形参）只决定满额伤害的落点。
            # v57 修复：all_foes 由 _player_turn 传入（完整存活列表，
            # foes[0] 是主敌人）。兜底用旧逻辑。
            foe_list = all_foes if all_foes else BattleSystem._alive_foes(enemy, escorts)
            if not foe_list:
                return BattleSystem.HELP
            main_enemy = foe_list[0]
            alive = [f for f in foe_list if f.HP > 0]
            if not alive:
                return BattleSystem.HELP
            main_target = enemy if enemy in alive else alive[0]
            extra = [t for t in alive if t is not main_target]
            result = player.cast_spell(sp, enemy_target=main_target,
                                       extra_targets=extra, round_no=round_no)
            if result in ("mp_insufficient", "on_cooldown"):
                return BattleSystem.HELP
            return bool(result)

    @staticmethod
    def _enemy_turn(player: PlayerCharacter, enemy: Enemy,
                    escorts: Optional[List[Enemy]] = None) -> None:
        ConsoleUI.display_message("\n── 敌人行动 ──")
        for foe in BattleSystem._alive_foes(enemy, escorts or []):
            if player.HP <= 0:
                break
            if foe.is_stunned():
                foe.consume_stun()
                ConsoleUI.display_message(Palette.paint(
                    f"{foe.name} 被定身，无法行动！", "good"))
            else:
                foe.execute_intent(player)
            regen = foe.tick_trait_regen()
            if regen:
                ConsoleUI.display_message(
                    Palette.paint(f"  {foe.name} 再生了 {regen} HP", "bad"))
        if player.HP <= 0:
            ConsoleUI.display_message("你在战斗中倒下了……")

    @staticmethod

    def _grant_or_gold(player: PlayerCharacter, item: Item, fallback_gold: int) -> None:
        """背包满时折成金币，避免「打赢了却什么也没拿到」。"""
        if player.add_item(item):
            ConsoleUI.display_message(f"获得 {item.name}！")
        else:
            player.add_gold(fallback_gold)
            ConsoleUI.display_message(
                f"背包已满，{item.name} 折算为 {fallback_gold} 金币。")

    @staticmethod
    def _handle_loot(player: PlayerCharacter, enemy: Enemy):
        if not enemy.loot:
            return
        gold_total = sum(it.amount for it in enemy.loot if isinstance(it, GoldPouch))
        others = [i for i in enemy.loot if not isinstance(i, GoldPouch)]
        if gold_total > 0:
            player.add_gold(gold_total)
            ConsoleUI.display_message(f"额外获得 {gold_total} 金币!")
        for item in others:
            BattleSystem._grant_or_gold(player, item, max(5, item.get_value() // 2))

    @staticmethod
    def _offer_reward(player: PlayerCharacter, enemy: Enemy) -> None:
        """精英战奖励三选一：卷轴 / 词条装备 / 金币+药水（doubao_v5）。"""
        scroll_pool = LootGenerator._filter_scrolls(enemy.level, True, player.job)
        # v57 修复：三选一按敌人等级过滤——Lv1 杀精英不该直接拿龙魂法袍
        equip_pool = [t for cat in ("weapons", "armors") for t in ITEM_TEMPLATES[cat]
                      if t.get("special") and LootGenerator._job_allows(t, player.job)
                      and t.get("ATK", t.get("DEF", 0)) <= 2 + enemy.level * 2]
        options: List[Tuple[str, Any]] = []
        if scroll_pool:
            options.append(("卷轴", random.choice(scroll_pool)))
        if equip_pool:
            options.append(("词条装备", random.choice(equip_pool)))
        options.append(("金币+药水", None))

        ConsoleUI.display_message(Palette.paint("\n=== 精英战利品：三选一 ===", "title"))
        labels = []
        for i, (kind, payload) in enumerate(options, 1):
            if payload is None:
                labels.append(f"{i}. 金币 {40 + enemy.level * 8} + 中型生命药水 x1")
            elif kind == "卷轴":
                jobs = get_spell_jobs(payload["spell_enum"]) or ["全职业"]
                labels.append(
                    f"{i}. 卷轴：{SPELL_BOOK[payload['spell_enum']]['name']}"
                    f"（限{'/'.join(JOB_NAMES.get(j, j) for j in jobs)}）")
            else:
                labels.append(f"{i}. {payload['name']}{describe_special(payload.get('special'))}")
        ConsoleUI.display_formatted("可选", labels)
        idx = ConsoleUI.get_int("选择(0放弃): ", min_val=0, max_val=len(options))
        if not idx:
            ConsoleUI.display_message("你放弃了战利品。")
            return
        kind, payload = options[idx - 1]
        if payload is None:
            player.add_gold(40 + enemy.level * 8)
            potion = ItemFactory.create_from_template(ITEM_TEMPLATES["potions"][1])
            BattleSystem._grant_or_gold(player, potion, 20)
        else:
            item = ItemFactory.create_from_template(payload)
            BattleSystem._grant_or_gold(player, item, max(10, item.get_value() // 2))


# =============== 换装预览（v19） ===============

class EquipPreview:
    """换装预览：模拟「装备这件之后」的属性快照，逐项对比。

    解决的问题：玩家换装备时会自动卸下旧装备，但界面只显示新装备的描述，
    玩家不知道 ATK 涨了多少、闪避掉了多少、套装会不会因此失效。

    实现方式：deepcopy 一个玩家影子对象，在影子对象上执行换装，
    然后取两份快照做差。不修改真实玩家，不依赖任何 UI。
    """

    # (key, 显示名, 单位类型, 越高越好)
    # type: "flat" 绝对值 / "pct" 百分比 / "int" 整数
    METRICS = [
        ("atk",      "攻击力",     "flat"),
        ("defense",  "防御力",     "flat"),
        ("dmg_min",  "普攻下限",   "flat"),
        ("dmg_max",  "普攻上限",   "flat"),
        ("crit",     "暴击率",     "pct"),
        ("crit_dmg", "暴击伤害",   "pct"),
        ("dodge",    "闪避",       "pct"),
        ("lifesteal", "吸血",      "pct"),
        ("thorns",   "荆棘反伤",   "pct"),
        ("mp_regen", "每回合回蓝", "int"),
    ]

    # ---------- 快照 ----------

    @staticmethod
    def snapshot(player: PlayerCharacter) -> Dict[str, Any]:
        """取一份可比对的属性快照（不产生副作用）。

        atk 用 get_total_atk() 而不是 calculate_stats()[0]：后者不含
        战斗天赋 +1、战士武器 1.2 倍加成，而 dmg_min/max 走的是
        get_physical_damage()（含全部加成）。两者口径不一致时，战士换
        武器会出现「攻击力 +3、普攻 +4」这种玩家看不懂的对不上。
        """
        _, defense = player.calculate_stats()
        lo, hi = player.get_physical_damage()
        sets = tuple(sorted(s["name"] for s in player.active_sets()))
        return {
            "atk": player.get_total_atk(),
            "defense": defense,
            "dmg_min": lo,
            "dmg_max": hi,
            "crit": player.get_crit_rate(),
            "crit_dmg": player.get_special("crit_damage"),
            "dodge": player.get_dodge_rate(),
            "lifesteal": player.get_special("lifesteal"),
            "thorns": player.get_special("thorns"),
            "mp_regen": int(player.get_special("mp_regen")),
            # v57：法系词条进快照，_power_score 才有料可算
            "spell_dmg": player.get_special("spell_dmg"),
            "spell_fire": player.get_special("spell_fire"),
            "spell_ice": player.get_special("spell_ice"),
            "spell_lightning": player.get_special("spell_lightning"),
            "spell_holy": player.get_special("spell_holy"),
            "spell_shadow": player.get_special("spell_shadow"),
            "spell_poison": player.get_special("spell_poison"),
            "mp_discount": player.get_special("mp_discount"),
            "sets": sets,
            "weapon": player.weapon.name,
            "armor": player.armor.name,
        }

    @staticmethod
    def simulate(player: PlayerCharacter, item: "Item") -> Dict[str, Any]:
        """把 item 装到影子玩家上，返回它的快照。

        - 武器/护甲：直接替换对应槽位（旧装备按正常流程回背包）
        - 其他物品：原样返回当前快照（用于统一调用）
        """
        shadow = copy.deepcopy(player)
        if isinstance(item, Weapon):
            shadow.weapon = copy.deepcopy(item)
        elif isinstance(item, Armor):
            shadow.armor = copy.deepcopy(item)
        return EquipPreview.snapshot(shadow)

    # ---------- 渲染 ----------

    @staticmethod
    def format_value(key: str, value: Any, unit: str) -> str:
        if unit == "pct":
            return f"{value * 100:.0f}%"
        if unit == "int":
            return f"{int(value)}"
        return f"{int(value)}"

    @staticmethod
    def format_delta(key: str, before: Any, after: Any, unit: str) -> str:
        """返回带符号的变化量，如 "+4" / "-8%" / "不变"。"""
        if unit == "pct":
            diff = (after - before) * 100
            if abs(diff) < 0.5:
                return "不变"
            return f"{diff:+.0f}%"
        diff = after - before
        if diff == 0:
            return "不变"
        return f"{diff:+d}"

    @staticmethod
    def delta_style(key: str, before: Any, after: Any) -> str:
        """涨了绿色、跌了红色。

        不按「数值越大越好」一刀切：荆棘反伤、吸血、回蓝都是越高越好，
        所以只有真正的「下降」才标红。唯一例外没有。
        """
        if isinstance(before, float) or isinstance(after, float):
            if abs(after - before) < 0.0005:
                return "dim"
        elif after == before:
            return "dim"
        return "good" if after > before else "bad"

    @classmethod
    def describe(cls, player: PlayerCharacter, item: "Item",
                 title: Optional[str] = None) -> List[str]:
        """生成预览文本行（不打印，便于测试与其他界面复用）。"""
        before = cls.snapshot(player)
        after = cls.simulate(player, item)
        lines: List[str] = []

        # 槽位替换说明
        slot_name = "武器" if isinstance(item, Weapon) else (
            "护甲" if isinstance(item, Armor) else None)
        if slot_name is None:
            return [f"{item.name} 不是可装备物品。"]

        current = before["weapon"] if isinstance(item, Weapon) else before["armor"]
        empty_tag = "空手" if isinstance(item, Weapon) else "无护甲"
        if current == empty_tag:
            lines.append(Palette.paint(
                f"  {slot_name}：{empty_tag} → {item.name}", "good"))
        else:
            lines.append(Palette.paint(
                f"  {slot_name}：{current} → {item.name}", "title"))
            lines.append(Palette.paint(
                f"            （{current} 会退回背包）", "dim"))

        # 属性对比表
        lines.append("  ── 属性变化 ──")
        width = max(len(label) for _, label, _ in cls.METRICS)
        for key, label, unit in cls.METRICS:
            b, a = before[key], after[key]
            b_txt = cls.format_value(key, b, unit)
            a_txt = cls.format_value(key, a, unit)
            d_txt = cls.format_delta(key, b, a, unit)
            style = cls.delta_style(key, b, a)
            pad = " " * (width - len(label))
            lines.append(
                f"  {label}{pad}  {b_txt:>7} → {a_txt:>7}   "
                + Palette.paint(d_txt, style))

        # 套装变化：这条最容易被忽略，也最关键
        lost = [s for s in before["sets"] if s not in after["sets"]]
        gained = [s for s in after["sets"] if s not in before["sets"]]
        if lost:
            lines.append(Palette.paint(
                f"  ⚠ 套装失效：{'、'.join(lost)}（凑不齐 2 件）", "bad"))
        if gained:
            lines.append(Palette.paint(
                f"  ✔ 套装激活：{'、'.join(gained)}", "good"))
        if before["sets"] or gained:
            keep = [s for s in after["sets"] if s in before["sets"]]
            if keep and not lost and not gained:
                lines.append(Palette.paint(
                    f"  套装维持：{'、'.join(keep)}", "dim"))

        # 词条差异（新装备带来的 / 丢掉的）
        diff = cls._special_diff(player, item)
        if diff:
            lines.append("  ── 词条变化 ──")
            for text, style in diff:
                lines.append("  " + Palette.paint(text, style))

        # 总评：给一个一眼能懂的结论
        lines.append("  " + cls._verdict(before, after, lost, gained))
        return lines

    @staticmethod
    def _special_diff(player: PlayerCharacter, item: "Item") -> List[Tuple[str, str]]:
        """新旧装备的词条差异（只列出变化的键）。"""
        if not isinstance(item, (Weapon, Armor)):
            return []
        current = player.weapon if isinstance(item, Weapon) else player.armor
        old_sp = dict(getattr(current, "special", {}) or {})
        new_sp = dict(getattr(item, "special", {}) or {})
        out: List[Tuple[str, str]] = []
        for key in sorted(set(old_sp) | set(new_sp)):
            old_v = old_sp.get(key, 0.0)
            new_v = new_sp.get(key, 0.0)
            if abs(new_v - old_v) < 1e-9:
                continue
            label = SPECIAL_LABELS.get(key, key)
            if key == "mp_regen":
                text = f"{label}  {int(old_v)} → {int(new_v)}"
            else:
                text = f"{label}  {old_v * 100:.0f}% → {new_v * 100:.0f}%"
            out.append((text, "good" if new_v > old_v else "bad"))
        return out

    # 词条换算成「等效百分比价值」，只用于结论打分，不参与实际结算。
    # 权重来自粗略的实战价值：1% 暴击约等于 1.5% 输出，吸血/闪避更值钱。
    SPECIAL_WEIGHT = {
        "crit": 1.5, "crit_damage": 0.6, "lifesteal": 1.2,
        "dodge": 1.2, "thorns": 0.8, "mp_regen": 1.5,
        "spell_dmg": 1.0, "spell_ice": 0.8, "spell_fire": 0.8,
        "spell_lightning": 0.8, "spell_holy": 0.8, "spell_shadow": 0.8,
        "spell_poison": 0.8, "spell_physical": 0.8,
        "mp_discount": 1.0, "damage_taken": -1.0,
    }

    @classmethod
    def _power_score(cls, snap: Dict[str, Any]) -> float:
        """把一份快照折算成单一评分，用于「涨/跌」的结论。

        评分里同时含输出、生存、词条三个维度，避免出现
        「普攻 +1 但暴击 -12%、暴伤 -10%」却被判成「明确提升」。
        """
        dmg = (snap["dmg_min"] + snap["dmg_max"]) / 2
        crit_factor = 1 + snap["crit"] * (cls.SPECIAL_WEIGHT["crit"] - 1)             + snap["crit"] * snap["crit_dmg"]
        score = dmg * max(1.0, crit_factor)
        # 生存：防御 + 闪避 + 吸血 + 荆棘（粗算）
        score += snap["defense"] * 0.8
        score += snap["dodge"] * 60 + snap["lifesteal"] * 40 + snap["thorns"] * 30
        score += snap["mp_regen"] * 3
        # v57 修复：法系词条计入评分——法师换龙魂法袍不再被判"明显下降"。
        # 以基础 ATK 为参照折算：1% 法伤 ≈ 1% 输出。
        base = max(1.0, dmg)
        spell_pct = (snap.get("spell_dmg", 0) + snap.get("spell_fire", 0)
                     + snap.get("spell_ice", 0) + snap.get("spell_lightning", 0)
                     + snap.get("spell_holy", 0) + snap.get("spell_shadow", 0)
                     + snap.get("spell_poison", 0))
        score += base * spell_pct
        score += base * 0.5 * snap.get("mp_discount", 0)
        return score

    @classmethod
    def _verdict(cls, before: Dict[str, Any], after: Dict[str, Any],
                 lost: List[str], gained: List[str]) -> str:
        """一句话结论，避免玩家自己算。"""
        score_b = cls._power_score(before)
        score_a = cls._power_score(after)
        delta = (score_a - score_b) / max(1.0, score_b)

        if lost:
            return Palette.paint(
                f"结论：会让套装「{'、'.join(lost)}」失效（战力 "
                f"{delta:+.0%}），换之前想清楚。", "bad")
        if delta >= 0.10:
            return Palette.paint(f"结论：明显提升（战力 {delta:+.0%}），可以换。", "good")
        if delta <= -0.10:
            return Palette.paint(f"结论：明显下降（战力 {delta:+.0%}），建议别换。", "bad")
        if delta > 0.02:
            return Palette.paint(f"结论：小幅提升（战力 {delta:+.0%}），可以换。", "good")
        if delta < -0.02:
            return Palette.paint(f"结论：小幅下降（战力 {delta:+.0%}），斟酌。", "warn")
        if gained:
            return Palette.paint(f"结论：激活套装「{'、'.join(gained)}」，值得换。", "good")
        return Palette.paint(
            f"结论：两者接近（战力 {delta:+.0%}），按词条和手感取舍。", "dim")

    # ---------- 入口 ----------

    @classmethod
    def show(cls, player: PlayerCharacter, item: "Item") -> None:
        """在控制台打印完整预览。"""
        ConsoleUI.display_message(Palette.paint(
            f"\n=== 装备预览：{item.name} ===", "title"))
        ConsoleUI.display_message(f"  {item.get_description()}")
        for line in cls.describe(player, item):
            ConsoleUI.display_message(line)


# =============== 商店 ===============

class ShopSystem:
    _TYPE_TO_CATEGORY = {"potion": "potions", "weapon": "weapons",
                         "armor": "armors", "scroll": "scrolls"}

    # ---------- 出售建议（v21） ----------
    #
    # 判断「这件东西还留着有用吗」，而不是简单看稀有度。
    # 每条规则都要能说清理由 —— 玩家看到标记要知道为什么。

    @staticmethod
    def sell_advice(item: Item, player: PlayerCharacter) -> Tuple[str, str]:
        """返回 (理由文案, 标记)。

        标记取值：
          - "good"/"dim"/"bad"：理由文案的配色，表示**建议出售**
          - "keep"：不建议卖（如可凑套装），文案为空
          - ""    ：无意见
        """
        if isinstance(item, Scroll):
            return ShopSystem._advice_scroll(item, player)
        if isinstance(item, Equipment):
            return ShopSystem._advice_equipment(item, player)
        if isinstance(item, Potion):
            return ShopSystem._advice_potion(item, player)
        return "", ""

    @staticmethod
    def _advice_scroll(item: "Scroll", player: PlayerCharacter) -> Tuple[str, str]:
        spell_enum = item.spell_enum
        # 1) 已经会了：完全没用，卖
        if spell_enum in player.spells:
            return "已学会", "good"
        # 2) 职业不符：学不了，卖
        jobs = get_spell_jobs(spell_enum)
        if jobs and player.job not in jobs:
            allowed = "/".join(JOB_NAMES.get(j, j) for j in jobs)
            return f"仅限{allowed}", "good"
        # 3) 升级会自动学会：迟早白送，卖
        learn_level = SPELL_BOOK[spell_enum].get("learn_level")
        if learn_level is not None and learn_level > player.level:
            return f"Lv{learn_level}自动学", "good"
        # 4) 只能靠卷轴获得 / 已到等级：有用，别卖
        return "", ""

    @staticmethod
    def _advice_equipment(item: "Equipment", player: PlayerCharacter) -> Tuple[str, str]:
        # 1) 职业不符：穿不了，卖
        if not item.can_equip(player.job):
            allowed = "/".join(JOB_NAMES.get(j, j) for j in item.job_restriction or [])
            return f"限{allowed}", "good"

        # 2) 差一件就成套：必须排在「弱于当前装备」之前。
        #    否则穿霜铁武器时，一件比身上护甲略弱的霜铁护甲会先被判定
        #    「建议卖」—— 而它恰恰是激活套装的关键件。
        set_id = getattr(item, "set_id", None)
        if set_id:
            equipped_sets = {getattr(e, "set_id", None)
                             for e in (player.weapon, player.armor)}
            # 已经穿着同一套的另一件 => 穿上这件就成套，强烈建议留
            if set_id in equipped_sets:
                return "", "keep"

        # 3) 当前装备比它强：卖（用同一套战力评分，和换装预览口径一致）
        is_weapon = isinstance(item, Weapon)
        current = player.weapon if is_weapon else player.armor
        empty_cls = EmptyWeapon if is_weapon else EmptyArmor
        if not isinstance(current, empty_cls):
            before = EquipPreview.snapshot(player)
            after = EquipPreview.simulate(player, item)
            score_cur = EquipPreview._power_score(before)
            score_new = EquipPreview._power_score(after)
            # current 换 item 后分数下降 => item 更弱
            if score_new < score_cur * 0.97:
                drop = (score_cur - score_new) / max(1.0, score_cur)
                return f"弱于当前装备 {drop:.0%}", "good"

        # 4) 套装件但不是凑套的那件：不算建议卖，也不留
        if set_id:
            return "", ""

        # 5) 有词条且不弱：留着
        if item.special:
            return "", ""

        return "", ""

    @staticmethod
    def _advice_potion(item: "Potion", player: PlayerCharacter) -> Tuple[str, str]:
        # 药水按「回血量 / 当前上限」判断：低于 20% 视为过时
        cap = {"HP": player.HP_MAX, "MP": player.MP_MAX,
               "BOTH": max(player.HP_MAX, player.MP_MAX)}.get(item.effect, player.HP_MAX)
        if cap > 0 and item.heal_value / cap < 0.20:
            pct = int(item.heal_value * 100 / cap)
            return f"仅回{pct}%上限", "dim"
        return "", ""

    @staticmethod
    def summarize_advice(player: PlayerCharacter,
                         items: List[Item]) -> Tuple[List[str], int]:
        """把「建议出售」的条目整理成一段话，并返回预计总价。"""
        groups: Dict[str, List[Tuple[str, int]]] = {}
        total = 0
        for it in items:
            reason, style = ShopSystem.sell_advice(it, player)
            if not reason or style == "keep":
                continue
            price = int(it.get_value() * BalanceConstants.SELL_PRICE_RATIO)
            groups.setdefault(reason, []).append((it.name, price))
            total += price
        lines: List[str] = []
        for reason, entries in sorted(groups.items(), key=lambda kv: -len(kv[1])):
            names = "、".join(n for n, _ in entries[:4])
            more = f" 等 {len(entries)} 件" if len(entries) > 4 else ""
            sub = sum(p for _, p in entries)
            lines.append(f"  {reason}：{names}{more}（{sub}金）")
        return lines, total

    @staticmethod
    def sell_recommended(player: PlayerCharacter) -> None:
        """一键卖掉所有被标记的物品。"""
        items_all = []
        for cat in ["potions", "scrolls", "weapons", "armors"]:
            items_all.extend(list(player.inventory[cat]))
        targets = [it for it in items_all
                   if ShopSystem.sell_advice(it, player)[0]]
        if not targets:
            ConsoleUI.display_message("没有需要清理的物品。")
            return
        total = 0
        for it in targets:
            price = int(it.get_value() * BalanceConstants.SELL_PRICE_RATIO)
            cat = it.get_category()
            if it in player.inventory[cat]:
                player.inventory[cat].remove(it)
                total += price
        player.add_gold(total)
        ConsoleUI.display_message(Palette.paint(
            f"清理了 {len(targets)} 件物品，获得 {total} 金币！", "good"))

    @staticmethod
    def _info(data: Dict[str, Any]) -> str:
        itype = data["item_type"]
        if itype == "potion":
            eff = {"HP": "HP", "MP": "MP", "BOTH": "HP/MP"}.get(data["effect"], "HP")
            return f"{data['name']} (恢复{data['heal_value']}{eff})"
        if itype == "weapon":
            return (f"{data['name']} ATK+{data['ATK']} "
                    f"伤害:{data['damage_range'][0]}-{data['damage_range'][1]}"
                    f"{describe_special(data.get('special'))}")
        if itype == "armor":
            return (f"{data['name']} DEF+{data['DEF']}"
                    f"{describe_special(data.get('special'))}")
        # 卷轴：带上「这法术是干什么的」一句话，不必再点进去猜
        spell_enum = data["spell_enum"]
        role = SpellSystem.get_role(spell_enum)
        short = role.split("，")[0].rstrip("。")
        return f"{data['name']} → {SPELL_BOOK[spell_enum]['name']}（{short}）"

    @staticmethod
    def buy_items(player: PlayerCharacter):
        shop_inventory = get_shop_inventory()
        ConsoleUI.display_message(f"\n=== 商店 === 金币: {player.gold}")
        # v20: 45 件商品一次列全太长，先选分类。玩家想买卷轴就只看卷轴。
        cat_names = {"potions": "药水", "weapons": "武器",
                     "armors": "护甲", "scrolls": "卷轴"}
        type_to_cat = {"potion": "potions", "weapon": "weapons",
                       "armor": "armors", "scroll": "scrolls"}
        counts = {c: 0 for c in cat_names}
        for d in shop_inventory:
            c = type_to_cat.get(d["item_type"])
            if c:
                counts[c] += 1
        ConsoleUI.display_message(
            "1.药水(%d) 2.武器(%d) 3.护甲(%d) 4.卷轴(%d) 5.全部"
            % (counts["potions"], counts["weapons"], counts["armors"], counts["scrolls"]))
        # 文案曾经写成「5.全部(0返回)」——那是**下一层**（选具体商品）的
        # 语义，抄到这一层就成了谎话：这里的 valid_options 只有 1~5，
        # 按 0 会被判「这个键当前不可用」，而底栏又照着文案提示 0 可返回。
        # 现在 0 本层也真的当返回（与下一层一致），文案才立得住。
        cat_choice = ConsoleUI.get_choice("选择分类(0返回): ",
                                          ["1", "2", "3", "4", "5", "0"])
        if cat_choice in (None, "0", "5"):
            # 0 退回上一层（离开商店）；5 表示不限分类，继续往下选商品
            if cat_choice == "0":
                return
            wanted = None
        else:
            wanted = {"1": "potions", "2": "weapons",
                      "3": "armors", "4": "scrolls"}[cat_choice]

        display = []
        item_map: Dict[int, Dict[str, Any]] = {}
        idx = 0
        for data in shop_inventory:
            cat = ShopSystem._TYPE_TO_CATEGORY.get(data["item_type"])
            if cat is None:
                continue
            if wanted and cat != wanted:
                continue
            idx += 1
            jr = data.get("job_restriction")
            jr_str = f"(限{'/'.join(JOB_NAMES.get(j, j) for j in jr)})" if jr else ""
            price = max(1, int(data["shop_value"] * BalanceConstants.SHOP_PRICE_RATIO))
            # 装备类顺手标出「比身上的强还是弱」，免得买完才后悔
            tag = ""
            if data["item_type"] in ("weapon", "armor"):
                tag = InventorySystem._compare_tag(
                    player, ItemFactory.create_from_template(data))
            display.append(
                f"{idx}. {ShopSystem._info(data)}{tag} {jr_str} - {price}金")
            item_map[idx] = data
        if not display:
            ConsoleUI.display_message("商店暂无商品")
            return
        ConsoleUI.display_formatted(
            f"可购买商品（{cat_names.get(wanted, '全部')}）", display)
        choice = ConsoleUI.get_int("输入编号(0返回): ", min_val=0, max_val=len(item_map))
        if choice is None or choice == 0:
            return
        data = item_map[choice]
        price = max(1, int(data["shop_value"] * BalanceConstants.SHOP_PRICE_RATIO))
        cat = ShopSystem._TYPE_TO_CATEGORY[data["item_type"]]
        if data.get("job_restriction") and player.job not in data["job_restriction"]:
            ConsoleUI.display_message(
                f"该商品仅限{'/'.join(JOB_NAMES.get(j, j) for j in data['job_restriction'])}使用")
            return
        if not player.can_add_item(cat):
            cat_name = {"potions": "药水", "weapons": "武器",
                        "armors": "护甲", "scrolls": "卷轴"}.get(cat, cat)
            ConsoleUI.display_message(f"{cat_name}背包已满，无法购买")
            return
        if data["item_type"] in ("weapon", "armor"):
            preview_item = ItemFactory.create_from_template(data)
            EquipPreview.show(player, preview_item)
            confirm = ConsoleUI.get_choice(" 购买? (y/n): ", ["y", "n"])
            if confirm != "y":
                return
        elif data["item_type"] == "scroll":
            # 卷轴：买之前把「用途 / 数值 / 学不学得到」摊开讲清楚，
            # 尤其是「LvN 升级会自动学会」这种，避免花冤枉钱。
            ConsoleUI.display_message(Palette.paint(
                f"\n=== 卷轴详情：{data['name']} ===", "title"))
            for line in SpellSystem.describe_for_shop(data, player):
                ConsoleUI.display_message(line)
            status, style = SpellSystem.learn_status(data["spell_enum"], player)
            if style == "dim":
                if ConsoleUI.get_choice(" 已经会了，还买吗? (y/n): ",
                                        ["y", "n"]) != "y":
                    return
            elif style == "warn" and "自动学会" in status:
                if ConsoleUI.get_choice(" 仍要购买? (y/n): ", ["y", "n"]) != "y":
                    return
            else:
                if ConsoleUI.get_choice(" 购买? (y/n): ", ["y", "n"]) != "y":
                    return
        elif data["item_type"] == "potion":
            heal = data["heal_value"]
            effect = data["effect"]
            fill = {"HP": player.HP_MAX, "MP": player.MP_MAX,
                    "BOTH": max(player.HP_MAX, player.MP_MAX)}.get(effect, player.HP_MAX)
            pct = heal / max(1, fill)
            ConsoleUI.display_message(
                f"  {data['name']}：回复 {heal} 点"
                f"（约为你现在上限的 {pct:.0%}）")
            if ConsoleUI.get_choice(" 购买? (y/n): ", ["y", "n"]) != "y":
                return
        if not player.spend_gold(price):
            ConsoleUI.display_message("金币不足")
            return
        item = ItemFactory.create_from_template(data)
        if not player.add_item(item):
            player.add_gold(price)
            ConsoleUI.display_message("背包异常，已退还金币")
            return
        ConsoleUI.display_message(f"成功购买：{item.name}")

    @staticmethod
    def sell_items(player: PlayerCharacter):
        items_all = []
        for cat in ["potions", "scrolls", "weapons", "armors"]:
            items_all.extend(player.inventory[cat])
        if not items_all:
            ConsoleUI.display_message("背包中无可出售物品!")
            return

        # 1) 先给出「建议清理」摘要：哪些是废的、能换多少钱
        summary, total = ShopSystem.summarize_advice(player, items_all)
        if summary:
            ConsoleUI.display_message(Palette.paint(
                "\n=== 建议出售（这些留着没用）===", "title"))
            for line in summary:
                ConsoleUI.display_message(Palette.paint(line, "good"))
            ConsoleUI.display_message(Palette.paint(
                f"  全部清掉可得 {total} 金", "gold"))
            if ConsoleUI.get_choice(
                    f" 一键卖出这些（{total}金）? (y/n): ", ["y", "n"]) == "y":
                ShopSystem.sell_recommended(player)
                return

        # 2) 逐件列表：每件带出售理由
        display = []
        mapping: Dict[int, Item] = {}
        for i, it in enumerate(items_all, 1):
            price = int(it.get_value() * BalanceConstants.SELL_PRICE_RATIO)
            reason, style = ShopSystem.sell_advice(it, player)
            if style == "keep":
                tag = "  " + Palette.paint("[可凑套装·建议留]", "warn")
            elif reason:
                tag = "  " + Palette.paint(f"[{reason}]", style)
            else:
                tag = ""
            display.append(f"{i}. {it.get_description()}{tag} - {price}金")
            mapping[i] = it
        keep = [it.name for it in items_all
                if ShopSystem.sell_advice(it, player)[1] == "keep"]
        if keep:
            ConsoleUI.display_message(Palette.paint(
                "  建议保留：" + "、".join(keep[:5])
                + "（凑齐套装能激活额外效果）", "warn"))
        ConsoleUI.display_formatted("可出售物品", display)
        if summary:
            ConsoleUI.display_message(Palette.paint(
                "  标记建议卖的可以放心清；没有标记的视你的需要保留", "dim"))
        choice = ConsoleUI.get_int("输入编号(0返回): ", min_val=0, max_val=len(mapping))
        if choice is None or choice == 0:
            return
        item = mapping[choice]
        cat = item.get_category()
        price = int(item.get_value() * BalanceConstants.SELL_PRICE_RATIO)
        player.inventory[cat].remove(item)
        player.add_gold(price)
        ConsoleUI.display_message(f"出售了 {item.name}，获得 {price} 金币!")


# =============== 装备管理（带换装预览） ===============

class InventorySystem:
    @staticmethod
    def use_item(player: PlayerCharacter) -> bool:
        usable = player.inventory["potions"] + player.inventory["scrolls"]
        if not usable:
            ConsoleUI.display_message("没有可用物品!")
            return False
        display = []
        mapping: Dict[int, Tuple[Item, str]] = {}
        idx = 1
        for p in player.inventory["potions"]:
            line = f"{idx}. {p.get_description()}"
            # 满血时药水暂时用不上：标灰而不是标红——
            # 红是「永远不能用」，灰是「现在用不上」，两者含义不同。
            style = ""
            if getattr(p, "effect", None) == "HP" and player.HP >= player.HP_MAX:
                style = "dim"
            elif getattr(p, "effect", None) == "MP" and player.MP >= player.MP_MAX:
                style = "dim"
            display.append(ConsoleUI.paint_item_line(line, style))
            mapping[idx] = (p, "potions")
            idx += 1
        for s in player.inventory["scrolls"]:
            # 已学会 -> 灰（重复学没意义）；职业不符 -> 红（不能用）
            style = ConsoleUI.item_style_for_scroll(s, player)
            note = ""
            if style == "dim":
                note = "  ← 已学会"
            elif style == "bad":
                jobs = get_spell_jobs(s.spell_enum) or []
                note = f"  ← 限{'/'.join(JOB_NAMES.get(j, j) for j in jobs)}"
            line = f"{idx}. {s.get_description()}{note}"
            display.append(ConsoleUI.paint_item_line(line, style))
            mapping[idx] = (s, "scrolls")
            idx += 1
        ConsoleUI.display_formatted("可使用物品", display)
        if any(ConsoleUI.item_style_for_scroll(s, player) in ("dim", "bad")
               for s in player.inventory["scrolls"]):
            ConsoleUI.display_message(Palette.paint(
                "  灰色 = 用不上（已学会/暂时满血）  红色 = 职业不符", "dim"))
        choice = ConsoleUI.get_int("使用哪个物品(0返回): ", min_val=0,
                                   max_val=len(mapping))
        if choice is None or choice == 0:
            return False
        item, cat = mapping[choice]
        if item.use(player):
            player.inventory[cat].remove(item)
            return True
        # 没真的用掉（满血 / 学过的卷轴 / 职业不符）：物品保留，返回 False
        return False

    @staticmethod
    def manage_equipment(player: PlayerCharacter):
        while True:
            has_weapon_bag = bool(player.inventory["weapons"])
            has_armor_bag = bool(player.inventory["armors"])
            w_equipped = not isinstance(player.weapon, EmptyWeapon)
            a_equipped = not isinstance(player.armor, EmptyArmor)

            ConsoleUI.display_message(Palette.paint("\n=== 装备管理 ===", "title"))
            ConsoleUI.display_message(
                f"  当前武器：{player.weapon.get_description()}")
            ConsoleUI.display_message(
                f"  当前护甲：{player.armor.get_description()}")
            # 选项后面直接标可用数量与「空」，玩家不用点进去才知道没东西
            ConsoleUI.display_message(
                f"1.装备武器（背包 {len(player.inventory['weapons'])} 件）"
                + ("" if has_weapon_bag else Palette.paint("  ← 背包里没有武器", "dim")))
            ConsoleUI.display_message(
                f"2.装备护甲（背包 {len(player.inventory['armors'])} 件）"
                + ("" if has_armor_bag else Palette.paint("  ← 背包里没有护甲", "dim")))
            ConsoleUI.display_message(
                "3.卸下武器"
                + ("" if w_equipped else Palette.paint("  ← 当前未装备", "dim")))
            ConsoleUI.display_message(
                "4.卸下护甲"
                + ("" if a_equipped else Palette.paint("  ← 当前未装备", "dim")))
            ConsoleUI.display_message("5.查看装备 6.返回")
            c = ConsoleUI.get_choice("选择(1-6): ", ["1", "2", "3", "4", "5", "6"])
            if c is None:
                break
            if c == "1":
                if has_weapon_bag:
                    InventorySystem._equip_menu(player, "weapons")
                else:
                    ConsoleUI.display_message("背包里没有武器可换。")
            elif c == "2":
                if has_armor_bag:
                    InventorySystem._equip_menu(player, "armors")
                else:
                    ConsoleUI.display_message("背包里没有护甲可换。")
            elif c == "3":
                if w_equipped:
                    InventorySystem._confirm_unequip(player, "weapons")
                else:
                    ConsoleUI.display_message("当前没有装备武器，无需卸下。")
            elif c == "4":
                if a_equipped:
                    InventorySystem._confirm_unequip(player, "armors")
                else:
                    ConsoleUI.display_message("当前没有装备护甲，无需卸下。")
            elif c == "5":
                InventorySystem.show_equipment(player)
            elif c == "6":
                break

    @staticmethod
    def _equip_menu(player: PlayerCharacter, category: str):
        """带换装预览的装备选择。

        v19: 先在列表里标出「相对当前装备的变化幅度」，选中后再展示
        完整对比表，让玩家确认后才真正换装。
        """
        inv = player.inventory[category]
        if not inv:
            ConsoleUI.display_message(f"没有可用{category}!")
            return
        while True:
            display = []
            for i, item in enumerate(inv, 1):
                tag = InventorySystem._compare_tag(player, item)
                usable = item.can_equip(player.job)
                ok = "" if usable else " [职业不符]"
                line = f"{i}. {item.get_description()}{tag}{ok}"
                # 职业不符整行标红：这类装备永远不会变成能用，
                # 和「暂时不如身上的」是不同的概念。
                style = "" if usable else "bad"
                display.append(ConsoleUI.paint_item_line(line, style))
            ConsoleUI.display_formatted(f"背包{category}", display)
            ConsoleUI.display_message(
                Palette.paint("  提示：▲提升 ▼下降 ＝持平；选中后看详细对比", "dim"))
            choice = ConsoleUI.get_int("选择(0返回): ", min_val=0, max_val=len(inv))
            if choice is None or choice == 0:
                return
            item = inv[choice - 1]
            if not item.can_equip(player.job):
                ConsoleUI.display_message(
                    f"{JOB_NAMES.get(player.job, player.job)}无法装备 {item.name}。")
                continue
            EquipPreview.show(player, item)
            confirm = ConsoleUI.get_choice(" 换装? (y/n): ", ["y", "n"])
            if confirm != "y":
                continue
            equip_method = (player.equip_weapon if category == "weapons"
                            else player.equip_armor)
            if equip_method(item):
                inv.remove(item)
            return

    @staticmethod
    def _compare_tag(player: PlayerCharacter, item: "Item") -> str:
        """列表里的一行速览标记：攻击和生存谁涨谁跌。"""
        if not isinstance(item, (Weapon, Armor)):
            return ""
        before = EquipPreview.snapshot(player)
        after = EquipPreview.simulate(player, item)
        dmg_b = (before["dmg_min"] + before["dmg_max"]) / 2
        dmg_a = (after["dmg_min"] + after["dmg_max"]) / 2
        marks = []
        if dmg_a > dmg_b + 0.5:
            marks.append("▲攻")
        elif dmg_a < dmg_b - 0.5:
            marks.append("▼攻")
        if after["defense"] > before["defense"]:
            marks.append("▲防")
        elif after["defense"] < before["defense"]:
            marks.append("▼防")
        style = "good" if len([m for m in marks if m.startswith("▲")]) > \
                         len([m for m in marks if m.startswith("▼")]) else (
            "bad" if any(m.startswith("▼") for m in marks) else "dim")
        text = " ".join(marks) if marks else "＝"
        return "  " + Palette.paint(f"[{text}]", style)

    @staticmethod
    def _confirm_unequip(player: PlayerCharacter, category: str):
        """卸下前也给出「少了这件会怎样」的提示。"""
        is_weapon = category == "weapons"
        current = player.weapon if is_weapon else player.armor
        empty_cls = EmptyWeapon if is_weapon else EmptyArmor
        if isinstance(current, empty_cls):
            ConsoleUI.display_message(
                f"未装备{'武器' if is_weapon else '护甲'}，无需卸下")
            return
        empty = empty_cls()
        before = EquipPreview.snapshot(player)
        after = EquipPreview.simulate(player, empty)
        ConsoleUI.display_message(Palette.paint(
            f"\n=== 卸下预览：{current.name} ===", "title"))
        width = max(len(label) for _, label, _ in EquipPreview.METRICS)
        changed = 0
        for key, label, unit in EquipPreview.METRICS:
            b, a = before[key], after[key]
            if b == a:
                continue
            changed += 1
            pad = " " * (width - len(label))
            ConsoleUI.display_message(
                f"  {label}{pad}  "
                f"{EquipPreview.format_value(key, b, unit):>7} → "
                f"{EquipPreview.format_value(key, a, unit):>7}   "
                + Palette.paint(
                    EquipPreview.format_delta(key, b, a, unit),
                    EquipPreview.delta_style(key, b, a)))
        if changed == 0:
            ConsoleUI.display_message("  卸下后属性无变化。")
        lost = [s for s in before["sets"] if s not in after["sets"]]
        if lost:
            ConsoleUI.display_message(Palette.paint(
                f"  ⚠ 会让套装「{'、'.join(lost)}」失效", "bad"))
        confirm = ConsoleUI.get_choice(" 确认卸下? (y/n): ", ["y", "n"])
        if confirm != "y":
            return
        if is_weapon:
            player.unequip_weapon()
        else:
            player.unequip_armor()

    @staticmethod
    def show_equipment(player: PlayerCharacter):
        """查看当前装备全貌（含套装与词条汇总）。"""
        ConsoleUI.display_message(Palette.paint("\n=== 当前装备 ===", "title"))
        ConsoleUI.display_message(f"  武器：{player.weapon.get_description()}")
        ConsoleUI.display_message(f"  护甲：{player.armor.get_description()}")
        atk, defense = player.calculate_stats()
        lo, hi = player.get_physical_damage()
        ConsoleUI.display_message(
            f"  攻击 {atk}  防御 {defense}  普攻 {lo}-{hi}")
        ConsoleUI.display_message(
            f"  暴击 {player.get_crit_rate():.0%}  "
            f"暴伤 {player.get_special('crit_damage'):.0%}  "
            f"闪避 {player.get_dodge_rate():.0%}")
        ConsoleUI.display_message(
            f"  吸血 {player.get_special('lifesteal'):.0%}  "
            f"荆棘 {player.get_special('thorns'):.0%}  "
            f"回蓝 {int(player.get_special('mp_regen'))}")
        sets = player.active_sets()
        if sets:
            for s in sets:
                ConsoleUI.display_message(Palette.paint(
                    f"  套装生效：{s['name']} —— {s['desc']}", "good"))
        else:
            # 差一件就成的套装，主动提示，避免玩家不知道自己在凑套
            pieces = player.set_pieces()
            for sid, n in pieces.items():
                if n == 1 and sid in SET_BONUSES:
                    ConsoleUI.display_message(Palette.paint(
                        f"  套装进度：{SET_NAMES.get(sid, sid)} 1/2"
                        f"（再穿一件可激活：{SET_BONUSES[sid]['desc']}）", "warn"))

    @staticmethod
    def show_inventory(player: PlayerCharacter):
        ConsoleUI.display_message("\n=== 背包内容 ===")
        cat_names = {"potions": "药水", "scrolls": "卷轴",
                     "weapons": "武器", "armors": "护甲"}
        for cat in ["potions", "scrolls", "weapons", "armors"]:
            ConsoleUI.display_message(f"\n{cat_names[cat]}:")
            if not player.inventory[cat]:
                ConsoleUI.display_message("  （空）")
            for it in player.inventory[cat]:
                tag = ""
                if cat in ("weapons", "armors"):
                    tag = InventorySystem._compare_tag(player, it)
                ConsoleUI.display_message(f"  - {it.get_description()}{tag}")
        ConsoleUI.display_message(f"\n金币: {player.gold}")
        for cat, limit in GameConstants.INVENTORY_LIMITS.items():
            ConsoleUI.display_message(
                f"  {cat_names[cat]}: {len(player.inventory[cat])}/{limit}")


# =============== 随机事件（doubao_v5，踩空格时触发） ===============

class RandomEventSystem:
    """踩到空格时的岔路抉择。

    设计原则：事件必须给「取舍」，而不是单纯发东西。
    每个事件最多 3 个选项，且都会消耗资源或承担风险。
    """

    @staticmethod
    def _random_scroll(player: PlayerCharacter) -> Optional[Item]:
        pool = LootGenerator._filter_scrolls(player.level + 1, player.level >= 4, player.job)
        if not pool:
            return None
        return ItemFactory.create_from_template(random.choice(pool))

    @staticmethod
    def _random_special_equip(player: PlayerCharacter) -> Optional[Item]:
        pool = [t for cat in ("weapons", "armors") for t in ITEM_TEMPLATES[cat]
                if t.get("special") and LootGenerator._job_allows(t, player.job)
                and t["value"] <= 60 + player.level * 10]
        if not pool:
            return None
        return ItemFactory.create_from_template(random.choice(pool))

    @staticmethod
    def _grant(player: PlayerCharacter, item: Optional[Item], silent: bool = False) -> bool:
        if item is None:
            return False
        if player.add_item(item):
            if not silent:
                ConsoleUI.display_message(f"获得 {item.name}！")
            return True
        ConsoleUI.display_message(f"背包已满，{item.name} 只能丢下。")
        return False

    @staticmethod
    def _potion_available(player: PlayerCharacter) -> Optional[Item]:
        return player.inventory["potions"][0] if player.inventory["potions"] else None

    # ---------- 事件实现 ----------

    @staticmethod
    def _altar(player: PlayerCharacter):
        ConsoleUI.display_message(Palette.paint("\n【神秘祭坛】石槽里凝着暗红的血。", "title"))
        ConsoleUI.display_message("1. 献上鲜血（损失 20% 最大生命）换永久攻击 +2")
        ConsoleUI.display_message("2. 离开")
        if ConsoleUI.get_choice("选择(1/2): ", ["1", "2"]) != "1":
            return
        cost = max(1, int(player.HP_MAX * 0.2))
        if player.HP <= cost:
            ConsoleUI.display_message("你太虚弱了，祭坛拒绝了你的血。")
            return
        player.HP -= cost
        player.ATK += 2
        ConsoleUI.display_message(Palette.paint(
            f"你失去 {cost} HP，攻击永久 +2。", "good"))

    @staticmethod
    def _wandering_merchant(player: PlayerCharacter):
        ConsoleUI.display_message(Palette.paint(
            "\n【流浪商人】他压低声音：'一卷看不清字的法术，45 金。'", "title"))
        ConsoleUI.display_message("1. 买下（45 金，随机卷轴） 2. 离开")
        if ConsoleUI.get_choice("选择(1/2): ", ["1", "2"]) != "1":
            return
        if not player.spend_gold(45):
            ConsoleUI.display_message("金币不足，商人耸了耸肩。")
            return
        scroll = RandomEventSystem._random_scroll(player)
        if scroll is None:
            player.add_gold(45)
            ConsoleUI.display_message("他翻了半天没找到货，把钱退给你了。")
            return
        RandomEventSystem._grant(player, scroll)

    @staticmethod
    def _wounded_adventurer(player: PlayerCharacter):
        ConsoleUI.display_message(Palette.paint(
            "\n【受伤的冒险者】他捂着伤口，指着远处。", "title"))
        ConsoleUI.display_message("1. 给他一瓶药水（消耗 1 瓶），换取宝藏情报与 30 EXP")
        ConsoleUI.display_message("2. 无视他")
        if ConsoleUI.get_choice("选择(1/2): ", ["1", "2"]) != "1":
            return
        potion = RandomEventSystem._potion_available(player)
        if potion is None:
            ConsoleUI.display_message("你翻遍背包，一瓶药水也没有。")
            return
        player.inventory["potions"].remove(potion)
        player.gain_exp(30)
        scroll = RandomEventSystem._random_scroll(player)
        if scroll is not None and player.add_item(scroll):
            ConsoleUI.display_message(f"他塞给你一张皱巴巴的卷轴：{scroll.name}。")
        else:
            player.add_gold(30)
            ConsoleUI.display_message("他掏不出谢礼，塞给你 30 金。")

    @staticmethod
    def _cursed_chest(player: PlayerCharacter):
        ConsoleUI.display_message(Palette.paint(
            "\n【诅咒宝箱】箱盖上钉着一根发黑的羽毛。", "title"))
        ConsoleUI.display_message("1. 强行打开（获得词条装备，但损失 15% 当前生命）")
        ConsoleUI.display_message("2. 离开")
        if ConsoleUI.get_choice("选择(1/2): ", ["1", "2"]) != "1":
            return
        item = RandomEventSystem._random_special_equip(player)
        cost = max(1, int(player.HP * 0.15))
        player.HP = max(1, player.HP - cost)
        ConsoleUI.display_message(Palette.paint(f"诅咒反噬：失去 {cost} HP。", "bad"))
        if item is None:
            ConsoleUI.display_message("箱子里只有一堆尘土。")
        else:
            RandomEventSystem._grant(player, item)

    @staticmethod
    def _gambler(player: PlayerCharacter):
        ConsoleUI.display_message(Palette.paint(
            "\n【赌徒】'50 金一局，赢了给你 120。'", "title"))
        ConsoleUI.display_message("1. 赌一局（50 金） 2. 离开")
        if ConsoleUI.get_choice("选择(1/2): ", ["1", "2"]) != "1":
            return
        if not player.spend_gold(50):
            ConsoleUI.display_message("你连赌注都凑不齐。")
            return
        if random.random() < 0.55:
            player.add_gold(120)
            ConsoleUI.display_message(Palette.paint("骰子停在六点：你赢了 120 金！", "good"))
        else:
            ConsoleUI.display_message("骰子滚进了阴沟：50 金没了。")

    @staticmethod
    def _mist(player: PlayerCharacter):
        ConsoleUI.display_message(Palette.paint(
            "\n【迷雾】前方一片浓雾，隐约有低语。", "title"))
        ConsoleUI.display_message("1. 硬闯（损失 10% MP，获得 45 EXP） 2. 绕路")
        if ConsoleUI.get_choice("选择(1/2): ", ["1", "2"]) != "1":
            return
        cost = max(1, int(player.MP * 0.1))
        player.MP = max(0, player.MP - cost)
        player.gain_exp(45)
        ConsoleUI.display_message(f"你在雾里迷失了一阵，MP -{cost}，但见识增长了。")

    @staticmethod
    def _trap(player: PlayerCharacter):
        ConsoleUI.display_message(Palette.paint("\n【陷阱】脚下传来一声轻响。", "title"))
        if random.random() < 0.45 + player.get_dodge_rate():
            ConsoleUI.display_message(Palette.paint("你及时侧身，箭矢擦着耳朵飞过。", "good"))
            player.gain_exp(15)
            return
        cost = max(1, int(player.HP_MAX * 0.12))
        player.HP = max(1, player.HP - cost)
        ConsoleUI.display_message(Palette.paint(f"机关触发，你失去 {cost} HP。", "bad"))

    @staticmethod
    def _campfire(player: PlayerCharacter):
        ConsoleUI.display_message(Palette.paint("\n【篝火】还有人刚离开，火没熄。", "title"))
        ConsoleUI.display_message("1. 烤火回血（恢复 25% 最大生命）")
        ConsoleUI.display_message("2. 借火光研究法术（恢复 20% 最大魔力）")
        c = ConsoleUI.get_choice("选择(1/2): ", ["1", "2"])
        if c == "1":
            healed = player.heal(max(1, int(player.HP_MAX * 0.25)))
            ConsoleUI.display_message(f"你恢复了 {healed} HP。")
        elif c == "2":
            restored = player.restore_mp(max(1, int(player.MP_MAX * 0.2)))
            ConsoleUI.display_message(f"你恢复了 {restored} MP。")

    @staticmethod
    def _old_well(player: PlayerCharacter):
        ConsoleUI.display_message(Palette.paint("\n【古井】井底闪着微光。", "title"))
        ConsoleUI.display_message("1. 投下 30 金打捞（60% 得到词条装备） 2. 离开")
        if ConsoleUI.get_choice("选择(1/2): ", ["1", "2"]) != "1":
            return
        if not player.spend_gold(30):
            ConsoleUI.display_message("金币不足，你只能看着井底的光。")
            return
        if random.random() < 0.6:
            item = RandomEventSystem._random_special_equip(player)
            if item is None:
                player.add_gold(30)
                ConsoleUI.display_message("捞上来一只破桶，钱退给你了。")
            else:
                RandomEventSystem._grant(player, item)
        else:
            ConsoleUI.display_message("绳子断了，30 金沉进水里。")

    @staticmethod
    def _rune_slate(player: PlayerCharacter):
        ConsoleUI.display_message(Palette.paint(
            "\n【符文石板】石面上的符号还在缓慢流动。", "title"))
        ConsoleUI.display_message("1. 研读（随机学会一个本职业法术，损失 10% HP）")
        ConsoleUI.display_message("2. 离开")
        if ConsoleUI.get_choice("选择(1/2): ", ["1", "2"]) != "1":
            return
        learned_pool = [sp for sp in get_spells_for_level(player.job, player.level + 1)
                        if sp not in player.spells]
        if not learned_pool:
            ConsoleUI.display_message("石板的纹路与你已知的法术重合，什么也没发生。")
            return
        cost = max(1, int(player.HP_MAX * 0.1))
        player.HP = max(1, player.HP - cost)
        sp = random.choice(learned_pool)
        player.spells.append(sp)
        ConsoleUI.display_message(Palette.paint(
            f"你领悟了 {SPELL_BOOK[sp]['name']}！（HP -{cost}）", "good"))

    @staticmethod
    def _hermit_hut(player: PlayerCharacter):
        """v55: 隐士小屋 —— 用金币换永久小属性，每个属性每周目最多买一次。"""
        ConsoleUI.display_message(Palette.paint(
            "\
【隐士小屋】门口的老人招手让你进去烤火。", "title"))
        offers = [
            ("训练心得（最大生命 +6，永久）", 60, "hermit_hp"),
            ("淬体秘方（防御 +1，永久）", 80, "hermit_def"),
            ("冥想要诀（最大魔力 +8，永久）", 70, "hermit_mp"),
        ]
        opts = [o for o in offers if o[2] not in getattr(player, "hermit_gifts", set())]
        if not opts:
            ConsoleUI.display_message("老人笑着摇头：你的身体已经足够强韧了。")
            return
        lines = [f"{i+1}. {o[0]}（{o[1]} 金）" for i, o in enumerate(opts)]
        ConsoleUI.display_formatted("隐士的馈赠", lines)
        choice = ConsoleUI.get_choice(
            f"选择(1-{len(opts)}/0离开): ",
            [str(i+1) for i in range(len(opts))] + ["0"])
        if choice is None or choice == "0":
            ConsoleUI.display_message("你谢过老人，继续上路。")
            return
        idx = int(choice) - 1
        name, price, key = opts[idx]
        if not player.spend_gold(price):
            ConsoleUI.display_message("你的金币不够，老人摆摆手让你坐下喝了口热汤。")
            return
        if not hasattr(player, "hermit_gifts"):
            player.hermit_gifts = set()
        player.hermit_gifts.add(key)
        if key == "hermit_hp":
            player.HP_MAX += 6; player.HP += 6
        elif key == "hermit_def":
            player.DEF += 1
        else:
            player.MP_MAX += 8; player.MP += 8
        ConsoleUI.display_message(Palette.paint(f"你获得了{name}", "good"))

    @staticmethod
    def _mirror_mage(player: PlayerCharacter):
        """v55: 镜像法师 —— 复制你的面板打你，以彼之道还施彼身。"""
        ConsoleUI.display_message(Palette.paint(
            "\n【镜像法师】你的倒影从水洼里站了起来。", "title"))
        ConsoleUI.display_message("1. 迎战（它的属性 = 你的属性，赢了拿双倍战利品）")
        ConsoleUI.display_message("2. 走开（无事发生）")
        if ConsoleUI.get_choice("选择(1/2): ", ["1", "2"]) != "1":
            return
        # 构造镜像：复制核心属性，弱化为 90% 让「以己之矛」仍有胜机
        from copy import deepcopy
        mirror = Enemy("镜像法师", player.level, "rare")
        mirror.HP_MAX = max(10, int(player.HP_MAX * 0.9))
        mirror.HP = mirror.HP_MAX
        mirror.ATK = max(3, int(player.get_total_atk() * 0.9))
        # v57 修复：DEF 要含护甲——文案说"属性=你的属性"
        _, p_def = player.calculate_stats()
        mirror.DEF = max(0, p_def)
        mirror.damage_range = (max(1, mirror.ATK - 2), mirror.ATK + 2)
        mirror.exp_value = int(25 * player.level * 2)
        mirror.gold_drop = int(random.randint(6, 12) * player.level * 2)
        # v57 修复：文案承诺"赢了拿双倍战利品"——生成真实 loot
        mirror.loot = LootGenerator.generate_enemy_loot(mirror)
        ConsoleUI.display_message(Palette.paint(
            f"镜像法师（Lv.{player.level}）HP {mirror.HP} ATK {mirror.ATK} DEF {mirror.DEF}", "warn"))
        won = BattleSystem.start_battle(player, mirror, [])
        if won:
            ConsoleUI.display_message(Palette.paint(
                "倒影碎裂，水中浮现出它收藏的宝藏！", "good"))

    EVENTS = [_altar, _wandering_merchant, _wounded_adventurer, _cursed_chest,
              _gambler, _mist, _trap, _campfire, _old_well, _rune_slate,
              _hermit_hut, _mirror_mage]

    @staticmethod
    def trigger(player: PlayerCharacter) -> None:
        random.choice(RandomEventSystem.EVENTS)(player)


# =============== 存档系统 ===============

class SaveLoadSystem:
    @staticmethod
    def _deserialize_equipment(player: PlayerCharacter,
                               data: Optional[Dict[str, Any]], slot: str) -> None:
        """优先复用背包里同 item_id 的装备并移出背包。

        部分旧格式存档会把已装备物品同时写进背包，直接重建会出现两份。
        仍然统一走 Item.deserialize，不引入第二套构造逻辑。
        """
        if not data or not data.get("name"):
            return
        category = "weapons" if slot == "weapon" else "armors"
        item_id = data.get("item_id")
        if item_id and category in player.inventory:
            for i, item in enumerate(player.inventory[category]):
                if getattr(item, "item_id", None) == item_id:
                    setattr(player, slot, item)
                    del player.inventory[category][i]
                    return
        setattr(player, slot, Item.deserialize(data))

    @staticmethod
    def migrate_save(data: Dict[str, Any]) -> Dict[str, Any]:
        """显式迁移入口。

        v1(qwen) / v2 / v3 的字段结构一致，只需补默认值；
        v4 新增 talents / talent_points / contract / difficulty，
        全部带默认值，因此 v1~v3 也能直接读。
        """
        version = data.get("version", 1)
        if version > SAVE_VERSION:
            # v57 修复：高版本档允许「只读尝试」，但打上标记——
            # save_game 看到该标记会拒绝覆盖保存，防止旧版本把
            # 高版本新增字段静默抹掉（数据降级）。
            ConsoleUI.display_message(
                f"存档版本 {version} 高于当前版本 {SAVE_VERSION}，"
                "将按当前格式尝试加载（只读模式，保存时会被拒绝）。")
            data["_future_version"] = version
        if version < MIN_COMPAT_SAVE_VERSION:
            raise ValueError(f"存档版本 {version} 过旧，已不支持")

        player = data.setdefault("player", {})
        player.setdefault("spells", [])
        player.setdefault("inventory", {})
        player.setdefault("equipped_weapon", None)
        player.setdefault("equipped_armor", None)
        player.setdefault("talents", {"battle": 0, "survival": 0, "focus": 0})
        player.setdefault("talent_points", 0)
        player.setdefault("contract", None)

        world = data.setdefault("map", {})
        world.setdefault("width", GameConstants.MAP_WIDTH)
        world.setdefault("height", GameConstants.MAP_HEIGHT)
        world.setdefault("elite_enemies", [])
        world.setdefault("valuable_treasures", [])
        world.setdefault("locked_gates", [])

        data.setdefault("difficulty", "normal")
        data.setdefault("threat", 0)
        data.setdefault("keys", 0)
        data.setdefault("stats", {"steps": 0, "kills": 0, "elites": 0,
                                  "events": 0, "deaths": 0})
        data["version"] = max(version, SAVE_VERSION)
        return data

    @staticmethod
    def save_game(player: PlayerCharacter, game_map: GameMap,
                  pos: Tuple[int, int], difficulty: str = "normal",
                  stats: Optional[Dict[str, int]] = None,
                  threat: int = 0, keys: int = 0,
                  bounties: Optional[List[Dict[str, Any]]] = None,
                  bounties_done: int = 0) -> None:
        equipped_w = None if isinstance(player.weapon, EmptyWeapon) else player.weapon.serialize()
        equipped_a = None if isinstance(player.armor, EmptyArmor) else player.armor.serialize()
        inv_data = {cat: [it.serialize() for it in items]
                    for cat, items in player.inventory.items()}
        SessionRecorder.note("保存游戏")
        # v57：load_game 读到高版本档时会打 _future_version 标记并存进
        # game_map 的动态属性；这里拒绝覆盖，保住高版本数据。
        future = getattr(game_map, "_future_version", None)
        if future:
            ConsoleUI.display_message(
                Palette.paint(
                    f"⚠ 此存档由更高版本游戏（v{future}）创建，当前版本不支持"
                    "安全保存。请升级游戏后再保存，否则高版本数据会丢失。",
                    "bad"))
            return
        data = {
            "version": SAVE_VERSION,
            "difficulty": difficulty,
            "stats": dict(stats or {}),
            "threat": threat,
            "keys": keys,
            # v57 修复：委托状态进存档——读档后已接委托不再蒸发
            "bounties": list(bounties or []),
            "bounties_done": int(bounties_done),
            "player": {
                "name": player.name, "job": player.job, "level": player.level,
                "exp": player.exp, "exp_to_next": player.exp_to_next,
                "gold": player.gold, "HP": player.HP, "MP": player.MP,
                "HP_MAX": player.HP_MAX, "MP_MAX": player.MP_MAX,
                "ATK": player.ATK, "DEF": player.DEF,
                "spells": [s.name for s in player.spells],
                "inventory": inv_data,
                "equipped_weapon": equipped_w,
                "equipped_armor": equipped_a,
                "talents": dict(player.talents),
                "talent_points": player.talent_points,
                "contract": player.contract,
                "hermit_gifts": sorted(getattr(player, "hermit_gifts", set())),
            },
            "map": {
                "width": game_map.width, "height": game_map.height,
                "base_grid": MapSerializer.grid_to_json(game_map.base_grid),
                "grid": MapSerializer.grid_to_json(game_map.grid),
                "explored": game_map.explored, "visited": game_map.visited,
                "elite_enemies": [list(p) for p in game_map.elite_enemies],
                "valuable_treasures": [list(p) for p in game_map.valuable_treasures],
                "locked_gates": [list(p) for p in game_map.locked_gates],
                "event_tiles": [list(p) for p in sorted(game_map.event_tiles)],
                "player_pos": list(pos),
            },
        }
        # 原子写：临时文件 → flush + fsync → os.replace。
        # 中途被杀也只会留下 .tmp，原存档完好。
        tmp_path = f"{SAVE_FILE}.tmp"
        try:
            with open(tmp_path, "w", encoding="utf-8") as f:
                json.dump(data, f, indent=2, ensure_ascii=False)
                f.flush()
                os.fsync(f.fileno())
            os.replace(tmp_path, SAVE_FILE)
            ConsoleUI.display_message("游戏已保存!")
        except OSError as e:
            ConsoleUI.display_message(f"保存失败: {e}")
            try:
                if os.path.exists(tmp_path):
                    os.remove(tmp_path)
            except OSError:
                pass

    @staticmethod
    def _resolve_save_path() -> Optional[str]:
        """优先本版存档；没有则回退到旧三版共用的文件名（只读迁移）。"""
        if os.path.exists(SAVE_FILE):
            return SAVE_FILE
        for legacy in LEGACY_SAVE_FILES:
            if os.path.exists(legacy):
                ConsoleUI.display_message(f"发现旧版存档 {legacy}，将尝试迁移读取。")
                return legacy
        return None

    @staticmethod
    def load_game() -> Optional[Tuple[PlayerCharacter, GameMap, Tuple[int, int],
                                      str, Dict[str, int], int, int,
                                      List[Dict[str, Any]], int]]:
        path = SaveLoadSystem._resolve_save_path()
        if path is None:
            ConsoleUI.display_message("没有找到存档!")
            return None
        try:
            with open(path, "r", encoding="utf-8") as f:
                data = json.load(f)
        except (OSError, json.JSONDecodeError) as e:
            ConsoleUI.display_message(f"读档失败: {e}")
            return None
        try:
            data = SaveLoadSystem.migrate_save(data)
        except ValueError as e:
            ConsoleUI.display_message(f"存档版本不兼容: {e}")
            return None
        try:
            pd = data["player"]
            player = PlayerCharacter(pd["name"], pd["job"], verbose=False)
            player.level = pd["level"]
            player.exp = pd["exp"]
            player.exp_to_next = pd.get("exp_to_next", player._calculate_exp_requirement())
            player.gold = pd["gold"]
            player.HP = pd["HP"]
            player.MP = pd["MP"]
            player.HP_MAX = pd["HP_MAX"]
            player.MP_MAX = pd["MP_MAX"]
            player.ATK = pd["ATK"]
            player.DEF = pd["DEF"]
            player.spells = [Spell[n] for n in pd.get("spells", []) if n in Spell.__members__]
            player.talents = dict(pd.get("talents") or
                                  {"battle": 0, "survival": 0, "focus": 0})
            player.talent_points = int(pd.get("talent_points", 0))
            player.contract = pd.get("contract")
            player.hermit_gifts = set(pd.get("hermit_gifts") or [])
            # 背包：单件损坏只跳过该件，不影响整档
            for cat, items_data in pd.get("inventory", {}).items():
                if cat not in player.inventory:
                    continue
                for item_data in items_data:
                    try:
                        player.inventory[cat].append(Item.deserialize(item_data))
                    except Exception:
                        continue
            SaveLoadSystem._deserialize_equipment(player, pd.get("equipped_weapon"), "weapon")
            SaveLoadSystem._deserialize_equipment(player, pd.get("equipped_armor"), "armor")
            md = data["map"]
            game_map = GameMap.from_saved_data(
                width=md.get("width", GameConstants.MAP_WIDTH),
                height=md.get("height", GameConstants.MAP_HEIGHT),
                base_grid=MapSerializer.json_to_grid(md["base_grid"]),
                grid=MapSerializer.json_to_grid(md["grid"]),
                explored=md["explored"], visited=md["visited"],
                elite_enemies=[tuple(p) for p in md.get("elite_enemies", [])],
                valuable_treasures=[tuple(p) for p in md.get("valuable_treasures", [])],
                locked_gates=[tuple(p) for p in md.get("locked_gates", [])],
                event_tiles=[tuple(p) for p in md.get("event_tiles", [])],
            )
            # v57：高版本档标记，save_game 会拒绝覆盖保存
            game_map._future_version = data.get("_future_version")
            pos = tuple(md["player_pos"])
            difficulty = data.get("difficulty", "normal")
            if difficulty not in BalanceConstants.DIFFICULTY_PRESETS:
                difficulty = "normal"
            stats = data.get("stats") or {}
            threat = int(data.get("threat", 0))
            keys = int(data.get("keys", 0))
            bounties = []
            for b in (data.get("bounties") or []):
                # JSON 会把元组变列表；target 必须还原成元组，
                # 否则完成判定/集合去重会静默失配。
                if isinstance(b.get("target"), list):
                    b["target"] = tuple(b["target"])
                bounties.append(b)
            bounties_done = int(data.get("bounties_done", 0))
            return (player, game_map, pos, difficulty, stats, threat, keys,
                    bounties, bounties_done)
        except (KeyError, ValueError, TypeError) as e:
            ConsoleUI.display_message(f"存档数据损坏，加载失败: {e}")
            return None


# =============== 酒馆消息 / 剧情文本 ===============

TAVERN_MESSAGES = [
    "商人说：'地图宝箱可能藏着奥术权杖，法师用它配合陨石天降秒精英！'",
    "探险者炫耀：'宝箱里摸到过板甲，战士穿上硬扛Boss三下！'",
    "酒馆老板透露：'大型生命药水回100血，比中型划算一倍！'",
    "拾荒者说：'卷轴能学新法术，冰锥术卷轴法师3级用正好！'",
    "铁匠吆喝：'战士双手剑ATK+10，砍Boss伤害翻倍！'",
    "老法师点拨：'火球冲击消耗低适合清小怪，陨石天降伤害高留着打精英！'",
    "牧师提醒：'战士急救术5级回70%最大HP，残血时用比战场绷带划算！'",
    "卷轴商人说：'法师完全治愈4级回满HP，打Boss前用比磕药水值！'",
    "旅行家说：'走过七成五的格子就能通关，神龛还能免费回血回蓝！'",
    "杂货商说：'背包满了去商店卖旧装备，能卖原价六成！'",
    "老兵压低声音：'看清敌人的意图再动手，蓄力那回合是抢输出的好机会。'",
    "猎人提醒：'对冻住的目标用火会融化，对中毒的目标用火会引爆，伤害翻倍。'",
    "游侠说：'霜铁、血纹、秘银三套装备，凑齐两件就有额外效果。'",
    "苦修者低语：'古老神龛能给你一份契约，力量很强，但代价也不小。'",
    "赌徒咧嘴笑：'这地底下的事，十次有八次是运气，剩下两次是准备。'",
]

SIGN_STORIES = [
    "古老的字迹：'这片土地被暗影笼罩，唯有勇者能驱散邪恶...'",
    "旅行者留言：'从这里往东方走3天，能看到一座废弃的城堡...'",
    "褪色的告示：'十年前，一支探险队进入北方森林后再也没出来...'",
    "冒险家涂鸦：'不要相信酒馆里那个戴红帽的商人，他卖假货！'",
]

SIGN_WARNINGS = [
    "村民警告：夜晚不要在野外逗留，暗影生物会变得狂暴！",
    "老兵提示：骷髅战士怕光，用圣光法术对付它们！",
    "矿工留言：精英怪物死后会留下好东西，但它们的意图要看清。",
    "朝圣者留言：带 + 号的是古老神龛，能给你一份契约，想清楚再碰。",
]

# =============== 告示板委托（v27） ===============
#
# 计数型委托：进度读 self.stats 的已有计数，不新增任何地图/敌人标记。
# 接取时记基线，进度 = 当前 - 基线，所以「接之前打过的怪不算」。
#
# 每个 template 的 metric 必须是 TextRPG.stats 里真实存在的键，
# 这样进度永远能算出来；表里写错键名会在启动自检里被抓到。

BOUNTY_TEMPLATES: List[Dict[str, Any]] = [
    {"id": "clear", "name": "清剿委托",
     "desc": "请人清理附近的威胁。", "metric": "kills", "need": 5,
     "gold": 80, "exp": 40},
    {"id": "elite", "name": "精英悬赏",
     "desc": "有人出高价要精英的脑袋。", "metric": "elites", "need": 1,
     "gold": 180, "exp": 120},
    {"id": "explore", "name": "测绘委托",
     "desc": "商会想知道这带地形。", "metric": "steps", "need": 60,
     "gold": 100, "exp": 30},
    {"id": "event", "name": "异象调查",
     "desc": "最近怪事频发，去看看吧。", "metric": "events", "need": 3,
     "gold": 140, "exp": 70},
    {"id": "elite2", "name": "双精英悬赏",
     "desc": "两个精英都有人要。", "metric": "elites", "need": 2,
     "gold": 320, "exp": 220},
    {"id": "grind", "name": "大额清剿",
     "desc": "积少成多，也是一笔钱。", "metric": "kills", "need": 12,
     "gold": 200, "exp": 100},
]

# 承载一份委托实例的结构。故意保持扁平（可直接进存档）：
#   计数型（保留兼容）：{"id","name","metric","need","gold","exp","baseline"}
#   目标型（v31 新默认）：{"id","name","gold","exp",
#       "target": (x, y),       要清除的敌人格
#       "target_name": 敌人名}   接单时从地图现存敌人里挑
BOUNTY_SLOTS = 3          # 同时能接几单
# 目标型委托的奖励：按目标是否精英、离起点远近来定。
BOUNTY_GOLD_BASE = 60     # 基础金币
BOUNTY_GOLD_PER_DIST = 8  # 每点深度（x+y）加成
BOUNTY_GOLD_ELITE = 120   # 精英目标额外加成
BOUNTY_EXP_BASE = 30
BOUNTY_EXP_PER_DIST = 4
BOUNTY_EXP_ELITE = 60
# 委托列表的标号：用字母而不是数字，避免和「1.接委托 0.离开」的
# 操作菜单数字混在一起（玩家按 1 以为是选第一个委托）。
_BOUNTY_MARKERS = "abcdefgh"


# =============== 常量数据加载（v29） ===============
#
# 常量的**唯一可编辑源**是 data/*.json。上面那些 Python 定义是
# 「出厂默认值 + 兜底」：JSON 缺失或损坏时游戏仍能启动，
# 但会在启动时打一条醒目的告警，不会静默降级。
#
# 想强制只走 Python（应急排查 / 一致性测试）：
#     RPG_DATA_SOURCE=python python hybrid_rpg.py
#
# 想换数据目录（测试用）：
#     RPG_DATA_DIR=/tmp/mydata python hybrid_rpg.py


class _DataLoadReport:
    """记录加载结果，启动时打印一行摘要，出问题能立刻定位。"""
    loaded: List[str] = []
    skipped: List[str] = []
    warnings: List[str] = []

    @classmethod
    def reset(cls):
        cls.loaded, cls.skipped, cls.warnings = [], [], []

    @classmethod
    def summary(cls) -> str:
        if cls.warnings:
            return ("⚠ 常量数据: {} 个文件已加载，{} 处告警 —— {}"
                    .format(len(cls.loaded), len(cls.warnings),
                            "; ".join(cls.warnings[:3])))
        return "常量数据: {} 个文件已加载".format(len(cls.loaded))


def _spell_by_name(name):
    """'FIREBALL_IMPACT' -> Spell.FIREBALL_IMPACT。找不到就抛，不返回 None。"""
    try:
        return Spell[name]
    except KeyError:
        raise ValueError("spells.json 里有未知法术名: {!r}".format(name))


def _effect_type_by_name(name):
    try:
        return EffectType[name]
    except KeyError:
        raise ValueError("spells.json 里有未知效果类型: {!r}".format(name))


def _load_constants_from_files() -> None:
    """从 data/*.json 覆盖上面的硬编码常量。

    每一步都做「与硬编码值比对」，不一致时**保留硬编码值并告警**——
    迁移期最危险的是一知半解地覆盖了一部分，导致行为半新半旧。
    """
    report = _DataLoadReport
    report.reset()

    try:
        import data_loader as _dl
    except ImportError:
        report.skipped.append("data_loader 不可用")
        return

    if not _dl.use_files():
        report.skipped.append("RPG_DATA_SOURCE=python")
        return

    def _try(name, apply_fn):
        try:
            data = _dl.load(name)
        except _dl.DataError as e:
            report.warnings.append(str(e))
            return
        try:
            apply_fn(data)
        except Exception as e:      # 校验失败：保留硬编码，但必须吼出来
            report.warnings.append("{}: {}".format(name, e))
            return
        report.loaded.append(name)

    # ---- 数值与结构 ----
    def _apply_class(cls, required=()):
        def _fn(data):
            # v57 修复：两阶段提交。先备份类属性，把全部校验与转换做完
            # （含 tuple 还原），任何一步抛异常就整体回滚——旧版逐个
            # setattr，区间字段校验失败时前半已生效，违反"整份回退"承诺。
            upper_keys = [k for k in data if k.isupper()]
            backup = {k: getattr(cls, k) for k in upper_keys if hasattr(cls, k)}
            try:
                unknown = _dl.apply_to_class(cls, data, required=required)
                if unknown:
                    report.warnings.append(
                        "{}.json 有未知字段 {}".format(cls.__name__, unknown[:4]))
                for field, size in (("ENEMY_ATK_VARIANCE", 2),
                                    ("ENEMY_DEF_VARIANCE", 2),
                                    ("ENEMY_GOLD_RANGE", 2)):
                    if hasattr(cls, field):
                        setattr(cls, field,
                                _dl.as_tuple(getattr(cls, field), size, field))
            except Exception:
                # 整体回滚到加载前状态
                for k, v in backup.items():
                    setattr(cls, k, v)
                raise
        return _fn

    _try("balance", _apply_class(BalanceConstants))
    _try("game", _apply_class(GameConstants))

    # ---- 物品 ----
    def _apply_items(data):
        global ITEM_TEMPLATES
        out = {}
        for cat in ("potions", "weapons", "armors", "scrolls"):
            if cat not in data:
                raise ValueError("items.json 缺少分类 {!r}".format(cat))
            rows = []
            for row in data[cat]:
                t = dict(row)
                _dl.require_keys(t, ("name", "item_type", "value"),
                                 "items.json/{}".format(cat))
                # damage_range 还原成 tuple
                if "damage_range" in t and isinstance(t["damage_range"], list):
                    t["damage_range"] = _dl.as_tuple(
                        t["damage_range"], 2, "damage_range")
                # 卷轴的 spell_enum 还原成枚举
                if "spell_enum" in t and isinstance(t["spell_enum"], str):
                    t["spell_enum"] = _spell_by_name(t["spell_enum"])
                rows.append(t)
            out[cat] = rows
        # 校验 job_restriction：写错职业名会让这件装备「谁都不能装」，
        # 而且不会报错——玩家只会觉得这件东西莫名其妙永远灰的。
        # 这里在加载期一次性检查，拼错立刻报警。
        valid_jobs = set(GameConstants.JOBS)
        bad_jr = []
        for cat, rows in out.items():
            for t in rows:
                for j in (t.get("job_restriction") or []):
                    if j not in valid_jobs:
                        bad_jr.append("{}/{}: {}".format(cat, t.get("name"), j))
        if bad_jr:
            raise ValueError("items.json 里有非法职业名: {}".format(bad_jr[:4]))
        ITEM_TEMPLATES = out
    _try("items", _apply_items)

    # ---- 法术 ----
    def _apply_spells(data):
        global SPELL_BOOK
        out = {}
        for key, spec in data.items():
            enum_member = _spell_by_name(key)
            book = dict(spec)
            _dl.require_keys(book, ("name", "mp_cost", "jobs", "effects"),
                             "spells.json/{}".format(key))
            effects = []
            for eff in book["effects"]:
                e = dict(eff)
                if "type" in e:
                    if isinstance(e["type"], str):
                        e["type"] = _effect_type_by_name(e["type"])
                effects.append(e)
            book["effects"] = effects
            out[enum_member] = book
        # 完整性：枚举里每个法术都必须有定义，否则玩家学不到
        missing = [s.name for s in Spell if s not in out]
        if missing:
            raise ValueError("spells.json 缺少法术: {}".format(missing[:5]))
        SPELL_BOOK = out
    _try("spells", _apply_spells)

    # ---- 敌人 ----
    def _apply_enemies(data):
        global COMMON_ENEMIES, ELITE_ENEMIES, RARE_ENEMIES, UNDEAD_ENEMIES
        global ENEMY_FAMILIES, ENEMY_ELEMENT, ENEMY_TRAITS, ENEMY_RESISTS
        global ELEMENT_STATUS
        for key in ("common", "elite", "rare", "undead"):
            _dl.require_keys(data, (key,), "enemies.json")
        COMMON_ENEMIES = list(data["common"])
        ELITE_ENEMIES = list(data["elite"])
        RARE_ENEMIES = list(data["rare"])
        # undead 原定义是 **set**（`name in UNDEAD_ENEMIES` 靠它 O(1)，
        # 且去重）。JSON 只能存数组，加载时必须还原成 set，
        # 否则 `in` 退化成列表扫描，且行为差异会被一致性测试抓到。
        UNDEAD_ENEMIES = set(data["undead"])
        ENEMY_FAMILIES = dict(data["families"])
        ENEMY_ELEMENT = dict(data["element"])
        ENEMY_TRAITS = dict(data["traits"])
        ENEMY_RESISTS = dict(data["resists"])
        ELEMENT_STATUS = dict(data.get("element_status", {}))
        # 家族表必须覆盖所有敌人名，否则 trait 会静默变 None
        known = set(COMMON_ENEMIES) | set(ELITE_ENEMIES) | set(RARE_ENEMIES)
        no_family = sorted(n for n in known if n not in ENEMY_FAMILIES)
        if no_family:
            raise ValueError("这些敌人没有 family: {}".format(no_family[:5]))
    _try("enemies", _apply_enemies)

    # ---- 文案 ----
    def _apply_texts(data):
        global TAVERN_MESSAGES, SIGN_STORIES, SIGN_WARNINGS, CONTRACTS
        global SET_NAMES, SET_BONUSES, SPECIAL_LABELS, JOB_NAMES
        global ELEMENT_NAMES, ELEMENT_STYLES
        _dl.require_keys(data, ("tavern_messages", "contracts", "job_names"),
                         "texts.json")
        TAVERN_MESSAGES = list(data["tavern_messages"])
        SIGN_STORIES = list(data["sign_stories"])
        SIGN_WARNINGS = list(data["sign_warnings"])
        CONTRACTS = dict(data["contracts"])
        SET_NAMES = dict(data["set_names"])
        SET_BONUSES = dict(data["set_bonuses"])
        SPECIAL_LABELS = dict(data["special_labels"])
        JOB_NAMES = dict(data["job_names"])
        ELEMENT_NAMES = dict(data["element_names"])
        ELEMENT_STYLES = dict(data["element_styles"])
    _try("texts", _apply_texts)

    # ---- 委托 ----
    def _apply_bounties(data):
        global BOUNTY_TEMPLATES, BOUNTY_SLOTS
        _dl.require_keys(data, ("templates", "slots"), "bounties.json")
        for t in data["templates"]:
            _dl.require_keys(t, ("id", "name", "metric", "need", "gold", "exp"),
                             "bounties.json/模板")
        BOUNTY_TEMPLATES = list(data["templates"])
        BOUNTY_SLOTS = int(data["slots"])
    _try("bounties", _apply_bounties)

    if report.warnings:
        for w in report.warnings:
            print("[常量] ⚠ " + w, file=sys.stderr)


if os.environ.get("RPG_DATA_SOURCE", "file").lower() != "python":
    try:
        _load_constants_from_files()
    except Exception as _e:       # 加载层本身的 bug 也不能拖垮游戏
        print("[常量] ⚠ 加载失败，使用内置默认值: {}: {}"
              .format(type(_e).__name__, _e), file=sys.stderr)


# =============== 游戏主类 ===============

class TextRPG:
    EVENT_MAP = {
        MapTileType.EMPTY: "handle_empty",
        MapTileType.ENEMY: "handle_enemy",
        MapTileType.ITEM: "handle_item",
        MapTileType.SIGN: "handle_sign",
        MapTileType.SHOP: "handle_shop",
        MapTileType.INN: "handle_inn",
        MapTileType.TAVERN: "handle_tavern",
        MapTileType.SHRINE: "handle_shrine",
        MapTileType.SPRING: "handle_spring",
        MapTileType.LOCKED: "handle_locked",
        MapTileType.CORE: "handle_core",
    }

    def __init__(self):
        self.player: Optional[PlayerCharacter] = None
        self.game_map: Optional[GameMap] = None
        self.player_pos: Tuple[int, int] = (0, 0)
        # 难度是实例状态，不再走模块级全局；并会写进存档
        self.difficulty = "normal"
        self.stats = {"steps": 0, "kills": 0, "elites": 0, "events": 0, "deaths": 0}
        # v27 告示板委托：接下的单子（扁平字典，可直接进存档）
        self.bounties: List[Dict[str, Any]] = []
        # v27 日志：上一次状态快照，用于去重
        self._last_snapshot: Dict[str, Any] = {}
        self.bounties_done = 0
        # v18: 敌意累积（连续战斗难度上浮）与钥匙
        self.threat = 0
        self.keys = 0
        self.escorts: List["Enemy"] = []

    # ----- 启动 -----

    def start_game(self):
        # v27：全程留痕。放在第一行——连标题横幅都要进日志，
        # 否则复盘时无法判断「这一局是不是从头记录到」。
        SessionRecorder.start()
        ConsoleUI.display_message(Palette.paint(
            "===== 文本 RPG v18 · 混合版 =====", "title"))
        ConsoleUI.display_message(
            "目标：亲自走过 75% 的格子即胜利；死亡会被救回旅店，但会掉钱掉装备。")
        choice = ConsoleUI.get_choice("1.新游戏  2.加载游戏 (1/2): ", ["1", "2"])
        if choice is None:
            # 2D 模式下 Esc 的本意是「退出」，不该被塞进建档流程；
            # 逐行模式保持原行为（输入重试耗尽 -> 默认新游戏）。
            if ConsoleUI.mode_2d:
                ConsoleUI.display_message("已退出。")
                return
            ConsoleUI.display_message("输入已取消，将创建新游戏。")
        if choice == "2":
            loaded = SaveLoadSystem.load_game()
            # 不能用 all(loaded)：threat=0 / keys=0 是合法值，而 all() 对 0
            # 判 False —— 刚开局存的档（敌意 0、钥匙 0）会永远被判「加载失败」
            # 并静默转成新游戏，玩家的存档就这么「消失」了。
            if loaded is not None and len(loaded) == 9:
                (self.player, self.game_map, self.player_pos,
                 self.difficulty, self.stats, self.threat, self.keys,
                 self.bounties, self.bounties_done) = loaded
                ConsoleUI.display_message("游戏加载成功!")
            else:
                ConsoleUI.display_message("加载失败，创建新游戏。")
                self.create_new_game()
        else:
            self.create_new_game()
        self.main_loop()

    def create_new_game(self):
        name = ConsoleUI.get_text("输入角色名称: ")
        if not name:
            name = "冒险者"
        job_list = [f"{i + 1}. {JOB_NAMES.get(j, j)}" for i, j in enumerate(GameConstants.JOBS)]
        ConsoleUI.display_formatted("可选职业", job_list)
        # 2D 模式必须明确选一个：以前按到越界数字会返回 None，
        # 而 None 被当成「随机」，玩家按错键就拿到了随机职业。
        idx = ConsoleUI.get_int("选择职业(序号): ", min_val=1,
                                max_val=len(GameConstants.JOBS),
                                cancel_ok=not ConsoleUI.mode_2d)
        if idx is None:
            idx = 1
        job = GameConstants.JOBS[idx - 1]

        presets = BalanceConstants.DIFFICULTY_PRESETS
        ConsoleUI.display_message("\n难度：简单（敌人 -15%）/ 普通 / 困难（敌人 +20%）。")
        ConsoleUI.display_formatted(
            "难度选择", [f"{i}. {presets[k]['name']}" for i, k in enumerate(presets, 1)])
        diff_choice = ConsoleUI.get_int("选择难度(1/2/3): ", min_val=1, max_val=3,
                                        cancel_ok=not ConsoleUI.mode_2d)
        order = list(presets)          # 与菜单顺序一致：easy/normal/hard
        self.difficulty = order[(diff_choice or 2) - 1]
        ConsoleUI.display_message(
            Palette.paint(f"当前难度：{presets[self.difficulty]['name']}", "good"))
        ConsoleUI.emit("set_difficulty", self.difficulty)

        self.player = PlayerCharacter(name, job)
        starter = ITEM_TEMPLATES["potions"][0]
        for _ in range(GameConstants.STARTING_POTIONS):
            self.player.add_item(ItemFactory.create_from_template(starter))
        ConsoleUI.display_message(
            Palette.paint(f"出生补给：{GameConstants.STARTING_POTIONS} 瓶小型生命药水", "good"))
        self.game_map = GameMap()
        self.player_pos = (0, 0)
        self.game_map.visited[0][0] = True
        self.game_map.explore_around(0, 0)

    def difficulty_mult(self) -> Dict[str, float]:
        return BalanceConstants.DIFFICULTY_PRESETS.get(
            self.difficulty, BalanceConstants.DIFFICULTY_PRESETS["normal"])

    # ----- 主循环 -----

    def _snapshot(self) -> None:
        """把关键状态写进对局日志。内容不变时不写，避免日志被刷屏。

        复盘时真正想知道的是「什么时候升的级、金币从哪来、血量怎么掉的」，
        这些在纯文本输出里要翻很久才能拼出来。
        """
        try:
            p = self.player
            if p is None:
                return
            st = {
                "lv": p.level, "hp": p.HP, "hp_max": p.HP_MAX,
                "mp": p.MP, "gold": p.gold,
                "pos": list(self.player_pos),
                "threat": self.threat, "keys": self.keys,
                "explored": self.game_map.visited_count(),
            }
            if st == self._last_snapshot:
                return
            self._last_snapshot = st
            SessionRecorder.log_state("tick", st)
        except Exception:
            pass

    def main_loop(self):
        while self.player:
            # v27 日志：每轮开始记一次状态快照（有变化才写，见 _snapshot）
            self._snapshot()
            if self.player.HP <= 0:
                self.handle_death()
                continue
            # 胜利判定放在读输入之前：否则玩家达成目标后按 exit 会先看到「游戏结束」
            if self.game_map.visited_count() >= self.game_map.victory_threshold():
                self.show_run_summary(victory=True)
                break
            ConsoleUI.display_map(self.game_map, self.player_pos)
            self.show_short_status(screen=ConsoleUI.mode_2d)
            if not ConsoleUI.mode_2d:
                self._danger_hint()
            # 界面事件：地图 / 位置 / 威胁度同步
            ConsoleUI.emit("sync_world", self)
            act = ConsoleUI.get_choice(
                "移动(w/a/s/d) 状态(i) 背包(b) 重访(r) 保存(save) 帮助(h) 退出(exit): ",
                ["w", "a", "s", "d", "i", "b", "r", "save", "h", "exit"])
            if act is None:
                continue
            self.stats["steps"] += 1
            if act == "h":
                self.show_help()
                continue
            if act == "w":
                self._move(0, -1)
            elif act == "s":
                self._move(0, 1)
            elif act == "a":
                self._move(-1, 0)
            elif act == "d":
                self._move(1, 0)
            elif act == "i":
                self.show_status()
            elif act == "b":
                self.manage_inventory()
            elif act == "r":
                self.revisit_current_tile()
            elif act == "save":
                self.save()
            elif act == "exit":
                self.show_run_summary(victory=False)
                break

    def save(self):
        SaveLoadSystem.save_game(self.player, self.game_map, self.player_pos,
                                 self.difficulty, self.stats,
                                 self.threat, self.keys,
                                 self.bounties, self.bounties_done)

    # ----- 移动 / 事件分发 -----

    def _move(self, dx: int, dy: int):
        nx = self.player_pos[0] + dx
        ny = self.player_pos[1] + dy
        if not (0 <= nx < self.game_map.width and 0 <= ny < self.game_map.height):
            ConsoleUI.display_message("不能移动到地图外!")
            return
        self.player_pos = (nx, ny)
        self.game_map.explore_around(nx, ny)
        self.game_map.visited[ny][nx] = True
        tile = self.game_map.grid[ny][nx]
        handler_name = self.EVENT_MAP.get(tile, "handle_unknown")
        getattr(self, handler_name)(tile)
        # v31e：胜利预告。连续两局玩家在毫无预警的情况下突然进结算——
        # 胜利线（探索 75%）到了就立刻切结算画面，最后记得的操作
        # 可能是「选了个天赋」，体验像莫名其妙退出。
        # 预告放在 _move 末尾：不管踩的是什么格，visited 更新了就检查。
        self._victory_forewarning()

    def _victory_forewarning(self) -> None:
        """探索度逼近胜利线时给预告。达到线时说明「下一次移动前结算」。

        结算实际发生在主循环**下一轮的开头**——如果踩的是敌人格，
        中间还会有一场战斗。所以达到线时的措辞是「再走一步就结算」
        的准确语义：这场战斗打赢了、或者这一格事件处理完，下一轮
        主循环开头就是结算画面。
        """
        visited = self.game_map.visited_count()
        need = self.game_map.victory_threshold()
        if visited >= need:
            ConsoleUI.display_message(Palette.paint(
                "★ 探索度已达标！本轮行动结束后，冒险即将胜利结算……", "gold"))
        elif need - visited <= 3:
            ConsoleUI.display_message(Palette.paint(
                f"★ 探索度 {visited}/{need}——再探索 {need - visited} 格就胜利了！",
                "gold"))

    def handle_empty(self, tile):
        x, y = self.player_pos
        pos = (x, y)
        # v18: 同一格只掷一次事件。否则「走进去再走回来」可以无限刷事件
        # （实测来回 400 步触发 68 次，等级能刷到 119 级）。
        if pos in self.game_map.event_tiles:
            ConsoleUI.display_message("这里你已经搜寻过了。")
            return
        self.game_map.event_tiles.add(pos)
        if random.random() < BalanceConstants.RANDOM_EVENT_RATE:
            self.stats["events"] += 1
            RandomEventSystem.trigger(self.player)
        else:
            ConsoleUI.display_message("你在空地上行走...")

    def handle_empty_revisit(self, tile):
        """重访空格只看看风景，不重掷随机事件。

        旧实现让 r 复用 handle_empty，玩家站在一格上反复按 r 就能无限刷
        事件（实测 50 次刷出 6 次），经济系统直接失衡。
        """
        ConsoleUI.display_message("这里已经没有别的东西了。")

    def handle_unknown(self, tile):
        ConsoleUI.display_message(f"未知事件: {tile.value}")

    def handle_enemy(self, tile):
        # 等级保护：新手期敌人等级只降不升
        offset = random.randint(-1, 1)
        if self.player.level <= BalanceConstants.EARLY_GAME_LEVEL_CAP:
            lvl = max(1, self.player.level + min(0, offset))
        else:
            lvl = max(1, self.player.level + offset)
        # v18: 核心区怪物等级 +1，给「往深处走」一个真实的风险梯度
        x, y = self.player_pos
        zone = GameMap.zone_of(x, y)
        # v18: 核心区加成只对「已经过了新手期」的玩家生效。
        # 否则 Lv2 玩家沿对角线走几步就能进核心区，吃到 +1 级和 1.6 倍精英率，
        # 实测精英占比 31%，全程被秒。
        core_active = (zone == "core"
                       and self.player.level > BalanceConstants.EARLY_GAME_LEVEL_CAP)
        if core_active:
            lvl += 1
        # v18: 敌意累积。连续作战让敌人变强；旅店/泉水/死亡会清零。
        threat_bonus = min(BalanceConstants.THREAT_MAX_LEVEL_BONUS,
                           self.threat // BalanceConstants.THREAT_LEVEL_PER)
        # 新手保护：≤EARLY_GAME_LEVEL_CAP 级不吃敌意加成，
        # 否则连赢几场就会撞上高 3 级的怪，前 10 分钟全是死亡。
        if self.player.level <= BalanceConstants.EARLY_GAME_LEVEL_CAP:
            threat_bonus = 0
        lvl += threat_bonus
        roll = random.random()
        elite_rate = min(0.60, BalanceConstants.BATTLE_ELITE_RATE
                         + min(BalanceConstants.THREAT_ELITE_MAX_BONUS,
                               self.threat * BalanceConstants.THREAT_ELITE_BONUS))
        if core_active:
            elite_rate = min(0.75, elite_rate * 1.6)
        is_elite = roll < elite_rate
        is_rare = (not is_elite and
                   roll < elite_rate + BalanceConstants.RARE_BATTLE_RATE)
        diff = self.difficulty_mult()
        enemy = EnemyFactory.create_enemy(lvl, is_elite, is_rare, diff)
        self._setup_escorts(enemy, is_elite, diff)
        enemy.loot = LootGenerator.generate_enemy_loot(enemy)
        if threat_bonus:
            ConsoleUI.display_message(Palette.paint(
                f"你已连续作战 {self.threat} 场，敌人变得更凶了（等级 +{threat_bonus}）。",
                "warn"))
        won = BattleSystem.start_battle(self.player, enemy, self.escorts)
        # 只有打赢才累积敌意。旧版输/逃跑也算「连续作战」，结果是：
        # 打不过 → 敌意涨 → 敌人更强 → 更打不过，形成死亡螺旋。
        if won:
            self.threat += BalanceConstants.THREAT_PER_BATTLE
        # 无论胜负都清空敌人格。旧逻辑只在胜利时清除，导致「打不过就卡在
        # 原地无限重撞同一只怪」——每次重撞涨敌意、有概率死亡，玩家会被
        # 锁死在一格上。逃跑/被逼退后怪散开，是更合理的解释。
        x, y = self.player_pos
        self.game_map.grid[y][x] = MapTileType.EMPTY
        if (x, y) in self.game_map.elite_enemies:
            self.game_map.elite_enemies.remove((x, y))
        if won:
            self.stats["kills"] += 1
            SessionRecorder.note(f"击杀 {enemy.name}（Lv.{enemy.level}）")
            # v31：目标型委托的完成检测。v57 起只认「本战击败的格」，
            # 逃跑/被逼退后清格不再误判完成。
            self._bounty_check_targets(defeated_pos=(x, y))
            if is_elite:
                self.stats["elites"] += 1
                self._maybe_drop_key(enemy)
        elif self.player.HP > 0:
            ConsoleUI.display_message(Palette.paint(
                "你脱离了战斗，敌人也散去了。", "dim"))

    def _setup_escorts(self, enemy: "Enemy", is_elite: bool,
                       diff: Dict[str, float]) -> None:
        """v18: 精英战带随从。没有随从，群体法术和横扫就永远是摆设。"""
        self.escorts = []
        if not is_elite:
            return
        count = BalanceConstants.ELITE_ESCORT_COUNT
        for _ in range(count):
            mate = EnemyFactory.create_enemy(max(1, enemy.level - 1), False, False, diff)
            mate.HP_MAX = max(1, int(mate.HP_MAX * BalanceConstants.ESCORT_HP_RATIO))
            mate.HP = mate.HP_MAX
            mate.ATK = max(1, int(mate.ATK * BalanceConstants.ESCORT_ATK_RATIO))
            mate.damage_range = (max(1, mate.ATK - 2), mate.ATK + 2)
            mate.exp_value = int(mate.exp_value * BalanceConstants.ESCORT_REWARD_RATIO)
            mate.gold_drop = int(mate.gold_drop * BalanceConstants.ESCORT_REWARD_RATIO)
            mate.is_escort = True
            mate.loot = []
            self.escorts.append(mate)
        if self.escorts:
            ConsoleUI.display_message(Palette.paint(
                f"⚠ {enemy.name} 身边还有 {len(self.escorts)} 个随从！", "bad"))

    def _maybe_drop_key(self, enemy: "Enemy") -> None:
        """v31：钥匙机制取消。精英改为必定掉一笔额外金币，
        保持「精英比普通怪多一档收益」的定位。"""
        bonus = random.randint(15, 30) * enemy.level
        self.player.add_gold(bonus)
        ConsoleUI.display_message(Palette.paint(
            f"精英的战利品里翻出 {bonus} 金币！", "gold"))


    def handle_item(self, tile):
        x, y = self.player_pos
        is_valuable = (x, y) in self.game_map.valuable_treasures
        item, cat = LootGenerator.generate_map_item(self.player.level, self.player.job,
                                                    is_valuable)
        if cat == "gold":
            self.player.add_gold(item.amount)
            ConsoleUI.display_message(f"发现了 {item.amount} 金币!")
        else:
            if not self.player.add_item(item):
                ConsoleUI.display_message(f"背包已满，无法拾取 {item.name}!")
                return
            ConsoleUI.display_message(f"获得了 {item.name}!")
        self.game_map.grid[y][x] = MapTileType.EMPTY
        if is_valuable and (x, y) in self.game_map.valuable_treasures:
            self.game_map.valuable_treasures.remove((x, y))

    # ----- 告示板委托（v27） -----

    def _bounty_offers(self) -> List[Dict[str, Any]]:
        """当前可接的委托。

        v31：目标型优先（清除某个具体坐标的怪），计数型兜底。
        用「已接的 id 集合」去重，而不是随机重掷到不重复为止——
        后者在快接满时会退化成死循环。
        """
        taken = {b["id"] for b in self.bounties}
        out: List[Dict[str, Any]] = []
        # 目标型：每个可见敌人格最多一单
        for _ in range(BOUNTY_SLOTS):
            if len(out) >= BOUNTY_SLOTS - len(self.bounties):
                break
            t = self._bounty_new_target()
            if not t:
                break          # 地图上真的没怪了
            if t["id"] in taken:
                continue       # v57 修复：撞到重复目标跳过重抽，别直接放弃
            taken.add(t["id"])
            out.append(t)
        # 计数型兜底（目标不足 BOUNTY_SLOTS 时）
        if len(out) < BOUNTY_SLOTS - len(self.bounties):
            pool = [t for t in BOUNTY_TEMPLATES if t["id"] not in taken]
            random.shuffle(pool)
            out.extend(pool[:BOUNTY_SLOTS - len(self.bounties) - len(out)])
        return out

    # ----- 目标型委托（v31） -----

    def _bounty_target_reward(self, x: int, y: int, is_elite: bool) -> Tuple[int, int]:
        """按目标位置与是否精英算奖励。越深越危险，报酬越高。"""
        dist = x + y
        gold = (BOUNTY_GOLD_BASE + BOUNTY_GOLD_PER_DIST * dist
                + (BOUNTY_GOLD_ELITE if is_elite else 0))
        exp = (BOUNTY_EXP_BASE + BOUNTY_EXP_PER_DIST * dist
               + (BOUNTY_EXP_ELITE if is_elite else 0))
        return gold, exp

    # 八方位中文。dx/dy 是「目标 − 玩家」的符号方向。
    _DIRECTION_NAMES = {
        (0, -1): "正北", (-1, -1): "西北", (1, -1): "东北",
        (-1, 0): "正西", (1, 0): "正东",
        (0, 1): "正南", (-1, 1): "西南", (1, 1): "东南",
    }

    @classmethod
    def _direction_name(cls, dx: int, dy: int) -> str:
        """相对方位。以玩家所在格为原点。"""
        sx = (dx > 0) - (dx < 0)
        sy = (dy > 0) - (dy < 0)
        return cls._DIRECTION_NAMES.get((sx, sy), "脚下")

    def _bounty_new_target(self) -> Optional[Dict[str, Any]]:
        """从地图现存敌人里挑一个做委托目标。

        v31b：**不要求视野内**。玩家知道自己的坐标，(x,y) + 方位指引
        本身就是探索引导——把委托锁死在已探索区域反而让玩家原地打转。
        作为补偿，未探索的目标报酬更高（探索引导费 +30%）。
        """
        cands = []
        for (x, y) in self.game_map.elite_enemies:
            cands.append((x, y, True))
        for y in range(self.game_map.height):
            for x in range(self.game_map.width):
                if (self.game_map.grid[y][x] == MapTileType.ENEMY
                        and (x, y) not in self.game_map.elite_enemies):
                    cands.append((x, y, False))
        if not cands:
            return None
        # 精英目标有更高概率被选中：委托行更愿意悬赏硬骨头
        elites = [c for c in cands if c[2]]
        if elites and random.random() < 0.4:
            x, y, is_elite = random.choice(elites)
        else:
            x, y, is_elite = random.choice(cands)
        gold, exp = self._bounty_target_reward(x, y, is_elite)
        taken = {b.get("target") for b in self.bounties if b.get("target")}
        if (x, y) in taken:
            return None          # 已有委托盯着这个格，不重复
        # 探索引导费：目标在玩家没看过的地方 +30%
        seen = self.game_map.explored[y][x]
        if not seen:
            gold = int(gold * 1.3)
            exp = int(exp * 1.3)
        return {
            "id": f"target_{x}_{y}",
            "name": f"清除 ({x},{y}) 的怪物",
            "gold": gold, "exp": exp,
            "target": (x, y),
            "is_elite": is_elite,
            "seen": seen,       # 接单时玩家是否已看到该格
        }

    def _bounty_check_targets(self, defeated_pos: Optional[Tuple[int, int]] = None) -> None:
        """战斗胜利后检查：刚击败的格是哪个委托的目标？

        v57 修复：旧版只看「目标格不再是 ENEMY」——但 handle_enemy 无论
        胜负都会清格，玩家逃跑后转身杀别的怪也能白领目标委托的赏金。
        现在只认「本战刚击败的格 == 委托目标格」。
        defeated_pos 为 None 时保持旧行为（读档后不再检查，避免误判）。
        """
        if defeated_pos is None:
            return
        done = []
        for b in self.bounties:
            tgt = b.get("target")
            if not tgt:
                continue
            tx, ty = tgt
            if (tx, ty) == tuple(defeated_pos):
                done.append(b)
        for b in done:
            self.bounties.remove(b)
            self.bounties_done += 1
            self.player.add_gold(b["gold"])
            self.player.gain_exp(b["exp"])
            ConsoleUI.display_message(Palette.paint(
                f"✔ 委托完成：{b['name']} —— 获得 {b['gold']} 金币、"
                f"{b['exp']} 经验。", "good"))
            # 地图上还有可见敌人的话，自动补一个新目标进来
            nxt = self._bounty_new_target()
            if nxt:
                self.bounties.append(nxt)
                ConsoleUI.display_message(Palette.paint(
                    f"  委托行会自动补单：{nxt['name']}", "dim"))

    def _bounty_progress(self, b: Dict[str, Any]) -> Tuple[int, int]:
        """(已完成, 需要)。基线在接取时记录，所以接之前的进度不算。

        v31b 修复：目标型委托没有 metric 键（进度=目标格是否还有怪），
        旧实现直接 b["metric"] 会 KeyError——玩家接了一单目标委托、
        回到告示板主循环就崩（实测日志 session_20261126_153443）。
        目标型永远返回 (0, 1)：永远「未完成」，完成与否由
        _bounty_check_targets 在战斗结算时判定并移除。
        """
        if not b.get("metric"):
            return 0, 1
        cur = int(self.stats.get(b["metric"], 0))
        done = max(0, cur - int(b.get("baseline", 0)))
        return min(done, b["need"]), b["need"]

    def _bounty_ready(self, b: Dict[str, Any]) -> bool:
        done, need = self._bounty_progress(b)
        return done >= need

    def _bounty_claim(self, b: Dict[str, Any]) -> None:
        """交单：发奖励、从列表里移除。"""
        self.player.add_gold(b["gold"])
        self.player.gain_exp(b["exp"])
        self.bounties = [x for x in self.bounties if x is not b]
        self.bounties_done += 1
        ConsoleUI.display_message(Palette.paint(
            f"委托完成：{b['name']} —— 获得 {b['gold']} 金币、{b['exp']} 经验。",
            "good"))

    def bounty_board(self) -> None:
        """告示板交互：看进度 / 接新单 / 交已完成。"""
        while True:
            ConsoleUI.display_message(Palette.paint(
                f"\n=== 告示板 ===（已完成 {self.bounties_done} 单）", "title"))
            if self.bounties:
                ConsoleUI.display_message("已接的委托：")
                for i, b in enumerate(self.bounties):
                    tag = _BOUNTY_MARKERS[i] if i < len(_BOUNTY_MARKERS) \
                        else str(i + 1)
                    tgt = b.get("target")
                    if tgt:
                        tx, ty = tgt
                        alive = self.game_map.grid[ty][tx] == MapTileType.ENEMY
                        if alive:
                            dx = tx - self.player_pos[0]
                            dy = ty - self.player_pos[1]
                            direction = self._direction_name(dx, dy)
                            status = Palette.paint(f"{direction}方向", "warn")
                        else:
                            status = Palette.paint("已清除", "good")
                        ConsoleUI.display_message(
                            f"  {tag}. 清除 ({tx},{ty}) 的怪物 "
                            f"—— {b['gold']}金 {b['exp']}经验  [{status}]")
                    else:
                        done, need = self._bounty_progress(b)
                        mark = (Palette.paint("  ← 可交单", "good")
                                if done >= need else "")
                        ConsoleUI.display_message(
                            f"  {tag}. {b['name']} {done}/{need} "
                            f"（{b['gold']}金 {b['exp']}经验）{mark}")
            else:
                ConsoleUI.display_message("  （还没接委托）")

            offers = self._bounty_offers()
            if offers:
                ConsoleUI.display_message("\n可接的新委托：")
                # 用字母标号而不是数字：这一屏下面还有「1.接委托 0.离开」，
                # 两套数字挨在一起，玩家看到「1. 测绘委托」会自然地按 1，
                # 结果触发的是「接委托」这个动作而不是选第一个委托。
                # 字母 = 选条目，数字 = 执行动作，全界面统一。
                for i, t in enumerate(offers):
                    mark = _BOUNTY_MARKERS[i] if i < len(_BOUNTY_MARKERS) \
                        else str(i + 1)
                    if t.get("target"):
                        loc = t["target"]
                        tag = "精英" if t.get("is_elite") else "怪物"
                        dx = loc[0] - self.player_pos[0]
                        dy = loc[1] - self.player_pos[1]
                        direction = self._direction_name(dx, dy)
                        # 方位指引让 (x,y) 从「谜语」变成「路标」：
                        # 玩家知道该往哪边走，走过去的过程中自然探索。
                        hint = "" if t.get("seen") else "（未探明 · 报酬+30%）"
                        ConsoleUI.display_message(
                            f"  {mark}. 清除 ({loc[0]},{loc[1]}) 的{tag}"
                            f"（{direction}方向）{hint}"
                            f" —— {t['gold']}金 {t['exp']}经验")
                    else:
                        ConsoleUI.display_message(
                            f"  {mark}. {t['name']}：{t['desc']} "
                            f"（{t['need']} 次，{t['gold']}金 {t['exp']}经验）")

            ready = [b for b in self.bounties if self._bounty_ready(b)]
            # 全游戏其它菜单一律是「数字 = 选项，0 = 返回」。
            # 这里原本用 C/A/Q 字母，和其它界面不一致，玩家要重新适应键位。
            # 选项编号按「当前实际可用」动态排，不做成固定 1/2/3，
            # 否则没可交的单时按 1 会落到一个空动作上。
            menu = []
            if ready:
                menu.append("交单")
            if offers:
                menu.append("接委托")
            # 「离开」固定是 0，与全游戏其它菜单一致（输入编号(0返回)）。
            # 以前把它当成最后一项，导致「1.接委托 2.离开」这种
            # 每进一次按键位置都变的菜单，玩家要重新数。
            ConsoleUI.display_message("\n" + "  ".join(
                f"{i}. {name}" for i, name in enumerate(menu, 1))
                + "  0.离开")
            valid = [str(i) for i in range(0, len(menu) + 1)]
            picked = ConsoleUI.get_choice("选择(0离开): ", valid)
            if picked in (None, "0"):
                return
            # 防御：presenter 理论上只会返回 valid 里的值，但界面层是可替换的
            # （2D / 逐行 / 将来的图形界面），任何一个实现出错都不该让
            # 游戏崩在 int() 上。非法值当作「没选」处理，回到循环重画。
            if not str(picked).isdigit() or not (1 <= int(picked) <= len(menu)):
                continue
            action = menu[int(picked) - 1]
            if action == "交单":
                for b in ready:
                    self._bounty_claim(b)
                continue
            if action == "接委托":
                if not offers:
                    continue
                ConsoleUI.display_message("接哪一个？（输入字母）")
                for i, t in enumerate(offers):
                    mark = _BOUNTY_MARKERS[i] if i < len(_BOUNTY_MARKERS) \
                        else str(i + 1)
                    ConsoleUI.display_message(f"  {mark}. {t['name']}")
                letters = [(_BOUNTY_MARKERS[i] if i < len(_BOUNTY_MARKERS)
                            else str(i + 1)) for i in range(len(offers))]
                picked = ConsoleUI.get_choice(
                    "选择(0取消): ", letters + ["0"])
                if picked in (None, "0"):
                    continue
                t = offers[letters.index(picked)]
                if t.get("target"):
                    self.bounties.append(dict(t))
                    ConsoleUI.display_message(Palette.paint(
                        f"已接下委托：{t['name']}。打掉目标格的怪物即自动完成。",
                        "good"))
                else:
                    self.bounties.append({
                        "id": t["id"], "name": t["name"],
                        "metric": t["metric"], "need": t["need"],
                        "gold": t["gold"], "exp": t["exp"],
                        # 基线：接取这一刻的计数。之后只算增量。
                        "baseline": int(self.stats.get(t["metric"], 0)),
                    })
                    ConsoleUI.display_message(Palette.paint(
                        f"已接下委托：{t['name']}（{t['need']} 次）", "good"))
                continue

    def handle_sign(self, tile):
        ConsoleUI.display_message(f"告示牌：'{self.generate_sign_content()}'")
        # v27：告示牌不再只是读一句话——它现在是委托板。
        # 原来踩上去只有一行文字，是地图上最没价值的一格。
        self.bounty_board()

    def handle_shop(self, tile):
        while True:
            ConsoleUI.display_message(f"\n=== 商店 === 金币:{self.player.gold}")
            ConsoleUI.display_message("1.购买 2.出售 3.离开")
            c = ConsoleUI.get_choice("选择(1/2/3): ", ["1", "2", "3"])
            if c is None:
                break
            if c == "1":
                ShopSystem.buy_items(self.player)
            elif c == "2":
                ShopSystem.sell_items(self.player)
            else:
                ConsoleUI.display_message("感谢惠顾!")
                break

    def handle_locked(self, tile):
        """旧存档兼容：门锁机制已取消（v31），踩到旧存档的门格给提示。"""
        ConsoleUI.display_message(Palette.paint("\n=== 上锁的门 ===", "title"))
        ConsoleUI.display_message("这扇门的锁已经锈死了（该机制已从新地图中移除）。")
        if self.keys > 0:
            ConsoleUI.display_message(f"你背包里的 {self.keys} 把钥匙已经没用了，"
                                      "下次到商店可以卖掉。")
        x, y = self.player_pos
        # 直接变成空地，让玩家继续走
        self.game_map.grid[y][x] = MapTileType.EMPTY
        if (x, y) in self.game_map.locked_gates:
            self.game_map.locked_gates.remove((x, y))

    def handle_core(self, tile):
        """已打开的门（v18）。"""
        ConsoleUI.display_message("敞开的铁门，通往核心区。")

    def handle_spring(self, tile):
        ConsoleUI.display_message(Palette.paint("\n=== 清泉 ===", "title"))
        ConsoleUI.display_message("一汪清泉泛着微光，可以免费饮用一次。")
        ConsoleUI.display_message("1.饮用(恢复40% HP/MP)  2.离开")
        choice = ConsoleUI.get_choice("选择(1/2): ", ["1", "2"])
        if choice != "1":
            return
        ratio = BalanceConstants.SPRING_RESTORE_RATIO
        hp = self.player.heal(int(self.player.HP_MAX * ratio))
        mp = self.player.restore_mp(int(self.player.MP_MAX * ratio))
        ConsoleUI.display_message(Palette.paint(
            f"清凉沁入心脾，恢复了 {hp} HP 与 {mp} MP。", "good"))
        x, y = self.player_pos
        self.game_map.grid[y][x] = MapTileType.EMPTY
        self.threat = 0
        ConsoleUI.display_message("泉水随之枯竭了。")

    def handle_shrine(self, tile):
        """三选一永久成长 / 契约（doubao_v5 的契约 + hunyuan 的神龛合并）。"""
        ConsoleUI.display_message(Palette.paint("\n=== 古老神龛 ===", "title"))
        ConsoleUI.display_message("石台上刻着三段铭文，只能择其一。")
        ConsoleUI.display_message(
            f"1. 献上祈愿：最大生命 +{BalanceConstants.SHRINE_HP_BONUS}")
        ConsoleUI.display_message(
            f"2. 触碰符文：最大魔力 +{BalanceConstants.SHRINE_MP_BONUS}，"
            f"攻击 +{BalanceConstants.SHRINE_ATK_BONUS}")
        ConsoleUI.display_message("3. 缔结契约：获得一份永久契约（代价随之而来）")
        ConsoleUI.display_message("4. 离开")
        choice = ConsoleUI.get_choice("选择(1-4): ", ["1", "2", "3", "4"])
        if choice is None or choice == "4":
            return
        p = self.player
        if choice == "1":
            p.HP_MAX += BalanceConstants.SHRINE_HP_BONUS
            p.HP = min(p.HP_MAX, p.HP + BalanceConstants.SHRINE_HP_BONUS)
            ConsoleUI.display_message(Palette.paint(
                f"温暖的光流过身体：最大生命 +{BalanceConstants.SHRINE_HP_BONUS}。", "good"))
        elif choice == "2":
            p.MP_MAX += BalanceConstants.SHRINE_MP_BONUS
            p.MP = min(p.MP_MAX, p.MP + BalanceConstants.SHRINE_MP_BONUS)
            p.ATK += BalanceConstants.SHRINE_ATK_BONUS
            ConsoleUI.display_message(Palette.paint(
                f"符文亮起：最大魔力 +{BalanceConstants.SHRINE_MP_BONUS}，"
                f"攻击 +{BalanceConstants.SHRINE_ATK_BONUS}。", "good"))
        else:
            if p.contract is not None:
                ConsoleUI.display_message(
                    f"你已持有契约「{p.contract['name']}」，神龛拒绝再次缔约。")
                return
            self._choose_contract()
        x, y = self.player_pos
        self.game_map.grid[y][x] = MapTileType.EMPTY
        ConsoleUI.display_message("神龛的光芒熄灭了。")

    def _choose_contract(self):
        keys = list(CONTRACTS)
        ConsoleUI.display_message(Palette.paint(
            "\n【缔结契约】神龛等待你的选择，只能持有一份。", "title"))
        for i, key in enumerate(keys, 1):
            c = CONTRACTS[key]
            ConsoleUI.display_message(f"{i}. {c['name']}：{c['desc']}")
        ConsoleUI.display_message(f"{len(keys) + 1}. 放弃")
        choice = ConsoleUI.get_int("选择: ", min_val=1, max_val=len(keys) + 1)
        if choice is None or choice == len(keys) + 1:
            ConsoleUI.display_message("你收回手，石台重归沉寂。")
            return
        contract = dict(CONTRACTS[keys[choice - 1]])
        self.player.contract = contract
        ConsoleUI.display_message(Palette.paint(
            f"契约成立：{contract['name']} —— {contract['desc']}", "xp"))

    def handle_inn(self, tile):
        cost = BalanceConstants.INN_COST
        ConsoleUI.display_message("\n=== 旅店 ===")
        ConsoleUI.display_message(
            f"1.休息恢复({cost}金币) HP:{self.player.HP}/{self.player.HP_MAX} "
            f"MP:{self.player.MP}/{self.player.MP_MAX}")
        ConsoleUI.display_message("2.离开")
        choice = ConsoleUI.get_choice("选择(1/2): ", ["1", "2"])
        if choice != "1":
            return
        if not self.player.spend_gold(cost):
            ConsoleUI.display_message("金币不足!")
            return
        self.player.HP = self.player.HP_MAX
        self.player.MP = self.player.MP_MAX
        self.player.reset_spell_cooldowns()
        if self.threat:
            self.threat = 0
            ConsoleUI.display_message(
                Palette.paint("你彻底放松下来，附近的怪物也不再躁动。", "good"))
        ConsoleUI.display_message("你休息了一整晚，完全恢复!")

    def handle_tavern(self, tile):
        cost = BalanceConstants.TAVERN_INFO_COST
        ConsoleUI.display_message("\n=== 酒馆 ===")
        ConsoleUI.display_message(f"1.打听消息({cost}金币)  2.离开")
        choice = ConsoleUI.get_choice("选择(1/2): ", ["1", "2"])
        if choice != "1":
            return
        if not self.player.spend_gold(cost):
            ConsoleUI.display_message("金币不足!")
            return
        ConsoleUI.display_message("\n" + self.generate_tavern_message())

    # ----- 死亡（旅店苏醒，不再一死清零） -----

    def handle_death(self):
        SessionRecorder.note("玩家死亡")
        """死亡惩罚（v18 加重）。

        旧版实际几乎无惩罚：只掉「背包里」的装备，而背包通常是空的。
        本版：
          - 优先掉**已装备**的武器/护甲（真的疼）；
          - 保留穷困保护（<30 金不扣），避免「死→没钱→再死」的死亡螺旋；
          - 敌意清零（死亡让你重新获得一段安全期）；
          - 等级、法术、天赋、契约全部保留。
        """
        player = self.player
        self.stats["deaths"] += 1
        lost_gold = (0 if player.gold < BalanceConstants.DEATH_POOR_GUARD
                     else int(player.gold * BalanceConstants.DEATH_GOLD_LOSS_RATIO))
        player.gold -= lost_gold

        dropped = None
        if BalanceConstants.DEATH_DROP_EQUIPPED:
            # 优先掉已装备的那件；两件都空才退回背包
            slots = [("weapon", EmptyWeapon), ("armor", EmptyArmor)]
            equipped = [(s, c) for s, c in slots
                        if not isinstance(getattr(player, s), c)]
            if equipped:
                slot, empty_cls = random.choice(equipped)
                dropped = getattr(player, slot)
                setattr(player, slot, empty_cls())
        if dropped is None:
            candidates = [it for cat in ("weapons", "armors")
                          for it in player.inventory[cat]]
            if candidates:
                dropped = random.choice(candidates)
                player.inventory[dropped.get_category()].remove(dropped)

        if BalanceConstants.DEATH_THREAT_RESET:
            self.threat = 0

        inn_tiles = [(x, y) for y in range(self.game_map.height)
                     for x in range(self.game_map.width)
                     if self.game_map.grid[y][x] == MapTileType.INN]
        self.player_pos = (min(inn_tiles, key=lambda p: abs(p[0]) + abs(p[1]))
                           if inn_tiles else (0, 0))
        # v57 修复：传送目的地要立刻探索并标记 visited，否则玩家在
        # 「黑格里醒来」，且死亡不算走过这一格
        self.game_map.explore_around(*self.player_pos)
        self.game_map.visited[self.player_pos[1]][self.player_pos[0]] = True
        player.HP = max(1, int(player.HP_MAX * BalanceConstants.DEATH_REVIVE_HP_RATIO))
        player.MP = max(1, int(player.MP_MAX * BalanceConstants.DEATH_REVIVE_MP_RATIO))
        player.effects = []
        player.reset_spell_cooldowns()

        ConsoleUI.display_message(Palette.paint("\n☠ 你倒下了……", "bad"))
        ConsoleUI.display_message(
            f"路过的商队把你拖回旅店：损失 {lost_gold} 金币"
            + (f"，并丢失了 {dropped.name}" if dropped else "") + "。")
        potion = ItemFactory.create_from_template(ITEM_TEMPLATES["potions"][0])
        player.add_item(potion)
        ConsoleUI.display_message("你醒来时身上只剩一点点力气。商队留给你一瓶药水，冒险还得继续。")
        ConsoleUI.display_message(f"当前生命 {player.HP}/{player.HP_MAX}，金币 {player.gold}。")


    # 胜利奖杯（v31c）。逐行模式直接打印；2D 模式里这些行进日志区，
    # 备用屏幕关闭后仍留在滚动历史里——玩家赢了值得留下点什么。
    TROPHY_ART = (
        "            ,d88b,            ",
        "           88888888           ",
           "           'Y8888P'           ",
        "      ______|    |______      ",
        "     |      |    |      |     ",
        "     |  .---'    '---.  |     ",
        "      \  冒险圆满完成！  /     ",
        "       '----------------'     ",
    )

    def show_run_summary(self, victory: bool = False):
        p, s = self.player, self.stats
        total = self.game_map.total_tiles()
        line = Palette.hr("═", 56)
        if victory:
            # 胜利奖杯：结算面板之前，先把奖杯拍在玩家脸上。
            # 之前胜利来得毫无预兆（75/100 的探索度到了就切结算），
            # 玩家最后记得的操作是「选了个天赋」，体验像突然退出。
            ConsoleUI.display_message("")
            for row in self.TROPHY_ART:
                ConsoleUI.display_message(Palette.paint(row, "gold"))
            ConsoleUI.display_message(Palette.paint(
                "  ★ 你走完了这片土地 —— 冒险胜利 ★", "gold"))
        ConsoleUI.display_message("\n" + line)
        ConsoleUI.display_message(Palette.paint(
            "冒险结算 · 胜利" if victory else "冒险结算", "title"))
        ConsoleUI.display_message(line)
        rows = [
            f"角色：{p.name}（{JOB_NAMES.get(p.job, p.job)}）Lv{p.level}",
            f"难度：{BalanceConstants.DIFFICULTY_PRESETS[self.difficulty]['name']}",
            f"探索：{self.game_map.visited_count()}/{total} 格   步数：{s.get('steps', 0)}",
            f"击杀：{s.get('kills', 0)}（精英 {s.get('elites', 0)}）   "
            f"随机事件：{s.get('events', 0)}",
            f"死亡：{s.get('deaths', 0)} 次   金币：{p.gold}",
            f"天赋：战斗 {p.talents['battle']} / 生存 {p.talents['survival']} / "
            f"专精 {p.talents['focus']}",
        ]
        if p.contract:
            rows.append(f"契约：{p.contract['name']}（{p.contract['desc']}）")
        if p.active_sets():
            rows.append("套装：" + "、".join(x["name"] for x in p.active_sets()))
        for r in rows:
            ConsoleUI.display_message("  " + r)
        ConsoleUI.display_message(line)

    # ----- 状态 / 帮助 -----

    def show_short_status(self, screen: bool = False):
        """状态摘要。2D 模式下顶栏已经在画这些，不该再往日志里灌。

        screen=True 表示「版面已经呈现了 HP/MP/金币/探索」，
        这时候什么也不输出：这些数字顶栏常驻，重复灌进日志只会把
        有用的消息冲掉——玩家抱怨「上面看不见了」的原因就在这里。
        """
        if screen:
            return
    def _danger_hint(self):
        """相邻危险格提示：给探索路线一个可判断的风险信号。"""
        x, y = self.player_pos
        nearby = 0
        elite = 0
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                nx, ny = x + dx, y + dy
                if not (0 <= nx < self.game_map.width and 0 <= ny < self.game_map.height):
                    continue
                if self.game_map.grid[ny][nx] == MapTileType.ENEMY:
                    nearby += 1
                    if (nx, ny) in self.game_map.elite_enemies:
                        elite += 1
        if nearby:
            msg = f"⚠ 附近感知到 {nearby} 处敌意"
            if elite:
                msg += f"（其中 {elite} 处气息格外强大）"
            ConsoleUI.display_message(Palette.paint(msg, "bad"))

    def show_help(self):
        ConsoleUI.display_message(Palette.paint("\n=== 冒险指引 ===", "title"))
        ConsoleUI.display_message("移动 w/a/s/d；i 完整状态；b 背包与装备；r 重访当前格")
        ConsoleUI.display_message("save 存档；exit 退出；h 本帮助")
        ConsoleUI.display_message(
            f"胜利目标：亲自走过 {BalanceConstants.VICTORY_EXPLORE_RATIO:.0%} 的格子")
        ConsoleUI.display_message("F 泉水免费恢复一次；+ 神龛给永久成长或契约")
        ConsoleUI.display_message("C=核心区入口：深处有守门精英，胜过高危高收益")
        ConsoleUI.display_message("敌意：连续战斗会让敌人变强（+等级/+精英率），旅店或泉水可清零")
        ConsoleUI.display_message("空地有几率触发随机事件（祭坛/商人/陷阱/篝火…）")
        ConsoleUI.display_message("战斗：a 攻击  s 法术  g 格挡  u 物品  r 逃跑；先看敌方意图再决定")
        ConsoleUI.display_message("元素：火打冻结=融化、火引爆毒、雷打冻结=感电、圣光克亡灵")
        ConsoleUI.display_message(Palette.hr())

    def show_status(self):
        atk, defense = self.player.calculate_stats()
        p = self.player
        x, y = self.player_pos
        visited = self.game_map.visited_count()
        total = self.game_map.total_tiles()
        ConsoleUI.display_message(Palette.hr())
        ConsoleUI.display_message(Palette.paint("=== 角色状态 ===", "title"))
        ConsoleUI.display_message(
            f"名称: {p.name}  职业: {JOB_NAMES.get(p.job, p.job)}  "
            f"等级: {p.level} 坐标: ({x}, {y})")
        ConsoleUI.display_message(
            f"生命: {Palette.bar(p.HP, p.HP_MAX, 12, 'hp')}  "
            f"魔力: {Palette.bar(p.MP, p.MP_MAX, 12, 'mp')}")
        ConsoleUI.display_message(
            f"攻击: {atk}（含武器 {p.get_total_atk()}）  防御: {defense}")
        ConsoleUI.display_message(f"经验: {p.exp}/{p.exp_to_next}   金币: {p.gold}")
        ConsoleUI.display_message(f"武器: {p.weapon.get_description()}")
        ConsoleUI.display_message(f"护甲: {p.armor.get_description()}")
        for active in p.active_sets():
            ConsoleUI.display_message(Palette.paint(
                f"套装生效：{active['name']} —— {active['desc']}", "good"))
        if p.contract:
            ConsoleUI.display_message(Palette.paint(
                f"契约：{p.contract['name']} —— {p.contract['desc']}", "xp"))
        ConsoleUI.display_message(
            f"天赋：战斗 {p.talents['battle']} / 生存 {p.talents['survival']} / "
            f"专精 {p.talents['focus']}（未分配 {p.talent_points}）")
        ConsoleUI.display_message(
            f"闪避 {p.get_dodge_rate():.0%}  暴击 {p.get_crit_rate():.0%}  "
            f"吸血 {p.get_special('lifesteal'):.0%}  荆棘 {p.get_special('thorns'):.0%}  "
            f"回蓝 {int(p.get_special('mp_regen'))}")
        ConsoleUI.display_message(
            f"地图探索进度: {visited}/{total} ({visited / total:.0%})")
        sp = p.get_effects_str()
        if sp:
            ConsoleUI.display_message(Palette.paint(f"状态效果: {sp}", "warn"))
        if p.spells:
            ConsoleUI.display_message(Palette.paint("\n=== 法术书 ===", "title"))
            for sp2 in p.spells:
                ConsoleUI.display_message(f"- {SpellSystem.get_description(sp2, p)}")
        ConsoleUI.display_message(Palette.hr())

    # ----- 杂项 -----

    def manage_inventory(self):
        while True:
            ConsoleUI.display_message("\n=== 背包管理 ===")
            ConsoleUI.display_message("1.使用物品 2.装备管理 3.查看背包 4.返回")
            c = ConsoleUI.get_choice("选择(1/2/3/4): ", ["1", "2", "3", "4"])
            if c is None:
                break
            if c == "1":
                InventorySystem.use_item(self.player)
            elif c == "2":
                InventorySystem.manage_equipment(self.player)
            elif c == "3":
                InventorySystem.show_inventory(self.player)
            else:
                break

    def revisit_current_tile(self):
        x, y = self.player_pos
        tile = self.game_map.grid[y][x]
        ConsoleUI.display_message("\n重新查看当前位置...")
        if tile == MapTileType.EMPTY:
            self.handle_empty_revisit(tile)
            return
        handler_name = self.EVENT_MAP.get(tile, "handle_unknown")
        getattr(self, handler_name)(tile)

    def generate_tavern_message(self) -> str:
        messages = []
        if self.game_map.elite_enemies:
            ex, ey = random.choice(self.game_map.elite_enemies)
            messages.append(
                f"酒保低声说：'听说{self._get_direction(ex, ey)}有个精英怪物，"
                f"打败它能拿到好东西！'")
        if self.game_map.valuable_treasures:
            tx, ty = random.choice(self.game_map.valuable_treasures)
            messages.append(f"冒险者说：'{self._get_direction(tx, ty)}的宝箱里藏着稀有装备！'")
        messages.extend(TAVERN_MESSAGES)
        return random.choice(messages) if messages else "没人愿意跟你说话，大家都在忙着喝酒..."

    def generate_sign_content(self) -> str:
        pool = list(SIGN_STORIES) + list(SIGN_WARNINGS)
        if self.game_map.elite_enemies:
            ex, ey = random.choice(self.game_map.elite_enemies)
            pool.append(f"警告：{self._get_direction(ex, ey)}有强大的怪物出没，建议绕行！")
        if self.game_map.valuable_treasures:
            tx, ty = random.choice(self.game_map.valuable_treasures)
            pool.append(f"神秘符号：{self._get_direction(tx, ty)}的洞穴里藏着发光的宝物...")
        return random.choice(pool)

    def _get_direction(self, tx: int, ty: int) -> str:
        px, py = self.player_pos
        dx = "东" if tx > px else "西" if tx < px else ""
        dy = "南" if ty > py else "北" if ty < py else ""
        if dx and dy:
            return f"{dx}{dy}方"
        return f"{dx or dy}方" if (dx or dy) else "当前位置附近"


