import Phaser from 'phaser';
import { buildClayTextures, drawClayPlayerTexture, useClayTheme } from './clay';
import { drawPlayerPixels, PLAYER_TEX_H, PLAYER_TEX_W } from './outfits';
import { applyStylePass, drawBgOverlay, drawThemedGrassTile } from './style-art';
import { activeTheme, type StyleTheme } from './style-theme';
import type { EquipLoadout } from './types';

type Ctx = CanvasRenderingContext2D;

function makeTexture(
  scene: Phaser.Scene,
  key: string,
  w: number,
  h: number,
  draw: (ctx: Ctx) => void,
  post?: StyleTheme | null,
): void {
  if (scene.textures.exists(key)) return;
  const texture = scene.textures.createCanvas(key, w, h);
  if (!texture) return;
  const ctx = texture.getContext();
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, w, h);
  draw(ctx);
  if (post) applyStylePass(ctx, w, h, post);
  texture.refresh();
}

function R(ctx: Ctx, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function pixelEllipse(
  ctx: Ctx,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string,
  step = 2,
): void {
  ctx.fillStyle = color;
  for (let y = -ry; y < ry; y += step) {
    for (let x = -rx; x < rx; x += step) {
      const nx = (x + step / 2) / rx;
      const ny = (y + step / 2) / ry;
      if (nx * nx + ny * ny <= 1) {
        ctx.fillRect(Math.round(cx + x), Math.round(cy + y), step, step);
      }
    }
  }
}

const E = pixelEllipse;

function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace('#', '');
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16),
  ];
}

function mix(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const bl = Math.round(b1 + (b2 - b1) * t);
  return `rgb(${r},${g},${bl})`;
}

function rgba(hex: string, a: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// ============================================================
// 背景（1280×720，逻辑 640×360 的 2 倍）
// ============================================================

export type BgMode = 'day' | 'dusk' | 'night';

export interface SkyPalette {
  top: string;
  mid: string;
  bottom: string;
  cloud: string;
  cloudHi: string;
  cloudShade: string;
  farRock: string;
  farRockDark: string;
  farGrass: string;
  farGrassLight: string;
  water: string;
  bird: string;
}

const SKY: Record<BgMode, SkyPalette> = {
  day: {
    top: '#2a7fd4',
    mid: '#7ccbf0',
    bottom: '#ffe2ad',
    cloud: '#ffffff',
    cloudHi: '#ffffff',
    cloudShade: '#cfe6f7',
    farRock: '#86a9d6',
    farRockDark: '#6e90c2',
    farGrass: '#8fd48c',
    farGrassLight: '#b8ecab',
    water: '#c8ecff',
    bird: '#3a5f8c',
  },
  dusk: {
    top: '#241f66',
    mid: '#9a4f96',
    bottom: '#ffad66',
    cloud: '#ffe0c2',
    cloudHi: '#fff2de',
    cloudShade: '#e39a8c',
    farRock: '#7a5fa8',
    farRockDark: '#5c4688',
    farGrass: '#b07fb8',
    farGrassLight: '#dca6cc',
    water: '#ffe0b0',
    bird: '#2c1e4e',
  },
  night: {
    top: '#060b24',
    mid: '#16285a',
    bottom: '#37407e',
    cloud: '#5868a6',
    cloudHi: '#8594cd',
    cloudShade: '#35427c',
    farRock: '#3a4888',
    farRockDark: '#2b376e',
    farGrass: '#5c74b8',
    farGrassLight: '#7e97d6',
    water: '#a8c8ff',
    bird: '#141c3c',
  },
};

const BG_W = 1280;
const BG_H = 720;

function skyBands(ctx: Ctx, top: string, mid: string, bottom: string): void {
  const bands = 180;
  for (let i = 0; i < bands; i += 1) {
    const t = i / (bands - 1);
    const color = t < 0.55 ? mix(top, mid, t / 0.55) : mix(mid, bottom, (t - 0.55) / 0.45);
    R(ctx, 0, i * 4, BG_W, 4, color);
  }
}

function sparkle(ctx: Ctx, cx: number, cy: number, r: number, color: string): void {
  R(ctx, cx - r, cy - 2, r * 2, 4, color);
  R(ctx, cx - 2, cy - r, 4, r * 2, color);
  R(ctx, cx - 2, cy - 2, 4, 4, '#ffffff');
}

function drawStars(ctx: Ctx, seed: number, count: number, maxY: number): void {
  const rand = lcg(seed);
  for (let i = 0; i < count; i += 1) {
    const x = Math.floor(rand() * (BG_W / 2)) * 2;
    const y = Math.floor(rand() * (maxY / 2)) * 2;
    const size = rand() < 0.78 ? 2 : 4;
    const warm = rand();
    const color = warm < 0.6 ? '#eaf1ff' : warm < 0.85 ? '#ffe9b0' : '#bcd6ff';
    const alpha = 0.35 + rand() * 0.6;
    R(ctx, x, y, size, size, rgba(color, Math.round(alpha * 100) / 100));
  }
}

function farIsland(
  ctx: Ctx,
  cx: number,
  cy: number,
  w: number,
  p: SkyPalette,
  hasTower: boolean,
): void {
  const h = Math.round(w * 0.52);
  const outline = rgba('#1c2550', 0.55);
  // 岩体
  for (let y = 0; y < h; y += 3) {
    const t = y / h;
    const half = (w / 2) * (1 - Math.pow(t, 1.45));
    const base = Math.floor(y / 9) % 2 === 0 ? p.farRock : p.farRockDark;
    R(ctx, cx - half - 2, cy + y, half * 2 + 4, 3, base);
  }
  // 底部尖
  R(ctx, cx - w * 0.06, cy + h, w * 0.12, 4, p.farRockDark);
  // 右侧阴影
  for (let y = 0; y < h; y += 3) {
    const t = y / h;
    const half = (w / 2) * (1 - Math.pow(t, 1.45));
    R(ctx, cx + half * 0.42, cy + y, half * 0.58, 3, outline);
  }
  // 左缘高光
  for (let y = 4; y < h * 0.72; y += 3) {
    const t = y / h;
    const half = (w / 2) * (1 - Math.pow(t, 1.45));
    R(ctx, cx - half + 2, cy + y, 4, 3, rgba('#ffffff', 0.22));
  }
  // 瀑布
  const wfX = cx + (hasTower ? w * 0.18 : -w * 0.12);
  const wfTop = cy + h * 0.52;
  for (let y = wfTop; y < cy + h + 12; y += 4) {
    const fade = 1 - (y - wfTop) / (h * 0.7);
    R(ctx, wfX - 3, y, 2, 4, rgba(p.water, 0.85));
    R(ctx, wfX, y, 2, 4, rgba('#ffffff', 0.7));
    R(ctx, wfX + 3, y, 2, 4, rgba(p.water, 0.6 * Math.max(0.2, fade)));
  }
  E(ctx, wfX + 1, cy + h + 12, 10, 4, rgba(p.cloud, 0.85), 2);
  // 草帽
  E(ctx, cx, cy + 1, w / 2 + 6, 9, p.farGrass, 2);
  E(ctx, cx - w * 0.14, cy - 3, w * 0.26, 5, p.farGrassLight, 2);
  R(ctx, cx - w / 2 - 4, cy + 6, w + 8, 3, rgba('#1c2550', 0.3));
  // 顶部小树
  const tx = cx - w * 0.28;
  R(ctx, tx - 2, cy - 16, 4, 18, p.farRockDark);
  E(ctx, tx, cy - 22, 10, 10, p.farGrass, 2);
  E(ctx, tx - 3, cy - 25, 5, 4, p.farGrassLight, 2);
  if (hasTower) {
    const bx = cx + w * 0.1;
    R(ctx, bx - 8, cy - 34, 16, 36, p.farRock);
    R(ctx, bx + 2, cy - 34, 6, 36, p.farRockDark);
    R(ctx, bx - 12, cy - 40, 24, 8, p.farRockDark);
    // 塔顶
    R(ctx, bx - 8, cy - 44, 16, 6, p.farRockDark);
    R(ctx, bx - 4, cy - 48, 8, 6, p.farRockDark);
    R(ctx, bx - 2, cy - 64, 2, 18, p.farRockDark);
    R(ctx, bx, cy - 64, 12, 8, rgba('#e2574c', 0.85));
    // 窗
    R(ctx, bx - 4, cy - 28, 4, 8, rgba('#ffe27a', 0.9));
    R(ctx, bx - 4, cy - 14, 4, 8, rgba('#ffe27a', 0.8));
  }
}

function cloudPuff(
  ctx: Ctx,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  fill: string,
  hi: string,
  shade: string,
  step = 4,
): void {
  E(ctx, cx, cy + ry * 0.34, rx * 1.04, ry * 0.92, shade, step);
  E(ctx, cx, cy - ry * 0.06, rx, ry, fill, step);
  E(ctx, cx - rx * 0.26, cy - ry * 0.42, rx * 0.58, ry * 0.46, hi, step);
}

function cloudSeaRow(
  ctx: Ctx,
  y: number,
  p: SkyPalette,
  seed: number,
  scale: number,
  alpha = 1,
): void {
  const rand = lcg(seed);
  for (let x = -40; x < BG_W + 60; x += 74 * scale) {
    const jx = x + rand() * 30;
    const jy = y + (rand() - 0.5) * 26;
    const rx = (54 + rand() * 34) * scale;
    const ry = (22 + rand() * 14) * scale;
    const fill = alpha < 1 ? rgba(p.cloud, alpha) : p.cloud;
    const hi = alpha < 1 ? rgba(p.cloudHi, alpha) : p.cloudHi;
    const shade = alpha < 1 ? rgba(p.cloudShade, alpha * 0.9) : p.cloudShade;
    cloudPuff(ctx, jx, jy, rx, ry, fill, hi, shade, 4);
  }
}

function drawBackground(ctx: Ctx, mode: BgMode, paletteOverride?: Partial<SkyPalette>): void {
  const p = paletteOverride ? { ...SKY[mode], ...paletteOverride } : SKY[mode];
  skyBands(ctx, p.top, p.mid, p.bottom);
  const rand = lcg(mode === 'day' ? 11 : mode === 'dusk' ? 23 : 37);

  if (mode === 'night') {
    drawStars(ctx, 101, 120, 470);
    // 银河带
    for (let i = 0; i < 90; i += 1) {
      const t = rand();
      const x = Math.round((t * 900 + 60) / 2) * 2;
      const y = Math.round((470 - t * 420 + (rand() - 0.5) * 60) / 2) * 2;
      if (y < 0) continue;
      R(ctx, x, y, 2, 2, rgba('#cddcff', 0.18 + rand() * 0.35));
    }
    for (let i = 0; i < 8; i += 1) {
      const x = 80 + Math.floor(rand() * 560) * 2;
      const y = 30 + Math.floor(rand() * 160) * 2;
      sparkle(ctx, x, y, 6, rgba('#eaf1ff', 0.75));
    }
    // 流星
    R(ctx, 320, 92, 22, 2, rgba('#ffffff', 0.75));
    R(ctx, 342, 94, 14, 2, rgba('#ffffff', 0.5));
    R(ctx, 356, 96, 8, 2, rgba('#ffffff', 0.3));
    R(ctx, 900, 150, 18, 2, rgba('#ffe9b0', 0.6));
    R(ctx, 918, 152, 10, 2, rgba('#ffe9b0', 0.35));
    // 月亮光晕（月亮精灵在 1168,84）
    E(ctx, 1168, 84, 86, 86, rgba('#9fb6ff', 0.1), 4);
    E(ctx, 1168, 84, 62, 62, rgba('#c8d6ff', 0.12), 4);
  } else if (mode === 'dusk') {
    drawStars(ctx, 77, 26, 190);
    // 落日光轮
    const sx = 900;
    const sy = 470;
    E(ctx, sx, sy, 150, 150, rgba('#ffd27a', 0.12), 4);
    E(ctx, sx, sy, 112, 112, rgba('#ffd27a', 0.2), 4);
    E(ctx, sx, sy, 82, 82, '#ffcf7a', 2);
    E(ctx, sx - 4, sy - 4, 64, 64, '#ffe7a0', 2);
    E(ctx, sx - 12, sy - 12, 40, 40, '#fff6cf', 2);
    // 晚霞条
    for (let i = 0; i < 7; i += 1) {
      const y = 250 + i * 38 + Math.floor(rand() * 10);
      const x = Math.floor(rand() * 420);
      const w = 160 + Math.floor(rand() * 240);
      R(ctx, x, y, w, 6, rgba('#ffd0a0', 0.22));
      R(ctx, x + 24, y - 4, w * 0.6, 4, rgba('#ffe4c0', 0.28));
    }
  } else {
    // 太阳
    const sx = 1020;
    const sy = 126;
    E(ctx, sx, sy, 132, 132, rgba('#fff0b0', 0.14), 4);
    E(ctx, sx, sy, 96, 96, rgba('#fff0b0', 0.24), 4);
    E(ctx, sx, sy, 68, 68, rgba('#fff6c8', 0.5), 2);
    E(ctx, sx, sy, 50, 50, '#fff0b0', 2);
    E(ctx, sx, sy, 38, 38, '#ffe27a', 2);
    sparkle(ctx, sx - 66, sy - 58, 8, rgba('#ffffff', 0.8));
    sparkle(ctx, sx + 74, sy + 40, 6, rgba('#ffffff', 0.7));
    // 卷云
    for (let i = 0; i < 7; i += 1) {
      const y = 190 + i * 30 + Math.floor(rand() * 12);
      const x = Math.floor(rand() * 460);
      const w = 160 + Math.floor(rand() * 220);
      R(ctx, x, y, w, 6, rgba('#ffffff', 0.26));
      R(ctx, x + 28, y - 4, w * 0.62, 4, rgba('#ffffff', 0.34));
    }
  }

  // 远景浮岛
  if (mode === 'day') {
    farIsland(ctx, 236, 258, 132, p, true);
    farIsland(ctx, 1058, 296, 160, p, false);
    farIsland(ctx, 1168, 168, 74, p, true);
  } else if (mode === 'dusk') {
    farIsland(ctx, 250, 280, 140, p, true);
    farIsland(ctx, 1090, 318, 150, p, false);
    farIsland(ctx, 660, 210, 92, p, true);
  } else {
    farIsland(ctx, 232, 268, 130, p, true);
    farIsland(ctx, 1046, 312, 150, p, false);
  }

  // 飞鸟
  const birdCount = mode === 'night' ? 0 : 4;
  for (let i = 0; i < birdCount; i += 1) {
    const bx = 120 + Math.floor(rand() * 340);
    const by = 120 + Math.floor(rand() * 160);
    const c = rgba(p.bird, 0.7);
    R(ctx, bx, by, 4, 4, c);
    R(ctx, bx - 6, by - 4, 6, 4, c);
    R(ctx, bx + 8, by - 4, 6, 4, c);
    R(ctx, bx - 10, by - 8, 4, 4, c);
    R(ctx, bx + 14, by - 8, 4, 4, c);
  }

  // 底部云海（后 → 前）
  if (mode !== 'night') {
    cloudSeaRow(ctx, 548, p, 301, 1.25, 0.45);
  }
  cloudSeaRow(ctx, 592, p, 302, 1.2, 0.78);
  cloudSeaRow(ctx, 648, p, 303, 1.3, 1);
  cloudSeaRow(ctx, 704, p, 304, 1.45, 1);
}

// ============================================================
// 草地瓦片 64×64（逻辑 32×32）
// ============================================================

function wrapBlob(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, color: string): void {
  for (const ox of [-64, 0, 64]) {
    for (const oy of [-64, 0, 64]) {
      E(ctx, cx + ox, cy + oy, rx, ry, color, 2);
    }
  }
}

function tuft(ctx: Ctx, x: number, y: number, dark = '#4f9b3a'): void {
  R(ctx, x, y - 8, 2, 8, dark);
  R(ctx, x + 4, y - 6, 2, 6, dark);
  R(ctx, x - 4, y - 5, 2, 5, dark);
  R(ctx, x + 1, y - 10, 2, 2, '#9ad86a');
}

function flower(ctx: Ctx, x: number, y: number, petal: string, center = '#ffd94a'): void {
  R(ctx, x - 4, y - 2, 4, 4, petal);
  R(ctx, x + 2, y - 2, 4, 4, petal);
  R(ctx, x - 2, y - 6, 4, 4, petal);
  R(ctx, x - 2, y + 2, 4, 4, petal);
  R(ctx, x - 2, y - 2, 4, 4, center);
}

function pebble(ctx: Ctx, x: number, y: number, w = 8): void {
  E(ctx, x, y, w, w - 2, '#8c98a6', 2);
  E(ctx, x, y - 2, w - 2, w - 4, '#c2ccd6', 2);
  R(ctx, x - 2, y - 4, 4, 2, '#eef3f8');
}

function clover(ctx: Ctx, x: number, y: number): void {
  R(ctx, x - 5, y - 3, 4, 4, '#4f9b3a');
  R(ctx, x + 2, y - 3, 4, 4, '#4f9b3a');
  R(ctx, x - 2, y - 7, 4, 4, '#63b548');
  R(ctx, x - 2, y + 1, 4, 4, '#4f9b3a');
  R(ctx, x, y - 1, 2, 2, '#9ad86a');
}

function drawGrassTile(ctx: Ctx, variant: number): void {
  R(ctx, 0, 0, 64, 64, '#79bf54');
  // 大块明暗斑（环绕平铺）
  wrapBlob(ctx, 14 + variant * 6, 16, 22, 14, '#82c95b');
  wrapBlob(ctx, 48 - variant * 4, 44, 24, 16, '#70b54c');
  wrapBlob(ctx, 40 + variant * 3, 12, 12, 8, '#8ad062');

  // 微小草地噪点
  const rand = lcg(500 + variant * 17);
  for (let i = 0; i < 26; i += 1) {
    const x = Math.floor(rand() * 15) * 4;
    const y = Math.floor(rand() * 15) * 4;
    R(ctx, x, y, 2, 2, rand() < 0.5 ? '#86cc5f' : '#6eb049');
  }

  if (variant === 0) {
    tuft(ctx, 12, 22);
    tuft(ctx, 44, 18);
    tuft(ctx, 28, 50);
    clover(ctx, 50, 46);
    pebble(ctx, 18, 46, 6);
    flower(ctx, 40, 36, '#ffffff');
  } else if (variant === 1) {
    tuft(ctx, 8, 48);
    tuft(ctx, 36, 30);
    tuft(ctx, 54, 56);
    flower(ctx, 20, 20, '#ffd0e4');
    pebble(ctx, 46, 14, 8);
    clover(ctx, 14, 58);
  } else if (variant === 2) {
    tuft(ctx, 20, 38);
    tuft(ctx, 50, 26);
    flower(ctx, 40, 50, '#ffe27a', '#ff9a4a');
    flower(ctx, 12, 14, '#bfe6ff');
    pebble(ctx, 56, 44, 6);
  } else {
    // 小灌木土丘
    E(ctx, 42, 42, 15, 10, '#5da344', 2);
    E(ctx, 42, 39, 12, 7, '#6fb54c', 2);
    E(ctx, 38, 36, 6, 3, '#8ad062', 2);
    flower(ctx, 46, 38, '#ffffff');
    tuft(ctx, 12, 18);
    tuft(ctx, 22, 56);
    pebble(ctx, 14, 44, 6);
    clover(ctx, 54, 14);
  }
}

// ============================================================
// 浮岛下方岩体 560×128（逻辑 280×64）
// ============================================================

function drawVine(ctx: Ctx, x: number, y: number, len: number, sway: number): void {
  for (let i = 0; i < len; i += 4) {
    const bend = Math.round(Math.sin(i * 0.18 + sway) * 3);
    R(ctx, x + bend, y + i, 3, 4, '#3f7a35');
    if (i > 2 && i % 8 === 0) {
      const side = (i / 8) % 2 === 0 ? -5 : 4;
      E(ctx, x + bend + side, y + i + 2, 4, 3, i % 16 === 0 ? '#8ad062' : '#5da344', 2);
    }
  }
  const bend = Math.round(Math.sin(len * 0.18 + sway) * 3);
  E(ctx, x + bend, y + len + 2, 4, 4, '#8ad062', 2);
}

function drawWaterfall(ctx: Ctx, x: number, top: number, bottom: number): void {
  for (let y = top; y < bottom; y += 4) {
    const t = (y - top) / (bottom - top);
    const spread = Math.round(t * 6);
    R(ctx, x - 5 - spread, y, 3, 4, rgba('#8fdcff', 0.55));
    R(ctx, x - 2, y, 4, 4, rgba('#d6f4ff', 0.95));
    R(ctx, x + 2, y, 2, 4, rgba('#8fdcff', 0.8));
    R(ctx, x + 4 + spread, y, 2, 4, rgba('#8fdcff', 0.4));
    if ((y / 4) % 3 === 0) R(ctx, x - 1, y, 2, 4, '#ffffff');
  }
  E(ctx, x, bottom, 16, 7, rgba('#e8f8ff', 0.85), 2);
  E(ctx, x - 10, bottom + 2, 10, 5, rgba('#ffffff', 0.6), 2);
  E(ctx, x + 12, bottom + 2, 9, 4, rgba('#ffffff', 0.5), 2);
}

function drawIslandUnder(ctx: Ctx): void {
  const W = 560;
  const top = 14;
  const bottom = 126;

  // 岩体主体：逐行梯形
  for (let y = top; y < bottom; y += 2) {
    const t = (y - top) / (bottom - top);
    const half = (124 * (1 - Math.pow(t, 1.45)) + 10) * 2;
    const cx = W / 2;
    const band = Math.floor((y - top) / 12) % 3;
    const rockBase = band === 0 ? '#8a6a58' : band === 1 ? '#7a5b4e' : '#6d5147';
    R(ctx, cx - half, y, half * 2, 2, rockBase);
    // 右侧暗面
    R(ctx, cx + half * 0.34, y, half * 0.66, 2, rgba('#2a2444', 0.3));
    R(ctx, cx + half * 0.72, y, half * 0.28, 2, rgba('#2a2444', 0.24));
    // 左侧受光
    R(ctx, cx - half, y, half * 0.2, 2, rgba('#ffd9b0', 0.2));
    // 岩层分界线
    if ((y - top) % 12 === 0) {
      R(ctx, cx - half, y, half * 2, 2, rgba('#3d2d33', 0.4));
    }
  }

  // 岩体裂纹与石纹
  const cracks: Array<[number, number, number]> = [
    [150, 56, 10],
    [210, 78, 12],
    [286, 48, 9],
    [356, 86, 12],
    [408, 66, 9],
    [246, 104, 8],
  ];
  for (const [cx0, cy0, len] of cracks) {
    for (let i = 0; i < len; i += 2) {
      const dx = i % 4 === 0 ? 0 : 2;
      R(ctx, cx0 + i, cy0 + dx, 2, 2, rgba('#33242c', 0.7));
    }
  }

  // 嵌在岩层里的空晶
  const crystals: Array<[number, number, number]> = [
    [118, 56, 1],
    [312, 72, 1.3],
    [436, 48, 0.9],
    [224, 92, 0.8],
  ];
  for (const [cx0, cy0, s] of crystals) {
    E(ctx, cx0, cy0, Math.round(12 * s), Math.round(9 * s), rgba('#7fd8ff', 0.28), 2);
    E(ctx, cx0, cy0, Math.round(7 * s), Math.round(10 * s), '#3a6ea8', 2);
    E(ctx, cx0, cy0, Math.round(5 * s), Math.round(8 * s), '#7fd8ff', 2);
    R(ctx, cx0 - 2, cy0 - Math.round(5 * s), 4, Math.round(4 * s), '#e0f8ff');
    R(ctx, cx0 - 6 * s, cy0 - 2, 3, 3, '#c4f0ff');
  }

  // 苔藓
  const moss: Array<[number, number, number, number]> = [
    [92, 34, 26, 7],
    [268, 30, 30, 7],
    [472, 34, 24, 7],
    [360, 58, 18, 5],
  ];
  for (const [cx0, cy0, rx, ry] of moss) {
    E(ctx, cx0, cy0, rx, ry, '#5da344', 2);
    E(ctx, cx0 - rx * 0.2, cy0 - 2, rx * 0.6, Math.max(2, ry - 3), '#84cc59', 2);
  }

  // 瀑布口岩台
  const falls: Array<[number, number]> = [
    [156, 44],
    [406, 50],
  ];
  for (const [fx, fy] of falls) {
    R(ctx, fx - 16, fy - 8, 32, 8, '#93715c');
    R(ctx, fx - 16, fy - 10, 32, 4, '#b08a70');
    E(ctx, fx - 4, fy - 11, 14, 4, '#84cc59', 2);
    drawWaterfall(ctx, fx, fy, 118);
  }

  // 顶部草皮垂沿（覆盖在最上层）
  for (let x = 0; x < W; x += 8) {
    const i = x / 8;
    const depth = 12 + [6, 8, 4, 7][i % 4];
    R(ctx, x, 0, 8, 10, '#5da344');
    R(ctx, x, 0, 8, 4, '#84cc59');
    R(ctx, x, 8, 8, depth - 8, '#4f9139');
    if (i % 2 === 0) {
      R(ctx, x + 2, depth, 3, 4, '#3f7a35');
      R(ctx, x + 3, depth + 2, 2, 3, '#63b548');
    }
    // 垂下的草尖
    if (i % 3 === 1) R(ctx, x + 2, 10, 4, 6, '#63b548');
  }

  // 垂藤
  const vines: Array<[number, number, number, number]> = [
    [36, 14, 30, 0.4],
    [86, 16, 44, 1.4],
    [214, 14, 26, 2.2],
    [268, 16, 40, 0.9],
    [338, 14, 30, 2.8],
    [462, 14, 46, 1.9],
    [520, 14, 28, 0.2],
  ];
  for (const [vx, vy, len, sway] of vines) {
    drawVine(ctx, vx, vy, len, sway);
  }

  // 底部薄雾
  E(ctx, 70, 122, 60, 10, rgba('#ffffff', 0.3), 4);
  E(ctx, 250, 126, 80, 8, rgba('#ffffff', 0.26), 4);
  E(ctx, 470, 122, 66, 10, rgba('#ffffff', 0.3), 4);
}

// ============================================================
// 云团 120×76（逻辑 60×38）
// ============================================================

interface CloudPalette {
  outline: string;
  base: string;
  shade: string;
  deep: string;
  highlight: string;
}

type CloudKind = 'white' | 'rain' | 'color' | 'gold' | 'black';

function drawCloud(ctx: Ctx, p: CloudPalette, kind: CloudKind): void {
  const puffs: Array<[number, number, number, number]> = [
    [60, 54, 50, 15],
    [28, 48, 21, 17],
    [54, 40, 27, 21],
    [90, 48, 22, 17],
    [74, 58, 24, 11],
    [40, 58, 22, 11],
  ];
  // 描边层
  for (const [cx, cy, rx, ry] of puffs) {
    E(ctx, cx, cy, rx + 5, ry + 5, p.outline, 2);
  }
  // 底色
  for (const [cx, cy, rx, ry] of puffs) {
    E(ctx, cx, cy, rx, ry, p.base, 2);
  }
  // 底部暗部
  for (const [cx, cy, rx, ry] of puffs) {
    E(ctx, cx, cy + ry * 0.42, rx * 0.86, ry * 0.56, p.shade, 2);
  }
  for (const [cx, cy, rx, ry] of puffs.slice(0, 4)) {
    E(ctx, cx, cy + ry * 0.58, rx * 0.62, ry * 0.36, p.deep, 2);
  }
  // 底边再铺一层亮底，压平坦
  E(ctx, 60, 62, 44, 8, p.shade, 2);

  // 高光
  const hi: Array<[number, number, number, number]> = [
    [24, 40, 12, 8],
    [48, 30, 16, 11],
    [86, 40, 11, 7],
  ];
  for (const [cx, cy, rx, ry] of hi) {
    E(ctx, cx, cy, rx, ry, p.highlight, 2);
  }
  R(ctx, 50, 26, 10, 4, '#ffffff');

  if (kind === 'rain') {
    // 云腹深色 + 雨滴
    E(ctx, 60, 56, 36, 9, '#4c8cc9', 2);
    const drops: Array<[number, number, number]> = [
      [30, 62, 8],
      [50, 68, 6],
      [70, 66, 9],
      [92, 62, 7],
    ];
    for (const [dx, dy, len] of drops) {
      R(ctx, dx - 2, dy, 4, len - 3, '#8fd4ff');
      R(ctx, dx - 1, dy + len - 3, 3, 3, '#bfe9ff');
      R(ctx, dx + 2, dy, 2, len - 4, '#3f7fc4');
      R(ctx, dx - 2, dy, 2, 3, '#e8f8ff');
    }
    // 远处小雨点
    R(ctx, 40, 72, 2, 3, '#8fd4ff');
    R(ctx, 80, 73, 2, 3, '#8fd4ff');
  } else if (kind === 'color') {
    // 彩糖点 + 星星 + 底部小彩虹
    const dots: Array<[number, number, string]> = [
      [24, 50, '#ff8fc4'],
      [36, 60, '#ffe36e'],
      [58, 54, '#8ff0ff'],
      [72, 58, '#ff9ad5'],
      [88, 52, '#ffe36e'],
      [100, 58, '#8ff0c4'],
      [46, 46, '#8ff0c4'],
    ];
    for (const [dx, dy, c] of dots) R(ctx, dx, dy, 4, 4, c);
    sparkle(ctx, 30, 32, 6, '#fff3b0');
    sparkle(ctx, 64, 22, 7, '#ffe36e');
    sparkle(ctx, 96, 34, 5, '#8ff0ff');
    sparkle(ctx, 48, 48, 4, '#ffb0e0');
    // 小彩虹
    const rainbow: Array<[number, number, string]> = [
      [32, 66, '#ff8fa3'],
      [40, 66, '#ffc46e'],
      [48, 66, '#ffe36e'],
      [56, 66, '#8ff0c4'],
      [64, 66, '#8fc8ff'],
      [72, 66, '#c8a0ff'],
    ];
    for (const [rx0, ry0, c] of rainbow) R(ctx, rx0, ry0, 8, 5, c);
  } else if (kind === 'gold') {
    // 金冠
    const gold = '#ffd45c';
    const goldHi = '#fff2b0';
    const goldDark = '#b8761c';
    R(ctx, 40, 20, 40, 12, '#8a5410');
    R(ctx, 44, 16, 32, 12, gold);
    // 冠尖
    const peaks: Array<[number, number, number]> = [
      [44, 4, 8],
      [56, 0, 10],
      [68, 4, 8],
    ];
    for (const [px, py, w] of peaks) {
      for (let i = 0; i < 16; i += 2) {
        const half = Math.round((w / 2) * ((i + 2) / 16));
        R(ctx, px + w / 2 - half - 2, 12 + py + 14 - i, half * 2 + 4, 2, '#8a5410');
      }
    }
    R(ctx, 42, 18, 36, 6, gold);
    R(ctx, 46, 18, 28, 2, goldHi);
    R(ctx, 44, 26, 32, 3, goldDark);
    R(ctx, 58, 16, 4, 4, '#e2574c');
    R(ctx, 48, 22, 4, 4, '#7fe0ff');
    R(ctx, 68, 22, 4, 4, '#7fe0ff');
    // 宝石光
    sparkle(ctx, 22, 34, 6, '#fff6c8');
    sparkle(ctx, 98, 38, 5, '#fff6c8');
    sparkle(ctx, 60, 36, 4, '#ffe36e');
    R(ctx, 32, 50, 4, 4, '#ffe36e');
    R(ctx, 84, 52, 4, 4, '#ffe36e');
    R(ctx, 76, 62, 8, 4, '#ffe36e');
    R(ctx, 34, 62, 8, 4, '#e8a83a');
  } else if (kind === 'black') {
    // 暗紫闪电纹 + 邪眼
    const bolt: Array<[number, number]> = [
      [58, 22],
      [54, 26],
      [58, 30],
      [54, 34],
      [58, 38],
      [62, 34],
      [58, 30],
      [62, 26],
    ];
    for (const [bx, by] of bolt) R(ctx, bx, by, 4, 4, '#ffe36e');
    R(ctx, 58, 20, 4, 2, '#fff6c8');
    // 眼睛
    for (const ex of [34, 82]) {
      E(ctx, ex, 48, 10, 7, '#1a1236', 2);
      E(ctx, ex, 48, 7, 5, '#b07aff', 2);
      E(ctx, ex, 48, 4, 3, '#f2e2ff', 2);
      R(ctx, ex - 4, 44, 3, 3, '#ffffff');
    }
    // 怒眉
    R(ctx, 24, 38, 16, 4, '#16152e');
    R(ctx, 80, 38, 16, 4, '#16152e');
    // 裂纹
    R(ctx, 50, 58, 10, 2, '#16152e');
    R(ctx, 66, 60, 8, 2, '#16152e');
    R(ctx, 30, 60, 8, 2, '#16152e');
    // 烟雾
    E(ctx, 14, 64, 8, 5, rgba('#2b274c', 0.7), 2);
    E(ctx, 106, 64, 8, 5, rgba('#2b274c', 0.7), 2);
  } else {
    // 白云：小亮点
    sparkle(ctx, 40, 48, 4, '#ffffff');
    sparkle(ctx, 78, 44, 4, '#ffffff');
    R(ctx, 22, 56, 4, 4, '#d6ecfa');
    R(ctx, 96, 56, 4, 4, '#d6ecfa');
  }
}

// ============================================================
// 岛心小屋 200×216（逻辑 100×108）
// ============================================================

function drawHeart(ctx: Ctx, cx: number, cy: number, color: string): void {
  R(ctx, cx - 6, cy - 4, 4, 4, color);
  R(ctx, cx + 2, cy - 4, 4, 4, color);
  R(ctx, cx - 6, cy, 12, 4, color);
  R(ctx, cx - 4, cy + 4, 8, 2, color);
  R(ctx, cx - 2, cy + 6, 4, 2, color);
}

function drawFlowerBox(ctx: Ctx, cx: number, y: number): void {
  R(ctx, cx - 22, y, 44, 8, '#5c3a26');
  R(ctx, cx - 20, y + 1, 40, 4, '#8a5a3a');
  R(ctx, cx - 20, y + 4, 40, 2, '#5c3a26');
  const blooms: Array<[number, string]> = [
    [-16, '#ff8fb8'],
    [-8, '#ffe27a'],
    [0, '#ff8fb8'],
    [8, '#ffffff'],
    [16, '#8fc8ff'],
  ];
  for (const [dx, c] of blooms) {
    E(ctx, cx + dx, y - 3, 6, 4, '#4f9139', 2);
    R(ctx, cx + dx - 3, y - 7, 4, 4, c);
    R(ctx, cx + dx, y - 5, 3, 3, '#fff6c8');
  }
}

function drawCore(ctx: Ctx): void {
  // 地面投影
  E(ctx, 100, 208, 92, 8, 'rgba(15,20,50,0.35)', 2);

  // 烟囱
  R(ctx, 140, 16, 26, 44, '#6b3a2c');
  R(ctx, 142, 20, 22, 38, '#9a563e');
  R(ctx, 146, 22, 4, 34, '#c98063');
  for (let y = 28; y < 56; y += 8) R(ctx, 142, y, 22, 2, '#7a402e');
  R(ctx, 136, 12, 34, 8, '#5c3324');
  R(ctx, 136, 12, 34, 3, '#a86a4a');
  R(ctx, 140, 8, 26, 4, '#7a4a34');

  // 旗杆与旗
  R(ctx, 96, 0, 4, 24, '#7a5236');
  R(ctx, 96, 0, 2, 24, '#b08a62');
  R(ctx, 100, 2, 16, 10, '#e2574c');
  R(ctx, 100, 2, 12, 3, '#ff8a78');
  R(ctx, 100, 9, 12, 3, '#b23a48');
  R(ctx, 116, 4, 4, 2, '#e2574c');
  R(ctx, 116, 8, 4, 2, '#e2574c');

  // 屋顶阶梯瓦（从下往上画，上层压下层）
  const tiers: Array<[number, number, number]> = [
    [30, 166, 16],
    [42, 142, 14],
    [54, 118, 14],
    [66, 94, 14],
    [78, 70, 14],
  ];
  // 描边剪影
  const tierY = (i: number): number => 58 + i * 12;
  for (let i = tiers.length - 1; i >= 0; i -= 1) {
    const [x, w, h] = tiers[i];
    const y = tierY(i);
    R(ctx, x - 4, y - 4, w + 8, h + 6, '#5c2822');
  }
  for (let i = tiers.length - 1; i >= 0; i -= 1) {
    const [x, w, h] = tiers[i];
    const y = tierY(i);
    R(ctx, x, y, w, h, '#d95f45');
    R(ctx, x, y, w, 4, '#f58a63');
    R(ctx, x, y + h - 4, w, 4, '#b34a38');
    // 瓦片竖缝与亮瓦
    for (let tx = x + 6; tx < x + w - 4; tx += 12) {
      R(ctx, tx, y + 4, 2, h - 8, '#b34a38');
      R(ctx, tx + 4, y + 5, 4, 3, '#f7a37f');
    }
    // 阶梯下沿高光
    R(ctx, x - 2, y + h, w + 4, 2, '#5c2822');
  }
  // 屋脊金饰
  R(ctx, 94, 52, 14, 8, '#5c2822');
  R(ctx, 96, 50, 10, 8, '#c9a45c');
  R(ctx, 98, 48, 6, 6, '#ffe08a');
  R(ctx, 100, 44, 2, 6, '#c9a45c');

  // 屋檐金边与暗边
  R(ctx, 26, 114, 148, 8, '#5c2822');
  R(ctx, 24, 112, 152, 6, '#d95f45');
  R(ctx, 24, 112, 152, 2, '#f58a63');
  R(ctx, 28, 114, 144, 2, '#c9a45c');

  // 阁楼圆窗
  E(ctx, 100, 86, 15, 15, '#5c2822', 2);
  E(ctx, 100, 86, 11, 11, '#ffd66b', 2);
  E(ctx, 98, 83, 6, 5, '#fff0b0', 2);
  R(ctx, 98, 76, 4, 20, '#a86a3a');
  R(ctx, 90, 84, 20, 4, '#a86a3a');

  // 墙体（木框 + 灰泥）
  R(ctx, 20, 118, 160, 76, '#6b4026');
  R(ctx, 26, 122, 148, 68, '#f2dcb8');
  R(ctx, 150, 122, 24, 68, '#e0bf92');
  R(ctx, 26, 122, 148, 4, '#fbead0');
  // 灰泥纹理
  R(ctx, 34, 136, 20, 2, '#e6c79b');
  R(ctx, 60, 158, 16, 2, '#e6c79b');
  R(ctx, 140, 142, 14, 2, '#d3b283');
  // 木柱
  for (const px of [20, 172]) {
    R(ctx, px, 118, 8, 76, '#7a4a2c');
    R(ctx, px + 1, 120, 2, 72, '#9a623c');
  }
  // 斜撑
  for (let i = 0; i < 10; i += 2) {
    R(ctx, 28 + i, 130 + i, 4, 4, '#7a4a2c');
    R(ctx, 172 - i - 4, 130 + i, 4, 4, '#7a4a2c');
  }

  // 石基
  R(ctx, 14, 190, 172, 16, '#8f8072');
  R(ctx, 18, 190, 164, 6, '#cdbda8');
  R(ctx, 18, 190, 164, 2, '#e6d8c2');
  for (let x = 22; x < 180; x += 22) {
    R(ctx, x, 196, 2, 10, '#7f7268');
  }
  for (let x = 34; x < 180; x += 22) {
    R(ctx, x, 190, 2, 6, '#b7a794');
  }
  R(ctx, 14, 204, 172, 2, '#6e6258');

  // 拱门
  E(ctx, 100, 132, 26, 18, '#5c4026', 2);
  R(ctx, 74, 132, 52, 60, '#5c4026');
  E(ctx, 100, 134, 20, 12, '#3d6fc4', 2);
  R(ctx, 80, 134, 40, 56, '#3d6fc4');
  R(ctx, 84, 136, 6, 52, '#6fa0e8');
  E(ctx, 96, 128, 12, 6, '#6fa0e8', 2);
  R(ctx, 92, 132, 2, 56, '#34609f');
  R(ctx, 100, 132, 2, 56, '#34609f');
  R(ctx, 108, 132, 2, 56, '#34609f');
  R(ctx, 112, 160, 6, 6, '#e8b54a');
  R(ctx, 113, 161, 3, 3, '#fff0b0');
  // 门阶
  R(ctx, 70, 186, 60, 6, '#d9c5a0');
  R(ctx, 70, 186, 60, 2, '#f2e3c2');
  R(ctx, 66, 192, 68, 4, '#b7a794');

  // 门牌（爱心）
  R(ctx, 82, 102, 36, 16, '#5c2822');
  R(ctx, 84, 104, 32, 12, '#a06e42');
  R(ctx, 84, 104, 32, 2, '#c99460');
  drawHeart(ctx, 100, 108, '#ffe27a');

  // 窗户（左 / 右）
  for (const wx of [50, 150]) {
    const wy = 144;
    // 百叶窗
    for (const sx of [wx - 31, wx + 23]) {
      R(ctx, sx, wy - 20, 8, 40, '#2f6b80');
      R(ctx, sx, wy - 20, 3, 40, '#4f9bb5');
      for (let sy = wy - 16; sy < wy + 18; sy += 6) R(ctx, sx + 1, sy, 6, 2, '#234f60');
    }
    // 窗框
    R(ctx, wx - 21, wy - 22, 42, 44, '#6b4026');
    R(ctx, wx - 17, wy - 18, 34, 36, '#ffd66b');
    R(ctx, wx - 17, wy - 18, 34, 10, '#fff0b0');
    R(ctx, wx - 13, wy - 14, 6, 4, '#fff9e0');
    R(ctx, wx - 17, wy + 12, 34, 6, '#f0b84a');
    // 窗棂
    R(ctx, wx - 2, wy - 18, 4, 36, '#a86a3a');
    R(ctx, wx - 17, wy - 2, 34, 4, '#a86a3a');
    R(ctx, wx - 17, wy - 22, 34, 2, '#8a5636');
    // 花箱
    drawFlowerBox(ctx, wx, wy + 24);
  }

  // 墙脚花丛
  E(ctx, 38, 190, 16, 6, '#4f9139', 2);
  E(ctx, 35, 187, 9, 4, '#63b548', 2);
  R(ctx, 30, 184, 4, 4, '#ff8fb8');
  R(ctx, 40, 183, 4, 4, '#ffe27a');
  R(ctx, 46, 186, 4, 4, '#ffffff');
  E(ctx, 162, 190, 16, 6, '#4f9139', 2);
  E(ctx, 160, 187, 9, 4, '#63b548', 2);
  R(ctx, 156, 184, 4, 4, '#8fc8ff');
  R(ctx, 166, 183, 4, 4, '#ff8fb8');
  R(ctx, 171, 186, 4, 4, '#ffe27a');
}

// ============================================================
// 仓库 136×156（逻辑 68×78）
// ============================================================

function drawWarehouse(ctx: Ctx): void {
  E(ctx, 68, 150, 62, 7, 'rgba(15,20,50,0.32)', 2);

  // 烟囱
  R(ctx, 92, 14, 22, 34, '#6b3a2c');
  R(ctx, 94, 18, 18, 28, '#9a563e');
  R(ctx, 97, 20, 3, 24, '#c98063');
  for (let y = 24; y < 44; y += 8) R(ctx, 94, y, 18, 2, '#7a402e');
  R(ctx, 88, 10, 30, 8, '#5c3324');
  R(ctx, 88, 10, 30, 3, '#a86a4a');

  // 屋顶（青瓦）
  const tiers: Array<[number, number, number]> = [
    [10, 116, 156],
    [20, 96, 142],
    [34, 68, 126],
    [48, 40, 112],
  ];
  for (let i = tiers.length - 1; i >= 0; i -= 1) {
    R(ctx, tiers[i][0] - 4, tiers[i][2] - 4, tiers[i][1] + 8, 18, '#1c3644');
  }
  for (let i = tiers.length - 1; i >= 0; i -= 1) {
    const [x, w, y] = tiers[i];
    R(ctx, x, y, w, 14, '#3f7a8c');
    R(ctx, x, y, w, 4, '#66aabe');
    R(ctx, x, y + 10, w, 4, '#2c5a6a');
    for (let tx = x + 8; tx < x + w - 6; tx += 14) {
      R(ctx, tx, y + 3, 2, 10, '#2c5a6a');
      R(ctx, tx + 4, y + 4, 5, 3, '#7fc2d4');
    }
  }
  // 屋脊
  R(ctx, 44, 22, 48, 8, '#1c3644');
  R(ctx, 46, 20, 44, 8, '#5aa1b5');
  R(ctx, 48, 20, 40, 3, '#9fdfe8');
  // 屋檐金饰
  R(ctx, 4, 70, 128, 4, '#1c3644');
  R(ctx, 6, 72, 124, 3, '#c9a45c');

  // 墙体（木板）
  R(ctx, 8, 70, 120, 68, '#5c3a26');
  R(ctx, 12, 74, 112, 62, '#b97a43');
  for (let y = 74; y < 136; y += 15) {
    R(ctx, 12, y, 112, 2, '#8f5c32');
    R(ctx, 12, y + 2, 112, 2, '#d09a5e');
  }
  for (let x = 12; x < 124; x += 28) {
    R(ctx, x, 74, 2, 62, '#8f5c32');
  }
  // 右缘阴影
  R(ctx, 112, 74, 12, 62, 'rgba(40,24,40,0.25)');
  // 横梁
  R(ctx, 8, 70, 120, 6, '#3f2a1c');
  R(ctx, 8, 70, 120, 2, '#7a5436');
  // 角柱
  for (const px of [8, 124]) {
    R(ctx, px, 70, 6, 68, '#3f2a1c');
    R(ctx, px + 1, 72, 2, 64, '#6b4a30');
  }

  // 石基
  R(ctx, 4, 136, 128, 14, '#8f8072');
  R(ctx, 6, 136, 124, 5, '#cdbda8');
  R(ctx, 6, 136, 124, 2, '#e6d8c2');
  for (let x = 16; x < 130; x += 20) R(ctx, x, 141, 2, 9, '#7f7268');
  for (let x = 26; x < 130; x += 20) R(ctx, x, 136, 2, 5, '#b7a794');

  // 窗户
  for (const wx of [28, 108]) {
    const wy = 88;
    R(ctx, wx - 13, wy - 13, 26, 26, '#3f2a1c');
    R(ctx, wx - 9, wy - 9, 18, 18, '#ffd66b');
    R(ctx, wx - 9, wy - 9, 18, 6, '#fff0b0');
    R(ctx, wx - 1, wy - 9, 3, 18, '#a86a3a');
    R(ctx, wx - 9, wy - 1, 18, 3, '#a86a3a');
    R(ctx, wx - 16, wy + 13, 32, 5, '#3f2a1c');
  }

  // 大门
  R(ctx, 42, 84, 52, 52, '#3f2a1c');
  R(ctx, 46, 88, 44, 48, '#7c4d2e');
  R(ctx, 46, 88, 22, 48, '#8a5836');
  // X 形木条
  for (let i = 0; i < 46; i += 2) {
    R(ctx, 48 + i, 90 + i, 4, 4, '#3f2a1c');
    R(ctx, 92 - i, 90 + i, 4, 4, '#3f2a1c');
  }
  R(ctx, 48, 90, 4, 4, '#c99460');
  R(ctx, 86, 90, 4, 4, '#c99460');
  // 门中缝与合页
  R(ctx, 67, 88, 2, 48, '#3f2a1c');
  R(ctx, 46, 94, 44, 5, '#2c1e14');
  R(ctx, 46, 126, 44, 5, '#2c1e14');
  R(ctx, 48, 94, 4, 5, '#e8b54a');
  R(ctx, 84, 94, 4, 5, '#e8b54a');
  R(ctx, 48, 126, 4, 5, '#e8b54a');
  R(ctx, 84, 126, 4, 5, '#e8b54a');
  // 门槛
  R(ctx, 40, 134, 56, 4, '#d9c5a0');
  R(ctx, 40, 134, 56, 1, '#f2e3c2');

  // 左下木箱
  R(ctx, 0, 118, 22, 26, '#4a3222');
  R(ctx, 2, 120, 18, 22, '#c08a50');
  R(ctx, 2, 120, 18, 3, '#e0b06a');
  R(ctx, 2, 130, 18, 2, '#8f5c32');
  R(ctx, 10, 120, 2, 22, '#8f5c32');
  // 右下麻袋与木桶
  R(ctx, 114, 122, 20, 22, '#4a3222');
  R(ctx, 116, 124, 16, 18, '#e0c896');
  R(ctx, 116, 124, 16, 3, '#f2e2c0');
  R(ctx, 116, 136, 16, 2, '#b99a64');
  E(ctx, 124, 120, 9, 5, '#c9b080', 2);
  R(ctx, 118, 146, 12, 2, '#8a7650');
}

// ============================================================
// 厨房 136×156（逻辑 68×78）
// ============================================================

function flame(ctx: Ctx, cx: number, baseY: number, s: number): void {
  E(ctx, cx, baseY - 8 * s, 12 * s, 10 * s, '#ff6a3a', 2);
  E(ctx, cx - 2 * s, baseY - 5 * s, 9 * s, 8 * s, '#ff9a3a', 2);
  E(ctx, cx, baseY - 10 * s, 6 * s, 7 * s, '#ffc94a', 2);
  E(ctx, cx, baseY - 6 * s, 4 * s, 5 * s, '#fff2b0', 2);
  R(ctx, cx - 3 * s, baseY - 20 * s, 4 * s, 6 * s, '#ff9a3a');
  R(ctx, cx - 2 * s, baseY - 23 * s, 3 * s, 4 * s, '#ffc94a');
}

function drawKitchen(ctx: Ctx): void {
  E(ctx, 68, 150, 62, 7, 'rgba(15,20,50,0.32)', 2);

  // 烟囱
  R(ctx, 92, 12, 22, 36, '#6b3a2c');
  R(ctx, 94, 16, 18, 30, '#9a563e');
  R(ctx, 97, 18, 3, 26, '#c98063');
  for (let y = 22; y < 44; y += 8) R(ctx, 94, y, 18, 2, '#7a402e');
  R(ctx, 88, 8, 30, 8, '#5c3324');
  R(ctx, 88, 8, 30, 3, '#a86a4a');
  // 炊烟
  E(ctx, 104, 4, 8, 5, 'rgba(255,255,255,0.75)', 2);
  E(ctx, 116, -2, 6, 4, 'rgba(255,255,255,0.5)', 2);

  // 墙体（奶油灰泥 + 木框）
  R(ctx, 10, 66, 116, 72, '#6b4a34');
  R(ctx, 14, 70, 108, 66, '#f2ddbc');
  R(ctx, 14, 70, 108, 4, '#fbead0');
  R(ctx, 104, 70, 18, 66, '#e0bf92');
  // 砖纹
  R(ctx, 30, 74, 18, 2, '#e2c79e');
  R(ctx, 84, 78, 14, 2, '#e2c79e');
  R(ctx, 58, 130, 16, 2, '#e2c79e');
  for (const px of [10, 120]) {
    R(ctx, px, 66, 6, 72, '#7a5a42');
    R(ctx, px + 1, 68, 2, 68, '#a07a54');
  }
  R(ctx, 10, 66, 116, 6, '#5c3f2c');
  R(ctx, 10, 66, 116, 2, '#a07a54');

  // 条纹遮阳棚（红白）
  for (let i = 0; i < 11; i += 1) {
    const sx = 4 + i * 12;
    const color = i % 2 === 0 ? '#e2574c' : '#fff4e2';
    const hi = i % 2 === 0 ? '#ff8a78' : '#ffffff';
    const shade = i % 2 === 0 ? '#b23a48' : '#e2cdb2';
    R(ctx, sx, 54, 12, 18, shade);
    R(ctx, sx, 52, 12, 16, color);
    R(ctx, sx, 52, 12, 3, hi);
    // 扇贝下沿
    E(ctx, sx + 6, 69, 6, 4, color, 2);
    R(ctx, sx + 2, 70, 8, 2, shade);
  }
  R(ctx, 2, 48, 132, 6, '#5c3f2c');
  R(ctx, 2, 48, 132, 2, '#a07a54');
  for (let i = 0; i < 11; i += 1) R(ctx, 4 + i * 12 + 10, 52, 2, 16, 'rgba(92,63,44,0.35)');

  // 石基
  R(ctx, 4, 136, 128, 14, '#8f8072');
  R(ctx, 6, 136, 124, 5, '#cdbda8');
  R(ctx, 6, 136, 124, 2, '#e6d8c2');
  for (let x = 16; x < 130; x += 20) R(ctx, x, 141, 2, 9, '#7f7268');

  // 石窑（左）
  E(ctx, 40, 96, 26, 20, '#5c3324', 2);
  R(ctx, 14, 96, 52, 42, '#5c3324');
  E(ctx, 40, 98, 22, 15, '#7a4a34', 2);
  R(ctx, 18, 98, 44, 38, '#7a4a34');
  // 砖缝
  for (let y = 106; y < 136; y += 8) R(ctx, 20, y, 40, 2, '#5c3324');
  for (let x = 28; x < 60; x += 12) R(ctx, x, 100, 2, 36, '#5c3324');
  // 窑口
  E(ctx, 40, 110, 16, 14, '#1e1626', 2);
  R(ctx, 24, 110, 32, 24, '#1e1626');
  // 窑火
  flame(ctx, 40, 132, 1.15);
  flame(ctx, 30, 132, 0.7);
  flame(ctx, 50, 132, 0.7);
  E(ctx, 40, 133, 14, 4, '#ff5a2a', 2);
  R(ctx, 26, 100, 4, 6, '#9a6244');
  R(ctx, 50, 100, 4, 6, '#9a6244');

  // 灶台（右）
  R(ctx, 70, 106, 58, 10, '#5c3f2c');
  R(ctx, 72, 106, 54, 8, '#c98e4f');
  R(ctx, 72, 106, 54, 3, '#e6b070');
  R(ctx, 70, 116, 58, 20, '#9c6436');
  for (let x = 72; x < 126; x += 18) R(ctx, x, 116, 2, 20, '#6b4a30');
  R(ctx, 70, 116, 58, 3, '#5c3f2c');
  R(ctx, 70, 132, 58, 4, '#5c3f2c');
  // 柜门把手
  R(ctx, 98, 124, 8, 3, '#ffd166');
  // 大汤锅
  E(ctx, 98, 96, 22, 8, '#2c2a3c', 2);
  R(ctx, 76, 90, 44, 16, '#3d3a4a');
  R(ctx, 80, 90, 6, 14, '#6a6684');
  R(ctx, 76, 102, 44, 4, '#2c2a3c');
  E(ctx, 98, 90, 21, 6, '#7a7894', 2);
  E(ctx, 98, 90, 17, 4, '#ffb347', 2);
  // 锅耳
  R(ctx, 70, 92, 8, 5, '#2c2a3c');
  R(ctx, 118, 92, 8, 5, '#2c2a3c');
  // 热气
  E(ctx, 88, 78, 5, 4, 'rgba(255,255,255,0.8)', 2);
  E(ctx, 102, 72, 6, 5, 'rgba(255,255,255,0.65)', 2);
  E(ctx, 94, 64, 5, 4, 'rgba(255,255,255,0.45)', 2);
  E(ctx, 112, 80, 4, 3, 'rgba(255,255,255,0.6)', 2);

  // 挂着的汤勺
  R(ctx, 26, 56, 3, 12, '#8a8fa6');
  E(ctx, 27, 72, 7, 6, '#c2c8dc', 2);
  E(ctx, 27, 72, 5, 4, '#8a90a8', 2);

  // 汤碗招牌（门口上方）
  R(ctx, 32, 74, 26, 20, '#5c3f2c');
  R(ctx, 34, 76, 22, 16, '#a06e42');
  R(ctx, 34, 76, 22, 2, '#c99460');
  // 碗
  R(ctx, 38, 84, 14, 5, '#fff4e2');
  R(ctx, 40, 89, 10, 2, '#d9c5a0');
  E(ctx, 45, 84, 6, 3, '#ff9a3a', 2);
  R(ctx, 42, 79, 2, 4, 'rgba(255,255,255,0.85)');
  R(ctx, 47, 78, 2, 4, 'rgba(255,255,255,0.7)');

  // 窗台小花（左下）
  E(ctx, 22, 134, 12, 5, '#4f9139', 2);
  R(ctx, 16, 130, 4, 4, '#ff8fb8');
  R(ctx, 26, 129, 4, 4, '#ffe27a');
}

// ============================================================
// 钓台 64×96（逻辑 32×48）
// ============================================================

function drawDock(ctx: Ctx): void {
  // 底部投影
  E(ctx, 32, 92, 28, 4, 'rgba(15,20,50,0.3)', 2);

  // 支柱
  for (const px of [8, 46]) {
    R(ctx, px, 34, 10, 56, '#4a3220');
    R(ctx, px + 1, 36, 8, 52, '#a06a40');
    R(ctx, px + 2, 38, 2, 46, '#c99460');
    for (let y = 44; y < 86; y += 12) R(ctx, px + 1, y, 8, 2, '#7a5232');
  }
  // 支柱上的缆绳
  R(ctx, 8, 60, 10, 4, '#e0c896');
  R(ctx, 46, 60, 10, 4, '#e0c896');
  R(ctx, 12, 64, 2, 4, '#b99a64');
  R(ctx, 50, 64, 2, 4, '#b99a64');

  // 平台木板
  R(ctx, 6, 80, 52, 10, '#4a3220');
  R(ctx, 8, 80, 48, 8, '#c98e4f');
  R(ctx, 8, 80, 48, 2, '#e6b878');
  R(ctx, 8, 86, 48, 2, '#a06a40');
  for (let x = 16; x < 56; x += 12) R(ctx, x, 82, 2, 6, '#8f5c32');
  R(ctx, 6, 90, 52, 2, '#4a3220');

  // 顶棚（条纹）
  for (let i = 0; i < 8; i += 1) {
    const sx = 4 + i * 7;
    const color = i % 2 === 0 ? '#e2574c' : '#fff4e2';
    const shade = i % 2 === 0 ? '#b23a48' : '#e2cdb2';
    R(ctx, sx, 20, 7, 12, color);
    R(ctx, sx, 20, 7, 3, i % 2 === 0 ? '#ff8a78' : '#ffffff');
    E(ctx, sx + 3.5, 32, 4, 3, color, 1);
    R(ctx, sx, 33, 7, 2, shade);
  }
  R(ctx, 2, 16, 60, 6, '#3f2a1c');
  R(ctx, 2, 16, 60, 2, '#c9a45c');

  // 渔网（左侧挂着）
  R(ctx, 6, 36, 4, 4, '#e0c896');
  for (let i = 0; i < 16; i += 4) {
    R(ctx, 6 + i, 52 + i / 2, 3, 2, '#e0c896');
    R(ctx, 10 + i, 40 + i / 2, 3, 2, '#c9b080');
  }
  R(ctx, 8, 44, 2, 14, '#e0c896');
  R(ctx, 16, 46, 2, 12, '#e0c896');
  R(ctx, 24, 42, 2, 10, '#c9b080');

  // 鱼竿（架在棚上斜伸）
  for (let i = 0; i < 36; i += 2) {
    const x = 12 + i;
    const y = 20 - Math.round(i * 0.42);
    R(ctx, x, y - 2, 4, 4, '#3f2a1c');
    R(ctx, x, y - 2, 4, 2, '#c98e4f');
  }
  // 绕线轮
  E(ctx, 24, 18, 3, 3, '#ffd166', 1);
  // 鱼线与浮标
  R(ctx, 52, 6, 1, 34, '#e8f4ff');
  R(ctx, 50, 38, 4, 4, '#e2574c');
  E(ctx, 52, 43, 3, 3, '#ffffff', 1);
  R(ctx, 51, 42, 2, 2, '#e2574c');

  // 挂着风干的鱼
  for (const [fx, fy, color, hi] of [
    [38, 40, '#ff9a4a', '#ffd09a'],
    [46, 48, '#ffb347', '#ffe0a8'],
  ] as Array<[number, number, string, string]>) {
    R(ctx, fx + 2, fy - 3, 2, 4, '#e0c896');
    E(ctx, fx + 3, fy + 5, 6, 8, '#7a4a2a', 2);
    E(ctx, fx + 3, fy + 5, 5, 7, color, 2);
    E(ctx, fx + 2, fy + 3, 3, 4, hi, 2);
    R(ctx, fx + 1, fy + 3, 2, 2, '#2a2438');
    R(ctx, fx - 1, fy + 11, 4, 4, color);
    R(ctx, fx + 4, fy + 11, 4, 4, color);
  }

  // 水桶
  R(ctx, 38, 62, 18, 18, '#2f4f86');
  R(ctx, 40, 64, 14, 14, '#3d6fb8');
  R(ctx, 40, 64, 4, 14, '#6fa0e8');
  R(ctx, 36, 60, 22, 5, '#26406e');
  R(ctx, 38, 60, 18, 2, '#7fb6e8');
  E(ctx, 47, 62, 9, 3, '#5c3f2c', 2);
  E(ctx, 47, 62, 7, 2, '#7fd0ff', 1);
  R(ctx, 42, 72, 2, 2, '#26406e');
  R(ctx, 50, 72, 2, 2, '#26406e');
}

// ============================================================
// 箭塔 64×112（逻辑 32×56）
// ============================================================

function drawTower(ctx: Ctx): void {
  E(ctx, 32, 106, 26, 4, 'rgba(15,20,50,0.3)', 2);

  // 石基
  R(ctx, 8, 92, 48, 14, '#8f8072');
  R(ctx, 10, 92, 44, 5, '#cdbda8');
  R(ctx, 10, 92, 44, 2, '#e6d8c2');
  for (let x = 20; x < 54; x += 14) R(ctx, x, 97, 2, 9, '#7f7268');
  R(ctx, 8, 104, 48, 2, '#6e6258');

  // 支架（交叉木架）
  for (const px of [14, 44]) {
    R(ctx, px, 46, 6, 48, '#4a3220');
    R(ctx, px + 1, 48, 4, 44, '#a06a40');
    R(ctx, px + 1, 48, 2, 44, '#c99460');
  }
  for (let i = 0; i < 30; i += 2) {
    R(ctx, 18 + i, 88 - Math.round(i * 1.3), 4, 4, '#6b4a30');
    R(ctx, 46 - i, 50 + Math.round(i * 1.3), 4, 4, '#8f5c32');
  }
  // 横档
  R(ctx, 16, 62, 34, 4, '#4a3220');
  R(ctx, 18, 62, 30, 2, '#a06a40');
  R(ctx, 16, 80, 34, 4, '#4a3220');
  R(ctx, 18, 80, 30, 2, '#a06a40');

  // 平台木板
  R(ctx, 6, 40, 52, 10, '#3f2a1c');
  R(ctx, 8, 40, 48, 8, '#c98e4f');
  R(ctx, 8, 40, 48, 2, '#e6b878');
  R(ctx, 8, 46, 48, 2, '#a06a40');
  R(ctx, 6, 48, 52, 2, '#3f2a1c');

  // 护栏
  for (const px of [8, 20, 40, 52]) {
    R(ctx, px, 27, 4, 14, '#4a3220');
    R(ctx, px, 27, 2, 14, '#a06a40');
  }
  R(ctx, 6, 29, 52, 5, '#c98e4f');
  R(ctx, 6, 29, 52, 2, '#e6b878');
  R(ctx, 6, 33, 52, 2, '#8f5c32');

  // 弩机
  R(ctx, 20, 22, 24, 8, '#4a3220');
  R(ctx, 22, 21, 20, 5, '#b97a43');
  R(ctx, 22, 21, 20, 2, '#e0b06a');
  // 弓臂
  R(ctx, 22, 12, 4, 12, '#c2c8dc');
  R(ctx, 38, 12, 4, 12, '#c2c8dc');
  R(ctx, 22, 12, 4, 3, '#ffffff');
  R(ctx, 38, 12, 4, 3, '#ffffff');
  for (let i = 0; i < 12; i += 2) R(ctx, 26 + i, 13 + Math.round(i * 0.25), 2, 2, '#e8eef8');
  // 弩箭
  R(ctx, 26, 23, 30, 4, '#5c3f2c');
  R(ctx, 26, 23, 26, 2, '#e0c896');
  R(ctx, 54, 21, 8, 8, '#e8eef8');
  R(ctx, 56, 22, 4, 2, '#ffffff');
  R(ctx, 60, 23, 2, 4, '#c2c8dc');
  R(ctx, 26, 21, 4, 2, '#ffd166');
  R(ctx, 26, 27, 4, 2, '#ffd166');

  // 旗
  R(ctx, 30, 0, 4, 14, '#7a5236');
  R(ctx, 30, 0, 2, 14, '#b08a62');
  R(ctx, 34, 2, 20, 10, '#e2574c');
  R(ctx, 34, 2, 14, 3, '#ff8a78');
  R(ctx, 34, 9, 14, 3, '#b23a48');
  R(ctx, 54, 4, 4, 2, '#e2574c');
  R(ctx, 54, 8, 4, 2, '#e2574c');
  R(ctx, 32, 12, 2, 2, '#c9a45c');
}

// ============================================================
// 吕布 80×96（逻辑 40×48）
// ============================================================

const LVBU_OUT = '#241f2e';

function drawFeather(ctx: Ctx, x0: number, y0: number, dir: number, lift: number): void {
  const colors = ['#ff7a59', '#ffc94a', '#ff9a5c'];
  for (let i = 0; i < 26; i += 1) {
    const t = i / 25;
    const x = x0 + dir * (t * 30);
    const y = y0 - lift * t - Math.sin(t * 2.6) * 10;
    R(ctx, x - 3, y - 3, 6, 6, LVBU_OUT);
  }
  for (let i = 0; i < 26; i += 1) {
    const t = i / 25;
    const x = x0 + dir * (t * 30);
    const y = y0 - lift * t - Math.sin(t * 2.6) * 10;
    const c = colors[Math.floor(i / 4) % colors.length];
    R(ctx, x - 2, y - 2, 4, 4, c);
    R(ctx, x - 2, y - 2, 2, 2, '#fff2b0');
  }
}

function drawLvBu(ctx: Ctx, frame: number): void {
  const bob = frame === 1 ? -2 : 0;
  const stride = frame === 1 ? 2 : 0;

  // 雉鸡翎
  drawFeather(ctx, 34, 16, -1, 13);
  drawFeather(ctx, 46, 16, 1, 13);

  // 披风
  for (let y = 0; y < 40; y += 4) {
    const t = y / 40;
    const half = 18 + t * 12;
    const sway = Math.round(Math.sin(y * 0.18 + frame) * 3);
    R(ctx, 40 + sway - half, 48 + y, half * 2, 4, LVBU_OUT);
  }
  for (let y = 4; y < 38; y += 4) {
    const t = y / 40;
    const half = 14 + t * 11;
    const sway = Math.round(Math.sin(y * 0.18 + frame) * 3);
    R(ctx, 40 + sway - half, 48 + y, half * 2, 4, y % 8 === 0 ? '#8a2a3a' : '#7c2434');
    R(ctx, 40 + sway - half + 4, 48 + y, 4, 4, '#b23a48');
  }
  // 披风下摆锯齿
  for (const dx of [-20, -6, 8, 20]) {
    R(ctx, 40 + dx, 86, 6, 6, LVBU_OUT);
    R(ctx, 40 + dx + 1, 86, 4, 4, '#7c2434');
  }

  // 方天画戟
  R(ctx, 64, 6, 8, 86, LVBU_OUT);
  R(ctx, 66, 8, 4, 82, '#6b4a30');
  R(ctx, 67, 8, 2, 82, '#a07a54');
  // 戟头：中锋 + 侧月牙
  R(ctx, 62, 2, 12, 26, LVBU_OUT);
  R(ctx, 64, 2, 8, 24, '#c2c8dc');
  R(ctx, 66, 4, 3, 20, '#ffffff');
  R(ctx, 66, 0, 4, 6, '#e8eef8');
  // 左月牙
  E(ctx, 54, 16, 8, 12, LVBU_OUT, 2);
  E(ctx, 55, 16, 5, 9, '#e8eef8', 2);
  E(ctx, 57, 16, 4, 6, LVBU_OUT, 2);
  // 右月牙
  E(ctx, 80, 16, 8, 12, LVBU_OUT, 2);
  E(ctx, 79, 16, 5, 9, '#e8eef8', 2);
  E(ctx, 77, 16, 4, 6, LVBU_OUT, 2);
  // 红缨
  R(ctx, 64, 28, 8, 8, '#b23a48');
  R(ctx, 62, 32, 12, 6, '#e2574c');
  R(ctx, 64, 34, 8, 4, '#ff8a78');
  R(ctx, 62, 38, 4, 6, '#e2574c');
  R(ctx, 70, 38, 4, 6, '#b23a48');

  // 靴子
  for (const [bx, off] of [
    [24, stride],
    [44, -stride],
  ] as Array<[number, number]>) {
    const by = 80 + bob + off;
    R(ctx, bx, by, 14, 14, LVBU_OUT);
    R(ctx, bx + 2, by + 1, 10, 10, '#4a3d5c');
    R(ctx, bx + 2, by + 1, 10, 3, '#7a6890');
    R(ctx, bx + 1, by + 11, 13, 3, '#c2c8dc');
    R(ctx, bx + 3, by + 11, 6, 2, '#ffffff');
  }

  // 腿甲
  for (const lx of [26, 46]) {
    R(ctx, lx, 68 + bob, 12, 16, LVBU_OUT);
    R(ctx, lx + 2, 68 + bob, 8, 14, '#3d3344');
    R(ctx, lx + 2, 68 + bob, 3, 14, '#6e5c78');
    R(ctx, lx + 3, 71 + bob, 6, 4, '#ffc94a');
    R(ctx, lx + 4, 72 + bob, 3, 2, '#fff2b0');
  }

  // 裙甲
  for (let i = 0; i < 3; i += 1) {
    R(ctx, 22 + i * 2, 72 + bob + i * 2, 36 - i * 4, 8, i % 2 === 0 ? '#6e5c78' : '#8a7898');
    R(ctx, 26 + i * 2, 74 + bob + i * 2, 28 - i * 4, 3, '#a894b8');
  }

  // 躯干甲
  R(ctx, 22, 46 + bob, 40, 30, LVBU_OUT);
  R(ctx, 25, 48 + bob, 34, 26, '#8c2f3a');
  R(ctx, 25, 48 + bob, 34, 5, '#b23a48');
  R(ctx, 27, 50 + bob, 8, 20, '#a23540');
  // 鱼鳞甲纹
  for (let ry = 0; ry < 4; ry += 1) {
    for (let rx = 0; rx < 5; rx += 1) {
      const px = 28 + rx * 6 + (ry % 2) * 3;
      const py = 54 + ry * 5 + bob;
      R(ctx, px, py, 4, 3, '#c4525a');
      R(ctx, px, py, 2, 2, '#e08a90');
    }
  }
  // 护心镜
  E(ctx, 42, 58 + bob, 8, 8, LVBU_OUT, 2);
  E(ctx, 42, 58 + bob, 6, 6, '#ffc94a', 2);
  E(ctx, 41, 57 + bob, 3, 3, '#fff2b0', 1);
  // 腰带
  R(ctx, 22, 69 + bob, 40, 7, LVBU_OUT);
  R(ctx, 24, 70 + bob, 36, 5, '#ffc94a');
  R(ctx, 24, 70 + bob, 36, 2, '#fff2b0');
  R(ctx, 38, 70 + bob, 8, 5, '#e2574c');
  R(ctx, 40, 71 + bob, 4, 3, '#ff8a78');

  // 肩甲
  for (const side of [-1, 1]) {
    const sx = 40 + side * 26;
    const sy = 52 + bob;
    E(ctx, sx, sy, 13, 11, LVBU_OUT, 2);
    E(ctx, sx, sy, 10, 8, '#6e5c78', 2);
    E(ctx, sx - 2, sy - 3, 6, 4, '#a894b8', 2);
    R(ctx, sx - 8, sy + 6, 16, 4, '#ffc94a');
    R(ctx, sx + side * 8 - 2, sy - 12, 4, 8, '#ffc94a');
    R(ctx, sx + side * 8 - 2, sy - 14, 4, 4, '#fff2b0');
  }

  // 手臂
  R(ctx, 8, 56 + bob, 10, 20, LVBU_OUT);
  R(ctx, 10, 58 + bob, 6, 16, '#8a7898');
  R(ctx, 10, 58 + bob, 2, 16, '#a894b8');
  E(ctx, 12, 76 + bob, 6, 5, LVBU_OUT, 2);
  E(ctx, 12, 76 + bob, 4, 4, '#ffd7b0', 2);
  R(ctx, 62, 54 + bob, 12, 22, LVBU_OUT);
  R(ctx, 64, 56 + bob, 8, 18, '#8a7898');
  R(ctx, 64, 56 + bob, 3, 18, '#a894b8');
  R(ctx, 64, 70 + bob, 10, 6, LVBU_OUT);
  R(ctx, 66, 70 + bob, 6, 8, '#ffd7b0');
  R(ctx, 66, 71 + bob, 6, 2, '#e0b890');

  // 头盔
  E(ctx, 42, 24 + bob, 21, 16, LVBU_OUT, 2);
  E(ctx, 42, 23 + bob, 18, 13, '#ffc94a', 2);
  E(ctx, 40, 20 + bob, 12, 7, '#fff2b0', 2);
  R(ctx, 22, 28 + bob, 40, 5, '#e8a83a');
  R(ctx, 24, 28 + bob, 36, 2, '#fff2b0');
  // 盔顶红缨座与宝石
  R(ctx, 36, 8 + bob, 12, 6, LVBU_OUT);
  R(ctx, 38, 8 + bob, 8, 5, '#e2574c');
  R(ctx, 40, 9 + bob, 4, 2, '#ff8a78');
  E(ctx, 42, 26 + bob, 4, 4, LVBU_OUT, 1);
  E(ctx, 42, 26 + bob, 3, 3, '#e2574c', 1);
  R(ctx, 41, 25 + bob, 2, 2, '#ffb0a0');
  // 护颊
  R(ctx, 20, 34 + bob, 6, 14, LVBU_OUT);
  R(ctx, 22, 35 + bob, 4, 12, '#ffc94a');
  R(ctx, 58, 34 + bob, 6, 14, LVBU_OUT);
  R(ctx, 58, 35 + bob, 4, 12, '#e8a83a');

  // 脸
  R(ctx, 26, 36 + bob, 32, 20, LVBU_OUT);
  E(ctx, 42, 44 + bob, 15, 11, '#ffd7b0', 2);
  E(ctx, 42, 48 + bob, 13, 7, '#f2c090', 2);
  // 怒眉与眼
  R(ctx, 29, 39 + bob, 9, 3, LVBU_OUT);
  R(ctx, 46, 39 + bob, 9, 3, LVBU_OUT);
  R(ctx, 31, 43 + bob, 6, 4, '#ffffff');
  R(ctx, 47, 43 + bob, 6, 4, '#ffffff');
  R(ctx, 33, 44 + bob, 3, 3, '#e2574c');
  R(ctx, 49, 44 + bob, 3, 3, '#e2574c');
  // 嘴与胡须
  R(ctx, 38, 52 + bob, 9, 3, LVBU_OUT);
  R(ctx, 36, 50 + bob, 12, 2, '#7a4a34');
  R(ctx, 40, 56 + bob, 5, 5, LVBU_OUT);
  R(ctx, 41, 56 + bob, 3, 4, '#3d3344');
}

// ============================================================
// 猪头贼 56×56（逻辑 28×28）
// ============================================================

const PIG_OUT = '#4a2c38';

function drawPigman(ctx: Ctx, frame: number): void {
  const bob = frame === 1 ? -2 : 0;
  const clubUp = frame === 1 ? -4 : 0;

  // 腿
  for (const lx of [15, 33]) {
    R(ctx, lx, 42, 10, 14, PIG_OUT);
    R(ctx, lx + 2, 43, 7, 11, '#6b5a6e');
    R(ctx, lx + 2, 43, 3, 11, '#9482a0');
    R(ctx, lx + 1, 51, 9, 4, '#3f2a1c');
    R(ctx, lx + 2, 51, 5, 2, '#7a5232');
  }

  // 身体（皮甲）
  R(ctx, 12, 31 + bob, 34, 16, PIG_OUT);
  R(ctx, 14, 32 + bob, 30, 13, '#8a5a3a');
  R(ctx, 14, 32 + bob, 30, 4, '#c08a50');
  R(ctx, 14, 40 + bob, 30, 2, '#6b4226');
  for (let x = 18; x < 44; x += 6) R(ctx, x, 36 + bob, 2, 2, '#ffd166');
  R(ctx, 13, 43 + bob, 32, 4, PIG_OUT);
  R(ctx, 16, 44 + bob, 8, 3, '#ffd166');
  R(ctx, 26, 44 + bob, 6, 3, '#c9a45c');

  // 左臂（叉腰）
  R(ctx, 4, 36 + bob, 10, 12, PIG_OUT);
  R(ctx, 6, 37 + bob, 7, 10, '#f7a6b5');
  R(ctx, 6, 37 + bob, 3, 10, '#ffc9d4');
  E(ctx, 8, 48 + bob, 5, 4, PIG_OUT, 2);
  E(ctx, 8, 48 + bob, 3, 3, '#f7a6b5', 2);

  // 右臂与木棒
  R(ctx, 42, 34 + bob, 10, 12, PIG_OUT);
  R(ctx, 43, 35 + bob, 8, 10, '#f7a6b5');
  R(ctx, 43, 35 + bob, 3, 10, '#ffc9d4');
  // 木棒
  const cb = 14 + clubUp;
  R(ctx, 44, cb + 12, 8, 18, PIG_OUT);
  R(ctx, 46, cb + 14, 4, 16, '#8a5a3a');
  R(ctx, 47, cb + 14, 2, 16, '#c08a50');
  R(ctx, 40, cb, 16, 16, PIG_OUT);
  E(ctx, 48, cb + 2, 9, 8, PIG_OUT, 2);
  E(ctx, 48, cb + 2, 7, 6, '#a06a40', 2);
  E(ctx, 46, cb, 4, 3, '#d09a5e', 2);
  R(ctx, 42, cb + 6, 2, 4, '#c2c8dc');
  R(ctx, 49, cb - 3, 2, 4, '#c2c8dc');
  // 握棒的手
  E(ctx, 49, 28 + bob, 5, 4, PIG_OUT, 2);
  E(ctx, 49, 28 + bob, 3, 3, '#f7a6b5', 2);

  // 耳朵
  for (const side of [-1, 1]) {
    const ex = 28 + side * 21;
    E(ctx, ex, 12 + bob, 8, 8, PIG_OUT, 2);
    E(ctx, ex, 12 + bob, 5, 5, '#f7a6b5', 2);
    E(ctx, ex + side, 13 + bob, 3, 3, '#e58fa0', 2);
  }

  // 头
  E(ctx, 28, 21 + bob, 21, 17, PIG_OUT, 2);
  E(ctx, 28, 21 + bob, 18, 14, '#f7a6b5', 2);
  E(ctx, 24, 16 + bob, 11, 7, '#ffc9d4', 2);
  E(ctx, 28, 29 + bob, 16, 7, '#e58fa0', 2);
  // 红头巾
  R(ctx, 10, 12 + bob, 36, 5, PIG_OUT);
  R(ctx, 11, 10 + bob, 34, 5, '#e2574c');
  R(ctx, 12, 10 + bob, 30, 2, '#ff8a78');
  R(ctx, 44, 11 + bob, 8, 4, '#e2574c');
  R(ctx, 50, 13 + bob, 4, 6, '#b23a48');

  // 怒眉与眼
  R(ctx, 12, 19 + bob, 10, 3, PIG_OUT);
  R(ctx, 34, 19 + bob, 10, 3, PIG_OUT);
  E(ctx, 18, 24 + bob, 5, 4, PIG_OUT, 1);
  E(ctx, 38, 24 + bob, 5, 4, PIG_OUT, 1);
  R(ctx, 16, 22 + bob, 4, 4, '#ffe27a');
  R(ctx, 36, 22 + bob, 4, 4, '#ffe27a');
  R(ctx, 17, 23 + bob, 2, 2, '#2a1a24');
  R(ctx, 37, 23 + bob, 2, 2, '#2a1a24');

  // 猪鼻
  E(ctx, 28, 30 + bob, 10, 7, PIG_OUT, 2);
  E(ctx, 28, 30 + bob, 8, 5, '#e58fa0', 2);
  E(ctx, 26, 28 + bob, 4, 2, '#ffc9d4', 2);
  R(ctx, 23, 29 + bob, 3, 4, '#7a3a4c');
  R(ctx, 30, 29 + bob, 3, 4, '#7a3a4c');

  // 獠牙
  for (const tx of [14, 38]) {
    R(ctx, tx, 30 + bob, 4, 6, PIG_OUT);
    R(ctx, tx + 1, 30 + bob, 2, 5, '#fff8e8');
  }
}

// ============================================================
// 月亮 56×56（逻辑 28×28）
// ============================================================

function drawMoon(ctx: Ctx): void {
  E(ctx, 28, 28, 26, 26, '#6a7cc4', 2);
  E(ctx, 28, 28, 23, 23, '#ffe9a8', 2);
  E(ctx, 22, 21, 15, 14, '#fff5cc', 2);
  E(ctx, 19, 17, 8, 7, '#ffffff', 2);
  // 环形山
  const craters: Array<[number, number, number, number]> = [
    [36, 20, 6, 5],
    [20, 36, 5, 4],
    [38, 36, 7, 6],
    [14, 26, 3, 3],
    [28, 28, 4, 3],
  ];
  for (const [cx, cy, rx, ry] of craters) {
    E(ctx, cx, cy, rx, ry, '#ecc47a', 2);
    E(ctx, cx + 1, cy + 1, rx - 2, ry - 2, '#d9ae62', 2);
    R(ctx, cx - rx + 1, cy - ry + 1, 3, 2, '#fff0c0');
  }
  // 边缘暗影
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * Math.PI * 0.9 - 0.45;
    const px = 28 + Math.cos(a) * 21;
    const py = 28 + Math.sin(a) * 21;
    R(ctx, px, py, 4, 4, 'rgba(160,120,110,0.35)');
  }
}

// ============================================================
// 纹理注册
// ============================================================

export function createAllTextures(scene: Phaser.Scene): void {
  if (useClayTheme()) {
    buildClayTextures(scene);
    makeTexture(scene, 'moon', 56, 56, drawMoon);
    makeTexture(scene, 'px', 4, 4, (ctx) => R(ctx, 0, 0, 4, 4, '#ffffff'));
    makeTexture(scene, 'glow', 128, 128, (ctx) => {
      const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
      g.addColorStop(0, 'rgba(255,224,140,0.85)');
      g.addColorStop(0.45, 'rgba(255,200,100,0.35)');
      g.addColorStop(1, 'rgba(255,190,80,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
    });
    makeTexture(scene, 'moon-glow', 128, 128, (ctx) => {
      const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
      g.addColorStop(0, 'rgba(210,225,255,0.5)');
      g.addColorStop(1, 'rgba(180,200,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
    });
    return;
  }
  const th = activeTheme();
  const post = th;
  const bg = (mode: BgMode) => (ctx: Ctx) => {
    drawBackground(ctx, mode, th && mode === 'day' ? th.daySky : undefined);
    if (th && mode === 'day') drawBgOverlay(ctx, th);
  };
  makeTexture(scene, 'bg-day', BG_W, BG_H, bg('day'));
  makeTexture(scene, 'bg-dusk', BG_W, BG_H, bg('dusk'));
  makeTexture(scene, 'bg-night', BG_W, BG_H, bg('night'));

  for (let i = 0; i < 4; i += 1) {
    makeTexture(scene, `grass-${i}`, 64, 64, (ctx) =>
      th ? drawThemedGrassTile(ctx, i, th) : drawGrassTile(ctx, i),
    );
  }
  makeTexture(scene, 'island-under', 560, 128, drawIslandUnder);

  makeTexture(scene, 'cloud-white', 120, 76, (ctx) =>
    drawCloud(
      ctx,
      {
        outline: '#4f7fa8',
        base: '#f8fcff',
        shade: '#d3e9f8',
        deep: '#b4d6ee',
        highlight: '#ffffff',
      },
      'white',
    ),
    post,
  );
  makeTexture(scene, 'cloud-rain', 120, 76, (ctx) =>
    drawCloud(
      ctx,
      {
        outline: '#2b568c',
        base: '#9bd6ff',
        shade: '#6fb4e8',
        deep: '#4c8cc9',
        highlight: '#d7f1ff',
      },
      'rain',
    ),
    post,
  );
  makeTexture(scene, 'cloud-color', 120, 76, (ctx) =>
    drawCloud(
      ctx,
      {
        outline: '#8a5cbc',
        base: '#ffe1f2',
        shade: '#f3bfe4',
        deep: '#d69ad0',
        highlight: '#fff7d6',
      },
      'color',
    ),
    post,
  );
  makeTexture(scene, 'cloud-gold', 120, 76, (ctx) =>
    drawCloud(
      ctx,
      {
        outline: '#94570f',
        base: '#ffd45c',
        shade: '#eaa733',
        deep: '#c9871f',
        highlight: '#fff2b0',
      },
      'gold',
    ),
    post,
  );
  makeTexture(scene, 'cloud-black', 120, 76, (ctx) =>
    drawCloud(
      ctx,
      {
        outline: '#0e0d22',
        base: '#463f73',
        shade: '#2b274c',
        deep: '#1c1a36',
        highlight: '#7664b5',
      },
      'black',
    ),
    post,
  );

  makeTexture(scene, 'core', 200, 216, drawCore, post);
  makeTexture(scene, 'bld-warehouse', 136, 156, drawWarehouse, post);
  makeTexture(scene, 'bld-kitchen', 136, 156, drawKitchen, post);
  makeTexture(scene, 'bld-dock', 64, 96, drawDock, post);
  makeTexture(scene, 'bld-tower', 64, 112, drawTower, post);

  makeTexture(scene, 'lvbu-0', 80, 96, (ctx) => drawLvBu(ctx, 0), post);
  makeTexture(scene, 'lvbu-1', 80, 96, (ctx) => drawLvBu(ctx, 1), post);
  makeTexture(scene, 'pig-0', 56, 56, (ctx) => drawPigman(ctx, 0), post);
  makeTexture(scene, 'pig-1', 56, 56, (ctx) => drawPigman(ctx, 1), post);
  makeTexture(scene, 'moon', 56, 56, drawMoon);

  makeTexture(scene, 'px', 4, 4, (ctx) => R(ctx, 0, 0, 4, 4, '#ffffff'));
  makeTexture(scene, 'glow', 128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,224,140,0.85)');
    g.addColorStop(0.45, 'rgba(255,200,100,0.35)');
    g.addColorStop(1, 'rgba(255,190,80,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
  makeTexture(scene, 'moon-glow', 128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, 'rgba(210,225,255,0.5)');
    g.addColorStop(1, 'rgba(180,200,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
}

/** 按当前衣装重绘岛主立绘纹理（player-fit-0 / player-fit-1，64×76 高清像素）。换装后原地刷新，场景精灵立即生效。 */
export function createPlayerOutfitTexture(scene: Phaser.Scene, equipment: EquipLoadout): void {
  if (useClayTheme()) {
    drawClayPlayerTexture(scene);
    return;
  }
  const th = activeTheme();
  for (const frame of [0, 1]) {
    const key = `player-fit-${frame}`;
    const draw = (ctx: Ctx) => drawPlayerPixels(ctx, frame, equipment);
    const existing = scene.textures.exists(key) ? scene.textures.get(key) : null;
    if (existing && existing instanceof Phaser.Textures.CanvasTexture) {
      const ctx = existing.getContext();
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, PLAYER_TEX_W, PLAYER_TEX_H);
      draw(ctx);
      if (th) applyStylePass(ctx, PLAYER_TEX_W, PLAYER_TEX_H, th);
      existing.refresh();
    } else {
      makeTexture(scene, key, PLAYER_TEX_W, PLAYER_TEX_H, draw, th);
    }
  }
}
