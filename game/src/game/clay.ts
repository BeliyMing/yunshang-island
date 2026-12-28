import Phaser from 'phaser';
import { getRequestedStyle } from './style-theme';

type Ctx = CanvasRenderingContext2D;

// 默认画风为「糖果花园 · 黏土手办」；?style=s1|s2|s3 仍保留为旧的像素候选预览。
export function useClayTheme(): boolean {
  return getRequestedStyle() === null;
}

const RAW_KEYS = [
  'sky',
  'ground',
  'cliff',
  'core',
  'kitchen',
  'warehouse',
  'dock',
  'tower',
  'player',
  'lvbu',
  'cloud',
  'pig',
] as const;

export function preloadClay(scene: Phaser.Scene): void {
  for (const k of RAW_KEYS) {
    if (!scene.textures.exists(`raw-${k}`)) scene.load.image(`raw-${k}`, `clay/${k}.webp`);
  }
}

function rawImage(scene: Phaser.Scene, name: string): HTMLImageElement {
  const tex = scene.textures.get(`raw-${name}`);
  return tex.getSourceImage() as HTMLImageElement;
}

function makeCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: Ctx } {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true }) as Ctx;
  return { canvas, ctx };
}

function copyCanvas(src: HTMLCanvasElement): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(src.width, src.height);
  ctx.drawImage(src, 0, 0);
  return canvas;
}

function putCanvas(scene: Phaser.Scene, key: string, canvas: HTMLCanvasElement): void {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  scene.textures.addCanvas(key, canvas);
}

// 洋红/热粉/浅粉背景判定（粉花等主体内部像素由洪泛填充保护，不会被抠掉）
function isKeyBg(r: number, g: number, b: number): boolean {
  const magenta = r > 150 && b > 150 && r - g > 62 && b - g > 62 && g < 190;
  const hotPink = r > 160 && g < 130 && r - g > 80 && b - g > 45;
  const palePink = r > 224 && b > 232 && g > 175 && r - g > 10 && b - g > 10;
  return magenta || hotPink || palePink;
}

interface Cut {
  canvas: HTMLCanvasElement;
  bx: number;
  by: number;
  bw: number;
  bh: number;
}

function cutSprite(img: HTMLImageElement): Cut {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.drawImage(img, 0, 0);
  const im = ctx.getImageData(0, 0, w, h);
  const d = im.data;
  const n = w * h;
  const bg = new Uint8Array(n);
  const queue = new Int32Array(n);
  let qh = 0;
  let qt = 0;
  const consider = (p: number): void => {
    if (bg[p]) return;
    const i = p * 4;
    if (!isKeyBg(d[i], d[i + 1], d[i + 2])) return;
    bg[p] = 1;
    queue[qt] = p;
    qt += 1;
  };
  for (let x = 0; x < w; x += 1) {
    consider(x);
    consider((h - 1) * w + x);
  }
  for (let y = 0; y < h; y += 1) {
    consider(y * w);
    consider(y * w + w - 1);
  }
  while (qh < qt) {
    const p = queue[qh];
    qh += 1;
    const x = p % w;
    const y = (p / w) | 0;
    if (x > 0) consider(p - 1);
    if (x < w - 1) consider(p + 1);
    if (y > 0) consider(p - w);
    if (y < h - 1) consider(p + w);
  }
  for (let p = 0; p < n; p += 1) {
    if (bg[p]) d[p * 4 + 3] = 0;
  }
  const nearBg = (p: number): boolean => {
    const x = p % w;
    const y = (p / w) | 0;
    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        const xx = x + dx;
        const yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        if (bg[yy * w + xx]) return true;
      }
    }
    return false;
  };
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let p = 0; p < n; p += 1) {
    if (bg[p]) continue;
    const i = p * 4;
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const m = Math.min(r, b) - g;
    if (m > 14 && nearBg(p)) {
      // 去洋红溢色
      const k = Math.min(m * 0.85, 110);
      d[i] = Math.max(0, r - k * 0.3);
      d[i + 1] = Math.min(255, g + k * 0.9);
      d[i + 2] = Math.max(0, b - k * 0.3);
    }
    const x = p % w;
    const y = (p / w) | 0;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  ctx.putImageData(im, 0, 0);
  return { canvas, bx: minX, by: minY, bw: maxX - minX + 1, bh: maxY - minY + 1 };
}

function fitSprite(c: Cut, tw: number, th: number, mode: 'bottom' | 'center'): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(tw, th);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const padX = mode === 'bottom' ? 0.05 : 0.04;
  const padTop = mode === 'bottom' ? 0.06 : 0.04;
  const padBottom = mode === 'bottom' ? 0.01 : 0.04;
  const availW = tw * (1 - padX * 2);
  const availH = th * (1 - padTop - padBottom);
  const s = Math.min(availW / c.bw, availH / c.bh);
  const dw = c.bw * s;
  const dh = c.bh * s;
  const dx = (tw - dw) / 2;
  const dy = mode === 'bottom' ? th * (1 - padBottom) - dh : (th - dh) / 2;
  ctx.drawImage(c.canvas, c.bx, c.by, c.bw, c.bh, dx, dy, dw, dh);
  return canvas;
}

function fitCliff(c: Cut): HTMLCanvasElement {
  const tw = 560;
  const th = 200;
  const { canvas, ctx } = makeCanvas(tw, th);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const s = tw / c.bw;
  const dh = c.bh * s;
  ctx.drawImage(c.canvas, c.bx, c.by, c.bw, c.bh, 0, 0, tw, dh);
  const im = ctx.getImageData(0, 0, tw, th);
  const d = im.data;
  const fadeStart = 126;
  for (let y = fadeStart; y < th; y += 1) {
    const k = Math.max(0, Math.min(1, 1 - (y - fadeStart) / (th - fadeStart)));
    for (let x = 0; x < tw; x += 1) {
      d[(y * tw + x) * 4 + 3] *= k;
    }
  }
  ctx.putImageData(im, 0, 0);
  return canvas;
}

function gradeBg(day: HTMLCanvasElement, mode: 'dusk' | 'night'): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(1280, 720);
  ctx.drawImage(day, 0, 0);
  if (mode === 'dusk') {
    ctx.globalCompositeOperation = 'multiply';
    const g = ctx.createLinearGradient(0, 0, 0, 720);
    g.addColorStop(0, '#d39ac4');
    g.addColorStop(0.5, '#ffbc8e');
    g.addColorStop(1, '#ffe0b0');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1280, 720);
    ctx.globalCompositeOperation = 'screen';
    const rg = ctx.createRadialGradient(1020, 110, 20, 1020, 110, 480);
    rg.addColorStop(0, 'rgba(255,206,140,0.42)');
    rg.addColorStop(1, 'rgba(255,190,120,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, 1280, 720);
  } else {
    ctx.globalCompositeOperation = 'multiply';
    const g = ctx.createLinearGradient(0, 0, 0, 720);
    g.addColorStop(0, '#3d4f9c');
    g.addColorStop(0.55, '#4a5cae');
    g.addColorStop(1, '#7e86cc');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1280, 720);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(16,22,62,0.30)';
    ctx.fillRect(0, 0, 1280, 720);
  }
  ctx.globalCompositeOperation = 'source-over';
  return canvas;
}

function buildBackgrounds(scene: Phaser.Scene): void {
  const img = rawImage(scene, 'sky');
  const { canvas: day, ctx } = makeCanvas(1280, 720);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const s = Math.max(1280 / iw, 720 / ih);
  const dw = iw * s;
  const dh = ih * s;
  ctx.drawImage(img, (1280 - dw) / 2, (720 - dh) / 2, dw, dh);
  putCanvas(scene, 'bg-day', day);
  putCanvas(scene, 'bg-dusk', gradeBg(day, 'dusk'));
  putCanvas(scene, 'bg-night', gradeBg(day, 'night'));
}

function buildClouds(scene: Phaser.Scene, base: HTMLCanvasElement): void {
  putCanvas(scene, 'cloud-white', copyCanvas(base));
  const w = base.width;
  const h = base.height;
  type Recolor = (r: number, g: number, b: number, x: number) => [number, number, number];
  const variants: Record<string, Recolor> = {
    rain: (r, g, b) => {
      const l = r * 0.3 + g * 0.59 + b * 0.11;
      return [Math.min(255, l * 0.52 + 26), Math.min(255, l * 0.66 + 36), Math.min(255, l * 0.95 + 52)];
    },
    color: (r, g, b, x) => {
      const l = r * 0.3 + g * 0.59 + b * 0.11;
      const t = x / w;
      return [
        Math.min(255, l * 0.98 + 16 + t * 16),
        Math.min(255, l * (0.70 + 0.1 * t) + 24),
        Math.min(255, l * 0.98 + 34),
      ];
    },
    gold: (r, g, b) => {
      const l = r * 0.3 + g * 0.59 + b * 0.11;
      return [Math.min(255, l * 1.12 + 20), Math.min(255, l * 0.86 + 18), Math.min(255, l * 0.4 + 8)];
    },
    black: (r, g, b) => {
      const l = r * 0.3 + g * 0.59 + b * 0.11;
      return [Math.min(255, l * 0.3 + 20), Math.min(255, l * 0.29 + 18), Math.min(255, l * 0.46 + 42)];
    },
  };
  for (const [name, fn] of Object.entries(variants)) {
    const { canvas, ctx } = makeCanvas(w, h);
    ctx.drawImage(base, 0, 0);
    const im = ctx.getImageData(0, 0, w, h);
    const d = im.data;
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const i = (y * w + x) * 4;
        if (d[i + 3] === 0) continue;
        const [nr, ng, nb] = fn(d[i], d[i + 1], d[i + 2], x);
        d[i] = nr;
        d[i + 1] = ng;
        d[i + 2] = nb;
      }
    }
    ctx.putImageData(im, 0, 0);
    putCanvas(scene, `cloud-${name}`, canvas);
  }
}

let clayPlayerSrc: HTMLCanvasElement | null = null;

export function buildClayTextures(scene: Phaser.Scene): void {
  buildBackgrounds(scene);

  const groundImg = rawImage(scene, 'ground');
  const { canvas: ground, ctx: gctx } = makeCanvas(512, 512);
  gctx.imageSmoothingEnabled = true;
  gctx.imageSmoothingQuality = 'high';
  gctx.drawImage(groundImg, 0, 0, 512, 512);
  putCanvas(scene, 'ground', ground);

  putCanvas(scene, 'island-under', fitCliff(cutSprite(rawImage(scene, 'cliff'))));

  const defs: [string, string, number, number, 'bottom' | 'center'][] = [
    ['core', 'core', 200, 216, 'bottom'],
    ['bld-kitchen', 'kitchen', 136, 156, 'bottom'],
    ['bld-warehouse', 'warehouse', 136, 156, 'bottom'],
    ['bld-dock', 'dock', 64, 96, 'bottom'],
    ['bld-tower', 'tower', 64, 112, 'bottom'],
    ['lvbu-0', 'lvbu', 80, 96, 'bottom'],
    ['lvbu-1', 'lvbu', 80, 96, 'bottom'],
    ['pig-0', 'pig', 56, 56, 'bottom'],
    ['pig-1', 'pig', 56, 56, 'bottom'],
  ];
  for (const [key, raw, w, h, mode] of defs) {
    putCanvas(scene, key, fitSprite(cutSprite(rawImage(scene, raw)), w, h, mode));
  }

  buildClouds(scene, fitSprite(cutSprite(rawImage(scene, 'cloud')), 120, 76, 'center'));

  clayPlayerSrc = fitSprite(cutSprite(rawImage(scene, 'player')), 64, 76, 'bottom');
  putCanvas(scene, 'player-fit-0', copyCanvas(clayPlayerSrc));
  putCanvas(scene, 'player-fit-1', copyCanvas(clayPlayerSrc));
}

/** 换装后世界内角色仍保持黏土小人贴图（装备栏 UI 仍按现有纸娃娃渲染）。 */
export function drawClayPlayerTexture(scene: Phaser.Scene): void {
  if (!clayPlayerSrc) return;
  for (const key of ['player-fit-0', 'player-fit-1']) {
    const existing = scene.textures.exists(key) ? scene.textures.get(key) : null;
    if (existing && existing instanceof Phaser.Textures.CanvasTexture) {
      const ctx = existing.getContext();
      ctx.imageSmoothingEnabled = true;
      ctx.clearRect(0, 0, existing.width, existing.height);
      ctx.drawImage(clayPlayerSrc, 0, 0);
      existing.refresh();
    }
  }
}
