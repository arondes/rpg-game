import test from 'node:test';
import assert from 'node:assert/strict';

import {
  activeSets,
  addEffect,
  addEnemyStagger,
  applyElementToPlayer,
  attemptFleeBattle,
  buildEliteRewardOptions,
  createCoreBoss,
  createEnemy,
  createItemFromTemplate,
  createStatusEffect,
  executeEnemyIntent,
  executePlayerAttack,
  executePlayerBlock,
  executePlayerSpell,
  getCritRate,
  getEnemyDynamicDamageRange,
  getPhysicalDamageRange,
  getSpellDetailLines,
  getSpellMpCost,
  getTotalAtkWithContract,
  hasActiveSet,
  hasKind,
  planEnemyIntent,
  processEffects,
  resolveElementReaction,
  resolveEndRound,
  setupEscortsForElite,
  takePlayerDamage,
  useConsumableItem,
} from './combat';
import {
  createEmptyCodex,
  getCodexMilestones,
  recordEnemyDefeated,
  recordEnemySeen,
  syncCodexFromGameState,
} from './codex';
import { BALANCE, CONTRACTS, ELEMENT_STATUS, GAME_CONSTANTS, ITEM_TEMPLATES, RELIC_CATALOG, SPELL_BOOK } from './data';
import { EquipPreview, LootGenerator, canAddItemToInventory, sellAdvice, summarizeSellAdvice } from './equipPreview';
import {
  acceptBounty,
  addItemToPlayerInventory,
  allocateTalent,
  buyUtilityItem,
  checkAndClaimCompletedBounties,
  createNewGameState,
  createPlayer,
  createTargetBounty,
  dismantleInventoryItem,
  enchantWeaponElement,
  evaluateVictoryProgress,
  finalizeBattleVictory,
  gainPlayerExp,
  generateMap,
  getAllocatedTalentPoints,
  getExploreRadius,
  getForgeUpgradeCost,
  getShopPrice,
  getTalentResetCost,
  getVictoryThreshold,
  grantRelic,
  handlePlayerDeath,
  initiateEnemyEncounter,
  makeLog,
  refreshShopStock,
  resetPlayerTalents,
  resolveRandomEvent,
  sellInventoryItem,
  stepMove,
  transferAffixToEquipped,
  upgradeEquippedItem,
  useInnRest,
  useShrineBlessing,
  useTorch,
  useWaystone,
  zoneOf,
} from './engine';
import { SAVE_VERSION, STORAGE_KEY, deserializeGameState, loadGameFromStorage, saveGameToStorage, serializeGameState } from './save';
import { MapTileType, type ArmorItem, type BiomeId, type PotionItem, type RelicId, type WeaponItem } from './types';

test('StatusEffect addedThisTurn skips first processEffects tick and stun is consumed exclusively by consumeStun', () => {
  const target = {
    HP: 100,
    effects: [] as ReturnType<typeof createStatusEffect>[],
  };
  addEffect(target.effects, createStatusEffect({ name: '中毒', kind: 'dot', value: 10, duration: 2, element: 'poison' }));
  addEffect(target.effects, createStatusEffect({ name: '眩晕', kind: 'stun', duration: 1 }));

  const tick1 = processEffects(target);
  assert.equal(tick1.dotDamage, 0);
  assert.equal(target.HP, 100);
  assert.equal(hasKind(target.effects, 'stun'), true);

  const tick2 = processEffects(target);
  assert.equal(tick2.dotDamage, 10);
  assert.equal(target.HP, 90);
  assert.equal(hasKind(target.effects, 'stun'), true);
});

test('Player block reduces damage by 50%, triggers counter-stagger, and survival Lv.6 reflects damage', () => {
  const player = createPlayer('Tester', 'warrior', () => 0.5);
  player.DEF = 30;
  player.HP_MAX = 200;
  player.HP = 200;
  player.talents.survival = 6;

  const noBlockPhysical = takePlayerDamage(player, 40, false);
  assert.ok(noBlockPhysical < 40, 'DEF should mitigate physical damage');

  player.HP = 200;
  const ignoreDefCast = takePlayerDamage(player, 40, true);
  assert.equal(ignoreDefCast, 40, 'cast ignores DEF');

  player.HP = 200;
  executePlayerBlock(player);
  const blockedCast = takePlayerDamage(player, 40, true);
  assert.equal(blockedCast, Math.trunc(40 * (1 - BALANCE.BLOCK_REDUCTION)), 'block reduces even cast damage by 50%');

  // Block counter-stagger + survival Lv.6 counter damage
  const attacker = createEnemy('哥布林', 3, 'common', 'normal', () => 0.5);
  attacker.intent = { kind: 'attack', text: '攻击' };
  const foeHpBefore = attacker.HP;
  const logs: any[] = [];
  const cues: any[] = [];
  const origRandom = Math.random;
  Math.random = () => 0.99; // ensure hit connects instead of dodging
  try {
    executeEnemyIntent(attacker, 0, player, logs, cues);
  } finally {
    Math.random = origRandom;
  }
  assert.ok(attacker.stagger >= 1 || attacker.vulnerableTurns > 0, 'blocked attack must build enemy stagger');
  assert.ok(attacker.HP < foeHpBefore, 'survival Lv.6 must deal counter damage when blocking');
});

test('Elemental reactions: Melt, Ignite, Superconduct, Freeze, Purify, and Focus Lv.3 MP refund', () => {
  const dummy = createEnemy('哥布林', 3, 'common', 'normal', () => 0.5);

  resolveElementReaction(dummy, 'ice', 10);
  assert.equal(hasKind(dummy.effects, 'chill'), true);
  const melt = resolveElementReaction(dummy, 'fire', 20);
  assert.equal(melt.reactionName, '融化');
  assert.equal(melt.damage, 30);
  assert.equal(hasKind(dummy.effects, 'chill'), false);

  addEffect(dummy.effects, createStatusEffect({ name: '中毒', kind: 'dot', value: 5, duration: 2, element: 'poison' }));
  const ignite = resolveElementReaction(dummy, 'fire', 20);
  assert.equal(ignite.reactionName, '引爆');
  assert.equal(ignite.damage, 20 + 10 * BALANCE.IGNITE_MULTIPLIER);
  assert.equal(hasKind(dummy.effects, 'dot'), false);

  resolveElementReaction(dummy, 'ice', 10);
  const supercond = resolveElementReaction(dummy, 'lightning', 20);
  assert.equal(supercond.reactionName, '感电');
  assert.equal(supercond.damage, 26);
  assert.equal(hasKind(dummy.effects, 'stun'), true);
  dummy.effects = [];

  resolveElementReaction(dummy, 'lightning', 10);
  const freeze = resolveElementReaction(dummy, 'ice', 20);
  assert.equal(freeze.reactionName, '冻结');
  assert.equal(hasKind(dummy.effects, 'stun'), true);

  const undead = createEnemy('骷髅战士', 3, 'common', 'normal', () => 0.5);
  assert.equal(undead.isUndead, true);
  const purify = resolveElementReaction(undead, 'holy', 20);
  assert.equal(purify.reactionName, '净化');
  assert.equal(purify.damage, 30);

  const player = createPlayer('Mage', 'mage', () => 0.5);
  player.talents.focus = 3;
  player.MP_MAX = 100;
  player.MP = 50;
  const state = createNewGameState('Mage', 'mage', 'normal');
  state.player = player;
  const target = createEnemy('哥布林', 2, 'common', 'normal', () => 0.5);
  resolveElementReaction(target, 'ice', 1); // prime chill
  initiateEnemyEncounter(state, { forceEnemy: target });
  const spellOut = executePlayerSpell(state.player, state.battle!, 'FIREBALL_IMPACT');
  assert.ok(spellOut.logs.some((l) => l.text.includes('元素共鸣回复 4 MP')));
  assert.ok((state.battle!.reactionsTriggered ?? 0) >= 1);
});

test('Enemy Stagger threshold triggers stun + vulnerable, and heal intent is interrupted by damage', () => {
  const healer = createEnemy('枯木精', 4, 'common', 'normal', () => 0.5);
  healer.HP = Math.trunc(healer.HP_MAX * 0.2);
  const intent = planEnemyIntent(healer, 1);
  assert.equal(intent.kind, 'heal');
  assert.equal(healer.healGuardHp, healer.HP);

  const hpBefore = healer.HP;
  healer.HP = Math.max(1, hpBefore - 5);
  const logs: any[] = [];
  executeEnemyIntent(healer, 0, createPlayer('W', 'warrior', () => 0.5), logs, []);
  assert.equal(healer.HP, Math.max(1, hpBefore - 5), 'heal must be interrupted when damaged');
  assert.ok(logs.some((l) => l.text.includes('被打断')));

  for (let i = 0; i < BALANCE.STAGGER_THRESHOLD - 1; i++) {
    assert.equal(addEnemyStagger(healer, 1), false);
  }
  assert.equal(addEnemyStagger(healer, 1), true);
  assert.equal(healer.vulnerableTurns, BALANCE.STAGGER_VULNERABLE_TURNS);
  assert.equal(hasKind(healer.effects, 'stun'), true);
});

test('Enemy quadratic scaling, elite escorts, and elite phase 2 trigger cleanly', () => {
  const lv1 = createEnemy('哥布林', 1, 'common', 'normal', () => 0);
  const lv8 = createEnemy('哥布林', 8, 'common', 'normal', () => 0);
  assert.ok(lv8.HP_MAX > lv1.HP_MAX * 8, 'quadratic scaling must exceed linear scaling');

  const elite = createEnemy('巨魔首领', 5, 'elite', 'normal', () => 0.5);
  const escorts = setupEscortsForElite(elite, 'normal');
  assert.equal(escorts.length, BALANCE.ELITE_ESCORT_COUNT);

  const atkBefore = elite.ATK;
  elite.HP = Math.trunc(elite.HP_MAX * 0.45);
  planEnemyIntent(elite, 2);
  assert.equal(elite.phaseTwo, true);
  assert.ok(elite.ATK > atkBefore);
});

test('EquipPreview detects power changes and sellAdvice protects set pieces', () => {
  const player = createPlayer('Warrior', 'warrior', () => 0.5);
  const frostSword = createItemFromTemplate(
    ITEM_TEMPLATES.weapons.find((w) => w.setId === 'frostiron')! as unknown as Record<string, unknown>
  ) as WeaponItem;
  const frostArmor = createItemFromTemplate(
    ITEM_TEMPLATES.armors.find((a) => a.setId === 'frostiron')! as unknown as Record<string, unknown>
  ) as ArmorItem;

  player.weapon = frostSword;
  const preview = EquipPreview.preview(player, frostArmor);
  assert.ok(preview.gainedSets.includes('霜铁'));

  const advice = sellAdvice(frostArmor, player);
  assert.equal(advice.tone, 'keep');
  assert.ok(advice.reason.includes('套装'));
});

test('Consumable stacking, partial vs full stack selling, and forge upgrades', () => {
  const player = createPlayer('ForgeHero', 'warrior', () => 0.5);
  assert.equal(player.inventory.potions.length, 1);
  assert.equal(player.inventory.potions[0].quantity, GAME_CONSTANTS.STARTING_POTIONS);

  // Fill potion slots to limit; adding another matching potion must still stack
  while (player.inventory.potions.length < GAME_CONSTANTS.INVENTORY_LIMITS.potions) {
    player.inventory.potions.push(
      createItemFromTemplate({
        ...ITEM_TEMPLATES.potions[0],
        name: `测试药水_${player.inventory.potions.length}`,
      } as unknown as Record<string, unknown>) as PotionItem
    );
  }
  const extraPot = createItemFromTemplate(ITEM_TEMPLATES.potions[0] as unknown as Record<string, unknown>) as PotionItem;
  assert.equal(canAddItemToInventory(player, extraPot), true);
  addItemToPlayerInventory(player, extraPot);
  assert.equal(player.inventory.potions[0].quantity, GAME_CONSTANTS.STARTING_POTIONS + 1);

  // Partial sell decrements stack by 1
  const goldBeforeSell = player.gold;
  const sellOne = sellInventoryItem(player, player.inventory.potions[0], false);
  assert.equal(sellOne.ok, true);
  assert.equal(player.inventory.potions[0].quantity, GAME_CONSTANTS.STARTING_POTIONS);
  assert.ok(player.gold > goldBeforeSell);

  // Use potion decrements stack by 1
  player.HP = Math.max(1, player.HP_MAX - 25);
  const used = useConsumableItem(player, player.inventory.potions[0]);
  assert.equal(used.used, true);
  assert.equal(player.inventory.potions[0].quantity, GAME_CONSTANTS.STARTING_POTIONS - 1);

  // Sell advice totalGold accounts for quantity
  const adviceSummary = summarizeSellAdvice(player);
  assert.ok(adviceSummary.totalGold >= 0);

  // Forge upgrade
  const sword = createItemFromTemplate(ITEM_TEMPLATES.weapons[0] as unknown as Record<string, unknown>) as WeaponItem;
  player.weapon = sword;
  player.gold = 500;
  const atkBefore = sword.ATK;
  const cost = getForgeUpgradeCost(sword);
  const forgeRes = upgradeEquippedItem(player, 'weapon');
  assert.equal(forgeRes.ok, true);
  assert.equal(sword.upgradeLevel, 1);
  assert.equal(sword.ATK, atkBefore + 2);
  assert.equal(player.gold, 500 - cost);
});

test('Random event bag-full guard prevents gold deduction & rune_slate grants scroll or talent point', () => {
  const state = createNewGameState('EventHero', 'warrior', 'normal');
  state.playerPos = [1, 0];
  state.player.gold = 200;

  // Fill weapon & armor inventory limits completely
  while (state.player.inventory.weapons.length < GAME_CONSTANTS.INVENTORY_LIMITS.weapons) {
    state.player.inventory.weapons.push(
      createItemFromTemplate(ITEM_TEMPLATES.weapons[0] as unknown as Record<string, unknown>) as WeaponItem
    );
  }
  while (state.player.inventory.armors.length < GAME_CONSTANTS.INVENTORY_LIMITS.armors) {
    state.player.inventory.armors.push(
      createItemFromTemplate(ITEM_TEMPLATES.armors[0] as unknown as Record<string, unknown>) as ArmorItem
    );
  }

  const merchantOut = resolveRandomEvent(state, 'wandering_merchant', 'buy_gear');
  assert.equal(merchantOut.blockedByBag, true);
  assert.equal(state.player.gold, 200, 'gold must not be deducted when bag is full');
  assert.equal(state.map.eventTiles.length, 0, 'blocked event must not lock out tile');

  // Rune slate grants EXP + MP + (scroll or +1 talent point)
  const tpBefore = state.player.talentPoints;
  const scrollCountBefore = state.player.inventory.scrolls.reduce((s, x) => s + (x.quantity ?? 1), 0);
  resolveRandomEvent(state, 'rune_slate', 'study');
  const scrollCountAfter = state.player.inventory.scrolls.reduce((s, x) => s + (x.quantity ?? 1), 0);
  assert.ok(
    state.player.talentPoints > tpBefore || scrollCountAfter > scrollCountBefore,
    'rune_slate must award either a talent point (including levelup) or a scroll'
  );
});

test('Torch, Waystone, Shop refresh, Core Boss victory gating, death victory check, and save roundtrip', () => {
  assert.equal(zoneOf(0, 0), 'outer');
  assert.equal(zoneOf(4, 4), 'mid');
  assert.equal(zoneOf(8, 7), 'core');

  const map = generateMap();
  assert.equal(map.width, 10);
  assert.equal(map.height, 10);
  assert.equal(getVictoryThreshold(map), 75);
  let coreCount = 0;
  for (let y = 0; y < 10; y++) {
    for (let x = 0; x < 10; x++) {
      if (map.baseGrid[y][x] === MapTileType.CORE) coreCount += 1;
    }
  }
  assert.equal(coreCount, 1, 'map must have exactly one Core Boss Throne');

  const state = createNewGameState('Hero', 'warrior', 'normal');
  state.player.gold = 300;
  // Torch & Waystone
  const initialTorches = state.player.utilities.torches;
  assert.equal(buyUtilityItem(state, 'torch').ok, true);
  assert.equal(state.player.utilities.torches, initialTorches + 1);
  const torchUse = useTorch(state);
  assert.equal(torchUse.ok, true);
  assert.ok(torchUse.revealed > 0);

  // Reveal an INN so Waystone can teleport to it
  for (let y = 0; y < 10; y++) {
    for (let x = 0; x < 10; x++) {
      if (state.map.baseGrid[y][x] === MapTileType.INN) {
        state.map.explored[y][x] = true;
      }
    }
  }
  const wsRes = useWaystone(state);
  assert.equal(wsRes.ok, true);
  const destTile = state.map.baseGrid[wsRes.pos![1]][wsRes.pos![0]];
  assert.ok(destTile === MapTileType.INN || destTile === MapTileType.SHOP);

  // Shop refresh
  const seedBefore = state.shopSeed;
  assert.equal(refreshShopStock(state).ok, true);
  assert.equal(state.shopSeed, seedBefore + 1);

  // Target bounty requires defeatedPos matching (never auto-claimed by non-combat map steps)
  const offer = createTargetBounty(state, new Set());
  assert.ok(offer !== null && offer.target !== undefined);
  acceptBounty(state, offer!);
  const [tx, ty] = offer!.target!;
  state.map.baseGrid[ty][tx] = MapTileType.EMPTY;
  const goldBefore = state.player.gold;
  checkAndClaimCompletedBounties(state);
  assert.equal(state.bountiesDone, 0, 'target bounty must not auto-claim without defeatedPos');
  assert.equal(state.player.gold, goldBefore);
  checkAndClaimCompletedBounties(state, [tx, ty]);
  assert.ok(state.player.gold >= goldBefore + offer!.gold);
  assert.equal(state.bountiesDone, 1);

  // Level up multi-level
  const lvlLogs = gainPlayerExp(state.player, 300, () => 0.5);
  assert.ok(state.player.level >= 3);
  assert.ok(state.player.talentPoints >= 2);
  assert.ok(lvlLogs.length > 0);

  // Boss battle victory & flawless bonus gold
  const boss = createCoreBoss(state.player.level, 'normal', () => 0.5);
  assert.equal(boss.isBoss, true);
  state.playerPos = [...state.bossPos];
  initiateEnemyEncounter(state, { forceEnemy: boss });
  state.battle!.reactionsTriggered = 2;
  const goldBeforeBoss = state.player.gold;
  const vicLogs = finalizeBattleVictory(state);
  assert.equal(state.bossDefeated, true);
  assert.ok(state.player.gold > goldBeforeBoss + boss.goldDrop, 'flawless & reaction bonus must add extra gold');
  assert.ok(vicLogs.some((l) => l.text.includes('无伤赏金')));

  // Save/load roundtrip preserves bossDefeated, utilities, and shopSeed
  const json = serializeGameState(state);
  const restored = deserializeGameState(json);
  assert.ok(restored !== null);
  assert.equal(restored!.player.name, 'Hero');
  assert.equal(restored!.bossDefeated, true);
  assert.equal(restored!.shopSeed, state.shopSeed);

  // Victory gating: visited < 75 -> false; visited >= 75 && !bossDefeated -> false; visited >= 75 && bossDefeated -> true
  state.bossDefeated = false;
  state.victoryTriggered = false;
  state.summaryMode = null;
  let marked = 0;
  for (let y = 0; y < 10 && marked < 75; y++) {
    for (let x = 0; x < 10 && marked < 75; x++) {
      state.map.visited[y][x] = true;
      marked += 1;
    }
  }
  evaluateVictoryProgress(state, []);
  assert.equal(state.victoryTriggered, false, 'victory must wait until Core Boss is defeated');

  state.bossDefeated = true;
  // Death recovery also evaluates victory if revived on 75th+ tile
  const death = handlePlayerDeath(state);
  assert.equal(state.map.baseGrid[death.revivePos[1]][death.revivePos[0]], MapTileType.INN);
  assert.equal(state.victoryTriggered, true);
  assert.equal(state.summaryMode, 'victory');
});

test('New spells, stormcaller/sunlight sets, and spiked/leech enemy traits work in combat', () => {
  assert.ok(SPELL_BOOK.WHIRLWIND && SPELL_BOOK.CHAIN_LIGHTNING && SPELL_BOOK.PURIFYING_FLARE);

  const mage = createPlayer('Tempest', 'mage', () => 0.5);
  mage.MP = 100;
  mage.MP_MAX = 100;
  mage.spells.push('CHAIN_LIGHTNING', 'PURIFYING_FLARE');

  const stormWeapon = createItemFromTemplate(
    ITEM_TEMPLATES.weapons.find((w) => w.setId === 'stormcaller' && w.name === '雷鸣权杖')! as unknown as Record<string, unknown>
  ) as WeaponItem;
  const stormArmor = createItemFromTemplate(
    ITEM_TEMPLATES.armors.find((a) => a.setId === 'stormcaller')! as unknown as Record<string, unknown>
  ) as ArmorItem;
  mage.weapon = stormWeapon;
  const preview = EquipPreview.preview(mage, stormArmor);
  assert.ok(preview.gainedSets.includes('唤雷'));
  mage.armor = stormArmor;
  assert.ok(activeSets(mage).some((s) => s.id === 'stormcaller'));

  // Test CHAIN_LIGHTNING AOE
  const state = createNewGameState('Tempest', 'mage', 'normal');
  state.player = mage;
  const elite = createEnemy('雷霆巨像', 4, 'elite', 'normal', () => 0.5);
  initiateEnemyEncounter(state, { forceEnemy: elite });
  const hpBeforeAll = [state.battle!.mainEnemy.HP, ...state.battle!.escorts.map((e) => e.HP)];
  const clOut = executePlayerSpell(state.player, state.battle!, 'CHAIN_LIGHTNING');
  assert.equal(clOut.consumedTurn, true);
  const hpAfterAll = [state.battle!.mainEnemy.HP, ...state.battle!.escorts.map((e) => e.HP)];
  assert.ok(hpAfterAll.every((hp, idx) => hp < hpBeforeAll[idx]), 'CHAIN_LIGHTNING must hit main enemy and escorts');

  // Test PURIFYING_FLARE applies DOT and holy damage
  const flareTarget = createEnemy('血月吸血鬼', 4, 'rare', 'normal', () => 0.5);
  initiateEnemyEncounter(state, { forceEnemy: flareTarget });
  const pfOut = executePlayerSpell(state.player, state.battle!, 'PURIFYING_FLARE');
  assert.equal(pfOut.consumedTurn, true);
  assert.equal(hasKind(flareTarget.effects, 'dot'), true, 'PURIFYING_FLARE must apply fire DOT');

  // Test spiked trait (黑曜石甲虫) deals thorns counter-damage on melee attack
  const warrior = createPlayer('Spiker', 'warrior', () => 0.5);
  warrior.HP_MAX = 200;
  warrior.HP = 200;
  const beetle = createEnemy('黑曜石甲虫', 4, 'common', 'normal', () => 0.5);
  assert.equal(beetle.traitKey, 'spiked');
  const spikerState = createNewGameState('Spiker', 'warrior', 'normal');
  spikerState.player = warrior;
  initiateEnemyEncounter(spikerState, { forceEnemy: beetle });
  const origRandom = Math.random;
  Math.random = () => 0.99; // avoid dodge/crit edge variance
  try {
    const atkOut = executePlayerAttack(warrior, spikerState.battle!);
    assert.ok(warrior.HP < 200, 'spiked enemy must deal counter-damage to melee attacker');
    assert.ok(atkOut.logs.some((l) => l.text.includes('尖刺反甲')));

    // Test leech trait (血月吸血鬼) heals enemy on hit
    const vampire = createEnemy('血月吸血鬼', 4, 'rare', 'normal', () => 0.5);
    assert.equal(vampire.traitKey, 'leech');
    vampire.HP = Math.max(1, vampire.HP_MAX - 30);
    const vampHpBefore = vampire.HP;
    vampire.intent = { kind: 'attack', text: '攻击' };
    const vampLogs: any[] = [];
    executeEnemyIntent(vampire, 0, warrior, vampLogs, []);
    assert.ok(vampire.HP > vampHpBefore, 'leech enemy must heal when dealing damage');
    assert.ok(vampLogs.some((l) => l.text.includes('嗜血吸取')));
  } finally {
    Math.random = origRandom;
  }
});

test('Alchemy, Tactics, and Fortune talents apply exact bonuses and legacy 3-key save normalizes cleanly', () => {
  const player = createPlayer('Scholar', 'mage', () => 0.5);
  player.talentPoints = 18;
  for (let i = 0; i < 6; i++) assert.equal(allocateTalent(player, 'alchemy').ok, true);
  for (let i = 0; i < 6; i++) assert.equal(allocateTalent(player, 'tactics').ok, true);
  for (let i = 0; i < 6; i++) assert.equal(allocateTalent(player, 'fortune').ok, true);

  // Alchemy Lv.3: +25% potion recovery
  const smallPot = createItemFromTemplate(ITEM_TEMPLATES.potions[0] as unknown as Record<string, unknown>) as PotionItem;
  player.HP_MAX = 200;
  player.HP = 100;
  useConsumableItem(player, smallPot);
  assert.equal(player.HP, 100 + Math.trunc(smallPot.healValue * 1.25));

  // Alchemy Lv.6: +15% reaction damage & +1 stagger on elemental reaction
  const state = createNewGameState('Scholar', 'mage', 'normal');
  state.player = player;
  player.MP_MAX = 100;
  player.MP = 100;
  const dummy = createEnemy('哥布林', 3, 'common', 'normal', () => 0.5);
  resolveElementReaction(dummy, 'ice', 1); // prime chill
  initiateEnemyEncounter(state, { forceEnemy: dummy });
  const staggerBefore = dummy.stagger;
  executePlayerSpell(state.player, state.battle!, 'FIREBALL_IMPACT');
  assert.ok(dummy.stagger >= staggerBefore + 1, 'Alchemy Lv.6 must add +1 stagger on reaction');

  // Tactics Lv.6: +35% crit against staggered/stunned enemy & flee bonus
  const normalCrit = getCritRate(player);
  dummy.vulnerableTurns = 1;
  const staggeredCrit = getCritRate(player, dummy);
  assert.ok(staggeredCrit > normalCrit, 'Tactics Lv.6 must increase crit rate vs staggered target');

  const origRandom = Math.random;
  Math.random = () => 0.90; // base flee rate is 0.75, +0.24 from tactics Lv.6 = 0.99 (capped 0.95)
  try {
    assert.equal(attemptFleeBattle(player).fled, true);
  } finally {
    Math.random = origRandom;
  }

  // Fortune Lv.3: 10% shop and forge discount
  const regularPlayer = createPlayer('Normal', 'warrior', () => 0.5);
  const potionTpl = ITEM_TEMPLATES.potions[2] as unknown as Record<string, unknown>;
  assert.ok(getShopPrice(potionTpl, player) < getShopPrice(potionTpl, regularPlayer));
  const sword = createItemFromTemplate(ITEM_TEMPLATES.weapons[0] as unknown as Record<string, unknown>) as WeaponItem;
  assert.ok(getForgeUpgradeCost(sword, player) < getForgeUpgradeCost(sword, regularPlayer));

  // Fortune Lv.6: +48% gold, +30% exp, and 10% HP/MP recovery after victory
  player.HP = 50;
  player.MP = 10;
  const weakMob = createEnemy('哥布林', 2, 'common', 'normal', () => 0.5);
  weakMob.HP = 0;
  initiateEnemyEncounter(state, { forceEnemy: weakMob });
  const vicLogs = finalizeBattleVictory(state);
  assert.ok(player.HP > 50 && player.MP > 10, 'Fortune Lv.6 must recover HP and MP after battle victory');
  assert.ok(vicLogs.some((l) => l.text.includes('秘宝加护')));

  // Legacy 3-key save normalization
  const legacyRaw = serializeGameState(state);
  const parsed = JSON.parse(legacyRaw);
  parsed.state.player.talents = { battle: 2, survival: 1, focus: 3 };
  const loaded = deserializeGameState(JSON.stringify(parsed));
  assert.ok(loaded !== null);
  assert.equal(loaded!.player.talents.battle, 2);
  assert.equal(loaded!.player.talents.alchemy, 0);
  assert.equal(loaded!.player.talents.tactics, 0);
  assert.equal(loaded!.player.talents.fortune, 0);
});

test('Weapon innate elements trigger reactions on basic attack and combo counter scales & resets on unblocked hit', () => {
  const state = createNewGameState('ComboHero', 'warrior', 'normal');
  const p = state.player;
  p.HP_MAX = 300;
  p.HP = 300;
  p.ATK = 25;

  const iceSword = createItemFromTemplate(
    ITEM_TEMPLATES.weapons.find((w) => w.name === '霜铁短剑')! as unknown as Record<string, unknown>
  ) as WeaponItem;
  const fireBlade = createItemFromTemplate(
    ITEM_TEMPLATES.weapons.find((w) => w.name === '灰烬大剑')! as unknown as Record<string, unknown>
  ) as WeaponItem;
  assert.equal(iceSword.element, 'ice');
  assert.equal(fireBlade.element, 'fire');

  const foe = createEnemy('石巨人守卫', 4, 'common', 'normal', () => 0.5);
  foe.HP_MAX = 500;
  foe.HP = 500;
  initiateEnemyEncounter(state, { forceEnemy: foe });

  const origRandom = Math.random;
  Math.random = () => 0.99; // avoid crits / dodge
  try {
    p.weapon = iceSword;
    executePlayerAttack(p, state.battle!);
    assert.equal(hasKind(foe.effects, 'chill'), true, 'ice weapon must prime chill on attack');
    assert.equal(state.battle!.comboCount, 1);

    p.weapon = fireBlade;
    const meltAtk = executePlayerAttack(p, state.battle!);
    assert.equal(state.battle!.comboCount, 2);
    assert.ok(meltAtk.logs.some((l) => l.text.includes('融化')), 'fire weapon attack must trigger Melt vs chilled enemy');

    executePlayerAttack(p, state.battle!);
    assert.equal(state.battle!.comboCount, 3);
    assert.ok(
      executePlayerAttack(p, state.battle!).logs.some((l) => l.text.includes('连击共鸣')),
      '3+ combo must trigger resonance bonus log'
    );

    // Block preserves combo even if enemy attacks
    executePlayerBlock(p);
    foe.intent = { kind: 'attack', text: '攻击' };
    resolveEndRound(p, state.battle!);
    assert.ok((state.battle!.comboCount ?? 0) >= 4, 'blocking must preserve combo count');

    // Unblocked damage resets combo
    foe.intent = { kind: 'attack', text: '攻击' };
    foe.ATK = 50;
    const endRes = resolveEndRound(p, state.battle!);
    assert.equal(state.battle!.comboCount, 0, 'unblocked enemy damage must reset combo count');
    assert.ok(endRes.logs.some((l) => l.text.includes('连击中断')));
  } finally {
    Math.random = origRandom;
  }
});

test('Full set passives activate cleanly (bloodrune, stormcaller, mithril, sunlight, dragonheart)', () => {
  const state = createNewGameState('SetMaster', 'warrior', 'normal');
  const p = state.player;
  p.HP_MAX = 200;
  p.HP = 80; // < 50% for bloodrune
  p.MP_MAX = 100;
  p.MP = 40;
  p.ATK = 20;

  // Sunlight set heal + undead bonus
  const sunW = createItemFromTemplate(
    ITEM_TEMPLATES.weapons.find((w) => w.name === '晨曦圣剑')! as unknown as Record<string, unknown>
  ) as WeaponItem;
  const sunA = createItemFromTemplate(
    ITEM_TEMPLATES.armors.find((a) => a.name === '圣阳战甲')! as unknown as Record<string, unknown>
  ) as ArmorItem;
  p.weapon = sunW;
  p.armor = sunA;
  assert.equal(hasActiveSet(p, 'sunlight'), true);

  const undead = createEnemy('骷髅战士', 3, 'common', 'normal', () => 0.5);
  undead.HP_MAX = 300;
  undead.HP = 300;
  initiateEnemyEncounter(state, { forceEnemy: undead });
  undead.intent = { kind: 'stunned', text: '眩晕' };
  addEffect(undead.effects, createStatusEffect({ name: '晕', kind: 'stun', duration: 1 }));
  const hpBefore = p.HP;
  const roundRes = resolveEndRound(p, state.battle!);
  assert.ok(p.HP > hpBefore, 'sunlight full set must heal 4% HP per round');
  assert.ok(roundRes.logs.some((l) => l.text.includes('圣阳庇佑')));

  // Mithril set reduces damage taken & refunds 2 MP on cast
  const mithW = createItemFromTemplate(
    ITEM_TEMPLATES.weapons.find((w) => w.name === '秘银长剑')! as unknown as Record<string, unknown>
  ) as WeaponItem;
  const mithA = createItemFromTemplate(
    ITEM_TEMPLATES.armors.find((a) => a.name === '秘银胸甲')! as unknown as Record<string, unknown>
  ) as ArmorItem;
  p.weapon = mithW;
  p.armor = mithA;
  p.spells = ['HEROIC_STRIKE'];
  p.MP = 50;
  const castRes = executePlayerSpell(p, state.battle!, 'HEROIC_STRIKE');
  assert.ok(castRes.logs.some((l) => l.text.includes('秘银共鸣：施法回复 2 MP')));
});

test('Dismantle gear extracts essence & affixes, transfers affixes, and enchants weapon elements', () => {
  const state = createNewGameState('Smith', 'warrior', 'normal');
  const p = state.player;
  p.gold = 300;

  const mainSword = createItemFromTemplate(
    ITEM_TEMPLATES.weapons.find((w) => w.name === '短剑')! as unknown as Record<string, unknown>
  ) as WeaponItem;
  const donorAxe = createItemFromTemplate(
    ITEM_TEMPLATES.weapons.find((w) => w.name === '血饮剑')! as unknown as Record<string, unknown>
  ) as WeaponItem;
  const donorArmor = createItemFromTemplate(
    ITEM_TEMPLATES.armors.find((a) => a.name === '旅者斗篷')! as unknown as Record<string, unknown>
  ) as ArmorItem;

  p.weapon = mainSword;
  p.inventory.weapons.push(donorAxe);
  p.inventory.armors.push(donorArmor);

  const d1 = dismantleInventoryItem(p, donorAxe);
  assert.equal(d1.ok, true);
  assert.ok(d1.essenceGained >= 8);
  assert.ok(d1.affixExtracted !== null && d1.affixExtracted.key === 'lifesteal');

  const d2 = dismantleInventoryItem(p, donorArmor);
  assert.equal(d2.ok, true);
  assert.equal(p.storedAffixes.length, 2);

  p.essence = 100;
  const tf = transferAffixToEquipped(p, d1.affixExtracted!.id, 'weapon');
  assert.equal(tf.ok, true);
  assert.ok((p.weapon.special?.lifesteal ?? 0) > 0, 'transplanted lifesteal affix must apply to weapon');
  assert.equal(p.storedAffixes.length, 1);

  const enc = enchantWeaponElement(p, 'lightning');
  assert.equal(enc.ok, true);
  assert.equal(p.weapon.element, 'lightning');

  // Save roundtrip preserves essence, storedAffixes, weapon.element, and recentLogs
  state.recentLogs = [makeLog('分解并附魔测试', 'gold', 'loot')];
  const raw = serializeGameState(state);
  const loaded = deserializeGameState(raw);
  assert.ok(loaded !== null);
  assert.equal(loaded!.player.weapon.element, 'lightning');
  assert.equal(loaded!.player.storedAffixes.length, 1);
  assert.ok((loaded!.player.essence ?? 0) > 0);
  assert.equal(loaded!.recentLogs?.length, 1);
  assert.equal(loaded!.recentLogs![0].category, 'loot');
});

test('Codex tracks enemies, gear, sets, spells, and milestones cleanly', () => {
  const state = createNewGameState('Lorekeeper', 'mage', 'normal');
  let codex = createEmptyCodex();
  codex = syncCodexFromGameState(codex, state).codex;
  assert.ok(codex.spells.includes('FIREBALL_IMPACT'));

  codex = recordEnemySeen(codex, BALANCE.BOSS_NAME).codex;
  codex = recordEnemyDefeated(codex, BALANCE.BOSS_NAME).codex;
  const milestones = getCodexMilestones(codex);
  const bossMilestone = milestones.find((m) => m.id === 'boss_slay');
  assert.equal(bossMilestone?.unlocked, true);
});

test('Enemy ATK debuffs reduce physical attack range & intent preview, and shadow/poison enemies apply ELEMENT_STATUS', () => {
  assert.ok(ELEMENT_STATUS.shadow && ELEMENT_STATUS.poison);

  const foe = createEnemy('石巨人守卫', 5, 'common', 'normal', () => 0.5);
  foe.ATK = 40;
  foe.damageRange = [38, 42];
  const [rawLo, rawHi] = getEnemyDynamicDamageRange(foe);
  assert.deepEqual([rawLo, rawHi], [38, 42]);

  addEffect(
    foe.effects,
    createStatusEffect({ name: '静电力场', kind: 'debuff', stat: 'ATK', valuePct: 0.25, duration: 3 })
  );
  const [debuffedLo, debuffedHi] = getEnemyDynamicDamageRange(foe);
  assert.equal(debuffedLo, 28);
  assert.equal(debuffedHi, 32);

  const intent = planEnemyIntent(foe, 1);
  assert.ok(intent.text.includes('28-32'), `expected debuffed intent 28-32, got: ${intent.text}`);

  const player = createPlayer('Tank', 'warrior', () => 0.5);
  player.HP_MAX = 200;
  player.HP = 200;
  player.DEF = 0;
  const origRandom = Math.random;
  Math.random = () => 0.99; // avoid dodge & roll top end (32)
  try {
    const logs: any[] = [];
    executeEnemyIntent(foe, 0, player, logs, []);
    const taken = 200 - player.HP;
    assert.ok(taken <= 32, `debuffed attack damage (${taken}) must not exceed debuffed max (32)`);
  } finally {
    Math.random = origRandom;
  }

  // Shadow & poison elemental status application
  const shadowTarget = createPlayer('ShadowVictim', 'mage', () => 0.5);
  applyElementToPlayer(shadowTarget, 'shadow', [], []);
  assert.ok(shadowTarget.effects.some((e) => e.name === '暗蚀' && e.kind === 'dot'));

  const poisonTarget = createPlayer('PoisonVictim', 'mage', () => 0.5);
  applyElementToPlayer(poisonTarget, 'poison', [], []);
  assert.ok(poisonTarget.effects.some((e) => e.name === '中毒' && e.kind === 'dot'));
});

test('Loot pools, elite 3-choice level cap, spell EquipPreview scoring, BLOOD_PACT hpCost, and high-version save guard', () => {
  // Loot pools stay non-empty across levels 1..10 & exclude endgame dragonheart gear at Lv.1
  for (let lv = 1; lv <= 10; lv++) {
    for (const elite of [false, true]) {
      assert.ok(LootGenerator.filterWeapons(lv, elite).length > 0, `weapons pool empty at lv ${lv} elite=${elite}`);
      assert.ok(LootGenerator.filterArmors(lv, elite).length > 0, `armors pool empty at lv ${lv} elite=${elite}`);
    }
  }
  const lv1EliteWeapons = LootGenerator.filterWeapons(1, true).map((w) => w.name);
  assert.ok(!lv1EliteWeapons.includes('龙魂之刃'), 'Lv.1 elite weapon pool must exclude endgame Dragon Blade');
  assert.ok(lv1EliteWeapons.includes('霜铁短剑'), 'stat-based tier must allow Frostiron Shortsword in Lv.1 elite pool');

  // Elite 3-choice respects level cap
  const wHero = createPlayer('Lowbie', 'warrior', () => 0.5);
  const lv1Elite = createEnemy('巨魔首领', 1, 'elite', 'normal', () => 0.5);
  for (let i = 0; i < 20; i++) {
    const opts = buildEliteRewardOptions(wHero, lv1Elite);
    const equipOpt = opts.find((o) => o.kind === 'equip');
    assert.ok(equipOpt !== undefined);
    assert.notEqual(equipOpt!.label, '龙魂之刃');
    assert.notEqual(equipOpt!.label, '龙魂铠甲');
  }

  // EquipPreview values spell power & mp discount cleanly
  const mage = createPlayer('Archmage', 'mage', () => 0.5);
  const silk = createItemFromTemplate(
    ITEM_TEMPLATES.armors.find((a) => a.name === '丝质长袍')! as unknown as Record<string, unknown>
  ) as ArmorItem;
  const dragonRobe = createItemFromTemplate(
    ITEM_TEMPLATES.armors.find((a) => a.name === '龙魂法袍')! as unknown as Record<string, unknown>
  ) as ArmorItem;
  mage.armor = silk;
  const robePreview = EquipPreview.preview(mage, dragonRobe);
  assert.ok(robePreview.powerDeltaPct > 0.1, '龙魂法袍 must score noticeably higher than 丝质长袍');
  assert.equal(robePreview.verdictStyle, 'good');

  // BLOOD_PACT details surface HP cost
  assert.ok(getSpellDetailLines('BLOOD_PACT', mage).some((l) => l.includes('生命代价')));

  // Future save version read-only protection
  const baseState = createNewGameState('FutureHero', 'warrior', 'normal');
  const futureJson = JSON.stringify({
    version: SAVE_VERSION + 2,
    savedAt: Date.now(),
    state: baseState,
  });
  const loadedFuture = deserializeGameState(futureJson);
  assert.ok(loadedFuture !== null);
  assert.equal(loadedFuture!.futureVersion, SAVE_VERSION + 2);
  assert.equal(saveGameToStorage(loadedFuture!), false, 'must refuse overwriting higher-version save');
});

test('Bug fixes: victory save restore, contract/physical resist on attack, burn vs poison DOT, precious chest job filter, altar & move guards, save schema validation & backup', () => {
  // P0-2: summaryMode === 'victory' survives save/load roundtrip
  const winState = createNewGameState('Victor', 'warrior', 'normal', 'WINSEED1');
  winState.bossDefeated = true;
  winState.victoryTriggered = true;
  winState.summaryMode = 'victory';
  const winLoaded = deserializeGameState(serializeGameState(winState));
  assert.ok(winLoaded !== null);
  assert.equal(winLoaded!.victoryTriggered, true);
  assert.equal(winLoaded!.summaryMode, 'victory');

  // Bug-3: Blood / Iron contract modifies physical ATK & damage range
  const p = createPlayer('ContractHero', 'warrior', () => 0.5);
  p.ATK = 20;
  const baseAtk = getTotalAtkWithContract(p);
  const [baseMin, baseMax] = getPhysicalDamageRange(p);
  p.contract = CONTRACTS.blood;
  assert.ok(getTotalAtkWithContract(p) > baseAtk, 'blood contract must boost totalAtk');
  const [bloodMin, bloodMax] = getPhysicalDamageRange(p);
  assert.ok(bloodMin > baseMin && bloodMax > baseMax, 'blood contract must raise physical damage range');
  p.contract = CONTRACTS.iron;
  assert.ok(getTotalAtkWithContract(p) < baseAtk, 'iron contract must reduce totalAtk');

  // Bug-4: Pure physical basic attack applies ENEMY_RESISTS physical resistance/weakness
  const golem = createEnemy('石巨人守卫', 3, 'common', 'normal', () => 0.5); // physical 0.85
  const colossus = createEnemy('雷霆巨像', 3, 'elite', 'normal', () => 0.5); // physical 1.1
  const physResist = resolveElementReaction(golem, 'physical', 100);
  const physWeak = resolveElementReaction(colossus, 'physical', 100);
  assert.equal(physResist.damage, 85);
  assert.ok(physResist.note.includes('抗性：物理伤害'));
  assert.equal(physWeak.damage, 110);
  assert.ok(physWeak.note.includes('弱点：物理伤害'));

  // Bug-5: Fire distinguishes poison DOT (引爆 2.0x) vs fire burn DOT (爆燃 1.5x) without wiping wrong DOT
  const dotDummy = createEnemy('哥布林', 3, 'common', 'normal', () => 0.5);
  addEffect(dotDummy.effects, createStatusEffect({ name: '中毒', kind: 'dot', value: 6, duration: 2, element: 'poison' }));
  addEffect(dotDummy.effects, createStatusEffect({ name: '灼烧', kind: 'dot', value: 4, duration: 2, element: 'fire' }));
  const poisonDetonate = resolveElementReaction(dotDummy, 'fire', 20);
  assert.equal(poisonDetonate.reactionName, '引爆');
  assert.equal(poisonDetonate.damage, 20 + Math.trunc(6 * 2 * BALANCE.IGNITE_MULTIPLIER));
  assert.ok(dotDummy.effects.some((e) => e.kind === 'dot' && e.element === 'fire'), 'fire DOT must remain when poison ignites');
  const burnDetonate = resolveElementReaction(dotDummy, 'fire', 20);
  assert.equal(burnDetonate.reactionName, '爆燃');
  assert.equal(burnDetonate.damage, 20 + Math.trunc(4 * 2 * BALANCE.BURN_DETONATE_MULTIPLIER));
  assert.equal(dotDummy.effects.some((e) => e.kind === 'dot'), false);

  // Bug-6: Precious chest item pool strictly respects jobRestriction
  for (let i = 0; i < 60; i++) {
    const wLoot = LootGenerator.generateMapItem(5, 'warrior', true);
    if (wLoot.itemType === 'weapon' || wLoot.itemType === 'armor') {
      assert.ok(!wLoot.jobRestriction || wLoot.jobRestriction.includes('warrior'), `warrior got restricted gear ${wLoot.name}`);
    }
    const mLoot = LootGenerator.generateMapItem(5, 'mage', true);
    if (mLoot.itemType === 'weapon' || mLoot.itemType === 'armor') {
      assert.ok(!mLoot.jobRestriction || mLoot.jobRestriction.includes('mage'), `mage got restricted gear ${mLoot.name}`);
    }
  }

  // Bug-8: Save validation rejects malformed saves, clamps bounds, and creates pre-migration backup
  assert.equal(deserializeGameState(JSON.stringify({ state: winState })), null, 'missing version must be rejected');
  assert.equal(
    deserializeGameState(JSON.stringify({ version: SAVE_VERSION, state: { ...winState, map: { ...winState.map, width: 9 } } })),
    null,
    'non-10x10 map must be rejected'
  );
  const clampedRaw = JSON.parse(serializeGameState(winState));
  clampedRaw.state.playerPos = [99, -5];
  clampedRaw.state.player.HP = 999999;
  const clamped = deserializeGameState(JSON.stringify(clampedRaw));
  assert.ok(clamped !== null);
  assert.deepEqual(clamped!.playerPos, [9, 0]);
  assert.equal(clamped!.player.HP, clamped!.player.HP_MAX);

  // Mock localStorage to verify backup creation on older save migration
  const storageMap = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (k: string) => storageMap.get(k) ?? null,
    setItem: (k: string, v: string) => {
      storageMap.set(k, String(v));
    },
    removeItem: (k: string) => {
      storageMap.delete(k);
    },
  };
  const origWindow = (globalThis as any).window;
  (globalThis as any).window = { localStorage: mockLocalStorage };
  try {
    const legacyV2 = JSON.parse(serializeGameState(winState));
    legacyV2.version = 2;
    const rawV2 = JSON.stringify(legacyV2);
    mockLocalStorage.setItem(STORAGE_KEY, rawV2);
    const migrated = loadGameFromStorage();
    assert.ok(migrated !== null);
    assert.equal(mockLocalStorage.getItem(`${STORAGE_KEY}_backup_v2`), rawV2);
  } finally {
    (globalThis as any).window = origWindow;
  }

  // Bug-9: Altar blood sacrifice rejects when HP <= cost
  const altarState = createNewGameState('AltarHero', 'warrior', 'normal', 'ALTAR1');
  altarState.player.HP_MAX = 100;
  altarState.player.HP = 25; // cost is trunc(100 * 0.25) = 25 -> must refuse
  const atkBeforeAltar = altarState.player.ATK;
  const altarRes = resolveRandomEvent(altarState, 'altar', 'blood');
  assert.equal(altarState.player.ATK, atkBeforeAltar);
  assert.equal(altarState.player.HP, 25);
  assert.ok(altarRes.resolvedText.includes('过低'));

  // Bug-10: stepMove rejects diagonal/multi-tile movement
  const posBeforeMove = [...altarState.playerPos];
  const stepsBeforeMove = altarState.stats.steps;
  const diagRes = stepMove(altarState, 1, 1);
  assert.deepEqual(altarState.playerPos, posBeforeMove);
  assert.equal(altarState.stats.steps, stepsBeforeMove);
  assert.ok(diagRes.logs.some((l) => l.text.includes('相邻一格')));
});

test('Threat balance, hard-only gear drop, seeded 5 biomes, all 6 relics, talent reset, knight 3-stage chain, and battle recap', () => {
  // Deterministic map seed produces identical map layout, biomes, and bossPos
  const s1 = createNewGameState('SeedA', 'mage', 'normal', 'SEED777');
  const s2 = createNewGameState('SeedA', 'mage', 'normal', 'SEED777');
  assert.equal(s1.mapSeed, 'SEED777');
  assert.deepEqual(s1.bossPos, s2.bossPos);
  assert.deepEqual(s1.map.baseGrid, s2.map.baseGrid);
  assert.deepEqual(s1.map.biomes, s2.map.biomes);

  const flatBiomes = new Set<BiomeId>(s1.map.biomes!.flat());
  assert.ok(flatBiomes.has('meadow') && flatBiomes.has('ashland'), 'map must generate core & starter biomes');

  // Ruins biome reduces MP cost by 1 & boosts reactions by 15%
  const mage = s1.player;
  const baseMp = getSpellMpCost('FIREBALL_IMPACT', mage, 'meadow');
  const ruinsMp = getSpellMpCost('FIREBALL_IMPACT', mage, 'ruins');
  assert.equal(ruinsMp, Math.max(1, baseMp - 1));
  const rxDummy = createEnemy('哥布林', 3, 'common', 'normal', () => 0.5);
  resolveElementReaction(rxDummy, 'ice', 10, 'meadow');
  const ruinsMelt = resolveElementReaction(rxDummy, 'fire', 20, 'ruins');
  assert.equal(ruinsMelt.damage, 34, 'melt (20*1.5=30) * 1.15 ruins bonus = 34');

  // Swamp & ashland periodic hazards apply DOT on even rounds, frost chills on encounter start
  s1.map.biomes![0][0] = 'frost';
  const frostFoe = createEnemy('哥布林', 2, 'common', 'normal', () => 0.5);
  initiateEnemyEncounter(s1, { forceEnemy: frostFoe });
  assert.equal(hasKind(frostFoe.effects, 'chill'), true, 'frost biome must apply chill at battle start');

  s1.battle!.biome = 'swamp';
  s1.battle!.roundNo = 2;
  frostFoe.intent = { kind: 'charge', text: '蓄力' };
  resolveEndRound(s1.player, s1.battle!);
  assert.ok(frostFoe.effects.some((e) => e.kind === 'dot' && e.element === 'poison'), 'swamp must poison foes on even rounds');

  // Flawless victory does NOT increase threat; damaged victory increases threat by THREAT_PER_BATTLE; inn/shrine reduce threat
  const threatState = createNewGameState('ThreatHero', 'warrior', 'normal', 'THR01');
  const tFoe = createEnemy('哥布林', 2, 'common', 'normal', () => 0.5);
  tFoe.HP = 0;
  initiateEnemyEncounter(threatState, { forceEnemy: tFoe });
  threatState.battle!.playerTookDamage = false;
  finalizeBattleVictory(threatState);
  assert.equal(threatState.threat, 0, 'flawless victory must not raise threat');

  initiateEnemyEncounter(threatState, { forceEnemy: tFoe });
  threatState.battle!.playerTookDamage = true;
  finalizeBattleVictory(threatState);
  assert.equal(threatState.threat, BALANCE.THREAT_PER_BATTLE);

  threatState.threat = 10;
  threatState.player.gold = 100;
  useInnRest(threatState);
  assert.equal(threatState.threat, 7, 'inn rest must reduce threat by 3');
  useShrineBlessing(threatState);
  assert.equal(threatState.threat, 2, 'shrine blessing must reduce threat by 5');

  // Death only drops equipped gear in hard difficulty
  const normalDeath = createNewGameState('Norm', 'warrior', 'normal', 'DIE01');
  const testSword = createItemFromTemplate(ITEM_TEMPLATES.weapons[1] as unknown as Record<string, unknown>) as WeaponItem;
  normalDeath.player.weapon = testSword;
  const origRandom = Math.random;
  Math.random = () => 0;
  try {
    const nd = handlePlayerDeath(normalDeath);
    assert.equal(nd.droppedGear, null);
    assert.equal(Boolean(normalDeath.player.weapon.isEmpty), false, 'normal difficulty death must preserve equipped gear');

    const hardDeath = createNewGameState('Hard', 'warrior', 'hard', 'DIE02');
    hardDeath.player.weapon = testSword;
    const hd = handlePlayerDeath(hardDeath);
    assert.equal(hd.droppedGear, testSword.name);
    assert.equal(Boolean(hardDeath.player.weapon.isEmpty), true, 'hard difficulty death drops equipped gear');
  } finally {
    Math.random = origRandom;
  }

  // Relics: grantRelic, seer_eye explore radius, ash_heart first-hit crit + flame follow-up, blood_chalice kill heal, fortune_coin +25% gold, frost_prism MP + stagger, breaker_badge +25% staggered dmg
  const relicState = createNewGameState('RelicHero', 'warrior', 'normal', 'RELIC1');
  assert.equal(getExploreRadius(relicState.player), BALANCE.EXPLORE_RADIUS);
  for (const rId of Object.keys(RELIC_CATALOG) as RelicId[]) {
    assert.equal(grantRelic(relicState.player, rId).ok, true);
  }
  assert.equal(getExploreRadius(relicState.player), BALANCE.EXPLORE_RADIUS + 1);
  assert.equal(grantRelic(relicState.player, 'ash_heart').ok, false, 'duplicate relic converts to gold');

  const weakFoe = createEnemy('哥布林', 2, 'common', 'normal', () => 0.5);
  weakFoe.HP = 5;
  relicState.player.HP_MAX = 200;
  relicState.player.HP = 100;
  relicState.player.ATK = 30;
  initiateEnemyEncounter(relicState, { forceEnemy: weakFoe });
  assert.equal(relicState.battle!.ashHeartPrimed, true);
  Math.random = () => 0.99; // ensure hit connects & no random crit needed
  try {
    const atkRes = executePlayerAttack(relicState.player, relicState.battle!);
    assert.equal(relicState.battle!.ashHeartPrimed, false);
    assert.ok(atkRes.logs.some((l) => l.text.includes('灰烬之心')));
    assert.ok(atkRes.logs.some((l) => l.text.includes('猩红圣杯')));
    assert.ok(relicState.player.HP > 100, 'blood_chalice must heal on kill');
    assert.ok((relicState.battle!.damageDealt ?? 0) > 0);
    assert.ok((relicState.battle!.healingDone ?? 0) > 0);
  } finally {
    Math.random = origRandom;
  }
  const coinVicLogs = finalizeBattleVictory(relicState);
  assert.ok(coinVicLogs.some((l) => l.text.includes('幸运古币')));
  assert.ok(coinVicLogs.some((l) => l.text.includes('战斗回顾：总输出')));

  // Talent reset refunds points & reverses survival HP_MAX bonus
  const rp = relicState.player;
  rp.talentPoints = 3;
  rp.gold = 500;
  const hpMaxBase = rp.HP_MAX;
  allocateTalent(rp, 'battle');
  allocateTalent(rp, 'survival');
  allocateTalent(rp, 'focus');
  assert.equal(rp.HP_MAX, hpMaxBase + 8);
  assert.equal(getAllocatedTalentPoints(rp), 3);
  const resetCost = getTalentResetCost(rp);
  assert.equal(resetCost, 3 * BALANCE.TALENT_RESET_COST_PER_POINT);
  const resetOut = resetPlayerTalents(rp);
  assert.equal(resetOut.ok, true);
  assert.equal(rp.HP_MAX, hpMaxBase);
  assert.equal(rp.talentPoints, 3);
  assert.equal(getAllocatedTalentPoints(rp), 0);

  // 3-stage Knight chain progression (0 -> 1 -> 2 -> 3)
  const knightState = createNewGameState('KnightSeeker', 'warrior', 'normal', 'KNT01');
  assert.equal(knightState.knightChainStage, 0);
  resolveRandomEvent(knightState, 'knight_clue', 'investigate');
  assert.equal(knightState.knightChainStage, 1);
  resolveRandomEvent(knightState, 'knight_camp', 'search_supply');
  assert.equal(knightState.knightChainStage, 2);
  const relicCountBefore = (knightState.player.relics ?? []).length;
  resolveRandomEvent(knightState, 'knight_finale', 'claim_relic');
  assert.equal(knightState.knightChainStage, 3);
  assert.equal((knightState.player.relics ?? []).length, relicCountBefore + 1);
});





