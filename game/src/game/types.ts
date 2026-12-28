export type TalentId = 'copy' | 'angler' | 'craft';
export type TraitId = 'rainbow' | 'spring';
export type CloudType = 'white' | 'rain' | 'color' | 'gold' | 'black';
export type EquipSlot = 'top' | 'bottom' | 'hat' | 'trinket';
export type EquipId =
  | 'eq_tunic'
  | 'eq_coat'
  | 'eq_raincoat'
  | 'eq_shorts'
  | 'eq_pants'
  | 'eq_hat'
  | 'eq_pendant';
export type EquipLoadout = Record<EquipSlot, EquipId | null>;
export type ItemId =
  | 'rod'
  | 'rod_copy'
  | 'wood'
  | 'stone'
  | 'clay'
  | 'water'
  | 'fish'
  | 'brick'
  | 'soup'
  | 'shell'
  | 'candy'
  | 'crystal'
  | EquipId;
export type BuildingType = 'warehouse' | 'kitchen' | 'dock' | 'tower';
export type Phase = 'day' | 'dusk' | 'night';

export interface ItemStack {
  key: string;
  id: ItemId;
  qty: number;
  quality: number;
  copied: boolean;
}

export interface TalentDef {
  id: TalentId;
  name: string;
  rarity: string;
  glyph: string;
  color: string;
  tagline: string;
  desc: string;
  prototypeNote?: string;
  highlights: string[];
}

export interface TraitDef {
  id: TraitId;
  name: string;
  glyph: string;
  color: string;
  tagline: string;
  desc: string;
  highlights: string[];
}

export interface CloudDef {
  id: CloudType;
  name: string;
  weight: number;
  color: string;
  tint: string;
  desc: string;
}

export interface ItemDef {
  id: ItemId;
  name: string;
  glyph: string;
  color: string;
  basePrice: number;
  sellable: boolean;
  copyable: boolean;
  desc: string;
  isMaterial?: boolean;
}

export interface BuildingDef {
  id: BuildingType;
  name: string;
  short: string;
  glyph: string;
  color: string;
  size: number;
  cost: Partial<Record<ItemId, number>>;
  maxHp: number;
  maxCount: number;
  desc: string;
  hotkey: string;
}

export interface EquipPalette {
  base: string;
  shade: string;
  light: string;
  accent: string;
  sleeve: string;
}

export interface EquipmentDef {
  id: EquipId;
  name: string;
  slot: EquipSlot;
  slotLabel: string;
  glyph: string;
  color: string;
  desc: string;
  hpBonus: number;
  palette: EquipPalette;
}

export interface EquipSlotDef {
  id: EquipSlot;
  label: string;
  glyph: string;
  hint: string;
}

export interface BuildingInstance {
  id: number;
  type: BuildingType;
  col: number;
  row: number;
  hp: number;
  maxHp: number;
  timer: number;
}

export interface Draft {
  seed: number;
  rerollCount: number;
  name: string;
  playerId: string;
  talent: TalentId;
  trait: TraitId;
  easterEgg: boolean;
  createdAt: number;
}

export interface RunState {
  version: number;
  seed: number;
  name: string;
  playerId: string;
  talent: TalentId;
  trait: TraitId;
  easterEgg: boolean;
  rerollUsed: boolean;
  day: number;
  time: number;
  coins: number;
  inventory: Record<string, number>;
  equipment: EquipLoadout;
  buildings: BuildingInstance[];
  nextBuildingId: number;
  coreHp: number;
  coreMaxHp: number;
  lvbuOwned: boolean;
  casts: number;
  catches: number;
  perfectCatches: number;
  copiesUsed: number;
  buildCount: number;
  dayWaveSpawned: boolean;
  dayWaveCleared: boolean;
  firstFreeBuildUsed: boolean;
  day1Cleared: boolean;
  copyReadyAt: number;
  rodCopyTimer: number;
  lastSavedAt: number;
  lastDefense: 'win' | 'lose' | null;
  totalKills: number;
  wavesCleared: number;
}

export interface RewardItem {
  id: ItemId;
  qty: number;
  quality: number;
}

export interface CatchResult {
  rewards: RewardItem[];
  lvbuGain: boolean;
  hpCostRatio: number;
  golden: boolean;
  cloud: CloudType;
}

export type Screen = 'title' | 'draw' | 'game';
