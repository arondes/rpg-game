import React, { useEffect, useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    if (!showIOSGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowIOSGuide(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showIOSGuide]);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        data-pwa-install="true"
        onClick={() => void install()}
        title="安装到主屏幕以便离线游玩"
        className={
          compact
            ? 'rpg-btn px-2.5 py-1.5 rounded text-xs border-amber-500/60 text-amber-200 whitespace-nowrap shrink-0'
            : 'rpg-btn px-4 py-2.5 rounded text-sm border-amber-500/60 text-amber-200 hover:border-amber-400'
        }
      >
        <Download className={compact ? 'w-3.5 h-3.5 text-amber-300' : 'w-4 h-4 text-amber-300'} />
        <span>{compact ? '安装' : '离线安装'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          data-pwa-install="true"
          onClick={() => setShowIOSGuide(true)}
          title="查看 iPhone 添加到主屏幕与离线游玩步骤"
          className={
            compact
              ? 'rpg-btn px-2.5 py-1.5 rounded text-xs border-amber-500/60 text-amber-200 whitespace-nowrap shrink-0'
              : 'rpg-btn px-4 py-2.5 rounded text-sm border-amber-500/60 text-amber-200 hover:border-amber-400'
          }
        >
          <Smartphone className={compact ? 'w-3.5 h-3.5 text-amber-300' : 'w-4 h-4 text-amber-300'} />
          <span>{compact ? '主屏幕' : 'iPhone 离线游玩'}</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="iPhone 添加到主屏幕与离线游玩指南"
              className="rpg-panel w-full max-w-sm rounded-lg p-5 text-slate-200 space-y-3"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-[#3a3228] pb-2.5">
                <div className="flex items-center gap-2 font-bold text-amber-200 text-sm">
                  <Smartphone className="w-4 h-4 text-amber-400" />
                  <span>iPhone 主屏幕安装与离线游玩</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="关闭指南"
                  className="text-slate-400 hover:text-slate-100 p-1 rounded cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <ol className="text-xs sm:text-sm text-slate-300 space-y-2 leading-relaxed list-decimal list-inside">
                <li>
                  用 <strong className="text-amber-200">Safari</strong> 打开本页面后，点击底部工具栏的{' '}
                  <span className="inline-flex items-center gap-1 text-sky-300 font-semibold">
                    <Share className="w-3.5 h-3.5" />
                    分享
                  </span>{' '}
                  按钮。
                </li>
                <li>
                  在弹出菜单中下滑，选择 <strong className="text-amber-200">「添加到主屏幕」</strong>。
                </li>
                <li>
                  从桌面图标启动即可全屏游玩；所有地图、脚本、音效与立绘已自动缓存，飞行模式或断网也能继续冒险。
                </li>
              </ol>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="rpg-btn rpg-btn-primary w-full py-2 rounded text-sm"
              >
                知道了
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
