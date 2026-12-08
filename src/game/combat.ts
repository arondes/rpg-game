import {
  BALANCE,
  COMMON_ENEMIES,
  ELEMENT_NAMES,
  ELEMENT_STATUS,
  ELITE_ENEMIES,
  ENEMY_ELEMENT,
  ENEMY_RESISTS,
  ENEMY_TRAITS,
  GAME_CONSTANTS,
  ITEM_TEMPLATES,
  JOB_NAMES,
  RARE_ENEMIES,
  RELIC_CATALOG,
  SET_BONUSES,
  SPELL_BOOK,
  SPELL_ROLE_TEXT,
  UNDEAD_ENEMIES,
  traitForName,
} from './data';
import type {
  ArmorItem,
  BattleAnimationCue,
  BattleContext,
  BiomeId,
  DifficultyId,
  ElementType,
  EliteRewardOption,
  EnemyIntent,
  EnemyState,
  GameItem,
  JobId,
  LogMessage,
  PlayerState,
  PotionItem,
  RelicId,
  ScrollItem,
  SpellId,
  StatusEffect,
  StatusKind,
  WeaponItem,
} from './types';

export function hasRelic(player: PlayerState, relicId: RelicId): boolean {
  return Boolean(player.relics?.includes(relicId));
}

let seqCounter = 1;
export function nextId(prefix = 'id'): string {
  seqCounter += 1;
  return `${prefix}_${seqCounter}_${Math.floor(Math.random() * 10000)}`;
}

export function randInt(min: number, max: number): number {
  const lo = Math.ceil(Math.min(min, max));
  const hi = Math.floor(Math.max(min, max));
  return lo + Math.floor(Math.random() * (hi - lo + 1));
}

export function createEmptyWeapon(): WeaponItem {
  return {
    itemId: 'EMPTY_WEAPON_ID',
    itemType: 'weapon',
    name: '空手',
    value: 0,
    ATK: 0,
    damageRange: [1, 2],
    jobRestriction: null,
    isEmpty: true,
  };
}

export function createEmptyArmor(): ArmorItem {
  return {
    itemId: 'EMPTY_ARMOR_ID',
    itemType: 'armor',
    name: '无护甲',
    value: 0,
    DEF: 0,
    jobRestriction: null,
    isEmpty: true,
  };
}

export function createItemFromTemplate(tpl: Record<string, any>): GameItem {
  const itemType = tpl.itemType ?? tpl.item_type;
  if (itemType === 'weapon') {
    return {
      itemId: nextId('w'),
      itemType: 'weapon',
      name: tpl.name,
      value: tpl.value ?? 0,
      shopValue: tpl.shopValue ?? tpl.shop_value,
      ATK: tpl.ATK ?? 0,
      damageRange: [...(tpl.damageRange ?? tpl.damage_range ?? [1, 2])] as [number, number],
      jobRestriction: tpl.jobRestriction ?? tpl.job_restriction ?? null,
      special: tpl.special ? { ...tpl.special } : undefined,
      setId: tpl.setId ?? tpl.set ?? null,
      element: tpl.element ?? null,
      upgradeLevel: tpl.upgradeLevel ?? 0,
    };
  }
  if (itemType === 'armor') {
    return {
      itemId: nextId('a'),
      itemType: 'armor',
      name: tpl.name,
      value: tpl.value ?? 0,
      shopValue: tpl.shopValue ?? tpl.shop_value,
      DEF: tpl.DEF ?? 0,
      jobRestriction: tpl.jobRestriction ?? tpl.job_restriction ?? null,
      special: tpl.special ? { ...tpl.special } : undefined,
      setId: tpl.setId ?? tpl.set ?? null,
      upgradeLevel: tpl.upgradeLevel ?? 0,
    };
  }
  if (itemType === 'potion') {
    return {
      itemId: nextId('p'),
      itemType: 'potion',
      name: tpl.name,
      value: tpl.value ?? 0,
      shopValue: tpl.shopValue ?? tpl.shop_value,
      effect: tpl.effect ?? 'HP',
      healValue: tpl.healValue ?? tpl.heal_value ?? 20,
      minLevel: tpl.minLevel ?? tpl.min_level ?? 1,
      quantity: tpl.quantity ?? 1,
    };
  }
  if (itemType === 'scroll') {
    return {
      itemId: nextId('s'),
      itemType: 'scroll',
      name: tpl.name,
      value: tpl.value ?? 0,
      shopValue: tpl.shopValue ?? tpl.shop_value,
      spellEnum: tpl.spellEnum ?? tpl.spell_enum,
      quantity: tpl.quantity ?? 1,
    };
  }
  return {
    itemId: nextId('g'),
    itemType: 'gold',
    name: `${tpl.amount ?? 0}金币`,
    value: tpl.amount ?? 0,
    amount: tpl.amount ?? 0,
  };
}

export function createStatusEffect(params: {
  name: string;
  kind: StatusKind;
  value?: number;
  duration?: number;
  stat?: string | null;
  valuePct?: number;
  element?: ElementType | null;
}): StatusEffect {
  return {
    name: params.name,
    kind: params.kind,
    value: params.value ?? 0,
    duration: params.duration ?? 1,
    stat: params.stat ?? null,
    valuePct: params.valuePct ?? 0,
    element: params.element ?? null,
    addedThisTurn: true,
  };
}

export function describeStatusEffect(e: StatusEffect): string {
  if (e.kind === 'dot') {
    const tag = e.element ? ELEMENT_NAMES[e.element] ?? '' : '';
    return `${e.name}${tag}(每回合${e.value}伤害,${e.duration}回合)`;
  }
  if (e.kind === 'stun') return `${e.name}(定身,${e.duration}回合)`;
  if (e.kind === 'chill') return `${e.name}(冻结,${e.duration}回合)`;
  if (e.kind === 'shock') return `${e.name}(感电,${e.duration}回合)`;
  if (e.kind === 'vulnerable') return `${e.name}(受伤+${Math.round(e.value * 100)}%,${e.duration}回合)`;
  if (e.kind === 'block') return `${e.name}(减伤${Math.round(BALANCE.BLOCK_REDUCTION * 100)}%,${e.duration}回合)`;
  const sign = e.kind === 'buff' ? '+' : '-';
  return `${e.name}(${e.stat}${sign}${Math.round(e.valuePct * 100)}%,${e.duration}回合)`;
}

export function addEffect(effects: StatusEffect[], effect: StatusEffect): void {
  for (const existing of effects) {
    if (existing.name === effect.name && existing.kind === effect.kind) {
      if (effect.kind === 'buff' || effect.kind === 'debuff') {
        existing.valuePct = Math.max(existing.valuePct, effect.valuePct);
      } else if (effect.kind === 'dot') {
        existing.value = Math.max(existing.value, effect.value);
      }
      existing.duration = Math.max(existing.duration, effect.duration);
      existing.addedThisTurn = true;
      return;
    }
  }
  effects.push({ ...effect });
}

export function hasKind(effects: StatusEffect[], kind: StatusKind): boolean {
  return effects.some((e) => e.kind === kind);
}

export function consumeEffect(effects: StatusEffect[], kind: StatusKind): number {
  let removed = 0;
  for (let i = effects.length - 1; i >= 0; i--) {
    if (effects[i].kind === kind) {
      removed += effects[i].value;
      effects.splice(i, 1);
    }
  }
  return Math.trunc(removed);
}

export function hasDotOfElement(effects: StatusEffect[], element: ElementType): boolean {
  return effects.some((e) => e.kind === 'dot' && (e.element ?? 'poison') === element);
}

export function consumeDotOfElement(effects: StatusEffect[], element: ElementType): number {
  let removed = 0;
  for (let i = effects.length - 1; i >= 0; i--) {
    if (effects[i].kind === 'dot' && (effects[i].element ?? 'poison') === element) {
      removed += effects[i].value;
      effects.splice(i, 1);
    }
  }
  return Math.trunc(removed);
}

export function remainingDotOfElement(effects: StatusEffect[], element: ElementType): number {
  return effects
    .filter((e) => e.kind === 'dot' && (e.element ?? 'poison') === element)
    .reduce((sum, e) => sum + Math.max(1, e.value) * Math.max(0, e.duration), 0);
}

export function remainingDot(effects: StatusEffect[]): number {
  return effects
    .filter((e) => e.kind === 'dot')
    .reduce((sum, e) => sum + Math.max(1, e.value) * Math.max(0, e.duration), 0);
}

export function isStunned(effects: StatusEffect[]): boolean {
  return hasKind(effects, 'stun');
}

export function consumeStun(effects: StatusEffect[]): boolean {
  const idx = effects.findIndex((e) => e.kind === 'stun');
  if (idx === -1) return false;
  effects[idx].duration -= 1;
  if (effects[idx].duration <= 0) {
    effects.splice(idx, 1);
  }
  return true;
}

export function statusMultiplier(effects: StatusEffect[], stat: string): number {
  let total = 1.0;
  for (const e of effects) {
    if (e.stat === stat && (e.kind === 'buff' || e.kind === 'debuff')) {
      total += e.kind === 'buff' ? e.valuePct : -e.valuePct;
    }
  }
  return Math.max(0.1, total);
}

export function processEffects(target: { HP: number; effects: StatusEffect[] }): {
  dotDamage: number;
  expired: string[];
} {
  let dotDamage = 0;
  const expired: string[] = [];
  const alive: StatusEffect[] = [];

  for (const e of target.effects) {
    if (e.kind === 'stun') {
      alive.push(e);
      continue;
    }
    if (e.addedThisTurn) {
      e.addedThisTurn = false;
      alive.push(e);
      continue;
    }
    if (e.kind === 'dot') {
      dotDamage += Math.max(1, e.value);
    }
    e.duration -= 1;
    if (e.duration > 0) {
      alive.push(e);
    } else {
      expired.push(e.name);
    }
  }

  target.effects = alive;
  if (dotDamage > 0) {
    target.HP = Math.max(0, target.HP - dotDamage);
  }
  return { dotDamage, expired };
}

export function calculateDefenseDamage(attack: number, defense: number): number {
  const reduction =
    defense <= 0
      ? 0
      : (defense / (defense + GAME_CONSTANTS.DEFENSE_SCALING_FACTOR)) * GAME_CONSTANTS.MAX_DAMAGE_REDUCTION;
  return Math.max(1, Math.trunc(attack * (1 - reduction)));
}

export function setPieces(player: PlayerState): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const eq of [player.weapon, player.armor]) {
    if (eq && eq.setId) {
      counts[eq.setId] = (counts[eq.setId] ?? 0) + 1;
    }
  }
  return counts;
}

export function activeSets(player: PlayerState): Array<{ id: string; name: string; desc: string; special: Record<string, number> }> {
  const pieces = setPieces(player);
  const out: Array<{ id: string; name: string; desc: string; special: Record<string, number> }> = [];
  for (const [sid, n] of Object.entries(pieces)) {
    if (n >= 2 && SET_BONUSES[sid]) {
      out.push({ id: sid, ...SET_BONUSES[sid] });
    }
  }
  return out;
}

export function hasActiveSet(player: PlayerState, setId: string): boolean {
  return (setPieces(player)[setId] ?? 0) >= 2 && Boolean(SET_BONUSES[setId]);
}

export function getTalentSpecial(player: PlayerState, key: string): number {
  const battle = player.talents.battle ?? 0;
  const focus = player.talents.focus ?? 0;
  if (key === 'crit') return battle * 0.02 + (battle >= 6 ? 0.1 : 0);
  if (key === 'crit_damage') return battle >= 3 ? 0.25 : 0;
  if (key === 'spell_dmg') return focus * 0.08 + (focus >= 6 ? 0.12 : 0);
  if (key === 'mp_discount') return focus * 0.02;
  return 0;
}

export function getPlayerSpecial(player: PlayerState, key: string): number {
  let total = 0;
  for (const eq of [player.weapon, player.armor]) {
    if (eq?.special?.[key]) total += eq.special[key];
  }
  for (const active of activeSets(player)) {
    if (active.special[key]) total += active.special[key];
  }
  total += getTalentSpecial(player, key);
  return total;
}

export function calculatePlayerStats(player: PlayerState): [number, number] {
  const atk = Math.trunc((player.ATK + player.weapon.ATK) * statusMultiplier(player.effects, 'ATK'));
  const def = Math.trunc((player.DEF + player.armor.DEF) * statusMultiplier(player.effects, 'DEF'));
  return [Math.max(1, atk), Math.max(0, def)];
}

export function isEnemyAfflicted(enemy: EnemyState): boolean {
  return (
    enemy.vulnerableTurns > 0 ||
    enemy.effects.some(
      (e) =>
        e.kind === 'debuff' ||
        e.kind === 'dot' ||
        e.kind === 'chill' ||
        e.kind === 'shock' ||
        e.kind === 'stun' ||
        e.kind === 'vulnerable'
    )
  );
}

export function getDodgeRate(player: PlayerState): number {
  return Math.min(0.6, getPlayerSpecial(player, 'dodge') + (player.talents.survival ?? 0) * 0.02);
}

export function getCritRate(player: PlayerState, target?: EnemyState): number {
  let rate = Math.min(0.75, getPlayerSpecial(player, 'crit'));
  if (target && (player.talents.tactics ?? 0) >= 6 && (target.vulnerableTurns > 0 || isStunned(target.effects))) {
    rate += 0.35;
  }
  return Math.min(0.95, rate);
}

export function getCritMultiplier(player: PlayerState): number {
  return BALANCE.CRIT_MULTIPLIER + getPlayerSpecial(player, 'crit_damage');
}

export function getTotalAtk(player: PlayerState): number {
  let [atk] = calculatePlayerStats(player);
  atk += player.talents.battle ?? 0;
  if (player.job === 'warrior' && !player.weapon.isEmpty) {
    const bonus = BALANCE.WARRIOR_WEAPON_ATK_BONUS + (player.talents.focus ?? 0) * 0.04;
    atk = Math.trunc(atk * bonus);
  } else if (player.job === 'warrior') {
    atk += (player.talents.focus ?? 0) * 2;
  }
  if ((player.talents.focus ?? 0) >= 6) {
    atk = Math.trunc(atk * 1.12);
  }
  return atk;
}

export function getTotalAtkWithContract(player: PlayerState): number {
  let atk = getTotalAtk(player);
  if (player.contract?.atkMult) {
    atk = Math.trunc(atk * (1 + player.contract.atkMult));
  }
  return Math.max(1, atk);
}

export function getPhysicalDamageRange(player: PlayerState): [number, number] {
  const totalAtk = getTotalAtkWithContract(player);
  const baseMin = Math.max(1, totalAtk - 2);
  const baseMax = totalAtk + 2;
  if (player.weapon.isEmpty) return [baseMin, baseMax];
  const [wMin, wMax] = player.weapon.damageRange;
  if (wMax <= wMin) return [baseMin, baseMax];
  const spread = Math.trunc((wMax - wMin) / 2);
  return [Math.max(1, baseMin - spread), baseMax + spread];
}

export function spellPowerMultiplier(player: PlayerState, element?: ElementType | null): number {
  let mult = 1.0 + getPlayerSpecial(player, 'spell_dmg');
  if (element) {
    mult += getPlayerSpecial(player, `spell_${element}`);
    if (element !== 'physical') {
      mult += (player.talents.alchemy ?? 0) * 0.04;
    }
  }
  if (player.contract?.spellMult) {
    mult += player.contract.spellMult;
  }
  return mult;
}

export function getMpCostRatio(player: PlayerState): number {
  return Math.max(0.5, 1.0 - getPlayerSpecial(player, 'mp_discount'));
}

export function getSpellMpCost(spellId: SpellId, player: PlayerState, biome?: BiomeId): number {
  const spell = SPELL_BOOK[spellId];
  const base = spell.mpCost;
  const minMp = spell.minMp ?? Math.max(1, Math.trunc(base * BALANCE.MAGE_MP_MIN_RATIO));
  let ratio = 1.0;
  if (player.job === 'mage') ratio *= BALANCE.MAGE_MP_DISCOUNT;
  ratio *= getMpCostRatio(player);
  let cost = Math.max(minMp, Math.round(base * ratio));
  if (biome === 'ruins') {
    cost = Math.max(1, cost - 1);
  }
  return cost;
}

export function getSpellCooldownLeft(player: PlayerState, spellId: SpellId, roundNo: number): number {
  const ready = player.spellReadyRound[spellId] ?? 0;
  return Math.max(0, ready - roundNo);
}

export function markSpellCast(player: PlayerState, spellId: SpellId, roundNo: number): void {
  const cd = SPELL_BOOK[spellId]?.cooldown ?? 0;
  player.spellReadyRound[spellId] = cd > 0 ? roundNo + cd + 1 : 0;
}

export function getSpellsForLevel(job: JobId, level: number): SpellId[] {
  const result: SpellId[] = [];
  for (const spec of Object.values(SPELL_BOOK)) {
    if (spec.learnLevel === null) continue;
    if (spec.jobs !== null && !spec.jobs.includes(job)) continue;
    if (spec.learnLevel <= level) result.push(spec.id);
  }
  return result;
}

export function getSpellRole(spellId: SpellId): string {
  return SPELL_ROLE_TEXT[spellId] ?? '法术技能';
}

export function getSpellDetailLines(spellId: SpellId, player: PlayerState): string[] {
  const spec = SPELL_BOOK[spellId];
  const lines: string[] = [];
  for (const eff of spec.effects) {
    const tgt = eff.target === 'enemy' ? '目标' : eff.target === 'all_enemies' ? '全体敌人' : '自己';
    if (eff.type === 'DAMAGE') {
      const dmg = Math.trunc(
        getTotalAtkWithContract(player) * (eff.multiplier ?? 0) * spellPowerMultiplier(player, eff.element)
      );
      const elem = ELEMENT_NAMES[eff.element ?? 'physical'];
      lines.push(`${elem}伤害 → ${tgt}: ~${dmg} (ATK×${eff.multiplier})`);
    } else if (eff.type === 'HEAL') {
      if (eff.basedOnDamageDealt !== undefined) {
        lines.push(`吸血 → ${tgt}: 造成伤害的 ${Math.round(eff.basedOnDamageDealt * 100)}%`);
      } else {
        const pct = Math.round((eff.multiplier ?? 0) * 100);
        const amt = Math.trunc(player.HP_MAX * (eff.multiplier ?? 0));
        lines.push(`治疗 → ${tgt}: ~${amt} HP (${pct}%最大HP)`);
      }
    } else if (eff.type === 'RESTORE_MP') {
      const pct = Math.round((eff.multiplier ?? 0) * 100);
      const amt = Math.trunc(player.MP_MAX * (eff.multiplier ?? 0));
      lines.push(`回蓝 → ${tgt}: ~${amt} MP (${pct}%最大MP)`);
    } else if (eff.type === 'BUFF') {
      lines.push(`增益 → ${tgt}: ${eff.stat}+${Math.round((eff.valuePct ?? 0) * 100)}% (${eff.duration ?? 3}回合)`);
    } else if (eff.type === 'DEBUFF') {
      lines.push(`减益 → ${tgt}: ${eff.stat}-${Math.round((eff.valuePct ?? 0) * 100)}% (${eff.duration ?? 3}回合)`);
    } else if (eff.type === 'DOT') {
      lines.push(`持续伤害 → ${tgt}: 每回合 ${eff.value ?? 5} (${eff.duration ?? 3}回合)`);
    } else if (eff.type === 'STUN') {
      lines.push(`定身 → ${tgt}: 跳过 ${eff.duration ?? 1} 回合`);
    } else if (eff.type === 'STAGGER') {
      lines.push(`破绽 → ${tgt}: +${eff.value ?? 1} 槽`);
    }
  }
  if (spec.hpCost) {
    const raw = spec.hpCost < 1 ? Math.trunc(spec.hpCost * player.HP_MAX) : Math.trunc(spec.hpCost);
    const pct = spec.hpCost < 1 ? ` (${Math.round(spec.hpCost * 100)}%最大HP)` : '';
    lines.push(`生命代价 → ~${raw} HP${pct}`);
  }
  return lines;
}

export function getScrollLearnStatus(
  spellId: SpellId,
  player: PlayerState
): { text: string; tone: 'dim' | 'bad' | 'good' | 'warn' } {
  if (player.spells.includes(spellId)) {
    return { text: '已学会，不用再买', tone: 'dim' };
  }
  const jobs = SPELL_BOOK[spellId].jobs;
  if (!jobs) {
    return { text: '全职业可学（只能靠卷轴获得）', tone: 'warn' };
  }
  if (!jobs.includes(player.job)) {
    const allowed = jobs.map((j) => JOB_NAMES[j]).join('/');
    return { text: `仅限 ${allowed} 学习`, tone: 'bad' };
  }
  const learnLv = SPELL_BOOK[spellId].learnLevel;
  if (learnLv !== null && learnLv <= player.level) {
    return { text: '你已达到学习等级，买下即可掌握', tone: 'good' };
  }
  if (learnLv !== null) {
    return { text: `Lv${learnLv} 升级时自动学会 —— 现在买可提前掌握`, tone: 'warn' };
  }
  return { text: '只能靠卷轴获得', tone: 'warn' };
}

export function modifyPlayerDamageTaken(player: PlayerState, actual: number): number {
  let val = actual;
  const specDmgTaken = getPlayerSpecial(player, 'damage_taken');
  if (player.contract?.damageTaken || specDmgTaken) {
    val = Math.trunc(val * Math.max(0.25, 1 + (player.contract?.damageTaken ?? 0) + specDmgTaken));
  }
  const vuln = player.effects
    .filter((e) => e.kind === 'vulnerable')
    .reduce((sum, e) => sum + e.value, 0);
  if (vuln > 0) {
    val = Math.trunc(val * (1 + vuln));
  }
  if (hasKind(player.effects, 'block')) {
    val = Math.trunc(val * (1 - BALANCE.BLOCK_REDUCTION));
  }
  return Math.max(0, val);
}

export function takePlayerDamage(player: PlayerState, amount: number, ignoreDefense = false): number {
  let actual: number;
  if (ignoreDefense) {
    actual = Math.max(0, modifyPlayerDamageTaken(player, Math.max(1, amount)));
  } else {
    const [, def] = calculatePlayerStats(player);
    actual = calculateDefenseDamage(Math.max(1, amount), def);
    actual = Math.max(0, modifyPlayerDamageTaken(player, actual));
  }
  player.HP = Math.max(0, player.HP - actual);
  return actual;
}

export function healCombatant(target: { HP: number; HP_MAX: number }, amount: number): number {
  const old = Math.min(Math.max(target.HP, 0), target.HP_MAX);
  target.HP = Math.min(target.HP_MAX, old + Math.max(0, amount));
  return target.HP - old;
}

export function restorePlayerMp(player: PlayerState, amount: number): number {
  const old = Math.min(Math.max(player.MP, 0), player.MP_MAX);
  player.MP = Math.min(player.MP_MAX, old + Math.max(0, amount));
  return player.MP - old;
}

export function getEnemyElementResist(enemy: EnemyState, element: ElementType): number {
  return ENEMY_RESISTS[enemy.name]?.[element] ?? 1.0;
}

export function calculateEnemyEffectiveAtk(enemy: EnemyState): number {
  const trait = ENEMY_TRAITS[enemy.traitKey] ?? {};
  let atk = enemy.ATK;
  if (trait.berserk && enemy.HP <= enemy.HP_MAX * (trait.berserkRatio ?? 0.4)) {
    atk = Math.trunc(atk * (1 + (trait.atkBonus ?? 0.25)));
  }
  atk = Math.trunc(atk * statusMultiplier(enemy.effects, 'ATK'));
  return Math.max(1, atk);
}

export function getEnemyDynamicDamageRange(enemy: EnemyState): [number, number] {
  const statusAtk = Math.max(1, Math.trunc(enemy.ATK * statusMultiplier(enemy.effects, 'ATK')));
  const lowOff = Math.max(0, enemy.ATK - enemy.damageRange[0]);
  const highOff = Math.max(0, enemy.damageRange[1] - enemy.ATK);
  return [Math.max(1, statusAtk - lowOff), statusAtk + highOff];
}

export function calculateEnemyStats(enemy: EnemyState): [number, number] {
  const atk = Math.max(1, Math.trunc(enemy.ATK * statusMultiplier(enemy.effects, 'ATK')));
  const def = Math.max(0, Math.trunc(enemy.DEF * statusMultiplier(enemy.effects, 'DEF')));
  return [atk, def];
}

export function modifyEnemyDamageTaken(enemy: EnemyState, actual: number): number {
  let val = actual;
  if (enemy.vulnerableTurns > 0) {
    val = Math.trunc(val * (1 + BALANCE.STAGGER_BONUS_DAMAGE));
  }
  const trait = ENEMY_TRAITS[enemy.traitKey] ?? {};
  if (trait.dmgReduction) {
    val = Math.trunc(val * (1 - trait.dmgReduction));
  }
  return Math.max(0, val);
}

export function takeEnemyDamage(enemy: EnemyState, amount: number, ignoreDefense = false): number {
  let actual: number;
  if (ignoreDefense) {
    actual = Math.max(0, modifyEnemyDamageTaken(enemy, Math.max(1, amount)));
  } else {
    const [, def] = calculateEnemyStats(enemy);
    actual = calculateDefenseDamage(Math.max(1, amount), def);
    actual = Math.max(0, modifyEnemyDamageTaken(enemy, actual));
  }
  enemy.HP = Math.max(0, enemy.HP - actual);
  return actual;
}

export function addEnemyStagger(enemy: EnemyState, value = 1): boolean {
  if (enemy.vulnerableTurns > 0) return false;
  enemy.stagger += value;
  if (enemy.stagger >= BALANCE.STAGGER_THRESHOLD) {
    enemy.stagger = 0;
    enemy.vulnerableTurns = BALANCE.STAGGER_VULNERABLE_TURNS;
    addEffect(enemy.effects, createStatusEffect({ name: '破绽', kind: 'stun', duration: 1 }));
    return true;
  }
  return false;
}

export function hasElementReaction(
  target: { effects: StatusEffect[]; isUndead?: boolean },
  element: ElementType,
  forPlayer = false
): boolean {
  if (element === 'fire') {
    if (hasKind(target.effects, 'chill')) return true;
    if (forPlayer) return false;
    return hasDotOfElement(target.effects, 'poison') || hasDotOfElement(target.effects, 'fire');
  }
  if (element === 'lightning') {
    return !forPlayer && hasKind(target.effects, 'chill');
  }
  if (element === 'ice') {
    return !forPlayer && hasKind(target.effects, 'shock');
  }
  if (element === 'holy') {
    return Boolean(target.isUndead);
  }
  return false;
}

export function getBiomeElementMultiplier(biome: BiomeId | undefined, element: ElementType): number {
  if (!biome) return 1.0;
  if (biome === 'swamp' && element === 'poison') return 1.2;
  if (biome === 'frost') {
    if (element === 'ice') return 1.2;
    if (element === 'fire') return 0.9;
  }
  if (biome === 'ashland') {
    if (element === 'fire') return 1.2;
    if (element === 'ice') return 0.85;
  }
  return 1.0;
}

export function resolveElementReaction(
  target: EnemyState,
  element: ElementType,
  baseDamage: number,
  biome?: BiomeId
): { damage: number; note: string; reactionName: string | null } {
  const notes: string[] = [];
  let damage = baseDamage;
  let reactionName: string | null = null;

  const resist = getEnemyElementResist(target, element);
  if (resist !== 1.0) {
    damage = Math.max(1, Math.trunc(damage * resist));
    const label = ELEMENT_NAMES[element] ?? element;
    if (resist < 1) {
      notes.push(`抗性：${label}伤害 -${Math.round((1 - resist) * 100)}%`);
    } else {
      notes.push(`弱点：${label}伤害 +${Math.round((resist - 1) * 100)}%`);
    }
  }

  const biomeMult = getBiomeElementMultiplier(biome, element);
  if (biomeMult !== 1.0) {
    damage = Math.max(1, Math.trunc(damage * biomeMult));
    const label = ELEMENT_NAMES[element] ?? element;
    const pct = Math.round((biomeMult - 1) * 100);
    notes.push(`地形：${label}伤害 ${pct >= 0 ? '+' : ''}${pct}%`);
  }

  if (element === 'fire' && hasKind(target.effects, 'chill')) {
    damage = Math.trunc(damage * (1 + BALANCE.MELT_BONUS));
    consumeEffect(target.effects, 'chill');
    reactionName = '融化';
    notes.push(`融化！火遇上冻结，伤害 +${Math.round(BALANCE.MELT_BONUS * 100)}%`);
  } else if (element === 'fire' && hasDotOfElement(target.effects, 'poison')) {
    const extra = Math.trunc(remainingDotOfElement(target.effects, 'poison') * BALANCE.IGNITE_MULTIPLIER);
    consumeDotOfElement(target.effects, 'poison');
    damage += extra;
    reactionName = '引爆';
    notes.push(`引爆！毒素被点燃，额外 ${extra} 点伤害`);
  } else if (element === 'fire' && hasDotOfElement(target.effects, 'fire')) {
    const extra = Math.trunc(remainingDotOfElement(target.effects, 'fire') * BALANCE.BURN_DETONATE_MULTIPLIER);
    consumeDotOfElement(target.effects, 'fire');
    damage += extra;
    reactionName = '爆燃';
    notes.push(`爆燃！灼烧余烬轰爆，额外 ${extra} 点伤害`);
  } else if (element === 'lightning' && hasKind(target.effects, 'chill')) {
    damage = Math.trunc(damage * (1 + BALANCE.SUPERCONDUCT_BONUS));
    consumeEffect(target.effects, 'chill');
    addEffect(target.effects, createStatusEffect({ name: '感电', kind: 'stun', duration: 1 }));
    reactionName = '感电';
    notes.push(`感电！雷击冻结目标，伤害 +${Math.round(BALANCE.SUPERCONDUCT_BONUS * 100)}% 且眩晕`);
  } else if (element === 'ice' && hasKind(target.effects, 'shock')) {
    damage = Math.trunc(damage * (1 + BALANCE.SUPERCONDUCT_BONUS));
    consumeEffect(target.effects, 'shock');
    addEffect(target.effects, createStatusEffect({ name: '冻结', kind: 'stun', duration: 1 }));
    reactionName = '冻结';
    notes.push('冻结！冰封感电目标，伤害提升且眩晕');
  } else if (element === 'holy' && target.isUndead) {
    damage = Math.trunc(damage * (1 + BALANCE.HOLY_UNDEAD_BONUS));
    reactionName = '净化';
    notes.push(`净化！圣光克制亡灵，伤害 +${Math.round(BALANCE.HOLY_UNDEAD_BONUS * 100)}%`);
  } else {
    if (element === 'ice' && !hasKind(target.effects, 'chill')) {
      addEffect(target.effects, createStatusEffect({ name: '冻结', kind: 'chill', duration: 2, element: 'ice' }));
      notes.push('目标被冻住（火攻可触发融化）');
    } else if (element === 'lightning' && !hasKind(target.effects, 'shock')) {
      addEffect(target.effects, createStatusEffect({ name: '感电', kind: 'shock', duration: 2, element: 'lightning' }));
      notes.push('目标感电（冰攻可触发冻结）');
    }
  }

  if (reactionName && biome === 'ruins') {
    damage = Math.max(1, Math.trunc(damage * 1.15));
    notes.push('遗迹共鸣：反应伤害 +15%');
  }

  return { damage, note: notes.join('；'), reactionName };
}

export function createEnemy(
  name: string,
  level: number,
  enemyType: 'common' | 'rare' | 'elite' = 'common',
  difficulty: DifficultyId = 'normal',
  rng: () => number = Math.random
): EnemyState {
  const lv = Math.max(1, level);
  const preset = BALANCE.DIFFICULTY_PRESETS[difficulty] ?? BALANCE.DIFFICULTY_PRESETS.normal;
  const lv2 = lv * lv;

  const rInt = (a: number, b: number) => a + Math.floor(rng() * (b - a + 1));

  let hp = Math.trunc(BALANCE.ENEMY_HP_BASE * lv + BALANCE.ENEMY_HP_QUAD * lv2 + rInt(0, BALANCE.ENEMY_HP_VARIANCE));
  let atk = Math.trunc(
    BALANCE.ENEMY_ATK_BASE * lv +
      BALANCE.ENEMY_ATK_QUAD * lv2 +
      rInt(BALANCE.ENEMY_ATK_VARIANCE[0], BALANCE.ENEMY_ATK_VARIANCE[1])
  );
  let def = BALANCE.ENEMY_DEF_BASE * lv + rInt(BALANCE.ENEMY_DEF_VARIANCE[0], BALANCE.ENEMY_DEF_VARIANCE[1]);

  hp = Math.trunc(hp * preset.hp);
  atk = Math.trunc(atk * preset.atk);

  let expValue = Math.trunc(BALANCE.ENEMY_EXP_MULTIPLIER * lv * preset.exp);
  let goldDrop = Math.trunc(rInt(BALANCE.ENEMY_GOLD_RANGE[0], BALANCE.ENEMY_GOLD_RANGE[1]) * lv * preset.gold);

  if (enemyType === 'elite') {
    hp = Math.trunc(hp * BALANCE.ELITE_HP_MULTIPLIER);
    atk = Math.trunc(atk * BALANCE.ELITE_ATK_MULTIPLIER);
    def = Math.trunc(def * BALANCE.ELITE_DEF_MULTIPLIER);
    expValue = Math.trunc(expValue * BALANCE.ELITE_EXP_MULTIPLIER);
    goldDrop = Math.trunc(goldDrop * BALANCE.ELITE_GOLD_MULTIPLIER);
  } else if (enemyType === 'rare') {
    hp = Math.trunc(hp * BALANCE.RARE_HP_MULTIPLIER);
    atk = Math.trunc(atk * BALANCE.RARE_ATK_MULTIPLIER);
    def = Math.trunc(def * BALANCE.RARE_DEF_MULTIPLIER);
    expValue = Math.trunc(expValue * BALANCE.RARE_EXP_MULTIPLIER);
    goldDrop = Math.trunc(goldDrop * BALANCE.RARE_GOLD_MULTIPLIER);
  }

  hp = Math.max(1, hp);
  atk = Math.max(1, atk);
  def = Math.max(0, def);

  return {
    id: nextId('enemy'),
    name,
    level: lv,
    enemyType,
    HP: hp,
    HP_MAX: hp,
    ATK: atk,
    DEF: def,
    damageRange: [Math.max(1, atk - 2), atk + 2],
    expValue,
    goldDrop,
    loot: [],
    traitKey: traitForName(name),
    isUndead: UNDEAD_ENEMIES.has(name),
    element: ENEMY_ELEMENT[name] ?? null,
    effects: [],
    stagger: 0,
    vulnerableTurns: 0,
    phaseTwo: false,
    intent: null,
    charged: false,
    healGuardHp: null,
    diff: { hp: preset.hp, atk: preset.atk, gold: preset.gold, exp: preset.exp },
  };
}

export function createRandomEnemy(
  level: number,
  isElite: boolean,
  isRare: boolean,
  difficulty: DifficultyId
): EnemyState {
  const pool = isElite ? ELITE_ENEMIES : isRare ? RARE_ENEMIES : COMMON_ENEMIES;
  const type = isElite ? 'elite' : isRare ? 'rare' : 'common';
  const name = pool[Math.floor(Math.random() * pool.length)];
  return createEnemy(name, level, type, difficulty);
}

export function createCoreBoss(
  playerLevel: number,
  difficulty: DifficultyId,
  rng: () => number = Math.random
): EnemyState {
  const lv = Math.max(BALANCE.BOSS_MIN_LEVEL, playerLevel + 2);
  const boss = createEnemy(BALANCE.BOSS_NAME, lv, 'common', difficulty, rng);
  boss.enemyType = 'elite';
  boss.isBoss = true;
  boss.HP_MAX = Math.max(1, Math.trunc(boss.HP_MAX * BALANCE.BOSS_HP_MULTIPLIER));
  boss.HP = boss.HP_MAX;
  boss.ATK = Math.max(1, Math.trunc(boss.ATK * BALANCE.BOSS_ATK_MULTIPLIER));
  boss.DEF = Math.max(0, Math.trunc(boss.DEF * BALANCE.BOSS_DEF_MULTIPLIER));
  boss.damageRange = [Math.max(1, boss.ATK - 3), boss.ATK + 4];
  boss.expValue = Math.trunc(boss.expValue * BALANCE.BOSS_EXP_MULTIPLIER);
  boss.goldDrop = Math.trunc(boss.goldDrop * BALANCE.BOSS_GOLD_MULTIPLIER);
  return boss;
}

export function setupEscortsForElite(elite: EnemyState, difficulty: DifficultyId): EnemyState[] {
  const escorts: EnemyState[] = [];
  for (let i = 0; i < BALANCE.ELITE_ESCORT_COUNT; i++) {
    const mate = createRandomEnemy(Math.max(1, elite.level - 1), false, false, difficulty);
    mate.HP_MAX = Math.max(1, Math.trunc(mate.HP_MAX * BALANCE.ESCORT_HP_RATIO));
    mate.HP = mate.HP_MAX;
    mate.ATK = Math.max(1, Math.trunc(mate.ATK * BALANCE.ESCORT_ATK_RATIO));
    mate.damageRange = [Math.max(1, mate.ATK - 2), mate.ATK + 2];
    mate.expValue = Math.trunc(mate.expValue * BALANCE.ESCORT_REWARD_RATIO);
    mate.goldDrop = Math.trunc(mate.goldDrop * BALANCE.ESCORT_REWARD_RATIO);
    mate.isEscort = true;
    mate.loot = [];
    escorts.push(mate);
  }
  return escorts;
}

export function planEnemyIntent(enemy: EnemyState, roundNo: number, logs?: LogMessage[]): EnemyIntent {
  if (
    enemy.enemyType === 'elite' &&
    !enemy.phaseTwo &&
    enemy.HP > 0 &&
    enemy.HP <= enemy.HP_MAX * BALANCE.ELITE_PHASE_TWO_HP
  ) {
    enemy.phaseTwo = true;
    enemy.ATK = Math.trunc(enemy.ATK * BALANCE.ELITE_PHASE_TWO_ATK);
    enemy.damageRange = [Math.max(1, enemy.ATK - 2), enemy.ATK + 2];
    logs?.push({
      id: nextId('log'),
      text: `⚠ ${enemy.name} 撕开伤口，进入第二阶段：攻击提升！`,
      tone: 'bad',
    });
  }

  if (isStunned(enemy.effects)) {
    const intent: EnemyIntent = { kind: 'stunned', text: '无法行动（眩晕中）' };
    enemy.intent = intent;
    return intent;
  }

  enemy.healGuardHp = null;
  const trait = ENEMY_TRAITS[enemy.traitKey] ?? {};
  const [lo, hi] = getEnemyDynamicDamageRange(enemy);
  let intent: EnemyIntent;

  if (enemy.charged) {
    enemy.charged = false;
    intent = { kind: 'heavy', text: `蓄力完成的重击（预计 ${lo * 2}-${hi * 2} 伤害）` };
  } else if (trait.charger && roundNo % BALANCE.CHARGE_CYCLE === 0) {
    enemy.charged = true;
    intent = { kind: 'charge', text: '蓄力（下回合重击，可趁机加盾/抢输出）' };
  } else if (trait.caster && roundNo % BALANCE.CASTER_CYCLE === 0) {
    const estimate = Math.trunc(calculateEnemyEffectiveAtk(enemy) * BALANCE.CASTER_MULTIPLIER);
    intent = { kind: 'cast', text: `施放法术（约 ${estimate} 伤害，无视护甲；格挡仍有效）` };
  } else if (trait.healer && enemy.HP < enemy.HP_MAX * BALANCE.HEALER_THRESHOLD) {
    const heal = Math.max(1, Math.trunc(enemy.HP_MAX * BALANCE.HEALER_RATIO));
    enemy.healGuardHp = enemy.HP;
    intent = { kind: 'heal', text: `自愈（回复约 ${heal} HP，本轮打掉它的血就能打断）` };
  } else if (trait.berserk && enemy.HP <= enemy.HP_MAX * (trait.berserkRatio ?? 0.4)) {
    const bonus = 1 + (trait.atkBonus ?? 0.25);
    intent = {
      kind: 'attack',
      text: `狂暴撕咬（预计 ${Math.trunc(lo * bonus)}-${Math.trunc(hi * bonus)} 伤害）`,
    };
  } else if (enemy.phaseTwo && roundNo % 2 === 0) {
    intent = { kind: 'heavy', text: `重击（预计 ${lo * 2}-${hi * 2} 伤害）` };
  } else {
    intent = { kind: 'attack', text: `普通攻击（预计 ${lo}-${hi} 伤害）` };
  }

  enemy.intent = intent;
  return intent;
}

export function applyElementToPlayer(
  player: PlayerState,
  element: ElementType,
  logs: LogMessage[],
  cues: BattleAnimationCue[]
): void {
  const spec = ELEMENT_STATUS[element];
  if (!spec) return;
  const [name, kind, value, duration] = spec;

  if (hasElementReaction(player, element, true)) {
    logs.push({ id: nextId('log'), text: '  融化！你身上的冻结被火焰引爆，接下来更疼', tone: 'warn' });
    cues.push({
      id: nextId('cue'),
      actor: 'enemy',
      actorIndex: 0,
      target: 'player',
      targetIndex: 0,
      kind: 'reaction',
      element,
      label: '融化！',
    });
    consumeEffect(player.effects, 'chill');
    if (!hasKind(player.effects, 'vulnerable')) {
      addEffect(
        player.effects,
        createStatusEffect({ name: '元素失衡', kind: 'vulnerable', value: 0.3, duration: 2, element })
      );
      logs.push({ id: nextId('log'), text: '  元素失衡：接下来 2 回合受到的伤害 +30%', tone: 'bad' });
    }
    return;
  }

  if (hasKind(player.effects, kind)) return;
  addEffect(player.effects, createStatusEffect({ name, kind, value, duration, element }));
  logs.push({
    id: nextId('log'),
    text: `  你被${ELEMENT_NAMES[element] ?? element}侵蚀：${name}（${duration} 回合）`,
    tone: 'bad',
  });
}

export function aliveFoes(battle: BattleContext): EnemyState[] {
  const foes: EnemyState[] = [];
  if (battle.mainEnemy.HP > 0) foes.push(battle.mainEnemy);
  for (const mate of battle.escorts) {
    if (mate.HP > 0) foes.push(mate);
  }
  return foes;
}

export function allFoesList(battle: BattleContext): EnemyState[] {
  return [battle.mainEnemy, ...battle.escorts];
}

export function battleTargetIndexToAllIndex(battle: BattleContext, foe: EnemyState): number {
  const all = allFoesList(battle);
  const idx = all.indexOf(foe);
  return idx >= 0 ? idx : 0;
}

export function planAllEnemyIntents(battle: BattleContext): LogMessage[] {
  const logs: LogMessage[] = [];
  const foes = aliveFoes(battle);
  for (const foe of foes) {
    planEnemyIntent(foe, battle.roundNo, logs);
  }
  return logs;
}

export interface CombatTurnOutput {
  consumedTurn: boolean;
  fled?: boolean;
  logs: LogMessage[];
  cues: BattleAnimationCue[];
}

function applyBloodChaliceOnKill(
  player: PlayerState,
  battle: BattleContext,
  logs: LogMessage[],
  cues: BattleAnimationCue[]
): void {
  if (!hasRelic(player, 'blood_chalice') || player.HP <= 0) return;
  const healed = healCombatant(player, Math.max(1, Math.trunc(player.HP_MAX * 0.12)));
  if (healed > 0) {
    battle.healingDone = (battle.healingDone ?? 0) + healed;
    logs.push({ id: nextId('log'), text: `  ✦ 猩红圣杯：击杀目标恢复 ${healed} HP！`, tone: 'good' });
    cues.push({
      id: nextId('cue'),
      actor: 'player',
      actorIndex: 0,
      target: 'player',
      targetIndex: 0,
      kind: 'heal',
      value: healed,
    });
  }
}

export function executePlayerAttack(player: PlayerState, battle: BattleContext): CombatTurnOutput {
  const logs: LogMessage[] = [];
  const cues: BattleAnimationCue[] = [];
  const foes = aliveFoes(battle);
  if (!foes.length) return { consumedTurn: false, logs, cues };
  const idx = Math.min(battle.targetIndex, foes.length - 1);
  const enemy = foes[idx];
  const allIdx = battleTargetIndexToAllIndex(battle, enemy);
  const hpBeforeEnemy = enemy.HP;

  const trait = ENEMY_TRAITS[enemy.traitKey] ?? {};
  const dodge = trait.dodge ?? 0;
  if (dodge > 0 && Math.random() < dodge) {
    logs.push({ id: nextId('log'), text: `${enemy.name} 身形一晃，躲开了你的攻击！`, tone: 'dim' });
    cues.push({
      id: nextId('cue'),
      actor: 'player',
      actorIndex: 0,
      target: 'enemy',
      targetIndex: allIdx,
      kind: 'miss',
      label: '闪避',
    });
    return { consumedTurn: true, logs, cues };
  }

  const [dmin, dmax] = getPhysicalDamageRange(player);
  let dmg = randInt(dmin, dmax);
  if ((player.talents.tactics ?? 0) > 0 && isEnemyAfflicted(enemy)) {
    dmg = Math.trunc(dmg * (1 + (player.talents.tactics ?? 0) * 0.04));
  }
  if (hasRelic(player, 'breaker_badge') && (enemy.vulnerableTurns > 0 || isStunned(enemy.effects))) {
    dmg = Math.trunc(dmg * 1.25);
  }

  battle.comboCount = (battle.comboCount ?? 0) + 1;
  battle.maxCombo = Math.max(battle.maxCombo ?? 0, battle.comboCount);
  const combo = battle.comboCount;
  if (combo >= 5) {
    dmg = Math.trunc(dmg * 1.25);
  } else if (combo >= 3) {
    dmg = Math.trunc(dmg * 1.15);
  }

  if (hasActiveSet(player, 'bloodrune') && player.HP < player.HP_MAX * 0.5) {
    dmg = Math.trunc(dmg * 1.2);
    logs.push({ id: nextId('log'), text: '  ✦ 血纹狂怒：半血以下全伤 +20%！', tone: 'warn' });
  }
  if (hasActiveSet(player, 'sunlight') && enemy.isUndead) {
    dmg = Math.trunc(dmg * 1.2);
  }

  const triggeredAshHeart = Boolean(battle.ashHeartPrimed);
  if (triggeredAshHeart) {
    battle.ashHeartPrimed = false;
  }

  const critRate = getCritRate(player, enemy);
  const isCrit = triggeredAshHeart || (critRate > 0 && Math.random() < critRate);
  if (isCrit) dmg = Math.trunc(dmg * getCritMultiplier(player));

  const weaponElem: ElementType | null =
    !player.weapon.isEmpty && player.weapon.element && player.weapon.element !== 'physical'
      ? player.weapon.element
      : null;
  const attackElem: ElementType = weaponElem ?? 'physical';

  const rx = resolveElementReaction(enemy, attackElem, dmg, battle.biome);
  dmg = rx.damage;

  if (weaponElem && !rx.reactionName) {
    if (weaponElem === 'fire' && !hasDotOfElement(enemy.effects, 'fire')) {
      addEffect(
        enemy.effects,
        createStatusEffect({
          name: '灼烧',
          kind: 'dot',
          value: Math.max(3, Math.trunc(getTotalAtkWithContract(player) * 0.2)),
          duration: 2,
          element: 'fire',
        })
      );
      logs.push({ id: nextId('log'), text: `  ✦ 武器附火：${enemy.name} 陷入灼烧！`, tone: 'warn' });
    } else if (weaponElem === 'poison' && !hasDotOfElement(enemy.effects, 'poison')) {
      addEffect(
        enemy.effects,
        createStatusEffect({
          name: '中毒',
          kind: 'dot',
          value: Math.max(3, Math.trunc(getTotalAtkWithContract(player) * 0.2)),
          duration: 2,
          element: 'poison',
        })
      );
      logs.push({ id: nextId('log'), text: `  ✦ 武器淬毒：${enemy.name} 中毒！`, tone: 'warn' });
    } else if (weaponElem === 'shadow' && !enemy.effects.some((e) => e.kind === 'debuff' && e.stat === 'DEF')) {
      addEffect(
        enemy.effects,
        createStatusEffect({
          name: '暗蚀',
          kind: 'debuff',
          stat: 'DEF',
          valuePct: 0.15,
          duration: 2,
          element: 'shadow',
        })
      );
      logs.push({ id: nextId('log'), text: `  ✦ 暗蚀侵袭：${enemy.name} 防御降低 15%！`, tone: 'warn' });
    }
  }
  if (rx.note) {
    logs.push({ id: nextId('log'), text: `  ✦ [${ELEMENT_NAMES[attackElem]}] ${rx.note}`, tone: 'warn' });
  }
  if (rx.reactionName) {
    battle.reactionsTriggered = (battle.reactionsTriggered ?? 0) + 1;
    cues.push({
      id: nextId('cue'),
      actor: 'player',
      actorIndex: 0,
      target: 'enemy',
      targetIndex: allIdx,
      kind: 'reaction',
      element: attackElem,
      label: `${rx.reactionName}！`,
    });
    if (player.job === 'mage' && (player.talents.focus ?? 0) >= 3) {
      const restored = restorePlayerMp(player, 4);
      if (restored > 0) {
        logs.push({ id: nextId('log'), text: `  ✦ 专精奥义：元素共鸣回复 ${restored} MP！`, tone: 'mp' });
      }
    }
    if ((player.talents.alchemy ?? 0) >= 6) {
      dmg = Math.trunc(dmg * 1.15);
      const broke = addEnemyStagger(enemy, 1);
      logs.push({
        id: nextId('log'),
        text: `  ✦ 炼金爆发：反应伤害 +15% 且${broke ? '击出破绽！' : '破防 +1！'}`,
        tone: 'warn',
      });
    }
    if (hasRelic(player, 'frost_prism')) {
      const restored = restorePlayerMp(player, 3);
      const broke = addEnemyStagger(enemy, 1);
      logs.push({
        id: nextId('log'),
        text: `  ✦ 寒霜棱镜：反应回复 ${restored} MP 且${broke ? '击出破绽！' : '破防 +1！'}`,
        tone: 'mp',
      });
    }
  }

  const done = takeEnemyDamage(enemy, dmg);
  battle.damageDealt = (battle.damageDealt ?? 0) + done;
  cues.push({
    id: nextId('cue'),
    actor: 'player',
    actorIndex: 0,
    target: 'enemy',
    targetIndex: allIdx,
    kind: 'slash',
    element: attackElem,
    value: done,
    isCrit,
  });

  const elemLabel = weaponElem ? `${ELEMENT_NAMES[weaponElem]}系` : '';
  if (isCrit) {
    logs.push({ id: nextId('log'), text: `⚡ 暴击！${elemLabel}攻击对 ${enemy.name} 造成 ${done} 点伤害！`, tone: 'gold' });
  } else {
    logs.push({ id: nextId('log'), text: `${elemLabel}攻击对 ${enemy.name} 造成 ${done} 点伤害。`, tone: 'normal' });
  }

  if (triggeredAshHeart && enemy.HP > 0) {
    const ashRaw = Math.max(3, Math.trunc(getTotalAtkWithContract(player) * 0.25));
    const ashDone = takeEnemyDamage(enemy, ashRaw, true);
    battle.damageDealt = (battle.damageDealt ?? 0) + ashDone;
    logs.push({ id: nextId('log'), text: `  ✦ 灰烬之心：首击必定暴击，追加 ${ashDone} 点烈焰伤害！`, tone: 'warn' });
  } else if (triggeredAshHeart) {
    logs.push({ id: nextId('log'), text: '  ✦ 灰烬之心：首击必定暴击！', tone: 'warn' });
  }

  if (combo >= 3) {
    logs.push({
      id: nextId('log'),
      text: `  ✦ ${combo}连击共鸣！伤害 +${combo >= 5 ? 25 : 15}%${combo >= 5 ? '，破防额外 +1' : ''}`,
      tone: 'gold',
    });
  }

  if (hasActiveSet(player, 'dragonheart') && done > 0 && enemy.HP > 0) {
    const dragonRaw = Math.max(2, Math.trunc(done * 0.15));
    const dragonDone = takeEnemyDamage(enemy, dragonRaw, true);
    battle.damageDealt = (battle.damageDealt ?? 0) + dragonDone;
    logs.push({ id: nextId('log'), text: `  ✦ 龙魂余烬：追加 ${dragonDone} 点火伤！`, tone: 'warn' });
    cues.push({
      id: nextId('cue'),
      actor: 'player',
      actorIndex: 0,
      target: 'enemy',
      targetIndex: allIdx,
      kind: 'spell',
      element: 'fire',
      value: dragonDone,
      label: '龙焰',
    });
  }

  if (isCrit && hasActiveSet(player, 'frostiron') && enemy.HP > 0 && Math.random() < 0.5) {
    addEffect(enemy.effects, createStatusEffect({ name: '冻结', kind: 'chill', duration: 2, element: 'ice' }));
    logs.push({ id: nextId('log'), text: `  ✦ 霜铁暴击：${enemy.name} 被冰霜冻结！`, tone: 'mp' });
  }

  if (isCrit && hasActiveSet(player, 'stormcaller') && enemy.HP > 0) {
    const boltBase = Math.max(2, Math.trunc(getTotalAtkWithContract(player) * 0.3));
    const boltRx = resolveElementReaction(enemy, 'lightning', boltBase, battle.biome);
    if (boltRx.reactionName) {
      battle.reactionsTriggered = (battle.reactionsTriggered ?? 0) + 1;
    }
    const boltDone = takeEnemyDamage(enemy, boltRx.damage, true);
    battle.damageDealt = (battle.damageDealt ?? 0) + boltDone;
    logs.push({ id: nextId('log'), text: `  ✦ 唤雷暴击：引动落雷追加 ${boltDone} 点雷伤！`, tone: 'gold' });
    cues.push({
      id: nextId('cue'),
      actor: 'player',
      actorIndex: 0,
      target: 'enemy',
      targetIndex: allIdx,
      kind: 'spell',
      element: 'lightning',
      value: boltDone,
      label: '落雷',
    });
  }

  let staggerGain = isCrit ? 2 : 1;
  if (combo >= 5) staggerGain += 1;
  if ((player.talents.tactics ?? 0) >= 3 && Math.random() < 0.35) {
    staggerGain += 1;
  }
  if (addEnemyStagger(enemy, staggerGain)) {
    battle.reactionsTriggered = (battle.reactionsTriggered ?? 0) + 1;
    logs.push({
      id: nextId('log'),
      text: `  ✦ 破绽！${enemy.name} 姿态被打散，眩晕 1 回合且承受伤害 +35%！`,
      tone: 'warn',
    });
    cues.push({
      id: nextId('cue'),
      actor: 'player',
      actorIndex: 0,
      target: 'enemy',
      targetIndex: allIdx,
      kind: 'stagger',
      label: '破绽！',
    });
  }

  const lifesteal = getPlayerSpecial(player, 'lifesteal');
  if (lifesteal > 0 && done > 0) {
    const healed = healCombatant(player, Math.max(1, Math.trunc(done * lifesteal)));
    if (healed > 0) {
      battle.healingDone = (battle.healingDone ?? 0) + healed;
      logs.push({ id: nextId('log'), text: `  吸血回复 ${healed} HP。`, tone: 'good' });
      cues.push({
        id: nextId('cue'),
        actor: 'player',
        actorIndex: 0,
        target: 'player',
        targetIndex: 0,
        kind: 'heal',
        value: healed,
      });
    }
  }

  if (trait.spikeRatio && done > 0 && enemy.HP > 0) {
    const rawSpike = Math.max(1, Math.trunc(done * trait.spikeRatio));
    const spikeTaken = takePlayerDamage(player, rawSpike);
    if (spikeTaken > 0) {
      battle.playerTookDamage = true;
      battle.damageTaken = (battle.damageTaken ?? 0) + spikeTaken;
      logs.push({
        id: nextId('log'),
        text: `  ✦ ${enemy.name} 尖刺反甲反弹，你受到 ${spikeTaken} 点伤害！`,
        tone: 'bad',
      });
      cues.push({
        id: nextId('cue'),
        actor: 'enemy',
        actorIndex: allIdx,
        target: 'player',
        targetIndex: 0,
        kind: 'hit',
        value: spikeTaken,
        label: '尖刺',
      });
    }
  }

  if (hpBeforeEnemy > 0 && enemy.HP <= 0) {
    applyBloodChaliceOnKill(player, battle, logs, cues);
    cues.push({
      id: nextId('cue'),
      actor: 'player',
      actorIndex: 0,
      target: 'enemy',
      targetIndex: allIdx,
      kind: 'ko',
    });
  }

  return { consumedTurn: true, logs, cues };
}

export function executePlayerBlock(player: PlayerState): CombatTurnOutput {
  const logs: LogMessage[] = [];
  const cues: BattleAnimationCue[] = [];
  addEffect(player.effects, createStatusEffect({ name: '格挡', kind: 'block', duration: 1 }));
  logs.push({
    id: nextId('log'),
    text: `你举盾格挡，本回合受到的伤害 -${Math.round(BALANCE.BLOCK_REDUCTION * 100)}%，近战受击可震击敌人破防！`,
    tone: 'good',
  });
  cues.push({
    id: nextId('cue'),
    actor: 'player',
    actorIndex: 0,
    target: 'player',
    targetIndex: 0,
    kind: 'block',
    label: '格挡',
  });
  return { consumedTurn: true, logs, cues };
}

export function executePlayerSpell(
  player: PlayerState,
  battle: BattleContext,
  spellId: SpellId
): CombatTurnOutput {
  const logs: LogMessage[] = [];
  const cues: BattleAnimationCue[] = [];
  const spell = SPELL_BOOK[spellId];
  if (!spell) {
    logs.push({ id: nextId('log'), text: '未知的法术！', tone: 'bad' });
    return { consumedTurn: false, logs, cues };
  }

  if (BALANCE.SPELL_COOLDOWN_ENABLED) {
    const left = getSpellCooldownLeft(player, spellId, battle.roundNo);
    if (left > 0) {
      logs.push({ id: nextId('log'), text: `${spell.name} 冷却中，还需 ${left} 回合。`, tone: 'warn' });
      return { consumedTurn: false, logs, cues };
    }
  }

  const mpCost = getSpellMpCost(spellId, player, battle.biome);
  if (mpCost > player.MP) {
    logs.push({ id: nextId('log'), text: 'MP 不足！', tone: 'warn' });
    return { consumedTurn: false, logs, cues };
  }

  player.MP -= mpCost;
  if (spell.hpCost) {
    const raw = spell.hpCost < 1 ? Math.trunc(spell.hpCost * player.HP_MAX) : Math.trunc(spell.hpCost);
    const paid = Math.min(raw, player.HP - 1);
    if (paid > 0) {
      player.HP -= paid;
      logs.push({ id: nextId('log'), text: `你燃烧了 ${paid} 点生命！`, tone: 'warn' });
    }
  }

  markSpellCast(player, spellId, battle.roundNo);
  logs.push({ id: nextId('log'), text: `你施放了 ${spell.name}！`, tone: 'title' });

  if (hasActiveSet(player, 'mithril')) {
    const refunded = restorePlayerMp(player, 2);
    if (refunded > 0) {
      logs.push({ id: nextId('log'), text: `  ✦ 秘银共鸣：施法回复 ${refunded} MP！`, tone: 'mp' });
    }
  }

  const foes = aliveFoes(battle);
  if (!foes.length) return { consumedTurn: true, logs, cues };
  const idx = Math.min(battle.targetIndex, foes.length - 1);
  const mainTarget = foes[idx];
  const extraTargets = foes.filter((t) => t !== mainTarget);

  const hasDamageSpell = spell.effects.some((e) => e.type === 'DAMAGE');
  if (hasDamageSpell) {
    battle.comboCount = (battle.comboCount ?? 0) + 1;
    battle.maxCombo = Math.max(battle.maxCombo ?? 0, battle.comboCount);
    if (battle.comboCount >= 3) {
      logs.push({
        id: nextId('log'),
        text: `  ✦ ${battle.comboCount}连击共鸣！法术伤害 +${battle.comboCount >= 5 ? 25 : 15}%`,
        tone: 'gold',
      });
    }
  }

  let damageDealt = 0;

  for (const eff of spell.effects) {
    const targetsWithScale: Array<{ target: 'self' | EnemyState; scale: number }> = [];
    if (eff.target === 'self') {
      targetsWithScale.push({ target: 'self', scale: 1.0 });
    } else if (eff.target === 'enemy') {
      targetsWithScale.push({ target: mainTarget, scale: 1.0 });
    } else if (eff.target === 'all_enemies') {
      targetsWithScale.push({ target: mainTarget, scale: 1.0 });
      for (const ex of extraTargets) {
        if (ex.HP > 0) targetsWithScale.push({ target: ex, scale: BALANCE.AOE_FALLOFF });
      }
    }

    for (const { target, scale } of targetsWithScale) {
      if (target === 'self') {
        if (eff.type === 'HEAL') {
          const healAmt =
            eff.basedOnDamageDealt !== undefined
              ? Math.trunc(damageDealt * eff.basedOnDamageDealt)
              : Math.trunc(player.HP_MAX * (eff.multiplier ?? 0));
          if (healAmt > 0) {
            const actual = healCombatant(player, healAmt);
            if (actual > 0) {
              battle.healingDone = (battle.healingDone ?? 0) + actual;
              logs.push({ id: nextId('log'), text: `${player.name} 恢复了 ${actual} 点生命！`, tone: 'good' });
              cues.push({
                id: nextId('cue'),
                actor: 'player',
                actorIndex: 0,
                target: 'player',
                targetIndex: 0,
                kind: 'heal',
                value: actual,
              });
            }
          }
        } else if (eff.type === 'RESTORE_MP') {
          const mpAmt = Math.trunc(player.MP_MAX * (eff.multiplier ?? 0));
          if (mpAmt > 0) {
            const restored = restorePlayerMp(player, mpAmt);
            if (restored > 0) {
              logs.push({ id: nextId('log'), text: `${player.name} 恢复了 ${restored} 点魔力！`, tone: 'mp' });
              cues.push({
                id: nextId('cue'),
                actor: 'player',
                actorIndex: 0,
                target: 'player',
                targetIndex: 0,
                kind: 'heal',
                element: 'ice',
                value: restored,
                label: `+${restored} MP`,
              });
            }
          }
        } else if (eff.type === 'BUFF') {
          const st = createStatusEffect({
            name: eff.name ?? spell.name,
            kind: 'buff',
            duration: eff.duration ?? 3,
            stat: eff.stat ?? 'ATK',
            valuePct: eff.valuePct ?? 0.3,
          });
          addEffect(player.effects, st);
          logs.push({ id: nextId('log'), text: `${player.name} 获得增益：${describeStatusEffect(st)}`, tone: 'good' });
          cues.push({
            id: nextId('cue'),
            actor: 'player',
            actorIndex: 0,
            target: 'player',
            targetIndex: 0,
            kind: 'block',
            label: st.name,
          });
        }
        continue;
      }

      // Enemy target
      const enemyObj = target;
      const hpBeforeEnemy = enemyObj.HP;
      const allIdx = battleTargetIndexToAllIndex(battle, enemyObj);
      if (eff.type === 'DAMAGE') {
        const element: ElementType = eff.element ?? 'physical';
        let base = Math.max(
          1,
          Math.trunc(
            getTotalAtkWithContract(player) *
              (eff.multiplier ?? 0) *
              spellPowerMultiplier(player, element) *
              scale
          )
        );
        if ((player.talents.tactics ?? 0) > 0 && isEnemyAfflicted(enemyObj)) {
          base = Math.trunc(base * (1 + (player.talents.tactics ?? 0) * 0.04));
        }
        if (hasRelic(player, 'breaker_badge') && (enemyObj.vulnerableTurns > 0 || isStunned(enemyObj.effects))) {
          base = Math.trunc(base * 1.25);
        }
        const spellCombo = battle.comboCount ?? 0;
        if (spellCombo >= 5) {
          base = Math.trunc(base * 1.25);
        } else if (spellCombo >= 3) {
          base = Math.trunc(base * 1.15);
        }
        if (hasActiveSet(player, 'bloodrune') && player.HP < player.HP_MAX * 0.5) {
          base = Math.trunc(base * 1.2);
        }
        if (hasActiveSet(player, 'sunlight') && enemyObj.isUndead) {
          base = Math.trunc(base * 1.2);
        }
        const triggeredAshHeart = Boolean(battle.ashHeartPrimed);
        if (triggeredAshHeart) {
          battle.ashHeartPrimed = false;
          base = Math.trunc(base * getCritMultiplier(player));
        }
        const rx = resolveElementReaction(enemyObj, element, base, battle.biome);
        base = rx.damage;
        if (rx.note) {
          logs.push({ id: nextId('log'), text: `  ✦ ${rx.note}`, tone: 'warn' });
        }
        if (rx.reactionName) {
          battle.reactionsTriggered = (battle.reactionsTriggered ?? 0) + 1;
          cues.push({
            id: nextId('cue'),
            actor: 'player',
            actorIndex: 0,
            target: 'enemy',
            targetIndex: allIdx,
            kind: 'reaction',
            element,
            label: `${rx.reactionName}！`,
          });
          if (player.job === 'mage' && (player.talents.focus ?? 0) >= 3) {
            const restored = restorePlayerMp(player, 4);
            if (restored > 0) {
              logs.push({ id: nextId('log'), text: `  ✦ 专精奥义：元素共鸣回复 ${restored} MP！`, tone: 'mp' });
            }
          }
          if ((player.talents.alchemy ?? 0) >= 6) {
            base = Math.trunc(base * 1.15);
            const broke = addEnemyStagger(enemyObj, 1);
            logs.push({
              id: nextId('log'),
              text: `  ✦ 炼金爆发：反应伤害 +15% 且${broke ? '击出破绽！' : '破防 +1！'}`,
              tone: 'warn',
            });
          }
          if (hasRelic(player, 'frost_prism')) {
            const restored = restorePlayerMp(player, 3);
            const broke = addEnemyStagger(enemyObj, 1);
            logs.push({
              id: nextId('log'),
              text: `  ✦ 寒霜棱镜：反应回复 ${restored} MP 且${broke ? '击出破绽！' : '破防 +1！'}`,
              tone: 'mp',
            });
          }
        }
        const actual = takeEnemyDamage(enemyObj, base);
        battle.damageDealt = (battle.damageDealt ?? 0) + actual;
        if (enemyObj === mainTarget) damageDealt += actual;
        logs.push({
          id: nextId('log'),
          text: `对 ${enemyObj.name} 造成了 ${actual} 点${ELEMENT_NAMES[element]}伤害！`,
          tone: 'normal',
        });
        cues.push({
          id: nextId('cue'),
          actor: 'player',
          actorIndex: 0,
          target: 'enemy',
          targetIndex: allIdx,
          kind: 'spell',
          element,
          value: actual,
          isCrit: triggeredAshHeart,
        });
        if (triggeredAshHeart && enemyObj.HP > 0) {
          const ashRaw = Math.max(3, Math.trunc(getTotalAtkWithContract(player) * 0.25));
          const ashDone = takeEnemyDamage(enemyObj, ashRaw, true);
          battle.damageDealt = (battle.damageDealt ?? 0) + ashDone;
          logs.push({ id: nextId('log'), text: `  ✦ 灰烬之心：首击必定暴击，追加 ${ashDone} 点烈焰伤害！`, tone: 'warn' });
        } else if (triggeredAshHeart) {
          logs.push({ id: nextId('log'), text: '  ✦ 灰烬之心：首击必定暴击！', tone: 'warn' });
        }
        if (hpBeforeEnemy > 0 && enemyObj.HP <= 0) {
          applyBloodChaliceOnKill(player, battle, logs, cues);
          cues.push({
            id: nextId('cue'),
            actor: 'player',
            actorIndex: 0,
            target: 'enemy',
            targetIndex: allIdx,
            kind: 'ko',
          });
        }
      } else if (eff.type === 'DEBUFF') {
        const st = createStatusEffect({
          name: eff.name ?? spell.name,
          kind: 'debuff',
          duration: eff.duration ?? 3,
          stat: eff.stat ?? 'DEF',
          valuePct: eff.valuePct ?? 0.3,
        });
        addEffect(enemyObj.effects, st);
        logs.push({ id: nextId('log'), text: `${enemyObj.name} 被削弱：${describeStatusEffect(st)}`, tone: 'warn' });
      } else if (eff.type === 'DOT') {
        const st = createStatusEffect({
          name: eff.name ?? '灼烧',
          kind: 'dot',
          value: eff.value ?? 5,
          duration: eff.duration ?? 3,
          element: eff.element ?? 'fire',
        });
        addEffect(enemyObj.effects, st);
        logs.push({ id: nextId('log'), text: `${enemyObj.name} 陷入持续伤害：${describeStatusEffect(st)}`, tone: 'warn' });
      } else if (eff.type === 'STUN') {
        const dur = eff.duration ?? 1;
        addEffect(enemyObj.effects, createStatusEffect({ name: eff.name ?? '定身', kind: 'stun', duration: dur }));
        logs.push({ id: nextId('log'), text: `${enemyObj.name} 被定身 ${dur} 回合！`, tone: 'good' });
      } else if (eff.type === 'STAGGER') {
        if (addEnemyStagger(enemyObj, eff.value ?? 1)) {
          logs.push({ id: nextId('log'), text: `  ✦ 破绽！${enemyObj.name} 眩晕 1 回合且承受伤害 +35%！`, tone: 'warn' });
          cues.push({
            id: nextId('cue'),
            actor: 'player',
            actorIndex: 0,
            target: 'enemy',
            targetIndex: allIdx,
            kind: 'stagger',
            label: '破绽！',
          });
        }
      }
    }
  }

  return { consumedTurn: true, logs, cues };
}

export function useConsumableItem(
  player: PlayerState,
  item: PotionItem | ScrollItem
): { used: boolean; logs: LogMessage[] } {
  const logs: LogMessage[] = [];
  if (item.itemType === 'potion') {
    const alchemyMult = (player.talents.alchemy ?? 0) >= 3 ? 1.25 : 1.0;
    const effectiveHeal = Math.max(1, Math.trunc(item.healValue * alchemyMult));
    if (item.effect === 'HP') {
      if (player.HP >= player.HP_MAX) {
        logs.push({ id: nextId('log'), text: `${item.name}：生命已满，留作后用。`, tone: 'dim' });
        return { used: false, logs };
      }
      const restored = healCombatant(player, effectiveHeal);
      logs.push({ id: nextId('log'), text: `使用了 ${item.name}，恢复了 ${restored} HP`, tone: 'good' });
    } else if (item.effect === 'MP') {
      if (player.MP >= player.MP_MAX) {
        logs.push({ id: nextId('log'), text: `${item.name}：魔力已满，留作后用。`, tone: 'dim' });
        return { used: false, logs };
      }
      const restored = restorePlayerMp(player, effectiveHeal);
      logs.push({ id: nextId('log'), text: `使用了 ${item.name}，恢复了 ${restored} MP`, tone: 'mp' });
    } else {
      if (player.HP >= player.HP_MAX && player.MP >= player.MP_MAX) {
        logs.push({ id: nextId('log'), text: `${item.name}：状态已满，留作后用。`, tone: 'dim' });
        return { used: false, logs };
      }
      const rh = healCombatant(player, effectiveHeal);
      const rm = restorePlayerMp(player, effectiveHeal);
      logs.push({ id: nextId('log'), text: `使用了 ${item.name}，恢复了 ${rh} HP 与 ${rm} MP`, tone: 'good' });
    }
    const nextQty = (item.quantity ?? 1) - 1;
    if (nextQty > 0) {
      item.quantity = nextQty;
    } else {
      const idx = player.inventory.potions.findIndex((p) => p.itemId === item.itemId);
      if (idx !== -1) player.inventory.potions.splice(idx, 1);
    }
    return { used: true, logs };
  }

  // Scroll
  const spec = SPELL_BOOK[item.spellEnum];
  if (spec.jobs && !spec.jobs.includes(player.job)) {
    const names = spec.jobs.map((j) => JOB_NAMES[j]).join('/');
    logs.push({ id: nextId('log'), text: `该卷轴仅限 ${names} 学习。`, tone: 'bad' });
    return { used: false, logs };
  }
  if (player.spells.includes(item.spellEnum)) {
    logs.push({ id: nextId('log'), text: `你已经学会了 ${spec.name}，无需重复学习。`, tone: 'dim' });
    return { used: false, logs };
  }
  player.spells.push(item.spellEnum);
  const nextQty = (item.quantity ?? 1) - 1;
  if (nextQty > 0) {
    item.quantity = nextQty;
  } else {
    const idx = player.inventory.scrolls.findIndex((s) => s.itemId === item.itemId);
    if (idx !== -1) player.inventory.scrolls.splice(idx, 1);
  }
  logs.push({ id: nextId('log'), text: `你学会了 ${spec.name}！`, tone: 'good' });
  return { used: true, logs };
}

export function attemptFleeBattle(player?: PlayerState): CombatTurnOutput {
  const bonus = (player?.talents.tactics ?? 0) * 0.04;
  const chance = Math.min(0.95, BALANCE.FLEE_SUCCESS_RATE + bonus);
  if (Math.random() < chance) {
    return {
      consumedTurn: true,
      fled: true,
      logs: [{ id: nextId('log'), text: '成功逃离战斗！', tone: 'good' }],
      cues: [],
    };
  }
  return {
    consumedTurn: true,
    fled: false,
    logs: [{ id: nextId('log'), text: '逃跑失败，敌人趁机逼近！', tone: 'warn' }],
    cues: [],
  };
}

export function executeEnemyIntent(
  enemy: EnemyState,
  allIdx: number,
  player: PlayerState,
  logs: LogMessage[],
  cues: BattleAnimationCue[]
): void {
  const intent = enemy.intent ?? { kind: 'attack', text: '' };
  const kind = intent.kind;
  const trait = ENEMY_TRAITS[enemy.traitKey] ?? {};

  if (kind === 'stunned') {
    consumeStun(enemy.effects);
    return;
  }
  if (kind === 'charge') {
    logs.push({ id: nextId('log'), text: `${enemy.name} 正在蓄力，护甲微微发亮…`, tone: 'warn' });
    cues.push({
      id: nextId('cue'),
      actor: 'enemy',
      actorIndex: allIdx,
      target: 'enemy',
      targetIndex: allIdx,
      kind: 'charge',
      label: '蓄力',
    });
    return;
  }
  if (kind === 'heal') {
    if (enemy.healGuardHp !== null && enemy.HP < enemy.healGuardHp) {
      const interrupted = enemy.healGuardHp - enemy.HP;
      enemy.healGuardHp = null;
      logs.push({
        id: nextId('log'),
        text: `${enemy.name} 的自愈被打断了（受到 ${interrupted} 点伤害）！`,
        tone: 'good',
      });
      return;
    }
    enemy.healGuardHp = null;
    const healed = healCombatant(enemy, Math.max(1, Math.trunc(enemy.HP_MAX * BALANCE.HEALER_RATIO)));
    logs.push({ id: nextId('log'), text: `${enemy.name} 回复了 ${healed} 点生命。`, tone: 'warn' });
    cues.push({
      id: nextId('cue'),
      actor: 'enemy',
      actorIndex: allIdx,
      target: 'enemy',
      targetIndex: allIdx,
      kind: 'heal',
      value: healed,
    });
    return;
  }
  if (kind === 'cast') {
    const element: ElementType = enemy.element ?? 'shadow';
    const rawSpell = Math.trunc(calculateEnemyEffectiveAtk(enemy) * BALANCE.CASTER_MULTIPLIER);
    const taken = takePlayerDamage(player, rawSpell, true);
    logs.push({
      id: nextId('log'),
      text: `${enemy.name} 施放${ELEMENT_NAMES[element]}法术，造成 ${taken} 点法术伤害！`,
      tone: 'bad',
    });
    cues.push({
      id: nextId('cue'),
      actor: 'enemy',
      actorIndex: allIdx,
      target: 'player',
      targetIndex: 0,
      kind: 'spell',
      element,
      value: taken,
    });
    applyElementToPlayer(player, element, logs, cues);
    return;
  }

  let mult = kind === 'heavy' ? 2.0 : 1.0;
  if (trait.berserk && enemy.HP <= enemy.HP_MAX * (trait.berserkRatio ?? 0.4)) {
    mult *= 1 + (trait.atkBonus ?? 0.25);
  }

  const dodge = getDodgeRate(player);
  if (dodge > 0 && Math.random() < dodge) {
    logs.push({ id: nextId('log'), text: `你侧身闪开了 ${enemy.name} 的攻击！`, tone: 'good' });
    cues.push({
      id: nextId('cue'),
      actor: 'enemy',
      actorIndex: allIdx,
      target: 'player',
      targetIndex: 0,
      kind: 'miss',
      label: '闪避',
    });
    return;
  }

  const [lo, hi] = getEnemyDynamicDamageRange(enemy);
  const raw = Math.max(1, Math.trunc(randInt(lo, hi) * mult));
  const taken = takePlayerDamage(player, raw);
  logs.push({ id: nextId('log'), text: `${enemy.name} 对你造成 ${taken} 点伤害。`, tone: taken > 0 ? 'bad' : 'dim' });
  cues.push({
    id: nextId('cue'),
    actor: 'enemy',
    actorIndex: allIdx,
    target: 'player',
    targetIndex: 0,
    kind: 'hit',
    element: enemy.element ?? 'physical',
    value: taken,
    isCrit: kind === 'heavy',
  });

  if (trait.venom && taken > 0) {
    addEffect(
      player.effects,
      createStatusEffect({
        name: '中毒',
        kind: 'dot',
        value: Math.max(1, trait.venom + Math.trunc(enemy.level / 2)),
        duration: 2,
        element: 'poison',
      })
    );
    logs.push({ id: nextId('log'), text: '  毒液侵入：你中毒了（2 回合）。', tone: 'bad' });
  }

  if (enemy.element && taken > 0) {
    applyElementToPlayer(player, enemy.element, logs, cues);
  }

  if (trait.leechRatio && taken > 0 && enemy.HP > 0) {
    const leeched = healCombatant(enemy, Math.max(1, Math.trunc(taken * trait.leechRatio)));
    if (leeched > 0) {
      logs.push({ id: nextId('log'), text: `  ${enemy.name} 嗜血吸取了 ${leeched} 点生命！`, tone: 'warn' });
      cues.push({
        id: nextId('cue'),
        actor: 'enemy',
        actorIndex: allIdx,
        target: 'enemy',
        targetIndex: allIdx,
        kind: 'heal',
        value: leeched,
      });
    }
  }

  const thorns = getPlayerSpecial(player, 'thorns');
  if (thorns > 0 && taken > 0) {
    const reflected = takeEnemyDamage(enemy, Math.max(1, Math.trunc(taken * thorns)));
    logs.push({ id: nextId('log'), text: `  荆棘护甲反伤 ${reflected} 点。`, tone: 'good' });
    cues.push({
      id: nextId('cue'),
      actor: 'player',
      actorIndex: 0,
      target: 'enemy',
      targetIndex: allIdx,
      kind: 'hit',
      value: reflected,
      label: '反伤',
    });
    if (enemy.HP <= 0) {
      cues.push({
        id: nextId('cue'),
        actor: 'player',
        actorIndex: 0,
        target: 'enemy',
        targetIndex: allIdx,
        kind: 'ko',
      });
    }
  }

  // Block counter-stagger & Survival Lv.6 / Warrior Focus Lv.3 counter-chip
  if (hasKind(player.effects, 'block') && enemy.HP > 0) {
    const staggerGain = (player.job === 'warrior' && (player.talents.focus ?? 0) >= 3) || (player.talents.survival ?? 0) >= 6 ? 2 : 1;
    if (addEnemyStagger(enemy, staggerGain)) {
      logs.push({ id: nextId('log'), text: `  ✦ 格挡反震！${enemy.name} 露出破绽并眩晕！`, tone: 'warn' });
      cues.push({
        id: nextId('cue'),
        actor: 'player',
        actorIndex: 0,
        target: 'enemy',
        targetIndex: allIdx,
        kind: 'stagger',
        label: '反震破绽！',
      });
    } else {
      logs.push({ id: nextId('log'), text: `  盾反震击：${enemy.name} 破防槽 +${staggerGain}。`, tone: 'good' });
    }
    if ((player.talents.survival ?? 0) >= 6) {
      const counterDmg = takeEnemyDamage(enemy, Math.max(2, Math.trunc(getTotalAtk(player) * 0.25)));
      logs.push({ id: nextId('log'), text: `  【铁壁反震】反击 ${enemy.name} 造成 ${counterDmg} 点伤害！`, tone: 'good' });
      cues.push({
        id: nextId('cue'),
        actor: 'player',
        actorIndex: 0,
        target: 'enemy',
        targetIndex: allIdx,
        kind: 'hit',
        value: counterDmg,
        label: '反震',
      });
      if (enemy.HP <= 0) {
        cues.push({
          id: nextId('cue'),
          actor: 'player',
          actorIndex: 0,
          target: 'enemy',
          targetIndex: allIdx,
          kind: 'ko',
        });
      }
    }
  }
}

export function resolveEndRound(
  player: PlayerState,
  battle: BattleContext
): { battleEnded: boolean; logs: LogMessage[]; cues: BattleAnimationCue[] } {
  const logs: LogMessage[] = [];
  const cues: BattleAnimationCue[] = [];
  const hpBeforeRound = player.HP;

  // 1. Player DOT + expiration + MP regen
  const pRes = processEffects(player);
  if (pRes.dotDamage > 0) {
    battle.playerTookDamage = true;
    battle.damageTaken = (battle.damageTaken ?? 0) + pRes.dotDamage;
    logs.push({ id: nextId('log'), text: `[持续伤害] 你受到 ${pRes.dotDamage} 点伤害！`, tone: 'bad' });
    cues.push({
      id: nextId('cue'),
      actor: 'enemy',
      actorIndex: 0,
      target: 'player',
      targetIndex: 0,
      kind: 'dot',
      value: pRes.dotDamage,
    });
  }
  if (pRes.expired.length > 0) {
    logs.push({ id: nextId('log'), text: `你的状态结束：${pRes.expired.join('、')}`, tone: 'dim' });
  }
  const mpRegen = Math.trunc(getPlayerSpecial(player, 'mp_regen'));
  if (mpRegen > 0) {
    const restored = restorePlayerMp(player, mpRegen);
    if (restored > 0) {
      logs.push({ id: nextId('log'), text: `装备回蓝 +${restored} MP`, tone: 'mp' });
    }
  }

  if (player.HP <= 0) {
    return { battleEnded: true, logs, cues };
  }

  // 2. Enemy DOTs
  for (const foe of aliveFoes(battle)) {
    const allIdx = battleTargetIndexToAllIndex(battle, foe);
    const eRes = processEffects(foe);
    if (eRes.dotDamage > 0) {
      battle.damageDealt = (battle.damageDealt ?? 0) + eRes.dotDamage;
      logs.push({ id: nextId('log'), text: `[持续伤害] ${foe.name} 受到 ${eRes.dotDamage} 点伤害！`, tone: 'good' });
      cues.push({
        id: nextId('cue'),
        actor: 'player',
        actorIndex: 0,
        target: 'enemy',
        targetIndex: allIdx,
        kind: 'dot',
        value: eRes.dotDamage,
      });
      if (foe.HP <= 0) {
        applyBloodChaliceOnKill(player, battle, logs, cues);
        cues.push({
          id: nextId('cue'),
          actor: 'player',
          actorIndex: 0,
          target: 'enemy',
          targetIndex: allIdx,
          kind: 'ko',
        });
      }
    }
    if (eRes.expired.length > 0) {
      logs.push({ id: nextId('log'), text: `${foe.name} 的状态结束：${eRes.expired.join('、')}`, tone: 'dim' });
    }
  }

  // 3. Enemy actions
  for (const foe of aliveFoes(battle)) {
    if (player.HP <= 0) break;
    const allIdx = battleTargetIndexToAllIndex(battle, foe);
    const hpBeforeHit = player.HP;
    const foeHpBeforeCounter = foe.HP;
    if (isStunned(foe.effects)) {
      consumeStun(foe.effects);
      logs.push({ id: nextId('log'), text: `${foe.name} 被定身，无法行动！`, tone: 'good' });
    } else {
      executeEnemyIntent(foe, allIdx, player, logs, cues);
    }
    if (player.HP < hpBeforeHit) {
      battle.playerTookDamage = true;
      battle.damageTaken = (battle.damageTaken ?? 0) + (hpBeforeHit - player.HP);
    }
    if (foe.HP < foeHpBeforeCounter) {
      battle.damageDealt = (battle.damageDealt ?? 0) + (foeHpBeforeCounter - foe.HP);
    }
    if (foeHpBeforeCounter > 0 && foe.HP <= 0) {
      applyBloodChaliceOnKill(player, battle, logs, cues);
    }

    const trait = ENEMY_TRAITS[foe.traitKey] ?? {};
    if (trait.regenRatio && foe.HP > 0) {
      const regen = healCombatant(foe, Math.max(1, Math.trunc(foe.HP_MAX * trait.regenRatio)));
      if (regen > 0) {
        logs.push({ id: nextId('log'), text: `  ${foe.name} 再生了 ${regen} HP`, tone: 'warn' });
        cues.push({
          id: nextId('cue'),
          actor: 'enemy',
          actorIndex: allIdx,
          target: 'enemy',
          targetIndex: allIdx,
          kind: 'heal',
          value: regen,
        });
      }
    }
  }

  // 4. Tick vulnerableTurns + combo break + sunlight regen + periodic biome hazards
  for (const foe of aliveFoes(battle)) {
    if (foe.vulnerableTurns > 0) foe.vulnerableTurns -= 1;
  }

  if (player.HP < hpBeforeRound && !hasKind(player.effects, 'block') && (battle.comboCount ?? 0) > 0) {
    battle.comboCount = 0;
    logs.push({ id: nextId('log'), text: '  ✦ 受到未格挡重击，连击中断！', tone: 'warn' });
  }

  if (player.HP > 0 && hasActiveSet(player, 'sunlight') && player.HP < player.HP_MAX) {
    const healed = healCombatant(player, Math.max(1, Math.trunc(player.HP_MAX * 0.04)));
    if (healed > 0) {
      battle.healingDone = (battle.healingDone ?? 0) + healed;
      logs.push({ id: nextId('log'), text: `  ✦ 圣阳庇佑：回合恢复 ${healed} 点生命！`, tone: 'good' });
      cues.push({
        id: nextId('cue'),
        actor: 'player',
        actorIndex: 0,
        target: 'player',
        targetIndex: 0,
        kind: 'heal',
        value: healed,
      });
    }
  }

  if (player.HP > 0 && battle.roundNo % 2 === 0) {
    const foesNow = aliveFoes(battle);
    if (battle.biome === 'swamp' && foesNow.length > 0) {
      let inflicted = 0;
      for (const foe of foesNow) {
        if (foe.element !== 'poison' && !hasDotOfElement(foe.effects, 'poison')) {
          addEffect(
            foe.effects,
            createStatusEffect({
              name: '中毒',
              kind: 'dot',
              value: Math.max(3, 2 + Math.trunc(player.level / 2)),
              duration: 2,
              element: 'poison',
            })
          );
          inflicted += 1;
        }
      }
      if (inflicted > 0) {
        logs.push({ id: nextId('log'), text: '✦ 腐化沼泽：毒雾弥漫，敌方陷入中毒！', tone: 'warn' });
      }
    } else if (battle.biome === 'ashland' && foesNow.length > 0) {
      let inflicted = 0;
      for (const foe of foesNow) {
        if (foe.element !== 'fire' && !hasDotOfElement(foe.effects, 'fire')) {
          addEffect(
            foe.effects,
            createStatusEffect({
              name: '灼烧',
              kind: 'dot',
              value: Math.max(3, 2 + Math.trunc(player.level / 2)),
              duration: 2,
              element: 'fire',
            })
          );
          inflicted += 1;
        }
      }
      if (inflicted > 0) {
        logs.push({ id: nextId('log'), text: '✦ 灰烬焦土：灼热余烬翻涌，敌方陷入灼烧！', tone: 'warn' });
      }
    }
  }

  const remainingFoes = aliveFoes(battle);
  const battleEnded = player.HP <= 0 || remainingFoes.length === 0;
  if (!battleEnded) {
    battle.roundNo += 1;
    battle.targetIndex = Math.min(battle.targetIndex, remainingFoes.length - 1);
    logs.push(...planAllEnemyIntents(battle));
  }
  return { battleEnded, logs, cues };
}

export function buildEliteRewardOptions(player: PlayerState, enemy: EnemyState): EliteRewardOption[] {
  const scrollPool = ITEM_TEMPLATES.scrolls.filter((s) => {
    const spec = SPELL_BOOK[s.spellEnum];
    const lvOk = spec.learnLevel === null || spec.learnLevel <= enemy.level + 1;
    const jobOk = !spec.jobs || spec.jobs.includes(player.job);
    return lvOk && s.value > 80 && jobOk;
  });
  const maxWeaponAtk = 4 + enemy.level * 2;
  const maxArmorDef = 3 + enemy.level * 1.5;
  const allJobSpecial = [...ITEM_TEMPLATES.weapons, ...ITEM_TEMPLATES.armors].filter(
    (t) => t.special && (!t.jobRestriction || t.jobRestriction.includes(player.job))
  );
  const levelCappedEquip = allJobSpecial.filter((t) =>
    t.itemType === 'weapon' ? t.ATK <= maxWeaponAtk : t.DEF <= maxArmorDef
  );
  const equipPool = levelCappedEquip.length > 0 ? levelCappedEquip : allJobSpecial;

  const options: EliteRewardOption[] = [];
  const allRelics = Object.keys(RELIC_CATALOG) as RelicId[];
  const unownedRelics = allRelics.filter((r) => !(player.relics ?? []).includes(r));

  if (scrollPool.length > 0) {
    const picked = scrollPool[Math.floor(Math.random() * scrollPool.length)];
    const jobs = SPELL_BOOK[picked.spellEnum].jobs?.map((j) => JOB_NAMES[j]).join('/') ?? '全职业';
    options.push({
      id: 'elite_scroll',
      kind: 'scroll',
      label: `卷轴：${SPELL_BOOK[picked.spellEnum].name}`,
      detail: `限 ${jobs} · ${getSpellRole(picked.spellEnum)}`,
      itemTemplate: picked as unknown as Record<string, unknown>,
    });
  }
  if (equipPool.length > 0) {
    const picked = equipPool[Math.floor(Math.random() * equipPool.length)];
    const statText =
      picked.itemType === 'weapon'
        ? `ATK+${picked.ATK} 伤害${picked.damageRange[0]}-${picked.damageRange[1]}`
        : `DEF+${picked.DEF}`;
    options.push({
      id: 'elite_equip',
      kind: 'equip',
      label: `${picked.name}`,
      detail: `${statText}`,
      itemTemplate: picked as unknown as Record<string, unknown>,
    });
  }
  if (unownedRelics.length > 0 && options.length < 3) {
    const relicId = unownedRelics[Math.floor(Math.random() * unownedRelics.length)];
    const relic = RELIC_CATALOG[relicId];
    options.push({
      id: `elite_relic_${relicId}`,
      kind: 'relic',
      label: `遗物：${relic.name}`,
      detail: relic.desc,
      relicId,
    });
  } else {
    const goldAmt = 40 + enemy.level * 8;
    options.push({
      id: 'elite_gold',
      kind: 'gold_potion',
      label: `金币 ${goldAmt} + 中型生命药水 x1`,
      detail: '稳健补给，恢复战力',
      goldAmount: goldAmt,
      itemTemplate: ITEM_TEMPLATES.potions[1] as unknown as Record<string, unknown>,
    });
  }
  if (options.length < 3) {
    const goldAmt = 40 + enemy.level * 8;
    options.push({
      id: 'elite_gold',
      kind: 'gold_potion',
      label: `金币 ${goldAmt} + 中型生命药水 x1`,
      detail: '稳健补给，恢复战力',
      goldAmount: goldAmt,
      itemTemplate: ITEM_TEMPLATES.potions[1] as unknown as Record<string, unknown>,
    });
  }
  return options;
}
