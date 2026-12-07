import type { JobId } from '../game/types';

type Palette = Record<string, string>;

const spriteCache = new Map<string, HTMLCanvasElement>();

function renderGridToCanvas(rows: string[], palette: Palette): HTMLCanvasElement {
  const h = rows.length;
  const w = rows[0]?.length ?? 16;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.imageSmoothingEnabled = false;

  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      if (ch === '.' || !palette[ch]) continue;
      ctx.fillStyle = palette[ch];
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return canvas;
}

function getCached(key: string, builder: () => HTMLCanvasElement): HTMLCanvasElement {
  let c = spriteCache.get(key);
  if (!c) {
    c = builder();
    spriteCache.set(key, c);
  }
  return c;
}

// 16x16 Hero Sprites
const WARRIOR_ROWS = [
  '......RRRR......',
  '.....RRRRRR.....',
  '....SSSSSSSS....',
  '....SSKWWKSS....',
  '....SSSSSSSS....',
  '...CCSSSSSSCC...',
  '..CCCSGGGGSCCC..',
  '..CCBSGGGGSBCC..',
  '..BBBSGGGGSBBB..',
  '..BB.DDDDDD.BB..',
  '..B..DDDDDD..S..',
  '.....DD..DD..S..',
  '.....SS..SS..S..',
  '.....SS..SS..G..',
  '....BBB..BBB....',
  '................',
];

const WARRIOR_PALETTE: Palette = {
  R: '#e04f3e',
  S: '#9aa7b8',
  K: '#1b1f29',
  W: '#f8fafc',
  C: '#b91c1c',
  G: '#eab308',
  B: '#5c3b28',
  D: '#475569',
};

const MAGE_ROWS = [
  '.......VV.......',
  '......VVVV......',
  '.....VVVVVV.....',
  '....GGGGGGGG....',
  '.....SSSSSS.....',
  '.....SKWWKS.....',
  '....VVVVVVVV....',
  '...VVVGVVGVVV...',
  '..CVVVVVVVVVVC..',
  '..C.VVGGGGVV.S..',
  '..B.VVVVVVVV.S..',
  '..B..VVVVVV..S..',
  '.....VV..VV..B..',
  '.....BB..BB..B..',
  '....BBB..BBB....',
  '................',
];

const MAGE_PALETTE: Palette = {
  V: '#3b5bdb',
  G: '#f59e0b',
  S: '#f1c69c',
  K: '#18181b',
  W: '#e0f2fe',
  C: '#38bdf8',
  B: '#5c3b28',
};

// 16x16 Enemy Archetypes
const GOBLIN_ROWS = [
  '................',
  '....GG....GG....',
  '...GGGGGGGGGG...',
  '....GGRGGRGG....',
  '....GGGGGGGG....',
  '.....GWWWWG.....',
  '....BBBBBBBB....',
  '...LBBBBBBBBL...',
  '...L.BBBBBB.S...',
  '.....BBBBBB.S...',
  '.....GG..GG.S...',
  '.....GG..GG.....',
  '....BBB..BBB....',
  '................',
  '................',
  '................',
];

const ORC_ROWS = [
  '......KKKK......',
  '....GGGGGGGG....',
  '...GGRGGGGGRG...',
  '...GGGGGGGGGG...',
  '...GGWWGGWWGG...',
  '..GGGGGGGGGGGG..',
  '..BBGGGGGGGGBB..',
  '.BBBDDDDDDDDBBB.',
  '.BB.DDDDDDDD.AA.',
  '.B..DDDDDDDD.AA.',
  '....BBBBBBBB.A..',
  '....GG....GG....',
  '....GG....GG....',
  '...BBB....BBB...',
  '................',
  '................',
];

const SKELETON_ROWS = [
  '.....WWWWWW.....',
  '....WWWWWWWW....',
  '....WWKWWKWW....',
  '....WWWWWWWW....',
  '.....WKWKWK.....',
  '......WWWW......',
  '....WWWWWWWW....',
  '...WW.WWWW.WW...',
  '..SS..WWWW..AA..',
  '..SS..WWWW..AA..',
  '......W..W..A...',
  '.....WW..WW.....',
  '.....WW..WW.....',
  '....WWW..WWW....',
  '................',
  '................',
];

const FLAME_ROWS = [
  '......OO.Y......',
  '....OYYYYYOO....',
  '...ORRRRRRRRO...',
  '..ORRYRRRRRYRO..',
  '..ORRRRRRRRRRO..',
  '..ORROOOOOORRO..',
  '...ORRRRRRRRO...',
  '..OORRRRRRRROO..',
  '.OORROYYYYORROO.',
  '.OOR.OYYYYO.ROO.',
  '.....ORRRRO.....',
  '....OOR..ROO....',
  '....OR....RO....',
  '...KKK....KKK...',
  '................',
  '................',
];

const FROST_ROWS = [
  '.....CC..CC.....',
  '....CCCCCCCC....',
  '...CCBBBBBBCC...',
  '...CBWWBBWWBC...',
  '....BBBBBBBB....',
  '...CCBBBBBBCC...',
  '..CCCWWWWWWCCC..',
  '..CC.BBBBBB.CC..',
  '..C..BBBBBB..C..',
  '....BBBBBBBB....',
  '...CCCBBBBCCC...',
  '...CC.BBBB.CC...',
  '.....CC..CC.....',
  '....CCC..CCC....',
  '................',
  '................',
];

const STORM_ROWS = [
  '......YYYY......',
  '....VVYYYYVV....',
  '...VVVVVVVVVV...',
  '..VVYWWVVWWYVV..',
  '..VVVVVVVVVVVV..',
  '.YYVVVVYYVVVVYY.',
  '.Y.VVVVVVVVVV.Y.',
  '...VVVVYYVVVV...',
  '..Y.VVVVVVVV.Y..',
  '.YY..VVVVVV..YY.',
  '......YYYY......',
  '.....YY..YY.....',
  '....YY....YY....',
  '................',
  '................',
  '................',
];

const WOLF_ROWS = [
  '................',
  '................',
  '...........GG.G.',
  '..........GGGGGG',
  '...GG....GGRGGGG',
  '..GGGGGGGGGGWWGG',
  '.GGGGGGGGGGGGG..',
  '.GGGGGGGGGGGG...',
  '..GGGGGGGGGG....',
  '..GG..GG..GG....',
  '..GG..GG..GG....',
  '.KK..KK..KK.....',
  '................',
  '................',
  '................',
  '................',
];

const VENOM_ROWS = [
  '................',
  '................',
  '.....PPPPPP.....',
  '...PPPPPPPPPP...',
  '..PPGGPPPPGGPP..',
  '..PPPPPPPPPPPP..',
  '.K.PPPPGGPPPP.K.',
  'KK.PPPPPPPPPP.KK',
  'K...PPPPPPPP...K',
  '.K..P.PPPP.P..K.',
  'K..K........K..K',
  '...K........K...',
  '................',
  '................',
  '................',
  '................',
];

const SHADOW_ROWS = [
  '......KKKK......',
  '.....KKKKKK.....',
  '....KKKKKKKK....',
  '....KKRKKRKK....',
  '....KKKKKKKK....',
  '...VVKKKKKKVV...',
  '..VVVKKKKKKVVV..',
  '..VV.KKKKKK.VV..',
  '..V..KKKKKK..V..',
  '....VVKKKKVV....',
  '...VV.KKKK.VV...',
  '..VV..KKKK..VV..',
  '.....KK..KK.....',
  '....KK....KK....',
  '................',
  '................',
];

const GOLEM_ROWS = [
  '....SSSSSSSS....',
  '...SSSSSSSSSS...',
  '...SSCCSSCCSS...',
  '...SSSSSSSSSS...',
  '..SSSSSSSSSSSS..',
  '.SSSSGGGGGSSSSS.',
  '.SSSGGGGGGGGSSS.',
  '.SS..DDDDDD..SS.',
  '.SS..DDDDDD..SS.',
  '.....DDDDDD.....',
  '....SSS..SSS....',
  '....SSS..SSS....',
  '...BBBB..BBBB...',
  '................',
  '................',
  '................',
];

const BOSS_ROWS = [
  '..YY........YY..',
  '..YYY..KK..YYY..',
  '...YYKKKKKKYY...',
  '...KKKKKKKKKK...',
  '..KKKRRKKRRKKK..',
  '..KKKKKKKKKKKK..',
  '.OOOKKYYYYKKOOO.',
  '.OOKKRRRRRRKKOO.',
  'OOKKRRRRRRRRKKOO',
  'O.KKKKKKKKKKKK.O',
  '..KKKOOOOOOKKK..',
  '..KKKKRRRRKKKK..',
  '...KKKK..KKKK...',
  '...KKK....KKK...',
  '..OOOO....OOOO..',
  '................',
];

const SLIME_ROWS = [
  '................',
  '................',
  '......CCCC......',
  '....CCCCCCCC....',
  '...CCCCCCCCCC...',
  '..CCCWWWWWWCCC..',
  '..CCCKWCCKWCCC..',
  '.CCCCCCCCCCCCCC.',
  '.CCCCBBBBBBCCCC.',
  '.CCCCCCCCCCCCCC.',
  '..CCCCCCCCCCCC..',
  '...CCCCCCCCCC...',
  '....CCCCCCCC....',
  '................',
  '................',
  '................',
];

const BEETLE_ROWS = [
  '................',
  '....K......K....',
  '...KK......KK...',
  '....KKKKKKKK....',
  '...KKGKKKKGKK...',
  '..KKKKKKKKKKKK..',
  '.KKDDDDDDDDDDKK.',
  '.KKDGGGGGGGGDKK.',
  'KK.DDDDDDDDDD.KK',
  'K..DDDDDDDDDD..K',
  'K..KKDDDDDDKK..K',
  '...KK.KKKK.KK...',
  '..KK........KK..',
  '................',
  '................',
  '................',
];

const VAMPIRE_ROWS = [
  '.....KKKKKK.....',
  '....KKKKKKKK....',
  '....KKSSSSKK....',
  '....KSRKKRSK....',
  '.....SSSSSS.....',
  '...CCWWWWWWCC...',
  '..CCCKKKKKKCCC..',
  '..CC.KKRRKK.CC..',
  '.CC..KKKKKK..CC.',
  '.C...KKRRKK...C.',
  '.....KKKKKK.....',
  '....CCKKKKCC....',
  '....CC.KK.CC....',
  '...CC..KK..CC...',
  '..BB........BB..',
  '................',
];

export type EnemySpriteArchetype =
  | 'boss'
  | 'goblin'
  | 'orc'
  | 'skeleton'
  | 'flame'
  | 'frost'
  | 'storm'
  | 'wolf'
  | 'venom'
  | 'shadow'
  | 'slime'
  | 'beetle'
  | 'vampire'
  | 'golem';

export function getEnemyArchetype(name: string): EnemySpriteArchetype {
  if (name.includes('卡洛斯') || name.includes('主宰')) return 'boss';
  if (name.includes('史莱姆')) return 'slime';
  if (name.includes('甲虫') || name.includes('虫')) return 'beetle';
  if (name.includes('吸血鬼') || name.includes('女妖') || name.includes('编织者') || name.includes('牧师')) return 'vampire';
  if (name.includes('哥布林') || name.includes('地精') || name.includes('盗墓') || name.includes('蛙人')) return 'goblin';
  if (name.includes('兽人') || name.includes('巨魔') || name.includes('掠夺')) return 'orc';
  if (name.includes('骷髅') || name.includes('僵尸') || name.includes('骑士') || name.includes('古墓')) return 'skeleton';
  if (name.includes('火') || name.includes('熔岩') || name.includes('熔核') || name.includes('主教') || name.includes('审判官') || name.includes('铸造师')) return 'flame';
  if (name.includes('冰') || name.includes('霜') || name.includes('水晶')) return 'frost';
  if (name.includes('雷') || name.includes('元素') || name.includes('构造') || name.includes('秘法') || name.includes('镜影')) return 'storm';
  if (name.includes('狼') || name.includes('鬣狗') || name.includes('猎豹') || name.includes('魔犬')) return 'wolf';
  if (name.includes('蜘蛛') || name.includes('蟾') || name.includes('巫医')) return 'venom';
  if (name.includes('暗影') || name.includes('幽魂') || name.includes('幽冥') || name.includes('刺客') || name.includes('猎魔') || name.includes('剑圣')) return 'shadow';
  return 'golem';
}

export function getHeroSprite(job: JobId): HTMLCanvasElement {
  return getCached(`hero_${job}`, () =>
    job === 'mage' ? renderGridToCanvas(MAGE_ROWS, MAGE_PALETTE) : renderGridToCanvas(WARRIOR_ROWS, WARRIOR_PALETTE)
  );
}

export function getEnemySprite(name: string, isElite = false): HTMLCanvasElement {
  const arch = getEnemyArchetype(name);
  return getCached(`enemy_${name}_${arch}_${isElite ? 'elite' : 'std'}`, () => {
    switch (arch) {
      case 'boss':
        return renderGridToCanvas(BOSS_ROWS, {
          K: '#1f1624',
          R: '#dc2626',
          O: '#f97316',
          Y: '#fde047',
        });
      case 'slime':
        return renderGridToCanvas(SLIME_ROWS, {
          C: isElite ? '#0284c7' : '#38bdf8',
          B: '#0ea5e9',
          W: '#e0f2fe',
          K: '#0f172a',
        });
      case 'beetle':
        return renderGridToCanvas(BEETLE_ROWS, {
          K: '#18181b',
          D: name.includes('黑曜石') ? '#312e81' : '#3f3f46',
          G: isElite ? '#f59e0b' : '#a855f7',
        });
      case 'vampire':
        return renderGridToCanvas(VAMPIRE_ROWS, {
          K: '#1f1624',
          S: name.includes('女妖') ? '#cbd5e1' : '#e2e8f0',
          R: name.includes('女妖') ? '#38bdf8' : name.includes('编织者') ? '#a855f7' : '#e11d48',
          C: name.includes('女妖') ? '#0ea5e9' : name.includes('编织者') ? '#6d28d9' : name.includes('牧师') ? '#4c1d95' : '#881337',
          W: '#f8fafc',
          B: '#0f172a',
        });
      case 'goblin':
        return renderGridToCanvas(GOBLIN_ROWS, {
          G: isElite ? '#84cc16' : '#4d7c0f',
          R: '#ef4444',
          W: '#fef08a',
          B: '#78350f',
          L: '#a16207',
          S: '#cbd5e1',
        });
      case 'orc':
        return renderGridToCanvas(ORC_ROWS, {
          K: isElite ? '#eab308' : '#1e293b',
          G: '#3f6212',
          R: '#dc2626',
          W: '#fef9c3',
          B: '#713f12',
          D: '#475569',
          A: '#cbd5e1',
        });
      case 'skeleton':
        return renderGridToCanvas(SKELETON_ROWS, {
          W: isElite ? '#fde68a' : '#e2e8f0',
          K: isElite ? '#ef4444' : '#0f172a',
          S: '#64748b',
          A: '#94a3b8',
        });
      case 'flame':
        return renderGridToCanvas(FLAME_ROWS, {
          O: '#f97316',
          Y: '#fde047',
          R: isElite ? '#b91c1c' : '#dc2626',
          K: '#27272a',
        });
      case 'frost':
        return renderGridToCanvas(FROST_ROWS, {
          C: '#bae6fd',
          B: isElite ? '#0284c7' : '#38bdf8',
          W: '#f8fafc',
        });
      case 'storm':
        return renderGridToCanvas(STORM_ROWS, {
          Y: '#fde047',
          V: isElite ? '#7e22ce' : '#6366f1',
          W: '#ffffff',
        });
      case 'wolf':
        return renderGridToCanvas(WOLF_ROWS, {
          G: name.includes('霜')
            ? '#93c5fd'
            : name.includes('影')
            ? '#4c1d95'
            : name.includes('魔犬') || name.includes('灰烬')
            ? '#b91c1c'
            : '#64748b',
          R: name.includes('魔犬') ? '#fde047' : '#ef4444',
          W: '#f8fafc',
          K: '#1e293b',
        });
      case 'venom':
        return renderGridToCanvas(VENOM_ROWS, {
          P: isElite ? '#6d28d9' : '#15803d',
          G: '#a3e635',
          K: '#1e293b',
        });
      case 'shadow':
        return renderGridToCanvas(SHADOW_ROWS, {
          K: '#1e1b4b',
          R: '#f43f5e',
          V: isElite ? '#c084fc' : '#6d28d9',
        });
      default:
        return renderGridToCanvas(GOLEM_ROWS, {
          S: name.includes('枯木') ? '#713f12' : '#64748b',
          C: name.includes('枯木') ? '#4ade80' : '#f59e0b',
          G: isElite ? '#f59e0b' : '#38bdf8',
          D: '#334155',
          B: '#1e293b',
        });
    }
  });
}

// 16x16 Map Marker Sprites
const SHOP_TILE_ROWS = [
  '................',
  '..RRRRWWWWWRRR..',
  '..RRRRWWWWWRRR..',
  '..BBBBBBBBBBBB..',
  '..BWGGGGGGGGWB..',
  '..BWGYYYYYYGWB..',
  '..BWGYGGGGYGWB..',
  '..BWGYYYYYYGWB..',
  '..BBBBBBBBBBBB..',
  '..BBBBDDDDDBBB..',
  '..BBBBDDDDDBBB..',
  '..BBBBDDDDDBBB..',
  '................',
  '................',
  '................',
  '................',
];

const INN_TILE_ROWS = [
  '.......OO.......',
  '.....OOOOOO.....',
  '...OOOOOOOOOO...',
  '..OOOOOOOOOOOO..',
  '..BBBBBBBBBBBB..',
  '..BBYYBBBBYYBB..',
  '..BBYYBBBBYYBB..',
  '..BBBBBBBBBBBB..',
  '..BBBBDDDDDBBB..',
  '..BBBBDDDDDBBB..',
  '..BBBBDDDDDBBB..',
  '..BBBBDDDDDBBB..',
  '................',
  '................',
  '................',
  '................',
];

const TAVERN_TILE_ROWS = [
  '................',
  '.....WWWWWW.....',
  '....WWWWWWWW....',
  '....BBBBBBBB....',
  '...BBYYYYYYBBB..',
  '...BBYYYYYYB.B..',
  '...BBYYYYYYBBB..',
  '...BBYYYYYYB....',
  '...BBBBBBBB.....',
  '....BBBBBB......',
  '....DDDDDD......',
  '................',
  '................',
  '................',
  '................',
  '................',
];

const SHRINE_TILE_ROWS = [
  '......SSSS......',
  '.....SSSSSS.....',
  '....SSCCCCSS....',
  '....SSCCCCSS....',
  '....SSSSSSSS....',
  '.....SSCCSS.....',
  '.....SSCCSS.....',
  '.....SSSSSS.....',
  '....SSSSSSSS....',
  '...SSSSSSSSSS...',
  '..GGGGGGGGGGGG..',
  '................',
  '................',
  '................',
  '................',
  '................',
];

const SPRING_TILE_ROWS = [
  '................',
  '................',
  '....SSSSSSSS....',
  '..SSCCCCCCCCSS..',
  '.SSCCCWWWWCCCSS.',
  '.SSCCWWWWWWCCSS.',
  '.SSCCCCCCCCCCSS.',
  '..SSCCCCCCCCSS..',
  '...SSSSSSSSSS...',
  '....GGGGGGGG....',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
];

const SIGN_TILE_ROWS = [
  '................',
  '..BBBBBBBBBBBB..',
  '..BYYYYYYYYYYB..',
  '..BYKKYYKKKYYB..',
  '..BYYYYYYYYYYB..',
  '..BBBBBBBBBBBB..',
  '......BBBB......',
  '......BBBB......',
  '......BBBB......',
  '......BBBB......',
  '.....GGGGGG.....',
  '................',
  '................',
  '................',
  '................',
  '................',
];

const CHEST_TILE_ROWS = [
  '................',
  '................',
  '...GGGGGGGGGG...',
  '..GBBBBBBBBBBG..',
  '..GBBBBBBBBBBG..',
  '..GGGGYYYYGGGG..',
  '..GBBYYYYYYBBG..',
  '..GBBBBYYBBBBG..',
  '..GBBBBBBBBBBG..',
  '...GGGGGGGGGG...',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
];

const ENEMY_MARK_ROWS = [
  '................',
  '....RRRRRRRR....',
  '...RRRRRRRRRR...',
  '...RRWWWRWWWR...',
  '...RRRRRRRRRR...',
  '....RRWRWRWR....',
  '.....RRRRRR.....',
  '......R..R......',
  '...WW......WW...',
  '....WW....WW....',
  '.....WW..WW.....',
  '................',
  '................',
  '................',
  '................',
  '................',
];

const CORE_TILE_ROWS = [
  '....YY....YY....',
  '...YKKYYYYKKY...',
  '...KKKKKKKKKK...',
  '..KKRRKKKKRRKK..',
  '..KKKKKKKKKKKK..',
  '..KKOORRRROOKK..',
  '.KKOORRRRRROOKK.',
  '.KKORRRRRRRROKK.',
  '..KKRRRRRRRRKK..',
  '..KKKKKKKKKKKK..',
  '..KKKDDDDDDKKK..',
  '..KKDDDDDDDDKK..',
  '..BBBBBBBBBBBB..',
  '................',
  '................',
  '................',
];

export function getMapMarkerSprite(
  kind: 'SHOP' | 'INN' | 'TAVERN' | 'SHRINE' | 'SPRING' | 'SIGN' | 'ITEM' | 'VALUABLE_ITEM' | 'ENEMY' | 'ELITE' | 'CORE'
): HTMLCanvasElement {
  return getCached(`marker_${kind}`, () => {
    switch (kind) {
      case 'CORE':
        return renderGridToCanvas(CORE_TILE_ROWS, {
          K: '#271521',
          R: '#ef4444',
          O: '#f97316',
          Y: '#fde047',
          D: '#7f1d1d',
          B: '#18181b',
        });
      case 'SHOP':
        return renderGridToCanvas(SHOP_TILE_ROWS, {
          R: '#dc2626',
          W: '#fef3c7',
          B: '#78350f',
          G: '#f59e0b',
          Y: '#fde047',
          D: '#451a03',
        });
      case 'INN':
        return renderGridToCanvas(INN_TILE_ROWS, {
          O: '#b45309',
          B: '#78350f',
          Y: '#fde047',
          D: '#451a03',
        });
      case 'TAVERN':
        return renderGridToCanvas(TAVERN_TILE_ROWS, {
          W: '#f8fafc',
          B: '#92400e',
          Y: '#f59e0b',
          D: '#451a03',
        });
      case 'SHRINE':
        return renderGridToCanvas(SHRINE_TILE_ROWS, {
          S: '#94a3b8',
          C: '#a855f7',
          G: '#475569',
        });
      case 'SPRING':
        return renderGridToCanvas(SPRING_TILE_ROWS, {
          S: '#64748b',
          C: '#38bdf8',
          W: '#e0f2fe',
          G: '#15803d',
        });
      case 'SIGN':
        return renderGridToCanvas(SIGN_TILE_ROWS, {
          B: '#78350f',
          Y: '#fde68a',
          K: '#451a03',
          G: '#166534',
        });
      case 'VALUABLE_ITEM':
        return renderGridToCanvas(CHEST_TILE_ROWS, {
          G: '#fbbf24',
          B: '#7c2d12',
          Y: '#fef08a',
        });
      case 'ITEM':
        return renderGridToCanvas(CHEST_TILE_ROWS, {
          G: '#94a3b8',
          B: '#78350f',
          Y: '#f59e0b',
        });
      case 'ELITE':
        return renderGridToCanvas(ENEMY_MARK_ROWS, {
          R: '#fbbf24',
          W: '#ef4444',
        });
      default:
        return renderGridToCanvas(ENEMY_MARK_ROWS, {
          R: '#ef4444',
          W: '#e2e8f0',
        });
    }
  });
}
