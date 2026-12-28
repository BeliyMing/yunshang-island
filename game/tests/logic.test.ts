import { describe, expect, it } from 'vitest';
import {
  BUILDINGS,
  COPY_COOLDOWN_MS,
  DAY_DURATION,
  DEFAULT_EQUIPMENT,
  DUSK_START,
  EQUIPMENT,
  ITEMS,
  NIGHT_START,
  QUALITIES,
  START_COINS,
  START_INVENTORY,
  TALENT_IDS,
  TRAIT_IDS,
} from '../src/game/data';
import {
  addItem,
  buildCostFor,
  canMoveBuilding,
  canPlaceBuilding,
  consumeItems,
  copyCooldownLeft,
  copyItemStack,
  countItem,
  createDraft,
  createRunState,
  equipHpBonus,
  equipItem,
  equippedInSlot,
  formatClock,
  getPhase,
  getPhaseLabel,
  getWaveSpec,
  hasBuilding,
  listStacks,
  moveBuilding,
  normalizeEquipment,
  parseStackKey,
  placeBuilding,
  rerollDraft,
  sellPrice,
  stackKey,
  startNextDay,
  unequipSlot,
} from '../src/game/logic';
import type { Draft, RunState } from '../src/game/types';

function makeState(name = '测试岛主', seed = 12345): RunState {
  return createRunState(createDraft(name, seed, '4321'));
}

function makeTalentState(talent: RunState['talent'], trait: RunState['trait'] = 'rainbow'): RunState {
  const draft: Draft = { ...createDraft('测试岛主', 2024, '4321'), talent, trait };
  return createRunState(draft);
}

describe('抽签与命运', () => {
  it('江天名字必出无限复制且不可重抽', () => {
    for (const seed of [1, 2, 3, 99, 2024]) {
      const draft = createDraft('  江天  ', seed);
      expect(draft.name).toBe('江天');
      expect(draft.talent).toBe('copy');
      expect(draft.easterEgg).toBe(true);
      expect(draft.playerId).toMatch(/^\d{4}$/);
      const rerolled = rerollDraft(draft);
      expect(rerolled.talent).toBe('copy');
      expect(rerolled.rerollCount).toBe(0);
    }
  });

  it('普通名字随机天赋与特质，重抽必定不同且只累计一次', () => {
    const seenTalents = new Set<string>();
    const seenTraits = new Set<string>();
    for (let seed = 1; seed <= 40; seed += 1) {
      const draft = createDraft('云上阿青', seed);
      expect(draft.easterEgg).toBe(false);
      expect(draft.name).toBe('云上阿青');
      expect(TALENT_IDS).toContain(draft.talent);
      expect(TRAIT_IDS).toContain(draft.trait);
      expect(draft.rerollCount).toBe(0);
      seenTalents.add(draft.talent);
      seenTraits.add(draft.trait);
      const rerolled = rerollDraft(draft);
      expect(rerolled.rerollCount).toBe(1);
      expect(rerolled.talent).not.toBe(draft.talent);
      expect(rerolled.trait).not.toBe(draft.trait);
      expect(TALENT_IDS).toContain(rerolled.talent);
      expect(TRAIT_IDS).toContain(rerolled.trait);
      expect(rerolled.playerId).toBe(draft.playerId);
      expect(rerolled.seed).toBe(draft.seed);
    }
    expect(seenTalents.size).toBe(TALENT_IDS.length);
    expect(seenTraits.size).toBe(TRAIT_IDS.length);
  });

  it('空名字回退为无名岛主，玩家编号 4 位数字', () => {
    const draft = createDraft('   ', 777);
    expect(draft.name).toBe('无名岛主');
    expect(draft.playerId).toMatch(/^\d{4}$/);
    expect(Number(draft.playerId)).toBeGreaterThanOrEqual(1000);
    expect(Number(draft.playerId)).toBeLessThanOrEqual(9999);
  });
});

describe('初始状态与装备', () => {
  it('初始库存、云币与默认衣装', () => {
    const state = makeState();
    expect(state.coins).toBe(START_COINS);
    expect(state.day).toBe(1);
    expect(state.time).toBe(0);
    expect(state.equipment).toEqual(DEFAULT_EQUIPMENT);
    expect(state.equipment).toEqual({ top: 'eq_tunic', bottom: 'eq_shorts', hat: null, trinket: null });
    for (const [id, qty] of Object.entries(START_INVENTORY)) {
      expect(countItem(state.inventory, id as keyof typeof ITEMS)).toBe(qty);
    }
    expect(countItem(state.inventory, 'water')).toBe(3);
    expect(state.coreHp).toBe(state.coreMaxHp);
    expect(state.lvbuOwned).toBe(false);
  });

  it('灵泉特质开局多 3 份清水', () => {
    const draft: Draft = { ...createDraft('灵泉岛主', 42, '1111'), trait: 'spring' };
    const state = createRunState(draft);
    expect(countItem(state.inventory, 'water')).toBe(6);
  });

  it('equipItem 换装：旧装备回背包、新装备离开背包、生命上限随之变化', () => {
    const state = makeState();
    expect(equipHpBonus(state.equipment)).toBe(0);
    const res = equipItem(state, 'eq_coat');
    expect(res.ok).toBe(true);
    expect(res.message).toContain('云棉外套');
    expect(equippedInSlot(state, 'top')).toBe('eq_coat');
    expect(countItem(state.inventory, 'eq_coat')).toBe(0);
    expect(countItem(state.inventory, 'eq_tunic')).toBe(1);
    expect(equipHpBonus(state.equipment)).toBe(EQUIPMENT.eq_coat.hpBonus);
    // 重复穿同一件拒绝
    expect(equipItem(state, 'eq_coat').ok).toBe(false);
    // 背包里没有的拒绝
    expect(equipItem(state, 'eq_shorts').ok).toBe(false);
  });

  it('四部位穿戴加成叠加、卸下回背包', () => {
    const state = makeState();
    expect(equipItem(state, 'eq_coat').ok).toBe(true);
    expect(equipItem(state, 'eq_pants').ok).toBe(true);
    expect(equipItem(state, 'eq_hat').ok).toBe(true);
    expect(equipItem(state, 'eq_pendant').ok).toBe(true);
    const expected =
      EQUIPMENT.eq_coat.hpBonus +
      EQUIPMENT.eq_pants.hpBonus +
      EQUIPMENT.eq_hat.hpBonus +
      EQUIPMENT.eq_pendant.hpBonus;
    expect(expected).toBeGreaterThan(0);
    expect(equipHpBonus(state.equipment)).toBe(expected);
    expect(countItem(state.inventory, 'eq_shorts')).toBe(1);
    const off = unequipSlot(state, 'hat');
    expect(off.ok).toBe(true);
    expect(equippedInSlot(state, 'hat')).toBeNull();
    expect(countItem(state.inventory, 'eq_hat')).toBe(1);
    expect(equipHpBonus(state.equipment)).toBe(expected - EQUIPMENT.eq_hat.hpBonus);
    // 空部位不能再卸
    expect(unequipSlot(state, 'hat').ok).toBe(false);
  });

  it('normalizeEquipment 兜底旧档与非法值', () => {
    expect(normalizeEquipment(undefined)).toEqual(DEFAULT_EQUIPMENT);
    expect(normalizeEquipment({ top: 'not-a-thing', bottom: 'eq_hat', hat: null })).toEqual({
      top: 'eq_tunic',
      bottom: 'eq_shorts',
      hat: null,
      trinket: null,
    });
    expect(normalizeEquipment({ top: 'eq_raincoat', hat: 'eq_hat', trinket: 'eq_pendant' })).toEqual({
      top: 'eq_raincoat',
      bottom: 'eq_shorts',
      hat: 'eq_hat',
      trinket: 'eq_pendant',
    });
  });

  it('装备在物品表里不可出售不可复印', () => {
    for (const id of ['eq_tunic', 'eq_coat', 'eq_raincoat', 'eq_shorts', 'eq_pants', 'eq_hat', 'eq_pendant'] as const) {
      expect(ITEMS[id].sellable).toBe(false);
      expect(ITEMS[id].copyable).toBe(false);
      expect(EQUIPMENT[id].slot).toBeTruthy();
    }
  });
});

describe('背包、消耗与售价', () => {
  it('stackKey / parseStackKey 往返', () => {
    const key = stackKey('fish', 2, true);
    expect(key).toBe('fish|2|c');
    expect(parseStackKey(key)).toEqual({ id: 'fish', quality: 2, copied: true });
    expect(parseStackKey('fake|1|n')).toBeNull();
  });

  it('consumeItems 优先低品质，同品质优先复印品，保留正价货', () => {
    const inv: Record<string, number> = {};
    addItem(inv, 'fish', 2, 2, false);
    addItem(inv, 'fish', 2, 1, false);
    addItem(inv, 'fish', 2, 1, true);
    expect(listStacks(inv)).toHaveLength(3);
    expect(consumeItems(inv, { fish: 1 })).toBe(true);
    expect(inv['fish|1|c']).toBe(1);
    expect(inv['fish|1|n']).toBe(2);
    expect(inv['fish|2|n']).toBe(2);
    expect(consumeItems(inv, { fish: 2 })).toBe(true);
    expect(inv['fish|1|c']).toBeUndefined();
    expect(inv['fish|1|n']).toBe(1);
    expect(inv['fish|2|n']).toBe(2);
    expect(consumeItems(inv, { fish: 99 })).toBe(false);
    expect(inv['fish|2|n']).toBe(2);
  });

  it('listStacks 按物品顺序、品质降序、正品优先排序', () => {
    const inv: Record<string, number> = {};
    addItem(inv, 'fish', 1, 1, true);
    addItem(inv, 'fish', 1, 3, false);
    addItem(inv, 'wood', 1, 1, false);
    const stacks = listStacks(inv);
    expect(stacks.map((s) => s.key)).toEqual(['wood|1|n', 'fish|3|n', 'fish|1|c']);
  });

  it('sellPrice：品质倍率、复印 ×0.7、仓库 +15%', () => {
    const state = makeState();
    const base = ITEMS.fish.basePrice;
    expect(sellPrice(state, { id: 'fish', quality: 1, copied: false })).toBe(base);
    expect(sellPrice(state, { id: 'fish', quality: 3, copied: false })).toBe(
      Math.floor(base * QUALITIES[3].mult),
    );
    expect(sellPrice(state, { id: 'fish', quality: 1, copied: true })).toBe(
      Math.floor(base * 0.7),
    );
    state.buildings.push({
      id: 1,
      type: 'warehouse',
      col: 0,
      row: 0,
      hp: 180,
      maxHp: 180,
      timer: 0,
    });
    expect(sellPrice(state, { id: 'fish', quality: 1, copied: false })).toBe(
      Math.floor(base * 1.15),
    );
    expect(sellPrice(state, { id: 'eq_coat', quality: 1, copied: false })).toBe(0);
    expect(sellPrice(state, { id: 'rod', quality: 1, copied: false })).toBe(0);
  });
});

describe('建造', () => {
  it('普通天赋按原价扣料，天工开物 -20% 向上取整且首座免费', () => {
    const normal = makeTalentState('angler');
    expect(buildCostFor(normal, 'dock')).toEqual(BUILDINGS.dock.cost);
    const r1 = placeBuilding(normal, 'dock', 0, 0);
    expect(r1.ok).toBe(true);
    expect(countItem(normal.inventory, 'wood')).toBe(START_INVENTORY.wood! - 6);
    expect(countItem(normal.inventory, 'stone')).toBe(START_INVENTORY.stone! - 4);
    expect(normal.buildCount).toBe(1);

    const craft = makeTalentState('craft');
    expect(buildCostFor(craft, 'dock')).toEqual({});
    expect(buildCostFor(craft, 'kitchen')).toEqual({});
    craft.firstFreeBuildUsed = true;
    expect(buildCostFor(craft, 'dock')).toEqual({ wood: 5, stone: 4 });
    expect(buildCostFor(craft, 'kitchen')).toEqual({ wood: 8, stone: 4 });
    expect(buildCostFor(craft, 'warehouse')).toEqual({ wood: 10, stone: 7 });
    expect(buildCostFor(craft, 'tower')).toEqual({ wood: 7, stone: 8 });
    craft.firstFreeBuildUsed = false;
    const beforeWood = countItem(craft.inventory, 'wood');
    const beforeStone = countItem(craft.inventory, 'stone');
    const free = placeBuilding(craft, 'kitchen', 0, 0);
    expect(free.ok).toBe(true);
    expect(craft.firstFreeBuildUsed).toBe(true);
    expect(countItem(craft.inventory, 'wood')).toBe(beforeWood);
    expect(countItem(craft.inventory, 'stone')).toBe(beforeStone);
    expect(buildCostFor(craft, 'dock')).toEqual({ wood: 5, stone: 4 });
    const paid = placeBuilding(craft, 'dock', 0, 0);
    expect(paid.ok).toBe(false); // 被厨房占住
    const paid2 = placeBuilding(craft, 'dock', 0, 3);
    expect(paid2.ok).toBe(true);
    expect(countItem(craft.inventory, 'wood')).toBe(beforeWood - 5);
    expect(countItem(craft.inventory, 'stone')).toBe(beforeStone - 4);
  });

  it('越界、压岛心、重叠与数量上限都被拒绝', () => {
    const state = makeTalentState('angler');
    addItem(state.inventory, 'wood', 200, 1, false);
    addItem(state.inventory, 'stone', 200, 1, false);
    expect(canPlaceBuilding(state, 'dock', 0, 0)).toBe(true);
    expect(canPlaceBuilding(state, 'dock', 2, 2)).toBe(false); // 岛心
    expect(canPlaceBuilding(state, 'kitchen', 7, 7)).toBe(false); // 越界
    expect(canPlaceBuilding(state, 'dock', -1, 0)).toBe(false);
    expect(placeBuilding(state, 'dock', 2, 2).ok).toBe(false);
    expect(placeBuilding(state, 'dock', 0, 0).ok).toBe(true);
    expect(placeBuilding(state, 'dock', 0, 0).ok).toBe(false); // 重叠
    expect(placeBuilding(state, 'dock', 0, 1).ok).toBe(true);
    expect(placeBuilding(state, 'dock', 0, 3).ok).toBe(true);
    expect(placeBuilding(state, 'dock', 1, 4).ok).toBe(false); // 上限 3
    expect(placeBuilding(state, 'kitchen', 5, 0).ok).toBe(true);
    expect(placeBuilding(state, 'kitchen', 5, 4).ok).toBe(false); // 厨房上限 1
    expect(hasBuilding(state, 'kitchen')).toBe(true);
    expect(hasBuilding(state, 'tower')).toBe(false);
    // 材料不足
    const poor = makeTalentState('angler');
    poor.inventory = {};
    const res = placeBuilding(poor, 'dock', 0, 0);
    expect(res.ok).toBe(false);
    expect(res.ok ? '' : res.reason).toContain('材料不足');
  });
});

describe('移动建筑', () => {
  function moveTestState(): RunState {
    const state = makeTalentState('angler');
    addItem(state.inventory, 'wood', 200, 1, false);
    addItem(state.inventory, 'stone', 200, 1, false);
    placeBuilding(state, 'dock', 0, 0);
    placeBuilding(state, 'kitchen', 5, 0);
    return state;
  }

  it('移动到空地成功且不消耗材料', () => {
    const state = moveTestState();
    const dock = state.buildings.find((b) => b.type === 'dock')!;
    const wood = countItem(state.inventory, 'wood');
    const stone = countItem(state.inventory, 'stone');
    expect(canMoveBuilding(state, dock.id, 1, 6)).toBe(true);
    const res = moveBuilding(state, dock.id, 1, 6);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.unchanged).toBe(false);
    expect(dock.col).toBe(1);
    expect(dock.row).toBe(6);
    expect(countItem(state.inventory, 'wood')).toBe(wood);
    expect(countItem(state.inventory, 'stone')).toBe(stone);
    expect(state.buildCount).toBe(2);
  });

  it('原地重放返回 unchanged 且位置不变', () => {
    const state = moveTestState();
    const dock = state.buildings.find((b) => b.type === 'dock')!;
    const res = moveBuilding(state, dock.id, 0, 0);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.unchanged).toBe(true);
    expect(dock.col).toBe(0);
    expect(dock.row).toBe(0);
  });

  it('越界、压岛心、压其他建筑被拒绝', () => {
    const state = moveTestState();
    const dock = state.buildings.find((b) => b.type === 'dock')!;
    const kitchen = state.buildings.find((b) => b.type === 'kitchen')!;
    expect(canMoveBuilding(state, dock.id, 8, 0)).toBe(false);
    expect(canMoveBuilding(state, dock.id, -1, 0)).toBe(false);
    expect(canMoveBuilding(state, dock.id, 2, 2)).toBe(false);
    expect(canMoveBuilding(state, dock.id, 5, 0)).toBe(false);
    expect(canMoveBuilding(state, kitchen.id, 5, 1)).toBe(true); // 2x2 贴岛心外沿
    expect(canMoveBuilding(state, kitchen.id, 3, 1)).toBe(false); // 2x2 压岛心
    expect(canMoveBuilding(state, kitchen.id, 7, 0)).toBe(false); // 2x2 越界
    const bad = moveBuilding(state, dock.id, 5, 0);
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.reason).toContain('放不下');
    expect(dock.col).toBe(0);
    expect(dock.row).toBe(0);
  });

  it('忽略自身原占格，不存在或已摧毁的建筑报错', () => {
    const state = moveTestState();
    const kitchen = state.buildings.find((b) => b.type === 'kitchen')!;
    // 2x2 从 (5,0) 挪到 (6,0)，与自身原区域重叠也应允许
    const res = moveBuilding(state, kitchen.id, 6, 0);
    expect(res.ok).toBe(true);
    expect(kitchen.col).toBe(6);
    expect(kitchen.row).toBe(0);
    const missing = moveBuilding(state, 9999, 0, 0);
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.reason).toContain('没有找到');
    kitchen.hp = 0;
    expect(canMoveBuilding(state, kitchen.id, 0, 4)).toBe(false);
    expect(moveBuilding(state, kitchen.id, 0, 4).ok).toBe(false);
  });
});

describe('复印台', () => {
  it('非无限复制天赋被拒绝', () => {
    const state = makeTalentState('angler');
    const res = copyItemStack(state, 'wood|1|n', 1000);
    expect(res.ok).toBe(false);
    expect(res.reason).toContain('无限复制');
  });

  it('复制资源：数量翻倍、品质降 1 档、带复印标记、进入冷却', () => {
    const state = makeTalentState('copy');
    state.inventory = {};
    addItem(state.inventory, 'wood', 3, 2, false);
    const res = copyItemStack(state, 'wood|2|n', 10_000);
    expect(res.ok).toBe(true);
    expect(res.cooldownMs).toBe(COPY_COOLDOWN_MS);
    expect(state.inventory['wood|2|n']).toBe(3);
    expect(state.inventory['wood|1|c']).toBe(3);
    expect(state.copiesUsed).toBe(1);
    expect(state.copyReadyAt).toBe(10_000 + COPY_COOLDOWN_MS);
    expect(copyCooldownLeft(state, 10_000 + 5000)).toBe(COPY_COOLDOWN_MS - 5000);
    const blocked = copyItemStack(state, 'wood|2|n', 20_000);
    expect(blocked.ok).toBe(false);
    expect(blocked.reason).toContain('冷却');
    const later = copyItemStack(state, 'wood|2|n', 10_000 + COPY_COOLDOWN_MS);
    expect(later.ok).toBe(true);
  });

  it('复印钓竿得到 rod_copy，空晶与装备不可复制', () => {
    const state = makeTalentState('copy');
    const rod = copyItemStack(state, 'rod|1|n', 1000);
    expect(rod.ok).toBe(true);
    expect(countItem(state.inventory, 'rod_copy')).toBe(1);
    expect(rod.message).toContain('复印钓竿');
    state.copyReadyAt = 0;
    const crystal = copyItemStack(state, 'crystal|1|n', 2000);
    expect(crystal.ok).toBe(false);
    state.copyReadyAt = 0;
    addItem(state.inventory, 'eq_coat', 1, 1, false);
    const equip = copyItemStack(state, 'eq_coat|1|n', 3000);
    expect(equip.ok).toBe(false);
  });
});

describe('时间与阶段', () => {
  it('时辰显示与阶段边界', () => {
    expect(formatClock(0)).toBe('08:00');
    expect(formatClock(360)).toBe('13:00');
    expect(formatClock(DUSK_START)).toBe('18:00');
    expect(formatClock(NIGHT_START)).toBe('20:00');
    expect(formatClock(DAY_DURATION)).toBe('24:00');
    expect(getPhase(0)).toBe('day');
    expect(getPhase(DUSK_START - 1)).toBe('day');
    expect(getPhase(DUSK_START)).toBe('dusk');
    expect(getPhase(NIGHT_START - 1)).toBe('dusk');
    expect(getPhase(NIGHT_START)).toBe('night');
    expect(getPhase(DAY_DURATION)).toBe('night');
    expect(getPhaseLabel('day')).toBe('白昼');
    expect(getPhaseLabel('dusk')).toBe('黄昏');
    expect(getPhaseLabel('night')).toBe('夜晚');
  });
});

describe('夜袭与次日清晨', () => {
  it('波次规格：无吕布固定 2 只，有吕布随天数成长', () => {
    const state = makeState();
    const noLvbu = getWaveSpec({ day: 1, lvbuOwned: false });
    expect(noLvbu).toMatchObject({ count: 2, hp: 44, dmg: 8, withLvbu: false });
    const day1 = getWaveSpec({ day: 1, lvbuOwned: true });
    expect(day1).toMatchObject({ count: 3, hp: 60, dmg: 10, withLvbu: true });
    const day3 = getWaveSpec({ day: 3, lvbuOwned: true });
    expect(day3.count).toBe(5);
    expect(day3.hp).toBe(88);
    expect(day3.dmg).toBe(14);
    expect(state.lvbuOwned).toBe(false);
  });

  it('startNextDay：天数推进、岛心回满、建筑修复 30%、灵泉与仓库补给、清掉被毁建筑', () => {
    const state: RunState = { ...makeState('江天', 3), talent: 'copy', trait: 'spring' };
    state.day = 1;
    state.time = 1000;
    state.dayWaveSpawned = true;
    state.dayWaveCleared = true;
    state.lastDefense = 'win';
    state.coreHp = 10;
    state.buildings = [
      { id: 1, type: 'dock', col: 0, row: 0, hp: 10, maxHp: 80, timer: 0 },
      { id: 2, type: 'kitchen', col: 0, row: 3, hp: 0, maxHp: 140, timer: 0 },
      { id: 3, type: 'warehouse', col: 5, row: 0, hp: 140, maxHp: 180, timer: 0 },
    ];
    const waterBefore = countItem(state.inventory, 'water');
    const woodBefore = countItem(state.inventory, 'wood');
    const stoneBefore = countItem(state.inventory, 'stone');
    const report = startNextDay(state);
    expect(report.day).toBe(2);
    expect(state.day).toBe(2);
    expect(state.time).toBe(0);
    expect(state.dayWaveSpawned).toBe(false);
    expect(state.dayWaveCleared).toBe(false);
    expect(state.lastDefense).toBeNull();
    expect(state.coreHp).toBe(state.coreMaxHp);
    expect(state.buildings.find((b) => b.id === 1)?.hp).toBe(10 + Math.ceil(80 * 0.3));
    expect(state.buildings.find((b) => b.id === 3)?.hp).toBe(Math.min(180, 140 + Math.ceil(180 * 0.3)));
    expect(state.buildings.some((b) => b.id === 2)).toBe(false);
    expect(countItem(state.inventory, 'water')).toBe(waterBefore + 2);
    expect(countItem(state.inventory, 'wood')).toBe(woodBefore + 2);
    expect(countItem(state.inventory, 'stone')).toBe(stoneBefore + 2);
    expect(report.gains.some((g) => g.reason === '灵泉涌动')).toBe(true);
    expect(report.gains.filter((g) => g.reason === '仓库补给').length).toBe(2);
  });

  it('无灵泉无仓库的清晨没有额外补给', () => {
    const state = makeTalentState('angler', 'rainbow');
    state.inventory = {};
    const report = startNextDay(state);
    expect(report.gains).toEqual([]);
    expect(state.day).toBe(2);
    expect(state.buildings).toEqual([]);
  });
});
