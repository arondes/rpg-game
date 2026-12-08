import { BALANCE, COMMON_ENEMIES, ELITE_ENEMIES, ITEM_TEMPLATES, RARE_ENEMIES, SET_BONUSES, SPELL_BOOK } from './data';
import { activeSets } from './combat';
import type { CodexData, GameState } from './types';

export const CODEX_STORAGE_KEY = 'rpg_codex_v1';

export interface CodexMilestone {
  id: string;
  title: string;
  desc: string;
  unlocked: boolean;
  progressText: string;
}

export function createEmptyCodex(): CodexData {
  return {
    enemies: {},
    items: [],
    spells: [],
    sets: [],
  };
}

export function loadCodex(): CodexData {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createEmptyCodex();
    }
    const raw = window.localStorage.getItem(CODEX_STORAGE_KEY);
    if (!raw) return createEmptyCodex();
    const parsed = JSON.parse(raw);
    return {
      enemies: parsed?.enemies && typeof parsed.enemies === 'object' ? parsed.enemies : {},
      items: Array.isArray(parsed?.items) ? parsed.items : [],
      spells: Array.isArray(parsed?.spells) ? parsed.spells : [],
      sets: Array.isArray(parsed?.sets) ? parsed.sets : [],
    };
  } catch {
    return createEmptyCodex();
  }
}

export function saveCodex(codex: CodexData): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(CODEX_STORAGE_KEY, JSON.stringify(codex));
    return true;
  } catch {
    return false;
  }
}

export function recordEnemySeen(codex: CodexData, enemyName: string): { codex: CodexData; changed: boolean } {
  const prev = codex.enemies[enemyName] ?? { seen: 0, defeated: 0 };
  const next: CodexData = {
    ...codex,
    enemies: {
      ...codex.enemies,
      [enemyName]: { ...prev, seen: prev.seen + 1 },
    },
  };
  return { codex: next, changed: true };
}

export function recordEnemyDefeated(codex: CodexData, enemyName: string): { codex: CodexData; changed: boolean } {
  const prev = codex.enemies[enemyName] ?? { seen: 1, defeated: 0 };
  const next: CodexData = {
    ...codex,
    enemies: {
      ...codex.enemies,
      [enemyName]: {
        seen: Math.max(prev.seen, prev.defeated + 1),
        defeated: prev.defeated + 1,
      },
    },
  };
  return { codex: next, changed: true };
}

export function recordItemDiscovered(codex: CodexData, itemName: string): { codex: CodexData; changed: boolean } {
  if (!itemName || itemName === '空手' || itemName === '无护甲') {
    return { codex, changed: false };
  }
  if (codex.items.includes(itemName)) return { codex, changed: false };
  return {
    codex: { ...codex, items: [...codex.items, itemName] },
    changed: true,
  };
}

export function recordSpellDiscovered(codex: CodexData, spellId: string): { codex: CodexData; changed: boolean } {
  if (!spellId || codex.spells.includes(spellId)) return { codex, changed: false };
  return {
    codex: { ...codex, spells: [...codex.spells, spellId] },
    changed: true,
  };
}

export function recordSetDiscovered(codex: CodexData, setId: string): { codex: CodexData; changed: boolean } {
  if (!setId || codex.sets.includes(setId)) return { codex, changed: false };
  return {
    codex: { ...codex, sets: [...codex.sets, setId] },
    changed: true,
  };
}

export function syncCodexFromGameState(codex: CodexData, state: GameState): { codex: CodexData; changed: boolean } {
  let current = codex;
  let changed = false;

  const p = state.player;
  if (!p.weapon.isEmpty) {
    const r = recordItemDiscovered(current, p.weapon.name);
    current = r.codex;
    changed = changed || r.changed;
  }
  if (!p.armor.isEmpty) {
    const r = recordItemDiscovered(current, p.armor.name);
    current = r.codex;
    changed = changed || r.changed;
  }
  for (const w of p.inventory.weapons) {
    const r = recordItemDiscovered(current, w.name);
    current = r.codex;
    changed = changed || r.changed;
  }
  for (const a of p.inventory.armors) {
    const r = recordItemDiscovered(current, a.name);
    current = r.codex;
    changed = changed || r.changed;
  }
  for (const pt of p.inventory.potions) {
    const r = recordItemDiscovered(current, pt.name);
    current = r.codex;
    changed = changed || r.changed;
  }
  for (const sc of p.inventory.scrolls) {
    const r = recordItemDiscovered(current, sc.name);
    current = r.codex;
    changed = changed || r.changed;
  }
  for (const sp of p.spells) {
    const r = recordSpellDiscovered(current, sp);
    current = r.codex;
    changed = changed || r.changed;
  }
  for (const setSpec of activeSets(p)) {
    const r = recordSetDiscovered(current, setSpec.id);
    current = r.codex;
    changed = changed || r.changed;
  }
  return { codex: current, changed };
}

export function getAllCodexCatalog() {
  const enemies: Array<{ name: string; tier: 'common' | 'rare' | 'elite' | 'boss' }> = [
    ...COMMON_ENEMIES.map((name) => ({ name, tier: 'common' as const })),
    ...RARE_ENEMIES.map((name) => ({ name, tier: 'rare' as const })),
    ...ELITE_ENEMIES.map((name) => ({ name, tier: 'elite' as const })),
    { name: BALANCE.BOSS_NAME, tier: 'boss' as const },
  ];
  const weapons = ITEM_TEMPLATES.weapons;
  const armors = ITEM_TEMPLATES.armors;
  const potions = ITEM_TEMPLATES.potions;
  const scrolls = ITEM_TEMPLATES.scrolls;
  const spells = Object.values(SPELL_BOOK);
  const sets = Object.entries(SET_BONUSES).map(([id, spec]) => ({ id, ...spec }));
  return { enemies, weapons, armors, potions, scrolls, spells, sets };
}

export function getCodexMilestones(codex: CodexData): CodexMilestone[] {
  const seenEnemies = Object.keys(codex.enemies).length;
  const defeatedEnemies = Object.values(codex.enemies).filter((e) => e.defeated > 0).length;
  const itemsCount = codex.items.length;
  const spellsCount = codex.spells.length;
  const setsCount = codex.sets.length;
  const bossSlain = (codex.enemies[BALANCE.BOSS_NAME]?.defeated ?? 0) > 0;

  return [
    {
      id: 'enemy_10',
      title: '边境侦察兵',
      desc: '在图鉴中遭遇 10 种不同的魔物',
      unlocked: seenEnemies >= 10,
      progressText: `${Math.min(seenEnemies, 10)}/10`,
    },
    {
      id: 'enemy_25',
      title: '荒野博物学者',
      desc: '在图鉴中遭遇 25 种不同的魔物',
      unlocked: seenEnemies >= 25,
      progressText: `${Math.min(seenEnemies, 25)}/25`,
    },
    {
      id: 'slay_15',
      title: '边境清道夫',
      desc: '击败 15 种不同的魔物',
      unlocked: defeatedEnemies >= 15,
      progressText: `${Math.min(defeatedEnemies, 15)}/15`,
    },
    {
      id: 'item_15',
      title: '战利品收藏家',
      desc: '收录 15 种不同的装备或消耗品',
      unlocked: itemsCount >= 15,
      progressText: `${Math.min(itemsCount, 15)}/15`,
    },
    {
      id: 'item_35',
      title: '军械库大师',
      desc: '收录 35 种不同的装备或消耗品',
      unlocked: itemsCount >= 35,
      progressText: `${Math.min(itemsCount, 35)}/35`,
    },
    {
      id: 'spell_10',
      title: '奥术求知者',
      desc: '掌握 10 种不同的战技或法术',
      unlocked: spellsCount >= 10,
      progressText: `${Math.min(spellsCount, 10)}/10`,
    },
    {
      id: 'set_3',
      title: '共鸣套装师',
      desc: '同时穿戴激活过 3 种不同套装',
      unlocked: setsCount >= 3,
      progressText: `${Math.min(setsCount, 3)}/3`,
    },
    {
      id: 'boss_slay',
      title: '灰烬终结者',
      desc: `击败最终首领【${BALANCE.BOSS_NAME}】`,
      unlocked: bossSlain,
      progressText: bossSlain ? '1/1' : '0/1',
    },
  ];
}
