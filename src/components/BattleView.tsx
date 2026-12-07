import React, { useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  Flame,
  Footprints,
  FlaskConical,
  Shield,
  Sparkles,
  Swords,
  Trophy,
} from 'lucide-react';
import { BattleCanvas } from '../canvas/BattleCanvas';
import {
  aliveFoes,
  describeStatusEffect,
  getPhysicalDamageRange,
  getSpellCooldownLeft,
  getSpellDetailLines,
  getSpellMpCost,
  getSpellRole,
  hasElementReaction,
} from '../game/combat';
import { BALANCE, ELEMENT_NAMES, ENEMY_TRAITS, SPELL_BOOK } from '../game/data';
import type {
  BattleAnimationCue,
  BattleContext,
  EliteRewardOption,
  LogMessage,
  PlayerState,
  PotionItem,
  ScrollItem,
  SpellId,
  ZoneId,
} from '../game/types';

interface BattleViewProps {
  player: PlayerState;
  zone: ZoneId;
  battle: BattleContext;
  cues: BattleAnimationCue[];
  logs: LogMessage[];
  drawer?: 'spells' | 'items';
  onChangeDrawer?: (d: 'spells' | 'items') => void;
  onAttack: () => void;
  onBlock: () => void;
  onCastSpell: (spellId: SpellId) => void;
  onUseConsumable: (item: PotionItem | ScrollItem) => void;
  onFlee: () => void;
  onSelectTarget: (aliveIdx: number) => void;
  onClaimEliteReward: (opt: EliteRewardOption) => void;
  onDismissVictory?: () => void;
}

const TONE_CLASS: Record<LogMessage['tone'], string> = {
  normal: 'text-slate-200',
  good: 'text-emerald-400',
  bad: 'text-rose-400',
  warn: 'text-amber-300',
  gold: 'text-yellow-300 font-medium',
  mp: 'text-sky-300',
  xp: 'text-cyan-300',
  title: 'text-amber-200 font-semibold',
  dim: 'text-slate-400',
};

export const BattleView: React.FC<BattleViewProps> = ({
  player,
  zone,
  battle,
  cues,
  logs,
  drawer: controlledDrawer,
  onChangeDrawer,
  onAttack,
  onBlock,
  onCastSpell,
  onUseConsumable,
  onFlee,
  onSelectTarget,
  onClaimEliteReward,
  onDismissVictory,
}) => {
  const [internalDrawer, setInternalDrawer] = useState<'spells' | 'items'>('spells');
  const drawer = controlledDrawer ?? internalDrawer;
  const setDrawer = (next: 'spells' | 'items') => {
    setInternalDrawer(next);
    onChangeDrawer?.(next);
  };
  const logEndRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [logs.length]);

  const totalConsumableUnits =
    player.inventory.potions.reduce((sum, p) => sum + (p.quantity ?? 1), 0) +
    player.inventory.scrolls.reduce((sum, s) => sum + (s.quantity ?? 1), 0);

  const foes = aliveFoes(battle);
  const targetFoe = foes[Math.min(battle.targetIndex, Math.max(0, foes.length - 1))] ?? battle.mainEnemy;
  const [dmin, dmax] = getPhysicalDamageRange(player);

  return (
    <div className="space-y-3">
      {/* Main Combat Stage + Enemy Roster */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
        <div className="lg:col-span-8 space-y-2.5">
          {/* Pixel Battle Stage */}
          <div className="relative">
            <BattleCanvas
              job={player.job}
              zone={zone}
              battle={battle}
              cues={cues}
              onSelectTarget={onSelectTarget}
            />
            <div className="absolute top-2.5 left-2.5 bg-[#0d1118]/90 border border-[#473c2d] px-2.5 py-1 rounded text-xs font-mono-num text-amber-200">
              第 {battle.roundNo} 回合
            </div>
            {foes.length > 1 && (
              <div className="absolute top-2.5 right-2.5 bg-[#0d1118]/90 border border-[#473c2d] px-2.5 py-1 rounded text-xs text-slate-300">
                点击画布或右侧卡片切换目标 [T]
              </div>
            )}
          </div>

          {/* Command Deck */}
          {battle.eliteRewardPending ? (
            <div className="rpg-panel rounded-lg p-4 border-amber-500">
              <div className="flex items-center gap-2 text-amber-200 font-bold text-base mb-1">
                <Trophy className="w-5 h-5 text-yellow-400" />
                <span>精英首领已击败！挑选一份额外战利品</span>
              </div>
              <div className="text-xs text-slate-300 mb-3">三选一加入背包：</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {battle.eliteRewardPending.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onClaimEliteReward(opt)}
                    className="rpg-btn flex-col items-start p-3 rounded text-left border-amber-500/60 hover:border-amber-300 whitespace-normal"
                  >
                    <div className="font-bold text-amber-100 text-sm">{opt.label}</div>
                    <div className="text-xs text-slate-300 mt-1">{opt.detail}</div>
                  </button>
                ))}
              </div>
            </div>
          ) : battle.ended ? (
            <div className="rpg-panel rounded-lg p-4 border-emerald-500/70 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-bold text-emerald-300 text-sm">✦ 战斗胜利！</div>
                <div className="text-xs text-slate-300 mt-0.5">战利品与经验已入囊中，正在返回边境地图…</div>
              </div>
              {onDismissVictory && (
                <button
                  type="button"
                  onClick={onDismissVictory}
                  className="rpg-btn rpg-btn-primary px-4 py-2 rounded text-xs"
                >
                  <span>立即返回地图</span>
                </button>
              )}
            </div>
          ) : (
            <div className="rpg-panel rounded-lg p-3.5 space-y-3">
              {/* Primary Action Row */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onAttack}
                  disabled={battle.ended}
                  className="rpg-btn rpg-btn-primary px-4 py-2 rounded text-sm"
                >
                  <Swords className="w-4 h-4" />
                  <span>物理攻击 [A]</span>
                  <span className="font-mono-num text-xs text-amber-200">
                    ({dmin}-{dmax})
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onBlock}
                  disabled={battle.ended}
                  title="减伤 50%，并反击积攒敌人破防槽 +1（坚韧 Lv.6 反击伤害）"
                  className="rpg-btn px-3.5 py-2 rounded text-sm border-sky-500/50 text-sky-100"
                >
                  <Shield className="w-4 h-4 text-sky-400" />
                  <span>举盾格挡 [G]</span>
                </button>

                <button
                  type="button"
                  onClick={() => setDrawer('spells')}
                  className={`rpg-btn px-3.5 py-2 rounded text-sm ${
                    drawer === 'spells' ? 'border-amber-400 bg-[#252d3f] text-amber-200' : ''
                  }`}
                >
                  <Sparkles className="w-4 h-4 text-violet-300" />
                  <span>法术书 ({player.spells.length}) [S]</span>
                </button>

                <button
                  type="button"
                  onClick={() => setDrawer('items')}
                  className={`rpg-btn px-3.5 py-2 rounded text-sm ${
                    drawer === 'items' ? 'border-amber-400 bg-[#252d3f] text-amber-200' : ''
                  }`}
                >
                  <FlaskConical className="w-4 h-4 text-emerald-400" />
                  <span>
                    道具 ({totalConsumableUnits}) [U]
                  </span>
                </button>

                {foes.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onSelectTarget((battle.targetIndex + 1) % foes.length)}
                    className="rpg-btn px-3 py-2 rounded text-xs"
                  >
                    <Crosshair className="w-3.5 h-3.5 text-amber-300" />
                    <span>切换目标 [T]</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onFlee}
                  disabled={battle.ended}
                  className="rpg-btn px-3 py-2 rounded text-xs ml-auto border-rose-800/70 text-rose-200"
                >
                  <Footprints className="w-3.5 h-3.5" />
                  <span>逃跑 [R]</span>
                </button>
              </div>

              {/* Spells or Items Sub-Deck */}
              {drawer === 'spells' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2 max-h-[210px] overflow-y-auto pr-1">
                  {player.spells.map((sid, idx) => {
                    const spec = SPELL_BOOK[sid];
                    const mpCost = getSpellMpCost(sid, player);
                    const cdLeft = BALANCE.SPELL_COOLDOWN_ENABLED
                      ? getSpellCooldownLeft(player, sid, battle.roundNo)
                      : 0;
                    const cantAfford = player.MP < mpCost;
                    const disabled = battle.ended || cdLeft > 0 || cantAfford;
                    const dmgEff = spec.effects.find((e) => e.type === 'DAMAGE');
                    const elem = dmgEff?.element;
                    const reactionReady = elem && targetFoe ? hasElementReaction(targetFoe, elem) : false;
                    const details = getSpellDetailLines(sid, player);

                    return (
                      <button
                        key={sid}
                        type="button"
                        disabled={disabled}
                        onClick={() => onCastSpell(sid)}
                        className={`text-left p-2.5 rounded border transition-colors cursor-pointer ${
                          disabled
                            ? 'bg-[#111520] border-[#282f3f] opacity-55 cursor-not-allowed'
                            : reactionReady
                            ? 'bg-amber-950/45 border-amber-400 hover:bg-amber-900/50'
                            : 'bg-[#171c28] border-[#394154] hover:border-sky-400'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs font-bold">
                          <span className="text-slate-100 truncate">
                            {idx < 9 ? `[${idx + 1}] ` : ''}
                            {spec.name}
                          </span>
                          <span className="font-mono-num text-sky-300 shrink-0">
                            {cdLeft > 0 ? `冷却 ${cdLeft}T` : `${mpCost} MP`}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-300 mt-1 truncate">
                          {details[0] ?? getSpellRole(sid)}
                        </div>
                        {reactionReady && elem && (
                          <div className="flex items-center gap-1 text-[11px] text-amber-300 font-semibold mt-0.5">
                            <Flame className="w-3 h-3 shrink-0" />
                            <span>可触发{ELEMENT_NAMES[elem]}元素反应！</span>
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[210px] overflow-y-auto pr-1">
                  {player.inventory.potions.length === 0 && player.inventory.scrolls.length === 0 ? (
                    <div className="text-xs text-slate-400 py-3">背包里暂无可用药水或卷轴。</div>
                  ) : (
                    <>
                      {player.inventory.potions.map((pot) => (
                        <button
                          key={pot.itemId}
                          type="button"
                          disabled={battle.ended}
                          onClick={() => onUseConsumable(pot)}
                          className="rpg-btn justify-between px-3 py-2 rounded text-xs text-left"
                        >
                          <span className="font-semibold text-emerald-200">
                            {pot.name}
                            {(pot.quantity ?? 1) > 1 ? ` ×${pot.quantity}` : ''}
                          </span>
                          <span className="font-mono-num text-slate-300">
                            +{pot.healValue} {pot.effect}
                          </span>
                        </button>
                      ))}
                      {player.inventory.scrolls.map((sc) => (
                        <button
                          key={sc.itemId}
                          type="button"
                          disabled={battle.ended}
                          onClick={() => onUseConsumable(sc)}
                          className="rpg-btn justify-between px-3 py-2 rounded text-xs text-left"
                        >
                          <span className="font-semibold text-violet-200">
                            {sc.name}
                            {(sc.quantity ?? 1) > 1 ? ` ×${sc.quantity}` : ''}
                          </span>
                          <span className="text-slate-300">研习法术</span>
                        </button>
                      ))}
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Column: Enemy Stat Cards, Active Player Effects, Combat Log */}
        <div className="lg:col-span-4 space-y-3">
          {/* Enemies Card */}
          <div className="rpg-panel rounded-lg p-3.5 space-y-2.5">
            <div className="text-xs font-bold text-amber-200">敌方情报</div>
            {foes.map((foe, idx) => {
              const isTarget = foe === targetFoe;
              const trait = ENEMY_TRAITS[foe.traitKey];
              const hpPct = Math.max(0, Math.min(100, (foe.HP / Math.max(1, foe.HP_MAX)) * 100));
              return (
                <div
                  key={foe.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectTarget(idx)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') onSelectTarget(idx);
                  }}
                  className={`p-2.5 rounded border cursor-pointer transition-colors ${
                    isTarget
                      ? 'bg-amber-950/35 border-amber-400'
                      : 'bg-[#0e121a] border-[#2e3748] hover:border-slate-500'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-100">
                      {foe.isBoss
                        ? '【最终首领】'
                        : foe.enemyType === 'elite'
                        ? '【精英】'
                        : foe.enemyType === 'rare'
                        ? '【稀有】'
                        : ''}
                      {foe.name} <span className="font-mono-num text-slate-400">Lv.{foe.level}</span>
                    </span>
                    <span className="font-mono-num text-rose-300">
                      {foe.HP}/{foe.HP_MAX}
                    </span>
                  </div>

                  {/* HP bar */}
                  <div className="h-2 bg-[#080a0f] rounded-sm overflow-hidden border border-rose-950 mt-1.5">
                    <div className="h-full bg-rose-500 transition-all duration-150" style={{ width: `${hpPct}%` }} />
                  </div>

                  {/* Stagger & Trait */}
                  <div className="flex flex-wrap items-center justify-between gap-1 mt-1.5 text-[11px]">
                    <span className="text-slate-400">
                      特性：{trait?.name ?? '普通'}{foe.isUndead ? ' · 亡灵' : ''}
                    </span>
                    {foe.vulnerableTurns > 0 ? (
                      <span className="text-amber-300 font-bold">
                        破绽脆弱！({foe.vulnerableTurns}T)
                      </span>
                    ) : (
                      <span className="font-mono-num text-amber-200/80">
                        破防槽 {foe.stagger}/{BALANCE.STAGGER_THRESHOLD}
                      </span>
                    )}
                  </div>

                  {foe.intent && (
                    <div className="mt-1.5 text-[11px] text-amber-200 bg-[#161c28] border border-[#323a4d] rounded px-2 py-1">
                      下回合意图：{foe.intent.text}
                    </div>
                  )}

                  {foe.effects.length > 0 && (
                    <div className="mt-1.5 text-[11px] text-sky-300 leading-snug">
                      状态：{foe.effects.map((ef) => describeStatusEffect(ef)).join(' · ')}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Player Active Effects */}
          {player.effects.length > 0 && (
            <div className="rpg-panel rounded-lg p-3 text-xs">
              <div className="font-bold text-sky-200 mb-1">自身战斗状态</div>
              <div className="text-[11px] text-slate-300 space-y-0.5">
                {player.effects.map((ef, i) => (
                  <div key={`${ef.name}_${i}`}>{describeStatusEffect(ef)}</div>
                ))}
              </div>
            </div>
          )}

          {/* Combat Log */}
          <div className="rpg-panel rounded-lg p-3.5">
            <div className="text-xs font-bold text-slate-300 mb-2">战斗实况</div>
            <div className="overflow-y-auto max-h-[220px] space-y-1 pr-1 text-xs leading-relaxed">
              {logs.slice(-30).map((entry) => (
                <div key={entry.id} className={TONE_CLASS[entry.tone]}>
                  {entry.text}
                </div>
              ))}
              <div ref={logEndRef} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
