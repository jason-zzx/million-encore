import type { SpriteId } from '../data/atlasManifest.generated';

export type Camp = 'princess' | 'fairy' | 'angel';
export type Specialty = 'vocal' | 'dance' | 'visual';
export type Difficulty = 'normal' | 'million_mix';
export type SpeedMode = 1 | 2 | 3;
export type AudioMode = 'all' | 'sfx' | 'mute';

export type IdolId =
  | 'mirai'
  | 'yuriko'
  | 'matsuri'
  | 'emily'
  | 'kotoha'
  | 'iku'
  | 'umi'
  | 'shizuka'
  | 'julia'
  | 'tsumugi'
  | 'mizuki'
  | 'megumi'
  | 'tomoka'
  | 'momoko'
  | 'tsubasa'
  | 'kaori'
  | 'anna'
  | 'konomi'
  | 'elena'
  | 'tamaki'
  | 'miya';

export type UnitId =
  | 'strawberry_pop_moon'
  | 'd_zeal'
  | 'ophiuchus'
  | 'seichou_chu_lover'
  | 'charlotte_charlotte'
  | 'decided'
  | 'aile'
  | 'otome_storm'
  | 'team_8th'
  | 'tristar_vision'
  | 'hanasakuya'
  | 'tintme'
  | 'escape'
  | 'cut_cut_cut'
  | 'hello_your_angel'
  | 'last_actress'
  | 'burning_girl'
  | 'cleasky'
  | 'understand_understand'
  | 'mighty_sailors'
  | 'taurus';

export type EnemyId =
  | 'akane_doll'
  | 'mini_chupa'
  | 'gyokai_trooper'
  | 'destrudo_grunt'
  | 'dark_sailor'
  | 'death_chuppa'
  | 'grimoire_mimic'
  | 'giroppon_golem'
  | 'four_kings_shadow'
  | 'escape_error'
  | 'noise_phantom'
  | 'akane_doll_mk2'
  | 'boss_chupacabra'
  | 'boss_destraon'
  | 'boss_demon_queen'
  | 'boss_million_phantom';

export type SceneBgmKey =
  | 'title'
  | 'map'
  | 'shop'
  | 'event'
  | 'battle_normal'
  | 'battle_boss';

export interface RpgSkillConfig {
  id: string;
  name: string;
  apCost: number;
  targetType: 'single_enemy' | 'all_enemies' | 'ally_or_self' | 'all_allies' | 'self';
  summary: string;
  powerMult?: number;
}

export interface PassiveSkillConfig {
  id: string;
  name: string;
  summary: string;
}

export interface IdolRpgStats {
  hp: number;
  atk: number;
  def: number;
}

export interface IdolConfig {
  id: IdolId;
  name: string;
  camp: Camp;
  specialty: Specialty;
  imageColor: string;
  rpgClass: string;
  roleTag: string;
  starStats: {
    1: IdolRpgStats;
    2: IdolRpgStats;
    3: IdolRpgStats;
  };
  skill1: RpgSkillConfig;
  skill2: RpgSkillConfig;
  benchAura: PassiveSkillConfig;
  star3Awakening: PassiveSkillConfig;
  mmBurstSkill: PassiveSkillConfig;
  stageBubbles: string[];
}

export interface UnitSynergyConfig {
  id: UnitId;
  name: string;
  members: IdolId[];
  partialCount?: number;
  partialEffectSummary?: string;
  partialUltimateSummary?: string;
  effectSummary: string;
  ultimateSummary: string;
  cutInLine: string;
  accentColor: string;
}

export interface CampSynergyConfig {
  camp: Camp;
  label: string;
  color: string;
  thresholds: {
    count: 2 | 4;
    summary: string;
  }[];
}

export interface StarterPackConfig {
  id: string;
  name: string;
  tagline: string;
  leaderId: IdolId;
  idolIds: [IdolId, IdolId, IdolId];
  starterRelicId: string;
  starterPocketCardIds: string[];
  accentColor: string;
}

export interface ScenarioConfig {
  id: string;
  title: string;
  subtitle: string;
  themeTag: string;
  unlocked: boolean;
  lockReason?: string;
  accentColor: string;
  actCountNormal: number;
  actCountMM: number;
}

export type TacticalTargetMode = 'none' | 'single_enemy' | 'active_idol';

export interface TacticalCardConfig {
  id: string;
  name: string;
  targetMode: TacticalTargetMode;
  summary: string;
  effectKey: string;
  shopPrice: number;
}

export interface RelicConfig {
  id: string;
  name: string;
  rarity: 'starter' | 'common' | 'rare' | 'cursed';
  hidden?: boolean;
  summary: string;
  effectKey: string;
  shopPrice: number;
}

export interface EventChoiceConfig {
  id: string;
  label: string;
  effectSummary: string;
  hasRisk?: boolean;
  outcomeSummary: string;
  effectKey: string;
}

export interface TheaterEventConfig {
  id: string;
  title: string;
  speakerId: IdolId;
  isRare?: boolean;
  dialogue: string;
  choices: EventChoiceConfig[];
}

export interface SuddenBonusConfig {
  id: string;
  title: string;
  speakerId: IdolId;
  dialogue: string;
  rewardLabel: string;
  effectKey: string;
}

export interface ActForecastConfig {
  id: string;
  title: string;
  summary: string;
  effectKey: string;
}

export type EnemyIntentType =
  | 'attack'
  | 'backline_attack'
  | 'aoe_attack'
  | 'armor'
  | 'debuff'
  | 'charge'
  | 'charged_ult'
  | 'summon'
  | 'noise_jam'
  | 'stunned'
  | 'escape';

export interface EnemyIntentConfig {
  type: EnemyIntentType;
  label: string;
  power?: number;
  armor?: number;
  hits?: number;
  shieldPierceRatio?: number;
}

export interface EnemyConfig {
  id: EnemyId;
  name: string;
  act: 1 | 2 | 3 | 4;
  tier: 'mob' | 'elite' | 'boss';
  spriteSize: 64 | 96;
  maxHp: number;
  atk: number;
  armorStart: number;
  goldReward: number;
  flavorBio: string;
  battleLines: string[];
  isRescueRole?: boolean;
  rescueDialogue?: string;
  intents: EnemyIntentConfig[];
}

export interface ActConfig {
  act: 1 | 2 | 3 | 4;
  title: string;
  worldName: string;
  biomeKey: 'courtyard' | 'tokusatsu' | 'castle' | 'rift';
  activeCap: number;
  benchCap: number;
  mobEncounters: EnemyId[][];
  eliteEncounters: EnemyId[][];
  bossEncounter: EnemyId[];
  bossTitle: string;
}

// ================= ADVENTURE MAP & RUNTIME STATE =================

export type MapNodeType =
  | 'combat'
  | 'elite'
  | 'recruit'
  | 'event'
  | 'shop'
  | 'campfire'
  | 'boss';

export interface MapNode {
  id: string;
  layer: number;
  col: number;
  type: MapNodeType;
  nextIds: string[];
  cleared: boolean;
  hasSuddenBonus?: boolean;
  encounterIds?: EnemyId[];
}

export interface ActMap {
  act: 1 | 2 | 3 | 4;
  layers: MapNode[][];
  currentNodeId: string | null;
  visitedNodeIds: string[];
}

export type ResonanceNote = Specialty | 'jam';

export interface BattleIdolState {
  id: IdolId;
  stars: 1 | 2 | 3;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  shield: number;
  swordStacks: number; // Shizuka
  marks: number; // Tsumugi
  vividOn: boolean; // Anna
  atkBuffPct: number;
  tempAtkBuffPct: number;
  tempAtkBuffTurns: number;
  weakTurns: number;
  nextCritGuaranteed: boolean;
  evadeCharges: number;
  evadeBonusStacks: number;
  swappedSkillBoostReady?: boolean;
  elenaSwapBoostReady?: boolean;
  nextSkillCritBonus?: number;
  understandBoostReady?: boolean;
  annaSwitchedThisBattle?: boolean;
  ko: boolean;
}

export interface BattleEnemyState {
  uid: string;
  configId: EnemyId;
  name: string;
  tier: 'mob' | 'elite' | 'boss';
  spriteSize: 64 | 96;
  hp: number;
  maxHp: number;
  atk: number;
  armor: number;
  vulnerableTurns: number;
  weakTurns: number;
  intentIndex: number;
  currentIntent: EnemyIntentConfig;
  phase: 1 | 2 | 3;
  interruptCount: number;
  chargeInterruptHits: number;
  halfHpTriggered?: boolean;
  isRescueRole?: boolean;
  isRainbowRare?: boolean;
  escaped?: boolean;
  customIntents?: EnemyIntentConfig[];
  flavorBio?: string;
}

export type BattleEventKind =
  | 'damage'
  | 'heal'
  | 'shield'
  | 'resonance'
  | 'interrupt'
  | 'cutin'
  | 'bubble'
  | 'status'
  | 'ko'
  | 'swap';

export type VfxKind =
  | 'slash'
  | 'beam'
  | 'aoe'
  | 'heal'
  | 'shield'
  | 'buff'
  | 'enemy_attack'
  | 'enemy_aoe'
  | 'resonance';

export interface BattleLogEntry {
  id: number;
  turn: number;
  side: 'player' | 'enemy' | 'system';
  text: string;
  color?: string;
}

export interface BattleEvent {
  id: number;
  kind: BattleEventKind;
  vfx?: VfxKind;
  actorId?: IdolId;
  targetEnemyUid?: string;
  sourceEnemyUid?: string;
  targetIdolId?: IdolId;
  text: string;
  subtitle?: string;
  color: string;
  unitId?: UnitId;
  resonanceType?: 'vo3' | 'da3' | 'vi3' | 'trinity' | 'jam';
  delayGroup?: number;
}

export interface BattleState {
  battleId: string;
  act: 1 | 2 | 3 | 4;
  difficulty: Difficulty;
  isBoss: boolean;
  isElite: boolean;
  turn: number;
  ap: number;
  maxAp: number;
  freeSwapsLeft: number;
  encoreGauge: number; // 0..100
  resonanceTrack: ResonanceNote[]; // max 3
  active: BattleIdolState[];
  bench: BattleIdolState[];
  enemies: BattleEnemyState[];
  selectedEnemyUid: string | null;
  pocketCards: string[];
  relicIds: string[];
  forecastId: string;
  fundsSnapshot: number;
  spentGoldSnapshot: number;
  activeUnitIds: UnitId[];
  partialUnitIds: UnitId[];
  campCounts: Record<Camp, number>;
  skillsUsedThisTurn: number;
  firstCheapSkillUsed: boolean;
  firstExpensiveSkillUsed: boolean;
  turnFlags: Record<string, boolean>;
  firstCardFreeUsed: boolean;
  stepStoolRefundUsed: boolean;
  liftApUsed: boolean;
  kaoriApRefundUsed: boolean;
  daRefundUsed: boolean;
  tristarBatonAtkStacks: number;
  hanasakuyaMarkGainThisTurn: number;
  burningGirlAtkStacks: number;
  umiStar3AtkStacks: number;
  megumiHeartyCountThisTurn: number;
  miyaStar3UsedThisBattle: boolean;
  nextFollowUpBonusPct: number;
  turnCritBonus: number;
  pendingNextTurnAp: number;
  pendingNextTurnCritBonus: number;
  partyNextCrit: boolean;
  resonancesThisBattle: number;
  ultimatesThisBattle: number;
  armorBreaksThisBattle: number;
  battleSource?: 'node' | 'event_fishing';
  pCardSaveUsed?: boolean;
  lucky765Used?: boolean;
  lucky39Used?: boolean;
  status: 'ongoing' | 'victory' | 'defeat';
  events: BattleEvent[];
  combatLogs: BattleLogEntry[];
  nextEventSeq: number;
}

export interface RosterEntry {
  id: IdolId;
  stars: 1 | 2 | 3;
  hp: number;
  maxHp: number;
  bonusAtk: number;
  bonusHp: number;
}

export interface RunStats {
  battlesWon: number;
  totalTurns: number;
  enemiesDefeated: number;
  resonancesTriggered: number;
  ultimatesUsed: number;
}

export interface EventOutcomeState {
  text: string;
  relicId?: string;
  cardIds?: string[];
  upgradedIdolId?: IdolId;
}

export type PendingEncounter =
  | {
      kind: 'loot';
      source: 'mob' | 'elite' | 'boss' | 'rainbow' | 'event_fishing';
      relics: string[];
      cards: string[];
      trainingCamp?: Camp;
      trainingUsed?: boolean;
      rainbowTrainingCamp?: Camp;
      rainbowRelicId?: string;
      pendingBossAdvance?: boolean;
      rescueMessage?: string;
    }
  | {
      kind: 'recruit';
      title: string;
      choices: IdolId[];
      pendingBossAdvance?: boolean;
      rescueMessage?: string;
    }
  | {
      kind: 'campfire';
      trainingAvailable: boolean;
    }
  | {
      kind: 'shop';
      isKotoriShop?: boolean;
      recruits: IdolId[];
      trainings: Camp[];
      relics: string[];
      cards: string[];
      restUsed: boolean;
      refreshCount: number;
    }
  | {
      kind: 'event';
      eventId: string;
      outcome?: EventOutcomeState;
    }
  | {
      kind: 'sudden';
      bonusId: string;
      nodeId: string;
      rolledRelicId?: string;
    };

export interface RunState {
  scenarioId: string;
  difficulty: Difficulty;
  act: 1 | 2 | 3 | 4;
  funds: number;
  roster: Record<IdolId, RosterEntry>;
  activeOrder: IdolId[];
  benchOrder: IdolId[];
  relicIds: string[];
  pocketCards: string[];
  forecastId: string;
  map: ActMap;
  stats: RunStats;
  spentGoldThisRun?: number;
  seenStoryIds?: string[];
  seenEventIds?: string[];
  seenCardIds?: string[];
  triggeredUnitIds?: UnitId[];
  defeatedEnemyIds?: EnemyId[];
  pendingEncounter?: PendingEncounter;
  pendingCardReplace?: { cardIds: string[]; sourceLabel: string };
  seed: number;
  updatedAt: number;
}

export interface MetaSaveData {
  millionMixUnlocked: boolean;
  seenIdols: IdolId[];
  triggeredUnits: UnitId[];
  seenRelics: string[];
  seenCards: string[];
  defeatedEnemies: EnemyId[];
  clearedNormalCount: number;
  clearedMMCount: number;
}

export interface IdolAssetPaths {
  stageIdle: SpriteId;
  stageAppeal: SpriteId;
  stageOnIdle?: SpriteId;
  stageOnAppeal?: SpriteId;
  portrait: SpriteId;
}

export interface AudioManifest {
  sceneBgm: Record<SceneBgmKey, string>;
  localSongOverrides: Record<string, string>;
}
