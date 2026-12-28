import {
  BUILDINGS,
  COPY_COOLDOWN_MS,
  COPY_SELL_MULT,
  CORE,
  DAY_DURATION,
  DEFAULT_EQUIPMENT,
  DUSK_START,
  EQUIPMENT,
  EQUIP_SLOTS,
  ISLAND,
  ISLAND_BOUNDS,
  ITEMS,
  NIGHT_START,
  QUALITIES,
  START_COINS,
  START_INVENTORY,
  TALENTS,
  TALENT_IDS,
  TRAITS,
  TRAIT_IDS,
  WAREHOUSE_SELL_BONUS,
  isEquipId,
} from './data';
import { randInt, randomSeed, rngFrom } from './rng';
import type {
  BuildingInstance,
  BuildingType,
  Draft,
  EquipId,
  EquipLoadout,
  EquipSlot,
  ItemId,
  ItemStack,
  Phase,
  RunState,
  TalentId,
  TraitId,
} from './types';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
}

export function clampQuality(q: number): number {
  return Math.max(0, Math.min(QUALITIES.length - 1, Math.round(q)));
}

export function stackKey(id: ItemId, quality: number, copied: boolean): string {
  return `${id}|${clampQuality(quality)}|${copied ? 'c' : 'n'}`;
}

export function parseStackKey(key: string): { id: ItemId; quality: number; copied: boolean } | null {
  const [id, q, flag] = key.split('|');
  if (!id || !(id in ITEMS)) return null;
  const quality = clampQuality(Number(q));
  return { id: id as ItemId, quality, copied: flag === 'c' };
}

export function addItem(
  inventory: Record<string, number>,
  id: ItemId,
  qty = 1,
  quality = 1,
  copied = false,
): void {
  if (qty <= 0) return;
  const key = stackKey(id, quality, copied);
  inventory[key] = (inventory[key] ?? 0) + Math.floor(qty);
}

export function listStacks(inventory: Record<string, number>): ItemStack[] {
  const order = Object.keys(ITEMS) as ItemId[];
  const stacks: ItemStack[] = [];
  for (const [key, qty] of Object.entries(inventory)) {
    if (qty <= 0) continue;
    const parsed = parseStackKey(key);
    if (!parsed) continue;
    stacks.push({ key, ...parsed, qty });
  }
  stacks.sort((a, b) => {
    const byItem = order.indexOf(a.id) - order.indexOf(b.id);
    if (byItem !== 0) return byItem;
    if (a.quality !== b.quality) return b.quality - a.quality;
    return Number(a.copied) - Number(b.copied);
  });
  return stacks;
}

export function countItem(inventory: Record<string, number>, id: ItemId): number {
  let total = 0;
  for (const [key, qty] of Object.entries(inventory)) {
    const parsed = parseStackKey(key);
    if (parsed && parsed.id === id) total += qty;
  }
  return total;
}

export function canAfford(
  inventory: Record<string, number>,
  cost: Partial<Record<ItemId, number>>,
): boolean {
  return (Object.entries(cost) as [ItemId, number][]).every(
    ([id, qty]) => qty <= 0 || countItem(inventory, id) >= qty,
  );
}

/** 优先消耗低品质；同品质优先消耗【复印】品，保留正价货。 */
export function consumeItems(
  inventory: Record<string, number>,
  cost: Partial<Record<ItemId, number>>,
): boolean {
  if (!canAfford(inventory, cost)) return false;
  for (const [id, need] of Object.entries(cost) as [ItemId, number][]) {
    let remaining = need;
    if (remaining <= 0) continue;
    const candidates = listStacks(inventory)
      .filter((stack) => stack.id === id)
      .sort(
        (a, b) =>
          a.quality - b.quality || Number(b.copied) - Number(a.copied) || a.key.localeCompare(b.key),
      );
    for (const stack of candidates) {
      if (remaining <= 0) break;
      const take = Math.min(remaining, stack.qty);
      const left = stack.qty - take;
      if (left > 0) inventory[stack.key] = left;
      else delete inventory[stack.key];
      remaining -= take;
    }
    if (remaining > 0) return false;
  }
  return true;
}

export function sellPrice(
  state: Pick<RunState, 'talent' | 'inventory' | 'buildings'>,
  stack: Pick<ItemStack, 'id' | 'quality' | 'copied'>,
): number {
  const def = ITEMS[stack.id];
  if (!def.sellable || def.basePrice <= 0) return 0;
  const quality = QUALITIES[clampQuality(stack.quality)];
  let price = def.basePrice * quality.mult;
  if (stack.copied) price *= COPY_SELL_MULT;
  if (state.buildings.some((b) => b.type === 'warehouse' && b.hp > 0)) {
    price *= 1 + WAREHOUSE_SELL_BONUS;
  }
  return Math.max(1, Math.floor(price));
}

export function normalizeEquipment(raw: unknown): EquipLoadout {
  const result: EquipLoadout = { ...DEFAULT_EQUIPMENT };
  if (!raw || typeof raw !== 'object') return result;
  const record = raw as Record<string, unknown>;
  for (const slot of EQUIP_SLOTS) {
    if (!(slot.id in record)) continue;
    const value = record[slot.id];
    if (typeof value === 'string' && isEquipId(value) && EQUIPMENT[value].slot === slot.id) {
      result[slot.id] = value;
    } else if (value === null || value === undefined || value === '') {
      result[slot.id] = null;
    }
  }
  return result;
}

export function equipHpBonus(loadout: EquipLoadout): number {
  let bonus = 0;
  for (const slot of EQUIP_SLOTS) {
    const id = loadout[slot.id];
    if (id) bonus += EQUIPMENT[id].hpBonus;
  }
  return bonus;
}

export interface EquipResult {
  ok: boolean;
  reason?: string;
  message?: string;
}

/** 从背包换上一件装备；原部位装备自动回到背包。 */
export function equipItem(state: RunState, itemId: EquipId): EquipResult {
  const def = EQUIPMENT[itemId];
  if (countItem(state.inventory, itemId) < 1) {
    return { ok: false, reason: `背包里没有【${def.name}】了` };
  }
  const slot = def.slot;
  const old = state.equipment[slot];
  if (old === itemId) {
    return { ok: false, reason: `已经穿着【${def.name}】了` };
  }
  if (!consumeItems(state.inventory, { [itemId]: 1 })) {
    return { ok: false, reason: `背包里没有【${def.name}】了` };
  }
  if (old) addItem(state.inventory, old, 1, 1, false);
  state.equipment[slot] = itemId;
  const bonus = def.hpBonus > 0 ? `，生命上限 +${def.hpBonus}` : '';
  return { ok: true, message: `已换上【${def.name}】（${def.slotLabel}）${bonus}` };
}

/** 卸下某部位装备并放回背包。 */
export function unequipSlot(state: RunState, slot: EquipSlot): EquipResult {
  const old = state.equipment[slot];
  if (!old) return { ok: false, reason: '这个部位没有穿戴装备' };
  addItem(state.inventory, old, 1, 1, false);
  state.equipment[slot] = null;
  const label = EQUIP_SLOTS.find((s) => s.id === slot)?.label ?? slot;
  return { ok: true, message: `已卸下${label}【${EQUIPMENT[old].name}】` };
}

export function equippedInSlot(state: Pick<RunState, 'equipment'>, slot: EquipSlot): EquipId | null {
  return state.equipment[slot] ?? null;
}

export function formatClock(time: number): string {
  const t = Math.max(0, Math.min(DAY_DURATION, time));
  let minutes: number;
  if (t < DUSK_START) {
    minutes = 8 * 60 + (t / DUSK_START) * 600;
  } else if (t < NIGHT_START) {
    minutes = 18 * 60 + ((t - DUSK_START) / (NIGHT_START - DUSK_START)) * 120;
  } else {
    minutes = 20 * 60 + ((t - NIGHT_START) / (DAY_DURATION - NIGHT_START)) * 240;
  }
  const h = Math.floor(minutes / 60);
  const m = Math.floor(minutes % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function getPhase(time: number): Phase {
  if (time < DUSK_START) return 'day';
  if (time < NIGHT_START) return 'dusk';
  return 'night';
}

export function getPhaseLabel(phase: Phase): string {
  if (phase === 'day') return '白昼';
  if (phase === 'dusk') return '黄昏';
  return '夜晚';
}

export function timeToNextPhase(time: number): { phase: Phase; seconds: number } {
  const phase = getPhase(time);
  if (phase === 'day') return { phase: 'dusk', seconds: DUSK_START - time };
  if (phase === 'dusk') return { phase: 'night', seconds: NIGHT_START - time };
  return { phase: 'day', seconds: DAY_DURATION - time };
}

export function createDraft(
  rawName: string,
  seed: number = randomSeed(),
  playerId?: string,
): Draft {
  const trimmed = rawName.trim().replace(/\s+/g, ' ').slice(0, 12);
  const isJiangTian = trimmed === '江天';
  const idRng = rngFrom(seed, 'player-id');
  const id = playerId ?? String(randInt(idRng, 1000, 9999));
  const rng = rngFrom(seed, 'draft', id);
  let talent: TalentId;
  if (isJiangTian) {
    talent = 'copy';
  } else {
    talent = TALENT_IDS[Math.floor(rng() * TALENT_IDS.length)];
  }
  const trait: TraitId = TRAIT_IDS[Math.floor(rng() * TRAIT_IDS.length)];
  return {
    seed,
    rerollCount: 0,
    name: trimmed || `无名岛主`,
    playerId: id,
    talent,
    trait,
    easterEgg: isJiangTian,
    createdAt: Date.now(),
  };
}

export function rerollDraft(draft: Draft): Draft {
  if (draft.easterEgg) return draft;
  const rerollCount = draft.rerollCount + 1;
  const rng = rngFrom(draft.seed, 'reroll', rerollCount);
  const otherTalents = TALENT_IDS.filter((t) => t !== draft.talent);
  const otherTraits = TRAIT_IDS.filter((t) => t !== draft.trait);
  return {
    ...draft,
    rerollCount,
    talent: otherTalents[Math.floor(rng() * otherTalents.length)],
    trait: otherTraits[Math.floor(rng() * otherTraits.length)],
  };
}

export function createRunState(draft: Draft): RunState {
  const inventory: Record<string, number> = {};
  for (const [id, qty] of Object.entries(START_INVENTORY) as [ItemId, number][]) {
    addItem(inventory, id, qty, 1, false);
  }
  if (draft.trait === 'spring') addItem(inventory, 'water', 3, 1, false);
  return {
    version: 1,
    seed: draft.seed,
    name: draft.name,
    playerId: draft.playerId,
    talent: draft.talent,
    trait: draft.trait,
    easterEgg: draft.easterEgg,
    rerollUsed: draft.rerollCount > 0,
    day: 1,
    time: 0,
    coins: START_COINS,
    inventory,
    equipment: { ...DEFAULT_EQUIPMENT },
    buildings: [],
    nextBuildingId: 1,
    coreHp: CORE.maxHp,
    coreMaxHp: CORE.maxHp,
    lvbuOwned: false,
    casts: 0,
    catches: 0,
    perfectCatches: 0,
    copiesUsed: 0,
    buildCount: 0,
    dayWaveSpawned: false,
    dayWaveCleared: false,
    firstFreeBuildUsed: false,
    day1Cleared: false,
    copyReadyAt: 0,
    rodCopyTimer: 0,
    lastSavedAt: Date.now(),
    lastDefense: null,
    totalKills: 0,
    wavesCleared: 0,
  };
}

export function buildCostFor(
  state: Pick<RunState, 'talent' | 'firstFreeBuildUsed'>,
  type: BuildingType,
): Partial<Record<ItemId, number>> {
  const def = BUILDINGS[type];
  if (state.talent === 'craft' && !state.firstFreeBuildUsed) return {};
  const result: Partial<Record<ItemId, number>> = {};
  for (const [id, qty] of Object.entries(def.cost) as [ItemId, number][]) {
    result[id] = state.talent === 'craft' ? Math.ceil(qty * 0.8) : qty;
  }
  return result;
}

export function coreRectPx(): Rect {
  const x = ISLAND.x + CORE.col * ISLAND.tile;
  const y = ISLAND.y + CORE.row * ISLAND.tile;
  const w = CORE.w * ISLAND.tile;
  const h = CORE.h * ISLAND.tile;
  return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
}

export function rectForBuilding(type: BuildingType, col: number, row: number): Rect {
  const size = BUILDINGS[type].size;
  const x = ISLAND.x + col * ISLAND.tile;
  const y = ISLAND.y + row * ISLAND.tile;
  const w = size * ISLAND.tile;
  const h = size * ISLAND.tile;
  return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
}

export function buildingRectPx(b: Pick<BuildingInstance, 'type' | 'col' | 'row'>): Rect {
  return rectForBuilding(b.type, b.col, b.row);
}

function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function isAreaFree(
  col: number,
  row: number,
  size: number,
  state: RunState,
  ignoreBuildingId?: number,
): boolean {
  if (col < 0 || row < 0 || col + size > ISLAND.cols || row + size > ISLAND.rows) return false;
  const normalized: Rect = {
    x: ISLAND.x + col * ISLAND.tile,
    y: ISLAND.y + row * ISLAND.tile,
    w: size * ISLAND.tile,
    h: size * ISLAND.tile,
    cx: 0,
    cy: 0,
  };
  if (rectsOverlap(normalized, coreRectPx())) return false;
  for (const b of state.buildings) {
    if (b.hp <= 0) continue;
    if (ignoreBuildingId !== undefined && b.id === ignoreBuildingId) continue;
    if (rectsOverlap(normalized, buildingRectPx(b))) return false;
  }
  return true;
}

export function countBuildings(state: Pick<RunState, 'buildings'>, type: BuildingType): number {
  return state.buildings.filter((b) => b.type === type && b.hp > 0).length;
}

export function canPlaceBuilding(state: RunState, type: BuildingType, col: number, row: number): boolean {
  const def = BUILDINGS[type];
  if (countBuildings(state, type) >= def.maxCount) return false;
  return isAreaFree(col, row, def.size, state);
}

export type PlaceResult =
  | { ok: true; building: BuildingInstance }
  | { ok: false; reason: string };

export function placeBuilding(
  state: RunState,
  type: BuildingType,
  col: number,
  row: number,
): PlaceResult {
  if (countBuildings(state, type) >= BUILDINGS[type].maxCount) {
    return { ok: false, reason: `${BUILDINGS[type].name}已达数量上限` };
  }
  if (!isAreaFree(col, row, BUILDINGS[type].size, state)) {
    return { ok: false, reason: '这里放不下，请换一块空地' };
  }
  const cost = buildCostFor(state, type);
  if (!canAfford(state.inventory, cost)) {
    return { ok: false, reason: '材料不足' };
  }
  consumeItems(state.inventory, cost);
  if (state.talent === 'craft' && !state.firstFreeBuildUsed) {
    state.firstFreeBuildUsed = true;
  }
  const def = BUILDINGS[type];
  const building: BuildingInstance = {
    id: state.nextBuildingId,
    type,
    col,
    row,
    hp: def.maxHp,
    maxHp: def.maxHp,
    timer: 0,
  };
  state.nextBuildingId += 1;
  state.buildings.push(building);
  state.buildCount += 1;
  return { ok: true, building };
}

export function hasBuilding(state: Pick<RunState, 'buildings'>, type: BuildingType): boolean {
  return state.buildings.some((b) => b.type === type && b.hp > 0);
}

export type MoveResult =
  | { ok: true; building: BuildingInstance; unchanged: boolean }
  | { ok: false; reason: string };

export function canMoveBuilding(state: RunState, id: number, col: number, row: number): boolean {
  const b = state.buildings.find((x) => x.id === id && x.hp > 0);
  if (!b) return false;
  return isAreaFree(col, row, BUILDINGS[b.type].size, state, b.id);
}

export function moveBuilding(state: RunState, id: number, col: number, row: number): MoveResult {
  const b = state.buildings.find((x) => x.id === id && x.hp > 0);
  if (!b) return { ok: false, reason: '没有找到这座建筑' };
  const size = BUILDINGS[b.type].size;
  if (col < 0 || row < 0 || col + size > ISLAND.cols || row + size > ISLAND.rows) {
    return { ok: false, reason: '超出小岛范围' };
  }
  if (!isAreaFree(col, row, size, state, b.id)) {
    return { ok: false, reason: '这里放不下，请换一块空地' };
  }
  if (b.col === col && b.row === row) return { ok: true, building: b, unchanged: true };
  b.col = col;
  b.row = row;
  return { ok: true, building: b, unchanged: false };
}

export interface CopyResult {
  ok: boolean;
  reason?: string;
  message?: string;
  cooldownMs?: number;
}

export function copyCooldownLeft(state: Pick<RunState, 'copyReadyAt'>, now: number): number {
  return Math.max(0, state.copyReadyAt - now);
}

export function copyItemStack(state: RunState, key: string, now: number): CopyResult {
  if (state.talent !== 'copy') return { ok: false, reason: '只有【无限复制】天赋可以使用复印台' };
  const left = copyCooldownLeft(state, now);
  if (left > 0) return { ok: false, reason: `复印台冷却中（${Math.ceil(left / 1000)} 秒）` };
  const parsed = parseStackKey(key);
  if (!parsed) return { ok: false, reason: '没有可复制的物品' };
  const qty = state.inventory[key] ?? 0;
  const def = ITEMS[parsed.id];
  if (qty <= 0 || !def.copyable) return { ok: false, reason: '该物品不可复制' };

  if (parsed.id === 'rod') {
    addItem(state.inventory, 'rod_copy', 1, 1, false);
    state.copyReadyAt = now + COPY_COOLDOWN_MS;
    state.copiesUsed += 1;
    return {
      ok: true,
      cooldownMs: COPY_COOLDOWN_MS,
      message: `复印钓竿 +1：每 45 秒自动钓上 1 条云海鱼`,
    };
  }

  const newQuality = Math.max(0, parsed.quality - 1);
  addItem(state.inventory, parsed.id, qty, newQuality, true);
  state.copyReadyAt = now + COPY_COOLDOWN_MS;
  state.copiesUsed += 1;
  return {
    ok: true,
    cooldownMs: COPY_COOLDOWN_MS,
    message: `复印成功：${def.name} ×${qty}（${QUALITIES[newQuality].name}·复印）`,
  };
}

export function consumeOneForEat(state: RunState, id: ItemId): boolean {
  return consumeItems(state.inventory, { [id]: 1 });
}

export interface WaveSpec {
  count: number;
  hp: number;
  dmg: number;
  speed: number;
  withLvbu: boolean;
}

export function getWaveSpec(state: Pick<RunState, 'day' | 'lvbuOwned'>): WaveSpec {
  const dayIndex = Math.max(0, state.day - 1);
  if (!state.lvbuOwned) {
    return { count: 2, hp: 44, dmg: 8, speed: 38, withLvbu: false };
  }
  return {
    count: 3 + dayIndex,
    hp: 60 + dayIndex * 14,
    dmg: 10 + dayIndex * 2,
    speed: 42 + dayIndex * 1.5,
    withLvbu: true,
  };
}

export interface MorningReport {
  day: number;
  gains: { id: ItemId; qty: number; reason: string }[];
}

export function startNextDay(state: RunState): MorningReport {
  state.day += 1;
  state.time = 0;
  state.dayWaveSpawned = false;
  state.dayWaveCleared = false;
  state.lastDefense = null;
  state.coreHp = state.coreMaxHp;
  state.buildings = state.buildings.filter((b) => b.hp > 0);
  for (const b of state.buildings) {
    b.hp = Math.min(b.maxHp, b.hp + Math.ceil(b.maxHp * 0.3));
  }
  const gains: MorningReport['gains'] = [];
  if (state.trait === 'spring') {
    addItem(state.inventory, 'water', 2, 1, false);
    gains.push({ id: 'water', qty: 2, reason: '灵泉涌动' });
  }
  if (hasBuilding(state, 'warehouse')) {
    addItem(state.inventory, 'wood', 2, 1, false);
    addItem(state.inventory, 'stone', 2, 1, false);
    gains.push({ id: 'wood', qty: 2, reason: '仓库补给' });
    gains.push({ id: 'stone', qty: 2, reason: '仓库补给' });
  }
  return { day: state.day, gains };
}

export function talentName(id: TalentId): string {
  return TALENTS[id].name;
}

export function traitName(id: TraitId): string {
  return TRAITS[id].name;
}

export function islandCellAt(x: number, y: number): { col: number; row: number } | null {
  const col = Math.floor((x - ISLAND.x) / ISLAND.tile);
  const row = Math.floor((y - ISLAND.y) / ISLAND.tile);
  if (col < 0 || row < 0 || col >= ISLAND.cols || row >= ISLAND.rows) return null;
  return { col, row };
}

export function isInsideIsland(x: number, y: number, margin = 0): boolean {
  return (
    x >= ISLAND_BOUNDS.left + margin &&
    x <= ISLAND_BOUNDS.right - margin &&
    y >= ISLAND_BOUNDS.top + margin &&
    y <= ISLAND_BOUNDS.bottom - margin
  );
}

export function clampToIsland(x: number, y: number, margin = 8): { x: number; y: number } {
  return {
    x: Math.max(ISLAND_BOUNDS.left + margin, Math.min(ISLAND_BOUNDS.right - margin, x)),
    y: Math.max(ISLAND_BOUNDS.top + margin, Math.min(ISLAND_BOUNDS.bottom - margin, y)),
  };
}
