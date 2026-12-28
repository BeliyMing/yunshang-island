import { EQUIPMENT, DEFAULT_EQUIPMENT } from './data';
import type { EquipId, EquipLoadout, EquipPalette, EquipSlot } from './types';

type Ctx = CanvasRenderingContext2D;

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

const BASE_TOP: EquipPalette = {
  base: '#f4efe2',
  shade: '#c9bfa8',
  light: '#ffffff',
  accent: '#c9bfa8',
  sleeve: '#ffd7b0',
};

const BASE_BOTTOM: EquipPalette = {
  base: '#d8c7ad',
  shade: '#b29d80',
  light: '#efe2cc',
  accent: '#ffd166',
  sleeve: '',
};

/**
 * 以 32×38 画布坐标绘制岛主像素立绘（0 帧站立 / 1 帧行走）。
 * 上装、下装、帽饰、饰品四层分别读取当前装备的配色与部件细节。
 */
export function drawPlayerPixels(ctx: Ctx, frame: number, equipment: EquipLoadout): void {
  const loadout: EquipLoadout = { ...DEFAULT_EQUIPMENT, ...equipment };
  const topId = loadout.top;
  const bottomId = loadout.bottom;
  const top = topId ? EQUIPMENT[topId].palette : BASE_TOP;
  const bottom = bottomId ? EQUIPMENT[bottomId].palette : BASE_BOTTOM;

  // ---------- 靴子与腿 ----------
  const leftBoot = frame === 0 ? 32 : 31;
  const rightBoot = frame === 0 ? 32 : 33;
  // 下装（短裤/长裤）腿部露出部分
  R(ctx, 8, 28, 6, 4, bottom.base);
  R(ctx, 18, 28, 6, 4, bottom.base);
  R(ctx, 9, 28, 4, 2, bottom.light);
  R(ctx, 19, 28, 4, 2, bottom.light);
  if (bottomId === 'eq_pants') {
    R(ctx, 10, 30, 2, 1, bottom.accent);
    R(ctx, 20, 30, 2, 1, bottom.accent);
    R(ctx, 14, 28, 2, 4, bottom.shade);
    R(ctx, 18, 28, 1, 4, bottom.shade);
  }
  // 靴子
  R(ctx, 7, leftBoot, 8, 5, '#5b3b2c');
  R(ctx, 17, rightBoot, 8, 5, '#5b3b2c');
  R(ctx, 7, leftBoot, 8, 2, '#7c5638');
  R(ctx, 17, rightBoot, 8, 2, '#7c5638');
  R(ctx, 7, leftBoot + 5, 8, 1, '#3a261c');
  R(ctx, 17, rightBoot + 5, 8, 1, '#3a261c');

  // ---------- 上装躯干 ----------
  R(ctx, 8, 19, 16, 10, top.shade);
  R(ctx, 9, 20, 14, 8, top.base);
  R(ctx, 12, 19, 8, 5, top.light);

  if (topId === 'eq_tunic') {
    // 蓝色背带装：白衫 + 背带 + 金口袋
    R(ctx, 12, 19, 8, 6, '#5c8fe0');
    R(ctx, 12, 19, 2, 8, top.shade);
    R(ctx, 18, 19, 2, 8, top.shade);
    R(ctx, 14, 22, 4, 3, top.accent);
    R(ctx, 14, 22, 4, 1, '#fff0b0');
  } else if (topId === 'eq_coat') {
    // 云棉外套：奶油色短外套，翻领 + 金色盘扣 + 口袋
    R(ctx, 9, 20, 14, 2, top.light);
    R(ctx, 15, 20, 2, 8, top.shade);
    R(ctx, 11, 19, 3, 2, top.accent);
    R(ctx, 18, 19, 3, 2, top.accent);
    R(ctx, 15, 22, 2, 2, top.accent);
    R(ctx, 15, 25, 2, 2, top.accent);
    R(ctx, 10, 25, 3, 2, top.shade);
    R(ctx, 19, 25, 3, 2, top.shade);
    R(ctx, 8, 27, 16, 1, top.shade);
  } else if (topId === 'eq_raincoat') {
    // 雨云蓑衣：青蓝披肩层叠 + 金色滚边 + 雨珠
    R(ctx, 8, 20, 16, 3, top.light);
    R(ctx, 15, 20, 2, 7, top.shade);
    R(ctx, 8, 26, 16, 1, top.accent);
    R(ctx, 11, 23, 2, 1, '#d6f6ff');
    R(ctx, 20, 22, 2, 1, '#d6f6ff');
    R(ctx, 19, 25, 2, 1, '#d6f6ff');
    R(ctx, 9, 27, 14, 1, top.accent);
  } else {
    // 未穿上装：米白内衫
    R(ctx, 13, 19, 6, 2, '#e6dcc6');
    R(ctx, 9, 27, 14, 1, top.shade);
  }

  // 腰部下装（覆盖上衣下摆，形成腰带/腰头）
  R(ctx, 8, 27, 16, 2, bottom.shade);
  R(ctx, 15, 27, 2, 2, bottomId === 'eq_pants' ? bottom.accent : bottom.light);

  // 手臂
  R(ctx, 4, 21, 5, 7, top.shade);
  R(ctx, 5, 21, 4, 3, top.sleeve);
  R(ctx, 4, 24, 4, 4, top.base);
  R(ctx, 4, 27, 4, 1, top.shade);
  R(ctx, 23, 21, 5, 7, top.shade);
  R(ctx, 23, 21, 4, 3, top.sleeve);
  R(ctx, 24, 24, 4, 4, top.base);
  R(ctx, 24, 27, 4, 1, top.shade);
  R(ctx, 4, 28, 4, 3, '#ffd7b0');
  R(ctx, 24, 28, 4, 3, '#ffd7b0');

  // 红围巾（固定信物）
  R(ctx, 7, 16, 18, 4, '#b23a3a');
  R(ctx, 8, 16, 16, 3, '#e2574c');
  R(ctx, 22, 19, 4, 4, '#e2574c');
  R(ctx, 22, 22, 3, 2, '#b23a3a');

  // 头
  pixelEllipse(ctx, 16, 12, 12, 10, '#2c2840', 2);
  pixelEllipse(ctx, 16, 12, 10, 8, '#ffd7b0', 2);
  pixelEllipse(ctx, 16, 16, 8, 3, '#f0bd93', 2);
  R(ctx, 10, 11, 2, 4, '#2c2840');
  R(ctx, 20, 11, 2, 4, '#2c2840');
  R(ctx, 10, 11, 1, 1, '#ffffff');
  R(ctx, 20, 11, 1, 1, '#ffffff');
  R(ctx, 7, 15, 2, 2, '#ffb3a0');
  R(ctx, 23, 15, 2, 2, '#ffb3a0');
  R(ctx, 15, 16, 2, 2, '#c97a6a');

  // 饰品：胸前挂坠
  if (loadout.trinket === 'eq_pendant') {
    const pal = EQUIPMENT.eq_pendant.palette;
    R(ctx, 15, 20, 2, 2, pal.accent);
    R(ctx, 14, 22, 4, 2, pal.base);
    R(ctx, 13, 24, 6, 3, pal.base);
    R(ctx, 14, 27, 4, 2, pal.shade);
    R(ctx, 15, 24, 2, 3, pal.shade);
    R(ctx, 14, 24, 1, 1, pal.light);
    R(ctx, 13, 24, 1, 3, pal.shade);
    R(ctx, 18, 24, 1, 3, pal.shade);
  } else if (loadout.trinket) {
    // 其余饰品统一以小宝石展示
    const pal = EQUIPMENT[loadout.trinket].palette;
    R(ctx, 15, 21, 2, 2, pal.accent);
    R(ctx, 13, 23, 6, 4, pal.base);
    R(ctx, 14, 23, 4, 4, pal.shade);
    R(ctx, 15, 24, 2, 2, pal.light);
  }

  // 帽饰
  if (loadout.hat === 'eq_hat') {
    const pal = EQUIPMENT.eq_hat.palette;
    // 云纹斗笠：宽檐 + 锥顶 + 云纹
    pixelEllipse(ctx, 16, 8, 16, 4, pal.shade, 2);
    pixelEllipse(ctx, 16, 8, 14, 3, pal.base, 2);
    pixelEllipse(ctx, 16, 6, 10, 6, pal.shade, 2);
    pixelEllipse(ctx, 16, 5, 8, 5, pal.base, 2);
    pixelEllipse(ctx, 16, 4, 5, 3, pal.light, 2);
    R(ctx, 5, 8, 22, 1, pal.accent);
    R(ctx, 9, 10, 3, 1, pal.accent);
    R(ctx, 20, 10, 3, 1, pal.accent);
    R(ctx, 15, 2, 2, 2, pal.light);
  } else if (loadout.hat) {
    const pal = EQUIPMENT[loadout.hat].palette;
    pixelEllipse(ctx, 16, 8, 16, 4, pal.shade, 2);
    pixelEllipse(ctx, 16, 7, 14, 3, pal.base, 2);
    pixelEllipse(ctx, 16, 4, 9, 6, pal.shade, 2);
    pixelEllipse(ctx, 16, 4, 7, 5, pal.base, 2);
    R(ctx, 8, 6, 16, 2, pal.accent);
  } else {
    // 默认草帽
    pixelEllipse(ctx, 16, 8, 16, 4, '#6b4c28', 2);
    pixelEllipse(ctx, 16, 8, 14, 3, '#e7c26f', 2);
    pixelEllipse(ctx, 16, 4, 9, 6, '#6b4c28', 2);
    pixelEllipse(ctx, 16, 4, 7, 5, '#f0cf7a', 2);
    R(ctx, 8, 6, 16, 2, '#c99a45');
    R(ctx, 10, 3, 6, 2, '#ffe7a3');
  }
}

function drawEmptySlot(ctx: Ctx, slot: EquipSlot): void {
  const c = '#7d8db5';
  ctx.fillStyle = c;
  ctx.globalAlpha = 0.38;
  if (slot === 'top') {
    R(ctx, 11, 5, 10, 3, c);
    R(ctx, 6, 8, 20, 5, c);
    R(ctx, 3, 10, 4, 7, c);
    R(ctx, 25, 10, 4, 7, c);
    R(ctx, 8, 13, 16, 13, c);
  } else if (slot === 'bottom') {
    R(ctx, 8, 6, 16, 4, c);
    R(ctx, 8, 10, 6, 5, c);
    R(ctx, 18, 10, 6, 5, c);
    R(ctx, 7, 15, 7, 11, c);
    R(ctx, 18, 15, 7, 11, c);
  } else if (slot === 'hat') {
    R(ctx, 14, 6, 4, 6, c);
    R(ctx, 9, 11, 14, 4, c);
    R(ctx, 4, 15, 24, 4, c);
  } else {
    R(ctx, 15, 6, 2, 4, c);
    R(ctx, 12, 10, 8, 4, c);
    R(ctx, 10, 13, 12, 8, c);
    R(ctx, 13, 20, 6, 4, c);
    R(ctx, 15, 23, 2, 2, c);
  }
  ctx.globalAlpha = 1;
}

/** 在 32×32 像素画布上绘制某件装备的槽位图标；传 null 时为该部位的空槽剪影。 */
export function drawEquipmentIcon(ctx: Ctx, id: EquipId | null, slot: EquipSlot): void {
  ctx.clearRect(0, 0, 32, 32);
  if (!id) {
    drawEmptySlot(ctx, slot);
    return;
  }
  const pal = EQUIPMENT[id].palette;
  const dark = '#2a3352';
  switch (id) {
    case 'eq_tunic': {
      // 背带装：白衫袖 + 蓝色胸兜 + 金扣
      R(ctx, 11, 4, 10, 3, pal.light);
      R(ctx, 9, 6, 14, 3, '#fff3dd');
      R(ctx, 4, 8, 5, 8, '#e8d9bb');
      R(ctx, 23, 8, 5, 8, '#e8d9bb');
      R(ctx, 4, 8, 5, 2, '#fff3dd');
      R(ctx, 23, 8, 5, 2, '#fff3dd');
      R(ctx, 8, 7, 16, 19, pal.shade);
      R(ctx, 9, 8, 14, 17, pal.base);
      R(ctx, 12, 8, 2, 12, pal.shade);
      R(ctx, 18, 8, 2, 12, pal.shade);
      R(ctx, 13, 14, 6, 6, '#5c8fe0');
      R(ctx, 14, 15, 4, 3, pal.accent);
      R(ctx, 14, 15, 4, 1, '#fff0b0');
      R(ctx, 12, 8, 8, 1, pal.light);
      break;
    }
    case 'eq_coat': {
      // 云棉外套：奶油底 + 翻领 + 金扣 + 口袋
      R(ctx, 5, 8, 6, 10, pal.shade);
      R(ctx, 21, 8, 6, 10, pal.shade);
      R(ctx, 6, 9, 4, 8, pal.base);
      R(ctx, 22, 9, 4, 8, pal.base);
      R(ctx, 8, 6, 16, 20, dark);
      R(ctx, 9, 7, 14, 18, pal.base);
      R(ctx, 11, 6, 5, 5, pal.light);
      R(ctx, 17, 6, 5, 5, pal.light);
      R(ctx, 11, 8, 4, 2, pal.accent);
      R(ctx, 17, 8, 4, 2, pal.accent);
      R(ctx, 15, 10, 2, 15, pal.shade);
      R(ctx, 14, 13, 4, 3, pal.accent);
      R(ctx, 15, 14, 2, 1, '#fff6d6');
      R(ctx, 14, 18, 4, 3, pal.accent);
      R(ctx, 15, 19, 2, 1, '#fff6d6');
      R(ctx, 10, 20, 4, 3, pal.shade);
      R(ctx, 18, 20, 4, 3, pal.shade);
      break;
    }
    case 'eq_raincoat': {
      // 雨云蓑衣：披肩层叠 + 金色滚边 + 雨珠
      R(ctx, 11, 5, 10, 3, pal.light);
      R(ctx, 4, 9, 5, 9, pal.shade);
      R(ctx, 23, 9, 5, 9, pal.shade);
      R(ctx, 7, 6, 18, 22, pal.shade);
      R(ctx, 8, 7, 16, 20, pal.base);
      R(ctx, 9, 8, 14, 4, pal.light);
      R(ctx, 15, 8, 2, 18, pal.shade);
      R(ctx, 8, 14, 16, 2, pal.accent);
      R(ctx, 8, 23, 16, 2, pal.accent);
      R(ctx, 11, 18, 2, 2, '#d6f6ff');
      R(ctx, 19, 12, 2, 2, '#d6f6ff');
      R(ctx, 20, 19, 2, 2, '#d6f6ff');
      break;
    }
    case 'eq_shorts': {
      // 粗布短裤
      R(ctx, 7, 7, 18, 5, pal.shade);
      R(ctx, 8, 8, 16, 3, pal.base);
      R(ctx, 8, 11, 7, 8, pal.shade);
      R(ctx, 17, 11, 7, 8, pal.shade);
      R(ctx, 9, 12, 5, 7, pal.base);
      R(ctx, 18, 12, 5, 7, pal.base);
      R(ctx, 15, 12, 2, 5, pal.shade);
      R(ctx, 15, 8, 2, 2, pal.accent);
      R(ctx, 9, 17, 5, 2, pal.light);
      R(ctx, 18, 17, 5, 2, pal.light);
      break;
    }
    case 'eq_pants': {
      // 云纹工装裤
      R(ctx, 7, 5, 18, 5, pal.shade);
      R(ctx, 8, 6, 16, 3, pal.base);
      R(ctx, 8, 9, 7, 19, pal.shade);
      R(ctx, 17, 9, 7, 19, pal.shade);
      R(ctx, 9, 10, 5, 17, pal.base);
      R(ctx, 18, 10, 5, 17, pal.base);
      R(ctx, 15, 9, 2, 8, pal.shade);
      R(ctx, 15, 6, 2, 2, pal.accent);
      // 云纹
      R(ctx, 10, 13, 3, 2, pal.accent);
      R(ctx, 11, 15, 2, 1, pal.accent);
      R(ctx, 19, 20, 3, 2, pal.accent);
      R(ctx, 19, 22, 2, 1, pal.accent);
      R(ctx, 9, 25, 5, 2, pal.light);
      R(ctx, 18, 25, 5, 2, pal.light);
      break;
    }
    case 'eq_hat': {
      // 云纹斗笠
      R(ctx, 14, 6, 4, 5, pal.shade);
      R(ctx, 15, 7, 2, 4, pal.light);
      R(ctx, 9, 10, 14, 3, pal.shade);
      R(ctx, 11, 9, 10, 3, pal.base);
      R(ctx, 5, 13, 22, 4, pal.shade);
      R(ctx, 6, 14, 20, 3, pal.base);
      R(ctx, 7, 17, 18, 2, pal.shade);
      R(ctx, 6, 14, 20, 1, pal.accent);
      R(ctx, 10, 16, 3, 1, pal.accent);
      R(ctx, 19, 16, 3, 1, pal.accent);
      R(ctx, 10, 11, 4, 1, pal.light);
      break;
    }
    case 'eq_pendant': {
      // 彩贝吊坠
      R(ctx, 8, 4, 2, 2, pal.accent);
      R(ctx, 22, 4, 2, 2, pal.accent);
      R(ctx, 10, 6, 2, 2, pal.accent);
      R(ctx, 20, 6, 2, 2, pal.accent);
      R(ctx, 12, 8, 2, 2, pal.accent);
      R(ctx, 18, 8, 2, 2, pal.accent);
      R(ctx, 14, 10, 4, 2, pal.accent);
      R(ctx, 14, 12, 4, 2, pal.shade);
      R(ctx, 11, 14, 10, 4, pal.shade);
      R(ctx, 12, 15, 8, 10, pal.shade);
      R(ctx, 9, 18, 14, 6, pal.shade);
      R(ctx, 10, 18, 12, 5, pal.base);
      R(ctx, 12, 16, 8, 8, pal.base);
      R(ctx, 15, 14, 2, 12, pal.shade);
      R(ctx, 13, 19, 2, 3, pal.light);
      R(ctx, 18, 20, 2, 2, pal.light);
      R(ctx, 14, 25, 4, 2, pal.shade);
      break;
    }
    default: {
      drawEmptySlot(ctx, slot);
      break;
    }
  }
}
