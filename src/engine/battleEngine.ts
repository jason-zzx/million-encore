import { CARD_MAP } from '../data/cards';
import { ENEMY_MAP } from '../data/enemies';
import { IDOL_MAP } from '../data/idols';
import { OWNER_RELIC_MAP, RELIC_MAP } from '../data/relics';
import { UNIT_SYNERGIES } from '../data/synergies';
import type {
  BattleEnemyState,
  BattleEvent,
  BattleIdolState,
  BattleLogEntry,
  BattleState,
  Camp,
  Difficulty,
  EnemyId,
  EnemyIntentConfig,
  IdolId,
  RosterEntry,
  RunState,
  Specialty,
  UnitId,
  VfxKind,
} from '../types/game';

export const MAX_POCKET_CARDS = 3;

export interface CreateBattleOptions {
  isBoss?: boolean;
  isElite?: boolean;
  rainbowSlotIndex?: number;
  battleSource?: 'node' | 'event_fishing';
}

let battleSeq = 1;

export function computePartySynergies(activeIds: IdolId[], benchIds: IdolId[]) {
  const all = [...activeIds, ...benchIds];
  const allSet = new Set<IdolId>(all);
  const campCounts: Record<Camp, number> = { princess: 0, fairy: 0, angel: 0 };
  for (const id of all) {
    campCounts[IDOL_MAP[id].camp] += 1;
  }
  const activeUnitIds: UnitId[] = [];
  const partialUnitIds: UnitId[] = [];
  for (const u of UNIT_SYNERGIES) {
    const matched = u.members.filter((m) => allSet.has(m)).length;
    if (matched === u.members.length) {
      activeUnitIds.push(u.id);
    } else if (u.partialCount !== undefined && matched >= u.partialCount) {
      partialUnitIds.push(u.id);
    }
  }
  return { campCounts, activeUnitIds, partialUnitIds };
}

export function computeEffectiveMaxHp(entry: RosterEntry, relicIds: string[]): number {
  const base = IDOL_MAP[entry.id].starStats[entry.stars];
  const maxHpMult =
    (relicIds.includes('misaki_sewing_machine') ? 1.18 : 1.0) +
    (relicIds.includes('minako_mega_fried_rice') ? 0.35 : 0);
  return Math.round((base.hp + entry.bonusHp) * maxHpMult);
}

/**
 * Adds a relic to the run and immediately updates + heals roster HP by any MaxHP increase.
 */
export function applyRelicAcquisitionToRun(run: RunState, relicId: string): RunState {
  if (run.relicIds.includes(relicId)) return run;
  const nextRelicIds = [...run.relicIds, relicId];
  const nextRoster = { ...run.roster };
  for (const id of Object.keys(nextRoster) as IdolId[]) {
    const e = nextRoster[id];
    const oldMax = e.maxHp;
    const newMax = computeEffectiveMaxHp(e, nextRelicIds);
    const delta = Math.max(0, newMax - oldMax);
    nextRoster[id] = {
      ...e,
      maxHp: newMax,
      hp: Math.min(newMax, e.hp + delta),
    };
  }
  return { ...run, relicIds: nextRelicIds, roster: nextRoster };
}

function makeBattleIdol(
  entry: RosterEntry,
  relicIds: string[],
  forecastId: string,
  spentGold: number,
): BattleIdolState {
  const cfg = IDOL_MAP[entry.id];
  const base = cfg.starStats[entry.stars];
  const maxHp = computeEffectiveMaxHp(entry, relicIds);
  const delta = Math.max(0, maxHp - entry.maxHp);
  let hp = Math.min(maxHp, Math.max(1, entry.hp) + delta);

  if (relicIds.includes('marshmallow_jar')) {
    hp = Math.min(maxHp, hp + Math.round(maxHp * 0.1));
  }
  if (relicIds.includes('takagi_rush_contract')) {
    hp = Math.max(1, Math.round(hp * 0.9));
  }

  let atk = base.atk + entry.bonusAtk;
  if (relicIds.includes('takagi_credit_card')) {
    atk += Math.floor(spentGold / 50) * 2;
  }
  if (relicIds.includes('udon_bowl') && cfg.specialty === 'vocal') {
    atk = Math.round(atk * 1.2);
  }
  if (relicIds.includes('minako_mega_fried_rice')) {
    atk = Math.round(atk * 1.18);
  }
  if (forecastId === 'forecast_vocal_wind' && cfg.specialty === 'vocal') {
    atk = Math.round(atk * 1.15);
  }

  return {
    id: entry.id,
    stars: entry.stars,
    hp,
    maxHp,
    atk,
    def: base.def,
    shield: 0,
    swordStacks: 0,
    marks: 0,
    vividOn: entry.id === 'anna' && entry.stars >= 3,
    atkBuffPct: 0,
    tempAtkBuffPct: 0,
    tempAtkBuffTurns: 0,
    weakTurns: 0,
    nextCritGuaranteed: false,
    evadeCharges: 0,
    evadeBonusStacks: 0,
    swappedSkillBoostReady: false,
    elenaSwapBoostReady: false,
    nextSkillCritBonus: 0,
    understandBoostReady: false,
    annaSwitchedThisBattle: false,
    ko: hp <= 0,
  };
}

function getEnemyDifficultyMultipliers(
  act: 1 | 2 | 3 | 4,
  difficulty: Difficulty,
): { hpMult: number; atkMult: number; armorMult: number } {
  if (difficulty !== 'million_mix') {
    if (act === 1) return { hpMult: 1.0, atkMult: 1.0, armorMult: 1.0 };
    if (act === 2) return { hpMult: 1.1, atkMult: 1.12, armorMult: 1.08 };
    return { hpMult: 1.24, atkMult: 1.24, armorMult: 1.18 };
  }
  if (act === 1) return { hpMult: 1.2, atkMult: 1.15, armorMult: 1.15 };
  if (act === 2) return { hpMult: 1.2, atkMult: 1.14, armorMult: 1.15 };
  if (act === 3) return { hpMult: 1.44, atkMult: 1.38, armorMult: 1.34 };
  return { hpMult: 1.48, atkMult: 1.4, armorMult: 1.38 };
}

function scaleEnemyIntent(
  raw: EnemyIntentConfig,
  enemyId: EnemyId,
  difficulty: Difficulty,
  battleAct?: 1 | 2 | 3 | 4,
): EnemyIntentConfig {
  const cfg = ENEMY_MAP[enemyId];
  const effectiveAct = Math.max(cfg.act, battleAct ?? cfg.act) as 1 | 2 | 3 | 4;
  const { atkMult, armorMult } = getEnemyDifficultyMultipliers(effectiveAct, difficulty);
  return {
    ...raw,
    ...(raw.power !== undefined ? { power: Math.round(raw.power * atkMult) } : {}),
    ...(raw.armor !== undefined ? { armor: Math.round(raw.armor * armorMult) } : {}),
  };
}

export function getScaledEnemyPreview(
  enemyId: EnemyId,
  difficulty: Difficulty,
  battleAct?: 1 | 2 | 3 | 4,
): {
  maxHp: number;
  atk: number;
  armorStart: number;
  intents: EnemyIntentConfig[];
} {
  const cfg = ENEMY_MAP[enemyId];
  const effectiveAct = Math.max(cfg.act, battleAct ?? cfg.act) as 1 | 2 | 3 | 4;
  const { hpMult, atkMult, armorMult } = getEnemyDifficultyMultipliers(effectiveAct, difficulty);
  return {
    maxHp: Math.round(cfg.maxHp * hpMult),
    atk: Math.round(cfg.atk * atkMult),
    armorStart: Math.round(cfg.armorStart * armorMult),
    intents: cfg.intents.map((it) => scaleEnemyIntent(it, enemyId, difficulty, effectiveAct)),
  };
}

function makeBattleEnemy(
  enemyId: EnemyId,
  idx: number,
  difficulty: Difficulty,
  battleAct: 1 | 2 | 3 | 4,
): BattleEnemyState {
  const cfg = ENEMY_MAP[enemyId];
  const scaled = getScaledEnemyPreview(enemyId, difficulty, battleAct);

  return {
    uid: `${enemyId}_${idx}`,
    configId: enemyId,
    name: cfg.name,
    tier: cfg.tier,
    spriteSize: cfg.spriteSize,
    hp: scaled.maxHp,
    maxHp: scaled.maxHp,
    atk: scaled.atk,
    armor: scaled.armorStart,
    vulnerableTurns: 0,
    weakTurns: 0,
    intentIndex: 0,
    currentIntent: scaled.intents[0],
    phase: 1,
    interruptCount: 0,
    chargeInterruptHits: 0,
    halfHpTriggered: false,
    isRescueRole: cfg.isRescueRole,
  };
}

const ACT_MOB_REF: Record<1 | 2 | 3 | 4, EnemyId> = {
  1: 'mini_chupa',
  2: 'death_chuppa',
  3: 'giroppon_golem',
  4: 'escape_error',
};

const ACT_ELITE_REF: Record<1 | 2 | 3 | 4, EnemyId> = {
  1: 'gyokai_trooper',
  2: 'dark_sailor',
  3: 'four_kings_shadow',
  4: 'akane_doll_mk2',
};

function makeRainbowChupacabra(
  idx: number,
  difficulty: Difficulty,
  battleAct: 1 | 2 | 3 | 4,
): BattleEnemyState {
  const refMob = getScaledEnemyPreview(ACT_MOB_REF[battleAct], difficulty, battleAct);
  const maxHp = Math.round(refMob.maxHp * 1.15);
  const armorStart = Math.round(refMob.armorStart * 2.2 + 35);
  const customIntents: EnemyIntentConfig[] = [
    {
      type: 'armor',
      label: '虹光缩壳',
      armor: Math.round(refMob.armorStart * 1.3 + 20),
      power: Math.round(refMob.atk * 0.55),
    },
    {
      type: 'armor',
      label: '打包战利品…',
      armor: Math.round(refMob.armorStart * 1.0 + 15),
      power: 0,
    },
    {
      type: 'escape',
      label: '溜之大吉！',
      power: 0,
    },
  ];
  return {
    ...makeBattleEnemy('mini_chupa', idx, difficulty, battleAct),
    uid: `rainbow_chupa_${idx}`,
    name: '虹色卓柏卡布拉',
    hp: maxHp,
    maxHp,
    atk: Math.round(refMob.atk * 0.65),
    armor: armorStart,
    currentIntent: customIntents[0],
    isRainbowRare: true,
    escaped: false,
    customIntents,
    flavorBio:
      '闪耀着七彩极光、怀抱秘宝的传说级稀有卓柏卡布拉！护盾厚重且会在第 3 回合末尾携宝逃走，在它溜之大吉前击破即可开启三选一珍稀奖励！',
  };
}

function makeEnragedPondChupa(
  difficulty: Difficulty,
  battleAct: 1 | 2 | 3 | 4,
): BattleEnemyState {
  const refElite = getScaledEnemyPreview(ACT_ELITE_REF[battleAct], difficulty, battleAct);
  const maxHp = Math.round(refElite.maxHp * 1.15);
  const atk = Math.round(refElite.atk * 1.05);
  const armorStart = Math.round(refElite.armorStart * 1.2);
  const customIntents: EnemyIntentConfig[] = [
    { type: 'attack', label: '暴怒利爪撕咬', power: atk },
    { type: 'debuff', label: '池塘震慑怪叫', power: Math.round(refElite.atk * 0.85) },
    { type: 'charge', label: '深潭蓄力暴走…' },
    { type: 'charged_ult', label: '秘境之主狂怒扑击！', power: Math.round(refElite.atk * 1.85) },
  ];
  return {
    ...makeBattleEnemy('mini_chupa', 0, difficulty, battleAct),
    uid: 'enraged_pond_chupa_0',
    name: '池塘暴怒卓柏卡布拉',
    tier: 'elite',
    hp: maxHp,
    maxHp,
    atk,
    armor: armorStart,
    currentIntent: customIntents[0],
    customIntents,
    flavorBio:
      '被金色鱼竿强行拽出水面的秘境池塘之主，狂怒之下战力直逼当前幕强敌精英！击败它可夺得 +55G 与稀有遗物三选一秘宝。',
  };
}

function pushEvent(state: BattleState, ev: Omit<BattleEvent, 'id'>): BattleState {
  const nextSeq = state.nextEventSeq + 1;
  return {
    ...state,
    nextEventSeq: nextSeq,
    events: [...state.events.slice(-40), { ...ev, id: nextSeq }],
  };
}

function pushLog(
  state: BattleState,
  side: BattleLogEntry['side'],
  text: string,
  color?: string,
): BattleState {
  const nextSeq = state.nextEventSeq + 1;
  return {
    ...state,
    nextEventSeq: nextSeq,
    combatLogs: [
      ...state.combatLogs.slice(-99),
      { id: nextSeq, turn: state.turn, side, text, color },
    ],
  };
}

export function createBattleState(
  run: RunState,
  enemyIds: EnemyId[],
  options: CreateBattleOptions = {},
): BattleState {
  battleSeq += 1;
  const spentGold = run.spentGoldThisRun ?? 0;
  const active = run.activeOrder
    .map((id) => run.roster[id])
    .filter(Boolean)
    .map((entry) => makeBattleIdol(entry, run.relicIds, run.forecastId, spentGold));
  const bench = run.benchOrder
    .map((id) => run.roster[id])
    .filter(Boolean)
    .map((entry) => makeBattleIdol(entry, run.relicIds, run.forecastId, spentGold));

  let enemies = enemyIds.map((eid, i) => {
    if (options.battleSource === 'event_fishing' && i === 0) {
      return makeEnragedPondChupa(run.difficulty, run.act);
    }
    if (options.rainbowSlotIndex === i) {
      return makeRainbowChupacabra(i, run.difficulty, run.act);
    }
    return makeBattleEnemy(eid, i, run.difficulty, run.act);
  });
  if (run.relicIds.includes('yuriko_glasses') && enemies.length > 0) {
    enemies = enemies.map((e, i) => (i === 0 ? { ...e, vulnerableTurns: e.vulnerableTurns + 2 } : e));
  }

  const { campCounts, activeUnitIds, partialUnitIds } = computePartySynergies(
    run.activeOrder,
    run.benchOrder,
  );
  const partyIdSet = new Set<IdolId>([...run.activeOrder, ...run.benchOrder]);
  const ownerMatchedRelics = Object.keys(OWNER_RELIC_MAP).filter(
    (rid) => run.relicIds.includes(rid) && partyIdSet.has(OWNER_RELIC_MAP[rid].idolId),
  );

  // MM starts at 4 AP in Act 1-2, expanding to 5 AP in Act 3-4 when party reaches 5 active slots
  let maxAp = run.difficulty === 'million_mix' ? (run.act >= 3 ? 5 : 4) : 4;
  if (campCounts.angel >= 4) maxAp += 1;
  if (activeUnitIds.includes('otome_storm')) maxAp += 1;
  let startAp = maxAp;
  if (run.relicIds.includes('twins_prank_spring')) {
    maxAp += 1;
    startAp += 1;
  }
  if (run.relicIds.includes('takagi_megaphone')) startAp += 1;
  if (run.relicIds.includes('minako_mega_fried_rice')) startAp = Math.max(1, startAp - 1);

  let encoreGauge = 0;
  if (run.relicIds.includes('theater_ticket')) {
    encoreGauge += 12;
  }
  if (run.forecastId === 'forecast_visual_prism') {
    encoreGauge += 15;
  }
  if (run.relicIds.includes('golden_penlight')) {
    encoreGauge += 12;
  }
  if (ownerMatchedRelics.includes('mirai_hairpin')) encoreGauge += 6;
  if (ownerMatchedRelics.includes('marshmallow_jar')) encoreGauge += 6;
  if (ownerMatchedRelics.includes('unfinished_score')) encoreGauge += 6;

  const ownerPartyShield =
    (ownerMatchedRelics.includes('marshmallow_jar') ? 6 : 0) +
    (ownerMatchedRelics.includes('tomoka_sky_fan') ? 8 : 0);
  if (ownerMatchedRelics.includes('tomoka_sky_fan') && enemies.length > 0) {
    enemies = enemies.map((e, i) => (i === 0 ? { ...e, weakTurns: e.weakTurns + 1 } : e));
  }

  const startShield =
    (run.relicIds.includes('theater_ticket') ? 8 : 0) +
    (run.relicIds.includes('marshmallow_jar') ? 17 : 0) +
    (activeUnitIds.includes('charlotte_charlotte') ? 14 : 0) +
    (activeUnitIds.includes('strawberry_pop_moon') ? 20 : 0) +
    (activeUnitIds.includes('team_8th') ? 18 : 0) +
    (activeUnitIds.includes('taurus') ? 15 : 0) +
    (run.forecastId === 'forecast_visual_prism' ? 18 : 0) +
    ownerPartyShield;

  const permAtkStart =
    (run.relicIds.includes('theater_ticket') ? 10 : 0) +
    (activeUnitIds.includes('strawberry_pop_moon') ? 16 : 0) +
    (activeUnitIds.includes('team_8th') ? 20 : partialUnitIds.includes('team_8th') ? 10 : 0) +
    (ownerMatchedRelics.includes('unfinished_score') ? 8 : 0);

  const hasKotohaBench = bench.some((b) => !b.ko && b.id === 'kotoha');
  const hasHanasakuya = activeUnitIds.includes('hanasakuya');
  const startShieldMult = getShieldMultFrom(
    bench.filter((b) => !b.ko).map((b) => b.id),
    activeUnitIds,
  );

  const applyOwnerBonusesToIdol = (idol: BattleIdolState, isActive: boolean): BattleIdolState => {
    const extraShield = isActive
      ? (idol.id === 'mirai' && ownerMatchedRelics.includes('mirai_hairpin')
          ? Math.round(15 * startShieldMult)
          : 0) +
        (idol.id === 'momoko' && ownerMatchedRelics.includes('momoko_step_stool')
          ? Math.round(20 * startShieldMult)
          : 0)
      : 0;
    const baseMarks = hasHanasakuya && idol.id === 'tsumugi' ? Math.max(idol.marks, 2) : idol.marks;
    return {
      ...idol,
      shield: idol.shield + extraShield,
      swordStacks:
        idol.id === 'shizuka' && ownerMatchedRelics.includes('udon_bowl')
          ? idol.swordStacks + 1
          : idol.swordStacks,
      marks:
        idol.id === 'tsumugi' && ownerMatchedRelics.includes('tsumugi_kimono_ribbon')
          ? baseMarks + 1
          : baseMarks,
      vividOn:
        idol.vividOn || (idol.id === 'anna' && ownerMatchedRelics.includes('anna_handheld')),
      nextCritGuaranteed:
        idol.nextCritGuaranteed ||
        (idol.id === 'yuriko' && ownerMatchedRelics.includes('yuriko_glasses')),
      evadeCharges:
        idol.id === 'umi' && ownerMatchedRelics.includes('umi_ballet_shoes')
          ? Math.max(1, idol.evadeCharges)
          : idol.evadeCharges,
      atkBuffPct: Math.min(120, idol.atkBuffPct + permAtkStart),
    };
  };

  const styledActive = active.map((idol, idx) =>
    applyOwnerBonusesToIdol(
      {
        ...idol,
        shield:
          idol.shield +
          Math.round(startShield * startShieldMult) +
          (idx === 0
            ? (run.relicIds.includes('mirai_hairpin') ? Math.round(14 * startShieldMult) : 0) +
              (hasKotohaBench ? Math.round(16 * startShieldMult) : 0)
            : 0),
      },
      true,
    ),
  );

  const styledBench = bench.map((idol) => applyOwnerBonusesToIdol(idol, false));

  const initialEvents: BattleEvent[] = [];
  const initialLogs: BattleLogEntry[] = [
    {
      id: 1,
      turn: 1,
      side: 'system',
      text: `遭遇敌阵：${enemies.map((e) => e.name).join('、')}，第 1 回合开始！`,
      color: '#ffe15a',
    },
  ];
  let seq = 2;
  for (const rid of ownerMatchedRelics) {
    const owner = OWNER_RELIC_MAP[rid];
    const relName = RELIC_MAP[rid]?.name ?? rid;
    initialEvents.push({
      id: seq,
      kind: 'status',
      vfx: 'buff',
      targetIdolId: owner.idolId,
      text: '✦ 物归原主',
      color: '#ffe15a',
    });
    seq += 1;
    initialLogs.push({
      id: seq,
      turn: 1,
      side: 'system',
      text: `✦ 物归原主（${IDOL_MAP[owner.idolId].name} × ${relName}）：${owner.label}！`,
      color: '#ffe15a',
    });
    seq += 1;
  }

  return {
    battleId: `b_${Date.now()}_${battleSeq}`,
    act: run.act,
    difficulty: run.difficulty,
    isBoss: Boolean(options.isBoss),
    isElite: Boolean(options.isElite),
    battleSource: options.battleSource ?? 'node',
    turn: 1,
    ap: startAp,
    maxAp,
    freeSwapsLeft: 1,
    encoreGauge: Math.min(100, encoreGauge),
    resonanceTrack: [],
    active: styledActive,
    bench: styledBench,
    enemies,
    selectedEnemyUid: enemies[0]?.uid ?? null,
    pocketCards: [...run.pocketCards].slice(0, MAX_POCKET_CARDS),
    relicIds: [...run.relicIds],
    forecastId: run.forecastId,
    fundsSnapshot: run.funds,
    spentGoldSnapshot: spentGold,
    activeUnitIds,
    partialUnitIds,
    campCounts,
    skillsUsedThisTurn: 0,
    firstCheapSkillUsed: false,
    firstExpensiveSkillUsed: false,
    turnFlags: {},
    firstCardFreeUsed: false,
    stepStoolRefundUsed: false,
    liftApUsed: false,
    kaoriApRefundUsed: false,
    daRefundUsed: false,
    tristarBatonAtkStacks: 0,
    hanasakuyaMarkGainThisTurn: 0,
    burningGirlAtkStacks: 0,
    umiStar3AtkStacks: 0,
    megumiHeartyCountThisTurn: 0,
    miyaStar3UsedThisBattle: false,
    nextFollowUpBonusPct: 0,
    turnCritBonus: 0,
    pendingNextTurnAp: 0,
    pendingNextTurnCritBonus: 0,
    partyNextCrit: false,
    resonancesThisBattle: 0,
    ultimatesThisBattle: 0,
    armorBreaksThisBattle: 0,
    pCardSaveUsed: false,
    lucky765Used: false,
    lucky39Used: false,
    status: 'ongoing',
    events: initialEvents,
    combatLogs: initialLogs,
    nextEventSeq: seq,
  };
}

/**
 * Bench auras strictly require the idol to be alive on the BENCH seat.
 */
function getBenchIds(state: BattleState): IdolId[] {
  return state.bench.filter((i) => !i.ko).map((i) => i.id);
}

function getTargetEnemyIndex(state: BattleState, preferredUid?: string | null): number {
  const uid = preferredUid ?? state.selectedEnemyUid;
  const found = state.enemies.findIndex((e) => e.uid === uid && e.hp > 0);
  if (found !== -1) return found;
  return state.enemies.findIndex((e) => e.hp > 0);
}

function findLivingNeighbor(
  active: BattleIdolState[],
  curIdx: number,
  preferDelta: 1 | -1,
): BattleIdolState | undefined {
  const primary = active[curIdx + preferDelta];
  if (primary && !primary.ko) return primary;
  const fallback = active[curIdx - preferDelta];
  return fallback && !fallback.ko ? fallback : undefined;
}

function applyTempAtkBuff(
  state: BattleState,
  targetIds: IdolId[] | 'all',
  pct: number,
  turns = 2,
): BattleState {
  const active = state.active.map((a) => {
    if (a.ko) return a;
    if (targetIds !== 'all' && !targetIds.includes(a.id)) return a;
    return {
      ...a,
      tempAtkBuffPct: Math.min(75, a.tempAtkBuffPct + pct),
      tempAtkBuffTurns: Math.max(a.tempAtkBuffTurns, turns),
    };
  });
  return { ...state, active };
}

function getHealMult(state: BattleState): number {
  return getShieldMult(state) * (state.activeUnitIds.includes('hello_your_angel') ? 1.2 : 1);
}

function getShieldMultFrom(benchIds: IdolId[], activeUnitIds: UnitId[]): number {
  return (
    (benchIds.includes('matsuri') ? 1.25 : 1) *
    (activeUnitIds.includes('ophiuchus') ? 1.2 : 1) *
    (activeUnitIds.includes('taurus') ? 1.2 : 1)
  );
}

function getShieldMult(state: BattleState): number {
  return getShieldMultFrom(getBenchIds(state), state.activeUnitIds);
}

function scaleShield(state: BattleState, amount: number): number {
  return Math.max(1, Math.round(amount * getShieldMult(state)));
}

function grantPermAtkToParty(state: BattleState, pct: number): BattleState {
  const bump = (idol: BattleIdolState) =>
    idol.ko ? idol : { ...idol, atkBuffPct: Math.min(120, idol.atkBuffPct + pct) };
  return {
    ...state,
    active: state.active.map(bump),
    bench: state.bench.map(bump),
  };
}

function grantHanasakuyaMark(state: BattleState): BattleState {
  if (!state.activeUnitIds.includes('hanasakuya') || state.hanasakuyaMarkGainThisTurn >= 2) {
    return state;
  }
  const hasTsumugi = [...state.active, ...state.bench].some(
    (a) => !a.ko && a.id === 'tsumugi' && a.marks < 6,
  );
  if (!hasTsumugi) return state;
  const addMark = (a: BattleIdolState) =>
    a.id === 'tsumugi' && !a.ko ? { ...a, marks: Math.min(6, a.marks + 1) } : a;
  return {
    ...state,
    hanasakuyaMarkGainThisTurn: state.hanasakuyaMarkGainThisTurn + 1,
    active: state.active.map(addMark),
    bench: state.bench.map(addMark),
  };
}

function applyEnemyDebuff(
  state: BattleState,
  enemyIndices: number[] | 'all',
  opts: { vuln?: number; weak?: number; minWeak?: number },
): BattleState {
  let applied = false;
  const enemies = state.enemies.map((e, i) => {
    if (e.hp <= 0 || (enemyIndices !== 'all' && !enemyIndices.includes(i))) return e;
    const nextVuln = opts.vuln ? e.vulnerableTurns + opts.vuln : e.vulnerableTurns;
    let nextWeak = e.weakTurns;
    if (opts.weak) nextWeak += opts.weak;
    if (opts.minWeak) nextWeak = Math.max(nextWeak, opts.minWeak);
    if (nextVuln > e.vulnerableTurns || nextWeak > e.weakTurns) {
      applied = true;
    }
    return { ...e, vulnerableTurns: nextVuln, weakTurns: nextWeak };
  });
  const next = { ...state, enemies };
  return applied ? grantHanasakuyaMark(next) : next;
}

function addEvadeToIdol(idol: BattleIdolState): BattleIdolState {
  if (idol.ko) return idol;
  return idol.evadeCharges < 1
    ? { ...idol, evadeCharges: 1 }
    : { ...idol, evadeBonusStacks: Math.min(3, idol.evadeBonusStacks + 1) };
}

function interruptChargingEnemies(state: BattleState, stunLabel: string): BattleState {
  const resisted: BattleEnemyState[] = [];
  const enemies = state.enemies.map((e) => {
    if (e.hp <= 0) return e;
    if (e.currentIntent.type !== 'charge' && e.currentIntent.type !== 'charged_ult') return e;
    if (e.interruptCount >= 1 && e.armor > 0 && e.chargeInterruptHits < 1) {
      const updated = { ...e, chargeInterruptHits: e.chargeInterruptHits + 1 };
      resisted.push(updated);
      return updated;
    }
    const cfg = ENEMY_MAP[e.configId];
    let nextIdx = e.intentIndex;
    if (e.currentIntent.type === 'charge') {
      const upcomingIdx = (e.intentIndex + 1) % cfg.intents.length;
      if (cfg.intents[upcomingIdx]?.type === 'charged_ult') {
        nextIdx = upcomingIdx;
      }
    }
    return {
      ...e,
      intentIndex: nextIdx,
      currentIntent: { type: 'stunned' as const, label: stunLabel },
      interruptCount: e.interruptCount + 1,
      chargeInterruptHits: 0,
    };
  });
  let next: BattleState = { ...state, enemies };
  for (const r of resisted) {
    next = pushEvent(next, {
      kind: 'status',
      vfx: 'buff',
      sourceEnemyUid: r.uid,
      text: '打断抗性 (1/2)',
      color: '#ffe15a',
      delayGroup: 1,
    });
    next = pushLog(
      next,
      'system',
      `${r.name} 触发打断抗性：需击破护盾或再打断 1 次才能彻底晕眩！`,
      '#ffe15a',
    );
  }
  return next;
}

function triggerHanasakuyaFan(state: BattleState, isEnemyTurn: boolean, actorId?: IdolId): BattleState {
  if (!state.relicIds.includes('hanasakuya_fan') || state.turnFlags.hanasakuyaFan) return state;
  let next: BattleState = {
    ...state,
    turnFlags: { ...state.turnFlags, hanasakuyaFan: true },
    ap: isEnemyTurn ? state.ap : state.ap + 1,
    pendingNextTurnAp: isEnemyTurn ? state.pendingNextTurnAp + 1 : state.pendingNextTurnAp,
  };
  next = addPartyShield(next, 10, actorId, 1);
  return pushLog(
    next,
    'system',
    `【花咲夜的绯色折扇】${isEnemyTurn ? '下回合 ' : '返还 '}+1 AP 并全队获得护盾！`,
    '#f472b6',
  );
}

function triggerUmiStar3(state: BattleState, isEnemyTurn: boolean): BattleState {
  const umiActive = state.active.some((a) => !a.ko && a.id === 'umi' && a.stars >= 3);
  if (!umiActive || state.turnFlags.umiStar3Refund) return state;
  let next: BattleState = {
    ...state,
    turnFlags: { ...state.turnFlags, umiStar3Refund: true },
    ap: isEnemyTurn ? state.ap : state.ap + 1,
    pendingNextTurnAp: isEnemyTurn ? state.pendingNextTurnAp + 1 : state.pendingNextTurnAp,
  };
  if (next.umiStar3AtkStacks < 8) {
    next = { ...next, umiStar3AtkStacks: next.umiStar3AtkStacks + 1 };
    next = grantPermAtkToParty(next, 5);
  }
  return pushLog(
    next,
    'player',
    `高坂海美 ★3「スポーツ！スポーツ！スポーツ！」${isEnemyTurn ? '下回合' : '返还'} +1 AP，全队基础攻击 +5%！`,
    '#e9739b',
  );
}

function triggerElenaStar3(state: BattleState, isEnemyTurn: boolean): BattleState {
  const elenaActive = state.active.some((a) => !a.ko && a.id === 'elena' && a.stars >= 3);
  if (!elenaActive) return state;
  let next = addPartyShield(state, 10, 'elena', 1);
  next = {
    ...next,
    turnCritBonus: isEnemyTurn ? next.turnCritBonus : next.turnCritBonus + 0.2,
    pendingNextTurnCritBonus: isEnemyTurn ? next.pendingNextTurnCritBonus + 0.2 : next.pendingNextTurnCritBonus,
  };
  return pushLog(
    next,
    'player',
    `岛原艾琳娜 ★3「シャクネツのパレード」全队 +10 护盾，${isEnemyTurn ? '下回合' : '本回合'}暴击率 +20%！`,
    '#9bce92',
  );
}

function triggerBurningGirlStack(state: BattleState): BattleState {
  if (!state.activeUnitIds.includes('burning_girl') || state.burningGirlAtkStacks >= 20) return state;
  return grantPermAtkToParty({ ...state, burningGirlAtkStacks: state.burningGirlAtkStacks + 1 }, 4);
}

function computeIdolAttackDamage(
  state: BattleState,
  idol: BattleIdolState,
  enemy: BattleEnemyState,
  powerMult: number,
  options: {
    ignoreArmor?: boolean;
    armorPierceRatio?: number;
    forceCrit?: boolean;
    extraCritChance?: number;
    extraCritDmgMult?: number;
    isFollowUp?: boolean;
    isMultiHit?: boolean;
    skillApCost?: 1 | 2;
    targetHadArmor: boolean;
    isUnitUltimate?: boolean;
  },
): { dmg: number; isCrit: boolean; armorBroken: number; hpLoss: number } {
  const benchIds = getBenchIds(state);
  const totalBuffPct = idol.atkBuffPct + idol.tempAtkBuffPct;
  let atkMult = 1 + totalBuffPct / 100;
  if (benchIds.includes('mirai')) atkMult += 0.15;
  if (benchIds.includes('yuriko') && state.turn === 1) atkMult += 0.25;
  if (
    benchIds.includes('tsumugi') &&
    state.enemies.some((e) => e.hp > 0 && (e.currentIntent.type === 'charge' || e.currentIntent.type === 'charged_ult'))
  ) {
    atkMult += 0.25;
  }
  if (state.campCounts.princess >= 2) atkMult += 0.15;
  if (benchIds.includes('konomi')) atkMult += 0.1;
  if (benchIds.includes('tomoka') && (enemy.vulnerableTurns > 0 || enemy.weakTurns > 0)) atkMult += 0.15;
  if (state.relicIds.includes('takagi_megaphone') && state.turn === 1) atkMult += 0.25;
  if (state.activeUnitIds.includes('mighty_sailors') && options.targetHadArmor) atkMult += 0.3;

  if (!options.isFollowUp) {
    if (options.skillApCost === 1 && state.activeUnitIds.includes('cut_cut_cut') && (idol.id === 'momoko' || idol.id === 'mizuki')) {
      atkMult += 0.25;
    }
    if (options.skillApCost === 2) {
      if (state.activeUnitIds.includes('last_actress')) atkMult += 0.4;
      else if (state.partialUnitIds.includes('last_actress')) atkMult += 0.2;
    }
    if (state.activeUnitIds.includes('otome_storm') && state.skillsUsedThisTurn === 0) {
      atkMult *= 1.75;
    } else if (state.partialUnitIds.includes('otome_storm') && state.skillsUsedThisTurn === 0) {
      atkMult *= 1.18;
    }
  }

  let effectivePower = powerMult;
  if (!options.isFollowUp && !options.isUnitUltimate && idol.swappedSkillBoostReady) {
    effectivePower *= 1.5;
  }
  if (!options.isFollowUp && !options.isUnitUltimate && idol.elenaSwapBoostReady) {
    effectivePower *= 1.25;
  }
  if (
    (options.isFollowUp || options.isMultiHit) &&
    (state.activeUnitIds.includes('burning_girl') || state.partialUnitIds.includes('burning_girl'))
  ) {
    effectivePower *= 1.2;
  }
  if (options.isFollowUp && state.relicIds.includes('umi_ballet_shoes')) {
    effectivePower *= 1.3;
  }
  if (options.isFollowUp && state.nextFollowUpBonusPct > 0) {
    effectivePower *= 1 + state.nextFollowUpBonusPct / 100;
  }
  if (options.isFollowUp && idol.understandBoostReady) {
    effectivePower *= 1.35;
  }

  const momokoBenchFirst2Ap =
    !options.isFollowUp &&
    options.skillApCost === 2 &&
    !state.turnFlags.first2Ap &&
    benchIds.includes('momoko');

  let critChance =
    0.1 +
    (options.extraCritChance ?? 0) +
    state.turnCritBonus +
    (!options.isUnitUltimate ? (idol.nextSkillCritBonus ?? 0) : 0);
  if (state.campCounts.fairy >= 2) critChance += 0.2;
  if (benchIds.includes('tsubasa')) critChance += 0.15;
  if (state.relicIds.includes('yuriko_glasses') && state.turn === 1) critChance += 0.35;
  if (momokoBenchFirst2Ap) critChance += 0.4;

  const isCrit =
    options.forceCrit ||
    (!options.isUnitUltimate && idol.nextCritGuaranteed) ||
    (!options.isFollowUp && state.partyNextCrit) ||
    Math.random() < critChance;
  const critMult = isCrit
    ? 1.5 +
      (state.activeUnitIds.includes('aile') ? 0.3 : 0) +
      (benchIds.includes('tsubasa') ? 0.2 : 0) +
      (momokoBenchFirst2Ap ? 0.3 : 0) +
      (options.extraCritDmgMult ?? 0)
    : 1.0;
  const vulnMult = enemy.vulnerableTurns > 0 ? (state.campCounts.fairy >= 2 ? 1.45 : 1.35) : 1.0;
  const weakMult = idol.weakTurns > 0 ? 0.72 : 1.0;

  const raw = Math.max(1, Math.round(idol.atk * effectivePower * atkMult * weakMult * critMult * vulnMult));
  if (options.ignoreArmor) {
    return { dmg: raw, isCrit, armorBroken: 0, hpLoss: Math.min(enemy.hp, raw) };
  }
  const effectiveArmor = options.armorPierceRatio
    ? Math.floor(enemy.armor * (1 - options.armorPierceRatio))
    : enemy.armor;
  const armorAbsorb = Math.min(effectiveArmor, raw);
  const hpLoss = Math.min(enemy.hp, raw - armorAbsorb);
  return { dmg: raw, isCrit, armorBroken: armorAbsorb, hpLoss };
}

export function getBossPhaseDmgMult(enemy: BattleEnemyState): number {
  if (enemy.tier !== 'boss' || enemy.phase < 2) return 1.0;
  if (enemy.configId === 'boss_million_phantom') {
    return enemy.phase >= 3 ? 1.15 * 1.12 : 1.15;
  }
  return 1.22;
}

function checkBossPhaseTransitions(state: BattleState, isEnemyTurn = false): BattleState {
  if (state.status !== 'ongoing') return state;
  let next = state;
  for (let i = 0; i < next.enemies.length; i += 1) {
    const e = next.enemies[i];
    if (e.hp <= 0 || e.tier !== 'boss') continue;

    if (e.configId === 'boss_million_phantom') {
      if (e.phase === 1 && e.hp <= e.maxHp * 0.7) {
        const updated: BattleEnemyState = {
          ...e,
          phase: 2,
          armor: e.armor + 220,
          atk: Math.round(e.atk * 1.15),
        };
        next = {
          ...next,
          enemies: next.enemies.map((item, idx) => (idx === i ? updated : item)),
          resonanceTrack:
            next.resonanceTrack.length < 3 ? [...next.resonanceTrack, 'jam'] : next.resonanceTrack,
        };
        next = pushEvent(next, {
          kind: 'bubble',
          sourceEnemyUid: e.uid,
          text: '第二形态解放：三色星幕展开！',
          color: '#c084fc',
        });
        next = pushLog(
          next,
          'enemy',
          `⚠ ${e.name} 步入第 2 阶段！获得 +220 护盾、攻击提高 15%、注入 1 枚杂音格并立即发动全体反击！`,
          '#c084fc',
        );
        const p2Power = Math.round(
          updated.atk *
            0.24 *
            (updated.weakTurns > 0 ? 0.72 : 1.0) *
            (next.relicIds.includes('twins_prank_spring') ? 1.18 : 1.0),
        );
        next = pushEvent(next, {
          kind: 'status',
          vfx: 'enemy_aoe',
          sourceEnemyUid: updated.uid,
          text: '三色星幕震荡 ×2',
          color: '#c084fc',
          delayGroup: 2,
        });
        next = hitActiveParty(next, p2Power, 2, updated.uid, '三色星幕震荡', 0.2, isEnemyTurn);
        if (next.status !== 'ongoing') return next;
      } else if (e.phase <= 2 && e.hp <= e.maxHp * 0.35) {
        const updated: BattleEnemyState = {
          ...e,
          phase: 3,
          armor: e.armor + 280,
          atk: Math.round(e.atk * 1.12),
          vulnerableTurns: 0,
          weakTurns: 0,
        };
        next = {
          ...next,
          enemies: next.enemies.map((item, idx) => (idx === i ? updated : item)),
        };
        next = pushEvent(next, {
          kind: 'bubble',
          sourceEnemyUid: e.uid,
          text: '终焉形态觉醒：全力迎击！',
          color: '#ff4d94',
        });
        next = pushLog(
          next,
          'enemy',
          `⚠ ${e.name} 狂暴进入第 3 阶段！清除减益、+280 护盾、攻击再提高 12%、必杀技升级为全体毁灭打击，并立即发动全体反噬！`,
          '#ff4d94',
        );
        const p3Power = Math.round(
          updated.atk * 0.33 * (next.relicIds.includes('twins_prank_spring') ? 1.18 : 1.0),
        );
        next = pushEvent(next, {
          kind: 'status',
          vfx: 'enemy_aoe',
          sourceEnemyUid: updated.uid,
          text: '终焉剧目反噬 ×2',
          color: '#ff4d94',
          delayGroup: 2,
        });
        next = hitActiveParty(next, p3Power, 2, updated.uid, '终焉剧目反噬', 0.2, isEnemyTurn);
        if (next.status !== 'ongoing') return next;
      }
    } else if (!e.halfHpTriggered && e.hp <= e.maxHp * 0.5) {
      const shieldBonus = e.configId === 'boss_chupacabra' ? 70 : e.configId === 'boss_destraon' ? 120 : 180;
      const clearDebuffs = e.configId === 'boss_demon_queen';
      const updated: BattleEnemyState = {
        ...e,
        phase: 2,
        halfHpTriggered: true,
        armor: e.armor + shieldBonus,
        atk: Math.round(e.atk * 1.22),
        vulnerableTurns: clearDebuffs ? 0 : e.vulnerableTurns,
        weakTurns: clearDebuffs ? 0 : e.weakTurns,
      };
      next = {
        ...next,
        enemies: next.enemies.map((item, idx) => (idx === i ? updated : item)),
      };
      const phaseBubble =
        e.configId === 'boss_chupacabra'
          ? '卓柏卡布拉ァッ！！（别小看本王的真正实力！）'
          : e.configId === 'boss_demon_queen'
            ? 'うふふ♪ 接下来可不能再大意了哦？'
            : '吼嗷——！！别小看巨兽的真正实力！';
      next = pushEvent(next, {
        kind: 'bubble',
        sourceEnemyUid: e.uid,
        text: phaseBubble,
        color: '#fb923c',
      });
      next = pushLog(
        next,
        'enemy',
        `⚠ ${e.name} 生命跌破半血进入强压态！获得 +${shieldBonus} 护盾且攻击力提升 22%！`,
        '#fb923c',
      );
    }
  }
  return next;
}

function clearSkillCritFlags(state: BattleState, idolId: IdolId): BattleState {
  const clear = (idol: BattleIdolState) =>
    idol.id === idolId ? { ...idol, nextCritGuaranteed: false, nextSkillCritBonus: 0 } : idol;
  return {
    ...state,
    partyNextCrit: false,
    active: state.active.map(clear),
    bench: state.bench.map(clear),
  };
}

function applyDamageToEnemy(
  state: BattleState,
  enemyIdx: number,
  idol: BattleIdolState,
  powerMult: number,
  options: {
    ignoreArmor?: boolean;
    armorPierceRatio?: number;
    forceCrit?: boolean;
    extraCritChance?: number;
    extraCritDmgMult?: number;
    breakArmorFlat?: number;
    vfx?: VfxKind;
    delayGroup?: number;
    skillName?: string;
    isFollowUp?: boolean;
    isMultiHit?: boolean;
    skillApCost?: 1 | 2;
    isEnemyTurn?: boolean;
    isUnitUltimate?: boolean;
  } = {},
): BattleState {
  if (enemyIdx < 0 || enemyIdx >= state.enemies.length) return state;
  const target = state.enemies[enemyIdx];
  if (target.hp <= 0) return state;

  let workingEnemy = { ...target };
  const initialArmor = workingEnemy.armor;
  if (options.breakArmorFlat && options.breakArmorFlat > 0) {
    workingEnemy.armor = Math.max(0, workingEnemy.armor - options.breakArmorFlat);
  }

  const res = computeIdolAttackDamage(state, idol, workingEnemy, powerMult, {
    ...options,
    targetHadArmor: initialArmor > 0,
  });
  workingEnemy.armor = Math.max(0, workingEnemy.armor - res.armorBroken);
  workingEnemy.hp = Math.max(0, workingEnemy.hp - res.hpLoss);
  const brokeArmorNow = initialArmor > 0 && workingEnemy.armor === 0;

  const enemies = state.enemies.map((e, i) => (i === enemyIdx ? workingEnemy : e));
  const active = options.isFollowUp
    ? state.active.map((a) =>
        a.id === idol.id
          ? { ...a, nextCritGuaranteed: false, nextSkillCritBonus: 0, understandBoostReady: false }
          : a,
      )
    : state.active;

  let next = pushEvent(
    {
      ...state,
      enemies,
      active,
      armorBreaksThisBattle: brokeArmorNow ? state.armorBreaksThisBattle + 1 : state.armorBreaksThisBattle,
      ...(options.isFollowUp ? { nextFollowUpBonusPct: 0 } : {}),
    },
    {
      kind: 'damage',
      vfx: options.vfx ?? 'slash',
      actorId: idol.id,
      targetEnemyUid: workingEnemy.uid,
      text: `${res.isCrit ? '暴击 ' : ''}-${res.dmg}`,
      color: res.isCrit ? '#ffe15a' : '#ff6b9e',
      delayGroup: options.delayGroup ?? 0,
    },
  );

  const shieldNote = res.armorBroken > 0 ? `（破盾 ${res.armorBroken}）` : '';
  const koNote = workingEnemy.hp <= 0 ? ' 【击倒】' : '';
  const prefix = options.skillName ? `发动「${options.skillName}」` : '攻击';
  next = pushLog(
    next,
    'player',
    `${IDOL_MAP[idol.id].name} ${prefix} → ${workingEnemy.name} ${res.isCrit ? '暴击 ' : ''}-${res.dmg} HP${shieldNote}${koNote}`,
    res.isCrit ? '#ffe15a' : '#ff9bc0',
  );

  if (brokeArmorNow && next.activeUnitIds.includes('mighty_sailors')) {
    next = addEncore(next, 15);
  }
  if (options.isFollowUp && next.relicIds.includes('umi_ballet_shoes')) {
    next = addEncore(next, 10);
  }

  if (workingEnemy.hp <= 0) {
    next = refreshSelectedEnemy(next);
  }
  next = checkLuckyNumber(next, res.dmg, workingEnemy.uid, idol.id);
  next = checkBattleVictory(next);
  return checkBossPhaseTransitions(next, Boolean(options.isEnemyTurn));
}

function runCoopFollowUp(
  state: BattleState,
  enemyIdx: number,
  partner: BattleIdolState,
  powerMult: number,
  options: {
    ignoreArmor?: boolean;
    vfx?: VfxKind;
    delayGroup?: number;
    skillName?: string;
    forceCrit?: boolean;
    isEnemyTurn?: boolean;
  } = {},
): BattleState {
  if (state.status !== 'ongoing' || partner.ko) return state;
  if (enemyIdx < 0 || enemyIdx >= state.enemies.length || state.enemies[enemyIdx].hp <= 0) return state;
  let next = applyDamageToEnemy(state, enemyIdx, partner, powerMult, {
    ignoreArmor: options.ignoreArmor ?? state.activeUnitIds.includes('aile'),
    forceCrit: options.forceCrit,
    vfx: options.vfx ?? 'slash',
    delayGroup: options.delayGroup ?? 1,
    skillName: options.skillName ?? '协同追击',
    isFollowUp: true,
    isEnemyTurn: options.isEnemyTurn,
  });
  if (next.status === 'defeat') return next;
  if (getBenchIds(next).includes('umi')) {
    next = applyTempAtkBuff(next, 'all', 10, 2);
    next = addEncore(next, 6);
  }
  next = triggerBurningGirlStack(next);
  if (next.campCounts.princess >= 4 && next.status === 'ongoing') {
    const tIdx = getTargetEnemyIndex(next, next.enemies[enemyIdx]?.uid);
    if (tIdx !== -1) {
      next = applyDamageToEnemy(next, tIdx, partner, 0.6, {
        ignoreArmor: next.activeUnitIds.includes('aile'),
        forceCrit: true,
        vfx: 'beam',
        delayGroup: 1,
        skillName: '赤红连携',
        isFollowUp: true,
        isEnemyTurn: options.isEnemyTurn,
      });
    }
  }
  return next;
}

function gainCombatFunds(state: BattleState, amount: number, sourceLabel: string): BattleState {
  if (amount <= 0) return state;
  let next: BattleState = { ...state, fundsSnapshot: state.fundsSnapshot + amount };
  if (next.activeUnitIds.includes('decided')) {
    next = grantPermAtkToParty(next, 3);
  }
  if (next.relicIds.includes('takagi_credit_card') && next.status === 'ongoing') {
    const livingIndices = next.enemies
      .map((e, i) => (e.hp > 0 ? i : -1))
      .filter((i) => i !== -1);
    if (livingIndices.length > 0) {
      const pickIdx = livingIndices[Math.floor(Math.random() * livingIndices.length)];
      const target = next.enemies[pickIdx];
      const dmg = Math.max(1, Math.round(amount * 1.5));
      const updatedEnemy = { ...target, hp: Math.max(0, target.hp - dmg) };
      next = {
        ...next,
        enemies: next.enemies.map((e, i) => (i === pickIdx ? updatedEnemy : e)),
      };
      next = pushEvent(next, {
        kind: 'damage',
        vfx: 'beam',
        targetEnemyUid: target.uid,
        text: `信用卡弹幕 -${dmg}`,
        color: '#fbbf24',
        delayGroup: 1,
      });
      next = pushLog(
        next,
        'system',
        `【高木社长的信用卡】${sourceLabel} (+${amount}G) 触发金币穿透弹幕 → ${target.name} -${dmg} HP！`,
        '#fbbf24',
      );
      if (updatedEnemy.hp <= 0) next = refreshSelectedEnemy(next);
      next = checkLuckyNumber(next, dmg, target.uid);
      next = checkBattleVictory(next);
      next = checkBossPhaseTransitions(next);
    }
  }
  return next;
}

function triggerSkyFanBlast(state: BattleState, ratio = 0.5): BattleState {
  if (!state.relicIds.includes('tomoka_sky_fan') || state.status !== 'ongoing') return state;
  const totalShield = state.active.reduce((sum, a) => (a.ko ? sum : sum + a.shield), 0);
  if (totalShield <= 0) return state;
  const dmg = Math.max(1, Math.round(totalShield * ratio));
  let next = state;
  const aliveBefore = new Set(next.enemies.filter((e) => e.hp > 0).map((e) => e.uid));
  const enemies = next.enemies.map((e) =>
    e.hp <= 0 ? e : { ...e, hp: Math.max(0, e.hp - dmg) },
  );
  next = { ...next, enemies };
  for (const e of next.enemies) {
    if (aliveBefore.has(e.uid)) {
      next = pushEvent(next, {
        kind: 'damage',
        vfx: 'aoe',
        targetEnemyUid: e.uid,
        text: `羽扇圣光 -${dmg}`,
        color: '#7dd3fc',
        delayGroup: 2,
      });
    }
  }
  next = pushLog(
    next,
    'system',
    `【朋花的天空羽扇】将全队 ${totalShield} 点护盾化为 ${Math.round(ratio * 100)}% 星光轰炸 → 全体敌人 -${dmg} 穿透伤害！`,
    '#7dd3fc',
  );
  next = checkLuckyNumber(next, dmg);
  next = checkBattleVictory(refreshSelectedEnemy(next));
  return checkBossPhaseTransitions(next);
}

function getLowestHpIdol(state: BattleState): BattleIdolState | undefined {
  return state.active.filter((a) => !a.ko).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
}

function applyIdolHeal(
  idol: BattleIdolState,
  baseAmt: number,
  healMult: number,
  matsuriStar3Active: boolean,
  hasHelloAngel: boolean,
  extraShield = 0,
): { idol: BattleIdolState; gain: number } {
  const gain = Math.max(1, Math.round(baseAmt * healMult));
  const newHp = Math.min(idol.maxHp, idol.hp + gain);
  const overheal = matsuriStar3Active ? Math.max(0, idol.hp + gain - idol.maxHp) : 0;
  const angelShield = hasHelloAngel ? Math.round(gain * 0.5) : 0;
  return {
    idol: { ...idol, hp: newHp, shield: idol.shield + extraShield + overheal + angelShield },
    gain,
  };
}

function healSingleIdol(
  state: BattleState,
  targetId: IdolId | 'lowest',
  pct: number,
  actorId?: IdolId,
  extraShield = 0,
  delayGroup = 1,
): BattleState {
  const resolvedId = targetId === 'lowest' ? getLowestHpIdol(state)?.id : targetId;
  if (!resolvedId) return state;

  const healMult = getHealMult(state);
  const matsuriStar3Active = state.active.some((a) => !a.ko && a.id === 'matsuri' && a.stars >= 3);
  const hasHelloAngel = state.activeUnitIds.includes('hello_your_angel');
  const shieldAdd = extraShield > 0 ? scaleShield(state, extraShield) : 0;
  let gainedHp = 0;

  let next: BattleState = {
    ...state,
    active: state.active.map((a) => {
      if (a.ko || a.id !== resolvedId) return a;
      const res = applyIdolHeal(a, a.maxHp * pct, healMult, matsuriStar3Active, hasHelloAngel, shieldAdd);
      gainedHp = res.gain;
      return res.idol;
    }),
  };
  if (shieldAdd > 0 && next.activeUnitIds.includes('decided')) {
    next = grantPermAtkToParty(next, 3);
  }
  if (gainedHp > 0) {
    const shieldTxt = shieldAdd > 0 ? ` & +${shieldAdd}盾` : '';
    next = pushEvent(next, {
      kind: 'heal',
      vfx: 'heal',
      actorId,
      targetIdolId: resolvedId,
      delayGroup,
      text: `+${gainedHp}${shieldTxt}`,
      color: '#4dffb8',
    });
    next = checkLuckyNumber(next, gainedHp, undefined, resolvedId);
  }
  return next;
}

function healParty(
  state: BattleState,
  pctOrFlat: number,
  isPct: boolean,
  actorId?: IdolId,
  delayGroup = 1,
): BattleState {
  const mult = getHealMult(state);
  const matsuriStar3Active = state.active.some((a) => !a.ko && a.id === 'matsuri' && a.stars >= 3);
  const hasHelloAngel = state.activeUnitIds.includes('hello_your_angel');
  const healEvents: { idolId: IdolId; gain: number }[] = [];

  let next: BattleState = {
    ...state,
    active: state.active.map((idol) => {
      if (idol.ko) return idol;
      const res = applyIdolHeal(
        idol,
        isPct ? idol.maxHp * pctOrFlat : pctOrFlat,
        mult,
        matsuriStar3Active,
        hasHelloAngel,
      );
      if (res.gain > 0) healEvents.push({ idolId: idol.id, gain: res.gain });
      return res.idol;
    }),
  };
  const amtText = isPct ? `+${Math.round(pctOrFlat * 100)}% 生命` : `+${Math.round(pctOrFlat * mult)} 生命`;
  next = pushEvent(next, {
    kind: 'heal',
    vfx: 'heal',
    actorId,
    text: amtText,
    color: '#4dffb8',
    delayGroup,
  });
  next = pushLog(
    next,
    'player',
    `${actorId ? IDOL_MAP[actorId].name : '全队'} 治疗回复：全体出战偶像 ${amtText}${matsuriStar3Active ? '（★3溢出转盾）' : ''}`,
    '#4dffb8',
  );
  for (const h of healEvents) {
    next = checkLuckyNumber(next, h.gain, undefined, h.idolId);
  }
  return next;
}

function addPartyShield(
  state: BattleState,
  amount: number,
  actorId?: IdolId,
  delayGroup = 1,
  skyFanRatio = 0,
): BattleState {
  const gain = scaleShield(state, amount);

  let next: BattleState = {
    ...state,
    active: state.active.map((idol) => (idol.ko ? idol : { ...idol, shield: idol.shield + gain })),
  };
  if (state.activeUnitIds.includes('decided')) {
    next = grantPermAtkToParty(next, 3);
  }
  next = pushEvent(
    next,
    { kind: 'shield', vfx: 'shield', actorId, text: `+${gain} 护盾`, color: '#6be0ff', delayGroup },
  );
  next = pushLog(
    next,
    'player',
    `${actorId ? IDOL_MAP[actorId].name : '全队'} 展开防护：全体获得 +${gain} 护盾`,
    '#6be0ff',
  );
  if (skyFanRatio > 0) {
    next = triggerSkyFanBlast(next, skyFanRatio);
  }
  return next;
}

function addEncore(state: BattleState, baseAmount: number): BattleState {
  let mult = 1;
  if (state.campCounts.angel >= 2) mult += 0.25;
  if (state.relicIds.includes('golden_penlight')) mult += 0.3;
  if (state.activeUnitIds.includes('tintme')) mult += 0.25;
  const gain = Math.round(baseAmount * mult);
  return {
    ...state,
    encoreGauge: Math.min(100, state.encoreGauge + gain),
  };
}

function refreshSelectedEnemy(state: BattleState): BattleState {
  const cur = state.enemies.find((e) => e.uid === state.selectedEnemyUid && e.hp > 0);
  if (cur) return state;
  const firstAlive = state.enemies.find((e) => e.hp > 0);
  return { ...state, selectedEnemyUid: firstAlive?.uid ?? null };
}

function checkLuckyNumber(
  state: BattleState,
  value: number,
  targetEnemyUid?: string,
  targetIdolId?: IdolId,
): BattleState {
  if (value <= 0) return state;
  let next = state;
  if (!next.lucky765Used && (value === 765 || (value > 765 && value % 1000 === 765))) {
    next = { ...next, lucky765Used: true };
    next = gainCombatFunds(next, 39, '765 幸运数字');
    next = pushEvent(next, {
      kind: 'status',
      vfx: 'buff',
      targetEnemyUid,
      targetIdolId,
      subtitle: 'lucky',
      text: '✦ 765 LUCKY! +39G',
      color: '#ffe15a',
      delayGroup: 1,
    });
    next = pushLog(next, 'system', `✦ 765 LUCKY! 命中幸运数字 ${value}，额外获得 +39G！`, '#ffe15a');
  }
  if (!next.lucky39Used && (value === 39 || value === 390)) {
    next = { ...next, lucky39Used: true };
    next = addEncore(next, 13);
    next = pushEvent(next, {
      kind: 'status',
      vfx: 'buff',
      targetEnemyUid,
      targetIdolId,
      subtitle: 'lucky',
      text: '✦ 39! +13% Encore',
      color: '#ffe15a',
      delayGroup: 1,
    });
    next = pushLog(next, 'system', `✦ 39! 命中感谢数字 ${value}，额外充能 +13% Encore！`, '#ffe15a');
  }
  return next;
}

function checkBattleVictory(state: BattleState): BattleState {
  if (state.status !== 'ongoing') return state;
  if (state.enemies.every((e) => e.hp <= 0)) {
    return { ...state, status: 'victory' };
  }
  return state;
}

export function resolveResonanceIfFull(state: BattleState): BattleState {
  if (state.resonanceTrack.length < 3) return state;

  const track = state.resonanceTrack.slice(0, 3);
  let next: BattleState = { ...state, resonanceTrack: state.resonanceTrack.slice(3) };

  if (track.includes('jam')) {
    next = pushEvent(next, {
      kind: 'status',
      resonanceType: 'jam',
      delayGroup: 2,
      text: '杂音干扰了旋律共鸣！',
      color: '#ff5c7c',
    });
    return pushLog(next, 'system', '共鸣轨被杂音干扰，未能触发旋律共鸣！', '#ff5c7c');
  }

  const unique = new Set(track);
  if (unique.size === 2) {
    next = pushEvent(next, {
      kind: 'status',
      delayGroup: 2,
      text: '音符未成和声，共鸣轨清空',
      color: '#94a3b8',
    });
    return pushLog(next, 'system', '共鸣轨音符未形成同色或三维协奏，轨道已清空。', '#94a3b8');
  }

  next = { ...next, resonancesThisBattle: next.resonancesThisBattle + 1 };
  const fairyMult = state.campCounts.fairy >= 4 ? 1.4 : 1.0;

  if (next.relicIds.includes('unfinished_score')) {
    next = grantPermAtkToParty(next, 8);
  }

  if (unique.size === 1 && track[0] === 'vocal') {
    const dmg = Math.round((48 + next.act * 18) * fairyMult);
    const enemies = next.enemies.map((e) => (e.hp <= 0 ? e : { ...e, hp: Math.max(0, e.hp - dmg) }));
    next = applyEnemyDebuff({ ...next, enemies }, 'all', { vuln: 2, weak: 1 });
    next = pushEvent(next, {
      kind: 'resonance',
      vfx: 'resonance',
      resonanceType: 'vo3',
      delayGroup: 2,
      text: `Vo×3 穿透和声 -${dmg} & 破甲虚弱!`,
      color: '#ff5c93',
    });
    next = pushLog(next, 'system', `【Vo×3 穿透和声】全体敌人受到 ${dmg} 穿透伤害并陷入 2 回合破甲与 1 回合虚弱！`, '#ff5c93');
    next = checkLuckyNumber(next, dmg);
    next = checkBattleVictory(refreshSelectedEnemy(next));
    next = checkBossPhaseTransitions(next);
  } else if (unique.size === 1 && track[0] === 'dance') {
    const allEvade = next.relicIds.includes('umi_ballet_shoes');
    const frontIdx = next.active.findIndex((a) => !a.ko);
    const active = next.active.map((idol, idx) =>
      !idol.ko && (allEvade || idx === frontIdx) ? addEvadeToIdol(idol) : idol,
    );
    const daApGain = next.daRefundUsed ? 1 : 2;
    next = { ...next, active, ap: next.ap + daApGain, daRefundUsed: true };
    if (next.forecastId === 'forecast_dance_breeze') {
      next = healParty(next, 0.1, true, undefined, 2);
    }
    next = pushEvent(next, {
      kind: 'resonance',
      vfx: 'buff',
      resonanceType: 'da3',
      delayGroup: 2,
      text: allEvade ? `Da×3 疾风连舞 +${daApGain} AP & 全队灵巧!` : `Da×3 疾风连舞 +${daApGain} AP & 前卫灵巧!`,
      subtitle: `回复 +${daApGain} AP & 赋予${allEvade ? '全体出战偶像' : '前卫'}灵巧闪避！`,
      color: '#4cb5ff',
    });
    next = pushLog(
      next,
      'system',
      `【Da×3 疾风连舞】回复 +${daApGain} AP 并赋予${allEvade ? '全体出战偶像' : '前卫'} 1 次「灵巧」闪避！`,
      '#4cb5ff',
    );
  } else if (unique.size === 1 && track[0] === 'visual') {
    const shieldAmt = Math.round((24 + next.act * 6) * fairyMult);
    next = addPartyShield(next, shieldAmt, undefined, 2, 0.75);
    if (next.status === 'defeat') return next;
    next = addEncore(next, 35);
    next = pushEvent(next, {
      kind: 'resonance',
      vfx: 'shield',
      resonanceType: 'vi3',
      delayGroup: 2,
      text: `Vi×3 星光耀斑 +${shieldAmt}盾 & +35% Encore!`,
      color: '#ffd84d',
    });
    next = pushLog(next, 'system', `【Vi×3 星光耀斑】全队获得 +${shieldAmt} 护盾并充能 +35% Encore！`, '#ffd84d');

    if (next.status === 'ongoing' && next.activeUnitIds.includes('tintme')) {
      const totalShield = next.active.reduce((sum, a) => (a.ko ? sum : sum + a.shield), 0);
      const livingIndices = next.enemies.map((e, i) => (e.hp > 0 ? i : -1)).filter((i) => i !== -1);
      if (totalShield > 0 && livingIndices.length > 0) {
        const pickIdx = livingIndices[Math.floor(Math.random() * livingIndices.length)];
        const target = next.enemies[pickIdx];
        const dmg = Math.max(1, Math.round(totalShield * 0.6));
        next = {
          ...next,
          enemies: next.enemies.map((e, i) =>
            i === pickIdx ? { ...e, hp: Math.max(0, e.hp - dmg) } : e,
          ),
        };
        next = pushEvent(next, {
          kind: 'damage',
          vfx: 'beam',
          targetEnemyUid: target.uid,
          delayGroup: 2,
          text: `TIntMe! -${dmg}`,
          color: '#efb864',
        });
        next = pushLog(next, 'system', `【TIntMe!】Vi×3 触发全队总护盾 60% 穿透反击 → ${target.name} -${dmg} HP！`, '#efb864');
        next = checkLuckyNumber(next, dmg, target.uid);
        next = checkBattleVictory(refreshSelectedEnemy(next));
        next = checkBossPhaseTransitions(next);
      }
    }
    if (next.status === 'ongoing' && getBenchIds(next).includes('iku')) {
      next = healParty(next, 0.1, true, undefined, 2);
      next = grantPermAtkToParty(next, 8);
      next = pushLog(next, 'player', '中谷育后援「育的冒险笔记」触发：全队回复 10% 生命并本场攻击 +8%！', '#f7e78e');
    }
    if (next.status === 'ongoing' && getBenchIds(next).includes('miya')) {
      next = addEncore(next, 12);
    }
  } else {
    const dmg = Math.round((54 + next.act * 22) * fairyMult);
    const prevCharging = new Set(
      next.enemies
        .filter((e) => e.hp > 0 && (e.currentIntent.type === 'charge' || e.currentIntent.type === 'charged_ult'))
        .map((e) => e.uid),
    );
    const afterInt = interruptChargingEnemies(next, '姿态崩解·失衡');
    const stunnedCharging = afterInt.enemies.some(
      (e) => prevCharging.has(e.uid) && e.currentIntent.type === 'stunned',
    );
    const enemies = afterInt.enemies.map((e) =>
      e.hp <= 0
        ? e
        : {
            ...e,
            hp: Math.max(0, e.hp - dmg),
            vulnerableTurns:
              e.vulnerableTurns + (prevCharging.has(e.uid) && e.currentIntent.type === 'stunned' ? 2 : 0),
          },
    );
    next = applyEnemyDebuff({ ...afterInt, enemies }, 'all', { minWeak: 2 });
    next = addPartyShield(next, Math.round(20 * fairyMult), undefined, 1);
    if (next.relicIds.includes('golden_penlight')) {
      next = { ...next, ap: next.ap + 1 };
    }
    if (next.relicIds.includes('tristar_baton')) {
      if (!next.turnFlags.tristarBatonAp) {
        next = { ...next, ap: next.ap + 1, turnFlags: { ...next.turnFlags, tristarBatonAp: true } };
      }
      if (next.tristarBatonAtkStacks < 6) {
        next = { ...next, tristarBatonAtkStacks: next.tristarBatonAtkStacks + 1 };
        next = grantPermAtkToParty(next, 10);
      }
      next = pushLog(next, 'system', '【三色星愿接力棒】三维协奏触发：全队攻击 +10%！', '#4fb3a3');
    }
    if (next.active.some((a) => !a.ko && a.id === 'kotoha' && a.stars >= 3)) {
      next = healParty(next, 0.1, true, 'kotoha', 2);
      next = addEncore(next, 12);
      next = pushLog(next, 'player', '田中琴叶 ★3「シルエット」全队回复 10% 生命并 +12% Encore！', '#92cfbb');
    }
    next = triggerElenaStar3(next, false);
    if (getBenchIds(next).includes('miya')) {
      next = addEncore(next, 12);
    }

    const msg = stunnedCharging
      ? `三维协奏！击破蓄力大招 -${dmg}`
      : prevCharging.size > 0
        ? `三维协奏！削减蓄力抗性 -${dmg}`
        : `三维协奏！全体合击 -${dmg}`;
    next = pushEvent(next, {
      kind: stunnedCharging ? 'interrupt' : 'resonance',
      vfx: 'resonance',
      resonanceType: 'trinity',
      delayGroup: 2,
      text: msg,
      color: '#ffe15a',
    });
    next = pushLog(
      next,
      'system',
      `【${msg}】敌方全体陷入 2 回合虚弱${stunnedCharging ? '，大招蓄力已被彻底打断并失衡破甲！' : '！'}`,
      '#ffe15a',
    );
    next = checkLuckyNumber(next, dmg);
    next = checkBattleVictory(refreshSelectedEnemy(next));
    next = checkBossPhaseTransitions(next);
  }

  if (next.status === 'ongoing' && next.activeUnitIds.includes('tristar_vision')) {
    const mult = unique.size === 3 ? 2 : 1;
    next = addPartyShield(next, 6 * mult, undefined, 2);
    next = addEncore(next, 6 * mult);
  }
  if (next.status === 'ongoing' && next.activeUnitIds.includes('cleasky')) {
    next = healParty(next, 0.06, true, undefined, 2);
    next = addEncore(next, 10);
  }
  if (next.status === 'ongoing' && !next.turnFlags.megumiBenchResonance && getBenchIds(next).includes('megumi')) {
    next = { ...next, turnFlags: { ...next.turnFlags, megumiBenchResonance: true } };
    next = addEncore(next, 12);
    const livingIndices = next.enemies.map((e, i) => (e.hp > 0 ? i : -1)).filter((i) => i !== -1);
    if (livingIndices.length > 0) {
      const pickIdx = livingIndices[Math.floor(Math.random() * livingIndices.length)];
      next = applyEnemyDebuff(next, [pickIdx], { vuln: 1 });
      next = pushLog(next, 'player', `所惠美后援「放学后茶话会」：全队 +12% Encore 并使 ${next.enemies[pickIdx].name} 破甲 1 回合！`, '#9ca3af');
    }
  }

  if (next.status === 'ongoing' && next.relicIds.includes('theater_spotlight')) {
    next = healParty(next, 0.08, true, undefined, 2);
    next = addPartyShield(next, 12, undefined, 2);
  }

  if (next.status === 'ongoing' && getBenchIds(next).includes('julia')) {
    const tIdx = getTargetEnemyIndex(next);
    if (tIdx !== -1) {
      const target = next.enemies[tIdx];
      const bonus = 24;
      const enemies = next.enemies.map((e, i) =>
        i === tIdx ? { ...e, hp: Math.max(0, e.hp - bonus) } : e,
      );
      next = pushEvent(
        { ...next, enemies },
        {
          kind: 'damage',
          vfx: 'beam',
          targetEnemyUid: target.uid,
          text: `和弦追伤 -${bonus}`,
          color: '#d7385f',
          delayGroup: 2,
        },
      );
      next = pushLog(next, 'player', `茱莉亚后援「和弦共鸣」追击 → ${target.name} -${bonus} HP`, '#ff85a8');
      next = checkBattleVictory(refreshSelectedEnemy(next));
      next = checkBossPhaseTransitions(next);
    }
  }

  return checkBattleVictory(refreshSelectedEnemy(next));
}

function pushNoteAndResolve(state: BattleState, note: Specialty): BattleState {
  if (state.status !== 'ongoing') return state;
  const next = {
    ...state,
    resonanceTrack: [...state.resonanceTrack, note],
  };
  return resolveResonanceIfFull(next);
}

export function useIdolSkill(
  state: BattleState,
  idolId: IdolId,
  skillSlot: 1 | 2,
  preferredEnemyUid?: string | null,
): BattleState {
  if (state.status !== 'ongoing') return state;
  const actorIdx = state.active.findIndex((i) => i.id === idolId && !i.ko);
  if (actorIdx === -1) return state;

  const cfg = IDOL_MAP[idolId];
  const skill = skillSlot === 1 ? cfg.skill1 : cfg.skill2;
  if (state.ap < skill.apCost) return state;

  const preArmorBreaks = state.armorBreaksThisBattle;
  const preAliveSet = new Set(state.enemies.filter((e) => e.hp > 0).map((e) => e.uid));
  const preVulnMap = new Map(state.enemies.map((e) => [e.uid, e.vulnerableTurns]));

  let next: BattleState = {
    ...state,
    ap: state.ap - skill.apCost,
    selectedEnemyUid: preferredEnemyUid ?? state.selectedEnemyUid,
  };

  next = {
    ...next,
    active: next.active.map((a) =>
      a.id === 'shizuka' && !a.ko && idolId !== 'shizuka'
        ? { ...a, swordStacks: Math.min(6, a.swordStacks + 1) }
        : a,
    ),
  };

  const benchIds = getBenchIds(next);
  const mizukiBoost =
    skill.apCost === 1 && !next.firstCheapSkillUsed && benchIds.includes('mizuki')
      ? 1.35
      : 1.0;
  if (skill.apCost === 1 && !next.firstCheapSkillUsed) {
    next = { ...next, firstCheapSkillUsed: true };
  }

  const targetIdx = getTargetEnemyIndex(next, preferredEnemyUid);
  const curActor = next.active[actorIdx];
  const isStar3 = curActor.stars >= 3;
  let skillCritCleared = false;
  const finishMainHits = () => {
    if (skillCritCleared) return;
    skillCritCleared = true;
    next = clearSkillCritFlags(next, idolId);
  };

  if (idolId === 'mirai') {
    if (skillSlot === 1) {
      next = applyDamageToEnemy(next, targetIdx, curActor, 1.05 * mizukiBoost, {
        vfx: 'slash',
        skillName: skill.name,
        skillApCost: skillSlot,
      });
      if (next.status === 'defeat') return next;
      const sh = scaleShield(next, 14);
      next = {
        ...next,
        active: next.active.map((a) =>
          a.id === idolId && !a.ko ? { ...a, shield: a.shield + sh } : a,
        ),
      };
      // Visual left neighbor is curIdx + 1 (because canvas renders [...active].reverse()!)
      const curIdx = next.active.findIndex((a) => a.id === idolId && !a.ko);
      if (curIdx !== -1) {
        const ally = findLivingNeighbor(next.active, curIdx, 1);
        if (ally) {
          const boostPct = isStar3 ? 35 : 20;
          next = applyTempAtkBuff(next, [ally.id], boostPct, 2);
          next = pushEvent(next, {
            kind: 'status',
            vfx: 'buff',
            actorId: 'mirai',
            targetIdolId: ally.id,
            delayGroup: 1,
            text: `攻+${boostPct}%(2T)`,
            color: '#ffd84d',
          });
          next = pushLog(next, 'player', `春日未来(+${sh}盾)鼓舞左邻 ${IDOL_MAP[ally.id].name}：攻击力 +${boostPct}% (2回合)`, '#ffd84d');
        }
      }
    } else {
      for (let hit = 0; hit < 3; hit += 1) {
        const actorNow = next.active.find((a) => a.id === idolId && !a.ko);
        if (next.status !== 'ongoing' || !actorNow) break;
        next = applyDamageToEnemy(next, getTargetEnemyIndex(next, preferredEnemyUid), actorNow, 1.9 / 3, {
          vfx: 'slash',
          delayGroup: hit,
          skillName: skill.name,
          isMultiHit: true,
          skillApCost: skillSlot,
        });
      }
      if (next.status === 'defeat') return next;
      next = triggerBurningGirlStack(next);
      next = healParty(next, 0.15, true, 'mirai', 2);
      next = applyTempAtkBuff(next, 'all', 15, 2);
      if (isStar3) {
        next = addEncore(next, 15);
      }
      for (const ally of next.active) {
        if (!ally.ko) {
          next = pushEvent(next, {
            kind: 'status',
            vfx: 'buff',
            actorId: 'mirai',
            targetIdolId: ally.id,
            delayGroup: 2,
            text: '全队攻+15%(2T)',
            color: '#ffd84d',
          });
        }
      }
      next = pushLog(next, 'player', `春日未来「未来飛行」鼓舞全体出战偶像攻击力 +15% (2回合)${isStar3 ? '并★3充能 +15% Encore' : ''}`, '#ffd84d');
    }
  } else if (idolId === 'yuriko') {
    if (skillSlot === 1) {
      next = applyDamageToEnemy(next, targetIdx, curActor, 1.0 * mizukiBoost, {
        vfx: 'beam',
        skillName: skill.name,
        skillApCost: skillSlot,
      });
      if (next.status === 'ongoing' && targetIdx !== -1 && next.enemies[targetIdx]) {
        const enemy = next.enemies[targetIdx];
        next = applyEnemyDebuff(next, [targetIdx], { vuln: 2 });
        if (enemy.hp > 0) {
          next = pushLog(next, 'player', `七尾百合子 对 ${enemy.name} 施加 2 回合「破甲」`, '#f59e0b');
        }
      }
    } else {
      const modes = [0, 1, 2].sort(() => Math.random() - 0.5);
      const activeModes = isStar3 ? modes.slice(0, 2) : modes.slice(0, 1);
      const hasCritMode = activeModes.includes(0);
      for (let i = 0; i < next.enemies.length; i += 1) {
        const actorNow = next.active.find((a) => a.id === idolId && !a.ko);
        if (next.status !== 'ongoing' || !actorNow) break;
        next = applyDamageToEnemy(next, i, actorNow, 1.38, {
          forceCrit: hasCritMode,
          vfx: 'aoe',
          skillName: skill.name,
          skillApCost: skillSlot,
        });
      }
      if (next.status === 'defeat') return next;
      if (activeModes.includes(1)) {
        next = { ...next, ap: next.ap + 1 };
        next = pushEvent(next, {
          kind: 'status',
          vfx: 'buff',
          targetIdolId: 'yuriko',
          delayGroup: 1,
          text: '魔法少女 +1 AP!',
          color: '#ff8ad4',
        });
        next = pushLog(next, 'player', '七尾百合子「魔法少女」篇章触发：回复 +1 AP！', '#ff8ad4');
      }
      if (activeModes.includes(2)) {
        next = addPartyShield(next, 18, 'yuriko', 1, 0.5);
      }
    }
  } else if (idolId === 'matsuri') {
    if (skillSlot === 1) {
      const lowest = getLowestHpIdol(next);
      if (lowest) {
        next = healSingleIdol(next, lowest.id, 0.1, 'matsuri', 18, 0);
        const updatedLowest = next.active.find((a) => a.id === lowest.id);
        next = pushLog(
          next,
          'player',
          `德川茉莉「公主的棉花糖」→ ${IDOL_MAP[lowest.id].name} 回复生命与护盾（当前护盾 ${updatedLowest?.shield ?? 0}）`,
          '#6de3d1',
        );
      }
      next = addEncore(next, 14);
    } else {
      next = addPartyShield(next, 16, 'matsuri', 0, 0.5);
      for (let i = 0; i < next.enemies.length; i += 1) {
        const actorNow = next.active.find((a) => a.id === idolId && !a.ko);
        if (next.status !== 'ongoing' || !actorNow) break;
        next = applyDamageToEnemy(next, i, actorNow, 1.25, {
          vfx: 'aoe',
          delayGroup: 1,
          skillName: skill.name,
          skillApCost: skillSlot,
        });
      }
      if (isStar3 && next.status !== 'defeat') {
        next = addEncore(next, 15);
      }
    }
  } else if (idolId === 'emily') {
    if (skillSlot === 1) {
      next = applyDamageToEnemy(next, targetIdx, curActor, 1.12 * mizukiBoost, {
        vfx: 'beam',
        skillName: skill.name,
        skillApCost: skillSlot,
      });
      if (isStar3 && next.status === 'ongoing' && targetIdx !== -1 && next.enemies[targetIdx] && next.enemies[targetIdx].hp > 0) {
        next = applyEnemyDebuff(next, [targetIdx], { vuln: 1 });
      }
      if (next.status !== 'defeat' && next.active.some((a) => a.id === idolId && !a.ko)) {
        next = {
          ...next,
          active: next.active.map((a) => (a.id === idolId ? addEvadeToIdol(a) : a)),
        };
        next = pushEvent(next, {
          kind: 'status',
          vfx: 'buff',
          actorId: 'emily',
          targetIdolId: 'emily',
          delayGroup: 1,
          text: '获得灵巧!',
          color: '#6be0ff',
        });
        next = pushLog(next, 'player', '艾米莉 获得 1 次「灵巧」闪避姿态', '#6be0ff');
      }
    } else {
      for (let hit = 0; hit < 2; hit += 1) {
        const actorNow = next.active.find((a) => a.id === idolId && !a.ko);
        if (next.status !== 'ongoing' || !actorNow) break;
        next = applyDamageToEnemy(next, getTargetEnemyIndex(next, preferredEnemyUid), actorNow, 0.875, {
          vfx: 'beam',
          delayGroup: hit,
          skillName: skill.name,
          isMultiHit: true,
          skillApCost: skillSlot,
        });
      }
      if (next.status === 'defeat') return next;
      next = triggerBurningGirlStack(next);
      finishMainHits();
      next = { ...next, partyNextCrit: true };
      next = pushEvent(next, {
        kind: 'status',
        vfx: 'buff',
        actorId: 'emily',
        targetIdolId: 'emily',
        delayGroup: 1,
        text: '下击必暴!',
        color: '#ffe15a',
      });
      next = pushLog(next, 'player', '艾米莉「大和抚子之舞」赋予全队下一次攻击必定暴击！', '#ffe15a');
    }
  } else if (idolId === 'kotoha') {
    if (skillSlot === 1) {
      next = applyDamageToEnemy(next, targetIdx, curActor, 1.0 * mizukiBoost, {
        vfx: 'slash',
        skillName: skill.name,
        skillApCost: skillSlot,
      });
      if (next.status === 'defeat') return next;
      next = healSingleIdol(next, 'lowest', 0.08, 'kotoha', 16, 1);
    } else {
      const hadShield = curActor.shield > 0;
      next = applyDamageToEnemy(next, targetIdx, curActor, 1.75, {
        ignoreArmor: true,
        breakArmorFlat: hadShield ? 25 : 0,
        vfx: 'slash',
        skillName: skill.name,
        skillApCost: skillSlot,
      });
      if (hadShield && next.status === 'ongoing') {
        const curIdx = next.active.findIndex((a) => a.id === 'kotoha' && !a.ko);
        if (curIdx !== -1) {
          const partner = findLivingNeighbor(next.active, curIdx, -1);
          if (partner) {
            next = runCoopFollowUp(next, getTargetEnemyIndex(next, preferredEnemyUid), partner, 0.85, {
              skillName: '圣莲协同追击',
            });
          }
        }
      }
    }
  } else if (idolId === 'iku') {
    if (skillSlot === 1) {
      next = applyDamageToEnemy(next, targetIdx, curActor, 0.95 * mizukiBoost, {
        vfx: 'slash',
        skillName: skill.name,
        skillApCost: skillSlot,
      });
      if (next.status === 'defeat') return next;
      next = addPartyShield(next, 12, 'iku', 1, 0.5);
      if (next.status === 'defeat') return next;
      next = addEncore(next, 12);
      if (isStar3) {
        const totalShield = next.active.reduce((sum, a) => (a.ko ? sum : sum + a.shield), 0);
        if (totalShield >= 60) {
          const lowest = getLowestHpIdol(next);
          if (lowest) {
            next = healSingleIdol(next, lowest.id, 0.12, 'iku', 0, 1);
            next = pushLog(next, 'player', `中谷育 ★3「ときどきシーソー」为 ${IDOL_MAP[lowest.id].name} 额外回复 12% 生命！`, '#f7e78e');
          }
        }
      }
    } else {
      for (let i = 0; i < next.enemies.length; i += 1) {
        const actorNow = next.active.find((a) => a.id === idolId && !a.ko);
        if (next.status !== 'ongoing' || !actorNow) break;
        next = applyDamageToEnemy(next, i, actorNow, 1.3, {
          vfx: 'aoe',
          skillName: skill.name,
          skillApCost: skillSlot,
        });
      }
      if (isStar3 && next.status === 'ongoing') {
        next = applyEnemyDebuff(next, 'all', { weak: 1 });
      }
      if (next.status === 'defeat') return next;
      next = healParty(next, 0.12, true, 'iku', 1);
      next = applyTempAtkBuff(next, 'all', 15, 2);
    }
  } else if (idolId === 'umi') {
    if (skillSlot === 1) {
      next = applyDamageToEnemy(next, targetIdx, curActor, 1.05 * mizukiBoost, {
        vfx: 'slash',
        skillName: skill.name,
        skillApCost: skillSlot,
      });
      if (next.status !== 'defeat' && next.active.some((a) => a.id === idolId && !a.ko)) {
        next = {
          ...next,
          active: next.active.map((a) => (a.id === idolId ? addEvadeToIdol(a) : a)),
        };
        next = healSingleIdol(next, 'umi', 0.08, 'umi', 0, 1);
        next = pushEvent(next, {
          kind: 'status',
          vfx: 'buff',
          targetIdolId: 'umi',
          delayGroup: 1,
          text: '灵巧 & 自愈!',
          color: '#e9739b',
        });
      }
    } else {
      const hasEvade = curActor.evadeCharges > 0;
      for (let hit = 0; hit < 2; hit += 1) {
        const actorNow = next.active.find((a) => a.id === idolId && !a.ko);
        if (next.status !== 'ongoing' || !actorNow) break;
        next = applyDamageToEnemy(next, getTargetEnemyIndex(next, preferredEnemyUid), actorNow, 0.85, {
          breakArmorFlat: hit === 0 ? 20 : 0,
          forceCrit: hasEvade,
          vfx: 'slash',
          delayGroup: hit,
          skillName: skill.name,
          isMultiHit: true,
          skillApCost: skillSlot,
        });
      }
      if (next.status === 'defeat') return next;
      next = triggerBurningGirlStack(next);
      if (next.status === 'ongoing') {
        const curIdx = next.active.findIndex((a) => a.id === 'umi' && !a.ko);
        if (curIdx !== -1) {
          const partner = findLivingNeighbor(next.active, curIdx, 1);
          if (partner) {
            next = runCoopFollowUp(next, getTargetEnemyIndex(next, preferredEnemyUid), partner, 0.85, {
              skillName: '冲刺协同追击',
            });
          }
        }
      }
    }
  } else if (idolId === 'shizuka') {
    if (skillSlot === 1) {
      next = applyDamageToEnemy(next, targetIdx, curActor, 1.05 * mizukiBoost, {
        vfx: 'slash',
        skillName: skill.name,
        skillApCost: skillSlot,
      });
      if (next.status !== 'defeat' && next.active.some((a) => a.id === idolId && !a.ko)) {
        const sh = scaleShield(next, 12);
        next = {
          ...next,
          active: next.active.map((a) =>
            a.id === idolId && !a.ko
              ? { ...a, shield: a.shield + sh, swordStacks: Math.min(6, a.swordStacks + 2) }
              : a,
          ),
        };
        next = pushEvent(next, {
          kind: 'status',
          vfx: 'buff',
          targetIdolId: 'shizuka',
          delayGroup: 1,
          text: `+${sh}盾 & 剑气+2`,
          color: '#6495ed',
        });
      }
    } else {
      const detonatedStacks = curActor.swordStacks;
      const mult = 1.85 * (1 + detonatedStacks * 0.35);
      next = applyDamageToEnemy(next, targetIdx, curActor, mult, {
        vfx: 'aoe',
        skillName: skill.name,
        skillApCost: skillSlot,
      });
      const hasStepStool = next.relicIds.includes('momoko_step_stool');
      const keepRatio = isStar3 && hasStepStool ? 0.75 : isStar3 || hasStepStool ? 0.5 : 0;
      const keptStacks = Math.min(detonatedStacks, Math.ceil(detonatedStacks * keepRatio));
      next = {
        ...next,
        active: next.active.map((a) => (a.id === idolId ? { ...a, swordStacks: keptStacks } : a)),
        bench: next.bench.map((b) => (b.id === idolId ? { ...b, swordStacks: keptStacks } : b)),
      };
      if (next.status === 'defeat') return next;
      finishMainHits();
      if (keptStacks > 0) {
        next = pushLog(next, 'system', `最上静香 水月残影保留了 ${keptStacks} 层水月剑气！`, '#6495ed');
      }
      if (detonatedStacks > 0) {
        next = triggerHanasakuyaFan(next, false, 'shizuka');
      }
      const shizukaNow = next.active.find((a) => a.id === 'shizuka' && !a.ko);
      if (next.status === 'ongoing' && next.activeUnitIds.includes('d_zeal') && shizukaNow) {
        next = runCoopFollowUp(next, getTargetEnemyIndex(next, preferredEnemyUid), shizukaNow, 0.65, {
          ignoreArmor: true,
          vfx: 'beam',
          skillName: 'D/Zeal 合奏追击',
        });
      }
    }
  } else if (idolId === 'julia') {
    if (skillSlot === 1) {
      next = applyDamageToEnemy(next, targetIdx, curActor, 1.18 * mizukiBoost, {
        ignoreArmor: true,
        breakArmorFlat: 28,
        vfx: 'beam',
        skillName: skill.name,
        skillApCost: skillSlot,
      });
      if (next.status === 'ongoing' && targetIdx !== -1 && next.enemies[targetIdx]) {
        next = applyEnemyDebuff(next, [targetIdx], { vuln: 2 });
      }
    } else {
      next = applyDamageToEnemy(next, targetIdx, curActor, 1.75, {
        vfx: 'slash',
        skillName: skill.name,
        skillApCost: skillSlot,
      });
      finishMainHits();
      if (next.status === 'ongoing') {
        // Visual right neighbor is curIdx - 1 (frontline side), fallback to curIdx + 1 if already rightmost
        const curIdx = next.active.findIndex((a) => a.id === 'julia' && !a.ko);
        if (curIdx !== -1) {
          const partner = findLivingNeighbor(next.active, curIdx, -1);
          if (partner) {
            next = runCoopFollowUp(next, getTargetEnemyIndex(next, preferredEnemyUid), partner, 0.85, {
              vfx: 'slash',
              skillName: '协同追击',
            });
          }
          const juliaNow = next.active.find((a) => a.id === 'julia' && !a.ko);
          if (next.status === 'ongoing' && next.activeUnitIds.includes('d_zeal') && juliaNow) {
            next = runCoopFollowUp(next, getTargetEnemyIndex(next, preferredEnemyUid), juliaNow, 0.6, {
              ignoreArmor: true,
              vfx: 'beam',
              skillName: 'D/Zeal 合奏追击',
            });
          }
          if (partner && isStar3 && next.status !== 'defeat') {
            next = {
              ...next,
              active: next.active.map((a) =>
                !a.ko && (a.id === 'julia' || a.id === partner.id)
                  ? { ...a, nextCritGuaranteed: true }
                  : a,
              ),
            };
            next = pushLog(
              next,
              'player',
              `茱莉亚 ★3觉醒：与 ${IDOL_MAP[partner.id].name} 下次攻击必定暴击！`,
              '#ffe15a',
            );
          }
        }
      }
    }
  } else if (idolId === 'tsumugi') {
    if (skillSlot === 1) {
      next = applyDamageToEnemy(next, targetIdx, curActor, 0.85 * mizukiBoost, {
        vfx: 'slash',
        skillName: skill.name,
        skillApCost: skillSlot,
      });
      if (next.status !== 'defeat' && next.active.some((a) => a.id === idolId && !a.ko)) {
        const sh = scaleShield(next, 18);
        next = {
          ...next,
          active: next.active.map((a) =>
            a.id === idolId && !a.ko
              ? { ...a, shield: a.shield + sh, marks: Math.min(6, a.marks + 2) }
              : a,
          ),
        };
        next = pushEvent(next, {
          kind: 'shield',
          vfx: 'shield',
          targetIdolId: 'tsumugi',
          delayGroup: 1,
          text: `+${sh}盾 & +2印记`,
          color: '#8d8cff',
        });
        next = pushLog(next, 'player', `白石䌷 获得 +${sh} 护盾与 2 层「和风印记」`, '#8d8cff');
      }
    } else {
      const detonatedMarks = curActor.marks;
      const mult = 1.55 * (1 + detonatedMarks * 0.45);
      next = applyDamageToEnemy(next, targetIdx, curActor, mult, {
        vfx: 'aoe',
        skillName: skill.name,
        skillApCost: skillSlot,
        armorPierceRatio: isStar3 ? 0.5 : 0,
        extraCritDmgMult: isStar3 ? detonatedMarks * 0.15 : 0,
      });
      const keptMarks = next.relicIds.includes('momoko_step_stool')
        ? Math.ceil(detonatedMarks * 0.5)
        : 0;
      next = {
        ...next,
        active: next.active.map((a) => (a.id === idolId ? { ...a, marks: keptMarks } : a)),
        bench: next.bench.map((b) => (b.id === idolId ? { ...b, marks: keptMarks } : b)),
      };
      if (next.status === 'defeat') return next;
      if (keptMarks > 0) {
        next = pushLog(next, 'system', `【桃子的垫脚台】白石䌷 保留了 ${keptMarks} 层和风印记！`, '#8d8cff');
      }
      if (detonatedMarks > 0) {
        next = triggerHanasakuyaFan(next, false, 'tsumugi');
      }
    }
  } else if (idolId === 'mizuki') {
    const ailePierce = next.activeUnitIds.includes('aile');
    if (skillSlot === 1) {
      next = applyDamageToEnemy(next, targetIdx, curActor, 1.05 * mizukiBoost, {
        ignoreArmor: ailePierce,
        vfx: 'beam',
        skillName: skill.name,
        skillApCost: skillSlot,
      });
      if (next.status === 'defeat') return next;
      const sh = scaleShield(next, 15);
      next = {
        ...next,
        active: next.active.map((a) =>
          a.id === idolId && !a.ko ? { ...a, shield: a.shield + sh } : a,
        ),
      };
      if (next.status === 'ongoing' && targetIdx !== -1 && next.enemies[targetIdx]) {
        const target = next.enemies[targetIdx];
        const weakDur = isStar3 ? 2 : 1;
        next = applyEnemyDebuff(next, [targetIdx], { weak: weakDur });
        if (target.hp > 0) {
          next = pushLog(next, 'player', `真壁瑞希(+${sh}盾) 使 ${target.name} 陷入 ${weakDur} 回合「虚弱」`, '#a78bfa');
        }
      }
    } else {
      const suits = [0, 1, 2, 3].sort(() => Math.random() - 0.5);
      const pickedSuits = isStar3 ? suits.slice(0, 2) : suits.slice(0, 1);
      next = applyDamageToEnemy(next, targetIdx, curActor, 1.72, {
        ignoreArmor: ailePierce,
        forceCrit: pickedSuits.includes(2),
        vfx: 'beam',
        skillName: skill.name,
        skillApCost: skillSlot,
      });
      if (next.status === 'defeat') return next;
      if (pickedSuits.includes(0)) {
        next = addPartyShield(next, 20, 'mizuki', 1, 0.5);
        if (next.status === 'defeat') return next;
      }
      if (pickedSuits.includes(1)) {
        next = gainCombatFunds(next, 25, '真壁瑞希 ♦');
        next = pushEvent(next, {
          kind: 'status',
          vfx: 'buff',
          targetIdolId: 'mizuki',
          delayGroup: 1,
          text: '♦ +25 金币',
          color: '#ffd84d',
        });
        next = pushLog(next, 'player', '真壁瑞希 翻出「♦」：缴获 +25 剧场金币', '#ffd84d');
      }
      if (next.status !== 'defeat' && pickedSuits.includes(3)) {
        next = addEncore(next, 20);
        next = pushEvent(next, {
          kind: 'status',
          vfx: 'buff',
          targetIdolId: 'mizuki',
          delayGroup: 1,
          text: '♣ +20% Encore',
          color: '#4dffb8',
        });
      }
    }
  } else if (idolId === 'megumi') {
    if (skillSlot === 1) {
      next = applyDamageToEnemy(next, targetIdx, curActor, 1.05 * mizukiBoost, {
        vfx: 'beam',
        skillName: skill.name,
        skillApCost: skillSlot,
      });
      if (next.status === 'ongoing' && targetIdx !== -1 && next.enemies[targetIdx]) {
        next = applyEnemyDebuff(next, [targetIdx], { vuln: 2 });
      }
      if (next.status === 'defeat') return next;
      next = { ...next, nextFollowUpBonusPct: next.nextFollowUpBonusPct + 30 };
      next = pushLog(next, 'player', '所惠美：施加 2 回合破甲并使本回合下次协同/追击伤害 +30%！', '#9ca3af');
    } else {
      for (let i = 0; i < next.enemies.length; i += 1) {
        const actorNow = next.active.find((a) => a.id === idolId && !a.ko);
        if (next.status !== 'ongoing' || !actorNow) break;
        const isVuln = next.enemies[i].vulnerableTurns > 0;
        next = applyDamageToEnemy(next, i, actorNow, 1.32, {
          forceCrit: isVuln,
          vfx: 'aoe',
          skillName: skill.name,
          skillApCost: skillSlot,
        });
      }
      if (next.status === 'ongoing') {
        next = applyEnemyDebuff(next, 'all', { weak: 1 });
      }
      if (next.status === 'defeat') return next;
      next = addPartyShield(next, 14, 'megumi', 1, 0.5);
    }
  } else if (idolId === 'tomoka') {
    if (skillSlot === 1) {
      next = applyDamageToEnemy(next, targetIdx, curActor, 0.95 * mizukiBoost, {
        vfx: 'beam',
        skillName: skill.name,
        skillApCost: skillSlot,
      });
      if (next.status === 'ongoing' && targetIdx !== -1 && next.enemies[targetIdx]) {
        next = applyEnemyDebuff(next, [targetIdx], { weak: 1, vuln: 1 });
      }
      if (next.status === 'defeat') return next;
      next = healSingleIdol(next, 'lowest', 0.1, 'tomoka', 0, 1);
    } else {
      next = healParty(next, 0.12, true, 'tomoka', 0);
      next = addPartyShield(next, 18, 'tomoka', 0, 0.5);
      const hitDebuffed = next.enemies.some((e) => e.hp > 0 && (e.vulnerableTurns > 0 || e.weakTurns > 0));
      for (let i = 0; i < next.enemies.length; i += 1) {
        const actorNow = next.active.find((a) => a.id === idolId && !a.ko);
        if (next.status !== 'ongoing' || !actorNow) break;
        next = applyDamageToEnemy(next, i, actorNow, 1.25, {
          ignoreArmor: true,
          vfx: 'aoe',
          delayGroup: 1,
          skillName: skill.name,
          skillApCost: skillSlot,
        });
      }
      if (next.status === 'defeat') return next;
      if (hitDebuffed) {
        next = addEncore(next, 12);
      }
      if (isStar3 && !next.turnFlags.tomokaStar3) {
        const jamIdx = next.resonanceTrack.indexOf('jam');
        const cleanedTrack =
          jamIdx !== -1
            ? next.resonanceTrack.filter((_, idx) => idx !== jamIdx)
            : next.resonanceTrack;
        next = {
          ...next,
          turnFlags: { ...next.turnFlags, tomokaStar3: true },
          resonanceTrack: cleanedTrack,
        };
        next = applyTempAtkBuff(next, 'all', 20, 2);
        next = pushLog(next, 'player', '天空桥朋花 ★3「Sister」清除杂音并使全队 2 回合攻击 +20%！', '#bee3e3');
      }
    }
  } else if (idolId === 'momoko') {
    if (skillSlot === 1) {
      const shieldBonus = curActor.shield >= 20 ? 1.25 : 1.0;
      next = applyDamageToEnemy(next, targetIdx, curActor, 1.0 * shieldBonus * mizukiBoost, {
        vfx: 'slash',
        skillName: skill.name,
        skillApCost: skillSlot,
      });
      if (next.status === 'defeat') return next;
      const sh = scaleShield(next, 16);
      next = {
        ...next,
        active: next.active.map((a) =>
          a.id === idolId && !a.ko ? { ...a, shield: a.shield + sh } : a,
        ),
      };
      next = addEncore(next, 10);
    } else {
      const encoreStep = Math.floor(next.encoreGauge / 10);
      const encoreMult = 1 + encoreStep * 0.12;
      const target = targetIdx !== -1 ? next.enemies[targetIdx] : undefined;
      const pierceRatio = target && target.maxHp > curActor.maxHp ? 0.5 : 0;
      for (let hit = 0; hit < 3; hit += 1) {
        const actorNow = next.active.find((a) => a.id === idolId && !a.ko);
        if (next.status !== 'ongoing' || !actorNow) break;
        next = applyDamageToEnemy(next, getTargetEnemyIndex(next, preferredEnemyUid), actorNow, 0.55 * encoreMult, {
          armorPierceRatio: pierceRatio,
          vfx: 'slash',
          delayGroup: hit,
          skillName: skill.name,
          isMultiHit: true,
          skillApCost: skillSlot,
        });
      }
      if (next.status === 'defeat') return next;
      next = triggerBurningGirlStack(next);
    }
  } else if (idolId === 'tsubasa') {
    if (skillSlot === 1) {
      next = applyDamageToEnemy(next, targetIdx, curActor, 1.22 * mizukiBoost, {
        extraCritChance: 0.35,
        vfx: 'slash',
        skillName: skill.name,
        skillApCost: skillSlot,
      });
      if (next.status === 'defeat') return next;
      next = addEncore(next, 12);
    } else {
      next = applyDamageToEnemy(next, targetIdx, curActor, 1.65, {
        extraCritChance: 0.25,
        vfx: 'aoe',
        skillName: skill.name,
        skillApCost: skillSlot,
      });
      if (next.status === 'defeat') return next;
      finishMainHits();
      const sh = scaleShield(next, 12);
      next = {
        ...next,
        active: next.active.map((a) =>
          a.id === idolId && !a.ko ? { ...a, shield: a.shield + sh } : a,
        ),
      };
      const triggerRate = isStar3 ? 1.0 : 0.65;
      const tsubasaNow = next.active.find((a) => a.id === idolId && !a.ko);
      if (Math.random() < triggerRate && next.status === 'ongoing' && tsubasaNow) {
        next = runCoopFollowUp(next, getTargetEnemyIndex(next), tsubasaNow, 1.05, {
          vfx: 'slash',
          skillName: '火箭二连击☆',
        });
      }
    }
  } else if (idolId === 'kaori') {
    if (skillSlot === 1) {
      next = healParty(next, 0.1, true, 'kaori', 0);
      next = addPartyShield(next, 8, 'kaori', 0, 0.5);
      if (next.status === 'defeat') return next;
      next = applyTempAtkBuff(next, 'all', 15, 2);
      for (const ally of next.active) {
        if (!ally.ko) {
          next = pushEvent(next, {
            kind: 'status',
            vfx: 'buff',
            actorId: 'kaori',
            targetIdolId: ally.id,
            delayGroup: 1,
            text: '攻+15%(2T)',
            color: '#ffd84d',
          });
        }
      }
      next = pushLog(next, 'player', '樱守歌织「圣歌祈愿」：全体出战偶像攻击力 +15% (2回合)', '#ffd84d');
    } else {
      next = healParty(next, 0.14, true, 'kaori', 0);
      next = addPartyShield(next, 14, 'kaori', 1, 0.5);
      if (next.status === 'defeat') return next;
      next = applyTempAtkBuff(next, 'all', 25, 2);
      if (isStar3 && !next.kaoriApRefundUsed) {
        const jamIdx = next.resonanceTrack.indexOf('jam');
        const cleanedTrack =
          jamIdx !== -1
            ? next.resonanceTrack.filter((_, idx) => idx !== jamIdx)
            : next.resonanceTrack;
        next = {
          ...next,
          kaoriApRefundUsed: true,
          ap: next.ap + 1,
          resonanceTrack: cleanedTrack,
        };
        next = pushLog(next, 'player', '樱守歌织 ★3觉醒：净化杂音并返还 +1 AP！', '#ffd84d');
      }
      for (const ally of next.active) {
        if (!ally.ko) {
          next = pushEvent(next, {
            kind: 'status',
            vfx: 'buff',
            actorId: 'kaori',
            targetIdolId: ally.id,
            delayGroup: 1,
            text: '攻+25%(2T)',
            color: '#ffd84d',
          });
        }
      }
      next = pushLog(next, 'player', '樱守歌织「ハミングバード」：全体出战偶像攻击力 +25% (2回合)', '#ffd84d');
    }
  } else if (idolId === 'anna') {
    if (skillSlot === 1) {
      if (!curActor.vividOn) {
        next = applyDamageToEnemy(next, targetIdx, curActor, 0.9 * mizukiBoost, {
          vfx: 'slash',
          skillName: skill.name,
          skillApCost: skillSlot,
        });
        if (next.status !== 'defeat' && next.active.some((a) => a.id === idolId && !a.ko)) {
          const firstSwitchRefund = !curActor.annaSwitchedThisBattle ? 1 : 0;
          const sh = scaleShield(next, 8);
          next = {
            ...next,
            ap: next.ap + firstSwitchRefund,
            active: next.active.map((a) =>
              a.id === idolId && !a.ko
                ? { ...a, vividOn: true, annaSwitchedThisBattle: true, shield: a.shield + sh }
                : a,
            ),
          };
          next = pushEvent(next, {
            kind: 'status',
            vfx: 'buff',
            targetIdolId: 'anna',
            delayGroup: 1,
            text: firstSwitchRefund > 0 ? 'Switch ON! +1 AP' : `Switch ON! +${sh}盾`,
            color: '#b48eff',
          });
          next = pushLog(
            next,
            'player',
            `望月杏奈 切换至 ON 爆发态${firstSwitchRefund > 0 ? '，返还 +1 AP 与' : '，获得'} +${sh} 护盾！`,
            '#b48eff',
          );
        }
      } else {
        next = applyDamageToEnemy(next, targetIdx, curActor, 1.3 * mizukiBoost, {
          vfx: 'slash',
          skillName: `${skill.name}(ON)`,
          skillApCost: skillSlot,
        });
      }
    } else {
      const wasOn = curActor.vividOn;
      const mult = wasOn ? (isStar3 ? 2.55 : 2.15) : 1.5;
      next = applyDamageToEnemy(next, targetIdx, curActor, mult, {
        vfx: 'aoe',
        skillName: skill.name,
        skillApCost: skillSlot,
      });
      if (wasOn) {
        next = {
          ...next,
          active: next.active.map((a) => (a.id === idolId ? { ...a, vividOn: false } : a)),
          bench: next.bench.map((b) => (b.id === idolId ? { ...b, vividOn: false } : b)),
        };
        if (next.status === 'defeat') return next;
        if (isStar3) {
          next = healSingleIdol(next, 'anna', 0.15, 'anna', 0, 1);
        }
        next = pushLog(
          next,
          'player',
          `望月杏奈 释放超载魔剑后泄能切回 OFF 态${isStar3 ? '（★3回复自身 15% HP）' : ''}！`,
          '#b48eff',
        );
      }
    }
  } else if (idolId === 'konomi') {
    if (skillSlot === 1) {
      next = applyDamageToEnemy(next, targetIdx, curActor, 1.0 * mizukiBoost, {
        vfx: 'slash',
        skillName: skill.name,
        skillApCost: skillSlot,
      });
      if (next.status === 'defeat') return next;
      const goldGain = 12;
      next = gainCombatFunds(next, goldGain, '马场木实');
      next = pushEvent(next, {
        kind: 'status',
        vfx: 'buff',
        targetIdolId: 'konomi',
        delayGroup: 1,
        text: `+${goldGain} 金币`,
        color: '#ffd84d',
      });
      next = pushLog(next, 'player', `马场木实 缴获 +${goldGain} 剧场金币`, '#ffd84d');
    } else {
      const effectivePool =
        next.fundsSnapshot + Math.round(next.spentGoldSnapshot * (isStar3 ? 0.6 : 0.3));
      const goldPct = Math.min(2.4, Math.floor(effectivePool / 30) * 0.1);
      next = applyDamageToEnemy(next, targetIdx, curActor, 1.55 * (1 + goldPct), {
        vfx: 'aoe',
        skillName: skill.name,
        skillApCost: skillSlot,
      });
    }
  } else if (idolId === 'elena') {
    if (skillSlot === 1) {
      for (let hit = 0; hit < 2; hit += 1) {
        const actorNow = next.active.find((a) => a.id === idolId && !a.ko);
        if (next.status !== 'ongoing' || !actorNow) break;
        next = applyDamageToEnemy(next, getTargetEnemyIndex(next, preferredEnemyUid), actorNow, 0.5 * mizukiBoost, {
          vfx: 'slash',
          delayGroup: hit,
          skillName: skill.name,
          isMultiHit: true,
          skillApCost: skillSlot,
        });
      }
      if (next.status === 'defeat') return next;
      next = triggerBurningGirlStack(next);
      next = {
        ...next,
        active: next.active.map((a) => (a.id === idolId ? addEvadeToIdol(a) : a)),
      };
      const curIdx = next.active.findIndex((a) => a.id === idolId && !a.ko);
      if (curIdx !== -1) {
        const neighborIds: IdolId[] = [];
        if (curIdx - 1 >= 0 && !next.active[curIdx - 1].ko) neighborIds.push(next.active[curIdx - 1].id);
        if (curIdx + 1 < next.active.length && !next.active[curIdx + 1].ko) neighborIds.push(next.active[curIdx + 1].id);
        if (neighborIds.length > 0) {
          next = applyTempAtkBuff(next, neighborIds, 15, 2);
        }
        next = pushEvent(next, {
          kind: 'status',
          vfx: 'buff',
          targetIdolId: 'elena',
          delayGroup: 1,
          text: '灵巧 & 双邻+15%攻',
          color: '#9bce92',
        });
      }
    } else {
      const preDistinctNotes = new Set(state.resonanceTrack.filter((n) => n !== 'jam')).size;
      for (let hit = 0; hit < 2; hit += 1) {
        const actorNow = next.active.find((a) => a.id === idolId && !a.ko);
        if (next.status !== 'ongoing' || !actorNow) break;
        next = applyDamageToEnemy(next, getTargetEnemyIndex(next, preferredEnemyUid), actorNow, 0.85, {
          vfx: 'slash',
          delayGroup: hit,
          skillName: skill.name,
          isMultiHit: true,
          skillApCost: skillSlot,
        });
      }
      if (next.status === 'defeat') return next;
      next = triggerBurningGirlStack(next);
      next = addEncore(next, 15);
      if (preDistinctNotes >= 2 && !next.turnFlags.elena2ApRefund) {
        next = {
          ...next,
          ap: next.ap + 1,
          turnFlags: { ...next.turnFlags, elena2ApRefund: true },
        };
        next = pushLog(next, 'player', '岛原艾琳娜「ファンタジスタ・カーニバル」共鸣轨已含 ≥2 色音符，返还 +1 AP！', '#9bce92');
      }
    }
  } else if (idolId === 'tamaki') {
    if (skillSlot === 1) {
      next = applyDamageToEnemy(next, targetIdx, curActor, 1.0 * mizukiBoost, {
        breakArmorFlat: 20,
        vfx: 'slash',
        skillName: skill.name,
        skillApCost: skillSlot,
      });
      if (next.status === 'defeat') return next;
      next = {
        ...next,
        active: next.active.map((a) => (a.id === idolId ? addEvadeToIdol(a) : a)),
      };
      next = gainCombatFunds(next, 10, '大神环');
      if (next.status === 'defeat') return next;
      next = pushEvent(next, {
        kind: 'status',
        vfx: 'buff',
        targetIdolId: 'tamaki',
        delayGroup: 1,
        text: '灵巧 & +10G',
        color: '#ee762e',
      });
    } else {
      const hits = isStar3 ? 4 : 3;
      for (let hit = 0; hit < hits; hit += 1) {
        const actorNow = next.active.find((a) => a.id === idolId && !a.ko);
        if (next.status !== 'ongoing' || !actorNow) break;
        const livingIndices = next.enemies.map((e, i) => (e.hp > 0 ? i : -1)).filter((i) => i !== -1);
        if (livingIndices.length === 0) break;
        const pickIdx = livingIndices[Math.floor(Math.random() * livingIndices.length)];
        next = applyDamageToEnemy(next, pickIdx, actorNow, 0.62, {
          vfx: 'slash',
          delayGroup: hit % 2,
          skillName: skill.name,
          isMultiHit: true,
          skillApCost: skillSlot,
        });
        if (next.status === 'ongoing' && next.enemies[pickIdx]?.hp > 0 && Math.random() < 0.35) {
          next = applyEnemyDebuff(next, [pickIdx], { vuln: 1 });
        }
      }
      if (next.status === 'defeat') return next;
      next = triggerBurningGirlStack(next);
      next = addEncore(next, 10);
    }
  } else if (idolId === 'miya') {
    if (skillSlot === 1) {
      next = applyDamageToEnemy(next, targetIdx, curActor, 0.9 * mizukiBoost, {
        vfx: 'beam',
        skillName: skill.name,
        skillApCost: skillSlot,
      });
      if (next.status === 'defeat') return next;
      next = addPartyShield(next, 14, 'miya', 1, 0.5);
      if (next.status === 'ongoing' && targetIdx !== -1 && next.enemies[targetIdx]) {
        next = applyEnemyDebuff(next, [targetIdx], { weak: 1 });
      }
      if (next.status === 'defeat') return next;
      next = addEncore(next, 10);
      if (isStar3) {
        next = healSingleIdol(next, 'lowest', 0.1, 'miya', 0, 1);
      }
    } else {
      const hadViNote = state.resonanceTrack.includes('visual');
      for (let i = 0; i < next.enemies.length; i += 1) {
        const actorNow = next.active.find((a) => a.id === idolId && !a.ko);
        if (next.status !== 'ongoing' || !actorNow) break;
        next = applyDamageToEnemy(next, i, actorNow, 1.25, {
          vfx: 'aoe',
          skillName: skill.name,
          skillApCost: skillSlot,
        });
      }
      if (next.status === 'ongoing') {
        next = applyEnemyDebuff(next, 'all', { vuln: 2 });
      }
      if (next.status === 'defeat') return next;
      finishMainHits();
      next = { ...next, partyNextCrit: true };
      if (hadViNote) {
        next = addPartyShield(next, 18, 'miya', 1, 0.5);
        if (next.status === 'defeat') return next;
        next = addEncore(next, 15);
      }
      if (isStar3 && !next.miyaStar3UsedThisBattle) {
        next = {
          ...next,
          miyaStar3UsedThisBattle: true,
          ap: next.ap + 1,
          resonanceTrack: next.resonanceTrack.filter((n) => n !== 'jam'),
        };
        next = pushLog(next, 'player', '宫尾美也 ★3「ふわりずむ」返还 +1 AP 并清除全部杂音！', '#d7a96b');
      }
    }
  }

  if (next.status === 'defeat') return next;
  if (idolId !== 'kaori' && !(idolId === 'matsuri' && skillSlot === 1)) finishMainHits();

  const brokeArmor = next.armorBreaksThisBattle > preArmorBreaks;
  const killedEnemy = next.enemies.some((e) => preAliveSet.has(e.uid) && e.hp <= 0);
  const increasedVuln = next.enemies.some((e) => e.vulnerableTurns > (preVulnMap.get(e.uid) ?? 0));

  // Cut. Cut. Cut.: Momoko / Mizuki 1AP skills grant +30% crit on their next attack
  if (
    skill.apCost === 1 &&
    next.activeUnitIds.includes('cut_cut_cut') &&
    (idolId === 'momoko' || idolId === 'mizuki')
  ) {
    next = {
      ...next,
      active: next.active.map((a) =>
        a.id === idolId ? { ...a, nextSkillCritBonus: 0.3 } : a,
      ),
    };
  }

  // Understand? Understand!: Umi / Kotoha skills empower the other partner's next follow-up (+35%)
  if (next.activeUnitIds.includes('understand_understand') && (idolId === 'umi' || idolId === 'kotoha')) {
    const partnerId: IdolId = idolId === 'umi' ? 'kotoha' : 'umi';
    next = {
      ...next,
      active: next.active.map((a) =>
        a.id === partnerId ? { ...a, understandBoostReady: true } : a,
      ),
    };
  }

  // EScape: Megumi or Julia breaking armor or applying Vulnerable triggers the other's piercing follow-up
  if (
    next.status === 'ongoing' &&
    next.activeUnitIds.includes('escape') &&
    (idolId === 'megumi' || idolId === 'julia') &&
    (brokeArmor || increasedVuln)
  ) {
    const partnerId: IdolId = idolId === 'megumi' ? 'julia' : 'megumi';
    const partner = next.active.find((a) => !a.ko && a.id === partnerId);
    if (partner) {
      next = runCoopFollowUp(next, getTargetEnemyIndex(next, preferredEnemyUid), partner, 0.75, {
        ignoreArmor: true,
        vfx: 'beam',
        skillName: 'EScape 协同追击',
      });
    }
  }

  // Megumi ★3 Hearty!!: ally 2AP skill triggers Megumi follow-up up to 2x/turn
  if (
    next.status === 'ongoing' &&
    skill.apCost === 2 &&
    idolId !== 'megumi' &&
    next.megumiHeartyCountThisTurn < 2
  ) {
    const megumi = next.active.find((a) => !a.ko && a.id === 'megumi' && a.stars >= 3);
    if (megumi) {
      next = { ...next, megumiHeartyCountThisTurn: next.megumiHeartyCountThisTurn + 1 };
      next = runCoopFollowUp(next, getTargetEnemyIndex(next, preferredEnemyUid), megumi, 0.55, {
        vfx: 'beam',
        skillName: 'Hearty!! 友情补枪',
      });
    }
  }

  // Umi ★3: first 2AP skill (or evade counter) per turn refunds +1 AP & +5% party perm ATK
  if (skill.apCost === 2 && idolId === 'umi') {
    next = triggerUmiStar3(next, false);
  }

  // Momoko ★3: 2AP skill extra +20% Encore, and +1 AP on armor break or kill
  if (skill.apCost === 2 && idolId === 'momoko' && isStar3) {
    next = addEncore(next, 20);
    if (brokeArmor || killedEnemy) {
      next = { ...next, ap: next.ap + 1 };
      next = pushLog(next, 'player', '周防桃子 ★3「MY STYLE! OUR STYLE!!!!」破盾/击倒返还 +1 AP！', '#efb864');
    }
  }

  // Tamaki ★3: armor break or kill grants +15G and first-per-turn +1 AP
  if (idolId === 'tamaki' && isStar3 && (brokeArmor || killedEnemy)) {
    next = gainCombatFunds(next, 15, '大神环 ★3');
    if (!next.turnFlags.tamakiStar3Ap) {
      next = { ...next, turnFlags: { ...next.turnFlags, tamakiStar3Ap: true }, ap: next.ap + 1 };
      next = pushLog(next, 'player', '大神环 ★3 破盾/击倒 +15G 并返还 +1 AP！', '#ee762e');
    }
  }

  // ラスト・アクトレス (5-man): first 2AP skill per turn refunds +1 AP
  if (
    skill.apCost === 2 &&
    !next.turnFlags.lastActressRefund &&
    next.activeUnitIds.includes('last_actress')
  ) {
    next = { ...next, turnFlags: { ...next.turnFlags, lastActressRefund: true }, ap: next.ap + 1 };
    next = pushLog(next, 'system', '【ラスト・アクトレス】本回合首次 2 AP 技能返还 +1 AP！', '#c084fc');
  }

  // Relic: 桃子的垫脚台 - first 2AP skill per turn breaking an enemy shield or killing an enemy refunds +1 AP
  if (
    skill.apCost === 2 &&
    !next.stepStoolRefundUsed &&
    next.relicIds.includes('momoko_step_stool') &&
    (brokeArmor || killedEnemy)
  ) {
    next = { ...next, stepStoolRefundUsed: true, ap: next.ap + 1 };
    next = pushEvent(next, {
      kind: 'status',
      vfx: 'buff',
      targetIdolId: idolId,
      delayGroup: 1,
      text: '垫脚台破势 +1 AP',
      color: '#fb7185',
    });
    next = pushLog(next, 'system', '【桃子的垫脚台】2AP 技能破盾/击倒触发，立即返还 +1 AP！', '#fb7185');
  }

  // Relic: 䌷的蝶结丝带 - first 2AP skill refunds +1 AP & +12% Encore
  if (
    skill.apCost === 2 &&
    !next.firstExpensiveSkillUsed &&
    next.relicIds.includes('tsumugi_kimono_ribbon')
  ) {
    next = { ...next, firstExpensiveSkillUsed: true, ap: next.ap + 1 };
    next = addEncore(next, 12);
    next = pushEvent(next, {
      kind: 'status',
      vfx: 'buff',
      targetIdolId: idolId,
      delayGroup: 1,
      text: '丝带返还 +1 AP',
      color: '#a5b4fc',
    });
    next = pushLog(next, 'system', '【䌷的蝶结丝带】首次 2AP 技能返还 +1 AP 与 +12% Encore！', '#a5b4fc');
  }

  if (skill.apCost === 2 && !next.turnFlags.first2Ap) {
    next = { ...next, turnFlags: { ...next.turnFlags, first2Ap: true } };
    if (next.relicIds.includes('theater_ticket')) {
      next = addEncore(next, 10);
    }
  }

  const baseEncore =
    (skill.apCost === 1 ? 8 : 14) +
    (skill.apCost === 1 && next.relicIds.includes('tintme_picture_book') ? 6 : 0);
  const seichouBonus =
    next.activeUnitIds.includes('seichou_chu_lover') && (idolId === 'yuriko' || idolId === 'anna')
      ? 3
      : 0;
  next = addEncore(next, baseEncore + seichouBonus);

  const wasSwapBoosted = Boolean(curActor.swappedSkillBoostReady);
  if (wasSwapBoosted || curActor.elenaSwapBoostReady) {
    const clearSwap = (a: BattleIdolState) =>
      a.id === idolId ? { ...a, swappedSkillBoostReady: false, elenaSwapBoostReady: false } : a;
    next = {
      ...next,
      active: next.active.map(clearSwap),
      bench: next.bench.map(clearSwap),
    };
  }

  const bubble = cfg.stageBubbles[next.skillsUsedThisTurn % cfg.stageBubbles.length];
  next = pushEvent(next, { kind: 'bubble', actorId: idolId, text: bubble, color: cfg.imageColor });
  next = { ...next, skillsUsedThisTurn: next.skillsUsedThisTurn + 1 };

  next = pushNoteAndResolve(next, cfg.specialty);
  if (wasSwapBoosted && next.status === 'ongoing') {
    next = pushNoteAndResolve(next, cfg.specialty);
  }

  return next;
}

export function swapBenchIdol(state: BattleState, activeIdx: number, benchIdx: number): BattleState {
  if (state.status !== 'ongoing') return state;
  if (activeIdx < 0 || activeIdx >= state.active.length) return state;
  if (benchIdx < 0 || benchIdx >= state.bench.length) return state;
  if (state.bench[benchIdx].ko) return state;

  const isFree = state.freeSwapsLeft > 0;
  if (!isFree && state.ap < 1) return state;

  const outIdol = state.active[activeIdx];
  let inIdol = { ...state.bench[benchIdx] };

  // Emily's bench aura: Emily sits on bench (not the one swapping in) welcoming the incoming idol
  const emilyOnBench = state.bench.some((b, i) => !b.ko && b.id === 'emily' && i !== benchIdx);
  if (emilyOnBench) {
    inIdol = { ...inIdol, shield: inIdol.shield + scaleShield(state, 28), nextCritGuaranteed: true };
  }
  const elenaOnBench = state.bench.some((b, i) => !b.ko && b.id === 'elena' && i !== benchIdx);
  if (elenaOnBench) {
    inIdol = { ...inIdol, elenaSwapBoostReady: true };
  }
  const tamakiOnBench =
    !state.turnFlags.tamakiBenchSwap &&
    state.bench.some((b, i) => !b.ko && b.id === 'tamaki' && i !== benchIdx);
  if (tamakiOnBench) {
    inIdol = addEvadeToIdol(inIdol);
  }
  if (inIdol.id === 'anna') {
    inIdol = { ...inIdol, vividOn: true };
  }

  const hasLift = state.relicIds.includes('theater_lift_platform');
  if (hasLift) {
    inIdol = { ...inIdol, swappedSkillBoostReady: true };
  }

  const active = state.active.map((a, idx) => (idx === activeIdx ? inIdol : a));
  const bench = state.bench.map((b, idx) => (idx === benchIdx ? outIdol : b));

  const liftApGain = hasLift && !state.liftApUsed ? 1 : 0;
  const nextAp = (isFree ? state.ap : state.ap - 1) + liftApGain;

  let next = pushEvent(
    {
      ...state,
      active,
      bench,
      freeSwapsLeft: isFree ? state.freeSwapsLeft - 1 : 0,
      ap: nextAp,
      liftApUsed: hasLift ? true : state.liftApUsed,
      turnFlags: tamakiOnBench ? { ...state.turnFlags, tamakiBenchSwap: true } : state.turnFlags,
    },
    {
      kind: 'swap',
      vfx: 'buff',
      targetIdolId: inIdol.id,
      text: liftApGain > 0 ? `${IDOL_MAP[inIdol.id].name} 升降登场 +1 AP!` : `${IDOL_MAP[inIdol.id].name} 上场轮换！`,
      color: '#6be0ff',
    },
  );
  if (elenaOnBench) {
    next = healSingleIdol(next, inIdol.id, 0.1, 'elena', 0, 1);
  }
  if (tamakiOnBench) {
    next = addEncore(next, 10);
  }
  return pushLog(
    next,
    'player',
    `后援轮换：${IDOL_MAP[inIdol.id].name} 替下 ${IDOL_MAP[outIdol.id].name}${liftApGain > 0 ? '（升降舞台机关 +1 AP & 首招增幅）' : ''}`,
    '#6be0ff',
  );
}

/**
 * In-battle repositioning of two active idols (1 free swap per battle shared with bench swaps, then 1 AP).
 */
export function swapActivePositions(
  state: BattleState,
  idxA: number,
  idxB: number,
): BattleState {
  if (state.status !== 'ongoing') return state;
  if (idxA === idxB) return state;
  if (idxA < 0 || idxA >= state.active.length) return state;
  if (idxB < 0 || idxB >= state.active.length) return state;
  if (state.active[idxA].ko || state.active[idxB].ko) return state;

  const isFree = state.freeSwapsLeft > 0;
  if (!isFree && state.ap < 1) return state;

  const active = [...state.active];
  const tmp = active[idxA];
  active[idxA] = active[idxB];
  active[idxB] = tmp;

  let next = pushEvent(
    {
      ...state,
      active,
      freeSwapsLeft: isFree ? state.freeSwapsLeft - 1 : 0,
      ap: isFree ? state.ap : state.ap - 1,
    },
    {
      kind: 'swap',
      vfx: 'buff',
      targetIdolId: active[idxA].id,
      text: '站位调整',
      color: '#6be0ff',
    },
  );
  next = pushEvent(next, {
    kind: 'swap',
    vfx: 'buff',
    targetIdolId: active[idxB].id,
    text: `${idxB === 0 ? '🛡新前卫' : '站位调整'}`,
    color: '#6be0ff',
  });
  const frontId = (active.find((a) => !a.ko) ?? active[0]).id;
  return pushLog(
    next,
    'player',
    `调整出战站位：${IDOL_MAP[active[idxB].id].name} 与 ${IDOL_MAP[active[idxA].id].name} 互换位置（当前前卫：${IDOL_MAP[frontId].name}）`,
    '#6be0ff',
  );
}

export function useTacticalCard(
  state: BattleState,
  cardIndex: number,
  preferredEnemyUid?: string | null,
  selectedIdolId?: IdolId,
): BattleState {
  if (state.status !== 'ongoing') return state;
  if (cardIndex < 0 || cardIndex >= state.pocketCards.length) return state;
  const cardId = state.pocketCards[cardIndex];
  const cardCfg = CARD_MAP[cardId];
  const remaining = state.pocketCards.filter((_, i) => i !== cardIndex);
  let next: BattleState = {
    ...state,
    pocketCards: remaining,
  };

  if (cardCfg) {
    next = pushLog(
      next,
      'player',
      `制作人使用战术锦囊「${cardCfg.name}」（消耗品，剩余 ${remaining.length}/${MAX_POCKET_CARDS}）`,
      '#ffd84d',
    );
  }

  if (cardId === 'wild_transpose') {
    const cur = next.resonanceTrack.filter((n): n is Specialty => n !== 'jam');
    const allSpecs: Specialty[] = ['vocal', 'dance', 'visual'];
    const filled = [...cur];
    if (new Set(cur).size === cur.length) {
      for (const sp of allSpecs) {
        if (filled.length < 3 && !filled.includes(sp)) filled.push(sp);
      }
    } else {
      const targetSpec = cur[0] ?? 'vocal';
      while (filled.length < 3) filled.push(targetSpec);
    }
    next = { ...next, resonanceTrack: filled.slice(0, 3) };
    next = resolveResonanceIfFull(next);
  } else if (cardId === 'stamina_candy_pack') {
    next = healParty(next, 0.28, true, undefined, 0);
    next = addPartyShield(next, 14, undefined, 1, 0.5);
  } else if (cardId === 'encore_overdrive') {
    next = { ...next, ap: next.ap + 2 };
    next = addEncore(next, 25);
    next = pushEvent(next, {
      kind: 'status',
      vfx: 'buff',
      text: '极限安可！+2 AP & +25% Encore',
      color: '#ffe15a',
    });
  } else if (cardId === 'guard_formation') {
    next = addPartyShield(next, 30, undefined, 0, 0.5);
    next = {
      ...next,
      active: next.active.map((a) => (a.ko ? a : addEvadeToIdol(a))),
    };
  } else if (cardId === 'sound_cleanse') {
    const cleaned = next.resonanceTrack.filter((n) => n !== 'jam');
    next = { ...next, resonanceTrack: cleaned };
    const tIdx = getTargetEnemyIndex(next, preferredEnemyUid);
    if (tIdx !== -1) {
      const e = next.enemies[tIdx];
      const nextArmor = Math.max(0, e.armor - 30);
      const broke = e.armor > 0 && nextArmor === 0;
      next = {
        ...next,
        armorBreaksThisBattle: broke ? next.armorBreaksThisBattle + 1 : next.armorBreaksThisBattle,
        enemies: next.enemies.map((item, idx) =>
          idx === tIdx ? { ...item, armor: nextArmor } : item,
        ),
      };
      if (broke && next.activeUnitIds.includes('mighty_sailors')) {
        next = addEncore(next, 15);
      }
      next = applyEnemyDebuff(next, [tIdx], { vuln: 2 });
      next = pushEvent(next, {
        kind: 'status',
        vfx: 'beam',
        targetEnemyUid: e.uid,
        text: '音控净化 & 破甲！',
        color: '#6be0ff',
      });
    }
  } else if (cardId === 'double_harmony') {
    const targetIdol =
      next.active.find((a) => a.id === selectedIdolId && !a.ko) ??
      next.active.find((a) => !a.ko);
    if (targetIdol) {
      next = applyTempAtkBuff(next, [targetIdol.id], 30, 2);
      next = {
        ...next,
        active: next.active.map((a) =>
          a.id === targetIdol.id ? { ...a, nextCritGuaranteed: true } : a,
        ),
      };
      next = pushEvent(next, {
        kind: 'status',
        vfx: 'buff',
        targetIdolId: targetIdol.id,
        text: '攻击+30% & 必暴!',
        color: '#ffe15a',
      });
      next = pushLog(
        next,
        'player',
        `「和声共鸣增幅」赋予 ${IDOL_MAP[targetIdol.id].name} 攻击 +30% (2回合) 且下击必暴！`,
        '#ffe15a',
      );
    }
  } else if (cardId === 'shield_breaker_chord') {
    const leader = next.active.find((a) => !a.ko) ?? next.active[0];
    const aliveBefore = new Set(next.enemies.filter((e) => e.hp > 0).map((e) => e.uid));
    let brokenCount = 0;
    const enemies = next.enemies.map((e) => {
      if (e.hp <= 0) return e;
      const nextArmor = Math.max(0, e.armor - 45);
      if (e.armor > 0 && nextArmor === 0) brokenCount += 1;
      return {
        ...e,
        armor: nextArmor,
        hp: Math.max(0, e.hp - 45),
      };
    });
    next = {
      ...next,
      armorBreaksThisBattle: next.armorBreaksThisBattle + brokenCount,
      enemies,
    };
    if (brokenCount > 0 && next.activeUnitIds.includes('mighty_sailors')) {
      next = addEncore(next, 15 * brokenCount);
    }
    for (const e of next.enemies) {
      if (aliveBefore.has(e.uid)) {
        next = pushEvent(next, {
          kind: 'damage',
          vfx: 'aoe',
          actorId: leader?.id,
          targetEnemyUid: e.uid,
          text: '碎盾 -45',
          color: '#6be0ff',
        });
      }
    }
    next = pushLog(next, 'player', '「破盾震音炮」削减敌方全体 45 护盾并造成 45 穿透伤害！', '#6be0ff');
    next = checkBattleVictory(refreshSelectedEnemy(next));
    next = checkBossPhaseTransitions(next);
  } else if (cardId === 'quick_encore_charge') {
    next = { ...next, ap: next.ap + 1 };
    next = addEncore(next, 45);
    next = pushEvent(next, {
      kind: 'status',
      vfx: 'buff',
      text: '+45% Encore & +1 AP',
      color: '#ffe15a',
    });
  }
  return next;
}

export function useUnitUltimate(state: BattleState, unitId: UnitId): BattleState {
  if (state.status !== 'ongoing' || state.encoreGauge < 100) return state;
  const relicMult = state.relicIds.includes('platinum_mic') ? 1.35 : 1.0;
  const isFullUnit = state.activeUnitIds.includes(unitId);
  const isPartialUnit = !isFullUnit && state.partialUnitIds.includes(unitId);
  if (!isFullUnit && !isPartialUnit) return state;

  let next: BattleState = {
    ...state,
    encoreGauge: 0,
    ultimatesThisBattle: state.ultimatesThisBattle + 1,
  };

  const leader = next.active.find((i) => !i.ko) ?? next.active[0];
  if (!leader) return state;

  const baseName = UNIT_SYNERGIES.find((u) => u.id === unitId)?.name ?? unitId;
  const unitName = isPartialUnit ? `${baseName} (初级)` : baseName;
  next = pushLog(next, 'player', `⚡ 发动组合必杀「${unitName}」！`, '#ffe15a');

  const dealAoe = (mult: number, ignoreArmor = false, breakArmorFlat = 0) => {
    for (let i = 0; i < next.enemies.length; i += 1) {
      if (next.status !== 'ongoing') break;
      next = applyDamageToEnemy(next, i, leader, mult * relicMult, {
        ignoreArmor,
        breakArmorFlat,
        forceCrit: true,
        isUnitUltimate: true,
        vfx: 'aoe',
        skillName: unitName,
      });
    }
  };
  const dealMulti = (hits: number, mult: number) => {
    const tIdx = getTargetEnemyIndex(next);
    const targetUid = next.enemies[tIdx]?.uid;
    for (let hit = 0; hit < hits; hit += 1) {
      if (next.status !== 'ongoing') break;
      const curLeader = next.active.find((a) => !a.ko) ?? leader;
      next = applyDamageToEnemy(next, getTargetEnemyIndex(next, targetUid), curLeader, mult * relicMult, {
        forceCrit: true,
        isUnitUltimate: true,
        isMultiHit: true,
        delayGroup: hit % 2,
        vfx: 'slash',
        skillName: unitName,
      });
    }
    if (next.status !== 'defeat') {
      next = triggerBurningGirlStack(next);
    }
  };

  if (unitId === 'strawberry_pop_moon') {
    dealAoe(2.35);
    next = applyTempAtkBuff(next, 'all', 25, 2);
  } else if (unitId === 'd_zeal') {
    const tIdx = getTargetEnemyIndex(next);
    const e = next.enemies[tIdx];
    const mult = e && e.vulnerableTurns > 0 ? 2.9 * 1.5 : 2.9;
    next = applyDamageToEnemy(next, tIdx, leader, mult * relicMult, {
      ignoreArmor: true,
      forceCrit: true,
      isUnitUltimate: true,
      vfx: 'beam',
      skillName: unitName,
    });
  } else if (unitId === 'ophiuchus') {
    next = healParty(next, 0.3 * relicMult, true, leader.id, 0);
    dealAoe(1.9);
  } else if (unitId === 'seichou_chu_lover') {
    dealAoe(2.1);
    next = { ...next, ap: next.ap + 1 };
  } else if (unitId === 'charlotte_charlotte') {
    next = addPartyShield(next, Math.round(45 * relicMult), leader.id, 0, 0.5);
    if (next.status === 'ongoing') {
      next = {
        ...next,
        active: next.active.map((a) => (a.ko ? a : addEvadeToIdol(a))),
      };
      dealAoe(1.55);
    }
  } else if (unitId === 'decided') {
    const tIdx = getTargetEnemyIndex(next);
    next = applyDamageToEnemy(next, tIdx, leader, 3.1 * relicMult, {
      forceCrit: true,
      isUnitUltimate: true,
      vfx: 'aoe',
      skillName: unitName,
    });
    next = healParty(next, 0.18 * relicMult, true, leader.id, 1);
    next = gainCombatFunds(next, 45, 'Decided 组合必杀');
  } else if (unitId === 'aile') {
    dealMulti(3, 1.15);
    if (next.status === 'ongoing') {
      next = applyEnemyDebuff(next, 'all', { vuln: 2 });
    }
  } else if (unitId === 'otome_storm') {
    if (isPartialUnit) {
      dealAoe(1.85);
      next = { ...next, ap: next.ap + 1 };
    } else {
      dealAoe(2.65);
      next = { ...next, ap: next.ap + 3 };
    }
  } else if (unitId === 'team_8th') {
    if (isPartialUnit) {
      dealAoe(1.9, true);
      next = healParty(next, 0.18 * relicMult, true, leader.id, 1);
    } else {
      dealAoe(2.6, true);
      next = healParty(next, 0.35 * relicMult, true, leader.id, 1);
      next = addPartyShield(next, Math.round(40 * relicMult), leader.id, 1, 0.5);
    }
    next = interruptChargingEnemies(next, '被圣光打断·失衡');
  } else if (unitId === 'tristar_vision') {
    dealAoe(2.25);
    next = interruptChargingEnemies(next, '被三色协奏打断·失衡');
    next = { ...next, ap: next.ap + 1 };
  } else if (unitId === 'hanasakuya') {
    for (let i = 0; i < next.enemies.length; i += 1) {
      if (next.status !== 'ongoing') break;
      const e = next.enemies[i];
      const debuffBonus = e.vulnerableTurns > 0 || e.weakTurns > 0 ? 1.35 : 1.0;
      next = applyDamageToEnemy(next, i, leader, 2.1 * debuffBonus * relicMult, {
        ignoreArmor: true,
        forceCrit: true,
        isUnitUltimate: true,
        vfx: 'aoe',
        skillName: unitName,
      });
    }
    if (next.status === 'defeat') return next;
    next = healParty(next, 0.2 * relicMult, true, leader.id, 1);
    next = {
      ...next,
      active: next.active.map((a) => (a.ko ? a : addEvadeToIdol(a))),
    };
  } else if (unitId === 'tintme') {
    dealAoe(2.2, true);
    next = addPartyShield(next, Math.round(35 * relicMult), leader.id, 1, 0.5);
    next = addEncore(next, 25);
  } else if (unitId === 'escape') {
    const tIdx = getTargetEnemyIndex(next);
    next = applyDamageToEnemy(next, tIdx, leader, 3.1 * relicMult, {
      ignoreArmor: true,
      forceCrit: true,
      breakArmorFlat: Infinity,
      isUnitUltimate: true,
      vfx: 'beam',
      skillName: unitName,
    });
    if (next.status === 'ongoing' && tIdx !== -1 && next.enemies[tIdx]) {
      next = applyEnemyDebuff(next, [tIdx], { vuln: 2 });
    }
  } else if (unitId === 'cut_cut_cut') {
    dealMulti(3, 1.05);
    if (next.status === 'defeat') return next;
    next = { ...next, partyNextCrit: false };
    next = gainCombatFunds(next, 25, 'Cut. Cut. Cut. 必杀');
    if (next.status === 'defeat') return next;
    const suits = [0, 1, 2, 3].sort(() => Math.random() - 0.5).slice(0, 2);
    if (suits.includes(0)) {
      next = addPartyShield(next, 20, leader.id, 1, 0.5);
      if (next.status === 'defeat') return next;
    }
    if (suits.includes(1)) {
      next = gainCombatFunds(next, 25, 'Cut. Cut. Cut. ♦');
      if (next.status === 'defeat') return next;
    }
    if (suits.includes(2)) next = { ...next, partyNextCrit: true };
    if (suits.includes(3)) next = addEncore(next, 20);
  } else if (unitId === 'hello_your_angel') {
    next = healParty(next, 0.3 * relicMult, true, leader.id, 0);
    next = { ...next, resonanceTrack: next.resonanceTrack.filter((n) => n !== 'jam') };
    dealAoe(2.05);
  } else if (unitId === 'last_actress') {
    dealAoe(isPartialUnit ? 1.95 : 2.6, true, isPartialUnit ? 60 : Infinity);
  } else if (unitId === 'burning_girl') {
    dealAoe(isPartialUnit ? 1.95 : 2.55);
    next = applyEnemyDebuff(next, 'all', { vuln: isPartialUnit ? 1 : 2 });
  } else if (unitId === 'cleasky') {
    dealAoe(2.15, true);
    next = healParty(next, 0.2 * relicMult, true, leader.id, 1);
    next = addEncore(next, 15);
  } else if (unitId === 'understand_understand') {
    const tIdx = getTargetEnemyIndex(next);
    next = applyDamageToEnemy(next, tIdx, leader, 3.05 * relicMult, {
      ignoreArmor: true,
      forceCrit: true,
      isUnitUltimate: true,
      vfx: 'beam',
      skillName: unitName,
    });
    next = addPartyShield(next, Math.round(20 * relicMult), leader.id, 1, 0.5);
  } else if (unitId === 'mighty_sailors') {
    dealAoe(2.35, true, Infinity);
    if (next.status === 'ongoing') {
      next = interruptChargingEnemies(next, '被正义铁拳打断·失衡');
    }
  } else if (unitId === 'taurus') {
    dealAoe(2.15);
    if (next.status === 'defeat') return next;
    next = healParty(next, 0.22 * relicMult, true, leader.id, 1);
  }

  if (next.status === 'defeat') return next;
  next = {
    ...next,
    skillsUsedThisTurn: next.skillsUsedThisTurn + 1,
    partyNextCrit: unitId === 'cut_cut_cut' ? next.partyNextCrit : false,
  };

  if (next.relicIds.includes('tintme_picture_book')) {
    next = grantPermAtkToParty(next, 12);
  }
  if (getBenchIds(next).includes('iku')) {
    next = healParty(next, 0.1, true, undefined, 2);
    next = grantPermAtkToParty(next, 8);
  }

  return pushEvent(next, {
    kind: 'cutin',
    vfx: 'resonance',
    unitId,
    text: unitName,
    color: '#ffe15a',
  });
}

export function usePersonalBurst(state: BattleState, idolId: IdolId): BattleState {
  if (state.status !== 'ongoing' || state.difficulty !== 'million_mix' || state.encoreGauge < 50) {
    return state;
  }
  const idx = state.active.findIndex((i) => i.id === idolId && !i.ko);
  if (idx === -1) return state;
  if (state.turnFlags[`burst_${idolId}`]) return state;
  const actor = state.active[idx];
  const relicMult = state.relicIds.includes('platinum_mic') ? 1.35 : 1.0;
  let next: BattleState = {
    ...state,
    encoreGauge: state.encoreGauge - 50,
    ultimatesThisBattle: state.ultimatesThisBattle + 1,
    turnFlags: { ...state.turnFlags, [`burst_${idolId}`]: true },
  };
  const tIdx = getTargetEnemyIndex(next);
  const burstName = IDOL_MAP[idolId].mmBurstSkill.name;
  const dealAoe = (mult: number, ignoreArmor = false, forceCrit = true, isMultiHit = false, delayGroup = 0) => {
    for (let i = 0; i < next.enemies.length; i += 1) {
      if (next.status !== 'ongoing') break;
      const actorNow = next.active.find((a) => a.id === idolId && !a.ko) ?? actor;
      next = applyDamageToEnemy(next, i, actorNow, mult * relicMult, {
        ignoreArmor,
        forceCrit,
        isMultiHit,
        delayGroup,
        vfx: 'aoe',
        skillName: burstName,
      });
    }
  };
  const dealMulti = (hits: number, mult: number, ignoreArmor = false, vfx: VfxKind = 'slash') => {
    for (let s = 0; s < hits; s += 1) {
      const actorNow = next.active.find((a) => a.id === idolId && !a.ko);
      if (next.status !== 'ongoing' || !actorNow) break;
      next = applyDamageToEnemy(next, getTargetEnemyIndex(next), actorNow, mult * relicMult, {
        ignoreArmor,
        forceCrit: true,
        isMultiHit: true,
        delayGroup: s % 2,
        vfx,
        skillName: burstName,
      });
    }
    if (next.status !== 'defeat') {
      next = triggerBurningGirlStack(next);
    }
  };

  if (idolId === 'kaori' || idolId === 'matsuri') {
    next = healParty(next, 0.35 * relicMult, true, idolId, 0);
    if (idolId === 'kaori') next = { ...next, ap: next.ap + 2 };
    if (idolId === 'matsuri') {
      next = { ...next, resonanceTrack: next.resonanceTrack.filter((n) => n !== 'jam') };
    }
  } else if (idolId === 'mirai') {
    const princessAllies = next.active.filter((a) => !a.ko && IDOL_MAP[a.id].camp === 'princess');
    let hadFollowUp = false;
    for (const ally of princessAllies) {
      if (next.status !== 'ongoing') break;
      const liveAlly = next.active.find((a) => a.id === ally.id && !a.ko);
      if (!liveAlly) continue;
      const isFollow = ally.id !== 'mirai';
      if (isFollow) hadFollowUp = true;
      next = applyDamageToEnemy(next, getTargetEnemyIndex(next), liveAlly, 1.15 * relicMult, {
        forceCrit: true,
        vfx: 'slash',
        skillName: burstName,
        isFollowUp: isFollow,
      });
    }
    if (next.status === 'defeat') return next;
    if (hadFollowUp) {
      next = triggerBurningGirlStack(next);
    }
  } else if (idolId === 'yuriko') {
    dealAoe(2.2);
  } else if (idolId === 'emily') {
    dealMulti(4, 0.68, true, 'beam');
    if (next.status === 'defeat') return next;
    next = { ...next, ap: next.ap + 1 };
  } else if (idolId === 'shizuka') {
    const mult = 1.75 * (1 + actor.swordStacks * 0.35) * relicMult;
    next = applyDamageToEnemy(next, tIdx, actor, mult, {
      ignoreArmor: true,
      forceCrit: true,
      vfx: 'aoe',
      skillName: burstName,
    });
  } else if (idolId === 'julia') {
    dealAoe(1.4 + next.skillsUsedThisTurn * 0.45);
  } else if (idolId === 'tsumugi') {
    const mult = 1.55 * (1 + actor.marks * 0.45) * relicMult;
    next = applyDamageToEnemy(next, tIdx, actor, mult, {
      ignoreArmor: true,
      forceCrit: true,
      vfx: 'aoe',
      skillName: burstName,
    });
  } else if (idolId === 'mizuki') {
    next = applyDamageToEnemy(next, tIdx, actor, 1.8 * relicMult, {
      ignoreArmor: next.activeUnitIds.includes('aile'),
      forceCrit: true,
      vfx: 'beam',
      skillName: burstName,
    });
    if (next.status === 'defeat') return next;
    next = addPartyShield(next, 22, 'mizuki', 1, 0.5);
    if (next.status === 'defeat') return next;
    next = gainCombatFunds(next, 25, '真壁瑞希个人爆发');
    if (next.status === 'defeat') return next;
    next = addEncore(next, 20);
  } else if (idolId === 'tsubasa') {
    dealMulti(3, 1.05);
  } else if (idolId === 'anna') {
    next = {
      ...next,
      active: next.active.map((a, i) => (i === idx ? { ...a, vividOn: true } : a)),
    };
    dealMulti(2, 1.35, true);
  } else if (idolId === 'konomi') {
    const effectivePool =
      next.fundsSnapshot +
      Math.round(next.spentGoldSnapshot * (actor.stars >= 3 ? 0.6 : 0.3));
    const goldPct = Math.min(4.8, Math.floor(effectivePool / 25) * 0.24);
    dealAoe(1.45 * (1 + goldPct));
  } else if (idolId === 'kotoha') {
    dealAoe(2.05, true);
    next = healParty(next, 0.2 * relicMult, true, 'kotoha', 1);
    next = applyTempAtkBuff(next, 'all', 20, 2);
  } else if (idolId === 'iku') {
    next = healParty(next, 0.25 * relicMult, true, 'iku', 0);
    next = addPartyShield(next, Math.round(25 * relicMult), 'iku', 0, 0.5);
    next = { ...next, resonanceTrack: next.resonanceTrack.filter((n) => n !== 'jam') };
    dealAoe(1.85);
  } else if (idolId === 'umi') {
    dealMulti(3, 0.95, true);
    if (next.status === 'defeat') return next;
    next = healSingleIdol(next, 'umi', 0.2 * relicMult, 'umi', 0, 1);
    next = {
      ...next,
      active: next.active.map((a) => (a.ko ? a : addEvadeToIdol(a))),
    };
    next = applyTempAtkBuff(next, 'all', 25, 2);
  } else if (idolId === 'megumi') {
    next = applyDamageToEnemy(next, tIdx, actor, 2.25 * relicMult, {
      ignoreArmor: true,
      forceCrit: true,
      vfx: 'beam',
      skillName: burstName,
    });
    const allyIds = next.active.filter((a) => !a.ko && a.id !== 'megumi').slice(0, 2).map((a) => a.id);
    for (const allyId of allyIds) {
      if (next.status !== 'ongoing') break;
      const liveAlly = next.active.find((a) => a.id === allyId && !a.ko);
      if (!liveAlly) continue;
      next = runCoopFollowUp(next, getTargetEnemyIndex(next), liveAlly, 0.9 * relicMult, {
        forceCrit: true,
        vfx: 'slash',
        skillName: '苍穹协同追击',
      });
    }
  } else if (idolId === 'tomoka') {
    next = healParty(next, 0.3 * relicMult, true, 'tomoka', 0);
    next = addPartyShield(next, Math.round(30 * relicMult), 'tomoka', 0, 0.5);
    if (next.status === 'ongoing') {
      next = applyEnemyDebuff(next, 'all', { vuln: 2, weak: 2 });
      dealAoe(1.75, true, false);
    }
  } else if (idolId === 'momoko') {
    const target = tIdx !== -1 ? next.enemies[tIdx] : undefined;
    const bossMult = target && (target.tier === 'elite' || target.tier === 'boss') ? 1.4 : 1.0;
    next = applyDamageToEnemy(next, tIdx, actor, 2.55 * bossMult * relicMult, {
      ignoreArmor: true,
      forceCrit: true,
      vfx: 'beam',
      skillName: burstName,
    });
    if (next.status === 'defeat') return next;
    next = addPartyShield(next, Math.round(20 * relicMult), 'momoko', 1, 0.5);
  } else if (idolId === 'elena') {
    dealAoe(1.95);
    if (next.status === 'defeat') return next;
    next = {
      ...next,
      ap: next.ap + 2,
      active: next.active.map((a) => (a.ko ? a : addEvadeToIdol(a))),
    };
  } else if (idolId === 'tamaki') {
    dealAoe(0.95, false, true, true, 0);
    if (next.status === 'ongoing' && next.active.some((a) => a.id === idolId && !a.ko)) {
      dealAoe(0.95, false, true, true, 1);
    }
    if (next.status === 'defeat') return next;
    next = triggerBurningGirlStack(next);
    if (next.status === 'ongoing') {
      next = applyEnemyDebuff(next, 'all', { vuln: 2 });
    }
    if (next.status === 'defeat') return next;
    next = gainCombatFunds(next, 35, '大神环个人爆发');
    if (next.status === 'defeat') return next;
    next = { ...next, ap: next.ap + 1 };
  } else if (idolId === 'miya') {
    next = healParty(next, 0.25 * relicMult, true, 'miya', 0);
    next = addPartyShield(next, Math.round(32 * relicMult), 'miya', 0, 0.5);
    if (next.status === 'ongoing') {
      next = applyEnemyDebuff(next, 'all', { vuln: 2, weak: 2 });
      dealAoe(1.95, true);
    }
  }

  if (next.status === 'defeat') return next;

  if (idolId !== 'kaori' && idolId !== 'matsuri') {
    const clearBurstFlags = (a: BattleIdolState) =>
      a.id === idolId
        ? {
            ...a,
            nextCritGuaranteed: false,
            nextSkillCritBonus: 0,
            swappedSkillBoostReady: false,
            elenaSwapBoostReady: false,
          }
        : a;
    next = {
      ...next,
      partyNextCrit: false,
      skillsUsedThisTurn: next.skillsUsedThisTurn + 1,
      active: next.active.map(clearBurstFlags),
      bench: next.bench.map(clearBurstFlags),
    };
  }

  if (next.relicIds.includes('tintme_picture_book')) {
    next = grantPermAtkToParty(next, 12);
  }

  next = pushEvent(next, {
    kind: 'status',
    vfx: 'buff',
    targetIdolId: idolId,
    text: `${burstName}！`,
    color: IDOL_MAP[idolId].imageColor,
  });
  return pushLog(next, 'player', `⚡ ${IDOL_MAP[idolId].name} 发动个人爆发「${burstName}」`, '#ffd84d');
}

function hitSingleActiveIdol(
  state: BattleState,
  targetIdx: number,
  rawPower: number,
  sourceEnemyUid?: string,
  attackLabel?: string,
  shieldPierceRatio = 0,
  isEnemyTurn = true,
): BattleState {
  const target = state.active[targetIdx];
  if (!target || target.ko) return state;

  const enemyName =
    state.enemies.find((e) => e.uid === sourceEnemyUid)?.name ?? '敌方';

  if (target.evadeCharges > 0) {
    const overflowStacks = target.evadeBonusStacks;
    const active = state.active.map((a, idx) =>
      idx === targetIdx
        ? { ...a, evadeCharges: a.evadeCharges - 1, evadeBonusStacks: 0 }
        : a,
    );
    const evadeText =
      overflowStacks > 0 ? `灵巧闪避！(反击+${overflowStacks * 35}%)` : '灵巧闪避！';
    let next = pushEvent(
      { ...state, active },
      {
        kind: 'status',
        vfx: 'enemy_attack',
        targetIdolId: target.id,
        sourceEnemyUid,
        text: evadeText,
        color: '#4cb5ff',
      },
    );
    next = pushLog(
      next,
      'enemy',
      `${enemyName}「${attackLabel ?? '攻击'}」被 ${IDOL_MAP[target.id].name} 灵巧闪避${overflowStacks > 0 ? `（溢出灵巧反击增伤 +${overflowStacks * 35}%）` : ''}！`,
      '#4cb5ff',
    );

    // Evade counter-attack!
    if (sourceEnemyUid && next.status === 'ongoing') {
      const srcIdx = next.enemies.findIndex((e) => e.uid === sourceEnemyUid && e.hp > 0);
      if (srcIdx !== -1) {
        next = runCoopFollowUp(next, srcIdx, target, 0.55 * (1 + overflowStacks * 0.35), {
          ignoreArmor: true,
          forceCrit: target.id === 'emily' && target.stars >= 3,
          vfx: 'slash',
          delayGroup: 1,
          skillName: '灵巧反击',
          isEnemyTurn,
        });
      }
    }
    if (next.status === 'defeat') return next;
    next = grantHanasakuyaMark(next);
    next = triggerHanasakuyaFan(next, isEnemyTurn, target.id);
    next = triggerUmiStar3(next, isEnemyTurn);
    next = triggerElenaStar3(next, isEnemyTurn);
    return next;
  }

  const benchIds = getBenchIds(state);
  const kotohaReduce = benchIds.includes('kotoha') ? 0.88 : 1.0;
  const defReduce = Math.min(0.35, target.def * 0.012);
  const dmgAfterDef = Math.max(2, Math.round(rawPower * kotohaReduce * (1 - defReduce)));
  const pierceDmg =
    shieldPierceRatio > 0 && target.shield > 0 ? Math.round(dmgAfterDef * shieldPierceRatio) : 0;
  const blockableDmg = dmgAfterDef - pierceDmg;
  const shieldAbsorb = Math.min(target.shield, blockableDmg);
  const hpLoss = pierceDmg + (blockableDmg - shieldAbsorb);
  const nextHp = Math.max(0, target.hp - hpLoss);
  const pCardSaved =
    nextHp <= 0 && state.relicIds.includes('p_business_card') && !state.pCardSaveUsed;
  const finalHp = pCardSaved ? Math.min(target.maxHp, 76) : nextHp;
  const finalShield = target.shield - shieldAbsorb + (pCardSaved ? 39 : 0);

  let active = state.active.map((a, idx) =>
    idx === targetIdx
      ? {
          ...a,
          shield: finalShield,
          hp: finalHp,
          ko: finalHp <= 0,
          weakTurns: finalHp <= 0 ? 0 : a.weakTurns,
        }
      : a,
  );
  let bench = [...state.bench];

  let next = pushEvent(
    { ...state, active, bench, pCardSaveUsed: state.pCardSaveUsed || pCardSaved },
    {
      kind: 'damage',
      vfx: 'enemy_attack',
      sourceEnemyUid,
      targetIdolId: target.id,
      text: hpLoss > 0 ? `-${hpLoss}` : '护盾格挡',
      color: hpLoss > 0 ? '#ff4d6d' : '#6be0ff',
    },
  );

  const shieldMsg = shieldAbsorb > 0 ? `（护盾抵挡 ${shieldAbsorb}）` : '';
  const pierceMsg = pierceDmg > 0 ? `（穿盾 ${pierceDmg}）` : '';
  next = pushLog(
    next,
    'enemy',
    `${enemyName}「${attackLabel ?? '攻击'}」→ ${IDOL_MAP[target.id].name} -${hpLoss} HP${shieldMsg}${pierceMsg}`,
    '#ff6b8b',
  );
  if (hpLoss > 0) {
    next = checkLuckyNumber(next, hpLoss, sourceEnemyUid, target.id);
  }

  if (pCardSaved) {
    next = pushEvent(next, {
      kind: 'bubble',
      actorId: target.id,
      text: '交给制作人吧！',
      color: '#ffe15a',
    });
    next = pushEvent(next, {
      kind: 'status',
      vfx: 'shield',
      targetIdolId: target.id,
      delayGroup: 1,
      text: '名片护体 76HP/+39盾',
      color: '#ffe15a',
    });
    next = pushLog(
      next,
      'system',
      `【制作人的名片】挡下致命一击！${IDOL_MAP[target.id].name} 保留 ${finalHp} 点生命并获得 +39 护盾！`,
      '#ffe15a',
    );
  } else if (nextHp <= 0) {
    next = pushEvent(next, {
      kind: 'ko',
      targetIdolId: target.id,
      text: `${IDOL_MAP[target.id].name} 体力耗尽！`,
      color: '#ff4d6d',
    });
    next = pushLog(next, 'system', `${IDOL_MAP[target.id].name} 体力耗尽！`, '#ff4d6d');

    const livingBenchIdx = next.bench.findIndex((b) => !b.ko);
    if (livingBenchIdx !== -1) {
      const sub = { ...next.bench[livingBenchIdx] };
      const koIdol = next.active[targetIdx];
      active = next.active.map((a, i) => (i === targetIdx ? sub : a));
      bench = next.bench.map((b, i) => (i === livingBenchIdx ? koIdol : b));
      next = pushEvent(
        { ...next, active, bench },
        {
          kind: 'swap',
          vfx: 'buff',
          targetIdolId: sub.id,
          text: `${IDOL_MAP[sub.id].name} 替补顶上！`,
          color: '#6be0ff',
        },
      );
      next = pushLog(next, 'system', `后援席 ${IDOL_MAP[sub.id].name} 自动紧急替补上场！`, '#6be0ff');
    }
  }
  if (next.active.every((a) => a.ko) && next.bench.every((b) => b.ko)) {
    return { ...next, status: 'defeat' };
  }
  return next;
}

function isSourceEnemyAlive(state: BattleState, sourceEnemyUid: string): boolean {
  return state.enemies.some((e) => e.uid === sourceEnemyUid && e.hp > 0);
}

function hitActiveParty(
  state: BattleState,
  rawPower: number,
  hits: number,
  sourceEnemyUid: string,
  attackLabel: string,
  shieldPierceRatio = 0,
  isEnemyTurn = true,
): BattleState {
  let next = state;
  for (let h = 0; h < hits && next.status === 'ongoing' && isSourceEnemyAlive(next, sourceEnemyUid); h += 1) {
    for (let ai = 0; ai < next.active.length && next.status === 'ongoing' && isSourceEnemyAlive(next, sourceEnemyUid); ai += 1) {
      if (!next.active[ai].ko) {
        next = hitSingleActiveIdol(next, ai, rawPower, sourceEnemyUid, attackLabel, shieldPierceRatio, isEnemyTurn);
      }
    }
  }
  return next;
}

function hitFrontline(
  state: BattleState,
  rawPower: number,
  hits: number,
  sourceEnemyUid: string,
  attackLabel: string,
  shieldPierceRatio = 0,
): BattleState {
  let next = state;
  for (let h = 0; h < hits && next.status === 'ongoing' && isSourceEnemyAlive(next, sourceEnemyUid); h += 1) {
    const frontIdx = next.active.findIndex((a) => !a.ko);
    if (frontIdx === -1) break;
    next = hitSingleActiveIdol(next, frontIdx, rawPower, sourceEnemyUid, attackLabel, shieldPierceRatio);
  }
  return next;
}

/**
 * Executes a single enemy's turn step sequentially (enables animated enemy turn playback in UI).
 */
export function executeEnemyStep(state: BattleState, enemyIdx: number): BattleState {
  if (state.status !== 'ongoing') return state;
  const enemy = state.enemies[enemyIdx];
  if (!enemy || enemy.hp <= 0) return state;
  if (state.active.every((a) => a.ko) && state.bench.every((b) => b.ko)) {
    return { ...state, status: 'defeat' };
  }

  let next: BattleState = { ...state };
  const cfg = ENEMY_MAP[enemy.configId];
  const dmgScale =
    (enemy.weakTurns > 0 ? 0.72 : 1.0) *
    (state.relicIds.includes('twins_prank_spring') ? 1.18 : 1.0) *
    getBossPhaseDmgMult(enemy);
  const intent = enemy.currentIntent;
  const hits = intent.hits ?? 1;
  const pierce = intent.shieldPierceRatio ?? 0;

  // Emit overhead enemy battle line
  const quotePool = enemy.isRainbowRare
    ? ['チュパ☆（亮晶晶的宝物可不会交出去！）', '虹光闪烁！快抓不住啦！', 'チュパパ～♪']
    : cfg.battleLines;
  const quote = quotePool[(next.turn + enemyIdx) % quotePool.length];
  if (quote) {
    next = pushEvent(next, {
      kind: 'bubble',
      sourceEnemyUid: enemy.uid,
      text: quote,
      color: enemy.isRainbowRare ? '#ffe15a' : '#ff6b8b',
    });
  }

  if (intent.type === 'escape') {
    next = {
      ...next,
      enemies: next.enemies.map((e, i) => (i === enemyIdx ? { ...e, hp: 0, escaped: true } : e)),
    };
    next = pushEvent(next, {
      kind: 'bubble',
      sourceEnemyUid: enemy.uid,
      text: 'チュパパ～！（溜之大吉♪）',
      color: '#fbbf24',
    });
    next = pushEvent(next, {
      kind: 'status',
      vfx: 'buff',
      sourceEnemyUid: enemy.uid,
      text: '溜之大吉！',
      color: '#fbbf24',
    });
    next = pushLog(next, 'enemy', `${enemy.name} 抱着战利品溜之大吉了！`, '#fbbf24');
    next = refreshSelectedEnemy(next);
    return checkBattleVictory(next);
  }

  if (intent.type === 'stunned') {
    next = pushEvent(next, {
      kind: 'status',
      vfx: 'buff',
      sourceEnemyUid: enemy.uid,
      text: '姿态崩解跳过！',
      color: '#ffe15a',
    });
    next = pushLog(next, 'enemy', `${enemy.name} 处于失衡破防状态，本回合无法行动！`, '#ffe15a');
  } else if (intent.type === 'charged_ult' && enemy.configId === 'boss_million_phantom' && enemy.phase >= 3) {
    const power = Math.round((intent.power ?? enemy.atk * 1.8) * 0.72 * dmgScale);
    next = pushEvent(next, {
      kind: 'status',
      vfx: 'enemy_aoe',
      sourceEnemyUid: enemy.uid,
      text: hits > 1 ? `终焉全体毁灭波 ×${hits}！` : '终焉全体毁灭波！',
      color: '#ff4d7d',
    });
    next = hitActiveParty(next, power, hits, enemy.uid, intent.label, pierce);
  } else if (intent.type === 'attack' || intent.type === 'charged_ult') {
    next = hitFrontline(next, Math.round((intent.power ?? enemy.atk) * dmgScale), hits, enemy.uid, intent.label, pierce);
  } else if (intent.type === 'debuff') {
    const frontIdol = next.active.find((a) => !a.ko);
    const preEvade = frontIdol?.evadeCharges ?? 0;
    next = hitFrontline(next, Math.round((intent.power ?? enemy.atk) * dmgScale), hits, enemy.uid, intent.label, pierce);
    if (next.status === 'ongoing' && isSourceEnemyAlive(next, enemy.uid) && frontIdol) {
      const afterFront = next.active.find((a) => a.id === frontIdol.id && !a.ko);
      if (afterFront && afterFront.evadeCharges >= preEvade) {
        next = {
          ...next,
          active: next.active.map((a) =>
            a.id === afterFront.id ? { ...a, weakTurns: a.weakTurns + 2 } : a,
          ),
        };
        next = pushEvent(next, {
          kind: 'status',
          sourceEnemyUid: enemy.uid,
          targetIdolId: afterFront.id,
          delayGroup: 1,
          text: '虚弱 -28%攻',
          color: '#c084fc',
        });
        next = pushLog(
          next,
          'enemy',
          `${enemy.name}「${intent.label}」威吓生效 → ${IDOL_MAP[afterFront.id].name} 陷入虚弱（下回合攻击 -28%）！`,
          '#c084fc',
        );
      }
    }
  } else if (intent.type === 'backline_attack') {
    const liveIndices = next.active.map((a, i) => (a.ko ? -1 : i)).filter((i) => i !== -1);
    if (liveIndices.length > 0) {
      next = hitSingleActiveIdol(
        next,
        liveIndices[liveIndices.length - 1],
        Math.round((intent.power ?? enemy.atk) * dmgScale),
        enemy.uid,
        intent.label,
      );
    }
  } else if (intent.type === 'aoe_attack') {
    const power = Math.round((intent.power ?? enemy.atk * 0.7) * dmgScale);
    next = pushEvent(next, {
      kind: 'status',
      vfx: 'enemy_aoe',
      sourceEnemyUid: enemy.uid,
      text: hits > 1 ? `${intent.label} ×${hits}` : intent.label,
      color: '#ff4d7d',
    });
    next = hitActiveParty(next, power, hits, enemy.uid, intent.label, pierce);
  } else if (intent.type === 'armor') {
    const armGain = intent.armor ?? 22;
    next = {
      ...next,
      enemies: next.enemies.map((e, i) => (i === enemyIdx ? { ...e, armor: e.armor + armGain } : e)),
    };
    next = pushEvent(next, {
      kind: 'shield',
      vfx: 'shield',
      sourceEnemyUid: enemy.uid,
      text: `+${armGain} 护盾`,
      color: '#8cc8ff',
    });
    next = pushLog(next, 'enemy', `${enemy.name} 发动「${intent.label}」→ 自身获得 +${armGain} 护盾`, '#8cc8ff');
    if (intent.power && intent.power > 0 && next.status === 'ongoing') {
      next = hitFrontline(next, Math.round(intent.power * dmgScale), hits, enemy.uid, intent.label, pierce);
    }
  } else if (intent.type === 'charge') {
    const chargeBarrier =
      enemy.interruptCount >= 1 ? 0 : Math.max(18, Math.round(enemy.maxHp * 0.06));
    if (chargeBarrier > 0) {
      next = {
        ...next,
        enemies: next.enemies.map((e, i) => (i === enemyIdx ? { ...e, armor: e.armor + chargeBarrier } : e)),
      };
    }
    next = pushEvent(next, {
      kind: 'status',
      vfx: 'buff',
      sourceEnemyUid: enemy.uid,
      text: chargeBarrier > 0 ? `蓄力大招 (+${chargeBarrier}盾)` : '蓄力大招！',
      color: '#ffe15a',
    });
    next = pushLog(
      next,
      'enemy',
      chargeBarrier > 0 ? `${enemy.name} 进入蓄力，获得 +${chargeBarrier} 护盾` : `${enemy.name} 完成终极蓄力！`,
      '#ffe15a',
    );
    if (
      next.difficulty === 'million_mix' &&
      next.act >= 2 &&
      (enemy.tier === 'elite' || enemy.tier === 'boss') &&
      next.resonanceTrack.length < 3
    ) {
      next = { ...next, resonanceTrack: [...next.resonanceTrack, 'jam'] };
      next = pushLog(next, 'enemy', `${enemy.name} 蓄力威压向共鸣轨注入了 1 枚「杂音格」！`, '#ff5c7c');
    }
  } else if (intent.type === 'noise_jam') {
    const power = Math.round((intent.power ?? enemy.atk * 0.75) * dmgScale);
    if (enemy.configId === 'boss_million_phantom' && enemy.phase >= 2) {
      next = hitActiveParty(next, Math.round(power * 0.65), 1, enemy.uid, intent.label, pierce);
    } else {
      next = hitFrontline(next, power, 1, enemy.uid, intent.label, pierce);
    }
    if (next.status === 'ongoing' && isSourceEnemyAlive(next, enemy.uid) && next.resonanceTrack.length < 3) {
      next = { ...next, resonanceTrack: [...next.resonanceTrack, 'jam'] };
      next = pushLog(next, 'enemy', `${enemy.name} 向旋律共鸣轨注入了 1 枚「杂音格」！`, '#ff5c7c');
    }
  }

  if (next.status !== 'ongoing' || !isSourceEnemyAlive(next, enemy.uid)) return next;

  const intentPool = enemy.customIntents ?? cfg.intents;
  const nextIdx = (enemy.intentIndex + 1) % intentPool.length;
  const nextRawIntent = intentPool[nextIdx];
  const earlyChargeBarrier =
    nextRawIntent.type === 'charge' && enemy.interruptCount >= 1
      ? Math.max(18, Math.round(enemy.maxHp * 0.06))
      : 0;
  next = {
    ...next,
    enemies: next.enemies.map((e, i) =>
      i === enemyIdx
        ? {
            ...e,
            intentIndex: nextIdx,
            currentIntent: enemy.customIntents
              ? nextRawIntent
              : scaleEnemyIntent(nextRawIntent, enemy.configId, next.difficulty, next.act),
            armor: e.armor + earlyChargeBarrier,
            chargeInterruptHits:
              enemy.currentIntent.type === 'charge' && nextRawIntent.type === 'charged_ult'
                ? e.chargeInterruptHits
                : 0,
            vulnerableTurns: Math.max(0, e.vulnerableTurns - 1),
            weakTurns: Math.max(0, e.weakTurns - 1),
          }
        : e,
    ),
  };
  if (earlyChargeBarrier > 0) {
    next = pushLog(
      next,
      'enemy',
      `${enemy.name} 蓄力护盾提前展开 (+${earlyChargeBarrier} 盾)，打断抗性生效！`,
      '#ffe15a',
    );
  }

  return next;
}

export function beginNextPlayerTurn(state: BattleState): BattleState {
  if (state.status !== 'ongoing') return state;
  const benchIds = getBenchIds(state);
  let benchHealPct = 0.08;
  if (state.campCounts.angel >= 4) benchHealPct *= 2;
  if (benchIds.includes('kaori')) benchHealPct += 0.1;
  if (state.relicIds.includes('misaki_sewing_machine')) benchHealPct += 0.06;
  if (state.activeUnitIds.includes('ophiuchus')) benchHealPct *= 1.2;

  const shieldKeepRatio = state.relicIds.includes('tomoka_sky_fan')
    ? 0.8
    : Math.min(0.8, (state.activeUnitIds.includes('ophiuchus') ? 0.58 : 0.5) + (benchIds.includes('miya') ? 0.35 : 0));

  const bench = state.bench.map((b) => {
    if (b.ko) return b;
    const udonBonus = benchIds.includes('shizuka') && IDOL_MAP[b.id].specialty === 'vocal' ? 10 : 0;
    const nextTempTurns = Math.max(0, b.tempAtkBuffTurns - 1);
    return {
      ...b,
      hp: Math.min(b.maxHp, b.hp + Math.round(b.maxHp * benchHealPct)),
      atkBuffPct: Math.min(120, b.atkBuffPct + udonBonus),
      shield: Math.floor(b.shield * shieldKeepRatio),
      tempAtkBuffTurns: nextTempTurns,
      tempAtkBuffPct: nextTempTurns > 0 ? b.tempAtkBuffPct : 0,
      weakTurns: Math.max(0, b.weakTurns - 1),
      swappedSkillBoostReady: false,
      elenaSwapBoostReady: false,
    };
  });

  let workingState: BattleState = { ...state, bench };
  if (benchIds.includes('tomoka')) {
    workingState = healSingleIdol(workingState, 'lowest', 0.08, 'tomoka', 0, 1);
  }

  const frontIdx = workingState.active.findIndex((a) => !a.ko);
  const active = workingState.active.map((a, idx) => {
    if (a.ko) return a;
    const udonBonus = benchIds.includes('shizuka') && IDOL_MAP[a.id].specialty === 'vocal' ? 10 : 0;
    const decayedShield = Math.floor(a.shield * shieldKeepRatio);
    const hairpinShield = idx === frontIdx && workingState.relicIds.includes('mirai_hairpin') ? scaleShield(workingState, 14) : 0;
    const kotohaShield = idx === frontIdx && benchIds.includes('kotoha') ? scaleShield(workingState, 16) : 0;
    const nextTempTurns = Math.max(0, a.tempAtkBuffTurns - 1);
    return {
      ...a,
      atkBuffPct: Math.min(120, a.atkBuffPct + udonBonus),
      tempAtkBuffTurns: nextTempTurns,
      tempAtkBuffPct: nextTempTurns > 0 ? a.tempAtkBuffPct : 0,
      weakTurns: Math.max(0, a.weakTurns - 1),
      shield: decayedShield + hairpinShield + kotohaShield,
      swappedSkillBoostReady: false,
      elenaSwapBoostReady: false,
    };
  });

  const nextTurn = workingState.turn + 1;
  const handheldProcs = workingState.relicIds.includes('anna_handheld') && nextTurn % 2 === 0;
  const nextAp = workingState.maxAp + (handheldProcs ? 1 : 0) + workingState.pendingNextTurnAp;

  let next: BattleState = {
    ...workingState,
    turn: nextTurn,
    ap: nextAp,
    skillsUsedThisTurn: 0,
    firstCheapSkillUsed: false,
    turnFlags: {},
    stepStoolRefundUsed: false,
    liftApUsed: false,
    kaoriApRefundUsed: false,
    daRefundUsed: false,
    hanasakuyaMarkGainThisTurn: 0,
    megumiHeartyCountThisTurn: 0,
    nextFollowUpBonusPct: 0,
    turnCritBonus: workingState.pendingNextTurnCritBonus,
    pendingNextTurnAp: 0,
    pendingNextTurnCritBonus: 0,
    active,
    bench,
  };
  if (handheldProcs) {
    next = addEncore(next, 8);
  }
  return pushLog(
    next,
    'system',
    `第 ${nextTurn} 回合开始 · AP ${nextAp}${handheldProcs ? '（杏奈掌机 +1 AP & +8% Encore）' : ''}`,
    '#9ca3ff',
  );
}

export function endPlayerTurn(state: BattleState): BattleState {
  if (state.status !== 'ongoing') return state;
  let next: BattleState = { ...state };
  for (let ei = 0; ei < next.enemies.length; ei += 1) {
    next = executeEnemyStep(next, ei);
    if (next.status !== 'ongoing') return next;
  }
  return beginNextPlayerTurn(next);
}

export function applyPostBattleToRoster(run: RunState, battle: BattleState): RunState {
  const baseHeal = run.difficulty === 'million_mix' ? 0.1 : 0.15;
  const healRatio = baseHeal + (run.relicIds.includes('stamina_candy') ? 0.14 : 0);
  const reviveRatio = Math.max(0.2, healRatio);
  const nextRoster = { ...run.roster };

  for (const battleIdol of [...battle.active, ...battle.bench]) {
    const entry = nextRoster[battleIdol.id];
    if (!entry) continue;
    const maxHp = battleIdol.maxHp;
    const restored = battleIdol.ko
      ? Math.round(maxHp * reviveRatio)
      : Math.min(maxHp, battleIdol.hp + Math.round(maxHp * healRatio));
    nextRoster[battleIdol.id] = {
      ...entry,
      maxHp,
      hp: Math.max(1, restored),
    };
  }

  const defeatedEnemies = battle.enemies.filter((e) => !e.escaped);
  let goldEarned = defeatedEnemies.reduce((sum, e) => sum + ENEMY_MAP[e.configId].goldReward, 0);
  if (battle.campCounts.angel >= 2) goldEarned = Math.round(goldEarned * 1.25);
  if (run.forecastId === 'forecast_gold_rush') goldEarned = Math.round(goldEarned * 1.3);
  if (run.relicIds.includes('kotori_tea')) goldEarned += 15;
  if (battle.bench.some((b) => !b.ko && b.id === 'tamaki')) goldEarned += 20;

  return {
    ...run,
    roster: nextRoster,
    activeOrder: battle.active.map((a) => a.id),
    benchOrder: battle.bench.map((b) => b.id),
    pocketCards: [...battle.pocketCards].slice(0, MAX_POCKET_CARDS),
    defeatedEnemyIds: [...new Set([...(run.defeatedEnemyIds ?? []), ...defeatedEnemies.map((e) => e.configId)])],
    triggeredUnitIds: [...new Set([...(run.triggeredUnitIds ?? []), ...battle.activeUnitIds])],
    funds: battle.fundsSnapshot + goldEarned,
    stats: {
      battlesWon: run.stats.battlesWon + 1,
      totalTurns: run.stats.totalTurns + battle.turn,
      enemiesDefeated: run.stats.enemiesDefeated + defeatedEnemies.length,
      resonancesTriggered: run.stats.resonancesTriggered + battle.resonancesThisBattle,
      ultimatesUsed: run.stats.ultimatesUsed + battle.ultimatesThisBattle,
    },
    updatedAt: Date.now(),
  };
}
