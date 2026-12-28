import { CORE, SAVE_VERSION } from './data';
import { normalizeEquipment } from './logic';
import type { Draft, RunState } from './types';

export const RUN_KEY = 'yunshang_m1_save_v1';
export const DRAFT_KEY = 'yunshang_m1_draft_v1';

function storageAvailable(): boolean {
  try {
    return typeof localStorage !== 'undefined';
  } catch {
    return false;
  }
}

function readJson<T>(key: string): T | null {
  try {
    if (!storageAvailable()) return null;
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): boolean {
  try {
    if (!storageAvailable()) return false;
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function removeKey(key: string): void {
  try {
    if (storageAvailable()) localStorage.removeItem(key);
  } catch {
    // ignore storage failures (private mode / disabled storage)
  }
}

export function saveDraft(draft: Draft): boolean {
  return writeJson(DRAFT_KEY, draft);
}

export function loadDraft(): Draft | null {
  const draft = readJson<Draft>(DRAFT_KEY);
  if (!draft || typeof draft !== 'object') return null;
  if (typeof draft.seed !== 'number' || typeof draft.name !== 'string') return null;
  if (!draft.talent || !draft.trait) return null;
  return draft;
}

export function clearDraft(): void {
  removeKey(DRAFT_KEY);
}

export function saveRun(state: RunState): boolean {
  state.lastSavedAt = Date.now();
  return writeJson(RUN_KEY, state);
}

function sanitizeRun(raw: RunState): RunState | null {
  if (!raw || typeof raw !== 'object' || raw.version !== SAVE_VERSION) return null;
  if (typeof raw.day !== 'number' || typeof raw.time !== 'number') return null;
  if (!raw.inventory || typeof raw.inventory !== 'object') return null;
  const state: RunState = {
    ...raw,
    equipment: normalizeEquipment(raw.equipment),
    buildings: Array.isArray(raw.buildings) ? raw.buildings : [],
    coreMaxHp: raw.coreMaxHp || CORE.maxHp,
    coreHp: Math.max(1, raw.coreHp ?? CORE.maxHp),
  };
  // 中途退出战斗：不保留半截波次，入夜后重新迎战。
  if (state.dayWaveSpawned && !state.dayWaveCleared) {
    state.dayWaveSpawned = false;
    state.lastDefense = null;
    state.coreHp = Math.max(state.coreHp, Math.ceil(state.coreMaxHp * 0.5));
  }
  return state;
}

export function loadRun(): RunState | null {
  const raw = readJson<RunState>(RUN_KEY);
  if (!raw) return null;
  return sanitizeRun(raw);
}

export function clearRun(): void {
  removeKey(RUN_KEY);
}

export function hasSave(): boolean {
  return loadRun() !== null;
}
