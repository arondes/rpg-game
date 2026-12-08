import {
  BALANCE,
  ELEMENT_NAMES,
  GAME_CONSTANTS,
  ITEM_TEMPLATES,
  JOB_NAMES,
  SHOP_ITEM_NAMES,
  SPECIAL_LABELS,
  SPELL_BOOK,
  describeSpecial,
} from './data';
import {
  activeSets,
  calculatePlayerStats,
  createEmptyArmor,
  createEmptyWeapon,
  createItemFromTemplate,
  getCritRate,
  getDodgeRate,
  getPhysicalDamageRange,
  getPlayerSpecial,
  getSpellRole,
  getTotalAtkWithContract,
} from './combat';
import type {
  ArmorItem,
  EnemyState,
  EquipDiffMetric,
  EquipPreviewResult,
  EquipSnapshot,
  GameItem,
  JobId,
  PlayerState,
  PotionItem,
  ScrollItem,
  WeaponItem,
} from './types';

function clonePlayerForPreview(player: PlayerState): PlayerState {
  return {
    ...player,
    effects: player.effects.map((e) => ({ ...e })),
    talents: { ...player.talents },
    weapon: { ...player.weapon },
    armor: { ...player.armor },
    inventory: {
      potions: [...player.inventory.potions],
      scrolls: [...player.inventory.scrolls],
      weapons: [...player.inventory.weapons],
      armors: [...player.inventory.armors],
    },
    contract: player.contract ? { ...player.contract } : null,
    hermitGifts: [...player.hermitGifts],
    spells: [...player.spells],
    spellReadyRound: { ...player.spellReadyRound },
    relics: [...(player.relics ?? [])],
  };
}

export const EquipPreview = {
  METRICS: [
    { key: 'atk', label: '攻击力', unit: 'flat' },
    { key: 'defense', label: '防御力', unit: 'flat' },
    { key: 'dmgMin', label: '普攻下限', unit: 'flat' },
    { key: 'dmgMax', label: '普攻上限', unit: 'flat' },
    { key: 'crit', label: '暴击率', unit: 'pct' },
    { key: 'critDmg', label: '暴击伤害', unit: 'pct' },
    { key: 'dodge', label: '闪避', unit: 'pct' },
    { key: 'lifesteal', label: '吸血', unit: 'pct' },
    { key: 'thorns', label: '荆棘反伤', unit: 'pct' },
    { key: 'mpRegen', label: '每回合回蓝', unit: 'int' },
    { key: 'spellPower', label: '法术增幅', unit: 'pct' },
    { key: 'mpDiscount', label: '法术减耗', unit: 'pct' },
  ] as const,

  snapshot(player: PlayerState): EquipSnapshot {
    const [, defense] = calculatePlayerStats(player);
    const [dmgMin, dmgMax] = getPhysicalDamageRange(player);
    const sets = activeSets(player)
      .map((s) => s.name)
      .sort();
    const elemSpellBonus =
      (getPlayerSpecial(player, 'spell_fire') +
        getPlayerSpecial(player, 'spell_ice') +
        getPlayerSpecial(player, 'spell_lightning') +
        getPlayerSpecial(player, 'spell_holy') +
        getPlayerSpecial(player, 'spell_shadow') +
        getPlayerSpecial(player, 'spell_poison') +
        getPlayerSpecial(player, 'spell_physical')) *
      0.5;
    return {
      atk: getTotalAtkWithContract(player),
      defense,
      dmgMin,
      dmgMax,
      crit: getCritRate(player),
      critDmg: getPlayerSpecial(player, 'crit_damage'),
      dodge: getDodgeRate(player),
      lifesteal: getPlayerSpecial(player, 'lifesteal'),
      thorns: getPlayerSpecial(player, 'thorns'),
      mpRegen: Math.trunc(getPlayerSpecial(player, 'mp_regen')),
      spellPower: getPlayerSpecial(player, 'spell_dmg') + elemSpellBonus,
      mpDiscount: getPlayerSpecial(player, 'mp_discount'),
      damageTaken: getPlayerSpecial(player, 'damage_taken'),
      sets,
      weapon: player.weapon.name,
      armor: player.armor.name,
    };
  },

  simulate(player: PlayerState, item: WeaponItem | ArmorItem): EquipSnapshot {
    const shadow = clonePlayerForPreview(player);
    if (item.itemType === 'weapon') {
      shadow.weapon = { ...item, special: item.special ? { ...item.special } : undefined };
    } else {
      shadow.armor = { ...item, special: item.special ? { ...item.special } : undefined };
    }
    return EquipPreview.snapshot(shadow);
  },

  powerScore(snap: EquipSnapshot): number {
    const dmg = (snap.dmgMin + snap.dmgMax) / 2;
    const critFactor = 1 + snap.crit * 0.5 + snap.crit * snap.critDmg;
    let score = dmg * Math.max(1.0, critFactor);
    score += snap.defense * 0.8;
    score += snap.dodge * 60 + snap.lifesteal * 40 + snap.thorns * 30;
    score += snap.mpRegen * 3;
    score += snap.spellPower * 18 + snap.mpDiscount * 25 - snap.damageTaken * 40;
    return score;
  },

  formatValue(value: number, unit: 'flat' | 'pct' | 'int'): string {
    if (unit === 'pct') return `${Math.round(value * 100)}%`;
    return `${Math.trunc(value)}`;
  },

  formatDelta(before: number, after: number, unit: 'flat' | 'pct' | 'int'): string {
    if (unit === 'pct') {
      const diff = (after - before) * 100;
      if (Math.abs(diff) < 0.5) return '不变';
      return `${diff > 0 ? '+' : ''}${Math.round(diff)}%`;
    }
    const diff = after - before;
    if (diff === 0) return '不变';
    return `${diff > 0 ? '+' : ''}${Math.trunc(diff)}`;
  },

  preview(player: PlayerState, item: WeaponItem | ArmorItem): EquipPreviewResult {
    const before = EquipPreview.snapshot(player);
    const after = EquipPreview.simulate(player, item);
    const isWeapon = item.itemType === 'weapon';
    const currentName = isWeapon ? before.weapon : before.armor;
    const isEmptySlot = isWeapon ? Boolean(player.weapon.isEmpty) : Boolean(player.armor.isEmpty);

    const metrics: EquipDiffMetric[] = EquipPreview.METRICS.map(({ key, label, unit }) => {
      const b = before[key];
      const a = after[key];
      const eq = unit === 'pct' ? Math.abs(a - b) < 0.0005 : a === b;
      const style: 'good' | 'bad' | 'dim' = eq ? 'dim' : a > b ? 'good' : 'bad';
      return {
        key,
        label,
        unit,
        before: b,
        after: a,
        deltaText: EquipPreview.formatDelta(b, a, unit),
        style,
      };
    });

    const lostSets = before.sets.filter((s) => !after.sets.includes(s));
    const gainedSets = after.sets.filter((s) => !before.sets.includes(s));
    const keptSets = after.sets.filter((s) => before.sets.includes(s));

    const currentItem = isWeapon ? player.weapon : player.armor;
    const oldSp = currentItem.special ?? {};
    const newSp = item.special ?? {};
    const keys = Array.from(new Set([...Object.keys(oldSp), ...Object.keys(newSp)])).sort();
    const specialDiff: Array<{ text: string; style: 'good' | 'bad' }> = [];
    for (const k of keys) {
      const ov = oldSp[k] ?? 0;
      const nv = newSp[k] ?? 0;
      if (Math.abs(nv - ov) < 1e-9) continue;
      const label = SPECIAL_LABELS[k] ?? k;
      const text =
        k === 'mp_regen'
          ? `${label}  ${Math.trunc(ov)} → ${Math.trunc(nv)}`
          : `${label}  ${Math.round(ov * 100)}% → ${Math.round(nv * 100)}%`;
      specialDiff.push({ text, style: nv > ov ? 'good' : 'bad' });
    }

    const sb = EquipPreview.powerScore(before);
    const sa = EquipPreview.powerScore(after);
    const delta = (sa - sb) / Math.max(1.0, sb);

    let verdictText: string;
    let verdictStyle: 'good' | 'bad' | 'warn' | 'dim';
    if (lostSets.length > 0) {
      verdictText = `会让套装「${lostSets.join('、')}」失效（战力 ${delta >= 0 ? '+' : ''}${Math.round(delta * 100)}%），换之前想清楚。`;
      verdictStyle = 'bad';
    } else if (delta >= 0.1) {
      verdictText = `明显提升（战力 +${Math.round(delta * 100)}%），推荐更换。`;
      verdictStyle = 'good';
    } else if (delta <= -0.1) {
      verdictText = `明显下降（战力 ${Math.round(delta * 100)}%），不建议更换。`;
      verdictStyle = 'bad';
    } else if (delta > 0.02) {
      verdictText = `小幅提升（战力 +${Math.round(delta * 100)}%），可以更换。`;
      verdictStyle = 'good';
    } else if (delta < -0.02) {
      verdictText = `小幅下降（战力 ${Math.round(delta * 100)}%），请斟酌。`;
      verdictStyle = 'warn';
    } else if (gainedSets.length > 0) {
      verdictText = `激活套装「${gainedSets.join('、')}」，值得更换！`;
      verdictStyle = 'good';
    } else {
      verdictText = `两者接近（战力 ${delta >= 0 ? '+' : ''}${Math.round(delta * 100)}%），按词条与手感取舍。`;
      verdictStyle = 'dim';
    }

    return {
      slotName: isWeapon ? '武器' : '护甲',
      currentName,
      newName: item.name,
      isEmptySlot,
      metrics,
      lostSets,
      gainedSets,
      keptSets,
      specialDiff,
      verdictText,
      verdictStyle,
      powerDeltaPct: delta,
    };
  },

  previewUnequip(player: PlayerState, slot: 'weapon' | 'armor'): EquipPreviewResult {
    const empty = slot === 'weapon' ? createEmptyWeapon() : createEmptyArmor();
    return EquipPreview.preview(player, empty);
  },

  compareTag(player: PlayerState, item: WeaponItem | ArmorItem): { text: string; tone: 'good' | 'bad' | 'dim' } {
    const before = EquipPreview.snapshot(player);
    const after = EquipPreview.simulate(player, item);
    const dmgB = (before.dmgMin + before.dmgMax) / 2;
    const dmgA = (after.dmgMin + after.dmgMax) / 2;
    const marks: string[] = [];
    if (dmgA > dmgB + 0.5) marks.push('▲攻');
    else if (dmgA < dmgB - 0.5) marks.push('▼攻');
    if (after.defense > before.defense) marks.push('▲防');
    else if (after.defense < before.defense) marks.push('▼防');

    const up = marks.filter((m) => m.startsWith('▲')).length;
    const down = marks.filter((m) => m.startsWith('▼')).length;
    const tone: 'good' | 'bad' | 'dim' = up > down ? 'good' : down > 0 ? 'bad' : 'dim';
    return { text: marks.length ? marks.join(' ') : '＝', tone };
  },
};

export function canEquipItem(item: WeaponItem | ArmorItem, job: JobId): boolean {
  return !item.jobRestriction || item.jobRestriction.includes(job);
}

export function getShopInventory(): Array<Record<string, any>> {
  const idx = new Map<string, Record<string, any>>();
  for (const [cat, list] of Object.entries(ITEM_TEMPLATES)) {
    for (const tpl of list) {
      idx.set(`${cat}:${tpl.name}`, tpl as Record<string, any>);
    }
  }
  const out: Array<Record<string, any>> = [];
  for (const [cat, name] of SHOP_ITEM_NAMES) {
    const found = idx.get(`${cat}:${name}`);
    if (found) out.push(JSON.parse(JSON.stringify(found)));
  }
  return out;
}

export function getShopItemInfo(tpl: Record<string, any>): string {
  const itype = tpl.itemType;
  if (itype === 'potion') {
    const eff = tpl.effect === 'HP' ? 'HP' : tpl.effect === 'MP' ? 'MP' : 'HP/MP';
    return `恢复 ${tpl.healValue} ${eff}`;
  }
  if (itype === 'weapon') {
    const sp = describeSpecial(tpl.special);
    const elem = tpl.element ? ` · ${ELEMENT_NAMES[tpl.element as keyof typeof ELEMENT_NAMES] ?? tpl.element}属性` : '';
    return `ATK+${tpl.ATK} · 伤害 ${tpl.damageRange[0]}-${tpl.damageRange[1]}${elem}${sp ? ' · ' + sp : ''}`;
  }
  if (itype === 'armor') {
    const sp = describeSpecial(tpl.special);
    return `DEF+${tpl.DEF}${sp ? ' · ' + sp : ''}`;
  }
  const spellId = tpl.spellEnum;
  const role = getSpellRole(spellId);
  const short = role.split('，')[0].replace(/。$/, '');
  return `${SPELL_BOOK[spellId as keyof typeof SPELL_BOOK].name}（${short}）`;
}

export function sellAdvice(
  item: GameItem,
  player: PlayerState
): { reason: string; tone: '' | 'good' | 'dim' | 'keep' } {
  if (item.itemType === 'scroll') {
    const spellId = item.spellEnum;
    if (player.spells.includes(spellId)) return { reason: '已学会', tone: 'good' };
    const jobs = SPELL_BOOK[spellId].jobs;
    if (jobs && !jobs.includes(player.job)) {
      return { reason: `仅限${jobs.map((j) => JOB_NAMES[j]).join('/')}`, tone: 'good' };
    }
    const lv = SPELL_BOOK[spellId].learnLevel;
    if (lv !== null && lv > player.level) {
      return { reason: `Lv${lv}自动学`, tone: 'good' };
    }
    return { reason: '', tone: '' };
  }

  if (item.itemType === 'weapon' || item.itemType === 'armor') {
    if (!canEquipItem(item, player.job)) {
      const allowed = (item.jobRestriction ?? []).map((j) => JOB_NAMES[j]).join('/');
      return { reason: `限${allowed}`, tone: 'good' };
    }
    if (item.setId) {
      const equippedSets = new Set([player.weapon.setId, player.armor.setId].filter(Boolean));
      if (equippedSets.has(item.setId)) {
        return { reason: '可凑套装·建议留', tone: 'keep' };
      }
    }
    const isWeapon = item.itemType === 'weapon';
    const current = isWeapon ? player.weapon : player.armor;
    if (!current.isEmpty) {
      const before = EquipPreview.snapshot(player);
      const after = EquipPreview.simulate(player, item);
      const scoreCur = EquipPreview.powerScore(before);
      const scoreNew = EquipPreview.powerScore(after);
      if (scoreNew < scoreCur * 0.97) {
        const drop = (scoreCur - scoreNew) / Math.max(1.0, scoreCur);
        return { reason: `弱于当前 ${Math.round(drop * 100)}%`, tone: 'good' };
      }
    }
    return { reason: '', tone: '' };
  }

  if (item.itemType === 'potion') {
    const cap =
      item.effect === 'HP'
        ? player.HP_MAX
        : item.effect === 'MP'
        ? player.MP_MAX
        : Math.max(player.HP_MAX, player.MP_MAX);
    if (cap > 0 && item.healValue / cap < 0.2) {
      const pct = Math.trunc((item.healValue * 100) / cap);
      return { reason: `仅回${pct}%上限`, tone: 'dim' };
    }
  }
  return { reason: '', tone: '' };
}

export function summarizeSellAdvice(player: PlayerState): {
  items: GameItem[];
  totalGold: number;
  groups: Array<{ reason: string; count: number; gold: number; names: string[] }>;
} {
  const all: GameItem[] = [
    ...player.inventory.potions,
    ...player.inventory.scrolls,
    ...player.inventory.weapons,
    ...player.inventory.armors,
  ];
  const recommended: GameItem[] = [];
  const groupMap = new Map<string, { count: number; gold: number; names: string[] }>();
  let totalGold = 0;

  for (const it of all) {
    const { reason, tone } = sellAdvice(it, player);
    if (!reason || tone === 'keep') continue;
    const qty = it.itemType === 'potion' || it.itemType === 'scroll' ? (it.quantity ?? 1) : 1;
    const price = Math.max(1, Math.trunc(it.value * BALANCE.SELL_PRICE_RATIO)) * qty;
    recommended.push(it);
    totalGold += price;
    const entry = groupMap.get(reason) ?? { count: 0, gold: 0, names: [] };
    entry.count += qty;
    entry.gold += price;
    entry.names.push(qty > 1 ? `${it.name}×${qty}` : it.name);
    groupMap.set(reason, entry);
  }

  const groups = Array.from(groupMap.entries())
    .map(([reason, g]) => ({ reason, ...g }))
    .sort((a, b) => b.count - a.count);

  return { items: recommended, totalGold, groups };
}

export const LootGenerator = {
  ENEMY_LOOT_TABLES: {
    common: [
      ['potion', 0.48],
      ['weapon', 0.16],
      ['armor', 0.18],
      ['scroll', 0.12],
    ] as const,
    rare: [
      ['potion', 0.75],
      ['weapon', 0.3],
      ['armor', 0.35],
      ['scroll', 0.25],
    ] as const,
    elite: [
      ['potion', 0.85],
      ['weapon', 0.45],
      ['armor', 0.5],
      ['scroll', 0.4],
    ] as const,
  },

  filterPotions(level: number, elite: boolean) {
    const cap = elite ? Math.max(5, level + 2) : Math.max(3, level + 1);
    const valueCap = 25 + level * 12 + (elite ? 20 : 0);
    return ITEM_TEMPLATES.potions.filter((p) => (p.minLevel ?? 1) <= cap && p.value <= valueCap);
  },

  filterWeapons(level: number, elite: boolean) {
    if (elite) {
      const minAtk = Math.min(9, 3 + Math.trunc(level / 2));
      const maxAtk = 6 + Math.trunc(level * 2.5);
      return ITEM_TEMPLATES.weapons.filter((w) => w.ATK >= minAtk && w.ATK <= maxAtk);
    }
    return ITEM_TEMPLATES.weapons.filter((w) => w.ATK <= 4 + level * 2);
  },

  filterArmors(level: number, elite: boolean) {
    if (elite) {
      const minDef = Math.min(6, 2 + Math.trunc(level / 2));
      const maxDef = 4 + Math.trunc(level * 1.4);
      return ITEM_TEMPLATES.armors.filter((a) => a.DEF >= minDef && a.DEF <= maxDef);
    }
    return ITEM_TEMPLATES.armors.filter((a) => a.DEF <= 3 + level);
  },

  filterScrolls(level: number, elite: boolean, playerJob?: JobId) {
    return ITEM_TEMPLATES.scrolls.filter((s) => {
      const spec = SPELL_BOOK[s.spellEnum];
      const lvOk = spec.learnLevel === null || spec.learnLevel <= level + 1;
      if (!lvOk) return false;
      if (elite && s.value <= 80) return false;
      if (!elite && s.value > 80) return false;
      if (playerJob && spec.jobs && !spec.jobs.includes(playerJob)) return false;
      return true;
    });
  },

  generateEnemyLoot(enemy: EnemyState): GameItem[] {
    const loot: GameItem[] = [];
    const seen = new Set<string>();
    const table = LootGenerator.ENEMY_LOOT_TABLES[enemy.enemyType] ?? LootGenerator.ENEMY_LOOT_TABLES.common;
    const isElite = enemy.enemyType === 'elite';

    for (const [itype, chance] of table) {
      if (Math.random() >= chance) continue;
      const pool =
        itype === 'potion'
          ? LootGenerator.filterPotions(enemy.level, isElite)
          : itype === 'weapon'
          ? LootGenerator.filterWeapons(enemy.level, isElite)
          : itype === 'armor'
          ? LootGenerator.filterArmors(enemy.level, isElite)
          : LootGenerator.filterScrolls(enemy.level, isElite);
      const fresh = pool.filter((t) => !seen.has(t.name));
      if (!fresh.length) continue;
      const chosen = fresh[Math.floor(Math.random() * fresh.length)];
      seen.add(chosen.name);
      loot.push(createItemFromTemplate(chosen as unknown as Record<string, unknown>));
    }
    return loot;
  },

  generateMapItem(playerLevel: number, playerJob: JobId, isValuable: boolean): GameItem {
    const kinds = ['potion', 'weapon', 'armor', 'gold', 'scroll'] as const;
    const itype = kinds[Math.floor(Math.random() * kinds.length)];
    const levelBonus = isValuable ? 2 : 0;

    if (itype === 'gold') {
      const base = isValuable ? 20 : 10;
      const amt = base + Math.floor(Math.random() * 21) + playerLevel * 5;
      return createItemFromTemplate({ itemType: 'gold', amount: amt });
    }
    if (itype === 'potion') {
      const valid = ITEM_TEMPLATES.potions.filter((p) => (p.minLevel ?? 1) <= playerLevel + levelBonus);
      const chosen = valid.length ? valid[Math.floor(Math.random() * valid.length)] : ITEM_TEMPLATES.potions[0];
      return createItemFromTemplate(chosen as unknown as Record<string, unknown>);
    }
    if (itype === 'weapon' || itype === 'armor') {
      const list = itype === 'weapon' ? ITEM_TEMPLATES.weapons : ITEM_TEMPLATES.armors;
      const cap = itype === 'weapon' ? 3 + playerLevel * 2 + levelBonus : 2 + playerLevel + levelBonus;
      const valid = list.filter((t) => {
        const allow = !t.jobRestriction || t.jobRestriction.includes(playerJob);
        const stat = 'ATK' in t ? t.ATK : t.DEF;
        return allow && stat <= cap;
      });
      if (isValuable && playerLevel >= BALANCE.MAP_ELITE_ITEM_MIN_LEVEL) {
        const elite = list.filter((t) => {
          const allow = !t.jobRestriction || t.jobRestriction.includes(playerJob);
          const stat = 'ATK' in t ? t.ATK : t.DEF;
          const minStat = itype === 'weapon' ? 6 : 4;
          return allow && stat >= minStat && stat <= cap + 2;
        });
        if (elite.length && Math.random() < BALANCE.MAP_ELITE_ITEM_RATE) {
          return createItemFromTemplate(elite[Math.floor(Math.random() * elite.length)] as unknown as Record<string, unknown>);
        }
      }
      const chosen = valid.length ? valid[Math.floor(Math.random() * valid.length)] : list[0];
      return createItemFromTemplate(chosen as unknown as Record<string, unknown>);
    }

    const valid = ITEM_TEMPLATES.scrolls.filter((s) => {
      const spec = SPELL_BOOK[s.spellEnum];
      const lvOk = spec.learnLevel === null || spec.learnLevel <= playerLevel + 1;
      const jobOk = !spec.jobs || spec.jobs.includes(playerJob);
      return lvOk && jobOk;
    });
    const chosen = valid.length ? valid[Math.floor(Math.random() * valid.length)] : ITEM_TEMPLATES.scrolls[0];
    return createItemFromTemplate(chosen as unknown as Record<string, unknown>);
  },
};

export function getItemCategory(item: GameItem): keyof PlayerState['inventory'] | 'gold' {
  if (item.itemType === 'weapon') return 'weapons';
  if (item.itemType === 'armor') return 'armors';
  if (item.itemType === 'potion') return 'potions';
  if (item.itemType === 'scroll') return 'scrolls';
  return 'gold';
}

export function canAddItemToInventory(player: PlayerState, item: GameItem): boolean {
  const cat = getItemCategory(item);
  if (cat === 'gold') return true;
  if (item.itemType === 'potion') {
    const hasMatch = player.inventory.potions.some(
      (p) => p.name === item.name && p.effect === item.effect && p.healValue === item.healValue
    );
    if (hasMatch) return true;
  }
  if (item.itemType === 'scroll') {
    const hasMatch = player.inventory.scrolls.some((s) => s.spellEnum === item.spellEnum);
    if (hasMatch) return true;
  }
  return player.inventory[cat].length < GAME_CONSTANTS.INVENTORY_LIMITS[cat];
}
