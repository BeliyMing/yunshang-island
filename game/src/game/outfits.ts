import { EQUIPMENT, DEFAULT_EQUIPMENT } from './data';
import type { EquipId, EquipLoadout, EquipPalette, EquipSlot } from './types';

type Ctx = CanvasRenderingContext2D;

/** 高清像素立绘画布尺寸（2 倍逻辑分辨率）。 */
export const PLAYER_TEX_W = 64;
export const PLAYER_TEX_H = 76;
/** 装备槽位图标画布尺寸。 */
export const EQUIP_ICON_SIZE = 64;

const OUT = '#2a2438';
const SKIN = '#ffd9b3';
const SKIN_SHADE = '#f0bd93';
const SKIN_LIGHT = '#ffe9cf';

function R(ctx: Ctx, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function E(
  ctx: Ctx,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string,
  step = 1,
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

/** 带描边的椭圆：外圈 out 色，内圈 fill 色。 */
function EO(
  ctx: Ctx,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  fill: string,
  outline = OUT,
  border = 2,
): void {
  E(ctx, cx, cy, rx + border, ry + border, outline);
  E(ctx, cx, cy, rx, ry, fill);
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
 * 以 64×76 画布坐标绘制岛主高清像素立绘（0 帧站立 / 1 帧行走）。
 * 上装、下装、帽饰、饰品四层分别读取当前装备的配色与部件细节。
 */
export function drawPlayerPixels(ctx: Ctx, frame: number, equipment: EquipLoadout): void {
  const loadout: EquipLoadout = { ...DEFAULT_EQUIPMENT, ...equipment };
  const topId = loadout.top;
  const bottomId = loadout.bottom;
  const top = topId ? EQUIPMENT[topId].palette : BASE_TOP;
  const bottom = bottomId ? EQUIPMENT[bottomId].palette : BASE_BOTTOM;
  const walk = frame === 1;
  const swing = walk ? 1 : 0;

  // ---------- 腿与靴子 ----------
  const leftBootY = walk ? 64 : 63;
  const rightBootY = walk ? 62 : 63;
  const leftLegX = walk ? 16 : 17;
  const rightLegX = walk ? 35 : 35;

  // 露出的脚踝/小腿
  R(ctx, leftLegX + 4, 56, 8, 8, SKIN);
  R(ctx, leftLegX + 4, 56, 8, 2, SKIN_SHADE);
  R(ctx, rightLegX + 4, 56, 8, 8, SKIN);
  R(ctx, rightLegX + 4, 56, 8, 2, SKIN_SHADE);

  // 下装：短裤（到膝上）或工装长裤（盖到脚踝）
  if (bottomId === 'eq_pants') {
    // 云纹工装长裤：两条裤腿
    for (const lx of [leftLegX, rightLegX]) {
      R(ctx, lx - 1, 48, 17, 17, OUT);
      R(ctx, lx, 49, 15, 15, bottom.base);
      R(ctx, lx + 1, 49, 4, 14, bottom.light);
      R(ctx, lx + 11, 50, 4, 14, bottom.shade);
      // 裤脚
      R(ctx, lx, 61, 15, 3, bottom.shade);
      R(ctx, lx + 1, 61, 5, 2, bottom.light);
      // 云纹刺绣
      R(ctx, lx + 6, 55, 5, 2, bottom.accent);
      R(ctx, lx + 4, 56, 2, 2, bottom.accent);
      R(ctx, lx + 11, 56, 2, 2, bottom.accent);
      R(ctx, lx + 7, 58, 3, 1, bottom.accent);
    }
    // 裤裆阴影
    R(ctx, 31, 50, 2, 8, OUT);
    R(ctx, 30, 56, 4, 4, bottom.shade);
  } else {
    // 粗布短裤 / 未穿戴兜底
    for (const lx of [leftLegX, rightLegX]) {
      R(ctx, lx - 1, 48, 17, 10, OUT);
      R(ctx, lx, 49, 15, 8, bottom.base);
      R(ctx, lx + 1, 49, 4, 7, bottom.light);
      R(ctx, lx + 11, 50, 4, 7, bottom.shade);
      R(ctx, lx, 56, 15, 2, bottom.shade);
      R(ctx, lx + 1, 56, 6, 1, bottom.light);
    }
    R(ctx, 31, 50, 2, 8, OUT);
    R(ctx, 28, 50, 8, 3, bottom.shade);
  }

  // 靴子
  for (const [bx, by, dir] of [
    [leftLegX - 1, leftBootY, -1],
    [rightLegX - 1, rightBootY, 1],
  ] as [number, number, number][]) {
    R(ctx, bx, by - 1, 17, 11, OUT);
    R(ctx, bx + 1, by, 15, 9, '#5b3b2c');
    R(ctx, bx + 1, by, 15, 3, '#7c5638');
    R(ctx, bx + 2, by + 1, 6, 2, '#9a6e48');
    R(ctx, bx + 1, by + 7, 15, 2, '#3a261c');
    // 鞋尖高光
    R(ctx, dir < 0 ? bx + 2 : bx + 10, by + 4, 3, 2, '#8a6246');
  }

  // ---------- 上装躯干 ----------
  R(ctx, 15, 34, 34, 23, OUT);
  R(ctx, 16, 35, 32, 21, top.base);
  R(ctx, 17, 36, 6, 18, top.light);
  R(ctx, 41, 37, 6, 19, top.shade);

  if (topId === 'eq_tunic') {
    // 蓝布背带装：白衫打底 + 蓝色背带裤上半身
    R(ctx, 16, 35, 32, 21, '#fff3dd');
    R(ctx, 16, 35, 32, 2, '#ffffff');
    R(ctx, 17, 36, 5, 10, '#e8d9bb');
    // 胸兜
    R(ctx, 21, 40, 22, 16, '#2c3c6b');
    R(ctx, 22, 41, 20, 14, '#4f7fd6');
    R(ctx, 23, 42, 5, 1, '#5c8fe0');
    // 背带
    for (const sx of [22, 39]) {
      R(ctx, sx - 1, 34, 6, 8, '#2c3c6b');
      R(ctx, sx, 35, 4, 7, '#4f7fd6');
      R(ctx, sx, 35, 2, 5, '#5c8fe0');
    }
    // 金扣
    for (const sx of [23, 40]) {
      R(ctx, sx, 40, 4, 4, '#c98f2a');
      R(ctx, sx + 1, 41, 2, 2, '#ffe08a');
    }
    // 口袋
    R(ctx, 26, 46, 12, 8, '#2c3c6b');
    R(ctx, 27, 47, 10, 6, '#4673c8');
    R(ctx, 28, 48, 3, 1, '#6f9ae8');
    R(ctx, 30, 46, 4, 1, '#ffd166');
    // 下摆高光
    R(ctx, 22, 54, 20, 1, '#5c8fe0');
    R(ctx, 17, 35, 4, 9, '#ffffff');
  } else if (topId === 'eq_coat') {
    // 云棉外套：奶油色蓬松短外套，翻领 + 金盘扣 + 口袋 + 云朵毛边
    R(ctx, 16, 35, 32, 21, top.base);
    R(ctx, 17, 36, 5, 18, top.light);
    R(ctx, 41, 37, 6, 19, top.shade);
    // 蓬松毛领（云朵边）
    for (const [cx, cy, rx, ry] of [
      [21, 37, 6, 4],
      [32, 38, 7, 4],
      [43, 37, 6, 4],
    ] as [number, number, number, number][]) {
      E(ctx, cx, cy, rx + 1, ry + 1, top.shade);
      E(ctx, cx, cy, rx, ry, top.light);
    }
    // 翻领
    R(ctx, 24, 38, 5, 3, top.shade);
    R(ctx, 35, 38, 5, 3, top.shade);
    R(ctx, 26, 39, 3, 2, top.accent);
    R(ctx, 35, 39, 3, 2, top.accent);
    // 门襟
    R(ctx, 31, 41, 2, 14, top.shade);
    // 金盘扣
    for (const by of [42, 47, 52]) {
      R(ctx, 29, by, 6, 3, top.shade);
      R(ctx, 30, by, 4, 2, top.accent);
      R(ctx, 31, by, 1, 1, '#fff6d6');
    }
    // 口袋
    R(ctx, 20, 48, 7, 5, top.shade);
    R(ctx, 21, 49, 5, 3, top.base);
    R(ctx, 39, 48, 7, 5, top.shade);
    R(ctx, 40, 49, 5, 3, top.base);
    // 下摆云朵毛边
    for (const [cx, cy] of [
      [20, 55],
      [28, 56],
      [36, 56],
      [44, 55],
    ] as [number, number][]) {
      E(ctx, cx, cy, 5, 2, top.shade);
      E(ctx, cx, cy - 1, 4, 2, top.light);
    }
  } else if (topId === 'eq_raincoat') {
    // 雨云蓑衣：青蓝披肩层叠 + 金色滚边 + 雨珠
    R(ctx, 16, 35, 32, 21, top.base);
    // 上层披肩
    E(ctx, 32, 38, 17, 6, top.light);
    R(ctx, 16, 40, 32, 4, top.light);
    R(ctx, 17, 37, 8, 2, '#c8f2ff');
    // 披肩下摆波浪
    for (let i = 0; i < 6; i += 1) {
      E(ctx, 19 + i * 5, 44, 3, 2, top.base);
    }
    // 金色滚边
    R(ctx, 17, 43, 30, 2, top.accent);
    R(ctx, 17, 54, 30, 2, top.accent);
    R(ctx, 17, 43, 30, 1, '#fff0b0');
    // 中缝与暗部
    R(ctx, 31, 44, 2, 10, top.shade);
    R(ctx, 42, 45, 5, 9, top.shade);
    // 雨珠
    for (const [dx, dy] of [
      [21, 47],
      [27, 51],
      [38, 48],
      [44, 51],
    ] as [number, number][]) {
      R(ctx, dx, dy, 2, 3, '#d6f6ff');
      R(ctx, dx, dy, 1, 1, '#ffffff');
    }
  } else {
    // 未穿上装：米白内衫
    R(ctx, 16, 35, 32, 21, top.base);
    R(ctx, 17, 36, 5, 18, top.light);
    R(ctx, 41, 37, 6, 19, top.shade);
    R(ctx, 27, 36, 10, 3, '#e6dcc6');
    R(ctx, 30, 39, 4, 4, '#e6dcc6');
    R(ctx, 16, 54, 32, 2, top.shade);
  }

  // 腰头（覆盖上衣下摆，形成腰带）
  R(ctx, 16, 54, 32, 3, bottom.shade);
  R(ctx, 17, 54, 30, 1, bottom.light);
  R(ctx, 30, 54, 4, 3, bottomId === 'eq_pants' ? bottom.accent : '#ffd166');
  R(ctx, 31, 55, 2, 1, '#fff6d6');

  // ---------- 手臂 ----------
  const laY = 36 + swing;
  const raY = 37 - swing;
  for (const [ax, ay, side] of [
    [7, laY, -1],
    [45, raY, 1],
  ] as [number, number, number][]) {
    // 袖子轮廓 + 填充
    R(ctx, ax, ay, 12, 19, OUT);
    const sleeveMain =
      topId === 'eq_tunic' ? '#fff3dd' : topId ? top.base : top.shade;
    if (topId === 'eq_tunic') {
      // 短袖白衫 + 露出的手臂
      R(ctx, ax + 1, ay + 1, 10, 9, sleeveMain);
      R(ctx, ax + 1, ay + 1, 10, 2, '#ffffff');
      R(ctx, ax + 1, ay + 8, 10, 2, '#e8d9bb');
      R(ctx, ax + 2, ay + 10, 8, 8, SKIN);
      R(ctx, ax + 2, ay + 10, 8, 2, SKIN_SHADE);
    } else {
      R(ctx, ax + 1, ay + 1, 10, 14, sleeveMain);
      R(ctx, ax + 1, ay + 1, 3, 13, top.light);
      R(ctx, ax + 8, ay + 2, 3, 12, top.shade);
      if (topId === 'eq_coat') {
        // 云朵毛袖口
        E(ctx, ax + 6, ay + 14, 6, 3, top.shade);
        E(ctx, ax + 6, ay + 13, 5, 2, top.light);
      } else if (topId === 'eq_raincoat') {
        R(ctx, ax + 1, ay + 13, 10, 2, top.accent);
      } else {
        R(ctx, ax + 1, ay + 13, 10, 2, top.shade);
      }
      R(ctx, ax + 2, ay + 15, 8, 4, SKIN);
      R(ctx, ax + 2, ay + 15, 8, 1, SKIN_SHADE);
    }
    // 手
    E(ctx, ax + 6, ay + 18, 4, 4, OUT);
    E(ctx, ax + 6, ay + 18, 3, 3, SKIN);
    R(ctx, ax + 4, ay + 16, 2, 2, SKIN_LIGHT);
    void side;
  }

  // ---------- 红围巾（固定信物） ----------
  R(ctx, 12, 28, 40, 10, OUT);
  R(ctx, 13, 29, 38, 7, '#e2574c');
  R(ctx, 14, 29, 30, 2, '#ff8674');
  R(ctx, 14, 34, 36, 2, '#b23a3a');
  R(ctx, 46, 36, 9, 13, OUT);
  R(ctx, 47, 37, 7, 11, '#e2574c');
  R(ctx, 47, 37, 3, 9, '#ff8674');
  R(ctx, 47, 44, 7, 2, '#b23a3a');
  R(ctx, 47, 47, 2, 3, '#b23a3a');
  R(ctx, 52, 47, 2, 3, '#b23a3a');
  // 围巾结
  R(ctx, 43, 32, 8, 6, '#b23a3a');
  R(ctx, 44, 33, 6, 3, '#ff8674');

  // ---------- 头 ----------
  // 耳朵
  E(ctx, 12, 25, 4, 5, OUT);
  E(ctx, 12, 25, 2, 3, SKIN_SHADE);
  E(ctx, 52, 25, 4, 5, OUT);
  E(ctx, 52, 25, 2, 3, SKIN_SHADE);
  // 脸
  E(ctx, 32, 23, 19, 17, OUT);
  E(ctx, 32, 23, 17, 15, SKIN);
  // 脸颊阴影与高光
  E(ctx, 32, 32, 13, 7, SKIN_SHADE);
  E(ctx, 32, 23, 14, 11, SKIN);
  E(ctx, 24, 17, 7, 4, SKIN_LIGHT);
  // 腮红
  E(ctx, 17, 30, 4, 2, '#ffb3a0');
  E(ctx, 47, 30, 4, 2, '#ffb3a0');
  // 眼睛
  for (const ex of [22, 39]) {
    E(ctx, ex + 2, 25, 5, 6, OUT);
    E(ctx, ex + 2, 26, 4, 5, '#f6fbff');
    E(ctx, ex + 2, 27, 3, 4, '#3f6fb8');
    E(ctx, ex + 2, 28, 2, 3, '#25508f');
    R(ctx, ex + 1, 24, 3, 3, '#ffffff');
    R(ctx, ex + 4, 29, 1, 1, '#bfe6ff');
    // 上眼睑
    R(ctx, ex - 2, 20, 9, 2, OUT);
    R(ctx, ex - 3, 21, 2, 2, OUT);
    R(ctx, ex + 6, 21, 2, 2, OUT);
  }
  // 眉毛
  R(ctx, 20, 18, 7, 1, '#6b4630');
  R(ctx, 37, 18, 7, 1, '#6b4630');
  // 小鼻子与微笑
  R(ctx, 31, 28, 2, 2, '#eaa98c');
  R(ctx, 29, 32, 6, 2, '#8a3f3c');
  R(ctx, 30, 33, 4, 1, '#ff9a8a');
  R(ctx, 28, 31, 1, 1, '#8a3f3c');
  R(ctx, 35, 31, 1, 1, '#8a3f3c');
  // 刘海
  const HAIR = '#6b4630';
  const HAIR_L = '#8a5e3e';
  const HAIR_D = '#4f3222';
  E(ctx, 20, 16, 9, 5, HAIR);
  E(ctx, 32, 15, 10, 5, HAIR);
  E(ctx, 44, 16, 8, 5, HAIR);
  R(ctx, 13, 17, 4, 12, HAIR);
  R(ctx, 47, 17, 4, 12, HAIR);
  R(ctx, 13, 27, 3, 3, HAIR_D);
  R(ctx, 48, 27, 3, 3, HAIR_D);
  R(ctx, 19, 13, 7, 2, HAIR_L);
  R(ctx, 30, 12, 7, 2, HAIR_L);
  R(ctx, 41, 13, 5, 2, HAIR_L);
  R(ctx, 24, 18, 3, 2, HAIR_D);
  R(ctx, 35, 18, 3, 2, HAIR_D);

  // ---------- 饰品：胸前挂坠 ----------
  if (loadout.trinket === 'eq_pendant') {
    const pal = EQUIPMENT.eq_pendant.palette;
    // 挂绳
    R(ctx, 25, 37, 2, 1, pal.accent);
    R(ctx, 37, 37, 2, 1, pal.accent);
    R(ctx, 27, 38, 1, 1, pal.accent);
    R(ctx, 36, 38, 1, 1, pal.accent);
    R(ctx, 31, 38, 2, 2, pal.accent);
    // 贝壳（扇面）
    E(ctx, 32, 44, 7, 6, '#8c3f6e');
    E(ctx, 32, 44, 6, 5, pal.shade);
    E(ctx, 32, 45, 5, 4, pal.base);
    // 扇骨纹
    R(ctx, 32, 41, 1, 8, pal.shade);
    R(ctx, 28, 43, 1, 6, pal.shade);
    R(ctx, 35, 43, 1, 6, pal.shade);
    R(ctx, 26, 45, 1, 4, pal.shade);
    R(ctx, 37, 45, 1, 4, pal.shade);
    R(ctx, 30, 42, 2, 2, pal.light);
    R(ctx, 34, 42, 1, 2, pal.light);
    // 顶部金珠
    R(ctx, 30, 39, 4, 3, '#c98f2a');
    R(ctx, 31, 39, 2, 2, pal.accent);
    // 小坠
    R(ctx, 31, 50, 2, 3, pal.accent);
  } else if (loadout.trinket) {
    const pal = EQUIPMENT[loadout.trinket].palette;
    R(ctx, 31, 38, 2, 2, pal.accent);
    E(ctx, 32, 45, 6, 6, OUT);
    E(ctx, 32, 45, 5, 5, pal.base);
    E(ctx, 32, 45, 3, 3, pal.shade);
    R(ctx, 30, 42, 2, 2, pal.light);
  }

  // ---------- 帽饰 ----------
  if (loadout.hat === 'eq_hat') {
    const pal = EQUIPMENT.eq_hat.palette;
    // 云纹斗笠：宽檐 + 锥顶 + 云纹 + 金边
    E(ctx, 32, 12, 31, 9, OUT);
    E(ctx, 32, 12, 29, 7, pal.shade);
    E(ctx, 32, 11, 29, 7, pal.base);
    E(ctx, 32, 9, 22, 4, pal.light);
    E(ctx, 32, 13, 25, 4, pal.shade);
    // 锥顶
    E(ctx, 32, 8, 20, 14, OUT);
    E(ctx, 32, 8, 18, 12, pal.shade);
    E(ctx, 32, 7, 16, 11, pal.base);
    E(ctx, 27, 5, 7, 6, pal.light);
    R(ctx, 31, 1, 2, 4, pal.accent);
    E(ctx, 32, 2, 3, 3, OUT);
    E(ctx, 32, 2, 2, 2, pal.accent);
    // 金边
    R(ctx, 6, 12, 52, 2, pal.accent);
    R(ctx, 8, 11, 48, 1, '#fff0b0');
    // 云纹
    for (const cx of [16, 32, 48]) {
      R(ctx, cx - 4, 15, 8, 2, pal.light);
      R(ctx, cx - 6, 16, 3, 1, pal.light);
      R(ctx, cx + 3, 16, 3, 1, pal.light);
      R(ctx, cx - 2, 17, 4, 1, '#ffffff');
    }
    R(ctx, 14, 9, 5, 2, pal.light);
    R(ctx, 42, 8, 6, 2, pal.base);
  } else if (loadout.hat) {
    const pal = EQUIPMENT[loadout.hat].palette;
    E(ctx, 32, 12, 31, 9, OUT);
    E(ctx, 32, 12, 29, 7, pal.base);
    E(ctx, 32, 9, 22, 4, pal.light);
    E(ctx, 32, 8, 19, 13, OUT);
    E(ctx, 32, 8, 17, 11, pal.base);
    E(ctx, 27, 5, 7, 6, pal.light);
    R(ctx, 15, 9, 34, 3, pal.accent);
    R(ctx, 17, 9, 30, 1, '#fff0b0');
  } else {
    // 默认草帽：宽帽檐 + 编织纹 + 小绿叶
    E(ctx, 32, 12, 31, 9, '#5c4222');
    E(ctx, 32, 12, 29, 7, '#c99a45');
    E(ctx, 32, 11, 29, 7, '#e9c46e');
    E(ctx, 30, 9, 20, 3, '#f8dd8f');
    E(ctx, 32, 8, 20, 14, '#5c4222');
    E(ctx, 32, 8, 18, 12, '#c99a45');
    E(ctx, 32, 7, 16, 11, '#f0cf7a');
    E(ctx, 27, 5, 7, 6, '#ffe7a3');
    // 帽带
    R(ctx, 16, 10, 32, 3, '#b9813f');
    R(ctx, 18, 10, 28, 1, '#e2b06a');
    // 编织纹
    R(ctx, 20, 4, 3, 1, '#c99a45');
    R(ctx, 28, 2, 3, 1, '#c99a45');
    R(ctx, 36, 3, 3, 1, '#c99a45');
    R(ctx, 42, 6, 3, 1, '#c99a45');
    R(ctx, 24, 8, 3, 1, '#d9ad5b');
    R(ctx, 35, 8, 3, 1, '#d9ad5b');
    // 小绿叶
    E(ctx, 47, 8, 5, 3, '#2f7a3a');
    E(ctx, 47, 8, 4, 2, '#6cc45a');
    R(ctx, 45, 8, 4, 1, '#3f9448');
  }
}

function drawEmptySlot(ctx: Ctx, slot: EquipSlot): void {
  const c = '#9fb2d8';
  ctx.save();
  ctx.globalAlpha = 0.42;
  if (slot === 'top') {
    R(ctx, 22, 10, 20, 6, c);
    R(ctx, 12, 16, 40, 10, c);
    R(ctx, 6, 20, 8, 14, c);
    R(ctx, 50, 20, 8, 14, c);
    R(ctx, 16, 26, 32, 26, c);
    R(ctx, 24, 20, 6, 8, '#2b3a5c');
    R(ctx, 34, 20, 6, 8, '#2b3a5c');
  } else if (slot === 'bottom') {
    R(ctx, 16, 12, 32, 8, c);
    R(ctx, 16, 20, 12, 10, c);
    R(ctx, 36, 20, 12, 10, c);
    R(ctx, 14, 30, 14, 22, c);
    R(ctx, 36, 30, 14, 22, c);
    R(ctx, 30, 20, 4, 12, '#2b3a5c');
  } else if (slot === 'hat') {
    R(ctx, 28, 10, 8, 12, c);
    R(ctx, 18, 22, 28, 8, c);
    R(ctx, 8, 30, 48, 8, c);
    R(ctx, 14, 38, 36, 4, '#2b3a5c');
  } else {
    R(ctx, 30, 8, 4, 10, c);
    R(ctx, 22, 18, 20, 8, c);
    R(ctx, 18, 26, 28, 16, c);
    R(ctx, 24, 42, 16, 8, c);
    R(ctx, 30, 50, 4, 4, c);
  }
  ctx.restore();
}

function iconOutline(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  R(ctx, x, y, w, h, '#3a2f4a');
}

/** 在 64×64 像素画布上绘制某件装备的槽位图标；传 null 时为该部位的空槽剪影。 */
export function drawEquipmentIcon(ctx: Ctx, id: EquipId | null, slot: EquipSlot): void {
  ctx.clearRect(0, 0, EQUIP_ICON_SIZE, EQUIP_ICON_SIZE);
  if (!id) {
    drawEmptySlot(ctx, slot);
    return;
  }
  const pal = EQUIPMENT[id].palette;
  const dark = '#2a3352';
  switch (id) {
    case 'eq_tunic': {
      // 蓝布背带装：白衫短袖 + 蓝色胸兜 + 金扣
      iconOutline(ctx, 22, 8, 20, 7);
      R(ctx, 23, 9, 18, 6, pal.light);
      R(ctx, 18, 14, 28, 8, '#3a2f4a');
      R(ctx, 20, 15, 24, 6, '#fff3dd');
      R(ctx, 21, 15, 22, 2, '#ffffff');
      // 袖子
      for (const sx of [8, 46]) {
        R(ctx, sx, 16, 11, 17, '#3a2f4a');
        R(ctx, sx + 1, 17, 9, 15, '#fff3dd');
        R(ctx, sx + 1, 17, 9, 3, '#ffffff');
        R(ctx, sx + 1, 28, 9, 4, '#e8d9bb');
      }
      // 胸兜
      R(ctx, 16, 14, 32, 42, '#3a2f4a');
      R(ctx, 18, 16, 28, 38, pal.base);
      R(ctx, 19, 17, 6, 34, pal.light);
      R(ctx, 38, 18, 8, 36, pal.shade);
      // 背带
      for (const sx of [23, 37]) {
        R(ctx, sx, 15, 5, 22, pal.shade);
        R(ctx, sx + 1, 15, 3, 20, '#5c8fe0');
        R(ctx, sx, 30, 5, 5, '#c98f2a');
        R(ctx, sx + 1, 31, 3, 3, '#ffe08a');
      }
      // 口袋与缩褶
      R(ctx, 24, 38, 16, 12, pal.shade);
      R(ctx, 26, 40, 12, 8, '#4673c8');
      R(ctx, 28, 42, 4, 1, '#7fa8ee');
      R(ctx, 30, 38, 4, 2, pal.accent);
      R(ctx, 20, 51, 24, 2, pal.light);
      break;
    }
    case 'eq_coat': {
      // 云棉外套：奶油底 + 蓬松云朵毛领/袖口/下摆 + 金盘扣
      // 袖子
      for (const sx of [6, 47]) {
        R(ctx, sx, 14, 11, 22, '#3a2f4a');
        R(ctx, sx + 1, 15, 9, 20, pal.base);
        R(ctx, sx + 1, 15, 3, 18, pal.light);
        E(ctx, sx + 5, 33, 6, 4, '#3a2f4a');
        E(ctx, sx + 5, 33, 5, 3, pal.base);
        E(ctx, sx + 5, 32, 4, 2, pal.light);
      }
      // 衣身
      R(ctx, 15, 12, 34, 44, dark);
      R(ctx, 17, 14, 30, 40, pal.base);
      R(ctx, 18, 15, 6, 36, pal.light);
      R(ctx, 39, 16, 8, 38, pal.shade);
      // 云朵毛领
      for (const [cx, cy] of [
        [22, 16],
        [32, 17],
        [42, 16],
      ] as [number, number][]) {
        E(ctx, cx, cy, 8, 6, dark);
        E(ctx, cx, cy, 6, 4, pal.light);
      }
      // 翻领
      R(ctx, 24, 20, 7, 4, pal.shade);
      R(ctx, 34, 20, 7, 4, pal.shade);
      R(ctx, 26, 21, 4, 2, pal.accent);
      R(ctx, 35, 21, 4, 2, pal.accent);
      // 门襟 + 盘扣
      R(ctx, 31, 24, 3, 27, pal.shade);
      for (const by of [25, 32, 39]) {
        R(ctx, 28, by, 9, 4, pal.shade);
        R(ctx, 29, by + 1, 7, 2, pal.accent);
        R(ctx, 31, by + 1, 2, 1, '#fff6d6');
      }
      // 口袋
      R(ctx, 20, 36, 8, 7, pal.shade);
      R(ctx, 21, 37, 6, 5, pal.base);
      R(ctx, 37, 36, 8, 7, pal.shade);
      R(ctx, 38, 37, 6, 5, pal.base);
      // 下摆云朵毛边
      for (const cx of [20, 27, 34, 41, 47]) {
        E(ctx, cx, 52, 6, 4, dark);
        E(ctx, cx, 52, 5, 3, pal.shade);
        E(ctx, cx, 51, 4, 2, pal.light);
      }
      break;
    }
    case 'eq_raincoat': {
      // 雨云蓑衣：青蓝披肩层叠 + 金色滚边 + 雨珠
      iconOutline(ctx, 22, 8, 20, 6);
      R(ctx, 23, 9, 18, 5, pal.light);
      for (const sx of [7, 46]) {
        R(ctx, sx, 17, 11, 20, '#17384a');
        R(ctx, sx + 1, 18, 9, 18, pal.base);
        R(ctx, sx + 1, 18, 3, 16, pal.light);
        R(ctx, sx + 1, 32, 9, 3, pal.accent);
      }
      R(ctx, 14, 12, 36, 44, '#17384a');
      R(ctx, 16, 14, 32, 40, pal.base);
      R(ctx, 17, 15, 8, 14, pal.light);
      // 上层披肩
      E(ctx, 32, 22, 16, 10, pal.light);
      R(ctx, 16, 22, 32, 8, pal.light);
      R(ctx, 18, 16, 10, 3, '#c8f2ff');
      for (let i = 0; i < 6; i += 1) {
        E(ctx, 19 + i * 5, 30, 3, 3, pal.base);
      }
      R(ctx, 16, 30, 32, 3, pal.accent);
      R(ctx, 16, 50, 32, 3, pal.accent);
      R(ctx, 17, 30, 30, 1, '#fff0b0');
      R(ctx, 31, 33, 3, 17, pal.shade);
      R(ctx, 40, 34, 7, 16, pal.shade);
      // 雨珠
      for (const [dx, dy] of [
        [22, 38],
        [27, 44],
        [37, 36],
        [42, 44],
      ] as [number, number][]) {
        R(ctx, dx, dy, 3, 5, '#d6f6ff');
        R(ctx, dx, dy, 1, 2, '#ffffff');
        R(ctx, dx + 1, dy + 4, 2, 2, pal.shade);
      }
      break;
    }
    case 'eq_shorts': {
      // 粗布短裤
      R(ctx, 12, 12, 40, 12, '#3a2f4a');
      R(ctx, 14, 14, 36, 8, pal.base);
      R(ctx, 15, 14, 34, 2, pal.light);
      R(ctx, 30, 14, 4, 10, pal.shade);
      R(ctx, 26, 20, 12, 4, '#3a2f4a');
      R(ctx, 28, 21, 8, 2, pal.accent);
      // 两条裤腿
      for (const lx of [12, 34]) {
        R(ctx, lx, 22, 18, 26, '#3a2f4a');
        R(ctx, lx + 2, 24, 14, 22, pal.base);
        R(ctx, lx + 3, 24, 4, 20, pal.light);
        R(ctx, lx + 12, 25, 4, 20, pal.shade);
        R(ctx, lx + 2, 42, 14, 4, pal.shade);
        R(ctx, lx + 3, 42, 6, 2, pal.light);
      }
      R(ctx, 30, 24, 4, 14, '#3a2f4a');
      R(ctx, 29, 36, 6, 4, pal.shade);
      break;
    }
    case 'eq_pants': {
      // 云纹工装裤
      R(ctx, 12, 8, 40, 12, '#3a2f4a');
      R(ctx, 14, 10, 36, 8, pal.base);
      R(ctx, 15, 10, 34, 2, pal.light);
      R(ctx, 30, 10, 4, 10, pal.shade);
      R(ctx, 28, 11, 8, 4, pal.accent);
      R(ctx, 30, 12, 4, 2, '#fff6d6');
      for (const lx of [12, 34]) {
        R(ctx, lx, 20, 18, 38, '#3a2f4a');
        R(ctx, lx + 2, 22, 14, 34, pal.base);
        R(ctx, lx + 3, 22, 4, 32, pal.light);
        R(ctx, lx + 12, 23, 4, 32, pal.shade);
        // 云纹刺绣
        R(ctx, lx + 5, 36, 8, 3, pal.accent);
        R(ctx, lx + 3, 38, 4, 3, pal.accent);
        R(ctx, lx + 10, 39, 4, 3, pal.accent);
        R(ctx, lx + 6, 42, 6, 2, pal.accent);
        // 裤脚
        R(ctx, lx + 2, 52, 14, 4, pal.shade);
        R(ctx, lx + 3, 52, 6, 2, pal.light);
      }
      R(ctx, 30, 22, 4, 16, '#3a2f4a');
      R(ctx, 28, 34, 8, 4, pal.shade);
      break;
    }
    case 'eq_hat': {
      // 云纹斗笠
      R(ctx, 30, 4, 4, 10, '#1d4354');
      E(ctx, 32, 8, 18, 12, '#1d4354');
      E(ctx, 32, 8, 16, 10, pal.shade);
      E(ctx, 32, 7, 14, 9, pal.base);
      E(ctx, 27, 5, 6, 5, pal.light);
      R(ctx, 31, 2, 2, 3, pal.accent);
      E(ctx, 32, 2, 3, 3, '#1d4354');
      E(ctx, 32, 2, 2, 2, pal.accent);
      // 帽檐
      E(ctx, 32, 36, 28, 12, '#1d4354');
      E(ctx, 32, 36, 26, 10, pal.shade);
      E(ctx, 32, 34, 26, 10, pal.base);
      E(ctx, 32, 32, 20, 5, pal.light);
      E(ctx, 32, 39, 22, 6, pal.shade);
      // 金边
      R(ctx, 6, 36, 52, 3, pal.accent);
      R(ctx, 8, 36, 48, 1, '#fff0b0');
      // 云纹
      for (const cx of [16, 32, 48]) {
        R(ctx, cx - 5, 42, 10, 2, pal.light);
        R(ctx, cx - 8, 44, 4, 2, pal.light);
        R(ctx, cx + 4, 44, 4, 2, pal.light);
        R(ctx, cx - 2, 45, 4, 2, '#ffffff');
      }
      R(ctx, 14, 30, 6, 2, pal.light);
      R(ctx, 42, 28, 7, 2, pal.light);
      break;
    }
    case 'eq_pendant': {
      // 彩贝吊坠
      // 金链
      for (const [x, y] of [
        [10, 8],
        [18, 8],
        [46, 8],
        [54, 8],
        [14, 14],
        [50, 14],
        [20, 20],
        [44, 20],
        [26, 24],
        [38, 24],
      ] as [number, number][]) {
        R(ctx, x - 2, y - 2, 5, 5, '#8a5a12');
        R(ctx, x - 1, y - 1, 3, 3, pal.accent);
      }
      // 金珠
      E(ctx, 32, 22, 6, 6, '#8a5a12');
      E(ctx, 32, 22, 5, 5, pal.accent);
      R(ctx, 30, 19, 2, 2, '#fff6d6');
      // 扇贝
      E(ctx, 32, 42, 24, 20, '#8c3f6e');
      E(ctx, 32, 42, 22, 18, pal.shade);
      E(ctx, 32, 44, 20, 15, pal.base);
      // 扇骨
      R(ctx, 31, 30, 2, 26, pal.shade);
      R(ctx, 24, 33, 2, 22, pal.shade);
      R(ctx, 41, 33, 2, 22, pal.shade);
      R(ctx, 18, 39, 2, 14, pal.shade);
      R(ctx, 45, 39, 2, 14, pal.shade);
      R(ctx, 14, 45, 2, 8, pal.shade);
      R(ctx, 49, 45, 2, 8, pal.shade);
      // 高光
      R(ctx, 27, 34, 3, 8, pal.light);
      R(ctx, 36, 36, 2, 6, pal.light);
      R(ctx, 21, 42, 2, 5, pal.light);
      // 底部小坠
      E(ctx, 32, 58, 4, 4, '#8c3f6e');
      E(ctx, 32, 58, 3, 3, pal.accent);
      break;
    }
    default: {
      drawEmptySlot(ctx, slot);
      break;
    }
  }
}
