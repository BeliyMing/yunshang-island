import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_EQUIPMENT, SAVE_VERSION } from '../src/game/data';
import { createDraft, createRunState } from '../src/game/logic';
import {
  DRAFT_KEY,
  RUN_KEY,
  clearDraft,
  clearRun,
  hasSave,
  loadDraft,
  loadRun,
  saveDraft,
  saveRun,
} from '../src/game/save';

class MemoryStorage {
  private data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.has(key) ? (this.data.get(key) as string) : null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, String(value));
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
  clear(): void {
    this.data.clear();
  }
  key(index: number): string | null {
    return [...this.data.keys()][index] ?? null;
  }
  get length(): number {
    return this.data.size;
  }
}

const storage = new MemoryStorage();
(globalThis as unknown as { localStorage: MemoryStorage }).localStorage = storage;

beforeEach(() => {
  storage.clear();
});

describe('存档与草稿', () => {
  it('草稿存读清', () => {
    expect(loadDraft()).toBeNull();
    const draft = createDraft('江天', 2026);
    expect(draft.easterEgg).toBe(true);
    expect(saveDraft(draft)).toBe(true);
    expect(loadDraft()).toEqual(draft);
    clearDraft();
    expect(loadDraft()).toBeNull();
  });

  it('坏草稿被 loadDraft 拒绝', () => {
    storage.setItem(DRAFT_KEY, '{"name":"x"}');
    expect(loadDraft()).toBeNull();
    storage.setItem(DRAFT_KEY, 'not json');
    expect(loadDraft()).toBeNull();
  });

  it('存档存读清：装备与库存原样保留', () => {
    expect(hasSave()).toBe(false);
    const state = createRunState(createDraft('云上阿青', 42, '4321'));
    state.equipment.top = 'eq_coat';
    state.equipment.hat = 'eq_hat';
    state.inventory['eq_hat|1|n'] = 0;
    delete state.inventory['eq_hat|1|n'];
    expect(saveRun(state)).toBe(true);
    expect(hasSave()).toBe(true);
    const loaded = loadRun();
    expect(loaded).not.toBeNull();
    expect(loaded?.name).toBe('云上阿青');
    expect(loaded?.equipment).toEqual({ top: 'eq_coat', bottom: 'eq_shorts', hat: 'eq_hat', trinket: null });
    expect(loaded?.coins).toBe(state.coins);
    expect(loaded?.inventory).toEqual(state.inventory);
    clearRun();
    expect(loadRun()).toBeNull();
  });

  it('旧档缺 equipment 时补默认衣装，非法装备值被过滤', () => {
    const state = createRunState(createDraft('旧档岛主', 7, '1000'));
    const raw = JSON.parse(JSON.stringify(state)) as Record<string, unknown>;
    delete raw.equipment;
    storage.setItem(RUN_KEY, JSON.stringify(raw));
    const loaded = loadRun();
    expect(loaded?.equipment).toEqual(DEFAULT_EQUIPMENT);

    raw.equipment = { top: 'eq_raincoat', bottom: 'eq_hat', hat: 'eq_hat', trinket: 'bogus' };
    storage.setItem(RUN_KEY, JSON.stringify(raw));
    expect(loadRun()?.equipment).toEqual({
      top: 'eq_raincoat',
      bottom: 'eq_shorts',
      hat: 'eq_hat',
      trinket: null,
    });
  });

  it('版本不符或缺少关键字段的存档被拒绝', () => {
    const state = createRunState(createDraft('坏人', 8, '1001'));
    storage.setItem(RUN_KEY, JSON.stringify({ ...state, version: SAVE_VERSION + 1 }));
    expect(loadRun()).toBeNull();
    storage.setItem(RUN_KEY, JSON.stringify({ ...state, inventory: null }));
    expect(loadRun()).toBeNull();
    storage.setItem(RUN_KEY, '{broken');
    expect(loadRun()).toBeNull();
  });

  it('战斗中退出的存档：重置半截波次并保住至少一半岛心', () => {
    const state = createRunState(createDraft('夜战岛主', 9, '1002'));
    state.day = 1;
    state.time = 860;
    state.dayWaveSpawned = true;
    state.dayWaveCleared = false;
    state.lastDefense = 'lose';
    state.coreHp = 50;
    saveRun(state);
    const loaded = loadRun();
    expect(loaded?.dayWaveSpawned).toBe(false);
    expect(loaded?.dayWaveCleared).toBe(false);
    expect(loaded?.lastDefense).toBeNull();
    expect(loaded?.coreHp).toBe(Math.ceil(loaded!.coreMaxHp * 0.5));
  });

  it('已打完的夜战不会被重置', () => {
    const state = createRunState(createDraft('守夜岛主', 10, '1003'));
    state.day = 1;
    state.time = 900;
    state.dayWaveSpawned = true;
    state.dayWaveCleared = true;
    state.lastDefense = 'win';
    state.coreHp = 420;
    saveRun(state);
    const loaded = loadRun();
    expect(loaded?.dayWaveSpawned).toBe(true);
    expect(loaded?.dayWaveCleared).toBe(true);
    expect(loaded?.lastDefense).toBe('win');
    expect(loaded?.coreHp).toBe(420);
  });
});
