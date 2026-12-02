import { Fragment, type ReactNode, useState } from 'react';
import { ABOUT_CONFIG } from '../data/aboutConfig';
import { GameIcon } from './GameIcons';

const ABOUT_LINK_TOKEN_REGEX =
  /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>"')\]]+)/g;

export function parseAboutRichText(
  text: string,
): Array<{ type: 'text'; text: string } | { type: 'link'; label: string; url: string }> {
  const parts: Array<{ type: 'text'; text: string } | { type: 'link'; label: string; url: string }> = [];
  let lastIdx = 0;
  for (const match of text.matchAll(ABOUT_LINK_TOKEN_REGEX)) {
    const idx = match.index ?? 0;
    if (idx > lastIdx) {
      parts.push({ type: 'text', text: text.slice(lastIdx, idx) });
    }
    if (match[1] && match[2]) {
      parts.push({ type: 'link', label: match[1], url: match[2] });
    } else if (match[3]) {
      parts.push({ type: 'link', label: match[3], url: match[3] });
    }
    lastIdx = idx + match[0].length;
  }
  if (lastIdx < text.length) {
    parts.push({ type: 'text', text: text.slice(lastIdx) });
  }
  return parts;
}

function renderAboutRichText(text: string): ReactNode {
  const tokens = parseAboutRichText(text);
  if (tokens.length === 0) return text;
  return tokens.map((tok, i) =>
    tok.type === 'text' ? (
      <Fragment key={i}>{tok.text}</Fragment>
    ) : (
      <a
        key={`${tok.url}_${i}`}
        href={tok.url}
        target="_blank"
        rel="noopener noreferrer"
        className="about-inline-link"
      >
        <span>{tok.label}</span>
        <GameIcon name="external" size={11} />
      </a>
    ),
  );
}

export function AboutModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="关于本作"
        className="modal-panel pixel-box"
        style={{ maxWidth: 520 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="section-heading">
          <div className="heading-title">
            <GameIcon name="info" size={16} style={{ color: 'var(--accent-gold)' }} />
            <span>关于本作</span>
            <span className="pixel-tag tag-gold" style={{ fontSize: 10 }}>
              {ABOUT_CONFIG.version}
            </span>
          </div>
          <div className="heading-actions">
            <button type="button" className="pixel-btn btn-sm" onClick={onClose}>
              关闭
            </button>
          </div>
        </div>

        <div className="scroll-inner" style={{ gap: 10 }}>
          <div className="surface-callout-warm" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: 15, color: 'var(--ink-main)' }}>{ABOUT_CONFIG.gameTitle}</strong>
              <span style={{ fontSize: 11.5, color: 'var(--ink-muted)', fontWeight: 700 }}>
                {ABOUT_CONFIG.subtitle}
              </span>
            </div>
            <p
              style={{
                margin: 0,
                fontSize: 12.5,
                lineHeight: 1.55,
                color: 'var(--ink-secondary)',
                whiteSpace: 'pre-line',
              }}
            >
              {ABOUT_CONFIG.positioning}
            </p>
            {ABOUT_CONFIG.highlights.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 2 }}>
                {ABOUT_CONFIG.highlights.map((tag) => (
                  <span key={tag} className="pixel-tag" style={{ fontSize: 10.5 }}>
                    ✦ {tag}
                  </span>
                ))}
              </div>
            )}
          </div>

          {ABOUT_CONFIG.links.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <strong style={{ fontSize: 12.5, color: 'var(--ink-main)' }}>项目链接</strong>
              {ABOUT_CONFIG.links.map((link) => (
                <a
                  key={link.label}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="about-link-row"
                >
                  <span className="about-link-label">{link.label}</span>
                  <span className="about-link-url">
                    <span style={{ whiteSpace: 'pre-line' }}>{link.displayText}</span>
                    <GameIcon name="external" size={13} />
                  </span>
                </a>
              ))}
            </div>
          )}

          {ABOUT_CONFIG.credits.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <strong style={{ fontSize: 12.5, color: 'var(--ink-main)' }}>制作信息</strong>
              <div className="about-credit-list">
                {ABOUT_CONFIG.credits.map((item) => {
                  const hasSafeItemUrl =
                    typeof item.url === 'string' && /^https?:\/\//i.test(item.url);
                  const hasInlineLinks = parseAboutRichText(item.name).some(
                    (t) => t.type === 'link',
                  );
                  return (
                    <div key={item.role} className="about-credit-row">
                      <span className="about-credit-role">{item.role}</span>
                      <span className="about-credit-name">
                        {hasSafeItemUrl && !hasInlineLinks ? (
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="about-inline-link"
                          >
                            <span>{item.name}</span>
                            <GameIcon name="external" size={11} />
                          </a>
                        ) : (
                          renderAboutRichText(item.name)
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {ABOUT_CONFIG.showFanDisclaimer && ABOUT_CONFIG.fanDisclaimer && (
            <div className="about-disclaimer-box">
              {ABOUT_CONFIG.fanDisclaimer}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

type GuideTabKey = 'turn' | 'resonance' | 'encore';

export function GameplayGuideModal({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<GuideTabKey>('turn');

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="玩法介绍"
        className="modal-panel pixel-box"
        style={{ maxWidth: 540 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="section-heading">
          <div className="heading-title">
            <GameIcon name="book" size={16} style={{ color: 'var(--accent-gold)' }} />
            <span>玩法介绍</span>
          </div>
          <div className="heading-actions">
            <button type="button" className="pixel-btn btn-sm" onClick={onClose}>
              关闭
            </button>
          </div>
        </div>

        <div className="guide-tab-bar" role="tablist" aria-label="玩法介绍分类">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'turn'}
            className={`pixel-btn btn-sm guide-tab-btn ${tab === 'turn' ? 'pixel-btn-primary' : ''}`}
            onClick={() => setTab('turn')}
          >
            <GameIcon name="bolt" size={12} />
            <span>回合与小队</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'resonance'}
            className={`pixel-btn btn-sm guide-tab-btn ${tab === 'resonance' ? 'pixel-btn-primary' : ''}`}
            onClick={() => setTab('resonance')}
          >
            <GameIcon name="music" size={12} />
            <span>阵营与共鸣</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'encore'}
            className={`pixel-btn btn-sm guide-tab-btn ${tab === 'encore' ? 'pixel-btn-primary' : ''}`}
            onClick={() => setTab('encore')}
          >
            <GameIcon name="sparkles" size={12} />
            <span>Encore 与养成</span>
          </button>
        </div>

        <div className="scroll-inner guide-card-list">
          {tab === 'turn' && (
            <>
              <div className="guide-item-card">
                <div className="guide-item-title">
                  <GameIcon name="bolt" size={14} style={{ color: 'var(--accent-main)' }} />
                  <strong>共享 AP 出招</strong>
                </div>
                <p>
                  每回合全队共享 AP，可自由分配给前排偶像释放 <strong>1 AP 常用技</strong> 或{' '}
                  <strong>2 AP 招牌技</strong>；前排站位可在战斗中随时调换（全难度与后援换人共享每场战斗 1 次免费额度，之后每次消耗 1 AP）。
                </p>
              </div>
              <div className="guide-item-card">
                <div className="guide-item-title">
                  <GameIcon name="swap" size={14} style={{ color: 'var(--accent-gold-ink)' }} />
                  <strong>后援回血与光环</strong>
                </div>
                <p>
                  替补席（后援）伙伴每回合结束自动恢复生命，且{' '}
                  <strong>「后援光环」仅在替补席生效</strong>。灵活在前排与后援间轮换，可兼顾续航与全局加成。
                </p>
              </div>
              <div className="guide-item-card">
                <div className="guide-item-title">
                  <GameIcon name="scroll" size={14} style={{ color: 'var(--kw-ink)' }} />
                  <strong>制作人战术锦囊</strong>
                </div>
                <p>
                  随身最多可携带 3 张消耗品锦囊卡，可在战斗中随时使用，用于低耗救场、转调补牌或加快能量积累。
                </p>
              </div>
            </>
          )}

          {tab === 'resonance' && (
            <>
              <div className="guide-item-card">
                <div className="guide-item-title">
                  <GameIcon name="star" size={14} style={{ color: 'var(--accent-gold)' }} />
                  <strong>三阵营羁绊</strong>
                </div>
                <p>
                  全队（含前排与后援）集齐 2 / 4 名同阵营（
                  <span style={{ color: 'var(--camp-princess)', fontWeight: 800 }}>Princess</span> /{' '}
                  <span style={{ color: 'var(--camp-fairy)', fontWeight: 800 }}>Fairy</span> /{' '}
                  <span style={{ color: 'var(--camp-angel)', fontWeight: 800 }}>Angel</span>
                  ）偶像，即可自动激活对应的流派加成。
                </p>
              </div>
              <div className="guide-item-card">
                <div className="guide-item-title">
                  <GameIcon name="music" size={14} style={{ color: 'var(--accent-main)' }} />
                  <strong>三格旋律共鸣轨</strong>
                </div>
                <p>
                  每次释放技能都会将偶像属性音符（<strong>Vo / Da / Vi</strong>）写入顶部共鸣轨，
                  <strong>集满 3 格立即免费触发一次旋律共鸣</strong>并清空轨道，单回合可连续触发。
                </p>
              </div>
              <div className="guide-item-card">
                <div className="guide-item-title">
                  <GameIcon name="shield" size={14} style={{ color: 'var(--kw-ink)' }} />
                  <strong>同色强化 vs 三色破招</strong>
                </div>
                <p>
                  三连同色音符侧重输出、回能或护盾等专项强化；集齐 <strong>Vo + Da + Vi</strong>{' '}
                  三色协奏可<strong>强行打断敌方蓄力大招</strong>（若轨道混入敌方杂音格则本轮共鸣失效；每场战斗打断 1 次后，后续蓄力需击破护盾或打断 2 次方可晕眩）。
                </p>
              </div>
            </>
          )}

          {tab === 'encore' && (
            <>
              <div className="guide-item-card">
                <div className="guide-item-title">
                  <GameIcon name="sparkles" size={14} style={{ color: 'var(--accent-gold)' }} />
                  <strong>100% 组合必杀 Cut-in</strong>
                </div>
                <p>
                  出招与共鸣会积攒 Encore 槽；充能达 <strong>100%</strong> 时，若队伍凑齐特定官方偶像组合，即可发动专属{' '}
                  <strong>Cut-in 组合必杀技</strong>（5 人大组凑齐 3 人即可激活初级羁绊与初级必杀）。
                </p>
              </div>
              <div className="guide-item-card">
                <div className="guide-item-title">
                  <GameIcon name="bolt" size={14} style={{ color: 'var(--accent-main)' }} />
                  <strong>50% 个人爆发技（MM 难度）</strong>
                </div>
                <p>
                  通关普通模式解锁 <strong>Million Mix</strong> 难度后，Encore 槽达到{' '}
                  <strong>50%</strong> 即可消耗半管能量，提前释放当前偶像专属的个人爆发技（每名偶像每回合限 1 次）。
                </p>
              </div>
              <div className="guide-item-card">
                <div className="guide-item-title">
                  <GameIcon name="crown" size={14} style={{ color: 'var(--accent-gold-ink)' }} />
                  <strong>升星突破与 ★3 觉醒</strong>
                </div>
                <p>
                  招募到已有伙伴或通过大师特训可提升星级（1★ → 2★ → 3★），升至满星{' '}
                  <strong>★3</strong> 将解锁强力的专属觉醒能力。
                </p>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
