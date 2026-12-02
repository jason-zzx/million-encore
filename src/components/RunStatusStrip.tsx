import { useState } from 'react';
import { getCardAsset, getIdolAssets, getRelicAsset } from '../data/assetManifest';
import { CARD_MAP } from '../data/cards';
import { IDOL_MAP } from '../data/idols';
import { RELIC_MAP } from '../data/relics';
import { MAX_POCKET_CARDS } from '../engine/battleEngine';
import type { Camp, IdolId, RunState, Specialty } from '../types/game';
import { getHpTextClass } from '../utils/hpColor';
import { AudioModeButton } from './AudioModeButton';
import { KeywordText } from './KeywordText';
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
}

export function RunStatusStrip({
  run,
  onInspectIdol,
  onInspectRelic,
  onInspectCard,
}: RunStatusStripProps) {
  const [pocketPreviewOpen, setPocketPreviewOpen] = useState(false);
  const [mobileBagOpen, setMobileBagOpen] = useState(false);
  const rosterIds = Object.keys(run.roster) as IdolId[];
  const totalIdolsCount = rosterIds.length;

  return (
    <div className="run-status-strip pixel-box">
      {/* Desktop full inventory strip (roster + funds + relics + cards, no formation details) */}
      <div className="run-status-desktop">
        <div className="run-status-row">
          <div className="party-mini-list">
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
                  <div style={{ textAlign: 'left' }}>
                    <div style={{ fontWeight: 800, fontSize: 11, display: 'flex', alignItems: 'center', gap: 3 }}>
                      <span>{cfg.name}★{entry.stars}</span>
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

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span className="pixel-tag tag-gold">{run.funds}G</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
              {run.relicIds.map((rid) => {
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
              })}
            </div>
            <button
              type="button"
              className="pixel-btn btn-sm"
              onClick={() => setPocketPreviewOpen(true)}
            >
              锦囊 ({run.pocketCards.length}/{MAX_POCKET_CARDS})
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
            onClick={() => setMobileBagOpen(true)}
          >
            队伍/行囊
          </button>
          <AudioModeButton compact />
        </div>
      </div>

      {/* Mobile Roster & Inventory Modal (no formation labels or ordering) */}
      {mobileBagOpen && (
        <div className="modal-backdrop" onClick={() => setMobileBagOpen(false)}>
          <div className="modal-panel pixel-box" onClick={(e) => e.stopPropagation()}>
            <div className="section-heading">
              <div className="heading-title">
                <span>队伍与行囊</span>
              </div>
              <div className="heading-actions">
                <button type="button" className="pixel-btn btn-sm" onClick={() => setMobileBagOpen(false)}>
                  关闭
                </button>
              </div>
            </div>
            <div className="scroll-inner" style={{ gap: 10 }}>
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
                        onClick={() => {
                          setMobileBagOpen(false);
                          onInspectIdol(id, entry.stars);
                        }}
                      >
                        <SpriteImg
                          sprite={getIdolAssets(id).portrait}
                          alt={cfg.name}
                          style={{ border: `1.5px solid ${campColor}` }}
                        />
                        <div style={{ textAlign: 'left' }}>
                          <div style={{ fontWeight: 800, fontSize: 11, display: 'flex', alignItems: 'center', gap: 3 }}>
                            <span>{cfg.name}★{entry.stars}</span>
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
              </div>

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
                        onClick={() => {
                          setMobileBagOpen(false);
                          onInspectRelic(rid);
                        }}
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
                    run.pocketCards.map((cid, idx) => {
                      const c = CARD_MAP[cid];
                      if (!c) return null;
                      return (
                        <button
                          key={`${cid}_${idx}`}
                          type="button"
                          className="pixel-btn btn-sm"
                          onClick={() => {
                            setMobileBagOpen(false);
                            onInspectCard(cid);
                          }}
                        >
                          <SpriteImg
                            sprite={getCardAsset(cid)}
                            alt={c.name}
                            className="item-icon-frame"
                            style={{ width: 20, height: 20 }}
                          />
                          <span>{c.name}</span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {pocketPreviewOpen && (
        <div className="modal-backdrop" onClick={() => setPocketPreviewOpen(false)}>
          <div className="modal-panel pixel-box" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
            <div className="section-heading">
              <div className="heading-title">
                <span>
                  战术锦囊 ({run.pocketCards.length}/{MAX_POCKET_CARDS})
                </span>
              </div>
              <div className="heading-actions">
                <button type="button" className="pixel-btn btn-sm" onClick={() => setPocketPreviewOpen(false)}>
                  关闭
                </button>
              </div>
            </div>
            <div className="scroll-inner">
              {run.pocketCards.length === 0 ? (
                <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>暂未持有战术锦囊</div>
              ) : (
                run.pocketCards.map((cid, idx) => {
                  const c = CARD_MAP[cid];
                  if (!c) return null;
                  return (
                    <button
                      key={`${cid}_${idx}`}
                      type="button"
                      className="pixel-btn choice-block-btn"
                      style={{ display: 'flex', alignItems: 'center', gap: 10 }}
                      onClick={() => {
                        setPocketPreviewOpen(false);
                        onInspectCard(cid);
                      }}
                    >
                      <SpriteImg
                        sprite={getCardAsset(cid)}
                        alt={c.name}
                        className="item-icon-frame"
                        style={{ width: 32, height: 32, flexShrink: 0 }}
                      />
                      <div>
                        <strong>{c.name}</strong>
                        <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                          <KeywordText text={c.summary} />
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
