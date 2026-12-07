import React from 'react';
import { Flame, PlusCircle, Sparkles, UserCheck, X } from 'lucide-react';
import {
  activeSets,
  getCritMultiplier,
  getSpellDetailLines,
  getSpellMpCost,
  getSpellRole,
} from '../game/combat';
import { JOB_NAMES, SPELL_BOOK, TALENT_INFO } from '../game/data';
import { EquipPreview } from '../game/equipPreview';
import type { PlayerState, TalentKey } from '../game/types';

interface StatusModalProps {
  player: PlayerState;
  onClose: () => void;
  onAllocateTalent: (key: TalentKey) => void;
}

export const StatusModal: React.FC<StatusModalProps> = ({ player, onClose, onAllocateTalent }) => {
  const snap = EquipPreview.snapshot(player);
  const sets = activeSets(player);
  const critMult = Math.round(getCritMultiplier(player) * 100);

  return (
    <div className="fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-4">
      <div className="rpg-panel rounded-lg w-full max-w-5xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#343c4d]">
          <div className="flex items-center gap-2 font-bold text-amber-100">
            <UserCheck className="w-5 h-5 text-sky-400" />
            <span>
              {player.name} · Lv.{player.level} {JOB_NAMES[player.job]}
            </span>
          </div>
          <button type="button" onClick={onClose} className="rpg-btn px-2.5 py-1 rounded text-xs">
            <X className="w-4 h-4" />
            <span>关闭</span>
          </button>
        </div>

        <div className="p-5 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Core Combat Attributes + Talents */}
          <div className="lg:col-span-6 space-y-4">
            <div className="bg-[#0d1118] border border-[#343c4d] rounded-lg p-3.5">
              <div className="text-xs font-bold text-amber-200 mb-2">战斗面板</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div className="flex justify-between bg-[#141923] px-2.5 py-1.5 rounded">
                  <span className="text-slate-400">总攻击 / 普攻</span>
                  <span className="font-mono-num text-amber-200">
                    {snap.atk} ({snap.dmgMin}-{snap.dmgMax})
                  </span>
                </div>
                <div className="flex justify-between bg-[#141923] px-2.5 py-1.5 rounded">
                  <span className="text-slate-400">总防御力</span>
                  <span className="font-mono-num text-sky-300">{snap.defense}</span>
                </div>
                <div className="flex justify-between bg-[#141923] px-2.5 py-1.5 rounded">
                  <span className="text-slate-400">暴击率 / 暴伤</span>
                  <span className="font-mono-num text-yellow-300">
                    {Math.round(snap.crit * 100)}% / {critMult}%
                  </span>
                </div>
                <div className="flex justify-between bg-[#141923] px-2.5 py-1.5 rounded">
                  <span className="text-slate-400">闪避率</span>
                  <span className="font-mono-num text-emerald-300">{Math.round(snap.dodge * 100)}%</span>
                </div>
                <div className="flex justify-between bg-[#141923] px-2.5 py-1.5 rounded">
                  <span className="text-slate-400">吸血 / 反伤</span>
                  <span className="font-mono-num text-rose-300">
                    {Math.round(snap.lifesteal * 100)}% / {Math.round(snap.thorns * 100)}%
                  </span>
                </div>
                <div className="flex justify-between bg-[#141923] px-2.5 py-1.5 rounded">
                  <span className="text-slate-400">每回合回蓝</span>
                  <span className="font-mono-num text-sky-300">+{snap.mpRegen} MP</span>
                </div>
              </div>

              {player.contract && (
                <div className="mt-2.5 pt-2 border-t border-[#252d3c] text-xs text-amber-300 flex items-center gap-1.5">
                  <Flame className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  <span>
                    已签契约「{player.contract.name}」：{player.contract.desc}
                  </span>
                </div>
              )}

              {sets.length > 0 && (
                <div className="mt-2 text-xs text-emerald-300">
                  激活套装：{sets.map((s) => `${s.name}（${s.desc}）`).join('；')}
                </div>
              )}
            </div>

            {/* Talent Tree */}
            <div className="bg-[#0d1118] border border-[#343c4d] rounded-lg p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-amber-200">冒险者天赋 ({TALENT_INFO.length}系)</span>
                <span className="font-mono-num text-emerald-400">可用天赋点：{player.talentPoints}</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {TALENT_INFO.map((t) => (
                  <div
                    key={t.key}
                    className="flex flex-col justify-between gap-2 bg-[#141923] border border-[#2a3346] rounded p-2.5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs font-bold text-slate-100">
                        <span>{t.title}</span>
                        <span className="font-mono-num text-amber-300">Lv.{player.talents[t.key] ?? 0}</span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1 leading-relaxed">{t.desc}</div>
                    </div>
                    <button
                      type="button"
                      disabled={player.talentPoints <= 0}
                      onClick={() => onAllocateTalent(t.key)}
                      className="rpg-btn px-2.5 py-1 rounded text-xs w-full justify-center"
                    >
                      <PlusCircle className="w-3.5 h-3.5 text-emerald-400" />
                      <span>强化</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Spellbook */}
          <div className="lg:col-span-6 bg-[#0d1118] border border-[#343c4d] rounded-lg p-3.5 flex flex-col">
            <div className="flex items-center gap-1.5 text-xs font-bold text-violet-200 mb-2.5">
              <Sparkles className="w-4 h-4 text-violet-400" />
              <span>已掌握法术 ({player.spells.length})</span>
            </div>

            <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
              {player.spells.map((sid) => {
                const sp = SPELL_BOOK[sid];
                const cost = getSpellMpCost(sid, player);
                const details = getSpellDetailLines(sid, player);
                return (
                  <div key={sid} className="bg-[#141923] border border-[#2a3346] rounded p-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-100">{sp.name}</span>
                      <span className="font-mono-num text-sky-300">
                        {cost} MP{sp.cooldown ? ` · 冷却 ${sp.cooldown}T` : ''}
                      </span>
                    </div>
                    <div className="text-[11px] text-amber-200/90 mt-0.5">{getSpellRole(sid)}</div>
                    {details.map((line, i) => (
                      <div key={i} className="text-[11px] text-slate-400 mt-0.5">
                        {line}
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
