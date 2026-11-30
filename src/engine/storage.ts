import type { MetaSaveData, RunState } from '../types/game';

const RUN_STORAGE_KEY = 'million_encore_active_run_v1';
const META_STORAGE_KEY = 'million_encore_meta_v1';

export const DEFAULT_META: MetaSaveData = {
  millionMixUnlocked: false,
  seenIdols: [],
  triggeredUnits: [],
  seenRelics: [],
  seenCards: [],
  defeatedEnemies: [],
  clearedNormalCount: 0,
  clearedMMCount: 0,
};

function hasStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

export function loadActiveRun(): RunState | null {
  if (!hasStorage()) return null;
  try {
    const raw = window.localStorage.getItem(RUN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RunState;
    if (!parsed || !parsed.map || !parsed.roster || !Array.isArray(parsed.activeOrder)) {
      return null;
    }
    if (!parsed.stats) {
      parsed.stats = {
        battlesWon: 0,
        totalTurns: 0,
        enemiesDefeated: 0,
        resonancesTriggered: 0,
        ultimatesUsed: 0,
      };
    }
    if (!parsed.seenStoryIds) {
      parsed.seenStoryIds = [];
    }
    if (typeof parsed.spentGoldThisRun !== 'number') {
      parsed.spentGoldThisRun = 0;
    }
    if (!Array.isArray(parsed.pocketCards)) {
      parsed.pocketCards = [];
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveActiveRun(run: RunState): void {
  if (!hasStorage()) return;
  try {
    window.localStorage.setItem(RUN_STORAGE_KEY, JSON.stringify({ ...run, updatedAt: Date.now() }));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function clearActiveRun(): void {
  if (!hasStorage()) return;
  try {
    window.localStorage.removeItem(RUN_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function loadMetaSave(): MetaSaveData {
  if (!hasStorage()) return { ...DEFAULT_META };
  try {
    const raw = window.localStorage.getItem(META_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_META };
    const parsed = JSON.parse(raw) as Partial<MetaSaveData>;
    return {
      millionMixUnlocked: Boolean(parsed.millionMixUnlocked),
      seenIdols: Array.isArray(parsed.seenIdols) ? parsed.seenIdols : [],
      triggeredUnits: Array.isArray(parsed.triggeredUnits) ? parsed.triggeredUnits : [],
      seenRelics: Array.isArray(parsed.seenRelics) ? parsed.seenRelics : [],
      seenCards: Array.isArray(parsed.seenCards) ? parsed.seenCards : [],
      defeatedEnemies: Array.isArray(parsed.defeatedEnemies) ? parsed.defeatedEnemies : [],
      clearedNormalCount: Number(parsed.clearedNormalCount ?? 0),
      clearedMMCount: Number(parsed.clearedMMCount ?? 0),
    };
  } catch {
    return { ...DEFAULT_META };
  }
}

export function saveMetaSave(meta: MetaSaveData): void {
  if (!hasStorage()) return;
  try {
    window.localStorage.setItem(META_STORAGE_KEY, JSON.stringify(meta));
  } catch {
    // Ignore
  }
}
