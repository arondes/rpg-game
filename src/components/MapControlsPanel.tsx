import React, { useEffect, useRef } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Backpack,
  Compass,
  Flame,
  Navigation,
  RotateCw,
  ScrollText,
  UserCheck,
} from 'lucide-react';
import { countNearbyDanger, getBountyProgress, getDiscoveredFastTravelTargets } from '../game/engine';
import type { GameState, LogMessage } from '../game/types';

interface MapControlsPanelProps {
  state: GameState;
  logs: LogMessage[];
  onMove: (dx: number, dy: number) => void;
  onRevisit: () => void;
  onOpenInventory: () => void;
  onOpenStatus: () => void;
  onOpenLogs: () => void;
  onUseTorch: () => void;
  onUseWaystone: () => void;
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

export const MapControlsPanel: React.FC<MapControlsPanelProps> = ({
  state,
  logs,
  onMove,
  onRevisit,
  onOpenInventory,
  onOpenStatus,
  onOpenLogs,
  onUseTorch,
  onUseWaystone,
}) => {
  const logBoxRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (logBoxRef.current) {
      logBoxRef.current.scrollTop = logBoxRef.current.scrollHeight;
    }
  }, [logs.length]);

  const nearby = countNearbyDanger(state.map, state.playerPos[0], state.playerPos[1]);
  const torches = state.player.utilities?.torches ?? 0;
  const waystones = state.player.utilities?.waystones ?? 0;
  const fastTravelCount = getDiscoveredFastTravelTargets(state).filter(
    (t) => !(t.x === state.playerPos[0] && t.y === state.playerPos[1])
  ).length;

  return (
    <div className="flex flex-col gap-3 h-full">
      {/* Movement & Action Deck */}
      <div className="rpg-panel rounded-lg p-3.5">
        <div className="flex items-center justify-between gap-4">
          {/* D-Pad */}
          <div className="grid grid-cols-3 gap-1.5 w-[138px] shrink-0">
            <div />
            <button
              type="button"
              onClick={() => onMove(0, -1)}
              aria-label="向北移动"
              className="rpg-btn h-10 rounded"
            >
              <ArrowUp className="w-4 h-4" />
            </button>
            <div />
            <button
              type="button"
              onClick={() => onMove(-1, 0)}
              aria-label="向西移动"
              className="rpg-btn h-10 rounded"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onRevisit}
              title="重访当前格 [R]"
              aria-label="重访当前格"
              className="rpg-btn h-10 rounded border-amber-500/50 text-amber-300"
            >
              <RotateCw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onMove(1, 0)}
              aria-label="向东移动"
              className="rpg-btn h-10 rounded"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
            <div />
            <button
              type="button"
              onClick={() => onMove(0, 1)}
              aria-label="向南移动"
              className="rpg-btn h-10 rounded"
            >
              <ArrowDown className="w-4 h-4" />
            </button>
            <div />
          </div>

          {/* Primary Menu Actions */}
          <div className="flex-1 grid grid-cols-1 gap-2 min-w-0">
            <button
              type="button"
              onClick={onOpenInventory}
              className="rpg-btn py-2 px-3 rounded text-xs justify-start"
            >
              <Backpack className="w-4 h-4 text-amber-300 shrink-0" />
              <span>背包与装备 [B]</span>
            </button>
            <button
              type="button"
              onClick={onOpenStatus}
              className="rpg-btn py-2 px-3 rounded text-xs justify-start"
            >
              <UserCheck className="w-4 h-4 text-sky-300 shrink-0" />
              <span>
                角色与天赋 [I]{state.player.talentPoints > 0 ? ` (+${state.player.talentPoints})` : ''}
              </span>
            </button>
            <button
              type="button"
              onClick={onRevisit}
              className="rpg-btn py-2 px-3 rounded text-xs justify-start"
            >
              <Compass className="w-4 h-4 text-emerald-300 shrink-0" />
              <span>重访当前地点 [R]</span>
            </button>
          </div>
        </div>

        {/* Exploration Utilities */}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={torches <= 0}
            onClick={onUseTorch}
            title="驱散周围 4 格迷雾 [F]"
            className="rpg-btn py-1.5 px-2.5 rounded text-xs justify-between"
          >
            <span className="flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-orange-400 shrink-0" />
              <span>火把 [F]</span>
            </span>
            <span className="font-mono-num text-amber-300">×{torches}</span>
          </button>
          <button
            type="button"
            disabled={waystones <= 0 || fastTravelCount === 0}
            onClick={onUseWaystone}
            title="传送至最近的已发现旅馆或商店"
            className="rpg-btn py-1.5 px-2.5 rounded text-xs justify-between"
          >
            <span className="flex items-center gap-1.5">
              <Navigation className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span>驿站传送</span>
            </span>
            <span className="font-mono-num text-sky-300">×{waystones}</span>
          </button>
        </div>

        {/* Nearby Radar & Boss Hint */}
        <div className="mt-2.5 pt-2.5 border-t border-[#2a3140] space-y-1 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">周围 2 格侦察：</span>
            {nearby.enemies === 0 ? (
              <span className="text-emerald-400">暂无敌踪</span>
            ) : (
              <span className="text-amber-300 font-mono-num">
                发现 {nearby.enemies} 处敌情{nearby.elites > 0 ? `（含 ${nearby.elites} 名精英）` : ''}
              </span>
            )}
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400">灰烬王座方位：</span>
            {state.bossDefeated ? (
              <span className="text-emerald-400 font-semibold">灰烬主宰已击溃</span>
            ) : (
              <span className="text-rose-300 font-mono-num">
                ({state.bossPos[0]},{state.bossPos[1]}) 距 {Math.abs(state.bossPos[0] - state.playerPos[0]) + Math.abs(state.bossPos[1] - state.playerPos[1])} 步
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Active Bounties Tracker */}
      <div className="rpg-panel rounded-lg p-3.5">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-200">
            <ScrollText className="w-4 h-4 text-amber-400" />
            <span>悬赏委托</span>
          </div>
          <span className="text-[11px] font-mono-num text-slate-400">
            进行中 {state.bounties.length}/3 · 已完成 {state.bountiesDone}
          </span>
        </div>

        {state.bounties.length === 0 ? (
          <div className="text-xs text-slate-400">
            前往地图上的木制路牌（告示板）接取目标悬赏或清剿委托。
          </div>
        ) : (
          <div className="space-y-2">
            {state.bounties.map((b) => {
              const prog = getBountyProgress(state, b);
              return (
                <div
                  key={b.id}
                  className="bg-[#0d1119] border border-[#2d3546] rounded px-2.5 py-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-amber-100 truncate">{b.name}</span>
                    <span className="font-mono-num text-yellow-400 shrink-0">
                      {b.gold}G / {b.exp}XP
                    </span>
                  </div>
                  <div className="text-[11px] text-sky-300 mt-0.5">{prog.guide}</div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Adventure Log */}
      <div className="rpg-panel rounded-lg p-3.5 flex-1 min-h-[160px] flex flex-col">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-bold text-slate-300">冒险日志</span>
          <button
            type="button"
            onClick={onOpenLogs}
            className="text-[11px] text-amber-300 hover:underline cursor-pointer whitespace-nowrap shrink-0"
          >
            完整日志 [L] ({logs.length})
          </button>
        </div>
        <div ref={logBoxRef} className="flex-1 overflow-y-auto max-h-[210px] space-y-1 pr-1 text-xs leading-relaxed">
          {logs.slice(-36).map((entry) => (
            <div key={entry.id} className={TONE_CLASS[entry.tone]}>
              {entry.time && <span className="font-mono-num text-[10px] text-slate-500 mr-1.5">{entry.time}</span>}
              {' '}
              <span>{entry.text}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
