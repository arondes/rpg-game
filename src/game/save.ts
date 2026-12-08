import { createEmptyArmor, createEmptyWeapon } from './combat';
import { BIOME_INFO, RELIC_CATALOG } from './data';
import { findCoreBossPos, generateBiomeGrid, hashSeedToInt, mulberry32 } from './engine';
import type { BiomeId, GameState, RelicId } from './types';
import { MapTileType } from './types';

export const STORAGE_KEY = 'rpg_save_hybrid_v4';
export const SAVE_VERSION = 4;

function isMatrix10x10(matrix: unknown): matrix is unknown[][] {
  return (
    Array.isArray(matrix) &&
    matrix.length === 10 &&
    matrix.every((row) => Array.isArray(row) && row.length === 10)
  );
}

function toFiniteInt(val: unknown, fallback: number): number {
  const n = Number(val);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

export function serializeGameState(state: GameState): string {
  const { futureVersion: _fv, ...cleanState } = state;
  return JSON.stringify({
    version: SAVE_VERSION,
    savedAt: Date.now(),
    state: cleanState,
  });
}

export function deserializeGameState(raw: string): GameState | null {
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    if (typeof parsed.version !== 'number' || !Number.isFinite(parsed.version) || parsed.version < 1) {
      return null;
    }
    const parsedVersion = parsed.version;
    const futureVersion = parsedVersion > SAVE_VERSION ? parsedVersion : null;
    const s = parsed.state;
    if (!s || typeof s !== 'object' || !s.player || !s.map || !Array.isArray(s.playerPos) || s.playerPos.length !== 2) {
      return null;
    }

    const rawPx = Number(s.playerPos[0]);
    const rawPy = Number(s.playerPos[1]);
    if (!Number.isFinite(rawPx) || !Number.isFinite(rawPy)) return null;
    const px = Math.max(0, Math.min(9, Math.trunc(rawPx)));
    const py = Math.max(0, Math.min(9, Math.trunc(rawPy)));

    const map = s.map;
    if (
      map.width !== 10 ||
      map.height !== 10 ||
      !isMatrix10x10(map.baseGrid) ||
      !isMatrix10x10(map.grid) ||
      !isMatrix10x10(map.explored) ||
      !isMatrix10x10(map.visited)
    ) {
      return null;
    }

    const player = s.player;
    player.level = Math.max(1, toFiniteInt(player.level, 1));
    player.exp = Math.max(0, toFiniteInt(player.exp, 0));
    player.expToNext = Math.max(1, toFiniteInt(player.expToNext, 80));
    player.gold = Math.max(0, toFiniteInt(player.gold, 0));
    player.HP_MAX = Math.max(1, toFiniteInt(player.HP_MAX, 50));
    player.HP = Math.max(0, Math.min(player.HP_MAX, toFiniteInt(player.HP, player.HP_MAX)));
    player.MP_MAX = Math.max(0, toFiniteInt(player.MP_MAX, 20));
    player.MP = Math.max(0, Math.min(player.MP_MAX, toFiniteInt(player.MP, player.MP_MAX)));
    player.ATK = Math.max(1, toFiniteInt(player.ATK, 8));
    player.DEF = Math.max(0, toFiniteInt(player.DEF, 5));

    if (!player.weapon || player.weapon.itemId === 'EMPTY_WEAPON_ID' || player.weapon.isEmpty) {
      player.weapon = createEmptyWeapon();
    } else {
      player.weapon.upgradeLevel = Math.max(0, toFiniteInt(player.weapon.upgradeLevel, 0));
      player.weapon.element = player.weapon.element ?? null;
    }
    if (!player.armor || player.armor.itemId === 'EMPTY_ARMOR_ID' || player.armor.isEmpty) {
      player.armor = createEmptyArmor();
    } else {
      player.armor.upgradeLevel = Math.max(0, toFiniteInt(player.armor.upgradeLevel, 0));
    }
    player.effects = Array.isArray(player.effects) ? player.effects : [];
    player.spells = Array.isArray(player.spells) ? player.spells : [];
    player.hermitGifts = Array.isArray(player.hermitGifts) ? player.hermitGifts : [];
    player.spellReadyRound = player.spellReadyRound ?? {};
    player.talents = {
      battle: Math.max(0, toFiniteInt(player.talents?.battle, 0)),
      survival: Math.max(0, toFiniteInt(player.talents?.survival, 0)),
      focus: Math.max(0, toFiniteInt(player.talents?.focus, 0)),
      alchemy: Math.max(0, toFiniteInt(player.talents?.alchemy, 0)),
      tactics: Math.max(0, toFiniteInt(player.talents?.tactics, 0)),
      fortune: Math.max(0, toFiniteInt(player.talents?.fortune, 0)),
    };
    player.talentPoints = Math.max(0, toFiniteInt(player.talentPoints, 0));
    player.essence = Math.max(0, toFiniteInt(player.essence, 0));
    player.storedAffixes = Array.isArray(player.storedAffixes) ? player.storedAffixes : [];
    player.utilities = {
      torches: Math.max(0, toFiniteInt(player.utilities?.torches, 0)),
      waystones: Math.max(0, toFiniteInt(player.utilities?.waystones, 0)),
    };
    const validRelics: RelicId[] = [];
    if (Array.isArray(player.relics)) {
      for (const r of player.relics) {
        if (typeof r === 'string' && r in RELIC_CATALOG && !validRelics.includes(r as RelicId)) {
          validRelics.push(r as RelicId);
        }
      }
    }
    player.relics = validRelics;

    player.inventory = player.inventory ?? { potions: [], scrolls: [], weapons: [], armors: [] };
    player.inventory.potions = (player.inventory.potions ?? []).map((p: any) => ({
      ...p,
      quantity: Math.max(1, toFiniteInt(p.quantity, 1)),
    }));
    player.inventory.scrolls = (player.inventory.scrolls ?? []).map((sc: any) => ({
      ...sc,
      quantity: Math.max(1, toFiniteInt(sc.quantity, 1)),
    }));
    player.inventory.weapons = (player.inventory.weapons ?? []).map((w: any) => ({
      ...w,
      element: w.element ?? null,
      upgradeLevel: Math.max(0, toFiniteInt(w.upgradeLevel, 0)),
    }));
    player.inventory.armors = (player.inventory.armors ?? []).map((a: any) => ({
      ...a,
      upgradeLevel: Math.max(0, toFiniteInt(a.upgradeLevel, 0)),
    }));

    const mapSeed = typeof s.mapSeed === 'string' && s.mapSeed.trim() ? s.mapSeed.trim().slice(0, 24) : 'LEGACY';
    map.eventTiles = Array.isArray(map.eventTiles) ? map.eventTiles : [];
    map.eliteEnemies = Array.isArray(map.eliteEnemies) ? map.eliteEnemies : [];
    map.valuableTreasures = Array.isArray(map.valuableTreasures) ? map.valuableTreasures : [];

    const validBiomes =
      isMatrix10x10(map.biomes) &&
      map.biomes.every((row: unknown[]) => row.every((cell) => typeof cell === 'string' && cell in BIOME_INFO));
    if (!validBiomes) {
      map.biomes = generateBiomeGrid(10, 10, mulberry32(hashSeedToInt(mapSeed))) as BiomeId[][];
    }

    // Ensure player marker matches playerPos cleanly
    if (map.grid?.[py]?.[px] !== undefined) {
      map.grid[py][px] = MapTileType.PLAYER;
    }

    const inferredBossPos = findCoreBossPos(map);
    const bossPos: [number, number] =
      Array.isArray(s.bossPos) && s.bossPos.length === 2
        ? [
            Math.max(0, Math.min(9, toFiniteInt(s.bossPos[0], inferredBossPos[0]))),
            Math.max(0, Math.min(9, toFiniteInt(s.bossPos[1], inferredBossPos[1]))),
          ]
        : inferredBossPos;

    return {
      player,
      map,
      playerPos: [px, py],
      difficulty: s.difficulty === 'easy' || s.difficulty === 'hard' ? s.difficulty : 'normal',
      stats: {
        steps: Math.max(0, toFiniteInt(s.stats?.steps, 0)),
        kills: Math.max(0, toFiniteInt(s.stats?.kills, 0)),
        elites: Math.max(0, toFiniteInt(s.stats?.elites, 0)),
        events: Math.max(0, toFiniteInt(s.stats?.events, 0)),
        deaths: Math.max(0, toFiniteInt(s.stats?.deaths, 0)),
      },
      bounties: Array.isArray(s.bounties) ? s.bounties : [],
      bountiesDone: Math.max(0, toFiniteInt(s.bountiesDone, 0)),
      threat: Math.max(0, toFiniteInt(s.threat, 0)),
      bossPos,
      bossDefeated: Boolean(s.bossDefeated ?? false),
      shopSeed: Math.max(1, toFiniteInt(s.shopSeed, 1)),
      battle: null,
      victoryTriggered: Boolean(s.victoryTriggered ?? false),
      summaryMode: s.summaryMode === 'victory' ? 'victory' : null,
      mapSeed,
      knightChainStage: Math.max(0, Math.min(3, toFiniteInt(s.knightChainStage, 0))),
      recentLogs: Array.isArray(s.recentLogs) ? s.recentLogs.slice(-200) : undefined,
      futureVersion,
    };
  } catch {
    return null;
  }
}

export function saveGameToStorage(state: GameState): boolean {
  try {
    if (state.futureVersion && state.futureVersion > SAVE_VERSION) {
      return false;
    }
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(STORAGE_KEY, serializeGameState(state));
    return true;
  } catch {
    return false;
  }
}

export function loadGameFromStorage(): GameState | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    let parsedVersion: number | null = null;
    try {
      const p = JSON.parse(raw);
      if (typeof p?.version === 'number' && Number.isFinite(p.version)) {
        parsedVersion = p.version;
      }
    } catch {
      return null;
    }
    const state = deserializeGameState(raw);
    if (state && parsedVersion !== null && parsedVersion < SAVE_VERSION) {
      try {
        window.localStorage.setItem(`${STORAGE_KEY}_backup_v${parsedVersion}`, raw);
      } catch {
        // ignore quota errors on backup
      }
    }
    return state;
  } catch {
    return null;
  }
}

export function hasSavedGame(): boolean {
  return loadGameFromStorage() !== null;
}

export function clearSavedGame(): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}
