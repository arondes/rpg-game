import React from 'react';
import {
  Beer,
  BedDouble,
  Droplets,
  Flame,
  HelpCircle,
  ScrollText,
  Skull,
  Sparkles,
  X,
} from 'lucide-react';
import { BALANCE, CONTRACTS } from '../game/data';
import { getBountyProgress } from '../game/engine';
import type { ActiveEventModal, BountyItem, GameState } from '../game/types';

export type LocationModalKind =
  | { kind: 'inn' }
  | { kind: 'tavern'; rumor: string | null }
  | { kind: 'shrine' }
  | { kind: 'spring' }
  | { kind: 'sign'; story: string; warning: string; offers: BountyItem[] }
  | { kind: 'event'; event: ActiveEventModal; warning?: string | null }
  | { kind: 'death'; lostGold: number; droppedGear: string | null; revivePos: [number, number] }
  | { kind: 'help' };

interface LocationModalProps {
  modal: LocationModalKind;
  state: GameState;
  onClose: () => void;
  onInnRest: () => void;
  onTavernGossip: () => void;
  onSpringHeal: () => void;
  onShrineBless: () => void;
  onShrineContract: (id: 'blood' | 'arcane' | 'iron' | null) => void;
  onAcceptBounty: (offer: BountyItem) => void;
  onRefreshBounties: () => void;
  onResolveEvent: (choiceId: string) => void;
}

export const LocationModal: React.FC<LocationModalProps> = ({
  modal,
  state,
  onClose,
  onInnRest,
  onTavernGossip,
  onSpringHeal,
  onShrineBless,
  onShrineContract,
  onAcceptBounty,
  onRefreshBounties,
  onResolveEvent,
}) => {
  const hideClose = modal.kind === 'event' && !modal.event.resolvedText;

  return (
    <div className="fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-4">
      <div className="rpg-panel rounded-lg w-full max-w-xl max-h-[88vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#343c4d]">
          <div className="flex items-center gap-2 font-bold text-amber-100">
            {modal.kind === 'inn' && <BedDouble className="w-5 h-5 text-amber-400" />}
            {modal.kind === 'tavern' && <Beer className="w-5 h-5 text-yellow-400" />}
            {modal.kind === 'shrine' && <Flame className="w-5 h-5 text-violet-400" />}
            {modal.kind === 'spring' && <Droplets className="w-5 h-5 text-sky-400" />}
            {modal.kind === 'sign' && <ScrollText className="w-5 h-5 text-amber-300" />}
            {modal.kind === 'event' && <Sparkles className="w-5 h-5 text-emerald-400" />}
            {modal.kind === 'death' && <Skull className="w-5 h-5 text-rose-400" />}
            {modal.kind === 'help' && <HelpCircle className="w-5 h-5 text-sky-400" />}
            <span>
              {modal.kind === 'inn' && '边境旅馆'}
              {modal.kind === 'tavern' && '冒险者酒馆'}
              {modal.kind === 'shrine' && '古老神龛'}
              {modal.kind === 'spring' && '治疗之泉'}
              {modal.kind === 'sign' && '路牌与悬赏告示板'}
              {modal.kind === 'event' && modal.event.title}
              {modal.kind === 'death' && '险象环生 · 旅馆苏醒'}
              {modal.kind === 'help' && '灰烬边境图例与机制指南'}
            </span>
          </div>
          {!hideClose && (
            <button type="button" onClick={onClose} className="rpg-btn px-2.5 py-1 rounded text-xs">
              <X className="w-4 h-4" />
              <span>关闭</span>
            </button>
          )}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-sm text-slate-200">
          {modal.kind === 'inn' && (
            <>
              <p className="text-slate-300 leading-relaxed">
                炉火温暖明亮。老板擦着木杯笑道：“住一晚只要 {BALANCE.INN_COST} 金币，保证精力充沛、负面状态全清，还能平息 {BALANCE.INN_THREAT_REDUCTION} 点地区威胁。”
              </p>
              <div className="flex flex-wrap gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={state.player.gold < BALANCE.INN_COST}
                  onClick={onInnRest}
                  className="rpg-btn rpg-btn-primary px-4 py-2 rounded text-xs"
                >
                  <span>休息回满 HP/MP ({BALANCE.INN_COST} 金币)</span>
                </button>
                <button type="button" onClick={onClose} className="rpg-btn px-4 py-2 rounded text-xs">
                  <span>暂不休息</span>
                </button>
              </div>
            </>
          )}

          {modal.kind === 'tavern' && (
            <>
              <p className="text-slate-300 leading-relaxed">
                酒馆里坐满了风尘仆仆的猎人与拾荒者。花 {BALANCE.TAVERN_INFO_COST} 金币请一杯麦酒，总能听到值钱的情报。
              </p>
              {modal.rumor && (
                <div className="bg-[#0d1118] border border-amber-500/40 rounded p-3 text-xs text-amber-200 leading-relaxed">
                  {modal.rumor}
                </div>
              )}
              <div className="flex flex-wrap gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={state.player.gold < BALANCE.TAVERN_INFO_COST}
                  onClick={onTavernGossip}
                  className="rpg-btn rpg-btn-primary px-4 py-2 rounded text-xs"
                >
                  <span>打听边境传闻 ({BALANCE.TAVERN_INFO_COST} 金币)</span>
                </button>
                <button type="button" onClick={onClose} className="rpg-btn px-4 py-2 rounded text-xs">
                  <span>离开酒馆</span>
                </button>
              </div>
            </>
          )}

          {modal.kind === 'spring' && (
            <>
              <p className="text-slate-300 leading-relaxed">
                石缝中涌出的泉水泛着微蓝光泽，能立即恢复 {Math.round(BALANCE.SPRING_RESTORE_RATIO * 100)}% 最大 HP 与 MP（饮用后泉眼会暂时干涸）。
              </p>
              <div className="flex flex-wrap gap-2.5 pt-1">
                <button type="button" onClick={onSpringHeal} className="rpg-btn rpg-btn-primary px-4 py-2 rounded text-xs">
                  <span>掬水畅饮</span>
                </button>
                <button type="button" onClick={onClose} className="rpg-btn px-4 py-2 rounded text-xs">
                  <span>留着备用</span>
                </button>
              </div>
            </>
          )}

          {modal.kind === 'shrine' && (
            <>
              <p className="text-slate-300 leading-relaxed">
                古老神龛的符文微微闪烁。你可以接受常规赐福并回满状态，或签下一份威力强大却伴随着代价的古老契约（契约会覆盖原有契约）。
              </p>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={onShrineBless}
                  className="rpg-btn rpg-btn-primary w-full justify-between px-4 py-2.5 rounded text-xs"
                >
                  <span>接受神龛赐福（永久提升属性并全满状态）</span>
                  <span className="font-mono-num">
                    HP+{BALANCE.SHRINE_HP_BONUS} MP+{BALANCE.SHRINE_MP_BONUS} ATK+{BALANCE.SHRINE_ATK_BONUS}
                  </span>
                </button>

                {(['blood', 'arcane', 'iron'] as const).map((cid) => {
                  const c = CONTRACTS[cid];
                  return (
                    <button
                      key={cid}
                      type="button"
                      onClick={() => onShrineContract(cid)}
                      className="rpg-btn w-full justify-between px-4 py-2.5 rounded text-xs border-violet-500/50"
                    >
                      <span className="font-bold text-violet-200">签下「{c.name}」</span>
                      <span className="text-slate-300">{c.desc}</span>
                    </button>
                  );
                })}

                {state.player.contract && (
                  <button
                    type="button"
                    onClick={() => onShrineContract(null)}
                    className="rpg-btn w-full justify-center px-4 py-2 rounded text-xs"
                  >
                    <span>解除当前契约（{state.player.contract.name}）</span>
                  </button>
                )}
              </div>
            </>
          )}

          {modal.kind === 'sign' && (
            <>
              <div className="bg-[#0d1118] border border-[#343c4d] rounded p-3 space-y-1.5 text-xs">
                <div className="text-amber-200">{modal.story}</div>
                <div className="text-rose-300">{modal.warning}</div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold text-amber-200">
                    可接取悬赏（当前进行中 {state.bounties.length}/3）
                  </div>
                  <button
                    type="button"
                    disabled={state.player.gold < BALANCE.BOUNTY_REFRESH_COST}
                    onClick={onRefreshBounties}
                    className="rpg-btn px-2.5 py-1 rounded text-[11px]"
                  >
                    <span className="font-mono-num">刷新委托 ({BALANCE.BOUNTY_REFRESH_COST}G)</span>
                  </button>
                </div>
                {modal.offers.map((offer) => {
                  const already = state.bounties.some((b) =>
                    offer.target
                      ? b.target?.[0] === offer.target[0] && b.target?.[1] === offer.target[1]
                      : b.id === offer.id
                  );
                  const prog = getBountyProgress(state, offer);
                  return (
                    <div
                      key={offer.id}
                      className="flex items-center justify-between gap-3 bg-[#161b26] border border-[#323b4d] rounded p-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-amber-100">{offer.name}</div>
                        <div className="text-[11px] text-slate-300 mt-0.5">{offer.desc}</div>
                        <div className="text-[11px] text-sky-300 mt-0.5">
                          {prog.guide} · 赏金 {offer.gold}G / {offer.exp}XP
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={already || state.bounties.length >= 3}
                        onClick={() => onAcceptBounty(offer)}
                        className="rpg-btn px-3 py-1.5 rounded text-xs shrink-0"
                      >
                        {already ? '已接取' : '接取'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {modal.kind === 'event' && (
            <>
              <p className="text-slate-200 leading-relaxed">{modal.event.description}</p>
              {modal.warning && (
                <div className="bg-rose-950/50 border border-rose-500/60 rounded p-2.5 text-xs text-rose-200">
                  {modal.warning}
                </div>
              )}
              {modal.event.resolvedText ? (
                <div className="space-y-3">
                  <div className="bg-[#0d1118] border border-emerald-500/40 rounded p-3 text-xs text-emerald-200 leading-relaxed">
                    {modal.event.resolvedText}
                  </div>
                  <button type="button" onClick={onClose} className="rpg-btn rpg-btn-primary px-5 py-2 rounded text-xs">
                    <span>继续探险</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2 pt-1">
                  {modal.event.choices.map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      disabled={ch.disabled}
                      onClick={() => onResolveEvent(ch.id)}
                      className="rpg-btn w-full justify-between px-4 py-2.5 rounded text-xs text-left whitespace-normal"
                    >
                      <span className="font-semibold text-amber-100">{ch.label}</span>
                      {ch.hint && <span className="text-slate-400">{ch.hint}</span>}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}

          {modal.kind === 'death' && (
            <>
              <p className="text-rose-200 leading-relaxed">
                你在激烈的战斗中力竭倒下……路过的好心旅人将你救回最近的边境旅馆 ({modal.revivePos[0]},{modal.revivePos[1]})。
              </p>
              <div className="bg-[#0d1118] border border-rose-900/60 rounded p-3 space-y-1 text-xs">
                <div>• 苏醒后恢复 50% HP 与 30% MP，地区威胁度已清零。</div>
                {modal.lostGold > 0 && <div className="text-amber-300">• 遗失金币：{modal.lostGold} 金币。</div>}
                {modal.droppedGear ? (
                  <div className="text-rose-400">• 困难惩罚遗落装备：{modal.droppedGear}。</div>
                ) : (
                  <div className="text-slate-400">• 简单/普通难度保留全部已穿戴与背包装备。</div>
                )}
                <div className="text-emerald-400">• 好心人塞给你 1 瓶小型生命药水，保留全部等级、法术、遗物与天赋。</div>
              </div>
              <button type="button" onClick={onClose} className="rpg-btn rpg-btn-primary px-5 py-2 rounded text-xs">
                <span>重新整顿出发</span>
              </button>
            </>
          )}

          {modal.kind === 'help' && (
            <div className="space-y-3 text-xs leading-relaxed text-slate-300">
              <div>
                <div className="font-bold text-amber-200 mb-1">1. 探索与地形机制</div>
                <div>
                  地图共 10×10 格，含荒野林地、腐化沼泽、冰封峡谷、古代遗迹与灰烬焦土 5 种地形。实际踏足至少 75 格（75%）并击败灰烬王座的首领「灰烬主宰·卡洛斯」即可获胜。无伤胜利不会增加威胁度，住旅馆或祈福神龛可降低威胁度。
                </div>
              </div>
              <div>
                <div className="font-bold text-amber-200 mb-1">2. 元素反应、连击共鸣与遗物工坊</div>
                <div>
                  • 冰(冻结) + 火 = <b>融化</b>（伤害 +50%） · 中毒 + 火 = <b>引爆</b>（200% 结算剩余毒伤） · 灼烧 + 火 = <b>爆燃</b>（150% 结算剩余火伤）
                  <br />• 冰 + 雷 = <b>感电</b> / 雷 + 冰 = <b>冻结</b>（伤害 +30% 且眩晕 1 回合） · 圣光打亡灵 = <b>净化</b>（+50%）
                  <br />• 连续进攻叠加连击（3 连击 +15% 伤，5 连击 +25% 伤且破防 +1；举盾格挡不中断，未格挡受击则清零）。
                  <br />• 击败精英或探索奇遇可获得永久边境遗物；商店「分解与附魔」可提炼词条与附魔武器。
                </div>
              </div>
              <div>
                <div className="font-bold text-amber-200 mb-1">3. 快捷键一览</div>
                <div>
                  探索：WASD / 方向键移动 · F 火把 · R 重访 · B 背包 · I 状态 · K 图鉴 · L 完整日志 · M 静音 · Esc 菜单
                  <br />战斗：A 攻击 · G 格挡 · S 法术书 · U 道具栏 · 1-9 快捷施法 · T 切换目标 · R 逃跑 · L 完整日志
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
