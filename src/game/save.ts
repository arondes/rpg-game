import { createEmptyArmor, createEmptyWeapon } from './combat';
import { findCoreBossPos } from './engine';
import type { GameState } from './types';
import { MapTileType } from './types';

export const STORAGE_KEY = 'rpg_save_hybrid_v4';

export function serializeGameState(state: GameState): string {
  return JSON.stringify({
    version: 4,
    savedAt: Date.now(),
    state,
  });
}

export function deserializeGameState(raw: string): GameState | null {
  try {
    const parsed = JSON.parse(raw);
    const s = parsed?.state ?? parsed;
    if (!s || !s.player || !s.map || !Array.isArray(s.playerPos)) {
      return null;
    }

    const player = s.player;
    if (!player.weapon || player.weapon.itemId === 'EMPTY_WEAPON_ID' || player.weapon.isEmpty) {
      player.weapon = createEmptyWeapon();
    } else {
      player.weapon.upgradeLevel = Number(player.weapon.upgradeLevel ?? 0);
    }
    if (!player.armor || player.armor.itemId === 'EMPTY_ARMOR_ID' || player.armor.isEmpty) {
      player.armor = createEmptyArmor();
    } else {
      player.armor.upgradeLevel = Number(player.armor.upgradeLevel ?? 0);
    }
    player.effects = Array.isArray(player.effects) ? player.effects : [];
    player.spells = Array.isArray(player.spells) ? player.spells : [];
    player.hermitGifts = Array.isArray(player.hermitGifts) ? player.hermitGifts : [];
    player.spellReadyRound = player.spellReadyRound ?? {};
    player.talents = {
      battle: Number(player.talents?.battle ?? 0),
      survival: Number(player.talents?.survival ?? 0),
      focus: Number(player.talents?.focus ?? 0),
      alchemy: Number(player.talents?.alchemy ?? 0),
      tactics: Number(player.talents?.tactics ?? 0),
      fortune: Number(player.talents?.fortune ?? 0),
    };
    player.talentPoints = Number(player.talentPoints ?? 0);
    player.utilities = {
      torches: Number(player.utilities?.torches ?? 0),
      waystones: Number(player.utilities?.waystones ?? 0),
    };
    player.inventory = player.inventory ?? { potions: [], scrolls: [], weapons: [], armors: [] };
    player.inventory.potions = (player.inventory.potions ?? []).map((p: any) => ({
      ...p,
      quantity: Number(p.quantity ?? 1),
    }));
    player.inventory.scrolls = (player.inventory.scrolls ?? []).map((sc: any) => ({
      ...sc,
      quantity: Number(sc.quantity ?? 1),
    }));
    player.inventory.weapons = (player.inventory.weapons ?? []).map((w: any) => ({
      ...w,
      upgradeLevel: Number(w.upgradeLevel ?? 0),
    }));
    player.inventory.armors = (player.inventory.armors ?? []).map((a: any) => ({
      ...a,
      upgradeLevel: Number(a.upgradeLevel ?? 0),
    }));

    const map = s.map;
    map.eventTiles = Array.isArray(map.eventTiles) ? map.eventTiles : [];
    map.eliteEnemies = Array.isArray(map.eliteEnemies) ? map.eliteEnemies : [];
    map.valuableTreasures = Array.isArray(map.valuableTreasures) ? map.valuableTreasures : [];

    // Ensure player marker matches playerPos cleanly
    const [px, py] = s.playerPos;
    if (map.grid?.[py]?.[px] !== undefined) {
      map.grid[py][px] = MapTileType.PLAYER;
    }

    const inferredBossPos = findCoreBossPos(map);
    const bossPos: [number, number] =
      Array.isArray(s.bossPos) && s.bossPos.length === 2 ? [Number(s.bossPos[0]), Number(s.bossPos[1])] : inferredBossPos;

    return {
      player,
      map,
      playerPos: [px, py],
      difficulty: s.difficulty ?? 'normal',
      stats: {
        steps: s.stats?.steps ?? 0,
        kills: s.stats?.kills ?? 0,
        elites: s.stats?.elites ?? 0,
        events: s.stats?.events ?? 0,
        deaths: s.stats?.deaths ?? 0,
      },
      bounties: Array.isArray(s.bounties) ? s.bounties : [],
      bountiesDone: Number(s.bountiesDone ?? 0),
      threat: Number(s.threat ?? 0),
      bossPos,
      bossDefeated: Boolean(s.bossDefeated ?? false),
      shopSeed: Number(s.shopSeed ?? 1),
      battle: null,
      victoryTriggered: Boolean(s.victoryTriggered ?? false),
      summaryMode: null,
    };
  } catch {
    return null;
  }
}

export function saveGameToStorage(state: GameState): boolean {
  try {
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
    return deserializeGameState(raw);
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
