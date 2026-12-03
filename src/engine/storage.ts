import { SUDDEN_BONUSES, THEATER_EVENTS } from '../data/events';
import { RELIC_MAP } from '../data/relics';
import type { AudioMode, BattleState, IdolId, MetaSaveData, RunState } from '../types/game';

const RUN_STORAGE_KEY = 'million_encore_active_run_v1';
const META_STORAGE_KEY = 'million_encore_meta_v1';
const AUDIO_MODE_STORAGE_KEY = 'million_encore_audio_mode_v1';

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

const mergeUnique = <T>(base: readonly T[], extra: readonly T[]) => [...new Set([...base, ...extra])];

export function settleRunToMeta(
  meta: MetaSaveData,
  run: RunState,
  options: { isVictory: boolean; battle?: BattleState },
): MetaSaveData {
  return {
    ...meta,
    millionMixUnlocked: meta.millionMixUnlocked || options.isVictory,
    clearedNormalCount:
      options.isVictory && run.difficulty === 'normal'
        ? meta.clearedNormalCount + 1
        : meta.clearedNormalCount,
    clearedMMCount:
      options.isVictory && run.difficulty === 'million_mix'
        ? meta.clearedMMCount + 1
        : meta.clearedMMCount,
    seenIdols: mergeUnique(meta.seenIdols, Object.keys(run.roster) as IdolId[]),
    triggeredUnits: mergeUnique(meta.triggeredUnits, [
      ...(run.triggeredUnitIds ?? []),
      ...(options.battle?.activeUnitIds ?? []),
    ]),
    seenRelics: mergeUnique(
      meta.seenRelics,
      run.relicIds.filter((id) => !RELIC_MAP[id]?.hidden),
    ),
    seenCards: mergeUnique(meta.seenCards, [...(run.seenCardIds ?? []), ...run.pocketCards]),
    defeatedEnemies: mergeUnique(meta.defeatedEnemies, [
      ...(run.defeatedEnemyIds ?? []),
      ...(options.battle?.enemies.filter((e) => e.hp <= 0 && !e.escaped).map((e) => e.configId) ?? []),
    ]),
  };
}

function hasStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

const VALID_ENCOUNTER_KINDS = new Set(['loot', 'recruit', 'campfire', 'shop', 'event', 'sudden']);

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
    const enc = parsed.pendingEncounter;
    const hasValidEncounter =
      enc &&
      typeof enc === 'object' &&
      VALID_ENCOUNTER_KINDS.has(enc.kind) &&
      (enc.kind !== 'event' || THEATER_EVENTS.some((ev) => ev.id === enc.eventId)) &&
      (enc.kind !== 'sudden' ||
        (SUDDEN_BONUSES.some((b) => b.id === enc.bonusId) &&
          parsed.map.layers.flat().some((n) => n.id === enc.nodeId && !n.cleared)));
    parsed.pendingEncounter = hasValidEncounter ? enc : undefined;
    if (!Array.isArray(parsed.pendingCardReplace?.cardIds) || parsed.pendingCardReplace.cardIds.length === 0) {
      parsed.pendingCardReplace = undefined;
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

export function loadAudioMode(): AudioMode {
  if (!hasStorage()) return 'mute';
  try {
    const raw = window.localStorage.getItem(AUDIO_MODE_STORAGE_KEY);
    return raw === 'all' || raw === 'sfx' || raw === 'mute' ? raw : 'mute';
  } catch {
    return 'mute';
  }
}

export function saveAudioMode(mode: AudioMode): void {
  if (!hasStorage()) return;
  try {
    window.localStorage.setItem(AUDIO_MODE_STORAGE_KEY, mode);
  } catch {
    // Ignore
  }
}
