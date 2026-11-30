import { describe, expect, it } from 'vitest';
import { computeSharePosterLayout } from '../sharePoster';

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
