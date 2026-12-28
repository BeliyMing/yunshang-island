import Phaser from 'phaser';
import { drawPlayerPixels } from './outfits';
import type { EquipLoadout } from './types';

type Ctx = CanvasRenderingContext2D;

function makeTexture(
  scene: Phaser.Scene,
  key: string,
  w: number,
  h: number,
  draw: (ctx: Ctx) => void,
): void {
  if (scene.textures.exists(key)) return;
  const texture = scene.textures.createCanvas(key, w, h);
  if (!texture) return;
  const ctx = texture.getContext();
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, w, h);
  draw(ctx);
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
        ctx.fillRect(cx + x, cy + y, step, step);
      }
    }
  }
}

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

interface BgPalette {
  top: string;
  mid: string;
  bottom: string;
  cloud: string;
  cloudShade: string;
  cloudLine: string;
  stars?: boolean;
}

function drawBackground(ctx: Ctx, p: BgPalette): void {
  const W = 640;
  const H = 360;
  const bands = 40;
  for (let i = 0; i < bands; i += 1) {
    const t = i / (bands - 1);
    const color =
      t < 0.55 ? mix(p.top, p.mid, t / 0.55) : mix(p.mid, p.bottom, (t - 0.55) / 0.45);
    ctx.fillStyle = color;
    ctx.fillRect(0, Math.floor((i * H) / bands), W, Math.ceil(H / bands) + 1);
  }

  if (p.stars) {
    let s = 7;
    const rand = () => {
      s = (s * 9301 + 49297) % 233280;
      return s / 233280;
    };
    for (let i = 0; i < 46; i += 1) {
      const sx = Math.floor(rand() * W);
      const sy = Math.floor(rand() * 150);
      const size = rand() > 0.8 ? 2 : 1;
      R(ctx, sx, sy, size, size, rand() > 0.5 ? '#fff3c4' : '#d8e6ff');
    }
  }

  // 远处云海：低处层叠的云带
  pixelEllipse(ctx, 80, 350, 120, 26, p.cloudShade, 4);
  pixelEllipse(ctx, 560, 352, 130, 26, p.cloudShade, 4);
  pixelEllipse(ctx, 320, 358, 200, 22, p.cloudShade, 4);
  pixelEllipse(ctx, 30, 318, 66, 18, p.cloudLine, 4);
  pixelEllipse(ctx, 612, 316, 70, 18, p.cloudLine, 4);
  pixelEllipse(ctx, 82, 344, 110, 22, p.cloud, 4);
  pixelEllipse(ctx, 558, 346, 120, 22, p.cloud, 4);
  pixelEllipse(ctx, 320, 352, 190, 18, p.cloud, 4);
  pixelEllipse(ctx, 180, 346, 40, 10, p.cloud, 4);
  pixelEllipse(ctx, 470, 348, 46, 10, p.cloud, 4);
  // 远处小云朵
  pixelEllipse(ctx, 92, 150, 34, 8, p.cloudLine, 2);
  pixelEllipse(ctx, 562, 176, 42, 9, p.cloudLine, 2);
  pixelEllipse(ctx, 520, 96, 26, 6, p.cloudLine, 2);
  // 角落里的云团剪影
  pixelEllipse(ctx, 36, 250, 46, 14, p.cloud, 4);
  pixelEllipse(ctx, 606, 242, 50, 15, p.cloud, 4);
}

function drawGrassTile(ctx: Ctx, variant: number): void {
  const base = variant === 1 ? '#86cc58' : variant === 2 ? '#8ad35c' : '#83c956';
  R(ctx, 0, 0, 32, 32, base);
  R(ctx, 0, 30, 32, 2, '#73b84b');
  const tuft = '#6fb247';
  const light = '#a3e074';
  const spots: [number, number][] = [
    [4, 6],
    [18, 4],
    [26, 18],
    [10, 24],
    [22, 26],
  ];
  for (const [x, y] of spots) {
    R(ctx, x, y, 2, 2, tuft);
    R(ctx, x + 2, y - 2, 2, 4, tuft);
  }
  R(ctx, 12, 14, 2, 2, light);
  R(ctx, 26, 8, 2, 2, light);
  R(ctx, 6, 16, 2, 2, light);
  if (variant === 1) {
    R(ctx, 14, 20, 2, 2, '#fff3b0');
    R(ctx, 12, 22, 2, 2, '#ffd166');
    R(ctx, 16, 22, 2, 2, '#ffd166');
    R(ctx, 14, 24, 2, 2, '#ffd166');
  }
  if (variant === 2) {
    R(ctx, 22, 8, 2, 2, '#ffc2e2');
    R(ctx, 20, 10, 2, 2, '#ffc2e2');
    R(ctx, 24, 10, 2, 2, '#ffc2e2');
    R(ctx, 22, 12, 2, 2, '#ffc2e2');
  }
  if (variant === 3) {
    // 小石子
    R(ctx, 8, 12, 4, 2, '#c9c1b0');
    R(ctx, 10, 14, 2, 2, '#a89f8c');
    R(ctx, 24, 24, 2, 2, '#c9c1b0');
  }
  R(ctx, 0, 0, 2, 2, '#9adb69');
  R(ctx, 30, 0, 2, 2, '#95d767');
}

function drawIslandUnder(ctx: Ctx): void {
  const W = 280;
  const H = 64;
  const rows = 32;
  for (let i = 0; i < rows; i += 1) {
    const y = i * 2;
    const t = i / (rows - 1);
    const half = Math.round((124 * (1 - Math.pow(t, 1.5)) + 10) / 2) * 2;
    const left = W / 2 - half;
    const width = half * 2;
    R(ctx, left, y, width, 2, '#7c5a47');
    // 左侧受光面
    R(ctx, left, y, Math.max(4, Math.floor(width * 0.28)), 2, '#9a7358');
    R(ctx, left + Math.floor(width * 0.28), y, 6, 2, '#b68a67');
    // 底部暗面
    if (i > rows * 0.55) R(ctx, W / 2, y, Math.floor(width / 2), 2, '#654738');
    if (i % 5 === 0) R(ctx, left + width * 0.62, y, 6, 4, '#5a3e32');
    if (i % 7 === 2) R(ctx, left + width * 0.18, y, 4, 4, '#c19770');
  }
  // 垂下的藤蔓
  const vines = [46, 78, 198, 228];
  for (const vx of vines) {
    const len = vx === 78 || vx === 198 ? 22 : 14;
    for (let y = 0; y < len; y += 2) {
      R(ctx, vx + (y % 4 === 0 ? 0 : 2), y, 2, 2, y > len - 6 ? '#6fb247' : '#4f8f3b');
    }
    R(ctx, vx + 2, len - 2, 4, 4, '#7cc95a');
  }
}

interface CloudPalette {
  outline: string;
  base: string;
  shade: string;
  highlight: string;
}

function drawCloud(ctx: Ctx, p: CloudPalette, kind: string): void {
  const puffs = [
    { x: 30, y: 23, rx: 23, ry: 8 },
    { x: 17, y: 21, rx: 10, ry: 8 },
    { x: 29, y: 16, rx: 12, ry: 9 },
    { x: 42, y: 19, rx: 11, ry: 8 },
  ];
  for (const puff of puffs) pixelEllipse(ctx, puff.x, puff.y, puff.rx + 2, puff.ry + 2, p.outline, 2);
  for (const puff of puffs) pixelEllipse(ctx, puff.x, puff.y, puff.rx, puff.ry, p.base, 2);
  pixelEllipse(ctx, 31, 27, 22, 5, p.shade, 2);
  pixelEllipse(ctx, 25, 14, 8, 4, p.highlight, 2);
  pixelEllipse(ctx, 42, 17, 5, 3, p.highlight, 2);
  pixelEllipse(ctx, 15, 19, 4, 3, p.highlight, 2);

  if (kind === 'rain') {
    // 雨滴
    R(ctx, 12, 32, 2, 4, '#6fd0ff');
    R(ctx, 26, 33, 2, 4, '#9fe0ff');
    R(ctx, 40, 32, 2, 4, '#6fd0ff');
    R(ctx, 50, 31, 2, 3, '#9fe0ff');
  } else if (kind === 'color') {
    const dots: [number, number, string][] = [
      [8, 12, '#ffe36e'],
      [50, 10, '#7fe8ff'],
      [54, 24, '#ff9ad6'],
      [12, 28, '#ff9ad6'],
      [35, 8, '#fff2a8'],
    ];
    for (const [x, y, c] of dots) {
      R(ctx, x, y, 2, 2, c);
      R(ctx, x - 2, y + 2, 2, 2, c);
    }
    R(ctx, 22, 30, 4, 2, '#ffe36e');
    R(ctx, 30, 30, 4, 2, '#7fe8ff');
    R(ctx, 38, 30, 4, 2, '#ff9ad6');
  } else if (kind === 'gold') {
    // 小皇冠
    R(ctx, 25, 6, 12, 3, '#b8791f');
    R(ctx, 26, 4, 2, 4, '#fff2a8');
    R(ctx, 30, 3, 2, 5, '#fff2a8');
    R(ctx, 34, 4, 2, 4, '#fff2a8');
    R(ctx, 26, 7, 10, 2, '#ffd45c');
    R(ctx, 10, 8, 2, 2, '#fff2a8');
    R(ctx, 48, 7, 2, 2, '#fff2a8');
    R(ctx, 52, 14, 2, 2, '#ffe08a');
    // 金色光点
    R(ctx, 20, 31, 2, 2, '#fff2a8');
    R(ctx, 38, 32, 2, 2, '#fff2a8');
  } else if (kind === 'black') {
    // 紫色眼睛与闪电
    R(ctx, 22, 18, 4, 3, '#ffd9f0');
    R(ctx, 36, 18, 4, 3, '#ffd9f0');
    R(ctx, 24, 19, 2, 2, '#2b1b44');
    R(ctx, 38, 19, 2, 2, '#2b1b44');
    R(ctx, 30, 29, 4, 2, '#ffe36e');
    R(ctx, 28, 31, 4, 2, '#ffe36e');
    R(ctx, 32, 33, 4, 2, '#ffe36e');
    R(ctx, 30, 35, 2, 2, '#ffe36e');
  }
}

function drawCore(ctx: Ctx): void {
  // 底部投影
  pixelEllipse(ctx, 50, 102, 46, 5, 'rgba(40,40,70,0.28)', 2);
  // 旗杆与小旗
  R(ctx, 49, 0, 2, 12, '#6b4a34');
  R(ctx, 51, 1, 9, 5, '#e2574c');
  R(ctx, 51, 1, 6, 2, '#ff7d6e');

  // 烟囱
  R(ctx, 69, 10, 12, 18, '#8e5d43');
  R(ctx, 67, 8, 16, 4, '#6b4332');
  R(ctx, 72, 14, 2, 8, '#b07a58');
  R(ctx, 76, 20, 2, 4, '#6b4332');

  // 阶梯式屋顶
  const roofRows: [number, number, number][] = [
    [36, 28, 8],
    [28, 44, 14],
    [20, 60, 22],
    [12, 76, 30],
    [6, 88, 38],
    [2, 96, 44],
  ];
  for (const [x, w, y] of roofRows) {
    R(ctx, x, y, w, 8, '#8a3f30');
    R(ctx, x + 2, y, w - 4, 5, '#ef7d52');
    R(ctx, x + 2, y, w - 4, 2, '#ffa170');
  }
  R(ctx, 2, 50, 96, 3, '#7a3b2e');

  // 墙体与木梁
  R(ctx, 10, 53, 80, 43, '#8a5a3a');
  R(ctx, 12, 55, 76, 39, '#ffe8c4');
  R(ctx, 12, 55, 4, 39, '#f2d3a4');
  R(ctx, 46, 55, 8, 39, '#e4bd88');
  // 横向木梁
  R(ctx, 12, 74, 76, 4, '#b98a5c');
  R(ctx, 12, 74, 76, 2, '#d7a877');
  // 石基
  R(ctx, 8, 93, 84, 10, '#7f7268');
  R(ctx, 10, 92, 80, 8, '#c4b5a2');
  R(ctx, 10, 96, 80, 2, '#a39482');
  for (let x = 16; x < 88; x += 12) R(ctx, x, 91, 2, 9, '#8e8172');

  // 门
  R(ctx, 39, 61, 22, 33, '#2d4372');
  R(ctx, 41, 63, 18, 30, '#4f8fe0');
  R(ctx, 41, 63, 18, 4, '#6fa8ee');
  R(ctx, 49, 65, 2, 26, '#3a6fb8');
  R(ctx, 54, 79, 3, 3, '#ffd166');
  R(ctx, 38, 92, 24, 3, '#c9b18f');

  // 窗户
  const win = (x: number, y: number) => {
    R(ctx, x - 2, y - 2, 16, 16, '#7a4f33');
    R(ctx, x, y, 12, 12, '#ffd66b');
    R(ctx, x, y, 12, 3, '#fff0b0');
    R(ctx, x + 5, y, 2, 12, '#a86a3a');
    R(ctx, x, y + 5, 12, 2, '#a86a3a');
  };
  win(19, 60);
  win(65, 60);

  // 门牌与爱心
  R(ctx, 42, 54, 16, 8, '#6b4a34');
  R(ctx, 43, 55, 14, 6, '#8a6246');
  R(ctx, 48, 56, 4, 2, '#ffd166');
  R(ctx, 47, 57, 2, 2, '#ffd166');
  R(ctx, 51, 57, 2, 2, '#ffd166');
  R(ctx, 46, 58, 8, 2, '#ffd166');
  R(ctx, 48, 60, 4, 2, '#ffd166');

  // 墙根花丛
  R(ctx, 14, 90, 6, 4, '#6fb247');
  R(ctx, 16, 88, 2, 2, '#ff9ad6');
  R(ctx, 82, 90, 6, 4, '#6fb247');
  R(ctx, 84, 88, 2, 2, '#fff2a8');
}

function drawWarehouse(ctx: Ctx): void {
  pixelEllipse(ctx, 34, 73, 31, 4, 'rgba(40,40,70,0.25)', 2);
  // 石头地基
  R(ctx, 3, 68, 62, 7, '#7f7268');
  R(ctx, 5, 67, 58, 5, '#c4b5a2');
  // 墙体
  R(ctx, 4, 34, 60, 36, '#5c3a26');
  R(ctx, 6, 36, 56, 32, '#b97a43');
  for (let y = 42; y < 68; y += 8) R(ctx, 6, y, 56, 2, '#9c6436');
  // 大门
  R(ctx, 21, 43, 26, 26, '#5c3a26');
  R(ctx, 23, 45, 22, 24, '#7c4d2e');
  R(ctx, 33, 45, 2, 24, '#5c3a26');
  R(ctx, 24, 49, 8, 2, '#a06a40');
  R(ctx, 36, 49, 8, 2, '#a06a40');
  R(ctx, 31, 56, 2, 3, '#ffd166');
  R(ctx, 35, 56, 2, 3, '#ffd166');
  // 窗
  R(ctx, 9, 43, 9, 9, '#5c3a26');
  R(ctx, 10, 44, 7, 7, '#ffd66b');
  R(ctx, 52, 43, 9, 9, '#5c3a26');
  R(ctx, 53, 44, 7, 7, '#ffd66b');
  // 屋顶（青蓝瓦）
  const rows: [number, number, number][] = [
    [22, 24, 14],
    [14, 40, 20],
    [6, 56, 26],
    [1, 66, 32],
  ];
  for (const [x, w, y] of rows) {
    R(ctx, x, y, w, 8, '#274c5a');
    R(ctx, x + 2, y, w - 4, 5, '#3f7a8c');
    R(ctx, x + 2, y, w - 4, 2, '#5aa1b5');
  }
  R(ctx, 1, 39, 66, 3, '#203e4a');
  // 烟囱
  R(ctx, 48, 8, 9, 14, '#9a563e');
  R(ctx, 46, 6, 13, 4, '#6b3a2c');
  R(ctx, 50, 10, 2, 4, '#c98063');
  // 货箱
  R(ctx, 1, 60, 11, 11, '#6b4332');
  R(ctx, 2, 61, 9, 9, '#e0b06a');
  R(ctx, 4, 63, 5, 5, '#c48f4f');
  R(ctx, 58, 62, 9, 9, '#6b4332');
  R(ctx, 59, 63, 7, 7, '#d7a660');
  R(ctx, 61, 65, 3, 3, '#b98545');
}

function drawKitchen(ctx: Ctx): void {
  pixelEllipse(ctx, 34, 73, 31, 4, 'rgba(40,40,70,0.25)', 2);
  R(ctx, 4, 68, 60, 7, '#7f7268');
  R(ctx, 6, 67, 56, 5, '#c9b8a2');
  // 墙体
  R(ctx, 5, 34, 58, 36, '#7a5a42');
  R(ctx, 7, 36, 54, 32, '#f2ddbc');
  R(ctx, 7, 52, 54, 3, '#d9b88c');
  // 烤炉口
  R(ctx, 14, 48, 20, 19, '#6b4a34');
  R(ctx, 16, 50, 16, 17, '#3a2a2a');
  R(ctx, 19, 58, 10, 6, '#ff8b4a');
  R(ctx, 21, 56, 6, 4, '#ffc94a');
  R(ctx, 22, 54, 4, 3, '#ff5d3a');
  // 灶台与大锅
  R(ctx, 38, 53, 24, 10, '#c98b4f');
  R(ctx, 36, 51, 28, 5, '#8a5a3a');
  R(ctx, 42, 45, 16, 8, '#3d3a4a');
  R(ctx, 44, 46, 12, 6, '#64607a');
  R(ctx, 47, 47, 6, 2, '#9a96b0');
  R(ctx, 41, 44, 18, 2, '#2d2a38');
  // 蒸汽
  R(ctx, 46, 39, 2, 4, 'rgba(255,255,255,0.75)');
  R(ctx, 50, 36, 2, 4, 'rgba(255,255,255,0.55)');
  R(ctx, 54, 38, 2, 4, 'rgba(255,255,255,0.65)');
  // 挂着的汤勺
  R(ctx, 12, 38, 2, 8, '#8a6246');
  R(ctx, 10, 46, 6, 4, '#c9c1b0');
  // 遮阳棚（红白条纹）
  R(ctx, 2, 28, 64, 6, '#8a3f30');
  for (let x = 4; x < 64; x += 8) {
    R(ctx, x, 28, 4, 5, '#e2574c');
    R(ctx, x + 4, 28, 4, 5, '#fff3dd');
  }
  // 烟囱
  R(ctx, 47, 8, 10, 20, '#9a563e');
  R(ctx, 45, 6, 14, 4, '#6b3a2c');
  R(ctx, 50, 11, 2, 6, '#c98063');
  R(ctx, 54, 16, 2, 4, '#c98063');
  // 小招牌：碗
  R(ctx, 24, 36, 12, 8, '#6b4a34');
  R(ctx, 26, 38, 8, 3, '#fff3dd');
  R(ctx, 28, 41, 4, 2, '#ffb15c');
  // 花草
  R(ctx, 60, 66, 4, 4, '#6fb247');
  R(ctx, 61, 64, 2, 2, '#fff2a8');
}

function drawDock(ctx: Ctx): void {
  pixelEllipse(ctx, 16, 45, 14, 2, 'rgba(40,40,70,0.25)', 2);
  // 木台
  R(ctx, 4, 40, 24, 5, '#6b4a34');
  R(ctx, 5, 39, 22, 4, '#c98e4f');
  R(ctx, 6, 41, 20, 2, '#a06a40');
  // 立柱
  R(ctx, 5, 16, 3, 25, '#7c5638');
  R(ctx, 24, 16, 3, 25, '#7c5638');
  // 小顶棚
  R(ctx, 2, 12, 28, 3, '#8a3f30');
  for (let x = 3; x < 28; x += 6) {
    R(ctx, x, 12, 3, 4, '#e2574c');
    R(ctx, x + 3, 12, 3, 4, '#fff3dd');
  }
  // 鱼竿斜架
  R(ctx, 7, 10, 2, 2, '#6b4a34');
  R(ctx, 9, 8, 2, 2, '#6b4a34');
  R(ctx, 11, 6, 2, 2, '#6b4a34');
  R(ctx, 13, 4, 2, 2, '#6b4a34');
  R(ctx, 15, 2, 2, 2, '#6b4a34');
  R(ctx, 17, 1, 4, 2, '#6b4a34');
  // 鱼线与浮标
  R(ctx, 21, 3, 1, 12, '#e8f4ff');
  R(ctx, 20, 15, 4, 4, '#e2574c');
  R(ctx, 21, 14, 2, 2, '#fff3dd');
  // 挂着的鱼
  R(ctx, 13, 20, 8, 4, '#ff9c5c');
  R(ctx, 21, 21, 3, 2, '#ff9c5c');
  R(ctx, 11, 20, 2, 4, '#e07a3f');
  R(ctx, 16, 21, 2, 2, '#2c2840');
  R(ctx, 15, 24, 4, 2, '#3d6fb8');
  // 水桶
  R(ctx, 20, 33, 7, 7, '#3d6fb8');
  R(ctx, 21, 32, 5, 2, '#7fb6e8');
  R(ctx, 21, 34, 5, 1, '#2d4c88');
}

function drawTower(ctx: Ctx): void {
  pixelEllipse(ctx, 16, 53, 13, 2, 'rgba(40,40,70,0.25)', 2);
  // 石基
  R(ctx, 4, 46, 24, 7, '#7f7268');
  R(ctx, 6, 45, 20, 5, '#c4b5a2');
  R(ctx, 10, 49, 2, 3, '#8e8172');
  R(ctx, 20, 49, 2, 3, '#8e8172');
  // 木架
  R(ctx, 8, 24, 3, 22, '#6b4a34');
  R(ctx, 21, 24, 3, 22, '#6b4a34');
  R(ctx, 11, 28, 10, 2, '#8a6246');
  R(ctx, 11, 38, 10, 2, '#8a6246');
  R(ctx, 8, 30, 2, 2, '#5c3a26');
  R(ctx, 22, 30, 2, 2, '#5c3a26');
  // 平台
  R(ctx, 4, 21, 24, 5, '#8a5a3a');
  R(ctx, 5, 20, 22, 4, '#c98e4f');
  // 栏杆
  R(ctx, 4, 15, 2, 7, '#7c5638');
  R(ctx, 10, 16, 2, 6, '#7c5638');
  R(ctx, 20, 16, 2, 6, '#7c5638');
  R(ctx, 26, 15, 2, 7, '#7c5638');
  R(ctx, 4, 16, 24, 2, '#a06a40');
  // 弩机
  R(ctx, 12, 11, 12, 4, '#6b4a34');
  R(ctx, 14, 9, 2, 8, '#8a6246');
  R(ctx, 26, 11, 5, 2, '#e8e0d0');
  R(ctx, 29, 9, 2, 6, '#e8e0d0');
  R(ctx, 23, 13, 2, 2, '#ffd166');
  // 旗
  R(ctx, 15, 1, 2, 9, '#6b4a34');
  R(ctx, 17, 1, 9, 6, '#e2574c');
  R(ctx, 17, 1, 6, 2, '#ff7d6e');
  R(ctx, 23, 4, 3, 3, '#b23a48');
}

function drawPlayer(ctx: Ctx, frame: number): void {
  // 靴子与腿（走路帧交替）
  const leftBoot = frame === 0 ? 32 : 31;
  const rightBoot = frame === 0 ? 32 : 33;
  R(ctx, 8, 28, 6, 4, '#3c5aa6');
  R(ctx, 18, 28, 6, 4, '#3c5aa6');
  R(ctx, 7, leftBoot, 8, 5, '#5b3b2c');
  R(ctx, 17, rightBoot, 8, 5, '#5b3b2c');
  R(ctx, 7, leftBoot, 8, 2, '#7c5638');
  R(ctx, 17, rightBoot, 8, 2, '#7c5638');
  R(ctx, 7, leftBoot + 5, 8, 1, '#3a261c');
  R(ctx, 17, rightBoot + 5, 8, 1, '#3a261c');

  // 身体：蓝色背带裤 + 白衫
  R(ctx, 8, 19, 16, 11, '#2c3c6b');
  R(ctx, 9, 20, 14, 9, '#4f7fd6');
  R(ctx, 12, 18, 8, 6, '#5c8fe0');
  R(ctx, 12, 18, 2, 9, '#3c5aa6');
  R(ctx, 18, 18, 2, 9, '#3c5aa6');
  R(ctx, 14, 22, 4, 3, '#ffd166');
  R(ctx, 14, 22, 4, 1, '#fff0b0');
  // 手臂
  R(ctx, 4, 21, 5, 7, '#2c3c6b');
  R(ctx, 5, 21, 4, 3, '#fff3dd');
  R(ctx, 4, 24, 4, 4, '#4f7fd6');
  R(ctx, 23, 21, 5, 7, '#2c3c6b');
  R(ctx, 23, 21, 4, 3, '#fff3dd');
  R(ctx, 24, 24, 4, 4, '#4f7fd6');
  R(ctx, 4, 28, 4, 3, '#ffd7b0');
  R(ctx, 24, 28, 4, 3, '#ffd7b0');
  // 红围巾
  R(ctx, 7, 16, 18, 4, '#b23a3a');
  R(ctx, 8, 16, 16, 3, '#e2574c');
  R(ctx, 22, 19, 4, 4, '#e2574c');
  R(ctx, 22, 22, 3, 2, '#b23a3a');

  // 头
  pixelEllipse(ctx, 16, 12, 12, 10, '#2c2840', 2);
  pixelEllipse(ctx, 16, 12, 10, 8, '#ffd7b0', 2);
  pixelEllipse(ctx, 16, 16, 8, 3, '#f0bd93', 2);
  // 眼睛与腮红
  R(ctx, 10, 11, 2, 4, '#2c2840');
  R(ctx, 20, 11, 2, 4, '#2c2840');
  R(ctx, 10, 11, 1, 1, '#ffffff');
  R(ctx, 20, 11, 1, 1, '#ffffff');
  R(ctx, 7, 15, 2, 2, '#ffb3a0');
  R(ctx, 23, 15, 2, 2, '#ffb3a0');
  R(ctx, 15, 16, 2, 2, '#c97a6a');

  // 草帽：宽帽檐 + 帽顶
  pixelEllipse(ctx, 16, 8, 16, 4, '#6b4c28', 2);
  pixelEllipse(ctx, 16, 8, 14, 3, '#e7c26f', 2);
  pixelEllipse(ctx, 16, 4, 9, 6, '#6b4c28', 2);
  pixelEllipse(ctx, 16, 4, 7, 5, '#f0cf7a', 2);
  R(ctx, 8, 6, 16, 2, '#c99a45');
  R(ctx, 10, 3, 6, 2, '#ffe7a3');
}

function drawLvBu(ctx: Ctx, frame: number): void {
  // 方天画戟（右侧）
  R(ctx, 32, 2, 2, 44, '#4a3426');
  R(ctx, 33, 2, 1, 44, '#8a6246');
  // 月牙刃
  R(ctx, 32, 1, 6, 2, '#dbe6f2');
  R(ctx, 36, 3, 3, 2, '#dbe6f2');
  R(ctx, 38, 5, 2, 4, '#dbe6f2');
  R(ctx, 36, 9, 3, 2, '#dbe6f2');
  R(ctx, 32, 11, 6, 2, '#dbe6f2');
  R(ctx, 33, 2, 3, 1, '#ffffff');
  R(ctx, 35, 12, 2, 5, '#e2574c');
  R(ctx, 34, 14, 2, 5, '#b23a48');

  // 披风
  R(ctx, 7, 21, 27, 15, '#5a1f2c');
  R(ctx, 8, 22, 25, 12, '#b23a48');
  R(ctx, 10, 34, 3, 6, '#8a2838');
  R(ctx, 27, 34, 3, 6, '#8a2838');

  // 腿与战靴
  const leftLeg = frame === 0 ? 40 : 39;
  const rightLeg = frame === 0 ? 40 : 41;
  R(ctx, 12, 36, 6, 5, '#2e2c3c');
  R(ctx, 23, 36, 6, 5, '#2e2c3c');
  R(ctx, 11, leftLeg, 8, 6, '#3d3344');
  R(ctx, 22, rightLeg, 8, 6, '#3d3344');
  R(ctx, 11, leftLeg, 8, 2, '#6e5c78');
  R(ctx, 22, rightLeg, 8, 2, '#6e5c78');
  R(ctx, 11, leftLeg + 6, 8, 1, '#1e1a28');
  R(ctx, 22, rightLeg + 6, 8, 1, '#1e1a28');

  // 战甲身体
  R(ctx, 10, 24, 22, 14, '#241f2e');
  R(ctx, 11, 25, 20, 12, '#8c2f3a');
  R(ctx, 11, 25, 20, 3, '#b23a48');
  R(ctx, 18, 24, 6, 14, '#2e2c3c');
  R(ctx, 10, 32, 22, 3, '#ffc94a');
  R(ctx, 19, 33, 4, 2, '#fff0b0');
  // 肩甲
  pixelEllipse(ctx, 8, 26, 6, 5, '#241f2e', 2);
  pixelEllipse(ctx, 8, 26, 4, 4, '#6e5c78', 2);
  pixelEllipse(ctx, 34, 26, 6, 5, '#241f2e', 2);
  pixelEllipse(ctx, 34, 26, 4, 4, '#6e5c78', 2);
  R(ctx, 6, 25, 4, 2, '#ffc94a');
  R(ctx, 33, 25, 4, 2, '#ffc94a');

  // 握戟的手
  R(ctx, 30, 28, 5, 5, '#241f2e');
  R(ctx, 31, 29, 4, 4, '#ffd7b0');
  R(ctx, 5, 29, 4, 5, '#241f2e');
  R(ctx, 5, 31, 4, 3, '#ffd7b0');

  // 头与头盔
  pixelEllipse(ctx, 21, 16, 11, 10, '#241f2e', 2);
  pixelEllipse(ctx, 21, 16, 9, 8, '#ffd7b0', 2);
  pixelEllipse(ctx, 21, 20, 7, 3, '#f0bd93', 2);
  // 怒眉与眼
  R(ctx, 14, 13, 5, 2, '#3a2424');
  R(ctx, 23, 13, 5, 2, '#3a2424');
  R(ctx, 15, 15, 2, 3, '#241f2e');
  R(ctx, 25, 15, 2, 3, '#241f2e');
  R(ctx, 15, 15, 1, 1, '#ff7d6e');
  R(ctx, 25, 15, 1, 1, '#ff7d6e');
  R(ctx, 19, 19, 4, 2, '#c97a6a');
  // 金冠
  R(ctx, 12, 9, 18, 4, '#241f2e');
  R(ctx, 13, 8, 16, 3, '#ffc94a');
  R(ctx, 20, 5, 2, 5, '#ffc94a');
  R(ctx, 14, 7, 2, 2, '#fff0b0');
  R(ctx, 26, 7, 2, 2, '#fff0b0');
  R(ctx, 20, 4, 2, 2, '#fff0b0');
  // 雉鸡翎
  const feathers: [number, number, string][] = [
    [13, 6, '#ff7a59'],
    [11, 4, '#ff9a5c'],
    [9, 3, '#ffc94a'],
    [7, 2, '#ff7a59'],
    [5, 1, '#ff9a5c'],
    [27, 6, '#ff7a59'],
    [29, 4, '#ff9a5c'],
    [31, 3, '#ffc94a'],
    [33, 2, '#ff7a59'],
    [35, 1, '#ff9a5c'],
  ];
  for (const [x, y, c] of feathers) R(ctx, x, y, 2, 2, c);
}

function drawPigman(ctx: Ctx, frame: number): void {
  // 腿
  const l = frame === 0 ? 25 : 24;
  const rr = frame === 0 ? 25 : 26;
  R(ctx, 8, 21, 4, 7, '#4a2c38');
  R(ctx, 17, 21, 4, 7, '#4a2c38');
  R(ctx, 7, l, 5, 4, '#5b3b2c');
  R(ctx, 16, rr, 5, 4, '#5b3b2c');
  // 木棒
  R(ctx, 23, 16 + (frame === 0 ? 0 : 2), 2, 11, '#6b4a34');
  R(ctx, 22, 13 + (frame === 0 ? 0 : 2), 6, 5, '#6b4a34');
  R(ctx, 23, 14 + (frame === 0 ? 0 : 2), 4, 3, '#a06a40');
  // 背心身体
  R(ctx, 6, 18, 16, 8, '#4a2c38');
  R(ctx, 7, 19, 14, 6, '#8a5a3a');
  R(ctx, 9, 19, 2, 6, '#b07a4f');
  // 手臂
  R(ctx, 3, 18, 4, 7, '#4a2c38');
  R(ctx, 4, 19, 3, 4, '#f7a6b5');
  R(ctx, 22, 18, 4, 6, '#4a2c38');
  R(ctx, 22, 19, 3, 4, '#f7a6b5');
  // 猪头
  pixelEllipse(ctx, 14, 11, 11, 9, '#4a2c38', 2);
  pixelEllipse(ctx, 14, 11, 9, 7, '#f7a6b5', 2);
  // 耳朵
  R(ctx, 4, 3, 5, 5, '#4a2c38');
  R(ctx, 5, 4, 3, 4, '#e98e9f');
  R(ctx, 19, 3, 5, 5, '#4a2c38');
  R(ctx, 20, 4, 3, 4, '#e98e9f');
  // 眼睛
  R(ctx, 8, 9, 3, 3, '#4a2c38');
  R(ctx, 17, 9, 3, 3, '#4a2c38');
  R(ctx, 9, 9, 1, 1, '#ffd166');
  R(ctx, 18, 9, 1, 1, '#ffd166');
  // 猪鼻
  R(ctx, 10, 12, 8, 6, '#c97a8e');
  R(ctx, 11, 13, 6, 4, '#ffc2cc');
  R(ctx, 12, 14, 2, 2, '#4a2c38');
  R(ctx, 15, 14, 2, 2, '#4a2c38');
  // 小獠牙
  R(ctx, 8, 15, 2, 3, '#fff6e0');
  R(ctx, 18, 15, 2, 3, '#fff6e0');
  // 头顶小毛
  R(ctx, 13, 1, 2, 3, '#4a2c38');
  R(ctx, 15, 2, 2, 2, '#4a2c38');
}

function drawMoon(ctx: Ctx): void {
  pixelEllipse(ctx, 14, 14, 13, 13, '#7f8fd0', 2);
  pixelEllipse(ctx, 14, 14, 11, 11, '#ffe9a8', 2);
  pixelEllipse(ctx, 9, 11, 3, 3, '#f0c97a', 2);
  pixelEllipse(ctx, 18, 18, 4, 3, '#f0c97a', 2);
  pixelEllipse(ctx, 19, 9, 2, 2, '#fff3c4', 2);
  pixelEllipse(ctx, 12, 21, 2, 2, '#fff3c4', 2);
}

export function createAllTextures(scene: Phaser.Scene): void {
  makeTexture(scene, 'bg-day', 640, 360, (ctx) =>
    drawBackground(ctx, {
      top: '#5cc2ee',
      mid: '#b3e7f7',
      bottom: '#ffe8b8',
      cloud: '#f8fcff',
      cloudShade: '#d8eefa',
      cloudLine: '#bfe1f3',
    }),
  );
  makeTexture(scene, 'bg-dusk', 640, 360, (ctx) =>
    drawBackground(ctx, {
      top: '#3d4f96',
      mid: '#b06a9f',
      bottom: '#ffb374',
      cloud: '#ffe6ec',
      cloudShade: '#f0bcd8',
      cloudLine: '#c98fbe',
    }),
  );
  makeTexture(scene, 'bg-night', 640, 360, (ctx) =>
    drawBackground(ctx, {
      top: '#0b1336',
      mid: '#223263',
      bottom: '#474b8a',
      cloud: '#7480c4',
      cloudShade: '#4c579c',
      cloudLine: '#3c4788',
      stars: true,
    }),
  );

  makeTexture(scene, 'grass-0', 32, 32, (ctx) => drawGrassTile(ctx, 0));
  makeTexture(scene, 'grass-1', 32, 32, (ctx) => drawGrassTile(ctx, 1));
  makeTexture(scene, 'grass-2', 32, 32, (ctx) => drawGrassTile(ctx, 2));
  makeTexture(scene, 'grass-3', 32, 32, (ctx) => drawGrassTile(ctx, 3));
  makeTexture(scene, 'island-under', 280, 64, drawIslandUnder);

  makeTexture(scene, 'cloud-white', 60, 38, (ctx) =>
    drawCloud(
      ctx,
      { outline: '#6fa9cf', base: '#f8fcff', shade: '#d6ecfa', highlight: '#ffffff' },
      'white',
    ),
  );
  makeTexture(scene, 'cloud-rain', 60, 38, (ctx) =>
    drawCloud(
      ctx,
      { outline: '#37699e', base: '#9bd6ff', shade: '#6fb4e8', highlight: '#d7f1ff' },
      'rain',
    ),
  );
  makeTexture(scene, 'cloud-color', 60, 38, (ctx) =>
    drawCloud(
      ctx,
      { outline: '#9b6fc9', base: '#ffe1f2', shade: '#f3bfe4', highlight: '#fff7d6' },
      'color',
    ),
  );
  makeTexture(scene, 'cloud-gold', 60, 38, (ctx) =>
    drawCloud(
      ctx,
      { outline: '#a56717', base: '#ffd45c', shade: '#eaa733', highlight: '#fff2b0' },
      'gold',
    ),
  );
  makeTexture(scene, 'cloud-black', 60, 38, (ctx) =>
    drawCloud(
      ctx,
      { outline: '#16152e', base: '#463f73', shade: '#2b274c', highlight: '#7664b5' },
      'black',
    ),
  );

  makeTexture(scene, 'core', 100, 108, drawCore);
  makeTexture(scene, 'bld-warehouse', 68, 78, drawWarehouse);
  makeTexture(scene, 'bld-kitchen', 68, 78, drawKitchen);
  makeTexture(scene, 'bld-dock', 32, 48, drawDock);
  makeTexture(scene, 'bld-tower', 32, 56, drawTower);

  makeTexture(scene, 'player-0', 32, 38, (ctx) => drawPlayer(ctx, 0));
  makeTexture(scene, 'player-1', 32, 38, (ctx) => drawPlayer(ctx, 1));
  makeTexture(scene, 'lvbu-0', 40, 48, (ctx) => drawLvBu(ctx, 0));
  makeTexture(scene, 'lvbu-1', 40, 48, (ctx) => drawLvBu(ctx, 1));
  makeTexture(scene, 'pig-0', 28, 28, (ctx) => drawPigman(ctx, 0));
  makeTexture(scene, 'pig-1', 28, 28, (ctx) => drawPigman(ctx, 1));
  makeTexture(scene, 'moon', 28, 28, drawMoon);

  makeTexture(scene, 'px', 4, 4, (ctx) => R(ctx, 0, 0, 4, 4, '#ffffff'));
  makeTexture(scene, 'glow', 64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,224,140,0.85)');
    g.addColorStop(0.45, 'rgba(255,200,100,0.35)');
    g.addColorStop(1, 'rgba(255,190,80,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  });
  makeTexture(scene, 'moon-glow', 64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, 'rgba(210,225,255,0.5)');
    g.addColorStop(1, 'rgba(180,200,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  });
}

/** 按当前衣装重绘岛主立绘纹理（player-fit-0 / player-fit-1）。换装后原地刷新，场景精灵立即生效。 */
export function createPlayerOutfitTexture(scene: Phaser.Scene, equipment: EquipLoadout): void {
  for (const frame of [0, 1]) {
    const key = `player-fit-${frame}`;
    const draw = (ctx: Ctx) => drawPlayerPixels(ctx, frame, equipment);
    const existing = scene.textures.exists(key) ? scene.textures.get(key) : null;
    if (existing && existing instanceof Phaser.Textures.CanvasTexture) {
      const ctx = existing.getContext();
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, 32, 38);
      draw(ctx);
      existing.refresh();
    } else {
      makeTexture(scene, key, 32, 38, draw);
    }
  }
}
