import {
  BALANCE,
  BOUNTY_EXP_BASE,
  BOUNTY_EXP_ELITE,
  BOUNTY_EXP_PER_DIST,
  BOUNTY_GOLD_BASE,
  BOUNTY_GOLD_ELITE,
  BOUNTY_GOLD_PER_DIST,
  BOUNTY_SLOTS,
  BOUNTY_TEMPLATES,
  CONTRACTS,
  GAME_CONSTANTS,
  ITEM_TEMPLATES,
  JOB_GROWTH,
  JOB_NAMES,
  SIGN_STORIES,
  SIGN_WARNINGS,
  SPELL_BOOK,
  TALENT_INFO,
  TAVERN_MESSAGES,
} from './data';
import {
  addEffect,
  aliveFoes,
  createCoreBoss,
  createEmptyArmor,
  createEmptyWeapon,
  createEnemy,
  createItemFromTemplate,
  createRandomEnemy,
  createStatusEffect,
  getSpellsForLevel,
  healCombatant,
  nextId,
  planAllEnemyIntents,
  restorePlayerMp,
  setupEscortsForElite,
} from './combat';
import {
  LootGenerator,
  canAddItemToInventory,
  canEquipItem,
  getShopInventory,
  summarizeSellAdvice,
} from './equipPreview';
import type {
  ActiveEventModal,
  ArmorItem,
  BattleContext,
  BountyItem,
  DifficultyId,
  EliteRewardOption,
  EnemyState,
  GameItem,
  GameMapState,
  GameState,
  JobId,
  LogMessage,
  PlayerState,
  PotionItem,
  RandomEventId,
  ScrollItem,
  TalentKey,
  WeaponItem,
  ZoneId,
} from './types';
import { MapTileType } from './types';

function makeLog(text: string, tone: LogMessage['tone'] = 'normal'): LogMessage {
  return { id: nextId('log'), text, tone };
}

export function createPlayer(name: string, job: JobId, rng?: () => number): PlayerState {
  const growth = JOB_GROWTH[job] ?? JOB_GROWTH.warrior;
  const r = rng ?? Math.random;
  const rPair = ([lo, hi]: [number, number]) => lo + Math.floor(r() * (hi - lo + 1));

  const hpMax = rPair(growth.initial[0]);
  const mpMax = rPair(growth.initial[1]);
  const atk = rPair(growth.initial[2]);
  const def = rPair(growth.initial[3]);

  const starterPotion = createItemFromTemplate(
    ITEM_TEMPLATES.potions[0] as unknown as Record<string, unknown>
  ) as PotionItem;
  starterPotion.quantity = GAME_CONSTANTS.STARTING_POTIONS;

  return {
    name: name.trim() || (job === 'warrior' ? '灰烬剑士' : '边境术士'),
    job,
    level: 1,
    exp: 0,
    expToNext: GAME_CONSTANTS.EXP_BASE,
    gold: GAME_CONSTANTS.STARTING_GOLD,
    HP: hpMax,
    MP: mpMax,
    HP_MAX: hpMax,
    MP_MAX: mpMax,
    ATK: atk,
    DEF: def,
    spells: getSpellsForLevel(job, 1),
    effects: [],
    inventory: {
      potions: [starterPotion],
      scrolls: [],
      weapons: [],
      armors: [],
    },
    weapon: createEmptyWeapon(),
    armor: createEmptyArmor(),
    talents: { battle: 0, survival: 0, focus: 0, alchemy: 0, tactics: 0, fortune: 0 },
    talentPoints: 0,
    contract: null,
    hermitGifts: [],
    spellReadyRound: {},
    utilities: { torches: 1, waystones: 1 },
  };
}

export function applyLevelUp(player: PlayerState, rng?: () => number): LogMessage[] {
  const logs: LogMessage[] = [];
  const growth = JOB_GROWTH[player.job] ?? JOB_GROWTH.warrior;
  const r = rng ?? Math.random;
  const rPair = ([lo, hi]: [number, number]) => lo + Math.floor(r() * (hi - lo + 1));

  player.level += 1;
  player.expToNext = Math.trunc(GAME_CONSTANTS.EXP_BASE * Math.pow(player.level, GAME_CONSTANTS.EXP_EXPONENT));

  const hpGain = rPair(growth.levelUp[0]) + Math.trunc(player.level / 2);
  const mpGain = rPair(growth.levelUp[1]);
  const atkGain = rPair(growth.levelUp[2]) + Math.trunc(player.level / 3);
  const defGain = rPair(growth.levelUp[3]);

  player.HP_MAX += hpGain;
  player.MP_MAX += mpGain;
  player.ATK += atkGain;
  player.DEF += defGain;
  player.HP = player.HP_MAX;
  player.MP = player.MP_MAX;
  player.talentPoints += GAME_CONSTANTS.TALENT_POINTS_PER_LEVEL;

  logs.push(makeLog(`★ 升级了！到达 Lv.${player.level}！`, 'gold'));
  logs.push(makeLog(`  HP+${hpGain}  MP+${mpGain}  ATK+${atkGain}  DEF+${defGain}  天赋点+${GAME_CONSTANTS.TALENT_POINTS_PER_LEVEL}`, 'good'));

  const unlockable = getSpellsForLevel(player.job, player.level);
  for (const sp of unlockable) {
    if (!player.spells.includes(sp)) {
      player.spells.push(sp);
      logs.push(makeLog(`  ✦ 自动领悟新法术：${SPELL_BOOK[sp].name}！`, 'mp'));
    }
  }
  return logs;
}

export function gainPlayerExp(player: PlayerState, amount: number, rng?: () => number): LogMessage[] {
  const logs: LogMessage[] = [];
  if (amount <= 0) return logs;
  player.exp += Math.trunc(amount);
  while (player.exp >= player.expToNext) {
    player.exp -= player.expToNext;
    logs.push(...applyLevelUp(player, rng));
  }
  return logs;
}

export function allocateTalent(
  player: PlayerState,
  key: TalentKey
): { ok: boolean; logs: LogMessage[] } {
  if (player.talentPoints <= 0) {
    return { ok: false, logs: [makeLog('没有可用的天赋点。', 'warn')] };
  }
  player.talentPoints -= 1;
  player.talents[key] = (player.talents[key] ?? 0) + 1;
  if (key === 'survival') {
    player.HP_MAX += 8;
    player.HP = Math.min(player.HP_MAX, player.HP + 8);
  }
  const info = TALENT_INFO.find((t) => t.key === key);
  return {
    ok: true,
    logs: [makeLog(`天赋「${info?.title ?? key}」提升至 Lv.${player.talents[key]}！`, 'good')],
  };
}

export function zoneOf(x: number, y: number): ZoneId {
  const depth = x + y;
  if (depth >= GAME_CONSTANTS.ZONE_CORE_DEPTH) return 'core';
  if (depth >= GAME_CONSTANTS.ZONE_MID_DEPTH) return 'mid';
  return 'outer';
}

export function zoneName(zone: ZoneId): string {
  if (zone === 'core') return '深处·灰烬核心';
  if (zone === 'mid') return '中层·幽暗林地';
  return '外围·边境荒野';
}

export function exploreAround(map: GameMapState, cx: number, cy: number, radius = BALANCE.EXPLORE_RADIUS): void {
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx >= 0 && nx < map.width && ny >= 0 && ny < map.height) {
        map.explored[ny][nx] = true;
      }
    }
  }
}

export function getVisitedCount(map: GameMapState): number {
  let count = 0;
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      if (map.visited[y][x]) count += 1;
    }
  }
  return count;
}

export function getVictoryThreshold(map: GameMapState): number {
  return Math.max(1, Math.trunc(map.width * map.height * BALANCE.VICTORY_EXPLORE_RATIO));
}

export function countNearbyDanger(map: GameMapState, cx: number, cy: number): { enemies: number; elites: number } {
  let enemies = 0;
  let elites = 0;
  const eliteSet = new Set(map.eliteEnemies.map(([ex, ey]) => `${ex},${ey}`));
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (dx === 0 && dy === 0) continue;
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx >= 0 && nx < map.width && ny >= 0 && ny < map.height) {
        if (map.grid[ny][nx] === MapTileType.ENEMY) {
          enemies += 1;
          if (eliteSet.has(`${nx},${ny}`)) elites += 1;
        }
      }
    }
  }
  return { enemies, elites };
}

export function generateMap(): GameMapState {
  const w = GAME_CONSTANTS.MAP_WIDTH;
  const h = GAME_CONSTANTS.MAP_HEIGHT;
  const baseGrid: MapTileType[][] = Array.from({ length: h }, () => Array(w).fill(MapTileType.EMPTY));
  const explored: boolean[][] = Array.from({ length: h }, () => Array(w).fill(false));
  const visited: boolean[][] = Array.from({ length: h }, () => Array(w).fill(false));

  const occupied = new Set<string>(['0,0']);
  const coords: Array<[number, number]> = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!(x === 0 && y === 0)) coords.push([x, y]);
    }
  }

  const pickFromZone = (zones: ZoneId[]): [number, number] => {
    const candidates = coords.filter(([x, y]) => !occupied.has(`${x},${y}`) && zones.includes(zoneOf(x, y)));
    const fallback = candidates.length ? candidates : coords.filter(([x, y]) => !occupied.has(`${x},${y}`));
    const chosen = fallback[Math.floor(Math.random() * fallback.length)];
    occupied.add(`${chosen[0]},${chosen[1]}`);
    return chosen;
  };

  // Place Core Boss Throne in deepest core corner
  const deepestCore = coords
    .filter(([x, y]) => !occupied.has(`${x},${y}`) && zoneOf(x, y) === 'core')
    .sort((a, b) => (b[0] + b[1]) - (a[0] + a[1]));
  const bossPool = deepestCore.slice(0, Math.min(3, deepestCore.length));
  const bossCoord = bossPool.length ? bossPool[Math.floor(Math.random() * bossPool.length)] : [w - 1, h - 1];
  occupied.add(`${bossCoord[0]},${bossCoord[1]}`);
  baseGrid[bossCoord[1]][bossCoord[0]] = MapTileType.CORE;

  // Place special locations
  const placeSpecial = (type: MapTileType, count: number, zones: ZoneId[]) => {
    for (let i = 0; i < count; i++) {
      const [x, y] = pickFromZone(zones);
      baseGrid[y][x] = type;
    }
  };

  placeSpecial(MapTileType.INN, GAME_CONSTANTS.SPECIAL_LOCATION_COUNTS.INN, ['outer', 'mid']);
  placeSpecial(MapTileType.SHOP, GAME_CONSTANTS.SPECIAL_LOCATION_COUNTS.SHOP, ['outer', 'mid', 'core']);
  placeSpecial(MapTileType.TAVERN, GAME_CONSTANTS.SPECIAL_LOCATION_COUNTS.TAVERN, ['outer', 'mid']);
  placeSpecial(MapTileType.SHRINE, GAME_CONSTANTS.SPECIAL_LOCATION_COUNTS.SHRINE, ['mid', 'core']);
  placeSpecial(MapTileType.SPRING, GAME_CONSTANTS.SPECIAL_LOCATION_COUNTS.SPRING, ['outer', 'mid', 'core']);
  placeSpecial(MapTileType.SIGN, GAME_CONSTANTS.SIGN_COUNT, ['outer', 'mid']);

  const eliteEnemies: [number, number][] = [];
  const coreCandidates = coords.filter(([x, y]) => !occupied.has(`${x},${y}`) && zoneOf(x, y) === 'core');
  for (let i = 0; i < GAME_CONSTANTS.CORE_ELITE_COUNT && coreCandidates.length > 0; i++) {
    const idx = Math.floor(Math.random() * coreCandidates.length);
    const [x, y] = coreCandidates.splice(idx, 1)[0];
    occupied.add(`${x},${y}`);
    baseGrid[y][x] = MapTileType.ENEMY;
    eliteEnemies.push([x, y]);
  }

  const remainingEnemies = Math.max(0, GAME_CONSTANTS.ENEMY_COUNT - eliteEnemies.length);
  for (let i = 0; i < remainingEnemies; i++) {
    const [x, y] = pickFromZone(['outer', 'mid', 'core']);
    baseGrid[y][x] = MapTileType.ENEMY;
    const z = zoneOf(x, y);
    const eliteChance = z === 'outer' ? 0.08 : z === 'mid' ? BALANCE.MAP_ELITE_RATE : 0.35;
    if (Math.random() < eliteChance) {
      eliteEnemies.push([x, y]);
    }
  }

  const valuableTreasures: [number, number][] = [];
  for (let i = 0; i < GAME_CONSTANTS.ITEM_COUNT; i++) {
    const [x, y] = pickFromZone(['outer', 'mid', 'core']);
    baseGrid[y][x] = MapTileType.ITEM;
    const z = zoneOf(x, y);
    const valRate = z === 'core' ? 0.8 : z === 'mid' ? BALANCE.VALUABLE_TREASURE_RATE : 0.25;
    if (Math.random() < valRate) {
      valuableTreasures.push([x, y]);
    }
  }

  const grid = baseGrid.map((row) => [...row]);
  visited[0][0] = true;
  grid[0][0] = MapTileType.PLAYER;

  const map: GameMapState = {
    width: w,
    height: h,
    baseGrid,
    grid,
    explored,
    visited,
    eliteEnemies,
    valuableTreasures,
    eventTiles: [],
  };
  exploreAround(map, 0, 0, BALANCE.EXPLORE_RADIUS);
  return map;
}

export function findCoreBossPos(map: GameMapState): [number, number] {
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      if (map.baseGrid[y][x] === MapTileType.CORE) return [x, y];
    }
  }
  return [map.width - 1, map.height - 1];
}

export function createNewGameState(name: string, job: JobId, difficulty: DifficultyId): GameState {
  const player = createPlayer(name, job);
  const map = generateMap();
  const bossPos = findCoreBossPos(map);
  const state: GameState = {
    player,
    map,
    playerPos: [0, 0],
    difficulty,
    stats: { steps: 0, kills: 0, elites: 0, events: 0, deaths: 0 },
    bounties: [],
    bountiesDone: 0,
    threat: 0,
    bossPos,
    bossDefeated: false,
    shopSeed: 1,
    battle: null,
    victoryTriggered: false,
    summaryMode: null,
  };
  return state;
}

export function isEliteTile(map: GameMapState, x: number, y: number): boolean {
  return map.eliteEnemies.some(([ex, ey]) => ex === x && ey === y);
}

export function isValuableTreasureTile(map: GameMapState, x: number, y: number): boolean {
  return map.valuableTreasures.some(([tx, ty]) => tx === x && ty === y);
}

export function addItemToPlayerInventory(player: PlayerState, item: GameItem): { added: boolean; logs: LogMessage[] } {
  const logs: LogMessage[] = [];
  if (item.itemType === 'gold') {
    player.gold += item.amount;
    logs.push(makeLog(`获得了 ${item.amount} 金币！`, 'gold'));
    return { added: true, logs };
  }
  if (!canAddItemToInventory(player, item)) {
    logs.push(makeLog(`背包已满，无法装下 ${item.name}！`, 'bad'));
    return { added: false, logs };
  }
  if (item.itemType === 'weapon') {
    player.inventory.weapons.push(item);
    logs.push(makeLog(`获得了 ${item.name}。`, 'good'));
  } else if (item.itemType === 'armor') {
    player.inventory.armors.push(item);
    logs.push(makeLog(`获得了 ${item.name}。`, 'good'));
  } else if (item.itemType === 'potion') {
    const qty = item.quantity ?? 1;
    const existing = player.inventory.potions.find(
      (p) => p.name === item.name && p.effect === item.effect && p.healValue === item.healValue
    );
    if (existing) {
      existing.quantity = (existing.quantity ?? 1) + qty;
      logs.push(makeLog(`获得了 ${item.name}${qty > 1 ? ` ×${qty}` : ''}（现共 ${existing.quantity}）。`, 'good'));
    } else {
      player.inventory.potions.push({ ...item, quantity: qty });
      logs.push(makeLog(`获得了 ${item.name}${qty > 1 ? ` ×${qty}` : ''}。`, 'good'));
    }
  } else if (item.itemType === 'scroll') {
    const qty = item.quantity ?? 1;
    const existing = player.inventory.scrolls.find((s) => s.spellEnum === item.spellEnum);
    if (existing) {
      existing.quantity = (existing.quantity ?? 1) + qty;
      logs.push(makeLog(`获得了 ${item.name}${qty > 1 ? ` ×${qty}` : ''}（现共 ${existing.quantity}）。`, 'good'));
    } else {
      player.inventory.scrolls.push({ ...item, quantity: qty });
      logs.push(makeLog(`获得了 ${item.name}${qty > 1 ? ` ×${qty}` : ''}。`, 'good'));
    }
  }
  return { added: true, logs };
}

export function equipFromInventory(
  player: PlayerState,
  item: WeaponItem | ArmorItem
): { ok: boolean; logs: LogMessage[] } {
  if (!canEquipItem(item, player.job)) {
    const allowed = (item.jobRestriction ?? []).map((j) => JOB_NAMES[j]).join('/');
    return { ok: false, logs: [makeLog(`${item.name} 仅限 ${allowed} 装备。`, 'bad')] };
  }
  if (item.itemType === 'weapon') {
    const idx = player.inventory.weapons.findIndex((w) => w.itemId === item.itemId);
    if (idx === -1) return { ok: false, logs: [makeLog('未在背包中找到该武器。', 'bad')] };
    const old = player.weapon;
    player.inventory.weapons.splice(idx, 1);
    if (!old.isEmpty) {
      player.inventory.weapons.push(old);
    }
    player.weapon = item;
    return { ok: true, logs: [makeLog(`已装备武器：${item.name}！`, 'good')] };
  }

  const idx = player.inventory.armors.findIndex((a) => a.itemId === item.itemId);
  if (idx === -1) return { ok: false, logs: [makeLog('未在背包中找到该护甲。', 'bad')] };
  const old = player.armor;
  player.inventory.armors.splice(idx, 1);
  if (!old.isEmpty) {
    player.inventory.armors.push(old);
  }
  player.armor = item;
  return { ok: true, logs: [makeLog(`已装备护甲：${item.name}！`, 'good')] };
}

export function unequipSlot(player: PlayerState, slot: 'weapon' | 'armor'): { ok: boolean; logs: LogMessage[] } {
  if (slot === 'weapon') {
    if (player.weapon.isEmpty) return { ok: false, logs: [makeLog('当前未装备武器。', 'dim')] };
    if (!canAddItemToInventory(player, player.weapon)) {
      return { ok: false, logs: [makeLog('武器背包已满，无法卸下！', 'bad')] };
    }
    const old = player.weapon;
    player.inventory.weapons.push(old);
    player.weapon = createEmptyWeapon();
    return { ok: true, logs: [makeLog(`卸下了武器：${old.name}。`, 'normal')] };
  }
  if (player.armor.isEmpty) return { ok: false, logs: [makeLog('当前未装备护甲。', 'dim')] };
  if (!canAddItemToInventory(player, player.armor)) {
    return { ok: false, logs: [makeLog('护甲背包已满，无法卸下！', 'bad')] };
  }
  const old = player.armor;
  player.inventory.armors.push(old);
  player.armor = createEmptyArmor();
  return { ok: true, logs: [makeLog(`卸下了护甲：${old.name}。`, 'normal')] };
}

export function getShopPrice(tpl: Record<string, any>, player?: PlayerState): number {
  const base = tpl.shopValue ?? tpl.value ?? 10;
  const fortuneDiscount = (player?.talents.fortune ?? 0) >= 3 ? 0.9 : 1;
  return Math.max(1, Math.trunc(base * BALANCE.SHOP_PRICE_RATIO * fortuneDiscount));
}

export function buyShopItem(
  player: PlayerState,
  tpl: Record<string, any>,
  customPrice?: number
): { ok: boolean; logs: LogMessage[] } {
  const price = customPrice ?? getShopPrice(tpl, player);
  if (player.gold < price) {
    return { ok: false, logs: [makeLog(`金币不足（需要 ${price} 金币）。`, 'warn')] };
  }
  const created = createItemFromTemplate(tpl);
  if (!canAddItemToInventory(player, created)) {
    return { ok: false, logs: [makeLog(`背包空间已满，无法购买 ${created.name}！`, 'bad')] };
  }
  player.gold -= price;
  const { logs } = addItemToPlayerInventory(player, created);
  return { ok: true, logs: [makeLog(`花费 ${price} 金币购买了 ${created.name}。`, 'gold'), ...logs.slice(1)] };
}

export function sellInventoryItem(
  player: PlayerState,
  item: GameItem,
  sellAll = false
): { ok: boolean; soldGold: number; logs: LogMessage[] } {
  const unitPrice = Math.max(1, Math.trunc(item.value * BALANCE.SELL_PRICE_RATIO));
  let soldCount = 0;

  if (item.itemType === 'potion') {
    const idx = player.inventory.potions.findIndex((x) => x.itemId === item.itemId);
    if (idx !== -1) {
      const target = player.inventory.potions[idx];
      const qty = target.quantity ?? 1;
      soldCount = sellAll ? qty : 1;
      if (!sellAll && qty > 1) {
        target.quantity = qty - 1;
      } else {
        player.inventory.potions.splice(idx, 1);
      }
    }
  } else if (item.itemType === 'scroll') {
    const idx = player.inventory.scrolls.findIndex((x) => x.itemId === item.itemId);
    if (idx !== -1) {
      const target = player.inventory.scrolls[idx];
      const qty = target.quantity ?? 1;
      soldCount = sellAll ? qty : 1;
      if (!sellAll && qty > 1) {
        target.quantity = qty - 1;
      } else {
        player.inventory.scrolls.splice(idx, 1);
      }
    }
  } else if (item.itemType === 'weapon') {
    const idx = player.inventory.weapons.findIndex((x) => x.itemId === item.itemId);
    if (idx !== -1) {
      player.inventory.weapons.splice(idx, 1);
      soldCount = 1;
    }
  } else if (item.itemType === 'armor') {
    const idx = player.inventory.armors.findIndex((x) => x.itemId === item.itemId);
    if (idx !== -1) {
      player.inventory.armors.splice(idx, 1);
      soldCount = 1;
    }
  }

  if (soldCount <= 0) return { ok: false, soldGold: 0, logs: [makeLog('未在背包中找到该物品。', 'bad')] };
  const totalGold = unitPrice * soldCount;
  player.gold += totalGold;
  return {
    ok: true,
    soldGold: totalGold,
    logs: [
      makeLog(
        `卖出 ${item.name}${soldCount > 1 ? ` ×${soldCount}` : ''}，获得 ${totalGold} 金币。`,
        'gold'
      ),
    ],
  };
}

export function sellRecommendedItems(player: PlayerState): { count: number; gold: number; logs: LogMessage[] } {
  const summary = summarizeSellAdvice(player);
  if (!summary.items.length) {
    return { count: 0, gold: 0, logs: [makeLog('当前背包里没有建议卖出的多余物品。', 'dim')] };
  }
  let gold = 0;
  let count = 0;
  for (const item of summary.items) {
    const res = sellInventoryItem(player, item, true);
    if (res.ok) {
      count += item.itemType === 'potion' || item.itemType === 'scroll' ? (item.quantity ?? 1) : 1;
      gold += res.soldGold;
    }
  }
  return {
    count,
    gold,
    logs: [makeLog(`一键清理完成：卖出 ${count} 件闲置物品，共获 ${gold} 金币！`, 'gold')],
  };
}

export function getCatalogShopItems() {
  return getShopInventory();
}

export interface FeaturedShopOffer {
  tpl: Record<string, any>;
  price: number;
  originalPrice: number;
}

export function getShopStock(state: GameState): {
  regular: Record<string, any>[];
  featured: FeaturedShopOffer[];
} {
  const regular = getShopInventory();
  const rarePool: Record<string, any>[] = [
    ...ITEM_TEMPLATES.weapons.filter((w) => w.special || w.value >= 120),
    ...ITEM_TEMPLATES.armors.filter((a) => a.special || a.value >= 110),
    ...ITEM_TEMPLATES.scrolls.filter((s) => s.value >= 90),
  ];
  const featured: FeaturedShopOffer[] = [];
  if (rarePool.length > 0) {
    let seed = ((state.shopSeed || 1) * 2654435761) >>> 0;
    const usedNames = new Set<string>();
    for (let i = 0; i < 2 && usedNames.size < rarePool.length; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const tpl = rarePool[seed % rarePool.length];
      if (usedNames.has(tpl.name)) {
        seed = (seed + 7) >>> 0;
        const alt = rarePool[(seed + i) % rarePool.length];
        if (!usedNames.has(alt.name)) {
          usedNames.add(alt.name);
          const originalPrice = getShopPrice(alt, state.player);
          featured.push({ tpl: alt, originalPrice, price: Math.max(1, Math.trunc(originalPrice * 0.85)) });
        }
      } else {
        usedNames.add(tpl.name);
        const originalPrice = getShopPrice(tpl, state.player);
        featured.push({ tpl, originalPrice, price: Math.max(1, Math.trunc(originalPrice * 0.85)) });
      }
    }
  }
  return { regular, featured };
}

export function refreshShopStock(state: GameState): { ok: boolean; logs: LogMessage[] } {
  if (state.player.gold < BALANCE.SHOP_REFRESH_COST) {
    return {
      ok: false,
      logs: [makeLog(`刷新特惠货架需要 ${BALANCE.SHOP_REFRESH_COST} 金币。`, 'warn')],
    };
  }
  state.player.gold -= BALANCE.SHOP_REFRESH_COST;
  state.shopSeed = (state.shopSeed ?? 1) + 1;
  return {
    ok: true,
    logs: [makeLog(`花费 ${BALANCE.SHOP_REFRESH_COST} 金币刷新了商店特惠货架！`, 'gold')],
  };
}

export function getForgeUpgradeCost(item: WeaponItem | ArmorItem, player?: PlayerState): number {
  const base = BALANCE.FORGE_BASE_COST * ((item.upgradeLevel ?? 0) + 1);
  const fortuneDiscount = (player?.talents.fortune ?? 0) >= 3 ? 0.9 : 1;
  return Math.max(1, Math.trunc(base * fortuneDiscount));
}

export function upgradeEquippedItem(
  player: PlayerState,
  slot: 'weapon' | 'armor'
): { ok: boolean; logs: LogMessage[] } {
  const item = slot === 'weapon' ? player.weapon : player.armor;
  if (!item || item.isEmpty) {
    return { ok: false, logs: [makeLog(`当前未装备${slot === 'weapon' ? '武器' : '护甲'}，无法锻造。`, 'warn')] };
  }
  const lv = item.upgradeLevel ?? 0;
  if (lv >= BALANCE.FORGE_MAX_LEVEL) {
    return { ok: false, logs: [makeLog(`${item.name} 已强化至最高等级 (+${BALANCE.FORGE_MAX_LEVEL})！`, 'warn')] };
  }
  const cost = getForgeUpgradeCost(item, player);
  if (player.gold < cost) {
    return { ok: false, logs: [makeLog(`强化需要 ${cost} 金币，金币不足。`, 'warn')] };
  }
  player.gold -= cost;
  item.upgradeLevel = lv + 1;
  item.value = Math.trunc(item.value + cost * 0.6);
  if (item.itemType === 'weapon') {
    item.ATK += 2;
    item.damageRange = [item.damageRange[0] + 1, item.damageRange[1] + 2];
    return {
      ok: true,
      logs: [makeLog(`⚒ 锻造成功！「${item.name}」强化至 +${item.upgradeLevel}（ATK+2，伤害+1~2）！`, 'gold')],
    };
  }
  item.DEF += 2;
  return {
    ok: true,
    logs: [makeLog(`⚒ 锻造成功！「${item.name}」强化至 +${item.upgradeLevel}（DEF+2）！`, 'gold')],
  };
}

export function buyUtilityItem(
  state: GameState,
  kind: 'torch' | 'waystone'
): { ok: boolean; logs: LogMessage[] } {
  const cost = kind === 'torch' ? BALANCE.TORCH_COST : BALANCE.WAYSTONE_COST;
  const label = kind === 'torch' ? '探路火把' : '驿站传送卷轴';
  if (state.player.gold < cost) {
    return { ok: false, logs: [makeLog(`购买${label}需要 ${cost} 金币。`, 'warn')] };
  }
  state.player.gold -= cost;
  if (!state.player.utilities) state.player.utilities = { torches: 0, waystones: 0 };
  if (kind === 'torch') state.player.utilities.torches += 1;
  else state.player.utilities.waystones += 1;
  return {
    ok: true,
    logs: [makeLog(`花费 ${cost} 金币购买了 1 份${label}。`, 'gold')],
  };
}

export function useTorch(state: GameState): { ok: boolean; revealed: number; logs: LogMessage[] } {
  if (!state.player.utilities) state.player.utilities = { torches: 0, waystones: 0 };
  if (state.player.utilities.torches <= 0) {
    return { ok: false, revealed: 0, logs: [makeLog('没有剩余的探路火把了（可在商店购买）。', 'warn')] };
  }
  let before = 0;
  for (let y = 0; y < state.map.height; y++) {
    for (let x = 0; x < state.map.width; x++) {
      if (state.map.explored[y][x]) before += 1;
    }
  }
  state.player.utilities.torches -= 1;
  const [px, py] = state.playerPos;
  exploreAround(state.map, px, py, BALANCE.TORCH_RADIUS);
  let after = 0;
  for (let y = 0; y < state.map.height; y++) {
    for (let x = 0; x < state.map.width; x++) {
      if (state.map.explored[y][x]) after += 1;
    }
  }
  const revealed = after - before;
  return {
    ok: true,
    revealed,
    logs: [
      makeLog(
        `🔥 点亮探路火把，驱散周围 ${BALANCE.TORCH_RADIUS} 格迷雾（新侦察 ${revealed} 格）！`,
        'gold'
      ),
    ],
  };
}

export function getDiscoveredFastTravelTargets(state: GameState): Array<{ x: number; y: number; type: MapTileType }> {
  const list: Array<{ x: number; y: number; type: MapTileType }> = [];
  for (let y = 0; y < state.map.height; y++) {
    for (let x = 0; x < state.map.width; x++) {
      const t = state.map.baseGrid[y][x];
      if (state.map.explored[y][x] && (t === MapTileType.INN || t === MapTileType.SHOP)) {
        list.push({ x, y, type: t });
      }
    }
  }
  return list;
}

export function useWaystone(
  state: GameState,
  target?: [number, number]
): { ok: boolean; pos?: [number, number]; logs: LogMessage[] } {
  if (!state.player.utilities) state.player.utilities = { torches: 0, waystones: 0 };
  if (state.player.utilities.waystones <= 0) {
    return { ok: false, logs: [makeLog('没有驿站传送卷轴（可在商店购买）。', 'warn')] };
  }
  const targets = getDiscoveredFastTravelTargets(state);
  const [px, py] = state.playerPos;
  const candidates = targets.filter((t) => !(t.x === px && t.y === py));
  if (!candidates.length) {
    return {
      ok: false,
      logs: [makeLog('尚未发现其他可用的旅馆或商店传送锚点。', 'warn')],
    };
  }
  let chosen = candidates[0];
  if (target) {
    const match = candidates.find((c) => c.x === target[0] && c.y === target[1]);
    if (match) chosen = match;
  } else {
    candidates.sort(
      (a, b) => Math.abs(a.x - px) + Math.abs(a.y - py) - (Math.abs(b.x - px) + Math.abs(b.y - py))
    );
    chosen = candidates[0];
  }

  state.player.utilities.waystones -= 1;
  state.map.grid[py][px] = state.map.baseGrid[py][px];
  state.playerPos = [chosen.x, chosen.y];
  state.map.grid[chosen.y][chosen.x] = MapTileType.PLAYER;
  state.map.visited[chosen.y][chosen.x] = true;
  exploreAround(state.map, chosen.x, chosen.y);

  const label = chosen.type === MapTileType.INN ? '旅馆' : '商店';
  const logs: LogMessage[] = [
    makeLog(`✦ 使用驿站传送卷轴，瞬间抵达已发现的${label} (${chosen.x},${chosen.y})！`, 'mp'),
  ];
  logs.push(...checkAndClaimCompletedBounties(state));
  evaluateVictoryProgress(state, logs);
  return { ok: true, pos: [chosen.x, chosen.y], logs };
}

export function refreshBounties(state: GameState): { ok: boolean; offers: BountyItem[]; logs: LogMessage[] } {
  if (state.player.gold < BALANCE.BOUNTY_REFRESH_COST) {
    return {
      ok: false,
      offers: getBountyOffers(state),
      logs: [makeLog(`刷新告示板委托需要 ${BALANCE.BOUNTY_REFRESH_COST} 金币。`, 'warn')],
    };
  }
  state.player.gold -= BALANCE.BOUNTY_REFRESH_COST;
  const offers = getBountyOffers(state);
  return {
    ok: true,
    offers,
    logs: [makeLog(`花费 ${BALANCE.BOUNTY_REFRESH_COST} 金币刷新了告示板悬赏！`, 'gold')],
  };
}

// --- Bounties ---

function directionText(dx: number, dy: number): string {
  const horiz = dx > 0 ? '东' : dx < 0 ? '西' : '';
  const vert = dy > 0 ? '南' : dy < 0 ? '北' : '';
  if (!horiz && !vert) return '脚下';
  if (horiz && vert) return `${horiz}${vert}`;
  return `正${horiz || vert}`;
}

export function getBountyProgress(state: GameState, bounty: BountyItem): { current: number; need: number; ready: boolean; guide: string } {
  if (bounty.target) {
    const [tx, ty] = bounty.target;
    const tile = state.map.baseGrid[ty]?.[tx];
    const done = tile !== MapTileType.ENEMY;
    const dx = tx - state.playerPos[0];
    const dy = ty - state.playerPos[1];
    const dist = Math.abs(dx) + Math.abs(dy);
    const guide = done ? '目标已清除！' : `${directionText(dx, dy)} · 距 ${dist} 步 (${tx},${ty})`;
    return { current: done ? 1 : 0, need: 1, ready: done, guide };
  }
  const metric = bounty.metric ?? 'kills';
  const baseline = bounty.baseline ?? 0;
  const need = bounty.need ?? 1;
  const current = Math.max(0, (state.stats[metric] ?? 0) - baseline);
  return { current, need, ready: current >= need, guide: `${Math.min(current, need)}/${need}` };
}

export function createTargetBounty(state: GameState, excludeTargets: Set<string>): BountyItem | null {
  const [px, py] = state.playerPos;
  const candidates: Array<{ x: number; y: number; dist: number; isElite: boolean; explored: boolean }> = [];

  for (let y = 0; y < state.map.height; y++) {
    for (let x = 0; x < state.map.width; x++) {
      if (state.map.baseGrid[y][x] === MapTileType.ENEMY && !excludeTargets.has(`${x},${y}`)) {
        const dist = Math.abs(x - px) + Math.abs(y - py);
        candidates.push({
          x,
          y,
          dist,
          isElite: isEliteTile(state.map, x, y),
          explored: state.map.explored[y][x],
        });
      }
    }
  }
  if (!candidates.length) return null;

  const elites = candidates.filter((c) => c.isElite);
  const commons = candidates.filter((c) => !c.isElite);
  const chosen =
    elites.length > 0 && (Math.random() < 0.4 || commons.length === 0)
      ? elites[Math.floor(Math.random() * elites.length)]
      : commons[Math.floor(Math.random() * commons.length)];

  let gold = BOUNTY_GOLD_BASE + chosen.dist * BOUNTY_GOLD_PER_DIST + (chosen.isElite ? BOUNTY_GOLD_ELITE : 0);
  let exp = BOUNTY_EXP_BASE + chosen.dist * BOUNTY_EXP_PER_DIST + (chosen.isElite ? BOUNTY_EXP_ELITE : 0);
  if (!chosen.explored) {
    gold = Math.trunc(gold * 1.3);
    exp = Math.trunc(exp * 1.3);
  }

  return {
    id: `target_${chosen.x}_${chosen.y}_${nextId('b')}`,
    name: chosen.isElite ? `猎杀精英 (${chosen.x},${chosen.y})` : `清剿目标 (${chosen.x},${chosen.y})`,
    desc: chosen.explored
      ? `前往 (${chosen.x},${chosen.y}) 清除盘踞的敌人。`
      : `探索未知坐标 (${chosen.x},${chosen.y}) 并清除敌人（未探索加成 +30%）。`,
    gold,
    exp,
    target: [chosen.x, chosen.y],
    isElite: chosen.isElite,
    seen: chosen.explored,
  };
}

export function getBountyOffers(state: GameState): BountyItem[] {
  const existingTargets = new Set(
    state.bounties.filter((b) => b.target).map((b) => `${b.target![0]},${b.target![1]}`)
  );
  const offers: BountyItem[] = [];
  for (let i = 0; i < 3; i++) {
    const tb = createTargetBounty(state, existingTargets);
    if (tb) {
      existingTargets.add(`${tb.target![0]},${tb.target![1]}`);
      offers.push(tb);
    }
  }
  const existingIds = new Set(state.bounties.map((b) => b.id));
  const genericPool = BOUNTY_TEMPLATES.filter((t) => !existingIds.has(t.id));
  while (offers.length < 3 && genericPool.length > 0) {
    const idx = Math.floor(Math.random() * genericPool.length);
    const tpl = genericPool.splice(idx, 1)[0];
    offers.push({
      id: tpl.id,
      name: tpl.name,
      desc: tpl.desc,
      gold: tpl.gold,
      exp: tpl.exp,
      metric: tpl.metric,
      need: tpl.need,
      baseline: state.stats[tpl.metric] ?? 0,
    });
  }
  return offers;
}

export function acceptBounty(state: GameState, offer: BountyItem): { ok: boolean; logs: LogMessage[] } {
  if (state.bounties.length >= BOUNTY_SLOTS) {
    return { ok: false, logs: [makeLog(`委托栏已满（最多同时接取 ${BOUNTY_SLOTS} 个）。`, 'warn')] };
  }
  if (offer.metric && state.bounties.some((b) => b.id === offer.id)) {
    return { ok: false, logs: [makeLog(`你已经接取了「${offer.name}」。`, 'warn')] };
  }
  if (offer.target && state.bounties.some((b) => b.target?.[0] === offer.target![0] && b.target?.[1] === offer.target![1])) {
    return { ok: false, logs: [makeLog(`该目标坐标的悬赏已接取。`, 'warn')] };
  }
  const accepted: BountyItem = offer.metric
    ? { ...offer, baseline: state.stats[offer.metric] ?? 0 }
    : { ...offer };
  state.bounties.push(accepted);
  return { ok: true, logs: [makeLog(`接取委托：${accepted.name}（赏金 ${accepted.gold} 金币 / ${accepted.exp} 经验）`, 'good')] };
}

export function checkAndClaimCompletedBounties(state: GameState): LogMessage[] {
  const logs: LogMessage[] = [];
  const remaining: BountyItem[] = [];
  let completedTarget = false;

  for (const b of state.bounties) {
    const prog = getBountyProgress(state, b);
    if (prog.ready) {
      state.player.gold += b.gold;
      state.bountiesDone += 1;
      logs.push(makeLog(`★ 委托完成：「${b.name}」！获得 ${b.gold} 金币、${b.exp} 经验！`, 'gold'));
      logs.push(...gainPlayerExp(state.player, b.exp));
      if (b.target) completedTarget = true;
    } else {
      remaining.push(b);
    }
  }
  state.bounties = remaining;

  if (completedTarget && state.bounties.length < BOUNTY_SLOTS) {
    const existingTargets = new Set(
      state.bounties.filter((b) => b.target).map((b) => `${b.target![0]},${b.target![1]}`)
    );
    const nextB = createTargetBounty(state, existingTargets);
    if (nextB) {
      state.bounties.push(nextB);
      logs.push(makeLog(`↳ 告示板自动派发新悬赏：${nextB.name}！`, 'mp'));
    }
  }
  return logs;
}

// --- Combat Initiation & Resolution ---

export function initiateEnemyEncounter(
  state: GameState,
  opts?: { forceEnemy?: EnemyState; fromEvent?: boolean; fromEventCoord?: [number, number] | null }
): LogMessage[] {
  const logs: LogMessage[] = [];
  const [px, py] = state.playerPos;
  const z = zoneOf(px, py);

  let mainEnemy: EnemyState;
  if (opts?.forceEnemy) {
    mainEnemy = opts.forceEnemy;
  } else {
    const tileIsElite = isEliteTile(state.map, px, py);
    const threatLevelBonus = Math.min(
      BALANCE.THREAT_MAX_LEVEL_BONUS,
      Math.trunc(state.threat / BALANCE.THREAT_LEVEL_PER)
    );
    const zoneBonus = z === 'core' ? 2 : z === 'mid' ? 1 : 0;
    const baseLv = Math.max(1, state.player.level + zoneBonus + threatLevelBonus);
    const cappedLv = state.player.level <= 2 && z === 'outer' ? Math.min(BALANCE.EARLY_GAME_LEVEL_CAP, baseLv) : baseLv;

    const eliteChance = Math.min(
      0.55,
      BALANCE.BATTLE_ELITE_RATE + Math.min(BALANCE.THREAT_ELITE_MAX_BONUS, state.threat * BALANCE.THREAT_ELITE_BONUS)
    );
    const isElite = tileIsElite || (state.player.level >= 2 && Math.random() < eliteChance);
    const isRare = !isElite && Math.random() < BALANCE.RARE_BATTLE_RATE;

    mainEnemy = createRandomEnemy(cappedLv, isElite, isRare, state.difficulty);
  }

  mainEnemy.loot = LootGenerator.generateEnemyLoot(mainEnemy);
  const escorts = mainEnemy.enemyType === 'elite' ? setupEscortsForElite(mainEnemy, state.difficulty) : [];

  const battle: BattleContext = {
    mainEnemy,
    escorts,
    targetIndex: 0,
    roundNo: 1,
    ended: false,
    outcome: 'ongoing',
    eliteRewardPending: null,
    pendingDeathSummary: false,
    playerTookDamage: false,
    reactionsTriggered: 0,
    fromEventCoord: opts?.fromEventCoord ?? null,
  };

  state.battle = battle;
  state.player.spellReadyRound = {};

  if ((state.player.talents.survival ?? 0) >= 3) {
    addEffect(state.player.effects, createStatusEffect({ name: '铁壁开局', kind: 'block', duration: 1 }));
    logs.push(makeLog('✦ 坚韧不屈(Lv.3)：开局自动进入举盾格挡姿态！', 'mp'));
  }

  if (mainEnemy.isBoss) {
    logs.push(makeLog(`☠ 灰烬王座震颤！最终首领【${mainEnemy.name}】(Lv.${mainEnemy.level}) 现身！`, 'bad'));
  } else {
    logs.push(
      makeLog(
        `⚔ 遭遇${mainEnemy.enemyType === 'elite' ? '【精英】' : mainEnemy.enemyType === 'rare' ? '【稀有】' : ''}${mainEnemy.name} (Lv.${mainEnemy.level})！`,
        mainEnemy.enemyType === 'elite' ? 'bad' : 'warn'
      )
    );
  }
  if (escorts.length > 0) {
    logs.push(makeLog(`  随行护卫：${escorts.map((e) => e.name).join('、')}`, 'warn'));
  }
  logs.push(...planAllEnemyIntents(battle));
  return logs;
}

export function finalizeBattleVictory(state: GameState): LogMessage[] {
  const logs: LogMessage[] = [];
  const battle = state.battle;
  if (!battle) return logs;
  battle.ended = true;
  battle.outcome = 'victory';

  const all = [battle.mainEnemy, ...battle.escorts];
  let totalExp = 0;
  let totalGold = 0;
  for (const e of all) {
    totalExp += e.expValue;
    totalGold += e.goldDrop;
  }

  const fortuneLv = state.player.talents.fortune ?? 0;
  if (fortuneLv > 0) {
    totalExp = Math.trunc(totalExp * (1 + fortuneLv * 0.05));
    totalGold = Math.trunc(totalGold * (1 + fortuneLv * 0.08));
  }

  // Performance bounty gold bonuses
  const bonusLogs: string[] = [];
  let bonusGold = 0;
  if (!battle.playerTookDamage) {
    const flawless = Math.max(5, Math.trunc(totalGold * 0.25));
    bonusGold += flawless;
    bonusLogs.push(`无伤赏金 +${flawless}G`);
  }
  if ((battle.reactionsTriggered ?? 0) > 0) {
    const combo = Math.min(30, (battle.reactionsTriggered ?? 0) * 6);
    bonusGold += combo;
    bonusLogs.push(`连携破防赏金 +${combo}G`);
  }

  const finalGold = totalGold + bonusGold;
  state.player.gold += finalGold;
  state.player.effects = [];
  state.player.spellReadyRound = {};
  state.stats.kills += all.length;
  if (battle.mainEnemy.enemyType === 'elite') {
    state.stats.elites += 1;
  }
  state.threat += BALANCE.THREAT_PER_BATTLE;

  const [px, py] = state.playerPos;
  if (battle.mainEnemy.isBoss) {
    state.bossDefeated = true;
    if (state.map.baseGrid[py]?.[px] === MapTileType.CORE) {
      state.map.baseGrid[py][px] = MapTileType.EMPTY;
    }
    logs.push(makeLog('★★★ 灰烬主宰·卡洛斯已被你彻底击溃！', 'gold'));
  } else if (state.map.baseGrid[py]?.[px] === MapTileType.ENEMY) {
    state.map.baseGrid[py][px] = MapTileType.EMPTY;
  }
  state.map.eliteEnemies = state.map.eliteEnemies.filter(([ex, ey]) => !(ex === px && ey === py));

  logs.push(
    makeLog(
      `✦ 战斗胜利！获得 ${totalExp} 经验与 ${finalGold} 金币${bonusLogs.length ? `（含 ${bonusLogs.join(' · ')}）` : ''}。`,
      'gold'
    )
  );
  if (fortuneLv >= 6) {
    const recHp = healCombatant(state.player, Math.max(1, Math.trunc(state.player.HP_MAX * 0.1)));
    const recMp = restorePlayerMp(state.player, Math.max(1, Math.trunc(state.player.MP_MAX * 0.1)));
    if (recHp > 0 || recMp > 0) {
      logs.push(makeLog(`✦ 秘宝加护(Lv.6)：战后自动恢复 ${recHp} HP 与 ${recMp} MP！`, 'mp'));
    }
  }
  for (const item of battle.mainEnemy.loot) {
    const res = addItemToPlayerInventory(state.player, item);
    logs.push(...res.logs);
  }
  logs.push(...gainPlayerExp(state.player, totalExp));
  logs.push(...checkAndClaimCompletedBounties(state));
  evaluateVictoryProgress(state, logs);
  return logs;
}

export function claimEliteReward(state: GameState, option: EliteRewardOption): LogMessage[] {
  const logs: LogMessage[] = [];
  if (option.kind === 'gold_potion') {
    const g = option.goldAmount ?? 40;
    state.player.gold += g;
    logs.push(makeLog(`额外获得 ${g} 金币！`, 'gold'));
    if (option.itemTemplate) {
      const pot = createItemFromTemplate(option.itemTemplate);
      logs.push(...addItemToPlayerInventory(state.player, pot).logs);
    }
  } else if (option.itemTemplate) {
    const item = createItemFromTemplate(option.itemTemplate);
    logs.push(...addItemToPlayerInventory(state.player, item).logs);
  }
  if (state.battle) {
    state.battle.eliteRewardPending = null;
  }
  return logs;
}

export function finalizeBattleFlee(state: GameState): LogMessage[] {
  const logs: LogMessage[] = [];
  if (state.battle) {
    if (state.battle.fromEventCoord) {
      const [ex, ey] = state.battle.fromEventCoord;
      state.map.eventTiles = state.map.eventTiles.filter(([cx, cy]) => !(cx === ex && cy === ey));
    }
    state.battle.ended = true;
    state.battle.outcome = 'fled';
  }
  state.player.effects = [];
  state.player.spellReadyRound = {};
  state.battle = null;
  logs.push(makeLog('你脱离了战斗，敌人仍留在原格。', 'normal'));
  return logs;
}

export function handlePlayerDeath(state: GameState): {
  lostGold: number;
  droppedGear: string | null;
  revivePos: [number, number];
  logs: LogMessage[];
} {
  const logs: LogMessage[] = [];
  state.stats.deaths += 1;
  state.battle = null;

  // Find nearest INN
  const [px, py] = state.playerPos;
  let bestPos: [number, number] = [0, 0];
  let bestDist = Infinity;
  for (let y = 0; y < state.map.height; y++) {
    for (let x = 0; x < state.map.width; x++) {
      if (state.map.baseGrid[y][x] === MapTileType.INN) {
        const d = Math.abs(x - px) + Math.abs(y - py);
        if (d < bestDist) {
          bestDist = d;
          bestPos = [x, y];
        }
      }
    }
  }

  // Restore grid at old position & place player at INN
  state.map.grid[py][px] = state.map.baseGrid[py][px];
  state.playerPos = bestPos;
  state.map.grid[bestPos[1]][bestPos[0]] = MapTileType.PLAYER;
  state.map.visited[bestPos[1]][bestPos[0]] = true;
  exploreAround(state.map, bestPos[0], bestPos[1]);

  state.player.HP = Math.max(1, Math.trunc(state.player.HP_MAX * BALANCE.DEATH_REVIVE_HP_RATIO));
  state.player.MP = Math.max(0, Math.trunc(state.player.MP_MAX * BALANCE.DEATH_REVIVE_MP_RATIO));
  state.player.effects = [];
  state.player.spellReadyRound = {};
  if (BALANCE.DEATH_THREAT_RESET) {
    state.threat = 0;
  }

  let lostGold = 0;
  if (state.player.gold >= BALANCE.DEATH_POOR_GUARD) {
    lostGold = Math.trunc(state.player.gold * BALANCE.DEATH_GOLD_LOSS_RATIO);
    state.player.gold = Math.max(0, state.player.gold - lostGold);
  }

  let droppedGear: string | null = null;
  if (BALANCE.DEATH_DROP_EQUIPPED) {
    const equipped: Array<'weapon' | 'armor'> = [];
    if (!state.player.weapon.isEmpty) equipped.push('weapon');
    if (!state.player.armor.isEmpty) equipped.push('armor');
    if (equipped.length > 0) {
      const slot = equipped[Math.floor(Math.random() * equipped.length)];
      if (slot === 'weapon') {
        droppedGear = state.player.weapon.name;
        state.player.weapon = createEmptyWeapon();
      } else {
        droppedGear = state.player.armor.name;
        state.player.armor = createEmptyArmor();
      }
    } else if (state.player.inventory.weapons.length > 0 || state.player.inventory.armors.length > 0) {
      const bagWeapons = state.player.inventory.weapons;
      const bagArmors = state.player.inventory.armors;
      if (bagWeapons.length > 0 && (bagArmors.length === 0 || Math.random() < 0.5)) {
        const idx = Math.floor(Math.random() * bagWeapons.length);
        droppedGear = bagWeapons.splice(idx, 1)[0].name;
      } else {
        const idx = Math.floor(Math.random() * bagArmors.length);
        droppedGear = bagArmors.splice(idx, 1)[0].name;
      }
    }
  }

  // Consolation potion (stacking cleanly)
  const starterPot = createItemFromTemplate(ITEM_TEMPLATES.potions[0] as unknown as Record<string, unknown>) as PotionItem;
  if (canAddItemToInventory(state.player, starterPot)) {
    addItemToPlayerInventory(state.player, starterPot);
  }

  logs.push(makeLog(`✖ 你倒下了…好心人把你拖回最近的旅馆 (${bestPos[0]},${bestPos[1]})。`, 'bad'));
  if (lostGold > 0) logs.push(makeLog(`  遗失了 ${lostGold} 金币。`, 'warn'));
  if (droppedGear) logs.push(makeLog(`  掉落了装备「${droppedGear}」。`, 'bad'));
  logs.push(makeLog('  好心人留给你 1 瓶小型生命药水。', 'good'));

  evaluateVictoryProgress(state, logs);
  return { lostGold, droppedGear, revivePos: bestPos, logs };
}

export function evaluateVictoryProgress(state: GameState, logs: LogMessage[]): void {
  const visited = getVisitedCount(state.map);
  const threshold = getVictoryThreshold(state.map);
  if (!state.victoryTriggered && visited >= threshold && state.bossDefeated) {
    state.victoryTriggered = true;
    state.summaryMode = 'victory';
    logs.push(
      makeLog(
        `★★★ 探索达成 ${visited}/${threshold} 且击溃灰烬主宰！你彻底征服了灰烬边境！`,
        'gold'
      )
    );
    return;
  }
  if (!state.victoryTriggered && visited >= threshold && !state.bossDefeated) {
    logs.push(
      makeLog(
        `✦ 探索已达 ${visited}/${threshold}！前往 (${state.bossPos[0]},${state.bossPos[1]}) 击败灰烬主宰即可达成胜利！`,
        'mp'
      )
    );
    return;
  }
  const remain = threshold - visited;
  if (!state.victoryTriggered && remain > 0 && remain <= 3) {
    logs.push(makeLog(`✦ 距离探索门槛还剩最后 ${remain} 格！`, 'mp'));
  }
}

// --- Map Movement & Tile Events ---

export type TileInteractionResult =
  | { kind: 'none'; logs: LogMessage[] }
  | { kind: 'battle'; logs: LogMessage[] }
  | { kind: 'shop'; logs: LogMessage[] }
  | { kind: 'inn'; logs: LogMessage[] }
  | { kind: 'tavern'; logs: LogMessage[] }
  | { kind: 'shrine'; logs: LogMessage[] }
  | { kind: 'spring'; logs: LogMessage[] }
  | { kind: 'sign'; logs: LogMessage[]; story: string; warning: string }
  | { kind: 'event'; logs: LogMessage[]; event: ActiveEventModal };

const RANDOM_EVENT_POOL: RandomEventId[] = [
  'altar',
  'wandering_merchant',
  'wounded_adventurer',
  'cursed_chest',
  'gambler',
  'mist',
  'trap',
  'campfire',
  'old_well',
  'rune_slate',
  'hermit_hut',
  'mirror_mage',
];

export function buildRandomEvent(player: PlayerState, forcedId?: RandomEventId): ActiveEventModal {
  const eventId = forcedId ?? RANDOM_EVENT_POOL[Math.floor(Math.random() * RANDOM_EVENT_POOL.length)];
  switch (eventId) {
    case 'altar':
      return {
        eventId,
        title: '荒废神坛',
        description: '残破石台上仍残留着微弱的祷光，仿佛能回应鲜血或祷告。',
        choices: [
          { id: 'pray', label: '虔诚祈祷', hint: '恢复 30% HP 与 20% MP' },
          { id: 'blood', label: '献祭鲜血 (-25% HP)', hint: '永久提升 +2 ATK', disabled: player.HP <= Math.max(5, Math.trunc(player.HP_MAX * 0.25)) },
          { id: 'leave', label: '静静离开', hint: '无事发生' },
        ],
      };
    case 'wandering_merchant':
      return {
        eventId,
        title: '流浪行商',
        description: '背着沉重行囊的旅商拦住你：“荒野里买不到好货，这包秘制药水只要 35 金币，或者 60 金币换一份精良装备！”',
        choices: [
          { id: 'buy_potion', label: '购买秘制药包 (35 金币)', hint: '获得 1 瓶中型生命药水 + 1 瓶中型魔力药水', disabled: player.gold < 35 },
          { id: 'buy_gear', label: '赌一次行囊装备 (60 金币)', hint: '获得随机高阶武器或护甲', disabled: player.gold < 60 },
          { id: 'leave', label: '摆手谢绝', hint: '省下金币' },
        ],
      };
    case 'wounded_adventurer':
      return {
        eventId,
        title: '受伤的冒险者',
        description: '一个浑身血污的斥候靠在枯树旁：“拜托…给我一瓶生命药水，或 20 金币买些绷带，我把藏宝地点告诉你！”',
        choices: [
          { id: 'give_potion', label: '赠予 1 瓶生命药水', hint: '获得 45 经验与随机卷轴/金币', disabled: !player.inventory.potions.some((p) => p.effect === 'HP' || p.effect === 'BOTH') },
          { id: 'give_gold', label: '资助 20 金币', hint: '获得 35 经验与装备补给', disabled: player.gold < 20 },
          { id: 'ignore', label: '爱莫能助', hint: '继续赶路' },
        ],
      };
    case 'cursed_chest':
      return {
        eventId,
        title: '诅咒宝箱',
        description: '黑铁箱盖上缠着暗红锁链，箱缝渗出寒气，里面似乎亮着金币与秘宝的光泽。',
        choices: [
          { id: 'open', label: '撬开黑铁箱', hint: '可能获得丰厚金币与装备，但也可能中陷阱' },
          { id: 'leave', label: '谨慎绕开', hint: '确保自身安全' },
        ],
      };
    case 'gambler':
      return {
        eventId,
        title: '雾中赌徒',
        description: '一个戴着破兜帽的男人甩着两枚骨骰：“敢不敢押上 30 金币？赢了双倍奉还，输了认栽！”',
        choices: [
          { id: 'bet', label: '押注 30 金币', hint: '55% 几率赢得 70 金币', disabled: player.gold < 30 },
          { id: 'leave', label: '不陪你玩', hint: '转身离开' },
        ],
      };
    case 'mist':
      return {
        eventId,
        title: '浓雾弥漫',
        description: '灰白浓雾突然从地缝翻涌上来，你的视野和方向感正在被吞噬…',
        choices: [
          { id: 'push', label: '屏息强行穿过', hint: '获得 25 经验，可能消耗些许体力' },
          { id: 'wait', label: '原地驻足等雾散', hint: '安全但耗费一点时间' },
        ],
      };
    case 'trap':
      return {
        eventId,
        title: '生锈捕兽夹',
        description: '草丛下的铁齿突然“咔”地弹起！你需要立刻做出反应！',
        choices: [
          { id: 'dodge', label: '翻滚躲避', hint: '按闪避率避开，失败受少许伤害' },
          { id: 'disarm', label: '强行撬开机关', hint: '可能拆除陷阱并找到遗落金币' },
        ],
      };
    case 'campfire':
      return {
        eventId,
        title: '余烬营火',
        description: '一处尚未完全熄灭的营地，石堆旁留着半壶温水和干净的干草垫。',
        choices: [
          { id: 'rest', label: '烤火休整', hint: '恢复 35% HP 与 35% MP' },
          { id: 'search', label: '翻找营地行囊', hint: '获得随机药水或金币' },
        ],
      };
    case 'old_well':
      return {
        eventId,
        title: '古旧石井',
        description: '井水幽深清冽，井壁刻着一行古语：“投入一枚许愿币，深渊会回赠你需要的东西。”',
        choices: [
          { id: 'toss', label: '投入 15 金币许愿', hint: '回满大量 HP/MP 或提升 1 点防御', disabled: player.gold < 15 },
          { id: 'drink', label: '直接掬水饮用', hint: '恢复 20% HP 与 20% MP' },
        ],
      };
    case 'rune_slate':
      return {
        eventId,
        title: '残破符文碑',
        description: '半截青石碑上刻着仍在微弱发光的古代战技与奥术回路。',
        choices: [
          { id: 'study', label: '临摹碑文', hint: '获得 50 经验与随机卷轴或天赋感悟' },
          { id: 'leave', label: '默默记下方位', hint: '安全离开' },
        ],
      };
    case 'hermit_hut':
      return {
        eventId,
        title: '隐士木屋',
        description: '一位白发隐士坐在火炉旁磨着骨杖：“边境的旅人，愿意喝一碗苦草茶，听听我的忠告吗？”',
        choices: [
          { id: 'tea', label: '饮茶受教', hint: '永久获得少量属性赐福（每项仅限一次）' },
          { id: 'leave', label: '礼貌告别', hint: '不打扰隐士清修' },
        ],
      };
    case 'mirror_mage':
      return {
        eventId,
        title: '镜影法师',
        description: '一面立在荒野中央的裂镜忽然泛起涟漪，镜中走出一个与你轮廓相似的暗影幻象！',
        choices: [
          { id: 'fight', label: '击碎镜影（进入战斗）', hint: '战胜后获得丰厚经验与战利品' },
          { id: 'shatter', label: '先手砸碎镜面逃离', hint: '受一点震荡但避开战斗' },
        ],
      };
  }
}

function markEventTileVisited(state: GameState): void {
  const [px, py] = state.playerPos;
  if (!state.map.eventTiles.some(([ex, ey]) => ex === px && ey === py)) {
    state.map.eventTiles.push([px, py]);
  }
}

export function resolveRandomEvent(
  state: GameState,
  eventId: RandomEventId,
  choiceId: string
): { resolvedText: string; triggerMirrorBattle?: boolean; blockedByBag?: boolean; logs: LogMessage[] } {
  const logs: LogMessage[] = [];
  const p = state.player;
  let resolvedText = '你继续踏上旅程。';

  if (eventId === 'wandering_merchant') {
    if (choiceId === 'buy_potion' && p.gold >= 35) {
      const hpPot = createItemFromTemplate(ITEM_TEMPLATES.potions[1] as unknown as Record<string, unknown>);
      const mpPot = createItemFromTemplate(ITEM_TEMPLATES.potions[4] as unknown as Record<string, unknown>);
      const hpNeedsSlot = !p.inventory.potions.some(
        (x) => x.name === hpPot.name && x.effect === (hpPot as PotionItem).effect && x.healValue === (hpPot as PotionItem).healValue
      );
      const mpNeedsSlot = !p.inventory.potions.some(
        (x) => x.name === mpPot.name && x.effect === (mpPot as PotionItem).effect && x.healValue === (mpPot as PotionItem).healValue
      );
      const neededSlots = (hpNeedsSlot ? 1 : 0) + (mpNeedsSlot ? 1 : 0);
      if (p.inventory.potions.length + neededSlots > GAME_CONSTANTS.INVENTORY_LIMITS.potions) {
        const warn = '药水背包已满，无法装下两瓶秘制药水，请先清理背包或选择离开！';
        logs.push(makeLog(warn, 'bad'));
        return { resolvedText: '', blockedByBag: true, logs };
      }
      p.gold -= 35;
      logs.push(...addItemToPlayerInventory(p, hpPot).logs);
      logs.push(...addItemToPlayerInventory(p, mpPot).logs);
      resolvedText = '行商递给你两瓶精炼药水，满意地点头离开。';
    } else if (choiceId === 'buy_gear' && p.gold >= 60) {
      const isWeapon = Math.random() < 0.5;
      const gearPool = isWeapon
        ? LootGenerator.filterWeapons(p.level + 2, p.level >= 3)
        : LootGenerator.filterArmors(p.level + 2, p.level >= 3);
      const fallbackPool = isWeapon ? ITEM_TEMPLATES.weapons : ITEM_TEMPLATES.armors;
      const chosenPool = gearPool.length ? gearPool : fallbackPool;
      const item = createItemFromTemplate(
        chosenPool[Math.floor(Math.random() * chosenPool.length)] as unknown as Record<string, unknown>
      );
      if (!canAddItemToInventory(p, item)) {
        const warn = '背包已满，无法装下行囊装备！行商把金币退还给了你。';
        logs.push(makeLog(warn, 'bad'));
        return { resolvedText: '', blockedByBag: true, logs };
      }
      p.gold -= 60;
      logs.push(...addItemToPlayerInventory(p, item).logs);
      resolvedText = `你从行商的神秘行囊里淘到了「${item.name}」！`;
    }
  } else if (eventId === 'wounded_adventurer') {
    if (choiceId === 'give_potion') {
      const idx = p.inventory.potions.findIndex((x) => x.effect === 'HP' || x.effect === 'BOTH');
      if (idx !== -1) {
        const pot = p.inventory.potions[idx];
        const qty = pot.quantity ?? 1;
        if (qty > 1) pot.quantity = qty - 1;
        else p.inventory.potions.splice(idx, 1);
        const giftGold = 35 + p.level * 8;
        p.gold += giftGold;
        logs.push(makeLog(`你递出 1 瓶 ${pot.name}，冒险者感激地赠你 ${giftGold} 金币与地图笔记。`, 'good'));
        logs.push(...gainPlayerExp(p, 45));
        resolvedText = `冒险者精神大振，回赠了你 ${giftGold} 金币与 45 经验。`;
      }
    } else if (choiceId === 'give_gold' && p.gold >= 20) {
      const item = LootGenerator.generateMapItem(p.level, p.job, false);
      if (!canAddItemToInventory(p, item)) {
        const warn = '背包已满，无法收下冒险者的防身装备，暂未支出金币。';
        logs.push(makeLog(warn, 'bad'));
        return { resolvedText: '', blockedByBag: true, logs };
      }
      p.gold -= 20;
      logs.push(...addItemToPlayerInventory(p, item).logs);
      logs.push(...gainPlayerExp(p, 35));
      resolvedText = `冒险者接过金币，将防身的「${item.name}」托付给了你。`;
    }
  } else if (eventId === 'altar') {
    if (choiceId === 'pray') {
      const rh = healCombatant(p, Math.max(8, Math.trunc(p.HP_MAX * 0.3)));
      const rm = restorePlayerMp(p, Math.max(5, Math.trunc(p.MP_MAX * 0.2)));
      resolvedText = `温和的祷光笼罩了你，恢复 ${rh} HP 与 ${rm} MP。`;
      logs.push(makeLog(resolvedText, 'good'));
    } else if (choiceId === 'blood') {
      const cost = Math.max(5, Math.trunc(p.HP_MAX * 0.25));
      p.HP = Math.max(1, p.HP - cost);
      p.ATK += 2;
      resolvedText = `你割破手掌献祭 ${cost} HP，神坛赋予你永久 +2 ATK！`;
      logs.push(makeLog(resolvedText, 'gold'));
    }
  } else if (eventId === 'cursed_chest') {
    if (choiceId === 'open') {
      if (Math.random() < 0.65) {
        const gold = 45 + p.level * 10;
        p.gold += gold;
        const item = LootGenerator.generateMapItem(p.level + 1, p.job, true);
        logs.push(makeLog(`宝箱里藏着 ${gold} 金币！`, 'gold'));
        logs.push(...addItemToPlayerInventory(p, item).logs);
        resolvedText = `你巧妙地避开锁链机关，收获 ${gold} 金币与「${item.name}」！`;
      } else {
        const dmg = Math.max(5, Math.trunc(p.HP_MAX * 0.2));
        p.HP = Math.max(1, p.HP - dmg);
        const gold = 25;
        p.gold += gold;
        resolvedText = `黑雾喷涌！你受到 ${dmg} 点暗影侵蚀，但仍摸到了 ${gold} 金币。`;
        logs.push(makeLog(resolvedText, 'bad'));
      }
    }
  } else if (eventId === 'gambler') {
    if (choiceId === 'bet' && p.gold >= 30) {
      p.gold -= 30;
      if (Math.random() < 0.55) {
        p.gold += 70;
        resolvedText = '骨骰落下，是六点双响！你净赚 40 金币！';
        logs.push(makeLog(resolvedText, 'gold'));
      } else {
        resolvedText = '骰子停在一点…赌徒笑着收走了你的 30 金币。';
        logs.push(makeLog(resolvedText, 'warn'));
      }
    }
  } else if (eventId === 'mist') {
    if (choiceId === 'push') {
      logs.push(...gainPlayerExp(p, 25));
      exploreAround(state.map, state.playerPos[0], state.playerPos[1], 2);
      resolvedText = '你顶着浓雾辨明方向，顺带看清了周围地形（+25 经验）。';
      logs.push(makeLog(resolvedText, 'good'));
    } else {
      resolvedText = '浓雾缓缓退去，你毫发无伤地继续前进。';
    }
  } else if (eventId === 'trap') {
    if (choiceId === 'dodge') {
      if (Math.random() < 0.6) {
        resolvedText = '你敏捷地向后空翻，铁齿在脚尖前一寸咬空！';
        logs.push(makeLog(resolvedText, 'good'));
      } else {
        const dmg = Math.max(4, Math.trunc(p.HP_MAX * 0.14));
        p.HP = Math.max(1, p.HP - dmg);
        resolvedText = `慢了半拍！小腿被夹伤，失去 ${dmg} HP。`;
        logs.push(makeLog(resolvedText, 'bad'));
      }
    } else {
      const gold = 18 + p.level * 4;
      p.gold += gold;
      resolvedText = `你用石块卡住弹簧，顺手在草丛下捡到 ${gold} 金币。`;
      logs.push(makeLog(resolvedText, 'gold'));
    }
  } else if (eventId === 'campfire') {
    if (choiceId === 'rest') {
      const rh = healCombatant(p, Math.max(10, Math.trunc(p.HP_MAX * 0.35)));
      const rm = restorePlayerMp(p, Math.max(6, Math.trunc(p.MP_MAX * 0.35)));
      resolvedText = `温暖的炉火让你舒缓了疲惫：恢复 ${rh} HP 与 ${rm} MP。`;
      logs.push(makeLog(resolvedText, 'good'));
    } else {
      const pot = createItemFromTemplate(ITEM_TEMPLATES.potions[0] as unknown as Record<string, unknown>);
      logs.push(...addItemToPlayerInventory(p, pot).logs);
      resolvedText = '你在行囊夹层里找到了 1 瓶小型生命药水。';
    }
  } else if (eventId === 'old_well') {
    if (choiceId === 'toss' && p.gold >= 15) {
      p.gold -= 15;
      if (Math.random() < 0.5) {
        p.DEF += 1;
        resolvedText = '井底泛起微光，你的护体气韵更加凝实（永久 DEF+1）！';
        logs.push(makeLog(resolvedText, 'gold'));
      } else {
        const rh = healCombatant(p, Math.trunc(p.HP_MAX * 0.6));
        const rm = restorePlayerMp(p, Math.trunc(p.MP_MAX * 0.6));
        resolvedText = `甘泉涌起！恢复 ${rh} HP 与 ${rm} MP。`;
        logs.push(makeLog(resolvedText, 'good'));
      }
    } else {
      const rh = healCombatant(p, Math.max(6, Math.trunc(p.HP_MAX * 0.2)));
      const rm = restorePlayerMp(p, Math.max(4, Math.trunc(p.MP_MAX * 0.2)));
      resolvedText = `井水清凉甘甜，恢复 ${rh} HP 与 ${rm} MP。`;
      logs.push(makeLog(resolvedText, 'good'));
    }
  } else if (eventId === 'rune_slate') {
    if (choiceId === 'study') {
      logs.push(...gainPlayerExp(p, 50));
      p.MP = Math.min(p.MP_MAX, p.MP + 10);
      const scrollPool = ITEM_TEMPLATES.scrolls.filter((s) => {
        const sp = SPELL_BOOK[s.spellEnum];
        return !sp.jobs || sp.jobs.includes(p.job);
      });
      if (scrollPool.length > 0 && Math.random() < 0.5) {
        const picked = scrollPool[Math.floor(Math.random() * scrollPool.length)];
        const scrollItem = createItemFromTemplate(picked as unknown as Record<string, unknown>) as ScrollItem;
        if (canAddItemToInventory(p, scrollItem)) {
          logs.push(...addItemToPlayerInventory(p, scrollItem).logs);
          resolvedText = `古代符文在你脑海中流转，获得 50 经验、10 MP 与「${scrollItem.name}」！`;
        } else {
          p.talentPoints += 1;
          resolvedText = '古代符文在你脑海中流转，获得 50 经验、10 MP 与 1 点天赋感悟！';
          logs.push(makeLog('✦ 符文启迪：天赋点 +1！', 'gold'));
        }
      } else {
        p.talentPoints += 1;
        resolvedText = '古代符文在你脑海中流转，获得 50 经验、10 MP 与 1 点天赋感悟！';
        logs.push(makeLog('✦ 符文启迪：天赋点 +1！', 'gold'));
      }
      logs.push(makeLog(resolvedText, 'mp'));
    }
  } else if (eventId === 'hermit_hut') {
    if (choiceId === 'tea') {
      const gifts: Array<{ key: string; label: string; apply: () => void }> = [
        { key: 'hp', label: '永久 HP_MAX +10', apply: () => { p.HP_MAX += 10; p.HP += 10; } },
        { key: 'mp', label: '永久 MP_MAX +8', apply: () => { p.MP_MAX += 8; p.MP += 8; } },
        { key: 'atk', label: '永久 ATK +2', apply: () => { p.ATK += 2; } },
        { key: 'def', label: '永久 DEF +1', apply: () => { p.DEF += 1; } },
      ];
      const avail = gifts.filter((g) => !p.hermitGifts.includes(g.key));
      if (avail.length > 0) {
        const picked = avail[Math.floor(Math.random() * avail.length)];
        p.hermitGifts.push(picked.key);
        picked.apply();
        resolvedText = `苦茶下肚神清气爽，隐士赠予你：${picked.label}！`;
        logs.push(makeLog(resolvedText, 'gold'));
      } else {
        const rh = healCombatant(p, p.HP_MAX);
        resolvedText = `隐士微笑着为你续杯，生命恢复至全满 (+${rh} HP)。`;
        logs.push(makeLog(resolvedText, 'good'));
      }
    }
  } else if (eventId === 'mirror_mage') {
    if (choiceId === 'fight') {
      state.stats.events += 1;
      markEventTileVisited(state);
      const mirror = createEnemy('秘法失控体', Math.max(1, p.level), 'rare', state.difficulty);
      mirror.name = '镜影·秘法体';
      logs.push(
        ...initiateEnemyEncounter(state, {
          forceEnemy: mirror,
          fromEvent: true,
          fromEventCoord: [state.playerPos[0], state.playerPos[1]],
        })
      );
      return { resolvedText: '镜影跃出裂镜，战斗开始！', triggerMirrorBattle: true, logs };
    } else {
      const dmg = Math.max(3, Math.trunc(p.HP_MAX * 0.1));
      p.HP = Math.max(1, p.HP - dmg);
      resolvedText = `你一脚踢碎镜架，碎片划伤手臂（-${dmg} HP），但成功避开了幻象。`;
      logs.push(makeLog(resolvedText, 'warn'));
    }
  }

  state.stats.events += 1;
  markEventTileVisited(state);
  logs.push(...checkAndClaimCompletedBounties(state));
  evaluateVictoryProgress(state, logs);
  return { resolvedText, logs };
}

function interactTileAtCurrentPos(state: GameState, isRevisit: boolean): TileInteractionResult {
  const [x, y] = state.playerPos;
  const tile = state.map.baseGrid[y][x];
  const logs: LogMessage[] = [];

  if (tile === MapTileType.CORE) {
    const boss = createCoreBoss(state.player.level, state.difficulty);
    logs.push(...initiateEnemyEncounter(state, { forceEnemy: boss }));
    return { kind: 'battle', logs };
  }

  if (tile === MapTileType.ENEMY) {
    logs.push(...initiateEnemyEncounter(state));
    return { kind: 'battle', logs };
  }

  if (tile === MapTileType.ITEM) {
    const valuable = isValuableTreasureTile(state.map, x, y);
    const item = LootGenerator.generateMapItem(state.player.level, state.player.job, valuable);
    const added = addItemToPlayerInventory(state.player, item);
    if (added.added) {
      state.map.baseGrid[y][x] = MapTileType.EMPTY;
      state.map.valuableTreasures = state.map.valuableTreasures.filter(([tx, ty]) => !(tx === x && ty === y));
    }
    logs.push(makeLog(valuable ? '★ 发现珍贵宝箱！' : '发现路边宝箱！', 'gold'), ...added.logs);
    evaluateVictoryProgress(state, logs);
    return { kind: 'none', logs };
  }

  if (tile === MapTileType.SHOP) {
    logs.push(makeLog('走进了边境杂货铺。', 'title'));
    return { kind: 'shop', logs };
  }
  if (tile === MapTileType.INN) {
    logs.push(makeLog('来到了温暖的旅馆。', 'title'));
    return { kind: 'inn', logs };
  }
  if (tile === MapTileType.TAVERN) {
    logs.push(makeLog('推开了喧闹的冒险者酒馆。', 'title'));
    return { kind: 'tavern', logs };
  }
  if (tile === MapTileType.SHRINE) {
    logs.push(makeLog('你走近古老神龛。', 'title'));
    return { kind: 'shrine', logs };
  }
  if (tile === MapTileType.SPRING) {
    logs.push(makeLog('清澈的治疗之泉在石缝间涌动。', 'good'));
    return { kind: 'spring', logs };
  }
  if (tile === MapTileType.SIGN) {
    const story = SIGN_STORIES[Math.floor(Math.random() * SIGN_STORIES.length)];
    const warning = SIGN_WARNINGS[Math.floor(Math.random() * SIGN_WARNINGS.length)];
    logs.push(makeLog('查看了木制路牌与悬赏告示板。', 'mp'));
    return { kind: 'sign', logs, story, warning };
  }

  // EMPTY tile
  const alreadyRolled = state.map.eventTiles.some(([ex, ey]) => ex === x && ey === y);
  if (isRevisit || alreadyRolled || (x === 0 && y === 0)) {
    logs.push(makeLog('这里已经没有别的东西了。', 'dim'));
    evaluateVictoryProgress(state, logs);
    return { kind: 'none', logs };
  }

  if (Math.random() < BALANCE.RANDOM_EVENT_RATE) {
    const event = buildRandomEvent(state.player);
    logs.push(makeLog(`✦ 奇遇：${event.title}！`, 'mp'));
    return { kind: 'event', logs, event };
  }

  state.map.eventTiles.push([x, y]);
  logs.push(makeLog('这片荒野风平浪静。', 'dim'));
  evaluateVictoryProgress(state, logs);
  return { kind: 'none', logs };
}

export function stepMove(state: GameState, dx: number, dy: number): TileInteractionResult {
  const [ox, oy] = state.playerPos;
  const nx = ox + dx;
  const ny = oy + dy;
  if (nx < 0 || nx >= state.map.width || ny < 0 || ny >= state.map.height) {
    return { kind: 'none', logs: [makeLog('前面是边境峭壁，无法继续前进。', 'warn')] };
  }

  state.map.grid[oy][ox] = state.map.baseGrid[oy][ox];
  state.playerPos = [nx, ny];
  state.map.grid[ny][nx] = MapTileType.PLAYER;
  state.map.visited[ny][nx] = true;
  exploreAround(state.map, nx, ny);
  state.stats.steps += 1;

  const bountyLogs = checkAndClaimCompletedBounties(state);
  const res = interactTileAtCurrentPos(state, false);
  res.logs = [...bountyLogs, ...res.logs];
  return res;
}

export function revisitCurrentTile(state: GameState): TileInteractionResult {
  return interactTileAtCurrentPos(state, true);
}

// --- Special Locations ---

export function useInnRest(state: GameState): { ok: boolean; logs: LogMessage[] } {
  if (state.player.gold < BALANCE.INN_COST) {
    return { ok: false, logs: [makeLog(`住宿需要 ${BALANCE.INN_COST} 金币，你的金币不够。`, 'warn')] };
  }
  state.player.gold -= BALANCE.INN_COST;
  state.player.HP = state.player.HP_MAX;
  state.player.MP = state.player.MP_MAX;
  state.player.effects = [];
  return {
    ok: true,
    logs: [makeLog(`花费 ${BALANCE.INN_COST} 金币在旅馆睡了一晚，HP 与 MP 已全满！`, 'good')],
  };
}

export function useTavernGossip(state: GameState): { ok: boolean; rumor?: string; logs: LogMessage[] } {
  if (state.player.gold < BALANCE.TAVERN_INFO_COST) {
    return { ok: false, logs: [makeLog(`请酒打听情报需要 ${BALANCE.TAVERN_INFO_COST} 金币。`, 'warn')] };
  }
  state.player.gold -= BALANCE.TAVERN_INFO_COST;
  const rumor = TAVERN_MESSAGES[Math.floor(Math.random() * TAVERN_MESSAGES.length)];
  return {
    ok: true,
    rumor,
    logs: [makeLog(`花费 ${BALANCE.TAVERN_INFO_COST} 金币听了一则酒馆消息：${rumor}`, 'mp')],
  };
}

export function useSpringHeal(state: GameState): LogMessage[] {
  const rh = healCombatant(state.player, Math.max(8, Math.trunc(state.player.HP_MAX * BALANCE.SPRING_RESTORE_RATIO)));
  const rm = restorePlayerMp(state.player, Math.max(6, Math.trunc(state.player.MP_MAX * BALANCE.SPRING_RESTORE_RATIO)));
  const [x, y] = state.playerPos;
  state.map.baseGrid[y][x] = MapTileType.EMPTY;
  return [makeLog(`掬起治疗之泉饮下，恢复 ${rh} HP 与 ${rm} MP！（泉水暂时枯竭）`, 'good')];
}

export function useShrineBlessing(state: GameState): { ok: boolean; logs: LogMessage[] } {
  const [x, y] = state.playerPos;
  state.player.HP_MAX += BALANCE.SHRINE_HP_BONUS;
  state.player.MP_MAX += BALANCE.SHRINE_MP_BONUS;
  state.player.ATK += BALANCE.SHRINE_ATK_BONUS;
  state.player.HP = state.player.HP_MAX;
  state.player.MP = state.player.MP_MAX;
  state.map.baseGrid[y][x] = MapTileType.EMPTY;
  return {
    ok: true,
    logs: [
      makeLog(
        `神龛赐福降临！HP_MAX+${BALANCE.SHRINE_HP_BONUS}、MP_MAX+${BALANCE.SHRINE_MP_BONUS}、ATK+${BALANCE.SHRINE_ATK_BONUS}，并回满状态！`,
        'gold'
      ),
    ],
  };
}

export function acceptShrineContract(
  state: GameState,
  contractId: 'blood' | 'arcane' | 'iron' | null
): LogMessage[] {
  const [x, y] = state.playerPos;
  state.map.baseGrid[y][x] = MapTileType.EMPTY;
  if (!contractId) {
    state.player.contract = null;
    return [makeLog('你放弃了古老契约，恢复自由之身。', 'normal')];
  }
  state.player.contract = CONTRACTS[contractId];
  return [makeLog(`✦ 签下「${state.player.contract.name}」：${state.player.contract.desc}`, 'warn')];
}
