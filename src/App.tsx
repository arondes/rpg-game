import { useCallback, useEffect, useRef, useState } from 'react';
import { sfx } from './audio/sfx';
import { BattleView } from './components/BattleView';
import { CodexModal } from './components/CodexModal';
import { InventoryModal } from './components/InventoryModal';
import { LocationModal, type LocationModalKind } from './components/LocationModal';
import { LogModal } from './components/LogModal';
import { MapControlsPanel } from './components/MapControlsPanel';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ShopModal } from './components/ShopModal';
import { StatusModal } from './components/StatusModal';
import { SummaryModal } from './components/SummaryModal';
import { TitleScreen } from './components/TitleScreen';
import { TopHudBar } from './components/TopHudBar';
import { WorldCanvas } from './canvas/WorldCanvas';
import {
  aliveFoes,
  attemptFleeBattle,
  buildEliteRewardOptions,
  executePlayerAttack,
  executePlayerBlock,
  executePlayerSpell,
  nextId,
  resolveEndRound,
  useConsumableItem,
} from './game/combat';
import {
  loadCodex,
  recordEnemyDefeated,
  recordEnemySeen,
  saveCodex,
  syncCodexFromGameState,
} from './game/codex';
import { SPELL_BOOK } from './game/data';
import {
  acceptBounty,
  acceptShrineContract,
  allocateTalent,
  buyShopItem,
  buyUtilityItem,
  claimEliteReward,
  createNewGameState,
  dismantleInventoryItem,
  enchantWeaponElement,
  equipFromInventory,
  finalizeBattleFlee,
  finalizeBattleVictory,
  getBountyOffers,
  handlePlayerDeath,
  makeLog,
  refreshBounties,
  refreshShopStock,
  resetPlayerTalents,
  resolveRandomEvent,
  revisitCurrentTile,
  sellInventoryItem,
  sellRecommendedItems,
  stampLog,
  stepMove,
  transferAffixToEquipped,
  unequipSlot,
  upgradeEquippedItem,
  useInnRest,
  useShrineBlessing,
  useSpringHeal,
  useTavernGossip,
  useTorch,
  useWaystone,
  zoneOf,
} from './game/engine';
import { SAVE_VERSION, hasSavedGame, loadGameFromStorage, saveGameToStorage } from './game/save';
import type {
  ArmorItem,
  BattleAnimationCue,
  BountyItem,
  CodexData,
  DifficultyId,
  EliteRewardOption,
  GameItem,
  GameState,
  JobId,
  LogMessage,
  PotionItem,
  ScrollItem,
  SpellId,
  WeaponItem,
} from './game/types';

type ScreenMode = 'title' | 'playing' | 'paused' | 'gameover';

const TITLE_PREFS_KEY = 'ashen_frontier_title_prefs_v1';

function loadTitlePrefs(): { job: JobId; difficulty: DifficultyId } {
  try {
    const raw = window.localStorage.getItem(TITLE_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { job?: unknown; difficulty?: unknown };
      const job: JobId = parsed.job === 'mage' ? 'mage' : 'warrior';
      const difficulty: DifficultyId =
        parsed.difficulty === 'easy' || parsed.difficulty === 'hard' || parsed.difficulty === 'normal'
          ? parsed.difficulty
          : 'normal';
      return { job, difficulty };
    }
  } catch {
    // Ignore storage read errors
  }
  return { job: 'warrior', difficulty: 'normal' };
}

function cloneStateForReact(state: GameState): GameState {
  return {
    ...state,
    player: { ...state.player },
    battle: state.battle ? { ...state.battle } : null,
  };
}

export default function App() {
  const [screen, setScreen] = useState<ScreenMode>('title');
  const [setupName, setSetupName] = useState('');
  const [setupSeed, setSetupSeed] = useState('');
  const [setupJob, setSetupJob] = useState<JobId>(() => loadTitlePrefs().job);
  const [setupDifficulty, setSetupDifficulty] = useState<DifficultyId>(() => loadTitlePrefs().difficulty);
  const [saveExists, setSaveExists] = useState<boolean>(() => hasSavedGame());

  useEffect(() => {
    try {
      window.localStorage.setItem(
        TITLE_PREFS_KEY,
        JSON.stringify({ job: setupJob, difficulty: setupDifficulty })
      );
    } catch {
      // Ignore storage write errors
    }
  }, [setupJob, setupDifficulty]);

  const [gameState, setGameState] = useState<GameState | null>(null);
  const [logs, setLogs] = useState<LogMessage[]>([]);
  const [cues, setCues] = useState<BattleAnimationCue[]>([]);
  const [codex, setCodex] = useState<CodexData>(() => loadCodex());
  const [muted, setMuted] = useState<boolean>(() => sfx.isMuted());
  const [bgmEnabled, setBgmEnabled] = useState<boolean>(() => sfx.isBgmEnabled());
  const [battleDrawer, setBattleDrawer] = useState<'spells' | 'items'>('spells');
  const [battleFocus, setBattleFocus] = useState<'attack' | 'spells' | 'items'>('attack');
  const [spellFocusSeq, setSpellFocusSeq] = useState(0);

  // Modals
  const [showInventory, setShowInventory] = useState(false);
  const [showStatus, setShowStatus] = useState(false);
  const [showShop, setShowShop] = useState(false);
  const [showCodex, setShowCodex] = useState(false);
  const [showLogs, setShowLogs] = useState(false);
  const [locationModal, setLocationModal] = useState<LocationModalKind | null>(null);

  const logsRef = useRef<LogMessage[]>([]);
  const codexRef = useRef<CodexData>(codex);
  codexRef.current = codex;
  const playRootRef = useRef<HTMLDivElement | null>(null);
  const focusPlayRoot = useCallback(() => {
    window.requestAnimationFrame(() => {
      playRootRef.current?.focus({ preventScroll: true });
    });
  }, []);

  const victoryTimerRef = useRef<number | null>(null);
  const clearVictoryTimer = useCallback(() => {
    if (victoryTimerRef.current !== null) {
      window.clearTimeout(victoryTimerRef.current);
      victoryTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearVictoryTimer, [clearVictoryTimer]);

  const syncCodex = useCallback(
    (state: GameState, opts?: { seenBattle?: boolean; defeatedBattle?: boolean }) => {
      let cur = codexRef.current;
      let changed = false;

      if (opts?.seenBattle && state.battle) {
        for (const f of [state.battle.mainEnemy, ...state.battle.escorts]) {
          const r = recordEnemySeen(cur, f.name);
          cur = r.codex;
          changed = changed || r.changed;
        }
      }
      if (opts?.defeatedBattle && state.battle) {
        for (const f of [state.battle.mainEnemy, ...state.battle.escorts]) {
          const r = recordEnemyDefeated(cur, f.name);
          cur = r.codex;
          changed = changed || r.changed;
        }
      }

      const synced = syncCodexFromGameState(cur, state);
      cur = synced.codex;
      changed = changed || synced.changed;

      if (changed) {
        codexRef.current = cur;
        setCodex(cur);
        saveCodex(cur);
      }
    },
    []
  );

  const persistAutoSave = useCallback((state: GameState) => {
    if (state.battle || state.summaryMode === 'retire') return;
    state.recentLogs = logsRef.current.slice(-200);
    if (saveGameToStorage(state)) {
      setSaveExists(true);
    }
  }, []);

  const dismissVictory = useCallback(() => {
    clearVictoryTimer();
    setGameState((prev) => {
      if (!prev || !prev.battle || prev.battle.eliteRewardPending) return prev;
      return { ...prev, battle: null };
    });
  }, [clearVictoryTimer]);

  // Transition to gameover victory screen outside setState updaters once battle clears
  useEffect(() => {
    if (screen === 'playing' && gameState && !gameState.battle && gameState.summaryMode === 'victory') {
      setScreen('gameover');
    }
  }, [screen, gameState]);

  // Sync document.body.dataset.state & procedural BGM
  useEffect(() => {
    document.body.dataset.state = screen;
    if (screen === 'playing' && bgmEnabled && !muted) {
      sfx.startBgm();
    } else {
      sfx.stopBgm();
    }
  }, [screen, bgmEnabled, muted]);

  const appendLogs = useCallback((newLogs: LogMessage[]) => {
    if (!newLogs.length) return;
    const stamped = newLogs.map((l) => stampLog(l));
    const next = [...logsRef.current.slice(-400), ...stamped];
    logsRef.current = next;
    setLogs(next);
  }, []);

  const pushCues = useCallback((newCues: BattleAnimationCue[]) => {
    if (!newCues.length) return;
    setCues((prev) => [...prev.slice(-40), ...newCues]);
  }, []);

  const startNewGame = useCallback(
    (overrideName?: string, overrideJob?: JobId, overrideDiff?: DifficultyId, overrideSeed?: string) => {
      clearVictoryTimer();
      const fresh = createNewGameState(
        overrideName ?? setupName,
        overrideJob ?? setupJob,
        overrideDiff ?? setupDifficulty,
        overrideSeed ?? setupSeed
      );
      const intro = [
        makeLog(
          `踏入灰烬边境！探索 75 个区域并击败 (${fresh.bossPos[0]},${fresh.bossPos[1]}) 的灰烬主宰即可获胜。`,
          'title',
          'system'
        ),
      ];
      logsRef.current = intro;
      setLogs(intro);
      setGameState(fresh);
      setCues([]);
      setBattleDrawer('spells');
      setBattleFocus(fresh.player.job === 'mage' ? 'spells' : 'attack');
      setShowInventory(false);
      setShowStatus(false);
      setShowShop(false);
      setShowCodex(false);
      setShowLogs(false);
      setLocationModal(null);
      setScreen('playing');
      syncCodex(fresh);
      persistAutoSave(fresh);
      focusPlayRoot();
    },
    [setupName, setupSeed, setupJob, setupDifficulty, clearVictoryTimer, persistAutoSave, syncCodex, focusPlayRoot]
  );

  // Support ?autostart=1 for automated verification
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1' && screen === 'title') {
      startNewGame();
    }
  }, [screen, startNewGame]);

  const handleContinueSave = useCallback(() => {
    clearVictoryTimer();
    const loaded = loadGameFromStorage();
    if (!loaded) {
      setSaveExists(false);
      return;
    }
    const restoredLogs = [
      ...(loaded.recentLogs ?? []).map((l) => stampLog(l)),
      makeLog('已读取本地存档，继续边境探索。', 'good', 'system'),
      ...(loaded.futureVersion
        ? [
            makeLog(
              `检测到更高版本存档 (v${loaded.futureVersion} > v${SAVE_VERSION})，已启用只读保护，避免覆盖原有高版本数据。`,
              'warn',
              'system'
            ),
          ]
        : []),
    ].slice(-400);
    logsRef.current = restoredLogs;
    setLogs(restoredLogs);
    setGameState(loaded);
    setCues([]);
    setBattleDrawer('spells');
    setBattleFocus(loaded.player.job === 'mage' ? 'spells' : 'attack');
    setShowInventory(false);
    setShowStatus(false);
    setShowShop(false);
    setShowCodex(false);
    setShowLogs(false);
    setLocationModal(null);
    setScreen(loaded.summaryMode === 'victory' ? 'gameover' : 'playing');
    syncCodex(loaded);
    focusPlayRoot();
  }, [clearVictoryTimer, syncCodex, focusPlayRoot]);

  const handleTileInteraction = useCallback(
    (state: GameState, res: ReturnType<typeof stepMove>) => {
      appendLogs(res.logs);
      if (res.kind === 'battle' && state.battle) {
        setBattleDrawer('spells');
        setBattleFocus(state.player.job === 'mage' ? 'spells' : 'attack');
        if (state.player.job === 'mage') {
          setSpellFocusSeq((n) => n + 1);
        }
        syncCodex(state, { seenBattle: true });
      } else {
        syncCodex(state);
      }
      if (res.kind === 'shop') setShowShop(true);
      else if (res.kind === 'inn') setLocationModal({ kind: 'inn' });
      else if (res.kind === 'tavern') setLocationModal({ kind: 'tavern', rumor: null });
      else if (res.kind === 'shrine') setLocationModal({ kind: 'shrine' });
      else if (res.kind === 'spring') setLocationModal({ kind: 'spring' });
      else if (res.kind === 'sign') {
        setLocationModal({
          kind: 'sign',
          story: res.story,
          warning: res.warning,
          offers: getBountyOffers(state),
        });
      } else if (res.kind === 'event') {
        setLocationModal({ kind: 'event', event: res.event, warning: null });
      }
      if (state.summaryMode === 'victory') {
        sfx.playVictory();
        setScreen('gameover');
      }
      persistAutoSave(state);
    },
    [appendLogs, persistAutoSave, syncCodex]
  );

  const handleMove = useCallback(
    (dx: number, dy: number) => {
      if (!gameState || gameState.battle || screen !== 'playing') return;
      if (showInventory || showStatus || showShop || showCodex || showLogs || locationModal) return;
      sfx.playStep();
      const res = stepMove(gameState, dx, dy);
      if (res.logs.some((l) => l.text.includes('获得了'))) {
        sfx.playPickup();
      }
      setGameState(cloneStateForReact(gameState));
      handleTileInteraction(gameState, res);
    },
    [gameState, screen, showInventory, showStatus, showShop, showCodex, showLogs, locationModal, handleTileInteraction]
  );

  const handleRevisit = useCallback(() => {
    if (!gameState || gameState.battle || screen !== 'playing') return;
    if (showInventory || showStatus || showShop || showCodex || showLogs || locationModal) return;
    const res = revisitCurrentTile(gameState);
    setGameState(cloneStateForReact(gameState));
    handleTileInteraction(gameState, res);
  }, [gameState, screen, showInventory, showStatus, showShop, showCodex, showLogs, locationModal, handleTileInteraction]);

  const handleUseTorch = useCallback(() => {
    if (!gameState || gameState.battle || screen !== 'playing') return;
    if (showInventory || showStatus || showShop || showCodex || showLogs || locationModal) return;
    const res = useTorch(gameState);
    appendLogs(res.logs);
    if (res.ok) {
      sfx.playPickup();
      persistAutoSave(gameState);
    }
    setGameState(cloneStateForReact(gameState));
  }, [gameState, screen, showInventory, showStatus, showShop, showCodex, showLogs, locationModal, appendLogs, persistAutoSave]);

  const handleUseWaystone = useCallback(() => {
    if (!gameState || gameState.battle || screen !== 'playing') return;
    if (showInventory || showStatus || showShop || showCodex || showLogs || locationModal) return;
    const res = useWaystone(gameState);
    appendLogs(res.logs);
    if (res.ok) {
      sfx.playSpell('lightning');
      persistAutoSave(gameState);
      if (gameState.summaryMode === 'victory') {
        sfx.playVictory();
        setScreen('gameover');
      }
    }
    setGameState(cloneStateForReact(gameState));
  }, [gameState, screen, showInventory, showStatus, showShop, showCodex, showLogs, locationModal, appendLogs, persistAutoSave]);

  // Combat Turn Flow
  const finishEnemyPhaseIfBattleContinues = useCallback(
    (state: GameState) => {
      const battle = state.battle;
      if (!battle) return;

      // If player already died during their own phase (e.g. spiked thorns), resolve defeat immediately
      if (state.player.HP <= 0) {
        sfx.playDefeat();
        const death = handlePlayerDeath(state);
        appendLogs(death.logs);
        persistAutoSave(state);
        setGameState(cloneStateForReact(state));
        setLocationModal({
          kind: 'death',
          lostGold: death.lostGold,
          droppedGear: death.droppedGear,
          revivePos: death.revivePos,
        });
        return;
      }

      // Check if player already wiped all foes during player phase
      if (aliveFoes(battle).length === 0) {
        const wasElite = battle.mainEnemy.enemyType === 'elite';
        const eliteSnapshot = battle.mainEnemy;
        appendLogs(finalizeBattleVictory(state));
        syncCodex(state, { defeatedBattle: true });
        sfx.playVictory();
        if (wasElite) {
          battle.eliteRewardPending = buildEliteRewardOptions(state.player, eliteSnapshot);
          setGameState(cloneStateForReact(state));
        } else {
          persistAutoSave({ ...state, battle: null });
          setGameState(cloneStateForReact(state));
          clearVictoryTimer();
          victoryTimerRef.current = window.setTimeout(() => dismissVictory(), 750);
        }
        return;
      }

      const endRes = resolveEndRound(state.player, battle);
      appendLogs(endRes.logs);
      pushCues(endRes.cues);

      // Play SFX for enemy phase cues
      for (const c of endRes.cues) {
        if (c.kind === 'hit' || c.kind === 'dot') sfx.playHit();
        else if (c.kind === 'spell') sfx.playSpell(c.element);
        else if (c.kind === 'heal') sfx.playHeal();
      }

      if (state.player.HP <= 0) {
        sfx.playDefeat();
        const death = handlePlayerDeath(state);
        appendLogs(death.logs);
        persistAutoSave(state);
        setGameState(cloneStateForReact(state));
        setLocationModal({
          kind: 'death',
          lostGold: death.lostGold,
          droppedGear: death.droppedGear,
          revivePos: death.revivePos,
        });
        return;
      }

      if (aliveFoes(battle).length === 0) {
        const wasElite = battle.mainEnemy.enemyType === 'elite';
        const eliteSnapshot = battle.mainEnemy;
        appendLogs(finalizeBattleVictory(state));
        syncCodex(state, { defeatedBattle: true });
        sfx.playVictory();
        if (wasElite) {
          battle.eliteRewardPending = buildEliteRewardOptions(state.player, eliteSnapshot);
          setGameState(cloneStateForReact(state));
        } else {
          persistAutoSave({ ...state, battle: null });
          setGameState(cloneStateForReact(state));
          clearVictoryTimer();
          victoryTimerRef.current = window.setTimeout(() => dismissVictory(), 750);
        }
        return;
      }

      setGameState(cloneStateForReact(state));
    },
    [appendLogs, pushCues, dismissVictory, clearVictoryTimer, persistAutoSave, syncCodex]
  );

  const handleBattleAttack = useCallback(() => {
    if (!gameState?.battle || gameState.battle.ended) return;
    setBattleFocus('attack');
    const out = executePlayerAttack(gameState.player, gameState.battle);
    appendLogs(out.logs);
    pushCues(out.cues);
    if (out.cues.some((c) => c.isCrit)) sfx.playCrit();
    else if (out.cues.some((c) => c.kind === 'stagger')) sfx.playStagger();
    else sfx.playSlash();

    if (out.consumedTurn) {
      finishEnemyPhaseIfBattleContinues(gameState);
    } else {
      setGameState(cloneStateForReact(gameState));
    }
  }, [gameState, appendLogs, pushCues, finishEnemyPhaseIfBattleContinues]);

  const handleBattleBlock = useCallback(() => {
    if (!gameState?.battle || gameState.battle.ended) return;
    const out = executePlayerBlock(gameState.player);
    appendLogs(out.logs);
    pushCues(out.cues);
    sfx.playBlock();
    finishEnemyPhaseIfBattleContinues(gameState);
  }, [gameState, appendLogs, pushCues, finishEnemyPhaseIfBattleContinues]);

  const handleBattleSpell = useCallback(
    (spellId: SpellId) => {
      if (!gameState?.battle || gameState.battle.ended) return;
      setBattleFocus('spells');
      const out = executePlayerSpell(gameState.player, gameState.battle, spellId);
      appendLogs(out.logs);
      pushCues(out.cues);
      if (!out.consumedTurn) {
        setGameState(cloneStateForReact(gameState));
        return;
      }
      const spec = SPELL_BOOK[spellId];
      const dmgEff = spec.effects.find((e) => e.type === 'DAMAGE');
      if (dmgEff) sfx.playSpell(dmgEff.element);
      else sfx.playHeal();
      finishEnemyPhaseIfBattleContinues(gameState);
    },
    [gameState, appendLogs, pushCues, finishEnemyPhaseIfBattleContinues]
  );

  const handleBattleConsumable = useCallback(
    (item: PotionItem | ScrollItem) => {
      if (!gameState?.battle || gameState.battle.ended) return;
      const hpBefore = gameState.player.HP;
      const res = useConsumableItem(gameState.player, item);
      appendLogs(res.logs);
      if (!res.used) {
        setGameState(cloneStateForReact(gameState));
        return;
      }
      if (item.itemType === 'potion') {
        const healed = Math.max(0, gameState.player.HP - hpBefore);
        gameState.battle.healingDone = (gameState.battle.healingDone ?? 0) + healed;
        sfx.playHeal();
        pushCues([
          {
            id: nextId('cue'),
            actor: 'player',
            actorIndex: 0,
            target: 'player',
            targetIndex: 0,
            kind: 'heal',
            value: item.healValue,
          },
        ]);
      } else {
        sfx.playPickup();
        syncCodex(gameState);
      }
      finishEnemyPhaseIfBattleContinues(gameState);
    },
    [gameState, appendLogs, pushCues, finishEnemyPhaseIfBattleContinues, syncCodex]
  );

  const handleBattleFlee = useCallback(() => {
    if (!gameState?.battle || gameState.battle.ended) return;
    const out = attemptFleeBattle(gameState.player);
    appendLogs(out.logs);
    if (out.fled) {
      appendLogs(finalizeBattleFlee(gameState));
      persistAutoSave(gameState);
      setGameState(cloneStateForReact(gameState));
    } else {
      finishEnemyPhaseIfBattleContinues(gameState);
    }
  }, [gameState, appendLogs, finishEnemyPhaseIfBattleContinues, persistAutoSave]);

  const handleClaimEliteReward = useCallback(
    (opt: EliteRewardOption) => {
      if (!gameState) return;
      sfx.playPickup();
      appendLogs(claimEliteReward(gameState, opt));
      gameState.battle = null;
      syncCodex(gameState);
      persistAutoSave(gameState);
      setGameState(cloneStateForReact(gameState));
      if (gameState.summaryMode === 'victory') {
        sfx.playVictory();
        setScreen('gameover');
      }
    },
    [gameState, appendLogs, persistAutoSave, syncCodex]
  );

  // Global keyboard handler backed by ref + capture phase so initial arrows & IME WASD work reliably
  const keyHandlerRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyHandlerRef.current = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target as HTMLElement | null;
    const inInput = Boolean(
      target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
    );

    if (screen === 'title') {
      if (inInput && e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        target?.blur();
        return;
      }
      const focusedButton = target?.closest('button') as HTMLButtonElement | null;
      if (focusedButton && !focusedButton.hasAttribute('data-start')) {
        return;
      }
      if ((e.key === 'Enter' && !e.isComposing) || ((e.key === ' ' || e.code === 'Space') && !inInput)) {
        e.preventDefault();
        startNewGame();
      }
      return;
    }

    if (inInput) return;

    const key = e.key.toLowerCase();
    const code = e.code;
    if (key === 'm' || code === 'KeyM') {
      setMuted(sfx.toggleMute());
      return;
    }

    if (e.key === 'Escape' || code === 'Escape' || key === 'p' || code === 'KeyP') {
      e.preventDefault();
      if (showInventory) {
        setShowInventory(false);
        focusPlayRoot();
      } else if (showStatus) {
        setShowStatus(false);
        focusPlayRoot();
      } else if (showShop) {
        setShowShop(false);
        focusPlayRoot();
      } else if (showCodex) {
        setShowCodex(false);
        focusPlayRoot();
      } else if (showLogs) {
        setShowLogs(false);
        focusPlayRoot();
      } else if (locationModal) {
        if (locationModal.kind === 'event' && !locationModal.event.resolvedText) {
          return;
        }
        setLocationModal(null);
        focusPlayRoot();
      } else if (screen === 'playing') setScreen('paused');
      else if (screen === 'paused') {
        setScreen('playing');
        focusPlayRoot();
      }
      return;
    }

    if (screen !== 'playing' || !gameState) return;
    if (showInventory || showStatus || showShop || showCodex || showLogs || locationModal) return;

    if (key === 'h' || code === 'KeyH') {
      setLocationModal({ kind: 'help' });
      return;
    }
    if (key === 'k' || code === 'KeyK') {
      syncCodex(gameState);
      setShowCodex(true);
      return;
    }
    if (key === 'l' || code === 'KeyL') {
      setShowLogs(true);
      return;
    }

    // Combat hotkeys
    if (gameState.battle && !gameState.battle.eliteRewardPending) {
      if (key === 'a' || code === 'KeyA') {
        e.preventDefault();
        handleBattleAttack();
      } else if (key === 'g' || code === 'KeyG') {
        e.preventDefault();
        handleBattleBlock();
      } else if (key === 's' || code === 'KeyS') {
        e.preventDefault();
        setBattleDrawer('spells');
        setBattleFocus('spells');
        setSpellFocusSeq((n) => n + 1);
      } else if (key === 'u' || code === 'KeyU') {
        e.preventDefault();
        setBattleDrawer('items');
        setBattleFocus('items');
      } else if (key === 'r' || code === 'KeyR') {
        e.preventDefault();
        handleBattleFlee();
      } else if (key === 't' || code === 'KeyT') {
        const foes = aliveFoes(gameState.battle);
        if (foes.length > 1) {
          gameState.battle.targetIndex = (gameState.battle.targetIndex + 1) % foes.length;
          setGameState(cloneStateForReact(gameState));
        }
      } else if (/^[1-9]$/.test(key) || /^Digit[1-9]$/.test(code)) {
        const idx = (/^[1-9]$/.test(key) ? Number(key) : Number(code.slice(5))) - 1;
        const sid = gameState.player.spells[idx];
        if (sid) handleBattleSpell(sid);
      }
      return;
    }

    // Map exploration hotkeys (support both Arrow keys and WASD even under IME)
    if (!gameState.battle) {
      if (e.key === 'ArrowUp' || code === 'ArrowUp' || key === 'w' || code === 'KeyW') {
        e.preventDefault();
        handleMove(0, -1);
      } else if (e.key === 'ArrowDown' || code === 'ArrowDown' || key === 's' || code === 'KeyS') {
        e.preventDefault();
        handleMove(0, 1);
      } else if (e.key === 'ArrowLeft' || code === 'ArrowLeft' || key === 'a' || code === 'KeyA') {
        e.preventDefault();
        handleMove(-1, 0);
      } else if (e.key === 'ArrowRight' || code === 'ArrowRight' || key === 'd' || code === 'KeyD') {
        e.preventDefault();
        handleMove(1, 0);
      } else if (key === 'r' || code === 'KeyR') {
        e.preventDefault();
        handleRevisit();
      } else if (key === 'f' || code === 'KeyF') {
        e.preventDefault();
        handleUseTorch();
      } else if (key === 'b' || code === 'KeyB') {
        setShowInventory(true);
      } else if (key === 'i' || code === 'KeyI') {
        setShowStatus(true);
      }
    }
  };

  useEffect(() => {
    const listener = (e: KeyboardEvent) => keyHandlerRef.current(e);
    window.addEventListener('keydown', listener, true);
    return () => window.removeEventListener('keydown', listener, true);
  }, []);

  if (screen === 'title' || !gameState) {
    return (
      <>
        <TitleScreen
          name={setupName}
          seed={setupSeed}
          job={setupJob}
          difficulty={setupDifficulty}
          hasSave={saveExists}
          onNameChange={setSetupName}
          onSeedChange={setSetupSeed}
          onJobChange={setSetupJob}
          onDifficultyChange={setSetupDifficulty}
          onStartNew={() => startNewGame()}
          onContinueSave={handleContinueSave}
        />
        <OfflineIndicator />
      </>
    );
  }

  const currentZone = zoneOf(gameState.playerPos[0], gameState.playerPos[1]);

  return (
    <div ref={playRootRef} tabIndex={-1} className="min-h-screen bg-[#0b0e14] text-slate-100 flex flex-col outline-none">
      <div className="w-full max-w-[1200px] mx-auto px-3 sm:px-5 py-3 flex-1 flex flex-col gap-3">
        <TopHudBar
          state={gameState}
          muted={muted}
          bgmEnabled={bgmEnabled}
          onToggleMute={() => setMuted(sfx.toggleMute())}
          onToggleBgm={() => setBgmEnabled(sfx.toggleBgm())}
          onOpenCodex={() => {
            syncCodex(gameState);
            setShowCodex(true);
          }}
          onOpenHelp={() => setLocationModal({ kind: 'help' })}
          onOpenPause={() => setScreen('paused')}
          onQuickSave={() => {
            if (gameState.futureVersion && gameState.futureVersion > SAVE_VERSION) {
              appendLogs([
                makeLog(
                  `已阻止保存：当前存档来自更高版本 (v${gameState.futureVersion})，避免覆盖原有存档。`,
                  'warn',
                  'system'
                ),
              ]);
              return;
            }
            gameState.recentLogs = logsRef.current.slice(-200);
            if (saveGameToStorage(gameState)) {
              setSaveExists(true);
              sfx.playPickup();
              appendLogs([makeLog('进度已保存到本地浏览器。', 'good', 'system')]);
            }
          }}
        />

        {/* Primary Stage: Combat or 10x10 World Map */}
        {gameState.battle ? (
          <BattleView
            player={gameState.player}
            zone={currentZone}
            battle={gameState.battle}
            cues={cues}
            logs={logs}
            drawer={battleDrawer}
            focusTarget={battleFocus}
            spellFocusSeq={spellFocusSeq}
            onChangeDrawer={(next) => {
              setBattleDrawer(next);
              setBattleFocus(next);
              if (next === 'spells') {
                setSpellFocusSeq((n) => n + 1);
              }
            }}
            onAttack={handleBattleAttack}
            onBlock={handleBattleBlock}
            onCastSpell={handleBattleSpell}
            onUseConsumable={handleBattleConsumable}
            onFlee={handleBattleFlee}
            onSelectTarget={(idx) => {
              if (!gameState.battle) return;
              gameState.battle.targetIndex = idx;
              setGameState(cloneStateForReact(gameState));
            }}
            onClaimEliteReward={handleClaimEliteReward}
            onOpenLogs={() => setShowLogs(true)}
            onDismissVictory={() => {
              const nextSnap =
                gameState.battle && !gameState.battle.eliteRewardPending
                  ? { ...gameState, battle: null }
                  : gameState;
              dismissVictory();
              persistAutoSave(nextSnap);
            }}
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start flex-1">
            <div className="lg:col-span-7 flex flex-col items-center gap-2">
              <WorldCanvas
                map={gameState.map}
                playerPos={gameState.playerPos}
                job={gameState.player.job}
                bounties={gameState.bounties}
                bossPos={gameState.bossPos}
                bossDefeated={gameState.bossDefeated}
                onMove={handleMove}
                onRevisit={handleRevisit}
              />
              <div className="w-full max-w-[580px] text-[11px] text-slate-400 flex flex-wrap items-center justify-between gap-2 px-1">
                <span>点击相邻格或按 WASD/方向键移动</span>
                <span>红点：灰烬王座 · 红/金骷髅：敌/精英 · 宝箱 · 商店/旅馆/酒馆/神龛</span>
              </div>
            </div>
            <div className="lg:col-span-5">
              <MapControlsPanel
                state={gameState}
                logs={logs}
                onMove={handleMove}
                onRevisit={handleRevisit}
                onOpenInventory={() => setShowInventory(true)}
                onOpenStatus={() => setShowStatus(true)}
                onOpenLogs={() => setShowLogs(true)}
                onUseTorch={handleUseTorch}
                onUseWaystone={handleUseWaystone}
              />
            </div>
          </div>
        )}
      </div>

      {/* Modals */}
      {showInventory && (
        <InventoryModal
          player={gameState.player}
          onClose={() => setShowInventory(false)}
          onEquipItem={(item: WeaponItem | ArmorItem) => {
            const res = equipFromInventory(gameState.player, item);
            appendLogs(res.logs);
            if (res.ok) {
              sfx.playPickup();
              syncCodex(gameState);
              persistAutoSave(gameState);
            }
            setGameState(cloneStateForReact(gameState));
          }}
          onUnequipSlot={(slot) => {
            const res = unequipSlot(gameState.player, slot);
            appendLogs(res.logs);
            if (res.ok) persistAutoSave(gameState);
            setGameState(cloneStateForReact(gameState));
          }}
          onUseConsumable={(item) => {
            const res = useConsumableItem(gameState.player, item);
            appendLogs(res.logs);
            if (res.used) {
              if (item.itemType === 'scroll') {
                sfx.playPickup();
                syncCodex(gameState);
              } else {
                sfx.playHeal();
              }
              persistAutoSave(gameState);
            }
            setGameState(cloneStateForReact(gameState));
          }}
        />
      )}

      {showStatus && (
        <StatusModal
          player={gameState.player}
          onClose={() => setShowStatus(false)}
          onAllocateTalent={(key) => {
            const res = allocateTalent(gameState.player, key);
            appendLogs(res.logs);
            if (res.ok) {
              sfx.playPickup();
              persistAutoSave(gameState);
            }
            setGameState(cloneStateForReact(gameState));
          }}
          onResetTalents={() => {
            const res = resetPlayerTalents(gameState.player);
            appendLogs(res.logs);
            if (res.ok) {
              sfx.playPickup();
              persistAutoSave(gameState);
            }
            setGameState(cloneStateForReact(gameState));
          }}
        />
      )}

      {showShop && (
        <ShopModal
          state={gameState}
          onClose={() => setShowShop(false)}
          onBuy={(tpl, customPrice) => {
            const res = buyShopItem(gameState.player, tpl, customPrice);
            appendLogs(res.logs);
            if (res.ok) {
              sfx.playPickup();
              syncCodex(gameState);
              persistAutoSave(gameState);
            }
            setGameState(cloneStateForReact(gameState));
          }}
          onRefreshShop={() => {
            const res = refreshShopStock(gameState);
            appendLogs(res.logs);
            if (res.ok) {
              sfx.playPickup();
              persistAutoSave(gameState);
            }
            setGameState(cloneStateForReact(gameState));
          }}
          onBuyUtility={(kind) => {
            const res = buyUtilityItem(gameState, kind);
            appendLogs(res.logs);
            if (res.ok) {
              sfx.playPickup();
              persistAutoSave(gameState);
            }
            setGameState(cloneStateForReact(gameState));
          }}
          onUpgradeGear={(slot) => {
            const res = upgradeEquippedItem(gameState.player, slot);
            appendLogs(res.logs);
            if (res.ok) {
              sfx.playCrit();
              persistAutoSave(gameState);
            }
            setGameState(cloneStateForReact(gameState));
          }}
          onDismantleItem={(item) => {
            const res = dismantleInventoryItem(gameState.player, item);
            appendLogs(res.logs);
            if (res.ok) {
              sfx.playStagger();
              persistAutoSave(gameState);
            }
            setGameState(cloneStateForReact(gameState));
          }}
          onTransferAffix={(affixId, slot) => {
            const res = transferAffixToEquipped(gameState.player, affixId, slot);
            appendLogs(res.logs);
            if (res.ok) {
              sfx.playCrit();
              persistAutoSave(gameState);
            }
            setGameState(cloneStateForReact(gameState));
          }}
          onEnchantWeapon={(element) => {
            const res = enchantWeaponElement(gameState.player, element);
            appendLogs(res.logs);
            if (res.ok) {
              sfx.playSpell(element);
              persistAutoSave(gameState);
            }
            setGameState(cloneStateForReact(gameState));
          }}
          onSell={(item: GameItem, sellAll = false) => {
            const res = sellInventoryItem(gameState.player, item, sellAll);
            appendLogs(res.logs);
            if (res.ok) {
              sfx.playPickup();
              persistAutoSave(gameState);
            }
            setGameState(cloneStateForReact(gameState));
          }}
          onSellRecommended={() => {
            const res = sellRecommendedItems(gameState.player);
            appendLogs(res.logs);
            if (res.count > 0) {
              sfx.playPickup();
              persistAutoSave(gameState);
            }
            setGameState(cloneStateForReact(gameState));
          }}
        />
      )}

      {showCodex && <CodexModal codex={codex} onClose={() => setShowCodex(false)} />}

      {showLogs && <LogModal logs={logs} onClose={() => setShowLogs(false)} />}

      {locationModal && (
        <LocationModal
          modal={locationModal}
          state={gameState}
          onClose={() => setLocationModal(null)}
          onInnRest={() => {
            const res = useInnRest(gameState);
            appendLogs(res.logs);
            if (res.ok) {
              sfx.playHeal();
              setLocationModal(null);
              persistAutoSave(gameState);
            }
            setGameState(cloneStateForReact(gameState));
          }}
          onTavernGossip={() => {
            const res = useTavernGossip(gameState);
            appendLogs(res.logs);
            if (res.ok && res.rumor) {
              sfx.playPickup();
              setLocationModal({ kind: 'tavern', rumor: res.rumor });
              persistAutoSave(gameState);
            }
            setGameState(cloneStateForReact(gameState));
          }}
          onSpringHeal={() => {
            appendLogs(useSpringHeal(gameState));
            sfx.playHeal();
            setLocationModal(null);
            persistAutoSave(gameState);
            setGameState(cloneStateForReact(gameState));
          }}
          onShrineBless={() => {
            const res = useShrineBlessing(gameState);
            appendLogs(res.logs);
            sfx.playHeal();
            setLocationModal(null);
            persistAutoSave(gameState);
            setGameState(cloneStateForReact(gameState));
          }}
          onShrineContract={(id) => {
            appendLogs(acceptShrineContract(gameState, id));
            sfx.playSpell('shadow');
            setLocationModal(null);
            persistAutoSave(gameState);
            setGameState(cloneStateForReact(gameState));
          }}
          onAcceptBounty={(offer: BountyItem) => {
            const res = acceptBounty(gameState, offer);
            appendLogs(res.logs);
            if (res.ok) {
              sfx.playPickup();
              persistAutoSave(gameState);
            }
            setGameState(cloneStateForReact(gameState));
          }}
          onRefreshBounties={() => {
            if (locationModal.kind !== 'sign') return;
            const res = refreshBounties(gameState);
            appendLogs(res.logs);
            if (res.ok) {
              sfx.playPickup();
              setLocationModal({ ...locationModal, offers: res.offers });
              persistAutoSave(gameState);
            }
            setGameState(cloneStateForReact(gameState));
          }}
          onResolveEvent={(choiceId) => {
            if (locationModal.kind !== 'event') return;
            const out = resolveRandomEvent(gameState, locationModal.event.eventId, choiceId);
            appendLogs(out.logs);
            if (out.blockedByBag) {
              setLocationModal({
                kind: 'event',
                event: locationModal.event,
                warning: out.logs[0]?.text ?? '背包已满！',
              });
              setGameState(cloneStateForReact(gameState));
              return;
            }
            if (out.triggerMirrorBattle) {
              setBattleDrawer('spells');
              setBattleFocus(gameState.player.job === 'mage' ? 'spells' : 'attack');
              if (gameState.player.job === 'mage') setSpellFocusSeq((n) => n + 1);
              setLocationModal(null);
              syncCodex(gameState, { seenBattle: true });
              setGameState(cloneStateForReact(gameState));
              return;
            }
            setLocationModal({
              kind: 'event',
              event: { ...locationModal.event, resolvedText: out.resolvedText },
              warning: null,
            });
            persistAutoSave(gameState);
            setGameState(cloneStateForReact(gameState));
            if (gameState.summaryMode === 'victory') {
              sfx.playVictory();
              setLocationModal(null);
              setScreen('gameover');
            }
          }}
        />
      )}

      {(screen === 'paused' || screen === 'gameover') && (
        <SummaryModal
          mode={screen === 'paused' ? 'pause' : gameState.summaryMode ?? 'retire'}
          state={gameState}
          onResume={() => {
            gameState.summaryMode = null;
            persistAutoSave(gameState);
            setGameState(cloneStateForReact(gameState));
            setScreen('playing');
          }}
          onSave={() => {
            if (gameState.futureVersion && gameState.futureVersion > SAVE_VERSION) {
              appendLogs([
                makeLog(
                  `已阻止保存：当前存档来自更高版本 (v${gameState.futureVersion})，避免覆盖原有存档。`,
                  'warn',
                  'system'
                ),
              ]);
              setScreen('playing');
              return;
            }
            gameState.recentLogs = logsRef.current.slice(-200);
            if (saveGameToStorage(gameState)) {
              setSaveExists(true);
              sfx.playPickup();
              appendLogs([makeLog('进度已保存到本地。', 'good', 'system')]);
              setScreen('playing');
            }
          }}
          onRetire={() => {
            gameState.summaryMode = 'retire';
            setGameState(cloneStateForReact(gameState));
            setScreen('gameover');
          }}
          onBackToTitle={() => {
            clearVictoryTimer();
            setSaveExists(hasSavedGame());
            setScreen('title');
          }}
          onPlayAgain={() => startNewGame()}
        />
      )}
      <OfflineIndicator />
    </div>
  );
}

