import React from 'react';
import { Award, Play, RotateCcw, Save, Trophy, X } from 'lucide-react';
import { JOB_NAMES } from '../game/data';
import { getVictoryThreshold, getVisitedCount } from '../game/engine';
import type { GameState } from '../game/types';

interface SummaryModalProps {
  mode: 'pause' | 'victory' | 'retire';
  state: GameState;
  onResume: () => void;
  onSave: () => void;
  onRetire: () => void;
  onBackToTitle: () => void;
  onPlayAgain: () => void;
}

export const SummaryModal: React.FC<SummaryModalProps> = ({
  mode,
  state,
  onResume,
  onSave,
  onRetire,
  onBackToTitle,
  onPlayAgain,
}) => {
  const visited = getVisitedCount(state.map);
  const threshold = getVictoryThreshold(state.map);

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
      <div className="rpg-panel rounded-lg w-full max-w-md p-6 space-y-5">
        <div className="flex items-center gap-3">
          {mode === 'victory' ? (
            <Trophy className="w-7 h-7 text-yellow-400 shrink-0" />
          ) : (
            <Award className="w-7 h-7 text-amber-400 shrink-0" />
          )}
          <div>
            <h2 className="font-display text-xl font-bold text-amber-100">
              {mode === 'pause' ? '游戏暂停' : mode === 'victory' ? '灰烬边境征服！' : '旅途结算'}
            </h2>
            <p className="text-xs text-slate-400">
              {state.player.name} · Lv.{state.player.level} {JOB_NAMES[state.player.job]}
            </p>
          </div>
        </div>

        {/* Metrics Summary */}
        <div className="bg-[#0d1118] border border-[#343c4d] rounded-lg p-3.5 grid grid-cols-2 gap-2.5 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-400">探索进度</span>
            <span className="font-mono-num text-amber-300 font-semibold">
              {visited}/{threshold}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">击杀 / 精英</span>
            <span className="font-mono-num text-rose-300 font-semibold">
              {state.stats.kills} / {state.stats.elites}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">移动步数</span>
            <span className="font-mono-num text-slate-200">{state.stats.steps}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">完成悬赏</span>
            <span className="font-mono-num text-yellow-300">{state.bountiesDone}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">遭遇奇遇</span>
            <span className="font-mono-num text-sky-300">{state.stats.events}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">倒下次数</span>
            <span className="font-mono-num text-slate-400">{state.stats.deaths}</span>
          </div>
          <div className="flex justify-between pt-1.5 border-t border-[#222938]">
            <span className="text-slate-400">灰烬主宰</span>
            <span className={state.bossDefeated ? 'text-emerald-400 font-semibold' : 'text-rose-300'}>
              {state.bossDefeated ? '已讨伐' : '尚未讨伐'}
            </span>
          </div>
          <div className="flex justify-between pt-1.5 border-t border-[#222938]">
            <span className="text-slate-400">地图种子</span>
            <span className="font-mono-num text-slate-300">{state.mapSeed ?? '—'}</span>
          </div>
        </div>

        {/* Actions */}
        {mode === 'pause' ? (
          <div className="space-y-2">
            <button type="button" onClick={onResume} className="rpg-btn rpg-btn-primary w-full py-2.5 rounded text-sm">
              <Play className="w-4 h-4" />
              <span>继续冒险 [Esc]</span>
            </button>
            {!state.battle && (
              <button type="button" onClick={onSave} className="rpg-btn w-full py-2 rounded text-xs">
                <Save className="w-4 h-4 text-emerald-400" />
                <span>保存进度到本地</span>
              </button>
            )}
            <button type="button" onClick={onRetire} className="rpg-btn w-full py-2 rounded text-xs text-amber-200">
              <span>结束本局并查看总结</span>
            </button>
            <button type="button" onClick={onBackToTitle} className="rpg-btn w-full py-2 rounded text-xs text-slate-300">
              <X className="w-4 h-4" />
              <span>返回标题画面</span>
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <button
              type="button"
              data-start="true"
              onClick={onPlayAgain}
              className="rpg-btn rpg-btn-primary w-full py-2.5 rounded text-sm"
            >
              <RotateCcw className="w-4 h-4" />
              <span>再来一局</span>
            </button>
            {mode === 'victory' && (
              <button type="button" onClick={onResume} className="rpg-btn w-full py-2 rounded text-xs">
                <span>继续自由探索剩余地图</span>
              </button>
            )}
            <button type="button" onClick={onBackToTitle} className="rpg-btn w-full py-2 rounded text-xs text-slate-300">
              <span>返回标题画面</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
