import { CARD_MAP } from '../data/cards';
import { ENEMY_MAP } from '../data/enemies';
import { IDOL_MAP } from '../data/idols';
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
    hp = Math.max(1, Math.round(hp * 0.88));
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
    nextCritGuaranteed: false,
    evadeCharges: 0,
    swappedSkillBoostReady: false,
    annaSwitchedThisBattle: false,
    ko: hp <= 0,
  };
}

function getEnemyDifficultyMultipliers(
  act: 1 | 2 | 3 | 4,
  difficulty: Difficulty,
): { hpMult: number; atkMult: number; armorMult: number } {
  if (difficulty !== 'million_mix') {
    return { hpMult: 1.0, atkMult: 1.0, armorMult: 1.0 };
  }
  if (act === 1) return { hpMult: 1.2, atkMult: 1.15, armorMult: 1.15 };
  if (act === 2) return { hpMult: 1.24, atkMult: 1.19, armorMult: 1.2 };
  if (act === 3) return { hpMult: 1.35, atkMult: 1.29, armorMult: 1.25 };
  return { hpMult: 1.31, atkMult: 1.27, armorMult: 1.2 };
}

function scaleEnemyIntent(
  raw: EnemyIntentConfig,
  enemyId: EnemyId,
  difficulty: Difficulty,
): EnemyIntentConfig {
  const cfg = ENEMY_MAP[enemyId];
  const { atkMult, armorMult } = getEnemyDifficultyMultipliers(cfg.act, difficulty);
  return {
    ...raw,
    ...(raw.power !== undefined ? { power: Math.round(raw.power * atkMult) } : {}),
    ...(raw.armor !== undefined ? { armor: Math.round(raw.armor * armorMult) } : {}),
  };
}

export function getScaledEnemyPreview(
  enemyId: EnemyId,
  difficulty: Difficulty,
): {
  maxHp: number;
  atk: number;
  armorStart: number;
  intents: EnemyIntentConfig[];
} {
  const cfg = ENEMY_MAP[enemyId];
  const { hpMult, atkMult, armorMult } = getEnemyDifficultyMultipliers(cfg.act, difficulty);
  return {
    maxHp: Math.round(cfg.maxHp * hpMult),
    atk: Math.round(cfg.atk * atkMult),
    armorStart: Math.round(cfg.armorStart * armorMult),
    intents: cfg.intents.map((it) => scaleEnemyIntent(it, enemyId, difficulty)),
  };
}

function makeBattleEnemy(enemyId: EnemyId, idx: number, difficulty: Difficulty): BattleEnemyState {
  const cfg = ENEMY_MAP[enemyId];
  const { hpMult, atkMult, armorMult } = getEnemyDifficultyMultipliers(cfg.act, difficulty);
  const maxHp = Math.round(cfg.maxHp * hpMult);
  const atk = Math.round(cfg.atk * atkMult);
  const armor = Math.round(cfg.armorStart * armorMult);

  return {
    uid: `${enemyId}_${idx}`,
    configId: enemyId,
    name: cfg.name,
    tier: cfg.tier,
    spriteSize: cfg.spriteSize,
    hp: maxHp,
    maxHp,
    atk,
    armor,
    vulnerableTurns: 0,
    weakTurns: 0,
    intentIndex: 0,
    currentIntent: scaleEnemyIntent(cfg.intents[0], enemyId, difficulty),
    phase: 1,
    halfHpTriggered: false,
    isRescueRole: cfg.isRescueRole,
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

  let enemies = enemyIds.map((eid, i) => makeBattleEnemy(eid, i, run.difficulty));
  if (run.relicIds.includes('yuriko_glasses') && enemies.length > 0) {
    enemies = enemies.map((e, i) => (i === 0 ? { ...e, vulnerableTurns: e.vulnerableTurns + 2 } : e));
  }

  const { campCounts, activeUnitIds, partialUnitIds } = computePartySynergies(
    run.activeOrder,
    run.benchOrder,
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
  if (
    run.relicIds.includes('theater_ticket') &&
    (activeUnitIds.length > 0 || partialUnitIds.length > 0)
  ) {
    encoreGauge += 12;
  }
  if (run.forecastId === 'forecast_visual_prism') {
    encoreGauge += 15;
  }
  if (run.relicIds.includes('golden_penlight')) {
    encoreGauge += 12;
  }

  const startShield =
    (run.relicIds.includes('theater_ticket') ? 8 : 0) +
    (run.relicIds.includes('marshmallow_jar') ? 17 : 0) +
    (activeUnitIds.includes('charlotte_charlotte') ? 14 : 0) +
    (activeUnitIds.includes('strawberry_pop_moon') ? 20 : 0) +
    (activeUnitIds.includes('team_8th') ? 18 : 0) +
    (run.forecastId === 'forecast_visual_prism' ? 18 : 0);

  const permAtkStart =
    (run.relicIds.includes('theater_ticket') ? 10 : 0) +
    (activeUnitIds.includes('strawberry_pop_moon') ? 16 : 0) +
    (activeUnitIds.includes('team_8th') ? 20 : partialUnitIds.includes('team_8th') ? 10 : 0);

  const styledActive = active.map((idol, idx) => ({
    ...idol,
    shield:
      idol.shield +
      startShield +
      (idx === 0 && run.relicIds.includes('mirai_hairpin') ? 14 : 0),
    atkBuffPct: Math.min(120, idol.atkBuffPct + permAtkStart),
  }));

  return {
    battleId: `b_${Date.now()}_${battleSeq}`,
    act: run.act,
    difficulty: run.difficulty,
    isBoss: Boolean(options.isBoss),
    isElite: Boolean(options.isElite),
    turn: 1,
    ap: startAp,
    maxAp,
    freeSwapsLeft: run.difficulty === 'million_mix' ? 1 : 99,
    encoreGauge: Math.min(100, encoreGauge),
    resonanceTrack: [],
    active: styledActive,
    bench,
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
    firstCardFreeUsed: false,
    stepStoolRefundUsed: false,
    liftApUsed: false,
    kaoriApRefundUsed: false,
    daRefundUsed: false,
    partyNextCrit: false,
    resonancesThisBattle: 0,
    ultimatesThisBattle: 0,
    status: 'ongoing',
    events: [],
    combatLogs: [
      {
        id: 1,
        turn: 1,
        side: 'system',
        text: `遭遇敌阵：${enemies.map((e) => e.name).join('、')}，第 1 回合开始！`,
        color: '#ffe15a',
      },
    ],
    nextEventSeq: 2,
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
  } = {},
): { dmg: number; isCrit: boolean; armorBroken: number; hpLoss: number } {
  const benchIds = getBenchIds(state);
  const totalBuffPct = idol.atkBuffPct + idol.tempAtkBuffPct;
  let atkMult = 1 + totalBuffPct / 100;
  if (benchIds.includes('mirai')) atkMult += 0.15;
  if (benchIds.includes('yuriko') && state.turn === 1) atkMult += 0.25;
  if (
    benchIds.includes('tsumugi') &&
    state.enemies.some((e) => e.currentIntent.type === 'charge' || e.currentIntent.type === 'charged_ult')
  ) {
    atkMult += 0.25;
  }
  if (state.campCounts.princess >= 2) atkMult += 0.15;
  if (benchIds.includes('konomi')) atkMult += 0.1;
  if (state.relicIds.includes('takagi_megaphone') && state.turn === 1) atkMult += 0.25;

  if (!options.isFollowUp) {
    if (state.activeUnitIds.includes('otome_storm') && state.skillsUsedThisTurn === 0) {
      atkMult *= 1.75;
    } else if (state.partialUnitIds.includes('otome_storm') && state.skillsUsedThisTurn === 0) {
      atkMult *= 1.18;
    }
  }

  let effectivePower = powerMult;
  if (!options.isFollowUp && idol.swappedSkillBoostReady) {
    effectivePower *= 1.5;
  }
  if (options.isFollowUp && state.relicIds.includes('umi_ballet_shoes')) {
    effectivePower *= 1.3;
  }

  let critChance = 0.1 + (options.extraCritChance ?? 0);
  if (state.campCounts.fairy >= 2) critChance += 0.2;
  if (benchIds.includes('tsubasa')) critChance += 0.15;
  if (state.relicIds.includes('yuriko_glasses') && state.turn === 1) critChance += 0.35;

  const isCrit =
    options.forceCrit ||
    idol.nextCritGuaranteed ||
    state.partyNextCrit ||
    Math.random() < critChance;
  const critMult = isCrit
    ? 1.5 +
      (state.activeUnitIds.includes('aile') ? 0.3 : 0) +
      (benchIds.includes('tsubasa') ? 0.2 : 0) +
      (options.extraCritDmgMult ?? 0)
    : 1.0;
  const vulnMult = enemy.vulnerableTurns > 0 ? (state.campCounts.fairy >= 2 ? 1.45 : 1.35) : 1.0;

  const raw = Math.max(1, Math.round(idol.atk * effectivePower * atkMult * critMult * vulnMult));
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

function checkBossPhaseTransitions(state: BattleState): BattleState {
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
          `⚠ ${e.name} 步入第 2 阶段！获得 +220 护盾、攻击提高并注入 1 枚杂音格！`,
          '#c084fc',
        );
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
          `⚠ ${e.name} 狂暴进入第 3 阶段！清除减益、+280 护盾，必杀技升级为全体毁灭打击！`,
          '#ff4d94',
        );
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
      next = pushEvent(next, {
        kind: 'bubble',
        sourceEnemyUid: e.uid,
        text: '别小看本王的真正实力！',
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
  } = {},
): BattleState {
  if (enemyIdx < 0 || enemyIdx >= state.enemies.length) return state;
  const target = state.enemies[enemyIdx];
  if (target.hp <= 0) return state;

  let workingEnemy = { ...target };
  if (options.breakArmorFlat && options.breakArmorFlat > 0) {
    workingEnemy.armor = Math.max(0, workingEnemy.armor - options.breakArmorFlat);
  }

  const res = computeIdolAttackDamage(state, idol, workingEnemy, powerMult, options);
  workingEnemy.armor = Math.max(0, workingEnemy.armor - res.armorBroken);
  workingEnemy.hp = Math.max(0, workingEnemy.hp - res.hpLoss);

  const enemies = state.enemies.map((e, i) => (i === enemyIdx ? workingEnemy : e));
  const active = state.active.map((a) =>
    a.id === idol.id && a.nextCritGuaranteed ? { ...a, nextCritGuaranteed: false } : a,
  );

  let next = pushEvent(
    { ...state, enemies, active, partyNextCrit: false },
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

  if (options.isFollowUp && next.relicIds.includes('umi_ballet_shoes')) {
    next = addEncore(next, 10);
  }

  if (workingEnemy.hp <= 0) {
    next = refreshSelectedEnemy(next);
  }
  next = checkBattleVictory(next);
  return checkBossPhaseTransitions(next);
}

function gainCombatFunds(state: BattleState, amount: number, sourceLabel: string): BattleState {
  if (amount <= 0) return state;
  let next: BattleState = { ...state, fundsSnapshot: state.fundsSnapshot + amount };
  if (next.activeUnitIds.includes('decided')) {
    next = {
      ...next,
      active: next.active.map((a) =>
        a.ko ? a : { ...a, atkBuffPct: Math.min(120, a.atkBuffPct + 3) },
      ),
    };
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
      next = checkBattleVictory(next);
      next = checkBossPhaseTransitions(next);
    }
  }
  return next;
}

function triggerSkyFanBlast(state: BattleState): BattleState {
  if (!state.relicIds.includes('tomoka_sky_fan') || state.status !== 'ongoing') return state;
  const totalShield = state.active.reduce((sum, a) => (a.ko ? sum : sum + a.shield), 0);
  if (totalShield <= 0) return state;
  const dmg = Math.max(1, Math.round(totalShield * 0.85));
  let next = state;
  const enemies = next.enemies.map((e) =>
    e.hp <= 0 ? e : { ...e, hp: Math.max(0, e.hp - dmg) },
  );
  next = { ...next, enemies };
  for (const e of next.enemies) {
    if (e.hp > 0 || enemies.find((ne) => ne.uid === e.uid && ne.hp === 0)) {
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
    `【朋花的天空羽扇】将全队 ${totalShield} 点护盾化为星光轰炸 → 全体敌人 -${dmg} 穿透伤害！`,
    '#7dd3fc',
  );
  next = checkBattleVictory(refreshSelectedEnemy(next));
  return checkBossPhaseTransitions(next);
}

function healParty(
  state: BattleState,
  pctOrFlat: number,
  isPct: boolean,
  actorId?: IdolId,
  delayGroup = 1,
): BattleState {
  const benchIds = getBenchIds(state);
  const mult =
    (benchIds.includes('matsuri') ? 1.25 : 1) *
    (state.activeUnitIds.includes('ophiuchus') ? 1.2 : 1);
  const matsuriStar3Active = state.active.some((a) => !a.ko && a.id === 'matsuri' && a.stars >= 3);

  let next = { ...state };
  const active = next.active.map((idol) => {
    if (idol.ko) return idol;
    const baseAmt = isPct ? idol.maxHp * pctOrFlat : pctOrFlat;
    const gain = Math.max(1, Math.round(baseAmt * mult));
    const newHp = Math.min(idol.maxHp, idol.hp + gain);
    const overheal = matsuriStar3Active ? Math.max(0, idol.hp + gain - idol.maxHp) : 0;
    return { ...idol, hp: newHp, shield: idol.shield + overheal };
  });
  next = { ...next, active };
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
  return next;
}

function addPartyShield(
  state: BattleState,
  amount: number,
  actorId?: IdolId,
  delayGroup = 1,
  triggerSkyFan = false,
): BattleState {
  const benchIds = getBenchIds(state);
  const mult =
    (benchIds.includes('matsuri') ? 1.25 : 1) *
    (state.activeUnitIds.includes('ophiuchus') ? 1.2 : 1);
  const gain = Math.max(1, Math.round(amount * mult));

  let active = state.active.map((idol) =>
    idol.ko ? idol : { ...idol, shield: idol.shield + gain },
  );
  if (state.activeUnitIds.includes('decided')) {
    active = active.map((idol) =>
      idol.ko ? idol : { ...idol, atkBuffPct: Math.min(120, idol.atkBuffPct + 3) },
    );
  }
  let next = pushEvent(
    { ...state, active },
    { kind: 'shield', vfx: 'shield', actorId, text: `+${gain} 护盾`, color: '#6be0ff', delayGroup },
  );
  next = pushLog(
    next,
    'player',
    `${actorId ? IDOL_MAP[actorId].name : '全队'} 展开防护：全体获得 +${gain} 护盾`,
    '#6be0ff',
  );
  if (triggerSkyFan) {
    next = triggerSkyFanBlast(next);
  }
  return next;
}

function addEncore(state: BattleState, baseAmount: number): BattleState {
  let mult = 1;
  if (state.campCounts.angel >= 2) mult += 0.25;
  if (state.relicIds.includes('golden_penlight')) mult += 0.3;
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

function checkBattleVictory(state: BattleState): BattleState {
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

  next = { ...next, resonancesThisBattle: next.resonancesThisBattle + 1 };
  const fairyMult = state.campCounts.fairy >= 4 ? 1.4 : 1.0;

  if (next.relicIds.includes('unfinished_score')) {
    next = {
      ...next,
      active: next.active.map((i) => ({
        ...i,
        atkBuffPct: Math.min(120, i.atkBuffPct + 8),
      })),
    };
  }

  const unique = new Set(track);
  if (track.every((n) => n === 'vocal')) {
    const dmg = Math.round((48 + next.act * 18) * fairyMult);
    const enemies = next.enemies.map((e) => {
      if (e.hp <= 0) return e;
      return {
        ...e,
        hp: Math.max(0, e.hp - dmg),
        vulnerableTurns: e.vulnerableTurns + 2,
        weakTurns: e.weakTurns + 1,
      };
    });
    next = pushEvent(
      { ...next, enemies },
      {
        kind: 'resonance',
        vfx: 'resonance',
        resonanceType: 'vo3',
        delayGroup: 2,
        text: `Vo×3 穿透和声 -${dmg} & 破甲虚弱!`,
        color: '#ff5c93',
      },
    );
    next = pushLog(next, 'system', `【Vo×3 穿透和声】全体敌人受到 ${dmg} 穿透伤害并陷入 2 回合破甲与 1 回合虚弱！`, '#ff5c93');
    next = checkBattleVictory(refreshSelectedEnemy(next));
    next = checkBossPhaseTransitions(next);
  } else if (track.every((n) => n === 'dance')) {
    const allEvade = next.relicIds.includes('umi_ballet_shoes');
    const active = next.active.map((idol, idx) =>
      !idol.ko && (allEvade || idx === 0)
        ? { ...idol, evadeCharges: idol.evadeCharges + 1 }
        : idol,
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
      color: '#4cb5ff',
    });
    next = pushLog(
      next,
      'system',
      `【Da×3 疾风连舞】回复 +${daApGain} AP 并赋予${allEvade ? '全体出战偶像' : '前卫'} 1 次「灵巧」闪避！`,
      '#4cb5ff',
    );
  } else if (track.every((n) => n === 'visual')) {
    const shieldAmt = Math.round((24 + next.act * 6) * fairyMult);
    next = addPartyShield(next, shieldAmt, undefined, 2, true);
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
  } else if (unique.has('vocal') && unique.has('dance') && unique.has('visual')) {
    const dmg = Math.round((54 + next.act * 22) * fairyMult);
    let interrupted = 0;
    const enemies = next.enemies.map((e) => {
      if (e.hp <= 0) return e;
      const isCharging =
        e.currentIntent.type === 'charge' || e.currentIntent.type === 'charged_ult';
      let nextIntent = e.currentIntent;
      let nextIdx = e.intentIndex;
      let extraVuln = 0;
      if (isCharging) {
        interrupted += 1;
        extraVuln = 2;
        const cfg = ENEMY_MAP[e.configId];
        // If interrupted during 'charge', advance intentIndex by +1 so the upcoming 'charged_ult' is completely skipped!
        if (e.currentIntent.type === 'charge') {
          const upcomingIdx = (e.intentIndex + 1) % cfg.intents.length;
          if (cfg.intents[upcomingIdx]?.type === 'charged_ult') {
            nextIdx = upcomingIdx;
          }
        }
        nextIntent = { type: 'stunned', label: '姿态崩解·失衡' };
      }
      return {
        ...e,
        hp: Math.max(0, e.hp - dmg),
        vulnerableTurns: e.vulnerableTurns + extraVuln,
        weakTurns: Math.max(e.weakTurns, 2),
        intentIndex: nextIdx,
        currentIntent: nextIntent,
      };
    });
    next = { ...next, enemies };
    next = addPartyShield(next, 20, undefined, 1);
    if (next.relicIds.includes('golden_penlight')) {
      next = { ...next, ap: next.ap + 1 };
    }
    const msg =
      interrupted > 0
        ? `三维协奏！击破蓄力大招 -${dmg}`
        : `三维协奏！全体合击 -${dmg}`;
    next = pushEvent(next, {
      kind: interrupted > 0 ? 'interrupt' : 'resonance',
      vfx: 'resonance',
      resonanceType: 'trinity',
      delayGroup: 2,
      text: msg,
      color: '#ffe15a',
    });
    next = pushLog(
      next,
      'system',
      `【${msg}】敌方全体陷入 2 回合虚弱${interrupted > 0 ? '，大招蓄力已被彻底打断并失衡破甲！' : '！'}`,
      '#ffe15a',
    );
    next = checkBattleVictory(refreshSelectedEnemy(next));
    next = checkBossPhaseTransitions(next);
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

  const preArmorZeroSet = new Set(state.enemies.filter((e) => e.hp > 0 && e.armor > 0).map((e) => e.uid));
  const preAliveSet = new Set(state.enemies.filter((e) => e.hp > 0).map((e) => e.uid));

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

  if (idolId === 'mirai') {
    if (skillSlot === 1) {
      next = applyDamageToEnemy(next, targetIdx, curActor, 1.05 * mizukiBoost, {
        vfx: 'slash',
        skillName: skill.name,
      });
      next = {
        ...next,
        active: next.active.map((a, idx) =>
          idx === actorIdx && !a.ko ? { ...a, shield: a.shield + 14 } : a,
        ),
      };
      // Visual left neighbor is actorIdx + 1 (because canvas renders [...active].reverse()!)
      const leftIdx = actorIdx + 1 < next.active.length ? actorIdx + 1 : actorIdx - 1;
      if (leftIdx >= 0 && leftIdx < next.active.length && !next.active[leftIdx].ko) {
        const ally = next.active[leftIdx];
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
        next = pushLog(next, 'player', `春日未来(+14盾)鼓舞左邻 ${IDOL_MAP[ally.id].name}：攻击力 +${boostPct}% (2回合)`, '#ffd84d');
      }
    } else {
      next = applyDamageToEnemy(next, targetIdx, curActor, 1.9, { vfx: 'aoe', skillName: skill.name });
      next = healParty(next, 0.15, true, 'mirai', 1);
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
            delayGroup: 1,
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
      });
      if (targetIdx !== -1 && next.enemies[targetIdx]) {
        const enemy = next.enemies[targetIdx];
        next = {
          ...next,
          enemies: next.enemies.map((e, i) =>
            i === targetIdx ? { ...e, vulnerableTurns: e.vulnerableTurns + 2 } : e,
          ),
        };
        if (enemy.hp > 0) {
          next = pushLog(next, 'player', `七尾百合子 对 ${enemy.name} 施加 2 回合「破甲」`, '#f59e0b');
        }
      }
    } else {
      const modes = [0, 1, 2].sort(() => Math.random() - 0.5);
      const activeModes = isStar3 ? modes.slice(0, 2) : modes.slice(0, 1);
      const hasCritMode = activeModes.includes(0);
      for (let i = 0; i < next.enemies.length; i += 1) {
        next = applyDamageToEnemy(next, i, curActor, 1.38, {
          forceCrit: hasCritMode,
          vfx: 'aoe',
          skillName: skill.name,
        });
      }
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
        next = addPartyShield(next, 18, 'yuriko', 1);
      }
    }
  } else if (idolId === 'matsuri') {
    if (skillSlot === 1) {
      const living = next.active.filter((a) => !a.ko);
      const lowest = living.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      if (lowest) {
        const healShieldMult =
          (benchIds.includes('matsuri') ? 1.25 : 1) *
          (next.activeUnitIds.includes('ophiuchus') ? 1.2 : 1);
        const healAmt = Math.max(1, Math.round(lowest.maxHp * 0.1 * healShieldMult));
        const shieldGain = Math.max(1, Math.round(18 * healShieldMult));
        const overheal = isStar3 ? Math.max(0, lowest.hp + healAmt - lowest.maxHp) : 0;
        next = {
          ...next,
          active: next.active.map((a) => {
            if (a.ko) return a;
            const atkAdd = next.activeUnitIds.includes('decided') ? 3 : 0;
            if (a.id === lowest.id) {
              return {
                ...a,
                hp: Math.min(a.maxHp, a.hp + healAmt),
                shield: a.shield + shieldGain + overheal,
                atkBuffPct: Math.min(120, a.atkBuffPct + atkAdd),
              };
            }
            return atkAdd > 0 ? { ...a, atkBuffPct: Math.min(120, a.atkBuffPct + atkAdd) } : a;
          }),
        };
        next = pushEvent(next, {
          kind: 'heal',
          vfx: 'heal',
          actorId: 'matsuri',
          targetIdolId: lowest.id,
          delayGroup: 0,
          text: `棉花糖 +${healAmt} & ${shieldGain + overheal}盾`,
          color: '#6de3d1',
        });
        next = pushLog(
          next,
          'player',
          `德川茉莉「公主的棉花糖」→ ${IDOL_MAP[lowest.id].name} +${healAmt} HP 与 +${shieldGain + overheal} 护盾`,
          '#6de3d1',
        );
      }
      next = addEncore(next, 14);
    } else {
      next = addPartyShield(next, 16, 'matsuri', 0, true);
      for (let i = 0; i < next.enemies.length; i += 1) {
        next = applyDamageToEnemy(next, i, curActor, 1.25, {
          vfx: 'aoe',
          delayGroup: 1,
          skillName: skill.name,
        });
      }
      if (isStar3) {
        next = addEncore(next, 15);
      }
    }
  } else if (idolId === 'emily') {
    if (skillSlot === 1) {
      next = applyDamageToEnemy(next, targetIdx, curActor, 1.12 * mizukiBoost, {
        vfx: 'beam',
        skillName: skill.name,
      });
      if (isStar3 && targetIdx !== -1 && next.enemies[targetIdx] && next.enemies[targetIdx].hp > 0) {
        next = {
          ...next,
          enemies: next.enemies.map((e, i) =>
            i === targetIdx ? { ...e, vulnerableTurns: e.vulnerableTurns + 1 } : e,
          ),
        };
      }
      next = {
        ...next,
        active: next.active.map((a, idx) =>
          idx === actorIdx ? { ...a, evadeCharges: Math.min(1, a.evadeCharges + 1) } : a,
        ),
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
    } else {
      next = applyDamageToEnemy(next, targetIdx, curActor, 1.75, {
        vfx: 'beam',
        skillName: skill.name,
      });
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
  } else if (idolId === 'shizuka') {
    if (skillSlot === 1) {
      next = applyDamageToEnemy(next, targetIdx, curActor, 1.05 * mizukiBoost, {
        vfx: 'slash',
        skillName: skill.name,
      });
      next = {
        ...next,
        active: next.active.map((a, idx) =>
          idx === actorIdx
            ? { ...a, shield: a.shield + 12, swordStacks: Math.min(6, a.swordStacks + 2) }
            : a,
        ),
      };
      next = pushEvent(next, {
        kind: 'status',
        vfx: 'buff',
        targetIdolId: 'shizuka',
        delayGroup: 1,
        text: '+12盾 & 剑气+2',
        color: '#6495ed',
      });
    } else {
      const mult = 1.85 * (1 + curActor.swordStacks * 0.35);
      next = applyDamageToEnemy(next, targetIdx, curActor, mult, { vfx: 'aoe', skillName: skill.name });
      const hasStepStool = next.relicIds.includes('momoko_step_stool');
      const keepRatio = isStar3 && hasStepStool ? 0.75 : isStar3 || hasStepStool ? 0.5 : 0;
      const keptStacks = Math.min(curActor.swordStacks, Math.ceil(curActor.swordStacks * keepRatio));
      next = {
        ...next,
        active: next.active.map((a, idx) => (idx === actorIdx ? { ...a, swordStacks: keptStacks } : a)),
      };
      if (keptStacks > 0) {
        next = pushLog(next, 'system', `最上静香 水月残影保留了 ${keptStacks} 层水月剑气！`, '#6495ed');
      }
      if (next.activeUnitIds.includes('d_zeal')) {
        next = applyDamageToEnemy(next, targetIdx, curActor, 0.65, {
          ignoreArmor: true,
          vfx: 'beam',
          delayGroup: 1,
          skillName: 'D/Zeal 合奏追击',
          isFollowUp: true,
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
      });
      if (targetIdx !== -1 && next.enemies[targetIdx]) {
        next = {
          ...next,
          enemies: next.enemies.map((e, i) =>
            i === targetIdx ? { ...e, vulnerableTurns: e.vulnerableTurns + 2 } : e,
          ),
        };
      }
    } else {
      next = applyDamageToEnemy(next, targetIdx, curActor, 1.75, { vfx: 'slash', skillName: skill.name });
      // Visual right neighbor is actorIdx - 1 (frontline side), fallback to actorIdx + 1 if already rightmost
      const partnerIdx =
        actorIdx - 1 >= 0
          ? actorIdx - 1
          : actorIdx + 1 < next.active.length
            ? actorIdx + 1
            : -1;
      const partner = partnerIdx !== -1 ? next.active[partnerIdx] : undefined;
      if (partner && !partner.ko && partner.id !== 'julia') {
        next = applyDamageToEnemy(next, targetIdx, partner, 0.85, {
          ignoreArmor: next.activeUnitIds.includes('aile'),
          vfx: 'slash',
          delayGroup: 1,
          skillName: '协同追击',
          isFollowUp: true,
        });
        if (next.campCounts.princess >= 4) {
          next = applyDamageToEnemy(next, targetIdx, partner, 0.6, {
            ignoreArmor: next.activeUnitIds.includes('aile'),
            forceCrit: true,
            vfx: 'beam',
            delayGroup: 1,
            skillName: '赤红连携',
            isFollowUp: true,
          });
        }
        if (isStar3) {
          next = {
            ...next,
            active: next.active.map((a) =>
              a.id === 'julia' || a.id === partner.id ? { ...a, nextCritGuaranteed: true } : a,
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
      if (next.activeUnitIds.includes('d_zeal')) {
        next = applyDamageToEnemy(next, targetIdx, curActor, 0.6, {
          ignoreArmor: true,
          vfx: 'beam',
          delayGroup: 1,
          skillName: 'D/Zeal 合奏追击',
          isFollowUp: true,
        });
      }
    }
  } else if (idolId === 'tsumugi') {
    if (skillSlot === 1) {
      next = applyDamageToEnemy(next, targetIdx, curActor, 0.85 * mizukiBoost, {
        vfx: 'slash',
        skillName: skill.name,
      });
      next = {
        ...next,
        active: next.active.map((a, idx) =>
          idx === actorIdx ? { ...a, shield: a.shield + 18, marks: Math.min(6, a.marks + 2) } : a,
        ),
      };
      next = pushEvent(next, {
        kind: 'shield',
        vfx: 'shield',
        targetIdolId: 'tsumugi',
        delayGroup: 1,
        text: '+18盾 & +2印记',
        color: '#8d8cff',
      });
      next = pushLog(next, 'player', '白石䌷 获得 +18 护盾与 2 层「和风印记」', '#8d8cff');
    } else {
      const mult = 1.55 * (1 + curActor.marks * 0.45);
      next = applyDamageToEnemy(next, targetIdx, curActor, mult, {
        vfx: 'aoe',
        skillName: skill.name,
        armorPierceRatio: isStar3 ? 0.5 : 0,
        extraCritDmgMult: isStar3 ? curActor.marks * 0.15 : 0,
      });
      const keptMarks = next.relicIds.includes('momoko_step_stool')
        ? Math.ceil(curActor.marks * 0.5)
        : 0;
      next = {
        ...next,
        active: next.active.map((a, idx) => (idx === actorIdx ? { ...a, marks: keptMarks } : a)),
      };
      if (keptMarks > 0) {
        next = pushLog(next, 'system', `【桃子的垫脚台】白石䌷 保留了 ${keptMarks} 层和风印记！`, '#8d8cff');
      }
    }
  } else if (idolId === 'mizuki') {
    const ailePierce = next.activeUnitIds.includes('aile');
    if (skillSlot === 1) {
      next = applyDamageToEnemy(next, targetIdx, curActor, 1.05 * mizukiBoost, {
        ignoreArmor: ailePierce,
        vfx: 'beam',
        skillName: skill.name,
      });
      next = {
        ...next,
        active: next.active.map((a, idx) =>
          idx === actorIdx && !a.ko ? { ...a, shield: a.shield + 15 } : a,
        ),
      };
      if (targetIdx !== -1 && next.enemies[targetIdx]) {
        const target = next.enemies[targetIdx];
        const weakDur = isStar3 ? 2 : 1;
        next = {
          ...next,
          enemies: next.enemies.map((e, i) =>
            i === targetIdx ? { ...e, weakTurns: e.weakTurns + weakDur } : e,
          ),
        };
        if (target.hp > 0) {
          next = pushLog(next, 'player', `真壁瑞希(+15盾) 使 ${target.name} 陷入 ${weakDur} 回合「虚弱」`, '#a78bfa');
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
      });
      if (pickedSuits.includes(0)) {
        next = addPartyShield(next, 20, 'mizuki', 1);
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
      if (pickedSuits.includes(3)) {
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
  } else if (idolId === 'tsubasa') {
    if (skillSlot === 1) {
      next = applyDamageToEnemy(next, targetIdx, curActor, 1.22 * mizukiBoost, {
        extraCritChance: 0.35,
        vfx: 'slash',
        skillName: skill.name,
      });
      next = addEncore(next, 12);
    } else {
      next = applyDamageToEnemy(next, targetIdx, curActor, 1.65, {
        extraCritChance: 0.25,
        vfx: 'aoe',
        skillName: skill.name,
      });
      next = {
        ...next,
        active: next.active.map((a, idx) =>
          idx === actorIdx && !a.ko ? { ...a, shield: a.shield + 12 } : a,
        ),
      };
      const triggerRate = isStar3 ? 1.0 : 0.65;
      if (Math.random() < triggerRate && next.status === 'ongoing') {
        next = applyDamageToEnemy(next, getTargetEnemyIndex(next), curActor, 1.05, {
          ignoreArmor: next.activeUnitIds.includes('aile'),
          extraCritChance: 0.35,
          vfx: 'slash',
          delayGroup: 1,
          skillName: '火箭二连击☆',
          isFollowUp: true,
        });
      }
    }
  } else if (idolId === 'kaori') {
    if (skillSlot === 1) {
      next = healParty(next, 0.1, true, 'kaori', 0);
      next = addPartyShield(next, 8, 'kaori', 0);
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
      next = addPartyShield(next, 14, 'kaori', 1, true);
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
        });
        const firstSwitchRefund = !curActor.annaSwitchedThisBattle ? 1 : 0;
        next = {
          ...next,
          ap: next.ap + firstSwitchRefund,
          active: next.active.map((a, idx) =>
            idx === actorIdx
              ? { ...a, vividOn: true, annaSwitchedThisBattle: true, shield: a.shield + 8 }
              : a,
          ),
        };
        next = pushEvent(next, {
          kind: 'status',
          vfx: 'buff',
          targetIdolId: 'anna',
          delayGroup: 1,
          text: firstSwitchRefund > 0 ? 'Switch ON! +1 AP' : 'Switch ON! +8盾',
          color: '#b48eff',
        });
        next = pushLog(
          next,
          'player',
          `望月杏奈 切换至 ON 爆发态${firstSwitchRefund > 0 ? '，返还 +1 AP 与' : '，获得'} +8 护盾！`,
          '#b48eff',
        );
      } else {
        next = applyDamageToEnemy(next, targetIdx, curActor, 1.3 * mizukiBoost, {
          vfx: 'slash',
          skillName: `${skill.name}(ON)`,
        });
      }
    } else {
      const wasOn = curActor.vividOn;
      const mult = wasOn ? (isStar3 ? 2.55 : 2.15) : 1.5;
      next = applyDamageToEnemy(next, targetIdx, curActor, mult, { vfx: 'aoe', skillName: skill.name });
      if (wasOn) {
        next = {
          ...next,
          active: next.active.map((a, idx) => {
            if (idx !== actorIdx || a.ko) return a;
            const selfHeal = isStar3 ? Math.round(a.maxHp * 0.15) : 0;
            return { ...a, vividOn: false, hp: Math.min(a.maxHp, a.hp + selfHeal) };
          }),
        };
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
      });
      const goldGain = isStar3 ? 20 : 12;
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
      const effectivePool = next.fundsSnapshot + (isStar3 ? Math.round(next.spentGoldSnapshot * 0.5) : 0);
      const goldPct = Math.min(2.4, Math.floor(effectivePool / 30) * 0.1);
      next = applyDamageToEnemy(next, targetIdx, curActor, 1.55 * (1 + goldPct), {
        vfx: 'aoe',
        skillName: skill.name,
      });
    }
  }

  // Relic: 桃子的垫脚台 - first 2AP skill per turn breaking an enemy shield or killing an enemy refunds +1 AP
  if (
    skill.apCost === 2 &&
    !next.stepStoolRefundUsed &&
    next.relicIds.includes('momoko_step_stool')
  ) {
    const brokeArmor = next.enemies.some((e) => preArmorZeroSet.has(e.uid) && e.armor === 0);
    const killedEnemy = next.enemies.some((e) => preAliveSet.has(e.uid) && e.hp <= 0);
    if (brokeArmor || killedEnemy) {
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

  const baseEncore = skill.apCost === 1 ? 8 : 14;
  const seichouBonus =
    next.activeUnitIds.includes('seichou_chu_lover') && (idolId === 'yuriko' || idolId === 'anna')
      ? 3
      : 0;
  next = addEncore(next, baseEncore + seichouBonus);

  const wasSwapBoosted = Boolean(curActor.swappedSkillBoostReady);
  if (wasSwapBoosted) {
    next = {
      ...next,
      active: next.active.map((a) => (a.id === idolId ? { ...a, swappedSkillBoostReady: false } : a)),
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
    inIdol = { ...inIdol, shield: inIdol.shield + 28, nextCritGuaranteed: true };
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
    },
    {
      kind: 'swap',
      vfx: 'buff',
      targetIdolId: inIdol.id,
      text: liftApGain > 0 ? `${IDOL_MAP[inIdol.id].name} 升降登场 +1 AP!` : `${IDOL_MAP[inIdol.id].name} 上场轮换！`,
      color: '#6be0ff',
    },
  );
  return pushLog(
    next,
    'player',
    `后援轮换：${IDOL_MAP[inIdol.id].name} 替下 ${IDOL_MAP[outIdol.id].name}${liftApGain > 0 ? '（升降舞台机关 +1 AP & 首招增幅）' : ''}`,
    '#6be0ff',
  );
}

/**
 * In-battle repositioning of two active idols (free on Normal, uses free swap / 1 AP on Million Mix).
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

  const isFree = state.difficulty === 'normal' || state.freeSwapsLeft > 0;
  if (!isFree && state.ap < 1) return state;

  const active = [...state.active];
  const tmp = active[idxA];
  active[idxA] = active[idxB];
  active[idxB] = tmp;

  let next = pushEvent(
    {
      ...state,
      active,
      freeSwapsLeft:
        state.difficulty === 'million_mix' && state.freeSwapsLeft > 0
          ? state.freeSwapsLeft - 1
          : state.freeSwapsLeft,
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
  return pushLog(
    next,
    'player',
    `调整出战站位：${IDOL_MAP[active[idxB].id].name} 与 ${IDOL_MAP[active[idxA].id].name} 互换位置（当前前卫：${IDOL_MAP[active[0].id].name}）`,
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
    next = addPartyShield(next, 14, undefined, 1);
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
    next = addPartyShield(next, 30, undefined, 0, true);
    next = {
      ...next,
      active: next.active.map((a) => (a.ko ? a : { ...a, evadeCharges: a.evadeCharges + 1 })),
    };
  } else if (cardId === 'sound_cleanse') {
    const cleaned = next.resonanceTrack.filter((n) => n !== 'jam');
    next = { ...next, resonanceTrack: cleaned };
    const tIdx = getTargetEnemyIndex(next, preferredEnemyUid);
    if (tIdx !== -1) {
      const e = next.enemies[tIdx];
      next = {
        ...next,
        enemies: next.enemies.map((item, idx) =>
          idx === tIdx
            ? {
                ...item,
                armor: Math.max(0, item.armor - 30),
                vulnerableTurns: item.vulnerableTurns + 2,
              }
            : item,
        ),
      };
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
    const enemies = next.enemies.map((e) => {
      if (e.hp <= 0) return e;
      const stripped = Math.min(e.armor, 45);
      return {
        ...e,
        armor: e.armor - stripped,
        hp: Math.max(0, e.hp - 45),
      };
    });
    next = { ...next, enemies };
    for (const e of next.enemies) {
      if (e.hp > 0 || enemies.find((ne) => ne.uid === e.uid)) {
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

export function useUnitUltimate(state: BattleState, unitId: UnitId | 'fallback'): BattleState {
  if (state.status !== 'ongoing' || state.encoreGauge < 100) return state;
  const relicMult = state.relicIds.includes('platinum_mic') ? 1.35 : 1.0;
  const isFullUnit = unitId === 'fallback' || state.activeUnitIds.includes(unitId);
  const isPartialUnit = unitId !== 'fallback' && !isFullUnit && state.partialUnitIds.includes(unitId);
  if (unitId !== 'fallback' && !isFullUnit && !isPartialUnit) return state;

  let next: BattleState = {
    ...state,
    encoreGauge: 0,
    ultimatesThisBattle: state.ultimatesThisBattle + 1,
  };

  const leader = next.active.find((i) => !i.ko) ?? next.active[0];
  if (!leader) return state;

  const baseName =
    unitId === 'fallback'
      ? '765 全体齐唱合击'
      : UNIT_SYNERGIES.find((u) => u.id === unitId)?.name ?? unitId;
  const unitName = isPartialUnit ? `${baseName} (初级)` : baseName;
  next = pushLog(next, 'player', `⚡ 发动组合必杀「${unitName}」！`, '#ffe15a');

  const dealAoe = (mult: number, ignoreArmor = false) => {
    for (let i = 0; i < next.enemies.length; i += 1) {
      next = applyDamageToEnemy(next, i, leader, mult * relicMult, {
        ignoreArmor,
        forceCrit: true,
        vfx: 'aoe',
        skillName: unitName,
      });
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
    next = addPartyShield(next, Math.round(45 * relicMult), leader.id, 0, true);
    next = {
      ...next,
      active: next.active.map((a) => (a.ko ? a : { ...a, evadeCharges: a.evadeCharges + 1 })),
    };
    dealAoe(1.55);
  } else if (unitId === 'decided') {
    const tIdx = getTargetEnemyIndex(next);
    next = applyDamageToEnemy(next, tIdx, leader, 3.1 * relicMult, {
      forceCrit: true,
      vfx: 'aoe',
      skillName: unitName,
    });
    next = healParty(next, 0.18 * relicMult, true, leader.id, 1);
    next = gainCombatFunds(next, 45, 'Decided 组合必杀');
  } else if (unitId === 'aile') {
    const tIdx = getTargetEnemyIndex(next);
    for (let hit = 0; hit < 3; hit += 1) {
      if (next.status === 'ongoing') {
        next = applyDamageToEnemy(
          next,
          getTargetEnemyIndex(next, next.enemies[tIdx]?.uid),
          leader,
          1.15 * relicMult,
          { forceCrit: true, vfx: 'slash', skillName: unitName },
        );
      }
    }
    next = {
      ...next,
      enemies: next.enemies.map((e) => ({ ...e, vulnerableTurns: e.vulnerableTurns + 2 })),
    };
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
      next = addPartyShield(next, Math.round(40 * relicMult), leader.id, 1, true);
    }
    next = {
      ...next,
      enemies: next.enemies.map((e) => {
        if (e.currentIntent.type !== 'charge' && e.currentIntent.type !== 'charged_ult') return e;
        const cfg = ENEMY_MAP[e.configId];
        let nextIdx = e.intentIndex;
        if (e.currentIntent.type === 'charge') {
          const upcomingIdx = (e.intentIndex + 1) % cfg.intents.length;
          if (cfg.intents[upcomingIdx]?.type === 'charged_ult') nextIdx = upcomingIdx;
        }
        return {
          ...e,
          intentIndex: nextIdx,
          currentIntent: { type: 'stunned', label: '被圣光打断·失衡' },
        };
      }),
    };
  } else {
    dealAoe(1.9);
    next = healParty(next, 0.15, true, leader.id, 1);
  }

  return pushEvent(next, {
    kind: 'cutin',
    vfx: 'resonance',
    unitId: unitId === 'fallback' ? undefined : unitId,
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
  const actor = state.active[idx];
  const relicMult = state.relicIds.includes('platinum_mic') ? 1.35 : 1.0;
  let next: BattleState = {
    ...state,
    encoreGauge: state.encoreGauge - 50,
    ultimatesThisBattle: state.ultimatesThisBattle + 1,
  };
  const tIdx = getTargetEnemyIndex(next);
  const burstName = IDOL_MAP[idolId].mmBurstSkill.name;

  if (idolId === 'kaori' || idolId === 'matsuri') {
    next = healParty(next, 0.35 * relicMult, true, idolId, 0);
    if (idolId === 'kaori') next = { ...next, ap: next.ap + 2 };
    if (idolId === 'matsuri') {
      next = { ...next, resonanceTrack: next.resonanceTrack.filter((n) => n !== 'jam') };
    }
  } else if (idolId === 'mirai') {
    const princessAllies = next.active.filter((a) => !a.ko && IDOL_MAP[a.id].camp === 'princess');
    for (const ally of princessAllies) {
      if (next.status === 'ongoing') {
        next = applyDamageToEnemy(next, getTargetEnemyIndex(next), ally, 1.15 * relicMult, {
          forceCrit: true,
          vfx: 'slash',
          skillName: burstName,
          isFollowUp: true,
        });
      }
    }
  } else if (idolId === 'yuriko') {
    for (let i = 0; i < next.enemies.length; i += 1) {
      next = applyDamageToEnemy(next, i, actor, 2.2 * relicMult, {
        forceCrit: true,
        vfx: 'aoe',
        skillName: burstName,
      });
    }
  } else if (idolId === 'emily') {
    for (let s = 0; s < 4; s += 1) {
      if (next.status === 'ongoing') {
        next = applyDamageToEnemy(next, getTargetEnemyIndex(next), actor, 0.68 * relicMult, {
          ignoreArmor: true,
          forceCrit: true,
          vfx: 'beam',
          skillName: burstName,
        });
      }
    }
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
    const mult = (1.4 + next.skillsUsedThisTurn * 0.45) * relicMult;
    for (let i = 0; i < next.enemies.length; i += 1) {
      next = applyDamageToEnemy(next, i, actor, mult, {
        forceCrit: true,
        vfx: 'aoe',
        skillName: burstName,
      });
    }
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
    next = addPartyShield(next, 22, 'mizuki', 1);
    next = gainCombatFunds(next, 25, '真壁瑞希个人爆发');
    next = addEncore(next, 20);
  } else if (idolId === 'tsubasa') {
    for (let s = 0; s < 3; s += 1) {
      if (next.status === 'ongoing') {
        next = applyDamageToEnemy(next, getTargetEnemyIndex(next), actor, 1.05 * relicMult, {
          forceCrit: true,
          vfx: 'slash',
          skillName: burstName,
        });
      }
    }
  } else if (idolId === 'anna') {
    next = {
      ...next,
      active: next.active.map((a, i) => (i === idx ? { ...a, vividOn: true } : a)),
    };
    for (let s = 0; s < 2; s += 1) {
      if (next.status === 'ongoing') {
        next = applyDamageToEnemy(next, getTargetEnemyIndex(next), actor, 1.35 * relicMult, {
          ignoreArmor: true,
          forceCrit: true,
          vfx: 'slash',
          skillName: burstName,
        });
      }
    }
  } else if (idolId === 'konomi') {
    const effectivePool =
      next.fundsSnapshot + (actor.stars >= 3 ? Math.round(next.spentGoldSnapshot * 0.5) : 0);
    const goldPct = Math.min(4.8, Math.floor(effectivePool / 25) * 0.24);
    for (let i = 0; i < next.enemies.length; i += 1) {
      next = applyDamageToEnemy(next, i, actor, 1.45 * (1 + goldPct) * relicMult, {
        forceCrit: true,
        vfx: 'aoe',
        skillName: burstName,
      });
    }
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
): BattleState {
  const target = state.active[targetIdx];
  if (!target || target.ko) return state;

  const enemyName =
    state.enemies.find((e) => e.uid === sourceEnemyUid)?.name ?? '敌方';

  if (target.evadeCharges > 0) {
    const active = state.active.map((a, idx) =>
      idx === targetIdx ? { ...a, evadeCharges: a.evadeCharges - 1 } : a,
    );
    let next = pushEvent(
      { ...state, active },
      {
        kind: 'status',
        vfx: 'enemy_attack',
        targetIdolId: target.id,
        sourceEnemyUid,
        text: '灵巧闪避！',
        color: '#4cb5ff',
      },
    );
    next = pushLog(
      next,
      'enemy',
      `${enemyName}「${attackLabel ?? '攻击'}」被 ${IDOL_MAP[target.id].name} 灵巧闪避！`,
      '#4cb5ff',
    );

    // Evade counter-attack!
    if (sourceEnemyUid && next.status === 'ongoing') {
      const srcIdx = next.enemies.findIndex((e) => e.uid === sourceEnemyUid && e.hp > 0);
      if (srcIdx !== -1) {
        next = applyDamageToEnemy(next, srcIdx, target, 0.55, {
          ignoreArmor: true,
          forceCrit: target.id === 'emily' && target.stars >= 3,
          vfx: 'slash',
          delayGroup: 1,
          skillName: '灵巧反击',
          isFollowUp: true,
        });
        if (next.campCounts.princess >= 4 && next.status === 'ongoing' && next.enemies[srcIdx]?.hp > 0) {
          next = applyDamageToEnemy(next, srcIdx, target, 0.45, {
            ignoreArmor: true,
            forceCrit: true,
            vfx: 'beam',
            delayGroup: 1,
            skillName: '赤红连携',
            isFollowUp: true,
          });
        }
      }
    }
    return next;
  }

  const defReduce = Math.min(0.35, target.def * 0.012);
  const dmgAfterDef = Math.max(2, Math.round(rawPower * (1 - defReduce)));
  const shieldAbsorb = Math.min(target.shield, dmgAfterDef);
  const hpLoss = dmgAfterDef - shieldAbsorb;
  const nextHp = Math.max(0, target.hp - hpLoss);

  let active = state.active.map((a, idx) =>
    idx === targetIdx
      ? { ...a, shield: target.shield - shieldAbsorb, hp: nextHp, ko: nextHp <= 0 }
      : a,
  );
  let bench = [...state.bench];

  let next = pushEvent(
    { ...state, active, bench },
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
  next = pushLog(
    next,
    'enemy',
    `${enemyName}「${attackLabel ?? '攻击'}」→ ${IDOL_MAP[target.id].name} -${hpLoss} HP${shieldMsg}`,
    '#ff6b8b',
  );

  if (nextHp <= 0) {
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
  const weakMult = enemy.weakTurns > 0 ? 0.72 : 1.0;
  const prankMult = state.relicIds.includes('twins_prank_spring') ? 1.18 : 1.0;
  const phaseMult = enemy.tier === 'boss' && enemy.phase >= 2 ? 1.2 : 1.0;
  const intent = enemy.currentIntent;

  // Emit overhead enemy battle line
  const quote = cfg.battleLines[(next.turn + enemyIdx) % cfg.battleLines.length];
  if (quote) {
    next = pushEvent(next, {
      kind: 'bubble',
      sourceEnemyUid: enemy.uid,
      text: quote,
      color: '#ff6b8b',
    });
  }

  const livingIndices = next.active.map((a, i) => (a.ko ? -1 : i)).filter((i) => i !== -1);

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
    const power = Math.round((intent.power ?? enemy.atk * 1.8) * 0.72 * weakMult * prankMult * phaseMult);
    next = pushEvent(next, {
      kind: 'status',
      vfx: 'enemy_aoe',
      sourceEnemyUid: enemy.uid,
      text: '终焉全体毁灭波！',
      color: '#ff4d7d',
    });
    for (let ai = 0; ai < next.active.length; ai += 1) {
      if (!next.active[ai].ko && next.status === 'ongoing') {
        next = hitSingleActiveIdol(next, ai, power, enemy.uid, intent.label);
      }
    }
  } else if (intent.type === 'attack' || intent.type === 'charged_ult' || intent.type === 'debuff') {
    if (livingIndices.length > 0) {
      const frontlineIdx = livingIndices[0];
      const power = Math.round((intent.power ?? enemy.atk) * weakMult * prankMult * phaseMult);
      next = hitSingleActiveIdol(next, frontlineIdx, power, enemy.uid, intent.label);
    }
  } else if (intent.type === 'backline_attack') {
    if (livingIndices.length > 0) {
      const backlineIdx = livingIndices[livingIndices.length - 1];
      const power = Math.round((intent.power ?? enemy.atk) * weakMult * prankMult * phaseMult);
      next = hitSingleActiveIdol(next, backlineIdx, power, enemy.uid, intent.label);
    }
  } else if (intent.type === 'aoe_attack') {
    const power = Math.round((intent.power ?? enemy.atk * 0.7) * weakMult * prankMult * phaseMult);
    next = pushEvent(next, {
      kind: 'status',
      vfx: 'enemy_aoe',
      sourceEnemyUid: enemy.uid,
      text: intent.label,
      color: '#ff4d7d',
    });
    for (let ai = 0; ai < next.active.length; ai += 1) {
      if (!next.active[ai].ko && next.status === 'ongoing') {
        next = hitSingleActiveIdol(next, ai, power, enemy.uid, intent.label);
      }
    }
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
    if (intent.power && intent.power > 0 && livingIndices.length > 0 && next.status === 'ongoing') {
      const pwr = Math.round(intent.power * weakMult * prankMult * phaseMult);
      next = hitSingleActiveIdol(next, livingIndices[0], pwr, enemy.uid, intent.label);
    }
  } else if (intent.type === 'charge') {
    const chargeBarrier = Math.max(18, Math.round(enemy.maxHp * 0.06));
    next = {
      ...next,
      enemies: next.enemies.map((e, i) => (i === enemyIdx ? { ...e, armor: e.armor + chargeBarrier } : e)),
    };
    next = pushEvent(next, {
      kind: 'status',
      vfx: 'buff',
      sourceEnemyUid: enemy.uid,
      text: `蓄力大招 (+${chargeBarrier}盾)`,
      color: '#ffe15a',
    });
    next = pushLog(
      next,
      'enemy',
      `${enemy.name} 进入蓄力，获得 +${chargeBarrier} 护盾`,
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
    const power = Math.round((intent.power ?? enemy.atk * 0.75) * weakMult * prankMult * phaseMult);
    if (enemy.configId === 'boss_million_phantom' && enemy.phase >= 2) {
      for (let ai = 0; ai < next.active.length; ai += 1) {
        if (!next.active[ai].ko && next.status === 'ongoing') {
          next = hitSingleActiveIdol(next, ai, Math.round(power * 0.65), enemy.uid, intent.label);
        }
      }
    } else if (livingIndices.length > 0) {
      next = hitSingleActiveIdol(next, livingIndices[0], power, enemy.uid, intent.label);
    }
    if (next.resonanceTrack.length < 3) {
      next = { ...next, resonanceTrack: [...next.resonanceTrack, 'jam'] };
      next = pushLog(next, 'enemy', `${enemy.name} 向旋律共鸣轨注入了 1 枚「杂音格」！`, '#ff5c7c');
    }
  }

  const nextIdx = (enemy.intentIndex + 1) % cfg.intents.length;
  next = {
    ...next,
    enemies: next.enemies.map((e, i) =>
      i === enemyIdx
        ? {
            ...e,
            intentIndex: nextIdx,
            currentIntent: scaleEnemyIntent(cfg.intents[nextIdx], enemy.configId, next.difficulty),
            vulnerableTurns: Math.max(0, e.vulnerableTurns - 1),
            weakTurns: Math.max(0, e.weakTurns - 1),
          }
        : e,
    ),
  };

  if (next.active.every((a) => a.ko) && next.bench.every((b) => b.ko)) {
    return { ...next, status: 'defeat' };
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

  const bench = state.bench.map((b) =>
    b.ko ? b : { ...b, hp: Math.min(b.maxHp, b.hp + Math.round(b.maxHp * benchHealPct)) },
  );

  const keepFullShield = state.relicIds.includes('tomoka_sky_fan');
  const hasOphiuchus = state.activeUnitIds.includes('ophiuchus');

  const active = state.active.map((a, idx) => {
    if (a.ko) return a;
    const udonBonus = benchIds.includes('shizuka') && IDOL_MAP[a.id].specialty === 'vocal' ? 10 : 0;
    const decayedShield = keepFullShield ? a.shield : Math.floor(a.shield * (hasOphiuchus ? 0.58 : 0.5));
    const hairpinShield = idx === 0 && state.relicIds.includes('mirai_hairpin') ? 14 : 0;
    const nextTempTurns = Math.max(0, a.tempAtkBuffTurns - 1);
    return {
      ...a,
      atkBuffPct: Math.min(120, a.atkBuffPct + udonBonus),
      tempAtkBuffTurns: nextTempTurns,
      tempAtkBuffPct: nextTempTurns > 0 ? a.tempAtkBuffPct : 0,
      shield: decayedShield + hairpinShield,
      swappedSkillBoostReady: false,
    };
  });

  const nextTurn = state.turn + 1;
  const handheldProcs = state.relicIds.includes('anna_handheld') && nextTurn % 2 === 0;
  const nextAp = state.maxAp + (handheldProcs ? 1 : 0);

  let next: BattleState = {
    ...state,
    turn: nextTurn,
    ap: nextAp,
    freeSwapsLeft: state.difficulty === 'million_mix' ? 1 : 99,
    skillsUsedThisTurn: 0,
    firstCheapSkillUsed: false,
    stepStoolRefundUsed: false,
    liftApUsed: false,
    kaoriApRefundUsed: false,
    daRefundUsed: false,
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

  let goldEarned = battle.enemies.reduce((sum, e) => sum + ENEMY_MAP[e.configId].goldReward, 0);
  if (battle.campCounts.angel >= 2) goldEarned = Math.round(goldEarned * 1.25);
  if (run.forecastId === 'forecast_gold_rush') goldEarned = Math.round(goldEarned * 1.3);
  if (run.relicIds.includes('kotori_tea')) goldEarned += 15;

  return {
    ...run,
    roster: nextRoster,
    activeOrder: battle.active.map((a) => a.id),
    benchOrder: battle.bench.map((b) => b.id),
    pocketCards: [...battle.pocketCards].slice(0, MAX_POCKET_CARDS),
    defeatedEnemyIds: [...new Set([...(run.defeatedEnemyIds ?? []), ...battle.enemies.map((e) => e.configId)])],
    triggeredUnitIds: [...new Set([...(run.triggeredUnitIds ?? []), ...battle.activeUnitIds])],
    funds: battle.fundsSnapshot + goldEarned,
    stats: {
      battlesWon: run.stats.battlesWon + 1,
      totalTurns: run.stats.totalTurns + battle.turn,
      enemiesDefeated: run.stats.enemiesDefeated + battle.enemies.length,
      resonancesTriggered: run.stats.resonancesTriggered + battle.resonancesThisBattle,
      ultimatesUsed: run.stats.ultimatesUsed + battle.ultimatesThisBattle,
    },
    updatedAt: Date.now(),
  };
}
