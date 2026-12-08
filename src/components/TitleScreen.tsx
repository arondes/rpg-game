import React from 'react';
import { Check, Compass, Flame, Play, RotateCcw, Shield, Sparkles, Swords } from 'lucide-react';
import { ART_ASSETS } from '../assets/art';
import { BALANCE, JOB_NAMES } from '../game/data';
import type { DifficultyId, JobId } from '../game/types';
import { PWAInstallButton } from './PWAInstallButton';

interface TitleScreenProps {
  name: string;
  seed: string;
  job: JobId;
  difficulty: DifficultyId;
  hasSave: boolean;
  onNameChange: (val: string) => void;
  onSeedChange: (val: string) => void;
  onJobChange: (val: JobId) => void;
  onDifficultyChange: (val: DifficultyId) => void;
  onStartNew: () => void;
  onContinueSave: () => void;
}

const DIFFICULTY_ORDER: DifficultyId[] = ['easy', 'normal', 'hard'];
const JOB_ORDER: JobId[] = ['warrior', 'mage'];

export const TitleScreen: React.FC<TitleScreenProps> = ({
  name,
  seed,
  job,
  difficulty,
  hasSave,
  onNameChange,
  onSeedChange,
  onJobChange,
  onDifficultyChange,
  onStartNew,
  onContinueSave,
}) => {
  const handleJobArrowKey = (e: React.KeyboardEvent<HTMLButtonElement>, current: JobId) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    const idx = JOB_ORDER.indexOf(current);
    const delta = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
    const nextIdx = (idx + delta + JOB_ORDER.length) % JOB_ORDER.length;
    const nextJob = JOB_ORDER[nextIdx];
    onJobChange(nextJob);
    const buttons = e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('button[data-job]');
    buttons?.[nextIdx]?.focus();
  };

  const handleDifficultyArrowKey = (e: React.KeyboardEvent<HTMLButtonElement>, current: DifficultyId) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    const idx = DIFFICULTY_ORDER.indexOf(current);
    const delta = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
    const nextIdx = (idx + delta + DIFFICULTY_ORDER.length) % DIFFICULTY_ORDER.length;
    const nextDiff = DIFFICULTY_ORDER[nextIdx];
    onDifficultyChange(nextDiff);
    const buttons = e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('button[data-difficulty]');
    buttons?.[nextIdx]?.focus();
  };

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#0b0e14] text-slate-100 flex items-center">
      {/* Full-bleed pixel key art backdrop */}
      <div className="absolute inset-0 bg-[#12161f]">
        <img
          src={ART_ASSETS.titleBg}
          alt="灰烬边境风景"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center opacity-85"
        />
        {/* Calm left scrim preserving right-side frontier ruins */}
        <div className="absolute inset-0 bg-gradient-to-r from-[#090c12] via-[#090c12]/88 to-[#090c12]/25" />
      </div>

      {/* Left-third anchored hero start card */}
      <div className="relative z-10 w-full max-w-2xl px-6 sm:px-12 py-8">
        {/* Custom inline SVG Frontier Crest */}
        <div className="flex items-center gap-4 mb-4">
          <svg
            width="52"
            height="52"
            viewBox="0 0 52 52"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect x="2" y="2" width="48" height="48" rx="6" fill="#181c26" stroke="#d9a84e" strokeWidth="2" />
            <path d="M26 9L36 20L26 42L16 20L26 9Z" fill="#7c2d12" stroke="#fbbf24" strokeWidth="1.5" />
            <path d="M26 14L31 21L26 34L21 21L26 14Z" fill="#f97316" />
            <path d="M12 37L40 15" stroke="#e2e8f0" strokeWidth="2" strokeLinecap="square" />
            <path d="M15 34L18 37" stroke="#fbbf24" strokeWidth="2" />
          </svg>
          <div>
            <div className="text-xs tracking-[0.26em] uppercase text-amber-400/90 font-semibold">
              ASHEN FRONTIER · PIXEL RPG
            </div>
            <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-wide text-amber-100 leading-tight">
              灰烬边境
            </h1>
          </div>
        </div>

        <p className="text-sm sm:text-base text-slate-300 max-w-lg mb-6 leading-relaxed">
          踏足 10×10 被迷雾封锁的荒野遗迹，揭开 75% 未知地域。洞察敌人意图、触发冰火雷元素反应，在回合与刀光之间走出灰烬之路。
        </p>

        {/* Character Setup Panel */}
        <div className="rpg-panel rounded-lg p-5 space-y-5">
          {/* Name & Optional Seed Input */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="hero-name-input" className="block text-xs font-semibold text-amber-300/90 mb-1.5">
                冒险者名号
              </label>
              <input
                id="hero-name-input"
                type="text"
                maxLength={14}
                value={name}
                onChange={(e) => onNameChange(e.target.value)}
                placeholder={job === 'warrior' ? '灰烬剑士' : '边境术士'}
                className="w-full bg-[#0b0e15] border border-[#473c2d] focus:border-amber-400 outline-none rounded px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500"
              />
            </div>
            <div>
              <label htmlFor="map-seed-input" className="block text-xs font-semibold text-amber-300/90 mb-1.5">
                地图种子（可选，留空随机）
              </label>
              <input
                id="map-seed-input"
                type="text"
                maxLength={24}
                value={seed}
                onChange={(e) => onSeedChange(e.target.value)}
                placeholder="例如 ASHEN01"
                className="w-full bg-[#0b0e15] border border-[#473c2d] focus:border-amber-400 outline-none rounded px-3 py-2 text-sm font-mono text-slate-100 placeholder:text-slate-500"
              />
            </div>
          </div>

          {/* Job Selection Cards */}
          <div>
            <div className="text-xs font-semibold text-amber-300/90 mb-2">选择职业</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="选择职业">
              <button
                type="button"
                data-job="warrior"
                data-active={job === 'warrior' ? 'true' : 'false'}
                aria-pressed={job === 'warrior'}
                onClick={() => onJobChange('warrior')}
                onKeyDown={(e) => handleJobArrowKey(e, 'warrior')}
                className={`text-left p-3 rounded border transition-colors flex items-center gap-3 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                  job === 'warrior'
                    ? 'bg-amber-950/55 border-amber-400 shadow-[0_0_0_1px_rgba(251,191,36,0.35)]'
                    : 'bg-[#171c28] border-[#394154] hover:border-amber-500/60'
                }`}
              >
                <div className="w-14 h-14 rounded border border-[#473c2d] bg-[#1d222e] overflow-hidden shrink-0">
                  <img
                    src={ART_ASSETS.warriorPortrait}
                    alt={JOB_NAMES.warrior}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1.5 font-bold text-amber-100 text-sm">
                    <span className="flex items-center gap-1.5">
                      <Swords className="w-4 h-4 text-rose-400 shrink-0" />
                      <span>{JOB_NAMES.warrior}</span>
                    </span>
                    {job === 'warrior' && <Check className="w-3.5 h-3.5 text-amber-300 shrink-0" />}
                  </div>
                  <div className="text-xs text-slate-300 mt-1 leading-snug">
                    高血厚防 · 武器伤害额外 +20% · 破阵硬汉
                  </div>
                </div>
              </button>

              <button
                type="button"
                data-job="mage"
                data-active={job === 'mage' ? 'true' : 'false'}
                aria-pressed={job === 'mage'}
                onClick={() => onJobChange('mage')}
                onKeyDown={(e) => handleJobArrowKey(e, 'mage')}
                className={`text-left p-3 rounded border transition-colors flex items-center gap-3 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 ${
                  job === 'mage'
                    ? 'bg-indigo-950/60 border-sky-400 shadow-[0_0_0_1px_rgba(56,189,248,0.35)]'
                    : 'bg-[#171c28] border-[#394154] hover:border-sky-400/60'
                }`}
              >
                <div className="w-14 h-14 rounded border border-[#473c2d] bg-[#1d222e] overflow-hidden shrink-0">
                  <img
                    src={ART_ASSETS.magePortrait}
                    alt={JOB_NAMES.mage}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1.5 font-bold text-sky-100 text-sm">
                    <span className="flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-sky-400 shrink-0" />
                      <span>{JOB_NAMES.mage}</span>
                    </span>
                    {job === 'mage' && <Check className="w-3.5 h-3.5 text-sky-300 shrink-0" />}
                  </div>
                  <div className="text-xs text-slate-300 mt-1 leading-snug">
                    充沛魔力 · 施法蓝耗 7 折 · 元素反应大师
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* Difficulty Selector */}
          <div>
            <div className="text-xs font-semibold text-amber-300/90 mb-2">边境难度</div>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="边境难度">
              {DIFFICULTY_ORDER.map((d) => {
                const preset = BALANCE.DIFFICULTY_PRESETS[d];
                const active = difficulty === d;
                return (
                  <button
                    key={d}
                    type="button"
                    data-difficulty={d}
                    data-active={active ? 'true' : 'false'}
                    aria-pressed={active}
                    onClick={() => onDifficultyChange(d)}
                    onKeyDown={(e) => handleDifficultyArrowKey(e, d)}
                    className={`min-h-[68px] px-3 py-2 rounded border text-left transition-colors cursor-pointer flex flex-col justify-between focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                      active
                        ? 'bg-amber-900/50 border-amber-400 text-amber-100 shadow-[0_0_0_1px_rgba(251,191,36,0.35)]'
                        : 'bg-[#171c28] border-[#394154] text-slate-300 hover:border-slate-400'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 text-xs font-bold whitespace-nowrap">
                      <span className="flex items-center gap-1.5">
                        {d === 'hard' ? (
                          <Flame className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                        ) : d === 'easy' ? (
                          <Shield className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        ) : (
                          <Compass className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                        )}
                        <span>{preset.name}</span>
                      </span>
                      {active && <Check className="w-3.5 h-3.5 text-amber-300 shrink-0" />}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1 leading-tight">{preset.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              data-start="true"
              onClick={onStartNew}
              className="rpg-btn rpg-btn-primary px-6 py-2.5 rounded text-sm flex-1 sm:flex-none"
            >
              <Play className="w-4 h-4" />
              <span>踏入灰烬边境</span>
            </button>

            {hasSave && (
              <button
                type="button"
                onClick={onContinueSave}
                className="rpg-btn px-4 py-2.5 rounded text-sm border-sky-500/60 text-sky-200 hover:border-sky-400"
              >
                <RotateCcw className="w-4 h-4" />
                <span>继续上次存档</span>
              </button>
            )}

            <PWAInstallButton />
          </div>
        </div>

        {/* Quiet 1-line control hint */}
        <div className="mt-4 text-xs text-slate-400 tracking-wide">
          Enter / Space 立即出发 · WASD / 方向键或点击相邻格移动 · H 随时查看图例
        </div>
      </div>
    </div>
  );
};
