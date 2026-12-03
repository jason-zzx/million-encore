import { type CSSProperties, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ABOUT_CONFIG } from '../data/aboutConfig';
import { ACT_MAP } from '../data/acts';
import type { SpriteId } from '../data/atlasManifest.generated';
import {
  getCardAsset,
  getEnemyAsset,
  getIdolAssets,
  getIdolStageSprite,
  getRelicAsset,
  getTrainingAsset,
} from '../data/assetManifest';
import { ENEMY_MAP } from '../data/enemies';
import { IDOLS, IDOL_MAP } from '../data/idols';
import { OWNER_RELIC_MAP, RELIC_MAP } from '../data/relics';
import { CAMP_SYNERGIES, UNIT_SYNERGIES } from '../data/synergies';
import { computeEffectiveMaxHp, computePartySynergies, getScaledEnemyPreview } from '../engine/battleEngine';
import type {
  BattleEnemyState,
  BattleIdolState,
  BattleLogEntry,
  BattleState,
  Camp,
  Difficulty,
  EnemyId,
  IdolId,
  RelicConfig,
  RosterEntry,
  RpgSkillConfig,
  RunState,
  Specialty,
  TacticalCardConfig,
  UnitSynergyConfig,
} from '../types/game';
import { getHpTextClass } from '../utils/hpColor';
import { computeRunEasterBadges, computeRunGrade, downloadRunSharePoster } from '../utils/sharePoster';
import { GameIcon } from './GameIcons';
import { KeywordText, KeywordTrigger } from './KeywordText';
import { SpriteImg } from './SpriteImg';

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

const SPEC_SHORT: Record<Specialty, string> = {
  vocal: 'Vo',
  dance: 'Da',
  visual: 'Vi',
};

const SPEC_FULL: Record<Specialty, string> = {
  vocal: 'Vocal',
  dance: 'Dance',
  visual: 'Visual',
};

export function IdolDetailModal({
  idolId,
  stars = 1,
  entry,
  relicIds,
  ownedIds,
  reserveIds,
  onInspectUnit,
  onClose,
}: {
  idolId: IdolId;
  stars?: 1 | 2 | 3;
  entry?: RosterEntry;
  relicIds?: string[];
  ownedIds?: Set<IdolId>;
  reserveIds?: Set<IdolId>;
  onInspectUnit?: (unit: UnitSynergyConfig) => void;
  onClose: () => void;
}) {
  const idol = IDOL_MAP[idolId];
  const [annaFormOn, setAnnaFormOn] = useState(false);
  useEffect(() => {
    setAnnaFormOn(false);
  }, [idolId]);
  const st = idol.starStats[stars];
  const maxHp = entry
    ? stars !== entry.stars
      ? computeEffectiveMaxHp({ ...entry, stars }, relicIds ?? [])
      : entry.maxHp
    : st.hp;
  const hp = entry ? Math.min(maxHp, entry.hp + Math.max(0, maxHp - entry.maxHp)) : st.hp;
  const atk = st.atk + (entry?.bonusAtk ?? 0);
  const relatedUnits = UNIT_SYNERGIES.filter((u) => u.members.includes(idolId));
  const stagePreviewSprite =
    idolId === 'anna'
      ? getIdolStageSprite('anna', false, annaFormOn)
      : getIdolAssets(idolId).stageIdle;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel pixel-box" onClick={(e) => e.stopPropagation()}>
        <div className="section-heading">
          <div className="heading-title">
            <span>
              {idol.name} · {idol.rpgClass} ★{stars}
            </span>
          </div>
          <div className="heading-actions">
            <button type="button" className="pixel-btn btn-sm" onClick={onClose}>
              关闭
            </button>
          </div>
        </div>
        <div className="scroll-inner">
          <div className="idol-hero-box">
            <SpriteImg
              sprite={getIdolAssets(idolId).portrait}
              alt={idol.name}
              className="item-icon-frame"
              style={{
                width: 64,
                height: 64,
                borderColor: CAMP_HEX[idol.camp],
              }}
            />
            {idolId === 'anna' ? (
              <button
                type="button"
                className="item-icon-frame"
                style={{
                  position: 'relative',
                  width: 64,
                  height: 64,
                  padding: 0,
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
                onClick={() => setAnnaFormOn((v) => !v)}
                aria-label={`切换望月杏奈 OFF/ON 形态预览（当前 ${annaFormOn ? 'ON' : 'OFF'}）`}
              >
                <SpriteImg
                  sprite={stagePreviewSprite}
                  alt={`${idol.name} ${annaFormOn ? 'ON' : 'OFF'}`}
                  style={{ width: '100%', height: '100%', display: 'block' }}
                />
                <span
                  style={{
                    position: 'absolute',
                    right: 2,
                    bottom: 2,
                    padding: '0 4px',
                    borderRadius: 3,
                    fontSize: 9,
                    fontWeight: 900,
                    lineHeight: 1.25,
                    background: annaFormOn ? '#7e6ca8' : 'rgba(15, 23, 42, 0.85)',
                    color: '#fff',
                    border: '1px solid rgba(255,255,255,0.45)',
                  }}
                >
                  {annaFormOn ? 'ON' : 'OFF'}
                </span>
              </button>
            ) : (
              <SpriteImg
                sprite={stagePreviewSprite}
                alt={idol.name}
                className="item-icon-frame"
                style={{
                  width: 64,
                  height: 64,
                }}
              />
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, flex: 1, minWidth: 160 }}>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <span className="pixel-tag" style={{ borderColor: CAMP_HEX[idol.camp] }}>
                  {idol.camp.toUpperCase()}
                </span>
                <span className={`pixel-tag spec-${idol.specialty}`}>{SPEC_FULL[idol.specialty]}</span>
                <span className="pixel-tag">{idol.roleTag}</span>
              </div>
              <div>
                生命 <span className={`num-readout ${getHpTextClass(hp, maxHp)}`}>{hp}/{maxHp}</span> · 攻击{' '}
                <span className="num-readout">{atk}</span> · 防御{' '}
                <span className="num-readout">{st.def}</span>
              </div>
            </div>
          </div>

          <div className="detail-skill-list">
            <div className="detail-skill-card">
              <strong>
                技能 1 · {idol.skill1.name} ({idol.skill1.apCost} AP)
              </strong>
              <div><KeywordText text={idol.skill1.summary} /></div>
            </div>
            <div className="detail-skill-card">
              <strong>
                技能 2 · {idol.skill2.name} ({idol.skill2.apCost} AP)
              </strong>
              <div><KeywordText text={idol.skill2.summary} /></div>
            </div>
            <div className="detail-skill-card">
              <strong>后援光环 · {idol.benchAura.name}</strong>
              <div><KeywordText text={idol.benchAura.summary} /></div>
            </div>
            <div
              className="detail-skill-card"
              style={{
                borderColor: stars >= 3 ? 'var(--border-gold)' : undefined,
                background: stars >= 3 ? 'var(--bg-highlight)' : undefined,
              }}
            >
              <div className="synergy-item-head" style={{ marginBottom: 2 }}>
                <strong style={{ minWidth: 0 }}>★3 觉醒 · {idol.star3Awakening.name}</strong>
                <span className={`pixel-tag ${stars >= 3 ? 'tag-active' : ''}`}>
                  {stars >= 3 ? '已觉醒' : '★3 解锁'}
                </span>
              </div>
              <div><KeywordText text={idol.star3Awakening.summary} /></div>
            </div>
            <div className="detail-skill-card">
              <strong>MM 个人爆发 · {idol.mmBurstSkill.name}</strong>
              <div><KeywordText text={idol.mmBurstSkill.summary} /></div>
            </div>
          </div>

          {/* Vertical 3-row Unit Synergies: prevents portrait strip from crushing text on 375px */}
          <div className="detail-skill-card">
            <strong>可组成羁绊组合 ({relatedUnits.length})</strong>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
              {relatedUnits.map((unit) => {
                const deployedCount = ownedIds
                  ? unit.members.filter((m) => ownedIds.has(m)).length
                  : 0;
                const recruitedCount =
                  ownedIds || reserveIds
                    ? unit.members.filter((m) => ownedIds?.has(m) || reserveIds?.has(m)).length
                    : 0;
                const fullActive = deployedCount === unit.members.length;
                const partialActive =
                  !fullActive && unit.partialCount !== undefined && deployedCount >= unit.partialCount;
                const statusTag = fullActive
                  ? '已激活'
                  : partialActive
                    ? `初级 ${deployedCount}/${unit.members.length}`
                    : recruitedCount > deployedCount
                      ? `已招 ${recruitedCount}/${unit.members.length} (上阵${deployedCount})`
                      : `${recruitedCount}/${unit.members.length}`;
                return (
                  <div
                    key={unit.id}
                    className={`synergy-item-card ${fullActive || partialActive ? 'active' : ''}`}
                    style={{ borderColor: unit.accentColor }}
                  >
                    <div className="synergy-item-head">
                      <div className="synergy-item-title-group">
                        <strong>{unit.name}</strong>
                        {(ownedIds || reserveIds) && (
                          <span
                            className={`pixel-tag ${
                              fullActive ? 'tag-active' : partialActive ? 'tag-partial' : ''
                            }`}
                          >
                            {statusTag}
                          </span>
                        )}
                      </div>
                      {onInspectUnit && (
                        <button
                          type="button"
                          className="pixel-btn btn-sm"
                          onClick={() => onInspectUnit(unit)}
                        >
                          详情
                        </button>
                      )}
                    </div>

                    <div className="synergy-item-desc">
                      <KeywordText text={unit.effectSummary} />
                    </div>

                    <div className="synergy-member-strip">
                      {unit.members.map((m) => {
                        const inSquad = ownedIds ? ownedIds.has(m) : m === idolId;
                        const inReserve = !inSquad && Boolean(reserveIds?.has(m));
                        const isOwned = inSquad || inReserve;
                        return (
                          <div
                            key={m}
                            className={`synergy-member-chip ${!isOwned ? 'missing' : ''}`}
                            style={{
                              borderColor: isOwned ? unit.accentColor : undefined,
                              borderStyle: inReserve ? 'dashed' : 'solid',
                            }}
                            title={
                              inSquad
                                ? `${IDOL_MAP[m].name}（上阵/后援）`
                                : inReserve
                                  ? `${IDOL_MAP[m].name}（休息席）`
                                  : `${IDOL_MAP[m].name}（未招募）`
                            }
                          >
                            <SpriteImg
                              sprite={getIdolAssets(m).portrait}
                              alt={IDOL_MAP[m].name}
                            />
                            <span>{IDOL_MAP[m].name}</span>
                            {inReserve && <span className="synergy-reserve-badge">休</span>}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function CompactDetailModal({
  title,
  sprite,
  alt,
  iconStyle,
  tags,
  summary,
  extra,
  onClose,
}: {
  title: string;
  sprite: SpriteId;
  alt: string;
  iconStyle?: CSSProperties;
  tags: ReactNode;
  summary: string;
  extra?: ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel pixel-box" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
        <div className="section-heading">
          <div className="heading-title">
            <span>{title}</span>
          </div>
          <div className="heading-actions">
            <button type="button" className="pixel-btn btn-sm" onClick={onClose}>
              关闭
            </button>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <SpriteImg
            sprite={sprite}
            alt={alt}
            className="item-icon-frame"
            style={{ width: 56, height: 56, padding: 4, flexShrink: 0, ...iconStyle }}
          />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
            {tags}
            <p style={{ margin: 0, lineHeight: 1.55 }}><KeywordText text={summary} /></p>
          </div>
        </div>
        {extra}
      </div>
    </div>
  );
}

export function RelicDetailModal({
  relic,
  rosterIdolIds,
  deployedIdolIds,
  onClose,
}: {
  relic: RelicConfig;
  rosterIdolIds?: Set<IdolId>;
  deployedIdolIds?: Set<IdolId>;
  onClose: () => void;
}) {
  const rarityLabel = relic.hidden
    ? '隐藏遗物'
    : relic.rarity === 'starter'
      ? '初始遗物'
      : relic.rarity === 'rare'
        ? '稀有遗物'
        : relic.rarity === 'cursed'
          ? '双刃遗物'
          : '普通遗物';

  const ownerInfo = OWNER_RELIC_MAP[relic.id];
  const showOwnerEffect = Boolean(ownerInfo && rosterIdolIds?.has(ownerInfo.idolId));
  const isOwnerDeployed = Boolean(ownerInfo && deployedIdolIds?.has(ownerInfo.idolId));

  return (
    <CompactDetailModal
      title={`剧场遗物 · ${relic.name}`}
      sprite={getRelicAsset(relic.id)}
      alt={relic.name}
      iconStyle={{ borderColor: relic.rarity === 'cursed' ? '#e11d48' : relic.hidden ? '#eab308' : undefined }}
      tags={
        <span
          className={`pixel-tag ${relic.rarity === 'cursed' ? 'tag-cursed' : relic.rarity === 'rare' || relic.hidden ? 'tag-gold' : ''}`}
          style={{ alignSelf: 'flex-start' }}
        >
          {rarityLabel}
        </span>
      }
      summary={relic.summary}
      extra={
        showOwnerEffect && ownerInfo ? (
          <div className="surface-callout-warm" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: 12.5, color: 'var(--accent-gold-ink)' }}>
                ✦ 物归原主 · {IDOL_MAP[ownerInfo.idolId].name}
              </strong>
              <span className={`pixel-tag ${isOwnerDeployed ? 'tag-active' : ''}`} style={{ fontSize: 10 }}>
                {isOwnerDeployed ? '已生效' : '需上阵/后援生效'}
              </span>
            </div>
            <div style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
              <KeywordText text={ownerInfo.label} />
            </div>
          </div>
        ) : undefined
      }
      onClose={onClose}
    />
  );
}

export function CardDetailModal({
  card,
  onClose,
}: {
  card: TacticalCardConfig;
  onClose: () => void;
}) {
  return (
    <CompactDetailModal
      title={`战术锦囊 · ${card.name}`}
      sprite={getCardAsset(card.id)}
      alt={card.name}
      tags={
        <span className="pixel-tag" style={{ alignSelf: 'flex-start' }}>
          单场消耗品 · 参考价 {card.shopPrice}G
        </span>
      }
      summary={card.summary}
      onClose={onClose}
    />
  );
}

const SKILL_TARGET_LABEL: Record<RpgSkillConfig['targetType'], string> = {
  single_enemy: '单体敌方',
  all_enemies: '敌方全体',
  ally_or_self: '我方单体',
  all_allies: '我方全体',
  self: '自身',
};

export function SkillDetailModal({
  idolId,
  skill,
  onClose,
}: {
  idolId: IdolId;
  skill: RpgSkillConfig;
  onClose: () => void;
}) {
  const idol = IDOL_MAP[idolId];
  return (
    <CompactDetailModal
      title={`技能详情 · ${skill.name}`}
      sprite={getIdolAssets(idolId).portrait}
      alt={idol.name}
      iconStyle={{ width: 54, height: 54, padding: 0, borderColor: CAMP_HEX[idol.camp] }}
      tags={
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
          <span className="pixel-tag">{idol.name}</span>
          <span className={`pixel-tag spec-${idol.specialty}`}>
            {skill.apCost} AP · {SPEC_SHORT[idol.specialty]}
          </span>
          <span className="pixel-tag">{SKILL_TARGET_LABEL[skill.targetType]}</span>
          {skill.powerMult && (
            <span className="pixel-tag">倍率 {Math.round(skill.powerMult * 100)}%</span>
          )}
        </div>
      }
      summary={skill.summary}
      onClose={onClose}
    />
  );
}

export function EnemyDetailModal({
  enemyId,
  liveEnemy,
  difficulty = 'normal',
  act,
  onClose,
}: {
  enemyId: EnemyId;
  liveEnemy?: BattleEnemyState;
  difficulty?: Difficulty;
  act?: 1 | 2 | 3 | 4;
  onClose: () => void;
}) {
  const enemy = ENEMY_MAP[enemyId];
  const scaled = getScaledEnemyPreview(enemyId, difficulty, act);
  const displayName = liveEnemy?.name ?? enemy.name;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel pixel-box" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
        <div className="section-heading">
          <div className="heading-title">
            <span>敌方情报 · {displayName}</span>
          </div>
          <div className="heading-actions">
            <button type="button" className="pixel-btn btn-sm" onClick={onClose}>
              关闭
            </button>
          </div>
        </div>
        <div className="scroll-inner">
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <SpriteImg
              sprite={getEnemyAsset(enemyId)}
              alt={displayName}
              style={{
                width: 72,
                height: 72,
                borderRadius: 8,
                border: liveEnemy?.isRainbowRare
                  ? '2px solid #fbbf24'
                  : '1.5px solid var(--border-dark)',
                background: '#171336',
                flexShrink: 0,
              }}
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12 }}>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                <span className="pixel-tag">
                  Act {act ?? enemy.act} ·{' '}
                  {(liveEnemy?.tier ?? enemy.tier) === 'boss'
                    ? '守关头目'
                    : (liveEnemy?.tier ?? enemy.tier) === 'elite'
                      ? '强敌精英'
                      : '普通魔物'}
                </span>
                {liveEnemy?.isRainbowRare && (
                  <span className="pixel-tag tag-gold">🌈 稀有异变</span>
                )}
                {difficulty === 'million_mix' && (
                  <span className="pixel-tag tag-gold">MM 难度</span>
                )}
              </div>
              <div>
                生命 <span className="num-readout">{liveEnemy?.maxHp ?? scaled.maxHp}</span> · 攻击{' '}
                <span className="num-readout">{liveEnemy?.atk ?? scaled.atk}</span> ·{' '}
                {liveEnemy ? '当前护盾' : '起始护盾'}{' '}
                <span className="num-readout">{liveEnemy?.armor ?? scaled.armorStart}</span>
              </div>
            </div>
          </div>
          <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.55, color: 'var(--ink-secondary)' }}>
            {liveEnemy?.flavorBio ?? enemy.flavorBio}
          </p>
          <div className="detail-skill-card">
            <strong>行动循环</strong>
            {(liveEnemy?.customIntents ?? scaled.intents).map((it, idx) => (
              <div key={idx} style={{ fontSize: 12, marginTop: 3 }}>
                {idx + 1}. {it.label}
                {it.type === 'backline_attack'
                  ? '【狙击后排】'
                  : it.type === 'aoe_attack'
                    ? '【全体攻击】'
                    : it.type === 'noise_jam'
                      ? '【注入杂音】'
                      : it.type === 'charge'
                        ? '【蓄力套盾 · 下回合释放必杀】'
                        : it.type === 'charged_ult'
                          ? '【蓄力必杀】'
                          : it.type === 'debuff'
                            ? '【攻击·施加虚弱】'
                            : it.type === 'escape'
                              ? '【回合末携宝逃离 · 逃跑无惩罚】'
                              : ''}
                {it.power
                  ? `（威力 ${it.power}${(it.hits ?? 1) > 1 ? ` ×${it.hits}` : ''}${it.shieldPierceRatio ? ` · 穿盾 ${Math.round(it.shieldPierceRatio * 100)}%` : ''}）`
                  : ''}
                {it.armor ? `（护盾 +${it.armor}）` : ''}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function UnitSynergyModal({
  unit,
  ownedIds,
  reserveIds,
  canCastUltimate,
  onCastUltimate,
  onClose,
}: {
  unit: UnitSynergyConfig;
  ownedIds: Set<IdolId>;
  reserveIds?: Set<IdolId>;
  canCastUltimate: boolean;
  onCastUltimate?: () => void;
  onClose: () => void;
}) {
  const accentColor = unit.accentColor;
  const members = unit.members.map((m) => {
    const has = ownedIds.has(m);
    const inReserve = !has && Boolean(reserveIds?.has(m));
    return {
      id: m,
      active: has,
      dim: !has && !inReserve,
      dashed: inReserve,
      badge: has ? '上阵' : inReserve ? '休息席' : '未招募',
    };
  });
  const matchedCount = members.filter((m) => m.active).length;
  const recruitedCount = members.filter((m) => !m.dim).length;
  const allMatched = matchedCount === unit.members.length;
  const partialMatched =
    !allMatched && unit.partialCount !== undefined && matchedCount >= unit.partialCount;
  const canActivate = allMatched || partialMatched;
  const castLabel = !canActivate
    ? '未在出战/后援凑齐成员'
    : !canCastUltimate
      ? 'Encore 尚未达到 100%'
      : partialMatched
        ? '发动初级组合必杀'
        : '发动组合必杀';

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel pixel-box" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
        <div className="section-heading">
          <div className="heading-title">
            <GameIcon name="sparkles" size={16} style={{ color: accentColor }} />
            <span>{unit.name}</span>
            {partialMatched && (
              <span className="pixel-tag tag-partial">
                初级 {matchedCount}/{unit.members.length}
              </span>
            )}
          </div>
          <div className="heading-actions">
            <button type="button" className="pixel-btn btn-sm" onClick={onClose}>
              关闭
            </button>
          </div>
        </div>
        <div className="scroll-inner" style={{ gap: 9 }}>
          {(ownedIds.size > 0 || (reserveIds?.size ?? 0) > 0) && (
            <div className="surface-callout" style={{ padding: '6px 10px', fontSize: 11.5 }}>
              已招募 {recruitedCount}/{unit.members.length} · 上阵(出战+后援) {matchedCount}/
              {unit.members.length}（仅上阵成员生效）
            </div>
          )}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'flex-start' }}>
            {members.map((m) => {
              const cfg = IDOL_MAP[m.id];
              return (
                <div
                  key={m.id}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 3,
                    opacity: m.dim ? 0.36 : 1,
                  }}
                >
                  <SpriteImg
                    sprite={getIdolAssets(m.id).portrait}
                    alt={cfg.name}
                    className="item-icon-frame"
                    style={{
                      width: 48,
                      height: 48,
                      borderColor: accentColor,
                      borderStyle: m.dashed ? 'dashed' : 'solid',
                    }}
                  />
                  <span style={{ fontSize: 11, fontWeight: 700 }}>{cfg.name}</span>
                  <span
                    className={`pixel-tag ${m.active ? 'tag-active' : ''}`}
                    style={{ fontSize: 9.5, padding: '1px 5px' }}
                  >
                    {m.badge}
                  </span>
                </div>
              );
            })}
          </div>
          {unit.partialCount && unit.partialEffectSummary && (
            <div
              className="detail-skill-card"
              style={{
                borderColor: partialMatched ? unit.accentColor : undefined,
                background: partialMatched ? 'var(--bg-highlight)' : undefined,
              }}
            >
              <strong>{unit.partialCount} 人初级常驻</strong>
              <div><KeywordText text={unit.partialEffectSummary} /></div>
            </div>
          )}
          <div
            className="detail-skill-card"
            style={{
              borderColor: allMatched ? unit.accentColor : undefined,
              background: allMatched ? 'var(--bg-highlight)' : undefined,
            }}
          >
            <strong>{unit.partialCount ? `${unit.members.length} 人完全体常驻` : '常驻效果'}</strong>
            <div><KeywordText text={unit.effectSummary} /></div>
          </div>
          <div className="detail-skill-card">
            <strong>Encore 100% 组合必杀</strong>
            {unit.partialCount && unit.partialUltimateSummary ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 4 }}>
                <div style={{ fontWeight: partialMatched ? 700 : 400, color: partialMatched ? 'var(--accent-gold-ink)' : 'var(--ink-main)' }}>
                  ◐ {unit.partialCount}人初级：<KeywordText text={unit.partialUltimateSummary} />
                </div>
                <div style={{ fontWeight: allMatched ? 700 : 400, color: allMatched ? 'var(--accent-gold-ink)' : 'var(--ink-main)' }}>
                  ★ {unit.members.length}人完全体：<KeywordText text={unit.ultimateSummary} />
                </div>
              </div>
            ) : (
              <div><KeywordText text={unit.ultimateSummary} /></div>
            )}
          </div>
        </div>
        {onCastUltimate && (
          <button
            type="button"
            className="pixel-btn pixel-btn-primary"
            disabled={!canActivate || !canCastUltimate}
            onClick={() => {
              onCastUltimate();
              onClose();
            }}
          >
            {castLabel}
          </button>
        )}
      </div>
    </div>
  );
}

export function ResonanceGuideModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel pixel-box" style={{ maxWidth: 500 }} onClick={(e) => e.stopPropagation()}>
        <div className="section-heading">
          <div className="heading-title">
            <GameIcon name="music" size={16} style={{ color: 'var(--accent-gold)' }} />
            <span>三色旋律共鸣轨</span>
          </div>
          <div className="heading-actions">
            <button type="button" className="pixel-btn btn-sm" onClick={onClose}>
              关闭
            </button>
          </div>
        </div>
        <div className="scroll-inner" style={{ gap: 8 }}>
          <p style={{ margin: 0, fontSize: 12, color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
            释放技能时将自身属性音符（Vo / Da / Vi）填入共鸣轨，集满 3 格立即自动触发：
          </p>
          <div className="detail-skill-list">
            <div className="detail-skill-card" style={{ borderColor: '#ff5c93' }}>
              <strong style={{ color: '#ff5c93' }}>Vo × 3 · 穿透和声</strong>
              <div><KeywordText text="敌方全体无视护盾直伤，施加 2 回合破甲与 1 回合虚弱。" /></div>
            </div>
            <div className="detail-skill-card" style={{ borderColor: '#4cb5ff' }}>
              <strong style={{ color: '#4cb5ff' }}>Da × 3 · 疾风连舞</strong>
              <div><KeywordText text="每回合首次触发 +2 AP（同回合后续 +1 AP），前卫获得 1 层灵巧（溢出转为反击增伤）。" /></div>
            </div>
            <div className="detail-skill-card" style={{ borderColor: '#ffd84d' }}>
              <strong style={{ color: 'var(--accent-gold-ink)' }}>Vi × 3 · 星光耀斑</strong>
              <div>全队获得高额护盾，并充能 +35% Encore。</div>
            </div>
            <div className="detail-skill-card" style={{ borderColor: 'var(--border-gold)', background: 'var(--bg-highlight)' }}>
              <strong style={{ color: 'var(--accent-gold-ink)' }}>Vo + Da + Vi · 三维协奏</strong>
              <div><KeywordText text="敌方全体高伤、全队 +20 护盾、虚弱刷新至至少 2 回合，并打断蓄力（打断额外 +2 回合破甲）。" /></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CampSynergyModal({
  campCounts,
  focusCamp,
  countLabel = '上阵',
  onClose,
}: {
  campCounts?: Record<Camp, number>;
  focusCamp?: Camp;
  countLabel?: string;
  onClose: () => void;
}) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel pixel-box" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
        <div className="section-heading">
          <div className="heading-title">
            <GameIcon name="sparkles" size={16} style={{ color: 'var(--accent-gold)' }} />
            <span>阵营共鸣加成</span>
          </div>
          <div className="heading-actions">
            <button type="button" className="pixel-btn btn-sm" onClick={onClose}>
              关闭
            </button>
          </div>
        </div>
        <p style={{ margin: 0, fontSize: 12, color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
          出战与后援中同阵营达到 2 / 4 人时自动激活：
        </p>
        <div className="scroll-inner" style={{ gap: 8 }}>
          {CAMP_SYNERGIES.map((cs) => {
            const count = campCounts?.[cs.camp];
            const isFocused = focusCamp === cs.camp;
            return (
              <div
                key={cs.camp}
                className="detail-skill-card"
                style={{
                  borderColor: cs.color,
                  background: isFocused ? 'var(--bg-highlight)' : undefined,
                }}
              >
                <div className="synergy-item-head" style={{ marginBottom: 6 }}>
                  <strong style={{ color: cs.color }}>{cs.label} 阵营</strong>
                  {count !== undefined && (
                    <span className="pixel-tag" style={{ borderColor: cs.color }}>
                      {countLabel} {count} 人
                    </span>
                  )}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {cs.thresholds.map((th) => {
                    const active = count !== undefined && count >= th.count;
                    return (
                      <div
                        key={th.count}
                        className={`camp-threshold-row ${active ? 'active' : ''}`}
                      >
                        <span>
                          <strong>{th.count}人：</strong>
                          <KeywordText text={th.summary} />
                        </span>
                        {active && (
                          <span className="pixel-tag tag-active" style={{ fontSize: 10 }}>
                            已激活
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function BattleLogList({ logs }: { logs: BattleLogEntry[] }) {
  const ordered = [...logs].reverse();
  return (
    <div className="combat-log-list">
      {ordered.map((entry) => (
        <div key={entry.id} className={`combat-log-row log-${entry.side}`}>
          <span className="combat-log-turn">T{entry.turn}</span>
          <span style={{ color: entry.color ?? 'var(--ink-main)' }}>{entry.text}</span>
        </div>
      ))}
    </div>
  );
}

export function BattleInfoModal({
  battle,
  idol,
  onInspectIdol,
  onInspectRelic,
  onInspectEnemy,
  onInspectCamp,
  onOpenGuide,
  onClose,
}: {
  battle: BattleState;
  idol: BattleIdolState | null;
  onInspectIdol: (id: IdolId, stars: 1 | 2 | 3) => void;
  onInspectRelic: (rid: string) => void;
  onInspectEnemy: (eid: EnemyId, liveEnemy?: BattleEnemyState) => void;
  onInspectCamp?: (camp: Camp) => void;
  onOpenGuide?: () => void;
  onClose: () => void;
}) {
  const idolCfg = idol ? IDOL_MAP[idol.id] : null;
  const targeted =
    battle.enemies.find((e) => e.uid === battle.selectedEnemyUid && e.hp > 0) ??
    battle.enemies.find((e) => e.hp > 0);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel pixel-box" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
        <div className="section-heading">
          <div className="heading-title">
            <GameIcon name="info" size={16} />
            <span>战场状态与遗物</span>
          </div>
          <div className="heading-actions">
            {onOpenGuide && (
              <button
                type="button"
                className="pixel-btn btn-sm"
                onClick={() => {
                  onClose();
                  onOpenGuide();
                }}
              >
                <GameIcon name="book" size={12} />
                <span>玩法指南</span>
              </button>
            )}
            <button type="button" className="pixel-btn btn-sm" onClick={onClose}>
              关闭
            </button>
          </div>
        </div>
        <div className="scroll-inner" style={{ gap: 10 }}>
          {idol && idolCfg && (
            <div className="detail-skill-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button
                  type="button"
                  className="icon-inspect-btn"
                  onClick={() => {
                    onClose();
                    onInspectIdol(idol.id, idol.stars);
                  }}
                  aria-label={`查看 ${idolCfg.name} 详情`}
                >
                  <SpriteImg
                    sprite={getIdolAssets(idol.id).portrait}
                    alt={idolCfg.name}
                    className="item-icon-frame"
                    style={{ width: 42, height: 42, borderColor: CAMP_HEX[idolCfg.camp], borderWidth: 2 }}
                  />
                </button>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap', minWidth: 0, flex: 1 }}>
                  <strong style={{ minWidth: 0 }}>
                    {idolCfg.name} · {idolCfg.rpgClass} ★{idol.stars}
                  </strong>
                  <span
                    className="pixel-tag"
                    style={{ fontSize: 10, padding: '1px 5px', borderColor: CAMP_HEX[idolCfg.camp], color: CAMP_HEX[idolCfg.camp] }}
                  >
                    {CAMP_SYNERGIES.find((c) => c.camp === idolCfg.camp)?.label}
                  </span>
                  <span className={`pixel-tag spec-${idolCfg.specialty}`} style={{ fontSize: 10, padding: '1px 5px' }}>
                    {SPEC_SHORT[idolCfg.specialty]}
                  </span>
                </div>
              </div>
              <div style={{ marginTop: 6 }}>
                生命 <span className={`num-readout ${getHpTextClass(idol.hp, idol.maxHp)}`}>{idol.hp}/{idol.maxHp}</span> · 攻击{' '}
                <span className="num-readout">{idol.atk}</span>
                {idol.atkBuffPct + idol.tempAtkBuffPct > 0
                  ? ` (+${idol.atkBuffPct + idol.tempAtkBuffPct}%)`
                  : ''}{' '}
                · 护盾 <span className="num-readout">{idol.shield}</span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 6 }}>
                {idol.atkBuffPct + idol.tempAtkBuffPct > 0 && (
                  <span className="pixel-tag tag-gold">
                    攻击 +{idol.atkBuffPct + idol.tempAtkBuffPct}%
                  </span>
                )}
                {idol.weakTurns > 0 && (
                  <span className="pixel-tag" style={{ borderColor: '#c084fc', color: '#c084fc' }}>
                    <KeywordTrigger keyword="虚弱" className="kw-trigger">虚弱 {idol.weakTurns}回合</KeywordTrigger>
                  </span>
                )}
                {idol.shield > 0 && (
                  <span className="pixel-tag spec-dance">
                    <KeywordTrigger keyword="护盾" className="kw-trigger">护盾 {idol.shield}</KeywordTrigger>
                  </span>
                )}
                {idol.evadeCharges > 0 && (
                  <span className="pixel-tag spec-dance">
                    <KeywordTrigger keyword="灵巧" className="kw-trigger">
                      {idol.evadeBonusStacks > 0
                        ? `灵巧 (+${idol.evadeBonusStacks * 35}%反)`
                        : '灵巧'}
                    </KeywordTrigger>
                  </span>
                )}
                {(idol.nextCritGuaranteed || battle.partyNextCrit) && (
                  <span className="pixel-tag spec-vocal">
                    <KeywordTrigger keyword="下击必暴" className="kw-trigger">下击必暴</KeywordTrigger>
                  </span>
                )}
                {idol.id === 'shizuka' && (
                  <span className="pixel-tag">
                    <KeywordTrigger keyword="剑气" className="kw-trigger">✦ 剑气 {idol.swordStacks}/6</KeywordTrigger>
                  </span>
                )}
                {idol.id === 'tsumugi' && (
                  <span className="pixel-tag">
                    <KeywordTrigger keyword="印记" className="kw-trigger">✿ 印记 {idol.marks}/6</KeywordTrigger>
                  </span>
                )}
                {idol.id === 'anna' && (
                  <span className="pixel-tag">
                    {idol.vividOn ? '⚡ ON 爆发态' : 'OFF 蓄电态'}
                  </span>
                )}
              </div>
              <div style={{ marginTop: 6, color: 'var(--ink-secondary)' }}>
                后援光环 · {idolCfg.benchAura.name}：<KeywordText text={idolCfg.benchAura.summary} />
              </div>
            </div>
          )}

          {targeted && (
            <div className="detail-skill-card" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                type="button"
                className="icon-inspect-btn"
                onClick={() => {
                  onClose();
                  onInspectEnemy(targeted.configId, targeted);
                }}
                aria-label={`查看 ${targeted.name} 图鉴`}
              >
                <SpriteImg
                  sprite={getEnemyAsset(targeted.configId)}
                  alt={targeted.name}
                  className="item-icon-frame"
                  style={{ width: 42, height: 42, background: '#171336' }}
                />
              </button>
              <div style={{ minWidth: 0, flex: 1 }}>
                <strong>锁定：{targeted.name}</strong>
                <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                  HP {targeted.hp}/{targeted.maxHp} · 护盾 {targeted.armor}
                </div>
                {(targeted.vulnerableTurns > 0 || targeted.weakTurns > 0) && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
                    {targeted.vulnerableTurns > 0 && (
                      <span className="pixel-tag tag-gold">
                        <KeywordTrigger keyword="破甲" className="kw-trigger">破甲 {targeted.vulnerableTurns}回合</KeywordTrigger>
                      </span>
                    )}
                    {targeted.weakTurns > 0 && (
                      <span className="pixel-tag tag-cursed">
                        <KeywordTrigger keyword="虚弱" className="kw-trigger">虚弱 {targeted.weakTurns}回合</KeywordTrigger>
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {CAMP_SYNERGIES.map((cs) => {
              const cnt = battle.campCounts[cs.camp];
              const badgePrefix = cnt >= 4 ? '★ ' : cnt >= 2 ? '◐ ' : '';
              return (
                <button
                  key={cs.camp}
                  type="button"
                  className="pixel-tag"
                  style={{
                    borderColor: cs.color,
                    color: cs.color,
                    background: cnt >= 2 ? 'var(--bg-highlight)' : undefined,
                  }}
                  onClick={() => {
                    if (onInspectCamp) {
                      onClose();
                      onInspectCamp(cs.camp);
                    }
                  }}
                >
                  {badgePrefix}{cs.label} {cnt} ⓘ
                </button>
              );
            })}
            <span className="pixel-tag tag-gold">{battle.fundsSnapshot}G</span>
          </div>

          <div>
            <strong style={{ fontSize: 12 }}>生效遗物 ({battle.relicIds.length})</strong>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
              {battle.relicIds.map((rid) => {
                const rel = RELIC_MAP[rid];
                if (!rel) return null;
                return (
                  <button
                    key={rid}
                    type="button"
                    className={`relic-icon-btn rarity-${rel.rarity}`}
                    onClick={() => {
                      onClose();
                      onInspectRelic(rid);
                    }}
                    aria-label={rel.name}
                  >
                    <SpriteImg sprite={getRelicAsset(rid)} alt={rel.name} />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function PersonalBurstModal({
  idol,
  encoreGauge,
  canCast,
  usedThisTurn = false,
  onCast,
  onClose,
}: {
  idol: BattleIdolState;
  encoreGauge: number;
  canCast: boolean;
  usedThisTurn?: boolean;
  onCast: () => void;
  onClose: () => void;
}) {
  const cfg = IDOL_MAP[idol.id];
  const ready = canCast && encoreGauge >= 50 && !idol.ko && !usedThisTurn;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel pixel-box" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
        <div className="section-heading">
          <div className="heading-title">
            <GameIcon name="bolt" size={16} style={{ color: 'var(--accent-gold)' }} />
            <span>个人爆发 · {cfg.mmBurstSkill.name}</span>
          </div>
          <div className="heading-actions">
            <button type="button" className="pixel-btn btn-sm" onClick={onClose}>
              关闭
            </button>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <SpriteImg
            sprite={getIdolAssets(idol.id).portrait}
            alt={cfg.name}
            className="item-icon-frame"
            style={{ width: 54, height: 54, borderColor: CAMP_HEX[cfg.camp], flexShrink: 0 }}
          />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12 }}>
            <span className="pixel-tag tag-gold" style={{ alignSelf: 'flex-start' }}>
              消耗 50% Encore（当前 {encoreGauge}% · 每名偶像每回合限 1 次）
            </span>
            <p style={{ margin: 0, lineHeight: 1.5 }}><KeywordText text={cfg.mmBurstSkill.summary} /></p>
          </div>
        </div>
        <button
          type="button"
          className="pixel-btn pixel-btn-primary"
          disabled={!ready}
          onClick={() => {
            onCast();
            onClose();
          }}
        >
          {ready ? '立即发动' : idol.ko ? '角色已倒下' : usedThisTurn ? '本回合已发动' : 'Encore 不足 50%'}
        </button>
      </div>
    </div>
  );
}

export function BattleLogModal({
  logs,
  onClose,
}: {
  logs: BattleLogEntry[];
  onClose: () => void;
}) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel pixel-box" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
        <div className="section-heading">
          <div className="heading-title">
            <GameIcon name="scroll" size={16} />
            <span>战斗日志 ({logs.length})</span>
          </div>
          <div className="heading-actions">
            <button type="button" className="pixel-btn btn-sm" onClick={onClose}>
              关闭
            </button>
          </div>
        </div>
        <div className="scroll-inner">
          <BattleLogList logs={logs} />
        </div>
      </div>
    </div>
  );
}

export function FormationModal({
  run,
  onUpdateRun,
  onInspectIdol,
  onInspectCamp,
  onInspectUnit,
  onClose,
  onEnterBattle,
}: {
  run: RunState;
  onUpdateRun: (next: RunState) => void;
  onInspectIdol: (id: IdolId) => void;
  onInspectCamp?: (camp: Camp) => void;
  onInspectUnit?: (unit: UnitSynergyConfig) => void;
  onClose: () => void;
  onEnterBattle?: () => void;
}) {
  const actCfg = ACT_MAP[run.act];
  const { campCounts, activeUnitIds, partialUnitIds } = computePartySynergies(
    run.activeOrder,
    run.benchOrder,
  );
  const deployedSet = new Set<IdolId>([...run.activeOrder, ...run.benchOrder]);
  const activeSpecCounts = { vocal: 0, dance: 0, visual: 0 };
  for (const id of run.activeOrder) {
    activeSpecCounts[IDOL_MAP[id].specialty] += 1;
  }
  const allRosterIds = Object.keys(run.roster) as IdolId[];
  const reserveIds = allRosterIds.filter(
    (id) => !run.activeOrder.includes(id) && !run.benchOrder.includes(id),
  );

  const moveActive = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= run.activeOrder.length) return;
    const next = [...run.activeOrder];
    const tmp = next[idx];
    next[idx] = next[target];
    next[target] = tmp;
    onUpdateRun({ ...run, activeOrder: next });
  };

  const toReserve = (id: IdolId) => {
    if (run.activeOrder.includes(id) && run.activeOrder.length <= 1) return;
    onUpdateRun({
      ...run,
      activeOrder: run.activeOrder.filter((x) => x !== id),
      benchOrder: run.benchOrder.filter((x) => x !== id),
    });
  };

  const assignToActive = (id: IdolId) => {
    if (run.activeOrder.includes(id)) return;
    const cleanBench = run.benchOrder.filter((x) => x !== id);
    if (run.activeOrder.length < actCfg.activeCap) {
      onUpdateRun({ ...run, activeOrder: [...run.activeOrder, id], benchOrder: cleanBench });
      return;
    }
    const replaced = run.activeOrder[run.activeOrder.length - 1];
    const nextActive = [...run.activeOrder.slice(0, -1), id];
    const nextBench =
      cleanBench.length < actCfg.benchCap ? [...cleanBench, replaced] : cleanBench;
    onUpdateRun({ ...run, activeOrder: nextActive, benchOrder: nextBench });
  };

  const assignToBench = (id: IdolId) => {
    if (run.benchOrder.includes(id)) return;
    if (run.activeOrder.includes(id) && run.activeOrder.length <= 1) return;
    const nextActive = run.activeOrder.filter((x) => x !== id);
    let nextBench = [...run.benchOrder];
    if (nextBench.length >= actCfg.benchCap) {
      nextBench = nextBench.slice(1);
    }
    nextBench.push(id);
    onUpdateRun({ ...run, activeOrder: nextActive, benchOrder: nextBench });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel pixel-box" onClick={(e) => e.stopPropagation()}>
        <div className="section-heading">
          <div className="heading-title">
            <GameIcon name="swap" size={16} />
            <span>队伍编排</span>
          </div>
          <div className="heading-actions">
            <button
              type="button"
              className={onEnterBattle ? 'pixel-btn btn-sm' : 'pixel-btn pixel-btn-primary btn-sm'}
              onClick={onClose}
            >
              {onEnterBattle ? '取消' : '完成'}
            </button>
          </div>
        </div>
        <div className="scroll-inner" style={{ gap: 10 }}>
          <div className="detail-skill-card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--ink-muted)' }}>
                当前羁绊 (出战+后援)：
              </span>
              {CAMP_SYNERGIES.map((cs) => {
                const cnt = campCounts[cs.camp];
                const badgePrefix = cnt >= 4 ? '★ ' : cnt >= 2 ? '◐ ' : '';
                return (
                  <button
                    key={cs.camp}
                    type="button"
                    className="pixel-tag"
                    style={{
                      borderColor: CAMP_BORDER_LIGHT[cs.camp],
                      color: cs.camp === 'angel' ? '#a16207' : cs.color,
                      background: cnt >= 2 ? 'var(--bg-highlight)' : undefined,
                    }}
                    onClick={() => onInspectCamp?.(cs.camp)}
                  >
                    {badgePrefix}{cs.label} {cnt} ⓘ
                  </button>
                );
              })}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--ink-muted)' }}>
                组合羁绊：
              </span>
              {activeUnitIds.length === 0 && partialUnitIds.length === 0 ? (
                <span style={{ fontSize: 11, color: 'var(--ink-muted)' }}>暂未凑齐组合羁绊</span>
              ) : (
                <>
                  {activeUnitIds.map((uid) => {
                    const unit = UNIT_SYNERGIES.find((u) => u.id === uid);
                    if (!unit) return null;
                    return (
                      <button
                        key={uid}
                        type="button"
                        className="pixel-tag tag-active"
                        onClick={() => onInspectUnit?.(unit)}
                      >
                        ★ {unit.name} ⓘ
                      </button>
                    );
                  })}
                  {partialUnitIds.map((uid) => {
                    const unit = UNIT_SYNERGIES.find((u) => u.id === uid);
                    if (!unit) return null;
                    const matched = unit.members.filter((m) => deployedSet.has(m)).length;
                    return (
                      <button
                        key={uid}
                        type="button"
                        className="pixel-tag tag-partial"
                        onClick={() => onInspectUnit?.(unit)}
                      >
                        ◐ {unit.name} ({matched}/{unit.members.length}) ⓘ
                      </button>
                    );
                  })}
                </>
              )}
            </div>
          </div>
          {/* Zone 1: Active Squad */}
          <div className="formation-zone">
            <div className="formation-zone-title">
              <span>出战编队（{run.activeOrder.length}/{actCfg.activeCap}）</span>
              <span style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                Vo {activeSpecCounts.vocal} · Da {activeSpecCounts.dance} · Vi {activeSpecCounts.visual} · 1号位承伤
              </span>
            </div>
            {run.activeOrder.map((id, idx) => {
              const entry = run.roster[id];
              const cfg = IDOL_MAP[id];
              const campColor = CAMP_BORDER_LIGHT[cfg.camp];
              return (
                <div
                  key={id}
                  className="formation-row"
                  style={{ borderColor: campColor, borderLeft: `4px solid ${campColor}` }}
                >
                  <button
                    type="button"
                    className="formation-idol-info"
                    onClick={() => onInspectIdol(id)}
                  >
                    <SpriteImg
                      sprite={getIdolAssets(id).portrait}
                      alt={cfg.name}
                      style={{ borderColor: campColor, borderWidth: 2 }}
                    />
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                        <strong>
                          {idx === 0 ? '前卫 · ' : `${idx + 1}号位 · `}
                          {cfg.name} ★{entry.stars}
                        </strong>
                        <span
                          className={`pixel-tag spec-${cfg.specialty}`}
                          style={{ fontSize: 10, padding: '1px 5px' }}
                        >
                          {SPEC_SHORT[cfg.specialty]}
                        </span>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                        {cfg.rpgClass} · HP <span className={getHpTextClass(entry.hp, entry.maxHp)}>{entry.hp}/{entry.maxHp}</span>
                      </div>
                    </div>
                  </button>
                  <div className="formation-btns">
                    <button
                      type="button"
                      className="pixel-btn"
                      disabled={idx === 0}
                      onClick={() => moveActive(idx, -1)}
                    >
                      ↑靠前
                    </button>
                    <button
                      type="button"
                      className="pixel-btn"
                      disabled={idx === run.activeOrder.length - 1}
                      onClick={() => moveActive(idx, 1)}
                    >
                      ↓靠后
                    </button>
                    <button
                      type="button"
                      className="pixel-btn"
                      disabled={run.activeOrder.length <= 1}
                      onClick={() => assignToBench(id)}
                    >
                      转后援
                    </button>
                    <button
                      type="button"
                      className="pixel-btn"
                      disabled={run.activeOrder.length <= 1}
                      onClick={() => toReserve(id)}
                    >
                      下场
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Zone 2: Bench */}
          <div className="formation-zone">
            <div className="formation-zone-title">
              <span>后援待命席（{run.benchOrder.length}/{actCfg.benchCap}）</span>
              <span style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                提供后援光环与每回合回血
              </span>
            </div>
            {run.benchOrder.length === 0 ? (
              <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>暂无后援席成员</div>
            ) : (
              run.benchOrder.map((id) => {
                const entry = run.roster[id];
                const cfg = IDOL_MAP[id];
                const campColor = CAMP_BORDER_LIGHT[cfg.camp];
                return (
                  <div
                    key={id}
                    className="formation-row"
                    style={{ borderColor: campColor, borderLeft: `4px solid ${campColor}` }}
                  >
                    <button
                      type="button"
                      className="formation-idol-info"
                      onClick={() => onInspectIdol(id)}
                    >
                      <SpriteImg
                        sprite={getIdolAssets(id).portrait}
                        alt={cfg.name}
                        style={{ borderColor: campColor, borderWidth: 2 }}
                      />
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                          <strong>
                            {cfg.name} ★{entry.stars}
                          </strong>
                          <span
                            className={`pixel-tag spec-${cfg.specialty}`}
                            style={{ fontSize: 10, padding: '1px 5px' }}
                          >
                            {SPEC_SHORT[cfg.specialty]}
                          </span>
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                          {cfg.benchAura.name} · HP <span className={getHpTextClass(entry.hp, entry.maxHp)}>{entry.hp}/{entry.maxHp}</span>
                        </div>
                      </div>
                    </button>
                    <div className="formation-btns">
                      <button type="button" className="pixel-btn" onClick={() => assignToActive(id)}>
                        出战
                      </button>
                      <button type="button" className="pixel-btn" onClick={() => toReserve(id)}>
                        下场
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Zone 3: Reserve */}
          {reserveIds.length > 0 && (
            <div className="formation-zone">
              <div className="formation-zone-title">
                <span>剧场休息室（{reserveIds.length} 人）</span>
              </div>
              {reserveIds.map((id) => {
                const entry = run.roster[id];
                const cfg = IDOL_MAP[id];
                const campColor = CAMP_BORDER_LIGHT[cfg.camp];
                return (
                  <div
                    key={id}
                    className="formation-row"
                    style={{ borderColor: campColor, borderLeft: `4px solid ${campColor}` }}
                  >
                    <button
                      type="button"
                      className="formation-idol-info"
                      onClick={() => onInspectIdol(id)}
                    >
                      <SpriteImg
                        sprite={getIdolAssets(id).portrait}
                        alt={cfg.name}
                        style={{ borderColor: campColor, borderWidth: 2 }}
                      />
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                          <strong>
                            {cfg.name} ★{entry.stars}
                          </strong>
                          <span
                            className={`pixel-tag spec-${cfg.specialty}`}
                            style={{ fontSize: 10, padding: '1px 5px' }}
                          >
                            {SPEC_SHORT[cfg.specialty]}
                          </span>
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                          HP <span className={getHpTextClass(entry.hp, entry.maxHp)}>{entry.hp}/{entry.maxHp}</span>
                        </div>
                      </div>
                    </button>
                    <div className="formation-btns">
                      <button type="button" className="pixel-btn" onClick={() => assignToActive(id)}>
                        出战
                      </button>
                      <button type="button" className="pixel-btn" onClick={() => assignToBench(id)}>
                        入后援
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        {onEnterBattle && (
          <button type="button" className="pixel-btn pixel-btn-primary" onClick={onEnterBattle}>
            <GameIcon name="sword" size={15} />
            <span>进入战斗</span>
          </button>
        )}
      </div>
    </div>
  );
}

export function RunSummaryView({
  run,
  isVictory,
  rescueMessage,
  onInspectIdol,
  onInspectRelic,
  onInspectUnit,
  onInspectCamp,
  onBackToTitle,
}: {
  run: RunState;
  isVictory: boolean;
  rescueMessage: string | null;
  onInspectIdol: (id: IdolId) => void;
  onInspectRelic: (relicId: string) => void;
  onInspectUnit?: (unit: UnitSynergyConfig) => void;
  onInspectCamp?: (camp: Camp) => void;
  onBackToTitle: () => void;
}) {
  const [exportStatus, setExportStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const cardRef = useRef<HTMLDivElement | null>(null);
  const stubRef = useRef<HTMLElement | null>(null);
  const [ticketGeom, setTicketGeom] = useState<{ w: number; h: number; stubY: number }>({
    w: 0,
    h: 0,
    stubY: 0,
  });

  useLayoutEffect(() => {
    const cardEl = cardRef.current;
    const stubEl = stubRef.current;
    if (!cardEl || !stubEl) return;

    const measure = () => {
      const w = cardEl.offsetWidth;
      const h = cardEl.offsetHeight;
      const stubY = stubEl.offsetTop;
      setTicketGeom((prev) =>
        prev.w === w && prev.h === h && prev.stubY === stubY ? prev : { w, h, stubY },
      );
    };

    measure();
    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    observer?.observe(cardEl);
    observer?.observe(stubEl);
    window.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  const ticketSvgMetrics = (() => {
    const { w, h, stubY } = ticketGeom;
    if (w <= 4 || h <= 4 || stubY <= 20) return null;
    const x0 = 1;
    const y0 = 1;
    const x1 = w - 1;
    const y1 = h - 1;
    const r = 12;
    const nr = w < 500 ? 10 : 12;
    const path = [
      `M ${x0 + r} ${y0}`,
      `L ${x1 - r} ${y0}`,
      `Q ${x1} ${y0} ${x1} ${y0 + r}`,
      `L ${x1} ${stubY - nr}`,
      `A ${nr} ${nr} 0 0 0 ${x1} ${stubY + nr}`,
      `L ${x1} ${y1 - r}`,
      `Q ${x1} ${y1} ${x1 - r} ${y1}`,
      `L ${x0 + r} ${y1}`,
      `Q ${x0} ${y1} ${x0} ${y1 - r}`,
      `L ${x0} ${stubY + nr}`,
      `A ${nr} ${nr} 0 0 0 ${x0} ${stubY - nr}`,
      `L ${x0} ${y0 + r}`,
      `Q ${x0} ${y0} ${x0 + r} ${y0}`,
      'Z',
    ].join(' ');
    return { w, h, stubY, x0, x1, nr, path };
  })();

  const activeIds = run.activeOrder.slice(0, 5);
  const activeSet = new Set(activeIds);
  const benchAndReserveIds = [
    ...run.benchOrder.filter((id) => !activeSet.has(id)),
    ...(Object.keys(run.roster) as IdolId[]).filter(
      (id) => !activeSet.has(id) && !run.benchOrder.includes(id),
    ),
  ];

  const { campCounts, activeUnitIds, partialUnitIds } = computePartySynergies(
    run.activeOrder,
    run.benchOrder,
  );
  const activeCamps = CAMP_SYNERGIES.filter((cs) => campCounts[cs.camp] >= 2);
  const activatedUnits = UNIT_SYNERGIES.filter((u) => activeUnitIds.includes(u.id));
  const partialUnits = UNIT_SYNERGIES.filter((u) => partialUnitIds.includes(u.id));
  const gradeInfo = computeRunGrade(run, isVictory);
  const isTripleSPlus = gradeInfo.grade === 'SSS+';
  const easterBadges = computeRunEasterBadges(run, isVictory);

  const handleDownloadPoster = async () => {
    if (exportStatus === 'saving') return;
    setExportStatus('saving');
    try {
      await downloadRunSharePoster(run, isVictory, rescueMessage);
      setExportStatus('saved');
      window.setTimeout(() => {
        setExportStatus((cur) => (cur === 'saved' ? 'idle' : cur));
      }, 2000);
    } catch {
      setExportStatus('idle');
    }
  };

  return (
    <main className="playbill-screen">
      <div ref={cardRef} className="playbill-card">
        {ticketSvgMetrics && (
          <svg
            className="playbill-ticket-svg"
            width={ticketSvgMetrics.w}
            height={ticketSvgMetrics.h}
            viewBox={`0 0 ${ticketSvgMetrics.w} ${ticketSvgMetrics.h}`}
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="playbillTicketFill" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#fffdf9" />
                <stop offset="78%" stopColor="#faf3e5" />
                <stop offset="100%" stopColor="#f4e7d2" />
              </linearGradient>
              <linearGradient id="playbillRainbowBorder" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#ff4d94" />
                <stop offset="25%" stopColor="#ffd84d" />
                <stop offset="50%" stopColor="#4cb5ff" />
                <stop offset="75%" stopColor="#c084fc" />
                <stop offset="100%" stopColor="#ff4d94" />
              </linearGradient>
              <clipPath id="playbillTicketClip">
                <path d={ticketSvgMetrics.path} />
              </clipPath>
            </defs>
            <g clipPath="url(#playbillTicketClip)">
              <rect
                x={0}
                y={0}
                width={ticketSvgMetrics.w}
                height={ticketSvgMetrics.h}
                fill="url(#playbillTicketFill)"
              />
              <rect x={0} y={0} width={ticketSvgMetrics.w / 3 + 1} height={6} fill="#ff4d94" />
              <rect
                x={ticketSvgMetrics.w / 3}
                y={0}
                width={ticketSvgMetrics.w / 3 + 1}
                height={6}
                fill="#4cb5ff"
              />
              <rect
                x={(ticketSvgMetrics.w * 2) / 3}
                y={0}
                width={ticketSvgMetrics.w / 3 + 1}
                height={6}
                fill="#ffd84d"
              />
            </g>
            <line
              x1={ticketSvgMetrics.x0 + ticketSvgMetrics.nr + 6}
              y1={ticketSvgMetrics.stubY}
              x2={ticketSvgMetrics.x1 - ticketSvgMetrics.nr - 6}
              y2={ticketSvgMetrics.stubY}
              stroke="#d4972a"
              strokeWidth={2}
              strokeDasharray="6 5"
            />
            <path
              d={ticketSvgMetrics.path}
              fill="none"
              stroke={isTripleSPlus ? 'url(#playbillRainbowBorder)' : '#d4972a'}
              strokeWidth={isTripleSPlus ? 3.2 : 2}
            />
          </svg>
        )}
        {/* Band 1: Finale Header */}
        <header className="playbill-header">
          <div className="playbill-badge-row">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span className={`pixel-tag ${run.difficulty === 'million_mix' ? 'tag-gold' : ''}`}>
                {run.difficulty === 'million_mix' ? 'Million Mix · 4幕真结局' : '普通模式 · 3幕公演'}
              </span>
              <span
                className={`pixel-tag playbill-grade-pill${isTripleSPlus ? ' playbill-rainbow-tag' : ''}`}
                style={
                  isTripleSPlus
                    ? undefined
                    : {
                        background: isVictory ? '#9e2144' : '#563e34',
                        color: '#fef08a',
                        borderColor: 'var(--border-gold)',
                      }
                }
              >
                {gradeInfo.grade} · {gradeInfo.label}
              </span>
              {easterBadges.pureCamp && (
                <span
                  className="pixel-tag playbill-foil-stamp"
                  style={{
                    borderColor: CAMP_BORDER_LIGHT[easterBadges.pureCamp],
                    color:
                      easterBadges.pureCamp === 'angel'
                        ? '#a16207'
                        : CAMP_BORDER_LIGHT[easterBadges.pureCamp],
                  }}
                >
                  ✦ ALL {easterBadges.pureCamp.toUpperCase()}
                </span>
              )}
              {easterBadges.hasBirthdayIdol && (
                <span className="pixel-tag playbill-foil-stamp">🎂 BIRTHDAY LIVE</span>
              )}
            </div>
            <span className="playbill-cast-count">
              集结伙伴 {Object.keys(run.roster).length}/{IDOLS.length}
            </span>
          </div>

          <h2 className={`playbill-headline ${isVictory ? 'is-victory' : 'is-defeat'}`}>
            {isVictory ? '★ 巡演大成功 · ENCORE CLEAR! ★' : '剧场冒险暂时休止'}
          </h2>
          <p className="playbill-subtitle">
            {rescueMessage
              ? `「${rescueMessage}」`
              : isVictory
                ? run.difficulty === 'normal'
                  ? '已平息三幕暴走剧本并解锁「Million Mix 4 幕真结局模式」'
                  : '恭喜制霸 Million Mix 终极时空裂隙！'
                : '重整阵容与共鸣节奏，再次出发吧！'}
          </p>
        </header>

        {/* Band 2: Spotlight Stage Showcase */}
        <section className="playbill-stage" aria-label="终演舞台阵容">
          <div className="playbill-stage-curtain-left" aria-hidden="true" />
          <div className="playbill-stage-curtain-right" aria-hidden="true" />
          <div className="playbill-stage-label">MAIN CAST · 前排主力 ({activeIds.length})</div>

          <div className="playbill-active-row">
            {activeIds.map((id) => {
              const cfg = IDOL_MAP[id];
              const entry = run.roster[id];
              const borderCol = CAMP_BORDER_LIGHT[cfg.camp];
              return (
                <button
                  key={id}
                  type="button"
                  className="playbill-stage-idol"
                  onClick={() => onInspectIdol(id)}
                >
                  <span className="playbill-idol-stars">{'★'.repeat(entry?.stars ?? 1)}</span>
                  <span
                    className="playbill-idol-spotlight"
                    style={{
                      background: `radial-gradient(circle, ${CAMP_HEX[cfg.camp]}44 0%, transparent 72%)`,
                    }}
                    aria-hidden="true"
                  />
                  <SpriteImg
                    sprite={getIdolStageSprite(id, true, id === 'anna')}
                    alt={cfg.name}
                    className="playbill-stage-sprite"
                  />
                  <span
                    className="playbill-idol-pedestal"
                    style={{ borderColor: borderCol, boxShadow: `0 0 10px ${CAMP_HEX[cfg.camp]}38` }}
                    aria-hidden="true"
                  />
                  <span className="playbill-idol-plate" style={{ borderColor: borderCol }}>
                    <span className={`starter-spec-badge badge-${cfg.specialty} playbill-spec-inline`}>
                      {SPEC_SHORT[cfg.specialty]}
                    </span>
                    <span className="playbill-idol-name">{cfg.name}</span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="playbill-bench-ribbon">
            <span className="playbill-bench-label">后援与随行 ({benchAndReserveIds.length})</span>
            {benchAndReserveIds.length === 0 ? (
              <span className="playbill-bench-empty">精锐单排直通 · 无替补成员</span>
            ) : (
              <div className="playbill-bench-list">
                {benchAndReserveIds.map((id) => {
                  const cfg = IDOL_MAP[id];
                  const entry = run.roster[id];
                  return (
                    <button
                      key={id}
                      type="button"
                      className="playbill-bench-chip"
                      style={{ borderColor: CAMP_BORDER_LIGHT[cfg.camp] }}
                      onClick={() => onInspectIdol(id)}
                      aria-label={`${cfg.name} ★${entry?.stars ?? 1}`}
                    >
                      <SpriteImg
                        sprite={getIdolAssets(id).portrait}
                        alt={cfg.name}
                      />
                      <span className="playbill-bench-star">★{entry?.stars ?? 1}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Band 3: Synergies + Icon-Only Relic Trophy Rack */}
        <section className="playbill-bento">
          <div className="playbill-bento-box">
            <div className="playbill-bento-head">
              <strong>阵营共鸣与组合 ({activatedUnits.length}/{UNIT_SYNERGIES.length})</strong>
            </div>
            <div className="playbill-chip-wrap">
              {activeCamps.map((cs) => {
                const cnt = campCounts[cs.camp];
                return (
                  <button
                    key={cs.camp}
                    type="button"
                    className="pixel-tag playbill-synergy-tag"
                    style={{ borderColor: CAMP_BORDER_LIGHT[cs.camp] }}
                    onClick={() => onInspectCamp?.(cs.camp)}
                  >
                    <SpriteImg
                      sprite={getTrainingAsset(cs.camp)}
                      alt={cs.label}
                      style={{ width: 15, height: 15 }}
                    />
                    <span>
                      {cs.label} {cnt >= 4 ? '4人' : '2人'}
                    </span>
                  </button>
                );
              })}
              {activatedUnits.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  className="pixel-tag tag-active playbill-synergy-tag"
                  style={{ borderColor: u.accentColor }}
                  onClick={() => onInspectUnit?.(u)}
                >
                  ★ {u.name}
                </button>
              ))}
              {partialUnits.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  className="pixel-tag tag-partial playbill-synergy-tag"
                  onClick={() => onInspectUnit?.(u)}
                >
                  ◐ {u.name}
                </button>
              ))}
              {activeCamps.length === 0 &&
                activatedUnits.length === 0 &&
                partialUnits.length === 0 && (
                  <span style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                    本局未激活阵营或组合羁绊
                  </span>
                )}
            </div>
          </div>

          <div className="playbill-bento-box">
            <div className="playbill-bento-head">
              <strong>剧场遗物陈列 ({run.relicIds.length})</strong>
            </div>
            <div className="playbill-relic-grid">
              {run.relicIds.length === 0 ? (
                <span style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>本局未获得遗物</span>
              ) : (
                run.relicIds.map((rid) => {
                  const rel = RELIC_MAP[rid];
                  return (
                    <button
                      key={rid}
                      type="button"
                      className={`relic-icon-btn rarity-${rel?.rarity ?? 'common'} playbill-relic-tile`}
                      onClick={() => onInspectRelic(rid)}
                      aria-label={rel?.name ?? rid}
                      title={rel?.name}
                    >
                      <SpriteImg
                        sprite={getRelicAsset(rid)}
                        alt={rel?.name ?? rid}
                      />
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </section>

        {/* Band 4: Perforated Ticket Stub + Stats + Actions */}
        <footer ref={stubRef} className="playbill-stub">
          <div className="playbill-metrics-row">
            <div className="summary-metric-box">
              <span className="summary-metric-val">Act {run.act}</span>
              <span className="summary-metric-label">抵达幕数</span>
            </div>
            <div className="summary-metric-box">
              <span className="summary-metric-val">{run.stats.battlesWon}</span>
              <span className="summary-metric-label">获胜场次</span>
            </div>
            <div className="summary-metric-box">
              <span className="summary-metric-val">{run.stats.totalTurns}</span>
              <span className="summary-metric-label">总计回合</span>
            </div>
            <div className="summary-metric-box">
              <span className="summary-metric-val">{run.stats.resonancesTriggered}</span>
              <span className="summary-metric-label">旋律共鸣</span>
            </div>
            <div className="summary-metric-box">
              <span className="summary-metric-val">{run.stats.ultimatesUsed}</span>
              <span className="summary-metric-label">必杀释放</span>
            </div>
          </div>

          <div className="playbill-actions">
            <button type="button" className="pixel-btn playbill-back-btn" onClick={onBackToTitle}>
              <GameIcon name="arrow-left" size={14} />
              <span>返回首页</span>
            </button>
            <button
              type="button"
              className="pixel-btn pixel-btn-primary playbill-save-btn"
              disabled={exportStatus === 'saving'}
              onClick={handleDownloadPoster}
            >
              <GameIcon name={exportStatus === 'saved' ? 'check' : 'download'} size={14} />
              <span>
                {exportStatus === 'saving'
                  ? '合成中...'
                  : exportStatus === 'saved'
                    ? '已保存战报'
                    : '保存战报图片'}
              </span>
            </button>
          </div>

          <a
            href={ABOUT_CONFIG.publicUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="about-inline-link playbill-public-link"
          >
            <span>{ABOUT_CONFIG.publicUrl}</span>
            <GameIcon name="external" size={12} />
          </a>
        </footer>
      </div>
    </main>
  );
}

export function MasterTrainingModal({
  run,
  camp,
  cost,
  title,
  onInspectIdol,
  onConfirm,
  onClose,
}: {
  run: RunState;
  camp?: Camp;
  cost: number;
  title: string;
  onInspectIdol?: (id: IdolId, stars: 1 | 2 | 3) => void;
  onConfirm: (idolId: IdolId) => void;
  onClose: () => void;
}) {
  const candidates = (Object.keys(run.roster) as IdolId[])
    .filter((id) => run.roster[id].stars < 3 && (!camp || IDOL_MAP[id].camp === camp));
  const campMeta = camp ? CAMP_SYNERGIES.find((c) => c.camp === camp) : null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel pixel-box" style={{ maxWidth: 540 }} onClick={(e) => e.stopPropagation()}>
        <div className="section-heading">
          <div className="heading-title">
            {camp && (
              <SpriteImg
                sprite={getTrainingAsset(camp)}
                alt={campMeta?.label ?? camp}
                className="item-icon-frame"
                style={{ width: 24, height: 24, padding: 2, flexShrink: 0 }}
              />
            )}
            <span>{title}</span>
          </div>
          <div className="heading-actions">
            <button type="button" className="pixel-btn btn-sm" onClick={onClose}>
              关闭
            </button>
          </div>
        </div>
        <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
          选择 1 名未满星偶像升星（★3 解锁觉醒）{cost > 0 ? ` · ${cost}G` : ' · 免费特训'}：
        </div>
        <div className="scroll-inner" style={{ gap: 8 }}>
          {candidates.length === 0 ? (
            <div style={{ fontSize: 12, color: 'var(--ink-muted)', padding: 12 }}>
              暂无符合条件的未满星偶像。
            </div>
          ) : (
            candidates.map((id) => {
              const entry = run.roster[id];
              const cfg = IDOL_MAP[id];
              const nextStar = (entry.stars + 1) as 2 | 3;
              const curAtk = cfg.starStats[entry.stars].atk + entry.bonusAtk;
              const nextAtk = cfg.starStats[nextStar].atk + entry.bonusAtk;
              const nextMaxHp = computeEffectiveMaxHp({ ...entry, stars: nextStar }, run.relicIds);
              const affordable = cost <= 0 || run.funds >= cost;

              return (
                <div
                  key={id}
                  className="pixel-box"
                  style={{
                    padding: 10,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                    borderColor: nextStar === 3 ? 'var(--border-gold)' : CAMP_BORDER_LIGHT[cfg.camp],
                    borderLeft: `4px solid ${CAMP_BORDER_LIGHT[cfg.camp]}`,
                    background: nextStar === 3 ? 'var(--bg-highlight)' : undefined,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
                      <button
                        type="button"
                        className="icon-inspect-btn"
                        onClick={() => onInspectIdol?.(id, entry.stars)}
                        aria-label={`查看 ${cfg.name} 详情`}
                      >
                        <SpriteImg
                          sprite={getIdolAssets(id).portrait}
                          alt={cfg.name}
                          className="item-icon-frame"
                          style={{ width: 42, height: 42, borderColor: CAMP_BORDER_LIGHT[cfg.camp], borderWidth: 2 }}
                        />
                      </button>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: 13, whiteSpace: 'nowrap' }}>
                            {cfg.name} ★{entry.stars} → ★{nextStar}
                          </strong>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
                            <span
                              className="pixel-tag"
                              style={{
                                fontSize: 10,
                                padding: '0 5px',
                                borderColor: CAMP_BORDER_LIGHT[cfg.camp],
                                color: cfg.camp === 'angel' ? '#a16207' : CAMP_BORDER_LIGHT[cfg.camp],
                              }}
                            >
                              {CAMP_SYNERGIES.find((c) => c.camp === cfg.camp)?.label}
                            </span>
                            <span className={`pixel-tag spec-${cfg.specialty}`} style={{ fontSize: 10, padding: '0 5px' }}>
                              {SPEC_SHORT[cfg.specialty]}
                            </span>
                          </span>
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                          <span style={{ whiteSpace: 'nowrap' }}>生命 {entry.maxHp} → {nextMaxHp}</span>{' '}
                          <span style={{ whiteSpace: 'nowrap' }}>攻击 {curAtk} → {nextAtk}</span>
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="pixel-btn pixel-btn-primary btn-sm"
                      disabled={!affordable}
                      onClick={() => onConfirm(id)}
                    >
                      {cost > 0 ? (affordable ? `确认 (${cost}G)` : '金币不足') : '确认特训'}
                    </button>
                  </div>
                  {nextStar === 3 && (
                    <div className="detail-skill-card" style={{ borderColor: 'var(--border-gold)', background: 'var(--bg-highlight)' }}>
                      <strong>★3 觉醒 · {cfg.star3Awakening.name}</strong>：<KeywordText text={cfg.star3Awakening.summary} />
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
