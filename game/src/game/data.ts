import type {
  BuildingDef,
  BuildingType,
  CloudDef,
  CloudType,
  EquipmentDef,
  EquipId,
  EquipLoadout,
  EquipSlot,
  EquipSlotDef,
  ItemDef,
  ItemId,
  TalentDef,
  TalentId,
  TraitDef,
  TraitId,
} from './types';

export const GAME_TITLE = '全民空岛：云上岛主';
export const M1_VERSION = 'M1 灰盒原型 0.2.0';
export const SAVE_VERSION = 1;

export const DAY_DURATION = 1200;
export const DUSK_START = 720;
export const NIGHT_START = 840;
export const COPY_COOLDOWN_MS = 90_000;
export const WAREHOUSE_SELL_BONUS = 0.15;
export const COPY_SELL_MULT = 0.7;

export const ISLAND = {
  x: 192,
  y: 68,
  tile: 32,
  cols: 8,
  rows: 8,
} as const;

export const ISLAND_BOUNDS = {
  left: ISLAND.x,
  top: ISLAND.y,
  right: ISLAND.x + ISLAND.cols * ISLAND.tile,
  bottom: ISLAND.y + ISLAND.rows * ISLAND.tile,
  centerX: ISLAND.x + (ISLAND.cols * ISLAND.tile) / 2,
  centerY: ISLAND.y + (ISLAND.rows * ISLAND.tile) / 2,
} as const;

export const CORE = {
  col: 2,
  row: 2,
  w: 3,
  h: 3,
  maxHp: 600,
} as const;

export const QUALITIES = [
  { level: 0, name: '残次', mult: 0.75, color: '#b9b3a6' },
  { level: 1, name: '普通', mult: 1.0, color: '#f4f0e4' },
  { level: 2, name: '精良', mult: 1.15, color: '#6fdd74' },
  { level: 3, name: '稀有', mult: 1.35, color: '#5cb8ff' },
  { level: 4, name: '史诗', mult: 1.65, color: '#c690ff' },
  { level: 5, name: '传说', mult: 2.0, color: '#ffc94a' },
] as const;

export const TALENT_IDS: TalentId[] = ['copy', 'angler', 'craft'];
export const TRAIT_IDS: TraitId[] = ['rainbow', 'spring'];
export const CLOUD_TYPES: CloudType[] = ['white', 'rain', 'color', 'gold', 'black'];
export const BUILDING_TYPES: BuildingType[] = ['dock', 'kitchen', 'warehouse', 'tower'];

export const TALENTS: Record<TalentId, TalentDef> = {
  copy: {
    id: 'copy',
    name: '无限复制',
    rarity: '传说',
    glyph: '印',
    color: '#ffc94a',
    tagline: '一印成双，云海万物皆可复印。',
    desc:
      '按 C 打开复印台，复制背包中的任意可复制物品：数量翻倍，品质降低 1 档。' +
      '复印品带【复印】标签，售价 ×0.7；也可以复印钓竿，多一根自动垂钓的复印钓竿。',
    prototypeNote: 'M1 原型冷却 90 秒；正式版为 10 分钟（离线最多累计 8 小时）。',
    highlights: ['复制资源 / 食物 / 彩贝', '复印钓竿：每 45 秒自动钓 1 条鱼', '复制后品质降 1 档'],
  },
  angler: {
    id: 'angler',
    name: '先天钓圣',
    rarity: '传说',
    glyph: '钓',
    color: '#5cd6ff',
    tagline: '云海生来识鱼心，一竿风月满船星。',
    desc:
      '雨云、彩云、金云出现率 +80%；完美收线额外提升 1 档品质；' +
      '第 2 竿必出金云英灵匣（其他天赋为第 3 竿）；钓台自动垂钓速度 +20%，张力绿区更宽。',
    prototypeNote: 'M1 原型效果：云团权重、完美收线、金云保底、钓台速度、绿区宽度。',
    highlights: ['金云 / 彩云 / 雨云更常见', '完美收线品质再 +1 档', '第 2 竿必得吕布'],
  },
  craft: {
    id: 'craft',
    name: '天工开物',
    rarity: '传说',
    glyph: '工',
    color: '#ff9a5c',
    tagline: '一木一石，皆可成城。',
    desc: '建造材料消耗 -20%（向上取整），本局第一座建筑完全免费。',
    prototypeNote: 'M1 原型效果：材料 -20%，首座建筑免费；正式版为建造耗时 -20%、每幕赠空土。',
    highlights: ['建造材料 -20%', '首座建筑免费', '更快搭起钓台、厨房与箭塔'],
  },
};

export const TRAITS: Record<TraitId, TraitDef> = {
  rainbow: {
    id: 'rainbow',
    name: '彩云环绕',
    glyph: '彩',
    color: '#ff8fd0',
    tagline: '云海会偏爱围着你的岛转。',
    desc: '彩云与金云的权重 +30%。彩贝、云华糖与空晶会来得更勤一些。',
    highlights: ['彩云 / 金云权重 +30%', '更多彩贝、云华糖、空晶', '与先天钓圣可叠加'],
  },
  spring: {
    id: 'spring',
    name: '灵泉',
    glyph: '泉',
    color: '#5cd6ff',
    tagline: '岛心涌出一眼不涸的甜泉。',
    desc: '开局清水 +3；每天清晨额外获得 2 份清水；厨房制作鱼汤时有 25% 概率额外产出 1 碗。',
    highlights: ['开局清水 +3', '每日清晨 +2 清水', '厨房 25% 概率双份鱼汤'],
  },
};

export const CLOUDS: Record<CloudType, CloudDef> = {
  white: {
    id: 'white',
    name: '白云',
    weight: 75,
    color: '#f5fbff',
    tint: '#7fb6d9',
    desc: '最常见的云团，出产云海鱼、木料、石料与黏土。',
  },
  rain: {
    id: 'rain',
    name: '雨云',
    weight: 10,
    color: '#8fd0ff',
    tint: '#3f7fb8',
    desc: '会下小雨的云团，稳定出产清水与云海鱼。',
  },
  color: {
    id: 'color',
    name: '彩云',
    weight: 7,
    color: '#ffc6ec',
    tint: '#b28fd8',
    desc: '稀有云团，可能钓上彩贝、云华糖或精良鱼获。',
  },
  gold: {
    id: 'gold',
    name: '金云',
    weight: 6,
    color: '#ffd45c',
    tint: '#b8791f',
    desc: '金色云团。没有吕布时必出英灵匣；之后出产空晶与珍贵货。',
  },
  black: {
    id: 'black',
    name: '黑云',
    weight: 2,
    color: '#413a68',
    tint: '#1f223d',
    desc: '危险云团：收线时会咬伤你 12% 当前生命，但能钓上史诗品质的空晶与彩贝。',
  },
};

export const EQUIP_SLOTS: EquipSlotDef[] = [
  { id: 'top', label: '上装', glyph: '衣', hint: '更换上衣后，立绘上装与上装槽位图标同步更新' },
  { id: 'bottom', label: '下装', glyph: '裤', hint: '短裤与工装长裤会改变腿部外观' },
  { id: 'hat', label: '帽饰', glyph: '帽', hint: '更换帽饰会替代默认草帽' },
  { id: 'trinket', label: '饰品', glyph: '饰', hint: '胸前挂饰，换装后立即显示' },
];

export const EQUIPMENT: Record<EquipId, EquipmentDef> = {
  eq_tunic: {
    id: 'eq_tunic',
    name: '蓝布背带装',
    slot: 'top',
    slotLabel: '上装',
    glyph: '衣',
    color: '#5c8fe0',
    desc: '轻便耐穿的蓝色背带装，岛上最经典的打扮。',
    hpBonus: 0,
    palette: { base: '#4f7fd6', shade: '#2c3c6b', light: '#5c8fe0', accent: '#ffd166', sleeve: '#fff3dd' },
  },
  eq_coat: {
    id: 'eq_coat',
    name: '云棉外套',
    slot: 'top',
    slotLabel: '上装',
    glyph: '衣',
    color: '#f0e2c4',
    desc: '蓬松暖和的云棉短外套，配金色盘扣。换上后上装槽位图标与角色立绘同步更换。',
    hpBonus: 20,
    palette: { base: '#f0e2c4', shade: '#b3935c', light: '#fff7e2', accent: '#ffc94a', sleeve: '#e8d6b0' },
  },
  eq_raincoat: {
    id: 'eq_raincoat',
    name: '雨云蓑衣',
    slot: 'top',
    slotLabel: '上装',
    glyph: '衣',
    color: '#4a9bb5',
    desc: '用雨云织成的蓑衣，水珠一抖就掉，还带一圈金色滚边。',
    hpBonus: 15,
    palette: { base: '#4a9bb5', shade: '#2b6b83', light: '#7fd0e0', accent: '#ffd166', sleeve: '#3d859c' },
  },
  eq_shorts: {
    id: 'eq_shorts',
    name: '粗布短裤',
    slot: 'bottom',
    slotLabel: '下装',
    glyph: '裤',
    color: '#3c5aa6',
    desc: '朴素结实的短裤，跑起来很方便。',
    hpBonus: 0,
    palette: { base: '#3c5aa6', shade: '#263f78', light: '#5c7fc8', accent: '#ffd166', sleeve: '' },
  },
  eq_pants: {
    id: 'eq_pants',
    name: '云纹工装裤',
    slot: 'bottom',
    slotLabel: '下装',
    glyph: '裤',
    color: '#c9975c',
    desc: '耐脏耐磨的工装长裤，裤脚绣着云纹。',
    hpBonus: 10,
    palette: { base: '#c9975c', shade: '#8a6238', light: '#e8bd86', accent: '#ffe2a8', sleeve: '' },
  },
  eq_hat: {
    id: 'eq_hat',
    name: '云纹斗笠',
    slot: 'hat',
    slotLabel: '帽饰',
    glyph: '帽',
    color: '#5fb3c9',
    desc: '遮阳挡雨的大斗笠，帽檐画着一圈云纹。',
    hpBonus: 10,
    palette: { base: '#4f9bb5', shade: '#2f6b80', light: '#9fdfe8', accent: '#ffd166', sleeve: '' },
  },
  eq_pendant: {
    id: 'eq_pendant',
    name: '彩贝吊坠',
    slot: 'trinket',
    slotLabel: '饰品',
    glyph: '饰',
    color: '#ff8fd0',
    desc: '彩贝磨成的小吊坠，摇一摇能听见海风的声音。',
    hpBonus: 12,
    palette: { base: '#ffd9ec', shade: '#ff8fd0', light: '#ffffff', accent: '#ffe36e', sleeve: '' },
  },
};

export const EQUIP_IDS = Object.keys(EQUIPMENT) as EquipId[];

export const DEFAULT_EQUIPMENT: EquipLoadout = {
  top: 'eq_tunic',
  bottom: 'eq_shorts',
  hat: null,
  trinket: null,
};

export function isEquipId(id: string): id is EquipId {
  return id in EQUIPMENT;
}

export function isEquipSlot(slot: string): slot is EquipSlot {
  return EQUIP_SLOTS.some((s) => s.id === slot);
}

export const ITEMS: Record<ItemId, ItemDef> = {
  rod: {
    id: 'rod',
    name: '云纹钓竿',
    glyph: '竿',
    color: '#d9a45c',
    basePrice: 0,
    sellable: false,
    copyable: true,
    desc: '基础钓竿。点击天空中的云团抛竿；无限复制可将其复印为自动垂钓的钓竿。',
  },
  rod_copy: {
    id: 'rod_copy',
    name: '复印钓竿',
    glyph: '复',
    color: '#7fe3d4',
    basePrice: 0,
    sellable: false,
    copyable: false,
    desc: '没有灵魂的钓竿，却足够勤快：每根每 45 秒自动钓上 1 条云海鱼。',
  },
  wood: {
    id: 'wood',
    name: '木料',
    glyph: '木',
    color: '#c98e4f',
    basePrice: 6,
    sellable: true,
    copyable: true,
    desc: '基础建材。建造和交易都用得上。',
    isMaterial: true,
  },
  stone: {
    id: 'stone',
    name: '石料',
    glyph: '石',
    color: '#9aa7b5',
    basePrice: 7,
    sellable: true,
    copyable: true,
    desc: '基础建材。箭塔和仓库特别费石头。',
    isMaterial: true,
  },
  clay: {
    id: 'clay',
    name: '黏土',
    glyph: '土',
    color: '#d88d6a',
    basePrice: 5,
    sellable: true,
    copyable: true,
    desc: '从白云里捞出来的软泥，留作建材库存。',
    isMaterial: true,
  },
  water: {
    id: 'water',
    name: '清水',
    glyph: '水',
    color: '#5db9f2',
    basePrice: 5,
    sellable: true,
    copyable: true,
    desc: '厨房做鱼汤的必需品，灵泉每天清晨会补一些。',
    isMaterial: true,
  },
  fish: {
    id: 'fish',
    name: '云海鱼',
    glyph: '鱼',
    color: '#ff9c5c',
    basePrice: 10,
    sellable: true,
    copyable: true,
    desc: '云海里游来游去的胖鱼。可下厨，也可卖给码头商贩。',
    isMaterial: true,
  },
  brick: {
    id: 'brick',
    name: '砖块',
    glyph: '砖',
    color: '#b86a4e',
    basePrice: 14,
    sellable: true,
    copyable: true,
    desc: '规整的云土砖，交易行里很受欢迎。',
    isMaterial: true,
  },
  soup: {
    id: 'soup',
    name: '云海鱼汤',
    glyph: '汤',
    color: '#ffd166',
    basePrice: 32,
    sellable: true,
    copyable: true,
    desc: '热腾腾的鱼汤。按 1 或打开背包食用，恢复 45 点生命。',
  },
  shell: {
    id: 'shell',
    name: '彩贝',
    glyph: '贝',
    color: '#ff8fd0',
    basePrice: 28,
    sellable: true,
    copyable: true,
    desc: '彩云里藏着的好东西，商贩愿意出高价。',
  },
  candy: {
    id: 'candy',
    name: '云华糖',
    glyph: '糖',
    color: '#ffcf5c',
    basePrice: 45,
    sellable: true,
    copyable: true,
    desc: '商盟里的抢手货，也是第一幕的敲门砖。',
  },
  crystal: {
    id: 'crystal',
    name: '空晶',
    glyph: '晶',
    color: '#8ad8ff',
    basePrice: 60,
    sellable: true,
    copyable: false,
    desc: '沉甸甸的云海结晶。天赋成长的关键材料，不可直接复印。',
  },
  eq_tunic: {
    id: 'eq_tunic',
    name: '蓝布背带装',
    glyph: '衣',
    color: '#5c8fe0',
    basePrice: 0,
    sellable: false,
    copyable: false,
    desc: '上装 · 轻便耐穿的蓝色背带装。打开衣装间（K）更换。',
  },
  eq_coat: {
    id: 'eq_coat',
    name: '云棉外套',
    glyph: '衣',
    color: '#f0e2c4',
    basePrice: 0,
    sellable: false,
    copyable: false,
    desc: '上装 · 蓬松暖和的云棉短外套。生命上限 +20。',
  },
  eq_raincoat: {
    id: 'eq_raincoat',
    name: '雨云蓑衣',
    glyph: '衣',
    color: '#4a9bb5',
    basePrice: 0,
    sellable: false,
    copyable: false,
    desc: '上装 · 雨云织成的蓑衣，带金色滚边。生命上限 +15。',
  },
  eq_shorts: {
    id: 'eq_shorts',
    name: '粗布短裤',
    glyph: '裤',
    color: '#3c5aa6',
    basePrice: 0,
    sellable: false,
    copyable: false,
    desc: '下装 · 朴素结实的短裤。',
  },
  eq_pants: {
    id: 'eq_pants',
    name: '云纹工装裤',
    glyph: '裤',
    color: '#c9975c',
    basePrice: 0,
    sellable: false,
    copyable: false,
    desc: '下装 · 裤脚绣着云纹的工装长裤。生命上限 +10。',
  },
  eq_hat: {
    id: 'eq_hat',
    name: '云纹斗笠',
    glyph: '帽',
    color: '#5fb3c9',
    basePrice: 0,
    sellable: false,
    copyable: false,
    desc: '帽饰 · 画着云纹的大斗笠。生命上限 +10。',
  },
  eq_pendant: {
    id: 'eq_pendant',
    name: '彩贝吊坠',
    glyph: '饰',
    color: '#ff8fd0',
    basePrice: 0,
    sellable: false,
    copyable: false,
    desc: '饰品 · 彩贝磨成的小吊坠。生命上限 +12。',
  },
};

export const BUILDINGS: Record<BuildingType, BuildingDef> = {
  dock: {
    id: 'dock',
    name: '钓台',
    short: '钓台',
    glyph: '钓',
    color: '#5cd6ff',
    size: 1,
    cost: { wood: 6, stone: 4 },
    maxHp: 80,
    maxCount: 3,
    desc: '每 26 秒自动钓上 1 条云海鱼。先天钓圣速度 +20%（约 21.7 秒）。',
    hotkey: '1',
  },
  kitchen: {
    id: 'kitchen',
    name: '厨房',
    short: '厨房',
    glyph: '厨',
    color: '#ffb15c',
    size: 2,
    cost: { wood: 10, stone: 5 },
    maxHp: 140,
    maxCount: 1,
    desc: '每 18 秒消耗 2 条云海鱼 + 1 份清水，做出 1 碗鱼汤（灵泉有 25% 概率双份）。',
    hotkey: '2',
  },
  warehouse: {
    id: 'warehouse',
    name: '仓库',
    short: '仓库',
    glyph: '仓',
    color: '#c98e4f',
    size: 2,
    cost: { wood: 12, stone: 8 },
    maxHp: 180,
    maxCount: 1,
    desc: '交易售价 +15%；每天清晨额外获得 2 木料与 2 石料。',
    hotkey: '3',
  },
  tower: {
    id: 'tower',
    name: '箭塔',
    short: '箭塔',
    glyph: '塔',
    color: '#ff6b6b',
    size: 1,
    cost: { wood: 8, stone: 10 },
    maxHp: 150,
    maxCount: 3,
    desc: '夜间自动射击 120 范围内的猪人，每 0.8 秒造成 14 点伤害。',
    hotkey: '4',
  },
};

export const BUILDING_ORDER: BuildingType[] = ['dock', 'kitchen', 'warehouse', 'tower'];

export const START_INVENTORY: Partial<Record<ItemId, number>> = {
  rod: 1,
  wood: 10,
  stone: 8,
  clay: 4,
  water: 3,
  soup: 1,
  // 备用衣装（初始已穿戴默认上装/下装，不走背包堆叠）
  eq_coat: 1,
  eq_raincoat: 1,
  eq_pants: 1,
  eq_hat: 1,
  eq_pendant: 1,
};

export const START_COINS = 40;

export const SHOP_BUY_LIST: { id: ItemId; qty: number; price: number }[] = [
  { id: 'water', qty: 1, price: 18 },
  { id: 'fish', qty: 1, price: 16 },
  { id: 'wood', qty: 2, price: 20 },
  { id: 'stone', qty: 2, price: 24 },
];

export const DAY1_OBJECTIVES = [
  '新岛主上任',
  '云团垂钓',
  '命运天赋',
  '英灵吕布',
  '搭起小岛',
  '猪人夜袭',
  '首日通关',
];
