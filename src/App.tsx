import { useEffect, useMemo, useRef, useState } from 'react';
import { AdventureMap } from './components/AdventureMap';
import { AudioModeButton } from './components/AudioModeButton';
import { BattleCanvas } from './components/BattleCanvas';
import {
  BattleInfoModal,
  BattleLogList,
  BattleLogModal,
  CampSynergyModal,
  CardDetailModal,
  EnemyDetailModal,
  FormationModal,
  IdolDetailModal,
  MasterTrainingModal,
  PersonalBurstModal,
  RelicDetailModal,
  ResonanceGuideModal,
  RunSummaryView,
  SkillDetailModal,
  UnitSynergyModal,
} from './components/DetailModals';
import { GameIcon } from './components/GameIcons';
import { AboutModal, GameplayGuideModal } from './components/GuideAndAboutModals';
import { KeywordText, KeywordTooltipProvider, KeywordTrigger } from './components/KeywordText';
import { RunStatusStrip } from './components/RunStatusStrip';
import { SpriteImg } from './components/SpriteImg';
import { StoryOverlay } from './components/StoryOverlay';
import { TitleScreen } from './components/TitleScreen';
import type { SpriteId } from './data/atlasManifest.generated';
import { getHpBarColor, getHpTextClass } from './utils/hpColor';
import { useLongPress } from './utils/longPress';
import { ACT_MAP } from './data/acts';
import {
  getCardAsset,
  getEnemyAsset,
  getIdolAssets,
  getMapBackgroundAsset,
  getRelicAsset,
  getTrainingAsset,
} from './data/assetManifest';
import { CARD_MAP, TACTICAL_CARDS } from './data/cards';
import { ENEMIES, ENEMY_MAP } from './data/enemies';
import { ACT_FORECASTS, SUDDEN_BONUSES, THEATER_EVENTS } from './data/events';
import { getTodayBirthdayIdols, IDOLS, IDOL_MAP } from './data/idols';
import { CATALOG_RELICS, RELIC_MAP } from './data/relics';
import { STARTER_PACKS } from './data/starters';
import { buildStoryScene, getRescueDialogue, type StoryScene, type StorySceneKey } from './data/story';
import { CAMP_SYNERGIES, UNIT_SYNERGIES } from './data/synergies';
import { audioEngine, type BgmTrackKey, type UiClickKind } from './engine/audioEngine';
import {
  applyPostBattleToRoster,
  applyRelicAcquisitionToRun,
  beginNextPlayerTurn,
  computeEffectiveMaxHp,
  computePartySynergies,
  createBattleState,
  type CreateBattleOptions,
  executeEnemyStep,
  MAX_POCKET_CARDS,
  swapActivePositions,
  swapBenchIdol,
  useIdolSkill,
  usePersonalBurst,
  useTacticalCard,
  useUnitUltimate,
} from './engine/battleEngine';
import { generateActMap } from './engine/mapGenerator';
import {
  clearActiveRun,
  loadActiveRun,
  loadMetaSave,
  saveActiveRun,
  saveMetaSave,
  settleRunToMeta,
} from './engine/storage';
import type {
  BattleEnemyState,
  BattleState,
  Camp,
  Difficulty,
  EnemyId,
  EventOutcomeState,
  IdolId,
  MapNode,
  MetaSaveData,
  PendingEncounter,
  RosterEntry,
  RpgSkillConfig,
  RunState,
  Specialty,
  SpeedMode,
  UnitId,
  UnitSynergyConfig,
} from './types/game';

type Screen =
  | 'title'
  | 'setup'
  | 'map'
  | 'battle'
  | 'loot'
  | 'recruit'
  | 'campfire'
  | 'shop'
  | 'event'
  | 'run_victory'
  | 'run_defeat';

type BattlePhase = 'player' | 'cutin' | 'enemy_turn' | 'victory_wait';
type CutInPhase = 'entering' | 'holding' | 'exiting';

const CAMP_HEX: Record<Camp, string> = {
  princess: '#ff4d94',
  fairy: '#4cb5ff',
  angel: '#ffd84d',
};

const CAMP_BORDER_LIGHT: Record<Camp, string> = {
  princess: '#ff4d94',
  fairy: '#4cb5ff',
  angel: '#eab308',
};

const CAMP_LABEL: Record<Camp, string> = {
  princess: 'Princess',
  fairy: 'Fairy',
  angel: 'Angel',
};

const SPEC_SHORT: Record<Specialty, string> = {
  vocal: 'Vo',
  dance: 'Da',
  visual: 'Vi',
};

const BATTLE_NODES = new Set<MapNode['type']>(['combat', 'elite', 'boss']);

function makeRosterEntry(id: IdolId, stars: 1 | 2 | 3 = 1): RosterEntry {
  const s = IDOL_MAP[id].starStats[stars];
  return { id, stars, hp: s.hp, maxHp: s.hp, bonusAtk: 0, bonusHp: 0 };
}

function getResonancePreviewLabel(track: BattleState['resonanceTrack']): string {
  if (track.includes('jam')) return '含杂音格';
  const notes = track.filter((n): n is Specialty => n !== 'jam');
  if (notes.length === 0) return '集满 3 音符触发';
  if (notes.length === 1) return `${SPEC_SHORT[notes[0]]} · 再出 2 招`;
  const [a, b] = notes;
  if (a === b) {
    const label = a === 'vocal' ? '穿透和声' : a === 'dance' ? '疾风连舞' : '星光耀斑';
    return `再出 ${SPEC_SHORT[a]} → ${label}`;
  }
  const missing = (['vocal', 'dance', 'visual'] as const).find((s) => s !== a && s !== b)!;
  return `再出 ${SPEC_SHORT[missing]} → 三维协奏`;
}

interface ActiveCutInBanner {
  title: string;
  line: string;
  accentColor: string;
  members: IdolId[];
  phase: CutInPhase;
}

export function App() {
  const [meta, setMeta] = useState<MetaSaveData>(() => loadMetaSave());
  const [savedRunPreview, setSavedRunPreview] = useState<RunState | null>(() => loadActiveRun());

  const [screen, setScreen] = useState<Screen>('title');
  const [curtainActive, setCurtainActive] = useState(false);
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');
  const [starterId, setStarterId] = useState<string>(STARTER_PACKS[0].id);

  const [run, setRun] = useState<RunState | null>(null);
  const [battle, setBattle] = useState<BattleState | null>(null);
  const [battlePhase, setBattlePhase] = useState<BattlePhase>('player');
  const [battleBanner, setBattleBanner] = useState<string | null>(null);
  const [selectedIdolId, setSelectedIdolId] = useState<IdolId>('mirai');
  const [speed, setSpeed] = useState<SpeedMode>(1);

  const [sidebarTab, setSidebarTab] = useState<'status' | 'log'>('status');
  const [reorderMode, setReorderMode] = useState(false);
  const [reorderSourceId, setReorderSourceId] = useState<IdolId | null>(null);

  const [victoryRescueMessage, setVictoryRescueMessage] = useState<string | null>(null);
  const [pendingLootCardReplace, setPendingLootCardReplace] = useState<string | null>(null);
  const [masterTrainingModal, setMasterTrainingModal] = useState<{
    mode: 'shop' | 'campfire' | 'elite' | 'rainbow';
    camp?: Camp;
    cost: number;
    title: string;
  } | null>(null);
  const [pendingShopCardPurchase, setPendingShopCardPurchase] = useState<{
    cardId: string;
    shopIdx: number;
    cost: number;
  } | null>(null);
  const [pendingEventDupConfirm, setPendingEventDupConfirm] = useState<{
    choice: (typeof THEATER_EVENTS)[number]['choices'][number];
    dupInfo: { relicName: string; goldAmount: number };
  } | null>(null);

  // Modals & Inspectors
  const [formationOpen, setFormationOpen] = useState(false);
  const [pendingBattleNode, setPendingBattleNode] = useState<MapNode | null>(null);
  const [codexOpen, setCodexOpen] = useState(false);
  const [pocketOpen, setPocketOpen] = useState(false);
  const [benchModalOpen, setBenchModalOpen] = useState(false);
  const [swapActiveIdx, setSwapActiveIdx] = useState<number>(0);
  const [logModalOpen, setLogModalOpen] = useState(false);
  const [battleInfoOpen, setBattleInfoOpen] = useState(false);
  const [burstModalOpen, setBurstModalOpen] = useState(false);
  const [mapOverviewOpen, setMapOverviewOpen] = useState(false);
  const [resonanceGuideOpen, setResonanceGuideOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  const [inspectIdol, setInspectIdol] = useState<{ id: IdolId; stars: 1 | 2 | 3 } | null>(null);
  const [inspectRelicId, setInspectRelicId] = useState<string | null>(null);
  const [inspectCardId, setInspectCardId] = useState<string | null>(null);
  const [inspectSkill, setInspectSkill] = useState<{ idolId: IdolId; skill: RpgSkillConfig } | null>(null);
  const [inspectEnemy, setInspectEnemy] = useState<{
    enemyId: EnemyId;
    liveEnemy?: BattleEnemyState;
  } | null>(null);
  const [inspectUnit, setInspectUnit] = useState<UnitSynergyConfig | null>(null);
  const [inspectCamp, setInspectCamp] = useState<Camp | 'all' | null>(null);
  const longPress = useLongPress();

  const [activeStory, setActiveStory] = useState<{
    scene: StoryScene;
    onFinish: () => void;
  } | null>(null);

  const [cutInBanner, setCutInBanner] = useState<ActiveCutInBanner | null>(null);
  const [stageAlertCutIn, setStageAlertCutIn] = useState<{
    kind: 'relief' | 'ko' | 'swap' | 'boss_phase' | 'burst';
    title: string;
    subtitle: string;
    accentColor: string;
    leftPortrait?: SpriteId;
    rightPortrait?: SpriteId;
  } | null>(null);
  const [wipeOverlay, setWipeOverlay] = useState<{
    mode: 'battle_enter' | 'battle_exit';
    title: string;
    subtitle: string;
    accent: string;
    phase: 'covering' | 'revealing';
  } | null>(null);
  const [actTransition, setActTransition] = useState<{
    act: 1 | 2 | 3 | 4;
    title: string;
    worldName: string;
    forecastTitle: string;
  } | null>(null);
  const [starUpToast, setStarUpToast] = useState<{
    idolId: IdolId;
    stars: 2 | 3;
  } | null>(null);
  const [butterflyReveal, setButterflyReveal] = useState<{
    idolId: IdolId;
    targetStars: 2 | 3;
    onDone: () => void;
  } | null>(null);

  const timersRef = useRef<number[]>([]);
  const uiTimersRef = useRef<number[]>([]);
  const shownActBannersRef = useRef<Set<string>>(new Set());
  const prevEncoreRef = useRef<{ battleId: string; gauge: number }>({ battleId: '', gauge: 0 });
  const battleRef = useRef<BattleState | null>(null);
  const runRef = useRef<RunState | null>(null);
  battleRef.current = battle;
  runRef.current = run;

  useEffect(() => {
    audioEngine.bindLifecycle();
    const onDocClick = (e: MouseEvent) => {
      if (!(e.target instanceof Element) || e.target.closest('canvas')) return;
      const btn = e.target.closest('button, [role="button"], .story-line-card');
      if (!btn || btn.hasAttribute('data-audio-toggle') || btn.classList.contains('skill-cast-btn')) {
        return;
      }
      const label = btn.textContent?.trim();
      const kind: UiClickKind = btn.matches('[aria-disabled="true"], .is-disabled')
        ? 'disabled'
        : btn.classList.contains('map-node-btn')
          ? 'node'
          : btn.classList.contains('idol-tab-btn')
            ? 'select'
            : btn.classList.contains('pixel-btn-primary')
              ? 'confirm'
              : label === '关闭' || label === '取消' || label === '首页' || label === '主菜单'
                ? 'cancel'
                : 'tap';
      audioEngine.playUiClick(kind);
    };
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, []);

  useEffect(() => {
    let track: BgmTrackKey | null = null;
    if (screen === 'battle' && battle) {
      if (battle.status !== 'defeat') {
        track = battle.isBoss
          ? battle.enemies.some((e) => e.hp > 0 && e.phase >= 2)
            ? 'battle_boss_enraged'
            : 'battle_boss'
          : 'battle_normal';
      }
    } else if (activeStory) {
      track = 'event';
    } else if (screen === 'title' || screen === 'setup' || screen === 'run_victory') {
      track = 'title';
    } else if (screen === 'map' || screen === 'loot' || screen === 'recruit') {
      track = `map_${ACT_MAP[run?.act ?? 1].biomeKey}`;
    } else if (screen === 'shop') {
      track = 'shop';
    } else if (screen === 'event' || screen === 'campfire') {
      track = 'event';
    }
    audioEngine.setBgmScene(track);
  }, [screen, activeStory, battle, run?.act]);

  useEffect(() => {
    if (!battle || battle.status !== 'ongoing') {
      prevEncoreRef.current = { battleId: battle?.battleId ?? '', gauge: battle?.encoreGauge ?? 0 };
      return;
    }
    const prev = prevEncoreRef.current;
    if (prev.battleId === battle.battleId) {
      if (prev.gauge < 100 && battle.encoreGauge >= 100) {
        audioEngine.playEncoreReady(100);
      } else if (battle.difficulty === 'million_mix' && prev.gauge < 50 && battle.encoreGauge >= 50) {
        audioEngine.playEncoreReady(50);
      }
    }
    prevEncoreRef.current = { battleId: battle.battleId, gauge: battle.encoreGauge };
  }, [battle]);

  const clearScheduledTimers = () => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  };

  const schedule = (fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  };

  const scheduleUi = (fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    uiTimersRef.current.push(id);
    return id;
  };

  useEffect(
    () => () => {
      clearScheduledTimers();
      for (const id of uiTimersRef.current) window.clearTimeout(id);
      uiTimersRef.current = [];
    },
    [],
  );

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const mode = new URLSearchParams(window.location.search).get('dev_preview');
    const presets: Record<
      string,
      { active: IdolId[]; bench: IdolId[]; reserve: IdolId[]; diff?: Difficulty; act?: 1 | 2 | 3 | 4 }
    > = {
      victory: {
        active: ['mirai', 'shizuka', 'tsubasa', 'anna', 'kaori'],
        bench: ['yuriko', 'matsuri', 'julia', 'tsumugi'],
        reserve: ['mizuki'],
      },
      defeat: {
        active: ['mirai', 'shizuka', 'tsubasa', 'anna', 'kaori'],
        bench: ['yuriko', 'matsuri', 'julia', 'tsumugi'],
        reserve: ['mizuki'],
        diff: 'normal',
        act: 3,
      },
      sss_plus: {
        active: ['mirai', 'shizuka', 'tsubasa', 'yuriko', 'anna'],
        bench: ['julia', 'mizuki', 'megumi'],
        reserve: ['kaori'],
      },
      pure_princess: {
        active: ['mirai', 'yuriko', 'matsuri', 'emily', 'kotoha'],
        bench: ['iku', 'umi', 'shizuka'],
        reserve: ['tsubasa'],
      },
      pure_fairy: {
        active: ['shizuka', 'julia', 'tsumugi', 'mizuki', 'megumi'],
        bench: ['tomoka', 'momoko', 'emily'],
        reserve: ['mirai'],
      },
      pure_angel: {
        active: ['tsubasa', 'kaori', 'anna', 'konomi', 'elena'],
        bench: ['tamaki', 'miya', 'mirai'],
        reserve: ['shizuka'],
      },
    };
    const preset = mode ? presets[mode] : undefined;
    if (!preset) return;
    const previewAct = preset.act ?? 4;
    const previewRoster = {} as Record<IdolId, RosterEntry>;
    for (const id of [...preset.active, ...preset.bench, ...preset.reserve]) {
      const stars: 1 | 2 | 3 =
        id === 'mirai' || id === 'shizuka' || id === 'anna' || id === 'tsumugi' || id === 'tsubasa'
          ? 3
          : id === 'kaori' || id === 'yuriko' || id === 'kotoha' || id === 'julia'
            ? 2
            : 1;
      previewRoster[id] = makeRosterEntry(id, stars);
    }
    const previewRun: RunState = {
      scenarioId: 'theater_tour',
      difficulty: preset.diff ?? 'million_mix',
      act: previewAct,
      funds: 245,
      roster: previewRoster,
      activeOrder: preset.active,
      benchOrder: preset.bench,
      relicIds: [
        'theater_ticket',
        'anna_handheld',
        'marshmallow_jar',
        'unfinished_score',
        'misaki_sewing_machine',
        'stamina_candy',
        'platinum_mic',
        'udon_bowl',
        'kotori_tea',
        'takagi_megaphone',
        'golden_penlight',
        'mirai_hairpin',
        'yuriko_glasses',
        'takagi_rush_contract',
        ...(mode !== 'defeat' ? ['p_business_card'] : []),
      ],
      pocketCards: ['wild_transpose', 'encore_overdrive', 'double_harmony'],
      forecastId: ACT_FORECASTS[0].id,
      map: generateActMap(previewAct, 1024),
      stats: {
        battlesWon: mode !== 'defeat' ? 18 : 11,
        totalTurns: mode !== 'defeat' ? 42 : 29,
        enemiesDefeated: mode !== 'defeat' ? 37 : 21,
        resonancesTriggered: mode !== 'defeat' ? 24 : 14,
        ultimatesUsed: mode !== 'defeat' ? 9 : 4,
      },
      spentGoldThisRun: 380,
      seenStoryIds: [],
      seed: 1024,
      updatedAt: Date.now(),
    };
    setRun(previewRun);
    setVictoryRescueMessage(
      mode !== 'defeat' ? '765 剧场的大家，今天是最闪耀的 Encore！' : null,
    );
    setScreen(mode === 'defeat' ? 'run_defeat' : 'run_victory');
  }, []);

  // Total Codex Completion Percentage (#13) — hidden relics stay out of denominator
  const codexPct = useMemo(() => {
    const total =
      IDOLS.length +
      UNIT_SYNERGIES.length +
      CATALOG_RELICS.length +
      TACTICAL_CARDS.length +
      ENEMIES.length;
    const unlocked =
      new Set(meta.seenIdols).size +
      new Set(meta.triggeredUnits).size +
      meta.seenRelics.filter((id) => !RELIC_MAP[id]?.hidden).length +
      new Set(meta.seenCards).size +
      new Set(meta.defeatedEnemies).size;
    return total > 0 ? Math.min(100, Math.round((unlocked / total) * 100)) : 0;
  }, [meta]);

  const selectedStarterPack = useMemo(
    () => STARTER_PACKS.find((p) => p.id === starterId) ?? STARTER_PACKS[0],
    [starterId],
  );

  const updateRun = (nextRun: RunState) => {
    runRef.current = nextRun;
    setRun(nextRun);
    saveActiveRun(nextRun);
    setSavedRunPreview(nextRun);
  };

  const activeEncounter = run?.pendingEncounter;
  const activeLoot = activeEncounter?.kind === 'loot' ? activeEncounter : null;
  const activeRecruit = activeEncounter?.kind === 'recruit' ? activeEncounter : null;
  const activeShop = activeEncounter?.kind === 'shop' ? activeEncounter : null;
  const activeEventState = activeEncounter?.kind === 'event' ? activeEncounter : null;
  const currentEvent = activeEventState
    ? THEATER_EVENTS.find((ev) => ev.id === activeEventState.eventId) ?? null
    : null;

  const updateMeta = (updater: (prev: MetaSaveData) => MetaSaveData) => {
    setMeta((prev) => {
      const next = updater(prev);
      saveMetaSave(next);
      return next;
    });
  };

  const withCurtain = (fn: () => void) => {
    setCurtainActive(true);
    scheduleUi(() => {
      fn();
      scheduleUi(() => setCurtainActive(false), 180);
    }, 220);
  };

  const withStageWipe = (
    opts: { mode: 'battle_enter' | 'battle_exit'; title: string; subtitle: string; accent: string },
    fn: () => void,
  ) => {
    audioEngine.playStageWipe(opts.mode);
    setWipeOverlay({ ...opts, phase: 'covering' });
    scheduleUi(() => {
      fn();
      setWipeOverlay((w) => (w ? { ...w, phase: 'revealing' } : null));
      scheduleUi(() => setWipeOverlay(null), 320);
    }, 290);
  };

  const triggerActTransitionIfNew = (targetRun: RunState) => {
    const key = `${targetRun.seed}_${targetRun.act}`;
    if (shownActBannersRef.current.has(key)) return;
    shownActBannersRef.current.add(key);
    const actCfg = ACT_MAP[targetRun.act];
    const forecast = ACT_FORECASTS.find((f) => f.id === targetRun.forecastId);
    setActTransition({
      act: targetRun.act,
      title: actCfg.title,
      worldName: actCfg.worldName,
      forecastTitle: forecast ? `阶段运势 · ${forecast.title}` : actCfg.worldName,
    });
    scheduleUi(() => {
      setActTransition((cur) => (cur?.act === targetRun.act ? null : cur));
    }, 1500);
  };

  const triggerStarUpToast = (idolId: IdolId, stars: 2 | 3) => {
    audioEngine.playStarUp(stars);
    setStarUpToast({ idolId, stars });
    scheduleUi(() => {
      setStarUpToast((cur) => (cur?.idolId === idolId && cur.stars === stars ? null : cur));
    }, 1850);
  };

  const flashStageAlert = (
    alert: {
      kind: 'relief' | 'ko' | 'swap' | 'boss_phase' | 'burst';
      title: string;
      subtitle: string;
      accentColor: string;
      leftPortrait?: SpriteId;
      rightPortrait?: SpriteId;
    },
    durationMs: number,
  ) => {
    setStageAlertCutIn(alert);
    schedule(() => {
      setStageAlertCutIn((cur) => (cur?.title === alert.title ? null : cur));
    }, durationMs);
  };

  const playStoryIfNew = (
    currentRun: RunState,
    sceneKey: StorySceneKey,
    onDone: (nextRun: RunState) => void,
  ) => {
    const seen = currentRun.seenStoryIds ?? [];
    if (seen.includes(sceneKey)) {
      onDone(currentRun);
      return;
    }
    const leaderId = currentRun.activeOrder[0] ?? 'mirai';
    const partyIds = [...currentRun.activeOrder, ...currentRun.benchOrder];
    const scene = buildStoryScene(sceneKey, leaderId, partyIds, currentRun.difficulty);
    const updatedRun: RunState = {
      ...currentRun,
      seenStoryIds: [...seen, sceneKey],
    };
    updateRun(updatedRun);
    setActiveStory({
      scene,
      onFinish: () => {
        setActiveStory(null);
        onDone(updatedRun);
      },
    });
  };

  const startNewRun = () => {
    const pack = selectedStarterPack;
    const seed = Date.now() % 1000000;
    const roster = {} as Record<IdolId, RosterEntry>;
    for (const id of pack.idolIds) {
      roster[id] = makeRosterEntry(id, 1);
    }
    const forecast = ACT_FORECASTS[seed % ACT_FORECASTS.length];
    const newRun: RunState = {
      scenarioId: 'theater_tour',
      difficulty,
      act: 1,
      funds: 50,
      roster,
      activeOrder: [...pack.idolIds],
      benchOrder: [],
      relicIds: [pack.starterRelicId],
      pocketCards: [...pack.starterPocketCardIds],
      forecastId: forecast.id,
      map: generateActMap(1, seed),
      stats: {
        battlesWon: 0,
        totalTurns: 0,
        enemiesDefeated: 0,
        resonancesTriggered: 0,
        ultimatesUsed: 0,
      },
      spentGoldThisRun: 0,
      seenStoryIds: [],
      seenCardIds: [...pack.starterPocketCardIds],
      seed,
      updatedAt: Date.now(),
    };

    setBattle(null);
    setSelectedIdolId(pack.leaderId);
    updateRun(newRun);

    playStoryIfNew(newRun, 'prologue', (r1) => {
      playStoryIfNew(r1, 'act_1_intro', (r2) => {
        setScreen('map');
        triggerActTransitionIfNew(r2);
      });
    });
  };

  const resumeSavedRun = () => {
    if (!savedRunPreview) return;
    setBattle(null);
    setRun(savedRunPreview);
    runRef.current = savedRunPreview;
    setSelectedIdolId(savedRunPreview.activeOrder[0] ?? 'mirai');
    const enc = savedRunPreview.pendingEncounter;
    setScreen(!enc || enc.kind === 'sudden' ? 'map' : enc.kind);
  };

  const markNodeCleared = (currentRun: RunState, nodeId: string): RunState => {
    const layers = currentRun.map.layers.map((layer) =>
      layer.map((n) => (n.id === nodeId ? { ...n, cleared: true } : n)),
    );
    return {
      ...currentRun,
      map: {
        ...currentRun.map,
        layers,
        currentNodeId: nodeId,
        visitedNodeIds: Array.from(new Set([...currentRun.map.visitedNodeIds, nodeId])),
      },
    };
  };

  const spendGold = (currentRun: RunState, cost: number): RunState => ({
    ...currentRun,
    funds: currentRun.funds - cost,
    spentGoldThisRun: (currentRun.spentGoldThisRun ?? 0) + cost,
  });

  const grantStarUpToIdol = (currentRun: RunState, idolId: IdolId): RunState => {
    const existing = currentRun.roster[idolId];
    if (!existing || existing.stars >= 3) return currentRun;
    const nextStars = (existing.stars + 1) as 2 | 3;
    const updatedEntry = { ...existing, stars: nextStars };
    const newMax = computeEffectiveMaxHp(updatedEntry, currentRun.relicIds);
    const delta = Math.max(0, newMax - existing.maxHp);
    triggerStarUpToast(idolId, nextStars);
    return {
      ...currentRun,
      roster: {
        ...currentRun.roster,
        [idolId]: {
          ...updatedEntry,
          maxHp: newMax,
          hp: Math.min(newMax, existing.hp + delta),
        },
      },
    };
  };

  const withPocketCard = (currentRun: RunState, cardId: string, replaceIdx?: number): RunState => ({
    ...currentRun,
    pocketCards:
      replaceIdx === undefined
        ? [...currentRun.pocketCards, cardId]
        : currentRun.pocketCards.map((c, i) => (i === replaceIdx ? cardId : c)),
    seenCardIds: [...new Set([...(currentRun.seenCardIds ?? []), ...currentRun.pocketCards, cardId])],
  });

  const addCardsToRunWithOverflow = (
    currentRun: RunState,
    cardIds: string[],
    sourceLabel: string,
  ): RunState => {
    const nextCards = [...currentRun.pocketCards];
    const overflowCards: string[] = [];
    for (const cid of cardIds) {
      if (nextCards.length < MAX_POCKET_CARDS) {
        nextCards.push(cid);
      } else {
        overflowCards.push(cid);
      }
    }
    const existingOverflow = currentRun.pendingCardReplace?.cardIds ?? [];
    const nextOverflow = [...existingOverflow, ...overflowCards];
    return {
      ...currentRun,
      pocketCards: nextCards,
      seenCardIds: [...new Set([...(currentRun.seenCardIds ?? []), ...nextCards])],
      pendingCardReplace:
        nextOverflow.length > 0
          ? { cardIds: nextOverflow, sourceLabel }
          : currentRun.pendingCardReplace,
    };
  };

  const rollRecruitPool = (currentRun: RunState, count = 3): IdolId[] => {
    const eligible = IDOLS.filter(
      (i) => (currentRun.roster[i.id]?.stars ?? 0) < 3,
    ).map((i) => i.id);
    const ownedSet = new Set(Object.keys(currentRun.roster) as IdolId[]);
    const birthdaySet = new Set(getTodayBirthdayIdols());
    const pool = eligible.map((id) => {
      const bdayMult = birthdaySet.has(id) ? 2.5 : 1.0;
      if (ownedSet.has(id)) return { id, weight: 0.35 * bdayMult };
      const bestWeight = UNIT_SYNERGIES.reduce((best, u) => {
        if (!u.members.includes(id)) return best;
        const n = u.members.filter((m) => ownedSet.has(m)).length;
        const w = n === 0 ? 1.0 : u.members.length === 5 && n === 4 ? 2.2 : n >= 2 ? 1.8 : 1.55;
        return Math.max(best, w);
      }, 1.0);
      return { id, weight: bestWeight * bdayMult };
    });

    const picked: IdolId[] = [];
    const remaining = [...pool];
    while (picked.length < count && remaining.length > 0) {
      const total = remaining.reduce((sum, item) => sum + item.weight, 0);
      let roll = Math.random() * total;
      let chosenIdx = remaining.length - 1;
      for (let i = 0; i < remaining.length; i += 1) {
        roll -= remaining[i].weight;
        if (roll <= 0) {
          chosenIdx = i;
          break;
        }
      }
      picked.push(remaining[chosenIdx].id);
      remaining.splice(chosenIdx, 1);
    }
    return picked;
  };

  const buildShopEncounter = (
    currentRun: RunState,
    nextRefreshCount = 0,
    preserveKotori?: boolean,
  ): Extract<PendingEncounter, { kind: 'shop' }> => {
    const isKotoriShop = preserveKotori ?? (nextRefreshCount === 0 && Math.random() < 0.07);
    const eligible = IDOLS.filter((i) => (currentRun.roster[i.id]?.stars ?? 0) < 3).map((i) => i.id);
    const unowned = eligible.filter((id) => !currentRun.roster[id]).sort(() => Math.random() - 0.5);
    const ownedDup = eligible.filter((id) => Boolean(currentRun.roster[id])).sort(() => Math.random() - 0.5);
    const recruits = [...unowned, ...ownedDup].slice(0, 2);
    const trainings = (['princess', 'fairy', 'angel'] as Camp[])
      .sort(() => Math.random() - 0.5)
      .slice(0, 2);
    const unownedRelics = CATALOG_RELICS.filter(
      (r) => !currentRun.relicIds.includes(r.id) && r.rarity !== 'starter',
    );
    const shuffledRelics = [...unownedRelics].sort(() => Math.random() - 0.5);
    const relics = shuffledRelics.slice(0, 2).map((r) => r.id);
    if (isKotoriShop) {
      const unownedStarters = CATALOG_RELICS.filter(
        (r) => r.rarity === 'starter' && !currentRun.relicIds.includes(r.id),
      ).sort(() => Math.random() - 0.5);
      if (unownedStarters.length > 0) {
        relics.push(unownedStarters[0].id);
      }
    }
    const shuffledCards = [...TACTICAL_CARDS].sort(() => Math.random() - 0.5);
    const cards = shuffledCards.slice(0, 2).map((c) => c.id);
    return {
      kind: 'shop',
      isKotoriShop,
      recruits,
      trainings,
      relics,
      cards,
      restUsed: false,
      refreshCount: nextRefreshCount,
    };
  };

  const pickUnownedRareOrCommon = (ownedIds: string[], count: number): string[] => {
    const byRarity = (rarity: 'rare' | 'common') =>
      CATALOG_RELICS.filter((r) => !ownedIds.includes(r.id) && r.rarity === rarity).sort(
        () => Math.random() - 0.5,
      );
    return [...byRarity('rare'), ...byRarity('common')].slice(0, count).map((r) => r.id);
  };

  const addIdolToRun = (
    currentRun: RunState,
    idolId: IdolId,
    targetStars?: 2 | 3,
  ): RunState => {
    const existing = currentRun.roster[idolId];
    const nextRoster = { ...currentRun.roster };
    const activeOrder = [...currentRun.activeOrder];
    const benchOrder = [...currentRun.benchOrder];
    const actCfg = ACT_MAP[currentRun.act];

    if (existing) {
      const nextStars = (
        targetStars ? Math.max(existing.stars, targetStars) : Math.min(3, existing.stars + 1)
      ) as 1 | 2 | 3;
      const newMax = computeEffectiveMaxHp({ ...existing, stars: nextStars }, currentRun.relicIds);
      if (!targetStars && nextStars > existing.stars && (nextStars === 2 || nextStars === 3)) {
        triggerStarUpToast(idolId, nextStars);
      }
      nextRoster[idolId] = {
        ...existing,
        stars: nextStars,
        maxHp: newMax,
        hp: Math.min(newMax, existing.hp + Math.max(0, newMax - existing.maxHp)),
      };
    } else {
      const baseEntry = makeRosterEntry(idolId, targetStars ?? 1);
      const effMax = computeEffectiveMaxHp(baseEntry, currentRun.relicIds);
      nextRoster[idolId] = { ...baseEntry, maxHp: effMax, hp: effMax };
      if (activeOrder.length < actCfg.activeCap) {
        activeOrder.push(idolId);
      } else if (benchOrder.length < actCfg.benchCap) {
        benchOrder.push(idolId);
      }
    }

    return { ...currentRun, roster: nextRoster, activeOrder, benchOrder };
  };

  const confirmRecruitWithButterfly = (
    baseRun: RunState,
    idolId: IdolId,
    buildCommittedRun: (upgradedRun: RunState) => RunState,
    onAfterReveal?: (committedRun: RunState) => void,
  ) => {
    if (butterflyReveal) return;
    const existingEntry = baseRun.roster[idolId];
    const rate = baseRun.relicIds.includes('p_business_card') ? 0.1 : 0.05;
    if ((!existingEntry || existingEntry.stars < 2) && Math.random() < rate) {
      const targetStars: 2 | 3 = existingEntry ? 3 : 2;
      const committedRun = buildCommittedRun(addIdolToRun(baseRun, idolId, targetStars));
      saveActiveRun(committedRun);
      setSavedRunPreview(committedRun);
      audioEngine.playButterflyReveal();
      setButterflyReveal({
        idolId,
        targetStars,
        onDone: () => {
          setButterflyReveal(null);
          updateRun(committedRun);
          onAfterReveal?.(committedRun);
        },
      });
      return;
    }
    const committedRun = buildCommittedRun(addIdolToRun(baseRun, idolId));
    updateRun(committedRun);
    onAfterReveal?.(committedRun);
  };

  const startBattleSession = (
    finalRun: RunState,
    enemyIds: EnemyId[],
    options: CreateBattleOptions,
    wipeOpts: {
      mode: 'battle_enter' | 'battle_exit';
      title: string;
      subtitle: string;
      accent: string;
    },
  ) => {
    const newBattle = createBattleState(finalRun, enemyIds, options);
    updateRun(finalRun);
    withStageWipe(wipeOpts, () => {
      clearScheduledTimers();
      setBattle(newBattle);
      setBattlePhase('player');
      setBattleBanner(null);
      setCutInBanner(null);
      setStageAlertCutIn(null);
      setReorderMode(false);
      setReorderSourceId(null);
      setSidebarTab('status');
      setSelectedIdolId(newBattle.active[0]?.id ?? 'mirai');
      setPocketOpen(false);
      setBenchModalOpen(false);
      setLogModalOpen(false);
      setBattleInfoOpen(false);
      setBurstModalOpen(false);
      setInspectSkill(null);
      setScreen('battle');
    });
  };

  const enterNodeDirect = (workingRun: RunState, node: MapNode) => {
    const markedRun: RunState = {
      ...workingRun,
      pendingEncounter: undefined,
      map: {
        ...workingRun.map,
        currentNodeId: node.id,
        visitedNodeIds: Array.from(new Set([...workingRun.map.visitedNodeIds, node.id])),
      },
    };

    const launchBattle = (finalRun: RunState) => {
      const enemyIds = node.encounterIds ?? ACT_MAP[finalRun.act].mobEncounters[0];
      const isRainbowRoll =
        node.type === 'combat' && !(finalRun.act === 1 && node.layer === 0) && Math.random() < 0.03;
      const rainbowSlotIndex = isRainbowRoll ? (enemyIds.length > 1 ? 1 : 0) : undefined;
      const wipeOpts =
        node.type === 'boss'
          ? {
              mode: 'battle_enter' as const,
              title: 'BOSS BATTLE',
              subtitle: ACT_MAP[finalRun.act].bossTitle,
              accent: '#ff4d94',
            }
          : node.type === 'elite'
            ? {
                mode: 'battle_enter' as const,
                title: 'STRONG FOE',
                subtitle: '强敌来袭 · 全员迎战',
                accent: '#c084fc',
              }
            : {
                mode: 'battle_enter' as const,
                title: isRainbowRoll ? 'RARE ENCOUNTER!' : 'STAGE BATTLE',
                subtitle: isRainbowRoll
                  ? '★ 稀有异变 · 虹色卓柏卡布拉现身！'
                  : ACT_MAP[finalRun.act].worldName,
                accent: isRainbowRoll ? '#38bdf8' : '#ffe15a',
              };
      startBattleSession(
        finalRun,
        enemyIds,
        {
          isBoss: node.type === 'boss',
          isElite: node.type === 'elite',
          rainbowSlotIndex,
        },
        wipeOpts,
      );
    };

    if (node.type === 'boss') {
      const storyKey = `boss_intro_${markedRun.act}` as StorySceneKey;
      playStoryIfNew(markedRun, storyKey, launchBattle);
    } else if (node.type === 'combat' || node.type === 'elite') {
      launchBattle(markedRun);
    } else if (node.type === 'recruit') {
      const cleared = markNodeCleared(markedRun, node.id);
      updateRun({
        ...cleared,
        pendingEncounter: {
          kind: 'recruit',
          title: '招募伙伴加入冒险',
          choices: rollRecruitPool(cleared, 3),
        },
      });
      setScreen('recruit');
    } else if (node.type === 'campfire') {
      const cleared = markNodeCleared(markedRun, node.id);
      const hasUpgradeable = Object.values(cleared.roster).some((e) => e.stars < 3);
      updateRun({
        ...cleared,
        pendingEncounter: {
          kind: 'campfire',
          trainingAvailable: hasUpgradeable && Math.random() < 0.45,
        },
      });
      setScreen('campfire');
    } else if (node.type === 'shop') {
      const cleared = markNodeCleared(markedRun, node.id);
      updateRun({
        ...cleared,
        pendingEncounter: buildShopEncounter(cleared, 0),
      });
      setScreen('shop');
    } else if (node.type === 'event') {
      const cleared = markNodeCleared(markedRun, node.id);
      const seen = cleared.seenEventIds ?? [];
      const normalEvents = THEATER_EVENTS.filter((e) => !e.isRare);
      const rareCandidates = THEATER_EVENTS.filter((e) => e.isRare && !seen.includes(e.id));
      let ev: (typeof THEATER_EVENTS)[number];
      if (rareCandidates.length > 0 && Math.random() < 0.08) {
        ev = rareCandidates[Math.floor(Math.random() * rareCandidates.length)];
      } else {
        const unseenNormal = normalEvents.filter((e) => !seen.includes(e.id));
        const pool = unseenNormal.length > 0 ? unseenNormal : normalEvents;
        ev = pool[Math.floor(Math.random() * pool.length)];
      }
      updateRun({
        ...cleared,
        seenEventIds: seen.includes(ev.id) ? seen : [...seen, ev.id],
        pendingEncounter: {
          kind: 'event',
          eventId: ev.id,
        },
      });
      setScreen('event');
    }
  };

  const handleSelectMapNode = (node: MapNode) => {
    if (!run) return;
    if (node.hasSuddenBonus && !node.cleared) {
      const bonus = SUDDEN_BONUSES[Math.floor(Math.random() * SUDDEN_BONUSES.length)];
      let rolledRelicId: string | undefined;
      if (bonus.effectKey === 'bonus_relic') {
        const unowned = CATALOG_RELICS.filter((r) => !run.relicIds.includes(r.id) && r.rarity !== 'starter');
        if (unowned.length > 0) {
          rolledRelicId = unowned[Math.floor(Math.random() * unowned.length)].id;
        }
      }
      updateRun({
        ...run,
        pendingEncounter: {
          kind: 'sudden',
          bonusId: bonus.id,
          nodeId: node.id,
          rolledRelicId,
        },
      });
      return;
    }
    if (BATTLE_NODES.has(node.type)) {
      setPendingBattleNode(node);
      return;
    }
    enterNodeDirect(run, node);
  };

  const claimSuddenBonusAndProceed = (skipReward = false) => {
    if (!run || activeEncounter?.kind !== 'sudden') return;
    const suddenBonus = SUDDEN_BONUSES.find((b) => b.id === activeEncounter.bonusId);
    const suddenNode = run.map.layers.flat().find((n) => n.id === activeEncounter.nodeId && !n.cleared);
    if (!suddenBonus || !suddenNode) return;
    let nextRun = { ...run };
    if (!skipReward) {
      if (suddenBonus.effectKey === 'bonus_gold_and_card') {
        nextRun.funds += 55;
        nextRun = addCardsToRunWithOverflow(nextRun, ['encore_overdrive'], '突发惊喜补给');
      } else if (suddenBonus.effectKey === 'bonus_relic') {
        if (activeEncounter.rolledRelicId) {
          nextRun = applyRelicAcquisitionToRun(nextRun, activeEncounter.rolledRelicId);
        } else {
          nextRun.funds += 60;
        }
      } else if (suddenBonus.effectKey === 'bonus_heal_and_atk') {
        const nextRoster = { ...nextRun.roster };
        for (const id of Object.keys(nextRoster) as IdolId[]) {
          const e = nextRoster[id];
          nextRoster[id] = {
            ...e,
            hp: Math.min(e.maxHp, e.hp + Math.round(e.maxHp * 0.3)),
            bonusAtk: e.bonusAtk + 3,
          };
        }
        nextRun.roster = nextRoster;
      }
    }

    const layers = nextRun.map.layers.map((layer) =>
      layer.map((n) => (n.id === suddenNode.id ? { ...n, hasSuddenBonus: false } : n)),
    );
    const cleanSuddenNode: MapNode = { ...suddenNode, hasSuddenBonus: false };
    nextRun = {
      ...nextRun,
      map: { ...nextRun.map, layers },
      pendingEncounter: undefined,
    };
    if (BATTLE_NODES.has(cleanSuddenNode.type)) {
      nextRun = {
        ...nextRun,
        map: {
          ...nextRun.map,
          currentNodeId: cleanSuddenNode.id,
          visitedNodeIds: Array.from(new Set([...nextRun.map.visitedNodeIds, cleanSuddenNode.id])),
        },
      };
      updateRun(nextRun);
      setPendingBattleNode(cleanSuddenNode);
      return;
    }
    enterNodeDirect(nextRun, cleanSuddenNode);
  };

  const clearBattleState = () => {
    setBattle(null);
    setReorderMode(false);
    setReorderSourceId(null);
    setBattleBanner(null);
  };

  const handleBattleVictory = (resolvedBattle: BattleState, waitMs: number) => {
    const currentRun = runRef.current;
    if (!currentRun) return;

    setBattlePhase('victory_wait');
    setBattleBanner('★ 战斗胜利！ ★');
    audioEngine.playBattleEnd(true);

    const rescueEnemy = resolvedBattle.enemies.find((e) => ENEMY_MAP[e.configId].isRescueRole);
    const partyIds = [...resolvedBattle.active, ...resolvedBattle.bench].map((i) => i.id);
    const rescueText = rescueEnemy ? getRescueDialogue(rescueEnemy.configId, partyIds) : undefined;

    let updatedRun = applyPostBattleToRoster(currentRun, resolvedBattle);
    if (updatedRun.map.currentNodeId) {
      updatedRun = markNodeCleared(updatedRun, updatedRun.map.currentNodeId);
    }

    const commitVictory = (
      nextRun: RunState,
      pendingEncounter: Extract<PendingEncounter, { kind: 'loot' | 'recruit' }>,
      wipe: { title: string; subtitle: string; accent: string },
    ) => {
      updateRun({ ...nextRun, pendingEncounter });
      schedule(() => {
        withStageWipe({ mode: 'battle_exit', ...wipe }, () => {
          clearBattleState();
          setScreen(pendingEncounter.kind);
        });
      }, waitMs);
    };

    if (resolvedBattle.isBoss) {
      const maxAct = updatedRun.difficulty === 'million_mix' ? 4 : 3;
      if (updatedRun.act >= maxAct) {
        clearActiveRun();
        setSavedRunPreview(null);
        updateMeta((m) => settleRunToMeta(m, updatedRun, { isVictory: true }));
        runRef.current = updatedRun;
        setRun(updatedRun);
        setVictoryRescueMessage(rescueText ?? null);
        const epKey: StorySceneKey =
          updatedRun.difficulty === 'million_mix' ? 'epilogue_mm' : 'epilogue_normal';
        const epScene = buildStoryScene(
          epKey,
          updatedRun.activeOrder[0] ?? 'mirai',
          [...updatedRun.activeOrder, ...updatedRun.benchOrder],
          updatedRun.difficulty,
        );
        schedule(() => {
          withStageWipe(
            {
              mode: 'battle_exit',
              title: 'STAGE CLEAR',
              subtitle: '巡演终章 · 剧场凯旋',
              accent: '#ffe15a',
            },
            () => {
              clearBattleState();
              setActiveStory({
                scene: epScene,
                onFinish: () => {
                  setActiveStory(null);
                  withCurtain(() => setScreen('run_victory'));
                },
              });
            },
          );
        }, waitMs);
        return;
      }

      const nextAct = (updatedRun.act + 1) as 1 | 2 | 3 | 4;
      const nextActCfg = ACT_MAP[nextAct];
      const nextForecast = ACT_FORECASTS[(updatedRun.seed + nextAct) % ACT_FORECASTS.length];
      const activeOrder = [...updatedRun.activeOrder];
      const benchOrder = [...updatedRun.benchOrder];
      while (activeOrder.length < nextActCfg.activeCap && benchOrder.length > 0) {
        activeOrder.push(benchOrder.shift()!);
      }
      const advancedBase: RunState = {
        ...updatedRun,
        act: nextAct,
        activeOrder,
        benchOrder,
        forecastId: nextForecast.id,
        map: generateActMap(nextAct, updatedRun.seed),
      };

      const rareUnowned = CATALOG_RELICS.filter(
        (r) => !advancedBase.relicIds.includes(r.id) && r.rarity === 'rare',
      ).sort(() => Math.random() - 0.5);
      const otherUnowned = CATALOG_RELICS.filter(
        (r) => !advancedBase.relicIds.includes(r.id) && r.rarity !== 'rare' && r.rarity !== 'starter',
      ).sort(() => Math.random() - 0.5);
      const bossRelics = [...rareUnowned, ...otherUnowned].slice(0, 3).map((r) => r.id);

      const pendingEncounter: Extract<PendingEncounter, { kind: 'loot' | 'recruit' }> =
        bossRelics.length > 0
          ? {
              kind: 'loot',
              source: 'boss',
              relics: bossRelics,
              cards: [],
              pendingBossAdvance: true,
              rescueMessage: rescueText,
            }
          : {
              kind: 'recruit',
              title: '关底凯旋 · 招募伙伴加入冒险',
              choices: rollRecruitPool(advancedBase, 3),
              pendingBossAdvance: true,
              rescueMessage: rescueText,
            };

      commitVictory(advancedBase, pendingEncounter, {
        title: 'BOSS CLEARED',
        subtitle: `迈向 ${nextActCfg.title}`,
        accent: '#ffe15a',
      });
      return;
    }

    if (resolvedBattle.isElite) {
      const eliteRelics = CATALOG_RELICS.filter(
        (r) => !updatedRun.relicIds.includes(r.id) && r.rarity !== 'starter',
      )
        .sort(() => Math.random() - 0.5)
        .slice(0, 3)
        .map((r) => r.id);
      const upgradeable = Object.values(updatedRun.roster).filter((e) => e.stars < 3);
      const trainingChance = rescueEnemy ? 0.6 : 0.28;
      const trainingCamp =
        upgradeable.length > 0 && Math.random() < trainingChance
          ? IDOL_MAP[upgradeable[Math.floor(Math.random() * upgradeable.length)].id].camp
          : undefined;
      commitVictory(
        updatedRun,
        {
          kind: 'loot',
          source: 'elite',
          relics: eliteRelics,
          cards: [],
          trainingCamp,
          trainingUsed: false,
          rescueMessage: rescueText,
        },
        {
          title: 'STAGE CLEAR',
          subtitle: '强敌讨伐完成',
          accent: '#c084fc',
        },
      );
      return;
    }

    if (resolvedBattle.battleSource === 'event_fishing') {
      const fishingRelics = pickUnownedRareOrCommon(updatedRun.relicIds, 3);
      const fishedRun = { ...updatedRun, funds: updatedRun.funds + 55 };
      if (fishingRelics.length > 0) {
        commitVictory(
          fishedRun,
          {
            kind: 'loot',
            source: 'event_fishing',
            relics: fishingRelics,
            cards: [],
          },
          {
            title: 'RARE CATCH!',
            subtitle: '制服暴怒卓柏卡布拉 · +55G 与稀有遗物',
            accent: '#38bdf8',
          },
        );
      } else {
        commitVictory(
          { ...fishedRun, funds: fishedRun.funds + 65 },
          {
            kind: 'loot',
            source: 'mob',
            relics: [],
            cards: [...TACTICAL_CARDS].sort(() => Math.random() - 0.5).slice(0, 2).map((c) => c.id),
          },
          {
            title: 'RARE CATCH!',
            subtitle: '制服暴怒卓柏卡布拉 · +120G 与补给',
            accent: '#38bdf8',
          },
        );
      }
      return;
    }

    if (resolvedBattle.enemies.some((e) => e.isRainbowRare && !e.escaped)) {
      const upgradeable = (Object.keys(updatedRun.roster) as IdolId[]).filter(
        (id) => updatedRun.roster[id].stars < 3,
      );
      const upgradeableCamps = Array.from(new Set(upgradeable.map((id) => IDOL_MAP[id].camp)));
      const campCandidates: Camp[] =
        upgradeableCamps.length > 0 ? upgradeableCamps : ['princess', 'fairy', 'angel'];
      const rainbowTrainingCamp =
        campCandidates[Math.floor(Math.random() * campCandidates.length)];
      const [rainbowRelicId] = pickUnownedRareOrCommon(updatedRun.relicIds, 1);
      commitVictory(
        updatedRun,
        {
          kind: 'loot',
          source: 'rainbow',
          relics: [],
          cards: [],
          rainbowTrainingCamp,
          rainbowRelicId,
        },
        {
          title: 'RAINBOW CATCH!',
          subtitle: '捕获虹色卓柏卡布拉 · 开启三选一秘宝',
          accent: '#38bdf8',
        },
      );
      return;
    }

    // Normal encounter: 62% chance intermission recruit, 38% tactical card 2-pick-1
    const pendingEncounter: Extract<PendingEncounter, { kind: 'loot' | 'recruit' }> =
      Math.random() < 0.62
        ? {
            kind: 'recruit',
            title: '幕间偶遇 · 走散伙伴加入',
            choices: rollRecruitPool(updatedRun, 3),
            rescueMessage: rescueText,
          }
        : {
            kind: 'loot',
            source: 'mob',
            relics: [],
            cards: [...TACTICAL_CARDS]
              .sort(() => Math.random() - 0.5)
              .slice(0, 2)
              .map((c) => c.id),
            rescueMessage: rescueText,
          };
    commitVictory(updatedRun, pendingEncounter, {
      title: 'STAGE CLEAR',
      subtitle: pendingEncounter.kind === 'recruit' ? '幕间偶遇 · 伙伴集结' : '获得战术补给',
      accent: '#ffe15a',
    });
  };

  const handleBattleDefeat = (resolvedBattle: BattleState) => {
    setBattlePhase('victory_wait');
    setBattleBanner('全员体力耗尽…');
    audioEngine.playBattleEnd(false);
    schedule(() => finalizeDefeat(resolvedBattle), Math.round(1050 / speed));
  };

  const finalizeDefeat = (resolvedBattle: BattleState) => {
    const currentRun = runRef.current;
    if (!currentRun) return;
    clearActiveRun();
    setSavedRunPreview(null);
    updateMeta((m) => settleRunToMeta(m, currentRun, { isVictory: false, battle: resolvedBattle }));
    setVictoryRescueMessage(null);
    withStageWipe(
      {
        mode: 'battle_exit',
        title: 'STAGE PAUSED',
        subtitle: '返回剧场休整',
        accent: '#fb7185',
      },
      () => {
        clearBattleState();
        setScreen('run_defeat');
      },
    );
  };

  const handleBattleUpdate = (
    nextBattle: BattleState,
    prevBattle: BattleState | null = battleRef.current ?? battle,
  ) => {
    const prevSeq = prevBattle?.nextEventSeq ?? 0;
    const prevPhases = new Map((prevBattle?.enemies ?? []).map((e) => [e.uid, e.phase]));
    setBattle(nextBattle);

    const enragedBoss = nextBattle.enemies.find(
      (e) => e.tier === 'boss' && e.hp > 0 && e.phase > (prevPhases.get(e.uid) ?? 1),
    );
    if (enragedBoss && nextBattle.status === 'ongoing') {
      audioEngine.playBossPhase();
      flashStageAlert(
        {
          kind: 'boss_phase',
          title: `⚠ ${enragedBoss.name} · 形态解放！`,
          subtitle: `步入第 ${enragedBoss.phase} 阶段，压迫力大幅上升！`,
          accentColor: '#ff4d94',
          leftPortrait: getEnemyAsset(enragedBoss.configId),
        },
        Math.round(1050 / speed),
      );
    }

    if (nextBattle.status === 'victory') {
      const newlyEmitted = nextBattle.events.filter((ev) => ev.id > prevSeq);
      const maxGroup = newlyEmitted.reduce(
        (mx, ev) => Math.max(mx, ev.delayGroup ?? 0),
        0,
      );
      const waitMs = Math.round((1300 + maxGroup * 620) / speed);
      handleBattleVictory(nextBattle, waitMs);
    } else if (nextBattle.status === 'defeat') {
      handleBattleDefeat(nextBattle);
    }
  };

  // Solo spotlight Cut-in for Million Mix 50% Encore Personal Burst
  const triggerChoreographedPersonalBurst = (idolId: IdolId) => {
    if (
      !battle ||
      battlePhase !== 'player' ||
      battle.encoreGauge < 50 ||
      battle.turnFlags[`burst_${idolId}`]
    ) {
      return;
    }
    const cfg = IDOL_MAP[idolId];
    clearScheduledTimers();
    setReorderMode(false);
    setReorderSourceId(null);
    setBattlePhase('cutin');
    audioEngine.playPersonalBurst();
    setStageAlertCutIn({
      kind: 'burst',
      title: `⚡ 个人爆发 · ${cfg.mmBurstSkill.name}`,
      subtitle: `${cfg.name}：${cfg.stageBubbles[0]}`,
      accentColor: CAMP_HEX[cfg.camp],
      leftPortrait: getIdolAssets(idolId).portrait,
    });

    schedule(() => {
      setStageAlertCutIn(null);
      const cur = battleRef.current;
      if (!cur) return;
      const afterBurst = usePersonalBurst(cur, idolId);
      handleBattleUpdate(afterBurst, cur);
      if (afterBurst.status === 'ongoing') {
        setBattlePhase('player');
      }
    }, Math.round(780 / speed));
  };

  // Strictly sequential Cut-in choreography: Enter -> Hold -> Exit -> Clear -> Apply Damage & Numbers -> Wait Victory
  const triggerChoreographedUltimate = (unitId: UnitId) => {
    if (!battle || battlePhase !== 'player' || battle.encoreGauge < 100) return;

    const unit = UNIT_SYNERGIES.find((u) => u.id === unitId);
    if (!unit) return;
    const banner: ActiveCutInBanner = {
      title: `★ ${unit.name}`,
      line: unit.cutInLine,
      accentColor: unit.accentColor,
      members: unit.members,
      phase: 'entering',
    };

    clearScheduledTimers();
    setStageAlertCutIn(null);
    setReorderMode(false);
    setReorderSourceId(null);
    setBattlePhase('cutin');
    setBattleBanner(banner.title);
    setCutInBanner(banner);
    audioEngine.playCutInFanfare();

    schedule(() => {
      audioEngine.playCutInSparkle();
      setCutInBanner((c) => (c ? { ...c, phase: 'holding' } : c));
    }, 240);

    schedule(() => {
      setCutInBanner((c) => (c ? { ...c, phase: 'exiting' } : c));
    }, Math.round(960 / speed));

    schedule(() => {
      setCutInBanner(null);
      setBattleBanner(null);
    }, Math.round(1280 / speed));

    // Apply damage AFTER cut-in exits completely so damage numbers and particles are 100% visible!
    schedule(() => {
      const cur = battleRef.current;
      if (!cur) return;
      audioEngine.playCutInImpact();
      const afterUlt = useUnitUltimate(cur, unitId);
      handleBattleUpdate(afterUlt, cur);
      if (afterUlt.status === 'ongoing') {
        setBattlePhase('player');
      }
    }, Math.round(1330 / speed));
  };

  // Sequential animated enemy turn playback with KO collapse & relief Cut-in pacing
  const triggerAnimatedEnemyTurn = () => {
    const startBattle = battleRef.current;
    if (!startBattle || battlePhase !== 'player' || startBattle.status !== 'ongoing') return;
    clearScheduledTimers();
    setStageAlertCutIn(null);
    setReorderMode(false);
    setReorderSourceId(null);
    setBattlePhase('enemy_turn');
    setBattleBanner('⚠ 敌方行动回合');

    const livingIndices = startBattle.enemies
      .map((e, i) => (e.hp > 0 ? i : -1))
      .filter((i) => i !== -1);

    const stepMs = Math.round(880 / speed);

    const finishEnemyTurn = () => {
      const cur = battleRef.current;
      if (!cur || cur.status !== 'ongoing') return;
      setStageAlertCutIn(null);
      setBattle(beginNextPlayerTurn(cur));
      setBattleBanner(null);
      setBattlePhase('player');
    };

    const runStep = (pos: number) => {
      if (pos >= livingIndices.length) {
        schedule(finishEnemyTurn, Math.round(280 / speed));
        return;
      }
      const enemyIdx = livingIndices[pos];
      const cur = battleRef.current;
      if (!cur || cur.status !== 'ongoing') return;
      const enemy = cur.enemies[enemyIdx];
      if (!enemy || enemy.hp <= 0) {
        runStep(pos + 1);
        return;
      }
      setBattleBanner(`⚠ ${enemy.name} · ${enemy.currentIntent.label}`);

      const prevSeq = cur.nextEventSeq;
      const afterStep = executeEnemyStep(cur, enemyIdx);
      setBattle(afterStep);

      const newEvents = afterStep.events.filter((ev) => ev.id > prevSeq);
      const maxDelayGroup = newEvents.reduce((mx, ev) => Math.max(mx, ev.delayGroup ?? 0), 0);
      const koEv = newEvents.find((ev) => ev.kind === 'ko' && ev.targetIdolId);
      const swapEv = newEvents.find((ev) => ev.kind === 'swap' && ev.targetIdolId);

      let extraPauseMs = stepMs;
      if (koEv?.targetIdolId && swapEv?.targetIdolId) {
        const koName = IDOL_MAP[koEv.targetIdolId].name;
        const subName = IDOL_MAP[swapEv.targetIdolId].name;
        extraPauseMs = Math.round(1380 / speed);
        audioEngine.playReliefAlert();
        flashStageAlert(
          {
            kind: 'relief',
            title: `⚡ 紧急替补登台！`,
            subtitle: `${koName} 撤退 ➔ ${subName} 紧急顶上！`,
            accentColor: '#6be0ff',
            leftPortrait: getIdolAssets(koEv.targetIdolId).portrait,
            rightPortrait: getIdolAssets(swapEv.targetIdolId).portrait,
          },
          Math.round(1220 / speed),
        );
      } else if (koEv?.targetIdolId) {
        const koName = IDOL_MAP[koEv.targetIdolId].name;
        extraPauseMs = Math.round(1040 / speed);
        flashStageAlert(
          {
            kind: 'ko',
            title: `⚠ ${koName} 体力耗尽！`,
            subtitle: '暂无可顶替的后援成员',
            accentColor: '#ff4d6d',
            leftPortrait: getIdolAssets(koEv.targetIdolId).portrait,
          },
          Math.round(920 / speed),
        );
      }
      extraPauseMs = Math.max(extraPauseMs, Math.round((880 + maxDelayGroup * 620) / speed));

      if (afterStep.status === 'victory') {
        clearScheduledTimers();
        setStageAlertCutIn(null);
        handleBattleVictory(afterStep, Math.round((1300 + maxDelayGroup * 620) / speed));
      } else if (afterStep.status === 'defeat') {
        clearScheduledTimers();
        setStageAlertCutIn(null);
        handleBattleDefeat(afterStep);
      } else {
        schedule(() => runStep(pos + 1), extraPauseMs);
      }
    };

    schedule(() => runStep(0), 180);
  };

  const handleBattleIdolClick = (clickedId: IdolId) => {
    if (!battle) return;
    if (reorderMode && battlePhase === 'player') {
      if (!reorderSourceId) {
        setReorderSourceId(clickedId);
        return;
      }
      if (reorderSourceId === clickedId) {
        setReorderSourceId(null);
        return;
      }
      const idxA = battle.active.findIndex((a) => a.id === reorderSourceId);
      const idxB = battle.active.findIndex((a) => a.id === clickedId);
      if (idxA !== -1 && idxB !== -1) {
        setBattle(swapActivePositions(battle, idxA, idxB));
      }
      setReorderSourceId(null);
      setReorderMode(false);
      return;
    }
    setSelectedIdolId(clickedId);
  };

  const battleIdol =
    battle?.active.find((a) => a.id === selectedIdolId && !a.ko) ??
    battle?.active.find((a) => !a.ko) ??
    battle?.active[0] ??
    null;
  const battleIdolCfg = battleIdol ? IDOL_MAP[battleIdol.id] : null;
  const activeUnitList = useMemo(
    () => (battle ? UNIT_SYNERGIES.filter((u) => battle.activeUnitIds.includes(u.id)) : []),
    [battle],
  );
  const partialUnitList = useMemo(
    () => (battle ? UNIT_SYNERGIES.filter((u) => battle.partialUnitIds.includes(u.id)) : []),
    [battle],
  );
  const mapSynergies = useMemo(
    () => (run ? computePartySynergies(run.activeOrder, run.benchOrder) : null),
    [run],
  );
  const stripInspectors = {
    onInspectIdol: (id: IdolId, stars: 1 | 2 | 3) => setInspectIdol({ id, stars }),
    onInspectRelic: (rid: string) => setInspectRelicId(rid),
    onInspectCard: (cid: string) => setInspectCardId(cid),
    onInspectCamp: (camp: Camp) => setInspectCamp(camp),
    onInspectUnit: (unit: UnitSynergyConfig) => setInspectUnit(unit),
  };
  const visualBattleIdols = useMemo(
    () => (battle ? [...battle.active].reverse() : []),
    [battle],
  );
  const frontBattleIdolId = battle?.active.find((a) => !a.ko)?.id ?? battle?.active[0]?.id;

  // Konomi's shop discount is a bench aura — active when she sits on bench
  const hasKonomiDiscount = Boolean(run && run.benchOrder.includes('konomi'));
  const hasRushContract = Boolean(run && run.relicIds.includes('takagi_rush_contract'));
  const hasKotoriShop = Boolean(activeShop?.isKotoriShop);
  const priceMult =
    (hasKonomiDiscount ? 0.85 : 1.0) * (hasRushContract || hasKotoriShop ? 0.7 : 1.0);

  const returnToMapFromRecruit = (nextRun: RunState, isActAdvance = false) => {
    if (!isActAdvance) {
      setScreen('map');
      return;
    }
    const actStoryKey = `act_${nextRun.act}_intro` as StorySceneKey;
    const isEnteringNewAct = !(nextRun.seenStoryIds ?? []).includes(actStoryKey);
    playStoryIfNew(nextRun, actStoryKey, (rAfter) => {
      setScreen('map');
      if (isEnteringNewAct) {
        triggerActTransitionIfNew(rAfter);
      }
    });
  };

  const completeLoot = (nextRun: RunState) => {
    setPendingLootCardReplace(null);
    if (activeLoot?.pendingBossAdvance) {
      updateRun({
        ...nextRun,
        pendingEncounter: {
          kind: 'recruit',
          title: '关底凯旋 · 招募伙伴加入冒险',
          choices: rollRecruitPool(nextRun, 3),
          pendingBossAdvance: true,
          rescueMessage: activeLoot.rescueMessage,
        },
      });
      setScreen('recruit');
      return;
    }
    updateRun({ ...nextRun, pendingEncounter: undefined });
    setScreen('map');
  };

  const sharedOwnedIds: Set<IdolId> | undefined =
    screen === 'battle' && battle
      ? new Set([...battle.active, ...battle.bench].map((i) => i.id))
      : run
        ? new Set([...run.activeOrder, ...run.benchOrder])
        : undefined;

  const sharedReserveIds: Set<IdolId> | undefined = run
    ? new Set(
        (Object.keys(run.roster) as IdolId[]).filter(
          (id) => !run.activeOrder.includes(id) && !run.benchOrder.includes(id),
        ),
      )
    : undefined;

  const renderPocketReplaceList = (
    pocketCards: string[],
    onReplace: (idx: number) => void,
    suffix?: string,
  ) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {pocketCards.map((oldCid, idx) => (
        <button
          key={`${oldCid}_${idx}`}
          type="button"
          className="pixel-btn choice-block-btn"
          style={{ display: 'flex', alignItems: 'center', gap: 8 }}
          {...longPress.bind(() => setInspectCardId(oldCid))}
          onClick={() => onReplace(idx)}
        >
          <SpriteImg
            sprite={getCardAsset(oldCid)}
            alt={CARD_MAP[oldCid]?.name}
            style={{ width: 26, height: 26, flexShrink: 0 }}
          />
          <div style={{ minWidth: 0 }}>
            <div>
              <strong>替换：{CARD_MAP[oldCid]?.name}</strong>
              {suffix}
            </div>
            <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
              {CARD_MAP[oldCid]?.summary}
            </div>
          </div>
        </button>
      ))}
    </div>
  );

  const starUpIdol = starUpToast ? IDOL_MAP[starUpToast.idolId] : null;

  return (
    <KeywordTooltipProvider>
    <div className={`game-shell ${screen === 'battle' ? 'mood-stage' : 'mood-theater'}`}>
      <div className={`lights-curtain ${curtainActive ? 'active' : ''}`} />
      {wipeOverlay && (
        <div className={`stage-wipe-overlay ${wipeOverlay.phase}`}>
          <div className="stage-wipe-blade" />
          <div className="stage-wipe-badge" style={{ borderColor: wipeOverlay.accent }}>
            <span className="stage-wipe-title" style={{ color: wipeOverlay.accent }}>
              {wipeOverlay.title}
            </span>
            <span className="stage-wipe-sub">{wipeOverlay.subtitle}</span>
          </div>
        </div>
      )}
      {actTransition && (
        <div className="act-transition-overlay" onClick={() => setActTransition(null)}>
          <div className="act-curtain-left" />
          <div className="act-curtain-right" />
          <div className="act-title-card">
            <div className="act-eyebrow">ACT 0{actTransition.act} · STAGE OPEN</div>
            <h2 className="act-main-title">{actTransition.title}</h2>
            <div className="act-world-sub">{actTransition.worldName}</div>
            <div style={{ marginTop: 10 }}>
              <span className="pixel-tag tag-gold">{actTransition.forecastTitle}</span>
            </div>
          </div>
        </div>
      )}
      {starUpToast && starUpIdol && (
        <div
          key={`${starUpToast.idolId}-${starUpToast.stars}`}
          className={`starup-toast pixel-box${starUpToast.stars === 3 ? ' is-awakened' : ''}`}
          style={{ borderLeftColor: CAMP_BORDER_LIGHT[starUpIdol.camp] }}
          role="status"
          aria-live="polite"
        >
          <SpriteImg
            sprite={getIdolAssets(starUpToast.idolId).portrait}
            alt={starUpIdol.name}
            className="starup-toast-portrait"
            style={{ borderColor: CAMP_BORDER_LIGHT[starUpIdol.camp] }}
          />
          <div className="starup-toast-body">
            <span className="starup-toast-kicker">
              {starUpToast.stars === 3 ? `满星觉醒 · ${starUpIdol.star3Awakening.name}` : '升星突破'}
            </span>
            <strong className="starup-toast-name">{starUpIdol.name}</strong>
          </div>
          <div className="starup-toast-stars" aria-label={`${starUpToast.stars}星`}>
            {([1, 2, 3] as const).map((n) => (
              <GameIcon
                key={n}
                name="star"
                size={13}
                className={
                  n > starUpToast.stars
                    ? 'starup-star is-dim'
                    : n === starUpToast.stars
                      ? 'starup-star is-new'
                      : 'starup-star'
                }
              />
            ))}
          </div>
        </div>
      )}
      {butterflyReveal && (() => {
        const bIdol = IDOL_MAP[butterflyReveal.idolId];
        return (
          <div className="modal-backdrop">
            <div
              className="modal-panel pixel-box butterfly-reveal-card"
              role="dialog"
              aria-modal="true"
              aria-label="彩蝶反转 SSR 降临"
            >
              <div className="butterfly-cutin-banner">
                <GameIcon name="sparkles" size={14} />
                <span>✦ 彩蝶反转 · SSR 降临！ ✦</span>
                <GameIcon name="sparkles" size={14} />
              </div>

              <div className="butterfly-morph-stage" aria-hidden="true">
                {(['white', 'rainbow'] as const).map((kind) => {
                  const wingPath =
                    'M32 23 C25 8, 5 4, 6 20 C6 28, 17 31, 28 28 C16 31, 12 41, 21 43 C27 44, 30 36, 32 30 C34 36, 37 44, 43 43 C52 41, 48 31, 36 28 C47 31, 58 28, 58 20 C59 4, 39 8, 32 23 Z';
                  return (
                    <svg key={kind} className={`butterfly-wing-${kind}`} viewBox="0 0 64 48" width="54" height="40">
                      {kind === 'rainbow' && (
                        <defs>
                          <linearGradient id="rainbowButterflyGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                            <stop offset="0%" stopColor="#ff4d94" />
                            <stop offset="35%" stopColor="#ffd84d" />
                            <stop offset="70%" stopColor="#4cb5ff" />
                            <stop offset="100%" stopColor="#c084fc" />
                          </linearGradient>
                        </defs>
                      )}
                      <path
                        d={wingPath}
                        fill={kind === 'rainbow' ? 'url(#rainbowButterflyGrad)' : '#fffef9'}
                        stroke={kind === 'rainbow' ? '#fffef7' : '#cbd5e1'}
                        strokeWidth="2"
                      />
                      <rect x="30.5" y="16" width="3" height="17" rx="1.5" fill={kind === 'rainbow' ? '#fffef7' : '#e2e8f0'} />
                    </svg>
                  );
                })}
              </div>

              <SpriteImg
                sprite={getIdolAssets(butterflyReveal.idolId).portrait}
                alt={bIdol.name}
                className="item-icon-frame butterfly-idol-portrait"
                style={{ width: 72, height: 72, borderColor: CAMP_BORDER_LIGHT[bIdol.camp] }}
              />

              <div className="surface-callout-warm" style={{ width: '100%' }}>
                <strong style={{ fontSize: 15, color: 'var(--ink-main)' }}>
                  {bIdol.name} 直接以 ★{butterflyReveal.targetStars} 闪耀登场！
                </strong>
                <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 4 }}>
                  {butterflyReveal.targetStars === 3
                    ? `已解锁满星觉醒「${bIdol.star3Awakening.name}」`
                    : `${bIdol.rpgClass} · 基础属性大幅提升`}
                </div>
              </div>

              <button
                type="button"
                className="pixel-btn pixel-btn-primary"
                style={{ alignSelf: 'stretch' }}
                onClick={butterflyReveal.onDone}
              >
                收下伙伴
              </button>
            </div>
          </div>
        );
      })()}

      {/* ================= GRAND TITLE SPLASH ================= */}
      {screen === 'title' && (
        <TitleScreen
          savedRunPreview={savedRunPreview}
          codexPct={codexPct}
          onStartNewGame={() => withCurtain(() => setScreen('setup'))}
          onResumeRun={() => withCurtain(() => resumeSavedRun())}
          onOpenCodex={() => setCodexOpen(true)}
          onOpenAbout={() => setAboutOpen(true)}
        />
      )}

      {/* ================= STAGE SETUP (STARTER & DIFFICULTY) ================= */}
      {screen === 'setup' && (
        <main className="setup-screen">
          <header className="setup-header pixel-box">
            <div className="setup-header-left">
              <button
                type="button"
                className="pixel-btn"
                onClick={() => withCurtain(() => setScreen('title'))}
              >
                <GameIcon name="arrow-left" size={13} />
                <span>首页</span>
              </button>
              <div className="setup-header-title">
                <strong>公演编成</strong>
                <span className="hide-mobile">选择难度与初始 3 人小队</span>
              </div>
            </div>
            <div className="difficulty-row">
              <button
                type="button"
                className={`pixel-btn ${difficulty === 'normal' ? 'pixel-btn-primary' : ''}`}
                onClick={() => setDifficulty('normal')}
              >
                普通模式 (3幕)
              </button>
              <button
                type="button"
                className={`pixel-btn ${difficulty === 'million_mix' ? 'pixel-btn-primary' : ''}`}
                disabled={!meta.millionMixUnlocked}
                onClick={() => setDifficulty('million_mix')}
              >
                {meta.millionMixUnlocked ? 'Million Mix (4幕)' : 'Million Mix (通关解锁)'}
              </button>
              <button type="button" className="pixel-btn" onClick={() => setGuideOpen(true)}>
                <GameIcon name="book" size={13} />
                <span>玩法介绍</span>
              </button>
              <AudioModeButton compact />
            </div>
          </header>

          <section className="panel-section pixel-box" style={{ minHeight: 0 }}>
            <div className="section-heading">
              <div className="heading-title">
                <span>选择初始 3 人冒险小队</span>
              </div>
              <div className="heading-actions">
                <span className="pixel-tag">点头像/遗物看详情</span>
              </div>
            </div>
            <div className="scroll-inner">
              <div className="starter-grid">
                {STARTER_PACKS.map((pack) => {
                  const starterRelic = RELIC_MAP[pack.starterRelicId];
                  return (
                    <div
                      key={pack.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setStarterId(pack.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') setStarterId(pack.id);
                      }}
                      className={`starter-card ${starterId === pack.id ? 'selected' : ''}`}
                    >
                      <div className="starter-card-head">
                        <strong className="starter-name">{pack.name}</strong>
                        <button
                          type="button"
                          className="pixel-tag starter-relic-pill"
                          style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                          onClick={(e) => {
                            e.stopPropagation();
                            setInspectRelicId(pack.starterRelicId);
                          }}
                        >
                          <SpriteImg
                            sprite={getRelicAsset(pack.starterRelicId)}
                            alt={starterRelic.name}
                            style={{ width: 16, height: 16, flexShrink: 0 }}
                          />
                          <span>{starterRelic.name}</span>
                        </button>
                      </div>
                      <div className="starter-avatars">
                        {pack.idolIds.map((id) => {
                          const iCfg = IDOL_MAP[id];
                          const campColor = CAMP_BORDER_LIGHT[iCfg.camp];
                          return (
                            <button
                              key={id}
                              type="button"
                              className="starter-idol-btn"
                              onClick={(e) => {
                                e.stopPropagation();
                                setInspectIdol({ id, stars: 1 });
                              }}
                            >
                              <span className="starter-portrait-wrap">
                                <SpriteImg
                                  sprite={getIdolAssets(id).portrait}
                                  alt={iCfg.name}
                                  className="mini-portrait"
                                  style={{ borderColor: campColor, borderWidth: 2 }}
                                />
                                <span className={`starter-spec-badge badge-${iCfg.specialty}`}>
                                  {SPEC_SHORT[iCfg.specialty]}
                                </span>
                              </span>
                              <span className="starter-idol-name">{iCfg.name}</span>
                            </button>
                          );
                        })}
                      </div>
                      <div className="starter-roster-line">
                        {pack.idolIds
                          .map(
                            (id) =>
                              `${IDOL_MAP[id].name}(${IDOL_MAP[id].rpgClass}·${SPEC_SHORT[IDOL_MAP[id].specialty]})`,
                          )
                          .join(' / ')}
                      </div>
                      <span className="starter-tagline">{pack.tagline}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          <footer className="setup-footer pixel-box">
            <div className="title-footer-desc">
              <span className="title-footer-text">
                <strong>{selectedStarterPack.name}</strong>：{selectedStarterPack.tagline}
              </span>
              {savedRunPreview && (
                <span className="pixel-tag" style={{ fontSize: 10.5 }}>
                  开演将开启新进度（原 Act {savedRunPreview.act} 存档将覆盖）
                </span>
              )}
            </div>
            <div className="title-footer-btns">
              <button
                type="button"
                className="pixel-btn pixel-btn-primary start-run-btn"
                onClick={startNewRun}
              >
                <span>拉开帷幕 · 出发！</span>
                <GameIcon name="play" size={13} />
              </button>
            </div>
          </footer>
        </main>
      )}

      {/* ================= ADVENTURE MAP ================= */}
      {screen === 'map' && run && mapSynergies && (
        <main className="map-screen">
          <header className="map-topbar pixel-box">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="pixel-btn"
                onClick={() => {
                  setBattle(null);
                  if (run.difficulty === 'normal' || meta.millionMixUnlocked) {
                    setDifficulty(run.difficulty);
                  }
                  setScreen('title');
                }}
              >
                <GameIcon name="arrow-left" size={13} />
                <span>主菜单</span>
              </button>
              <strong>{ACT_MAP[run.act].title}</strong>
              <span className="pixel-tag hide-mobile">{ACT_MAP[run.act].worldName}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 13 }}>
              <span className="pixel-tag tag-gold">{run.funds}G</span>
              <span className="hide-mobile">
                出战 <strong>{run.activeOrder.length}/{ACT_MAP[run.act].activeCap}</strong> · 后援{' '}
                <strong>{run.benchOrder.length}/{ACT_MAP[run.act].benchCap}</strong>
              </span>
              <button type="button" className="pixel-btn pixel-btn-primary" onClick={() => setFormationOpen(true)}>
                <GameIcon name="swap" size={13} />
                <span>编排队伍</span>
              </button>
              <AudioModeButton compact />
            </div>
          </header>

          <div className="forecast-strip pixel-box hide-mobile">
            <span>
              <strong>阶段运势 · {ACT_FORECASTS.find((f) => f.id === run.forecastId)?.title}：</strong>
              {ACT_FORECASTS.find((f) => f.id === run.forecastId)?.summary}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span>遗物：</span>
              {run.relicIds.map((rid) => {
                const rel = RELIC_MAP[rid];
                if (!rel) return null;
                return (
                  <button
                    key={rid}
                    type="button"
                    className={`relic-icon-btn rarity-${rel.rarity}`}
                    onClick={() => setInspectRelicId(rid)}
                    aria-label={rel.name}
                  >
                    <SpriteImg sprite={getRelicAsset(rid)} alt={rel.name} />
                  </button>
                );
              })}
            </div>
          </div>

          <section
            className={`adventure-map-shell pixel-box map-biome-${ACT_MAP[run.act].biomeKey}`}
            style={{
              backgroundImage: `url("${getMapBackgroundAsset(ACT_MAP[run.act].biomeKey)}")`,
            }}
          >
            <AdventureMap map={run.map} onSelectNode={handleSelectMapNode} />
          </section>

          <footer className="party-strip-bar pixel-box">
            <div className="party-mini-list hide-mobile">
              {[...run.activeOrder].reverse().map((id) => {
                const entry = run.roster[id];
                const cfg = IDOL_MAP[id];
                const campColor = CAMP_BORDER_LIGHT[cfg.camp];
                const isFront = id === run.activeOrder[0];
                return (
                  <button
                    key={id}
                    type="button"
                    className="party-mini-chip"
                    style={{ borderColor: campColor, borderLeft: `3.5px solid ${campColor}` }}
                    onClick={() => setInspectIdol({ id, stars: entry.stars })}
                  >
                    <SpriteImg
                      sprite={getIdolAssets(id).portrait}
                      alt={cfg.name}
                      style={{ border: `1.5px solid ${campColor}` }}
                    />
                    <div style={{ textAlign: 'left' }}>
                      <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 3 }}>
                        <span>{isFront ? '🛡前·' : ''}{cfg.name} ★{entry.stars}</span>
                        <span className={`pixel-tag spec-${cfg.specialty}`} style={{ fontSize: 9.5, padding: '0 4px' }}>
                          {SPEC_SHORT[cfg.specialty]}
                        </span>
                      </div>
                      <div className={getHpTextClass(entry.hp, entry.maxHp)} style={{ fontSize: 10 }}>
                        HP {entry.hp}/{entry.maxHp}
                      </div>
                    </div>
                  </button>
                );
              })}
              {run.benchOrder.map((id) => {
                const entry = run.roster[id];
                const cfg = IDOL_MAP[id];
                const campColor = CAMP_BORDER_LIGHT[cfg.camp];
                return (
                  <button
                    key={id}
                    type="button"
                    className="party-mini-chip bench-chip"
                    style={{ borderColor: campColor, borderLeft: `3.5px solid ${campColor}` }}
                    onClick={() => setInspectIdol({ id, stars: entry.stars })}
                  >
                    <SpriteImg
                      sprite={getIdolAssets(id).portrait}
                      alt={cfg.name}
                      style={{ border: `1.5px solid ${campColor}` }}
                    />
                    <div style={{ textAlign: 'left' }}>
                      <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 3 }}>
                        <span>[后]{cfg.name} ★{entry.stars}</span>
                        <span className={`pixel-tag spec-${cfg.specialty}`} style={{ fontSize: 9.5, padding: '0 4px' }}>
                          {SPEC_SHORT[cfg.specialty]}
                        </span>
                      </div>
                      <div className={getHpTextClass(entry.hp, entry.maxHp)} style={{ fontSize: 10 }}>
                        HP {entry.hp}/{entry.maxHp}
                      </div>
                    </div>
                  </button>
                );
              })}
              {(Object.keys(run.roster) as IdolId[])
                .filter((id) => !run.activeOrder.includes(id) && !run.benchOrder.includes(id))
                .map((id) => {
                  const entry = run.roster[id];
                  const cfg = IDOL_MAP[id];
                  const campColor = CAMP_BORDER_LIGHT[cfg.camp];
                  return (
                    <button
                      key={id}
                      type="button"
                      className="party-mini-chip reserve-chip"
                      style={{ borderColor: campColor, borderLeft: `3.5px solid ${campColor}` }}
                      onClick={() => setInspectIdol({ id, stars: entry.stars })}
                    >
                      <SpriteImg
                        sprite={getIdolAssets(id).portrait}
                        alt={cfg.name}
                        style={{ border: `1.5px solid ${campColor}` }}
                      />
                      <div style={{ textAlign: 'left' }}>
                        <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 3 }}>
                          <span>[休]{cfg.name} ★{entry.stars}</span>
                          <span className={`pixel-tag spec-${cfg.specialty}`} style={{ fontSize: 9.5, padding: '0 4px' }}>
                            {SPEC_SHORT[cfg.specialty]}
                          </span>
                        </div>
                        <div className={getHpTextClass(entry.hp, entry.maxHp)} style={{ fontSize: 10 }}>
                          HP {entry.hp}/{entry.maxHp}
                        </div>
                      </div>
                    </button>
                  );
                })}
            </div>
            <div className="hide-mobile" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <span className={`pixel-tag ${run.difficulty === 'million_mix' ? 'tag-gold' : ''}`}>
                {run.difficulty === 'million_mix' ? '★ Million Mix' : '普通模式'}
              </span>
              {CAMP_SYNERGIES.filter((cs) => mapSynergies.campCounts[cs.camp] >= 2).map((cs) => {
                const cnt = mapSynergies.campCounts[cs.camp];
                return (
                  <button
                    key={cs.camp}
                    type="button"
                    className="pixel-tag"
                    style={{ borderColor: cs.color, color: cs.color, cursor: 'pointer' }}
                    onClick={() => setInspectCamp(cs.camp)}
                  >
                    {cnt >= 4 ? '★' : '◐'} {cs.label} {cnt}人 ⓘ
                  </button>
                );
              })}
              {mapSynergies.activeUnitIds.map((uid) => {
                const unit = UNIT_SYNERGIES.find((u) => u.id === uid);
                if (!unit) return null;
                return (
                  <button
                    key={uid}
                    type="button"
                    className="pixel-tag tag-active"
                    onClick={() => setInspectUnit(unit)}
                  >
                    ★ {unit.name} ⓘ
                  </button>
                );
              })}
              {mapSynergies.partialUnitIds.map((uid) => {
                const unit = UNIT_SYNERGIES.find((u) => u.id === uid);
                if (!unit) return null;
                return (
                  <button
                    key={uid}
                    type="button"
                    className="pixel-tag tag-partial"
                    onClick={() => setInspectUnit(unit)}
                  >
                    ◐ {unit.name} ⓘ
                  </button>
                );
              })}
            </div>

            {/* Mobile compact single-line map footer */}
            <div
              className="show-mobile-flex"
              style={{ width: '100%', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'nowrap', minWidth: 0 }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'nowrap', minWidth: 0 }}>
                <span
                  className={`pixel-tag ${run.difficulty === 'million_mix' ? 'tag-gold' : ''}`}
                  style={{ fontSize: 10, padding: '2px 5px' }}
                >
                  {run.difficulty === 'million_mix' ? 'MM模式' : '普通模式'}
                </span>
                {run.relicIds.slice(0, 4).map((rid) => {
                  const rel = RELIC_MAP[rid];
                  if (!rel) return null;
                  return (
                    <button
                      key={rid}
                      type="button"
                      className={`relic-icon-btn rarity-${rel.rarity}`}
                      onClick={() => setInspectRelicId(rid)}
                      aria-label={rel.name}
                    >
                      <SpriteImg sprite={getRelicAsset(rid)} alt={rel.name} />
                    </button>
                  );
                })}
                {run.relicIds.length > 4 && (
                  <span style={{ fontSize: 10.5, fontWeight: 800, flexShrink: 0 }}>
                    +{run.relicIds.length - 4}
                  </span>
                )}
              </div>
              <button
                type="button"
                className="pixel-btn"
                style={{ fontSize: 11, padding: '4px 8px', flexShrink: 0 }}
                onClick={() => setMapOverviewOpen(true)}
              >
                运势/队伍 ({Object.keys(run.roster).length}人)
              </button>
            </div>
          </footer>

          {/* Mobile Map Overview Modal */}
          {mapOverviewOpen && (
            <div className="modal-backdrop" onClick={() => setMapOverviewOpen(false)}>
              <div className="modal-panel pixel-box" onClick={(e) => e.stopPropagation()}>
                <div className="section-heading">
                  <div className="heading-title">
                    <span>{ACT_MAP[run.act].worldName} · 队伍与运势</span>
                  </div>
                  <div className="heading-actions">
                    <span className={`pixel-tag ${run.difficulty === 'million_mix' ? 'tag-gold' : ''}`}>
                      {run.difficulty === 'million_mix' ? 'Million Mix' : '普通模式'}
                    </span>
                    <button type="button" className="pixel-btn btn-sm" onClick={() => setMapOverviewOpen(false)}>
                      关闭
                    </button>
                  </div>
                </div>
                <div className="scroll-inner" style={{ gap: 10 }}>
                  <div className="detail-skill-card">
                    <strong>阶段运势 · {ACT_FORECASTS.find((f) => f.id === run.forecastId)?.title}</strong>
                    <div>{ACT_FORECASTS.find((f) => f.id === run.forecastId)?.summary}</div>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {(Object.keys(run.roster) as IdolId[]).map((id) => {
                      const entry = run.roster[id];
                      const cfg = IDOL_MAP[id];
                      const campColor = CAMP_BORDER_LIGHT[cfg.camp];
                      const isBench = run.benchOrder.includes(id);
                      const isReserve = !run.activeOrder.includes(id) && !isBench;
                      return (
                        <button
                          key={id}
                          type="button"
                          className={`party-mini-chip ${isBench ? 'bench-chip' : isReserve ? 'reserve-chip' : ''}`}
                          style={{ borderColor: campColor, borderLeft: `3.5px solid ${campColor}` }}
                          onClick={() => setInspectIdol({ id, stars: entry.stars })}
                        >
                          <SpriteImg
                            sprite={getIdolAssets(id).portrait}
                            alt={cfg.name}
                            style={{ border: `1.5px solid ${campColor}` }}
                          />
                          <div style={{ textAlign: 'left' }}>
                            <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 3 }}>
                              <span>
                                {isReserve ? '[休]' : isBench ? '[后]' : id === run.activeOrder[0] ? '🛡前·' : ''}
                                {cfg.name} ★{entry.stars}
                              </span>
                              <span className={`pixel-tag spec-${cfg.specialty}`} style={{ fontSize: 9.5, padding: '0 4px' }}>
                                {SPEC_SHORT[cfg.specialty]}
                              </span>
                            </div>
                            <div className={getHpTextClass(entry.hp, entry.maxHp)} style={{ fontSize: 10 }}>
                              {entry.hp}/{entry.maxHp}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {CAMP_SYNERGIES.map((cs) => {
                      const cnt = mapSynergies.campCounts[cs.camp];
                      return (
                        <button
                          key={cs.camp}
                          type="button"
                          className="pixel-tag"
                          style={{
                            borderColor: cs.color,
                            color: cs.color,
                            cursor: 'pointer',
                            background: cnt >= 2 ? 'rgba(255, 225, 90, 0.14)' : undefined,
                          }}
                          onClick={() => setInspectCamp(cs.camp)}
                        >
                          {cnt >= 4 ? '★ ' : cnt >= 2 ? '◐ ' : ''}
                          {cs.label} {cnt}人 ⓘ
                        </button>
                      );
                    })}
                    {(mapSynergies.activeUnitIds.length > 0 || mapSynergies.partialUnitIds.length > 0) && (
                      <>
                        {mapSynergies.activeUnitIds.map((uid) => {
                          const unit = UNIT_SYNERGIES.find((u) => u.id === uid);
                          if (!unit) return null;
                          return (
                            <button
                              key={uid}
                              type="button"
                              className="pixel-tag tag-active"
                              onClick={() => setInspectUnit(unit)}
                            >
                              ★ {unit.name} ⓘ
                            </button>
                          );
                        })}
                        {mapSynergies.partialUnitIds.map((uid) => {
                          const unit = UNIT_SYNERGIES.find((u) => u.id === uid);
                          if (!unit) return null;
                          return (
                            <button
                              key={uid}
                              type="button"
                              className="pixel-tag tag-partial"
                              onClick={() => setInspectUnit(unit)}
                            >
                              ◐ {unit.name} ⓘ
                            </button>
                          );
                        })}
                      </>
                    )}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {run.relicIds.map((rid) => {
                      const rel = RELIC_MAP[rid];
                      if (!rel) return null;
                      return (
                        <button
                          key={rid}
                          type="button"
                          className="pixel-btn"
                          style={{ fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 5 }}
                          onClick={() => setInspectRelicId(rid)}
                        >
                          <SpriteImg sprite={getRelicAsset(rid)} alt={rel.name} className="item-icon-frame" style={{ width: 20, height: 20 }} />
                          {rel.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>
      )}

      {/* ================= SIDE-VIEW RPG BATTLE ================= */}
      {screen === 'battle' && run && battle && (
        <main className="battle-screen">
          <header className="battle-topbar pixel-box">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontSize: 12 }}>
              <span className="pixel-tag" style={{ borderColor: '#ff4d94', color: '#ffd9ea' }}>
                {battle.isBoss ? 'BOSS' : battle.isElite ? '强敌' : `第 ${battle.turn} 回合`}
              </span>
              <span>
                AP <span className="num-readout">{battle.ap}/{battle.maxAp}</span>
              </span>
              <div className="resonance-hud">
                <span style={{ fontSize: 11, fontWeight: 800 }}>共鸣</span>
                {[0, 1, 2].map((slotIdx) => {
                  const note = battle.resonanceTrack[slotIdx];
                  return (
                    <span
                      key={`${slotIdx}_${note ?? 'empty'}`}
                      className={`note-slot ${note ? `${note} is-filled` : ''}`}
                    >
                      {note === 'jam' ? '杂' : note ? SPEC_SHORT[note] : '·'}
                    </span>
                  );
                })}
                <span className="hide-mobile resonance-preview-text" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                  {getResonancePreviewLabel(battle.resonanceTrack)}
                </span>
                <button
                  type="button"
                  className="pixel-tag"
                  style={{ cursor: 'pointer', padding: '1px 5px' }}
                  onClick={() => setResonanceGuideOpen(true)}
                >
                  ⓘ
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <div className="encore-meter-box">
                <span style={{ fontSize: 11, fontWeight: 800 }}>
                  Encore <span className="num-readout encore-pct-num">{battle.encoreGauge}%</span>
                </span>
                <div className="encore-bar-track">
                  <div
                    className={`encore-bar-fill ${
                      battle.encoreGauge >= 100
                        ? 'is-ready-100'
                        : battle.difficulty === 'million_mix' && battle.encoreGauge >= 50
                          ? 'is-ready-50'
                          : ''
                    }`}
                    style={{ width: `${battle.encoreGauge}%` }}
                  />
                </div>
              </div>
              <button
                type="button"
                className="pixel-btn"
                style={{ padding: '4px 8px', fontSize: 11 }}
                onClick={() => setSpeed((s) => (s === 1 ? 2 : s === 2 ? 3 : 1))}
              >
                {speed}x
              </button>
              <AudioModeButton compact />
            </div>
          </header>

          <section className="battle-main-grid">
            <div className="canvas-wrapper pixel-box">
              <BattleCanvas
                battle={battle}
                biomeKey={ACT_MAP[battle.act].biomeKey}
                selectedIdolId={battleIdol?.id ?? selectedIdolId}
                reorderSourceId={reorderMode ? reorderSourceId : null}
                speed={speed}
                onSelectIdol={handleBattleIdolClick}
                onSelectEnemy={(uid) => setBattle({ ...battle, selectedEnemyUid: uid })}
                onInspectIdol={(id) => {
                  const matched =
                    battle.active.find((a) => a.id === id) ?? battle.bench.find((b) => b.id === id);
                  setInspectIdol({ id, stars: matched?.stars ?? run.roster[id]?.stars ?? 1 });
                }}
                onInspectEnemy={(eid, liveEnemy) => setInspectEnemy({ enemyId: eid, liveEnemy })}
              />

              {battleBanner && battlePhase !== 'victory_wait' && (
                <div className="phase-overlay-pill">{battleBanner}</div>
              )}
              {battlePhase === 'victory_wait' && battleBanner && (
                <div className={`victory-climax-banner ${battle.status === 'defeat' ? 'defeat' : ''}`}>
                  {battle.status === 'victory' ? '✦ STAGE CLEAR! · 战斗胜利 ✦' : battleBanner}
                </div>
              )}
              {reorderMode && (
                <div className="phase-overlay-pill" style={{ borderColor: '#4cb5ff', color: '#dcf2ff' }}>
                  {reorderSourceId
                    ? `已选 ${IDOL_MAP[reorderSourceId].name}，点另一人互换位置`
                    : '调整站位中：请先后点选 2 名出战偶像'}
                  （{battle.freeSwapsLeft > 0 ? '本战免费 1 次' : '耗 1 AP'}）
                </div>
              )}

              {stageAlertCutIn && (
                <div
                  className="relief-cutin-banner"
                  style={{ borderColor: stageAlertCutIn.accentColor }}
                >
                  {(stageAlertCutIn.leftPortrait || stageAlertCutIn.rightPortrait) && (
                    <div className="relief-cutin-portraits">
                      {stageAlertCutIn.leftPortrait && (
                        <SpriteImg
                          sprite={stageAlertCutIn.leftPortrait}
                          alt=""
                          style={{
                            borderColor: stageAlertCutIn.accentColor,
                            opacity: stageAlertCutIn.kind === 'relief' ? 0.6 : 1,
                          }}
                        />
                      )}
                      {stageAlertCutIn.kind === 'relief' && (
                        <span style={{ color: '#6be0ff', fontWeight: 900, fontSize: 16 }}>➔</span>
                      )}
                      {stageAlertCutIn.rightPortrait && (
                        <SpriteImg
                          sprite={stageAlertCutIn.rightPortrait}
                          alt=""
                          style={{ borderColor: stageAlertCutIn.accentColor }}
                        />
                      )}
                    </div>
                  )}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
                    <strong style={{ color: stageAlertCutIn.accentColor, fontSize: 14 }}>
                      {stageAlertCutIn.title}
                    </strong>
                    <span style={{ fontSize: 12, color: '#f8faff' }}>{stageAlertCutIn.subtitle}</span>
                  </div>
                </div>
              )}

              {cutInBanner && (
                <div
                  className={`cutin-banner cutin-${cutInBanner.phase}`}
                  style={{ borderColor: cutInBanner.accentColor }}
                >
                  <div className="cutin-portraits">
                    {cutInBanner.members.map((id) => (
                      <SpriteImg
                        key={id}
                        sprite={getIdolAssets(id).portrait}
                        alt={IDOL_MAP[id].name}
                      />
                    ))}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    <strong style={{ color: 'var(--accent-gold)', fontSize: 15 }}>
                      {cutInBanner.title}
                    </strong>
                    <span style={{ fontSize: 12, color: '#f8faff' }}>{cutInBanner.line}</span>
                  </div>
                </div>
              )}
            </div>

            <aside className="battle-sidebar">
              <div className="panel-section pixel-box">
                <div className="section-heading">
                  <div className="heading-title">
                    <span>阵容羁绊 & 遗物</span>
                  </div>
                  <div className="heading-actions">
                    <span className="pixel-tag tag-gold">{battle.fundsSnapshot}G</span>
                  </div>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {CAMP_SYNERGIES.map((cs) => {
                    const cnt = battle.campCounts[cs.camp];
                    return (
                      <button
                        key={cs.camp}
                        type="button"
                        className="pixel-tag"
                        style={{
                          borderColor: cs.color,
                          color: cs.color,
                          cursor: 'pointer',
                          background: cnt >= 2 ? 'rgba(255, 225, 90, 0.14)' : undefined,
                        }}
                        onClick={() => setInspectCamp(cs.camp)}
                      >
                        {cnt >= 4 ? '★ ' : cnt >= 2 ? '◐ ' : ''}
                        {cs.label} {cnt} ⓘ
                      </button>
                    );
                  })}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                  {battle.relicIds.map((rid) => {
                    const rel = RELIC_MAP[rid];
                    if (!rel) return null;
                    return (
                      <button
                        key={rid}
                        type="button"
                        className={`relic-icon-btn rarity-${rel.rarity}`}
                        onClick={() => setInspectRelicId(rid)}
                        aria-label={rel.name}
                      >
                        <SpriteImg sprite={getRelicAsset(rid)} alt={rel.name} />
                      </button>
                    );
                  })}
                </div>
              </div>

              {battleIdol && battleIdolCfg && (
                <div className="panel-section pixel-box" style={{ flex: 1 }}>
                  <div className="section-heading" style={{ gap: 6 }}>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button
                        type="button"
                        className={`pixel-btn ${sidebarTab === 'status' ? 'pixel-btn-primary' : ''}`}
                        style={{ fontSize: 11, padding: '3px 8px' }}
                        onClick={() => setSidebarTab('status')}
                      >
                        角色状态
                      </button>
                      <button
                        type="button"
                        className={`pixel-btn ${sidebarTab === 'log' ? 'pixel-btn-primary' : ''}`}
                        style={{ fontSize: 11, padding: '3px 8px' }}
                        onClick={() => setSidebarTab('log')}
                      >
                        战斗日志 ({battle.combatLogs.length})
                      </button>
                    </div>
                    {sidebarTab === 'status' && (
                      <button
                        type="button"
                        className="pixel-tag"
                        style={{ cursor: 'pointer' }}
                        onClick={() => setInspectIdol({ id: battleIdol.id, stars: battleIdol.stars })}
                      >
                        详情 ⓘ
                      </button>
                    )}
                  </div>

                  {sidebarTab === 'status' ? (
                    <div className="scroll-inner" style={{ fontSize: 12 }}>
                      <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                        <span>{battleIdolCfg.name} · {battleIdolCfg.rpgClass} ★{battleIdol.stars}</span>
                        <span
                          className="pixel-tag"
                          style={{
                            fontSize: 10,
                            padding: '0 5px',
                            borderColor: CAMP_HEX[battleIdolCfg.camp],
                            color: CAMP_HEX[battleIdolCfg.camp],
                          }}
                        >
                          {CAMP_LABEL[battleIdolCfg.camp]}
                        </span>
                        <span className={`pixel-tag spec-${battleIdolCfg.specialty}`} style={{ fontSize: 10, padding: '0 5px' }}>
                          {SPEC_SHORT[battleIdolCfg.specialty]}
                        </span>
                      </div>
                      <div>
                        生命 <span className={`num-readout ${getHpTextClass(battleIdol.hp, battleIdol.maxHp)}`}>{battleIdol.hp}/{battleIdol.maxHp}</span> ·
                        攻击 <span className="num-readout">{battleIdol.atk}</span>
                        {battleIdol.atkBuffPct + battleIdol.tempAtkBuffPct > 0 && (
                          <span style={{ color: '#ffe15a', fontWeight: 800 }}>
                            {' '}(+{battleIdol.atkBuffPct + battleIdol.tempAtkBuffPct}% →{' '}
                            {Math.round(
                              battleIdol.atk * (1 + (battleIdol.atkBuffPct + battleIdol.tempAtkBuffPct) / 100),
                            )}
                            )
                          </span>
                        )}
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                        {battleIdol.atkBuffPct + battleIdol.tempAtkBuffPct > 0 && (
                          <span className="pixel-tag" style={{ borderColor: '#ffe15a', color: '#ffe15a' }}>
                            ▲ 攻击 +{battleIdol.atkBuffPct + battleIdol.tempAtkBuffPct}%
                          </span>
                        )}
                        {battleIdol.weakTurns > 0 && (
                          <span className="pixel-tag" style={{ borderColor: '#c084fc', color: '#c084fc' }}>
                            <KeywordTrigger keyword="虚弱" className="kw-trigger">⬇ 虚弱 {battleIdol.weakTurns}回合</KeywordTrigger>
                          </span>
                        )}
                        {battleIdol.shield > 0 && (
                          <span className="pixel-tag" style={{ borderColor: '#6be0ff', color: '#6be0ff' }}>
                            <KeywordTrigger keyword="护盾" className="kw-trigger">🛡 护盾 {battleIdol.shield}</KeywordTrigger>
                          </span>
                        )}
                        {battleIdol.evadeCharges > 0 && (
                          <span className="pixel-tag" style={{ borderColor: '#93c5fd', color: '#93c5fd' }}>
                            <KeywordTrigger keyword="灵巧" className="kw-trigger">
                              {battleIdol.evadeBonusStacks > 0
                                ? `💨 灵巧 (+${battleIdol.evadeBonusStacks * 35}%反)`
                                : '💨 灵巧'}
                            </KeywordTrigger>
                          </span>
                        )}
                        {(battleIdol.nextCritGuaranteed || battle.partyNextCrit) && (
                          <span className="pixel-tag" style={{ borderColor: '#ff8ad4', color: '#ff8ad4' }}>
                            <KeywordTrigger keyword="下击必暴" className="kw-trigger">🎯 下击必暴</KeywordTrigger>
                          </span>
                        )}
                        {battleIdol.id === 'shizuka' && (
                          <span className="pixel-tag">
                            <KeywordTrigger keyword="剑气" className="kw-trigger">✦ 水月剑气 {battleIdol.swordStacks}/6</KeywordTrigger>
                          </span>
                        )}
                        {battleIdol.id === 'tsumugi' && (
                          <span className="pixel-tag">
                            <KeywordTrigger keyword="印记" className="kw-trigger">✿ 和风印记 {battleIdol.marks}/6</KeywordTrigger>
                          </span>
                        )}
                        {battleIdol.id === 'anna' && (
                          <span className="pixel-tag">{battleIdol.vividOn ? '⚡ ON 爆发态' : 'OFF 蓄电态'}</span>
                        )}
                      </div>
                      <div className="detail-skill-card" style={{ marginTop: 4 }}>
                        <strong>后援光环 · {battleIdolCfg.benchAura.name}</strong>
                        <div><KeywordText text={battleIdolCfg.benchAura.summary} /></div>
                      </div>
                    </div>
                  ) : (
                    <div className="scroll-inner">
                      <BattleLogList logs={battle.combatLogs} />
                    </div>
                  )}
                </div>
              )}
            </aside>
          </section>

          {/* Fixed-Height Single-Viewport Battle Console */}
          <footer className="battle-console pixel-box">
            <div className="console-row-top">
              <div className="active-idol-tabs">
                {visualBattleIdols.map((idol) => {
                  const cfg = IDOL_MAP[idol.id];
                  const isFront = idol.id === frontBattleIdolId;
                  const isReSrc = reorderMode && reorderSourceId === idol.id;
                  const hpPct = Math.max(0, Math.min(100, Math.round((idol.hp / Math.max(1, idol.maxHp)) * 100)));
                  return (
                    <button
                      key={idol.id}
                      type="button"
                      aria-disabled={idol.ko}
                      onClick={() => {
                        if (idol.ko) return;
                        handleBattleIdolClick(idol.id);
                      }}
                      {...longPress.bind(() => setInspectIdol({ id: idol.id, stars: idol.stars }))}
                      className={`pixel-btn idol-tab-btn ${idol.ko ? 'is-disabled' : ''} ${
                        isReSrc ? 'reorder-picked' : battleIdol?.id === idol.id ? 'selected' : ''
                      }`}
                      style={{ borderTop: `3px solid ${CAMP_HEX[cfg.camp]}` }}
                    >
                      <SpriteImg sprite={getIdolAssets(idol.id).portrait} alt={cfg.name} />
                      <div style={{ minWidth: 48 }}>
                        <div style={{ fontWeight: 800, whiteSpace: 'nowrap' }}>
                          {isFront ? '🛡' : ''}
                          {cfg.name}{' '}
                          <span style={{ color: 'var(--accent-gold)' }}>{SPEC_SHORT[cfg.specialty]}</span>
                        </div>
                        <div
                          className={idol.ko ? 'hp-text-critical' : getHpTextClass(idol.hp, idol.maxHp)}
                          style={{ fontSize: 10, fontVariantNumeric: 'tabular-nums' }}
                        >
                          {idol.ko ? '倒下' : `${idol.hp}/${idol.maxHp}`}
                        </div>
                        <div className="idol-tab-hpbar">
                          <div
                            className="idol-tab-hpfill"
                            style={{
                              width: `${hpPct}%`,
                              background: getHpBarColor(idol.hp, idol.maxHp),
                            }}
                          />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="console-right-actions">
                <button
                  type="button"
                  className="pixel-btn show-mobile-inline"
                  onClick={() => setBattleInfoOpen(true)}
                >
                  情报
                </button>
                <button
                  type="button"
                  className="pixel-btn hide-mobile"
                  onClick={() => {
                    const targeted = battle.enemies.find((e) => e.uid === battle.selectedEnemyUid) ?? battle.enemies.find((e) => e.hp > 0);
                    if (targeted) setInspectEnemy({ enemyId: targeted.configId, liveEnemy: targeted });
                  }}
                >
                  敌方情报
                </button>
                <button
                  type="button"
                  className="pixel-btn"
                  onClick={() => setLogModalOpen(true)}
                >
                  日志
                </button>
                <button
                  type="button"
                  className={`pixel-btn ${reorderMode ? 'pixel-btn-primary' : ''}`}
                  disabled={
                    battle.active.filter((a) => !a.ko).length <= 1 ||
                    battlePhase !== 'player' ||
                    (!reorderMode && battle.freeSwapsLeft <= 0 && battle.ap < 1)
                  }
                  onClick={() => {
                    setReorderMode((r) => !r);
                    setReorderSourceId(null);
                  }}
                >
                  {reorderMode ? '取消' : '换位'}
                </button>
                <button
                  type="button"
                  className="pixel-btn"
                  disabled={battle.pocketCards.length === 0 || battlePhase !== 'player'}
                  onClick={() => setPocketOpen(true)}
                >
                  锦囊({battle.pocketCards.length}/{MAX_POCKET_CARDS})
                </button>
                <button
                  type="button"
                  className="pixel-btn"
                  disabled={battle.bench.filter((b) => !b.ko).length === 0 || battlePhase !== 'player'}
                  onClick={() => {
                    setSwapActiveIdx(
                      Math.max(0, battle.active.findIndex((a) => a.id === battleIdol?.id)),
                    );
                    setBenchModalOpen(true);
                  }}
                >
                  后援({battle.bench.filter((b) => !b.ko).length})
                </button>
              </div>
            </div>

            <div className="ultimate-console-strip">
              <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--ink-muted)', flexShrink: 0 }}>
                组合必杀：
              </span>
              {activeUnitList.length > 0 || partialUnitList.length > 0 ? (
                <>
                  {activeUnitList.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      className={`pixel-btn ult-chip-btn ${
                        battle.encoreGauge >= 100 && battlePhase === 'player' ? 'ult-ready' : ''
                      }`}
                      style={{ borderColor: u.accentColor }}
                      onClick={() => setInspectUnit(u)}
                    >
                      ★ {u.name}
                    </button>
                  ))}
                  {partialUnitList.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      className={`pixel-btn ult-chip-btn ${
                        battle.encoreGauge >= 100 && battlePhase === 'player' ? 'ult-ready' : ''
                      }`}
                      style={{ borderColor: u.accentColor, opacity: 0.92 }}
                      onClick={() => setInspectUnit(u)}
                    >
                      ◐ {u.name}
                    </button>
                  ))}
                </>
              ) : (
                <span style={{ fontSize: 11, color: 'var(--ink-muted)', whiteSpace: 'nowrap' }}>
                  暂未凑齐组合羁绊
                </span>
              )}
              {battle.difficulty === 'million_mix' && battleIdol && (
                <button
                  type="button"
                  className={`pixel-btn ult-chip-btn ${
                    battle.encoreGauge >= 50 &&
                    !battleIdol.ko &&
                    !battle.turnFlags[`burst_${battleIdol.id}`] &&
                    battlePhase === 'player'
                      ? 'ult-ready'
                      : ''
                  }`}
                  style={{ borderColor: CAMP_HEX[IDOL_MAP[battleIdol.id].camp] }}
                  onClick={() => setBurstModalOpen(true)}
                >
                  {battle.turnFlags[`burst_${battleIdol.id}`] ? '✓ 爆发已用' : '⚡ 个人爆发'}
                </button>
              )}
            </div>

            {battleIdol && (
              <div className="show-mobile-flex mobile-idol-status-bar">
                <span style={{ fontSize: 10, fontWeight: 800, color: 'var(--ink-muted)', flexShrink: 0 }}>
                  {IDOL_MAP[battleIdol.id].name}状态：
                </span>
                {battleIdol.id === 'anna' && (
                  <span
                    className="mobile-status-chip"
                    style={{
                      borderColor: battleIdol.vividOn ? '#d8b4fe' : '#94a3b8',
                      color: battleIdol.vividOn ? '#e9d5ff' : '#cbd5e1',
                    }}
                  >
                    {battleIdol.vividOn ? '⚡ ON 爆发态' : 'OFF 蓄电态'}
                  </span>
                )}
                {battleIdol.id === 'shizuka' && (
                  <span className="mobile-status-chip" style={{ borderColor: '#60a5fa', color: '#bfdbfe' }}>
                    <KeywordTrigger keyword="剑气" className="kw-trigger">✦ 剑气 {battleIdol.swordStacks}/6</KeywordTrigger>
                  </span>
                )}
                {battleIdol.id === 'tsumugi' && (
                  <span className="mobile-status-chip" style={{ borderColor: '#c4b5fd', color: '#ede9fe' }}>
                    <KeywordTrigger keyword="印记" className="kw-trigger">✿ 印记 {battleIdol.marks}/6</KeywordTrigger>
                  </span>
                )}
                {battleIdol.atkBuffPct + battleIdol.tempAtkBuffPct > 0 && (
                  <span className="mobile-status-chip" style={{ borderColor: '#ffe15a', color: '#ffe15a' }}>
                    ▲ 攻+{battleIdol.atkBuffPct + battleIdol.tempAtkBuffPct}%
                  </span>
                )}
                {battleIdol.weakTurns > 0 && (
                  <span className="mobile-status-chip" style={{ borderColor: '#c084fc', color: '#c084fc' }}>
                    <KeywordTrigger keyword="虚弱" className="kw-trigger">⬇ 虚弱{battleIdol.weakTurns}</KeywordTrigger>
                  </span>
                )}
                {battleIdol.shield > 0 && (
                  <span className="mobile-status-chip" style={{ borderColor: '#6be0ff', color: '#6be0ff' }}>
                    <KeywordTrigger keyword="护盾" className="kw-trigger">🛡 护盾{battleIdol.shield}</KeywordTrigger>
                  </span>
                )}
                {battleIdol.evadeCharges > 0 && (
                  <span className="mobile-status-chip" style={{ borderColor: '#93c5fd', color: '#93c5fd' }}>
                    <KeywordTrigger keyword="灵巧" className="kw-trigger">
                      {battleIdol.evadeBonusStacks > 0
                        ? `💨 灵巧+${battleIdol.evadeBonusStacks}`
                        : '💨 灵巧'}
                    </KeywordTrigger>
                  </span>
                )}
                {(battleIdol.nextCritGuaranteed || battle.partyNextCrit) && (
                  <span className="mobile-status-chip" style={{ borderColor: '#ff8ad4', color: '#ff8ad4' }}>
                    <KeywordTrigger keyword="下击必暴" className="kw-trigger">🎯 下击必暴</KeywordTrigger>
                  </span>
                )}
                {battleIdol.id !== 'anna' &&
                  battleIdol.id !== 'shizuka' &&
                  battleIdol.id !== 'tsumugi' &&
                  battleIdol.atkBuffPct + battleIdol.tempAtkBuffPct === 0 &&
                  battleIdol.weakTurns === 0 &&
                  battleIdol.shield === 0 &&
                  battleIdol.evadeCharges === 0 &&
                  !battleIdol.nextCritGuaranteed &&
                  !battle.partyNextCrit && (
                    <span className="mobile-status-chip" style={{ color: 'var(--ink-muted)' }}>
                      状态正常
                    </span>
                  )}
              </div>
            )}

            <div className="console-row-bottom">
              {battleIdol && battleIdolCfg && (
                <div className="skills-action-row">
                  {[1, 2].map((slot) => {
                    const sk = slot === 1 ? battleIdolCfg.skill1 : battleIdolCfg.skill2;
                    const canCast =
                      battlePhase === 'player' &&
                      !battleIdol.ko &&
                      battle.ap >= sk.apCost &&
                      battle.status === 'ongoing';
                    return (
                      <button
                        key={sk.id}
                        type="button"
                        aria-disabled={!canCast}
                        className={`pixel-btn skill-cast-btn ${!canCast ? 'is-disabled' : ''}`}
                        {...longPress.bind(() => setInspectSkill({ idolId: battleIdol.id, skill: sk }))}
                        onClick={() => {
                          if (!canCast) return;
                          audioEngine.playNotePush(
                            battleIdolCfg.specialty,
                            battle.resonanceTrack.length,
                          );
                          handleBattleUpdate(
                            useIdolSkill(battle, battleIdol.id, slot as 1 | 2, battle.selectedEnemyUid),
                          );
                        }}
                      >
                        <div className="skill-cast-header">
                          <span className="skill-cast-name" title={sk.name}>
                            {sk.name}
                          </span>
                          <span className={`pixel-tag skill-ap-pill spec-${battleIdolCfg.specialty}`}>
                            {sk.apCost}AP·{SPEC_SHORT[battleIdolCfg.specialty]}
                          </span>
                        </div>
                        <span className="skill-cast-desc">
                          <KeywordText text={sk.summary} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                className="pixel-btn pixel-btn-primary end-turn-btn"
                disabled={battlePhase !== 'player' || battle.status !== 'ongoing'}
                onClick={triggerAnimatedEnemyTurn}
              >
                {battlePhase === 'enemy_turn' ? '敌方行动…' : '结束回合 ▶'}
              </button>
            </div>
          </footer>

          {/* Tactical Pocket Cards Modal */}
          {pocketOpen && (
            <div className="modal-backdrop" onClick={() => setPocketOpen(false)}>
              <div className="modal-panel pixel-box" onClick={(e) => e.stopPropagation()}>
                <div className="section-heading">
                  <div className="heading-title">
                    <span>制作人战术锦囊</span>
                  </div>
                  <div className="heading-actions">
                    <button type="button" className="pixel-btn btn-sm" onClick={() => setPocketOpen(false)}>
                      关闭
                    </button>
                  </div>
                </div>
                <div className="scroll-inner">
                  {battle.pocketCards.map((cid, idx) => {
                    const card = CARD_MAP[cid];
                    if (!card) return null;
                    return (
                      <button
                        key={`${cid}_${idx}`}
                        type="button"
                        className="pixel-btn choice-block-btn"
                        style={{ display: 'flex', alignItems: 'center', gap: 10 }}
                        {...longPress.bind(() => setInspectCardId(cid))}
                        onClick={() => {
                          setPocketOpen(false);
                          handleBattleUpdate(
                            useTacticalCard(battle, idx, battle.selectedEnemyUid, battleIdol?.id),
                          );
                        }}
                      >
                        <SpriteImg
                          sprite={getCardAsset(cid)}
                          alt={card.name}
                          className="item-icon-frame"
                          style={{ width: 34, height: 34, flexShrink: 0 }}
                        />
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                          <strong>{card.name}</strong>
                          <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                            <KeywordText text={card.summary} />
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Bench Swap Modal */}
          {benchModalOpen && (
            <div className="modal-backdrop" onClick={() => setBenchModalOpen(false)}>
              <div className="modal-panel pixel-box" onClick={(e) => e.stopPropagation()}>
                <div className="section-heading">
                  <div className="heading-title">
                    <span>
                      后援轮换（本战免费剩 {battle.freeSwapsLeft} 次，超出耗 1 AP）
                    </span>
                  </div>
                  <div className="heading-actions">
                    <button type="button" className="pixel-btn btn-sm" onClick={() => setBenchModalOpen(false)}>
                      关闭
                    </button>
                  </div>
                </div>
                <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                  先选换下位置，再点后援偶像上场：
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {battle.active.map((a, idx) => {
                    const aCfg = IDOL_MAP[a.id];
                    return (
                      <button
                        key={a.id}
                        type="button"
                        className={`pixel-btn ${swapActiveIdx === idx ? 'pixel-btn-primary' : ''}`}
                        style={{ borderTop: `3px solid ${CAMP_HEX[aCfg.camp]}` }}
                        {...longPress.bind(() => setInspectIdol({ id: a.id, stars: a.stars }))}
                        onClick={() => setSwapActiveIdx(idx)}
                      >
                        {aCfg.name}·{SPEC_SHORT[aCfg.specialty]} (<span className={getHpTextClass(a.hp, a.maxHp)}>{a.hp}/{a.maxHp}</span>)
                      </button>
                    );
                  })}
                </div>
                <div className="scroll-inner">
                  {battle.bench.map((b, bIdx) => {
                    const bCfg = IDOL_MAP[b.id];
                    const bCampColor = CAMP_HEX[bCfg.camp];
                    const swapBlocked = b.ko || (battle.freeSwapsLeft <= 0 && battle.ap < 1);
                    return (
                      <button
                        key={b.id}
                        type="button"
                        aria-disabled={swapBlocked}
                        className={`pixel-btn choice-block-btn ${swapBlocked ? 'is-disabled' : ''}`}
                        style={{ display: 'flex', alignItems: 'center', gap: 10, borderColor: bCampColor, borderLeft: `4px solid ${bCampColor}` }}
                        {...longPress.bind(() => setInspectIdol({ id: b.id, stars: b.stars }))}
                        onClick={() => {
                          if (swapBlocked) return;
                          setBenchModalOpen(false);
                          const outIdol = battle.active[swapActiveIdx];
                          handleBattleUpdate(swapBenchIdol(battle, swapActiveIdx, bIdx));
                          setSelectedIdolId(b.id);
                          flashStageAlert(
                            {
                              kind: 'swap',
                              title: `⇄ 后援登台 · ${bCfg.name}`,
                              subtitle: outIdol
                                ? `接替 ${IDOL_MAP[outIdol.id].name} 上场演出！`
                                : '切入战斗舞台！',
                              accentColor: '#6be0ff',
                              rightPortrait: getIdolAssets(b.id).portrait,
                            },
                            Math.round(700 / speed),
                          );
                        }}
                      >
                        <SpriteImg
                          sprite={getIdolAssets(b.id).portrait}
                          alt={bCfg.name}
                          className="item-icon-frame"
                          style={{ width: 42, height: 42, flexShrink: 0, borderColor: bCampColor, borderWidth: 2 }}
                        />
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                            <strong>{bCfg.name} · {bCfg.rpgClass}</strong>
                            <span
                              className="pixel-tag"
                              style={{ fontSize: 9.5, padding: '0 4px', borderColor: bCampColor, color: bCampColor }}
                            >
                              {CAMP_LABEL[bCfg.camp]}
                            </span>
                            <span className={`pixel-tag spec-${bCfg.specialty}`} style={{ fontSize: 9.5, padding: '0 4px' }}>
                              {SPEC_SHORT[bCfg.specialty]}
                            </span>
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                            HP <span className={getHpTextClass(b.hp, b.maxHp)}>{b.hp}/{b.maxHp}</span> · <KeywordText text={bCfg.benchAura.summary} />
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </main>
      )}

      {/* ================= BATTLE LOOT SCREEN (MOB CARDS / ELITE & BOSS RELICS) ================= */}
      {screen === 'loot' && run && activeLoot && (
        <main className="encounter-screen">
          <div className="encounter-card pixel-box">
            <RunStatusStrip run={run} {...stripInspectors} />
            <div className="section-heading">
              <div className="heading-title">
                <span>
                  {activeLoot.source === 'boss'
                    ? '👑 守关头目秘宝：选择 1 件稀有遗物'
                    : activeLoot.source === 'rainbow'
                      ? '🌈 虹色卓柏卡布拉捕获奖励：三选一'
                      : activeLoot.source === 'event_fishing'
                        ? '🎣 秘境钓获秘宝：选择 1 件稀有遗物'
                        : activeLoot.source === 'elite'
                          ? '💀 强敌战利品：选择 1 件剧场遗物'
                          : '🎁 战斗补给：选择 1 张战术锦囊'}
                </span>
              </div>
              <div className="heading-actions">
                <span className="pixel-tag tag-gold">{run.funds}G</span>
              </div>
            </div>
            {activeLoot.rescueMessage && (
              <div className="surface-callout-warm">
                <strong>【剧本清醒】</strong>{activeLoot.rescueMessage}
              </div>
            )}

            {/* Rainbow Chupacabra 3-choice reward */}
            {activeLoot.source === 'rainbow' && (() => {
              const rCamp = activeLoot.rainbowTrainingCamp ?? 'princess';
              const rCampMeta = CAMP_SYNERGIES.find((c) => c.camp === rCamp)!;
              const eligibleCampIdols = (Object.keys(run.roster) as IdolId[]).filter(
                (id) => IDOL_MAP[id].camp === rCamp && run.roster[id].stars < 3,
              );
              const rRelic = activeLoot.rainbowRelicId ? RELIC_MAP[activeLoot.rainbowRelicId] : undefined;
              return (
                <div className="choice-grid-3 recruit-grid">
                  <div className="pixel-box recruit-option">
                    <div className="recruit-info-col">
                      <strong>+120G 剧场赏金</strong>
                      <span className="pixel-tag tag-gold">丰厚经费</span>
                      <span style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                        直接领取 +120 金币用于旅商工坊采购。
                      </span>
                    </div>
                    <button
                      type="button"
                      className="pixel-btn pixel-btn-primary"
                      style={{ fontSize: 12 }}
                      onClick={() => completeLoot({ ...run, funds: run.funds + 120 })}
                    >
                      领取金币
                    </button>
                  </div>

                  <div className="pixel-box recruit-option" style={{ borderColor: rCampMeta.color }}>
                    <SpriteImg
                      sprite={getTrainingAsset(rCamp)}
                      alt={rCampMeta.label}
                      className="item-icon-frame"
                      style={{ width: 48, height: 48, padding: 3, borderColor: rCampMeta.color }}
                    />
                    <div className="recruit-info-col">
                      <strong>{rCampMeta.label} 大师特训</strong>
                      <span className="pixel-tag">定向升星</span>
                      <span style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                        免费指定 1 名未满星 {rCampMeta.label} 偶像升 +1★。
                      </span>
                    </div>
                    <button
                      type="button"
                      className="pixel-btn pixel-btn-primary"
                      style={{ fontSize: 12 }}
                      disabled={eligibleCampIdols.length === 0}
                      onClick={() =>
                        setMasterTrainingModal({
                          mode: 'rainbow',
                          camp: rCamp,
                          cost: 0,
                          title: `🌈 ${rCampMeta.label} 虹光大师特训`,
                        })
                      }
                    >
                      {eligibleCampIdols.length === 0 ? '该阵营已满星' : '选择偶像'}
                    </button>
                  </div>

                  {rRelic ? (
                    <div className="pixel-box recruit-option">
                      <button
                        type="button"
                        className="icon-inspect-btn"
                        onClick={() => setInspectRelicId(rRelic.id)}
                        aria-label={`查看 ${rRelic.name} 详情`}
                      >
                        <SpriteImg
                          sprite={getRelicAsset(rRelic.id)}
                          alt={rRelic.name}
                          className="item-icon-frame"
                          style={{ width: 48, height: 48, padding: 3 }}
                        />
                      </button>
                      <div className="recruit-info-col">
                        <strong>{rRelic.name}</strong>
                        <span className={`pixel-tag ${rRelic.rarity === 'rare' ? 'tag-gold' : ''}`}>
                          {rRelic.rarity === 'rare' ? '稀有遗物' : '剧场遗物'}
                        </span>
                        <span style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                          <KeywordText text={rRelic.summary} />
                        </span>
                      </div>
                      <button
                        type="button"
                        className="pixel-btn pixel-btn-primary"
                        style={{ fontSize: 12 }}
                        onClick={() => completeLoot(applyRelicAcquisitionToRun(run, rRelic.id))}
                      >
                        收下遗物
                      </button>
                    </div>
                  ) : (
                    <div className="pixel-box recruit-option">
                      <div className="recruit-info-col">
                        <strong>+150G 宝藏折算</strong>
                        <span className="pixel-tag tag-gold">全遗物已集齐</span>
                        <span style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                          所有常规稀有遗物均已持有，改为领取 +150G！
                        </span>
                      </div>
                      <button
                        type="button"
                        className="pixel-btn pixel-btn-primary"
                        style={{ fontSize: 12 }}
                        onClick={() => completeLoot({ ...run, funds: run.funds + 150 })}
                      >
                        领取 150G
                      </button>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Elite optional Master Training bonus */}
            {activeLoot.source === 'elite' && activeLoot.trainingCamp && !activeLoot.trainingUsed && (
              <div
                className="surface-callout-warm"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <SpriteImg
                    sprite={getTrainingAsset(activeLoot.trainingCamp)}
                    alt={activeLoot.trainingCamp}
                    className="item-icon-frame"
                    style={{ width: 34, height: 34, padding: 2 }}
                  />
                  <div>
                    <strong>
                      ★ 战后特训：{CAMP_SYNERGIES.find((c) => c.camp === activeLoot.trainingCamp)?.label} 大师特训
                    </strong>
                    <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                      免费为队内 1 名该阵营未满星成员升 1 星
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="pixel-btn pixel-btn-primary btn-sm"
                  onClick={() =>
                    setMasterTrainingModal({
                      mode: 'elite',
                      camp: activeLoot.trainingCamp,
                      cost: 0,
                      title: `${CAMP_SYNERGIES.find((c) => c.camp === activeLoot.trainingCamp)?.label} 战后免费特训`,
                    })
                  }
                >
                  选择偶像
                </button>
              </div>
            )}

            {/* Relic 3-pick-1 (Elite / Boss) */}
            {activeLoot.relics.length > 0 && (
              <div className="choice-grid-3 recruit-grid">
                {activeLoot.relics.map((rid) => {
                  const rel = RELIC_MAP[rid];
                  if (!rel) return null;
                  return (
                    <div key={rid} className="pixel-box recruit-option">
                      <button
                        type="button"
                        className="icon-inspect-btn"
                        onClick={() => setInspectRelicId(rid)}
                        aria-label={`查看 ${rel.name} 详情`}
                      >
                        <SpriteImg
                          sprite={getRelicAsset(rid)}
                          alt={rel.name}
                          className="item-icon-frame"
                          style={{ width: 48, height: 48, padding: 3 }}
                        />
                      </button>
                      <div className="recruit-info-col">
                        <strong>{rel.name}</strong>
                        <span className={`pixel-tag ${rel.rarity === 'cursed' ? 'tag-cursed' : ''}`}>
                          {rel.rarity === 'cursed' ? '双刃遗物' : rel.rarity === 'rare' ? '稀有遗物' : '剧场遗物'}
                        </span>
                        <span style={{ fontSize: 11, color: 'var(--ink-muted)' }}><KeywordText text={rel.summary} /></span>
                      </div>
                      <button
                        type="button"
                        className="pixel-btn pixel-btn-primary"
                        style={{ fontSize: 12 }}
                        onClick={() => completeLoot(applyRelicAcquisitionToRun(run, rid))}
                      >
                        收下遗物
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Mob Tactical Card 2-pick-1 */}
            {activeLoot.source === 'mob' && !pendingLootCardReplace && (
              <div className="choice-grid-3 recruit-grid">
                {activeLoot.cards.map((cid) => {
                  const card = CARD_MAP[cid];
                  if (!card) return null;
                  return (
                    <div key={cid} className="pixel-box recruit-option">
                      <button
                        type="button"
                        className="icon-inspect-btn"
                        onClick={() => setInspectCardId(cid)}
                        aria-label={`查看 ${card.name} 详情`}
                      >
                        <SpriteImg
                          sprite={getCardAsset(cid)}
                          alt={card.name}
                          className="item-icon-frame"
                          style={{ width: 44, height: 44, padding: 3 }}
                        />
                      </button>
                      <div className="recruit-info-col">
                        <strong>{card.name}</strong>
                        <span style={{ fontSize: 11, color: 'var(--ink-muted)' }}><KeywordText text={card.summary} /></span>
                      </div>
                      <button
                        type="button"
                        className="pixel-btn pixel-btn-primary"
                        style={{ fontSize: 12 }}
                        onClick={() => {
                          if (run.pocketCards.length < MAX_POCKET_CARDS) {
                            completeLoot(withPocketCard(run, cid));
                          } else {
                            setPendingLootCardReplace(cid);
                          }
                        }}
                      >
                        {run.pocketCards.length < MAX_POCKET_CARDS ? '收入行囊' : '替换携带'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Pocket card replacement picker when already at 3/3 */}
            {pendingLootCardReplace && (
              <div className="surface-callout-warm" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <strong>
                  锦囊行囊已满 ({MAX_POCKET_CARDS}/{MAX_POCKET_CARDS})：选择要替换掉的旧锦囊，放入「{CARD_MAP[pendingLootCardReplace]?.name}」
                </strong>
                {renderPocketReplaceList(run.pocketCards, (idx) => {
                  completeLoot(withPocketCard(run, pendingLootCardReplace, idx));
                })}
                <button
                  type="button"
                  className="pixel-btn btn-sm"
                  style={{ alignSelf: 'flex-start' }}
                  onClick={() => setPendingLootCardReplace(null)}
                >
                  ← 返回重选其他战利品
                </button>
              </div>
            )}

            {activeLoot.source !== 'rainbow' && (
              <button
                type="button"
                className="pixel-btn"
                onClick={() => {
                  const bonusGold = activeLoot.source === 'mob' ? 20 : 45;
                  completeLoot({ ...run, funds: run.funds + bonusGold });
                }}
              >
                跳过并领取 +{activeLoot.source === 'mob' ? 20 : 45} 金币继续前进
              </button>
            )}
          </div>
        </main>
      )}

      {/* ================= RECRUIT SCREEN (NO FORMATION EDIT BUTTON, NO PLACEMENT TOAST) ================= */}
      {screen === 'recruit' && run && activeRecruit && (
        <main className="encounter-screen">
          <div className="encounter-card pixel-box">
            <RunStatusStrip run={run} {...stripInspectors} />
            <div className="section-heading">
              <div className="heading-title">
                <span>{activeRecruit.title}</span>
              </div>
              <div className="heading-actions">
                <span className="pixel-tag tag-gold">{run.funds}G</span>
              </div>
            </div>
            {activeRecruit.rescueMessage && (
              <div className="surface-callout-warm">
                <strong>【剧本清醒】</strong>{activeRecruit.rescueMessage}
              </div>
            )}
            <div className="choice-grid-3 recruit-grid">
              {activeRecruit.choices.map((id) => {
                const cfg = IDOL_MAP[id];
                const campColor = CAMP_BORDER_LIGHT[cfg.camp];
                const existing = run.roster[id];
                const nextStar = existing ? Math.min(3, existing.stars + 1) : 1;
                return (
                  <div
                    key={id}
                    className="pixel-box recruit-option"
                    style={{ borderColor: campColor, borderLeft: `4px solid ${campColor}` }}
                  >
                    <button
                      type="button"
                      className="icon-inspect-btn"
                      onClick={() => setInspectIdol({ id, stars: nextStar as 1 | 2 | 3 })}
                      aria-label={`查看 ${cfg.name} 详情`}
                    >
                      <SpriteImg
                        sprite={getIdolAssets(id).portrait}
                        alt={cfg.name}
                        style={{ borderColor: campColor, borderWidth: 2 }}
                      />
                    </button>
                    <div className="recruit-info-col">
                      <strong>
                        {cfg.name} · {existing ? `升★${nextStar}` : 'NEW'}
                      </strong>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap', justifyContent: 'center' }}>
                        <span
                          className="pixel-tag"
                          style={{
                            borderColor: campColor,
                            color: cfg.camp === 'angel' ? '#a16207' : campColor,
                          }}
                        >
                          {CAMP_LABEL[cfg.camp]}
                        </span>
                        <span className={`pixel-tag spec-${cfg.specialty}`}>
                          {SPEC_SHORT[cfg.specialty]}
                        </span>
                        <span className="pixel-tag hide-mobile">{cfg.rpgClass}</span>
                      </div>
                      <span className="hide-mobile" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                        {cfg.roleTag}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="pixel-btn pixel-btn-primary"
                      style={{ fontSize: 11, padding: '4px 10px', marginTop: 2 }}
                      onClick={() => {
                        const isActAdvance = Boolean(activeRecruit.pendingBossAdvance);
                        confirmRecruitWithButterfly(
                          run,
                          id,
                          (upgradedRun) => ({ ...upgradedRun, pendingEncounter: undefined }),
                          (committedRun) => returnToMapFromRecruit(committedRun, isActAdvance),
                        );
                      }}
                    >
                      招募
                    </button>
                  </div>
                );
              })}
            </div>
            <button
              type="button"
              className="pixel-btn"
              onClick={() => {
                const nextRun = { ...run, funds: run.funds + 25, pendingEncounter: undefined };
                updateRun(nextRun);
                returnToMapFromRecruit(nextRun, Boolean(activeRecruit.pendingBossAdvance));
              }}
            >
              暂不招募，领取 +25 金币返回地图
            </button>
          </div>
        </main>
      )}

      {/* ================= CAMPFIRE TEA PARTY ================= */}
      {screen === 'campfire' && run && activeEncounter?.kind === 'campfire' && (
        <main className="encounter-screen">
          <div className="encounter-card pixel-box">
            <RunStatusStrip run={run} {...stripInspectors} />
            <div className="section-heading">
              <div className="heading-title">
                <GameIcon name="tea" size={16} />
                <span>异世界茶话会营地</span>
              </div>
              <div className="heading-actions">
                <span className="pixel-tag">休整或特训</span>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
              <button
                type="button"
                className="pixel-btn choice-block-btn"
                style={{ padding: 14, display: 'block' }}
                onClick={() => {
                  const pct = run.relicIds.includes('kotori_tea') ? 0.7 : 0.5;
                  const nextRoster = { ...run.roster };
                  for (const id of Object.keys(nextRoster) as IdolId[]) {
                    const e = nextRoster[id];
                    nextRoster[id] = { ...e, hp: Math.min(e.maxHp, e.hp + Math.round(e.maxHp * pct)) };
                  }
                  updateRun({ ...run, roster: nextRoster, pendingEncounter: undefined });
                  setScreen('map');
                }}
              >
                <strong>☕ 全员热茶休整</strong>
                <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 4 }}>
                  全队立即回复 {run.relicIds.includes('kotori_tea') ? '70%' : '50%'} 最大生命。
                </div>
              </button>
              <button
                type="button"
                className="pixel-btn choice-block-btn"
                style={{ padding: 14, display: 'block' }}
                onClick={() => {
                  const nextRoster = { ...run.roster };
                  for (const id of Object.keys(nextRoster) as IdolId[]) {
                    const e = nextRoster[id];
                    const updatedEntry = { ...e, bonusAtk: e.bonusAtk + 3, bonusHp: e.bonusHp + 14 };
                    const newMax = computeEffectiveMaxHp(updatedEntry, run.relicIds);
                    const delta = Math.max(0, newMax - e.maxHp);
                    nextRoster[id] = {
                      ...updatedEntry,
                      maxHp: newMax,
                      hp: Math.min(newMax, e.hp + delta),
                    };
                  }
                  updateRun({ ...run, roster: nextRoster, pendingEncounter: undefined });
                  setScreen('map');
                }}
              >
                <strong>⚔ 营地武器打磨</strong>
                <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 4 }}>
                  全员永久基础攻击 +3、最大生命 +14。
                </div>
              </button>
              {activeEncounter.trainingAvailable && (
                <button
                  type="button"
                  className="pixel-btn choice-block-btn"
                  style={{
                    padding: 14,
                    borderColor: 'var(--border-gold)',
                    background: 'var(--callout-warm-bg)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                  }}
                  onClick={() =>
                    setMasterTrainingModal({
                      mode: 'campfire',
                      cost: 0,
                      title: '★ 茶话会 · 特别大师特训',
                    })
                  }
                >
                  <SpriteImg
                    sprite={getTrainingAsset('angel')}
                    alt="特别大师特训"
                    className="item-icon-frame"
                    style={{ width: 38, height: 38, padding: 3, flexShrink: 0 }}
                  />
                  <div>
                    <strong>★ 特别大师特训（限时偶遇）</strong>
                    <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 4 }}>
                      免费指定 1 名未满星偶像升 1 星。
                    </div>
                  </div>
                </button>
              )}
            </div>
          </div>
        </main>
      )}

      {/* ================= ENRICHED MISAKI SHOP ================= */}
      {screen === 'shop' && run && activeShop && (
        <main className="encounter-screen">
          <div className="encounter-card pixel-box">
            <RunStatusStrip run={run} {...stripInspectors} />
            <div className="section-heading">
              <div className="heading-title">
                <GameIcon name="bag" size={16} />
                <span>
                  {hasKotoriShop ? '音无小鸟的临时工坊 (替班7折)' : '美咲旅商工坊'}
                  {hasKonomiDiscount ? ' (85折)' : ''}
                  {!hasKotoriShop && hasRushContract ? ' (7折)' : ''}
                </span>
              </div>
              <div className="heading-actions">
                <span className="pixel-tag tag-gold">{run.funds}G</span>
                <button
                  type="button"
                  className="pixel-btn btn-sm"
                  disabled={run.funds < Math.round((30 + activeShop.refreshCount * 25) * priceMult)}
                  onClick={() => {
                    const cost = Math.round((30 + activeShop.refreshCount * 25) * priceMult);
                    const next = spendGold(run, cost);
                    updateRun({
                      ...next,
                      pendingEncounter: buildShopEncounter(
                        next,
                        activeShop.refreshCount + 1,
                        Boolean(activeShop.isKotoriShop),
                      ),
                    });
                  }}
                >
                  刷新 ({Math.round((30 + activeShop.refreshCount * 25) * priceMult)}G)
                </button>
              </div>
            </div>
            {hasKotoriShop && (
              <div className="surface-callout-warm" style={{ fontSize: 12 }}>
                <strong>音无小鸟：「ピヨ♪ 美咲小姐去补货了，今天由事务员小鸟临时看店！全场 7 折，还翻出了平时不轻易上架的开局珍藏哦♪」</strong>
              </div>
            )}

            <div className="choice-grid-3 shop-grid">
              {activeShop.recruits.map((rid) => {
                const cfg = IDOL_MAP[rid];
                const campColor = CAMP_BORDER_LIGHT[cfg.camp];
                const existing = run.roster[rid];
                const isDup = Boolean(existing);
                const isMaxStar = (existing?.stars ?? 0) >= 3;
                const nextStar = existing ? Math.min(3, existing.stars + 1) : 1;
                const cost = Math.round(85 * priceMult);
                return (
                  <div key={rid} className="pixel-box recruit-option" style={{ borderColor: campColor }}>
                    <button
                      type="button"
                      className="icon-inspect-btn"
                      onClick={() => setInspectIdol({ id: rid, stars: nextStar as 1 | 2 | 3 })}
                      aria-label={`查看 ${cfg.name} 详情`}
                    >
                      <SpriteImg
                        sprite={getIdolAssets(rid).portrait}
                        alt={cfg.name}
                        style={{ borderColor: campColor, borderWidth: 2 }}
                      />
                    </button>
                    <div className="recruit-info-col">
                      <strong>
                        {cfg.name} {isDup ? `★${nextStar}` : 'NEW'}
                      </strong>
                      <span className="hide-mobile" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                        {cfg.rpgClass}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="pixel-btn pixel-btn-primary"
                      style={{ fontSize: 11, padding: '4px 8px' }}
                      disabled={isMaxStar || run.funds < cost}
                      onClick={() => {
                        const paidRun = spendGold(run, cost);
                        const remainingRecruits = activeShop.recruits.filter((x) => x !== rid);
                        confirmRecruitWithButterfly(paidRun, rid, (next) => ({
                          ...next,
                          pendingEncounter: {
                            ...activeShop,
                            recruits: remainingRecruits,
                          },
                        }));
                      }}
                    >
                      {isMaxStar ? '已满星' : `${cost}G`}
                    </button>
                  </div>
                );
              })}

              {activeShop.trainings.map((camp) => {
                const campMeta = CAMP_SYNERGIES.find((c) => c.camp === camp)!;
                const cost = Math.round(95 * priceMult);
                const eligible = (Object.keys(run.roster) as IdolId[]).filter(
                  (id) => IDOL_MAP[id].camp === camp && run.roster[id].stars < 3,
                );
                return (
                  <div
                    key={`train_${camp}`}
                    className="pixel-box recruit-option"
                    style={{ borderColor: campMeta.color }}
                  >
                    <SpriteImg
                      sprite={getTrainingAsset(camp)}
                      alt={campMeta.label}
                      className="item-icon-frame"
                      style={{ width: 44, height: 44, padding: 3, borderColor: campMeta.color }}
                    />
                      <div className="recruit-info-col">
                      <strong>{campMeta.label} 大师特训</strong>
                      <span className="shop-item-desc">
                        指定 1 名未满星 {campMeta.label} 偶像升 +1★
                      </span>
                    </div>
                    <button
                      type="button"
                      className="pixel-btn pixel-btn-primary"
                      style={{ fontSize: 11, padding: '4px 8px' }}
                      disabled={eligible.length === 0 || run.funds < cost}
                      onClick={() =>
                        setMasterTrainingModal({
                          mode: 'shop',
                          camp,
                          cost,
                          title: `${campMeta.label} 大师特训`,
                        })
                      }
                    >
                      {eligible.length === 0 ? '无可训人选' : `${cost}G`}
                    </button>
                  </div>
                );
              })}

              {activeShop.relics.map((relId) => {
                const rel = RELIC_MAP[relId];
                const cost = Math.round(rel.shopPrice * priceMult);
                return (
                  <div key={relId} className="pixel-box recruit-option">
                    <button
                      type="button"
                      className="icon-inspect-btn"
                      onClick={() => setInspectRelicId(relId)}
                      aria-label={`查看 ${rel.name} 详情`}
                    >
                      <SpriteImg
                        sprite={getRelicAsset(relId)}
                        alt={rel.name}
                        className="item-icon-frame"
                        style={{ width: 44, height: 44, padding: 3 }}
                      />
                    </button>
                    <div className="recruit-info-col">
                      <strong>
                        遗物 · {rel.name}
                        {rel.rarity === 'starter' && (
                          <span className="pixel-tag tag-gold" style={{ marginLeft: 5, fontSize: 9.5 }}>
                            开局珍藏
                          </span>
                        )}
                      </strong>
                      <span className="shop-item-desc"><KeywordText text={rel.summary} /></span>
                    </div>
                    <button
                      type="button"
                      className="pixel-btn pixel-btn-primary"
                      style={{ fontSize: 11, padding: '4px 8px' }}
                      disabled={run.funds < cost}
                      onClick={() => {
                        const withRelic = applyRelicAcquisitionToRun(spendGold(run, cost), rel.id);
                        updateRun({
                          ...withRelic,
                          pendingEncounter: {
                            ...activeShop,
                            relics: activeShop.relics.filter((x) => x !== relId),
                          },
                        });
                      }}
                    >
                      {cost}G
                    </button>
                  </div>
                );
              })}

              {activeShop.cards.map((cid, idx) => {
                const card = CARD_MAP[cid];
                const cost = Math.round(card.shopPrice * priceMult);
                return (
                  <div key={`${cid}_${idx}`} className="pixel-box recruit-option">
                    <button
                      type="button"
                      className="icon-inspect-btn"
                      onClick={() => setInspectCardId(cid)}
                      aria-label={`查看 ${card.name} 详情`}
                    >
                      <SpriteImg
                        sprite={getCardAsset(cid)}
                        alt={card.name}
                        className="item-icon-frame"
                        style={{ width: 44, height: 44, padding: 3 }}
                      />
                    </button>
                    <div className="recruit-info-col">
                      <strong>锦囊 · {card.name}</strong>
                      <span className="shop-item-desc"><KeywordText text={card.summary} /></span>
                    </div>
                    <button
                      type="button"
                      className="pixel-btn pixel-btn-primary"
                      style={{ fontSize: 11, padding: '4px 8px' }}
                      disabled={run.funds < cost}
                      onClick={() => {
                        if (run.pocketCards.length >= MAX_POCKET_CARDS) {
                          setPendingShopCardPurchase({ cardId: card.id, shopIdx: idx, cost });
                          return;
                        }
                        const next = withPocketCard(spendGold(run, cost), card.id);
                        updateRun({
                          ...next,
                          pendingEncounter: {
                            ...activeShop,
                            cards: activeShop.cards.filter((_, i) => i !== idx),
                          },
                        });
                      }}
                    >
                      {cost}G
                    </button>
                  </div>
                );
              })}
            </div>

            <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="pixel-btn"
                style={{ fontSize: 12 }}
                disabled={activeShop.restUsed || run.funds < Math.round(55 * priceMult)}
                onClick={() => {
                  const cost = Math.round(55 * priceMult);
                  const nextRoster = { ...run.roster };
                  for (const id of Object.keys(nextRoster) as IdolId[]) {
                    const e = nextRoster[id];
                    nextRoster[id] = { ...e, hp: Math.min(e.maxHp, e.hp + Math.round(e.maxHp * 0.4)) };
                  }
                  updateRun({
                    ...spendGold(run, cost),
                    roster: nextRoster,
                    pendingEncounter: { ...activeShop, restUsed: true },
                  });
                }}
              >
                ☕ 全员回血 40% ({Math.round(55 * priceMult)}G)
              </button>
              <button
                type="button"
                className="pixel-btn pixel-btn-primary"
                onClick={() => {
                  updateRun({ ...run, pendingEncounter: undefined });
                  setScreen('map');
                }}
              >
                离开工坊 ▶
              </button>
            </div>
          </div>
        </main>
      )}

      {/* ================= THEATER EVENT ================= */}
      {screen === 'event' && run && activeEventState && currentEvent && (
        <main className="encounter-screen">
          <div className="encounter-card pixel-box">
            <RunStatusStrip run={run} {...stripInspectors} />
            <div className="section-heading">
              <div className="heading-title">
                <GameIcon name="dice" size={16} />
                <span>{currentEvent.title}</span>
              </div>
              <div className="heading-actions">
                {currentEvent.isRare && (
                  <span className="pixel-tag tag-gold">★ 稀有奇遇</span>
                )}
                <span className="pixel-tag">{IDOL_MAP[currentEvent.speakerId].name}</span>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <SpriteImg
                sprite={getIdolAssets(currentEvent.speakerId).portrait}
                alt={IDOL_MAP[currentEvent.speakerId].name}
                className="item-icon-frame"
                style={{ width: 58, height: 58, flexShrink: 0 }}
              />
              <p style={{ margin: 0, fontSize: 13, lineHeight: 1.45 }}>{currentEvent.dialogue}</p>
            </div>

            {!activeEventState.outcome ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {currentEvent.choices.map((ch) => {
                  const needs40 = ch.effectKey === 'pay_40_full_heal_atk_3' && run.funds < 40;
                  const needs25 = ch.effectKey === 'pay_25_random_relic' && run.funds < 25;

                  const fixedRelicMap: Record<string, string> = {
                    cursed_fried_rice_relic: 'minako_mega_fried_rice',
                    cursed_rush_contract_relic: 'takagi_rush_contract',
                    cursed_prank_spring_relic: 'twins_prank_spring',
                  };
                  const fixedRid = fixedRelicMap[ch.effectKey];
                  let dupInfo: { relicName: string; goldAmount: number } | null = null;
                  if (fixedRid && run.relicIds.includes(fixedRid)) {
                    dupInfo = { relicName: RELIC_MAP[fixedRid].name, goldAmount: 60 };
                  } else if (
                    ['relic_for_10_hp', 'gain_relic_only', 'pay_25_random_relic'].includes(ch.effectKey) &&
                    !CATALOG_RELICS.some(
                      (r) =>
                        !run.relicIds.includes(r.id) &&
                        r.rarity !== 'starter' &&
                        (ch.effectKey !== 'pay_25_random_relic' || r.rarity !== 'cursed'),
                    )
                  ) {
                    dupInfo = { relicName: '全部常规遗物', goldAmount: 70 };
                  }

                  const executeChoice = () => {
                    let nextRun = { ...run };
                    let nextRoster = { ...nextRun.roster };
                    const outcome: EventOutcomeState = { text: ch.outcomeSummary };

                    const grantRelicById = (rid: string) => {
                      if (!nextRun.relicIds.includes(rid)) {
                        nextRun = applyRelicAcquisitionToRun(nextRun, rid);
                        nextRoster = { ...nextRun.roster };
                        outcome.relicId = rid;
                      } else {
                        nextRun.funds += 60;
                        outcome.text = `${RELIC_MAP[rid].name} 已持有，自动折算为 +60 剧场金币！`;
                      }
                    };

                    const grantRandomRelic = (excludeCursed = false) => {
                      const unowned = CATALOG_RELICS.filter(
                        (r) =>
                          !nextRun.relicIds.includes(r.id) &&
                          r.rarity !== 'starter' &&
                          (!excludeCursed || r.rarity !== 'cursed'),
                      );
                      if (unowned.length > 0) {
                        const pick = unowned[Math.floor(Math.random() * unowned.length)];
                        grantRelicById(pick.id);
                      } else {
                        nextRun.funds += 70;
                        outcome.text = '所有剧场遗物均已集齐，改为获得 +70 剧场金币！';
                      }
                    };

                    const grantCards = (cids: string[]) => {
                      nextRun = addCardsToRunWithOverflow(nextRun, cids, '剧场奇遇');
                      outcome.cardIds = cids;
                    };

                    const healRoster = (pct: number) => {
                      for (const id of Object.keys(nextRoster) as IdolId[]) {
                        const e = nextRoster[id];
                        nextRoster[id] = {
                          ...e,
                          hp: Math.min(e.maxHp, e.hp + Math.round(e.maxHp * pct)),
                        };
                      }
                      nextRun.roster = nextRoster;
                    };

                    if (
                      ch.effectKey === 'gain_funds_55' ||
                      ch.effectKey === 'gain_funds_65' ||
                      ch.effectKey === 'gain_funds_75'
                    ) {
                      const g =
                        ch.effectKey === 'gain_funds_55'
                          ? 55
                          : ch.effectKey === 'gain_funds_65'
                            ? 65
                            : 75;
                      nextRun.funds += g;
                    } else if (ch.effectKey === 'pocket_card_and_35') {
                      nextRun.funds += 35;
                      grantCards(['stamina_candy_pack']);
                    } else if (ch.effectKey === 'gain_50_and_wild') {
                      nextRun.funds += 50;
                      grantCards(['wild_transpose']);
                    } else if (ch.effectKey === 'free_heal_25' || ch.effectKey === 'heal_35_atk_3') {
                      const pct = ch.effectKey === 'free_heal_25' ? 0.25 : 0.35;
                      for (const id of Object.keys(nextRoster) as IdolId[]) {
                        const e = nextRoster[id];
                        nextRoster[id] = {
                          ...e,
                          hp: Math.min(e.maxHp, e.hp + Math.round(e.maxHp * pct)),
                          bonusAtk: e.bonusAtk + (ch.effectKey === 'heal_35_atk_3' ? 3 : 0),
                        };
                      }
                      nextRun.roster = nextRoster;
                    } else if (ch.effectKey === 'team_atk_3_hp_15') {
                      for (const id of Object.keys(nextRoster) as IdolId[]) {
                        const e = nextRoster[id];
                        const updatedEntry = { ...e, bonusAtk: e.bonusAtk + 3, bonusHp: e.bonusHp + 15 };
                        const newMax = computeEffectiveMaxHp(updatedEntry, nextRun.relicIds);
                        const delta = Math.max(0, newMax - e.maxHp);
                        nextRoster[id] = {
                          ...updatedEntry,
                          maxHp: newMax,
                          hp: Math.min(newMax, e.hp + delta),
                        };
                      }
                      nextRun.roster = nextRoster;
                    } else if (ch.effectKey === 'pay_40_full_heal_atk_3') {
                      nextRun = spendGold(nextRun, 40);
                      for (const id of Object.keys(nextRoster) as IdolId[]) {
                        const e = nextRoster[id];
                        nextRoster[id] = { ...e, hp: e.maxHp, bonusAtk: e.bonusAtk + 3 };
                      }
                      nextRun.roster = nextRoster;
                    } else if (ch.effectKey === 'relic_for_10_hp' || ch.effectKey === 'gain_relic_only') {
                      if (ch.effectKey === 'relic_for_10_hp') {
                        for (const id of Object.keys(nextRoster) as IdolId[]) {
                          const e = nextRoster[id];
                          nextRoster[id] = { ...e, hp: Math.max(1, Math.round(e.hp * 0.9)) };
                        }
                        nextRun.roster = nextRoster;
                        nextRun.funds += 25;
                      }
                      grantRandomRelic();
                    } else if (ch.effectKey === 'cursed_fried_rice_relic') {
                      grantRelicById('minako_mega_fried_rice');
                    } else if (ch.effectKey === 'heal_30_and_candy') {
                      healRoster(0.3);
                      grantCards(['stamina_candy_pack']);
                    } else if (ch.effectKey === 'cursed_rush_contract_relic') {
                      grantRelicById('takagi_rush_contract');
                    } else if (ch.effectKey === 'funds_45_and_battery') {
                      nextRun.funds += 45;
                      grantCards(['quick_encore_charge']);
                    } else if (ch.effectKey === 'hp_20_star_up_idol') {
                      for (const id of Object.keys(nextRoster) as IdolId[]) {
                        const e = nextRoster[id];
                        nextRoster[id] = { ...e, hp: Math.max(1, Math.round(e.hp * 0.8)) };
                      }
                      const candidates = (Object.keys(nextRoster) as IdolId[]).filter(
                        (id) => nextRoster[id].stars < 3,
                      );
                      if (candidates.length > 0) {
                        const pickId = candidates[Math.floor(Math.random() * candidates.length)];
                        const curE = nextRoster[pickId];
                        const nextS = (curE.stars + 1) as 2 | 3;
                        const upgradedEntry = { ...curE, stars: nextS };
                        const newMax = computeEffectiveMaxHp(upgradedEntry, nextRun.relicIds);
                        const delta = Math.max(0, newMax - curE.maxHp);
                        nextRoster[pickId] = {
                          ...upgradedEntry,
                          maxHp: newMax,
                          hp: Math.min(newMax, curE.hp + delta),
                        };
                        outcome.upgradedIdolId = pickId;
                        outcome.text = `${IDOL_MAP[pickId].name} 成功升至 ★${nextS}！`;
                        triggerStarUpToast(pickId, nextS);
                      } else {
                        for (const id of Object.keys(nextRoster) as IdolId[]) {
                          nextRoster[id] = { ...nextRoster[id], bonusAtk: nextRoster[id].bonusAtk + 8 };
                        }
                        outcome.text = '全员已达最高星级，改写为全员永久攻击 +8！';
                      }
                      nextRun.roster = nextRoster;
                    } else if (ch.effectKey === 'two_attack_cards') {
                      grantCards(['shield_breaker_chord', 'double_harmony']);
                    } else if (ch.effectKey === 'atk_4_and_wild') {
                      for (const id of Object.keys(nextRoster) as IdolId[]) {
                        nextRoster[id] = { ...nextRoster[id], bonusAtk: nextRoster[id].bonusAtk + 4 };
                      }
                      nextRun.roster = nextRoster;
                      grantCards(['wild_transpose']);
                    } else if (ch.effectKey === 'cursed_prank_spring_relic') {
                      grantRelicById('twins_prank_spring');
                    } else if (ch.effectKey === 'pay_25_random_relic') {
                      nextRun = spendGold(nextRun, 25);
                      grantRandomRelic(true);
                    } else if (ch.effectKey === 'pond_legendary_fishing') {
                      if (Math.random() < 0.3) {
                        startBattleSession(
                          { ...nextRun, pendingEncounter: undefined },
                          ['mini_chupa'],
                          { battleSource: 'event_fishing' },
                          {
                            mode: 'battle_enter',
                            title: 'RARE CATCH!',
                            subtitle: '秘境池塘 · 暴怒卓柏卡布拉上钩！',
                            accent: '#38bdf8',
                          },
                        );
                        return;
                      }
                      nextRun.funds += 45;
                      const [pickedRelicId] = pickUnownedRareOrCommon(nextRun.relicIds, 1);
                      if (pickedRelicId) {
                        grantRelicById(pickedRelicId);
                        outcome.text = '手起竿落！钓起了 +45G 与闪闪发光的秘宝遗物：';
                      } else {
                        nextRun.funds += 80;
                        outcome.text = '钓起了沉甸甸的剧场宝箱，获得 +125G 经费！';
                      }
                    } else if (ch.effectKey === 'pond_safe_rest') {
                      healRoster(0.3);
                      const card = TACTICAL_CARDS[Math.floor(Math.random() * TACTICAL_CARDS.length)];
                      grantCards([card.id]);
                    } else if (ch.effectKey === 'secret_p_business_card') {
                      grantRelicById('p_business_card');
                    } else if (ch.effectKey === 'gain_funds_76') {
                      nextRun.funds += 76;
                      healRoster(0.2);
                    }

                    updateRun({
                      ...nextRun,
                      pendingEncounter: {
                        kind: 'event',
                        eventId: currentEvent.id,
                        outcome,
                      },
                    });
                  };

                  return (
                    <button
                      key={ch.id}
                      type="button"
                      className="pixel-btn choice-block-btn"
                      style={{ padding: 10, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}
                      disabled={needs40 || needs25}
                      onClick={() => {
                        if (dupInfo) {
                          setPendingEventDupConfirm({ choice: ch, dupInfo });
                          return;
                        }
                        executeChoice();
                      }}
                    >
                      <strong>{ch.label}</strong>
                      <span
                        style={{
                          fontSize: 12,
                          color: ch.hasRisk ? 'var(--danger-ink)' : 'var(--success-ink)',
                        }}
                      >
                        {ch.effectSummary}
                      </span>
                      {dupInfo && (
                        <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--accent-gold-ink)' }}>
                          ⚠ 已拥有「{dupInfo.relicName}」，将折算为 +{dupInfo.goldAmount}G
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="surface-callout-warm" style={{ padding: 12, fontSize: 13 }}>
                  <div>结果：{activeEventState.outcome.text}</div>

                  {activeEventState.outcome.relicId && RELIC_MAP[activeEventState.outcome.relicId] && (
                    <div
                      className="detail-skill-card"
                      style={{
                        marginTop: 8,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                      }}
                    >
                      <button
                        type="button"
                        className="icon-inspect-btn"
                        onClick={() => setInspectRelicId(activeEventState.outcome!.relicId!)}
                        aria-label={`查看 ${RELIC_MAP[activeEventState.outcome.relicId].name} 详情`}
                      >
                        <SpriteImg
                          sprite={getRelicAsset(activeEventState.outcome.relicId)}
                          alt={RELIC_MAP[activeEventState.outcome.relicId].name}
                          className="item-icon-frame"
                          style={{ width: 40, height: 40, padding: 3 }}
                        />
                      </button>
                      <div>
                        <strong>获得遗物：{RELIC_MAP[activeEventState.outcome.relicId].name}</strong>
                        <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                          <KeywordText text={RELIC_MAP[activeEventState.outcome.relicId].summary} />
                        </div>
                      </div>
                    </div>
                  )}

                  {activeEventState.outcome.cardIds && activeEventState.outcome.cardIds.length > 0 && (
                    <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {activeEventState.outcome.cardIds.map((cid, i) => (
                        <div
                          key={`${cid}_${i}`}
                          className="detail-skill-card"
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 10,
                          }}
                        >
                          <button
                            type="button"
                            className="icon-inspect-btn"
                            onClick={() => setInspectCardId(cid)}
                            aria-label={`查看 ${CARD_MAP[cid]?.name ?? cid} 详情`}
                          >
                            <SpriteImg
                              sprite={getCardAsset(cid)}
                              alt={CARD_MAP[cid]?.name}
                              className="item-icon-frame"
                              style={{ width: 32, height: 32, padding: 2 }}
                            />
                          </button>
                          <div>
                            <strong>获得锦囊：{CARD_MAP[cid]?.name}</strong>
                            <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                              <KeywordText text={CARD_MAP[cid]?.summary ?? ''} />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {activeEventState.outcome.upgradedIdolId && (
                    <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 8 }}>
                      <button
                        type="button"
                        className="icon-inspect-btn"
                        onClick={() =>
                          setInspectIdol({
                            id: activeEventState.outcome!.upgradedIdolId!,
                            stars: run.roster[activeEventState.outcome!.upgradedIdolId!]?.stars ?? 1,
                          })
                        }
                        aria-label={`查看 ${IDOL_MAP[activeEventState.outcome.upgradedIdolId].name} 详情`}
                      >
                        <SpriteImg
                          sprite={getIdolAssets(activeEventState.outcome.upgradedIdolId).portrait}
                          alt={IDOL_MAP[activeEventState.outcome.upgradedIdolId].name}
                          className="item-icon-frame"
                          style={{ width: 40, height: 40 }}
                        />
                      </button>
                      <strong>
                        {IDOL_MAP[activeEventState.outcome.upgradedIdolId].name} 当前星级：★
                        {run.roster[activeEventState.outcome.upgradedIdolId]?.stars}
                      </strong>
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  className="pixel-btn pixel-btn-primary"
                  onClick={() => {
                    updateRun({ ...run, pendingEncounter: undefined });
                    setScreen('map');
                  }}
                >
                  继续前进 ▶
                </button>
              </div>
            )}
          </div>
        </main>
      )}

      {/* ================= RUN VICTORY / DEFEAT SUMMARY ================= */}
      {(screen === 'run_victory' || screen === 'run_defeat') && run && (
        <RunSummaryView
          run={run}
          isVictory={screen === 'run_victory'}
          rescueMessage={victoryRescueMessage}
          onInspectIdol={(id) => setInspectIdol({ id, stars: run.roster[id]?.stars ?? 1 })}
          onInspectRelic={(rid) => setInspectRelicId(rid)}
          onInspectUnit={(u) => setInspectUnit(u)}
          onInspectCamp={(c) => setInspectCamp(c)}
          onBackToTitle={() => {
            setBattle(null);
            setScreen('title');
          }}
        />
      )}

      {/* ================= MASTER TRAINING PICKER MODAL ================= */}
      {masterTrainingModal && run && (
        <MasterTrainingModal
          run={run}
          camp={masterTrainingModal.camp}
          cost={masterTrainingModal.cost}
          title={masterTrainingModal.title}
          onInspectIdol={(id, stars) => setInspectIdol({ id, stars })}
          onConfirm={(idolId) => {
            const paid = masterTrainingModal.cost > 0 ? spendGold(run, masterTrainingModal.cost) : run;
            const upgraded = grantStarUpToIdol(paid, idolId);
            if (masterTrainingModal.mode === 'shop' && masterTrainingModal.camp && activeShop) {
              updateRun({
                ...upgraded,
                pendingEncounter: {
                  ...activeShop,
                  trainings: activeShop.trainings.filter((t) => t !== masterTrainingModal.camp),
                },
              });
              setMasterTrainingModal(null);
            } else if (masterTrainingModal.mode === 'elite' && activeLoot) {
              updateRun({
                ...upgraded,
                pendingEncounter: { ...activeLoot, trainingUsed: true },
              });
              setMasterTrainingModal(null);
            } else if (masterTrainingModal.mode === 'campfire') {
              updateRun({ ...upgraded, pendingEncounter: undefined });
              setMasterTrainingModal(null);
              setScreen('map');
            } else if (masterTrainingModal.mode === 'rainbow') {
              setMasterTrainingModal(null);
              completeLoot(upgraded);
            }
          }}
          onClose={() => setMasterTrainingModal(null)}
        />
      )}

      {/* ================= SHOP CARD FULL REPLACE PRE-PURCHASE MODAL ================= */}
      {pendingShopCardPurchase && run && activeShop && (
        <div className="modal-backdrop" onClick={() => setPendingShopCardPurchase(null)}>
          <div className="modal-panel pixel-box" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
            <div className="section-heading">
              <div className="heading-title">
                <span>行囊已满 ({MAX_POCKET_CARDS}/{MAX_POCKET_CARDS}) · 替换购买</span>
              </div>
              <div className="heading-actions">
                <button type="button" className="pixel-btn btn-sm" onClick={() => setPendingShopCardPurchase(null)}>
                  取消
                </button>
              </div>
            </div>
            <div style={{ fontSize: 13 }}>
              拟购买 <strong>「{CARD_MAP[pendingShopCardPurchase.cardId]?.name}」</strong>（{pendingShopCardPurchase.cost}G）：
              <KeywordText text={CARD_MAP[pendingShopCardPurchase.cardId]?.summary ?? ''} />
            </div>
            <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
              选择要替换的现有锦囊（确认后扣费）：
            </div>
            {renderPocketReplaceList(
              run.pocketCards,
              (idx) => {
                const { cardId, shopIdx, cost } = pendingShopCardPurchase;
                const next = withPocketCard(spendGold(run, cost), cardId, idx);
                updateRun({
                  ...next,
                  pendingEncounter: {
                    ...activeShop,
                    cards: activeShop.cards.filter((_, i) => i !== shopIdx),
                  },
                });
                setPendingShopCardPurchase(null);
              },
              `（扣除 ${pendingShopCardPurchase.cost}G）`,
            )}
            <button
              type="button"
              className="pixel-btn pixel-btn-primary"
              onClick={() => setPendingShopCardPurchase(null)}
            >
              取消返回（不扣费）
            </button>
          </div>
        </div>
      )}

      {/* ================= EVENT DUPLICATE RELIC CONFIRM MODAL ================= */}
      {pendingEventDupConfirm && run && currentEvent && (
        <div className="modal-backdrop" onClick={() => setPendingEventDupConfirm(null)}>
          <div className="modal-panel pixel-box" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <div className="section-heading">
              <div className="heading-title">
                <span>已持有遗物转换提示</span>
              </div>
              <div className="heading-actions">
                <button type="button" className="pixel-btn btn-sm" onClick={() => setPendingEventDupConfirm(null)}>
                  返回
                </button>
              </div>
            </div>
            <div className="surface-callout-warm" style={{ fontSize: 13, lineHeight: 1.5 }}>
              已拥有 <strong>「{pendingEventDupConfirm.dupInfo.relicName}」</strong>。继续选择将折算为{' '}
              <strong style={{ color: 'var(--accent-gold-ink)' }}>+{pendingEventDupConfirm.dupInfo.goldAmount}G</strong>。
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="pixel-btn"
                onClick={() => setPendingEventDupConfirm(null)}
              >
                ← 返回重选
              </button>
              <button
                type="button"
                className="pixel-btn pixel-btn-primary"
                onClick={() => {
                  const ch = pendingEventDupConfirm.choice;
                  setPendingEventDupConfirm(null);
                  let nextRun = { ...run };
                  const outcome: EventOutcomeState = { text: ch.outcomeSummary };
                  const fixedRelicMap: Record<string, string> = {
                    cursed_fried_rice_relic: 'minako_mega_fried_rice',
                    cursed_rush_contract_relic: 'takagi_rush_contract',
                    cursed_prank_spring_relic: 'twins_prank_spring',
                  };
                  const fixedRid = fixedRelicMap[ch.effectKey];
                  if (fixedRid) {
                    nextRun.funds += 60;
                    outcome.text = `${RELIC_MAP[fixedRid].name} 已持有，自动折算为 +60G！`;
                  } else {
                    if (ch.effectKey === 'relic_for_10_hp') {
                      const nextRoster = { ...nextRun.roster };
                      for (const id of Object.keys(nextRoster) as IdolId[]) {
                        const e = nextRoster[id];
                        nextRoster[id] = { ...e, hp: Math.max(1, Math.round(e.hp * 0.9)) };
                      }
                      nextRun.roster = nextRoster;
                      nextRun.funds += 25;
                    } else if (ch.effectKey === 'pay_25_random_relic') {
                      nextRun = spendGold(nextRun, 25);
                    }
                    nextRun.funds += 70;
                    outcome.text = '常规遗物已集齐，改为获得 +70G！';
                  }
                  updateRun({
                    ...nextRun,
                    pendingEncounter: {
                      kind: 'event',
                      eventId: currentEvent.id,
                      outcome,
                    },
                  });
                }}
              >
                确认转换为 +{pendingEventDupConfirm.dupInfo.goldAmount}G
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= POCKET CARD OVERFLOW REPLACE MODAL ================= */}
      {run?.pendingCardReplace && run.pendingCardReplace.cardIds.length > 0 && (() => {
        const pendingCardReplace = run.pendingCardReplace;
        const currentCardId = pendingCardReplace.cardIds[0];
        const remainingQueue = pendingCardReplace.cardIds.slice(1);
        const nextPendingReplace =
          remainingQueue.length > 0
            ? { cardIds: remainingQueue, sourceLabel: pendingCardReplace.sourceLabel }
            : undefined;
        return (
          <div className="modal-backdrop">
            <div className="modal-panel pixel-box" style={{ maxWidth: 480 }}>
              <div className="section-heading">
                <div className="heading-title">
                  <span>
                    行囊已满 ({MAX_POCKET_CARDS}/{MAX_POCKET_CARDS})
                    {pendingCardReplace.cardIds.length > 1 ? ` · 待处理 ${pendingCardReplace.cardIds.length} 张` : ''}
                  </span>
                </div>
                <div className="heading-actions">
                  <span className="pixel-tag">{pendingCardReplace.sourceLabel}</span>
                </div>
              </div>
              <div style={{ fontSize: 13 }}>
                获得新锦囊 <strong>「{CARD_MAP[currentCardId]?.name}」</strong>：
                <KeywordText text={CARD_MAP[currentCardId]?.summary ?? ''} />
              </div>
              <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                选择 1 张现有锦囊替换，或放弃新锦囊折算为 +20G：
              </div>
              {renderPocketReplaceList(run.pocketCards, (idx) => {
                const nextRun: RunState = {
                  ...withPocketCard(run, currentCardId, idx),
                  pendingCardReplace: nextPendingReplace,
                };
                updateRun(nextRun);
                if (battle) {
                  setBattle({ ...battle, pocketCards: [...nextRun.pocketCards] });
                }
              })}
              <button
                type="button"
                className="pixel-btn pixel-btn-primary"
                onClick={() => {
                  updateRun({
                    ...run,
                    funds: run.funds + 20,
                    pendingCardReplace: nextPendingReplace,
                  });
                  if (battle) {
                    setBattle({ ...battle, fundsSnapshot: battle.fundsSnapshot + 20 });
                  }
                }}
              >
                保留现有锦囊，折算为 +20G
              </button>
            </div>
          </div>
        );
      })()}

      {/* ================= SUDDEN GOLDEN SURPRISE MODAL ================= */}
      {screen === 'map' && run && activeEncounter?.kind === 'sudden' && (() => {
        const suddenBonus = SUDDEN_BONUSES.find((b) => b.id === activeEncounter.bonusId);
        if (!suddenBonus) return null;
        return (
        <div className="modal-backdrop">
          <div className="modal-panel pixel-box sudden-modal-panel" style={{ maxWidth: 500, borderColor: 'var(--border-gold)' }}>
            <div className="sudden-cutin-banner">
              <GameIcon name="sparkles" size={14} />
              <span>LUCKY BONUS · 突发惊喜！</span>
              <GameIcon name="sparkles" size={14} />
            </div>
            <div className="section-heading">
              <div className="heading-title">
                <span>{suddenBonus.title}</span>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <SpriteImg
                sprite={getIdolAssets(suddenBonus.speakerId).portrait}
                alt={IDOL_MAP[suddenBonus.speakerId].name}
                className="item-icon-frame"
                style={{ width: 64, height: 64, borderColor: 'var(--border-gold)', flexShrink: 0 }}
              />
              <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5 }}>{suddenBonus.dialogue}</p>
            </div>
            <div className="surface-callout-warm" style={{ fontSize: 13 }}>
              <strong>{suddenBonus.rewardLabel}</strong>
              {activeEncounter.rolledRelicId && RELIC_MAP[activeEncounter.rolledRelicId] && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 8 }}>
                  <button
                    type="button"
                    className="icon-inspect-btn"
                    onClick={() => setInspectRelicId(activeEncounter.rolledRelicId!)}
                    aria-label={`查看 ${RELIC_MAP[activeEncounter.rolledRelicId].name} 详情`}
                  >
                    <SpriteImg
                      sprite={getRelicAsset(activeEncounter.rolledRelicId)}
                      alt={RELIC_MAP[activeEncounter.rolledRelicId].name}
                      className="item-icon-frame"
                      style={{ width: 38, height: 38, padding: 3 }}
                    />
                  </button>
                  <div>
                    <strong>
                      {RELIC_MAP[activeEncounter.rolledRelicId].name}
                      {RELIC_MAP[activeEncounter.rolledRelicId].rarity === 'cursed' && (
                        <span className="pixel-tag tag-cursed" style={{ marginLeft: 6 }}>
                          双刃遗物
                        </span>
                      )}
                    </strong>
                    <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                      <KeywordText text={RELIC_MAP[activeEncounter.rolledRelicId].summary} />
                    </div>
                  </div>
                </div>
              )}
              {suddenBonus.effectKey === 'bonus_relic' && !activeEncounter.rolledRelicId && (
                <div style={{ marginTop: 6, fontSize: 12 }}>遗物已集齐，改为发放 +60G！</div>
              )}
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="pixel-btn pixel-btn-primary"
                style={{ flex: 1 }}
                onClick={() => claimSuddenBonusAndProceed(false)}
              >
                <span>收下惊喜，继续前进</span>
                <GameIcon name="play" size={12} />
              </button>
              {suddenBonus.effectKey === 'bonus_relic' && activeEncounter.rolledRelicId && (
                <button
                  type="button"
                  className="pixel-btn"
                  onClick={() => claimSuddenBonusAndProceed(true)}
                >
                  跳过遗物，直接前进
                </button>
              )}
            </div>
          </div>
        </div>
        );
      })()}

      {/* ================= STORY CUTSCENE OVERLAY ================= */}
      {activeStory && (
        <StoryOverlay key={activeStory.scene.id} scene={activeStory.scene} onFinish={activeStory.onFinish} />
      )}

      {/* ================= FORMATION MODAL ================= */}
      {run && (formationOpen || (pendingBattleNode && !run.pendingCardReplace?.cardIds.length)) && (
        <FormationModal
          run={run}
          onUpdateRun={updateRun}
          onInspectIdol={(id) => setInspectIdol({ id, stars: run.roster[id]?.stars ?? 1 })}
          onInspectCamp={(c) => setInspectCamp(c)}
          onInspectUnit={(u) => setInspectUnit(u)}
          onEnterBattle={
            pendingBattleNode
              ? () => {
                  setPendingBattleNode(null);
                  enterNodeDirect(run, pendingBattleNode);
                }
              : undefined
          }
          onClose={() => {
            setFormationOpen(false);
            setPendingBattleNode(null);
          }}
        />
      )}

      {/* ================= CODEX MODAL ================= */}
      {codexOpen && (
        <div className="modal-backdrop" onClick={() => setCodexOpen(false)}>
          <div className="modal-panel pixel-box" onClick={(e) => e.stopPropagation()}>
            <div className="section-heading">
              <div className="heading-title">
                <GameIcon name="book" size={16} />
                <span>765 剧场图鉴 · 收集度 {codexPct}%</span>
              </div>
              <div className="heading-actions">
                <button type="button" className="pixel-btn btn-sm" onClick={() => setCodexOpen(false)}>
                  关闭
                </button>
              </div>
            </div>
            <div className="scroll-inner">
              <strong style={{ fontSize: 13 }}>偶像图鉴 ({meta.seenIdols.length}/{IDOLS.length})</strong>
              <div className="codex-idol-grid">
                {IDOLS.map((idol) => {
                  const unlocked = meta.seenIdols.includes(idol.id);
                  return (
                    <button
                      key={idol.id}
                      type="button"
                      className="pixel-btn codex-idol-card"
                      style={{
                        opacity: unlocked ? 1 : 0.48,
                        borderColor: idol.camp === 'angel' ? '#eab308' : CAMP_HEX[idol.camp],
                      }}
                      onClick={() => setInspectIdol({ id: idol.id, stars: 1 })}
                    >
                      <SpriteImg
                        sprite={getIdolAssets(idol.id).portrait}
                        alt={idol.name}
                        style={{ borderColor: idol.camp === 'angel' ? '#eab308' : CAMP_HEX[idol.camp] }}
                      />
                      <span>{idol.name}</span>
                    </button>
                  );
                })}
              </div>

              <strong style={{ fontSize: 13, marginTop: 6 }}>羁绊组合图鉴 ({meta.triggeredUnits.length}/{UNIT_SYNERGIES.length})</strong>
              <div className="summary-chip-wrap">
                {UNIT_SYNERGIES.map((u) => {
                  const unlocked = meta.triggeredUnits.includes(u.id);
                  return (
                    <button
                      key={u.id}
                      type="button"
                      className="pixel-btn"
                      style={{ opacity: unlocked ? 1 : 0.48, fontSize: 12 }}
                      onClick={() => setInspectUnit(u)}
                    >
                      {u.name}
                    </button>
                  );
                })}
              </div>

              <strong style={{ fontSize: 13, marginTop: 6 }}>
                剧场遗物图鉴 ({meta.seenRelics.filter((id) => !RELIC_MAP[id]?.hidden).length}/{CATALOG_RELICS.length})
              </strong>
              <div className="summary-chip-wrap">
                {CATALOG_RELICS.map((rel) => {
                  const unlocked = meta.seenRelics.includes(rel.id);
                  return (
                    <button
                      key={rel.id}
                      type="button"
                      className="pixel-btn"
                      style={{ opacity: unlocked ? 1 : 0.48, display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12 }}
                      onClick={() => setInspectRelicId(rel.id)}
                    >
                      <SpriteImg sprite={getRelicAsset(rel.id)} alt={rel.name} className="item-icon-frame" style={{ width: 22, height: 22 }} />
                      {rel.name}
                    </button>
                  );
                })}
              </div>

              <strong style={{ fontSize: 13, marginTop: 6 }}>
                战术锦囊图鉴 ({meta.seenCards.length}/{TACTICAL_CARDS.length})
              </strong>
              <div className="summary-chip-wrap">
                {TACTICAL_CARDS.map((c) => {
                  const unlocked = meta.seenCards.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      className="pixel-btn"
                      style={{ opacity: unlocked ? 1 : 0.48, display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12 }}
                      onClick={() => setInspectCardId(c.id)}
                    >
                      <SpriteImg sprite={getCardAsset(c.id)} alt={c.name} className="item-icon-frame" style={{ width: 22, height: 22 }} />
                      {c.name}
                    </button>
                  );
                })}
              </div>

              <strong style={{ fontSize: 13, marginTop: 6 }}>
                魔物与头目图鉴 ({meta.defeatedEnemies.length}/{ENEMIES.length})
              </strong>
              <div className="summary-chip-wrap">
                {ENEMIES.map((enemy) => {
                  const unlocked = meta.defeatedEnemies.includes(enemy.id);
                  return (
                    <button
                      key={enemy.id}
                      type="button"
                      className="pixel-btn"
                      style={{ opacity: unlocked ? 1 : 0.45, display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}
                      onClick={() => setInspectEnemy({ enemyId: enemy.id })}
                    >
                      <SpriteImg sprite={getEnemyAsset(enemy.id)} alt={enemy.name} style={{ width: 22, height: 22 }} />
                      {enemy.name}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= SHARED DETAIL INSPECTORS ================= */}
      {inspectIdol && (
        <IdolDetailModal
          idolId={inspectIdol.id}
          stars={inspectIdol.stars}
          entry={run?.roster[inspectIdol.id]}
          relicIds={run?.relicIds}
          ownedIds={sharedOwnedIds}
          reserveIds={sharedReserveIds}
          onInspectUnit={(u) => setInspectUnit(u)}
          onClose={() => setInspectIdol(null)}
        />
      )}
      {inspectRelicId && RELIC_MAP[inspectRelicId] && (
        <RelicDetailModal
          relic={RELIC_MAP[inspectRelicId]}
          rosterIdolIds={run ? new Set(Object.keys(run.roster) as IdolId[]) : undefined}
          deployedIdolIds={sharedOwnedIds}
          onClose={() => setInspectRelicId(null)}
        />
      )}
      {inspectCardId && CARD_MAP[inspectCardId] && (
        <CardDetailModal card={CARD_MAP[inspectCardId]} onClose={() => setInspectCardId(null)} />
      )}
      {inspectSkill && (
        <SkillDetailModal
          idolId={inspectSkill.idolId}
          skill={inspectSkill.skill}
          onClose={() => setInspectSkill(null)}
        />
      )}
      {inspectEnemy && (
        <EnemyDetailModal
          enemyId={inspectEnemy.enemyId}
          liveEnemy={inspectEnemy.liveEnemy}
          difficulty={screen !== 'title' && screen !== 'setup' && run ? run.difficulty : difficulty}
          act={screen === 'battle' && battle ? battle.act : undefined}
          onClose={() => setInspectEnemy(null)}
        />
      )}
      {aboutOpen && <AboutModal onClose={() => setAboutOpen(false)} />}
      {guideOpen && <GameplayGuideModal onClose={() => setGuideOpen(false)} />}
      {resonanceGuideOpen && (
        <ResonanceGuideModal onClose={() => setResonanceGuideOpen(false)} />
      )}
      {battleInfoOpen && battle && (
        <BattleInfoModal
          battle={battle}
          idol={battleIdol}
          onInspectIdol={(id, stars) => setInspectIdol({ id, stars })}
          onInspectRelic={(rid) => setInspectRelicId(rid)}
          onInspectEnemy={(eid, liveEnemy) => setInspectEnemy({ enemyId: eid, liveEnemy })}
          onInspectCamp={(c) => setInspectCamp(c)}
          onOpenGuide={() => setGuideOpen(true)}
          onClose={() => setBattleInfoOpen(false)}
        />
      )}
      {burstModalOpen && battle && battleIdol && (
        <PersonalBurstModal
          idol={battleIdol}
          encoreGauge={battle.encoreGauge}
          canCast={battlePhase === 'player' && battle.status === 'ongoing'}
          usedThisTurn={Boolean(battle.turnFlags[`burst_${battleIdol.id}`])}
          onCast={() => triggerChoreographedPersonalBurst(battleIdol.id)}
          onClose={() => setBurstModalOpen(false)}
        />
      )}
      {logModalOpen && battle && (
        <BattleLogModal logs={battle.combatLogs} onClose={() => setLogModalOpen(false)} />
      )}
      {inspectUnit && (
        <UnitSynergyModal
          unit={inspectUnit}
          ownedIds={sharedOwnedIds ?? new Set()}
          reserveIds={sharedReserveIds}
          canCastUltimate={Boolean(
            screen === 'battle' && battle && battlePhase === 'player' && battle.encoreGauge >= 100,
          )}
          onCastUltimate={
            screen === 'battle' && battle
              ? () => triggerChoreographedUltimate(inspectUnit.id)
              : undefined
          }
          onClose={() => setInspectUnit(null)}
        />
      )}
      {inspectCamp && (
        <CampSynergyModal
          campCounts={
            screen === 'battle' && battle
              ? battle.campCounts
              : screen === 'map'
                ? mapSynergies?.campCounts
                : run
                  ? computePartySynergies(Object.keys(run.roster) as IdolId[], []).campCounts
                  : undefined
          }
          countLabel={screen !== 'battle' && screen !== 'map' ? '持有' : undefined}
          focusCamp={inspectCamp === 'all' ? undefined : inspectCamp}
          onClose={() => setInspectCamp(null)}
        />
      )}
    </div>
    </KeywordTooltipProvider>
  );
}

export default App;
