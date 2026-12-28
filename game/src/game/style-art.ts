import type { StyleTheme, TileTheme } from './style-theme';

type Ctx = CanvasRenderingContext2D;

function R(ctx: Ctx, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function E(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, color: string, step = 2): void {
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

function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hexToRgb(hex: string): [number, number, number] {
  const v = hex.replace('#', '');
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
}

// ---------------------------------------------------------------- 草格细节（带投影的伪 3D 像素小物）

function wrapBlob(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, color: string): void {
  for (const ox of [-64, 0, 64]) {
    for (const oy of [-64, 0, 64]) {
      E(ctx, cx + ox, cy + oy, rx, ry, color, 2);
    }
  }
}

function tuftT(ctx: Ctx, x: number, y: number, t: TileTheme, s = 1): void {
  R(ctx, x - 5 * s, y + 1, 13 * s, 3, t.shadow);
  R(ctx, x - 1, y - 9 * s, 3, 9 * s, t.grassDark);
  R(ctx, x + 4 * s, y - 7 * s, 3, 7 * s, t.grassDark);
  R(ctx, x - 5 * s, y - 6 * s, 3, 6 * s, t.grassDark);
  R(ctx, x + 1, y - 5 * s, 2, 4 * s, t.grassMid);
  R(ctx, x - 1, y - 10 * s, 2, 3, t.grassHi);
  R(ctx, x + 5 * s, y - 8 * s, 2, 3, t.grassHi);
  R(ctx, x - 5 * s, y - 7 * s, 2, 2, t.grassHi);
}

function flowerT(ctx: Ctx, x: number, y: number, petal: string, t: TileTheme): void {
  R(ctx, x - 6, y + 3, 13, 3, t.shadow);
  R(ctx, x - 1, y, 3, 6, t.grassDark);
  R(ctx, x + 2, y + 2, 2, 3, t.grassMid);
  R(ctx, x - 5, y - 5, 5, 5, petal);
  R(ctx, x + 1, y - 5, 5, 5, petal);
  R(ctx, x - 2, y - 8, 5, 5, petal);
  R(ctx, x - 2, y - 2, 5, 5, petal);
  R(ctx, x - 4, y - 4, 2, 2, '#ffffffd0');
  R(ctx, x - 2, y - 4, 5, 5, t.flowerCore);
  R(ctx, x - 1, y - 3, 2, 2, '#fff2b0');
}

function cloverT(ctx: Ctx, x: number, y: number, t: TileTheme): void {
  R(ctx, x - 7, y + 2, 14, 3, t.shadow);
  R(ctx, x - 6, y - 3, 5, 5, t.grassDark);
  R(ctx, x + 2, y - 3, 5, 5, t.grassDark);
  R(ctx, x - 2, y - 8, 5, 5, t.grassMid);
  R(ctx, x - 2, y + 1, 5, 4, t.grassDark);
  R(ctx, x - 5, y - 2, 2, 2, t.grassHi);
  R(ctx, x - 1, y - 7, 3, 3, t.grassHi);
  R(ctx, x + 3, y - 2, 2, 2, t.grassHi);
}

function pebbleT(ctx: Ctx, x: number, y: number, r: number, t: TileTheme): void {
  E(ctx, x + 2, y + r * 0.55, r + 2, r * 0.7, t.shadow, 2);
  E(ctx, x, y, r, r - 2, t.pebbleLo, 2);
  E(ctx, x - 1, y - 2, r - 2, r - 4, t.pebble, 2);
  E(ctx, x - 2, y - 4, Math.max(2, r - 5), Math.max(2, r - 6), t.pebbleHi, 2);
  R(ctx, x - 2, y - r + 1, 3, 2, '#ffffff');
}

function mushroomT(ctx: Ctx, x: number, y: number, t: TileTheme): void {
  R(ctx, x - 5, y + 3, 11, 3, t.shadow);
  R(ctx, x - 2, y, 5, 6, '#f2e2c4');
  R(ctx, x - 2, y, 2, 6, '#fff6e2');
  E(ctx, x, y - 2, 8, 6, '#c94a4a', 2);
  E(ctx, x - 2, y - 4, 5, 3, '#e86a5c', 2);
  R(ctx, x - 4, y - 3, 2, 2, '#fff2e0');
  R(ctx, x + 2, y - 2, 3, 3, '#fff2e0');
  R(ctx, x - 1, y - 6, 2, 2, '#fff2e0');
}

function bushT(ctx: Ctx, x: number, y: number, t: TileTheme): void {
  E(ctx, x + 2, y + 8, 17, 6, t.shadow, 2);
  E(ctx, x, y + 2, 15, 10, t.grassDark, 2);
  E(ctx, x - 1, y - 1, 13, 8, t.grassMid, 2);
  E(ctx, x - 4, y - 5, 7, 4, t.grassHi, 2);
  R(ctx, x + 6, y - 4, 4, 3, t.grassHi);
  R(ctx, x - 8, y + 3, 4, 4, t.grassDark);
}

function dirtT(ctx: Ctx, x: number, y: number, t: TileTheme): void {
  E(ctx, x, y, 13, 8, t.dirtLo, 2);
  E(ctx, x, y - 1, 11, 6, t.dirt, 2);
  E(ctx, x - 3, y - 3, 6, 3, t.dirtHi, 2);
  R(ctx, x + 4, y, 2, 2, t.dirtLo);
  R(ctx, x - 6, y + 2, 2, 2, t.dirtLo);
  R(ctx, x + 1, y + 3, 2, 2, t.dirtHi);
}

// ---------------------------------------------------------------- 主题草格 64×64

function tileBevel(ctx: Ctx, th: StyleTheme): void {
  const t = th.tile;
  if (th.id === 's3') {
    // 复古墨线：深色接缝 + 高对比倒角
    R(ctx, 0, 0, 64, 2, t.seam ?? 'rgba(20,26,48,0.85)');
    R(ctx, 0, 62, 64, 2, t.seam ?? 'rgba(20,26,48,0.85)');
    R(ctx, 0, 0, 2, 64, t.seam ?? 'rgba(20,26,48,0.85)');
    R(ctx, 62, 0, 2, 64, t.seam ?? 'rgba(20,26,48,0.85)');
    R(ctx, 2, 2, 60, 3, t.bevelLight);
    R(ctx, 2, 2, 3, 60, t.bevelLight);
    R(ctx, 2, 5, 60, 2, t.bevelMid);
    R(ctx, 5, 2, 2, 60, t.bevelMid);
    R(ctx, 2, 59, 60, 3, t.bevelDark);
    R(ctx, 59, 2, 3, 60, t.bevelDark);
    R(ctx, 5, 57, 57, 2, t.bevelDeep);
    R(ctx, 57, 5, 2, 57, t.bevelDeep);
    return;
  }
  if (th.id === 's2') {
    // 柔光：几乎无接缝的圆润草地，仅保留 1px 手感边
    R(ctx, 3, 3, 58, 1, t.bevelLight);
    R(ctx, 3, 3, 1, 58, t.bevelLight);
    R(ctx, 3, 60, 58, 1, t.bevelDeep);
    R(ctx, 60, 3, 1, 58, t.bevelDeep);
    return;
  }
  // s1：立体方块（亮面/暗面/厚度）
  R(ctx, 0, 0, 64, 4, t.bevelLight);
  R(ctx, 0, 0, 4, 64, t.bevelLight);
  R(ctx, 4, 4, 56, 2, t.bevelMid);
  R(ctx, 4, 4, 2, 56, t.bevelMid);
  R(ctx, 0, 60, 64, 4, t.bevelDark);
  R(ctx, 60, 0, 4, 64, t.bevelDark);
  R(ctx, 4, 58, 56, 2, t.bevelDeep);
  R(ctx, 58, 4, 2, 56, t.bevelDeep);
  // 右上 / 左下角的折角小高光，强化“块”的厚度
  R(ctx, 60, 0, 4, 4, t.bevelDark);
  R(ctx, 0, 60, 4, 4, t.bevelDark);
  R(ctx, 0, 0, 2, 2, '#ffffffa8');
  R(ctx, 2, 2, 2, 2, t.bevelMid);
}

export function drawThemedGrassTile(ctx: Ctx, variant: number, th: StyleTheme): void {
  const t = th.tile;
  R(ctx, 0, 0, 64, 64, t.base);
  // 大块明暗（环绕平铺）
  wrapBlob(ctx, 14 + variant * 6, 16, 22, 14, t.patchHi);
  wrapBlob(ctx, 48 - variant * 4, 44, 24, 16, t.patchB);
  wrapBlob(ctx, 40 + variant * 3, 12, 12, 8, t.patchA);
  wrapBlob(ctx, 8 + variant * 2, 52, 14, 10, t.patchA);
  wrapBlob(ctx, 55, 20, 10, 8, t.patchB);

  // 草叶噪点（细密像素颗粒）
  const rand = lcg(500 + variant * 17);
  for (let i = 0; i < 52; i += 1) {
    const x = 4 + Math.floor(rand() * 14) * 4;
    const y = 4 + Math.floor(rand() * 14) * 4;
    R(ctx, x, y, 2, 2, rand() < 0.5 ? t.speckA : t.speckB);
  }

  // 斜向光斑（大颗粒抖动）
  for (let i = 0; i < 18; i += 1) {
    const x = 6 + Math.floor(rand() * 13) * 4;
    const y = 6 + Math.floor(rand() * 13) * 4;
    if (x + y < 56) R(ctx, x, y, 2, 2, t.speckA);
  }

  if (variant === 0) {
    tuftT(ctx, 12, 24, t, 1);
    tuftT(ctx, 44, 20, t, 1);
    tuftT(ctx, 26, 52, t, 1);
    cloverT(ctx, 50, 46, t);
    pebbleT(ctx, 16, 46, 5, t);
    flowerT(ctx, 40, 36, t.flowerA, t);
    dirtT(ctx, 34, 58, t);
    if (th.id === 's2') {
      flowerT(ctx, 20, 10, t.flowerB, t);
      flowerT(ctx, 54, 30, t.flowerC, t);
      tuftT(ctx, 56, 56, t, 1);
    }
  } else if (variant === 1) {
    tuftT(ctx, 10, 50, t, 1);
    tuftT(ctx, 36, 30, t, 1);
    tuftT(ctx, 54, 56, t, 1);
    flowerT(ctx, 20, 20, t.flowerB, t);
    pebbleT(ctx, 46, 16, 6, t);
    cloverT(ctx, 16, 58, t);
    mushroomT(ctx, 34, 46, t);
    if (th.id === 's2') {
      flowerT(ctx, 48, 38, t.flowerA, t);
      flowerT(ctx, 24, 40, t.flowerC, t);
      tuftT(ctx, 10, 30, t, 1);
    }
  } else if (variant === 2) {
    tuftT(ctx, 20, 40, t, 1);
    tuftT(ctx, 50, 28, t, 1);
    tuftT(ctx, 48, 56, t, 1);
    flowerT(ctx, 40, 50, t.flowerC, t);
    flowerT(ctx, 12, 16, t.flowerB, t);
    pebbleT(ctx, 56, 44, 5, t);
    cloverT(ctx, 26, 24, t);
    if (th.id === 's2') {
      flowerT(ctx, 34, 10, t.flowerA, t);
      flowerT(ctx, 56, 14, t.flowerB, t);
      tuftT(ctx, 8, 48, t, 1);
    }
  } else {
    bushT(ctx, 42, 40, t);
    flowerT(ctx, 46, 38, t.flowerA, t);
    tuftT(ctx, 12, 18, t, 1);
    tuftT(ctx, 22, 56, t, 1);
    pebbleT(ctx, 14, 44, 5, t);
    cloverT(ctx, 54, 14, t);
    dirtT(ctx, 30, 30, t);
    if (th.id === 's2') {
      flowerT(ctx, 20, 22, t.flowerB, t);
      flowerT(ctx, 52, 56, t.flowerC, t);
      tuftT(ctx, 36, 16, t, 1);
    }
  }

  tileBevel(ctx, th);
}

// ---------------------------------------------------------------- 背景主题叠加（画在既有背景之上）

export function drawBgOverlay(ctx: Ctx, th: StyleTheme): void {
  const W = 1280;
  const H = 720;
  if (th.id === 's2') {
    // 暖阳光晕 + 地平线暖雾
    const g1 = ctx.createRadialGradient(1020, 126, 20, 1020, 126, 380);
    g1.addColorStop(0, 'rgba(255,244,198,0.42)');
    g1.addColorStop(0.45, 'rgba(255,230,170,0.18)');
    g1.addColorStop(1, 'rgba(255,220,150,0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, W, H);
    const g2 = ctx.createLinearGradient(0, 360, 0, 560);
    g2.addColorStop(0, 'rgba(255,232,180,0)');
    g2.addColorStop(1, 'rgba(255,228,170,0.28)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 360, W, 200);
    return;
  }
  if (th.id === 's1') {
    // 清爽天光斜束
    ctx.save();
    ctx.globalAlpha = 0.08;
    ctx.fillStyle = '#fff8dc';
    ctx.beginPath();
    ctx.moveTo(1010, 110);
    ctx.lineTo(1080, 150);
    ctx.lineTo(520, 720);
    ctx.lineTo(330, 720);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(1060, 160);
    ctx.lineTo(1110, 190);
    ctx.lineTo(760, 720);
    ctx.lineTo(640, 720);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    return;
  }
  // s3：暮金神光 + 上下暗角
  ctx.save();
  ctx.globalAlpha = 0.11;
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath();
  ctx.moveTo(1000, 118);
  ctx.lineTo(1070, 150);
  ctx.lineTo(420, 720);
  ctx.lineTo(200, 720);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(1050, 170);
  ctx.lineTo(1100, 196);
  ctx.lineTo(700, 720);
  ctx.lineTo(560, 720);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(950, 140);
  ctx.lineTo(1010, 170);
  ctx.lineTo(60, 720);
  ctx.lineTo(-40, 720);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  const topV = ctx.createLinearGradient(0, 0, 0, 240);
  topV.addColorStop(0, 'rgba(10,16,40,0.34)');
  topV.addColorStop(1, 'rgba(10,16,40,0)');
  ctx.fillStyle = topV;
  ctx.fillRect(0, 0, W, 240);
  const botV = ctx.createLinearGradient(0, 400, 0, H);
  botV.addColorStop(0, 'rgba(255,170,90,0)');
  botV.addColorStop(1, 'rgba(255,160,80,0.20)');
  ctx.fillStyle = botV;
  ctx.fillRect(0, 400, W, H - 400);
}

// ---------------------------------------------------------------- 像素后处理（体积光 / 调色 / 墨线描边）

function applyVolume(d: Uint8ClampedArray, src: Uint8ClampedArray, w: number, h: number, th: StyleTheme): void {
  if (th.rimLight <= 0 && th.innerShade <= 0) return;
  const alphaAt = (x: number, y: number): number => {
    if (x < 0 || y < 0 || x >= w || y >= h) return 0;
    return src[(y * w + x) * 4 + 3];
  };
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      if (src[i + 3] < 160) continue;
      const up = alphaAt(x, y - 2) < 80 || alphaAt(x - 2, y) < 80;
      const down = alphaAt(x, y + 2) < 80 || alphaAt(x + 2, y) < 80;
      if (up) {
        d[i] = d[i] + (255 - d[i]) * th.rimLight;
        d[i + 1] = d[i + 1] + (244 - d[i + 1]) * th.rimLight;
        d[i + 2] = d[i + 2] + (206 - d[i + 2]) * th.rimLight;
      }
      if (down) {
        const s = th.innerShade;
        d[i] = d[i] * (1 - s) + 18 * s;
        d[i + 1] = d[i + 1] * (1 - s) + 22 * s;
        d[i + 2] = d[i + 2] * (1 - s) + 48 * s;
      }
    }
  }
}

function applyGrade(d: Uint8ClampedArray, w: number, h: number, th: StyleTheme): void {
  const g = th.grade;
  if (!g) return;
  for (let i = 0; i < w * h * 4; i += 4) {
    if (d[i + 3] === 0) continue;
    const c = g.contrast;
    let r = ((d[i] * g.r - 128) * c + 128) + g.addR;
    let gg = ((d[i + 1] * g.g - 128) * c + 128) + g.addG;
    let b = ((d[i + 2] * g.b - 128) * c + 128) + g.addB;
    r = r < 0 ? 0 : r > 255 ? 255 : r;
    gg = gg < 0 ? 0 : gg > 255 ? 255 : gg;
    b = b < 0 ? 0 : b > 255 ? 255 : b;
    d[i] = r;
    d[i + 1] = gg;
    d[i + 2] = b;
  }
}

function applyOutline(d: Uint8ClampedArray, w: number, h: number, color: string, px: number): void {
  const [or, og, ob] = hexToRgb(color);
  for (let pass = 0; pass < px; pass += 1) {
    const alpha = new Uint8ClampedArray(w * h);
    for (let p = 0; p < w * h; p += 1) alpha[p] = d[p * 4 + 3] >= 120 ? 1 : 0;
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const p = y * w + x;
        if (alpha[p]) continue;
        const near =
          (x > 0 && alpha[p - 1]) ||
          (x < w - 1 && alpha[p + 1]) ||
          (y > 0 && alpha[p - w]) ||
          (y < h - 1 && alpha[p + w]);
        if (near) {
          const i = p * 4;
          d[i] = or;
          d[i + 1] = og;
          d[i + 2] = ob;
          d[i + 3] = 255;
        }
      }
    }
  }
}

/** 对已绘制完成的精灵/建筑/角色画布应用当前主题的体积光、调色与描边。 */
export function applyStylePass(ctx: Ctx, w: number, h: number, th: StyleTheme): void {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const src = new Uint8ClampedArray(d);
  applyVolume(d, src, w, h, th);
  applyGrade(d, w, h, th);
  if (th.outline) applyOutline(d, w, h, th.outline.color, th.outline.px);
  ctx.putImageData(img, 0, 0);
}
