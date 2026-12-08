import React, { useMemo, useState } from 'react';
import { ScrollText, Search, X } from 'lucide-react';
import type { LogCategory, LogMessage } from '../game/types';

interface LogModalProps {
  logs: LogMessage[];
  onClose: () => void;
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

const CAT_LABEL: Record<LogCategory, string> = {
  combat: '战斗',
  loot: '战利品',
  explore: '探索',
  system: '系统',
};

const CAT_COLOR: Record<LogCategory, string> = {
  combat: 'text-rose-300',
  loot: 'text-amber-300',
  explore: 'text-emerald-300',
  system: 'text-sky-300',
};

export const LogModal: React.FC<LogModalProps> = ({ logs, onClose }) => {
  const [category, setCategory] = useState<'all' | LogCategory>('all');
  const [query, setQuery] = useState('');

  const counts = useMemo(() => {
    const out: Record<LogCategory, number> = { combat: 0, loot: 0, explore: 0, system: 0 };
    for (const l of logs) {
      const cat = l.category ?? 'system';
      out[cat] += 1;
    }
    return out;
  }, [logs]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...logs]
      .reverse()
      .filter((l) => {
        const cat = l.category ?? 'system';
        if (category !== 'all' && cat !== category) return false;
        if (q && !l.text.toLowerCase().includes(q)) return false;
        return true;
      });
  }, [logs, category, query]);

  return (
    <div className="fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-4">
      <div className="rpg-panel rounded-lg w-full max-w-4xl max-h-[86vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[#343c4d]">
          <div>
            <div className="flex items-center gap-2 font-bold text-amber-100">
              <ScrollText className="w-5 h-5 text-amber-400" />
              <span>完整冒险日志</span>
            </div>
            <div className="text-xs text-slate-400 mt-0.5 font-mono-num">
              共记录 {logs.length} 条动态（最新条目置顶显示）
            </div>
          </div>
          <button type="button" onClick={onClose} className="rpg-btn px-2.5 py-1 rounded text-xs shrink-0">
            <X className="w-4 h-4" />
            <span>关闭</span>
          </button>
        </div>

        {/* Filters */}
        <div className="px-5 py-3 border-b border-[#2a3142] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['all', `全部 (${logs.length})`],
                ['combat', `战斗 (${counts.combat})`],
                ['loot', `战利品 (${counts.loot})`],
                ['explore', `探索 (${counts.explore})`],
                ['system', `系统 (${counts.system})`],
              ] as Array<['all' | LogCategory, string]>
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setCategory(k)}
                className={`rpg-btn px-3 py-1.5 rounded text-xs ${
                  category === k ? 'border-amber-400 bg-[#252d3f] text-amber-200' : ''
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-auto sm:min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索日志关键词..."
              className="w-full bg-[#0d1118] border border-[#323b4e] rounded pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
            />
          </div>
        </div>

        {/* Log List */}
        <div className="p-4 overflow-y-auto flex-1 space-y-1.5 bg-[#0b0e14]/70">
          {filtered.length === 0 ? (
            <div className="text-xs text-slate-400 py-10 text-center">没有符合筛选条件的日志记录。</div>
          ) : (
            filtered.map((entry) => {
              const cat = entry.category ?? 'system';
              return (
                <div
                  key={entry.id}
                  className="flex items-start gap-2.5 px-3 py-1.5 rounded bg-[#131822]/85 border border-[#232a39] text-xs leading-relaxed"
                >
                  <span className="font-mono-num text-[11px] text-slate-500 shrink-0 mt-0.5">
                    {entry.time ?? '--:--:--'}
                  </span>
                  <span className={`text-[11px] font-semibold shrink-0 mt-0.5 ${CAT_COLOR[cat]}`}>
                    [{CAT_LABEL[cat]}]
                  </span>
                  <span className={`${TONE_CLASS[entry.tone]} min-w-0 break-words`}>{entry.text}</span>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
