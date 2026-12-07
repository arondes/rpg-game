# 游戏数据配置说明

本目录的 JSON 文件是**游戏常量的唯一可编辑源**。改数值不用碰代码，改这里即可。

## 怎么生效

改完 JSON 直接启动游戏就是新值，不需要编译或转换：

```bash
python hybrid_rpg.py            # 逐行模式
python -m hybrid_rpg_2d         # 2D 模式
```

## 改坏了怎么办

文件缺失、JSON 语法错、字段拼错、枚举名写错——**都不会让游戏崩**，
但会在 stderr 打一条告警，并且**该文件整份退回内置默认值**（不会半新半旧）：

```
[常量] ⚠ data/balance.json 不是合法 JSON: 第 12 行 Expecting ','
```

想临时绕过所有 JSON、只用代码里的出厂值：

```bash
RPG_DATA_SOURCE=python python hybrid_rpg.py
```

想用别的数据目录（做实验、A/B 两套数值）：

```bash
RPG_DATA_DIR=/path/to/my/data python hybrid_rpg.py
```

## 改完怎么验证

```bash
# 1. 结构校验 + 与出厂值比对（会指出哪个字段不一致）
python tools_verify_data.py

# 2. 跑测试，确认没破坏玩法
python test_hybrid_rpg.py
python hybrid_rpg_2d/test_2d.py
```

---

# balance.json — 数值平衡

**策划最常改的就是这个文件。** 77 个字段，分几组：

## 战斗基础

| 字段 | 现值 | 含义 | 合理范围 |
|---|---:|---|---|
| `CRIT_MULTIPLIER` | 1.5 | 暴击伤害倍率 | 1.2 ~ 3.0 |
| `FLEE_SUCCESS_RATE` | 0.75 | 逃跑成功率 | 0.3 ~ 0.95 |
| `STAGGER_THRESHOLD` | 4 | 破绽槽满需要几次命中 | 2 ~ 8 |
| `STAGGER_BONUS_DAMAGE` | 0.35 | 破绽满后的易伤加成 | 0.1 ~ 1.0 |
| `STAGGER_VULNERABLE_TURNS` | 2 | 易伤持续回合 | 1 ~ 4 |
| `BLOCK_REDUCTION` | 0.5 | 格挡减伤比例 | 0.2 ~ 0.8 |

> `BLOCK_REDUCTION` 改高会让「格挡」变成万能解，战斗失去张力。

## 元素反应

| 字段 | 现值 | 含义 | 合理范围 |
|---|---:|---|---|
| `MELT_BONUS` | 0.5 | 火打冻结的额外伤害 | 0.2 ~ 1.0 |
| `SUPERCONDUCT_BONUS` | 0.3 | 雷打冻结（感电） | 0.1 ~ 0.6 |
| `HOLY_UNDEAD_BONUS` | 0.5 | 圣光打亡灵 | 0.2 ~ 1.5 |
| `IGNITE_MULTIPLIER` | 2.0 | 火引爆中毒的倍率 | 1.2 ~ 3.0 |

## 敌人成长

| 字段 | 现值 | 含义 | 合理范围 |
|---|---:|---|---|
| `ENEMY_HP_BASE` | 8 | Lv1 敌人基础血量 | 5 ~ 20 |
| `ENEMY_HP_QUAD` | 1.8 | 血量随等级平方增长系数 | 0.5 ~ 3.0 |
| `ENEMY_HP_VARIANCE` | 5 | 血量随机浮动 | 0 ~ 15 |
| `ENEMY_ATK_BASE` | 2.0 | 基础攻击 | 1 ~ 6 |
| `ENEMY_ATK_VARIANCE` | `[1,3]` | 攻击随机区间 | 两元素数组 |
| `ENEMY_GOLD_RANGE` | `[6,12]` | 金币掉落区间（×等级） | 两元素数组 |
| `ENEMY_EXP_MULTIPLIER` | 25 | 经验系数（×等级²） | 10 ~ 60 |

> `ENEMY_HP_QUAD` 是**平方项**，调 0.1 就是后期天壤之别。改这个务必跑几局实测。

## 精英 / 稀有

| 字段 | 现值 | 含义 |
|---|---:|---|
| `ELITE_HP_MULTIPLIER` | 1.35 | 精英血量倍率 |
| `ELITE_ATK_MULTIPLIER` | 1.2 | 精英攻击倍率 |
| `RARE_HP_MULTIPLIER` | 1.15 | 稀有血量倍率 |
| `ELITE_ESCORT_COUNT` | 2 | 精英战随从数量 |
| `ESCORT_HP_RATIO` | 0.5 | 随从血量占同级比例 |

## 敌意（连续作战惩罚）

| 字段 | 现值 | 含义 | 合理范围 |
|---|---:|---|---|
| `THREAT_PER_BATTLE` | 1 | 每胜一场累积的敌意 | 0 ~ 3 |
| `THREAT_LEVEL_PER` | 3 | 每多少敌意敌人 +1 级 | 2 ~ 8 |
| `THREAT_MAX_LEVEL_BONUS` | 3 | 敌意最多加几级 | 1 ~ 6 |
| `THREAT_ELITE_BONUS` | 0.05 | 每点敌意提高的精英率 | 0 ~ 0.15 |
| `THREAT_ELITE_MAX_BONUS` | 0.20 | 精英率加成上限 | 0.05 ~ 0.5 |

> 这套值决定「能不能一路无脑清怪」。`THREAT_PER_BATTLE` 调 0 = 关掉敌意系统。

## 经济

| 字段 | 现值 | 含义 | 合理范围 |
|---|---:|---|---|
| `INN_COST` | 12 | 旅店休息价格 | 5 ~ 50 |
| `TAVERN_INFO_COST` | 5 | 酒馆买情报价格 | 1 ~ 20 |
| `SHOP_PRICE_RATIO` | 0.9 | 买入价相对基础价 | 0.5 ~ 1.5 |
| `SELL_PRICE_RATIO` | 0.6 | 卖出价相对基础价 | 0.2 ~ 1.0 |
| `DEATH_GOLD_LOSS_RATIO` | 0.3 | 死亡损失金币比例 | 0.1 ~ 0.6 |
| `DEATH_POOR_GUARD` | 30 | 死亡时保留的金币下限 | 0 ~ 100 |

## 地图与探索

| 字段 | 现值 | 含义 | 合理范围 |
|---|---:|---|---|
| `VICTORY_EXPLORE_RATIO` | 0.75 | 探索多少比例格子算赢 | 0.5 ~ 1.0 |
| `RANDOM_EVENT_RATE` | 0.18 | 踩空格的随机事件率 | 0.05 ~ 0.4 |
| `MAP_ELITE_RATE` | 0.22 | 地图上精英的比例 | 0.1 ~ 0.45 |
| `VALUABLE_TREASURE_RATE` | 0.5 | 宝物格的比例 | 0.2 ~ 0.8 |
| `EXPLORE_RADIUS` | 2 | 视野半径 | 1 ~ 4 |

## 难度预设

`DIFFICULTY_PRESETS` 是三档难度的乘数表，结构：

```json
"DIFFICULTY_PRESETS": {
  "easy":   {"name": "简单", "hp": 0.85, "atk": 0.85, "gold": 1.0, "exp": 1.0},
  "normal": {"name": "普通", "hp": 1.0, ...},
  "hard":   {"name": "困难", "hp": 1.2,  ...}
}
```

> 键名 `easy/normal/hard` **不要改**——存档里存的是这几个字符串。
> 只改数值。

---

# game.json — 结构性常量

**改这些会影响存档兼容性，慎动。**

| 字段 | 现值 | 含义 | 注意 |
|---|---:|---|---|
| `MAP_WIDTH` / `MAP_HEIGHT` | 10 | 地图尺寸 | 改大后旧存档读不了 |
| `ENEMY_COUNT` | 26 | 地图上敌人数量 | 与地图尺寸要匹配 |
| `ITEM_COUNT` | 24 | 地图上物品数量 | 同上 |
| `JOBS` | `["warrior","mage"]` | 可选职业 | **改这里要同步改代码**里的职业分支 |
| `INVENTORY_LIMITS` | 各 20 | 背包容量 | 可安全调整 |
| `EXP_BASE` / `EXP_EXPONENT` | 80 / 1.2 | 升级曲线 | 强调 |
| `STARTING_GOLD` | 100 | 初始金币 | 可安全调整 |
| `STARTING_POTIONS` | 2 | 初始药水 | 可安全调整 |
| `ZONE_MID_DEPTH` / `ZONE_CORE_DEPTH` | 7 / 13 | 分区深度边界 | 与地图尺寸联动 |

---

# items.json — 物品模板

四类：`potions` / `weapons` / `armors` / `scrolls`。

**每类字段不同：**

```jsonc
// weapons
{"name": "木棍", "item_type": "weapon", "value": 5, "shop_value": 10,
 "ATK": 2, "damage_range": [1, 3], "job_restriction": null}

// armors
{"name": "布衣", "item_type": "armor", "value": 10, "shop_value": 20,
 "DEF": 1, "job_restriction": null}

// potions
{"name": "小型生命药水", "item_type": "potion", "min_level": 1,
 "value": 10, "shop_value": 15,
 "effect": "HP",           // HP | MP | BOTH
 "heal_value": 20}

// scrolls
{"name": "英勇打击卷轴", "item_type": "scroll", "value": 50, "shop_value": 75,
 "spell_enum": "HEROIC_STRIKE"}   // 必须是 spells.json 里的键名
```

| 字段 | 含义 | 注意 |
|---|---|---|
| `value` | 卖出基准价 | `× SELL_PRICE_RATIO` = 实际卖价 |
| `shop_value` | 买入基准价 | `× SHOP_PRICE_RATIO` = 实际买价 |
| `job_restriction` | 可用职业数组，`null` = 通用 | 写错职业名字会静默变成「谁都不能装」 |
| `min_level` | 药水最低出现等级 | |
| `damage_range` | 伤害区间，**必须是两元素数组** | 会还原成 tuple |
| `spell_enum` | 卷轴对应的法术名 | **必须是 spells.json 的键** |

> 加物品直接往数组里追加即可，不需要改代码。

---

# spells.json — 法术书

**键名是 `Spell` 枚举的名字**，不能随便起——加载时会去枚举里查，
查不到就报错（这是故意的，防止拼错静默失效）。

```jsonc
"FIREBALL_IMPACT": {
  "name": "火球冲击",
  "mp_cost": 10,
  "min_mp": 4,
  "learn_level": 0,
  "jobs": ["mage"],
  "effects": [
    {"type": "DAMAGE", "target": "enemy", "multiplier": 1.6, "element": "fire"}
  ]
}
```

## effects[].type 可取值

| 名字 | 作用 |
|---|---|
| `DAMAGE` | 伤害 |
| `HEAL` | 治疗 |
| `RESTORE_MP` | 回蓝 |
| `BUFF` | 增益（需 `stat` + `value_pct`） |
| `DEBUFF` | 减益（需 `stat` + `value_pct`） |
| `DOT` | 持续伤害（需 `value` + `duration`） |
| `STUN` | 定身（需 `duration`） |
| `STAGGER` | 破绽（需 `value`） |

## effects[].target 可取值

`enemy`（当前目标）/ `self`（自己）/ `all_enemies`（全体）/ `ally`（队友）

## 加新法术要注意

`Spell` 枚举是**代码**里定义的，JSON 只能改已有法术的数值，
不能凭空新增一个（枚举里没有的名字加载会报错）。
新增法术需要：先在代码里加枚举值 → 再往 JSON 加定义 → 跑一致性测试。

> 新法术请加在枚举**末尾**，旧值不变，老存档才能直读。

---

# enemies.json — 敌人

```jsonc
{
  "common": ["地精掠夺者", ...],   // 普通敌人名
  "elite":  [...],                // 精英
  "rare":   [...],                // 稀有
  "undead": [...],                // 亡灵集（圣光克制）
  "families": {"地精掠夺者": "swift", ...},   // 名字 → 家族
  "element":  {"熔岩巨兽": "fire", ...},      // 名字 → 元素
  "traits":   {"swift": {...}, ...},          // 家族 → 特性
  "resists":  {"熔岩巨兽": {"fire": 0.25, "ice": 1.4}, ...}
}
```

**关键约束：`families` 必须覆盖每一个敌人名。** 漏一个会在加载时报错
（不会静默变成"无特性"）。

| 家族 | 特性 |
|---|---|
| `swift` | 迅捷：闪避高 |
| `berserk` | 狂暴：血少攻击高 |
| `tough` | 铁皮：减伤 |
| `caster` | 施法：周期性法术 |
| `charger` | 蓄力：蓄一回合打双倍 |
| `healer` | 再生：会自愈（可打断） |
| `regen` | 顽韧：每回合回血 |
| `venom` | 剧毒：附带中毒 |

`resists` 的值是**伤害倍率**：`0.25` = 只吃 25% 伤害，`1.4` = 吃 140%。

---

# texts.json — 文案

纯文本内容，随便改，不影响逻辑：

| 字段 | 用途 |
|---|---|
| `tavern_messages` | 酒馆里的传闻 |
| `sign_stories` / `sign_warnings` | 告示牌内容 |
| `contracts` | 契约（名字 + 效果 + 描述） |
| `set_names` / `set_bonuses` | 套装 |
| `job_names` / `element_names` | 职业名 / 元素名的中文 |

> `contracts` 里的数值（`atk_mult` / `damage_taken` 等）是**真实的机制参数**，
> 不只是文案。改之前确认理解它的含义。

---

# bounties.json — 告示板委托

```jsonc
{
  "templates": [
    {"id": "clear", "name": "清剿委托", "desc": "...",
     "metric": "kills", "need": 5, "gold": 80, "exp": 40}
  ],
  "slots": 3
}
```

| 字段 | 含义 | 约束 |
|---|---|---|
| `metric` | 用哪个计数器衡量进度 | 必须是 `steps`/`kills`/`elites`/`events`/`deaths` 之一 |
| `need` | 需要多少次 | > 0 |
| `gold` / `exp` | 奖励 | > 0 |
| `slots` | 同时能接几单 | 1 ~ 5 |

> `metric` 写错会在加载时报错。委托进度 = 当前计数 − 接取时的基线，
> 所以「接之前打过的怪不算」。

---

# 改数据的检查清单

- [ ] JSON 语法对吗？（用编辑器或 `python -m json.tool data/xxx.json`）
- [ ] 跑 `python tools_verify_data.py` 看结构有没有错
- [ ] 跑 `python test_hybrid_rpg.py`（393 项）
- [ ] 跑 `python hybrid_rpg_2d/test_2d.py`（255 项）
- [ ] 实际玩一局，感受数值变化是否合理
