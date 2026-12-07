import test from 'node:test';
import assert from 'node:assert/strict';

import {
  activeSets,
  addEffect,
  addEnemyStagger,
  applyElementToPlayer,
  attemptFleeBattle,
  createCoreBoss,
  createEnemy,
  createItemFromTemplate,
  createStatusEffect,
  executeEnemyIntent,
  executePlayerAttack,
  executePlayerBlock,
  executePlayerSpell,
  getCritRate,
  hasKind,
  planEnemyIntent,
  processEffects,
  resolveElementReaction,
  setupEscortsForElite,
  takePlayerDamage,
  useConsumableItem,
} from './combat';
import { BALANCE, GAME_CONSTANTS, ITEM_TEMPLATES, SPELL_BOOK } from './data';
import { EquipPreview, canAddItemToInventory, sellAdvice, summarizeSellAdvice } from './equipPreview';
import {
  acceptBounty,
  addItemToPlayerInventory,
  allocateTalent,
  buyUtilityItem,
  checkAndClaimCompletedBounties,
  createNewGameState,
  createPlayer,
  createTargetBounty,
  evaluateVictoryProgress,
  finalizeBattleVictory,
  gainPlayerExp,
  generateMap,
  getForgeUpgradeCost,
  getShopPrice,
  getVictoryThreshold,
  handlePlayerDeath,
  initiateEnemyEncounter,
  refreshShopStock,
  resolveRandomEvent,
  sellInventoryItem,
  upgradeEquippedItem,
  useTorch,
  useWaystone,
  zoneOf,
} from './engine';
import { deserializeGameState, serializeGameState } from './save';
import { MapTileType, type ArmorItem, type PotionItem, type WeaponItem } from './types';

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

  // Target bounty auto-completion
  const offer = createTargetBounty(state, new Set());
  assert.ok(offer !== null && offer.target !== undefined);
  acceptBounty(state, offer!);
  const [tx, ty] = offer!.target!;
  state.map.baseGrid[ty][tx] = MapTileType.EMPTY;
  const goldBefore = state.player.gold;
  checkAndClaimCompletedBounties(state);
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


