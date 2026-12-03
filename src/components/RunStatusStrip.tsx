import { useState } from 'react';
import { getCardAsset, getIdolAssets, getRelicAsset } from '../data/assetManifest';
import { CARD_MAP } from '../data/cards';
import { IDOL_MAP } from '../data/idols';
import { RELIC_MAP } from '../data/relics';
import { CAMP_SYNERGIES, UNIT_SYNERGIES } from '../data/synergies';
import { computePartySynergies, MAX_POCKET_CARDS } from '../engine/battleEngine';
import type { Camp, IdolId, RunState, Specialty, UnitSynergyConfig } from '../types/game';
import { AudioModeButton } from './AudioModeButton';
import { SpriteImg } from './SpriteImg';

const CAMP_BORDER_LIGHT: Record<Camp, string> = {
  princess: '#ff4d94',
  fairy: '#4cb5ff',
  angel: '#eab308',
};

const SPEC_SHORT: Record<Specialty, string> = {
  vocal: 'Vo',
  dance: 'Da',
  visual: 'Vi',
};

interface RunStatusStripProps {
  run: RunState;
  onInspectIdol: (id: IdolId, stars: 1 | 2 | 3) => void;
  onInspectRelic: (relicId: string) => void;
  onInspectCard: (cardId: string) => void;
  onInspectCamp: (camp: Camp) => void;
  onInspectUnit: (unit: UnitSynergyConfig) => void;
}

export function RunStatusStrip({
  run,
  onInspectIdol,
  onInspectRelic,
  onInspectCard,
  onInspectCamp,
  onInspectUnit,
}: RunStatusStripProps) {
  const [modalMode, setModalMode] = useState<'roster' | 'bag' | null>(null);
  const rosterIds = Object.keys(run.roster) as IdolId[];
  const totalIdolsCount = rosterIds.length;
  const { campCounts, activeUnitIds, partialUnitIds } = computePartySynergies(rosterIds, []);
  const activeCamps = CAMP_SYNERGIES.filter((cs) => campCounts[cs.camp] >= 2);
  const unitBadges = (
    [
      ['★', 'tag-active', activeUnitIds],
      ['◐', 'tag-partial', partialUnitIds],
    ] as const
  ).flatMap(([icon, cls, ids]) =>
    UNIT_SYNERGIES.filter((u) => ids.includes(u.id)).map((unit) => ({ icon, cls, unit })),
  );

  const renderPocketCards = (iconSize: number) =>
    run.pocketCards.map((cid, idx) => {
      const c = CARD_MAP[cid];
      if (!c) return null;
      return (
        <button
          key={`${cid}_${idx}`}
          type="button"
          className="pixel-btn btn-sm"
          onClick={() => onInspectCard(cid)}
        >
          <SpriteImg
            sprite={getCardAsset(cid)}
            alt={c.name}
            className="item-icon-frame"
            style={{ width: iconSize, height: iconSize }}
          />
          <span>{c.name}</span>
        </button>
      );
    });

  return (
    <div className="run-status-strip pixel-box">
      {/* Desktop strip: relics & pocket cards flatly displayed, roster & synergies inside "队伍" modal */}
      <div className="run-status-desktop">
        <div className="run-status-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--ink-muted)' }}>遗物</span>
              {run.relicIds.length === 0 ? (
                <span style={{ fontSize: 11, color: 'var(--ink-muted)' }}>无</span>
              ) : (
                run.relicIds.map((rid) => {
                  const rel = RELIC_MAP[rid];
                  if (!rel) return null;
                  return (
                    <button
                      key={rid}
                      type="button"
                      className={`relic-icon-btn rarity-${rel.rarity}`}
                      onClick={() => onInspectRelic(rid)}
                      aria-label={rel.name}
                    >
                      <SpriteImg sprite={getRelicAsset(rid)} alt={rel.name} />
                    </button>
                  );
                })
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--ink-muted)' }}>
                锦囊 ({run.pocketCards.length}/{MAX_POCKET_CARDS})
              </span>
              {run.pocketCards.length === 0 ? (
                <span style={{ fontSize: 11, color: 'var(--ink-muted)' }}>无</span>
              ) : (
                renderPocketCards(18)
              )}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            <span className="pixel-tag tag-gold">{run.funds}G</span>
            <button
              type="button"
              className="pixel-btn btn-sm"
              onClick={() => setModalMode('roster')}
            >
              队伍 ({totalIdolsCount})
            </button>
            <AudioModeButton compact />
          </div>
        </div>
      </div>

      {/* Mobile compact single-line summary bar */}
      <div className="run-status-mobile">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontSize: 12 }}>
          <strong className="num-readout">{run.funds}G</strong>
          <span>· {totalIdolsCount}人</span>
          <span>· 遗物 {run.relicIds.length}</span>
          <span>· 锦囊 {run.pocketCards.length}</span>
        </div>
        <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
          <button
            type="button"
            className="pixel-btn btn-sm"
            onClick={() => setModalMode('bag')}
          >
            队伍/行囊
          </button>
          <AudioModeButton compact />
        </div>
      </div>

      {/* Shared Roster / Inventory Modal (all recruited idols counted; no formation labels or stats) */}
      {modalMode && (
        <div className="modal-backdrop" onClick={() => setModalMode(null)}>
          <div className="modal-panel pixel-box" onClick={(e) => e.stopPropagation()}>
            <div className="section-heading">
              <div className="heading-title">
                <span>{modalMode === 'roster' ? `队伍 (${totalIdolsCount})` : '队伍与行囊'}</span>
              </div>
              <div className="heading-actions">
                <button type="button" className="pixel-btn btn-sm" onClick={() => setModalMode(null)}>
                  关闭
                </button>
              </div>
            </div>
            <div className="scroll-inner" style={{ gap: 10 }}>
              <div className="detail-skill-card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <strong style={{ fontSize: 12 }}>可激活阵营与组合</strong>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {activeCamps.length === 0 && unitBadges.length === 0 ? (
                    <span style={{ fontSize: 11, color: 'var(--ink-muted)' }}>暂未激活阵营或组合羁绊</span>
                  ) : (
                    <>
                      {activeCamps.map((cs) => {
                        const cnt = campCounts[cs.camp];
                        return (
                          <button
                            key={cs.camp}
                            type="button"
                            className="pixel-tag"
                            style={{
                              borderColor: CAMP_BORDER_LIGHT[cs.camp],
                              color: cs.camp === 'angel' ? '#a16207' : cs.color,
                              background: 'var(--bg-highlight)',
                            }}
                            onClick={() => onInspectCamp(cs.camp)}
                          >
                            {cnt >= 4 ? '★' : '◐'} {cs.label} {cnt}人 ⓘ
                          </button>
                        );
                      })}
                      {unitBadges.map(({ icon, cls, unit }) => (
                        <button
                          key={unit.id}
                          type="button"
                          className={`pixel-tag ${cls}`}
                          onClick={() => onInspectUnit(unit)}
                        >
                          {icon} {unit.name} ⓘ
                        </button>
                      ))}
                    </>
                  )}
                </div>
              </div>

              <div>
                <strong style={{ fontSize: 12 }}>持有伙伴 ({totalIdolsCount})</strong>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                  {rosterIds.map((id) => {
                    const entry = run.roster[id];
                    if (!entry) return null;
                    const cfg = IDOL_MAP[id];
                    const campColor = CAMP_BORDER_LIGHT[cfg.camp];
                    return (
                      <button
                        key={id}
                        type="button"
                        className="party-mini-chip"
                        style={{ borderColor: campColor, borderLeft: `3.5px solid ${campColor}` }}
                        onClick={() => onInspectIdol(id, entry.stars)}
                      >
                        <SpriteImg
                          sprite={getIdolAssets(id).portrait}
                          alt={cfg.name}
                          style={{ border: `1.5px solid ${campColor}` }}
                        />
                        <div style={{ fontWeight: 800, fontSize: 11, display: 'flex', alignItems: 'center', gap: 3 }}>
                          <span>{cfg.name}★{entry.stars}</span>
                          <span className={`pixel-tag spec-${cfg.specialty}`} style={{ fontSize: 9.5, padding: '0 4px' }}>
                            {SPEC_SHORT[cfg.specialty]}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {modalMode === 'bag' && (
                <>
                  <div>
                    <strong style={{ fontSize: 12 }}>持有遗物 ({run.relicIds.length})</strong>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                      {run.relicIds.map((rid) => {
                        const rel = RELIC_MAP[rid];
                        if (!rel) return null;
                        return (
                          <button
                            key={rid}
                            type="button"
                            className="pixel-btn btn-sm"
                            onClick={() => onInspectRelic(rid)}
                          >
                            <SpriteImg
                              sprite={getRelicAsset(rid)}
                              alt={rel.name}
                              className="item-icon-frame"
                              style={{ width: 20, height: 20 }}
                            />
                            <span>{rel.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <strong style={{ fontSize: 12 }}>
                      持有锦囊 ({run.pocketCards.length}/{MAX_POCKET_CARDS})
                    </strong>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                      {run.pocketCards.length === 0 ? (
                        <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>暂未持有战术锦囊</span>
                      ) : (
                        renderPocketCards(20)
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
