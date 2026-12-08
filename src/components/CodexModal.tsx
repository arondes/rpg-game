import React, { useMemo, useState } from 'react';
import { BookOpen, CheckCircle2, Lock, Search, Shield, Skull, Sparkles, Swords, Trophy, X } from 'lucide-react';
import { getAllCodexCatalog, getCodexMilestones } from '../game/codex';
import {
  BALANCE,
  ELEMENT_NAMES,
  ENEMY_ELEMENT,
  ENEMY_RESISTS,
  ENEMY_TRAITS,
  JOB_NAMES,
  SPELL_BOOK,
  UNDEAD_ENEMIES,
  describeSpecial,
  traitForName,
} from '../game/data';
import { getSpellRole } from '../game/combat';
import type { CodexData } from '../game/types';

interface CodexModalProps {
  codex: CodexData;
  onClose: () => void;
}

type CodexTab = 'enemies' | 'gear' | 'spells' | 'milestones';

const TIER_LABEL: Record<'common' | 'rare' | 'elite' | 'boss', string> = {
  common: '普通魔物',
  rare: '稀有魔物',
  elite: '精英首领',
  boss: '终焉主宰',
};

const TIER_TONE: Record<'common' | 'rare' | 'elite' | 'boss', string> = {
  common: 'text-slate-300',
  rare: 'text-sky-300',
  elite: 'text-amber-300',
  boss: 'text-rose-400',
};

export const CodexModal: React.FC<CodexModalProps> = ({ codex, onClose }) => {
  const [tab, setTab] = useState<CodexTab>('enemies');
  const [query, setQuery] = useState('');

  const catalog = useMemo(() => getAllCodexCatalog(), []);
  const milestones = useMemo(() => getCodexMilestones(codex), [codex]);

  const seenEnemiesCount = catalog.enemies.filter((e) => Boolean(codex.enemies[e.name])).length;
  const totalGearCount =
    catalog.weapons.length + catalog.armors.length + catalog.potions.length + catalog.scrolls.length;
  const discoveredGearCount = codex.items.length;
  const discoveredSpellsCount = codex.spells.length;
  const unlockedMilestones = milestones.filter((m) => m.unlocked).length;

  const q = query.trim().toLowerCase();

  return (
    <div className="fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-4">
      <div className="rpg-panel rounded-lg w-full max-w-5xl max-h-[88vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-[#343c4d]">
          <div>
            <div className="flex items-center gap-2 font-bold text-amber-100">
              <BookOpen className="w-5 h-5 text-amber-400" />
              <span>灰烬边境图鉴</span>
            </div>
            <div className="text-xs text-slate-400 mt-0.5 font-mono-num">
              魔物 {seenEnemiesCount}/{catalog.enemies.length} · 物品 {discoveredGearCount}/{totalGearCount} · 套装{' '}
              {codex.sets.length}/{catalog.sets.length} · 法术 {discoveredSpellsCount}/{catalog.spells.length} · 里程碑{' '}
              {unlockedMilestones}/{milestones.length}
            </div>
          </div>
          <button type="button" onClick={onClose} className="rpg-btn px-2.5 py-1 rounded text-xs shrink-0">
            <X className="w-4 h-4" />
            <span>关闭</span>
          </button>
        </div>

        {/* Navigation + Search */}
        <div className="px-5 py-3 border-b border-[#2a3142] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['enemies', `魔物 (${seenEnemiesCount}/${catalog.enemies.length})`],
                ['gear', `装备与套装 (${discoveredGearCount}/${totalGearCount})`],
                ['spells', `战技与法术 (${discoveredSpellsCount}/${catalog.spells.length})`],
                ['milestones', `里程碑 (${unlockedMilestones}/${milestones.length})`],
              ] as Array<[CodexTab, string]>
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={`rpg-btn px-3 py-1.5 rounded text-xs ${
                  tab === k ? 'border-amber-400 bg-[#252d3f] text-amber-200' : ''
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {tab !== 'milestones' && (
            <div className="relative w-full sm:w-auto sm:min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="筛选名称或属性..."
                className="w-full bg-[#0d1118] border border-[#323b4e] rounded pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
              />
            </div>
          )}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {tab === 'enemies' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {catalog.enemies
                .filter((e) => !q || e.name.toLowerCase().includes(q) || TIER_LABEL[e.tier].includes(q))
                .map((entry) => {
                  const rec = codex.enemies[entry.name];
                  const unlocked = Boolean(rec);
                  const traitKey = traitForName(entry.name);
                  const trait = ENEMY_TRAITS[traitKey];
                  const elem = ENEMY_ELEMENT[entry.name] ?? trait?.element ?? null;
                  const resists = ENEMY_RESISTS[entry.name];
                  const resistText = resists
                    ? Object.entries(resists)
                        .map(([ek, ratio]) => {
                          const label = ELEMENT_NAMES[ek as keyof typeof ELEMENT_NAMES] ?? ek;
                          return ratio! < 1
                            ? `抗${label}${Math.round((1 - ratio!) * 100)}%`
                            : `弱${label}+${Math.round((ratio! - 1) * 100)}%`;
                        })
                        .join(' · ')
                    : '';

                  return (
                    <div
                      key={entry.name}
                      className={`p-3 rounded border ${
                        unlocked ? 'bg-[#141923] border-[#313a4d]' : 'bg-[#0d1017] border-[#222836] opacity-75'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-1.5 font-bold min-w-0">
                          {unlocked ? (
                            <Skull className={`w-3.5 h-3.5 shrink-0 ${TIER_TONE[entry.tier]}`} />
                          ) : (
                            <Lock className="w-3.5 h-3.5 shrink-0 text-slate-500" />
                          )}
                          <span className={unlocked ? 'text-slate-100 truncate' : 'text-slate-500'}>
                            {unlocked ? entry.name : '未知魔物 ???'}
                          </span>
                        </div>
                        <span className={`shrink-0 ${TIER_TONE[entry.tier]}`}>{TIER_LABEL[entry.tier]}</span>
                      </div>

                      {unlocked ? (
                        <div className="mt-1.5 space-y-1 text-[11px] text-slate-300">
                          <div>
                            特性：{trait?.name ?? '普通'}
                            {elem ? ` · ${ELEMENT_NAMES[elem]}系` : ''}
                            {UNDEAD_ENEMIES.has(entry.name) ? ' · 亡灵' : ''}
                          </div>
                          {resistText && <div className="text-sky-300">{resistText}</div>}
                          <div className="font-mono-num text-slate-400">
                            遭遇 {rec.seen} 次 · 击杀 {rec.defeated} 次
                          </div>
                        </div>
                      ) : (
                        <div className="mt-1.5 text-[11px] text-slate-500">在边境遭遇该目标后解锁情报。</div>
                      )}
                    </div>
                  );
                })}
            </div>
          )}

          {tab === 'gear' && (
            <div className="space-y-5">
              {/* Sets Overview */}
              <div>
                <div className="text-xs font-bold text-amber-200 mb-2">
                  套装共鸣录 ({codex.sets.length}/{catalog.sets.length})
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {catalog.sets.map((s) => {
                    const activeEver = codex.sets.includes(s.id);
                    return (
                      <div
                        key={s.id}
                        className={`p-3 rounded border text-xs ${
                          activeEver ? 'bg-[#151b26] border-emerald-500/45' : 'bg-[#0e121a] border-[#272f3f]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-amber-100">{s.name}套装 (2/2)</span>
                          <span className={activeEver ? 'text-emerald-400' : 'text-slate-500'}>
                            {activeEver ? '曾激活' : '未激活'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-300 mt-1">{s.desc}</div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Weapons */}
              <div>
                <div className="flex items-center gap-1.5 text-xs font-bold text-rose-200 mb-2">
                  <Swords className="w-3.5 h-3.5 text-rose-400" />
                  <span>武器名录 ({catalog.weapons.filter((w) => codex.items.includes(w.name)).length}/{catalog.weapons.length})</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                  {catalog.weapons
                    .filter((w) => !q || w.name.toLowerCase().includes(q))
                    .map((w) => {
                      const unlocked = codex.items.includes(w.name);
                      const elem = 'element' in w && w.element ? ELEMENT_NAMES[w.element] : null;
                      return (
                        <div
                          key={w.name}
                          className={`p-2.5 rounded border text-xs ${
                            unlocked ? 'bg-[#141923] border-[#313a4d]' : 'bg-[#0d1017] border-[#222836] opacity-70'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 font-semibold">
                            <span className={unlocked ? 'text-slate-100' : 'text-slate-500'}>
                              {unlocked ? w.name : '未收录武器 ???'}
                            </span>
                            {unlocked && elem && <span className="text-amber-300 text-[11px]">{elem}</span>}
                          </div>
                          {unlocked ? (
                            <div className="text-[11px] text-slate-400 mt-0.5 font-mono-num">
                              ATK+{w.ATK} · 伤害 {w.damageRange[0]}-{w.damageRange[1]}{' '}
                              {describeSpecial(w.special)}
                            </div>
                          ) : (
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {w.jobRestriction ? `限${w.jobRestriction.map((j) => JOB_NAMES[j]).join('/')}` : '全职业通用'}
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
              </div>

              {/* Armors */}
              <div>
                <div className="flex items-center gap-1.5 text-xs font-bold text-sky-200 mb-2">
                  <Shield className="w-3.5 h-3.5 text-sky-400" />
                  <span>防具名录 ({catalog.armors.filter((a) => codex.items.includes(a.name)).length}/{catalog.armors.length})</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                  {catalog.armors
                    .filter((a) => !q || a.name.toLowerCase().includes(q))
                    .map((a) => {
                      const unlocked = codex.items.includes(a.name);
                      return (
                        <div
                          key={a.name}
                          className={`p-2.5 rounded border text-xs ${
                            unlocked ? 'bg-[#141923] border-[#313a4d]' : 'bg-[#0d1017] border-[#222836] opacity-70'
                          }`}
                        >
                          <div className={unlocked ? 'font-semibold text-slate-100' : 'font-semibold text-slate-500'}>
                            {unlocked ? a.name : '未收录护甲 ???'}
                          </div>
                          {unlocked ? (
                            <div className="text-[11px] text-slate-400 mt-0.5 font-mono-num">
                              DEF+{a.DEF} {describeSpecial(a.special)}
                            </div>
                          ) : (
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {a.jobRestriction ? `限${a.jobRestriction.map((j) => JOB_NAMES[j]).join('/')}` : '全职业通用'}
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
              </div>
            </div>
          )}

          {tab === 'spells' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {catalog.spells
                .filter((sp) => !q || sp.name.toLowerCase().includes(q) || getSpellRole(sp.id).includes(q))
                .map((sp) => {
                  const unlocked = codex.spells.includes(sp.id);
                  const spec = SPELL_BOOK[sp.id];
                  const elemEff = spec.effects.find((e) => e.element);
                  return (
                    <div
                      key={sp.id}
                      className={`p-3 rounded border text-xs ${
                        unlocked ? 'bg-[#141923] border-[#313a4d]' : 'bg-[#0d1017] border-[#222836] opacity-75'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 font-bold">
                        <span className="flex items-center gap-1.5 text-slate-100">
                          <Sparkles className={`w-3.5 h-3.5 ${unlocked ? 'text-violet-400' : 'text-slate-600'}`} />
                          <span className={unlocked ? 'text-slate-100' : 'text-slate-500'}>
                            {unlocked ? sp.name : '未掌握法术 ???'}
                          </span>
                        </span>
                        <span className="font-mono-num text-sky-300">
                          {unlocked ? `${sp.mpCost} MP` : sp.jobs ? sp.jobs.map((j) => JOB_NAMES[j]).join('/') : '卷轴'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-300 mt-1">
                        {unlocked ? (
                          <>
                            {elemEff?.element ? `${ELEMENT_NAMES[elemEff.element]}系 · ` : ''}
                            {getSpellRole(sp.id)}
                          </>
                        ) : (
                          '通过升级或研习对应卷轴解锁记录。'
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
          )}

          {tab === 'milestones' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {milestones.map((m) => (
                <div
                  key={m.id}
                  className={`p-3.5 rounded border flex items-center justify-between gap-3 ${
                    m.unlocked ? 'bg-[#141d19] border-emerald-500/50' : 'bg-[#10141d] border-[#293142]'
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    {m.unlocked ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <Trophy className="w-5 h-5 text-slate-500 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <div className={`text-sm font-bold ${m.unlocked ? 'text-emerald-200' : 'text-slate-200'}`}>
                        {m.title}
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5">{m.desc}</div>
                    </div>
                  </div>
                  <div className="text-xs font-mono-num font-semibold shrink-0 text-amber-300">
                    {m.unlocked ? '已达成' : m.progressText}
                  </div>
                </div>
              ))}
              <div className="md:col-span-2 text-[11px] text-slate-400 pt-1">
                图鉴进度自动保存在当前浏览器，可跨多局冒险持续累积（含最终首领 {BALANCE.BOSS_NAME} 讨伐记录）。
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
