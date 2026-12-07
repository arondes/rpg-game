# -*- coding: utf-8 -*-
"""文本 RPG · 混合版 —— 逐行终端入口。

v27 重构：5648 行的游戏逻辑已全部搬到 ``core.py``，本文件只剩入口。
这样 2D 版（``hybrid_rpg_2d``）和本文件共享**同一份**逻辑，不再靠
「同一套测试跑两遍」防漂移 —— 那种做法发现不了「两遍都没测到的地方」，
`python -m` 的 NameError 就是这么活了几小时的。

本文件做三件事：
  1. Windows 控制台编码引导（GBK -> UTF-8）；
  2. 从 core 重新导出全部公开名字，``import hybrid_rpg as M`` 用法不变；
  3. 逐行模式入口 main()。

运行：
    python hybrid_rpg.py
"""

import os
import sys
import io

# =============== 控制台编码引导（Windows GBK -> UTF-8） ===============
# 必须在任何中文输出之前执行，所以放在 import core 之前。
if os.name == "nt":
    try:
        import ctypes
        ctypes.windll.kernel32.SetConsoleOutputCP(65001)
    except Exception:
        pass
try:
    if sys.stdout.encoding and sys.stdout.encoding.lower() not in ("utf-8", "utf8"):
        sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8",
                                      errors="replace")
        sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding="utf-8",
                                      errors="replace")
except Exception:
    pass

import traceback  # noqa: E402

import core  # noqa: E402
from core import *  # noqa: F401,F403,E402
from core import ConsoleUI, LinePresenter, TextRPG  # noqa: E402

__all__ = [
    'Armor',
    'BalanceConstants',
    'BattleSystem',
    'COMMON_ENEMIES',
    'CONTRACTS',
    'Character',
    'Combatant',
    'ConsoleUI',
    'DamageCalculator',
    'ELEMENT_NAMES',
    'ELEMENT_STATUS',
    'ELEMENT_STYLES',
    'ELITE_ENEMIES',
    'ENEMY_ELEMENT',
    'ENEMY_FAMILIES',
    'ENEMY_RESISTS',
    'ENEMY_TRAITS',
    'EffectType',
    'EmptyArmor',
    'EmptyWeapon',
    'Enemy',
    'EnemyFactory',
    'EquipPreview',
    'Equipment',
    'GameConstants',
    'GameMap',
    'GoldPouch',
    'ITEM_TEMPLATES',
    'InventorySystem',
    'Item',
    'ItemFactory',
    'JOB_NAMES',
    'LEGACY_SAVE_FILES',
    'LinePresenter',
    'LootGenerator',
    'MIN_COMPAT_SAVE_VERSION',
    'MapSerializer',
    'MapTileType',
    'Palette',
    'PlayerCharacter',
    'Potion',
    'RARE_ENEMIES',
    'RandomEventSystem',
    'SAVE_FILE',
    'SAVE_VERSION',
    'SET_BONUSES',
    'SET_NAMES',
    'SHOP_ITEM_NAMES',
    'SIGN_STORIES',
    'SIGN_WARNINGS',
    'SPECIAL_LABELS',
    'SPELL_BOOK',
    'SaveLoadSystem',
    'Scroll',
    'ShopSystem',
    'Spell',
    'SpellEffectResolver',
    'SpellSystem',
    'StatusEffect',
    'TAVERN_MESSAGES',
    'TextRPG',
    'UNDEAD_ENEMIES',
    'Weapon',
    '_bootstrap_console',
    '_fx_buff',
    '_fx_damage',
    '_fx_debuff',
    '_fx_dot',
    '_fx_heal',
    '_fx_restore_mp',
    '_fx_stagger',
    '_fx_stun',
    '_quiet_exp',
    'describe_special',
    'get_shop_inventory',
    'get_spell_jobs',
    'get_spells_for_level',
    'has_element_reaction',
    'resolve_element_reaction',
    'trait_for_name',
]


# =============== 入口 ===============

def main():
    game = TextRPG()
    try:
        game.start_game()
    except KeyboardInterrupt:
        ConsoleUI.display_message("\n游戏被中断。")
        SessionRecorder.note("游戏被中断 (KeyboardInterrupt)")
    except Exception as e:
        ConsoleUI.display_message(f"\n游戏发生未预期的错误: {e}")
        # 异常必须进日志——崩溃复盘时这一行往往就是全部线索
        SessionRecorder.note(f"未预期异常: {type(e).__name__}: {e}")
        traceback.print_exc()
    finally:
        SessionRecorder.stop()



if __name__ == "__main__":
    main()
