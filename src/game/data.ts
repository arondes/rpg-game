import type {
  ArmorItem,
  BiomeId,
  BountyItem,
  ContractSpec,
  DifficultyId,
  ElementType,
  JobId,
  PotionItem,
  RelicId,
  ScrollItem,
  SpellId,
  SpellSpec,
  TalentKey,
  WeaponItem,
} from './types';

export const GAME_CONSTANTS = {
  MAP_WIDTH: 10,
  MAP_HEIGHT: 10,
  ENEMY_COUNT: 26,
  ITEM_COUNT: 24,
  SIGN_COUNT: 3,
  JOBS: ['warrior', 'mage'] as JobId[],
  INVENTORY_LIMITS: {
    potions: 20,
    scrolls: 20,
    weapons: 20,
    armors: 20,
  },
  SPECIAL_LOCATION_COUNTS: {
    SHOP: 3,
    INN: 2,
    TAVERN: 1,
    SHRINE: 2,
    SPRING: 2,
  },
  DEFENSE_SCALING_FACTOR: 15,
  MAX_DAMAGE_REDUCTION: 0.75,
  EXP_BASE: 80,
  EXP_EXPONENT: 1.2,
  STARTING_GOLD: 100,
  STARTING_POTIONS: 2,
  TALENT_POINTS_PER_LEVEL: 1,
  ZONE_MID_DEPTH: 7,
  ZONE_CORE_DEPTH: 13,
  CORE_ELITE_COUNT: 2,
};

export const BALANCE = {
  FLEE_SUCCESS_RATE: 0.75,
  CRIT_MULTIPLIER: 1.5,
  EARLY_GAME_LEVEL_CAP: 2,
  BATTLE_ELITE_RATE: 0.2,
  RARE_BATTLE_RATE: 0.15,

  STAGGER_THRESHOLD: 4,
  STAGGER_BONUS_DAMAGE: 0.35,
  STAGGER_VULNERABLE_TURNS: 2,
  MELT_BONUS: 0.5,
  SUPERCONDUCT_BONUS: 0.3,
  HOLY_UNDEAD_BONUS: 0.5,
  IGNITE_MULTIPLIER: 2.0,
  BURN_DETONATE_MULTIPLIER: 1.5,

  CHARGE_CYCLE: 3,
  HEALER_THRESHOLD: 0.35,
  HEALER_RATIO: 0.25,
  ELITE_PHASE_TWO_HP: 0.5,
  ELITE_PHASE_TWO_ATK: 1.25,
  CASTER_CYCLE: 3,
  CASTER_MULTIPLIER: 1.6,

  MAP_ELITE_RATE: 0.22,
  VALUABLE_TREASURE_RATE: 0.5,
  EXPLORE_RADIUS: 2,
  RANDOM_EVENT_RATE: 0.18,
  VICTORY_EXPLORE_RATIO: 0.75,

  INN_COST: 12,
  TAVERN_INFO_COST: 5,
  SPRING_RESTORE_RATIO: 0.4,
  SHOP_PRICE_RATIO: 0.9,
  SELL_PRICE_RATIO: 0.6,

  SHRINE_HP_BONUS: 8,
  SHRINE_MP_BONUS: 6,
  SHRINE_ATK_BONUS: 1,

  DEATH_GOLD_LOSS_RATIO: 0.3,
  DEATH_REVIVE_HP_RATIO: 0.5,
  DEATH_REVIVE_MP_RATIO: 0.3,
  DEATH_POOR_GUARD: 30,

  ENEMY_HP_BASE: 8,
  ENEMY_HP_QUAD: 1.2,
  ENEMY_HP_VARIANCE: 5,
  ENEMY_ATK_BASE: 2.0,
  ENEMY_ATK_QUAD: 0.15,
  ENEMY_ATK_VARIANCE: [1, 3] as [number, number],
  ENEMY_DEF_BASE: 1,
  ENEMY_DEF_VARIANCE: [0, 2] as [number, number],
  ENEMY_EXP_MULTIPLIER: 25,
  ENEMY_GOLD_RANGE: [6, 12] as [number, number],

  ELITE_HP_MULTIPLIER: 1.35,
  ELITE_ATK_MULTIPLIER: 1.2,
  ELITE_DEF_MULTIPLIER: 1.2,
  ELITE_EXP_MULTIPLIER: 1.8,
  ELITE_GOLD_MULTIPLIER: 1.8,
  RARE_HP_MULTIPLIER: 1.15,
  RARE_ATK_MULTIPLIER: 1.1,
  RARE_DEF_MULTIPLIER: 1.05,
  RARE_EXP_MULTIPLIER: 1.35,
  RARE_GOLD_MULTIPLIER: 1.4,

  MAP_ELITE_ITEM_RATE: 0.1,
  MAP_ELITE_ITEM_MIN_LEVEL: 4,
  MAGE_MP_DISCOUNT: 0.7,
  MAGE_MP_MIN_RATIO: 0.3,
  WARRIOR_WEAPON_ATK_BONUS: 1.2,

  THREAT_PER_BATTLE: 1,
  THREAT_LEVEL_PER: 4,
  THREAT_MAX_LEVEL_BONUS: 3,
  THREAT_ELITE_BONUS: 0.05,
  THREAT_ELITE_MAX_BONUS: 0.2,

  SPELL_COOLDOWN_ENABLED: true,
  DEATH_DROP_EQUIPPED: true,
  DEATH_THREAT_RESET: true,
  BLOCK_REDUCTION: 0.5,

  ELITE_ESCORT_COUNT: 2,
  AOE_FALLOFF: 0.65,
  ESCORT_HP_RATIO: 0.5,
  ESCORT_ATK_RATIO: 0.45,
  ESCORT_REWARD_RATIO: 0.3,

  BOSS_NAME: '灰烬主宰·卡洛斯',
  BOSS_MIN_LEVEL: 6,
  BOSS_HP_MULTIPLIER: 2.15,
  BOSS_ATK_MULTIPLIER: 1.35,
  BOSS_DEF_MULTIPLIER: 1.3,
  BOSS_EXP_MULTIPLIER: 3.5,
  BOSS_GOLD_MULTIPLIER: 4.0,

  TORCH_COST: 28,
  TORCH_RADIUS: 4,
  WAYSTONE_COST: 35,
  SHOP_REFRESH_COST: 20,
  BOUNTY_REFRESH_COST: 15,
  FORGE_BASE_COST: 45,
  FORGE_MAX_LEVEL: 5,
  AFFIX_TRANSFER_ESSENCE: 25,
  AFFIX_TRANSFER_GOLD: 20,
  ENCHANT_ESSENCE: 30,
  ENCHANT_GOLD: 30,
  MAX_STORED_AFFIXES: 16,
  MAX_ITEM_SPECIAL_KEYS: 4,
  INN_THREAT_REDUCTION: 3,
  SHRINE_THREAT_REDUCTION: 5,
  TALENT_RESET_COST_PER_POINT: 12,
  GAMBLER_BET_COST: 30,
  GAMBLER_WIN_RATE: 0.45,
  GAMBLER_WIN_PAYOUT: 65,

  DIFFICULTY_PRESETS: {
    easy: { name: '简单', desc: '敌人属性 -15%，金币/经验 +20%', hp: 0.85, atk: 0.85, gold: 1.2, exp: 1.2 },
    normal: { name: '普通', desc: '标准边境平衡', hp: 1.0, atk: 1.0, gold: 1.0, exp: 1.0 },
    hard: { name: '困难', desc: '敌人属性 +20%，经验 +10%，金币 -10%', hp: 1.2, atk: 1.2, gold: 0.9, exp: 1.1 },
  } as Record<DifficultyId, { name: string; desc: string; hp: number; atk: number; gold: number; exp: number }>,
};

export const JOB_NAMES: Record<JobId, string> = {
  warrior: '战士',
  mage: '法师',
};

export const JOB_GROWTH: Record<
  JobId,
  {
    initial: [[number, number], [number, number], [number, number], [number, number]];
    levelUp: [[number, number], [number, number], [number, number], [number, number]];
  }
> = {
  warrior: {
    initial: [
      [48, 58],
      [14, 20],
      [10, 14],
      [7, 11],
    ],
    levelUp: [
      [7, 12],
      [5, 10],
      [2, 4],
      [2, 4],
    ],
  },
  mage: {
    initial: [
      [32, 42],
      [36, 48],
      [6, 10],
      [4, 6],
    ],
    levelUp: [
      [6, 11],
      [10, 20],
      [1, 3],
      [2, 3],
    ],
  },
};

export const TALENT_INFO: Array<{ key: TalentKey; title: string; desc: string }> = [
  {
    key: 'battle',
    title: '战斗系',
    desc: 'ATK +1/点，暴击 +2%/点 · Lv.3 暴伤 +25% · Lv.6 暴击额外 +10%',
  },
  {
    key: 'survival',
    title: '生存系',
    desc: 'HP上限 +8/点，闪避 +2%/点 · Lv.3 开战自动格挡 · Lv.6 格挡反震25%攻且破防+1',
  },
  {
    key: 'focus',
    title: '专精系',
    desc: '战武伤+4%/法伤+8% · Lv.3 格挡破防+1/元素反应回4MP · Lv.6 全伤害+12%',
  },
  {
    key: 'alchemy',
    title: '炼金系',
    desc: '元素法伤 +4%/点 · Lv.3 药水恢复 +25% · Lv.6 元素反应+15%伤且破防+1',
  },
  {
    key: 'tactics',
    title: '战术系',
    desc: '对异常敌+4%伤/逃跑+4% · Lv.3 普攻35%额外破防 · Lv.6 对破防/眩晕暴击+35%',
  },
  {
    key: 'fortune',
    title: '秘宝系',
    desc: '战后金币+8%/经验+5% · Lv.3 商店与锻造9折 · Lv.6 胜后自动回10% HP/MP',
  },
];

export const ELEMENT_NAMES: Record<ElementType, string> = {
  physical: '物理',
  fire: '火',
  ice: '冰',
  lightning: '雷',
  holy: '圣光',
  poison: '毒',
  shadow: '暗影',
};

export const CONTRACTS: Record<'blood' | 'arcane' | 'iron', ContractSpec> = {
  blood: { id: 'blood', name: '血之契', desc: '攻击 +25%，但受到伤害 +15%', atkMult: 0.25, damageTaken: 0.15 },
  arcane: { id: 'arcane', name: '奥术契', desc: '法术伤害 +30%，但受到伤害 +10%', spellMult: 0.3, damageTaken: 0.1 },
  iron: { id: 'iron', name: '铁之契', desc: '受到伤害 -15%，但攻击 -10%', atkMult: -0.1, damageTaken: -0.15 },
};

export const SET_NAMES: Record<string, string> = {
  frostiron: '霜铁',
  bloodrune: '血纹',
  mithril: '秘银',
  dragonheart: '龙魂',
  stormcaller: '唤雷',
  sunlight: '圣阳',
};

export const SET_BONUSES: Record<string, { name: string; desc: string; special: Record<string, number> }> = {
  frostiron: {
    name: '霜铁',
    desc: '冰伤 +25%，暴击 +5% · 全套被动：暴击时 50% 冻结目标',
    special: { spell_ice: 0.25, crit: 0.05 },
  },
  bloodrune: {
    name: '血纹',
    desc: '吸血 +8%，暴伤 +20% · 全套被动：生命低于50%时全伤 +20%',
    special: { lifesteal: 0.08, crit_damage: 0.2 },
  },
  mithril: {
    name: '秘银',
    desc: '耗蓝 -10%，回蓝 +2 · 全套被动：承伤 -12% 且施法回 2 MP',
    special: { mp_discount: 0.1, mp_regen: 2, damage_taken: -0.12 },
  },
  dragonheart: {
    name: '龙魂',
    desc: '火伤 +15%，暴击 +5%，回蓝 +1 · 全套被动：攻击附带 15% 龙焰追加伤',
    special: { spell_fire: 0.15, crit: 0.05, mp_regen: 1 },
  },
  stormcaller: {
    name: '唤雷',
    desc: '雷伤 +20%，暴击 +6% · 全套被动：暴击额外落雷追击 30% ATK',
    special: { spell_lightning: 0.2, crit: 0.06 },
  },
  sunlight: {
    name: '圣阳',
    desc: '圣光 +25%，回蓝 +2 · 全套被动：每回合回 4% HP，对亡灵伤 +20%',
    special: { spell_holy: 0.25, mp_regen: 2 },
  },
};

export const SPECIAL_LABELS: Record<string, string> = {
  crit: '暴击',
  crit_damage: '暴伤',
  dodge: '闪避',
  lifesteal: '吸血',
  thorns: '荆棘',
  mp_regen: '回蓝',
  spell_dmg: '法伤',
  spell_ice: '冰伤',
  spell_fire: '火伤',
  spell_lightning: '雷伤',
  spell_holy: '圣伤',
  spell_shadow: '暗伤',
  spell_poison: '毒伤',
  spell_physical: '武伤',
  mp_discount: '减耗',
  damage_taken: '承伤',
};

export function describeSpecial(special?: Record<string, number>): string {
  if (!special) return '';
  const parts = Object.entries(special).map(([key, val]) => {
    const label = SPECIAL_LABELS[key] ?? key;
    if (key === 'mp_regen') {
      const n = Math.round(val);
      return `${label}${n >= 0 ? '+' : ''}${n}`;
    }
    const pct = Math.round(val * 100);
    return `${label}${pct >= 0 ? '+' : ''}${pct}%`;
  });
  return parts.length ? `[${parts.join(',')}]` : '';
}

export const SPELL_BOOK: Record<SpellId, SpellSpec> = {
  HEROIC_STRIKE: {
    id: 'HEROIC_STRIKE',
    name: '英勇打击',
    mpCost: 8,
    minMp: 3,
    learnLevel: 0,
    jobs: ['warrior'],
    effects: [{ type: 'DAMAGE', target: 'enemy', multiplier: 1.2, element: 'physical' }],
  },
  FIREBALL_IMPACT: {
    id: 'FIREBALL_IMPACT',
    name: '火球冲击',
    mpCost: 10,
    minMp: 4,
    learnLevel: 0,
    jobs: ['mage'],
    effects: [{ type: 'DAMAGE', target: 'enemy', multiplier: 1.6, element: 'fire' }],
  },
  GLIMMER_HEAL: {
    id: 'GLIMMER_HEAL',
    name: '微光治疗',
    mpCost: 12,
    minMp: 5,
    learnLevel: 0,
    jobs: ['mage'],
    effects: [{ type: 'HEAL', target: 'self', multiplier: 0.3 }],
  },
  GREATER_HEAL: {
    id: 'GREATER_HEAL',
    name: '强效治疗',
    mpCost: 15,
    minMp: 6,
    cooldown: 2,
    learnLevel: 2,
    jobs: ['mage'],
    effects: [{ type: 'HEAL', target: 'self', multiplier: 0.5 }],
  },
  FROST_BOLT: {
    id: 'FROST_BOLT',
    name: '冰霜箭',
    mpCost: 15,
    minMp: 6,
    cooldown: 2,
    learnLevel: 2,
    jobs: ['mage'],
    effects: [{ type: 'DAMAGE', target: 'enemy', multiplier: 2.4, element: 'ice' }],
  },
  BATTLEFIELD_BANDAGE: {
    id: 'BATTLEFIELD_BANDAGE',
    name: '战场绷带',
    mpCost: 10,
    minMp: 4,
    learnLevel: 3,
    jobs: ['warrior'],
    effects: [{ type: 'HEAL', target: 'self', multiplier: 0.25 }],
  },
  CONE_OF_COLD: {
    id: 'CONE_OF_COLD',
    name: '冰锥术',
    mpCost: 20,
    minMp: 8,
    cooldown: 3,
    learnLevel: 3,
    jobs: ['mage'],
    effects: [{ type: 'DAMAGE', target: 'all_enemies', multiplier: 2.2, element: 'ice' }],
  },
  FULL_HEAL: {
    id: 'FULL_HEAL',
    name: '完全治愈',
    mpCost: 25,
    minMp: 10,
    cooldown: 3,
    learnLevel: 4,
    jobs: ['mage'],
    effects: [{ type: 'HEAL', target: 'self', multiplier: 1.0 }],
  },
  FIRST_AID: {
    id: 'FIRST_AID',
    name: '急救术',
    mpCost: 18,
    minMp: 7,
    learnLevel: 5,
    jobs: ['warrior'],
    effects: [{ type: 'HEAL', target: 'self', multiplier: 0.7 }],
  },
  METEOR_STORM: {
    id: 'METEOR_STORM',
    name: '陨石天降',
    mpCost: 25,
    minMp: 10,
    cooldown: 3,
    learnLevel: 5,
    jobs: ['mage'],
    effects: [{ type: 'DAMAGE', target: 'all_enemies', multiplier: 3.0, element: 'fire' }],
  },
  VAMPIRIC_BLAST: {
    id: 'VAMPIRIC_BLAST',
    name: '吸血冲击',
    mpCost: 20,
    minMp: 8,
    learnLevel: null,
    jobs: null,
    effects: [
      { type: 'DAMAGE', target: 'enemy', multiplier: 1.8, element: 'shadow' },
      { type: 'HEAL', target: 'self', basedOnDamageDealt: 0.5 },
    ],
  },
  CLEAVE: {
    id: 'CLEAVE',
    name: '横扫',
    mpCost: 9,
    minMp: 4,
    learnLevel: 1,
    jobs: ['warrior'],
    effects: [{ type: 'DAMAGE', target: 'all_enemies', multiplier: 1.8, element: 'physical' }],
  },
  IRON_WILL: {
    id: 'IRON_WILL',
    name: '钢铁意志',
    mpCost: 12,
    minMp: 5,
    cooldown: 2,
    learnLevel: 2,
    jobs: ['warrior'],
    effects: [{ type: 'HEAL', target: 'self', multiplier: 0.45 }],
  },
  BLOODLETTING: {
    id: 'BLOODLETTING',
    name: '嗜血斩',
    mpCost: 16,
    minMp: 7,
    cooldown: 1,
    learnLevel: 4,
    jobs: ['warrior'],
    effects: [
      { type: 'DAMAGE', target: 'enemy', multiplier: 1.5, element: 'physical' },
      { type: 'HEAL', target: 'self', basedOnDamageDealt: 0.6 },
    ],
  },
  ARCANE_MISSILES: {
    id: 'ARCANE_MISSILES',
    name: '奥术飞弹',
    mpCost: 9,
    minMp: 4,
    learnLevel: 1,
    jobs: ['mage'],
    effects: [
      { type: 'DAMAGE', target: 'enemy', multiplier: 0.65, element: 'shadow' },
      { type: 'DAMAGE', target: 'enemy', multiplier: 0.65, element: 'shadow' },
      { type: 'DAMAGE', target: 'enemy', multiplier: 0.65, element: 'shadow' },
    ],
  },
  MANA_SIPHON: {
    id: 'MANA_SIPHON',
    name: '法力虹吸',
    mpCost: 3,
    minMp: 3,
    cooldown: 1,
    learnLevel: 3,
    jobs: ['mage'],
    effects: [
      { type: 'DAMAGE', target: 'enemy', multiplier: 0.8, element: 'shadow' },
      { type: 'RESTORE_MP', target: 'self', multiplier: 0.25 },
    ],
  },
  PHOENIX_FLAME: {
    id: 'PHOENIX_FLAME',
    name: '凤凰之焰',
    mpCost: 24,
    minMp: 9,
    cooldown: 3,
    learnLevel: 5,
    jobs: ['mage'],
    effects: [
      { type: 'DAMAGE', target: 'enemy', multiplier: 3.0, element: 'fire' },
      { type: 'HEAL', target: 'self', multiplier: 0.3 },
    ],
  },
  GUARDIAN_LIGHT: {
    id: 'GUARDIAN_LIGHT',
    name: '守护之光',
    mpCost: 18,
    minMp: 7,
    cooldown: 3,
    learnLevel: null,
    jobs: null,
    effects: [
      { type: 'HEAL', target: 'self', multiplier: 0.85 },
      { type: 'RESTORE_MP', target: 'self', multiplier: 0.4 },
    ],
  },
  SHIELD_WALL: {
    id: 'SHIELD_WALL',
    name: '盾墙',
    mpCost: 10,
    minMp: 4,
    cooldown: 2,
    learnLevel: 2,
    jobs: ['warrior'],
    effects: [{ type: 'BUFF', target: 'self', stat: 'DEF', valuePct: 0.35, duration: 3, name: '盾墙' }],
  },
  WAR_CRY: {
    id: 'WAR_CRY',
    name: '战吼',
    mpCost: 12,
    minMp: 5,
    cooldown: 2,
    learnLevel: 4,
    jobs: ['warrior'],
    effects: [{ type: 'BUFF', target: 'self', stat: 'ATK', valuePct: 0.3, duration: 3, name: '战吼' }],
  },
  SCORCH: {
    id: 'SCORCH',
    name: '灼烧',
    mpCost: 12,
    minMp: 5,
    cooldown: 1,
    learnLevel: 1,
    jobs: ['mage'],
    effects: [
      { type: 'DAMAGE', target: 'enemy', multiplier: 1.1, element: 'fire' },
      { type: 'DOT', target: 'enemy', value: 5, duration: 3, element: 'fire', name: '灼烧' },
    ],
  },
  ARMOR_BREAK: {
    id: 'ARMOR_BREAK',
    name: '破甲击',
    mpCost: 15,
    minMp: 6,
    cooldown: 2,
    learnLevel: 4,
    jobs: ['warrior'],
    effects: [
      { type: 'DAMAGE', target: 'enemy', multiplier: 1.5, element: 'physical' },
      { type: 'DEBUFF', target: 'enemy', stat: 'DEF', valuePct: 0.3, duration: 3, name: '破甲' },
    ],
  },
  FROST_PRISON: {
    id: 'FROST_PRISON',
    name: '冰封',
    mpCost: 18,
    minMp: 7,
    cooldown: 3,
    learnLevel: 5,
    jobs: ['mage'],
    effects: [
      { type: 'DAMAGE', target: 'enemy', multiplier: 1.6, element: 'ice' },
      { type: 'STUN', target: 'enemy', duration: 1, name: '冰封' },
    ],
  },
  ARCANE_EMPOWER: {
    id: 'ARCANE_EMPOWER',
    name: '奥术强化',
    mpCost: 15,
    minMp: 6,
    cooldown: 2,
    learnLevel: 5,
    jobs: ['mage'],
    effects: [{ type: 'BUFF', target: 'self', stat: 'ATK', valuePct: 0.3, duration: 3, name: '奥术强化' }],
  },
  SHIELD_OF_LIGHT: {
    id: 'SHIELD_OF_LIGHT',
    name: '圣光护盾',
    mpCost: 14,
    minMp: 6,
    cooldown: 2,
    learnLevel: 2,
    jobs: ['mage'],
    effects: [{ type: 'BUFF', target: 'self', stat: 'DEF', valuePct: 0.35, duration: 3, name: '圣光护盾' }],
  },
  THUNDER_STRIKE: {
    id: 'THUNDER_STRIKE',
    name: '雷霆一击',
    mpCost: 22,
    minMp: 9,
    cooldown: 3,
    learnLevel: 4,
    jobs: ['mage'],
    effects: [{ type: 'DAMAGE', target: 'enemy', multiplier: 2.9, element: 'lightning' }],
  },
  SIPHON_LIFE: {
    id: 'SIPHON_LIFE',
    name: '生命虹吸',
    mpCost: 16,
    minMp: 6,
    cooldown: 2,
    learnLevel: null,
    jobs: null,
    effects: [
      { type: 'DAMAGE', target: 'enemy', multiplier: 1.5, element: 'shadow' },
      { type: 'HEAL', target: 'self', basedOnDamageDealt: 0.6 },
    ],
  },
  SHATTER_STRIKE: {
    id: 'SHATTER_STRIKE',
    name: '裂地击',
    mpCost: 16,
    minMp: 6,
    cooldown: 2,
    learnLevel: 4,
    jobs: ['warrior'],
    effects: [
      { type: 'DAMAGE', target: 'enemy', multiplier: 1.9, element: 'physical' },
      { type: 'DEBUFF', target: 'enemy', stat: 'DEF', valuePct: 0.25, duration: 3, name: '破甲' },
      { type: 'STAGGER', target: 'enemy', value: 2 },
    ],
  },
  THUNDER_BOLT: {
    id: 'THUNDER_BOLT',
    name: '雷击',
    mpCost: 11,
    minMp: 4,
    cooldown: 1,
    learnLevel: 1,
    jobs: ['mage'],
    effects: [{ type: 'DAMAGE', target: 'enemy', multiplier: 1.3, element: 'lightning' }],
  },
  VENOM_CLOUD: {
    id: 'VENOM_CLOUD',
    name: '毒雾',
    mpCost: 14,
    minMp: 5,
    cooldown: 2,
    learnLevel: 3,
    jobs: ['mage'],
    effects: [
      { type: 'DAMAGE', target: 'enemy', multiplier: 0.9, element: 'poison' },
      { type: 'DOT', target: 'enemy', value: 7, duration: 3, element: 'poison', name: '中毒' },
    ],
  },
  JUDGEMENT: {
    id: 'JUDGEMENT',
    name: '圣光裁决',
    mpCost: 24,
    minMp: 10,
    cooldown: 3,
    learnLevel: 6,
    jobs: ['mage'],
    effects: [{ type: 'DAMAGE', target: 'enemy', multiplier: 2.2, element: 'holy' }],
  },
  FLAME_WAVE: {
    id: 'FLAME_WAVE',
    name: '烈焰波',
    mpCost: 22,
    minMp: 9,
    cooldown: 3,
    learnLevel: 7,
    jobs: ['mage'],
    effects: [
      { type: 'DAMAGE', target: 'all_enemies', multiplier: 1.6, element: 'fire' },
      { type: 'DOT', target: 'all_enemies', value: 10, duration: 3, element: 'fire', name: '灼烧' },
    ],
  },
  STATIC_FIELD: {
    id: 'STATIC_FIELD',
    name: '静电场',
    mpCost: 16,
    minMp: 6,
    cooldown: 2,
    learnLevel: 6,
    jobs: ['mage'],
    effects: [
      { type: 'DAMAGE', target: 'enemy', multiplier: 1.1, element: 'lightning' },
      { type: 'DEBUFF', target: 'enemy', stat: 'ATK', valuePct: 0.25, duration: 3, name: '麻痹' },
    ],
  },
  EXECUTION: {
    id: 'EXECUTION',
    name: '斩杀',
    mpCost: 20,
    minMp: 8,
    cooldown: 3,
    learnLevel: 7,
    jobs: ['warrior'],
    effects: [
      { type: 'DAMAGE', target: 'enemy', multiplier: 2.4, element: 'physical' },
      { type: 'STAGGER', target: 'enemy', value: 3 },
    ],
  },
  BLOOD_PACT: {
    id: 'BLOOD_PACT',
    name: '血之契约',
    mpCost: 6,
    minMp: 2,
    cooldown: 2,
    hpCost: 0.15,
    learnLevel: 6,
    jobs: ['warrior'],
    effects: [{ type: 'DAMAGE', target: 'enemy', multiplier: 2.6, element: 'physical' }],
  },
  WHIRLWIND: {
    id: 'WHIRLWIND',
    name: '旋风斩',
    mpCost: 14,
    minMp: 5,
    cooldown: 2,
    learnLevel: 3,
    jobs: ['warrior'],
    effects: [
      { type: 'DAMAGE', target: 'all_enemies', multiplier: 1.5, element: 'physical' },
      { type: 'STAGGER', target: 'all_enemies', value: 1 },
    ],
  },
  BASH: {
    id: 'BASH',
    name: '盾击猛撞',
    mpCost: 10,
    minMp: 4,
    cooldown: 2,
    learnLevel: 2,
    jobs: ['warrior'],
    effects: [
      { type: 'DAMAGE', target: 'enemy', multiplier: 1.3, element: 'physical' },
      { type: 'DEBUFF', target: 'enemy', stat: 'ATK', valuePct: 0.2, duration: 2, name: '震慑' },
      { type: 'STAGGER', target: 'enemy', value: 2 },
    ],
  },
  TITAN_CLEAVE: {
    id: 'TITAN_CLEAVE',
    name: '泰坦重劈',
    mpCost: 24,
    minMp: 9,
    cooldown: 3,
    learnLevel: 8,
    jobs: ['warrior'],
    effects: [
      { type: 'DAMAGE', target: 'enemy', multiplier: 2.8, element: 'physical' },
      { type: 'STAGGER', target: 'enemy', value: 2 },
    ],
  },
  CHAIN_LIGHTNING: {
    id: 'CHAIN_LIGHTNING',
    name: '连锁闪电',
    mpCost: 18,
    minMp: 7,
    cooldown: 2,
    learnLevel: 3,
    jobs: ['mage'],
    effects: [{ type: 'DAMAGE', target: 'all_enemies', multiplier: 1.85, element: 'lightning' }],
  },
  BLIZZARD: {
    id: 'BLIZZARD',
    name: '暴风雪',
    mpCost: 24,
    minMp: 9,
    cooldown: 3,
    learnLevel: 6,
    jobs: ['mage'],
    effects: [
      { type: 'DAMAGE', target: 'all_enemies', multiplier: 2.1, element: 'ice' },
      { type: 'DEBUFF', target: 'all_enemies', stat: 'ATK', valuePct: 0.2, duration: 2, name: '寒霜侵蚀' },
    ],
  },
  ARCANE_OVERLOAD: {
    id: 'ARCANE_OVERLOAD',
    name: '奥术过载',
    mpCost: 20,
    minMp: 8,
    cooldown: 3,
    learnLevel: 7,
    jobs: ['mage'],
    effects: [
      { type: 'DAMAGE', target: 'enemy', multiplier: 2.5, element: 'shadow' },
      { type: 'RESTORE_MP', target: 'self', multiplier: 0.15 },
    ],
  },
  PURIFYING_FLARE: {
    id: 'PURIFYING_FLARE',
    name: '净世圣焰',
    mpCost: 18,
    minMp: 7,
    cooldown: 2,
    learnLevel: null,
    jobs: null,
    effects: [
      { type: 'DAMAGE', target: 'enemy', multiplier: 2.0, element: 'holy' },
      { type: 'DOT', target: 'enemy', value: 8, duration: 3, element: 'fire', name: '圣焰灼烧' },
    ],
  },
  SHADOW_STEP: {
    id: 'SHADOW_STEP',
    name: '暗影步',
    mpCost: 12,
    minMp: 5,
    cooldown: 2,
    learnLevel: null,
    jobs: null,
    effects: [
      { type: 'BUFF', target: 'self', stat: 'ATK', valuePct: 0.25, duration: 2, name: '影袭锋芒' },
      { type: 'DAMAGE', target: 'enemy', multiplier: 1.6, element: 'shadow' },
    ],
  },
};

export const SPELL_ROLE_TEXT: Record<SpellId, string> = {
  HEROIC_STRIKE: '战士起手技，低耗蓝稳定输出，前期主要伤害来源。',
  BATTLEFIELD_BANDAGE: '战士早期治疗，回复量偏低，应急用。',
  FIRST_AID: '战士主力治疗，残血时一口回 70% 最大生命。',
  FIREBALL_IMPACT: '法师起手技，低耗蓝稳定输出，清小怪首选。',
  GLIMMER_HEAL: '法师早期治疗，回复量偏低，应急用。',
  FROST_BOLT: '法师单体高伤冰系，能挂冻结为后续火系融化铺路。',
  GREATER_HEAL: '法师中期治疗，回半血，续航核心。',
  CONE_OF_COLD: '法师群体冰伤，专门清精英战的小怪，单体伤害反而低。',
  FULL_HEAL: '法师满血回复，打精英前开一个等于多条命。',
  METEOR_STORM: '法师最高群体伤害，冷却长，留给带随从的精英。',
  VAMPIRIC_BLAST: '造成伤害并回复其中一半，持久战续航用。',
  CLEAVE: '战士群体攻击，专门处理精英战的两个随从。',
  IRON_WILL: '战士中等治疗，比战场绷带强、比急救术省蓝。',
  BLOODLETTING: '高伤 + 回 60% 伤害量，战士的主要续航手段。',
  ARCANE_MISSILES: '三段小伤害，总输出稳定，吃暴击词条收益高。',
  MANA_SIPHON: '零耗蓝回蓝，空蓝时的自救手段。',
  PHOENIX_FLAME: '火系大伤害并回血，攻守兼备的收尾技。',
  GUARDIAN_LIGHT: '大幅回血兼回蓝，续航最强，只能靠卷轴获得。',
  SHIELD_WALL: '三回合防御 +35%，预判到重击时提前开。',
  WAR_CRY: '三回合攻击 +30%，爆发窗口用。',
  SCORCH: '火伤 + 三回合灼烧，适合打血厚的敌人，也能被火系引爆。',
  ARMOR_BREAK: '打伤并削目标 30% 防御，配合高攻武器滚雪球。',
  FROST_PRISON: '冰伤 + 定身一回合，可以打断蓄力/自愈。',
  ARCANE_EMPOWER: '三回合攻击 +30%，与战吼同效，法师版。',
  SHIELD_OF_LIGHT: '三回合防御 +35%，法师唯一的硬减伤手段。',
  THUNDER_STRIKE: '雷系单体高伤，打冻结目标额外 +30% 并眩晕。',
  SIPHON_LIFE: '吸血版强击，回 60% 伤害量，只能靠卷轴获得。',
  SHATTER_STRIKE: '打伤 + 破甲 + 累积破绽，能更快打满破绽槽。',
  THUNDER_BOLT: '低耗蓝雷系，用来给敌人挂感电标记。',
  VENOM_CLOUD: '毒伤 + 三回合中毒，克制高防敌人（毒无视防御）。',
  JUDGEMENT: '圣光高伤，对亡灵额外 +50%（骷髅/幽灵/堕落骑士等）。',
  FLAME_WAVE: '群体火伤 + 三回合灼烧，烈焰版陨石，清随从最猛。',
  STATIC_FIELD: '雷伤 + 削目标 25% 攻击三回合，打高攻精英的安全牌。',
  EXECUTION: '高倍率斩击 + 大量破绽，残血收割或速开破绽用。',
  BLOOD_PACT: '以自身 HP 为薪柴的爆发技，威力巨大但代价是生命。',
  WHIRLWIND: '战士强化群攻，兼顾全屏破绽积累，克制精英护卫阵。',
  BASH: '实用控场技，重击削减敌人 20% 攻击并累积 2 点破防槽。',
  TITAN_CLEAVE: '战士终极重劈，毁灭级物理倍率与强力破防打击。',
  CHAIN_LIGHTNING: '法师群体雷伤，配合冰冻状态能一口气眩晕多个敌人。',
  BLIZZARD: '大范围暴风雪，冻结铺场的同时削弱敌方全体攻击力。',
  ARCANE_OVERLOAD: '高爆发暗影射线并返还 15% 魔力，保障长线法术循环。',
  PURIFYING_FLARE: '卷轴秘术：圣光净化亡灵并附带圣焰灼烧，兼具后续引爆潜能。',
  SHADOW_STEP: '卷轴秘术：提攻兼暗影突袭，适合一轮爆发抢杀高危目标。',
};

export type WeaponTemplate = Omit<WeaponItem, 'itemId'>;
export type ArmorTemplate = Omit<ArmorItem, 'itemId'>;
export type PotionTemplate = Omit<PotionItem, 'itemId'>;
export type ScrollTemplate = Omit<ScrollItem, 'itemId'>;

export const ITEM_TEMPLATES: {
  weapons: WeaponTemplate[];
  armors: ArmorTemplate[];
  potions: PotionTemplate[];
  scrolls: ScrollTemplate[];
} = {
  weapons: [
    { name: '木棍', itemType: 'weapon', value: 5, shopValue: 10, ATK: 2, damageRange: [1, 3], jobRestriction: null },
    { name: '匕首', itemType: 'weapon', value: 11, shopValue: 22, ATK: 3, damageRange: [2, 4], jobRestriction: null },
    { name: '短剑', itemType: 'weapon', value: 29, shopValue: 58, ATK: 5, damageRange: [3, 6], jobRestriction: ['warrior'] },
    { name: '长剑', itemType: 'weapon', value: 46, shopValue: 92, ATK: 7, damageRange: [4, 8], jobRestriction: ['warrior'] },
    { name: '战斧', itemType: 'weapon', value: 59, shopValue: 118, ATK: 8, damageRange: [5, 9], jobRestriction: ['warrior'] },
    { name: '双手剑', itemType: 'weapon', value: 90, shopValue: 180, ATK: 10, damageRange: [7, 12], jobRestriction: ['warrior'] },
    { name: '法杖', itemType: 'weapon', value: 11, shopValue: 22, ATK: 3, damageRange: [2, 4], jobRestriction: ['mage'] },
    { name: '水晶法杖', itemType: 'weapon', value: 29, shopValue: 58, ATK: 5, damageRange: [3, 6], jobRestriction: ['mage'] },
    { name: '奥术权杖', itemType: 'weapon', value: 40, shopValue: 80, ATK: 6, damageRange: [4, 7], jobRestriction: ['mage'] },
    { name: '橡木法杖', itemType: 'weapon', value: 19, shopValue: 38, ATK: 4, damageRange: [3, 6], jobRestriction: ['mage'] },
    { name: '淬炼战斧', itemType: 'weapon', value: 74, shopValue: 148, ATK: 9, damageRange: [6, 10], jobRestriction: ['warrior'] },
    { name: '破甲长剑', itemType: 'weapon', value: 59, shopValue: 118, ATK: 8, damageRange: [5, 9], jobRestriction: ['warrior'] },
    { name: '奥术之刃', itemType: 'weapon', value: 46, shopValue: 92, ATK: 7, damageRange: [4, 8], jobRestriction: ['mage'] },
    { name: '猎人短弓', itemType: 'weapon', value: 16, shopValue: 32, ATK: 4, damageRange: [3, 7], jobRestriction: null },
    { name: '符文战锤', itemType: 'weapon', value: 74, shopValue: 148, ATK: 9, damageRange: [5, 11], jobRestriction: ['warrior'], special: { lifesteal: 0.1 } },
    { name: '黎明长剑', itemType: 'weapon', value: 59, shopValue: 118, ATK: 8, damageRange: [6, 10], jobRestriction: ['warrior'] },
    { name: '星辉法杖', itemType: 'weapon', value: 46, shopValue: 92, ATK: 7, damageRange: [5, 9], jobRestriction: ['mage'], special: { mp_regen: 3 } },
    { name: '学徒法杖', itemType: 'weapon', value: 19, shopValue: 38, ATK: 4, damageRange: [3, 5], jobRestriction: ['mage'] },
    { name: '龙牙匕首', itemType: 'weapon', value: 34, shopValue: 68, ATK: 6, damageRange: [4, 9], jobRestriction: null, special: { crit: 0.12, crit_damage: 0.1 } },
    { name: '破魔匕首', itemType: 'weapon', value: 24, shopValue: 48, ATK: 5, damageRange: [3, 7], jobRestriction: null, special: { crit: 0.08, mp_regen: 1 } },
    { name: '血饮剑', itemType: 'weapon', value: 46, shopValue: 92, ATK: 7, damageRange: [5, 9], jobRestriction: ['warrior'], special: { lifesteal: 0.15 } },
    { name: '刺客短刃', itemType: 'weapon', value: 19, shopValue: 38, ATK: 4, damageRange: [3, 6], jobRestriction: null, special: { crit: 0.12 } },
    { name: '吸血之刃', itemType: 'weapon', value: 40, shopValue: 80, ATK: 6, damageRange: [4, 7], jobRestriction: ['warrior'], special: { lifesteal: 0.12 } },
    { name: '巨人之锤', itemType: 'weapon', value: 128, shopValue: 256, ATK: 12, damageRange: [9, 15], jobRestriction: ['warrior'] },
    { name: '霜铁短剑', itemType: 'weapon', value: 34, shopValue: 68, ATK: 6, damageRange: [4, 8], jobRestriction: ['warrior'], special: { crit: 0.05 }, setId: 'frostiron', element: 'ice' },
    { name: '霜铁法杖', itemType: 'weapon', value: 29, shopValue: 58, ATK: 5, damageRange: [3, 6], jobRestriction: ['mage'], special: { mp_regen: 1 }, setId: 'frostiron', element: 'ice' },
    { name: '血纹战斧', itemType: 'weapon', value: 59, shopValue: 118, ATK: 8, damageRange: [5, 9], jobRestriction: ['warrior'], special: { lifesteal: 0.08 }, setId: 'bloodrune' },
    { name: '血纹匕首', itemType: 'weapon', value: 29, shopValue: 58, ATK: 5, damageRange: [3, 6], jobRestriction: null, special: { lifesteal: 0.06, crit: 0.05 }, setId: 'bloodrune' },
    { name: '秘银长剑', itemType: 'weapon', value: 74, shopValue: 148, ATK: 9, damageRange: [6, 10], jobRestriction: ['warrior'], special: { mp_regen: 1 }, setId: 'mithril' },
    { name: '秘银法杖', itemType: 'weapon', value: 54, shopValue: 108, ATK: 7, damageRange: [4, 7], jobRestriction: ['mage'], special: { mp_regen: 2 }, setId: 'mithril' },
    { name: '龙魂之刃', itemType: 'weapon', value: 155, shopValue: 310, ATK: 13, damageRange: [8, 14], jobRestriction: ['warrior'], special: { crit: 0.1, spell_fire: 0.15 }, setId: 'dragonheart', element: 'fire' },
    { name: '铁锤', itemType: 'weapon', value: 42, shopValue: 84, ATK: 6, damageRange: [4, 8], jobRestriction: ['warrior'] },
    { name: '疾风双刃', itemType: 'weapon', value: 52, shopValue: 104, ATK: 6, damageRange: [4, 8], jobRestriction: null, special: { crit: 0.14 } },
    { name: '烈焰魔杖', itemType: 'weapon', value: 50, shopValue: 100, ATK: 6, damageRange: [4, 7], jobRestriction: ['mage'], special: { spell_fire: 0.15 }, element: 'fire' },
    { name: '雷鸣权杖', itemType: 'weapon', value: 76, shopValue: 152, ATK: 7, damageRange: [5, 8], jobRestriction: ['mage'], special: { spell_lightning: 0.18, mp_regen: 1 }, setId: 'stormcaller', element: 'lightning' },
    { name: '唤雷战戟', itemType: 'weapon', value: 112, shopValue: 224, ATK: 10, damageRange: [7, 11], jobRestriction: ['warrior'], special: { crit: 0.08, spell_lightning: 0.12 }, setId: 'stormcaller', element: 'lightning' },
    { name: '寒冰巨斧', itemType: 'weapon', value: 118, shopValue: 236, ATK: 10, damageRange: [7, 12], jobRestriction: ['warrior'], special: { spell_ice: 0.15, crit_damage: 0.15 }, setId: 'frostiron', element: 'ice' },
    { name: '晨曦圣剑', itemType: 'weapon', value: 126, shopValue: 252, ATK: 11, damageRange: [7, 12], jobRestriction: ['warrior'], special: { lifesteal: 0.08, spell_holy: 0.2 }, setId: 'sunlight', element: 'holy' },
    { name: '圣辉法典', itemType: 'weapon', value: 96, shopValue: 192, ATK: 9, damageRange: [5, 9], jobRestriction: ['mage'], special: { spell_holy: 0.22, mp_regen: 2 }, setId: 'sunlight', element: 'holy' },
    { name: '影牙匕首', itemType: 'weapon', value: 78, shopValue: 156, ATK: 8, damageRange: [5, 10], jobRestriction: null, special: { crit: 0.16, dodge: 0.08 }, element: 'shadow' },
    { name: '虚空法杖', itemType: 'weapon', value: 130, shopValue: 260, ATK: 11, damageRange: [6, 11], jobRestriction: ['mage'], special: { spell_shadow: 0.22, spell_dmg: 0.1, mp_regen: 2 }, element: 'shadow' },
    { name: '灰烬大剑', itemType: 'weapon', value: 185, shopValue: 370, ATK: 14, damageRange: [10, 16], jobRestriction: ['warrior'], special: { crit: 0.12, crit_damage: 0.25 }, element: 'fire' },
    { name: '星穹魔导杖', itemType: 'weapon', value: 172, shopValue: 344, ATK: 13, damageRange: [8, 13], jobRestriction: ['mage'], special: { spell_dmg: 0.18, mp_discount: 0.12, mp_regen: 3 } },
  ],
  armors: [
    { name: '布衣', itemType: 'armor', value: 10, shopValue: 20, DEF: 1, jobRestriction: null },
    { name: '粗布甲', itemType: 'armor', value: 25, shopValue: 50, DEF: 2, jobRestriction: null },
    { name: '皮甲', itemType: 'armor', value: 44, shopValue: 88, DEF: 3, jobRestriction: ['warrior', 'mage'] },
    { name: '硬皮甲', itemType: 'armor', value: 44, shopValue: 88, DEF: 3, jobRestriction: ['warrior', 'mage'] },
    { name: '鳞甲', itemType: 'armor', value: 88, shopValue: 176, DEF: 5, jobRestriction: ['warrior'] },
    { name: '锁子甲', itemType: 'armor', value: 112, shopValue: 224, DEF: 6, jobRestriction: ['warrior'] },
    { name: '秘银甲', itemType: 'armor', value: 138, shopValue: 276, DEF: 7, jobRestriction: ['warrior'] },
    { name: '板甲', itemType: 'armor', value: 166, shopValue: 332, DEF: 8, jobRestriction: ['warrior'] },
    { name: '龙鳞甲', itemType: 'armor', value: 194, shopValue: 388, DEF: 9, jobRestriction: ['warrior'] },
    { name: '龙魂铠甲', itemType: 'armor', value: 220, shopValue: 440, DEF: 10, jobRestriction: ['warrior'], special: { thorns: 0.15, spell_fire: 0.1 }, setId: 'dragonheart' },
    { name: '丝质长袍', itemType: 'armor', value: 25, shopValue: 50, DEF: 2, jobRestriction: ['mage'] },
    { name: '法师袍', itemType: 'armor', value: 44, shopValue: 88, DEF: 3, jobRestriction: ['mage'] },
    { name: '星辰长袍', itemType: 'armor', value: 65, shopValue: 130, DEF: 4, jobRestriction: ['mage'] },
    { name: '旅者斗篷', itemType: 'armor', value: 25, shopValue: 50, DEF: 2, jobRestriction: null, special: { dodge: 0.08 } },
    { name: '符文板甲', itemType: 'armor', value: 166, shopValue: 332, DEF: 8, jobRestriction: ['warrior'], special: { thorns: 0.15 } },
    { name: '月纹长袍', itemType: 'armor', value: 65, shopValue: 130, DEF: 4, jobRestriction: ['mage'] },
    { name: '秘法护腕', itemType: 'armor', value: 44, shopValue: 88, DEF: 3, jobRestriction: null, special: { mp_regen: 2 } },
    { name: '荆棘斗篷', itemType: 'armor', value: 44, shopValue: 88, DEF: 3, jobRestriction: null, special: { thorns: 0.12, dodge: 0.05 } },
    { name: '游侠皮甲', itemType: 'armor', value: 65, shopValue: 130, DEF: 4, jobRestriction: ['warrior', 'mage'], special: { dodge: 0.1 } },
    { name: '猎人皮甲', itemType: 'armor', value: 44, shopValue: 88, DEF: 3, jobRestriction: null, special: { thorns: 0.12 } },
    { name: '轻羽斗篷', itemType: 'armor', value: 44, shopValue: 88, DEF: 3, jobRestriction: null, special: { dodge: 0.08 } },
    { name: '冥想长袍', itemType: 'armor', value: 25, shopValue: 50, DEF: 2, jobRestriction: ['mage'], special: { mp_regen: 2 } },
    { name: '荆棘护甲', itemType: 'armor', value: 65, shopValue: 130, DEF: 4, jobRestriction: ['warrior', 'mage'], special: { thorns: 0.18 } },
    { name: '守护者板甲', itemType: 'armor', value: 194, shopValue: 388, DEF: 9, jobRestriction: ['warrior'], special: { thorns: 0.1 } },
    { name: '霜铁护甲', itemType: 'armor', value: 65, shopValue: 130, DEF: 4, jobRestriction: ['warrior', 'mage'], special: { crit: 0.03 }, setId: 'frostiron' },
    { name: '血纹长袍', itemType: 'armor', value: 44, shopValue: 88, DEF: 3, jobRestriction: ['warrior', 'mage'], special: { lifesteal: 0.05 }, setId: 'bloodrune' },
    { name: '秘银胸甲', itemType: 'armor', value: 112, shopValue: 224, DEF: 6, jobRestriction: ['warrior'], special: { mp_regen: 1 }, setId: 'mithril' },
    { name: '秘银兜帽', itemType: 'armor', value: 44, shopValue: 88, DEF: 3, jobRestriction: ['mage'], special: { mp_regen: 2 }, setId: 'mithril' },
    { name: '龙魂法袍', itemType: 'armor', value: 210, shopValue: 420, DEF: 5, jobRestriction: ['mage'], special: { spell_fire: 0.15, spell_lightning: 0.15 }, setId: 'dragonheart' },
    { name: '唤雷战铠', itemType: 'armor', value: 104, shopValue: 208, DEF: 6, jobRestriction: ['warrior', 'mage'], special: { spell_lightning: 0.12, crit: 0.04 }, setId: 'stormcaller' },
    { name: '圣阳战甲', itemType: 'armor', value: 118, shopValue: 236, DEF: 6, jobRestriction: ['warrior', 'mage'], special: { spell_holy: 0.15, mp_regen: 1 }, setId: 'sunlight' },
  ],
  potions: [
    { name: '小型生命药水', itemType: 'potion', value: 10, shopValue: 15, effect: 'HP', healValue: 20, minLevel: 1 },
    { name: '中型生命药水', itemType: 'potion', value: 30, shopValue: 40, effect: 'HP', healValue: 50, minLevel: 3 },
    { name: '大型生命药水', itemType: 'potion', value: 55, shopValue: 75, effect: 'HP', healValue: 100, minLevel: 5 },
    { name: '魔法药剂', itemType: 'potion', value: 20, shopValue: 25, effect: 'MP', healValue: 30, minLevel: 2 },
    { name: '大型魔法药剂', itemType: 'potion', value: 45, shopValue: 60, effect: 'MP', healValue: 60, minLevel: 4 },
    { name: '旅行者补给', itemType: 'potion', value: 25, shopValue: 32, effect: 'BOTH', healValue: 45, minLevel: 1 },
    { name: '特效生命药水', itemType: 'potion', value: 80, shopValue: 100, effect: 'HP', healValue: 160, minLevel: 6 },
    { name: '全能药剂', itemType: 'potion', value: 55, shopValue: 80, effect: 'BOTH', healValue: 40, minLevel: 3 },
  ],
  scrolls: [
    { name: '英勇打击卷轴', itemType: 'scroll', value: 50, shopValue: 75, spellEnum: 'HEROIC_STRIKE' },
    { name: '火球冲击卷轴', itemType: 'scroll', value: 60, shopValue: 90, spellEnum: 'FIREBALL_IMPACT' },
    { name: '微光治疗卷轴', itemType: 'scroll', value: 65, shopValue: 98, spellEnum: 'GLIMMER_HEAL' },
    { name: '强效治疗卷轴', itemType: 'scroll', value: 75, shopValue: 113, spellEnum: 'GREATER_HEAL' },
    { name: '冰霜箭卷轴', itemType: 'scroll', value: 75, shopValue: 113, spellEnum: 'FROST_BOLT' },
    { name: '战场绷带卷轴', itemType: 'scroll', value: 80, shopValue: 120, spellEnum: 'BATTLEFIELD_BANDAGE' },
    { name: '冰锥术卷轴', itemType: 'scroll', value: 90, shopValue: 135, spellEnum: 'CONE_OF_COLD' },
    { name: '完全治愈卷轴', itemType: 'scroll', value: 110, shopValue: 165, spellEnum: 'FULL_HEAL' },
    { name: '陨石天降卷轴', itemType: 'scroll', value: 140, shopValue: 210, spellEnum: 'METEOR_STORM' },
    { name: '吸血冲击卷轴', itemType: 'scroll', value: 160, shopValue: 240, spellEnum: 'VAMPIRIC_BLAST' },
    { name: '横扫卷轴', itemType: 'scroll', value: 55, shopValue: 82, spellEnum: 'CLEAVE' },
    { name: '奥术飞弹卷轴', itemType: 'scroll', value: 58, shopValue: 87, spellEnum: 'ARCANE_MISSILES' },
    { name: '钢铁意志卷轴', itemType: 'scroll', value: 72, shopValue: 108, spellEnum: 'IRON_WILL' },
    { name: '嗜血斩卷轴', itemType: 'scroll', value: 105, shopValue: 158, spellEnum: 'BLOODLETTING' },
    { name: '法力虹吸卷轴', itemType: 'scroll', value: 88, shopValue: 132, spellEnum: 'MANA_SIPHON' },
    { name: '凤凰之焰卷轴', itemType: 'scroll', value: 150, shopValue: 225, spellEnum: 'PHOENIX_FLAME' },
    { name: '守护之光卷轴', itemType: 'scroll', value: 150, shopValue: 225, spellEnum: 'GUARDIAN_LIGHT' },
    { name: '盾墙卷轴', itemType: 'scroll', value: 70, shopValue: 105, spellEnum: 'SHIELD_WALL' },
    { name: '战吼卷轴', itemType: 'scroll', value: 100, shopValue: 150, spellEnum: 'WAR_CRY' },
    { name: '灼烧卷轴', itemType: 'scroll', value: 62, shopValue: 93, spellEnum: 'SCORCH' },
    { name: '破甲击卷轴', itemType: 'scroll', value: 100, shopValue: 150, spellEnum: 'ARMOR_BREAK' },
    { name: '冰封卷轴', itemType: 'scroll', value: 125, shopValue: 188, spellEnum: 'FROST_PRISON' },
    { name: '奥术强化卷轴', itemType: 'scroll', value: 135, shopValue: 202, spellEnum: 'ARCANE_EMPOWER' },
    { name: '圣光护盾卷轴', itemType: 'scroll', value: 78, shopValue: 117, spellEnum: 'SHIELD_OF_LIGHT' },
    { name: '雷霆一击卷轴', itemType: 'scroll', value: 118, shopValue: 177, spellEnum: 'THUNDER_STRIKE' },
    { name: '生命虹吸卷轴', itemType: 'scroll', value: 130, shopValue: 195, spellEnum: 'SIPHON_LIFE' },
    { name: '裂地击卷轴', itemType: 'scroll', value: 108, shopValue: 162, spellEnum: 'SHATTER_STRIKE' },
    { name: '雷击卷轴', itemType: 'scroll', value: 66, shopValue: 99, spellEnum: 'THUNDER_BOLT' },
    { name: '毒雾卷轴', itemType: 'scroll', value: 86, shopValue: 129, spellEnum: 'VENOM_CLOUD' },
    { name: '圣光裁决卷轴', itemType: 'scroll', value: 168, shopValue: 252, spellEnum: 'JUDGEMENT' },
    { name: '旋风斩卷轴', itemType: 'scroll', value: 94, shopValue: 141, spellEnum: 'WHIRLWIND' },
    { name: '盾击猛撞卷轴', itemType: 'scroll', value: 78, shopValue: 117, spellEnum: 'BASH' },
    { name: '泰坦重劈卷轴', itemType: 'scroll', value: 176, shopValue: 264, spellEnum: 'TITAN_CLEAVE' },
    { name: '连锁闪电卷轴', itemType: 'scroll', value: 116, shopValue: 174, spellEnum: 'CHAIN_LIGHTNING' },
    { name: '暴风雪卷轴', itemType: 'scroll', value: 158, shopValue: 237, spellEnum: 'BLIZZARD' },
    { name: '奥术过载卷轴', itemType: 'scroll', value: 164, shopValue: 246, spellEnum: 'ARCANE_OVERLOAD' },
    { name: '净世圣焰卷轴', itemType: 'scroll', value: 152, shopValue: 228, spellEnum: 'PURIFYING_FLARE' },
    { name: '暗影步卷轴', itemType: 'scroll', value: 128, shopValue: 192, spellEnum: 'SHADOW_STEP' },
  ],
};

export const SHOP_ITEM_NAMES: Array<[keyof typeof ITEM_TEMPLATES, string]> = [
  ['potions', '小型生命药水'],
  ['potions', '中型生命药水'],
  ['potions', '大型生命药水'],
  ['potions', '魔法药剂'],
  ['potions', '大型魔法药剂'],
  ['potions', '旅行者补给'],
  ['potions', '全能药剂'],
  ['weapons', '匕首'],
  ['weapons', '短剑'],
  ['weapons', '长剑'],
  ['weapons', '铁锤'],
  ['weapons', '法杖'],
  ['weapons', '学徒法杖'],
  ['weapons', '水晶法杖'],
  ['weapons', '烈焰魔杖'],
  ['weapons', '猎人短弓'],
  ['weapons', '刺客短刃'],
  ['weapons', '疾风双刃'],
  ['weapons', '破魔匕首'],
  ['weapons', '霜铁短剑'],
  ['weapons', '霜铁法杖'],
  ['weapons', '血纹匕首'],
  ['weapons', '血纹战斧'],
  ['weapons', '秘银长剑'],
  ['weapons', '秘银法杖'],
  ['weapons', '雷鸣权杖'],
  ['weapons', '影牙匕首'],
  ['armors', '布衣'],
  ['armors', '皮甲'],
  ['armors', '旅者斗篷'],
  ['armors', '丝质长袍'],
  ['armors', '鳞甲'],
  ['armors', '霜铁护甲'],
  ['armors', '血纹长袍'],
  ['armors', '秘银胸甲'],
  ['armors', '秘银兜帽'],
  ['armors', '唤雷战铠'],
  ['armors', '圣阳战甲'],
  ['scrolls', '火球冲击卷轴'],
  ['scrolls', '微光治疗卷轴'],
  ['scrolls', '强效治疗卷轴'],
  ['scrolls', '冰霜箭卷轴'],
  ['scrolls', '雷击卷轴'],
  ['scrolls', '灼烧卷轴'],
  ['scrolls', '横扫卷轴'],
  ['scrolls', '奥术飞弹卷轴'],
  ['scrolls', '盾墙卷轴'],
  ['scrolls', '圣光护盾卷轴'],
  ['scrolls', '盾击猛撞卷轴'],
  ['scrolls', '破甲击卷轴'],
  ['scrolls', '旋风斩卷轴'],
  ['scrolls', '连锁闪电卷轴'],
  ['scrolls', '毒雾卷轴'],
  ['scrolls', '裂地击卷轴'],
  ['scrolls', '冰封卷轴'],
];

export const COMMON_ENEMIES = [
  '哥布林', '骷髅战士', '元素生物', '兽人', '暗影刺客',
  '火焰蜥蜴', '地精掠夺者', '腐朽僵尸', '野生狼群', '剧毒蜘蛛',
  '沼泽蛙人', '锈蚀傀儡', '盗墓贼', '荒原鬣狗', '枯木精', '迷雾幽魂',
  '影狼', '腐沼巨蟾',
  '灰烬魔犬', '寒冰史莱姆', '黑曜石甲虫', '腐化牧师', '雷翼蝙蝠',
];

export const ELITE_ENEMIES = [
  '巨魔首领', '石巨人守卫', '堕落骑士', '深渊蠕虫', '魔法构造体',
  '精英兽人王', '暗影领主', '熔岩巨兽', '冰霜女王',
  '雷霆巨像', '深渊主教', '霜狼王', '熔核机甲', '古墓守望者',
  '蚀骨魔像', '幽冥执政官',
  '炽焰审判官', '深渊剑圣', '虚空编织者', '圣殿堕落骑士',
];

export const RARE_ENEMIES = [
  '游荡骑士', '符文守卫', '沼泽巫医', '猎魔人残影', '水晶巨蝎',
  '荒原掠夺者首领', '秘法失控体', '月影猎豹', '赤瞳魔狼王',
  '血月吸血鬼', '熔铁铸造师', '霜魂女妖',
];

export const UNDEAD_ENEMIES = new Set([
  '堕落骑士', '迷雾幽魂', '暗影领主', '腐朽僵尸',
  '秘法失控体', '游荡骑士', '深渊蠕虫', '骷髅战士',
  '深渊主教', '古墓守望者', '幽冥执政官',
  '腐化牧师', '血月吸血鬼', '霜魂女妖', '圣殿堕落骑士',
]);

export const ENEMY_FAMILIES: Record<string, string> = {
  哥布林: 'swift',
  地精掠夺者: 'swift',
  暗影刺客: 'swift',
  猎魔人残影: 'swift',
  野生狼群: 'berserk',
  荒原鬣狗: 'berserk',
  兽人: 'berserk',
  精英兽人王: 'berserk',
  火焰蜥蜴: 'flame',
  熔岩巨兽: 'flame',
  骷髅战士: 'tough',
  腐朽僵尸: 'tough',
  锈蚀傀儡: 'tough',
  石巨人守卫: 'tough',
  古墓守望者: 'tough',
  元素生物: 'storm',
  魔法构造体: 'storm',
  深渊主教: 'flame',
  迷雾幽魂: 'caster',
  冰霜女王: 'frost',
  秘法失控体: 'storm',
  巨魔首领: 'charger',
  熔核机甲: 'flame',
  雷霆巨像: 'storm',
  枯木精: 'healer',
  沼泽巫医: 'healer',
  深渊蠕虫: 'regen',
  霜狼王: 'frost',
  剧毒蜘蛛: 'venom',
  沼泽蛙人: 'venom',
  水晶巨蝎: 'venom',
  堕落骑士: 'tough',
  暗影领主: 'swift',
  游荡骑士: 'tough',
  盗墓贼: 'swift',
  符文守卫: 'tough',
  荒原掠夺者首领: 'berserk',
  月影猎豹: 'swift',
  影狼: 'swift',
  腐沼巨蟾: 'venom',
  '蚀骨魔像': 'tough',
  '幽冥执政官': 'frost',
  '赤瞳魔狼王': 'berserk',
  '灰烬魔犬': 'flame',
  '寒冰史莱姆': 'frost',
  '黑曜石甲虫': 'spiked',
  '腐化牧师': 'healer',
  '雷翼蝙蝠': 'storm',
  '血月吸血鬼': 'leech',
  '熔铁铸造师': 'charger',
  '霜魂女妖': 'caster',
  '炽焰审判官': 'flame',
  '深渊剑圣': 'swift',
  '虚空编织者': 'caster',
  '圣殿堕落骑士': 'tough',
  '灰烬主宰·卡洛斯': 'flame',
};

export const ENEMY_ELEMENT: Record<string, ElementType> = {
  火焰蜥蜴: 'fire',
  熔岩巨兽: 'fire',
  熔核机甲: 'fire',
  深渊主教: 'fire',
  '灰烬魔犬': 'fire',
  '熔铁铸造师': 'fire',
  '炽焰审判官': 'fire',
  '灰烬主宰·卡洛斯': 'fire',
  冰霜女王: 'ice',
  霜狼王: 'ice',
  水晶巨蝎: 'ice',
  '寒冰史莱姆': 'ice',
  '霜魂女妖': 'ice',
  雷霆巨像: 'lightning',
  魔法构造体: 'lightning',
  元素生物: 'lightning',
  秘法失控体: 'lightning',
  '雷翼蝙蝠': 'lightning',
  迷雾幽魂: 'shadow',
  影狼: 'shadow',
  腐沼巨蟾: 'poison',
  蚀骨魔像: 'poison',
  幽冥执政官: 'shadow',
  '腐化牧师': 'shadow',
  '血月吸血鬼': 'shadow',
  '深渊剑圣': 'shadow',
  '虚空编织者': 'shadow',
  '圣殿堕落骑士': 'shadow',
};

export interface EnemyTraitSpec {
  name: string;
  desc: string;
  dodge?: number;
  berserk?: boolean;
  berserkRatio?: number;
  atkBonus?: number;
  dmgReduction?: number;
  caster?: boolean;
  regenRatio?: number;
  venom?: number;
  charger?: boolean;
  healer?: boolean;
  spikeRatio?: number;
  leechRatio?: number;
  element?: ElementType;
}

export const ENEMY_TRAITS: Record<string, EnemyTraitSpec> = {
  swift: { name: '迅捷', desc: '闪避 +12%，身形飘忽', dodge: 0.12 },
  berserk: { name: '狂暴', desc: '血量低于 40% 时攻击 +25%', berserk: true, berserkRatio: 0.4, atkBonus: 0.25 },
  tough: { name: '铁皮', desc: '受到伤害 -15%', dmgReduction: 0.15 },
  caster: { name: '施法', desc: '每 3 回合放一次无视护甲的法术', caster: true },
  regen: { name: '再生', desc: '每回合恢复 4% 最大生命', regenRatio: 0.04 },
  venom: { name: '剧毒', desc: '命中后给你挂 2 回合中毒', venom: 3 },
  charger: { name: '蓄力', desc: '每 3 回合蓄力，下一击伤害翻倍', charger: true },
  healer: { name: '自愈', desc: '残血时自我治疗，需要抢伤害', healer: true },
  spiked: { name: '尖刺', desc: '近战击中它会受到 15% 反刺伤害', spikeRatio: 0.15 },
  leech: { name: '嗜血', desc: '命中后吸取 35% 造成伤害的生命', leechRatio: 0.35 },
  flame: { name: '烈焰', desc: '火系攻击，会给你挂灼烧', element: 'fire' },
  frost: { name: '霜寒', desc: '冰系攻击，会给你挂冻结', element: 'ice' },
  storm: { name: '雷暴', desc: '雷系攻击，会给你挂感电', element: 'lightning' },
};

export const ELEMENT_STATUS: Record<string, [string, 'dot' | 'chill' | 'shock', number, number]> = {
  fire: ['灼烧', 'dot', 4, 2],
  ice: ['冻结', 'chill', 0, 2],
  lightning: ['感电', 'shock', 0, 2],
  shadow: ['暗蚀', 'dot', 3, 2],
  poison: ['中毒', 'dot', 5, 2],
};

export const ENEMY_RESISTS: Record<string, Partial<Record<ElementType, number>>> = {
  熔岩巨兽: { fire: 0.25, ice: 1.4 },
  火焰蜥蜴: { fire: 0.5, ice: 1.25 },
  冰霜女王: { ice: 0.35, fire: 1.4 },
  石巨人守卫: { physical: 0.85 },
  雷霆巨像: { lightning: 0.4, physical: 1.1 },
  熔核机甲: { fire: 0.4, lightning: 1.2 },
  元素生物: { fire: 0.7, ice: 0.7 },
  水晶巨蝎: { physical: 0.9, lightning: 1.15 },
  月影猎豹: { shadow: 0.5, holy: 1.2 },
  蚀骨魔像: { physical: 0.75, poison: 0.2, holy: 1.4 },
  幽冥执政官: { shadow: 0.3, holy: 1.5, physical: 1.1 },
  影狼: { shadow: 0.5, fire: 1.2 },
  腐沼巨蟾: { poison: 0.2, lightning: 1.25 },
  '灰烬魔犬': { fire: 0.5, ice: 1.3 },
  '寒冰史莱姆': { ice: 0.3, fire: 1.5, physical: 0.9 },
  '黑曜石甲虫': { physical: 0.75, lightning: 1.3 },
  '腐化牧师': { shadow: 0.5, holy: 1.5 },
  '雷翼蝙蝠': { lightning: 0.4, ice: 1.25 },
  '血月吸血鬼': { shadow: 0.4, fire: 1.35, holy: 1.5 },
  '熔铁铸造师': { fire: 0.35, ice: 1.35 },
  '霜魂女妖': { ice: 0.4, fire: 1.35, holy: 1.4 },
  '炽焰审判官': { fire: 0.35, ice: 1.4 },
  '深渊剑圣': { shadow: 0.5, holy: 1.25 },
  '虚空编织者': { shadow: 0.3, holy: 1.45 },
  '圣殿堕落骑士': { physical: 0.85, holy: 1.5 },
  '灰烬主宰·卡洛斯': { fire: 0.5, ice: 1.35, holy: 1.25 },
};

export function traitForName(name: string): string {
  const fam = ENEMY_FAMILIES[name];
  if (fam && ENEMY_TRAITS[fam]) return fam;
  const keys = Object.keys(ENEMY_TRAITS);
  let sum = 0;
  for (let i = 0; i < name.length; i++) sum += name.charCodeAt(i);
  return keys[sum % keys.length];
}

export const TAVERN_MESSAGES = [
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
];

export const SIGN_STORIES = [
  "古老的字迹：'这片土地被暗影笼罩，唯有勇者能驱散邪恶...'",
  "旅行者留言：'从这里往东方走3天，能看到一座废弃的城堡...'",
  "褪色的告示：'十年前，一支探险队进入北方森林后再也没出来...'",
  "冒险家涂鸦：'不要相信酒馆里那个戴红帽的商人，他卖假货！'",
];

export const SIGN_WARNINGS = [
  '村民警告：夜晚不要在野外逗留，暗影生物会变得狂暴！',
  '老兵提示：骷髅战士怕光，用圣光法术对付它们！',
  '矿工留言：精英怪物死后会留下好东西，但它们的意图要看清。',
  '朝圣者留言：带 + 号的是古老神龛，能给你一份契约，想清楚再碰。',
];

export const BOUNTY_TEMPLATES: Array<{
  id: string;
  name: string;
  desc: string;
  metric: 'kills' | 'elites' | 'steps' | 'events';
  need: number;
  gold: number;
  exp: number;
}> = [
  { id: 'clear', name: '清剿委托', desc: '请人清理附近的威胁。', metric: 'kills', need: 5, gold: 80, exp: 40 },
  { id: 'elite', name: '精英悬赏', desc: '有人出高价要精英的脑袋。', metric: 'elites', need: 1, gold: 180, exp: 120 },
  { id: 'explore', name: '测绘委托', desc: '商会想知道这带地形。', metric: 'steps', need: 60, gold: 100, exp: 30 },
  { id: 'event', name: '异象调查', desc: '最近怪事频发，去看看吧。', metric: 'events', need: 3, gold: 140, exp: 70 },
  { id: 'elite2', name: '双精英悬赏', desc: '两个精英都有人要。', metric: 'elites', need: 2, gold: 320, exp: 220 },
  { id: 'grind', name: '大额清剿', desc: '积少成多，也是一笔钱。', metric: 'kills', need: 12, gold: 200, exp: 100 },
];

export const BOUNTY_SLOTS = 3;
export const BOUNTY_GOLD_BASE = 60;
export const BOUNTY_GOLD_PER_DIST = 8;
export const BOUNTY_GOLD_ELITE = 120;
export const BOUNTY_EXP_BASE = 30;
export const BOUNTY_EXP_PER_DIST = 4;
export const BOUNTY_EXP_ELITE = 60;

export interface BiomeSpec {
  id: BiomeId;
  name: string;
  shortEffect: string;
  combatDesc: string;
  accentColor: string;
}

export const BIOME_INFO: Record<BiomeId, BiomeSpec> = {
  meadow: {
    id: 'meadow',
    name: '荒野林地',
    shortEffect: '地势平稳',
    combatDesc: '开阔草地，双方均无地形修正。',
    accentColor: '#4ade80',
  },
  swamp: {
    id: 'swamp',
    name: '腐化沼泽',
    shortEffect: '毒伤+20% / 每2回合毒雾',
    combatDesc: '毒系伤害 +20%；每 2 回合沼气弥漫令敌方中毒（可配合火攻引爆）。',
    accentColor: '#84cc16',
  },
  frost: {
    id: 'frost',
    name: '冰封峡谷',
    shortEffect: '冰伤+20% · 火-10% / 开战寒霜',
    combatDesc: '冰系伤害 +20%、火系 -10%；开战寒气给非冰系敌挂冻结（可配合火/雷反应）。',
    accentColor: '#38bdf8',
  },
  ruins: {
    id: 'ruins',
    name: '古代遗迹',
    shortEffect: '反应+15% · 施法-1MP',
    combatDesc: '奥术石阵共鸣：元素反应伤害 +15%，所有法术 MP 消耗 -1（最低 1）。',
    accentColor: '#a855f7',
  },
  ashland: {
    id: 'ashland',
    name: '灰烬焦土',
    shortEffect: '火伤+20% · 冰-15% / 灼热余烬',
    combatDesc: '火系伤害 +20%、冰系 -15%；每 2 回合余烬翻涌给敌方施加灼烧。',
    accentColor: '#f97316',
  },
};

export interface RelicSpec {
  id: RelicId;
  name: string;
  short: string;
  desc: string;
}

export const RELIC_CATALOG: Record<RelicId, RelicSpec> = {
  ash_heart: {
    id: 'ash_heart',
    name: '灰烬之心',
    short: '首击必暴并附火伤',
    desc: '每场战斗第一次攻击或伤害法术必定暴击，并额外造成 25% ATK 火焰伤害。',
  },
  breaker_badge: {
    id: 'breaker_badge',
    name: '破阵徽记',
    short: '对破绽敌伤+25%',
    desc: '敌人处于破绽脆弱或定身状态时，你对其造成的全部伤害 +25%。',
  },
  blood_chalice: {
    id: 'blood_chalice',
    name: '猩红圣杯',
    short: '击杀回12% HP',
    desc: '战斗中每击败一个敌人（含精英随从），立即恢复 12% 最大生命。',
  },
  frost_prism: {
    id: 'frost_prism',
    name: '寒霜棱镜',
    short: '元素反应回3MP并破防+1',
    desc: '每次触发元素反应，额外恢复 3 MP 并对目标施加 +1 破防值。',
  },
  fortune_coin: {
    id: 'fortune_coin',
    name: '幸运古币',
    short: '战后金币+25%',
    desc: '战斗胜利金币收益 +25%，并略微提升精英战掉落品质。',
  },
  seer_eye: {
    id: 'seer_eye',
    name: '先知之眼',
    short: '侦察视野+1格',
    desc: '在地图移动与传送时，迷雾侦察半径 +1 格（开图更快）。',
  },
};

