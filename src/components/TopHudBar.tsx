import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, HelpCircle, Music, Pause, Save, Volume2, VolumeX } from 'lucide-react';
import { ART_ASSETS } from '../assets/art';
import { BIOME_INFO, JOB_NAMES } from '../game/data';
import { biomeOf, getVictoryThreshold, getVisitedCount, zoneName, zoneOf } from '../game/engine';
import type { GameState } from '../game/types';
import { PWAInstallButton } from './PWAInstallButton';

interface TopHudBarProps {
  state: GameState;
  muted: boolean;
  bgmEnabled: boolean;
  onToggleMute: () => void;
  onToggleBgm: () => void;
  onOpenCodex: () => void;
  onOpenHelp: () => void;
  onOpenPause: () => void;
  onQuickSave: () => void;
}

export const TopHudBar: React.FC<TopHudBarProps> = ({
  state,
  muted,
  bgmEnabled,
  onToggleMute,
  onToggleBgm,
  onOpenCodex,
  onOpenHelp,
  onOpenPause,
  onQuickSave,
}) => {
  const { player, map, playerPos, threat, battle } = state;
  const visited = getVisitedCount(map);
  const threshold = getVictoryThreshold(map);
  const zone = zoneName(zoneOf(playerPos[0], playerPos[1]));
  const biome = BIOME_INFO[biomeOf(map, playerPos[0], playerPos[1])];

  const hpPct = Math.max(0, Math.min(100, (player.HP / Math.max(1, player.HP_MAX)) * 100));
  const mpPct = Math.max(0, Math.min(100, (player.MP / Math.max(1, player.MP_MAX)) * 100));
  const expPct = Math.max(0, Math.min(100, (player.exp / Math.max(1, player.expToNext)) * 100));

  // Ghost HP trail bar
  const [ghostHpPct, setGhostHpPct] = useState(hpPct);
  const timerRef = useRef<number | null>(null);
  useEffect(() => {
    if (hpPct >= ghostHpPct) {
      setGhostHpPct(hpPct);
      return;
    }
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setGhostHpPct(hpPct), 380);
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [hpPct, ghostHpPct]);

  return (
    <header className="rpg-panel rounded-lg px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
      {/* Left: Hero portrait + identity + bars */}
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <div className="w-11 h-11 rounded border border-amber-500/50 bg-[#1a202c] overflow-hidden shrink-0">
          <img
            src={player.job === 'mage' ? ART_ASSETS.magePortrait : ART_ASSETS.warriorPortrait}
            alt={player.name}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>

        <div className="min-w-0 flex-1 max-w-xl">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-sm">
            <span className="font-bold text-amber-100 truncate">{player.name}</span>
            <span className="text-xs text-amber-300 font-mono-num">
              Lv.{player.level} {JOB_NAMES[player.job]}
            </span>
            <span className="text-xs font-mono-num text-yellow-400">
              金币 {player.gold}
            </span>
            {(player.relics?.length ?? 0) > 0 && (
              <span className="text-xs font-mono-num text-violet-300">
                遗物 {player.relics!.length}
              </span>
            )}
            {player.talentPoints > 0 && (
              <span className="text-xs font-semibold text-emerald-400">
                可分配天赋 +{player.talentPoints}
              </span>
            )}
          </div>

          {/* HP / MP / EXP bars */}
          <div className="grid grid-cols-3 gap-2.5 mt-1.5">
            <div>
              <div className="flex justify-between text-[11px] font-mono-num text-rose-200 leading-none mb-1">
                <span>HP</span>
                <span>
                  {player.HP}/{player.HP_MAX}
                </span>
              </div>
              <div className="relative h-2 bg-[#0b0e14] rounded-sm overflow-hidden border border-rose-950">
                <div
                  className="absolute inset-y-0 left-0 bg-amber-400/75 transition-all duration-300"
                  style={{ width: `${ghostHpPct}%` }}
                />
                <div
                  className="relative h-full bg-rose-500 transition-all duration-150"
                  style={{ width: `${hpPct}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-[11px] font-mono-num text-sky-200 leading-none mb-1">
                <span>MP</span>
                <span>
                  {player.MP}/{player.MP_MAX}
                </span>
              </div>
              <div className="h-2 bg-[#0b0e14] rounded-sm overflow-hidden border border-sky-950">
                <div
                  className="h-full bg-sky-500 transition-all duration-150"
                  style={{ width: `${mpPct}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-[11px] font-mono-num text-amber-200 leading-none mb-1">
                <span>EXP</span>
                <span>
                  {player.exp}/{player.expToNext}
                </span>
              </div>
              <div className="h-2 bg-[#0b0e14] rounded-sm overflow-hidden border border-amber-950">
                <div
                  className="h-full bg-amber-400 transition-all duration-200"
                  style={{ width: `${expPct}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right: Frontier Progress + Controls */}
      <div className="flex flex-wrap items-center justify-between lg:justify-end gap-2.5 w-full lg:w-auto">
        <div className="text-left lg:text-right text-xs leading-snug lg:pr-2 lg:border-r lg:border-[#333c4d]">
          <div className="font-mono-num text-amber-200 font-semibold">
            探索 {visited}/{threshold} ({Math.min(100, Math.round((visited / threshold) * 100))}%) ·{' '}
            <span className={state.bossDefeated ? 'text-emerald-400' : 'text-rose-300'}>
              {state.bossDefeated ? '首领已讨伐' : '主宰待讨伐'}
            </span>
          </div>
          <div className="text-[11px] text-slate-400">
            {zone} · <span style={{ color: biome.accentColor }}>{biome.name}</span> · 坐标{' '}
            <span className="font-mono-num">({playerPos[0]},{playerPos[1]})</span> · 威胁{' '}
            <span className="font-mono-num text-rose-300">{threat}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {!battle && (
            <button
              type="button"
              onClick={onQuickSave}
              title="保存进度"
              className="rpg-btn px-2.5 py-1.5 rounded text-xs"
            >
              <Save className="w-3.5 h-3.5 text-emerald-400" />
              <span>保存</span>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleBgm}
            title="背景音乐开关"
            className="rpg-btn px-2.5 py-1.5 rounded text-xs"
          >
            <Music className={`w-3.5 h-3.5 ${bgmEnabled && !muted ? 'text-emerald-400' : 'text-slate-500'}`} />
            <span>{bgmEnabled ? '音乐' : '关乐'}</span>
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            title="静音开关 [M]"
            className="rpg-btn px-2.5 py-1.5 rounded text-xs"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5 text-slate-400" /> : <Volume2 className="w-3.5 h-3.5 text-amber-300" />}
            <span>{muted ? '静音' : '音效'}</span>
          </button>
          <button
            type="button"
            onClick={onOpenCodex}
            title="边境图鉴 [K]"
            className="rpg-btn px-2.5 py-1.5 rounded text-xs whitespace-nowrap shrink-0"
          >
            <BookOpen className="w-3.5 h-3.5 text-amber-300" />
            <span>图鉴</span>
          </button>
          <button
            type="button"
            onClick={onOpenHelp}
            title="游戏指南 [H]"
            className="rpg-btn px-2.5 py-1.5 rounded text-xs whitespace-nowrap shrink-0"
          >
            <HelpCircle className="w-3.5 h-3.5 text-sky-400" />
            <span>图例</span>
          </button>
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={onOpenPause}
            title="菜单 / 结算 [Esc]"
            className="rpg-btn px-2.5 py-1.5 rounded text-xs whitespace-nowrap shrink-0"
          >
            <Pause className="w-3.5 h-3.5 text-slate-300" />
            <span>菜单</span>
          </button>
        </div>
      </div>
    </header>
  );
};
