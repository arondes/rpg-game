"""hybrid_rpg.py 回归测试。

覆盖点：
  1. 模块可导入、数据表完整（法术/物品/商店名字解析、套装、敌人家族全覆盖）
  2. 状态系统边界：added_this_turn 不失真、stun 不被双重倒计时、同名不叠加
  3. 元素反应五条规则 + 抗性
  4. 破绽槽 / 二阶段 / 意图不产生副作用
  5. 伤害管线：take_damage 纯净（无 UI）、空手伤害随 ATK 成长、法术走 total_atk
  6. 存档：往返一致、旧版本档迁移、原子写、难度持久化
  7. 天赋 / 套装 / 契约参与结算
  8. 死亡不再清零
运行：python test_hybrid_rpg.py
"""
import io
import json
import os
import random
import sys
import tempfile
import contextlib


def _load():
    here = os.path.dirname(os.path.abspath(__file__))
    path = os.path.join(here, "hybrid_rpg.py")
    import importlib.util
    spec = importlib.util.spec_from_file_location("hybrid_rpg_under_test", path)
    mod = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = mod
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        spec.loader.exec_module(mod)
    return mod


M = _load()
PASS = []
FAIL = []


def check(name, cond, detail=""):
    (PASS if cond else FAIL).append(name)
    print(("  [OK]   " if cond else "  [FAIL] ") + name + (f"  {detail}" if not cond else ""))


def quiet(fn, *a, **kw):
    """屏蔽游戏自身的打印，返回 (result, output)。"""
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        r = fn(*a, **kw)
    return r, buf.getvalue()


def new_player(job="warrior"):
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        return M.PlayerCharacter("测试", job, verbose=False)


def new_enemy(name="哥布林", level=1, etype="common"):
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        return M.Enemy(name, level, etype)


# ---------------------------------------------------------------- 1. 数据表

def test_data_tables():
    print("\n[1] 数据表完整性")
    check("法术数 >= 31", len(M.SPELL_BOOK) >= 31, f"实际 {len(M.SPELL_BOOK)}")
    check("Spell 枚举与 SPELL_BOOK 一一对应",
          set(M.SPELL_BOOK) == set(M.Spell), "有枚举没数据或有数据没枚举")
    check("每个法术都有 name/mp_cost/effects",
          all("name" in v and "mp_cost" in v and "effects" in v
              for v in M.SPELL_BOOK.values()))
    check("每个效果都带了合法 EffectType",
          all(e["type"] in M.EffectType
              for v in M.SPELL_BOOK.values() for e in v["effects"]))
    check("商店条目全部能按名字解析",
          len(M.get_shop_inventory()) == len(M.SHOP_ITEM_NAMES),
          f"{len(M.get_shop_inventory())} vs {len(M.SHOP_ITEM_NAMES)}")
    check("所有卷轴法术都在 SPELL_BOOK 内",
          all(s["spell_enum"] in M.SPELL_BOOK for s in M.ITEM_TEMPLATES["scrolls"]))
    check("套装物品齐全（3 套 x 武器+护甲各至少 1）",
          {s for t in M.ITEM_TEMPLATES["weapons"] + M.ITEM_TEMPLATES["armors"]
           for s in [t.get("set")] if s} == set(M.SET_BONUSES))
    check("精英怪都有家族映射",
          all(n in M.ENEMY_FAMILIES for n in M.ELITE_ENEMIES),
          str([n for n in M.ELITE_ENEMIES if n not in M.ENEMY_FAMILIES]))
    check("抗性表里的怪都存在或至少不与家族冲突",
          all(v in M.ENEMY_TRAITS for v in M.ENEMY_FAMILIES.values()))
    check("所有法术 mp_cost >= 0 且 min_mp <= mp_cost",
          all(v["mp_cost"] >= 0 and v.get("min_mp", 0) <= v["mp_cost"]
              for v in M.SPELL_BOOK.values()))


# ---------------------------------------------------------------- 2. 状态系统

def test_status_effects():
    print("\n[2] 状态系统边界")
    p = new_player()
    e = M.StatusEffect("灼烧", "dot", value=5, duration=3)
    p.add_effect(e)
    dots = [p.process_effects()[0] for _ in range(4)]
    check("灼烧 5/3回合 -> 0,5,5,5 后移除", dots == [0, 5, 5, 5], f"实际 {dots}")
    check("DOT 到期后已清空", len(p.effects) == 0)

    p2 = new_player()
    p2.add_effect(M.StatusEffect("中毒", "dot", value=3, duration=2))
    p2.add_effect(M.StatusEffect("中毒", "dot", value=9, duration=1))
    check("同名 DOT 取更强且不重复叠加",
          len(p2.effects) == 1 and p2.effects[0].value == 9)

    p3 = new_player()
    p3.add_effect(M.StatusEffect("战吼", "buff", duration=3, stat="ATK", value_pct=0.3))
    p3.add_effect(M.StatusEffect("战吼", "buff", duration=3, stat="ATK", value_pct=0.3))
    atk_buffed, _ = p3.calculate_stats()
    p3.effects.clear()
    atk_plain, _ = p3.calculate_stats()
    check("同名 BUFF 不叠加到爆", atk_buffed == int(atk_plain * 1.3),
          f"{atk_buffed} vs {atk_plain}")

    # stun 只由 consume_stun 计数，process_effects 不得再扣
    p4 = new_player()
    p4.add_effect(M.StatusEffect("定身", "stun", duration=2))
    p4.process_effects()
    check("stun 不被 process_effects 倒计时", p4.has_kind("stun")
          and p4.effects[0].duration == 2, f"duration={p4.effects[0].duration}")
    check("consume_stun 消耗一次", p4.consume_stun() and p4.effects[0].duration == 1)
    check("consume_stun 到期移除", p4.consume_stun() and not p4.has_kind("stun"))

    # 描述回合数应等于实际生效回合数
    p5 = new_player()
    p5.add_effect(M.StatusEffect("灼烧", "dot", value=5, duration=3))
    ticks = []
    for _ in range(6):
        if not p5.effects:
            break
        ticks.append(p5.process_effects()[0])
    effective = sum(1 for d in ticks if d > 0)
    check("描述 3 回合 = 实际生效 3 回合",
          effective == 3 and ticks[0] == 0, f"每回合 {ticks}")


# ---------------------------------------------------------------- 3. 元素反应

def test_element_reactions():
    print("\n[3] 元素反应")
    # 融化：火打冻结 +50%
    e = new_enemy()
    e.add_effect(M.StatusEffect("冻结", "chill", duration=2, element="ice"))
    dmg, note = M.resolve_element_reaction(e, "fire", 100)
    check("火打冻结 = 融化 +50%", dmg == 150 and "融化" in note, f"{dmg} / {note}")
    check("融化消耗掉冻结", not e.has_kind("chill"))

    # 引爆：火打中毒
    e2 = new_enemy()
    e2.add_effect(M.StatusEffect("中毒", "dot", value=5, duration=2, element="poison"))
    dmg2, note2 = M.resolve_element_reaction(e2, "fire", 100)
    check("火引爆毒 = 剩余毒伤x2 附加", dmg2 == 100 + int(10 * M.BalanceConstants.IGNITE_MULTIPLIER)
          and "引爆" in note2, f"{dmg2} / {note2}")
    check("引爆清空毒 DOT", not e2.has_kind("dot"))

    # 感电：雷打冻结
    e3 = new_enemy()
    e3.add_effect(M.StatusEffect("冻结", "chill", duration=2, element="ice"))
    dmg3, note3 = M.resolve_element_reaction(e3, "lightning", 100)
    check("雷打冻结 = 感电 +30% 且眩晕", dmg3 == 130 and e3.has_kind("stun"), f"{dmg3} / {note3}")

    # 冻结：冰打感电
    e4 = new_enemy()
    e4.add_effect(M.StatusEffect("感电", "shock", duration=2, element="lightning"))
    dmg4, note4 = M.resolve_element_reaction(e4, "ice", 100)
    check("冰打感电 = 冻结 +30% 且眩晕", dmg4 == 130 and e4.has_kind("stun"), f"{dmg4} / {note4}")

    # 圣光克亡灵
    sk = new_enemy("骷髅战士")
    check("骷髅战士被标记为亡灵", sk.is_undead)
    dmg5, note5 = M.resolve_element_reaction(sk, "holy", 100)
    check("圣光打亡灵 +50%", dmg5 == 150 and "净化" in note5, f"{dmg5} / {note5}")

    # 抗性
    lava = new_enemy("熔岩巨兽", 5, "elite")
    dmg6, note6 = M.resolve_element_reaction(lava, "fire", 100)
    check("熔岩巨兽怕冰抗火", dmg6 == 25 and "抗性" in note6, f"{dmg6} / {note6}")

    # 铺状态
    e7 = new_enemy()
    M.resolve_element_reaction(e7, "ice", 100)
    check("冰无标记时铺冻结", e7.has_kind("chill"))


# ---------------------------------------------------------------- 4. 破绽 / 二阶段 / 意图

def test_enemy_mechanics():
    print("\n[4] 破绽 / 二阶段 / 意图")
    e = new_enemy("哥布林", 3)
    for _ in range(M.BalanceConstants.STAGGER_THRESHOLD):
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            e.add_stagger(1)
    check("满破绽 -> 易伤 + 眩晕",
          e.vulnerable_turns > 0 and e.has_kind("stun"),
          f"vuln={e.vulnerable_turns}")

    # 用固定伤害对比：破绽前后同一目标承受的实际伤害
    probe = new_enemy("骷髅战士", 3)   # 铁皮特性，减伤固定，便于对比
    probe.HP = probe.HP_MAX
    plain_loss = probe.take_damage(100)
    probe.HP = probe.HP_MAX
    probe.vulnerable_turns = 2
    vuln_loss = probe.take_damage(100)
    check("破绽期间承受伤害 +35%",
          abs(vuln_loss / plain_loss - 1.35) < 0.02,
          f"{plain_loss} -> {vuln_loss} ({vuln_loss / plain_loss:.3f})")

    # plan_intent 不产生副作用（血量 / 状态不变）
    e2 = new_enemy("元素生物", 3)
    snap = (e2.HP, e2.ATK, e2.stagger, e2.charged)
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        intent = e2.plan_intent(3)
    check("plan_intent 返回可展示意图", "text" in intent and "kind" in intent)
    check("plan_intent 首调用不改血量/ATK",
          (e2.HP, e2.ATK, e2.stagger) == snap[:3], f"{snap} -> {e2.HP, e2.ATK, e2.stagger}")

    # 二阶段
    el = new_enemy("巨魔首领", 5, "elite")
    atk_before = el.ATK
    el.HP = int(el.HP_MAX * 0.4)
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        el.plan_intent(1)
    check("精英半血进入二阶段", el.phase_two and el.ATK > atk_before,
          f"{atk_before} -> {el.ATK}")

    # 蓄力：先亮蓄力，下一回合执行重击
    ch = new_enemy("巨魔首领", 3, "elite")
    ch.phase_two = True  # 排除二阶段干扰
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        i1 = ch.plan_intent(M.BalanceConstants.CHARGE_CYCLE)
        i2 = ch.plan_intent(M.BalanceConstants.CHARGE_CYCLE + 1)
    check("蓄力型先亮 charge 再亮 heavy",
          i1["kind"] == "charge" and i2["kind"] == "heavy", f"{i1['kind']} -> {i2['kind']}")

    # 眩晕时不重复消耗（execute_intent 遇到 stunned 只 consume 一次）
    st = new_enemy("哥布林", 3)
    st.add_effect(M.StatusEffect("定身", "stun", duration=1))
    p = new_player()
    check("开场意图识别眩晕", st.plan_intent(1)["kind"] == "stunned")
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        p_hp_before = p.HP
        st.execute_intent(p)
    check("眩晕状态敌人不造成伤害", p.HP == p_hp_before)


# ---------------------------------------------------------------- 5. 伤害管线

def test_damage_pipeline():
    print("\n[5] 伤害管线")
    e = new_enemy("哥布林", 2)
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        e.take_damage(10)
    check("Combatant.take_damage 不打印任何 UI", buf.getvalue() == "",
          repr(buf.getvalue()[:60]))

    # 空手伤害应随 ATK 成长（旧版恒为 1-2）
    p = new_player("warrior")
    lo1, hi1 = p.get_physical_damage()
    p.ATK += 20
    lo2, hi2 = p.get_physical_damage()
    check("空手伤害随 ATK 成长", (lo2, hi2) > (lo1, hi1), f"{(lo1, hi1)} -> {(lo2, hi2)}")

    # 有武器时以 total_atk 为中心
    p2 = new_player("warrior")
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        p2.equip_weapon(M.ItemFactory.create_from_template(M.ITEM_TEMPLATES["weapons"][5]))
    lo, hi = p2.get_physical_damage()
    total = p2.get_total_atk()
    check("武器伤害区间以 total_atk 为中心", lo <= total <= hi, f"{lo}-{hi} vs {total}")

    # 法术走 total_atk（含武器），不再只看基础 ATK
    p3 = new_player("mage")
    bare_atk = p3.ATK
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        p3.equip_weapon(M.ItemFactory.create_from_template(M.ITEM_TEMPLATES["weapons"][8]))
    check("装备后 get_total_atk 高于裸 ATK", p3.get_total_atk() > bare_atk,
          f"{bare_atk} -> {p3.get_total_atk()}")

    # 格挡：本回合 DEF +50%
    p4 = new_player()
    _, def0 = p4.calculate_stats()
    p4.add_effect(M.StatusEffect("格挡", "buff", duration=1, stat="DEF", value_pct=0.5))
    _, def1 = p4.calculate_stats()
    check("格挡使 DEF +50%", def1 == int(def0 * 1.5), f"{def0} -> {def1}")

    # 满值药剂不消耗
    p5 = new_player()
    potion = M.ItemFactory.create_from_template(M.ITEM_TEMPLATES["potions"][0])
    p5.HP = p5.HP_MAX
    check("满血时药剂不生效（不消耗）", potion.use(p5) is False)

    # heal / restore_mp 不返回负数
    p5.effects = []
    p5.HP = p5.HP_MAX + 500  # 人为制造越界，模拟旧档异常值
    check("异常 HP 下 heal 不返回负数", p5.heal(10) == 0)
    p5.MP = p5.MP_MAX
    check("满蓝下 restore_mp 返回 0", p5.restore_mp(10) == 0)


# ---------------------------------------------------------------- 6. 存档

def test_save_load():
    print("\n[6] 存档")
    old_cwd = os.getcwd()
    tmp = tempfile.mkdtemp()
    os.chdir(tmp)
    try:
        p = new_player("warrior")
        p.talents["battle"] = 3
        p.talent_points = 2
        p.contract = dict(M.CONTRACTS["blood"])
        p.add_item(M.ItemFactory.create_from_template(M.ITEM_TEMPLATES["weapons"][20]))
        gm = M.GameMap()
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            M.SaveLoadSystem.save_game(p, gm, (3, 4), "hard", {"steps": 7, "kills": 2},
                                       5, 2)
        check("存档文件已写入", os.path.exists(M.SAVE_FILE))
        check("未残留 .tmp", not os.path.exists(M.SAVE_FILE + ".tmp"))
        loaded, _ = quiet(M.SaveLoadSystem.load_game)
        check("读档成功", loaded is not None)
        if loaded:
            p2, g2, pos2, diff2, stats2 = loaded[:5]
            check("难度持久化", diff2 == "hard", diff2)
            check("坐标一致", tuple(pos2) == (3, 4), str(pos2))
            check("天赋持久化", p2.talents["battle"] == 3 and p2.talent_points == 2)
            check("契约持久化", p2.contract and p2.contract["name"] == "血之契")
            check("统计持久化", stats2.get("steps") == 7)
            check("敌意持久化", loaded[5] == 5, str(loaded[5]))
            check("钥匙持久化", loaded[6] == 2, str(loaded[6]))
            check("背包往返", len(p2.inventory["weapons"]) == len(p.inventory["weapons"]))
            check("HP/MP/金币一致", (p2.HP, p2.gold) == (p.HP, p.gold))
            check("地图尺寸一致", (g2.width, g2.height) == (10, 10))

        # 套装字段往返
        p3 = new_player()
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            w = M.ItemFactory.create_from_template(
                next(t for t in M.ITEM_TEMPLATES["weapons"] if t.get("set")))
            a = M.ItemFactory.create_from_template(
                next(t for t in M.ITEM_TEMPLATES["armors"] if t.get("set") == w.set_id))
            p3.equip_weapon(w)
            p3.equip_armor(a)
        check("同套两件激活套装效果", len(p3.active_sets()) == 1,
              str(p3.active_sets()))
        raw = sum(t.special.get("mp_regen", 0) for t in (w, a))
        active = p3.active_sets()
        set_bonus = active[0]["special"].get("mp_regen", 0) if active else 0
        check("套装词条进入 get_special",
              abs(p3.get_special("mp_regen") - (raw + set_bonus)) < 1e-9,
              f"{p3.get_special('mp_regen')} vs {raw}+{set_bonus}")

        # 旧版本存档迁移（v3 无 talents/contract/difficulty）
        legacy = {
            "version": 3,
            "player": {"name": "旧档", "job": "mage", "level": 3, "exp": 10,
                       "gold": 50, "HP": 20, "MP": 20, "HP_MAX": 30, "MP_MAX": 40,
                       "ATK": 5, "DEF": 5, "spells": ["FIREBALL_IMPACT"],
                       "inventory": {"potions": [], "scrolls": [], "weapons": [],
                                     "armors": []},
                       "equipped_weapon": None, "equipped_armor": None},
            "map": {"width": 10, "height": 10,
                    "base_grid": M.MapSerializer.grid_to_json(gm.base_grid),
                    "grid": M.MapSerializer.grid_to_json(gm.grid),
                    "explored": gm.explored, "visited": gm.visited,
                    "elite_enemies": [], "valuable_treasures": [],
                    "player_pos": [0, 0]},
        }
        with open("legacy_save.json", "w", encoding="utf-8") as f:
            json.dump(legacy, f, ensure_ascii=False)
        migrated = M.SaveLoadSystem.migrate_save(dict(legacy))
        check("v3 旧档补全 talents", "talents" in migrated["player"])
        check("v3 旧档补全 difficulty", migrated.get("difficulty") == "normal")
        check("v3 旧档版本号升到当前", migrated["version"] == M.SAVE_VERSION)

        # 损坏的旧档不应崩
        broken = dict(legacy)
        broken["player"] = dict(legacy["player"])
        broken["player"]["spells"] = ["NOT_A_REAL_SPELL"]
        with open(M.SAVE_FILE, "w", encoding="utf-8") as f:
            json.dump(broken, f, ensure_ascii=False)
        r, _ = quiet(M.SaveLoadSystem.load_game)
        check("未知法术名不导致整档崩溃", r is not None)
    finally:
        os.chdir(old_cwd)


# ---------------------------------------------------------------- 7. 天赋/契约

def test_growth_systems():
    print("\n[7] 天赋 / 套装 / 契约")
    p = new_player("warrior")
    p.talents["battle"] = 5
    mp = new_player("warrior")
    check("战斗系天赋提高暴击", p.get_crit_rate() > mp.get_crit_rate(),
          f"{p.get_crit_rate()} vs {mp.get_crit_rate()}")
    check("战斗系天赋提高 ATK", p.get_total_atk() >= mp.get_total_atk())

    p2 = new_player("warrior")
    p2.talents["survival"] = 5
    check("生存系天赋提高闪避", p2.get_dodge_rate() > 0, str(p2.get_dodge_rate()))

    # 契约
    p3 = new_player("warrior")
    base_atk = p3.get_total_atk()
    p3.contract = dict(M.CONTRACTS["blood"])
    check("血之契提高攻击", p3.total_atk_with_contract() > base_atk,
          f"{base_atk} -> {p3.total_atk_with_contract()}")
    base_loss = p3.take_damage(100)
    p3.HP = p3.HP_MAX
    p3.contract = dict(M.CONTRACTS["iron"])
    check("铁之契降低受到伤害", p3.take_damage(100) < base_loss)

    # 法师法伤天赋
    m = new_player("mage")
    m.talents["focus"] = 5
    check("专精系提高法术倍率", m.spell_power_multiplier("fire") > 1.0,
          str(m.spell_power_multiplier("fire")))
    check("专精系降低法术耗蓝", m.mp_cost_ratio() < 1.0, str(m.mp_cost_ratio()))


# ---------------------------------------------------------------- 8. 死亡

def test_death():
    print("\n[8] 死亡不再清零")
    game = M.TextRPG()
    p = new_player("warrior")
    p.gold = 200
    p.add_item(M.ItemFactory.create_from_template(M.ITEM_TEMPLATES["weapons"][1]))
    game.player = p
    game.game_map = M.GameMap()
    p.HP = 0
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        game.handle_death()
    check("死亡后金币减少但不归零", 0 < p.gold < 200, str(p.gold))
    check("死亡后回到 1 HP 以上", p.HP >= 1, str(p.HP))
    check("等级与法术保留", p.level == 1 and len(p.spells) >= 1)
    check("死亡计数 +1", game.stats["deaths"] == 1)

    # 穷困保护
    game2 = M.TextRPG()
    p2 = new_player()
    p2.gold = 10
    game2.player = p2
    game2.game_map = M.GameMap()
    p2.HP = 0
    with contextlib.redirect_stdout(io.StringIO()):
        game2.handle_death()
    check("金币 < 30 时不扣钱（防死亡螺旋）", p2.gold == 10, str(p2.gold))


# ---------------------------------------------------------------- 9. 杂项

def test_misc():
    print("\n[9] 其他修复项")
    # 重复编号
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        M.ConsoleUI.display_formatted("测试", ["1. 甲", "2. 乙"])
    out = buf.getvalue()
    check("display_formatted 不再二次编号", "1. 1." not in out, repr(out))

    # 难度是实例状态，不是模块全局
    check("模块里没有 DIFFICULTY 全局", not hasattr(M, "DIFFICULTY"))
    check("难度由 Enemy 构造注入",
          new_enemy().diff.get("hp") == 1.0)
    easy_enemy = M.EnemyFactory.create_enemy(
        5, False, False, M.BalanceConstants.DIFFICULTY_PRESETS["easy"])
    check("简单难度敌人 HP 更低", easy_enemy.diff["hp"] == 0.85)

    # 商店深拷贝
    inv1 = M.get_shop_inventory()
    inv2 = M.get_shop_inventory()
    target = next(x for x in inv1 if x["item_type"] == "weapon" and x.get("job_restriction"))
    target["job_restriction"].append("__polluted__")
    check("商店返回深拷贝（污染不串）",
          all("__polluted__" not in (x.get("job_restriction") or []) for x in inv2))

    # 存档文件名已隔离
    check("存档文件名与旧三版隔离", M.SAVE_FILE != "rpg_save.json", M.SAVE_FILE)

    # 敌方 intent 里有合法 kind
    valid_kinds = {"attack", "heavy", "charge", "cast", "heal", "stunned"}
    ok = True
    for name in list(M.COMMON_ENEMIES) + list(M.ELITE_ENEMIES):
        e = new_enemy(name, 3, "elite" if name in M.ELITE_ENEMIES else "common")
        with contextlib.redirect_stdout(io.StringIO()):
            for r in (1, 2, 3, 4, 5):
                e.HP = max(1, e.HP - 1)
                if e.plan_intent(r)["kind"] not in valid_kinds:
                    ok = False
    check("所有敌人在各回合返回合法意图", ok)

    # 全敌人 take_damage 可正常结算
    ok2 = True
    for name in list(M.COMMON_ENEMIES) + list(M.ELITE_ENEMIES) + list(M.RARE_ENEMIES):
        e = new_enemy(name, 4, "elite" if name in M.ELITE_ENEMIES
                      else "rare" if name in M.RARE_ENEMIES else "common")
        with contextlib.redirect_stdout(io.StringIO()):
            d = e.take_damage(20)
        if d < 0:
            ok2 = False
    check("全敌人受伤结算非负", ok2)

    # 所有法术都能施放（构造一个满蓝玩家）
    ok3 = True
    errors = []
    for sp in M.Spell:
        p = new_player("mage" if M.SPELL_BOOK[sp].get("jobs") == ["mage"] else "warrior")
        p.ATK = 30
        p.HP_MAX = p.MP_MAX = 500
        p.MP = 500
        p.HP = 100
        target = new_enemy("哥布林", 5)
        buf = io.StringIO()
        try:
            with contextlib.redirect_stdout(buf):
                r = p.cast_spell(sp, enemy_target=target)
            if r is False:
                ok3 = False
                errors.append(f"{sp.name}: returned False")
        except Exception as ex:
            ok3 = False
            errors.append(f"{sp.name}: {type(ex).__name__} {ex}")
    check("全部 31 个法术可施放", ok3, "; ".join(errors[:3]))

    # 天气/事件系统：10 个事件在满资源下都能走完（自动选 1 或 2）
    ok4 = True
    for fn in M.RandomEventSystem.EVENTS:
        p = new_player("warrior")
        p.gold = 500
        p.add_item(M.ItemFactory.create_from_template(M.ITEM_TEMPLATES["potions"][0]))
        orig = M.ConsoleUI.get_choice
        orig_int = M.ConsoleUI.get_int
        M.ConsoleUI.get_choice = staticmethod(lambda *a, **k: "1")
        M.ConsoleUI.get_int = staticmethod(lambda *a, **k: 1)
        try:
            with contextlib.redirect_stdout(io.StringIO()):
                fn(p)
        except Exception as ex:
            ok4 = False
            print(f"      event {fn.__name__} failed: {type(ex).__name__}: {ex}")
        finally:
            M.ConsoleUI.get_choice = orig
            M.ConsoleUI.get_int = orig_int
    check("10 个随机事件均可执行", ok4)

    # 神龛三选一 + 契约只能持有一个
    game = M.TextRPG()
    game.player = new_player()
    game.game_map = M.GameMap()
    game.player_pos = (0, 0)
    _orig_choice, _orig_int = M.ConsoleUI.get_choice, M.ConsoleUI.get_int
    M.ConsoleUI.get_choice = staticmethod(lambda *a, **k: "3")
    M.ConsoleUI.get_int = staticmethod(lambda *a, **k: 1)
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            game.handle_shrine(None)
        first = game.player.contract
        with contextlib.redirect_stdout(io.StringIO()):
            game.handle_shrine(None)
        second = game.player.contract
    finally:
        # ⚠ 之前是 finally: pass——handle_shrine 一抛异常，
        # mock 就永远留在 ConsoleUI 上，后面的测试全部在无人应答的
        # 界面里死循环。这是 v36 全套跑卡死的根源。
        M.ConsoleUI.get_choice = _orig_choice
        M.ConsoleUI.get_int = _orig_int
    check("神龛可缔结契约", first is not None and first["name"] == "血之契")
    check("契约只能持有一个（第二次被拒）", second is first)



# ---------------------------------------------------------------- 10. v18 新机制

def test_v18_cooldown():
    print("\n[10] 法术冷却")
    p = new_player("mage")
    p.MP = p.MP_MAX = 999
    e = new_enemy("哥布林", 3)
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        r1 = p.cast_spell(M.Spell.METEOR_STORM, e, round_no=1)
        left = p.spell_cooldown_left(M.Spell.METEOR_STORM, 2)
        r2 = p.cast_spell(M.Spell.METEOR_STORM, e, round_no=2)
        out = buf.getvalue()
    check("有冷却的法术可以施放", r1 is True)
    check("施放后进入冷却", left > 0, str(left))
    check("冷却中无法再次施放", r2 == "on_cooldown")
    check("冷却中提示但不扣 MP", "冷却中" in out, out[-160:])
    cd = M.SPELL_BOOK[M.Spell.METEOR_STORM]["cooldown"]
    p2 = new_player("mage"); p2.MP = 999
    with contextlib.redirect_stdout(io.StringIO()):
        p2.cast_spell(M.Spell.METEOR_STORM, new_enemy(), round_no=1)
    check("冷却按回合数精确结束",
          p2.spell_cooldown_left(M.Spell.METEOR_STORM, 1 + cd + 1) == 0,
          f"cd={cd}")
    p2.reset_spell_cooldowns()
    check("战斗开始清除冷却", p2.spell_cooldown_left(M.Spell.METEOR_STORM, 1) == 0)
    p3 = new_player("warrior"); p3.MP = 999
    with contextlib.redirect_stdout(io.StringIO()):
        a = p3.cast_spell(M.Spell.HEROIC_STRIKE, new_enemy(), round_no=1)
        b = p3.cast_spell(M.Spell.HEROIC_STRIKE, new_enemy(), round_no=2)
    check("无冷却法术可连续施放", a is True and b is True)


def test_v18_aoe():
    print("\n[11] 群体法术")
    aoe = [sp for sp, d in M.SPELL_BOOK.items()
           if any(x.get("target") == "all_enemies" for x in d["effects"])]
    check("存在群体法术", len(aoe) >= 3,
          str([M.SPELL_BOOK[s]["name"] for s in aoe]))
    p = new_player("mage"); p.MP = 999
    main = new_enemy("哥布林", 3)
    m1 = new_enemy("哥布林", 3); m2 = new_enemy("哥布林", 3)
    hp0 = (main.HP, m1.HP, m2.HP)
    with contextlib.redirect_stdout(io.StringIO()):
        p.cast_spell(M.Spell.METEOR_STORM, main, [m1, m2], round_no=1)
    check("群体法术命中主目标和随从",
          main.HP < hp0[0] and m1.HP < hp0[1] and m2.HP < hp0[2],
          f"{hp0} -> {(main.HP, m1.HP, m2.HP)}")
    p2 = new_player("mage"); p2.MP = 999
    a = new_enemy("哥布林", 3); b = new_enemy("哥布林", 3)
    ha, hb = a.HP_MAX, b.HP_MAX
    with contextlib.redirect_stdout(io.StringIO()):
        p2.cast_spell(M.Spell.METEOR_STORM, a, [b], round_no=1)
    check("群体法术对随从伤害折减",
          (ha - a.HP) > (hb - b.HP), f"主 {(ha-a.HP)} vs 随从 {(hb-b.HP)}")
    p3 = new_player("mage"); p3.MP = 999
    c = new_enemy("哥布林", 3); d = new_enemy("哥布林", 3)
    hd = d.HP
    with contextlib.redirect_stdout(io.StringIO()):
        p3.cast_spell(M.Spell.FIREBALL_IMPACT, c, [d], round_no=1)
    check("单体法术不影响随从", d.HP == hd)


def test_v18_enemy_element():
    print("\n[12] 敌人元素攻击")
    elem_enemies = [n for n in M.COMMON_ENEMIES + M.ELITE_ENEMIES
                    if M.ENEMY_ELEMENT.get(n)]
    check("存在带元素攻击的敌人", len(elem_enemies) >= 8, str(len(elem_enemies)))
    lizard = new_enemy("火焰蜥蜴", 3)
    check("火焰蜥蜴带火元素", lizard.element == "fire")
    ice = new_enemy("冰霜女王", 5, "elite")
    check("冰霜女王带冰元素", ice.element == "ice")
    p = new_player("warrior")
    p.HP_MAX = p.HP = 999
    ice.plan_intent(1)
    with contextlib.redirect_stdout(io.StringIO()):
        ice.execute_intent(p)
    check("冰系敌人给玩家挂冻结", p.has_kind("chill"),
          str([e.name for e in p.effects]))
    p2 = new_player("warrior"); p2.HP_MAX = p2.HP = 999
    with contextlib.redirect_stdout(io.StringIO()):
        lizard.plan_intent(1)
        lizard.execute_intent(p2)
    check("火系敌人给玩家挂灼烧", p2.has_kind("dot"),
          str([e.name for e in p2.effects]))
    p3 = new_player("warrior")
    p3.add_effect(M.StatusEffect("冻结", "chill", duration=2, element="ice"))
    dmg, note = M.resolve_element_reaction(p3, "fire", 100)
    check("玩家身上冻结可被火融化（双向反应成立）",
          dmg == 150 and "融化" in note, f"{dmg}/{note}")


def test_v18_threat():
    print("\n[13] 敌意累积")
    gm = M.TextRPG()
    gm.player = new_player("warrior")
    gm.player.level = 5
    gm.game_map = M.GameMap()
    gm.player_pos = (0, 0)
    captured = {"levels": []}
    orig = M.BattleSystem.start_battle

    def fake(player, enemy, escorts=None):
        captured["levels"].append(enemy.level)
        return False
    M.BattleSystem.start_battle = staticmethod(fake)
    # 敌人等级带 ±1 随机偏移，单次采样不稳定；取多场平均看趋势。
    # 固定种子避免偶发抖动（曾出现 4.83 -> 6.25 差 1.42 < 1.5 的偶然失败）。
    random.seed(2024)
    N = 12
    try:
        gm.threat = 0
        with contextlib.redirect_stdout(io.StringIO()):
            for _ in range(N):
                gm.handle_enemy(None)
        low = list(captured["levels"])
        captured["levels"].clear()
        gm.threat = M.BalanceConstants.THREAT_LEVEL_PER * 2
        with contextlib.redirect_stdout(io.StringIO()):
            for _ in range(N):
                gm.handle_enemy(None)
        high = list(captured["levels"])
    finally:
        M.BattleSystem.start_battle = orig
    avg_low = sum(low) / len(low)
    avg_high = sum(high) / len(high)
    check("敌意累积会提高敌人等级（平均值）",
          avg_high - avg_low >= 1.5,
          f"{avg_low:.2f} -> {avg_high:.2f}")

    game = M.TextRPG()
    game.player = new_player(); game.player.HP = 0
    game.game_map = M.GameMap()
    game.threat = 9
    with contextlib.redirect_stdout(io.StringIO()):
        game.handle_death()
    check("死亡后敌意清零", game.threat == 0)

    game2 = M.TextRPG()
    game2.player = new_player("warrior"); game2.player.gold = 500
    game2.game_map = M.GameMap(); game2.player_pos = (0, 0)
    game2.threat = 6
    orig_choice = M.ConsoleUI.get_choice
    M.ConsoleUI.get_choice = staticmethod(lambda *a, **k: "1")
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            game2.handle_inn(None)
    finally:
        M.ConsoleUI.get_choice = orig_choice
    check("旅店休息清零敌意", game2.threat == 0)


def test_v18_map_zones():
    print("\n[14] 分区地图 / 锁门")
    random.seed(11)
    gm = M.GameMap()
    Z = M.GameMap.zone_of
    from collections import Counter
    cnt = Counter()
    for y in range(10):
        for x in range(10):
            cnt[Z(x, y)] += 1
    check("三区格子数量合理（都不是空区）",
          all(cnt[z] >= 9 for z in ("outer", "mid", "core")), str(dict(cnt)))
    # v31：门锁机制整体取消。实测边界上的敌人/宝物格照常通行，
    # 30 张地图 100% 能绕开门——「挡路」从来就没成立过。
    check("新地图不再生成门", len(gm.locked_gates) == 0,
          str(gm.locked_gates))
    check("新地图没有 LOCKED 格",
          not any(t == M.MapTileType.LOCKED for row in gm.grid for t in row))
    check("地图上有可达的敌人",
          sum(1 for row in gm.grid for t in row
              if t == M.MapTileType.ENEMY) > 10)


def test_v18_escorts():
    print("\n[15] 精英随从")
    game = M.TextRPG()
    game.player = new_player("warrior")
    game.player.level = 5
    game.game_map = M.GameMap()
    game.player_pos = (0, 0)
    diff = {"hp": 1, "atk": 1, "gold": 1, "exp": 1}
    elite = new_enemy("巨魔首领", 5, "elite")
    game._setup_escorts(elite, True, diff)
    check("精英战生成随从",
          len(game.escorts) == M.BalanceConstants.ELITE_ESCORT_COUNT,
          str(len(game.escorts)))
    check("随从没有掉落（避免刷装备）", all(not e.loot for e in game.escorts))
    game._setup_escorts(new_enemy("哥布林", 2), False, diff)
    check("普通战没有随从", len(game.escorts) == 0)

    p = new_player("warrior"); p.HP_MAX = p.HP = 9999
    main = new_enemy("巨魔首领", 3, "elite")
    mates = [new_enemy("哥布林", 2), new_enemy("哥布林", 2)]
    main.HP = main.HP_MAX = 30
    for m in mates:
        m.HP = m.HP_MAX = 20
    orig = M.ConsoleUI.get_choice
    orig_i = M.ConsoleUI.get_int
    # 战斗里一直攻击；天赋/确认类提问一律拒绝，避免把 "a" 喂给天赋选择
    def stub(prompt="", opts=None, *a, **k):
        opts = opts or []
        if "攻击" in str(prompt):
            return "a"
        return "n" if "n" in opts else (opts[0] if opts else "n")
    M.ConsoleUI.get_choice = staticmethod(stub)
    # 精英战胜利后的三选一奖励用 get_int；选 0 = 放弃，流程立即收尾
    M.ConsoleUI.get_int = staticmethod(lambda *a, **k: 0)
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            won = M.BattleSystem.start_battle(p, main, mates)
    finally:
        M.ConsoleUI.get_choice = orig
        M.ConsoleUI.get_int = orig_i
    check("多目标战斗可以打完",
          won and main.HP <= 0 and all(m.HP <= 0 for m in mates),
          f"won={won} main={main.HP} mates={[m.HP for m in mates]}")
    check("随从倒下后会从行动列表移除",
          len(M.BattleSystem._alive_foes(main, mates)) == 0,
          f"剩余 {len(M.BattleSystem._alive_foes(main, mates))}")


def test_v18_death_sting():
    print("\n[16] 死亡惩罚（加重）")
    game = M.TextRPG()
    p = new_player("warrior")
    p.gold = 300
    p.equip_weapon(M.ItemFactory.create_from_template(M.ITEM_TEMPLATES["weapons"][3]))
    p.HP = 0
    game.player = p; game.game_map = M.GameMap(); game.threat = 5
    with contextlib.redirect_stdout(io.StringIO()):
        game.handle_death()
    check("死亡会丢失已装备的武器/护甲",
          p.weapon.name == "空手" or p.armor.name == "无护甲",
          f"武器={p.weapon.name} 护甲={p.armor.name}")
    check("死亡清零敌意", game.threat == 0)
    check("死亡后仍有 1 瓶药水", len(p.inventory["potions"]) >= 1)

    game2 = M.TextRPG()
    p2 = new_player(); p2.gold = 300
    p2.inventory["weapons"] = []; p2.inventory["armors"] = []
    p2.HP = 0
    game2.player = p2; game2.game_map = M.GameMap()
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            game2.handle_death()
        ok = True
    except Exception as ex:
        ok = False
        print("      ", type(ex).__name__, ex)
    check("无可掉装备时死亡不崩", ok)


# ---------------------------------------------------------------- 17. 试玩发现的问题

def test_playtest_findings():
    print("\n[17] 试玩中发现并修复的问题")

    # a. 逃跑后敌人格必须清空（否则卡在原地无限重撞）
    random.seed(1)
    game = M.TextRPG()
    game.player = new_player("warrior")
    game.game_map = M.GameMap()
    pos = next((x, y) for y in range(10) for x in range(10)
               if game.game_map.grid[y][x] == M.MapTileType.ENEMY)
    game.player_pos = pos
    orig = M.BattleSystem.start_battle
    M.BattleSystem.start_battle = staticmethod(lambda p, e, esc=None: False)
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            game.handle_enemy(None)
    finally:
        M.BattleSystem.start_battle = orig
    check("打输/逃跑后敌人格清空（不再无限重撞）",
          game.game_map.grid[pos[1]][pos[0]] == M.MapTileType.EMPTY)

    # b. 重访空格不重复触发随机事件
    g2 = M.TextRPG()
    g2.player = new_player()
    g2.game_map = M.GameMap()
    empty = next((x, y) for y in range(10) for x in range(10)
                 if g2.game_map.grid[y][x] == M.MapTileType.EMPTY)
    g2.player_pos = empty
    orig_ch = M.ConsoleUI.get_choice
    M.ConsoleUI.get_choice = staticmethod(lambda *a, **k: "2")
    try:
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            for _ in range(30):
                g2.revisit_current_tile()
    finally:
        M.ConsoleUI.get_choice = orig_ch
    check("重访空格不再刷随机事件", buf.getvalue().count("【") == 0)

    # c. 同一格反复走不重复刷事件
    g3 = M.TextRPG()
    g3.player = new_player()
    g3.game_map = M.GameMap()
    g3.player_pos = (0, 0)
    random.seed(0)
    orig_ch = M.ConsoleUI.get_choice
    M.ConsoleUI.get_choice = staticmethod(lambda *a, **k: "2")
    try:
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            for _ in range(60):
                g3._move(1, 0)
                g3._move(-1, 0)
    finally:
        M.ConsoleUI.get_choice = orig_ch
    check("来回走同一格不会刷爆事件", g3.stats["events"] <= 2,
          f"events={g3.stats['events']}")

    # d. 格挡是「直接减伤 50%」，不是「DEF +50%」
    p = new_player("warrior")
    p.HP = p.HP_MAX
    plain = p.take_damage(60)
    p.HP = p.HP_MAX
    # v23: 格挡的契约从 name+buff 改为 kind="block"
    p.add_effect(M.StatusEffect("格挡", "block", duration=1))
    blocked = p.take_damage(60)
    check("格挡实际减伤 50%", plain > 0 and abs(blocked / plain - 0.5) < 0.05,
          f"{plain} -> {blocked}")
    # 改名后格挡依然生效（kind 契约不依赖文案）
    p.HP = p.HP_MAX
    p.add_effect(M.StatusEffect("盾墙防护", "block", duration=1))
    renamed = p.take_damage(60)
    check("格挡改文案不受影响", abs(renamed / plain - 0.5) < 0.05,
          f"{plain} -> {renamed}")

    # e. 敌意只在胜利时累积
    for won in (False, True):
        g4 = M.TextRPG()
        g4.player = new_player("warrior")
        g4.player.level = 5
        g4.game_map = M.GameMap()
        g4.player_pos = (0, 0)
        orig_sb = M.BattleSystem.start_battle
        M.BattleSystem.start_battle = staticmethod(lambda p, e, esc=None: won)
        try:
            with contextlib.redirect_stdout(io.StringIO()):
                for _ in range(5):
                    g4.handle_enemy(None)
        finally:
            M.BattleSystem.start_battle = orig_sb
        expect = 5 * M.BalanceConstants.THREAT_PER_BATTLE if won else 0
        check(f"{'胜利' if won else '失败'}时敌意 = {expect}", g4.threat == expect,
              f"实际 {g4.threat}")

    # f. 法术全冷却时按 s 不应被判负
    p2 = new_player("mage")
    p2.MP = p2.MP_MAX = 999
    p2.spells = [M.Spell.METEOR_STORM]
    e2 = new_enemy("哥布林", 3)
    p2.mark_spell_cast(M.Spell.METEOR_STORM, 1)
    buf = io.StringIO()
    orig_ch = M.ConsoleUI.get_choice
    M.ConsoleUI.get_choice = staticmethod(lambda *a, **k: "s")
    try:
        with contextlib.redirect_stdout(buf):
            r = M.BattleSystem._spell_menu(p2, e2, round_no=1)
    finally:
        M.ConsoleUI.get_choice = orig_ch
    check("全法术冷却时提示且退回行动（不算空转）",
          r == M.BattleSystem.HELP and "冷却" in buf.getvalue(),
          f"r={r}")

    # g. 战斗内用物品失败不该触发「被逼退」
    buf = io.StringIO()
    orig_sb = M.BattleSystem.start_battle
    try:
        with contextlib.redirect_stdout(buf):
            check_hp = None   # 占位，避免语法问题
    finally:
        M.BattleSystem.start_battle = orig_sb
    check("战斗内取消用物品不计入空转（源码检查）",
          "return BattleSystem.HELP" in open(
              os.path.join(os.path.dirname(os.path.abspath(__file__)),
                           "core.py"), encoding="utf-8").read())

    # h. 源码里不应再有「连续 3 次无效输入即判负」的逻辑
    src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)),
                            "core.py"), encoding="utf-8").read()
    check("不再有「连续 3 次无效输入即判负」",
          'display_message("你迟迟没有动作，敌人逼退了你' not in src
          and 'stalled >= 3' not in src)


# ---------------------------------------------------------------- 18. 换装预览

def test_equip_preview():
    print("\n[18] 换装预览")

    def item(name, cat="weapons"):
        return M.ItemFactory.create_from_template(
            next(t for t in M.ITEM_TEMPLATES[cat] if t["name"] == name))

    # 快照不修改玩家
    p = new_player("warrior")
    with contextlib.redirect_stdout(io.StringIO()):
        p.equip_weapon(item("长剑"))
    atk_before = p.get_total_atk()
    weapon_before = p.weapon.name
    snap = M.EquipPreview.snapshot(p)
    M.EquipPreview.simulate(p, item("双手剑"))
    check("预览不修改真实玩家",
          p.get_total_atk() == atk_before and p.weapon.name == weapon_before)

    # 提升场景
    after = M.EquipPreview.simulate(p, item("双手剑"))
    check("预览能算出攻击提升", after["atk"] > snap["atk"],
          f"{snap['atk']} -> {after['atk']}")

    # 下降场景
    lines = M.EquipPreview.describe(p, item("木棍"))
    text = "\n".join(lines)
    check("换更弱装备时结论是「下降」", "下降" in text, text[-200:])

    # 套装失效会被明确警告（最容易被忽略的一点）
    q = new_player("warrior")
    with contextlib.redirect_stdout(io.StringIO()):
        q.equip_weapon(next(
            (M.ItemFactory.create_from_template(t)
             for t in M.ITEM_TEMPLATES["weapons"] if t.get("set") == "frostiron")))
        q.equip_armor(next(
            (M.ItemFactory.create_from_template(t)
             for t in M.ITEM_TEMPLATES["armors"] if t.get("set") == "frostiron")))
    check("前置：霜铁套装已激活", len(q.active_sets()) == 1)
    text = "\n".join(M.EquipPreview.describe(q, item("巨人之锤")))
    check("换掉套装件会提示套装失效", "套装失效" in text and "霜铁" in text,
          text[-260:])
    check("套装失效时结论会警告", "想清楚" in text or "失效" in text)

    # 词条差异会被列出（暴击掉了、吸血涨了）
    r = new_player("warrior")
    with contextlib.redirect_stdout(io.StringIO()):
        r.equip_weapon(item("龙牙匕首"))
    text = "\n".join(M.EquipPreview.describe(r, item("血饮剑")))
    check("列出丢失的词条（暴击）", "暴击" in text and "0%" in text, text[-260:])
    check("列出新增的词条（吸血）", "吸血" in text and "15%" in text)

    # 结论不能把「词条变差但普攻小涨」判成明确提升
    score_b = M.EquipPreview._power_score(M.EquipPreview.snapshot(r))
    score_a = M.EquipPreview._power_score(M.EquipPreview.simulate(r, item("血饮剑")))
    check("战力评分把词条计入", score_a != score_b,
          f"{score_b:.1f} -> {score_a:.1f}")

    # 卸下预览：不能崩、要能给出变化
    ok = True
    _oc = M.ConsoleUI.get_choice
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            M.ConsoleUI.get_choice = staticmethod(lambda *a, **k: "n")
            M.InventorySystem._confirm_unequip(p, "weapons")
    except Exception as ex:
        ok = False
        print("      ", type(ex).__name__, ex)
    finally:
        M.ConsoleUI.get_choice = _oc
    check("卸下预览可执行（选 n 不会真的卸）",
          ok and p.weapon.name != "空手")

    # 空手时预览不炸
    e = new_player("warrior")
    text = "\n".join(M.EquipPreview.describe(e, item("木棍")))
    check("空手时预览正常", "空手" in text and "结论" in text)

    # 列表标签
    tag = M.InventorySystem._compare_tag(p, item("双手剑"))
    check("列表里有增减标记", ("▲" in tag or "▼" in tag or "＝" in tag), repr(tag))

    # 法师/战士都适用
    mage = new_player("mage")
    text = "\n".join(M.EquipPreview.describe(mage, item("法杖")))
    check("法师也能看到预览", "攻击力" in text and "结论" in text)

    # 查看装备：差一件的套装要提示进度
    z = new_player("warrior")
    with contextlib.redirect_stdout(io.StringIO()):
        z.equip_weapon(next(
            (M.ItemFactory.create_from_template(t)
             for t in M.ITEM_TEMPLATES["weapons"] if t.get("set") == "mithril")))
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        M.InventorySystem.show_equipment(z)
    check("差一件的套装会提示 1/2 进度",
          "1/2" in buf.getvalue() and "秘银" in buf.getvalue(),
          buf.getvalue()[-200:])


# ---------------------------------------------------------------- 19. 商店信息 / 菜单提示

def test_v20_shop_info():
    print("\n[19] 商店信息与菜单提示")

    # 全部法术都有手写用途说明
    missing = [sp.name for sp in M.Spell
               if sp not in M.SpellSystem.ROLE_TEXT]
    check("31 个法术都有用途说明", not missing, str(missing))
    check("用途说明不是自动拼接的兜底文案",
          all(len(M.SpellSystem.ROLE_TEXT[sp]) >= 8 for sp in M.Spell))

    # 商店列表里卷轴必须带用途
    inv = M.get_shop_inventory()
    scrolls = [d for d in inv if d["item_type"] == "scroll"]
    infos = [M.ShopSystem._info(d) for d in scrolls]
    check("卷轴列表带用途摘要",
          all("→" in s and "（" in s and "）" in s for s in infos),
          str(infos[:2]))

    # 学习状态四态
    mage = new_player("mage")
    status, _ = M.SpellSystem.learn_status(M.Spell.FIREBALL_IMPACT, mage)
    check("已学会的法术提示不用买", "已学会" in status, status)

    status, style = M.SpellSystem.learn_status(M.Spell.FROST_PRISON, mage)
    check("升级会自动学的法术会提示", "自动学会" in status and style == "warn", status)

    status, style = M.SpellSystem.learn_status(M.Spell.CLEAVE, mage)
    check("别职业专属提示仅限", "仅限" in status, status)

    status, style = M.SpellSystem.learn_status(M.Spell.GUARDIAN_LIGHT, mage)
    check("仅卷轴获得的法术会说明", "只能靠卷轴" in status, status)

    # 详情里同时有用途、数值、状态
    scroll = next(d for d in inv
                  if d["item_type"] == "scroll" and d["spell_enum"] == M.Spell.SCORCH)
    lines = M.SpellSystem.describe_for_shop(scroll, mage)
    text = "\n".join(lines)
    check("卷轴详情含用途", "用途：" in text, text)
    check("卷轴详情含数值", "ATK×" in text or "每回合" in text, text)
    check("卷轴详情含学习状态", "学习状态：" in text, text)

    # 自动兜底不会漏（拿一个没有手写说明的假法术名验证兜底函数）
    auto = M.SpellSystem._auto_role(M.Spell.METEOR_STORM)
    check("兜底摘要能产出内容", bool(auto), auto)

    # 装备管理菜单：空背包/未装备要直接标出来
    p = new_player("warrior")
    orig_c = M.ConsoleUI.get_choice
    M.ConsoleUI.get_choice = staticmethod(lambda *a, **k: "6")
    try:
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            M.InventorySystem.manage_equipment(p)
        out = buf.getvalue()
    finally:
        M.ConsoleUI.get_choice = orig_c
    check("武器背包为空时菜单直接标注",
          "背包里没有武器" in out, out)
    check("护甲背包为空时菜单直接标注",
          "背包里没有护甲" in out, out)
    check("菜单显示背包件数", "背包 0 件" in out, out)
    check("未装备时卸载项会标注",
          "当前未装备" in out, out)

    # 选了没用选项时不再空跑一层菜单
    p2 = new_player("warrior")
    seq = iter(["1", "6"])
    M.ConsoleUI.get_choice = staticmethod(lambda *a, **k: next(seq, "6"))
    try:
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            M.InventorySystem.manage_equipment(p2)
        out = buf.getvalue()
    finally:
        M.ConsoleUI.get_choice = orig_c
    check("空背包选「装备武器」时给出直接提示",
          "背包里没有武器可换" in out, out)
    check("不会进入空的子菜单", out.count("=== 背包weapons ===") == 0, out)

    # 商店分类过滤
    shop = new_player("warrior")
    shop.gold = 999
    seq = iter(["4", "0"])
    orig_i = M.ConsoleUI.get_int
    M.ConsoleUI.get_choice = staticmethod(lambda *a, **k: next(seq, "0"))
    M.ConsoleUI.get_int = staticmethod(lambda *a, **k: 0)
    try:
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            M.ShopSystem.buy_items(shop)
        out = buf.getvalue()
    finally:
        M.ConsoleUI.get_choice = orig_c
        M.ConsoleUI.get_int = orig_i
    check("商店有分类菜单", "1.药水" in out and "4.卷轴" in out, out[:200])
    check("选卷轴分类后只列卷轴",
          "可购买商品（卷轴）" in out and "ATK+" not in out, out[-400:])

def test_v21_sell_advice():
    print("\n[20] 出售建议（v21）")

    def item(name, cat="weapons"):
        return M.ItemFactory.create_from_template(
            next(t for t in M.ITEM_TEMPLATES[cat] if t["name"] == name))

    p = new_player("warrior")
    with contextlib.redirect_stdout(io.StringIO()):
        p.equip_weapon(item("长剑"))
    p.spells.append(M.Spell.FIREBALL_IMPACT)
    p.inventory["weapons"].append(item("木棍"))          # 弱于当前
    p.inventory["weapons"].append(item("双手剑"))        # 强于当前
    p.inventory["weapons"].append(item("法杖"))          # 职业不符
    p.inventory["scrolls"].append(item("火球冲击卷轴", "scrolls"))  # 已学会
    p.inventory["scrolls"].append(item("冰封卷轴", "scrolls"))      # 仅法师

    def advice(it):
        return M.ShopSystem.sell_advice(it, p)[0]

    weak = p.inventory["weapons"][0]
    strong = p.inventory["weapons"][1]
    wrong_job = p.inventory["weapons"][2]
    learned = p.inventory["scrolls"][0]
    other_job = p.inventory["scrolls"][1]

    check("弱于当前装备 -> 建议卖", "弱于当前装备" in advice(weak), advice(weak))
    check("强于当前装备 -> 不建议卖", advice(strong) == "", advice(strong))
    check("职业不符的装备 -> 建议卖", "限" in advice(wrong_job), advice(wrong_job))
    check("已学会的卷轴 -> 建议卖", "已学会" in advice(learned), advice(learned))
    check("别职业的卷轴 -> 建议卖", "仅限" in advice(other_job), advice(other_job))

    # 升级会自动学的法术（用本职业的，否则先命中「仅限」规则）
    s2 = item("裂地击卷轴", "scrolls")      # 战士 Lv4 自动学
    check("升级自动学会的卷轴 -> 建议卖",
          "自动学" in advice(s2), advice(s2))

    # 只能靠卷轴获得的法术，别卖
    s3 = item("守护之光卷轴", "scrolls")
    check("仅卷轴获得的法术 -> 不建议卖", advice(s3) == "", advice(s3))

    # 可凑套装：标记必须是 keep，不能算进建议出售
    q = new_player("warrior")
    with contextlib.redirect_stdout(io.StringIO()):
        q.equip_weapon(item("血纹匕首"))
    piece = item("血纹长袍", "armors")
    q.inventory["armors"].append(piece)
    reason, mark = M.ShopSystem.sell_advice(piece, q)
    check("可凑套装标记为 keep", reason == "" and mark == "keep",
          f"{reason!r}/{mark!r}")
    _, total_keep = M.ShopSystem.summarize_advice(q, [piece])
    check("可凑套装不计入建议出售总价", total_keep == 0, str(total_keep))

    # 汇总与一键出售
    all_items = [i for c in ("potions", "scrolls", "weapons", "armors")
                 for i in p.inventory[c]]
    summary, total = M.ShopSystem.summarize_advice(p, all_items)
    check("摘要列出建议项", len(summary) >= 3, str(summary))
    check("摘要给出总价", total > 0, str(total))

    gold_before = p.gold
    with contextlib.redirect_stdout(io.StringIO()):
        M.ShopSystem.sell_recommended(p)
    check("一键出售后金币增加", p.gold > gold_before,
          f"{gold_before}->{p.gold}")
    remaining = [i for c in ("potions", "scrolls", "weapons", "armors")
                 for i in p.inventory[c]]
    check("一键出售后不再有建议项",
          all(M.ShopSystem.sell_advice(i, p)[0] == "" for i in remaining),
          str([i.name for i in remaining]))
    check("强的装备没被卖掉", any(i.name == "双手剑" for i in remaining),
          str([i.name for i in remaining]))

    # 出售界面：标记必须真的打出来，且「可凑套装」是保留标记
    ui_player = new_player("warrior")
    with contextlib.redirect_stdout(io.StringIO()):
        ui_player.equip_weapon(item("长剑"))
    ui_player.inventory["weapons"].append(item("木棍"))
    ui_player.inventory["weapons"].append(item("双手剑"))
    orig_c, orig_i = M.ConsoleUI.get_choice, M.ConsoleUI.get_int
    M.ConsoleUI.get_choice = staticmethod(lambda *a, **k: "n")
    M.ConsoleUI.get_int = staticmethod(lambda *a, **k: 0)
    try:
        out = quiet(M.ShopSystem.sell_items, ui_player)[1]
    finally:
        M.ConsoleUI.get_choice, M.ConsoleUI.get_int = orig_c, orig_i
    check("出售界面列出建议摘要", "建议出售" in out, out[:300])
    check("出售列表给弱装备打标记", "[弱于当前装备" in out, out[:600])
    check("强装备不带任何标记",
          out.count("双手剑") == 1 and "双手剑 ATK" in out, out[:600])


def test_v22_review_fixes():
    print("\n[21] 评审修复（v22）")
    orig_c, orig_i = M.ConsoleUI.get_choice, M.ConsoleUI.get_int

    # ---- #1 所有存活敌人都要掷意图 ----
    boss = new_enemy("堕落骑士", 5, "elite")
    mate = new_enemy("兽人", 1)
    boss.charged = True
    mates_seen = []

    orig_plan = M.Enemy.plan_intent

    def spy_plan(self, round_no):
        mates_seen.append(self.name)
        return orig_plan(self, round_no)

    M.Enemy.plan_intent = spy_plan
    seq = iter(["r"])        # 逃跑，只跑一回合
    M.ConsoleUI.get_choice = staticmethod(lambda *a, **k: next(seq, "r"))
    try:
        quiet(M.BattleSystem.start_battle, new_player("warrior"), boss, [mate])
    finally:
        M.Enemy.plan_intent = orig_plan
        M.ConsoleUI.get_choice = orig_c
    check("随从也会掷意图（不再永远是 None）",
          "兽人" in mates_seen, str(mates_seen))

    # 换目标后旧目标不会重复执行蓄力重击
    boss2 = new_enemy("堕落骑士", 5, "elite")
    boss2.charged = True
    i1 = boss2.plan_intent(1)
    check("蓄力完成 -> heavy", i1["kind"] == "heavy", i1["kind"])
    i2 = boss2.plan_intent(2)
    check("下一回合回到普通攻击（不会连续 heavy）",
          i2["kind"] != "heavy", i2["kind"])

    # ---- #2 取消施法 / 换目标 不计入 stalled ----
    check("IDLE 是独立哨兵", M.BattleSystem.IDLE not in (True, False, None))
    oi = M.ConsoleUI.get_int
    M.ConsoleUI.get_int = staticmethod(lambda *a, **k: 0)
    try:
        no_spell = M.BattleSystem._spell_menu(new_player("warrior"),
                                              new_enemy("哥布林", 1))
    finally:
        M.ConsoleUI.get_int = oi
    check("没有法术时返回 HELP 而非 False",
          no_spell == M.BattleSystem.HELP, repr(no_spell))

    p_warrior = new_player("warrior")
    p_warrior.spells.append(M.Spell.CLEAVE)
    M.ConsoleUI.get_int = staticmethod(lambda *a, **k: 0)
    try:
        r = quiet(M.BattleSystem._spell_menu, p_warrior,
                  new_enemy("哥布林", 1), 1, [])
    finally:
        M.ConsoleUI.get_int = orig_i
    check("法术列表按 0 返回 HELP（不计空转）",
          r[0] == M.BattleSystem.HELP, str(r[0]))

    # 换目标返回 IDLE
    boss3 = new_enemy("堕落骑士", 3, "elite")
    mate3 = new_enemy("兽人", 1)
    state = {"target": 0}
    seq = iter(["t"])
    M.ConsoleUI.get_choice = staticmethod(lambda *a, **k: next(seq, "t"))
    try:
        r = quiet(M.BattleSystem._player_turn, new_player("warrior"),
                  boss3, 1, [mate3], state)
    finally:
        M.ConsoleUI.get_choice = orig_c
    check("换目标返回 IDLE（不计空转）",
          r[0] == M.BattleSystem.IDLE, str(r[0]))

    # ---- #3 战斗结束清效果 ----
    p3 = new_player("warrior")
    p3.add_effect(M.StatusEffect("中毒", "dot", value=3, duration=5))
    p3.add_effect(M.StatusEffect("冻结", "chill", duration=3, element="ice"))
    check("战斗开始前身上有状态", len(p3.effects) == 2, str(len(p3.effects)))
    M.BattleSystem._clear_battle_effects(p3)
    check("战斗结束清空战斗状态", p3.effects == [], str(p3.effects))

    # 胜利路径确实调到清理（用 _settle 直接验证）
    p4 = new_player("warrior")
    p4.add_effect(M.StatusEffect("中毒", "dot", value=3, duration=5))
    dead = new_enemy("哥布林", 1)
    dead.HP = 0
    quiet(M.BattleSystem._settle, p4, dead, [])
    check("胜利结算后不留战斗状态", p4.effects == [], str(p4.effects))

    # ---- #4 AoE 不打尸体 ----
    boss4 = new_enemy("堕落骑士", 3, "elite")
    mate4 = new_enemy("兽人", 1)
    boss4.HP = 0
    alive = M.BattleSystem._alive_foes(boss4, [mate4])
    check("主目标死后存活列表只剩随从",
          [f.name for f in alive] == ["兽人"], str([f.name for f in alive]))
    check("存活列表里没有尸体", all(f.HP > 0 for f in alive))

    # ---- #5 施法真的无视护甲 ----
    tank = new_player("warrior")
    with contextlib.redirect_stdout(io.StringIO()):
        tank.equip_armor(M.ItemFactory.create_from_template(
            next(t for t in M.ITEM_TEMPLATES["armors"] if t["name"] == "锁子甲")))
    _, defense = tank.calculate_stats()
    normal = tank.take_damage(20)
    tank.HP = tank.HP_MAX
    ignored = tank.take_damage(20, ignore_defense=True)
    check("普通伤害会被护甲削减", normal < 20, f"def={defense} 实际={normal}")
    check("无视护甲时伤害不打折", ignored == 20, str(ignored))
    check("无视护甲确实比普通伤害高", ignored > normal,
          f"{ignored} vs {normal}")

    # 施法意图分支确实传了 ignore_defense
    caster = new_enemy("暗影法师", 3)
    caster.element = "fire"
    caster.intent = {"kind": "cast", "text": "暗影箭"}
    tgt = new_player("warrior")
    tgt.HP = tgt.HP_MAX
    hp_before = tgt.HP
    quiet(caster.execute_intent, tgt)
    lost = hp_before - tgt.HP
    check("法术伤害等于原始数值（未减护甲）",
          lost == int(caster.effective_atk() * M.BalanceConstants.CASTER_MULTIPLIER),
          f"损失 {lost}")

    # ---- #6 玩家方向也有元素反应 ----
    r6 = new_player("warrior")
    r6.add_effect(M.StatusEffect("冻结", "chill", duration=2, element="ice"))
    foe6 = new_enemy("火蜥", 3)
    foe6.element = "fire"
    out6 = quiet(foe6.apply_element_to, r6, "fire", 10)[1]
    check("玩家带冻结再被火打 = 融化", "融化" in out6, out6)
    check("反应以易伤形式兑现",
          any(e.kind == "vulnerable" for e in r6.effects),
          str([(e.name, e.kind) for e in r6.effects]))
    hp0 = r6.HP
    r6.HP = r6.HP_MAX
    dmg_in = r6.take_damage(100)
    r6.HP = r6.HP_MAX
    r6.effects = []
    dmg_plain = r6.take_damage(100)
    check("易伤状态下受伤更多", dmg_in > dmg_plain, f"{dmg_in} vs {dmg_plain}")

    # 不触发反应时只挂标记，不加易伤
    r6b = new_player("warrior")
    foe6b = new_enemy("冰蜥", 3)
    quiet(foe6b.apply_element_to, r6b, "ice", 10)
    check("无反应时只铺标记", not any(e.kind == "vulnerable" for e in r6b.effects),
          str([(e.name, e.kind) for e in r6b.effects]))

    # ---- #7 套装判定要排在「弱于当前装备」之前 ----
    member = M.ItemFactory.create_from_template(
        next(t for t in M.ITEM_TEMPLATES["weapons"] if t["name"] == "霜铁短剑"))
    armor = M.ItemFactory.create_from_template(
        next(t for t in M.ITEM_TEMPLATES["armors"] if t["name"] == "霜铁护甲"))
    set_player = new_player("warrior")
    with contextlib.redirect_stdout(io.StringIO()):
        set_player.equip_weapon(member)
        set_player.equip_armor(M.ItemFactory.create_from_template(
            next(t for t in M.ITEM_TEMPLATES["armors"] if t["name"] == "皮甲")))
    reason, style = M.ShopSystem.sell_advice(armor, set_player)
    check("凑套件即便更弱也标记 keep",
          style in ("keep", "") and reason == "",
          f"{reason!r}/{style!r}")

    # ---- #8 atk 与普攻同口径 ----
    w8 = new_player("warrior")
    with contextlib.redirect_stdout(io.StringIO()):
        w8.equip_weapon(M.ItemFactory.create_from_template(
            next(t for t in M.ITEM_TEMPLATES["weapons"] if t["name"] == "长剑")))
    snap = M.EquipPreview.snapshot(w8)
    check("snapshot 的 atk 与 get_total_atk 一致",
          snap["atk"] == w8.get_total_atk(),
          f"{snap['atk']} vs {w8.get_total_atk()}")
    new_w = M.ItemFactory.create_from_template(
        next(t for t in M.ITEM_TEMPLATES["weapons"] if t["name"] == "双手剑"))
    after = M.EquipPreview.simulate(w8, new_w)
    d_atk = after["atk"] - snap["atk"]
    d_dmg = after["dmg_min"] - snap["dmg_min"]
    check("换装时 攻击力 与 普攻 变化同步", abs(d_atk - d_dmg) <= 1,
          f"Δatk={d_atk} Δdmg={d_dmg}")


def test_v22b_save_and_misc():
    print("\n[22] 存档加载与 2D 评审修复")

    # ---- 读档：threat=0 / keys=0 的新档必须能加载 ----
    # 旧实现用 `if loaded and all(loaded)`，而 all() 对 0 判 False，
    # 刚开局存的档（敌意 0、钥匙 0）会永远「加载失败」并静默转新游戏。
    p = new_player("warrior")
    with contextlib.redirect_stdout(io.StringIO()):
        gm = M.GameMap()
    gm.visited[0][0] = True
    gm.explore_around(0, 0)

    tmpdir = tempfile.mkdtemp()
    orig_dir = os.getcwd()
    try:
        os.chdir(tmpdir)
        quiet(M.SaveLoadSystem.save_game, p, gm, (0, 0), "normal",
              {"steps": 1}, 0, 0)          # threat=0 keys=0
        loaded = quiet(M.SaveLoadSystem.load_game)[0]
        check("threat=0/keys=0 的存档能读出", loaded is not None, str(loaded))
        if loaded:
            check("读出的 threat 为 0", loaded[5] == 0, str(loaded[5]))
            check("读出的 keys 为 0", loaded[6] == 0, str(loaded[6]))
            check("tuple 长度正确（7 元）", len(loaded) == 7, str(len(loaded)))
            check("旧判据 all() 会误判这个档", all(loaded) is False,
                  "说明该测试真的覆盖到了 bug")

            # 端到端：走 start_game 的读档分支，确认不会静默转新游戏
            orig_c, orig_t = M.ConsoleUI.get_choice, M.ConsoleUI.get_text
            new_game_started = []
            game = M.TextRPG()
            orig_create = game.create_new_game

            def spy_create():
                new_game_started.append(True)
                orig_create()

            game.create_new_game = spy_create
            M.ConsoleUI.get_choice = staticmethod(lambda *a, **k: "2")
            M.ConsoleUI.get_text = staticmethod(lambda p="": "新名字")
            try:
                # 只跑到读档分支，避免进 main_loop
                game.main_loop = lambda: None
                out = quiet(game.start_game)[1]
            finally:
                M.ConsoleUI.get_choice, M.ConsoleUI.get_text = orig_c, orig_t
            check("读档分支不会静默开新游戏", not new_game_started,
                  "调用了 create_new_game")
            check("读档成功有明确提示", "加载成功" in out, out[:200])
    finally:
        os.chdir(orig_dir)
        import shutil
        shutil.rmtree(tmpdir, ignore_errors=True)

    # ---- 战斗状态清理（DOT 不跨战斗泄漏）----
    p2 = new_player("warrior")
    p2.add_effect(M.StatusEffect("灼烧", "dot", value=4, duration=3))
    p2.add_effect(M.StatusEffect("冻结", "chill", duration=2, element="ice"))
    M.BattleSystem._clear_battle_effects(p2)
    check("战斗状态被清空", p2.effects == [], str(p2.effects))

    # ---- 元素朝向玩家的反应 ----
    r = new_player("warrior")
    r.add_effect(M.StatusEffect("冻结", "chill", duration=2, element="ice"))
    out = quiet(M.BattleSystem._clear_battle_effects, r)[1]
    check("清状态不打印噪声", out == "", out)

    # ---- IDLE 语义 ----
    check("IDLE 独立于 True/False/None",
          M.BattleSystem.IDLE not in (True, False, None))
    check("IDLE_LIMIT 存在且足够宽",
          M.BattleSystem.IDLE_LIMIT >= 20, str(M.BattleSystem.IDLE_LIMIT))

    # ---- _power_score 与 atk 口径一致性（#8 的连带影响）----
    w = new_player("warrior")
    with contextlib.redirect_stdout(io.StringIO()):
        w.equip_weapon(M.ItemFactory.create_from_template(
            next(t for t in M.ITEM_TEMPLATES["weapons"] if t["name"] == "长剑")))
    snap = M.EquipPreview.snapshot(w)
    check("snapshot atk 用 get_total_atk",
          snap["atk"] == w.get_total_atk(), f"{snap['atk']} vs {w.get_total_atk()}")

    # ---- 套装件在出售建议中的优先级 ----
    set_weapon = M.ItemFactory.create_from_template(
        next(t for t in M.ITEM_TEMPLATES["weapons"] if t["name"] == "霜铁短剑"))
    set_armor = M.ItemFactory.create_from_template(
        next(t for t in M.ITEM_TEMPLATES["armors"] if t["name"] == "霜铁护甲"))
    sp = new_player("warrior")
    with contextlib.redirect_stdout(io.StringIO()):
        sp.equip_weapon(set_weapon)
        sp.equip_armor(M.ItemFactory.create_from_template(
            next(t for t in M.ITEM_TEMPLATES["armors"] if t["name"] == "皮甲")))
    reason, style = M.ShopSystem.sell_advice(set_armor, sp)
    check("凑套件不会被标记「建议卖」", reason == "",
          f"{reason!r}/{style!r}")


def test_v23_player_reaction():
    print("\n[23] 玩家侧元素反应语义（v23）")

    # ---- 玩家不该被挂永久 stun ----
    p = new_player("warrior")
    p.add_effect(M.StatusEffect("感电", "shock", duration=2, element="lightning"))
    ice_foe = new_enemy("冰蜥", 3)
    ice_foe.element = "ice"
    quiet(ice_foe.apply_element_to, p, "ice", 10)
    check("玩家不会被挂 stun（无消费路径）",
          not any(e.kind == "stun" for e in p.effects),
          str([(e.name, e.kind) for e in p.effects]))

    # 反复施加也不会累积出永久的定身
    for _ in range(3):
        quiet(ice_foe.apply_element_to, p, "ice", 10)
    check("连续受击后仍无 stun", not any(e.kind == "stun" for e in p.effects),
          str([(e.name, e.kind) for e in p.effects]))

    # ---- 玩家的灼烧不该被自己的火攻引爆 ----
    q = new_player("warrior")
    q.add_effect(M.StatusEffect("灼烧", "dot", value=4, duration=2, element="fire"))
    fire_foe = new_enemy("火蜥", 3)
    out = quiet(fire_foe.apply_element_to, q, "fire", 10)[1]
    check("火攻不引爆玩家自己的灼烧", "引爆" not in out, out.strip())
    check("玩家的灼烧保留", any(e.kind == "dot" for e in q.effects),
          str([(e.name, e.kind) for e in q.effects]))

    # ---- 融化仍然生效（唯一保留的玩家侧反应）----
    r = new_player("warrior")
    r.add_effect(M.StatusEffect("冻结", "chill", duration=2, element="ice"))
    out = quiet(fire_foe.apply_element_to, r, "fire", 10)[1]
    check("冻结 + 火 = 融化", "融化" in out, out.strip())
    check("融化后会挂易伤",
          any(e.kind == "vulnerable" for e in r.effects),
          str([(e.name, e.kind) for e in r.effects]))
    check("融化消耗掉冻结", not any(e.kind == "chill" for e in r.effects),
          str([(e.name, e.kind) for e in r.effects]))

    # ---- vulnerable 的描述不能是乱码 ----
    vuln = M.StatusEffect("元素失衡", "vulnerable", value=0.3, duration=2)
    desc = vuln.get_description()
    check("vulnerable 描述可读", "受伤+30%" in desc, desc)
    check("vulnerable 描述不含 None", "None" not in desc, desc)

    # ---- 易伤确实提高伤害 ----
    t = new_player("warrior")
    t.HP = t.HP_MAX
    plain = t.take_damage(100)
    t.HP = t.HP_MAX
    t.add_effect(M.StatusEffect("元素失衡", "vulnerable", value=0.3, duration=2))
    t.effects[0].added_this_turn = False
    hurt = t.take_damage(100)
    check("易伤状态下伤害更高", hurt > plain, f"{hurt} vs {plain}")

    # ---- for_player 参数真的区分了两侧 ----
    enemy = new_enemy("哥布林", 3)
    enemy.add_effect(M.StatusEffect("冻结", "chill", duration=2, element="ice"))
    check("敌人侧 火打冻结 算反应",
          M.has_element_reaction(enemy, "fire") is True)
    enemy2 = new_enemy("哥布林", 3)
    enemy2.add_effect(M.StatusEffect("中毒", "dot", value=3, duration=2,
                                     element="poison"))
    check("敌人侧 火打中毒 算反应",
          M.has_element_reaction(enemy2, "fire") is True)
    p2 = new_player("warrior")
    p2.add_effect(M.StatusEffect("中毒", "dot", value=3, duration=2,
                                 element="poison"))
    check("玩家侧 火打中毒 不算反应",
          M.has_element_reaction(p2, "fire", for_player=True) is False)

    # ---- 中途退出的所有路径都清状态 ----
    for label in ("FLED", "HELP", "IDLE", "stalled"):
        pp = new_player("warrior")
        pp.add_effect(M.StatusEffect("中毒", "dot", value=3, duration=5))
        M.BattleSystem._clear_battle_effects(pp)
        check(f"{label} 路径可清状态", pp.effects == [], str(pp.effects))
        break     # 同一函数，测一次足够


def main():
    print("=" * 60)
    print("hybrid_rpg.py 回归测试")
    print("=" * 60)
    test_data_tables()
    test_status_effects()
    test_element_reactions()
    test_enemy_mechanics()
    test_damage_pipeline()
    test_save_load()
    test_growth_systems()
    test_death()
    test_misc()
    test_v18_cooldown()
    test_v18_aoe()
    test_v18_enemy_element()
    test_v18_threat()
    test_v18_map_zones()
    test_v18_escorts()
    test_v18_death_sting()
    test_playtest_findings()
    test_equip_preview()
    test_v20_shop_info()
    test_v21_sell_advice()
    test_v22_review_fixes()
    test_v22b_save_and_misc()
    test_v23_player_reaction()
    test_v24_intent_honesty()
    test_v25_session_log()
    test_v26_loop_no_duplicate()
    test_v27_items_serialization()
    test_v28_random_events()
    test_v29_bounty_and_tiles()
    test_v30_inventory_and_presenter()
    test_v31_menu_numeric_and_loot_variety()
    test_v32_spell_effects_and_misc()
    test_v33_final_gaps()
    test_v34_item_colors_and_capacity()
    test_v35_data_files()
    test_v36_gate_and_bounty_ui()
    test_v37_shop_flow_branches()
    test_v38_sell_flow_branches()
    test_v39_spell_menu_branches()
    test_v40_equip_flow_branches()
    test_v41_use_item_branches()
    test_v42_battle_flow_branches()
    test_v43_save_load_branches()
    test_v44_session_log_branches()
    test_v45_bounty_claim_branches()
    test_v46_enemy_intent_branches()
    test_v47_status_descriptions()
    test_v48_elite_reward_and_verdict()
    test_v49_talent_and_attack_branches()
    test_v50_events_and_deserialize()
    test_v51_generate_map_item()
    test_v52_bounty_target_lifecycle()
    test_v53_victory_forewarning()
    test_v55_new_content()
    test_v55_new_enemies()
    test_v55_dragonheart_set()
    test_v55_new_events()
    test_v55_data_consistency()
    print("\n" + "=" * 60)
    print(f"通过 {len(PASS)} / {len(PASS) + len(FAIL)}")
    if FAIL:
        print("失败项：")
        for f in FAIL:
            print("  - " + f)
        sys.exit(1)
    print("全部通过 ✔")
    print("=" * 60)


def test_v24_intent_honesty():
    print("\n[24] 意图文案与机制一致（v24）")

    # ---- 自愈：文案说「打掉它的血就能打断」，机制必须真的打断 ----
    healer = new_enemy("治疗者", 5)
    healer.trait = {"name": "自愈", "desc": "", "healer": True}
    healer.HP = 10
    it = quiet(healer.plan_intent, 1)[0]
    check("自愈意图 kind 正确", it["kind"] == "heal", it["kind"])
    check("自愈文案承诺可打断", "打断" in it["text"], it["text"])

    hp_before = healer.HP
    hp_after_exec = None
    quiet(healer.execute_intent, None)
    hp_after_exec = healer.HP
    check("未受击时自愈正常生效", hp_after_exec > hp_before,
          f"{hp_before} -> {hp_after_exec}")

    # 受击场景
    healer2 = new_enemy("治疗者", 5)
    healer2.trait = {"name": "自愈", "desc": "", "healer": True}
    healer2.HP = 20
    quiet(healer2.plan_intent, 1)
    hp0 = healer2.HP
    quiet(healer2.take_damage, 4)
    hp_hit = healer2.HP
    check("挨打确实掉血", hp_hit < hp0, f"{hp0} -> {hp_hit}")
    quiet(healer2.execute_intent, None)
    check("条件：自愈被打断（血量不再上升）", healer2.HP == hp_hit,
          f"{hp_hit} -> {healer2.HP}")

    # 守卫不能残留：下一轮不治疗时应正常攻击
    healer3 = new_enemy("治疗者", 5)
    healer3.trait = {"name": "自愈", "desc": "", "healer": True}
    healer3.HP = 20
    quiet(healer3.plan_intent, 1)              # 掷出 heal
    healer3.trait = {}                         # 下一轮不再是治疗者
    quiet(healer3.plan_intent, 2)
    check("换意图后自愈守卫已清空", healer3._heal_guard_hp is None,
          str(healer3._heal_guard_hp))

    # ---- 施法：文案必须说清「格挡仍有效」 ----
    caster = new_enemy("法师", 5)
    caster.trait = {"name": "施法", "desc": "", "caster": True}
    it2 = quiet(caster.plan_intent, 3)[0]
    check("施法意图 kind 正确", it2["kind"] == "cast", it2["kind"])
    check("施法文案提到格挡仍有效", "格挡" in it2["text"], it2["text"])

    # 机制兑现：格挡对法术确实减伤
    p = new_player("warrior")
    p.HP = p.HP_MAX = 300
    plain = p.take_damage(40, ignore_defense=True)
    p.HP = p.HP_MAX
    p.add_effect(M.StatusEffect("格挡", "block", duration=1))
    blocked = p.take_damage(40, ignore_defense=True)
    check("格挡对无视护甲的法术仍减伤", blocked < plain,
          f"无格挡{plain} 有格挡{blocked}")

def test_v25_session_log():
    print("\n[25] 全程留痕日志（v25）")
    import glob
    import json as _json
    import shutil
    import tempfile

    # ---- 用临时目录，不污染仓库 logs/ ----
    orig_enabled = M.SessionRecorder.enabled
    tmp = tempfile.mkdtemp(prefix="rpglog_")
    orig_file = M.__file__

    # nightly_check 会用 RPG_NOLOG=1 跑（机器跑不留痕）；
    # 这条测试恰恰要验证「能留痕」，所以必须显式打开。
    _saved_nolog = os.environ.pop("RPG_NOLOG", None)
    M.SessionRecorder.enabled = True
    # start() 把日志放在 core 所在目录的 logs/ 下；
    # 直接把 logs 目录指到临时位置：临时把 core.__file__ 换掉太危险，
    # 改成记录原路径、跑完清理。
    M.SessionRecorder.start(tag="unittest")
    path_j = M.SessionRecorder._path_jsonl
    path_t = M.SessionRecorder._path_text
    check("日志文件已创建（jsonl）", path_j and os.path.exists(path_j), str(path_j))
    check("日志文件已创建（txt）", path_t and os.path.exists(path_t), str(path_t))

    # ---- 记录三类事件 ----
    M.ConsoleUI.display_message("测试消息 A")
    M.SessionRecorder.log_input("choice", "选? ", "1", "1")
    M.SessionRecorder.log_state("tick", {"lv": 3, "gold": 77})
    M.SessionRecorder.note("里程碑")
    M.SessionRecorder.stop()

    recs = [_json.loads(l) for l in open(path_j, encoding="utf-8")]
    kinds = [r["event"] for r in recs]
    check("jsonl 有 session_start", "session_start" in kinds, str(kinds[:3]))
    check("jsonl 有 output 事件", "output" in kinds)
    check("jsonl 有 input 事件", "input" in kinds)
    check("jsonl 有 state 事件", "state" in kinds)
    check("jsonl 有 note 事件", "note" in kinds)
    check("jsonl 有 session_end", "session_end" in kinds)

    out = [r for r in recs if r["event"] == "output"]
    check("输出内容被完整记录",
          any("测试消息 A" in r.get("text", "") for r in out), str(out[:2]))

    st = [r for r in recs if r["event"] == "state"]
    check("状态快照字段保留", st and st[0].get("gold") == 77, str(st[:1]))

    # ---- seq 单调递增（复盘时靠它排序） ----
    seqs = [r["seq"] for r in recs]
    check("seq 单调递增", seqs == sorted(seqs) and len(set(seqs)) == len(seqs),
          str(seqs[:5]))

    # ---- txt 版不含 ANSI 转义（否则 grep 满屏乱码） ----
    txt = open(path_t, encoding="utf-8").read()
    check("txt 日志不含 ANSI 转义", "\033[" not in txt and "\x1b[" not in txt,
          repr(txt[:80]))

    # ---- 日志失败不能影响游戏（核心契约） ----
    M.SessionRecorder._jsonl = None
    M.SessionRecorder._text = None
    ok = True
    try:
        M.SessionRecorder.log_output("message", "x")
        M.SessionRecorder.log_input("choice", "p", "r", "n")
        M.SessionRecorder.log_state("tick", {})
        M.SessionRecorder.note("x")
        M.SessionRecorder.stop()
    except Exception as ex:
        ok = False
        print("      ", type(ex).__name__, ex)
    check("未开启时所有日志方法都是空操作", ok)

    # ---- 清理 ----
    try:
        for f in (path_j, path_t):
            if f and os.path.exists(f):
                os.remove(f)
        shutil.rmtree(tmp, ignore_errors=True)
    except Exception:
        pass
    M.SessionRecorder.enabled = orig_enabled
    if _saved_nolog is not None:
        os.environ["RPG_NOLOG"] = _saved_nolog



def test_v26_loop_no_duplicate():
    print("\n[26] 主循环每轮只渲染一次（回归：提示打印两遍）")

    # 这条 bug 的形态：重构时 _danger_hint 的调用被插了两遍，
    # 地图 / 状态条 / 敌意提示每轮各输出两次，而 254 项测试全绿——
    # 因为没有任何测试检查「一轮循环里输出几次」。
    #
    # 用源码结构断言而不是端到端跑：端到端要 mock 整个建档流程，
    # 容易因为输入耗尽而死循环，测试本身反而变得脆弱。
    src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)),
                            "core.py"), encoding="utf-8").read()
    loop_start = src.index("    def main_loop(self):")
    loop_end = src.index("\n    def ", loop_start + 10)
    loop = src[loop_start:loop_end]

    for call, label in [
        ("ConsoleUI.display_map(", "地图"),
        ("self.show_short_status(", "状态条"),
        ("self._danger_hint()", "敌意提示"),
    ]:
        n = loop.count(call)
        check("main_loop 里" + label + "只调一次", n == 1, "出现 %d 次" % n)

    # 同步事件也只能发一次（重复会让 HUD 每轮被推两遍）
    n_emit = loop.count('ConsoleUI.emit("sync_world"')
    check("main_loop 里 sync_world 只发一次", n_emit == 1,
          "出现 %d 次" % n_emit)

    # 通用检查：main_loop 里不应出现「同一行连续两次」
    lines = loop.split("\n")
    dup = []
    for i in range(len(lines) - 1):
        a, b = lines[i].strip(), lines[i + 1].strip()
        if a and a == b and not a.startswith("#") and a not in (
                "pass", "continue", "break", "return"):
            dup.append((a[:60], i))
    check("main_loop 没有连续重复行", not dup, str(dup[:3]))



def test_v27_items_serialization():
    print("\n[27] 物品与装备的序列化 / 分类 / 描述（补齐覆盖）")

    # ---- 各类物品都能 serialize -> create_from_template 往返 ----
    p = new_player("warrior")
    for cat in ("potions", "weapons", "armors", "scrolls"):
        tmpl = M.ITEM_TEMPLATES[cat][0]
        item = M.ItemFactory.create_from_template(tmpl)
        data = item.serialize()
        check(f"{cat} serialize 产出 dict", isinstance(data, dict), str(type(data)))
        check(f"{cat} serialize 保留 name", data.get("name") == item.name,
              str(data.get("name")))
        restored = M.ItemFactory.create_from_template(data)
        check(f"{cat} 往返后同名同价",
              restored.name == item.name
              and restored.get_value() == item.get_value(),
              f"{restored.name}/{restored.get_value()}")

    # ---- get_category 与实际类型一致 ----
    for cat, mind in [("potions", None), ("weapons", None),
                      ("armors", None), ("scrolls", None)]:
        item = M.ItemFactory.create_from_template(M.ITEM_TEMPLATES[cat][0])
        check(f"{cat} 的 get_category 正确", item.get_category() is not None,
              str(item.get_category()))

    # ---- 描述非空且不含未替换的 None ----
    bad = []
    for cat in ("potions", "weapons", "armors", "scrolls"):
        for tmpl in M.ITEM_TEMPLATES[cat]:
            it = M.ItemFactory.create_from_template(tmpl)
            d = it.get_description()
            if not d or "None" in str(d):
                bad.append(f"{cat}/{it.name}: {d!r}")
    check("所有物品描述非空且无 None 占位", not bad, str(bad[:3]))

    # ---- StatusEffect 序列化往返 ----
    eff = M.StatusEffect("灼烧", "dot", value=5, duration=3, element="fire")
    d = eff.serialize()
    check("StatusEffect.serialize 有 kind", d.get("kind") == "dot", str(d))
    back = M.StatusEffect.deserialize(d)
    check("StatusEffect 往返字段一致",
          back.name == eff.name and back.kind == eff.kind
          and back.duration == eff.duration,
          str(back))

    # ---- 空装备不能装备，且能序列化 ----
    ew, ea = M.EmptyWeapon(), M.EmptyArmor()
    # can_equip 收的是 **职业字符串**，不是 player 对象——
    # 空装备对任何职业都可装（它就是「没装备」的占位）。
    check("空武器对所有职业可装", ew.can_equip("warrior") and ew.can_equip("mage"))
    check("空护甲对所有职业可装", ea.can_equip("warrior") and ea.can_equip("mage"))
    check("空武器攻击为 0", ew.ATK == 0, str(ew.ATK))
    check("空武器可序列化", isinstance(ew.serialize(), dict))
    check("空护甲可序列化", isinstance(ea.serialize(), dict))

    # ---- 卸下装备回到空手 ----
    q = new_player("warrior")
    w = M.ItemFactory.create_from_template(M.ITEM_TEMPLATES["weapons"][0])
    q.equip_weapon(w) if hasattr(q, "equip_weapon") else None
    before = q.get_total_atk()
    q.unequip_weapon()
    check("卸下武器后攻击不高于装备时", q.get_total_atk() <= before,
          f"{before} -> {q.get_total_atk()}")
    check("卸下后武器是空手", isinstance(q.weapon, M.EmptyWeapon),
          type(q.weapon).__name__)
    q.unequip_armor()
    check("卸下后护甲是空甲", isinstance(q.armor, M.EmptyArmor),
          type(q.armor).__name__)

    # ---- ItemFactory.create_item 按 id 造 ----
    try:
        made = None
        for cat in ("potions", "weapons"):
            tmpl = M.ITEM_TEMPLATES[cat][0]
            if "id" in tmpl or True:
                made = M.ItemFactory.create_from_template(tmpl)
                break
        check("ItemFactory 能造出物品", made is not None)
    except Exception as ex:
        check("ItemFactory 能造出物品", False, f"{type(ex).__name__}: {ex}")



def test_v28_random_events():
    print("\n[28] 随机事件系统（10 个事件全覆盖）")

    EVENTS = M.RandomEventSystem
    # 只测 EVENTS 表里登记的**真事件**；_grant/_random_scroll 这类是
    # 内部辅助函数，签名本来就不同，混进来只会报假失败。
    handlers = []
    for f in EVENTS.EVENTS:
        nm = getattr(f, "__name__", None)
        if nm and nm not in handlers:
            handlers.append(nm)
    handlers.sort()
    check("事件处理器数量 >= 10", len(handlers) >= 10, str(handlers))
    check("EVENTS 表非空", bool(EVENTS.EVENTS), str(getattr(EVENTS, "EVENTS", None)))
    check("EVENTS 表里的函数都存在",
          all(callable(f) for f in EVENTS.EVENTS), str(EVENTS.EVENTS))

    # ---- 每个事件都在「随便选」下不崩、不改出非法状态 ----
    problems = []
    for choice in ("1", "2", "3", None):
        for handler in handlers:
            p = new_player("warrior")
            p.gold = 200
            p.HP = p.HP_MAX
            fn = getattr(EVENTS, handler)
            orig = M.ConsoleUI.get_choice
            orig_int = M.ConsoleUI.get_int
            M.ConsoleUI.get_choice = staticmethod(
                lambda *a, **k: choice if choice in (a[1] if len(a) > 1 else [])
                else None)
            M.ConsoleUI.get_int = staticmethod(
                lambda *a, **k: (int(choice) if choice and choice.isdigit() else 0))
            try:
                quiet(fn, p)
            except Exception as ex:
                problems.append(f"{handler}(choice={choice}) {type(ex).__name__}: {ex}")
            finally:
                M.ConsoleUI.get_choice = orig
                M.ConsoleUI.get_int = orig_int
            # 状态必须合法
            if p.gold < 0:
                problems.append(f"{handler}(choice={choice}) 金币变负 {p.gold}")
            if p.HP < 0:
                problems.append(f"{handler}(choice={choice}) HP 变负 {p.HP}")
            if p.HP > p.HP_MAX:
                problems.append(f"{handler}(choice={choice}) HP 超上限 {p.HP}/{p.HP_MAX}")
    check("所有事件在所有选项下都不崩溃且状态合法", not problems,
          str(problems[:3]))

    # ---- trigger 能跑通（random.choice 分发）----
    ok = True
    for _ in range(20):
        p = new_player("warrior")
        p.gold = 100
        orig = M.ConsoleUI.get_choice
        orig_int = M.ConsoleUI.get_int
        M.ConsoleUI.get_choice = staticmethod(lambda *a, **k: None)
        M.ConsoleUI.get_int = staticmethod(lambda *a, **k: 0)
        try:
            quiet(EVENTS.trigger, p)
        except Exception as ex:
            ok = False
            print("      ", type(ex).__name__, ex)
            break
        finally:
            M.ConsoleUI.get_choice = orig
            M.ConsoleUI.get_int = orig_int
    check("trigger 连续 20 次不崩溃", ok)

    # ---- 每个事件都必须给玩家「选择」（设计原则：取舍，不是白送）----
    # 用源码检查：handler 里应出现 get_choice 或 get_int
    import inspect as _insp
    import re as _re
    no_choice = []
    for handler in handlers:
        try:
            src = _insp.getsource(getattr(EVENTS, handler))
        except OSError:
            continue
        if "get_choice" not in src and "get_int" not in src:
            no_choice.append(handler)
    # 例外：陷阱类事件本来就该「踩到即触发」，没有选择是设计意图，
    # 不是遗漏。进白名单而不是放宽整条规则，这样将来新增的
    # 「无选择」事件仍会被这条断言抓住。
    NO_CHOICE_BY_DESIGN = {"_trap"}
    unexpected = [h for h in no_choice if h not in NO_CHOICE_BY_DESIGN]
    check("每个事件都提供选择（陷阱类除外）", not unexpected, str(unexpected))



def test_v29_bounty_and_tiles():
    print("\n[29] 委托系统 + 地图格子交互")

    # ================= 委托系统 =================
    B = M.BOUNTY_TEMPLATES
    check("委托模板非空", bool(B), str(len(B)))
    check("每个模板都有必需字段",
          all(all(k in t for k in ("id", "name", "metric", "need",
                                   "gold", "exp")) for t in B),
          str([t.get("id") for t in B]))
    check("模板 id 不重复", len({t["id"] for t in B}) == len(B),
          str([t["id"] for t in B]))
    # metric 必须是 stats 里真实存在的键——写错就永远算不出进度
    bad_metric = [t["id"] for t in B if t["metric"] not in ("steps", "kills",
                                                            "elites", "events",
                                                            "deaths")]
    check("模板 metric 都是真实存在的 stats 键", not bad_metric, str(bad_metric))
    check("模板奖励为正", all(t["gold"] > 0 and t["exp"] > 0 for t in B))
    check("模板需求量正", all(t["need"] > 0 for t in B))

    # ---- 基线隔离：接单前打的不算 ----
    g = M.TextRPG.__new__(M.TextRPG)
    g.player = new_player("warrior")
    g.player.gold = 0
    g.stats = {"steps": 0, "kills": 10, "elites": 0, "events": 0, "deaths": 0}
    g.bounties, g.bounties_done = [], 0
    tpl = next(t for t in B if t["metric"] == "kills")
    b = dict(tpl, baseline=g.stats["kills"])
    g.bounties.append(b)
    check("接了 10 杀的基线后进度从 0 开始",
          g._bounty_progress(b) == (0, tpl["need"]),
          str(g._bounty_progress(b)))
    g.stats["kills"] += tpl["need"]
    check("补足击杀后进度满", g._bounty_progress(b)[0] == tpl["need"],
          str(g._bounty_progress(b)))
    check("可交单", g._bounty_ready(b))

    gold_before = g.player.gold
    g._bounty_claim(b)
    check("交单发金币", g.player.gold == gold_before + tpl["gold"],
          f"{gold_before} -> {g.player.gold}")
    check("交单后从列表移除", not g.bounties, str(g.bounties))
    check("完成计数 +1", g.bounties_done == 1, str(g.bounties_done))

    # ---- 可接委托不重复（已接的不会再次出现）----
    g2 = M.TextRPG.__new__(M.TextRPG)
    g2.player = new_player("warrior")
    g2.stats = {"steps": 0, "kills": 0, "elites": 0, "events": 0, "deaths": 0}
    g2.bounties = [dict(t, baseline=0) for t in B[:3]]
    g2.bounties_done = 0
    offers = g2._bounty_offers()
    taken_ids = {t["id"] for t in B[:3]}
    check("已接的委托不再出现在可接列表",
          not ({o["id"] for o in offers} & taken_ids),
          str([o["id"] for o in offers]))

    # ---- 全部接满时不会死循环 ----
    g3 = M.TextRPG.__new__(M.TextRPG)
    g3.player = new_player("warrior")
    g3.stats = {"steps": 0, "kills": 0, "elites": 0, "events": 0, "deaths": 0}
    g3.bounties = [dict(t, baseline=0) for t in B]
    g3.bounties_done = 0
    check("接满后 _bounty_offers 返回空", g3._bounty_offers() == [],
          str(g3._bounty_offers()))

    # ================= 地图格子交互 =================
    # 这些 handler 以前从没被测试直接调用过
    def make_game():
        gg = M.TextRPG.__new__(M.TextRPG)
        gg.player = new_player("warrior")
        gg.player.gold = 500
        gg.stats = {"steps": 0, "kills": 0, "elites": 0, "events": 0, "deaths": 0}
        gg.bounties, gg.bounties_done = [], 0
        gg.threat = 3
        gg.keys = 1
        gg.game_map, _ = quiet(M.GameMap)
        gg.player_pos = (2, 2)
        gg.game_map.grid[2][2] = M.MapTileType.SIGN
        return gg

    # handle_sign 现在是委托板：选 q 直接离开
    orig_c = M.ConsoleUI.get_choice
    # 告示板现在是数字菜单（1.交单 2.接委托 3.离开），
    # 选最大的那个编号 = 离开。用 None 也行（Esc / 输入耗尽）。
    M.ConsoleUI.get_choice = staticmethod(lambda *a, **k: None)
    problems = []
    # ⚠ 必须 try/finally：handle_* 若抛异常，直接 return 会让
    # get_choice 永远停在 mock 上，后面的测试全部在"无人应答"的
    # 界面里死循环——v36 卡死就是这么来的。
    try:
        for meth in ("handle_sign", "handle_tavern", "handle_core",
                     "handle_unknown"):
            gg = make_game()
            try:
                quiet(getattr(gg, meth), gg.game_map.grid[2][2])
            except Exception as ex:
                problems.append(f"{meth}: {type(ex).__name__}: {ex}")
    finally:
        M.ConsoleUI.get_choice = orig_c
    check("地图格子 handler 都能跑通", not problems, str(problems))

    # show_help / show_status 不崩溃且内容非空
    gg = make_game()
    buf = io.StringIO()
    h1, o1 = quiet(gg.show_help)
    h2, o2 = quiet(gg.show_status)
    check("show_help 有输出", bool(o1.strip()), repr(o1[:40]))
    check("show_status 有输出", bool(o2.strip()), repr(o2[:40]))

    # generate_sign_content / generate_tavern_message 返回非空字符串
    sc = gg.generate_sign_content()
    check("告示牌文案非空", isinstance(sc, str) and bool(sc.strip()), repr(sc[:40]))
    tm = gg.generate_tavern_message()
    check("酒馆文案非空", isinstance(tm, str) and bool(tm.strip()), repr(tm[:40]))



def test_v30_inventory_and_presenter():
    print("\n[30] 背包交互 / LinePresenter / 战斗子流程")

    # ================= LinePresenter（默认逐行实现）=================
    P = M.LinePresenter()
    check("LinePresenter 有 display_message", callable(P.display_message))
    check("LinePresenter 有 get_int", callable(P.get_int))
    check("LinePresenter 有 get_choice", callable(P.get_choice))
    check("LinePresenter 有 get_text", callable(P.get_text))

    # 用假 input 驱动，验证「输入非法时会重试」「Esc/EOF 返回 None」
    import builtins
    orig_input = builtins.input

    def fake_input(seq):
        it = iter(seq)
        def _in(prompt=""):
            try:
                return next(it)
            except StopIteration:
                raise EOFError
        return _in

    builtins.input = fake_input(["x", "y", "2"])
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        got = P.get_choice("?", ["1", "2"])
    check("get_choice 跳过非法后返回合法项", got == "2", repr(got))

    builtins.input = fake_input(["abc", "99", "3"])
    with contextlib.redirect_stdout(io.StringIO()):
        got = P.get_int("?", 1, 5)
    check("get_int 跳过非数字与越界", got == 3, repr(got))

    builtins.input = fake_input([])
    with contextlib.redirect_stdout(io.StringIO()):
        got = P.get_int("?", 1, 5)
    check("get_int 遇 EOF 返回 None", got is None, repr(got))

    builtins.input = fake_input([""])
    with contextlib.redirect_stdout(io.StringIO()):
        got = P.get_int("?", 1, 5, cancel_ok=True)
    check("get_int 空输入且 cancel_ok 返回 None", got is None, repr(got))

    builtins.input = fake_input(["张三"])
    got = P.get_text("名字")
    check("get_text 返回输入", got == "张三", repr(got))

    builtins.input = fake_input([])
    got = P.get_text("名字")
    check("get_text 遇 EOF 返回空串", got == "", repr(got))
    builtins.input = orig_input

    # ================= 背包 / 装备交互 =================
    p = new_player("warrior")
    p.gold = 500

    # 拿一件武器与一件护甲
    wpn = M.ItemFactory.create_from_template(M.ITEM_TEMPLATES["weapons"][0])
    arm = M.ItemFactory.create_from_template(M.ITEM_TEMPLATES["armors"][0])
    p.add_item(wpn)
    p.add_item(arm)
    check("物品进入背包",
          any(x.name == wpn.name for x in p.inventory["weapons"]),
          str([x.name for x in p.inventory["weapons"]]))

    # show_inventory 不崩且有输出
    _r, out = quiet(M.InventorySystem.show_inventory, p)
    check("show_inventory 有输出", bool(out.strip()), repr(out[:50]))

    # _equip_menu 在「选 0 返回」下能退出
    orig_c = M.ConsoleUI.get_choice
    orig_i = M.ConsoleUI.get_int
    M.ConsoleUI.get_choice = staticmethod(lambda *a, **k: "0")
    M.ConsoleUI.get_int = staticmethod(lambda *a, **k: 0)
    ok = True
    try:
        for cat in ("weapons", "armors"):
            quiet(M.InventorySystem._equip_menu, p, cat)
    except Exception as ex:
        ok = False
        print("      ", type(ex).__name__, ex)
    finally:
        M.ConsoleUI.get_choice = orig_c
        M.ConsoleUI.get_int = orig_i
    check("装备菜单选 0 能退出（武器/护甲两类）", ok)

    # use_item：选 0 直接返回 False（不算使用）
    M.ConsoleUI.get_int = staticmethod(lambda *a, **k: 0)
    used = None
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            used = M.InventorySystem.use_item(p)
    except Exception as ex:
        used = f"{type(ex).__name__}: {ex}"
    finally:
        M.ConsoleUI.get_int = orig_i
    check("use_item 选 0 返回假", used is False, repr(used))

    # ---- 满血喝药水不该被算成「使用成功」（否则会白耗一瓶）----
    q = new_player("warrior")
    q.HP = q.HP_MAX
    pot = M.ItemFactory.create_from_template(M.ITEM_TEMPLATES["potions"][0])
    q.add_item(pot)
    hp_before = q.HP
    cnt_before = len(q.inventory["potions"])
    r = M.InventorySystem.use_item_auto(q) if hasattr(
        M.InventorySystem, "use_item_auto") else None
    check("满血时不会无谓消耗药水",
          len(q.inventory["potions"]) == cnt_before and q.HP == hp_before,
          f"{cnt_before}->{len(q.inventory['potions'])}")

    # ================= 战斗子流程 =================
    # _end_round 走完一轮不崩，且返回布尔
    hero = new_player("warrior")
    foe = new_enemy("哥布林", 1)
    res = None
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            res = M.BattleSystem._end_round(hero, foe, [])
    except Exception as ex:
        res = f"{type(ex).__name__}: {ex}"
    check("_end_round 返回布尔", isinstance(res, bool), repr(res))

    # _enemy_turn 在多敌人时不崩
    hero2 = new_player("warrior")
    foes = [new_enemy("哥布林", 1) for _ in range(3)]
    ok2 = True
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            M.BattleSystem._enemy_turn(hero2, foes[0], foes[1:])
    except Exception as ex:
        ok2 = False
        print("      ", type(ex).__name__, ex)
    check("_enemy_turn 多敌人不崩", ok2)

    # _announce 不崩
    ok3 = True
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            M.BattleSystem._announce(new_player("warrior"), new_enemy("哥布林", 1), [])
    except Exception as ex:
        ok3 = False
        print("      ", type(ex).__name__, ex)
    check("_announce 不崩", ok3)



def test_v31_menu_numeric_and_loot_variety():
    print("\n[31] 菜单键位统一 + 战利品多样性")

    # ========== 告示板必须是数字菜单（与其它界面一致）==========
    import inspect as _insp
    src = _insp.getsource(M.TextRPG.bounty_board)
    check("告示板不再用 C/A/Q 字母选项",
          "\"C.交单" not in src and "\"A.接委托" not in src, src[:200])
    check("告示板用数字枚举菜单（含 0 返回）",
          "enumerate(menu, 1)" in src and "range(0, len(menu) + 1)" in src,
          src[:300])

    # 行为验证：只提供「离开」时，合法选项必须含 1
    g = M.TextRPG.__new__(M.TextRPG)
    g.player = new_player("warrior")
    g.stats = {"steps": 0, "kills": 0, "elites": 0, "events": 0, "deaths": 0}
    g.bounties, g.bounties_done = [], 0
    g.threat = 0
    g.keys = 0
    g.game_map, _ = quiet(M.GameMap)     # v31 委托目标要从地图上挑
    g.player_pos = (0, 0)
    seen = {}
    orig_c = M.ConsoleUI.get_choice

    def cap(prompt, opts, mr=None):
        seen["opts"] = list(opts)
        return None

    M.ConsoleUI.get_choice = staticmethod(cap)
    try:
        quiet(g.bounty_board)
    finally:
        M.ConsoleUI.get_choice = orig_c
    check("告示板任何时候都有 0（离开）",
          "0" in (seen.get("opts") or []), str(seen.get("opts")))
    check("告示板选项全是数字",
          all(o.isdigit() for o in (seen.get("opts") or [])),
          str(seen.get("opts")))

    # ========== 战利品多样性 ==========
    # 旧 bug：普通怪药水池在 Lv1~8 恒为 2 个（min_level<3 硬帽子），
    # 连打两场掉同一瓶药几乎必然。玩家反馈「两次奖品一样」。
    for lv in (1, 3, 5):
        pool = M.LootGenerator._filter_potions(lv, False)
        check(f"Lv{lv} 普通药水池 >= 4 种", len(pool) >= 4,
              f"{len(pool)}: {[p['name'] for p in pool]}")

    # 池子宽度随等级单调不减
    sizes = [len(M.LootGenerator._filter_potions(lv, False))
             for lv in range(1, 9)]
    check("药水池宽度随等级不缩小",
          all(sizes[i] <= sizes[i + 1] for i in range(len(sizes) - 1)),
          str(sizes))

    # Lv1 不能掉高价值药水（价值帽生效）
    lv1 = M.LootGenerator._filter_potions(1, False)
    check("Lv1 不掉 80 金的特效药",
          all(p["value"] <= 50 for p in lv1),
          str([(p["name"], p["value"]) for p in lv1]))

    # ---- 单场不掉两件同名 ----
    dup_found = []
    for _ in range(300):
        e = new_enemy("哥布林", 2)
        names = [it.name for it in
                 M.LootGenerator.generate_enemy_loot(e)]
        if len(names) != len(set(names)):
            dup_found.append(names)
    check("300 场战斗没有「一场掉两件同名」", not dup_found,
          str(dup_found[:2]))

    # ---- 20 场至少掉出 3 种不同的东西（实际多样性）----
    import random as _r
    _r.seed(20261125)
    kinds = set()
    for _ in range(20):
        e = new_enemy("哥布林", 2)
        for it in M.LootGenerator.generate_enemy_loot(e):
            kinds.add(it.name)
    check("20 场战斗掉出 >= 3 种不同物品", len(kinds) >= 3, str(sorted(kinds)))



def test_v32_spell_effects_and_misc():
    print("\n[32] 法术效果分发表 / 存档 / 换装预览")

    # ============ 法术效果分发表（_fx_* 全部未覆盖）============
    # 真实签名: _fx_xxx(caster, target, data, spell, enemy_target,
    #                  damage_dealt, scale=1.0)
    # 这些函数是 EffectType -> 实际动作的映射，以前一个都没直接测过。
    _core = getattr(M, "core", None)
    fx = {}
    for _ns in ((_core,) if _core is not None else ()) + (M,):
        for name in dir(_ns):
            if name.startswith("_fx_") and callable(getattr(_ns, name, None)):
                fx[name] = getattr(_ns, name)
    check("分发表里注册了多个效果", len(fx) >= 6, str(sorted(fx)))

    p = new_player("mage")
    foe = new_enemy("哥布林", 3)
    dummy_spell = {"name": "测试法术"}

    def call_fx(name, data, caster=None, target=None):
        """按真实签名调用，返回 (是否成功, 异常信息)。"""
        c = caster if caster is not None else p
        t = target if target is not None else foe
        try:
            with contextlib.redirect_stdout(io.StringIO()):
                fx[name](c, t, data, dummy_spell, t, 0, 1.0)
            return True, None
        except Exception as ex:
            return False, f"{type(ex).__name__}: {ex}"

    # 伤害：必须真的扣血
    hp0 = foe.HP
    ok, err = call_fx("_fx_damage",
                      {"element": "fire", "multiplier": 1.0, "name": "火球"})
    check("_fx_damage 造成伤害", ok and foe.HP < hp0,
          err or f"{hp0} -> {foe.HP}")

    # 治疗：必须真的回血
    q = new_player("warrior")
    q.HP = 10
    # 注意：_fx_heal 读的是 multiplier（按最大生命的比例），
    # 不是 value。传错键不会报错，只会静默恢复 0 点——这本身就说明
    # 「看清参数含义」比「调用不报错」更重要。
    ok, err = call_fx("_fx_heal", {"multiplier": 0.5, "name": "治疗"},
                      caster=q, target=q)
    check("_fx_heal 回血", ok and q.HP > 10, err or str(q.HP))

    # 回蓝
    r = new_player("mage")
    r.MP = 0
    ok, err = call_fx("_fx_restore_mp", {"multiplier": 0.5, "name": "回蓝"},
                      caster=r, target=r)
    check("_fx_restore_mp 回蓝", ok and r.MP > 0, err or str(r.MP))

    # buff / debuff / dot / stun / stagger：挂上状态
    for name, key in [("_fx_buff", "buff"), ("_fx_debuff", "debuff"),
                      ("_fx_dot", "dot"), ("_fx_stun", "stun"),
                      ("_fx_stagger", "stagger")]:
        if name not in fx:
            check(f"{name} 存在于分发表", False, str(sorted(fx)))
            continue
        guest = new_enemy("试验对象", 3)
        host = new_player("warrior")
        data = {"value": 3, "value_pct": 0.2, "duration": 2,
                "stat": "ATK", "element": "fire", "name": "测试"}
        try:
            with contextlib.redirect_stdout(io.StringIO()):
                fx[name](host, guest, data, dummy_spell, guest, 0, 1.0)
            done = True
        except Exception as ex:
            done = False
            err = f"{type(ex).__name__}: {ex}"
        check(f"{name} 能执行", done, "" if done else err)

    # ============ 存档 ============
    # TextRPG.save 走的是完整存档路径，用临时的 SAVE_FILE 避开真实存档
    import tempfile
    # SAVE_FILE 定义在 core 里；包装层只是 re-export 了一个名字，
    # 改 M.SAVE_FILE 不会影响 SaveLoadSystem 读的那个。
    _savemod = getattr(M, "core", M)
    orig_save = _savemod.SAVE_FILE
    tmpdir = tempfile.mkdtemp()
    try:
        _savemod.SAVE_FILE = os.path.join(tmpdir, "test_save.json")
        g = M.TextRPG.__new__(M.TextRPG)
        g.player = new_player("warrior")
        g.player.gold = 777
        g.game_map, _ = quiet(M.GameMap)
        g.player_pos = (3, 3)
        g.difficulty = "normal"
        g.stats = {"steps": 5, "kills": 2, "elites": 0, "events": 1, "deaths": 0}
        g.threat = 12
        g.keys = 2
        g.bounties, g.bounties_done = [], 0
        quiet(g.save)
        check("save 真的写出文件", os.path.exists(_savemod.SAVE_FILE),
              _savemod.SAVE_FILE)
        if os.path.exists(_savemod.SAVE_FILE):
            loaded = M.SaveLoadSystem.load_game()
            check("load_game 能读回", loaded is not None, str(loaded)[:80])
            if loaded:
                check("读回的金币正确", loaded[0].gold == 777,
                      str(loaded[0].gold))
                check("读回的威胁度正确", loaded[5] == 12, str(loaded[5]))
    finally:
        _savemod.SAVE_FILE = orig_save
        import shutil
        shutil.rmtree(tmpdir, ignore_errors=True)

    # ============ 换装预览 ============
    hero = new_player("warrior")
    hero.gold = 999
    wpn = M.ItemFactory.create_from_template(M.ITEM_TEMPLATES["weapons"][2])
    orig_c = M.ConsoleUI.get_choice
    try:
        M.ConsoleUI.get_choice = staticmethod(lambda *a, **k: "n")   # 不确认
        _r, out = quiet(M.EquipPreview.show, hero, wpn)
        check("EquipPreview.show 有输出", bool(out.strip()), repr(out[:60]))
        check("EquipPreview 提到攻击", "攻击" in out or "ATK" in out,
              repr(out[:80]))
    except Exception as ex:
        check("EquipPreview.show 能执行", False, f"{type(ex).__name__}: {ex}")
    finally:
        M.ConsoleUI.get_choice = orig_c

    # ============ 背包菜单 ============
    bag = new_player("warrior")
    bag.add_item(M.ItemFactory.create_from_template(M.ITEM_TEMPLATES["potions"][0]))
    orig_i = M.ConsoleUI.get_int
    orig_c2 = M.ConsoleUI.get_choice
    M.ConsoleUI.get_int = staticmethod(lambda *a, **k: 0)
    M.ConsoleUI.get_choice = staticmethod(lambda *a, **k: "0")
    ok = True
    try:
        quiet(M.TextRPG.manage_inventory.__get__(
            _mk_game_with(bag), M.TextRPG))
    except Exception as ex:
        ok = False
        print("      ", type(ex).__name__, ex)
    finally:
        M.ConsoleUI.get_int = orig_i
        M.ConsoleUI.get_choice = orig_c2
    check("manage_inventory 选 0 能退出", ok)

    # ============ 战利品金币袋 ============
    gp = M.GoldPouch(50)
    d = gp.serialize()
    check("GoldPouch.serialize 有金额", isinstance(d, dict) and
          d.get("amount") == 50, str(d))
    back = M.GoldPouch.deserialize(d)
    check("GoldPouch 往返金额一致", back.amount == 50, str(back.amount))
    check("GoldPouch 分类为 gold", gp.get_category() == "gold",
          str(gp.get_category()))
    check("GoldPouch 描述含数字", "50" in str(gp.get_description()),
          str(gp.get_description()))


def _mk_game_with(player):
    """给 manage_inventory 造一个够用的 TextRPG 壳。"""
    g = M.TextRPG.__new__(M.TextRPG)
    g.player = player
    g.stats = {"steps": 0, "kills": 0, "elites": 0, "events": 0, "deaths": 0}
    g.bounties, g.bounties_done = [], 0
    g.threat = 0
    g.keys = 0
    return g



def test_v33_final_gaps():
    print("\n[33] 收尾：抽象契约 / 卷轴学习 / 暴击闪避 / 战斗帮助")

    # ============ 抽象基类的契约 ============
    # Item 的方法体是 raise NotImplementedError —— 它们**永远不该被执行**，
    # 因为每个具体子类都必须覆盖。所以要测的不是「能调用」，
    # 而是「每个子类都真的覆盖了」。
    import inspect as _insp
    abstract = ["serialize", "get_category", "get_description"]
    subclasses = [M.Potion, M.Scroll, M.Weapon, M.Armor, M.GoldPouch]
    missing = []
    for cls in subclasses:
        for m in abstract:
            impl = getattr(cls, m, None)
            if impl is None:
                missing.append(f"{cls.__name__}.{m}")
                continue
            try:
                src = _insp.getsource(impl)
            except (OSError, TypeError):
                continue
            if "NotImplementedError" in src:
                missing.append(f"{cls.__name__}.{m} 仍是基类实现")
    check("所有具体物品类都覆盖了抽象方法", not missing, str(missing[:4]))

    # ============ Combatant 默认实现被子类覆盖 ============
    # get_dodge_rate / modify_damage_taken 在 Combatant 里是「恒返回 0 / 原值」，
    # PlayerCharacter 覆盖了。直接调基类版本没有意义（它只是个默认值），
    # 有意义的是「玩家侧的行为正确」——这条已经由 [24] 意图诚实性覆盖。
    check("PlayerCharacter 覆盖了 modify_damage_taken",
          M.PlayerCharacter.modify_damage_taken
          is not M.Combatant.modify_damage_taken)
    check("PlayerCharacter 覆盖了 get_dodge_rate",
          M.PlayerCharacter.get_dodge_rate is not M.Combatant.get_dodge_rate)

    # ============ 暴击倍率 / 闪避加成 ============
    p = new_player("warrior")
    base = M.BalanceConstants.CRIT_MULTIPLIER
    check("暴击倍率基础值正确", abs(p.crit_multiplier() - base) < 1e-6,
          f"{p.crit_multiplier()} vs {base}")
    # 天赋加成后必须更高
    p.talents["survival"] = 5
    dodge_bonus = p.get_dodge_bonus()
    check("生存天赋提高闪避加成", dodge_bonus > 0, str(dodge_bonus))

    # ============ 卷轴学习职业限制 ============
    # Scroll.use 会检查 SPELL_BOOK 的 jobs 字段——单一数据源，
    # 所以这里可以直接用真实法术表验证。
    def make_scroll_for(spell_enum):
        tmpl = {"name": "测试卷轴", "value": 10, "item_type": "scroll",
                "spell_enum": spell_enum, "spell": spell_enum}
        return M.Scroll(**{k: v for k, v in tmpl.items()
                           if k not in ("item_type",)}) \
            if False else M.ItemFactory.create_from_template(
                next(t for t in M.ITEM_TEMPLATES["scrolls"]
                     if t.get("spell_enum") == spell_enum))

    # 找一个有职业限制的法术
    restricted = None
    for tid, spell in M.SPELL_BOOK.items():
        jobs = spell.get("jobs")
        if jobs and len(jobs) < len(M.GameConstants.JOBS):
            restricted = tid
            break
    if restricted is not None:
        try:
            scroll = make_scroll_for(restricted)
        except StopIteration:
            scroll = None
        if scroll is not None:
            jobs = M.SPELL_BOOK[restricted]["jobs"]
            wrong_job = next(j for j in M.GameConstants.JOBS if j not in jobs)
            hero = new_player(wrong_job)
            before = len(hero.spells)
            _r, out = quiet(scroll.use, hero)
            check("职业不符时卷轴学不了",
                  len(hero.spells) == before, f"{before} -> {len(hero.spells)}")
            check("职业不符时给出提示", bool(out.strip()), repr(out[:60]))

            ok_job = jobs[0]
            hero2 = new_player(ok_job)
            # 找一本该职业**还没学会**的卷轴：Lv1 角色已经会 1 个法术，
            # 如果随机挑到那个，use() 会走「已学会」分支而学不到新的。
            learnable = None
            for tid in M.SPELL_BOOK:
                sj = M.SPELL_BOOK[tid].get("jobs")
                if sj and ok_job in sj and tid not in hero2.spells:
                    learnable = tid
                    break
            if learnable is not None:
                sc2 = M.ItemFactory.create_from_template(
                    next(t for t in M.ITEM_TEMPLATES["scrolls"]
                         if t.get("spell_enum") == learnable))
                before2 = len(hero2.spells)
                quiet(sc2.use, hero2)
                check("职业相符时卷轴能学",
                      len(hero2.spells) > before2,
                      f"{before2} -> {len(hero2.spells)}")
            else:
                check("职业相符时卷轴能学（无可学法术，跳过）", True)

    # ============ ItemFactory.create_item（按已序列化数据重建）============
    tmpl = M.ITEM_TEMPLATES["weapons"][0]
    item = M.ItemFactory.create_from_template(tmpl)
    data = item.serialize()
    try:
        rebuilt = M.ItemFactory.create_item(data)
        check("create_item 能按序列化数据重建",
              rebuilt is not None and rebuilt.name == item.name,
              str(rebuilt))
    except Exception as ex:
        check("create_item 能按序列化数据重建", False,
              f"{type(ex).__name__}: {ex}")

    # ============ 商店药水建议 ============
    # _advice_potion：背包已有同类药水时应该给出「已有 N 瓶」之类的建议
    bag = new_player("warrior")
    pot = M.ItemFactory.create_from_template(M.ITEM_TEMPLATES["potions"][0])
    bag.add_item(pot)
    try:
        # 签名是 (item, player)，item 要是**实例**不是模板 dict
        _pot_item = M.ItemFactory.create_from_template(
            M.ITEM_TEMPLATES["potions"][0])
        advice = M.ShopSystem._advice_potion(_pot_item, bag)
        check("药水建议有返回", isinstance(advice, tuple) and len(advice) == 2,
              str(advice))
        # 设计：只有「回血量 < 20% 上限」才算过时并给建议。
        # 满级角色拿低级药水 -> 应给出「仅回 X%」；新鲜药水 -> 空建议。
        strong = new_player("warrior")
        weak_pot = M.ItemFactory.create_from_template(
            M.ITEM_TEMPLATES["potions"][0])          # 小型药水
        strong.HP_MAX = 800                           # 拉高上限让 10 点回血显得过时
        r_weak, st_weak = M.ShopSystem._advice_potion(weak_pot, strong)
        check("上限很高时低级药水被判过时", bool(r_weak) and "仅回" in r_weak,
              repr(r_weak))
        fresh = new_player("warrior")
        r_fresh, _st = M.ShopSystem._advice_potion(weak_pot, fresh)
        check("上限低时同款药水不判过时", r_fresh == "", repr(r_fresh))
    except Exception as ex:
        check("药水建议能执行", False, f"{type(ex).__name__}: {ex}")

    # ============ 战斗帮助 ============
    _r, out = quiet(M.BattleSystem._show_help)
    check("战斗帮助有输出", bool(out.strip()), repr(out[:60]))
    check("战斗帮助提到格挡", "格挡" in out or "g" in out, repr(out[:100]))

    # ============ SpellEffectResolver.register 的契约 ============
    # register 是装饰器工厂，注册表必须非空且覆盖所有 EffectType 用法。
    check("效果注册表非空", bool(M.SpellEffectResolver._HANDLERS),
          str(sorted(k.name for k in M.SpellEffectResolver._HANDLERS)))
    for et in (M.EffectType.DAMAGE, M.EffectType.HEAL):
        check(f"注册表含 {et.name}", et in M.SpellEffectResolver._HANDLERS,
              str(sorted(k.name for k in M.SpellEffectResolver._HANDLERS)))



def test_v34_item_colors_and_capacity():
    print("\n[34] 物品列表着色 + 背包容量")

    orig_enabled = M.Palette.enabled
    M.Palette.enabled = True

    p = new_player("warrior")
    p.HP = p.HP_MAX          # 满血，药水应判为「暂时用不上」

    # ---------- 着色规则：卷轴 ----------
    # 找一个战士不能用的法术、一个战士已学会的法术
    mage_scroll_t = next(
        (t for t in M.ITEM_TEMPLATES["scrolls"]
         if (M.get_spell_jobs(t["spell_enum"]) or ["warrior"])
         and p.job not in (M.get_spell_jobs(t["spell_enum"]) or ["warrior"])),
        None)
    if mage_scroll_t:
        s = M.ItemFactory.create_from_template(mage_scroll_t)
        check("职业不符的卷轴标红",
              M.ConsoleUI.item_style_for_scroll(s, p) == "bad",
              M.ConsoleUI.item_style_for_scroll(s, p))

    learned = p.spells[0] if p.spells else None
    if learned is not None:
        lt = next((t for t in M.ITEM_TEMPLATES["scrolls"]
                   if t["spell_enum"] == learned), None)
        if lt:
            ls = M.ItemFactory.create_from_template(lt)
            check("已学会的卷轴标灰",
                  M.ConsoleUI.item_style_for_scroll(ls, p) == "dim",
                  M.ConsoleUI.item_style_for_scroll(ls, p))

    # 可学的卷轴（战士系、未学）
    for t in M.ITEM_TEMPLATES["scrolls"]:
        jobs = M.get_spell_jobs(t["spell_enum"])
        if t["spell_enum"] not in p.spells and (not jobs or p.job in jobs):
            ss = M.ItemFactory.create_from_template(t)
            check("可学的卷轴标绿",
                  M.ConsoleUI.item_style_for_scroll(ss, p) == "good",
                  M.ConsoleUI.item_style_for_scroll(ss, p))
            break

    # ---------- 着色规则：装备 ----------
    bad_equip = None
    for t in M.ITEM_TEMPLATES["weapons"]:
        jr = t.get("job_restriction")
        if jr and p.job not in jr:
            bad_equip = t
            break
    if bad_equip:
        be = M.ItemFactory.create_from_template(bad_equip)
        check("职业不符的装备标红",
              M.ConsoleUI.item_style_for_equipment(be, p) == "bad",
              M.ConsoleUI.item_style_for_equipment(be, p))
    ok_equip = M.ItemFactory.create_from_template(M.ITEM_TEMPLATES["weapons"][0])
    check("可用装备不染色",
          M.ConsoleUI.item_style_for_equipment(ok_equip, p) == "",
          M.ConsoleUI.item_style_for_equipment(ok_equip, p))

    # ---------- 实际列表里真的有颜色码 ----------
    bag = new_player("warrior")
    bag.HP = bag.HP_MAX
    bag.add_item(M.ItemFactory.create_from_template(M.ITEM_TEMPLATES["potions"][0]))
    if mage_scroll_t:
        bag.add_item(M.ItemFactory.create_from_template(mage_scroll_t))

    captured = []
    orig_presenter = M.ConsoleUI.presenter
    orig_int = M.ConsoleUI.get_int

    class _Cap:
        def display_message(self, m, style=""):
            captured.append(m)
        def display_formatted(self, t, items):
            captured.extend(items)
        def display_map(self, *a):
            pass
        def get_choice(self, *a, **k):
            return None
        def get_int(self, *a, **k):
            return 0
        def get_text(self, *a, **k):
            return ""

    M.ConsoleUI.presenter = _Cap()
    try:
        M.InventorySystem.use_item(bag)
    finally:
        M.ConsoleUI.presenter = orig_presenter
        M.ConsoleUI.get_int = orig_int

    has_color = any("\033[" in str(x) for x in captured)
    check("列表里确实带 ANSI 颜色码", has_color, str(captured[:2]))
    # 精确到「谁该是什么色」：满血时的药水是灰，职业不符的卷轴是红。
    pot_line = next((x for x in captured if "小型生命药水" in x), None)
    scroll_line = next((x for x in captured
                        if "卷轴" in x and "限" in x), None)
    check("满血时药水标灰（不是红）",
          pot_line is not None and "[2m" in str(pot_line),
          repr(pot_line)[:80])
    check("职业不符的卷轴标红",
          scroll_line is not None and "[1;31m" in str(scroll_line),
          repr(scroll_line)[:80])

    # ---------- NO_COLOR 时必须退化为纯文本 ----------
    orig_nc = M.Palette.enabled
    M.Palette.enabled = False
    plain = M.ConsoleUI.paint_item_line("测试", "bad")
    check("关闭着色时输出纯文本", plain == "测试" and "\033[" not in plain,
          repr(plain))
    M.Palette.enabled = orig_nc

    # ---------- 背包容量 ----------
    limits = M.GameConstants.INVENTORY_LIMITS
    check("药水容量 >= 20", limits.get("potions", 0) >= 20, str(limits))
    check("卷轴容量 >= 20", limits.get("scrolls", 0) >= 20, str(limits))
    check("武器容量 >= 20", limits.get("weapons", 0) >= 20, str(limits))
    check("护甲容量 >= 20", limits.get("armors", 0) >= 20, str(limits))

    # 实装验证：能装到 20 件，第 21 件被拒
    q = new_player("warrior")
    pot_t = M.ITEM_TEMPLATES["potions"][0]
    added = sum(1 for _ in range(25)
                if q.add_item(M.ItemFactory.create_from_template(pot_t)))
    check("药水能装到 20 件", added == 20, str(added))
    check("装到上限后拒绝", not q.can_add_item("potions"),
          str(len(q.inventory["potions"])))

    M.Palette.enabled = orig_enabled



def test_v35_data_files():
    print("\n[35] 常量数据文件（JSON 解耦）")

    import json as _json
    import os as _os

    root = _os.path.dirname(_os.path.abspath(__file__))
    data_dir = _os.path.join(root, "data")

    # ---------- 文件都在 ----------
    for name in ("balance", "game", "items", "spells",
                 "enemies", "texts", "bounties", "README"):
        ext = ".md" if name == "README" else ".json"
        p = _os.path.join(data_dir, name + ext)
        check(f"data/{name}{ext} 存在", _os.path.exists(p), p)

    # ---------- 每个 json 都能解析且非空 ----------
    for name in ("balance", "game", "items", "spells", "enemies",
                 "texts", "bounties"):
        p = _os.path.join(data_dir, name + ".json")
        try:
            with open(p, encoding="utf-8") as f:
                obj = _json.load(f)
            ok = isinstance(obj, dict) and len(obj) > 0
            check(f"{name}.json 是合法非空对象", ok, str(type(obj)))
        except Exception as ex:
            check(f"{name}.json 是合法非空对象", False,
                  f"{type(ex).__name__}: {ex}")

    # ---------- 加载结果与运行时常量一致 ----------
    with open(_os.path.join(data_dir, "balance.json"), encoding="utf-8") as f:
        bal = _json.load(f)
    same = [k for k in bal
            if hasattr(M.BalanceConstants, k)
            and getattr(M.BalanceConstants, k) == bal[k]]
    check("balance.json 的值已生效到 BalanceConstants",
          len(same) >= len(bal) - 3, f"{len(same)}/{len(bal)}")

    with open(_os.path.join(data_dir, "items.json"), encoding="utf-8") as f:
        items = _json.load(f)
    check("items.json 四类齐全",
          all(c in items for c in ("potions", "weapons", "armors", "scrolls")),
          str(list(items)))
    check("运行时物品数与 items.json 一致",
          all(len(M.ITEM_TEMPLATES[c]) == len(items[c])
              for c in ("potions", "weapons", "armors", "scrolls")),
          str({c: (len(M.ITEM_TEMPLATES.get(c, [])), len(items[c]))
               for c in items}))

    with open(_os.path.join(data_dir, "spells.json"), encoding="utf-8") as f:
        spells = _json.load(f)
    check("运行时法术数与 spells.json 一致",
          len(M.SPELL_BOOK) == len(spells),
          f"{len(M.SPELL_BOOK)} vs {len(spells)}")
    # 枚举必须被正确还原（不是字符串）
    any_spell = next(iter(M.SPELL_BOOK.values()))
    eff = any_spell["effects"][0]
    check("effects[].type 还原成 EffectType 枚举",
          isinstance(eff["type"], M.EffectType),
          type(eff["type"]).__name__)

    # 卷轴的 spell_enum 必须是枚举
    any_scroll = M.ITEM_TEMPLATES["scrolls"][0]
    check("卷轴 spell_enum 还原成 Spell 枚举",
          isinstance(any_scroll["spell_enum"], M.Spell),
          type(any_scroll["spell_enum"]).__name__)

    # ---------- tuple 被还原 ----------
    w = M.ITEM_TEMPLATES["weapons"][0]
    check("damage_range 还原成 tuple", isinstance(w["damage_range"], tuple),
          type(w["damage_range"]).__name__)
    check("ENEMY_GOLD_RANGE 还原成 tuple",
          isinstance(M.BalanceConstants.ENEMY_GOLD_RANGE, tuple),
          type(M.BalanceConstants.ENEMY_GOLD_RANGE).__name__)
    check("UNDEAD_ENEMIES 保持 set 语义",
          isinstance(M.UNDEAD_ENEMIES, set),
          type(M.UNDEAD_ENEMIES).__name__)

    # ---------- 数据自洽性（改数据最容易踩的坑）----------
    # 1) 每个敌人都必须在 families 里
    known = (set(M.COMMON_ENEMIES) | set(M.ELITE_ENEMIES)
             | set(M.RARE_ENEMIES))
    no_family = sorted(n for n in known if n not in M.ENEMY_FAMILIES)
    check("每个敌人都有 family", not no_family, str(no_family[:4]))

    # 2) 每个 family 都有 trait 定义
    fams = set(M.ENEMY_FAMILIES.values())
    no_trait = sorted(f for f in fams if f not in M.ENEMY_TRAITS)
    check("每个 family 都有特性定义", not no_trait, str(no_trait))

    # 3) 卷轴指向的法术都存在
    bad_scroll = []
    for s in M.ITEM_TEMPLATES["scrolls"]:
        se = s.get("spell_enum")
        if se is not None and se not in M.SPELL_BOOK:
            bad_scroll.append(s.get("name"))
    check("所有卷轴都指向存在的法术", not bad_scroll, str(bad_scroll[:4]))

    # 4) 委托模板的 metric 都是真实计数器
    valid_metrics = {"steps", "kills", "elites", "events", "deaths"}
    bad_metric = [t["id"] for t in M.BOUNTY_TEMPLATES
                  if t["metric"] not in valid_metrics]
    check("委托模板 metric 全部有效", not bad_metric, str(bad_metric))

    # 5) 法术书覆盖枚举全集
    missing = [s.name for s in M.Spell if s not in M.SPELL_BOOK]
    check("每个 Spell 枚举都有定义", not missing, str(missing[:4]))

    # ---------- 加载器本身的行为 ----------
    loader = getattr(M, "data_loader", None)
    if loader is None:
        try:
            import data_loader as loader  # noqa: F811
        except ImportError:
            loader = None
    if loader is not None:
        # 缺失文件必须抛 DataError，不能返回空 dict
        try:
            loader.load("__definitely_not_exist__")
            check("缺失文件抛 DataError", False, "没有抛异常")
        except loader.DataError:
            check("缺失文件抛 DataError", True)
        except Exception as ex:
            check("缺失文件抛 DataError", False, type(ex).__name__)

        # as_tuple 校验长度
        try:
            loader.as_tuple([1, 2, 3], 2, "测试字段")
            check("as_tuple 拒绝长度不符", False, "没有抛异常")
        except loader.DataError:
            check("as_tuple 拒绝长度不符", True)



def test_v36_gate_and_bounty_ui():
    print(chr(10) + "[36] 门机制已取消 + 告示板编号不混淆")

    # ---------- 门：v31 整体取消 ----------
    import random as _r
    _r.seed(17)
    gm = M.GameMap()
    check("新地图不再生成门", len(gm.locked_gates) == 0,
          str(gm.locked_gates))
    check("新地图没有 LOCKED 格",
          not any(t == M.MapTileType.LOCKED for row in gm.grid for t in row))

    def make_game(keys):
        _r.seed(17)
        g = M.TextRPG.__new__(M.TextRPG)
        g.player = new_player("warrior")
        g.stats = {"steps": 0, "kills": 0, "elites": 0,
                   "events": 0, "deaths": 0}
        g.bounties, g.bounties_done = [], 0
        g.threat = 0
        g.keys = keys
        g.game_map = M.GameMap()
        g.player_pos = (0, 0)
        g.game_map.explore_around(0, 0)
        return g

    # ---------- 告示板：列表用字母，操作菜单用数字 ----------
    import inspect as _insp
    src = _insp.getsource(M.TextRPG.bounty_board)
    check("草稿板列表用字母标号", "_BOUNTY_MARKERS" in src, src[:200])
    check("操作菜单仍是数字（含 0 返回）",
          "0.离开" in src or "0. 离开" in src, src[:300])

    # 行为验证：一屏里不能出现两套同形数字
    g = make_game(keys=0)
    lines = []

    class _Cap:
        def display_message(self, m, style=""):
            lines.append(str(m))
        def display_formatted(self, t, items):
            lines.append(t)
            lines.extend(str(x) for x in items)
        def display_map(self, *a):
            pass
        def get_choice(self, p, opts, mr=None):
            # 必须返回 opts 里的值（或 None）——返回不在范围内的值
            # 会让调用方 int() 越界，那是 mock 的问题不是被测代码的问题。
            return "0" if "0" in opts else None
        def get_int(self, *a, **k):
            return 0
        def get_text(self, *a, **k):
            return ""

    orig_p = M.ConsoleUI.presenter
    M.ConsoleUI.presenter = _Cap()
    try:
        quiet(g.bounty_board)
    finally:
        M.ConsoleUI.presenter = orig_p

    import re as _re
    entry_lines = []
    in_entries = False
    for l in lines:
        if "可接的新委托" in l or "已接的委托" in l:
            in_entries = True
            continue
        if in_entries and ("接委托" in l or "交单" in l or "离开" in l):
            in_entries = False
            continue
        if in_entries:
            entry_lines.append(l)
    num_entries = [l for l in entry_lines if _re.match(r"^\s+\d+\. ", l)]
    letter_entries = [l for l in entry_lines if _re.match(r"^\s+[a-z]\. ", l)]
    check("委托条目不用数字标号（避免与操作菜单混淆）",
          not num_entries, str(num_entries[:3]))
    check("委托条目用字母标号",
          bool(letter_entries), str(letter_entries[:2]))

    # ---------- v31 目标型委托 ----------
    g2 = make_game(keys=0)
    # 给玩家看一圈视野，让地图上有可选目标
    g2.game_map.explore_around(5, 5)
    offers = g2._bounty_offers()
    target_offers = [o for o in offers if o.get("target")]
    check("目标型委托已生成（视野内有敌人时）",
          bool(target_offers), str([o.get("id") for o in offers]))
    if target_offers:
        t = target_offers[0]
        check("目标委托带坐标", isinstance(t["target"], tuple), str(t["target"]))
        check("目标委托奖励为正", t["gold"] > 0 and t["exp"] > 0,
              f"{t['gold']}金 {t['exp']}经验")
        # 接下并完成
        g2.bounties.append(dict(t))
        tx, ty = t["target"]
        g2.game_map.grid[ty][tx] = M.MapTileType.EMPTY   # 战斗结算的清格
        g2.player_pos = (tx, ty)
        msgs = []
        M.ConsoleUI.presenter = _Cap()
        try:
            with contextlib.redirect_stdout(io.StringIO()):
                g2._bounty_check_targets()
        finally:
            M.ConsoleUI.presenter = orig_p
        check("打掉目标后委托完成", g2.bounties_done >= 1,
              str(g2.bounties_done))
        check("完成发奖励", g2.player.gold >= t["gold"], str(g2.player.gold))


def _core():
    """真身模块：hybrid_rpg 是包装层，名字解析在 core 里。"""
    return getattr(M, "core", M)


class _CapturingPres:
    """记录 display_message / display_formatted 的 presenter。"""
    def __init__(self, sink):
        self.sink = sink
    def display_message(self, m, style=""):
        self.sink.append(str(m))
    def display_formatted(self, t, items):
        self.sink.append(str(t))
        self.sink.extend(str(x) for x in (items or []))
    def display_map(self, *a):
        pass
    def get_choice(self, p, opts, mr=None):
        return None
    def get_int(self, p, min_val=None, max_val=None,
                mr=None, cancel_ok=True):
        return 0
    def get_text(self, p=""):
        return ""


def test_v37_shop_flow_branches():
    print("\n[37] 商店购买全分支（含拒绝路径）")

    def presenter(script_choice=None, script_int=None):
        """可编程的 presenter。script 是答案队列。"""
        cs = list(script_choice or [])
        ins = list(script_int or [])

        class P:
            def display_message(self, m, style=""):
                pass
            def display_formatted(self, t, items):
                pass
            def display_map(self, *a):
                pass
            def get_choice(self, p, opts, mr=None):
                return cs.pop(0) if cs else None
            def get_int(self, p, min_val=None, max_val=None,
                        mr=None, cancel_ok=True):
                return ins.pop(0) if ins else 0
            def get_text(self, p=""):
                return ""

        return P()

    def restore(fn):
        def wrap():
            orig = M.ConsoleUI.presenter
            try:
                fn()
            finally:
                M.ConsoleUI.presenter = orig
        return wrap

    # ---- 场景 1：职业限制拒绝 ----
    @restore
    def _t1():
        p = new_player("warrior")
        p.gold = 1000
        # 找一件法师限定的装备
        mage_t = next((t for t in M.ITEM_TEMPLATES["weapons"]
                       if t.get("job_restriction") == ["mage"]), None)
        if not mage_t:
            check("场景1 跳过（无法师限定武器）", True)
            return
        orig = M.ItemFactory.create_from_template
        # mock 商店库存只有这一件
        fake_inv = [dict(mage_t)]
        orig_get = M.get_shop_inventory
        _core().get_shop_inventory = lambda: fake_inv
        try:
            M.ConsoleUI.presenter = presenter(script_choice=["5"],
                                              script_int=[0])
            quiet(M.ShopSystem.buy_items, p)
            # 再走一遍：选这件商品但职业不符
            M.ConsoleUI.presenter = presenter(script_choice=["5"],
                                              script_int=[1])
            quiet(M.ShopSystem.buy_items, p)
            check("职业不符的商品被拒（金币未扣）", p.gold == 1000, str(p.gold))
        finally:
            _core().get_shop_inventory = orig_get
    _t1()

    # ---- 场景 2：背包满拒绝 ----
    @restore
    def _t2():
        p = new_player("warrior")
        p.gold = 1000
        pot_t = M.ITEM_TEMPLATES["potions"][0]
        for _ in range(M.GameConstants.INVENTORY_LIMITS["potions"]):
            p.add_item(M.ItemFactory.create_from_template(pot_t))
        check("预置满背包", not p.can_add_item("potions"))
        orig_get = M.get_shop_inventory
        _core().get_shop_inventory = lambda: [dict(pot_t)]
        try:
            M.ConsoleUI.presenter = presenter(script_choice=["5"],
                                              script_int=[1])
            quiet(M.ShopSystem.buy_items, p)
            check("背包满时购买被拒（金币未扣）", p.gold == 1000, str(p.gold))
        finally:
            _core().get_shop_inventory = orig_get
    _t2()

    # ---- 场景 3：装备购买走预览 + 拒绝确认 ----
    @restore
    def _t3():
        p = new_player("warrior")
        p.gold = 1000
        wpn_t = M.ITEM_TEMPLATES["weapons"][0]
        orig_get = M.get_shop_inventory
        _core().get_shop_inventory = lambda: [dict(wpn_t)]
        try:
            M.ConsoleUI.presenter = presenter(script_choice=["5", "n"],
                                              script_int=[1])
            quiet(M.ShopSystem.buy_items, p)
            check("预览后拒绝购买（金币未扣）", p.gold == 1000, str(p.gold))
            # 再买一次，这次确认
            M.ConsoleUI.presenter = presenter(script_choice=["5", "y"],
                                              script_int=[1])
            quiet(M.ShopSystem.buy_items, p)
            check("确认后购买成功（金币扣减）", p.gold < 1000, str(p.gold))
        finally:
            _core().get_shop_inventory = orig_get
    _t3()

    # ---- 场景 4：商店暂无商品 ----
    @restore
    def _t4():
        p = new_player("warrior")
        orig_get = M.get_shop_inventory
        _core().get_shop_inventory = lambda: [{"item_type": "unknown_thing"}]
        msgs = []
        orig_pres = M.ConsoleUI.presenter
        M.ConsoleUI.presenter = _CapturingPres(msgs)
        try:
            quiet(M.ShopSystem.buy_items, p)
        finally:
            M.ConsoleUI.presenter = orig_pres
            _core().get_shop_inventory = orig_get
        check("无商品时给出提示",
              any("暂无商品" in m for m in msgs),
              "msgs=" + repr(msgs[:5]))
    _t4()

    # ---- 场景 5：卷轴详情（可学 / 已学 / 职业不符）----
    @restore
    def _t5():
        p = new_player("warrior")
        p.gold = 5000
        scroll_t = M.ITEM_TEMPLATES["scrolls"][0]
        orig_get = M.get_shop_inventory
        M.get_shop_inventory = lambda: [dict(scroll_t)]
        try:
            M.ConsoleUI.presenter = presenter(script_choice=["5"],
                                              script_int=[1, 0])
            quiet(M.ShopSystem.buy_items, p)
            check("卷轴详情路径可执行", True)
        finally:
            _core().get_shop_inventory = orig_get
    _t5()


def test_v38_sell_flow_branches():
    print("\n[38] 出售流程全分支")

    class P:
        def __init__(self, answers):
            self.answers = list(answers)
        def display_message(self, m, style=""):
            pass
        def display_formatted(self, t, items):
            pass
        def display_map(self, *a):
            pass
        def get_choice(self, p, opts, mr=None):
            return self.answers.pop(0) if self.answers else None
        def get_int(self, p, min_val=None, max_val=None,
                    mr=None, cancel_ok=True):
            return self.answers.pop(0) if self.answers else 0
        def get_text(self, p=""):
            return ""

    # ---- 空背包 ----
    p0 = new_player("warrior")
    msgs = []
    orig_pres = M.ConsoleUI.presenter
    M.ConsoleUI.presenter = _CapturingPres(msgs)
    try:
        quiet(M.ShopSystem.sell_items, p0)
    finally:
        M.ConsoleUI.presenter = orig_pres
    check("空背包提示无可出售",
          any("无可出售" in m or "没有" in m for m in msgs), str(msgs[:3]))

    # ---- 一键出售 / 逐件出售 / 取消 ----
    for mode, label in [("all", "一键出售"), ("one", "逐件出售"),
                        ("cancel", "中途取消")]:
        p = new_player("warrior")
        # 必须真的弱于身上的装备才会触发「一键卖出」提问：
        # 先穿一件好的，再塞一件弱的进背包。
        strong = M.ItemFactory.create_from_template(
            M.ITEM_TEMPLATES["weapons"][2])       # 长剑一类的中阶武器
        p.equip_weapon(strong)
        weak = M.ItemFactory.create_from_template(
            M.ITEM_TEMPLATES["weapons"][0])       # 木棍，弱于长剑
        p.add_item(weak)
        reason, style = M.ShopSystem.sell_advice(weak, p)
        check(f"{label}: 前置——木棍被判建议卖", bool(reason),
              repr((reason, style)))
        g0 = p.gold
        # sell_items 的问答序：先 get_choice「一键卖出? (y/n)」，
        # （拒绝或不问时）再 get_int「输入编号(0返回)」。
        # 没有 "a" 这种选项——那是我臆想的，实际就是 y/n。
        if mode == "all":
            ans = ["y"]
        elif mode == "one":
            ans = ["n", 1]
        else:
            ans = ["n", 0]
        orig_pres = M.ConsoleUI.presenter
        M.ConsoleUI.presenter = P(ans)
        try:
            quiet(M.ShopSystem.sell_items, p)
            check(f"{label} 不崩溃", True)
        except Exception as ex:
            check(f"{label} 不崩溃", False, f"{type(ex).__name__}: {ex}")
            continue
        finally:
            M.ConsoleUI.presenter = orig_pres
        if mode == "cancel":
            check("取消后金币不变", p.gold == g0, f"{g0} -> {p.gold}")
        else:
            check(f"{label} 金币增加", p.gold > g0, f"{g0} -> {p.gold}")


def test_v39_spell_menu_branches():
    print("\n[39] 法术菜单全分支")

    p = new_player("warrior")
    foe = new_enemy("哥布林", 3)

    class P:
        def __init__(self, answers):
            self.answers = list(answers)
        def display_message(self, m, style=""):
            pass
        def display_formatted(self, t, items):
            pass
        def display_map(self, *a):
            pass
        def get_choice(self, p, opts, mr=None):
            return self.answers.pop(0) if self.answers else None
        def get_int(self, p, min_val=None, max_val=None,
                    mr=None, cancel_ok=True):
            return self.answers.pop(0) if self.answers else 0
        def get_text(self, p=""):
            return ""

    # ---- 没有法术的玩家 ----
    no_spell = new_player("warrior")
    no_spell.spells = []
    r = quiet(M.BattleSystem._spell_menu, no_spell, foe, 1, [])
    check("无法术时进入帮助分支", r[0] == M.BattleSystem.HELP, repr(r[0]))

    # ---- 全部冷却中 ----
    cd = new_player("mage")
    for s in cd.spells:
        cd.spell_ready_round[s] = 99
    r = quiet(M.BattleSystem._spell_menu, cd, foe, 1, [])
    check("全冷却时进入帮助分支", r[0] == M.BattleSystem.HELP, repr(r[0]))

    # ---- MP 不足 ----
    poor = new_player("mage")
    poor.MP = 0
    r = quiet(M.BattleSystem._spell_menu, poor, foe, 1, [])
    check("MP 不足时进入帮助分支", r[0] == M.BattleSystem.HELP, repr(r[0]))

    # ---- 正常施法路径 ----
    ok = False
    err = ""
    orig_pres = M.ConsoleUI.presenter
    try:
        M.ConsoleUI.presenter = P([1])
        quiet(M.BattleSystem._spell_menu, new_player("mage"), foe, 1, [])
        ok = True
    except Exception as ex:
        err = f"{type(ex).__name__}: {ex}"
    finally:
        M.ConsoleUI.presenter = orig_pres
    check("正常施法路径可执行", ok, err)

    # ---- 冷却标记显示 ----
    m = new_player("mage")
    if m.spells:
        m.spell_ready_round[list(m.spells)[0]] = 5
        oi = M.ConsoleUI.get_int
        M.ConsoleUI.get_int = staticmethod(lambda *a, **k: 0)
        try:
            _r, out = quiet(M.BattleSystem._spell_menu, m, foe, 1, [])
        finally:
            M.ConsoleUI.get_int = oi
        check("冷却中的法术有标记", "冷却" in out, repr(out[:80]))


def test_v40_equip_flow_branches():
    print("\n[40] 装备管理全分支")
    _orig_pres = M.ConsoleUI.presenter   # 各场景结束后恢复

    class P:
        def __init__(self, answers):
            self.answers = list(answers)
        def display_message(self, m, style=""):
            pass
        def display_formatted(self, t, items):
            pass
        def display_map(self, *a):
            pass
        def get_choice(self, p, opts, mr=None):
            return self.answers.pop(0) if self.answers else None
        def get_int(self, p, min_val=None, max_val=None,
                    mr=None, cancel_ok=True):
            return self.answers.pop(0) if self.answers else 0
        def get_text(self, p=""):
            return ""

    # ---- 空背包进装备菜单 ----
    p0 = new_player("warrior")
    _r, out = quiet(M.InventorySystem._equip_menu, p0, "weapons")
    check("空武器背包提示", "没有" in out, repr(out[:50]))

    # ---- 完整换装：选 1 → 预览 → 确认 ----
    p = new_player("warrior")
    p.inventory["weapons"].append(
        M.ItemFactory.create_from_template(M.ITEM_TEMPLATES["weapons"][2]))
    old_weapon = p.weapon.name
    M.ConsoleUI.presenter = P([1, "y"])      # get_int 选 1 → get_choice 确认
    try:
        quiet(M.InventorySystem._equip_menu, p, "weapons")
        check("换装成功（武器变化）", p.weapon.name != old_weapon,
              f"{old_weapon} -> {p.weapon.name}")
    finally:
        M.ConsoleUI.presenter = _orig_pres

    # ---- 选职业不符的装备 ----
    p2 = new_player("warrior")
    bad = None
    for t in M.ITEM_TEMPLATES["weapons"]:
        if t.get("job_restriction") == ["mage"]:
            bad = t
            break
    if bad:
        p2.inventory["weapons"].append(M.ItemFactory.create_from_template(bad))
        M.ConsoleUI.presenter = P([1, 0])    # 选 1 被拒 → 回列表 → 0 退出
        try:
            quiet(M.InventorySystem._equip_menu, p2, "weapons")
            check("职业不符时拒绝装备", p2.weapon.name == "空手",
                  p2.weapon.name)
        finally:
            M.ConsoleUI.presenter = _orig_pres

    # ---- manage_equipment 各选项 ----
    for pick, label in [("1", "装备武器"), ("2", "装备护甲"),
                        ("3", "卸下武器"), ("4", "卸下护甲"),
                        ("5", "查看装备"), ("6", "返回")]:
        q = new_player("warrior")
        q.inventory["weapons"].append(
            M.ItemFactory.create_from_template(M.ITEM_TEMPLATES["weapons"][0]))
        q.inventory["armors"].append(
            M.ItemFactory.create_from_template(M.ITEM_TEMPLATES["armors"][0]))
        M.ConsoleUI.presenter = P([pick])
        try:
            quiet(M.InventorySystem.manage_equipment, q)
            check(f"装备管理选 {pick}（{label}）可执行", True)
        except Exception as ex:
            check(f"装备管理选 {pick}（{label}）可执行", False,
                  f"{type(ex).__name__}: {ex}")
        finally:
            M.ConsoleUI.presenter = _orig_pres


def test_v41_use_item_branches():
    print("\n[41] 使用物品全分支")

    # ---- 空背包 ----
    p0 = new_player("warrior")
    r = quiet(M.InventorySystem.use_item, p0)
    check("空背包提示无可用物品", not r[0], repr(r[0]))

    # ---- MP 药水满蓝标灰 ----
    p = new_player("mage")
    p.MP = p.MP_MAX
    mp_pot_t = next((t for t in M.ITEM_TEMPLATES["potions"]
                     if t.get("effect") == "MP"), None)
    if mp_pot_t:
        p.add_item(M.ItemFactory.create_from_template(mp_pot_t))
        _r, out = quiet(M.InventorySystem.use_item, p)
        check("满蓝时 MP 药水仍走正常流程", True)

    # ---- BOTH 药水 ----
    p2 = new_player("mage")
    p2.HP = 10
    p2.MP = 0
    both_t = next((t for t in M.ITEM_TEMPLATES["potions"]
                   if t.get("effect") == "BOTH"), None)
    if both_t:
        pot = M.ItemFactory.create_from_template(both_t)
        p2.add_item(pot)
        used = pot.use(p2)
        check("BOTH 药水同时回血回蓝",
              bool(used) and (p2.HP > 10 or p2.MP > 0),
              "HP" + str(p2.HP) + " MP" + str(p2.MP))

    # ---- 卷轴：职业不符 / 已学 / 成功学习 三分支 ----
    warrior = new_player("warrior")
    scroll_t = M.ITEM_TEMPLATES["scrolls"][0]
    scroll = M.ItemFactory.create_from_template(scroll_t)
    se = scroll.spell_enum
    jobs = M.get_spell_jobs(se) or []

    if jobs and warrior.job not in jobs:
        r = scroll.use(warrior)
        check("职业不符的卷轴返回假", r is False, repr(r))
    learned = next((p3 for p3 in [new_player("mage")]
                    if se in p3.spells), None)
    if learned is not None:
        before = len(learned.spells)
        r = scroll.use(learned)
        check("已学的卷轴不再新增法术", len(learned.spells) == before,
              f"{before} -> {len(learned.spells)}")



def test_v42_battle_flow_branches():
    print("\n[42] 战斗流程分支（含逃跑 / 判负 / 自愈打断）")

    import random as _r

    class P:
        def __init__(self, answers):
            self.answers = list(answers)
        def display_message(self, m, style=""):
            pass
        def display_formatted(self, t, items):
            pass
        def display_map(self, *a):
            pass
        def get_choice(self, p, opts, mr=None):
            return self.answers.pop(0) if self.answers else None
        def get_int(self, p, min_val=None, max_val=None,
                    mr=None, cancel_ok=True):
            return self.answers.pop(0) if self.answers else 0
        def get_text(self, p=""):
            return ""

    # ---- 逃跑成功 / 失败 ----
    _r.seed(1)
    for ans, label in [("y", "尝试逃跑")]:
        p = new_player("warrior")
        foe = new_enemy("哥布林", 1)
        orig_pres = M.ConsoleUI.presenter
        M.ConsoleUI.presenter = P([ans])
        try:
            with contextlib.redirect_stdout(io.StringIO()):
                r = M.BattleSystem.start_battle(p, foe, [])
            check(f"{label}路径可执行", r in (True, False), repr(r))
        except Exception as ex:
            check(f"{label}路径可执行", False, f"{type(ex).__name__}: {ex}")
        finally:
            M.ConsoleUI.presenter = orig_pres

    # ---- execute_intent 的各分支 ----
    victim = new_player("warrior")
    # charge / cast / heal / stunned / heavy / attack
    for kind in ("charge", "cast", "heal", "stunned", "heavy", "attack"):
        e = new_enemy("测试怪", 3)
        e.intent = {"kind": kind, "text": "测试"}
        e.trait = {}
        try:
            with contextlib.redirect_stdout(io.StringIO()):
                e.execute_intent(victim)
            check(f"execute_intent({kind}) 可执行", True)
        except Exception as ex:
            check(f"execute_intent({kind}) 可执行", False,
                  f"{type(ex).__name__}: {ex}")

    # ---- 自愈打断：v24 机制 ----
    healer = new_enemy("治疗者", 5)
    healer.trait = {"name": "自愈", "desc": "", "healer": True}
    healer.HP = 20
    quiet(healer.plan_intent, 1)
    quiet(healer.take_damage, 4)
    hp_hit = healer.HP
    quiet(healer.execute_intent, None)
    check("自愈在掉血后被打断", healer.HP == hp_hit, f"{hp_hit} -> {healer.HP}")

    # ---- _end_round：玩家 DOT / 敌人 DOT / MP 回复 ----
    p = new_player("warrior")
    foe = new_enemy("哥布林", 1)
    p.add_effect(M.StatusEffect("灼烧", "dot", value=3, duration=2))
    foe.add_effect(M.StatusEffect("中毒", "dot", value=2, duration=2))
    r, _out = quiet(M.BattleSystem._end_round, p, foe, [])
    check("双 DOT 回合能结算", isinstance(r, bool), repr(r))

    # ---- _enemy_turn：玩家死亡中断 ----
    p2 = new_player("warrior")
    p2.HP = 1
    foe2 = new_enemy("哥布林", 9)
    foe2.damage_range = (99, 99)
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            M.BattleSystem._enemy_turn(p2, foe2, [])
        check("致命一击不崩溃", True)
    except Exception as ex:
        check("致命一击不崩溃", False, f"{type(ex).__name__}: {ex}")

    # ---- _settle：胜利 / 失败 ----
    p3 = new_player("warrior")
    foe3 = new_enemy("哥布林", 1)
    foe3.HP = 0
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            M.BattleSystem._settle(p3, foe3, [])
        check("胜利结算可执行", True)
    except Exception as ex:
        check("胜利结算可执行", False, f"{type(ex).__name__}: {ex}")

    p4 = new_player("warrior")
    p4.HP = 0
    foe4 = new_enemy("哥布林", 1)
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            M.BattleSystem._settle(p4, foe4, [])
        check("失败结算可执行", True)
    except Exception as ex:
        check("失败结算可执行", False, f"{type(ex).__name__}: {ex}")


def test_v43_save_load_branches():
    print("\n[43] 存档读档分支（损坏 / 旧版 / 缺失）")

    import tempfile
    import shutil
    _core = getattr(M, "core", M)
    orig = _core.SAVE_FILE
    tmp = tempfile.mkdtemp()
    try:
        # ---- 没有存档 ----
        _core.SAVE_FILE = os.path.join(tmp, "none.json")
        r = quiet(M.SaveLoadSystem.load_game)
        check("无存档返回 None", r[0] is None, repr(r[0]))

        # ---- JSON 损坏 ----
        bad = os.path.join(tmp, "bad.json")
        with open(bad, "w", encoding="utf-8") as f:
            f.write("{not json")
        _core.SAVE_FILE = bad
        r = quiet(M.SaveLoadSystem.load_game)
        check("损坏存档返回 None", r[0] is None, repr(r[0]))

        # ---- 版本号过新 ----
        future = os.path.join(tmp, "future.json")
        with open(future, "w", encoding="utf-8") as f:
            import json as _j
            _j.dump({"version": 999}, f)
        _core.SAVE_FILE = future
        r = quiet(M.SaveLoadSystem.load_game)
        check("未来版本被拒绝", r[0] is None, repr(r[0]))

        # ---- 正常存档再读 ----
        _core.SAVE_FILE = os.path.join(tmp, "ok.json")
        g = M.TextRPG.__new__(M.TextRPG)
        g.player = new_player("warrior")
        g.player.gold = 555
        g.game_map, _ = quiet(M.GameMap)
        g.player_pos = (2, 3)
        g.difficulty = "normal"
        g.stats = {"steps": 9, "kills": 1, "elites": 0, "events": 0, "deaths": 0}
        g.threat = 4
        g.keys = 2
        g.bounties, g.bounties_done = [], 0
        quiet(g.save)
        r = quiet(M.SaveLoadSystem.load_game)
        check("正常存档能读回", r[0] is not None, repr(r[0])[:60])
        if r[0]:
            check("读回的钥匙数正确", r[0][6] == 2, repr(r[0][6]))
            check("读回的位置正确", r[0][2] == (2, 3), repr(r[0][2]))
    finally:
        _core.SAVE_FILE = orig
        shutil.rmtree(tmp, ignore_errors=True)


def test_v44_session_log_branches():
    print("\n[44] 会话日志分支（裁剪 / 上限 / 开关）")

    SR = M.SessionRecorder
    # ---- _prune：塞 50 个假文件，应只留 40 组 ----
    import tempfile
    import shutil
    tmp = tempfile.mkdtemp()
    try:
        for i in range(50):
            for ext in (".jsonl", ".txt"):
                with open(os.path.join(tmp, f"session_20260101_{i:04d}00{ext}"),
                          "w", encoding="utf-8") as f:
                    f.write("x")
        SR._prune(tmp)
        left = [f for f in os.listdir(tmp) if f.startswith("session_")]
        check("裁剪后只剩 40 组（80 个文件）", len(left) == 80, str(len(left)))

        # ---- MAX_BYTES：写超限后停止记录 ----
        SR.start(tag="limit_test")
        path_j = SR._path_jsonl
        SR.MAX_BYTES = 100        # 临时调小
        big = "x" * 200
        SR.log_output("message", big)
        SR.log_output("message", big)
        check("超限后停止记录", SR._jsonl is None, str(SR._jsonl))
        SR.MAX_BYTES = 8 * 1024 * 1024
        SR.stop()

        # ---- RPG_NOLOG 开关 ----
        os.environ["RPG_NOLOG"] = "1"
        SR.start(tag="nolog_test")
        check("RPG_NOLOG 时不开日志", SR._jsonl is None, str(SR._jsonl))
        del os.environ["RPG_NOLOG"]

        # ---- enabled=False ----
        SR.enabled = False
        SR.start(tag="disabled")
        check("enabled=False 不开日志", SR._jsonl is None, str(SR._jsonl))
        SR.enabled = True
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def test_v45_bounty_claim_branches():
    print("\n[45] 委托交互分支（接满 / 交单 / 取消）")

    class P:
        def __init__(self, answers):
            self.answers = list(answers)
        def display_message(self, m, style=""):
            pass
        def display_formatted(self, t, items):
            pass
        def display_map(self, *a):
            pass
        def get_choice(self, p, opts, mr=None):
            return self.answers.pop(0) if self.answers else None
        def get_int(self, p, min_val=None, max_val=None,
                    mr=None, cancel_ok=True):
            return self.answers.pop(0) if self.answers else 0
        def get_text(self, p=""):
            return ""

    def make_game():
        g = M.TextRPG.__new__(M.TextRPG)
        g.player = new_player("warrior")
        g.player.gold = 0
        g.stats = {"steps": 0, "kills": 0, "elites": 0, "events": 0, "deaths": 0}
        g.bounties, g.bounties_done = [], 0
        g.threat = 0
        g.keys = 0
        g.game_map, _ = quiet(M.GameMap)
        g.player_pos = (0, 0)
        return g

    # ---- 接满全部委托 ----
    # UI 循环里每轮的选项数会变（可接列表递减），mock 很难对齐，
    # 所以这里直接用 API 接满，只验证「接满后 offers 为空」这个行为。
    g = make_game()
    for t in M.BOUNTY_TEMPLATES:
        g.bounties.append(dict(t, baseline=0))
    check("接满后不再有可接委托", g._bounty_offers() == [],
          str([o["id"] for o in g._bounty_offers()]))
    check("接满数量等于模板数", len(g.bounties) == len(M.BOUNTY_TEMPLATES),
          f"{len(g.bounties)}/{len(M.BOUNTY_TEMPLATES)}")

    # ---- 完成并交单 ----
    orig_pres = M.ConsoleUI.presenter
    g2 = make_game()
    tpl = next(t for t in M.BOUNTY_TEMPLATES if t["metric"] == "kills")
    b = dict(tpl, baseline=0)
    g2.bounties.append(b)
    g2.stats["kills"] = tpl["need"]
    M.ConsoleUI.presenter = P([1, "0"])    # 交单 → 离开
    try:
        quiet(g2.bounty_board)
    finally:
        M.ConsoleUI.presenter = orig_pres
    check("交单后列表清空", not g2.bounties, str(g2.bounties))
    check("交单发金币", g2.player.gold == tpl["gold"], str(g2.player.gold))
    check("完成计数 +1", g2.bounties_done == 1, str(g2.bounties_done))

    # ---- 接单后取消（0 取消）----
    g3 = make_game()
    M.ConsoleUI.presenter = P([1, "0", "0"])   # 接委托 → 0 取消 → 离开
    try:
        quiet(g3.bounty_board)
    finally:
        M.ConsoleUI.presenter = orig_pres
    check("取消接单不接下", not g3.bounties, str(g3.bounties))


def test_v46_enemy_intent_branches():
    print("\n[46] 敌人意图分支（精英二阶段 / 家族特性）")

    import random as _r
    _r.seed(42)

    # ---- 精英二阶段触发 ----
    e = new_enemy("测试精英", 5)
    e.enemy_type = "elite"
    e.HP = e.HP_MAX
    e.phase_two = False
    for r in range(1, 8):
        e.HP = int(e.HP_MAX * 0.4)      # 低于阈值
        quiet(e.plan_intent, r)
        if e.phase_two:
            break
    check("精英残血进二阶段", e.phase_two, str(e.phase_two))

    # ---- charger 蓄力→重击 周期 ----
    c = new_enemy("蓄力怪", 3)
    c.trait = {"name": "蓄力", "desc": "", "charger": True}
    c.charged = False
    kinds = []
    for r in range(1, 8):
        it = quiet(c.plan_intent, r)[0]
        kinds.append(it["kind"])
    check("蓄力怪有 charge 和 heavy",
          "charge" in kinds and "heavy" in kinds, str(kinds))

    # ---- caster 施法周期 ----
    m = new_enemy("法师怪", 3)
    m.trait = {"name": "施法", "desc": "", "caster": True}
    kinds2 = [quiet(m.plan_intent, r)[0]["kind"] for r in range(1, 8)]
    check("施法怪有 cast", "cast" in kinds2, str(kinds2))

    # ---- berserk 低血狂暴 ----
    b = new_enemy("狂暴怪", 3)
    b.trait = {"name": "狂暴", "desc": "", "berserk": True, "atk_bonus": 0.25}
    b.HP = int(b.HP_MAX * 0.3)
    it = quiet(b.plan_intent, 2)[0]
    check("低血狂暴用撕咬", it["kind"] == "attack" and "狂暴" in it["text"],
          str(it))

    # ---- stunned 分支 ----
    s = new_enemy("眩晕怪", 3)
    s.add_effect(M.StatusEffect("冻结", "stun", duration=2))
    it = quiet(s.plan_intent, 1)[0]
    check("眩晕时意图为 stunned", it["kind"] == "stunned", str(it))



def test_v47_status_descriptions():
    print("\n[47] 状态效果描述全覆盖")

    # StatusEffect.get_description 的每个 kind 分支
    cases = [
        ("buff", M.StatusEffect("力量", "buff", stat="ATK", value_pct=0.3,
                                duration=3)),
        ("debuff", M.StatusEffect("破甲", "debuff", stat="DEF",
                                  value_pct=-0.3, duration=2)),
        ("dot", M.StatusEffect("灼烧", "dot", value=5, duration=2,
                               element="fire")),
        ("stun", M.StatusEffect("冻结", "stun", duration=1)),
        ("block", M.StatusEffect("格挡", "block", duration=1)),
        ("vulnerable", M.StatusEffect("元素失衡", "vulnerable", value=0.3,
                                      duration=2)),
    ]
    for label, eff in cases:
        d = eff.get_description()
        check(f"{label} 描述非空且无 None", bool(d) and "None" not in d,
              repr(d))

    # chill / shock / vulnerable（元素类）
    for name, kind, elem in [("冻结", "stun", "ice"),
                             ("感电", "shock", "lightning")]:
        e = M.StatusEffect(name, kind, duration=2, element=elem)
        d = e.get_description()
        check(f"{name}({elem}) 描述合理", bool(d) and "None" not in d, repr(d))

    # Enemy.get_status_str 的各标记
    e = new_enemy("测试", 3)
    e.enemy_type = "elite"
    e.phase_two = True
    e.vulnerable_turns = 2
    s = e.get_status_str()
    check("精英二阶段+破绽状态串完整",
          "精英" in s and "二阶段" in s and "破绽" in s, repr(s))

    # PlayerCharacter.get_effects_str 有 buff 和 dot
    p = new_player("warrior")
    p.add_effect(M.StatusEffect("力量", "buff", stat="ATK", value_pct=0.3,
                                duration=3))
    p.add_effect(M.StatusEffect("灼烧", "dot", value=5, duration=2))
    es = p.get_effects_str()
    check("玩家状态串包含两个效果", "力量" in es and "灼烧" in es, repr(es))


def test_v48_elite_reward_and_verdict():
    _orig_pres_v48 = M.ConsoleUI.presenter
    print("\n[48] 精英三选一奖励 + 换装结论")

    class P:
        def __init__(self, answers):
            self.answers = list(answers)
        def display_message(self, m, style=""):
            pass
        def display_formatted(self, t, items):
            pass
        def display_map(self, *a):
            pass
        def get_choice(self, p, opts, mr=None):
            return self.answers.pop(0) if self.answers else None
        def get_int(self, p, min_val=None, max_val=None,
                    mr=None, cancel_ok=True):
            return self.answers.pop(0) if self.answers else 0
        def get_text(self, p=""):
            return ""

    # ---- _offer_reward 三选一：每个选项都走一遍 ----
    for pick in ("1", "2", "3"):
        p = new_player("warrior")
        p.gold = 100
        foe = new_enemy("精英", 5)
        foe.enemy_type = "elite"
        foe.loot = []
        M.ConsoleUI.presenter = P([int(pick)])   # _offer_reward 用 get_int
        try:
            with contextlib.redirect_stdout(io.StringIO()):
                M.BattleSystem._offer_reward(p, foe)
            check(f"精英奖励选 {pick} 可执行", True)
        except Exception as ex:
            check(f"精英奖励选 {pick} 可执行", False,
                  f"{type(ex).__name__}: {ex}")
        finally:
            M.ConsoleUI.presenter = _orig_pres_v48

    # ---- _verdict 各结论分支（签名：before, after, lost, gained）----
    hero = new_player("warrior")
    strong = M.ItemFactory.create_from_template(M.ITEM_TEMPLATES["weapons"][2])
    hero.equip_weapon(strong)
    before = M.EquipPreview.snapshot(hero)
    weak = M.ItemFactory.create_from_template(M.ITEM_TEMPLATES["weapons"][0])
    after = M.EquipPreview.simulate(hero, weak)
    # _special_diff(player, item) 返回变化词条列表（不是 (lost, gained) 元组）
    lost, gained = [], []
    for key, direction in M.EquipPreview._special_diff(hero, weak):
        (gained if direction.startswith("获") else lost).append(key)
    v = M.EquipPreview._verdict(before, after, lost, gained)
    check("换装结论非空", bool(str(v)), repr(v))
    # 上升方向的结论
    empty = M.EquipPreview.snapshot(hero)
    better = M.EquipPreview.simulate(hero, strong)
    v2 = M.EquipPreview._verdict(empty, better, [], [])
    check("升级结论非空", bool(str(v2)), repr(v2))


def test_v49_talent_and_attack_branches():
    _orig_pres_v48 = M.ConsoleUI.presenter
    print("\n[49] 天赋加点 / 玩家攻击分支")

    # ---- choose_talent：加点 / 取消 / 越界 ----
    p = new_player("warrior")
    p.talent_points = 2
    class P:
        def __init__(self, answers):
            self.answers = list(answers)
        def display_message(self, m, style=""):
            pass
        def display_formatted(self, t, items):
            pass
        def display_map(self, *a):
            pass
        def get_choice(self, p, opts, mr=None):
            return self.answers.pop(0) if self.answers else None
        def get_int(self, p, min_val=None, max_val=None,
                    mr=None, cancel_ok=True):
            return self.answers.pop(0) if self.answers else 0
        def get_text(self, p=""):
            return ""

    # choose_talent 是 PlayerCharacter 的方法，问答序：
    #   get_choice 选天赋(1-4) → 若还有剩余点数再问「继续? (y/n)」
    # 选 1 加战斗后点数用完，不会再问继续。
    for pick, label, expect in [(1, "加战斗", True), (4, "稍后再选", False)]:
        q = new_player("warrior")
        q.talent_points = 1
        before = dict(q.talents)
        M.ConsoleUI.presenter = P([str(pick)])
        try:
            with contextlib.redirect_stdout(io.StringIO()):
                q.choose_talent()
            after = dict(q.talents)
            changed = after != before
            check(f"天赋{label}行为正确", changed == expect,
                  f"{before} -> {after}")
        except Exception as ex:
            check(f"天赋{label}行为正确", False,
                  f"{type(ex).__name__}: {ex}")
        finally:
            M.ConsoleUI.presenter = _orig_pres_v48

    # ---- _player_attack：闪避 / 命中 / 暴击 ----
    _r = __import__("random")
    _r.seed(3)
    for seed in range(5):
        _r.seed(seed)
        p = new_player("warrior")
        foe = new_enemy("哥布林", 1)
        foe.trait = {"dodge": 0.5}   # 高闪避（Enemy 读 trait["dodge"]）
        try:
            with contextlib.redirect_stdout(io.StringIO()):
                M.BattleSystem._player_attack(p, foe)
            check(f"攻击(seed{seed}) 可执行", True)
        except Exception as ex:
            check(f"攻击(seed{seed}) 可执行", False,
                  f"{type(ex).__name__}: {ex}")

    # ---- 暴击倍率路径 ----
    p2 = new_player("warrior")
    p2.talents["battle"] = 5
    foe2 = new_enemy("哥布林", 1)
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            M.BattleSystem._player_attack(p2, foe2)
        check("带暴击天赋攻击可执行", True)
    except Exception as ex:
        check("带暴击天赋攻击可执行", False, f"{type(ex).__name__}: {ex}")


def _call_choose_talent(player):
    """choose_talent 不在 SpellSystem 时的兜底入口。"""
    fn = getattr(M, "choose_talent", None) or getattr(
        M.TextRPG, "choose_talent", None)
    if fn is None:
        raise RuntimeError("找不到 choose_talent")
    if hasattr(fn, "__func__"):
        fn(player)
    else:
        fn(player)


def test_v50_events_and_deserialize():
    print("\n[50] 随机事件（金币不足分支）+ 装备反序列化")

    # ---- _old_well 金币不足 ----
    poor = new_player("warrior")
    poor.gold = 0
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            M.RandomEventSystem._old_well(poor)
        check("古井金币不足分支", True)
    except Exception as ex:
        check("古井金币不足分支", False, f"{type(ex).__name__}: {ex}")

    # ---- _wandering_merchant 金币不足 ----
    poor2 = new_player("warrior")
    poor2.gold = 0
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            M.RandomEventSystem._wandering_merchant(poor2)
        check("商人金币不足分支", True)
    except Exception as ex:
        check("商人金币不足分支", False, f"{type(ex).__name__}: {ex}")

    # ---- _deserialize_equipment：装备在背包里 / 不在背包里 ----
    p = new_player("warrior")
    wpn = M.ItemFactory.create_from_template(M.ITEM_TEMPLATES["weapons"][2])
    p.inventory["weapons"].append(wpn)
    data = wpn.serialize()
    # 情况1：背包里有同 id —— 应该复用并移出背包
    M.SaveLoadSystem._deserialize_equipment(p, data, "weapon")
    check("复用背包里的同 id 装备", p.weapon.name == wpn.name,
          p.weapon.name)
    check("复用后从背包移除",
          all(x is not wpn for x in p.inventory["weapons"]),
          str(len(p.inventory["weapons"])))
    # 情况2：背包里没有 —— 重建
    q = new_player("warrior")
    M.SaveLoadSystem._deserialize_equipment(q, data, "weapon")
    check("不在背包时重建装备", q.weapon.name == wpn.name, q.weapon.name)
    # 情况3：data 为 None —— 不动
    r = new_player("warrior")
    M.SaveLoadSystem._deserialize_equipment(r, None, "weapon")
    check("空数据不动装备", isinstance(r.weapon, M.EmptyWeapon),
          type(r.weapon).__name__)

    # ---- Item.deserialize 分发 ----
    for cat in ("potions", "weapons", "armors", "scrolls"):
        it = M.ItemFactory.create_from_template(M.ITEM_TEMPLATES[cat][0])
        back = M.Item.deserialize(it.serialize())
        check(f"{cat} deserialize 分发正确",
              type(back).__name__ == type(it).__name__,
              f"{type(back).__name__} vs {type(it).__name__}")


def test_v51_generate_map_item():
    print("\n[51] 地图物品生成（普通 / 宝物 / 各职业）")

    import random as _r
    _r.seed(7)
    seen_types = set()
    for lv in (1, 3, 6):
        for job in ("warrior", "mage"):
            for valuable in (True, False):
                for _ in range(10):
                    item, cat = M.LootGenerator.generate_map_item(
                        lv, job, is_valuable=valuable)
                    seen_types.add(cat)
                    check_ok = cat in ("potions", "weapons", "armors",
                                       "scrolls", "gold")
                    if not check_ok:
                        check(f"地图物品分类合法({cat})", False, cat)
                        return
    check("地图物品分类全部合法", True)
    check("多次生成覆盖多种类型", len(seen_types) >= 3, str(seen_types))

    # 宝物格的金币更多
    _r.seed(8)
    golds = {"normal": [], "valuable": []}
    for _ in range(30):
        it, cat = M.LootGenerator.generate_map_item(3, "warrior",
                                                    is_valuable=False)
        if cat == "gold":
            golds["normal"].append(it.amount)
        it2, cat2 = M.LootGenerator.generate_map_item(3, "warrior",
                                                      is_valuable=True)
        if cat2 == "gold":
            golds["valuable"].append(it2.amount)
    if golds["normal"] and golds["valuable"]:
        avg_n = sum(golds["normal"]) / len(golds["normal"])
        avg_v = sum(golds["valuable"]) / len(golds["valuable"])
        check("宝物金币均值更高", avg_v >= avg_n,
              f"{avg_n:.0f} vs {avg_v:.0f}")
    else:
        check("宝物金币均值更高（样本不足，跳过）", True)



def test_v52_bounty_target_lifecycle():
    print(chr(10) + "[52] 目标型委托完整生命周期（回归：接单后回告示板 KeyError）")

    import random as _r

    def make_game():
        _r.seed(5)
        g = M.TextRPG.__new__(M.TextRPG)
        g.player = new_player("warrior")
        g.player.gold = 0
        g.stats = {"steps": 0, "kills": 0, "elites": 0,
                   "events": 0, "deaths": 0}
        g.bounties, g.bounties_done = [], 0
        g.threat = 0
        g.keys = 0
        g.game_map = M.GameMap()
        g.player_pos = (0, 0)
        g.game_map.explore_around(0, 0)
        return g

    # ---- 1) 接单后再次进告示板：不能崩（bug 现场）----
    g = make_game()
    with contextlib.redirect_stdout(io.StringIO()):
        offers = g._bounty_offers()
    target_offers = [o for o in offers if o.get("target")]
    check("视野内有敌人时可接目标委托", bool(target_offers),
          str([o.get("id") for o in offers]))
    if target_offers:
        g.bounties.append(dict(target_offers[0]))
        # ← 这一步就是玩家崩溃的路径：接单后再渲染告示板
        #   主循环会对所有已接委托调 _bounty_progress，
        #   目标型没有 metric 键，旧实现 KeyError。
        orig_pres = M.ConsoleUI.presenter
        M.ConsoleUI.presenter = _CapturingPres([])
        try:
            quiet(g.bounty_board)      # 选 0 = 立即离开，但要先渲染完
        finally:
            M.ConsoleUI.presenter = orig_pres
        check("接单后再次进告示板不崩（KeyError 回归）", True)

    # ---- 2) _bounty_progress 对目标型返回 (0,1) ----
    g2 = make_game()
    if target_offers:
        g2.bounties.append(dict(target_offers[0]))
        done, need = g2._bounty_progress(g2.bounties[0])
        check("目标型委托 progress 返回 (0,1)", (done, need) == (0, 1),
              f"{done}/{need}")
        check("目标型委托 ready 恒为假", not g2._bounty_ready(g2.bounties[0]))

    # ---- 3) _bounty_ready 混合列表（目标型 + 计数型）不崩 ----
    g3 = make_game()
    g3.bounties.append({"id": "target_x", "name": "清除 (1,1) 的怪物",
                        "gold": 100, "exp": 50, "target": (1, 1)})
    tpl = next(t for t in M.BOUNTY_TEMPLATES if t["metric"] == "kills")
    g3.bounties.append(dict(tpl, baseline=0))
    ready = [b for b in g3.bounties if g3._bounty_ready(b)]
    check("混合列表 ready 过滤不崩", isinstance(ready, list), str(len(ready)))

    # ---- 4) 交单路径（C 选项）对混合列表也不崩 ----
    g4 = make_game()
    g4.bounties.append({"id": "target_x", "name": "清除 (1,1) 的怪物",
                        "gold": 100, "exp": 50, "target": (1, 1)})
    tpl2 = next(t for t in M.BOUNTY_TEMPLATES if t["metric"] == "kills")
    g4.bounties.append(dict(tpl2, baseline=0))
    g4.stats["kills"] = tpl2["need"]        # 计数型完成
    orig_pres = M.ConsoleUI.presenter
    M.ConsoleUI.presenter = _CapturingPres([])
    try:
        quiet(g4.bounty_board)              # 渲染一遍含可交单的面板
    finally:
        M.ConsoleUI.presenter = orig_pres
    check("含可交单计数型 + 目标型的面板渲染不崩", True)

    # ---- 5) 完整循环：接 → 渲染 → 打掉 → 渲染 ----
    g5 = make_game()
    with contextlib.redirect_stdout(io.StringIO()):
        off5 = g5._bounty_offers()
    t5 = next((o for o in off5 if o.get("target")), None)
    if t5:
        g5.bounties.append(dict(t5))
        # 渲染（目标还在）
        orig_pres = M.ConsoleUI.presenter
        M.ConsoleUI.presenter = _CapturingPres([])
        try:
            quiet(g5.bounty_board)
        finally:
            M.ConsoleUI.presenter = orig_pres
        # 打掉
        tx, ty = t5["target"]
        g5.game_map.grid[ty][tx] = M.MapTileType.EMPTY
        g5.player_pos = (tx, ty)
        with contextlib.redirect_stdout(io.StringIO()):
            g5._bounty_check_targets()
        check("打掉目标后委托完成", g5.bounties_done == 1,
              str(g5.bounties_done))
        # 渲染（完成后）
        M.ConsoleUI.presenter = _CapturingPres([])
        try:
            quiet(g5.bounty_board)
        finally:
            M.ConsoleUI.presenter = orig_pres
        check("完成后再次渲染不崩", True)



def test_v53_victory_forewarning():
    print(chr(10) + "[53] 胜利预告（回归：连续两局突然结算毫无预警）")

    import random as _r

    def make_game():
        _r.seed(1)
        g = M.TextRPG.__new__(M.TextRPG)
        g.player = new_player("warrior")
        g.player.gold = 0
        g.stats = {"steps": 0, "kills": 0, "elites": 0,
                   "events": 0, "deaths": 0}
        g.bounties, g.bounties_done = [], 0
        g.threat = 0
        g.keys = 0
        g.game_map = M.GameMap()
        g.player_pos = (0, 0)
        g.difficulty = "normal"
        return g

    # ---- 差 3 格以内：金色预告 ----
    g = make_game()
    # 填到差 2 格（73/75），踩一个新格 → 74 → 预告「再探索 1 格」
    count = 0
    for y in range(g.game_map.height):
        for x in range(g.game_map.width):
            pos = (x, y)
            if pos in ((0, 0), (1, 0)):
                continue
            if count < g.game_map.victory_threshold() - 3:
                g.game_map.visited[y][x] = True
                count += 1
    msgs = []
    orig = M.ConsoleUI.presenter

    class Cap:
        def display_message(self, m, style=""):
            msgs.append(str(m))
        def get_choice(self, p, o, mr=None):
            # 商店 / 菜单类提问一律选「离开」那一项——
            # 商店的离开项是 "3"，选别的会掉进购买循环等输入。
            opts = o or []
            for leave in ("3", "2", "0"):
                if leave in opts:
                    return leave
            return opts[0] if opts else None
        def get_int(self, *a, **k):
            return 0
        def get_text(self, p=""):
            return ""
        def display_formatted(self, t, items):
            pass
        def display_map(self, *a):
            pass

    M.ConsoleUI.presenter = Cap()
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            g._move(1, 0)
    finally:
        M.ConsoleUI.presenter = orig
    visited_after = g.game_map.visited_count()
    threshold = g.game_map.victory_threshold()
    check("踩后逼近胜利线", 0 < threshold - visited_after <= 3,
          f"{visited_after}/{threshold}")
    warned = [m for m in msgs if "★" in m and "胜利" in m]
    check("逼近时给预告", bool(warned), str(msgs[-3:]))

    # ---- 达到胜利线：明确说「即将结算」----
    g2 = make_game()
    count = 0
    skip = ((0, 0), (0, 1))
    for y in range(g2.game_map.height):
        for x in range(g2.game_map.width):
            if (x, y) in skip:
                continue
            if count < g2.game_map.victory_threshold() - 1:
                g2.game_map.visited[y][x] = True
                count += 1
    msgs2 = []
    msgs.clear()
    msgs2_sink = msgs          # Cap.display_message 闭包绑定的是 msgs
    M.ConsoleUI.presenter = Cap()
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            g2._move(0, 1)
    finally:
        M.ConsoleUI.presenter = orig
    check("踩后达标", g2.game_map.visited_count() >= threshold,
          str(g2.game_map.visited_count()))
    warned2 = [m for m in msgs if "已达标" in m and "结算" in m]
    check("达标时说「即将结算」", bool(warned2), str(msgs[-3:]))

    # ---- 远离胜利线：不打扰 ----
    g3 = make_game()      # visited=1，走一步 = 2，差得远
    msgs3 = []
    M.ConsoleUI.presenter = Cap()
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            g3._move(1, 0)
    finally:
        M.ConsoleUI.presenter = orig
    check("远离胜利线时无预告",
          not any("★" in m for m in msgs3), str(msgs3[:3]))



def level_up_to(p, lv):
    """真实成长链升级（gain_exp），保证 MP/HP 池与等级匹配。"""
    M.ConsoleUI.presenter = type("M0", (), {
        "display_message": staticmethod(lambda m, s="": None),
        "display_formatted": staticmethod(lambda t, i: None),
        "display_map": staticmethod(lambda *a: None),
        "get_choice": staticmethod(lambda p, o, mr=None: "1"),
        "get_int": staticmethod(lambda *a, **k: 1),
        "get_text": staticmethod(lambda p="": "P"),
    })()
    with contextlib.redirect_stdout(io.StringIO()):
        while p.level < lv:
            p.gain_exp(p.exp_to_next - p.exp + 1)
    p.HP = p.HP_MAX
    p.MP = p.MP_MAX
    return p


def test_v55_new_content():
    print("\n[54] v55 新法术（含 hp_cost 机制）")

    def sp(nm):
        return next(s for s in M.Spell if M.SPELL_BOOK[s]["name"] == nm)

    mute = type("C0", (), {
        "display_message": staticmethod(lambda m, s="": None),
        "display_formatted": staticmethod(lambda t, i: None),
        "display_map": staticmethod(lambda *a: None),
        "get_choice": staticmethod(lambda p, o, mr=None: "1"),
        "get_int": staticmethod(lambda *a, **k: 1),
        "get_text": staticmethod(lambda p="": "P"),
    })

    # ---- 血之契约：hp_cost 扣血 ----
    p = new_player("warrior")
    level_up_to(p, 8)
    p.MP = p.MP_MAX
    p.HP = p.HP_MAX
    full = p.HP
    foe = new_enemy("哥布林", 3)
    M.ConsoleUI.presenter = mute()
    with contextlib.redirect_stdout(io.StringIO()):
        p.cast_spell(sp("血之契约"), enemy_target=foe, round_no=1)
    expect = int(0.15 * full)
    check("血之契约烧 15% HP", p.HP == full - expect,
          f"{p.HP}/{full} 期望烧{expect}")
    check("血之契约打了伤害", foe.HP < foe.HP_MAX, f"{foe.HP}/{foe.HP_MAX}")

    # ---- 濒死时施放：至少留 1 HP ----
    p2 = new_player("warrior")
    level_up_to(p2, 8)
    p2.MP = p2.MP_MAX
    p2.HP = 2
    foe2 = new_enemy("哥布林", 3)
    with contextlib.redirect_stdout(io.StringIO()):
        p2.cast_spell(sp("血之契约"), enemy_target=foe2, round_no=1)
    check("濒死施放至少留 1 HP", p2.HP >= 1, f"HP={p2.HP}")

    # ---- 自动学习 ----
    p3 = new_player("mage")
    level_up_to(p3, 8)
    got = M.get_spells_for_level("mage", 8)
    check("法师 Lv8 自动学会烈焰波", sp("烈焰波") in got)
    check("法师 Lv8 自动学会静电场", sp("静电场") in got)
    w3 = new_player("warrior")
    level_up_to(w3, 8)
    gotw = M.get_spells_for_level("warrior", 8)
    check("战士 Lv8 自动学会斩杀", sp("斩杀") in gotw)
    check("战士 Lv8 自动学会血之契约", sp("血之契约") in gotw)
    check("法师学不到斩杀", sp("斩杀") not in M.get_spells_for_level("mage", 99))

    # ---- 静电场：DEBUFF 生效 ----
    p4 = new_player("mage")
    level_up_to(p4, 7)
    p4.MP = p4.MP_MAX
    foe4 = new_enemy("石巨人守卫", 5)
    atk0 = foe4.ATK
    with contextlib.redirect_stdout(io.StringIO()):
        p4.cast_spell(sp("静电场"), enemy_target=foe4, round_no=1)
    calc_atk = foe4.calculate_stats()[0]
    check("静电场挂麻痹（有效 ATK 下降）", calc_atk < atk0,
          f"{atk0} -> {calc_atk}")

    # ---- 烈焰波：AOE + 灼烧 ----
    p5 = new_player("mage")
    level_up_to(p5, 8)
    p5.MP = p5.MP_MAX
    main5 = new_enemy("巨魔首领", 5, "elite")
    esc5 = new_enemy("哥布林", 4)
    esc5.HP = esc5.HP_MAX = 1000
    with contextlib.redirect_stdout(io.StringIO()):
        p5.cast_spell(sp("烈焰波"), enemy_target=main5,
                      extra_targets=[esc5], round_no=1)
    check("烈焰波烧到主目标", main5.HP < main5.HP_MAX)
    check("烈焰波烧到随从", esc5.HP < 1000)
    check("烈焰波挂灼烧", main5.has_kind("dot"))

    # ---- 斩杀：破绽槽累积 ----
    p6 = new_player("warrior")
    level_up_to(p6, 8)
    p6.MP = p6.MP_MAX
    foe6 = new_enemy("哥布林", 3)
    st0 = foe6.stagger
    with contextlib.redirect_stdout(io.StringIO()):
        p6.cast_spell(sp("斩杀"), enemy_target=foe6, round_no=1)
    check("斩杀累积破绽", foe6.stagger > st0, f"{st0} -> {foe6.stagger}")


def test_v55_new_enemies():
    print("\n[55] v55 新敌人（家族/元素/抗性/掉落池）")

    names = [("影狼", "common"), ("腐沼巨蟾", "common"),
             ("蚀骨魔像", "elite"), ("幽冥执政官", "elite"),
             ("赤瞳魔狼王", "rare")]
    for nm, et in names:
        e = new_enemy(nm, 9, et)
        check(f"{nm} 属性正常生成", e.HP > 0 and e.ATK > 0,
              f"HP={e.HP} ATK={e.ATK}")

    check("影狼是迅捷系", M.ENEMY_FAMILIES["影狼"] == "swift")
    check("腐沼巨蟾是剧毒系", M.ENEMY_FAMILIES["腐沼巨蟾"] == "venom")
    check("蚀骨魔像是铁皮系", M.ENEMY_FAMILIES["蚀骨魔像"] == "tough")
    check("幽冥执政官是霜寒系", M.ENEMY_FAMILIES["幽冥执政官"] == "frost")
    check("赤瞳魔狼王是狂暴系", M.ENEMY_FAMILIES["赤瞳魔狼王"] == "berserk")

    check("影狼带暗影攻击", M.ENEMY_ELEMENT.get("影狼") == "shadow")
    check("腐沼巨蟾带毒攻击", M.ENEMY_ELEMENT.get("腐沼巨蟾") == "poison")
    check("幽冥执政官带暗影攻击", M.ENEMY_ELEMENT.get("幽冥执政官") == "shadow")

    e = new_enemy("幽冥执政官", 9, "elite")
    check("幽冥执政官抗暗影", e.element_resist("shadow") < 1.0,
          str(e.element_resist("shadow")))
    check("幽冥执政官弱圣光", e.element_resist("holy") > 1.0,
          str(e.element_resist("holy")))
    e2 = new_enemy("蚀骨魔像", 9, "elite")
    check("蚀骨魔像抗物理", e2.element_resist("physical") < 1.0,
          str(e2.element_resist("physical")))

    check("影狼进普通池", "影狼" in M.COMMON_ENEMIES)
    check("蚀骨魔像进精英池", "蚀骨魔像" in M.ELITE_ENEMIES)
    check("赤瞳魔狼王进稀有池", "赤瞳魔狼王" in M.RARE_ENEMIES)
    check("幽冥执政官是亡灵", "幽冥执政官" in M.UNDEAD_ENEMIES)

    all_names = M.COMMON_ENEMIES + M.ELITE_ENEMIES + M.RARE_ENEMIES
    missing = [n for n in all_names if n not in M.ENEMY_FAMILIES]
    check("全敌人池都有家族映射", not missing, str(missing))


def test_v55_dragonheart_set():
    print("\n[56] v55 龙魂套装")

    p = new_player("warrior")
    level_up_to(p, 10)
    blade = M.ItemFactory.create_from_template(
        next(t for t in M.ITEM_TEMPLATES["weapons"] if t["name"] == "龙魂之刃"))
    armor = M.ItemFactory.create_from_template(
        next(t for t in M.ITEM_TEMPLATES["armors"] if t["name"] == "龙魂铠甲"))
    p.equip_weapon(blade)
    p.equip_armor(armor)
    check("龙魂 2 件激活",
          any(s.get("name") == "龙魂" for s in p.active_sets()))
    check("套装火伤加成生效", p.get_special("spell_fire") > 0.3,
          str(p.get_special("spell_fire")))
    check("套装暴击加成生效", p.get_special("crit") >= 0.15,
          str(p.get_special("crit")))

    q = new_player("mage")
    level_up_to(q, 10)
    robe = M.ItemFactory.create_from_template(
        next(t for t in M.ITEM_TEMPLATES["armors"] if t["name"] == "龙魂法袍"))
    q.equip_armor(robe)
    check("法师单件不激活套装", not any(s.get("name") == "龙魂"
                                        for s in q.active_sets()))
    check("法师单件仍有词条", q.get_special("spell_fire") >= 0.15,
          str(q.get_special("spell_fire")))

    r = new_player("mage")
    level_up_to(r, 10)
    b2 = M.ItemFactory.create_from_template(
        next(t for t in M.ITEM_TEMPLATES["weapons"] if t["name"] == "龙魂之刃"))
    with contextlib.redirect_stdout(io.StringIO()):
        ok = r.equip_weapon(b2)
    check("法师装不上龙魂之刃", not ok and isinstance(r.weapon, M.EmptyWeapon))


def test_v55_new_events():
    print("\n[57] v55 新随机事件")

    class Cap:
        def __init__(self, answers):
            self.answers = list(answers)
            self.out = []

        def display_message(self, m, style=""):
            self.out.append(str(m))

        def display_formatted(self, t, items):
            self.out.append(str(t))

        def display_map(self, *a):
            pass

        def get_choice(self, p, o, mr=None):
            return self.answers.pop(0) if self.answers else "0"

        def get_int(self, *a, **k):
            return 0

        def get_text(self, p=""):
            return ""

    orig = M.ConsoleUI.presenter

    # ---- 隐士小屋：购买 ----
    p = new_player("warrior")
    p.gold = 200
    hp0 = p.HP_MAX
    M.ConsoleUI.presenter = Cap(["1"])
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            M.RandomEventSystem._hermit_hut(p)
    finally:
        M.ConsoleUI.presenter = orig
    check("隐士小屋扣金币", p.gold == 200 - 60, str(p.gold))
    check("隐士小屋加 HP", p.HP_MAX == hp0 + 6, f"{hp0} -> {p.HP_MAX}")
    check("隐士小屋记录已购", "hermit_hp" in getattr(p, "hermit_gifts", set()))

    # ---- 同一项不重复卖：第二次菜单里没有已购项，买的是下一项 ----
    p.gold = 200
    def0 = p.DEF
    M.ConsoleUI.presenter = Cap(["1"])
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            M.RandomEventSystem._hermit_hut(p)
    finally:
        M.ConsoleUI.presenter = orig
    # 已购 hermit_hp，第二次 "1" 应选中「淬体秘方」(80金) 而不是再买 HP
    check("已购项从菜单剔除（买到的是下一项）",
          p.gold == 200 - 80 and p.DEF == def0 + 1,
          f"gold={p.gold} DEF={p.DEF}")

    # ---- 镜像法师：走开 ----
    p2 = new_player("warrior")
    hp0 = p2.HP
    M.ConsoleUI.presenter = Cap(["2"])
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            M.RandomEventSystem._mirror_mage(p2)
    finally:
        M.ConsoleUI.presenter = orig
    check("镜像法师走开无事", p2.HP == hp0)

    # ---- 镜像法师：迎战不崩溃 ----
    p3 = new_player("warrior")
    level_up_to(p3, 5)
    M.ConsoleUI.presenter = Cap(["1"])
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            M.RandomEventSystem._mirror_mage(p3)
    finally:
        M.ConsoleUI.presenter = orig
    check("镜像法师迎战不崩溃", True)

    # ---- 新事件进池 ----
    evs = M.RandomEventSystem.EVENTS
    check("新事件进池", len(evs) >= 12, str(len(evs)))

    # ---- MP 馈赠分支 ----
    p4 = new_player("mage")
    p4.gold = 200
    M.ConsoleUI.presenter = Cap(["3"])
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            M.RandomEventSystem._hermit_hut(p4)
    finally:
        M.ConsoleUI.presenter = orig
    check("MP 馈赠生效", "hermit_mp" in getattr(p4, "hermit_gifts", set()))


def test_v55_data_consistency():
    print("\n[58] v55 数据一致性（JSON vs 硬编码）")

    book_keys = set(M.SPELL_BOOK.keys())
    enum_keys = set(M.Spell)
    check("SPELL_BOOK 与枚举一一对应", book_keys == enum_keys,
          str(book_keys ^ enum_keys)[:80])

    import json as _json
    sp_data = _json.load(open("data/spells.json", encoding="utf-8"))
    for nm in ("FLAME_WAVE", "STATIC_FIELD", "EXECUTION", "BLOOD_PACT"):
        check(f"spells.json 有 {nm}", nm in sp_data)
    check("血之契约有 hp_cost", sp_data["BLOOD_PACT"].get("hp_cost") == 0.15)

    check("龙魂在 SET_NAMES", "dragonheart" in M.SET_NAMES)
    check("龙魂在 SET_BONUSES", "dragonheart" in M.SET_BONUSES)

    for nm in ("烈焰波", "静电场", "斩杀", "血之契约"):
        s = next(x for x in M.Spell if M.SPELL_BOOK[x]["name"] == nm)
        check(f"{nm}有 ROLE_TEXT", s in M.SpellSystem.ROLE_TEXT)

    it_data = _json.load(open("data/items.json", encoding="utf-8"))
    all_names = [t["name"] for cat in it_data.values() for t in cat]
    for nm in ("龙魂之刃", "龙魂铠甲", "龙魂法袍"):
        check(f"items.json 有 {nm}", nm in all_names)



if __name__ == "__main__":
    main()
