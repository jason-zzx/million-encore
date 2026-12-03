import { describe, expect, it } from 'vitest';
import { ACT_MAP } from '../../data/acts';
import { ENEMY_MAP } from '../../data/enemies';
import { IDOL_MAP } from '../../data/idols';
import {
  applyPostBattleToRoster,
  applyRelicAcquisitionToRun,
  beginNextPlayerTurn,
  computeEffectiveMaxHp,
  createBattleState,
  endPlayerTurn,
  executeEnemyStep,
  getBossPhaseDmgMult,
  getScaledEnemyPreview,
  resolveResonanceIfFull,
  swapActivePositions,
  swapBenchIdol,
  useIdolSkill,
  usePersonalBurst,
  useTacticalCard,
  useUnitUltimate,
} from '../battleEngine';
import { generateActMap, getFutureReachableNodeIds, getReachableNodeIds } from '../mapGenerator';
import { DEFAULT_META, settleRunToMeta } from '../storage';
import type { IdolId, RunState } from '../../types/game';

function makeTestRun(
  activeOrder: IdolId[],
  benchOrder: IdolId[] = [],
  difficulty: 'normal' | 'million_mix' = 'normal',
): RunState {
  const roster = {} as RunState['roster'];
  for (const id of [...activeOrder, ...benchOrder]) {
    const base = IDOL_MAP[id].starStats[1];
    roster[id] = { id, stars: 1, hp: base.hp, maxHp: base.hp, bonusAtk: 0, bonusHp: 0 };
  }
  return {
    scenarioId: 'theater_tour',
    difficulty,
    act: 1,
    funds: 50,
    roster,
    activeOrder,
    benchOrder,
    relicIds: ['theater_ticket'],
    pocketCards: ['wild_transpose', 'stamina_candy_pack', 'encore_overdrive'],
    forecastId: 'forecast_vocal_wind',
    map: generateActMap(1, 42),
    stats: {
      battlesWon: 0,
      totalTurns: 0,
      enemiesDefeated: 0,
      resonancesTriggered: 0,
      ultimatesUsed: 0,
    },
    spentGoldThisRun: 0,
    seed: 42,
    updatedAt: Date.now(),
  };
}

describe('Adventurer Map & Turn-Based RPG Combat Engine', () => {
  it('generates valid 6-layer strictly planar (zero-crossing) Act maps across 50 seeds', () => {
    const map = generateActMap(1, 12345);
    expect(map.layers).toHaveLength(6);
    expect(map.layers[0]).toHaveLength(1);
    expect(map.layers[5][0].type).toBe('boss');
    expect(getReachableNodeIds(map)).toEqual([map.layers[0][0].id]);

    for (let seed = 1; seed <= 50; seed += 1) {
      for (const act of [1, 2, 3, 4] as const) {
        const m = generateActMap(act, seed * 97);
        for (let l = 0; l < m.layers.length - 1; l += 1) {
          const cur = m.layers[l];
          const nxt = m.layers[l + 1];
          const nxtIdxById = new Map(nxt.map((n, idx) => [n.id, idx]));
          const incoming = new Set<string>();

          let prevMaxTarget = -1;
          for (const node of cur) {
            expect(node.nextIds.length).toBeGreaterThanOrEqual(1);
            const targets = node.nextIds.map((id) => nxtIdxById.get(id)!);
            for (const tid of node.nextIds) incoming.add(tid);
            const minT = Math.min(...targets);
            const maxT = Math.max(...targets);
            expect(minT).toBeGreaterThanOrEqual(prevMaxTarget);
            prevMaxTarget = maxT;
          }
          expect(incoming.size).toBe(nxt.length);
        }
      }
    }
  });

  it('deducts AP, applies skill damage, and triggers Vo×3 piercing resonance', () => {
    const run = makeTestRun(['mirai', 'shizuka', 'julia']);
    let battle = createBattleState(run, ['gyokai_trooper']);
    const startHp = battle.enemies[0].hp;
    const startAp = battle.ap;

    battle = useIdolSkill(battle, 'mirai', 1);
    battle = useIdolSkill(battle, 'shizuka', 1);
    expect(battle.ap).toBe(startAp - 2);
    expect(battle.resonanceTrack).toEqual(['vocal', 'vocal']);

    battle = useIdolSkill(battle, 'julia', 1);
    expect(battle.resonanceTrack).toEqual([]);
    expect(battle.enemies[0].hp).toBeLessThan(startHp);
    expect(battle.enemies[0].vulnerableTurns).toBeGreaterThanOrEqual(2);
    expect(battle.resonancesThisBattle).toBe(1);
    expect(battle.events.some((e) => e.text.includes('Vo×3'))).toBe(true);
  });

  it('triggers Da×3 AP refund and Vi×3 shield + Encore boost', () => {
    const runDa = makeTestRun(['emily', 'mizuki', 'konomi']);
    let bDa = createBattleState(runDa, ['boss_chupacabra']);
    bDa = useIdolSkill(bDa, 'emily', 1);
    bDa = useIdolSkill(bDa, 'mizuki', 1);
    bDa = useIdolSkill(bDa, 'konomi', 1);
    expect(bDa.ap).toBe(bDa.maxAp - 1);
    expect(bDa.active[0].evadeCharges).toBeGreaterThanOrEqual(1);

    const runVi = makeTestRun(['yuriko', 'matsuri', 'tsubasa']);
    let bVi = createBattleState(runVi, ['boss_chupacabra']);
    bVi = useIdolSkill(bVi, 'yuriko', 1);
    bVi = useIdolSkill(bVi, 'matsuri', 1);
    bVi = useIdolSkill(bVi, 'tsubasa', 1);
    expect(bVi.active.every((i) => i.shield > 0)).toBe(true);
    expect(bVi.encoreGauge).toBeGreaterThanOrEqual(35);
  });

  it('triggers Vo+Da+Vi 三维协奏 to interrupt enemy charging Ultimate and skip charged_ult', () => {
    const run = makeTestRun(['mirai', 'emily', 'yuriko']);
    let battle = createBattleState(run, ['boss_chupacabra']);
    battle = {
      ...battle,
      enemies: battle.enemies.map((e) => ({
        ...e,
        intentIndex: 2, // 'charge' in boss_chupacabra intents (index 3 is charged_ult)
        currentIntent: { type: 'charge', label: '深呼吸蓄力中…' },
      })),
    };

    battle = useIdolSkill(battle, 'mirai', 1);
    battle = useIdolSkill(battle, 'emily', 1);
    battle = useIdolSkill(battle, 'yuriko', 1);

    expect(battle.enemies[0].currentIntent.type).toBe('stunned');
    expect(battle.enemies[0].weakTurns).toBeGreaterThanOrEqual(1);
    expect(battle.events.some((e) => e.kind === 'interrupt' && e.text.includes('三维协奏'))).toBe(true);

    // Enemy turn should execute 'stunned' (0 damage) and advance past 'charged_ult' back to index 0
    const hpBefore = battle.active[0].hp;
    battle = endPlayerTurn(battle);
    expect(battle.active[0].hp).toBe(hpBefore);
    expect(battle.enemies[0].currentIntent.type).toBe('attack');
  });

  it('supports sequential executeEnemyStep + beginNextPlayerTurn, bench regen, and KO substitution', () => {
    const run = makeTestRun(['mirai', 'shizuka', 'tsubasa'], ['kaori']);
    let battle = createBattleState(run, ['akane_doll', 'mini_chupa']);
    battle = {
      ...battle,
      bench: battle.bench.map((b) => ({ ...b, hp: 50 })),
    };

    battle = executeEnemyStep(battle, 0);
    expect(battle.events.some((e) => e.sourceEnemyUid === battle.enemies[0].uid)).toBe(true);
    battle = executeEnemyStep(battle, 1);
    battle = beginNextPlayerTurn(battle);
    expect(battle.turn).toBe(2);
    expect(battle.bench[0].hp).toBeGreaterThan(50);

    // Swap shizuka out and kaori in
    battle = swapBenchIdol(battle, 1, 0);
    expect(battle.active[1].id).toBe('kaori');

    const singleRun = makeTestRun(['mirai'], ['kaori']);
    let singleBattle = createBattleState(singleRun, ['akane_doll']);
    singleBattle = {
      ...singleBattle,
      active: [{ ...singleBattle.active[0], hp: 1, shield: 0, evadeCharges: 0 }],
      enemies: [{ ...singleBattle.enemies[0], currentIntent: { type: 'attack', label: '必杀', power: 999 } }],
    };
    singleBattle = endPlayerTurn(singleBattle);
    expect(singleBattle.status).toBe('ongoing');
    expect(singleBattle.active[0].id).toBe('kaori');
    expect(singleBattle.bench[0].ko).toBe(true);
  });

  it('executes tactical cards, Unit Cut-in Ultimates, and tracks RunStats', () => {
    const run = makeTestRun(['mirai', 'shizuka', 'tsubasa'], ['kaori']);
    let battle = createBattleState(run, ['boss_chupacabra']);
    battle = { ...battle, resonanceTrack: ['vocal', 'dance'] };

    battle = useTacticalCard(battle, 0);
    expect(battle.resonanceTrack).toEqual([]);
    expect(battle.events.some((e) => e.text.includes('三维协奏'))).toBe(true);

    battle = { ...battle, encoreGauge: 100 };
    battle = useUnitUltimate(battle, 'strawberry_pop_moon');
    expect(battle.encoreGauge).toBe(0);
    expect(battle.ultimatesThisBattle).toBe(1);
    expect(battle.events.some((e) => e.kind === 'cutin' && e.unitId === 'strawberry_pop_moon')).toBe(true);

    // Unactivated unit ultimate is ignored and does not spend Encore
    const ignoredUlt = useUnitUltimate({ ...battle, encoreGauge: 100 }, 'tristar_vision');
    expect(ignoredUlt.encoreGauge).toBe(100);
    expect(ignoredUlt.ultimatesThisBattle).toBe(1);

    battle = {
      ...battle,
      bench: battle.bench.map((b) => ({ ...b, hp: 0, ko: true })),
    };
    const updatedRun = applyPostBattleToRoster(run, battle);
    expect(updatedRun.roster.kaori.hp).toBeGreaterThan(0);
    expect(updatedRun.stats.battlesWon).toBe(1);
    expect(updatedRun.stats.ultimatesUsed).toBe(1);
    expect(resolveResonanceIfFull(battle).resonanceTrack).toEqual([]);
  });

  it('aligns Mirai left-neighbor buff visually, supports in-battle swapActivePositions, combatLogs, backline_attack & M2 relics/cards', () => {
    // Visual order left-to-right is reverse(active): [tsubasa (idx2), shizuka (idx1), mirai (idx0 frontline)]
    const run = makeTestRun(['mirai', 'shizuka', 'tsubasa']);
    run.relicIds = [
      'mirai_hairpin',
      'tsumugi_kimono_ribbon',
      'minako_mega_fried_rice',
      'twins_prank_spring',
    ];
    run.pocketCards = ['double_harmony', 'shield_breaker_chord', 'quick_encore_charge'];

    let battle = createBattleState(run, ['death_chuppa']);
    expect(battle.combatLogs.length).toBeGreaterThanOrEqual(1);
    // mirai_hairpin gave frontline Mirai +14 shield
    expect(battle.active[0].shield).toBeGreaterThanOrEqual(14);

    // Mirai (idx 0, rightmost) skill1 should buff visual left neighbor Shizuka (idx 1) with 2-turn tempAtkBuffPct
    const shizukaBefore = battle.active[1].tempAtkBuffPct;
    const tsubasaBefore = battle.active[2].tempAtkBuffPct;
    battle = useIdolSkill(battle, 'mirai', 1);
    expect(battle.active[1].tempAtkBuffPct).toBe(shizukaBefore + 20);
    expect(battle.active[2].tempAtkBuffPct).toBe(tsubasaBefore);

    // Swap active positions: swap Mirai (0) with Tsubasa (2) -> Tsubasa becomes frontline (0)
    battle = swapActivePositions(battle, 0, 2);
    expect(battle.active[0].id).toBe('tsubasa');

    // death_chuppa's 1st intent is backline_attack -> hits rearmost living idol (idx 2, Mirai)
    const beforeRearHp = battle.active[2].hp + battle.active[2].shield;
    battle = executeEnemyStep(battle, 0);
    expect(battle.active[2].hp + battle.active[2].shield).toBeLessThan(beforeRearHp);

    // Tactical card: quick_encore_charge (+45 Encore, +1 AP)
    const apBefore = battle.ap;
    const encoreBefore = battle.encoreGauge;
    battle = useTacticalCard(battle, 2, null, 'tsubasa');
    expect(battle.ap).toBe(apBefore + 1);
    expect(battle.encoreGauge).toBeGreaterThan(encoreBefore);

    // Tactical card: shield_breaker_chord (strips armor & deals 45 dmg)
    const enemyHpBefore = battle.enemies[0].hp;
    battle = useTacticalCard(battle, 1);
    expect(battle.enemies[0].hp).toBe(enemyHpBefore - 45);
    expect(battle.combatLogs.length).toBeGreaterThan(3);
  });

  it('heals equal HP delta on Max HP relic gain (misaki_sewing_machine & minako_mega_fried_rice)', () => {
    const run = makeTestRun(['mirai', 'shizuka', 'tsubasa']);
    const baseMaxHp = run.roster.mirai.maxHp;
    run.roster.mirai.hp = baseMaxHp - 50;

    // Gaining misaki_sewing_machine (+18% Max HP) increases maxHp and heals exact delta
    const expectedAfterSewing = Math.round(baseMaxHp * 1.18);
    const deltaSewing = expectedAfterSewing - baseMaxHp;
    const afterSewing = applyRelicAcquisitionToRun(run, 'misaki_sewing_machine');
    expect(computeEffectiveMaxHp(afterSewing.roster.mirai, afterSewing.relicIds)).toBe(expectedAfterSewing);
    expect(afterSewing.roster.mirai.maxHp).toBe(expectedAfterSewing);
    expect(afterSewing.roster.mirai.hp).toBe(baseMaxHp - 50 + deltaSewing);

    // Gaining minako_mega_fried_rice (+35% Max HP, total 1.53x) also heals exact further delta
    const expectedAfterRice = Math.round(baseMaxHp * 1.53);
    const deltaRice = expectedAfterRice - expectedAfterSewing;
    const afterRice = applyRelicAcquisitionToRun(afterSewing, 'minako_mega_fried_rice');
    expect(afterRice.roster.mirai.maxHp).toBe(expectedAfterRice);
    expect(afterRice.roster.mirai.hp).toBe(baseMaxHp - 50 + deltaSewing + deltaRice);
  });

  it('scales Konomi 2AP skill multiplicatively with funds (1794G -> ~4.93x vs 1AP) and applies Konomi bench aura', () => {
    const run1794 = makeTestRun(['konomi', 'mirai', 'shizuka']);
    run1794.funds = 1794;
    const battle1 = { ...createBattleState(run1794, ['boss_chupacabra']), partyNextCrit: true };
    const enemyHpBefore1 = battle1.enemies[0].hp;
    const afterS1 = useIdolSkill(battle1, 'konomi', 1, battle1.enemies[0].uid);
    const dmg1 = enemyHpBefore1 - afterS1.enemies[0].hp;

    const battle2 = createBattleState(run1794, ['boss_chupacabra']);
    // Avoid resonance clearing and random crit interference on comparison
    const b2 = { ...battle2, resonanceTrack: [] as typeof battle2.resonanceTrack, partyNextCrit: true };
    const enemyHpBefore2 = b2.enemies[0].hp;
    const afterS2 = useIdolSkill(b2, 'konomi', 2, b2.enemies[0].uid);
    const dmg2 = enemyHpBefore2 - afterS2.enemies[0].hp;

    // 1AP is 1.0x; 2AP at 1794G is capped at +240% => 1.45 * 3.4 = 4.93x
    expect(dmg2).toBeGreaterThanOrEqual(Math.floor(dmg1 * 4.5));

    // Konomi on bench still grants +10% ATK passive aura (measure HP + armor damage)
    const noBenchRun = makeTestRun(['mirai', 'shizuka', 'tsubasa']);
    const withKonomiBench = makeTestRun(['mirai', 'shizuka', 'tsubasa'], ['konomi']);
    const bNoBench = { ...createBattleState(noBenchRun, ['boss_chupacabra']), partyNextCrit: true };
    const bWithKonomi = { ...createBattleState(withKonomiBench, ['boss_chupacabra']), partyNextCrit: true };
    const afterNoKonomi = useIdolSkill(bNoBench, 'shizuka', 1, bNoBench.enemies[0].uid).enemies[0];
    const afterWithKonomi = useIdolSkill(bWithKonomi, 'shizuka', 1, bWithKonomi.enemies[0].uid).enemies[0];
    const dmgNoKonomi =
      bNoBench.enemies[0].hp + bNoBench.enemies[0].armor - (afterNoKonomi.hp + afterNoKonomi.armor);
    const dmgWithKonomi =
      bWithKonomi.enemies[0].hp + bWithKonomi.enemies[0].armor - (afterWithKonomi.hp + afterWithKonomi.armor);
    expect(dmgWithKonomi).toBeGreaterThan(dmgNoKonomi);
  });

  it('implements anna_handheld even-turn +1 AP & +8% Encore, pocket card persistence, and otome_storm (partial 3/5 & full 5/5)', () => {
    const run = makeTestRun(['anna', 'mirai', 'tsubasa']);
    run.relicIds = ['anna_handheld'];
    run.pocketCards = ['quick_encore_charge', 'double_harmony'];

    let battle = createBattleState(run, ['boss_chupacabra']);
    battle = useTacticalCard(battle, 0);
    // Consumable pocket card is consumed and persisted post-battle
    expect(battle.pocketCards).toHaveLength(1);
    const postRun = applyPostBattleToRoster(run, battle);
    expect(postRun.pocketCards).toHaveLength(1);

    // Turn 2 (even turn) grants +1 AP & +8% Encore (10% with Angel-2) from anna_handheld
    const encoreBeforeEnd = battle.encoreGauge;
    battle = beginNextPlayerTurn(battle);
    expect(battle.turn).toBe(2);
    expect(battle.ap).toBe(battle.maxAp + 1);
    expect(battle.encoreGauge).toBe(encoreBeforeEnd + 10);

    // Partial Otome Storm (3/5: mirai + tsubasa + anna) grants 1.3x first skill
    const partialRun = makeTestRun(['mirai', 'tsubasa', 'anna']);
    const partialBattle = createBattleState(partialRun, ['boss_chupacabra']);
    expect(partialBattle.partialUnitIds).toContain('otome_storm');
    expect(partialBattle.activeUnitIds).not.toContain('otome_storm');

    // Full Otome Storm 5-member active unit (mirai + tsubasa + yuriko + anna + mizuki)
    const otomeRun = makeTestRun(['mirai', 'tsubasa', 'yuriko', 'anna', 'mizuki']);
    const otomeBattle = createBattleState(otomeRun, ['boss_chupacabra']);
    expect(otomeBattle.activeUnitIds).toContain('otome_storm');
    expect(otomeBattle.maxAp).toBe(5);
    expect(otomeBattle.ap).toBe(5);

    // First skill of turn (skillsUsedThisTurn === 0) deals 1.75x damage compared to 2nd skill of turn
    const bFirst = {
      ...otomeBattle,
      resonanceTrack: [] as typeof otomeBattle.resonanceTrack,
      partyNextCrit: true,
    };
    const afterFirst = useIdolSkill(bFirst, 'yuriko', 1, bFirst.enemies[0].uid);
    const firstSkillDmg = bFirst.enemies[0].hp - afterFirst.enemies[0].hp;

    const bSecond = {
      ...otomeBattle,
      resonanceTrack: [] as typeof otomeBattle.resonanceTrack,
      skillsUsedThisTurn: 1,
      partyNextCrit: true,
    };
    const afterSecond = useIdolSkill(bSecond, 'yuriko', 1, bSecond.enemies[0].uid);
    const secondSkillDmg = bSecond.enemies[0].hp - afterSecond.enemies[0].hp;

    expect(firstSkillDmg).toBeGreaterThanOrEqual(Math.floor(secondSkillDmg * 1.7));
  });

  it('executes Million Mix Personal Bursts across different idols when Encore >= 50', () => {
    const run = makeTestRun(['emily', 'shizuka', 'mizuki'], ['kaori'], 'million_mix');
    let battle = createBattleState(run, ['boss_chupacabra']);
    // MM Act 1 starts at 4 AP (5 AP unlocked at Act 3+)
    expect(battle.maxAp).toBe(4);
    battle = { ...battle, encoreGauge: 40 };
    // Rejected below 50 Encore
    expect(usePersonalBurst(battle, 'emily').encoreGauge).toBe(40);

    // Emily: costs 50 Encore, hits 4x piercing crits & grants +1 AP
    battle = { ...battle, encoreGauge: 100 };
    const apBefore = battle.ap;
    const hpBeforeEmily = battle.enemies[0].hp;
    battle = usePersonalBurst(battle, 'emily');
    expect(battle.encoreGauge).toBe(50);
    expect(battle.ap).toBe(apBefore + 1);
    expect(battle.enemies[0].hp).toBeLessThan(hpBeforeEmily);
    // Personal burst is limited to once per idol per turn
    expect(usePersonalBurst(battle, 'emily').encoreGauge).toBe(50);

    // Mizuki: costs 50 Encore, deals damage, adds +22 team shield, +25 fundsSnapshot, +20 Encore
    const shieldBefore = battle.active[0].shield;
    const fundsBefore = battle.fundsSnapshot;
    battle = usePersonalBurst(battle, 'mizuki');
    expect(battle.encoreGauge).toBe(20);
    expect(battle.active[0].shield).toBe(shieldBefore + 22);
    expect(battle.fundsSnapshot).toBe(fundsBefore + 25);

    // Shizuka: scales off swordStacks (needs Encore >= 50)
    battle = { ...battle, encoreGauge: 50 };
    const hpBeforeShizuka = battle.enemies[0].hp;
    battle = usePersonalBurst(battle, 'shizuka');
    expect(battle.encoreGauge).toBe(0);
    expect(battle.enemies[0].hp).toBeLessThan(hpBeforeShizuka);
  });

  it('enforces bench-only auras, Matsuri bench +25% heal/shield, evade counter-attacks, and archetype relics', () => {
    // Bench aura strictly requires bench seat (Matsuri active does NOT self-buff; Matsuri on bench buffs Kaori)
    const activeMatsuriRun = makeTestRun(['matsuri', 'mirai', 'shizuka']);
    activeMatsuriRun.roster.mirai.hp = 40;
    const bActiveOnly = createBattleState(activeMatsuriRun, ['akane_doll']);
    const shieldGainNoBench =
      useIdolSkill(bActiveOnly, 'matsuri', 1).active[1].shield - bActiveOnly.active[1].shield;
    expect(shieldGainNoBench).toBe(18);

    const benchMatsuriRun = makeTestRun(['kaori', 'mirai', 'shizuka'], ['matsuri']);
    const bWithBenchMatsuri = createBattleState(benchMatsuriRun, ['akane_doll']);
    const shieldGainWithBench =
      useIdolSkill(bWithBenchMatsuri, 'kaori', 2).active[0].shield - bWithBenchMatsuri.active[0].shield;
    expect(shieldGainWithBench).toBe(18); // 14 * 1.25 = 17.5 -> 18

    // Evade triggers enemy_attack VFX + counter-attack + umi_ballet_shoes boost
    const evadeRun = makeTestRun(['emily', 'mirai', 'shizuka']);
    evadeRun.relicIds = ['umi_ballet_shoes'];
    let bEvade = createBattleState(evadeRun, ['akane_doll']);
    bEvade = useIdolSkill(bEvade, 'emily', 1); // grants 1 evadeCharge
    const dollHpBefore = bEvade.enemies[0].hp;
    const prevSeqEvade = bEvade.nextEventSeq;
    bEvade = executeEnemyStep(bEvade, 0);
    expect(bEvade.enemies[0].hp).toBeLessThan(dollHpBefore);
    const evadeEvents = bEvade.events.filter((ev) => ev.id > prevSeqEvade);
    expect(evadeEvents).toContainEqual(
      expect.objectContaining({
        kind: 'status',
        vfx: 'enemy_attack',
        sourceEnemyUid: bEvade.enemies[0].uid,
        targetIdolId: 'emily',
        text: '灵巧闪避！',
      }),
    );
    expect(evadeEvents).toContainEqual(
      expect.objectContaining({ kind: 'damage', targetEnemyUid: bEvade.enemies[0].uid, delayGroup: 1 }),
    );

    // 3-star Shizuka + momoko_step_stool retains 75% swordStacks
    const shizukaRun = makeTestRun(['shizuka', 'mirai', 'tsubasa']);
    shizukaRun.roster.shizuka.stars = 3;
    shizukaRun.relicIds = ['momoko_step_stool'];
    let bShi = createBattleState(shizukaRun, ['boss_chupacabra']);
    bShi = {
      ...bShi,
      active: bShi.active.map((a) => (a.id === 'shizuka' ? { ...a, swordStacks: 4 } : a)),
    };
    bShi = useIdolSkill(bShi, 'shizuka', 2);
    expect(bShi.active[0].swordStacks).toBe(3);

    // tomoka_sky_fan keeps 80% shield across turns and blasts on Vi*3 (75%) / party shield (50%)
    const fanRun = makeTestRun(['kaori', 'yuriko', 'tsubasa']);
    fanRun.relicIds = ['tomoka_sky_fan'];
    let bFan = createBattleState(fanRun, ['boss_chupacabra']);
    const bossHpBeforeFan = bFan.enemies[0].hp;
    bFan = useIdolSkill(bFan, 'kaori', 2); // +14 party shield x 3 = 42 -> 50% (21) piercing blast
    expect(bossHpBeforeFan - bFan.enemies[0].hp).toBe(21);
    bFan = beginNextPlayerTurn(bFan);
    expect(bFan.active[0].shield).toBe(Math.floor(14 * 0.8)); // 80% retention

    // theater_lift_platform grants +1 AP & double note on first bench swap
    const liftRun = makeTestRun(['mirai', 'yuriko', 'tsubasa'], ['anna']);
    liftRun.relicIds = ['theater_lift_platform'];
    let bLift = createBattleState(liftRun, ['boss_chupacabra']);
    const apPreSwap = bLift.ap;
    bLift = swapBenchIdol(bLift, 0, 0);
    expect(bLift.ap).toBe(apPreSwap + 1);
    bLift = useIdolSkill(bLift, 'anna', 1);
    expect(bLift.resonanceTrack).toEqual(['vocal', 'vocal']);

    // takagi_credit_card deals 1.5x gold gained as piercing damage
    const cardRun = makeTestRun(['konomi', 'mirai', 'shizuka']);
    cardRun.relicIds = ['takagi_credit_card'];
    let bCard = createBattleState(cardRun, ['boss_chupacabra']);
    bCard = useIdolSkill(bCard, 'konomi', 1);
    expect(bCard.events.some((e) => e.text.includes('信用卡弹幕'))).toBe(true);

    // Ophiuchus (kaori + tsumugi): bench heal pct = (0.08 + 0.10 kaori on bench) * 1.2 = 0.216
    const ophRun = makeTestRun(['tsumugi', 'mirai', 'shizuka'], ['kaori']);
    ophRun.roster.kaori.hp = 10;
    let ophBattle = createBattleState(ophRun, ['akane_doll']);
    const kaoriBefore = ophBattle.bench[0].hp;
    const expectedBenchHeal = Math.round(ophBattle.bench[0].maxHp * ((0.08 + 0.1) * 1.2));
    ophBattle = beginNextPlayerTurn(ophBattle);
    expect(ophBattle.bench[0].hp).toBe(kaoriBefore + expectedBenchHeal);
  });

  it('caps Tsumugi marks at 6 across turns, scales platinum_mic unit heal, and previews MM enemies accurately', () => {
    const tsumugiRun = makeTestRun(['tsumugi', 'mirai', 'kaori']);
    expect(IDOL_MAP.tsumugi.skill1.targetType).toBe('single_enemy');
    let b = createBattleState(tsumugiRun, ['boss_chupacabra']);
    for (let i = 0; i < 4; i += 1) {
      b = useIdolSkill(b, 'tsumugi', 1);
      b = beginNextPlayerTurn(b);
    }
    // 4 casts x +2 marks capped at 6 and retained across turns
    expect(b.active[0].marks).toBe(6);
    b = useIdolSkill(b, 'tsumugi', 2);
    expect(b.active[0].marks).toBe(0);

    // platinum_mic boosts Decided unit ultimate heal by 1.35x (0.18 * 1.35 = 0.243)
    const micRun = makeTestRun(['matsuri', 'konomi', 'mirai']);
    micRun.relicIds = ['platinum_mic'];
    micRun.roster.mirai.hp = 20;
    let bMic = createBattleState(micRun, ['boss_chupacabra']);
    bMic = { ...bMic, encoreGauge: 100 };
    const miraiHpBefore = bMic.active[2].hp;
    bMic = useUnitUltimate(bMic, 'decided');
    expect(bMic.active[2].hp - miraiHpBefore).toBe(Math.round(bMic.active[2].maxHp * (0.18 * 1.35)));

    // getScaledEnemyPreview matches createBattleState on Million Mix
    const mmRun = makeTestRun(['mirai', 'shizuka', 'tsubasa'], [], 'million_mix');
    const mmBattle = createBattleState(mmRun, ['boss_chupacabra']);
    const mmPreview = getScaledEnemyPreview('boss_chupacabra', 'million_mix');
    expect(mmPreview.maxHp).toBe(mmBattle.enemies[0].maxHp);
    expect(mmPreview.armorStart).toBe(mmBattle.enemies[0].armor);
    expect(mmPreview.intents[0].power).toBe(mmBattle.enemies[0].currentIntent.power);
  });

  it('tracks run codex discoveries across battles and settles into meta only on victory or defeat', () => {
    const run = makeTestRun(['mirai', 'shizuka', 'tsubasa']);
    run.seenCardIds = ['wild_transpose', 'stamina_candy_pack', 'encore_overdrive'];
    let battle1 = createBattleState(run, ['akane_doll', 'mini_chupa']);
    battle1 = useTacticalCard(battle1, 0); // consumes wild_transpose
    const afterWin1 = applyPostBattleToRoster(run, battle1);

    expect(afterWin1.pocketCards).not.toContain('wild_transpose');
    expect(afterWin1.defeatedEnemyIds).toEqual(['akane_doll', 'mini_chupa']);
    expect(afterWin1.triggeredUnitIds).toContain('strawberry_pop_moon');

    // Victory settlement records consumed cards, roster idols, relics, units, and defeated enemies
    const victoryMeta = settleRunToMeta(DEFAULT_META, afterWin1, { isVictory: true });
    expect(victoryMeta.millionMixUnlocked).toBe(true);
    expect(victoryMeta.clearedNormalCount).toBe(1);
    expect(victoryMeta.seenIdols).toEqual(['mirai', 'shizuka', 'tsubasa']);
    expect(victoryMeta.seenRelics).toEqual(['theater_ticket']);
    expect(victoryMeta.seenCards).toContain('wild_transpose');
    expect(victoryMeta.triggeredUnits).toContain('strawberry_pop_moon');
    expect(victoryMeta.defeatedEnemies).toEqual(['akane_doll', 'mini_chupa']);

    // Defeat settlement records prior discoveries plus only enemies killed in the final battle
    const battle2 = createBattleState(afterWin1, ['gyokai_trooper', 'boss_chupacabra']);
    battle2.enemies[0].hp = 0;
    const defeatMeta = settleRunToMeta(DEFAULT_META, afterWin1, {
      isVictory: false,
      battle: battle2,
    });
    expect(defeatMeta.millionMixUnlocked).toBe(false);
    expect(defeatMeta.clearedNormalCount).toBe(0);
    expect(defeatMeta.defeatedEnemies).toEqual(['akane_doll', 'mini_chupa', 'gyokai_trooper']);
    expect(defeatMeta.defeatedEnemies).not.toContain('boss_chupacabra');
  });

  it('implements the 3 new starter relics (tristar_baton, hanasakuya_fan, tintme_picture_book)', () => {
    // 1. tristar_baton: Trinity grants +10% perm ATK & first-per-turn +1 AP
    const triRun = makeTestRun(['kotoha', 'megumi', 'elena']);
    triRun.relicIds = ['tristar_baton'];
    let bTri = createBattleState(triRun, ['boss_chupacabra']);
    bTri = { ...bTri, resonanceTrack: ['vocal', 'visual'] };
    const apBefore = bTri.ap;
    bTri = useIdolSkill(bTri, 'elena', 1); // Da completes Trinity -> -1 AP +1 AP from baton = net 0
    expect(bTri.ap).toBe(apBefore);
    expect(bTri.active[0].atkBuffPct).toBe(10);

    // 2. hanasakuya_fan: mark detonation refunds +1 AP & +10 shield; enemy-turn evade counter carries +1 AP to next turn
    const hanaRun = makeTestRun(['tsumugi', 'emily', 'tomoka']);
    hanaRun.relicIds = ['hanasakuya_fan'];
    let bHana = createBattleState(hanaRun, ['akane_doll']);
    // Hanasakuya unit starts with Tsumugi 2 marks (Emily no longer gets starting evade)
    expect(bHana.active[0].marks).toBe(2);
    expect(bHana.active[1].evadeCharges).toBe(0);
    const apPreMark = bHana.ap;
    bHana = useIdolSkill(bHana, 'tsumugi', 2); // -2 AP + 1 AP from fan
    expect(bHana.ap).toBe(apPreMark - 1);
    expect(bHana.active[0].shield).toBeGreaterThanOrEqual(10);

    // On new turn, enemy hitting Emily's evade triggers hanasakuya_fan -> next player turn starts with maxAp + 1
    bHana = beginNextPlayerTurn(bHana);
    bHana = {
      ...bHana,
      active: [{ ...bHana.active[1], evadeCharges: 1 }, bHana.active[0], bHana.active[2]],
    };
    bHana = endPlayerTurn(bHana);
    expect(bHana.ap).toBe(bHana.maxAp + 1);

    // 3. tintme_picture_book: 1 AP skills grant +6 extra Encore; Ult/Burst grants +12% perm ATK
    const tinRun = makeTestRun(['momoko', 'iku', 'tamaki']);
    tinRun.relicIds = ['tintme_picture_book'];
    let bTin = createBattleState(tinRun, ['boss_chupacabra']);
    bTin = useIdolSkill(bTin, 'tamaki', 1); // base 8 + 6 book = 14 * 1.25 (TIntMe!, only 1 Angel) = 18 (+16 if 10% crit deals exact 39)
    expect(bTin.encoreGauge).toBe(bTin.lucky39Used ? 34 : 18);
    bTin = { ...bTin, encoreGauge: 100 };
    bTin = useUnitUltimate(bTin, 'tintme');
    expect(bTin.active[0].atkBuffPct).toBe(12);
  });

  it('implements 9 new idols skills, bench auras, star-3 awakenings, and MM personal bursts', () => {
    // Kotoha bench (+16 frontline shield, -12% damage) + Miya bench (shield keep +35%, cap 80%) + Tomoka bench end-turn heal
    const benchRun = makeTestRun(['kotoha', 'iku', 'umi'], ['miya', 'tomoka']);
    benchRun.roster.kotoha.stars = 3;
    benchRun.roster.iku.stars = 3;
    benchRun.roster.umi.stars = 3;
    let b = createBattleState(benchRun, ['boss_chupacabra']);
    b = useIdolSkill(b, 'iku', 1);
    const ikuShieldPre = b.active[1].shield;
    b = beginNextPlayerTurn(b);
    expect(b.active[1].shield).toBe(Math.floor(ikuShieldPre * 0.8)); // 0.5 + 0.35 Miya capped at 0.8

    // Umi ★3 2AP skill refunds +1 AP & +5% perm ATK; Kotoha bench protects frontline (+16 shield + theater_ticket +8 = 24)
    const kotohaBenchRun = makeTestRun(['umi', 'iku', 'momoko'], ['kotoha', 'tomoka']);
    kotohaBenchRun.roster.umi.stars = 3;
    let bUmi = createBattleState(kotohaBenchRun, ['akane_doll']);
    expect(bUmi.active[0].shield).toBe(24);
    const apUmiPre = bUmi.ap;
    bUmi = useIdolSkill(bUmi, 'umi', 2);
    expect(bUmi.ap).toBe(apUmiPre - 1); // -2 AP + 1 AP from Umi ★3
    expect(bUmi.active[0].atkBuffPct).toBe(15); // theater_ticket +10 + Umi ★3 +5

    // Megumi ★3 Hearty!! triggers follow-up on ally 2AP skill; Tamaki ★3 4-hit bounce + bench +20G
    const megumiRun = makeTestRun(['megumi', 'momoko', 'elena'], ['tamaki']);
    megumiRun.roster.megumi.stars = 3;
    megumiRun.roster.elena.stars = 3;
    let bMeg = createBattleState(megumiRun, ['boss_chupacabra']);
    bMeg = useIdolSkill(bMeg, 'momoko', 2); // triggers Megumi Hearty!! follow-up
    expect(bMeg.events.some((e) => e.actorId === 'megumi')).toBe(true);
    const postMeg = applyPostBattleToRoster(megumiRun, bMeg);
    expect(postMeg.funds).toBeGreaterThanOrEqual(megumiRun.funds + ENEMY_MAP.boss_chupacabra.goldReward + 20);

    // Miya ★3 first 2AP skill refunds +1 AP & cleanses jam; MM personal bursts execute cleanly
    const miyaRun = makeTestRun(['miya', 'tomoka', 'momoko'], [], 'million_mix');
    miyaRun.roster.miya.stars = 3;
    let bMiya = createBattleState(miyaRun, ['boss_chupacabra']);
    bMiya = { ...bMiya, resonanceTrack: ['jam', 'visual'], encoreGauge: 100 };
    const apMiyaPre = bMiya.ap;
    bMiya = useIdolSkill(bMiya, 'miya', 2);
    expect(bMiya.ap).toBe(apMiyaPre - 1);
    expect(bMiya.resonanceTrack).toEqual(['visual', 'visual']); // jam cleansed, Vi added
    bMiya = usePersonalBurst(bMiya, 'tomoka');
    expect(bMiya.enemies[0].vulnerableTurns).toBeGreaterThanOrEqual(2);
    expect(bMiya.enemies[0].weakTurns).toBeGreaterThanOrEqual(2);
  });

  it('implements all 12 new official unit synergies passives and Cut-in Ultimates', () => {
    // Last Actress 3/5 partial & 5/5 full (+1 AP on first 2AP skill)
    const laPartial = createBattleState(makeTestRun(['kotoha', 'momoko', 'tsumugi']), ['boss_chupacabra']);
    expect(laPartial.partialUnitIds).toContain('last_actress');
    const laFullRun = makeTestRun(['kotoha', 'momoko', 'tsumugi', 'mizuki', 'konomi']);
    let bLa = createBattleState(laFullRun, ['boss_chupacabra']);
    expect(bLa.activeUnitIds).toContain('last_actress');
    const apLa = bLa.ap;
    bLa = useIdolSkill(bLa, 'mizuki', 2);
    expect(bLa.ap).toBe(apLa - 1);
    bLa = { ...bLa, encoreGauge: 100 };
    bLa = useUnitUltimate(bLa, 'last_actress');
    expect(bLa.enemies[0].armor).toBe(0);

    // EScape follow-up + Mighty Sailors shield-break Encore & ult interrupt + Hello Your Angel heal->shield
    const escRun = makeTestRun(['megumi', 'julia', 'tsubasa', 'umi', 'yuriko']);
    let bEsc = createBattleState(escRun, ['akane_doll']); // akane_doll starts with 22 armor -> Julia s1 breaks 28 armor to 0!
    expect(bEsc.activeUnitIds).toContain('escape');
    expect(bEsc.activeUnitIds).toContain('mighty_sailors');
    bEsc = useIdolSkill(bEsc, 'julia', 1); // breaks armor & applies vuln -> triggers Megumi follow-up & mighty_sailors +15 Encore
    expect(bEsc.events.some((e) => e.actorId === 'megumi')).toBe(true);
    expect(bEsc.encoreGauge).toBeGreaterThanOrEqual(23);

    // Hello, Your Angel! converts 50% of heal to shield
    const hyaRun = makeTestRun(['tomoka', 'iku', 'elena', 'miya']);
    hyaRun.roster.tomoka.hp = 50;
    let bHya = createBattleState(hyaRun, ['boss_chupacabra']);
    expect(bHya.activeUnitIds).toContain('hello_your_angel');
    expect(bHya.activeUnitIds).toContain('cleasky');
    bHya = useIdolSkill(bHya, 'tomoka', 1);
    expect(bHya.active[0].shield).toBeGreaterThan(0);

    // Burning Girl 5/5 stacks +4% perm ATK on multi-hit/follow-up (+ theater_ticket +10 = 14)
    const bgRun = makeTestRun(['kotoha', 'megumi', 'tamaki', 'umi', 'miya']);
    let bBg = createBattleState(bgRun, ['boss_chupacabra']);
    expect(bBg.activeUnitIds).toContain('burning_girl');
    expect(bBg.activeUnitIds).toContain('understand_understand');
    bBg = useIdolSkill(bBg, 'tamaki', 2);
    expect(bBg.burningGirlAtkStacks).toBe(1);
    expect(bBg.active[0].atkBuffPct).toBe(14);
  });

  it('implements balance overhaul mechanics (ticket, TriStar, Elena/Burst caps, evade overflow, Konomi/contract, interrupt resistance, phantom phases, multi-hit/pierce)', () => {
    // 1. theater_ticket: unconditional +12% Encore even with 0 units + first 2AP skill per turn +10% Encore
    const zeroUnitRun = makeTestRun(['mirai', 'kotoha', 'tomoka']); // 0 unit synergies
    let bTicket = createBattleState(zeroUnitRun, ['boss_chupacabra']);
    expect(bTicket.encoreGauge).toBe(12);
    bTicket = useIdolSkill(bTicket, 'mirai', 2); // +14 base +10 ticket = +24 -> 36
    expect(bTicket.encoreGauge).toBe(36);
    bTicket = useIdolSkill(bTicket, 'kotoha', 2); // second 2AP same turn gets +14 only -> 50
    expect(bTicket.encoreGauge).toBe(50);

    // 2. Tomoka 1AP Weak is 1 turn; Sky Fan Vi*3 deals 75% piercing blast
    const fanViRun = makeTestRun(['momoko', 'iku', 'miya']);
    fanViRun.relicIds = ['tomoka_sky_fan'];
    let bViFan = createBattleState(fanViRun, ['boss_chupacabra']);
    bViFan = useIdolSkill(bViFan, 'momoko', 1); // +16 momoko shield
    bViFan = useIdolSkill(bViFan, 'miya', 1); // +14 party shield (total active shield = 16+42 = 58 -> 50% blast = 29 dmg)
    const hpPreVi3 = bViFan.enemies[0].hp;
    // Complete Vi*3 with momoko 1AP -> +16 momoko shield + 30*3=90 party shield, then 75% blast
    bViFan = useIdolSkill(bViFan, 'momoko', 1);
    const totalShieldPostVi3 = bViFan.active.reduce((s, a) => s + a.shield, 0);
    expect(hpPreVi3 - bViFan.enemies[0].hp).toBeGreaterThanOrEqual(Math.round(totalShieldPostVi3 * 0.75));

    const tomokaRun = makeTestRun(['tomoka', 'mirai', 'kotoha']);
    let bTomoka = createBattleState(tomokaRun, ['boss_chupacabra']);
    bTomoka = useIdolSkill(bTomoka, 'tomoka', 1);
    expect(bTomoka.enemies[0].weakTurns).toBe(1);

    // 3. TriStar Vision passive (+6/+12), Ult (+1 AP), and tristar_baton capped at +60% ATK
    const triRun = makeTestRun(['kotoha', 'megumi', 'elena']);
    triRun.relicIds = ['tristar_baton'];
    let bTri = createBattleState(triRun, ['boss_chupacabra']);
    for (let k = 0; k < 7; k += 1) {
      bTri = { ...bTri, resonanceTrack: ['vocal', 'dance', 'visual'] };
      bTri = resolveResonanceIfFull(bTri);
    }
    expect(bTri.tristarBatonAtkStacks).toBe(6);
    expect(bTri.active[0].atkBuffPct).toBe(60);
    // Single TriStar Trinity grants +20 base shield + 6*2=12 TriStar shield = +32 shield, and +12 Encore
    const bTriSingle = createBattleState(triRun, ['boss_chupacabra']);
    const triResolved = resolveResonanceIfFull({
      ...bTriSingle,
      resonanceTrack: ['vocal', 'dance', 'visual'],
    });
    expect(triResolved.active[0].shield).toBe(32);
    expect(triResolved.encoreGauge).toBe(12);
    const apPreUlt = triResolved.ap;
    const postTriUlt = useUnitUltimate({ ...triResolved, encoreGauge: 100 }, 'tristar_vision');
    expect(postTriUlt.ap).toBe(apPreUlt + 1);

    // 4. Elena 2AP refund once per turn
    const elenaRun = makeTestRun(['elena', 'mirai', 'tsubasa']);
    let bEl = createBattleState(elenaRun, ['boss_chupacabra']);
    bEl = { ...bEl, ap: 6, resonanceTrack: ['vocal', 'visual'] };
    bEl = useIdolSkill(bEl, 'elena', 2); // -2 + 1 = -1 AP -> 5 AP
    expect(bEl.ap).toBe(5);
    bEl = { ...bEl, resonanceTrack: ['vocal', 'visual'] };
    bEl = useIdolSkill(bEl, 'elena', 2); // second cast same turn does not refund -> 3 AP
    expect(bEl.ap).toBe(3);

    // 5. Evade capped at 1 + overflow amplifies counter damage & resets after trigger
    const evRun = makeTestRun(['emily', 'mirai', 'kotoha']);
    evRun.roster.emily.stars = 3; // Emily ★3 counter deterministically crits (eliminates crit RNG)
    let bEvBase = createBattleState(evRun, ['boss_chupacabra']);
    bEvBase = useIdolSkill(bEvBase, 'emily', 1); // 1 evade, 0 overflow
    expect(bEvBase.active[0].evadeCharges).toBe(1);
    expect(bEvBase.active[0].evadeBonusStacks).toBe(0);
    const baseEnemyHpPre = bEvBase.enemies[0].hp;
    const afterBaseHit = executeEnemyStep(bEvBase, 0);
    const baseCounterDmg = baseEnemyHpPre - afterBaseHit.enemies[0].hp;

    let bEvOver = createBattleState(evRun, ['boss_chupacabra']);
    bEvOver = useIdolSkill(bEvOver, 'emily', 1); // 1 charge, 0 overflow
    bEvOver = useIdolSkill(bEvOver, 'emily', 1); // +1 overflow
    bEvOver = useIdolSkill(bEvOver, 'emily', 1); // +1 skill overflow +1 Da*3 overflow -> capped at 3
    expect(bEvOver.active[0].evadeCharges).toBe(1);
    expect(bEvOver.active[0].evadeBonusStacks).toBe(3);
    const overEnemyHpPre = bEvOver.enemies[0].hp;
    const afterOverHit = executeEnemyStep(bEvOver, 0);
    const overCounterDmg = overEnemyHpPre - afterOverHit.enemies[0].hp;
    expect(afterOverHit.active[0].evadeCharges).toBe(0);
    expect(afterOverHit.active[0].evadeBonusStacks).toBe(0);
    expect(overCounterDmg).toBeGreaterThanOrEqual(Math.floor(baseCounterDmg * 2));

    // 6. Konomi 1AP always +12G; dear... uses 30% base / 60% star 3 spentGold; rush contract drains 10% HP
    const koRun = makeTestRun(['konomi', 'mirai', 'shizuka']);
    koRun.roster.konomi.stars = 3;
    koRun.funds = 0;
    koRun.spentGoldThisRun = 200;
    koRun.relicIds = ['takagi_rush_contract'];
    let bKo = createBattleState(koRun, ['boss_chupacabra']);
    expect(bKo.active[1].hp).toBe(Math.round(bKo.active[1].maxHp * 0.9));
    bKo = useIdolSkill(bKo, 'konomi', 1);
    expect(bKo.fundsSnapshot).toBe(12); // ★3 no longer adds +8G bonus
    const bKoDear1 = createBattleState(
      { ...koRun, roster: { ...koRun.roster, konomi: { ...koRun.roster.konomi, stars: 1 } } },
      ['boss_chupacabra'],
    );
    const afterDear1 = useIdolSkill({ ...bKoDear1, resonanceTrack: [], partyNextCrit: true }, 'konomi', 2); // 30% of 200 = 60G -> +20%
    const dear1Dmg =
      bKoDear1.enemies[0].hp + bKoDear1.enemies[0].armor - (afterDear1.enemies[0].hp + afterDear1.enemies[0].armor);
    const bKoDear3 = createBattleState(koRun, ['boss_chupacabra']);
    const afterDear3 = useIdolSkill(
      { ...bKoDear3, resonanceTrack: [], partyNextCrit: true },
      'konomi',
      2,
    ); // 60% of 200 = 120G -> +40% (and higher star3 ATK)
    const dear3Dmg =
      bKoDear3.enemies[0].hp + bKoDear3.enemies[0].armor - (afterDear3.enemies[0].hp + afterDear3.enemies[0].armor);
    expect(dear3Dmg).toBeGreaterThan(dear1Dmg);

    // 7. Interrupt resistance after 1st stun (needs armor === 0 or 2 interrupt hits)
    const intRun = makeTestRun(['mirai', 'emily', 'yuriko']);
    let bInt = createBattleState(intRun, ['boss_chupacabra']);
    // Cycle enemy intent to charge & interrupt once
    bInt = {
      ...bInt,
      enemies: bInt.enemies.map((e) => ({
        ...e,
        intentIndex: 2,
        currentIntent: { type: 'charge', label: '深呼吸蓄力中…' },
      })),
    };
    bInt = useTacticalCard({ ...bInt, resonanceTrack: ['vocal', 'dance'] }, 0);
    expect(bInt.enemies[0].currentIntent.type).toBe('stunned');
    expect(bInt.enemies[0].interruptCount).toBe(1);
    // Advance enemy past stunned -> armor/charge; simulate 2nd charge with armor > 0
    bInt = {
      ...bInt,
      enemies: bInt.enemies.map((e) => ({
        ...e,
        armor: 120,
        intentIndex: 2,
        currentIntent: { type: 'charge', label: '深呼吸蓄力中…' },
        chargeInterruptHits: 0,
      })),
    };
    // 1st interrupt hit on 2nd charge resists because armor > 0
    bInt = resolveResonanceIfFull({ ...bInt, resonanceTrack: ['vocal', 'dance', 'visual'] });
    expect(bInt.enemies[0].currentIntent.type).toBe('charge');
    expect(bInt.enemies[0].chargeInterruptHits).toBe(1);
    // 2nd interrupt hit stuns completely!
    bInt = resolveResonanceIfFull({ ...bInt, resonanceTrack: ['vocal', 'dance', 'visual'] });
    expect(bInt.enemies[0].currentIntent.type).toBe('stunned');
    expect(bInt.enemies[0].interruptCount).toBe(2);

    // 8. boss_million_phantom Phase 2/3 forced 2-hit AoE & defeat detection
    const mmRun = makeTestRun(['mirai', 'shizuka', 'tsubasa'], [], 'million_mix');
    mmRun.relicIds = [];
    let bPh = createBattleState(mmRun, ['boss_million_phantom']);
    bPh = {
      ...bPh,
      enemies: bPh.enemies.map((e) => ({ ...e, hp: Math.floor(e.maxHp * 0.7) + 5, armor: 0 })),
      partyNextCrit: true,
    };
    const hpBeforeP2 = bPh.active[0].hp;
    bPh = useIdolSkill(bPh, 'mirai', 1); // drops boss below 70% -> triggers Phase 2 forced 2-hit AoE!
    expect(bPh.enemies[0].phase).toBe(2);
    expect(bPh.active[0].hp).toBeLessThan(hpBeforeP2);

    // Phase 3 forced 2-hit AoE can defeat a 1-HP team with no bench
    bPh = {
      ...bPh,
      active: bPh.active.map((a) => ({ ...a, hp: 1, shield: 0, evadeCharges: 0 })),
      enemies: bPh.enemies.map((e) => ({ ...e, hp: Math.floor(e.maxHp * 0.35) + 5, armor: 0 })),
      partyNextCrit: true,
    };
    bPh = useIdolSkill(bPh, 'shizuka', 1);
    expect(bPh.enemies[0].phase).toBe(3);
    expect(bPh.status).toBe('defeat');

    // 9. Multi-hit breaks through 1-stack evade; shieldPierceRatio pierces active shield
    let bPierce = createBattleState(makeTestRun(['emily', 'mirai', 'shizuka']), ['akane_doll_mk2']);
    bPierce = {
      ...bPierce,
      active: bPierce.active.map((a, idx) =>
        idx === 0 ? { ...a, evadeCharges: 1, shield: 100 } : { ...a, shield: 100 },
      ),
      enemies: bPierce.enemies.map((e) => ({
        ...e,
        currentIntent: { type: 'aoe_attack', label: '二段穿盾测试', power: 100, hits: 2, shieldPierceRatio: 0.25 },
      })),
    };
    const emilyHpPre = bPierce.active[0].hp;
    const miraiHpPre = bPierce.active[1].hp;
    bPierce = executeEnemyStep(bPierce, 0);
    // Emily dodges 1st hit, takes 2nd hit (with 25% shield pierce -> loses HP despite having 100 shield)
    expect(bPierce.active[0].evadeCharges).toBe(0);
    expect(bPierce.active[0].hp).toBeLessThan(emilyHpPre);
    // Mirai takes 2 hits with 25% shield pierce -> loses HP immediately
    expect(bPierce.active[1].hp).toBeLessThan(miraiHpPre);
  });

  it('enforces 1 free swap per battle across difficulties, decays bench buffs/shields, prevents Boss phase KO leaks/victory flip, and halts dead enemy mid-turn', () => {
    // 1. Unified 1 free swap per battle on normal & million_mix + no turn reset
    for (const diff of ['normal', 'million_mix'] as const) {
      const swapRun = makeTestRun(['mirai', 'shizuka', 'tsubasa'], ['kaori'], diff);
      let bSwap = createBattleState(swapRun, ['boss_chupacabra']);
      expect(bSwap.freeSwapsLeft).toBe(1);
      const ap0 = bSwap.ap;
      bSwap = swapBenchIdol(bSwap, 0, 0); // free swap
      expect(bSwap.freeSwapsLeft).toBe(0);
      expect(bSwap.ap).toBe(ap0);

      // 2nd swap (reposition) costs 1 AP even after advancing to turn 2
      bSwap = beginNextPlayerTurn(bSwap);
      expect(bSwap.freeSwapsLeft).toBe(0);
      const apT2 = bSwap.ap;
      bSwap = swapActivePositions(bSwap, 0, 1);
      expect(bSwap.ap).toBe(apT2 - 1);

      // Rejected when AP is 0 and freeSwapsLeft is 0
      const noApSwap = swapBenchIdol({ ...bSwap, ap: 0 }, 0, 0);
      expect(noApSwap.active[0].id).toBe(bSwap.active[0].id);
    }

    // 2. Bench shield, tempAtkBuffTurns/Pct, and swap boost flags decay on turn advance
    const benchDecayRun = makeTestRun(['mirai', 'shizuka', 'tsubasa'], ['kaori']);
    let bDecay = createBattleState(benchDecayRun, ['boss_chupacabra']);
    bDecay = {
      ...bDecay,
      bench: bDecay.bench.map((b) => ({
        ...b,
        shield: 40,
        tempAtkBuffPct: 30,
        tempAtkBuffTurns: 1,
        swappedSkillBoostReady: true,
        elenaSwapBoostReady: true,
      })),
    };
    bDecay = beginNextPlayerTurn(bDecay);
    expect(bDecay.bench[0].shield).toBe(20);
    expect(bDecay.bench[0].tempAtkBuffTurns).toBe(0);
    expect(bDecay.bench[0].tempAtkBuffPct).toBe(0);
    expect(bDecay.bench[0].swappedSkillBoostReady).toBe(false);
    expect(bDecay.bench[0].elenaSwapBoostReady).toBe(false);

    // 3a. Boss phase transition KO'ing Shizuka on S2 must not wipe subbed-in bench idol's stacks,
    // and must reset Shizuka's stacks cleanly on bench
    const koSubRun = makeTestRun(['shizuka', 'mirai', 'tsubasa'], ['tsumugi'], 'million_mix');
    koSubRun.relicIds = [];
    let bKoSub = createBattleState(koSubRun, ['boss_million_phantom']);
    bKoSub = {
      ...bKoSub,
      active: bKoSub.active.map((a) =>
        a.id === 'shizuka' ? { ...a, hp: 1, shield: 0, evadeCharges: 0, swordStacks: 4 } : a,
      ),
      bench: bKoSub.bench.map((b) => (b.id === 'tsumugi' ? { ...b, marks: 3 } : b)),
      enemies: bKoSub.enemies.map((e) => ({ ...e, hp: Math.floor(e.maxHp * 0.7) + 1, armor: 0 })),
      partyNextCrit: true,
    };
    bKoSub = useIdolSkill(bKoSub, 'shizuka', 2);
    expect(bKoSub.status).toBe('ongoing');
    expect(bKoSub.active[0].id).toBe('tsumugi');
    expect(bKoSub.active[0].marks).toBe(3);
    expect(bKoSub.bench[0].id).toBe('shizuka');
    expect(bKoSub.bench[0].ko).toBe(true);
    expect(bKoSub.bench[0].swordStacks).toBe(0);

    // 3b. Sky Fan triggering Boss phase wipe during Matsuri S2 stays 'defeat' (never flips to 'victory')
    const wipeRun = makeTestRun(['matsuri', 'mirai', 'shizuka'], [], 'million_mix');
    wipeRun.relicIds = ['tomoka_sky_fan'];
    let bWipe = createBattleState(wipeRun, ['boss_million_phantom']);
    bWipe = {
      ...bWipe,
      active: bWipe.active.map((a) => ({ ...a, hp: 1, shield: 100, evadeCharges: 0 })),
      enemies: bWipe.enemies.map((e) => ({ ...e, hp: Math.floor(e.maxHp * 0.7) + 10, armor: 0 })),
    };
    bWipe = useIdolSkill(bWipe, 'matsuri', 2);
    expect(bWipe.status).toBe('defeat');

    // 3c. Player-turn evade during Boss phase counterattack refunds hanasakuya_fan AP immediately
    const fanPhaseRun = makeTestRun(['emily', 'mirai', 'shizuka'], [], 'million_mix');
    fanPhaseRun.relicIds = ['hanasakuya_fan'];
    let bFanPhase = createBattleState(fanPhaseRun, ['boss_million_phantom']);
    bFanPhase = {
      ...bFanPhase,
      active: bFanPhase.active.map((a) =>
        a.id === 'emily' ? { ...a, evadeCharges: 1 } : { ...a, hp: 500, shield: 100 },
      ),
      enemies: bFanPhase.enemies.map((e) => ({ ...e, hp: Math.floor(e.maxHp * 0.7) + 5, armor: 0 })),
      partyNextCrit: true,
    };
    const apBeforeFanPhase = bFanPhase.ap;
    bFanPhase = useIdolSkill(bFanPhase, 'mirai', 1); // -1 AP, triggers phase 2 AoE -> Emily evades -> +1 AP now
    expect(bFanPhase.ap).toBe(apBeforeFanPhase);
    expect(bFanPhase.pendingNextTurnAp).toBe(0);

    // 4. Dead enemy killed by evade counter mid-executeEnemyStep halts remaining hits, jam, and intent advance
    const counterKillRun = makeTestRun(['emily', 'mirai', 'shizuka']);
    counterKillRun.roster.emily.stars = 3;
    let bKill = createBattleState(counterKillRun, ['noise_phantom', 'akane_doll']);
    bKill = {
      ...bKill,
      active: bKill.active.map((a) =>
        a.id === 'emily' ? { ...a, evadeCharges: 1 } : { ...a, shield: 0 },
      ),
      enemies: bKill.enemies.map((e, idx) =>
        idx === 0
          ? {
              ...e,
              hp: 1,
              armor: 0,
              intentIndex: 0,
              currentIntent: { type: 'noise_jam', label: '杂音注入共鸣轨', power: 121 },
            }
          : e,
      ),
    };
    const miraiHpBeforeKill = bKill.active[1].hp;
    bKill = executeEnemyStep(bKill, 0);
    expect(bKill.status).toBe('ongoing');
    expect(bKill.enemies[0].hp).toBe(0);
    expect(bKill.enemies[0].intentIndex).toBe(0);
    expect(bKill.resonanceTrack).toEqual([]);
    expect(bKill.active[1].hp).toBe(miraiHpBeforeKill);
  });

  it('fixes Julia ★3/D-Zeal & coop retargeting, bench perm-ATK/marks, synergy/relic/shield linkages, and preserves charge interrupt hits', () => {
    // Item 6: Julia ★3 + D/Zeal preserves nextCritGuaranteed and redirects follow-up if main hit kills target
    const juliaRun = makeTestRun(['mirai', 'julia', 'shizuka']);
    juliaRun.roster.julia.stars = 3;
    let bJul = createBattleState(juliaRun, ['akane_doll', 'boss_chupacabra']);
    bJul = {
      ...bJul,
      enemies: bJul.enemies.map((e, i) => (i === 0 ? { ...e, hp: 1, armor: 0 } : e)),
    };
    const bossHpPre = bJul.enemies[1].hp;
    bJul = useIdolSkill(bJul, 'julia', 2, bJul.enemies[0].uid);
    expect(bJul.enemies[0].hp).toBe(0);
    expect(bJul.enemies[1].hp).toBeLessThan(bossHpPre); // both coop and D/Zeal hit surviving enemy
    expect(bJul.active.find((a) => a.id === 'julia')?.nextCritGuaranteed).toBe(true);
    expect(bJul.active.find((a) => a.id === 'mirai')?.nextCritGuaranteed).toBe(true);

    // Item 7: Battle-wide perm ATK, Hanasakuya marks, and Shizuka bench udonBonus also apply to bench idols
    const benchBuffRun = makeTestRun(['emily', 'tomoka', 'kaori'], ['tsumugi', 'shizuka', 'mirai']);
    benchBuffRun.relicIds = ['theater_ticket', 'unfinished_score'];
    let bBench = createBattleState(benchBuffRun, ['boss_chupacabra']);
    expect(bBench.bench[0].atkBuffPct).toBe(20); // theater_ticket (+10) + team_8th partial (+10)
    expect(bBench.bench[0].marks).toBe(2); // hanasakuya start marks for bench Tsumugi
    bBench = useIdolSkill(bBench, 'tomoka', 1); // applies debuff -> hanasakuya +1 mark on bench Tsumugi
    expect(bBench.bench[0].marks).toBe(3);
    bBench = resolveResonanceIfFull({ ...bBench, resonanceTrack: ['vocal', 'dance', 'visual'] });
    expect(bBench.bench[0].atkBuffPct).toBe(28); // unfinished_score +8% reaches bench Tsumugi
    expect(bBench.bench[2].atkBuffPct).toBe(28); // unfinished_score +8% reaches bench Mirai
    bBench = beginNextPlayerTurn(bBench); // shizuka bench +10% vocal atk reaches active Kaori & bench Mirai
    expect(bBench.active.find((a) => a.id === 'kaori')?.atkBuffPct).toBe(38);
    expect(bBench.bench.find((b) => b.id === 'mirai')?.atkBuffPct).toBe(38);
    expect(bBench.bench.find((b) => b.id === 'tsumugi')?.atkBuffPct).toBe(28); // Dance idol unaffected by Shizuka vocal aura

    // Item 8a: Mighty Sailors ult breaks armor -> grants +15 Encore
    const msRun = makeTestRun(['tsubasa', 'umi', 'yuriko']);
    let bMs = createBattleState(msRun, ['akane_doll']);
    bMs = useUnitUltimate({ ...bMs, encoreGauge: 100 }, 'mighty_sailors');
    expect(bMs.enemies[0].armor).toBe(0);
    expect(bMs.encoreGauge).toBeGreaterThanOrEqual(15);

    // Item 8b: Aile ult & sound_cleanse use applyEnemyDebuff (skip dead enemies & trigger hanasakuya) and trigger Mighty Sailors
    const linkRun = makeTestRun(['tsubasa', 'julia', 'mizuki', 'umi', 'yuriko']);
    let bLink = createBattleState(linkRun, ['akane_doll', 'noise_phantom']);
    bLink = {
      ...bLink,
      enemies: bLink.enemies.map((e, i) => (i === 0 ? { ...e, hp: 0 } : { ...e, armor: 20 })),
    };
    bLink = useUnitUltimate({ ...bLink, encoreGauge: 100 }, 'aile');
    expect(bLink.enemies[0].vulnerableTurns).toBe(0);
    expect(bLink.enemies[1].vulnerableTurns).toBe(2);
    bLink = useTacticalCard(
      {
        ...bLink,
        encoreGauge: 0,
        pocketCards: ['sound_cleanse'],
        enemies: bLink.enemies.map((e, i) => (i === 1 ? { ...e, armor: 20 } : e)),
      },
      0,
      bLink.enemies[1].uid,
    );
    expect(bLink.enemies[1].armor).toBe(0);
    expect(bLink.encoreGauge).toBe(15);

    // Item 8c: Boss phase armor refill still counts as armor break for step_stool / ★3 triggers
    const momoRun = makeTestRun(['mirai', 'momoko', 'shizuka']);
    momoRun.relicIds = ['momoko_step_stool'];
    let bMomo = createBattleState(momoRun, ['boss_million_phantom']);
    bMomo = {
      ...bMomo,
      partyNextCrit: true,
      enemies: bMomo.enemies.map((e) => ({
        ...e,
        armor: 10,
        hp: Math.floor(e.maxHp * 0.7) + 5,
      })),
    };
    const apPreMomo = bMomo.ap;
    bMomo = useIdolSkill(bMomo, 'mirai', 2); // -2 AP, step_stool +1 AP despite phase2 +220 armor refill
    expect(bMomo.enemies[0].phase).toBe(2);
    expect(bMomo.armorBreaksThisBattle).toBe(1);
    expect(bMomo.ap).toBe(apPreMomo - 1);

    // Item 8d: Sky Fan triggers on Kaori S1 & Mizuki burst; Ophiuchus scales Shizuka S1 self-shield
    const fanRun = makeTestRun(['kaori', 'tsumugi', 'shizuka'], [], 'million_mix');
    fanRun.relicIds = ['tomoka_sky_fan'];
    let bFan = createBattleState(fanRun, ['boss_chupacabra']);
    const hpPreFan = bFan.enemies[0].hp;
    bFan = useIdolSkill(bFan, 'kaori', 1); // +10 party shield (scaled 1.2x -> 10*1.2=12 each) + Sky Fan 50% blast
    expect(hpPreFan - bFan.enemies[0].hp).toBeGreaterThan(0);
    const shizPre = bFan.active[2].shield;
    bFan = useIdolSkill(bFan, 'shizuka', 1); // 12 * 1.2 = 14 self-shield
    expect(bFan.active[2].shield - shizPre).toBe(14);

    // Item 8e: Anna ★3 S2 self-heal uses healSingleIdol -> triggers Hello Your Angel heal->shield
    const annaRun = makeTestRun(['anna', 'tomoka', 'iku']);
    annaRun.roster.anna.stars = 3;
    annaRun.roster.anna.hp = 50;
    let bAnna = createBattleState(annaRun, ['boss_chupacabra']);
    const annaShPre = bAnna.active[0].shield;
    bAnna = useIdolSkill(bAnna, 'anna', 2);
    expect(bAnna.active[0].shield).toBeGreaterThan(annaShPre);

    // Item 8f: Fairy x4 scales Trinity Resonance shield (20 * 1.4 = 28)
    const fairyRun = makeTestRun(['shizuka', 'megumi', 'tsumugi'], ['mizuki']);
    let bFairy = createBattleState(fairyRun, ['boss_chupacabra']);
    bFairy = resolveResonanceIfFull({
      ...bFairy,
      active: bFairy.active.map((a) => ({ ...a, shield: 0 })),
      resonanceTrack: ['vocal', 'dance', 'visual'],
    });
    expect(bFairy.active[0].shield).toBe(28);

    // Item 9: Preserves chargeInterruptHits (1/2) when enemy transitions charge -> charged_ult
    const intRun = makeTestRun(['mirai', 'shizuka', 'tsubasa']);
    let bInt = createBattleState(intRun, ['boss_chupacabra']);
    const cfgIntents = ENEMY_MAP.boss_chupacabra.intents;
    const chargeIdx = cfgIntents.findIndex((i) => i.type === 'charge');
    bInt = {
      ...bInt,
      enemies: bInt.enemies.map((e) => ({
        ...e,
        intentIndex: chargeIdx,
        currentIntent: { ...cfgIntents[chargeIdx] },
        interruptCount: 1,
        chargeInterruptHits: 1,
      })),
    };
    bInt = executeEnemyStep(bInt, 0);
    expect(bInt.enemies[0].currentIntent.type).toBe('charged_ult');
    expect(bInt.enemies[0].chargeInterruptHits).toBe(1);
    bInt = resolveResonanceIfFull({ ...bInt, resonanceTrack: ['vocal', 'dance', 'visual'] });
    expect(bInt.enemies[0].currentIntent.type).toBe('stunned');
    expect(bInt.enemies[0].chargeInterruptHits).toBe(0);
  });

  it('scopes first-skill/swap boosts and consumes crit guarantees per skill/burst without leak or counter-attack swallow', () => {
    // 1. Unit Ultimate consumes otome_storm (skillsUsedThisTurn) and partyNextCrit, but spares leader swap/personal crit flags
    const ultRun = makeTestRun(['mirai', 'tsubasa', 'yuriko']);
    let bUlt = createBattleState(ultRun, ['boss_chupacabra']);
    bUlt = {
      ...bUlt,
      encoreGauge: 100,
      partyNextCrit: true,
      active: bUlt.active.map((a, i) =>
        i === 0
          ? {
              ...a,
              swappedSkillBoostReady: true,
              elenaSwapBoostReady: true,
              nextCritGuaranteed: true,
              nextSkillCritBonus: 0.3,
            }
          : a,
      ),
    };
    const bossHpUltPre = bUlt.enemies[0].hp + bUlt.enemies[0].armor;
    const afterUltFirst = useUnitUltimate(bUlt, 'otome_storm');
    const afterUltNoLeaderBoostDmg =
      bossHpUltPre - (afterUltFirst.enemies[0].hp + afterUltFirst.enemies[0].armor);
    expect(afterUltFirst.skillsUsedThisTurn).toBe(1);
    expect(afterUltFirst.partyNextCrit).toBe(false);
    expect(afterUltFirst.active[0].swappedSkillBoostReady).toBe(true);
    expect(afterUltFirst.active[0].elenaSwapBoostReady).toBe(true);
    expect(afterUltFirst.active[0].nextCritGuaranteed).toBe(true);
    expect(afterUltFirst.active[0].nextSkillCritBonus).toBe(0.3);

    // Compare against clean leader without swap flags to confirm unit ultimate ignored leader swap boosts
    const afterUltClean = useUnitUltimate({ ...bUlt, active: createBattleState(ultRun, ['boss_chupacabra']).active }, 'otome_storm');
    expect(afterUltNoLeaderBoostDmg).toBe(
      bossHpUltPre - (afterUltClean.enemies[0].hp + afterUltClean.enemies[0].armor),
    );

    // 2. Damaging Personal Burst (Mirai) uses & consumes otome_storm + own swap boosts + partyNextCrit/nextCritGuaranteed;
    //    other Princess follow-ups keep their swap boosts, and Kaori/Matsuri support bursts consume nothing
    const burstRun = makeTestRun(['mirai', 'yuriko', 'kaori'], [], 'million_mix');
    let bBurst = createBattleState(burstRun, ['boss_chupacabra']);
    bBurst = {
      ...bBurst,
      encoreGauge: 100,
      partyNextCrit: true,
      active: bBurst.active.map((a) => ({
        ...a,
        swappedSkillBoostReady: true,
        elenaSwapBoostReady: true,
        nextCritGuaranteed: true,
      })),
    };
    // Support burst (Kaori) leaves first-skill, swap boosts, and crit flags intact
    bBurst = usePersonalBurst(bBurst, 'kaori');
    expect(bBurst.skillsUsedThisTurn).toBe(0);
    expect(bBurst.partyNextCrit).toBe(true);
    expect(bBurst.active[2].swappedSkillBoostReady).toBe(true);
    expect(bBurst.active[2].nextCritGuaranteed).toBe(true);

    // Damaging burst (Mirai): Mirai eats swap+otome boost (larger total dmg than unboosted Mirai), Yuriko keeps swap boost
    const cleanBurstState = createBattleState(burstRun, ['boss_chupacabra']);
    const afterCleanMirai = usePersonalBurst(
      { ...cleanBurstState, encoreGauge: 50 },
      'mirai',
    );
    const cleanMiraiDmg =
      cleanBurstState.enemies[0].hp + cleanBurstState.enemies[0].armor -
      (afterCleanMirai.enemies[0].hp + afterCleanMirai.enemies[0].armor);
    const boostedMiraiPreHp = bBurst.enemies[0].hp + bBurst.enemies[0].armor;
    bBurst = usePersonalBurst({ ...bBurst, encoreGauge: 50 }, 'mirai');
    const boostedMiraiDmg = boostedMiraiPreHp - (bBurst.enemies[0].hp + bBurst.enemies[0].armor);
    expect(boostedMiraiDmg).toBeGreaterThan(cleanMiraiDmg);
    expect(bBurst.skillsUsedThisTurn).toBe(1);
    expect(bBurst.partyNextCrit).toBe(false);
    expect(bBurst.active[0].swappedSkillBoostReady).toBe(false);
    expect(bBurst.active[0].elenaSwapBoostReady).toBe(false);
    expect(bBurst.active[0].nextCritGuaranteed).toBe(false);
    expect(bBurst.active[1].swappedSkillBoostReady).toBe(true);

    // 3. Multi-hit & AoE skills apply partyNextCrit/nextCritGuaranteed across all hits/targets and clear once per skill,
    //    while preserving newly granted partyNextCrit (Miya S2)
    const multiRun = makeTestRun(['elena', 'miya', 'mirai'], [], 'million_mix');
    let bMulti = createBattleState(multiRun, ['akane_doll', 'noise_phantom']);
    bMulti = {
      ...bMulti,
      ap: 6,
      partyNextCrit: true,
      active: bMulti.active.map((a) => (a.id === 'elena' ? { ...a, nextCritGuaranteed: true } : a)),
    };
    bMulti = useIdolSkill(bMulti, 'elena', 1); // 2-hit skill: both hits guaranteed crit, cleared at skill end
    const elenaDmgEvents = bMulti.events.filter((e) => e.kind === 'damage' && e.actorId === 'elena');
    expect(elenaDmgEvents.length).toBe(2);
    expect(elenaDmgEvents.every((e) => e.text.startsWith('暴击 '))).toBe(true);
    expect(bMulti.partyNextCrit).toBe(false);
    expect(bMulti.active[0].nextCritGuaranteed).toBe(false);

    // AoE skill (Miya S2) consumes old partyNextCrit across all enemies and grants fresh partyNextCrit: true afterward
    bMulti = { ...bMulti, partyNextCrit: true };
    bMulti = useIdolSkill(bMulti, 'miya', 2);
    const miyaDmgEvents = bMulti.events.filter((e) => e.kind === 'damage' && e.actorId === 'miya');
    expect(miyaDmgEvents.length).toBe(2);
    expect(miyaDmgEvents.every((e) => e.text.startsWith('暴击 '))).toBe(true);
    expect(bMulti.partyNextCrit).toBe(true);

    // 4. Enemy-turn evade counterattack does not consume partyNextCrit, while consuming counter-attacker's own nextCritGuaranteed
    const evadeRun = makeTestRun(['emily', 'mirai', 'shizuka']);
    let bEvade = createBattleState(evadeRun, ['akane_doll']);
    bEvade = {
      ...bEvade,
      partyNextCrit: true,
      active: bEvade.active.map((a, i) =>
        i === 0 ? { ...a, evadeCharges: 1, nextCritGuaranteed: true } : a,
      ),
    };
    bEvade = executeEnemyStep(bEvade, 0);
    expect(bEvade.partyNextCrit).toBe(true);
    expect(bEvade.active[0].nextCritGuaranteed).toBe(false);
    expect(bEvade.events.some((e) => e.kind === 'damage' && e.actorId === 'emily' && e.text.startsWith('暴击 '))).toBe(true);
  });

  it('fixes mini_chupa debuff, boss phase multipliers, KO swap guard, dead-enemy AoE VFX, multi-hit skills/bursts, Anna S1 powerMult, and Da*3 subtitle', () => {
    // 1. mini_chupa debuff intent applies Weak (reduces outgoing damage by 28%) unless evaded, and decays on turn advance
    const chupaRun = makeTestRun(['mirai', 'emily', 'shizuka']);
    let bDebuff = createBattleState(chupaRun, ['mini_chupa']);
    bDebuff = {
      ...bDebuff,
      enemies: bDebuff.enemies.map((e) => ({
        ...e,
        intentIndex: 1,
        currentIntent: ENEMY_MAP.mini_chupa.intents[1],
      })),
    };
    bDebuff = executeEnemyStep(bDebuff, 0);
    expect(bDebuff.active[0].weakTurns).toBe(2);
    bDebuff = beginNextPlayerTurn(bDebuff);
    expect(bDebuff.active[0].weakTurns).toBe(1);
    const dummy = createBattleState(chupaRun, ['boss_chupacabra']);
    const cleanHit = useIdolSkill({ ...dummy, partyNextCrit: true }, 'mirai', 1);
    const weakHit = useIdolSkill({ ...bDebuff, enemies: dummy.enemies, partyNextCrit: true }, 'mirai', 1);
    expect(dummy.enemies[0].armor - weakHit.enemies[0].armor).toBeLessThan(
      dummy.enemies[0].armor - cleanHit.enemies[0].armor,
    );
    bDebuff = beginNextPlayerTurn(bDebuff);
    expect(bDebuff.active[0].weakTurns).toBe(0);

    // Evading mini_chupa debuff avoids weakTurns
    let bEvDebuff = createBattleState(chupaRun, ['mini_chupa']);
    bEvDebuff = {
      ...bEvDebuff,
      active: bEvDebuff.active.map((a, i) => (i === 0 ? { ...a, evadeCharges: 1 } : a)),
      enemies: bEvDebuff.enemies.map((e) => ({ ...e, intentIndex: 1, currentIntent: ENEMY_MAP.mini_chupa.intents[1] })),
    };
    bEvDebuff = executeEnemyStep(bEvDebuff, 0);
    expect(bEvDebuff.active[0].weakTurns).toBe(0);

    // 2. Boss phase damage multipliers match 1.22 (Act 1-3) and 1.15 / 1.15*1.12 (boss_million_phantom P2/P3)
    const bAct1Boss = createBattleState(makeTestRun(['mirai', 'shizuka', 'tsubasa']), ['boss_chupacabra']);
    expect(getBossPhaseDmgMult(bAct1Boss.enemies[0])).toBe(1.0);
    expect(getBossPhaseDmgMult({ ...bAct1Boss.enemies[0], phase: 2 })).toBe(1.22);
    const bPhBoss = createBattleState(makeTestRun(['mirai', 'shizuka', 'tsubasa'], [], 'million_mix'), ['boss_million_phantom']);
    expect(getBossPhaseDmgMult({ ...bPhBoss.enemies[0], phase: 2 })).toBe(1.15);
    expect(getBossPhaseDmgMult({ ...bPhBoss.enemies[0], phase: 3 })).toBeCloseTo(1.15 * 1.12, 6);
    const p2Step = executeEnemyStep(
      { ...bPhBoss, enemies: bPhBoss.enemies.map((e) => ({ ...e, phase: 2 })) },
      0,
    );
    const p3Step = executeEnemyStep(
      { ...bPhBoss, enemies: bPhBoss.enemies.map((e) => ({ ...e, phase: 3 })) },
      0,
    );
    expect(p3Step.active[0].hp).toBeLessThan(p2Step.active[0].hp);

    // 3. swapActivePositions rejects KO'd idols without spending freeSwapsLeft or AP
    let bKoSwap = createBattleState(makeTestRun(['mirai', 'shizuka', 'tsubasa']), ['akane_doll']);
    bKoSwap = {
      ...bKoSwap,
      active: bKoSwap.active.map((a, i) => (i === 1 ? { ...a, hp: 0, ko: true } : a)),
    };
    const swappedKo = swapActivePositions(bKoSwap, 0, 1);
    expect(swappedKo.freeSwapsLeft).toBe(1);
    expect(swappedKo.ap).toBe(bKoSwap.ap);
    expect(swappedKo.active.map((a) => a.id)).toEqual(['mirai', 'shizuka', 'tsubasa']);

    // 4. Dead enemies do not emit Sky Fan or Shield Breaker Chord damage/VFX events
    const aoeRun = makeTestRun(['tomoka', 'iku', 'miya']);
    aoeRun.relicIds = ['tomoka_sky_fan'];
    aoeRun.pocketCards = ['shield_breaker_chord'];
    let bDeadAoe = createBattleState(aoeRun, ['akane_doll', 'mini_chupa']);
    bDeadAoe = {
      ...bDeadAoe,
      active: bDeadAoe.active.map((a) => ({ ...a, shield: 30 })),
      enemies: bDeadAoe.enemies.map((e, idx) => (idx === 0 ? { ...e, hp: 0 } : e)),
    };
    const deadUid = bDeadAoe.enemies[0].uid;
    const liveUid = bDeadAoe.enemies[1].uid;
    const afterCard = useTacticalCard(bDeadAoe, 0);
    const cardDmgUids = afterCard.events.filter((ev) => ev.kind === 'damage').map((ev) => ev.targetEnemyUid);
    expect(cardDmgUids).toEqual([liveUid]);
    expect(cardDmgUids).not.toContain(deadUid);

    const bFanVi3 = resolveResonanceIfFull({
      ...bDeadAoe,
      resonanceTrack: ['visual', 'visual', 'visual'],
    });
    const fanDmgUids = bFanVi3.events.filter((ev) => ev.kind === 'damage').map((ev) => ev.targetEnemyUid);
    expect(fanDmgUids).toEqual([liveUid]);
    expect(fanDmgUids).not.toContain(deadUid);

    // 5. Anna S1 powerMult matches OFF-state 0.9
    expect(IDOL_MAP.anna.skill1.powerMult).toBe(0.9);

    // 6. Mirai S2 (3 hits), Emily S2 (2 hits), multi-hit ultimates & personal bursts trigger Burning Girl stacks
    const bgWithMiraiEmily = makeTestRun(
      ['mirai', 'emily', 'kotoha'],
      ['megumi', 'tamaki', 'umi', 'miya'],
      'million_mix',
    );
    let bBgMiraiEmily = createBattleState(bgWithMiraiEmily, ['boss_million_phantom']);
    bBgMiraiEmily = {
      ...bBgMiraiEmily,
      ap: 10,
      enemies: bBgMiraiEmily.enemies.map((e) => ({ ...e, hp: 99999, maxHp: 99999 })),
    };
    bBgMiraiEmily = useIdolSkill(bBgMiraiEmily, 'mirai', 2);
    expect(bBgMiraiEmily.events.filter((e) => e.kind === 'damage' && e.actorId === 'mirai')).toHaveLength(3);
    expect(bBgMiraiEmily.burningGirlAtkStacks).toBe(1);
    bBgMiraiEmily = useIdolSkill(bBgMiraiEmily, 'emily', 2);
    expect(bBgMiraiEmily.events.filter((e) => e.kind === 'damage' && e.actorId === 'emily')).toHaveLength(2);
    expect(bBgMiraiEmily.burningGirlAtkStacks).toBe(2);

    const bgFullRun = makeTestRun(['kotoha', 'megumi', 'tamaki', 'umi', 'miya'], [], 'million_mix');
    let bBgMulti = createBattleState(bgFullRun, ['boss_million_phantom']);
    bBgMulti = {
      ...bBgMulti,
      encoreGauge: 100,
      enemies: bBgMulti.enemies.map((e) => ({ ...e, hp: 99999, maxHp: 99999 })),
    };
    bBgMulti = usePersonalBurst(bBgMulti, 'umi'); // 3-hit burst -> +1 Burning Girl stack
    expect(bBgMulti.burningGirlAtkStacks).toBe(1);
    bBgMulti = usePersonalBurst({ ...bBgMulti, encoreGauge: 50 }, 'tamaki'); // 2-hit AoE burst -> +1 stack
    expect(bBgMulti.burningGirlAtkStacks).toBe(2);

    const bAileRun = createBattleState(
      makeTestRun(['tsubasa', 'julia', 'mizuki'], ['kotoha', 'megumi', 'tamaki', 'umi', 'miya']),
      ['boss_chupacabra'],
    );
    const afterAile = useUnitUltimate({ ...bAileRun, encoreGauge: 100 }, 'aile');
    expect(afterAile.events.filter((e) => e.kind === 'damage')).toHaveLength(3);
    expect(afterAile.burningGirlAtkStacks).toBe(1);

    // 7. Da*3 subtitle reflects +2/+1 AP and ballet shoes full-party evade
    const daRun = makeTestRun(['emily', 'elena', 'tamaki']);
    daRun.relicIds = ['umi_ballet_shoes'];
    let bDaRes = createBattleState(daRun, ['boss_chupacabra']);
    bDaRes = resolveResonanceIfFull({ ...bDaRes, resonanceTrack: ['dance', 'dance', 'dance'] });
    const daEv1 = bDaRes.events.find((e) => e.resonanceType === 'da3');
    expect(daEv1?.subtitle).toBe('回复 +2 AP & 赋予全体出战偶像灵巧闪避！');
    bDaRes = resolveResonanceIfFull({ ...bDaRes, resonanceTrack: ['dance', 'dance', 'dance'] });
    const daEv2 = bDaRes.events.filter((e) => e.resonanceType === 'da3')[1];
    expect(daEv2?.subtitle).toBe('回复 +1 AP & 赋予全体出战偶像灵巧闪避！');
  });

  it('fixes mismatch resonance procs, KO frontline fallback, Act 4 enemy scaling, dead-charge Tsumugi aura, neighbor fallback, and mid-skill ATK refresh', () => {
    // 1. Non-matching 3-note track (Vo+Vo+Da) clears without triggering resonance relics/synergies/bench/stats
    const mismatchRun = makeTestRun(
      ['kotoha', 'megumi', 'elena', 'miya', 'mirai'],
      ['julia'],
    );
    mismatchRun.relicIds = ['unfinished_score', 'theater_spotlight'];
    let bMismatch = createBattleState(mismatchRun, ['boss_chupacabra']);
    const preAtk = bMismatch.active[0].atkBuffPct;
    const preShield = bMismatch.active[0].shield;
    const preEnemyHp = bMismatch.enemies[0].hp;
    bMismatch = resolveResonanceIfFull({
      ...bMismatch,
      resonanceTrack: ['vocal', 'vocal', 'dance'],
    });
    expect(bMismatch.resonanceTrack).toEqual([]);
    expect(bMismatch.resonancesThisBattle).toBe(0);
    expect(bMismatch.active[0].atkBuffPct).toBe(preAtk);
    expect(bMismatch.active[0].shield).toBe(preShield);
    expect(bMismatch.enemies[0].hp).toBe(preEnemyHp);
    expect(bMismatch.events.some((e) => e.kind === 'resonance')).toBe(false);

    // 2. Dead active[0] falls back to first living frontline idol for Da*3 evade & mirai_hairpin shield
    const frontRun = makeTestRun(['mirai', 'emily', 'shizuka']);
    frontRun.relicIds = ['mirai_hairpin'];
    let bFront = createBattleState(frontRun, ['boss_chupacabra']);
    bFront = {
      ...bFront,
      active: bFront.active.map((a, i) =>
        i === 0 ? { ...a, hp: 0, ko: true, shield: 0, evadeCharges: 0 } : { ...a, shield: 0, evadeCharges: 0 },
      ),
      resonanceTrack: ['dance', 'dance', 'dance'],
    };
    bFront = resolveResonanceIfFull(bFront);
    expect(bFront.active[0].evadeCharges).toBe(0);
    expect(bFront.active[1].evadeCharges).toBe(1);
    bFront = beginNextPlayerTurn(bFront);
    expect(bFront.active[0].shield).toBe(0);
    expect(bFront.active[1].shield).toBe(14);

    // 4. Act 4 eliteEncounters contains akane_doll_mk2 (not mobEncounters) and death_chuppa scales with Act 4
    expect(ACT_MAP[4].mobEncounters.some((enc) => enc.includes('akane_doll_mk2'))).toBe(false);
    expect(ACT_MAP[4].eliteEncounters.some((enc) => enc.includes('akane_doll_mk2'))).toBe(true);
    const act4Run = makeTestRun(['mirai', 'shizuka', 'tsubasa'], [], 'million_mix');
    act4Run.act = 4;
    let bAct4 = createBattleState(act4Run, ['death_chuppa']);
    const act4Preview = getScaledEnemyPreview('death_chuppa', 'million_mix', 4);
    expect(bAct4.enemies[0].maxHp).toBe(act4Preview.maxHp);
    expect(bAct4.enemies[0].maxHp).toBe(Math.round(ENEMY_MAP.death_chuppa.maxHp * 1.48));
    bAct4 = executeEnemyStep(bAct4, 0);
    expect(bAct4.enemies[0].currentIntent.power).toBe(act4Preview.intents[1].power);

    // 5. Tsumugi bench aura ignores dead charging enemies
    const tsuRun = makeTestRun(['mirai', 'shizuka', 'kotoha'], ['tsumugi']);
    const tsuBase = createBattleState(tsuRun, ['boss_chupacabra', 'akane_doll']);
    const cleanHit = useIdolSkill(
      { ...tsuBase, resonanceTrack: [], partyNextCrit: true },
      'mirai',
      1,
      tsuBase.enemies[1].uid,
    );
    const deadChargerState = {
      ...tsuBase,
      resonanceTrack: [] as typeof tsuBase.resonanceTrack,
      partyNextCrit: true,
      enemies: tsuBase.enemies.map((e, i) =>
        i === 0
          ? { ...e, hp: 0, currentIntent: { type: 'charge' as const, label: '蓄力中' } }
          : e,
      ),
    };
    const afterDeadCharger = useIdolSkill(deadChargerState, 'mirai', 1, deadChargerState.enemies[1].uid);
    const cleanDmg = tsuBase.enemies[1].armor - cleanHit.enemies[1].armor;
    const deadChargerDmg = deadChargerState.enemies[1].armor - afterDeadCharger.enemies[1].armor;
    expect(deadChargerDmg).toBe(cleanDmg);

    // 7. Neighbor fallback when primary neighbor is KO'd
    const kotohaBase = createBattleState(makeTestRun(['mirai', 'kotoha', 'umi']), ['boss_chupacabra']);
    const bKotohaFb = useIdolSkill(
      {
        ...kotohaBase,
        active: kotohaBase.active.map((a, i) =>
          i === 0 ? { ...a, hp: 0, ko: true } : i === 1 ? { ...a, shield: 20 } : a,
        ),
      },
      'kotoha',
      2,
    );
    expect(bKotohaFb.events.some((e) => e.actorId === 'umi')).toBe(true);

    const bMiraiBase = createBattleState(makeTestRun(['umi', 'mirai', 'kotoha']), ['boss_chupacabra']);
    const bMiraiFb = useIdolSkill(
      {
        ...bMiraiBase,
        active: bMiraiBase.active.map((a, i) => (i === 2 ? { ...a, hp: 0, ko: true } : a)),
      },
      'mirai',
      1,
    );
    expect(bMiraiFb.active[0].tempAtkBuffPct).toBe(20);

    const bJulBase = createBattleState(makeTestRun(['mirai', 'julia', 'umi']), ['boss_chupacabra']);
    const bJulFb = useIdolSkill(
      {
        ...bJulBase,
        active: bJulBase.active.map((a, i) =>
          i === 0 ? { ...a, hp: 0, ko: true } : i === 1 ? { ...a, stars: 3 } : a,
        ),
      },
      'julia',
      2,
    );
    expect(bJulFb.events.some((e) => e.actorId === 'umi')).toBe(true);
    expect(bJulFb.active[2].nextCritGuaranteed).toBe(true);

    // 8. Matsuri S2 uses post-shield Decided +3% ATK, and Megumi burst 2nd ally sees 1st ally's coop buffs
    const matDecRun = makeTestRun(['matsuri', 'konomi', 'shizuka']);
    matDecRun.relicIds = [];
    const bMatBase = createBattleState(matDecRun, ['boss_chupacabra']);
    const bMatLive = useIdolSkill({ ...bMatBase, partyNextCrit: true }, 'matsuri', 2);
    const matExpectedDmg = Math.round(bMatBase.active[0].atk * 1.25 * 1.03 * 1.5);
    const matActualDmg =
      bMatBase.enemies[0].hp + bMatBase.enemies[0].armor - (bMatLive.enemies[0].hp + bMatLive.enemies[0].armor);
    expect(matActualDmg).toBe(matExpectedDmg);

    const megBurstRun = makeTestRun(
      ['megumi', 'kotoha', 'tamaki'],
      ['umi', 'miya'],
      'million_mix',
    );
    megBurstRun.relicIds = [];
    let bMegBurst = createBattleState(megBurstRun, ['boss_million_phantom']);
    bMegBurst = {
      ...bMegBurst,
      encoreGauge: 100,
      enemies: bMegBurst.enemies.map((e) => ({ ...e, hp: 99999, maxHp: 99999 })),
    };
    bMegBurst = usePersonalBurst(bMegBurst, 'megumi');
    // 1st coop (kotoha) triggers Umi bench (+10% tempAtk) & Burning Girl (+4% permAtk),
    // so 2nd coop (tamaki) hits with +29% ATK (15% Pr-2 + 14% coop buffs) instead of +15%.
    const tamakiEvent = bMegBurst.events.filter((e) => e.actorId === 'tamaki')[0];
    const tamakiDmg = parseInt(tamakiEvent.text.replace(/\D/g, ''), 10);
    const tamakiAtk = bMegBurst.active[2].atk;
    const expectedTamakiBoostedDmg = Math.round(tamakiAtk * 0.9 * 1.2 * 1.29 * 1.5);
    expect(tamakiDmg).toBe(expectedTamakiBoostedDmg);
  });

  it('enforces shop staggering, pre-boss campfire, sparse symmetric branching, sudden bonus counts, and future reachability', () => {
    const shopCounts = { 1: 0, 2: 0 };
    const shopColsSeen = new Set<number>();
    const suddenDist = [0, 0, 0, 0];
    let sparse32Seen = 0;
    let bilateral32Seen = 0;
    let sparse23Seen = 0;
    let bilateral23Seen = 0;

    for (let seed = 1; seed <= 400; seed += 1) {
      for (const act of [1, 2, 3, 4] as const) {
        const m = generateActMap(act, seed * 31);
        const flat = m.layers.flat();

        // Shop count (1 or 2), column freedom, staggering, and non-forced double-shop
        const shops = flat.filter((n) => n.type === 'shop');
        expect(shops.length === 1 || shops.length === 2).toBe(true);
        shopCounts[shops.length as 1 | 2] += 1;
        for (const sh of shops) shopColsSeen.add(sh.col);

        if (shops.length === 2) {
          expect(shops.map((s) => s.layer)).toEqual([2, 4]);
          const [s2, s4] = shops;
          const x2 = (s2.col + 0.5) / m.layers[2].length;
          const x4 = (s4.col + 0.5) / m.layers[4].length;
          expect(Math.abs(x2 - x4)).toBeGreaterThanOrEqual(0.2);

          // Ensure from L2 shop, not every path forces L4 shop
          const byId = new Map(flat.map((n) => [n.id, n]));
          const reachableL4FromL2Shop = new Set<string>();
          for (const midId of s2.nextIds) {
            for (const l4Id of byId.get(midId)!.nextIds) {
              reachableL4FromL2Shop.add(l4Id);
            }
          }
          expect(Array.from(reachableL4FromL2Shop).some((id) => byId.get(id)!.type !== 'shop')).toBe(true);
        }

        // Layer 4 always has a campfire plus at least one non-campfire node
        expect(m.layers[4].some((n) => n.type === 'campfire')).toBe(true);
        expect(m.layers[4].some((n) => n.type !== 'campfire')).toBe(true);

        // Elites: >= 1 per act, 1 in Acts 1-3, distinct encounters in Act 4
        const elites = flat.filter((n) => n.type === 'elite');
        expect(elites.length).toBeGreaterThanOrEqual(1);
        if (act !== 4) {
          expect(elites).toHaveLength(1);
        } else if (elites.length === 2) {
          expect(elites[0].encounterIds!.join(',')).not.toBe(elites[1].encounterIds!.join(','));
        }

        // No duplicate node types within any single layer
        for (const layer of m.layers) {
          expect(new Set(layer.map((n) => n.type)).size).toBe(layer.length);
        }

        // Track sparse vs bilateral transitions and verify at least one cross-lane fork/merge
        let hasCrossLaneEdge = false;
        for (let l = 1; l < 4; l += 1) {
          const cur = m.layers[l];
          const nxt = m.layers[l + 1];
          const edgeCount = cur.reduce((sum, node) => sum + node.nextIds.length, 0);
          if (cur.length !== nxt.length || edgeCount > cur.length) {
            hasCrossLaneEdge = true;
          }
          if (cur.length === 3 && nxt.length === 2) {
            if (edgeCount === 3) sparse32Seen += 1;
            else if (edgeCount === 4 && cur[1].nextIds.length === 2) bilateral32Seen += 1;
          } else if (cur.length === 2 && nxt.length === 3) {
            if (edgeCount === 3) sparse23Seen += 1;
            else if (edgeCount === 4 && cur[0].nextIds.length === 2 && cur[1].nextIds.length === 2) {
              bilateral23Seen += 1;
            }
          }
        }
        expect(hasCrossLaneEdge).toBe(true);

        // Sudden bonuses: 0..3 per map, max 1 per layer (L1..L4 only), never on shop
        const suddens = flat.filter((n) => n.hasSuddenBonus);
        expect(suddens.length).toBeGreaterThanOrEqual(0);
        expect(suddens.length).toBeLessThanOrEqual(3);
        suddenDist[suddens.length] += 1;
        const suddenLayers = new Set<number>();
        for (const sn of suddens) {
          expect(sn.layer).toBeGreaterThanOrEqual(1);
          expect(sn.layer).toBeLessThanOrEqual(4);
          expect(sn.type).not.toBe('shop');
          expect(suddenLayers.has(sn.layer)).toBe(false);
          suddenLayers.add(sn.layer);
        }
      }
    }

    expect(shopCounts[1]).toBeGreaterThan(0);
    expect(shopCounts[2]).toBeGreaterThan(0);
    expect(shopColsSeen.has(0)).toBe(true);
    expect(shopColsSeen.has(1)).toBe(true);
    expect(shopColsSeen.has(2)).toBe(true);
    expect(sparse32Seen).toBeGreaterThan(0);
    expect(bilateral32Seen).toBeGreaterThan(0);
    expect(sparse23Seen).toBeGreaterThan(0);
    expect(bilateral23Seen).toBeGreaterThan(0);
    expect(suddenDist[1]).toBeGreaterThan(suddenDist[2]);
    expect(suddenDist[2]).toBeGreaterThan(suddenDist[0]);
    expect(suddenDist[0]).toBeGreaterThan(suddenDist[3]);

    // Future reachability excludes missed branches after advancing
    const map = generateActMap(1, 2026);
    const allIds = new Set(map.layers.flat().map((n) => n.id));
    expect(getFutureReachableNodeIds(map)).toEqual(allIds);

    const chosenL1 = map.layers[1][0];
    chosenL1.cleared = true;
    map.currentNodeId = chosenL1.id;
    const futureAfterL1 = getFutureReachableNodeIds(map);
    expect(futureAfterL1.has(map.layers[1][1].id)).toBe(false);
    expect(futureAfterL1.has(map.layers[1][2].id)).toBe(false);
    for (const nextId of chosenL1.nextIds) {
      expect(futureAfterL1.has(nextId)).toBe(true);
    }
  });

  it('triggers all 10 owner-relic start-of-battle bonuses cleanly', () => {
    const run = makeTestRun(
      ['yuriko', 'mirai', 'matsuri', 'shizuka', 'julia'],
      ['tsumugi', 'anna', 'momoko'],
    );
    run.relicIds = [
      'mirai_hairpin',
      'yuriko_glasses',
      'marshmallow_jar',
      'udon_bowl',
      'unfinished_score',
      'tsumugi_kimono_ribbon',
      'anna_handheld',
      'momoko_step_stool',
    ];
    const b1 = createBattleState(run, ['akane_doll']);
    expect(b1.encoreGauge).toBe(18);
    expect(b1.active.find((a) => a.id === 'yuriko')?.nextCritGuaranteed).toBe(true);
    expect(b1.active.find((a) => a.id === 'mirai')?.shield).toBe(38);
    expect(b1.active.find((a) => a.id === 'shizuka')?.swordStacks).toBe(1);
    // team_8th partial 3/5 (+10) + unfinished_score owner bonus (+8) = 18
    expect(b1.active.find((a) => a.id === 'julia')?.atkBuffPct).toBe(18);
    expect(b1.bench.find((b) => b.id === 'tsumugi')?.marks).toBe(1);
    expect(b1.bench.find((b) => b.id === 'anna')?.vividOn).toBe(true);

    const run2 = makeTestRun(['momoko', 'umi', 'tomoka'], []);
    run2.relicIds = ['momoko_step_stool', 'umi_ballet_shoes', 'tomoka_sky_fan'];
    const b2 = createBattleState(run2, ['akane_doll']);
    expect(b2.active.find((a) => a.id === 'momoko')?.shield).toBe(28);
    expect(b2.active.find((a) => a.id === 'umi')?.evadeCharges).toBe(1);
    expect(b2.enemies[0].weakTurns).toBe(1);
  });

  it('p_business_card prevents first lethal KO per battle at 76 HP + 39 shield', () => {
    const run = makeTestRun(['mirai', 'shizuka'], ['tsubasa']);
    run.relicIds = ['p_business_card'];
    let battle = createBattleState(run, ['akane_doll']);
    battle = {
      ...battle,
      active: battle.active.map((a, i) => (i === 0 ? { ...a, hp: 40, shield: 0, def: 0 } : a)),
      enemies: [
        {
          ...battle.enemies[0],
          weakTurns: 0,
          currentIntent: { type: 'attack', label: '致命打击', power: 300 },
        },
      ],
    };

    battle = executeEnemyStep(battle, 0);
    expect(battle.pCardSaveUsed).toBe(true);
    expect(battle.active[0].id).toBe('mirai');
    expect(battle.active[0].ko).toBe(false);
    expect(battle.active[0].hp).toBe(76);
    expect(battle.active[0].shield).toBe(39);

    // Second lethal hit in the same battle is NOT saved
    battle = {
      ...battle,
      active: battle.active.map((a, i) => (i === 0 ? { ...a, hp: 30, shield: 0, def: 0 } : a)),
      enemies: [
        {
          ...battle.enemies[0],
          weakTurns: 0,
          currentIntent: { type: 'attack', label: '二次打击', power: 300 },
        },
      ],
    };
    battle = executeEnemyStep(battle, 0);
    expect(battle.active[0].id).toBe('tsubasa');
    expect(battle.bench[0].id).toBe('mirai');
    expect(battle.bench[0].ko).toBe(true);
  });

  it('triggers 765 and 39 lucky numbers at most once each per battle', () => {
    const run = makeTestRun(['mirai', 'shizuka', 'kotoha'], []);
    run.relicIds = [];
    let battle = createBattleState(run, ['akane_doll']);
    const startFunds = battle.fundsSnapshot;
    battle = {
      ...battle,
      encoreGauge: 0,
      active: battle.active.map((a, i) =>
        i === 0 ? { ...a, maxHp: 3000, hp: 3000, shield: 0, def: 0 } : a,
      ),
      enemies: [
        {
          ...battle.enemies[0],
          weakTurns: 0,
          currentIntent: { type: 'attack', label: '765击', power: 765 },
        },
      ],
    };

    battle = executeEnemyStep(battle, 0);
    expect(battle.lucky765Used).toBe(true);
    expect(battle.fundsSnapshot).toBe(startFunds + 39);

    // Second 765 hit must not grant +39G again
    battle = {
      ...battle,
      enemies: [
        {
          ...battle.enemies[0],
          weakTurns: 0,
          currentIntent: { type: 'attack', label: '765再击', power: 765 },
        },
      ],
    };
    battle = executeEnemyStep(battle, 0);
    expect(battle.fundsSnapshot).toBe(startFunds + 39);

    // 39 lucky number grants +13% Encore once
    battle = {
      ...battle,
      enemies: [
        {
          ...battle.enemies[0],
          weakTurns: 0,
          currentIntent: { type: 'attack', label: '39击', power: 39 },
        },
      ],
    };
    battle = executeEnemyStep(battle, 0);
    expect(battle.lucky39Used).toBe(true);
    expect(battle.encoreGauge).toBe(13);

    battle = {
      ...battle,
      enemies: [
        {
          ...battle.enemies[0],
          weakTurns: 0,
          currentIntent: { type: 'attack', label: '390击', power: 390 },
        },
      ],
    };
    battle = executeEnemyStep(battle, 0);
    expect(battle.encoreGauge).toBe(13);
  });

  it('spawns Rainbow Chupacabra, escapes on turn 3 without reward, or marks rainbowDefeated on kill', () => {
    const run = makeTestRun(['mirai', 'shizuka', 'tsubasa'], []);
    run.relicIds = [];
    let escapedBattle = createBattleState(run, ['akane_doll', 'mini_chupa'], {
      rainbowSlotIndex: 1,
    });
    expect(escapedBattle.enemies[1].isRainbowRare).toBe(true);
    expect(escapedBattle.enemies[1].name).toBe('虹色卓柏卡布拉');

    // Defeat first enemy only, let Rainbow Chupacabra reach turn 3 and escape
    escapedBattle = {
      ...escapedBattle,
      enemies: escapedBattle.enemies.map((e, i) => (i === 0 ? { ...e, hp: 0 } : e)),
    };
    escapedBattle = endPlayerTurn(escapedBattle);
    expect(escapedBattle.enemies[1].escaped).toBe(false);
    escapedBattle = endPlayerTurn(escapedBattle);
    expect(escapedBattle.enemies[1].escaped).toBe(false);
    escapedBattle = endPlayerTurn(escapedBattle);
    expect(escapedBattle.enemies[1].escaped).toBe(true);
    expect(escapedBattle.status).toBe('victory');
    expect(escapedBattle.enemies.some((e) => e.isRainbowRare && !e.escaped)).toBe(false);

    const postEscapedRun = applyPostBattleToRoster(run, escapedBattle);
    expect(postEscapedRun.stats.enemiesDefeated).toBe(1);
    expect(postEscapedRun.funds).toBe(run.funds + ENEMY_MAP.akane_doll.goldReward);

    // Now test defeating Rainbow Chupacabra directly
    let killBattle = createBattleState(run, ['mini_chupa'], { rainbowSlotIndex: 0 });
    killBattle = {
      ...killBattle,
      selectedEnemyUid: killBattle.enemies[0].uid,
      enemies: killBattle.enemies.map((e) => ({ ...e, hp: 1, armor: 0 })),
    };
    killBattle = useIdolSkill(killBattle, 'mirai', 1);
    expect(killBattle.status).toBe('victory');
    expect(killBattle.enemies.some((e) => e.isRainbowRare && !e.escaped)).toBe(true);

    // Act 3 scaling check for both Rainbow & Enraged Pond Chupacabra
    const act3Run = { ...run, act: 3 as const };
    const act3Mob = getScaledEnemyPreview('giroppon_golem', 'normal', 3);
    const act3Elite = getScaledEnemyPreview('four_kings_shadow', 'normal', 3);
    const act3Rainbow = createBattleState(act3Run, ['grimoire_mimic'], { rainbowSlotIndex: 0 });
    expect(act3Rainbow.enemies[0].maxHp).toBeGreaterThan(act3Mob.maxHp);
    expect(act3Rainbow.enemies[0].flavorBio).toBeTruthy();

    const act3Pond = createBattleState(act3Run, ['mini_chupa'], { battleSource: 'event_fishing' });
    expect(act3Pond.enemies[0].tier).toBe('elite');
    expect(act3Pond.enemies[0].maxHp).toBeGreaterThan(act3Elite.maxHp);
    expect(act3Pond.enemies[0].customIntents).toHaveLength(4);
    expect(act3Pond.enemies[0].flavorBio).toBeTruthy();
  });
});
