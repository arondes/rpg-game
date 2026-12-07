import React from 'react';
import { Flame, Play, RotateCcw, Shield, Sparkles, Swords } from 'lucide-react';
import { ART_ASSETS } from '../assets/art';
import { BALANCE, JOB_NAMES } from '../game/data';
import type { DifficultyId, JobId } from '../game/types';

interface TitleScreenProps {
  name: string;
  job: JobId;
  difficulty: DifficultyId;
  hasSave: boolean;
  onNameChange: (val: string) => void;
  onJobChange: (val: JobId) => void;
  onDifficultyChange: (val: DifficultyId) => void;
  onStartNew: () => void;
  onContinueSave: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  name,
  job,
  difficulty,
  hasSave,
  onNameChange,
  onJobChange,
  onDifficultyChange,
  onStartNew,
  onContinueSave,
}) => {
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
          {/* Name Input */}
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

          {/* Job Selection Cards */}
          <div>
            <div className="text-xs font-semibold text-amber-300/90 mb-2">选择职业</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => onJobChange('warrior')}
                className={`text-left p-3 rounded border transition-colors flex items-center gap-3 cursor-pointer ${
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
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 font-bold text-amber-100 text-sm">
                    <Swords className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>{JOB_NAMES.warrior}</span>
                  </div>
                  <div className="text-xs text-slate-300 mt-1 leading-snug">
                    高血厚防 · 武器伤害额外 +20% · 破阵硬汉
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onJobChange('mage')}
                className={`text-left p-3 rounded border transition-colors flex items-center gap-3 cursor-pointer ${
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
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 font-bold text-sky-100 text-sm">
                    <Sparkles className="w-4 h-4 text-sky-400 shrink-0" />
                    <span>{JOB_NAMES.mage}</span>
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
            <div className="grid grid-cols-3 gap-2">
              {(['easy', 'normal', 'hard'] as DifficultyId[]).map((d) => {
                const preset = BALANCE.DIFFICULTY_PRESETS[d];
                const active = difficulty === d;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => onDifficultyChange(d)}
                    className={`px-3 py-2 rounded border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-amber-900/50 border-amber-400 text-amber-100'
                        : 'bg-[#171c28] border-[#394154] text-slate-300 hover:border-slate-400'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold whitespace-nowrap">
                      {d === 'hard' ? (
                        <Flame className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                      ) : d === 'easy' ? (
                        <Shield className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : null}
                      <span>{preset.name}</span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 leading-tight">{preset.desc}</div>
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
