import { describe, expect, it } from 'vitest';
import { IDOL_MAP } from '../../data/idols';
import { generateActMap } from '../../engine/mapGenerator';
import type { IdolId, RunState } from '../../types/game';
import {
  computeRunEasterBadges,
  computeRunGrade,
  computeSharePosterLayout,
} from '../sharePoster';

function makePosterTestRun(
  activeOrder: IdolId[],
  benchOrder: IdolId[] = [],
  reserveIds: IdolId[] = [],
  difficulty: 'normal' | 'million_mix' = 'million_mix',
): RunState {
  const roster = {} as RunState['roster'];
  for (const id of [...activeOrder, ...benchOrder, ...reserveIds]) {
    const base = IDOL_MAP[id].starStats[1];
    roster[id] = { id, stars: 1, hp: base.hp, maxHp: base.hp, bonusAtk: 0, bonusHp: 0 };
  }
  return {
    scenarioId: 'theater_tour',
    difficulty,
    act: difficulty === 'million_mix' ? 4 : 3,
    funds: 100,
    roster,
    activeOrder,
    benchOrder,
    relicIds: ['theater_ticket'],
    pocketCards: [],
    forecastId: 'forecast_vocal_wind',
    map: generateActMap(1, 1),
    stats: {
      battlesWon: 10,
      totalTurns: 30,
      enemiesDefeated: 18,
      resonancesTriggered: 6,
      ultimatesUsed: 4,
    },
    seed: 1,
    updatedAt: 0,
  };
}

describe('computeSharePosterLayout', () => {
  it('keeps standard 900x1200 ticket dimensions on light runs', () => {
    const layout = computeSharePosterLayout({
      benchCount: 0,
      badgeWidths: [],
      relicCount: 1,
    });

    expect(layout.posterH).toBe(1200);
    expect(layout.cardH).toBe(1148);
    expect(layout.benchCoords).toHaveLength(0);
    expect(layout.badgeCoords).toHaveLength(0);
    expect(layout.relicCoords).toHaveLength(1);
    expect(layout.stubY).toBeGreaterThanOrEqual(layout.relY + layout.relH);
  });

  it('expands dynamically and lays out 100% of items without truncation on dense runs', () => {
    const badgeWidths = Array.from({ length: 12 }, (_, i) => 165 + (i % 3) * 35);
    const layout = computeSharePosterLayout({
      benchCount: 12,
      badgeWidths,
      relicCount: 30,
    });

    expect(layout.benchCoords).toHaveLength(12);
    expect(layout.badgeCoords).toHaveLength(12);
    expect(layout.relicCoords).toHaveLength(30);

    // Last bench idol stays cleanly inside stage ribbon
    const lastBench = layout.benchCoords[11];
    expect(lastBench.y + lastBench.h).toBeLessThanOrEqual(layout.stageY + layout.stageH);

    // Last synergy badge stays inside synBox
    const lastBadge = layout.badgeCoords[11];
    expect(lastBadge.y + lastBadge.h).toBeLessThanOrEqual(layout.synY + layout.synH);
    expect(lastBadge.x + lastBadge.w).toBeLessThanOrEqual(54 + 792 - 16);

    // Last relic stays inside relBox and above stubY
    const lastRelic = layout.relicCoords[29];
    expect(lastRelic.y + lastRelic.h).toBeLessThanOrEqual(layout.relY + layout.relH);
    expect(layout.relY + layout.relH).toBeLessThan(layout.stubY);

    // Poster grows vertically beyond 1200 when needed to fit everything
    expect(layout.posterH).toBeGreaterThan(1200);
    expect(layout.footerY).toBeLessThan(layout.cardY + layout.cardH);
  });
});

describe('computeRunEasterBadges & computeRunGrade', () => {
  it('awards pureCamp foil badge when all 7 camp idols are deployed and 5 active share the camp', () => {
    const purePrincessRun = makePosterTestRun(
      ['mirai', 'yuriko', 'matsuri', 'emily', 'kotoha'],
      ['iku', 'umi', 'shizuka'], // all 7 Princess deployed + 1 Fairy on 8th bench seat
      ['tsubasa'],
    );
    expect(computeRunEasterBadges(purePrincessRun, true).pureCamp).toBe('princess');
    expect(computeRunEasterBadges(purePrincessRun, false).pureCamp).toBeNull();

    // Moving one Princess to reserve revokes the badge
    const missingOneRun = makePosterTestRun(
      ['mirai', 'yuriko', 'matsuri', 'emily', 'kotoha'],
      ['iku', 'shizuka'],
      ['umi'],
    );
    expect(computeRunEasterBadges(missingOneRun, true).pureCamp).toBeNull();

    // Having a non-Princess in active 5 revokes the badge
    const mixedActiveRun = makePosterTestRun(
      ['mirai', 'yuriko', 'matsuri', 'emily', 'shizuka'],
      ['kotoha', 'iku', 'umi'],
    );
    expect(computeRunEasterBadges(mixedActiveRun, true).pureCamp).toBeNull();
  });

  it('awards SSS+ rainbow tier only on Million Mix victory with >= 4 full official units', () => {
    // 5 active + 3 bench with 6 full units:
    // strawberry_pop_moon, d_zeal, seichou_chu_lover, aile, otome_storm, escape
    const sssPlusRun = makePosterTestRun(
      ['mirai', 'shizuka', 'tsubasa', 'yuriko', 'anna'],
      ['julia', 'mizuki', 'megumi'],
      [],
      'million_mix',
    );
    expect(computeRunGrade(sssPlusRun, true).grade).toBe('SSS+');

    // Same lineup on Normal victory stays SS
    const normalRun = makePosterTestRun(
      ['mirai', 'shizuka', 'tsubasa', 'yuriko', 'anna'],
      ['julia', 'mizuki', 'megumi'],
      [],
      'normal',
    );
    expect(computeRunGrade(normalRun, true).grade).toBe('SS');

    // Only 3 full units on MM (tristar_vision, cleasky, understand_understand) stays SSS
    const threeUnitsRun = makePosterTestRun(
      ['kotoha', 'megumi', 'elena', 'umi', 'miya'],
      [],
      [],
      'million_mix',
    );
    expect(computeRunGrade(threeUnitsRun, true).grade).toBe('SSS');
  });

  it('detects birthday idol stamp on matching calendar date when victory', () => {
    const run = makePosterTestRun(['mirai', 'shizuka', 'tsubasa'], []);
    expect(computeRunEasterBadges(run, true, new Date(2026, 5, 28)).hasBirthdayIdol).toBe(true);
    expect(computeRunEasterBadges(run, true, new Date(2026, 5, 29)).hasBirthdayIdol).toBe(false);
    expect(computeRunEasterBadges(run, false, new Date(2026, 5, 28)).hasBirthdayIdol).toBe(false);
  });
});
