import React, { useEffect, useRef, useState } from 'react';
import { BIOME_INFO } from '../game/data';
import { biomeOf, zoneName, zoneOf } from '../game/engine';
import { MapTileType, type BiomeId, type BountyItem, type GameMapState, type JobId } from '../game/types';
import { getHeroSprite, getMapMarkerSprite } from './pixelSprites';

interface WorldCanvasProps {
  map: GameMapState;
  playerPos: [number, number];
  job: JobId;
  bounties: BountyItem[];
  bossPos?: [number, number];
  bossDefeated?: boolean;
  onMove: (dx: number, dy: number) => void;
  onRevisit: () => void;
}

const TILE_SIZE = 56;
const CANVAS_W = TILE_SIZE * 10;
const CANVAS_H = TILE_SIZE * 10;

const TILE_LABELS: Record<string, string> = {
  [MapTileType.EMPTY]: '荒野空地',
  [MapTileType.ENEMY]: '游荡敌人',
  [MapTileType.CORE]: '灰烬王座（最终首领）',
  [MapTileType.ITEM]: '未知宝箱',
  [MapTileType.SHOP]: '边境商店',
  [MapTileType.INN]: '旅馆（休息回满）',
  [MapTileType.TAVERN]: '冒险者酒馆',
  [MapTileType.SHRINE]: '古老神龛',
  [MapTileType.SPRING]: '治疗之泉',
  [MapTileType.SIGN]: '路牌与告示板',
  [MapTileType.PLAYER]: '当前位置',
};

function tileNoise(x: number, y: number, salt = 0): number {
  const n = Math.sin((x + 1) * 12.9898 + (y + 1) * 78.233 + salt * 37.719) * 43758.5453;
  return n - Math.floor(n);
}

export const WorldCanvas: React.FC<WorldCanvasProps> = ({
  map,
  playerPos,
  job,
  bounties,
  bossPos,
  bossDefeated,
  onMove,
  onRevisit,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({ map, playerPos, job, bounties, bossPos, bossDefeated });
  stateRef.current = { map, playerPos, job, bounties, bossPos, bossDefeated };

  const tweenRef = useRef({
    renderX: playerPos[0],
    renderY: playerPos[1],
  });

  const hoverRef = useRef<[number, number] | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{
    x: number;
    y: number;
    label: string;
    zone: string;
    biomeName: string;
    biomeEffect: string;
    explored: boolean;
    visited: boolean;
    isElite: boolean;
  } | null>(null);

  // Offscreen static terrain cache (10x10 biomes)
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const bg = document.createElement('canvas');
    bg.width = CANVAS_W;
    bg.height = CANVAS_H;
    const bctx = bg.getContext('2d');
    if (!bctx) return;
    bctx.imageSmoothingEnabled = false;

    for (let y = 0; y < 10; y++) {
      for (let x = 0; x < 10; x++) {
        const biome: BiomeId = biomeOf(map, x, y);
        const px = x * TILE_SIZE;
        const py = y * TILE_SIZE;
        const v = tileNoise(x, y, 1);

        if (biome === 'meadow') {
          bctx.fillStyle = v > 0.5 ? '#26392c' : '#213327';
          bctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
          for (let i = 0; i < 6; i++) {
            const gx = px + 6 + Math.floor(tileNoise(x, y, i + 10) * (TILE_SIZE - 14));
            const gy = py + 6 + Math.floor(tileNoise(x, y, i + 20) * (TILE_SIZE - 14));
            bctx.fillStyle = i % 2 === 0 ? '#36523b' : '#4a5568';
            bctx.fillRect(gx, gy, 4, 2);
          }
        } else if (biome === 'swamp') {
          bctx.fillStyle = v > 0.5 ? '#1c2b21' : '#17241c';
          bctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
          bctx.fillStyle = '#2d4a26';
          bctx.fillRect(px + 10, py + 12, 16, 8);
          for (let i = 0; i < 5; i++) {
            const gx = px + 6 + Math.floor(tileNoise(x, y, i + 15) * (TILE_SIZE - 14));
            const gy = py + 6 + Math.floor(tileNoise(x, y, i + 25) * (TILE_SIZE - 14));
            bctx.fillStyle = i % 2 === 0 ? '#4d7c0f' : '#365314';
            bctx.fillRect(gx, gy, 4, 3);
          }
        } else if (biome === 'frost') {
          bctx.fillStyle = v > 0.5 ? '#1b2c3d' : '#162433';
          bctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
          for (let i = 0; i < 5; i++) {
            const gx = px + 6 + Math.floor(tileNoise(x, y, i + 30) * (TILE_SIZE - 14));
            const gy = py + 6 + Math.floor(tileNoise(x, y, i + 40) * (TILE_SIZE - 14));
            bctx.fillStyle = i % 2 === 0 ? '#38bdf8' : '#7dd3fc';
            bctx.fillRect(gx, gy, 4, 2);
          }
        } else if (biome === 'ruins') {
          bctx.fillStyle = v > 0.5 ? '#231f33' : '#1c192b';
          bctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
          bctx.fillStyle = '#312b4a';
          bctx.fillRect(px + 8, py + 8, 12, 12);
          bctx.fillRect(px + 34, py + 32, 12, 10);
          for (let i = 0; i < 4; i++) {
            const gx = px + 8 + Math.floor(tileNoise(x, y, i + 42) * (TILE_SIZE - 16));
            const gy = py + 8 + Math.floor(tileNoise(x, y, i + 52) * (TILE_SIZE - 16));
            bctx.fillStyle = i === 0 ? '#7e22ce' : '#4c1d95';
            bctx.fillRect(gx, gy, 3, 3);
          }
        } else {
          bctx.fillStyle = v > 0.5 ? '#25191d' : '#1d1418';
          bctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
          for (let i = 0; i < 5; i++) {
            const gx = px + 6 + Math.floor(tileNoise(x, y, i + 50) * (TILE_SIZE - 14));
            const gy = py + 6 + Math.floor(tileNoise(x, y, i + 60) * (TILE_SIZE - 14));
            bctx.fillStyle = i === 0 ? '#c2410c' : '#3a2429';
            bctx.fillRect(gx, gy, 5, 2);
          }
        }

        // Crisp subtle grid seam
        bctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
        bctx.lineWidth = 1;
        bctx.strokeRect(px + 0.5, py + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
      }
    }
    bgCanvasRef.current = bg;
  }, [map.biomes]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const particles = Array.from({ length: 22 }, (_, i) => ({
      x: tileNoise(i, 1, 2) * CANVAS_W,
      y: tileNoise(i, 2, 3) * CANVAS_H,
      phase: i * 0.7,
      speed: 8 + (i % 5) * 3,
    }));

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        ctx.imageSmoothingEnabled = false;
        const {
          map: curMap,
          playerPos: pPos,
          job: curJob,
          bounties: curBounties,
          bossPos: curBossPos,
          bossDefeated: isBossDead,
        } = stateRef.current;

        // Smooth hero position interpolation
        const tw = tweenRef.current;
        const lerpRate = Math.min(1, dt * 18);
        tw.renderX += (pPos[0] - tw.renderX) * lerpRate;
        tw.renderY += (pPos[1] - tw.renderY) * lerpRate;

        // 1. Static biome background
        if (bgCanvasRef.current) {
          ctx.drawImage(bgCanvasRef.current, 0, 0);
        } else {
          ctx.fillStyle = '#14171c';
          ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
        }

        const eliteSet = new Set(curMap.eliteEnemies.map(([ex, ey]) => `${ex},${ey}`));
        const valSet = new Set(curMap.valuableTreasures.map(([tx, ty]) => `${tx},${ty}`));
        const bountyTargets = new Set(
          curBounties.filter((b) => b.target).map((b) => `${b.target![0]},${b.target![1]}`)
        );

        const timeSec = now * 0.001;
        const pulse = 0.5 + 0.5 * Math.sin(timeSec * 4.5);

        // 2. Tiles, Fog of War, Visited shading, Markers
        for (let y = 0; y < curMap.height; y++) {
          for (let x = 0; x < curMap.width; x++) {
            const px = x * TILE_SIZE;
            const py = y * TILE_SIZE;
            const explored = curMap.explored[y][x];
            const visited = curMap.visited[y][x];
            const baseTile = curMap.baseGrid[y][x];

            if (!explored) {
              // Fog of War with subtle pixel mist texture & corner tick
              ctx.fillStyle = '#0d1119';
              ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
              ctx.strokeStyle = 'rgba(51, 65, 85, 0.25)';
              ctx.lineWidth = 1;
              ctx.strokeRect(px + 0.5, py + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
              ctx.fillStyle = 'rgba(71, 85, 105, 0.28)';
              const shift = Math.floor((timeSec * 5 + x * 7 + y * 5) % 14);
              ctx.fillRect(px + 8 + shift, py + 16, 16, 3);
              ctx.fillRect(px + 22 - shift, py + 34, 14, 3);
              ctx.fillStyle = 'rgba(100, 116, 139, 0.22)';
              ctx.fillRect(px + TILE_SIZE / 2 - 1, py + TILE_SIZE / 2 - 1, 2, 2);
            } else {
              // Subtle visited tint vs scouted-but-unvisited indicator
              if (!visited) {
                ctx.fillStyle = 'rgba(10, 12, 18, 0.38)';
                ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
                // Small unvisited corner pip
                ctx.fillStyle = 'rgba(148, 163, 184, 0.45)';
                ctx.fillRect(px + TILE_SIZE - 8, py + 4, 4, 4);
              } else {
                // Warm subtle border showing conquered ground
                ctx.strokeStyle = 'rgba(217, 168, 78, 0.16)';
                ctx.lineWidth = 1;
                ctx.strokeRect(px + 2.5, py + 2.5, TILE_SIZE - 5, TILE_SIZE - 5);
              }

              // Draw marker sprite if tile has an entity/POI
              let marker: HTMLCanvasElement | null = null;
              if (baseTile === MapTileType.CORE) marker = getMapMarkerSprite('CORE');
              else if (baseTile === MapTileType.SHOP) marker = getMapMarkerSprite('SHOP');
              else if (baseTile === MapTileType.INN) marker = getMapMarkerSprite('INN');
              else if (baseTile === MapTileType.TAVERN) marker = getMapMarkerSprite('TAVERN');
              else if (baseTile === MapTileType.SHRINE) marker = getMapMarkerSprite('SHRINE');
              else if (baseTile === MapTileType.SPRING) marker = getMapMarkerSprite('SPRING');
              else if (baseTile === MapTileType.SIGN) marker = getMapMarkerSprite('SIGN');
              else if (baseTile === MapTileType.ITEM) {
                marker = getMapMarkerSprite(valSet.has(`${x},${y}`) ? 'VALUABLE_ITEM' : 'ITEM');
              } else if (baseTile === MapTileType.ENEMY) {
                marker = getMapMarkerSprite(eliteSet.has(`${x},${y}`) ? 'ELITE' : 'ENEMY');
              }

              if (marker) {
                const isThisPlayerTile = x === pPos[0] && y === pPos[1];
                const bob =
                  baseTile === MapTileType.ENEMY || baseTile === MapTileType.SPRING || baseTile === MapTileType.CORE
                    ? Math.round(Math.sin(timeSec * 3 + x + y) * 1.5)
                    : 0;
                if (!isThisPlayerTile) {
                  ctx.drawImage(marker, px + 8, py + 8 + bob, 40, 40);
                }
                if (eliteSet.has(`${x},${y}`) && baseTile === MapTileType.ENEMY) {
                  ctx.strokeStyle = `rgba(251, 191, 36, ${0.4 + pulse * 0.4})`;
                  ctx.lineWidth = 2;
                  ctx.strokeRect(px + 3, py + 3, TILE_SIZE - 6, TILE_SIZE - 6);
                }
              }
            }

            // Core Boss Beacon (visible through fog so destination is always clear)
            const isBossTile =
              !isBossDead &&
              ((curBossPos && curBossPos[0] === x && curBossPos[1] === y) || baseTile === MapTileType.CORE);
            if (isBossTile) {
              ctx.strokeStyle = `rgba(239, 68, 68, ${0.55 + pulse * 0.45})`;
              ctx.lineWidth = 2;
              ctx.strokeRect(px + 3, py + 3, TILE_SIZE - 6, TILE_SIZE - 6);
              ctx.fillStyle = '#ef4444';
              ctx.fillRect(px + TILE_SIZE - 10, py + TILE_SIZE - 10, 6, 6);
            }

            // Active Bounty target beacon (visible even through fog!)
            if (bountyTargets.has(`${x},${y}`)) {
              ctx.strokeStyle = `rgba(245, 158, 11, ${0.55 + pulse * 0.45})`;
              ctx.lineWidth = 2;
              ctx.strokeRect(px + 4, py + 4, TILE_SIZE - 8, TILE_SIZE - 8);
              ctx.fillStyle = '#fbbf24';
              ctx.fillRect(px + 4, py + 4, 6, 6);
            }
          }
        }

        // 3. Adjacent walkable highlight or hover cursor
        const hov = hoverRef.current;
        if (hov) {
          const [hx, hy] = hov;
          const dist = Math.abs(hx - pPos[0]) + Math.abs(hy - pPos[1]);
          ctx.strokeStyle = dist === 1 ? '#fde047' : dist === 0 ? '#38bdf8' : 'rgba(226, 232, 240, 0.35)';
          ctx.lineWidth = 2;
          ctx.strokeRect(hx * TILE_SIZE + 2, hy * TILE_SIZE + 2, TILE_SIZE - 4, TILE_SIZE - 4);
        }

        // 4. Hero Sprite
        const heroSprite = getHeroSprite(curJob);
        const hxPx = Math.round(tw.renderX * TILE_SIZE);
        const hyPx = Math.round(tw.renderY * TILE_SIZE);
        const heroBob = Math.round(Math.sin(timeSec * 4.2) * 1.5);

        // Ground shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.fillRect(hxPx + 14, hyPx + 45, 28, 6);

        // Hero highlight ring
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
        ctx.lineWidth = 2;
        ctx.strokeRect(hxPx + 2, hyPx + 2, TILE_SIZE - 4, TILE_SIZE - 4);

        ctx.drawImage(heroSprite, hxPx + 6, hyPx + 4 + heroBob, 44, 44);

        // 5. Ambient floating fireflies / embers on explored cells
        for (const p of particles) {
          p.y -= p.speed * dt;
          if (p.y < 0) p.y = CANVAS_H;
          const gx = Math.min(9, Math.max(0, Math.floor(p.x / TILE_SIZE)));
          const gy = Math.min(9, Math.max(0, Math.floor(p.y / TILE_SIZE)));
          if (!curMap.explored[gy]?.[gx]) continue;
          const z = zoneOf(gx, gy);
          const drift = Math.sin(timeSec * 2 + p.phase) * 4;
          ctx.fillStyle = z === 'core' ? 'rgba(249, 115, 22, 0.55)' : z === 'mid' ? 'rgba(167, 139, 250, 0.45)' : 'rgba(253, 224, 71, 0.45)';
          ctx.fillRect(Math.round(p.x + drift), Math.round(p.y), 2, 2);
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const getTileFromEvent = (e: React.MouseEvent<HTMLCanvasElement>): [number, number] | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor(((e.clientX - rect.left) / rect.width) * 10);
    const y = Math.floor(((e.clientY - rect.top) / rect.height) * 10);
    if (x < 0 || x >= 10 || y < 0 || y >= 10) return null;
    return [x, y];
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const coords = getTileFromEvent(e);
    hoverRef.current = coords;
    if (!coords) {
      setHoverInfo(null);
      return;
    }
    const [x, y] = coords;
    const explored = map.explored[y][x];
    const visited = map.visited[y][x];
    const base = map.baseGrid[y][x];
    const isElite = map.eliteEnemies.some(([ex, ey]) => ex === x && ey === y);
    const label = !explored
      ? '未知迷雾'
      : base === MapTileType.ENEMY && isElite
      ? '精英强敌！'
      : base === MapTileType.ITEM && map.valuableTreasures.some(([tx, ty]) => tx === x && ty === y)
      ? '珍贵宝箱'
      : TILE_LABELS[base] ?? '未知地点';
    const biomeSpec = BIOME_INFO[biomeOf(map, x, y)];
    setHoverInfo({
      x,
      y,
      label,
      zone: zoneName(zoneOf(x, y)),
      biomeName: biomeSpec.name,
      biomeEffect: biomeSpec.shortEffect,
      explored,
      visited,
      isElite,
    });
  };

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const coords = getTileFromEvent(e);
    if (!coords) return;
    const [x, y] = coords;
    const dx = x - playerPos[0];
    const dy = y - playerPos[1];
    if (Math.abs(dx) + Math.abs(dy) === 1) {
      onMove(dx, dy);
    } else if (dx === 0 && dy === 0) {
      onRevisit();
    }
  };

  return (
    <div className="relative w-full max-w-[580px] aspect-square mx-auto select-none">
      <canvas
        ref={canvasRef}
        width={CANVAS_W}
        height={CANVAS_H}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => {
          hoverRef.current = null;
          setHoverInfo(null);
        }}
        onClick={handleClick}
        className="w-full h-full block rounded border-2 border-[#473c2d] bg-[#0c0f14] cursor-pointer shadow-[0_12px_36px_rgba(0,0,0,0.65)]"
        style={{ imageRendering: 'pixelated' }}
      />
      {hoverInfo && (
        <div className="pointer-events-none absolute top-2.5 left-2.5 bg-[#0e1118]/92 border border-[#473c2d] px-2.5 py-1.5 rounded text-xs text-slate-200 shadow-lg">
          <div className="flex items-center gap-2">
            <span className="font-mono text-amber-300">
              ({hoverInfo.x},{hoverInfo.y})
            </span>
            <span className={hoverInfo.isElite && hoverInfo.explored ? 'text-rose-400 font-semibold' : 'text-slate-100 font-medium'}>
              {hoverInfo.label}
            </span>
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {hoverInfo.zone} · {hoverInfo.explored ? `${hoverInfo.biomeName} (${hoverInfo.biomeEffect})` : '迷雾地形'} ·{' '}
            {hoverInfo.visited ? '已踏足' : hoverInfo.explored ? '已侦察' : '未探索'}
          </div>
        </div>
      )}
    </div>
  );
};
