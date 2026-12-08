export type JobId = 'warrior' | 'mage';
export type DifficultyId = 'easy' | 'normal' | 'hard';
export type ElementType = 'physical' | 'fire' | 'ice' | 'lightning' | 'holy' | 'poison' | 'shadow';
export type StatusKind = 'buff' | 'debuff' | 'dot' | 'stun' | 'chill' | 'shock' | 'vulnerable' | 'block';
export type ZoneId = 'outer' | 'mid' | 'core';
export type BiomeId = 'meadow' | 'swamp' | 'frost' | 'ruins' | 'ashland';
export type RelicId =
  | 'ash_heart'
  | 'breaker_badge'
  | 'blood_chalice'
  | 'frost_prism'
  | 'fortune_coin'
  | 'seer_eye';

export type SpellId =
  | 'HEROIC_STRIKE'
  | 'BATTLEFIELD_BANDAGE'
  | 'FIRST_AID'
  | 'FIREBALL_IMPACT'
  | 'GLIMMER_HEAL'
  | 'FROST_BOLT'
  | 'GREATER_HEAL'
  | 'CONE_OF_COLD'
  | 'FULL_HEAL'
  | 'METEOR_STORM'
  | 'VAMPIRIC_BLAST'
  | 'CLEAVE'
  | 'IRON_WILL'
  | 'BLOODLETTING'
  | 'ARCANE_MISSILES'
  | 'MANA_SIPHON'
  | 'PHOENIX_FLAME'
  | 'GUARDIAN_LIGHT'
  | 'SHIELD_WALL'
  | 'WAR_CRY'
  | 'SCORCH'
  | 'ARMOR_BREAK'
  | 'FROST_PRISON'
  | 'ARCANE_EMPOWER'
  | 'SHIELD_OF_LIGHT'
  | 'THUNDER_STRIKE'
  | 'SIPHON_LIFE'
  | 'SHATTER_STRIKE'
  | 'THUNDER_BOLT'
  | 'VENOM_CLOUD'
  | 'JUDGEMENT'
  | 'FLAME_WAVE'
  | 'STATIC_FIELD'
  | 'EXECUTION'
  | 'BLOOD_PACT'
  | 'WHIRLWIND'
  | 'BASH'
  | 'TITAN_CLEAVE'
  | 'CHAIN_LIGHTNING'
  | 'BLIZZARD'
  | 'ARCANE_OVERLOAD'
  | 'PURIFYING_FLARE'
  | 'SHADOW_STEP';

export type EffectType =
  | 'DAMAGE'
  | 'HEAL'
  | 'RESTORE_MP'
  | 'BUFF'
  | 'DEBUFF'
  | 'DOT'
  | 'STUN'
  | 'STAGGER';

export enum MapTileType {
  EMPTY = '.',
  PLAYER = 'P',
  ENEMY = 'E',
  ITEM = '!',
  SIGN = '?',
  UNEXPLORED = '·',
  SHOP = '$',
  INN = 'Z',
  TAVERN = 'T',
  SHRINE = '+',
  SPRING = 'F',
  LOCKED = '#',
  CORE = 'C',
}

export interface StatusEffect {
  name: string;
  kind: StatusKind;
  value: number;
  duration: number;
  stat?: 'ATK' | 'DEF' | string | null;
  valuePct: number;
  element?: ElementType | null;
  addedThisTurn: boolean;
}

export interface SpellEffectSpec {
  type: EffectType;
  target: 'self' | 'enemy' | 'all_enemies';
  multiplier?: number;
  element?: ElementType;
  basedOnDamageDealt?: number;
  stat?: 'ATK' | 'DEF';
  valuePct?: number;
  duration?: number;
  value?: number;
  name?: string;
}

export interface SpellSpec {
  id: SpellId;
  name: string;
  mpCost: number;
  minMp: number;
  cooldown?: number;
  hpCost?: number;
  learnLevel: number | null;
  jobs: JobId[] | null;
  effects: SpellEffectSpec[];
}

export type SpecialStats = Record<string, number>;

export interface StoredAffix {
  id: string;
  key: string;
  value: number;
  sourceName: string;
}

export interface WeaponItem {
  itemId: string;
  itemType: 'weapon';
  name: string;
  value: number;
  shopValue?: number;
  ATK: number;
  damageRange: [number, number];
  jobRestriction: JobId[] | null;
  special?: SpecialStats;
  setId?: string | null;
  element?: ElementType | null;
  upgradeLevel?: number;
  isEmpty?: boolean;
}

export interface ArmorItem {
  itemId: string;
  itemType: 'armor';
  name: string;
  value: number;
  shopValue?: number;
  DEF: number;
  jobRestriction: JobId[] | null;
  special?: SpecialStats;
  setId?: string | null;
  upgradeLevel?: number;
  isEmpty?: boolean;
}

export interface PotionItem {
  itemId: string;
  itemType: 'potion';
  name: string;
  value: number;
  shopValue?: number;
  effect: 'HP' | 'MP' | 'BOTH';
  healValue: number;
  minLevel?: number;
  quantity?: number;
}

export interface ScrollItem {
  itemId: string;
  itemType: 'scroll';
  name: string;
  value: number;
  shopValue?: number;
  spellEnum: SpellId;
  quantity?: number;
}

export interface GoldPouchItem {
  itemId: string;
  itemType: 'gold';
  name: string;
  value: number;
  amount: number;
}

export type GameItem = WeaponItem | ArmorItem | PotionItem | ScrollItem | GoldPouchItem;

export interface ContractSpec {
  id: 'blood' | 'arcane' | 'iron';
  name: string;
  desc: string;
  atkMult?: number;
  spellMult?: number;
  damageTaken: number;
}

export type TalentKey = 'battle' | 'survival' | 'focus' | 'alchemy' | 'tactics' | 'fortune';

export interface Talents {
  battle: number;
  survival: number;
  focus: number;
  alchemy: number;
  tactics: number;
  fortune: number;
}

export interface PlayerState {
  name: string;
  job: JobId;
  level: number;
  exp: number;
  expToNext: number;
  gold: number;
  HP: number;
  MP: number;
  HP_MAX: number;
  MP_MAX: number;
  ATK: number;
  DEF: number;
  spells: SpellId[];
  effects: StatusEffect[];
  inventory: {
    potions: PotionItem[];
    scrolls: ScrollItem[];
    weapons: WeaponItem[];
    armors: ArmorItem[];
  };
  weapon: WeaponItem;
  armor: ArmorItem;
  talents: Talents;
  talentPoints: number;
  contract: ContractSpec | null;
  hermitGifts: string[];
  spellReadyRound: Record<string, number>;
  essence: number;
  storedAffixes: StoredAffix[];
  utilities: {
    torches: number;
    waystones: number;
  };
  relics?: RelicId[];
}

export interface EnemyIntent {
  kind: 'attack' | 'heavy' | 'charge' | 'cast' | 'heal' | 'stunned';
  text: string;
}

export interface EnemyState {
  id: string;
  name: string;
  level: number;
  enemyType: 'common' | 'rare' | 'elite';
  isBoss?: boolean;
  isEscort?: boolean;
  HP: number;
  HP_MAX: number;
  ATK: number;
  DEF: number;
  damageRange: [number, number];
  expValue: number;
  goldDrop: number;
  loot: GameItem[];
  traitKey: string;
  isUndead: boolean;
  element: ElementType | null;
  effects: StatusEffect[];
  stagger: number;
  vulnerableTurns: number;
  phaseTwo: boolean;
  intent: EnemyIntent | null;
  charged: boolean;
  healGuardHp: number | null;
  diff: { hp: number; atk: number; gold: number; exp: number };
}

export interface GameMapState {
  width: number;
  height: number;
  baseGrid: MapTileType[][];
  grid: MapTileType[][];
  explored: boolean[][];
  visited: boolean[][];
  eliteEnemies: [number, number][];
  valuableTreasures: [number, number][];
  eventTiles: [number, number][];
  biomes?: BiomeId[][];
}

export interface BountyItem {
  id: string;
  name: string;
  desc?: string;
  gold: number;
  exp: number;
  target?: [number, number];
  isElite?: boolean;
  seen?: boolean;
  metric?: 'kills' | 'elites' | 'steps' | 'events';
  need?: number;
  baseline?: number;
}

export interface RunStats {
  steps: number;
  kills: number;
  elites: number;
  events: number;
  deaths: number;
}

export type LogTone = 'normal' | 'good' | 'bad' | 'warn' | 'gold' | 'mp' | 'xp' | 'title' | 'dim';
export type LogCategory = 'combat' | 'loot' | 'explore' | 'system';

export interface LogMessage {
  id: string;
  text: string;
  tone: LogTone;
  category?: LogCategory;
  time?: string;
}

export interface CodexEnemyEntry {
  seen: number;
  defeated: number;
}

export interface CodexData {
  enemies: Record<string, CodexEnemyEntry>;
  items: string[];
  spells: string[];
  sets: string[];
}

export type RandomEventId =
  | 'altar'
  | 'wandering_merchant'
  | 'wounded_adventurer'
  | 'cursed_chest'
  | 'gambler'
  | 'mist'
  | 'trap'
  | 'campfire'
  | 'old_well'
  | 'rune_slate'
  | 'hermit_hut'
  | 'mirror_mage'
  | 'knight_clue'
  | 'knight_camp'
  | 'knight_finale';

export interface EventChoiceOption {
  id: string;
  label: string;
  hint?: string;
  disabled?: boolean;
}

export interface ActiveEventModal {
  eventId: RandomEventId;
  title: string;
  description: string;
  choices: EventChoiceOption[];
  resolvedText?: string;
}

export interface EliteRewardOption {
  id: string;
  kind: 'scroll' | 'equip' | 'gold_potion' | 'relic';
  label: string;
  detail: string;
  itemTemplate?: Record<string, unknown>;
  goldAmount?: number;
  relicId?: RelicId;
}

export interface BattleAnimationCue {
  id: string;
  actor: 'player' | 'enemy';
  actorIndex: number;
  target: 'player' | 'enemy';
  targetIndex: number;
  kind: 'slash' | 'spell' | 'heal' | 'block' | 'hit' | 'miss' | 'reaction' | 'stagger' | 'ko' | 'charge' | 'dot';
  element?: ElementType | null;
  value?: number;
  isCrit?: boolean;
  label?: string;
}

export interface BattleContext {
  mainEnemy: EnemyState;
  escorts: EnemyState[];
  targetIndex: number;
  roundNo: number;
  ended: boolean;
  outcome: 'ongoing' | 'victory' | 'fled' | 'defeat';
  eliteRewardPending: EliteRewardOption[] | null;
  pendingDeathSummary: boolean;
  playerTookDamage?: boolean;
  reactionsTriggered?: number;
  comboCount?: number;
  maxCombo?: number;
  damageDealt?: number;
  damageTaken?: number;
  healingDone?: number;
  biome?: BiomeId;
  ashHeartPrimed?: boolean;
  fromEventCoord?: [number, number] | null;
}

export interface EquipSnapshot {
  atk: number;
  defense: number;
  dmgMin: number;
  dmgMax: number;
  crit: number;
  critDmg: number;
  dodge: number;
  lifesteal: number;
  thorns: number;
  mpRegen: number;
  spellPower: number;
  mpDiscount: number;
  damageTaken: number;
  sets: string[];
  weapon: string;
  armor: string;
}

export interface EquipDiffMetric {
  key: keyof Pick<
    EquipSnapshot,
    | 'atk'
    | 'defense'
    | 'dmgMin'
    | 'dmgMax'
    | 'crit'
    | 'critDmg'
    | 'dodge'
    | 'lifesteal'
    | 'thorns'
    | 'mpRegen'
    | 'spellPower'
    | 'mpDiscount'
  >;
  label: string;
  unit: 'flat' | 'pct' | 'int';
  before: number;
  after: number;
  deltaText: string;
  style: 'good' | 'bad' | 'dim';
}

export interface EquipPreviewResult {
  slotName: '武器' | '护甲';
  currentName: string;
  newName: string;
  isEmptySlot: boolean;
  metrics: EquipDiffMetric[];
  lostSets: string[];
  gainedSets: string[];
  keptSets: string[];
  specialDiff: Array<{ text: string; style: 'good' | 'bad' }>;
  verdictText: string;
  verdictStyle: 'good' | 'bad' | 'warn' | 'dim';
  powerDeltaPct: number;
}

export interface GameState {
  player: PlayerState;
  map: GameMapState;
  playerPos: [number, number];
  difficulty: DifficultyId;
  stats: RunStats;
  bounties: BountyItem[];
  bountiesDone: number;
  threat: number;
  bossPos: [number, number];
  bossDefeated: boolean;
  shopSeed: number;
  battle: BattleContext | null;
  victoryTriggered: boolean;
  summaryMode: null | 'victory' | 'retire';
  mapSeed?: string;
  knightChainStage?: number;
  recentLogs?: LogMessage[];
  futureVersion?: number | null;
}
