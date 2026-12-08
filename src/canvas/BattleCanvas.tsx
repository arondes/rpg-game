import React, { useEffect, useRef } from 'react';
import type { BattleAnimationCue, BattleContext, BiomeId, ElementType, EnemyState, JobId, ZoneId } from '../game/types';
import { getEnemySprite, getHeroSprite } from './pixelSprites';

interface BattleCanvasProps {
  job: JobId;
  zone: ZoneId;
  biome?: BiomeId;
  battle: BattleContext;
  cues: BattleAnimationCue[];
  onSelectTarget: (aliveIndex: number) => void;
}

const CANVAS_W = 800;
const CANVAS_H = 380;

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  text: string;
  color: string;
  big: boolean;
}

interface Projectile {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  progress: number;
  duration: number;
  color: string;
  element: ElementType;
}

interface SlashArc {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  color: string;
  flip: boolean;
}

const ELEMENT_COLORS: Record<ElementType, string> = {
  physical: '#f8fafc',
  fire: '#f97316',
  ice: '#38bdf8',
  lightning: '#fde047',
  holy: '#fef08a',
  poison: '#84cc16',
  shadow: '#a855f7',
};

function getEnemyPositions(totalEnemies: number): Array<{ x: number; y: number }> {
  if (totalEnemies === 1) return [{ x: 585, y: 245 }];
  if (totalEnemies === 2) return [{ x: 545, y: 225 }, { x: 660, y: 270 }];
  return [
    { x: 560, y: 215 },
    { x: 665, y: 170 },
    { x: 665, y: 278 },
  ];
}

export const BattleCanvas: React.FC<BattleCanvasProps> = ({
  job,
  zone,
  biome,
  battle,
  cues,
  onSelectTarget,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef({ job, zone, biome, battle });
  propsRef.current = { job, zone, biome, battle };

  const processedCueIdsRef = useRef<Set<string>>(new Set());
  const animStateRef = useRef({
    trauma: 0,
    hitstop: 0,
    heroFlash: 0,
    heroLunge: 0,
    heroBlockTimer: 0,
    enemyFlash: [0, 0, 0],
    enemyLunge: [0, 0, 0],
    enemyDissolve: [0, 0, 0],
    particles: Array.from({ length: 128 }, (): Particle => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 1,
      size: 4,
      color: '#fff',
    })),
    particleCursor: 0,
    popups: [] as FloatingText[],
    projectiles: [] as Projectile[],
    slashes: [] as SlashArc[],
  });

  // Reset processed cue set & transient visual state when a new battle starts
  useEffect(() => {
    processedCueIdsRef.current.clear();
    const st = animStateRef.current;
    st.hitstop = 0;
    st.trauma = 0;
    st.enemyFlash = [0, 0, 0];
    st.enemyLunge = [0, 0, 0];
    st.enemyDissolve = [0, 0, 0];
    st.heroFlash = 0;
    st.heroLunge = 0;
    st.heroBlockTimer = 0;
    st.projectiles = [];
    st.slashes = [];
    st.popups = [];
    for (const p of st.particles) {
      p.active = false;
    }
  }, [battle.mainEnemy.id]);

  // Queue newly emitted cues
  useEffect(() => {
    const st = animStateRef.current;
    const allFoes = [battle.mainEnemy, ...battle.escorts];
    const enemyCoords = getEnemyPositions(allFoes.length);
    const heroPos = { x: 185, y: 245 };

    const spawnBurst = (cx: number, cy: number, color: string, count: number, speed = 130) => {
      for (let i = 0; i < count; i++) {
        const p = st.particles[st.particleCursor];
        st.particleCursor = (st.particleCursor + 1) % st.particles.length;
        const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const spd = speed * (0.4 + Math.random() * 0.8);
        p.active = true;
        p.x = cx + (Math.random() - 0.5) * 14;
        p.y = cy + (Math.random() - 0.5) * 14;
        p.vx = Math.cos(ang) * spd;
        p.vy = Math.sin(ang) * spd - 20;
        p.life = 0.45 + Math.random() * 0.25;
        p.maxLife = p.life;
        p.size = 3 + Math.floor(Math.random() * 4);
        p.color = color;
      }
    };

    for (const cue of cues) {
      if (processedCueIdsRef.current.has(cue.id)) continue;
      processedCueIdsRef.current.add(cue.id);

      const targetPos =
        cue.target === 'player'
          ? heroPos
          : enemyCoords[Math.min(cue.targetIndex, enemyCoords.length - 1)] ?? enemyCoords[0];
      const actorPos =
        cue.actor === 'player'
          ? heroPos
          : enemyCoords[Math.min(cue.actorIndex, enemyCoords.length - 1)] ?? enemyCoords[0];
      const elemColor = ELEMENT_COLORS[cue.element ?? 'physical'];

      if (cue.kind === 'slash') {
        st.heroLunge = 1;
        st.enemyFlash[cue.targetIndex] = 0.14;
        st.slashes.push({ x: targetPos.x, y: targetPos.y, life: 0.22, maxLife: 0.22, color: cue.isCrit ? '#fbbf24' : '#f8fafc', flip: false });
        st.hitstop = cue.isCrit ? 0.065 : 0.04;
        st.trauma = Math.min(1, st.trauma + (cue.isCrit ? 0.55 : 0.3));
        spawnBurst(targetPos.x, targetPos.y, cue.isCrit ? '#fbbf24' : '#e2e8f0', cue.isCrit ? 18 : 10);
        if (cue.value !== undefined) {
          st.popups.push({
            x: targetPos.x,
            y: targetPos.y - 45,
            vy: -48,
            life: 0.95,
            maxLife: 0.95,
            text: cue.isCrit ? `暴击 -${cue.value}!` : `-${cue.value}`,
            color: cue.isCrit ? '#fde047' : '#ffffff',
            big: Boolean(cue.isCrit),
          });
        }
      } else if (cue.kind === 'spell') {
        const isHeroCast = cue.actor === 'player';
        if (isHeroCast) st.heroLunge = 0.65;
        else st.enemyLunge[cue.actorIndex] = 0.7;

        st.projectiles.push({
          x0: actorPos.x,
          y0: actorPos.y - 16,
          x1: targetPos.x,
          y1: targetPos.y - 16,
          progress: 0,
          duration: 0.24,
          color: elemColor,
          element: cue.element ?? 'fire',
        });
        if (cue.target === 'player') st.heroFlash = 0.16;
        else st.enemyFlash[cue.targetIndex] = 0.16;
        st.trauma = Math.min(1, st.trauma + 0.36);
        st.hitstop = 0.045;
        spawnBurst(targetPos.x, targetPos.y - 10, elemColor, 16, 150);
        if (cue.value !== undefined) {
          st.popups.push({
            x: targetPos.x,
            y: targetPos.y - 48,
            vy: -44,
            life: 1.0,
            maxLife: 1.0,
            text: `-${cue.value}`,
            color: elemColor,
            big: true,
          });
        }
      } else if (cue.kind === 'hit') {
        if (cue.actor === 'enemy') st.enemyLunge[cue.actorIndex] = 1;
        if (cue.target === 'player') {
          st.heroFlash = 0.16;
          st.slashes.push({ x: heroPos.x, y: heroPos.y, life: 0.22, maxLife: 0.22, color: '#ef4444', flip: true });
        } else {
          st.enemyFlash[cue.targetIndex] = 0.14;
        }
        st.trauma = Math.min(1, st.trauma + (cue.isCrit ? 0.6 : 0.32));
        spawnBurst(targetPos.x, targetPos.y, '#ef4444', 12);
        if (cue.value !== undefined) {
          st.popups.push({
            x: targetPos.x,
            y: targetPos.y - 44,
            vy: -42,
            life: 0.9,
            maxLife: 0.9,
            text: cue.label ? `${cue.label} -${cue.value}` : `-${cue.value}`,
            color: cue.target === 'player' ? '#fb7185' : '#fbbf24',
            big: Boolean(cue.isCrit),
          });
        }
      } else if (cue.kind === 'heal') {
        spawnBurst(targetPos.x, targetPos.y - 10, cue.element === 'ice' ? '#38bdf8' : '#4ade80', 14, 90);
        st.popups.push({
          x: targetPos.x,
          y: targetPos.y - 46,
          vy: -36,
          life: 1.0,
          maxLife: 1.0,
          text: cue.label ?? `+${cue.value ?? 0}`,
          color: cue.element === 'ice' ? '#38bdf8' : '#4ade80',
          big: false,
        });
      } else if (cue.kind === 'block') {
        st.heroBlockTimer = 0.65;
        spawnBurst(heroPos.x + 24, heroPos.y - 10, '#60a5fa', 10, 75);
        st.popups.push({
          x: heroPos.x,
          y: heroPos.y - 48,
          vy: -30,
          life: 0.9,
          maxLife: 0.9,
          text: cue.label ?? '格挡',
          color: '#60a5fa',
          big: false,
        });
      } else if (cue.kind === 'miss') {
        st.popups.push({
          x: targetPos.x,
          y: targetPos.y - 42,
          vy: -35,
          life: 0.85,
          maxLife: 0.85,
          text: '闪避!',
          color: '#94a3b8',
          big: false,
        });
      } else if (cue.kind === 'reaction' || cue.kind === 'stagger') {
        st.hitstop = 0.065;
        st.trauma = Math.min(1, st.trauma + 0.45);
        spawnBurst(targetPos.x, targetPos.y - 16, cue.kind === 'stagger' ? '#fbbf24' : elemColor, 20, 175);
        st.popups.push({
          x: targetPos.x,
          y: targetPos.y - 70,
          vy: -28,
          life: 1.2,
          maxLife: 1.2,
          text: cue.label ?? '反应！',
          color: '#fde047',
          big: true,
        });
      } else if (cue.kind === 'dot') {
        spawnBurst(targetPos.x, targetPos.y - 8, '#84cc16', 8, 70);
        if (cue.value !== undefined) {
          st.popups.push({
            x: targetPos.x,
            y: targetPos.y - 36,
            vy: -34,
            life: 0.85,
            maxLife: 0.85,
            text: `-${cue.value}`,
            color: '#a3e635',
            big: false,
          });
        }
      } else if (cue.kind === 'charge') {
        spawnBurst(targetPos.x, targetPos.y - 10, '#f97316', 12, 85);
        st.popups.push({
          x: targetPos.x,
          y: targetPos.y - 52,
          vy: -25,
          life: 0.9,
          maxLife: 0.9,
          text: '蓄力!',
          color: '#fb923c',
          big: false,
        });
      } else if (cue.kind === 'ko') {
        st.enemyDissolve[cue.targetIndex] = 0.01;
        spawnBurst(targetPos.x, targetPos.y - 10, '#e2e8f0', 22, 160);
      }
    }
  }, [cues, battle.mainEnemy, battle.escorts]);

  // Pre-rendered static biome backdrops
  const bgCacheRef = useRef<Record<string, HTMLCanvasElement>>({});
  const getBackdrop = (z: ZoneId, b?: BiomeId): HTMLCanvasElement => {
    const key = b ?? z;
    const existing = bgCacheRef.current[key];
    if (existing) return existing;
    const bg = document.createElement('canvas');
    bg.width = CANVAS_W;
    bg.height = CANVAS_H;
    const bctx = bg.getContext('2d');
    if (bctx) {
      bctx.imageSmoothingEnabled = false;
      if (key === 'meadow' || key === 'outer') {
        bctx.fillStyle = '#181e2c';
        bctx.fillRect(0, 0, CANVAS_W, 225);
        bctx.fillStyle = '#242e3f';
        bctx.fillRect(0, 120, CANVAS_W, 105);
        bctx.fillStyle = '#1d2534';
        for (let x = 0; x < CANVAS_W; x += 60) {
          bctx.fillRect(x, 145 + ((x * 7) % 28), 64, 80);
        }
        bctx.fillStyle = '#2c3545';
        bctx.fillRect(620, 75, 58, 150);
        bctx.fillRect(612, 65, 22, 16);
        bctx.fillRect(654, 68, 28, 13);
        bctx.fillStyle = '#243429';
        bctx.fillRect(0, 225, CANVAS_W, 155);
        bctx.fillStyle = '#1d2b22';
        for (let i = 0; i < 40; i++) {
          bctx.fillRect((i * 47) % CANVAS_W, 232 + ((i * 23) % 140), 18, 4);
        }
      } else if (key === 'swamp') {
        bctx.fillStyle = '#0f1b17';
        bctx.fillRect(0, 0, CANVAS_W, 225);
        bctx.fillStyle = '#1a2f24';
        for (let x = 30; x < CANVAS_W; x += 110) {
          bctx.fillRect(x, 55, 20, 170);
          bctx.fillRect(x - 16, 48, 52, 34);
        }
        bctx.fillStyle = '#192a1e';
        bctx.fillRect(0, 225, CANVAS_W, 155);
        bctx.fillStyle = '#365314';
        for (let i = 0; i < 16; i++) {
          bctx.fillRect((i * 67) % (CANVAS_W - 40), 250 + ((i * 31) % 100), 42, 10);
        }
      } else if (key === 'frost') {
        bctx.fillStyle = '#0f1c2e';
        bctx.fillRect(0, 0, CANVAS_W, 225);
        bctx.fillStyle = '#1e3a5f';
        for (let x = 0; x < CANVAS_W; x += 68) {
          bctx.fillRect(x, 120 + ((x * 5) % 45), 72, 105);
        }
        bctx.fillStyle = '#1b3149';
        bctx.fillRect(0, 225, CANVAS_W, 155);
        bctx.fillStyle = '#38bdf8';
        for (let i = 0; i < 24; i++) {
          bctx.fillRect((i * 59) % CANVAS_W, 238 + ((i * 19) % 120), 20, 3);
        }
      } else if (key === 'ruins' || key === 'mid') {
        bctx.fillStyle = '#111623';
        bctx.fillRect(0, 0, CANVAS_W, 225);
        bctx.fillStyle = '#1b2236';
        for (let x = 20; x < CANVAS_W; x += 95) {
          bctx.fillRect(x, 40, 24, 185);
          bctx.fillRect(x - 18, 55, 60, 46);
        }
        bctx.fillStyle = '#334155';
        bctx.fillRect(360, 110, 18, 115);
        bctx.fillRect(442, 110, 18, 115);
        bctx.fillRect(352, 98, 116, 20);
        bctx.fillStyle = '#1b2032';
        bctx.fillRect(0, 225, CANVAS_W, 155);
        bctx.fillStyle = '#4c1d95';
        for (let i = 0; i < 22; i++) {
          bctx.fillRect((i * 53) % CANVAS_W, 235 + ((i * 19) % 130), 22, 4);
        }
      } else {
        bctx.fillStyle = '#190f15';
        bctx.fillRect(0, 0, CANVAS_W, 225);
        bctx.fillStyle = '#2d151d';
        for (let x = 0; x < CANVAS_W; x += 72) {
          bctx.fillRect(x, 125 + ((x * 11) % 35), 76, 100);
        }
        bctx.fillStyle = '#9a3412';
        bctx.fillRect(0, 212, CANVAS_W, 14);
        bctx.fillStyle = '#ea580c';
        bctx.fillRect(0, 218, CANVAS_W, 7);
        bctx.fillStyle = '#22171b';
        bctx.fillRect(0, 225, CANVAS_W, 155);
        bctx.fillStyle = '#7c2d12';
        for (let i = 0; i < 18; i++) {
          bctx.fillRect((i * 61) % CANVAS_W, 250 + ((i * 29) % 110), 28, 3);
        }
      }
    }
    bgCacheRef.current[key] = bg;
    return bg;
  };

  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const frame = (now: number) => {
      const rawDt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      const st = animStateRef.current;
      let dt = rawDt;
      if (st.hitstop > 0) {
        st.hitstop = Math.max(0, st.hitstop - rawDt);
        dt = 0;
      }
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        ctx.imageSmoothingEnabled = false;
        const { job: curJob, zone: curZone, biome: curBiome, battle: curBattle } = propsRef.current;
        const allFoes = [curBattle.mainEnemy, ...curBattle.escorts];
        const aliveList = allFoes.filter((f) => f.HP > 0);
        const targetFoe = aliveList[Math.min(curBattle.targetIndex, Math.max(0, aliveList.length - 1))];
        const enemyCoords = getEnemyPositions(allFoes.length);

        // Update timers
        st.trauma = Math.max(0, st.trauma - dt * 2.6);
        st.heroFlash = Math.max(0, st.heroFlash - dt);
        st.heroLunge = Math.max(0, st.heroLunge - dt * 4.5);
        st.heroBlockTimer = Math.max(0, st.heroBlockTimer - dt);
        for (let i = 0; i < 3; i++) {
          st.enemyFlash[i] = Math.max(0, st.enemyFlash[i] - dt);
          st.enemyLunge[i] = Math.max(0, st.enemyLunge[i] - dt * 4.5);
          if (st.enemyDissolve[i] > 0 && st.enemyDissolve[i] < 1) {
            st.enemyDissolve[i] = Math.min(1, st.enemyDissolve[i] + dt * 2.8);
          }
        }

        const shakeMag = st.trauma * st.trauma * 10;
        const shakeX = Math.round((Math.random() * 2 - 1) * shakeMag);
        const shakeY = Math.round((Math.random() * 2 - 1) * shakeMag);

        ctx.save();
        ctx.translate(shakeX, shakeY);

        // 1. Backdrop
        ctx.drawImage(getBackdrop(curZone, curBiome ?? curBattle.biome), 0, 0);

        const tSec = now * 0.001;

        // 2. Hero Sprite
        const heroX = 185 + Math.round(Math.sin(st.heroLunge * Math.PI) * 34);
        const heroY = 245 + Math.round(Math.sin(tSec * 3.8) * 2);
        const heroSprite = getHeroSprite(curJob);

        // Hero shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
        ctx.fillRect(heroX - 30, 294, 60, 12);

        ctx.save();
        if (st.heroFlash > 0) {
          ctx.filter = 'brightness(3.2)';
        }
        ctx.drawImage(heroSprite, heroX - 44, heroY - 40, 88, 88);
        ctx.restore();

        // Block shield aura
        if (st.heroBlockTimer > 0) {
          ctx.strokeStyle = `rgba(96, 165, 250, ${0.5 + 0.4 * Math.sin(tSec * 12)})`;
          ctx.lineWidth = 4;
          ctx.strokeRect(heroX - 46, heroY - 44, 92, 92);
        }

        // 3. Enemies
        allFoes.forEach((foe, idx) => {
          const pos = enemyCoords[idx] ?? enemyCoords[0];
          const dissolve = foe.HP <= 0 ? (st.enemyDissolve[idx] || 1) : 0;
          if (dissolve >= 1) return;

          const scale = foe.isBoss ? 114 : foe.enemyType === 'elite' ? 104 : foe.isEscort ? 76 : 88;
          const ex = pos.x - Math.round(Math.sin(st.enemyLunge[idx] * Math.PI) * 28);
          const ey = pos.y + Math.round(Math.sin(tSec * 3.4 + idx * 1.4) * 2.5);

          // Shadow
          ctx.fillStyle = `rgba(0, 0, 0, ${0.48 * (1 - dissolve)})`;
          ctx.fillRect(ex - Math.round(scale * 0.36), pos.y + Math.round(scale * 0.5), Math.round(scale * 0.72), 12);

          // Boss or Elite aura
          if (foe.isBoss) {
            ctx.strokeStyle = `rgba(239, 68, 68, ${0.55 + 0.35 * Math.sin(tSec * 5)})`;
            ctx.lineWidth = 3;
            ctx.strokeRect(ex - scale / 2 - 6, ey - scale / 2 - 6, scale + 12, scale + 12);
          } else if (foe.enemyType === 'elite') {
            ctx.strokeStyle = foe.phaseTwo ? 'rgba(239, 68, 68, 0.75)' : 'rgba(251, 191, 36, 0.55)';
            ctx.lineWidth = 2;
            ctx.strokeRect(ex - scale / 2 - 4, ey - scale / 2 - 4, scale + 8, scale + 8);
          }

          // Target selection bracket
          if (foe === targetFoe && foe.HP > 0) {
            const p = 2 + Math.round(Math.sin(tSec * 6) * 2);
            const half = scale / 2 + 8 + p;
            ctx.strokeStyle = '#fbbf24';
            ctx.lineWidth = 3;
            // Corners
            ctx.beginPath();
            ctx.moveTo(ex - half, ey - half + 12);
            ctx.lineTo(ex - half, ey - half);
            ctx.lineTo(ex - half + 12, ey - half);
            ctx.moveTo(ex + half - 12, ey - half);
            ctx.lineTo(ex + half, ey - half);
            ctx.lineTo(ex + half, ey - half + 12);
            ctx.moveTo(ex - half, ey + half - 12);
            ctx.lineTo(ex - half, ey + half);
            ctx.lineTo(ex - half + 12, ey + half);
            ctx.moveTo(ex + half - 12, ey + half);
            ctx.lineTo(ex + half, ey + half);
            ctx.lineTo(ex + half, ey + half - 12);
            ctx.stroke();
          }

          const sprite = getEnemySprite(foe.name, foe.enemyType === 'elite');
          ctx.save();
          if (dissolve > 0) ctx.globalAlpha = Math.max(0, 1 - dissolve);
          if (st.enemyFlash[idx] > 0) ctx.filter = 'brightness(3.5)';
          ctx.drawImage(sprite, ex - scale / 2, ey - scale / 2, scale, scale);
          ctx.restore();

          // Intent telegraph icon & label above enemy
          if (foe.HP > 0 && foe.intent) {
            const badgeY = ey - scale / 2 - 28;
            const kind = foe.intent.kind;
            const badgeColor =
              kind === 'heavy'
                ? '#ef4444'
                : kind === 'cast'
                ? '#a855f7'
                : kind === 'charge'
                ? '#f97316'
                : kind === 'heal'
                ? '#22c55e'
                : kind === 'stunned'
                ? '#94a3b8'
                : '#fbbf24';
            const badgeLabel =
              kind === 'heavy'
                ? '💥 重击'
                : kind === 'cast'
                ? '⚡ 施法'
                : kind === 'charge'
                ? '🔥 蓄力'
                : kind === 'heal'
                ? '💚 自愈'
                : kind === 'stunned'
                ? '💫 眩晕'
                : '⚔ 攻击';

            ctx.fillStyle = 'rgba(10, 13, 20, 0.86)';
            ctx.fillRect(ex - 36, badgeY, 72, 20);
            ctx.strokeStyle = badgeColor;
            ctx.lineWidth = 1.5;
            ctx.strokeRect(ex - 36, badgeY, 72, 20);
            ctx.fillStyle = badgeColor;
            ctx.font = 'bold 12px "Noto Sans SC", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(badgeLabel, ex, badgeY + 10);
          }

          // Active Elemental & Vulnerable status indicators below enemy sprite
          if (foe.HP > 0) {
            const chips: Array<{ text: string; color: string }> = [];
            if (foe.vulnerableTurns > 0) chips.push({ text: '破绽', color: '#fbbf24' });
            if (foe.effects.some((ef) => ef.kind === 'chill')) chips.push({ text: '❄冰', color: '#38bdf8' });
            if (foe.effects.some((ef) => ef.kind === 'shock')) chips.push({ text: '⚡雷', color: '#fde047' });
            if (foe.effects.some((ef) => ef.kind === 'dot')) chips.push({ text: '☠毒', color: '#84cc16' });
            if (foe.effects.some((ef) => ef.kind === 'stun')) chips.push({ text: '💫晕', color: '#cbd5e1' });
            if (chips.length > 0) {
              const totalW = chips.length * 36 + (chips.length - 1) * 4;
              let sx = Math.round(ex - totalW / 2);
              const sy = ey + Math.round(scale / 2) + 8;
              ctx.font = 'bold 11px "Noto Sans SC", sans-serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              for (const chip of chips.slice(0, 4)) {
                ctx.fillStyle = 'rgba(10, 13, 20, 0.88)';
                ctx.fillRect(sx, sy, 36, 17);
                ctx.strokeStyle = chip.color;
                ctx.lineWidth = 1;
                ctx.strokeRect(sx, sy, 36, 17);
                ctx.fillStyle = chip.color;
                ctx.fillText(chip.text, sx + 18, sy + 9);
                sx += 40;
              }
            }
          }
        });

        // 4. Slash arcs
        for (let i = st.slashes.length - 1; i >= 0; i--) {
          const s = st.slashes[i];
          s.life -= dt;
          if (s.life <= 0) {
            st.slashes.splice(i, 1);
            continue;
          }
          const alpha = s.life / s.maxLife;
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = s.color;
          ctx.lineWidth = 5;
          ctx.beginPath();
          const startAng = s.flip ? Math.PI * 0.7 : -Math.PI * 0.35;
          const endAng = s.flip ? Math.PI * 1.4 : Math.PI * 0.35;
          ctx.arc(s.x, s.y, 44, startAng, endAng);
          ctx.stroke();
          ctx.restore();
        }

        // 5. Spell Projectiles
        for (let i = st.projectiles.length - 1; i >= 0; i--) {
          const pr = st.projectiles[i];
          pr.progress += dt / pr.duration;
          if (pr.progress >= 1) {
            st.projectiles.splice(i, 1);
            continue;
          }
          const t = pr.progress;
          const cx = pr.x0 + (pr.x1 - pr.x0) * t;
          const cy = pr.y0 + (pr.y1 - pr.y0) * t - Math.sin(t * Math.PI) * 28;
          ctx.fillStyle = pr.color;
          ctx.fillRect(Math.round(cx - 8), Math.round(cy - 8), 16, 16);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(Math.round(cx - 4), Math.round(cy - 4), 8, 8);
        }

        // 6. Particles (zero-GC ring buffer)
        for (const p of st.particles) {
          if (!p.active) continue;
          p.life -= dt;
          if (p.life <= 0) {
            p.active = false;
            continue;
          }
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vy += 220 * dt;
          ctx.save();
          ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
          ctx.fillStyle = p.color;
          ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
          ctx.restore();
        }

        // 7. Floating damage & reaction popups
        for (let i = st.popups.length - 1; i >= 0; i--) {
          const pop = st.popups[i];
          pop.life -= dt;
          if (pop.life <= 0) {
            st.popups.splice(i, 1);
            continue;
          }
          pop.y += pop.vy * dt;
          pop.vy *= 0.94;
          ctx.save();
          ctx.globalAlpha = Math.min(1, (pop.life / pop.maxLife) * 1.4);
          ctx.font = pop.big ? 'bold 20px "JetBrains Mono", monospace' : 'bold 15px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#000000';
          ctx.fillText(pop.text, Math.round(pop.x) + 2, Math.round(pop.y) + 2);
          ctx.fillStyle = pop.color;
          ctx.fillText(pop.text, Math.round(pop.x), Math.round(pop.y));
          ctx.restore();
        }

        ctx.restore();
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / rect.width) * CANVAS_W;
    const cy = ((e.clientY - rect.top) / rect.height) * CANVAS_H;

    const allFoes = [battle.mainEnemy, ...battle.escorts];
    const coords = getEnemyPositions(allFoes.length);
    const aliveList: EnemyState[] = [];
    allFoes.forEach((f) => {
      if (f.HP > 0) aliveList.push(f);
    });

    for (let i = 0; i < allFoes.length; i++) {
      const foe = allFoes[i];
      if (foe.HP <= 0) continue;
      const pos = coords[i] ?? coords[0];
      if (Math.abs(cx - pos.x) <= 58 && Math.abs(cy - pos.y) <= 58) {
        const aliveIdx = aliveList.indexOf(foe);
        if (aliveIdx !== -1) onSelectTarget(aliveIdx);
        return;
      }
    }
  };

  return (
    <canvas
      ref={canvasRef}
      width={CANVAS_W}
      height={CANVAS_H}
      onClick={handleClick}
      className="w-full h-auto aspect-[800/380] block rounded border-2 border-[#473c2d] bg-[#0e1118] cursor-pointer shadow-[0_12px_32px_rgba(0,0,0,0.65)]"
      style={{ imageRendering: 'pixelated' }}
    />
  );
};
