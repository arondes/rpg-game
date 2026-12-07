import { useCallback, useEffect, useRef, useState } from 'react';
import { sfx } from './audio/sfx';
import { BattleView } from './components/BattleView';
import { InventoryModal } from './components/InventoryModal';
import { LocationModal, type LocationModalKind } from './components/LocationModal';
import { MapControlsPanel } from './components/MapControlsPanel';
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
import { SPELL_BOOK } from './game/data';
import {
  acceptBounty,
  acceptShrineContract,
  allocateTalent,
  buyShopItem,
  buyUtilityItem,
  claimEliteReward,
  createNewGameState,
  equipFromInventory,
  finalizeBattleFlee,
  finalizeBattleVictory,
  getBountyOffers,
  handlePlayerDeath,
  refreshBounties,
  refreshShopStock,
  resolveRandomEvent,
  revisitCurrentTile,
  sellInventoryItem,
  sellRecommendedItems,
  stepMove,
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
import { hasSavedGame, loadGameFromStorage, saveGameToStorage } from './game/save';
import type {
  ArmorItem,
  BattleAnimationCue,
  BountyItem,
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
  const [setupJob, setSetupJob] = useState<JobId>('warrior');
  const [setupDifficulty, setSetupDifficulty] = useState<DifficultyId>('normal');
  const [saveExists, setSaveExists] = useState<boolean>(() => hasSavedGame());

  const [gameState, setGameState] = useState<GameState | null>(null);
  const [logs, setLogs] = useState<LogMessage[]>([]);
  const [cues, setCues] = useState<BattleAnimationCue[]>([]);
  const [muted, setMuted] = useState<boolean>(() => sfx.isMuted());
  const [bgmEnabled, setBgmEnabled] = useState<boolean>(() => sfx.isBgmEnabled());
  const [battleDrawer, setBattleDrawer] = useState<'spells' | 'items'>('spells');

  // Modals
  const [showInventory, setShowInventory] = useState(false);
  const [showStatus, setShowStatus] = useState(false);
  const [showShop, setShowShop] = useState(false);
  const [locationModal, setLocationModal] = useState<LocationModalKind | null>(null);

  const victoryTimerRef = useRef<number | null>(null);
  const clearVictoryTimer = useCallback(() => {
    if (victoryTimerRef.current !== null) {
      window.clearTimeout(victoryTimerRef.current);
      victoryTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearVictoryTimer, [clearVictoryTimer]);

  const persistAutoSave = useCallback((state: GameState) => {
    if (state.battle || state.summaryMode === 'retire') return;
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
    setLogs((prev) => [...prev.slice(-120), ...newLogs]);
  }, []);

  const pushCues = useCallback((newCues: BattleAnimationCue[]) => {
    if (!newCues.length) return;
    setCues((prev) => [...prev.slice(-40), ...newCues]);
  }, []);

  const startNewGame = useCallback(
    (overrideName?: string, overrideJob?: JobId, overrideDiff?: DifficultyId) => {
      clearVictoryTimer();
      const fresh = createNewGameState(
        overrideName ?? setupName,
        overrideJob ?? setupJob,
        overrideDiff ?? setupDifficulty
      );
      setGameState(fresh);
      setLogs([
        {
          id: nextId('log'),
          text: `踏入灰烬边境！探索 75 个区域并击败 (${fresh.bossPos[0]},${fresh.bossPos[1]}) 的灰烬主宰即可获胜。`,
          tone: 'title',
        },
      ]);
      setCues([]);
      setBattleDrawer('spells');
      setShowInventory(false);
      setShowStatus(false);
      setShowShop(false);
      setLocationModal(null);
      setScreen('playing');
      persistAutoSave(fresh);
    },
    [setupName, setupJob, setupDifficulty, clearVictoryTimer, persistAutoSave]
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
    setGameState(loaded);
    setLogs([{ id: nextId('log'), text: '已读取本地存档，继续边境探索。', tone: 'good' }]);
    setCues([]);
    setBattleDrawer('spells');
    setShowInventory(false);
    setShowStatus(false);
    setShowShop(false);
    setLocationModal(null);
    setScreen('playing');
  }, [clearVictoryTimer]);

  const handleTileInteraction = useCallback(
    (state: GameState, res: ReturnType<typeof stepMove>) => {
      appendLogs(res.logs);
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
    [appendLogs, persistAutoSave]
  );

  const handleMove = useCallback(
    (dx: number, dy: number) => {
      if (!gameState || gameState.battle || screen !== 'playing') return;
      if (showInventory || showStatus || showShop || locationModal) return;
      sfx.playStep();
      const res = stepMove(gameState, dx, dy);
      if (res.logs.some((l) => l.text.includes('获得了'))) {
        sfx.playPickup();
      }
      setGameState(cloneStateForReact(gameState));
      handleTileInteraction(gameState, res);
    },
    [gameState, screen, showInventory, showStatus, showShop, locationModal, handleTileInteraction]
  );

  const handleRevisit = useCallback(() => {
    if (!gameState || gameState.battle || screen !== 'playing') return;
    if (showInventory || showStatus || showShop || locationModal) return;
    const res = revisitCurrentTile(gameState);
    setGameState(cloneStateForReact(gameState));
    handleTileInteraction(gameState, res);
  }, [gameState, screen, showInventory, showStatus, showShop, locationModal, handleTileInteraction]);

  const handleUseTorch = useCallback(() => {
    if (!gameState || gameState.battle || screen !== 'playing') return;
    if (showInventory || showStatus || showShop || locationModal) return;
    const res = useTorch(gameState);
    appendLogs(res.logs);
    if (res.ok) {
      sfx.playPickup();
      persistAutoSave(gameState);
    }
    setGameState(cloneStateForReact(gameState));
  }, [gameState, screen, showInventory, showStatus, showShop, locationModal, appendLogs, persistAutoSave]);

  const handleUseWaystone = useCallback(() => {
    if (!gameState || gameState.battle || screen !== 'playing') return;
    if (showInventory || showStatus || showShop || locationModal) return;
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
  }, [gameState, screen, showInventory, showStatus, showShop, locationModal, appendLogs, persistAutoSave]);

  // Combat Turn Flow
  const finishEnemyPhaseIfBattleContinues = useCallback(
    (state: GameState) => {
      const battle = state.battle;
      if (!battle) return;

      // Check if player already wiped all foes during player phase
      if (aliveFoes(battle).length === 0) {
        const wasElite = battle.mainEnemy.enemyType === 'elite';
        const eliteSnapshot = battle.mainEnemy;
        appendLogs(finalizeBattleVictory(state));
        sfx.playVictory();
        if (wasElite) {
          battle.eliteRewardPending = buildEliteRewardOptions(state.player, eliteSnapshot);
          setGameState(cloneStateForReact(state));
        } else {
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
        sfx.playVictory();
        if (wasElite) {
          battle.eliteRewardPending = buildEliteRewardOptions(state.player, eliteSnapshot);
          setGameState(cloneStateForReact(state));
        } else {
          setGameState(cloneStateForReact(state));
          clearVictoryTimer();
          victoryTimerRef.current = window.setTimeout(() => dismissVictory(), 750);
        }
        return;
      }

      setGameState(cloneStateForReact(state));
    },
    [appendLogs, pushCues, dismissVictory, clearVictoryTimer, persistAutoSave]
  );

  const handleBattleAttack = useCallback(() => {
    if (!gameState?.battle || gameState.battle.ended) return;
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
      const res = useConsumableItem(gameState.player, item);
      appendLogs(res.logs);
      if (!res.used) {
        setGameState(cloneStateForReact(gameState));
        return;
      }
      if (item.itemType === 'potion') {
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
      }
      finishEnemyPhaseIfBattleContinues(gameState);
    },
    [gameState, appendLogs, pushCues, finishEnemyPhaseIfBattleContinues]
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
      persistAutoSave(gameState);
      setGameState(cloneStateForReact(gameState));
      if (gameState.summaryMode === 'victory') {
        sfx.playVictory();
        setScreen('gameover');
      }
    },
    [gameState, appendLogs, persistAutoSave]
  );

  // Global keyboard handler with input focus guard
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');

      if (screen === 'title') {
        if (e.key === 'Enter' || (e.key === ' ' && !inInput)) {
          e.preventDefault();
          startNewGame();
        }
        return;
      }

      if (inInput) return;

      const key = e.key.toLowerCase();
      if (key === 'm') {
        setMuted(sfx.toggleMute());
        return;
      }

      if (e.key === 'Escape' || key === 'p') {
        e.preventDefault();
        if (showInventory) setShowInventory(false);
        else if (showStatus) setShowStatus(false);
        else if (showShop) setShowShop(false);
        else if (locationModal) {
          if (locationModal.kind === 'event' && !locationModal.event.resolvedText) {
            return;
          }
          setLocationModal(null);
        } else if (screen === 'playing') setScreen('paused');
        else if (screen === 'paused') setScreen('playing');
        return;
      }

      if (screen !== 'playing' || !gameState) return;
      if (showInventory || showStatus || showShop || locationModal) return;

      if (key === 'h') {
        setLocationModal({ kind: 'help' });
        return;
      }

      // Combat hotkeys
      if (gameState.battle && !gameState.battle.eliteRewardPending) {
        if (key === 'a') {
          e.preventDefault();
          handleBattleAttack();
        } else if (key === 'g') {
          e.preventDefault();
          handleBattleBlock();
        } else if (key === 's') {
          e.preventDefault();
          setBattleDrawer('spells');
        } else if (key === 'u') {
          e.preventDefault();
          setBattleDrawer('items');
        } else if (key === 'r') {
          e.preventDefault();
          handleBattleFlee();
        } else if (key === 't') {
          const foes = aliveFoes(gameState.battle);
          if (foes.length > 1) {
            gameState.battle.targetIndex = (gameState.battle.targetIndex + 1) % foes.length;
            setGameState(cloneStateForReact(gameState));
          }
        } else if (/^[1-9]$/.test(key)) {
          const idx = Number(key) - 1;
          const sid = gameState.player.spells[idx];
          if (sid) handleBattleSpell(sid);
        }
        return;
      }

      // Map exploration hotkeys
      if (!gameState.battle) {
        if (e.key === 'ArrowUp' || key === 'w') {
          e.preventDefault();
          handleMove(0, -1);
        } else if (e.key === 'ArrowDown' || key === 's') {
          e.preventDefault();
          handleMove(0, 1);
        } else if (e.key === 'ArrowLeft' || key === 'a') {
          e.preventDefault();
          handleMove(-1, 0);
        } else if (e.key === 'ArrowRight' || key === 'd') {
          e.preventDefault();
          handleMove(1, 0);
        } else if (key === 'r') {
          e.preventDefault();
          handleRevisit();
        } else if (key === 'f') {
          e.preventDefault();
          handleUseTorch();
        } else if (key === 'b') {
          setShowInventory(true);
        } else if (key === 'i') {
          setShowStatus(true);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    screen,
    gameState,
    showInventory,
    showStatus,
    showShop,
    locationModal,
    startNewGame,
    handleMove,
    handleRevisit,
    handleUseTorch,
    handleBattleAttack,
    handleBattleBlock,
    handleBattleFlee,
    handleBattleSpell,
  ]);

  if (screen === 'title' || !gameState) {
    return (
      <TitleScreen
        name={setupName}
        job={setupJob}
        difficulty={setupDifficulty}
        hasSave={saveExists}
        onNameChange={setSetupName}
        onJobChange={setSetupJob}
        onDifficultyChange={setSetupDifficulty}
        onStartNew={() => startNewGame()}
        onContinueSave={handleContinueSave}
      />
    );
  }

  const currentZone = zoneOf(gameState.playerPos[0], gameState.playerPos[1]);

  return (
    <div className="min-h-screen bg-[#0b0e14] text-slate-100 flex flex-col">
      <div className="w-full max-w-[1200px] mx-auto px-3 sm:px-5 py-3 flex-1 flex flex-col gap-3">
        <TopHudBar
          state={gameState}
          muted={muted}
          bgmEnabled={bgmEnabled}
          onToggleMute={() => setMuted(sfx.toggleMute())}
          onToggleBgm={() => setBgmEnabled(sfx.toggleBgm())}
          onOpenHelp={() => setLocationModal({ kind: 'help' })}
          onOpenPause={() => setScreen('paused')}
          onQuickSave={() => {
            if (saveGameToStorage(gameState)) {
              setSaveExists(true);
              sfx.playPickup();
              appendLogs([{ id: nextId('log'), text: '进度已保存到本地浏览器。', tone: 'good' }]);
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
            onChangeDrawer={setBattleDrawer}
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
            onDismissVictory={() => {
              dismissVictory();
              persistAutoSave(gameState);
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
              sfx.playHeal();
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
              setLocationModal(null);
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
            setGameState(cloneStateForReact(gameState));
            setScreen('playing');
          }}
          onSave={() => {
            if (saveGameToStorage(gameState)) {
              setSaveExists(true);
              sfx.playPickup();
              appendLogs([{ id: nextId('log'), text: '进度已保存到本地。', tone: 'good' }]);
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
    </div>
  );
}

