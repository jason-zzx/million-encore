import { useLayoutEffect, useRef, useState } from 'react';
import { ABOUT_CONFIG } from '../data/aboutConfig';
import {
  getTitleBackgroundAsset,
  getTrainingAsset,
} from '../data/assetManifest';
import { getTodayBirthdayIdols, IDOL_MAP } from '../data/idols';
import type { RunState } from '../types/game';
import { AudioModeButton } from './AudioModeButton';
import { GameIcon } from './GameIcons';
import { SpriteImg } from './SpriteImg';

interface TitleScreenProps {
  savedRunPreview: RunState | null;
  codexPct: number;
  onStartNewGame: () => void;
  onResumeRun: () => void;
  onOpenCodex: () => void;
  onOpenAbout: () => void;
}

function TitleLogoEmblem() {
  const birthdayIdols = getTodayBirthdayIdols();

  return (
    <div className="title-emblem-wrap">
      <div className="title-camp-eyebrow">
        <SpriteImg sprite={getTrainingAsset('princess')} alt="Princess" />
        <SpriteImg sprite={getTrainingAsset('fairy')} alt="Fairy" />
        <SpriteImg sprite={getTrainingAsset('angel')} alt="Angel" />
        <span>THEATER FANTASY STAGE</span>
      </div>

      <svg
        className="title-logo-svg"
        viewBox="0 0 760 124"
        role="img"
        aria-label="MILLION ENCORE!"
      >
        <defs>
          <linearGradient id="jrpgTitleGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#fffef7" />
            <stop offset="42%" stopColor="#ffe97d" />
            <stop offset="100%" stopColor="#f7b733" />
          </linearGradient>
        </defs>

        {/* Pixel-art stepped 4-point star sparkles (Signal Light colors) */}
        <g shapeRendering="crispEdges">
          {/* Left Pink Star */}
          <rect x="34" y="34" width="6" height="6" fill="#ff4d94" />
          <rect x="34" y="46" width="6" height="6" fill="#ff4d94" />
          <rect x="28" y="40" width="6" height="6" fill="#ff4d94" />
          <rect x="40" y="40" width="6" height="6" fill="#ff4d94" />
          <rect x="34" y="40" width="6" height="6" fill="#fffdf5" />

          {/* Upper Left Gold Star */}
          <rect x="74" y="14" width="4" height="4" fill="#ffd84d" />
          <rect x="74" y="22" width="4" height="4" fill="#ffd84d" />
          <rect x="70" y="18" width="4" height="4" fill="#ffd84d" />
          <rect x="78" y="18" width="4" height="4" fill="#ffd84d" />
          <rect x="74" y="18" width="4" height="4" fill="#ffffff" />

          {/* Right Blue Star */}
          <rect x="718" y="28" width="6" height="6" fill="#4cb5ff" />
          <rect x="718" y="40" width="6" height="6" fill="#4cb5ff" />
          <rect x="712" y="34" width="6" height="6" fill="#4cb5ff" />
          <rect x="724" y="34" width="6" height="6" fill="#4cb5ff" />
          <rect x="718" y="34" width="6" height="6" fill="#fffdf5" />

          {/* Lower Right Gold Star */}
          <rect x="688" y="84" width="4" height="4" fill="#ffd84d" />
          <rect x="688" y="92" width="4" height="4" fill="#ffd84d" />
          <rect x="684" y="88" width="4" height="4" fill="#ffd84d" />
          <rect x="692" y="88" width="4" height="4" fill="#ffd84d" />
          <rect x="688" y="88" width="4" height="4" fill="#ffffff" />
        </g>

        {/* Layer 1: Crisp dark 3D block extrusion */}
        <text
          x="380"
          y="91"
          textAnchor="middle"
          fill="#1e0c26"
          stroke="#1e0c26"
          strokeWidth="12"
          strokeLinejoin="round"
          fontSize="68"
          fontWeight="900"
          letterSpacing="2.5"
          style={{
            fontFamily: "'Montserrat', 'Trebuchet MS', 'Arial Black', 'PingFang SC', sans-serif",
          }}
        >
          MILLION ENCORE!
        </text>

        {/* Layer 2: Theater-Rose outer contour */}
        <text
          x="380"
          y="86"
          textAnchor="middle"
          fill="#9e2144"
          stroke="#9e2144"
          strokeWidth="8"
          strokeLinejoin="round"
          paintOrder="stroke fill"
          fontSize="68"
          fontWeight="900"
          letterSpacing="2.5"
          style={{
            fontFamily: "'Montserrat', 'Trebuchet MS', 'Arial Black', 'PingFang SC', sans-serif",
          }}
        >
          MILLION ENCORE!
        </text>

        {/* Layer 3: Bright Starlight-Gold face with crisp inner bevel */}
        <text
          x="380"
          y="86"
          textAnchor="middle"
          fill="url(#jrpgTitleGrad)"
          stroke="#5c1328"
          strokeWidth="2"
          paintOrder="stroke fill"
          fontSize="68"
          fontWeight="900"
          letterSpacing="2.5"
          style={{
            fontFamily: "'Montserrat', 'Trebuchet MS', 'Arial Black', 'PingFang SC', sans-serif",
          }}
        >
          MILLION ENCORE!
        </text>
      </svg>

      <div className="title-jrpg-subtitle">
        <span>✦ {ABOUT_CONFIG.subtitle} ✦</span>
      </div>
      <div className="title-fan-badge">
        <span>UNOFFICIAL FAN GAME · 非官方粉丝同人作品</span>
      </div>
      {birthdayIdols.length > 0 && (
        <div className="title-birthday-badge">
          <span>
            🎂 Happy Birthday, {birthdayIdols.map((id) => IDOL_MAP[id].name).join(' & ')}！
          </span>
        </div>
      )}
    </div>
  );
}

export function TitleScreen({
  savedRunPreview,
  codexPct,
  onStartNewGame,
  onResumeRun,
  onOpenCodex,
  onOpenAbout,
}: TitleScreenProps) {
  const cardRef = useRef<HTMLElement | null>(null);
  const dividerRef = useRef<HTMLDivElement | null>(null);
  const [ticketGeom, setTicketGeom] = useState<{ w: number; h: number; dividerY: number }>({
    w: 0,
    h: 0,
    dividerY: 0,
  });

  useLayoutEffect(() => {
    const cardEl = cardRef.current;
    const divEl = dividerRef.current;
    if (!cardEl || !divEl) return;

    const measure = () => {
      const w = cardEl.offsetWidth;
      const h = cardEl.offsetHeight;
      const dividerY = divEl.offsetTop;
      setTicketGeom((prev) =>
        prev.w === w && prev.h === h && prev.dividerY === dividerY
          ? prev
          : { w, h, dividerY },
      );
    };

    measure();
    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    observer?.observe(cardEl);
    observer?.observe(divEl);
    window.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [Boolean(savedRunPreview)]);

  const ticketSvgMetrics = (() => {
    const { w, h, dividerY } = ticketGeom;
    if (w <= 4 || h <= 4 || dividerY <= 16) return null;
    const x0 = 1;
    const y0 = 1;
    const x1 = w - 1;
    const y1 = h - 1;
    const r = 11;
    const nr = 9;
    const path = [
      `M ${x0 + r} ${y0}`,
      `L ${x1 - r} ${y0}`,
      `Q ${x1} ${y0} ${x1} ${y0 + r}`,
      `L ${x1} ${dividerY - nr}`,
      `A ${nr} ${nr} 0 0 0 ${x1} ${dividerY + nr}`,
      `L ${x1} ${y1 - r}`,
      `Q ${x1} ${y1} ${x1 - r} ${y1}`,
      `L ${x0 + r} ${y1}`,
      `Q ${x0} ${y1} ${x0} ${y1 - r}`,
      `L ${x0} ${dividerY + nr}`,
      `A ${nr} ${nr} 0 0 0 ${x0} ${dividerY - nr}`,
      `L ${x0} ${y0 + r}`,
      `Q ${x0} ${y0} ${x0 + r} ${y0}`,
      'Z',
    ].join(' ');
    return { w, h, dividerY, x0, x1, nr, path };
  })();

  return (
    <main className="title-splash-screen">
      <div
        className="title-splash-bg"
        style={{ backgroundImage: `url(${getTitleBackgroundAsset()})` }}
        aria-hidden="true"
      />
      <div className="title-splash-vignette" aria-hidden="true" />
      <AudioModeButton compact className="title-audio-btn" />

      <div className="title-splash-content">
        <header className="title-hero-area">
          <TitleLogoEmblem />
        </header>

        <nav ref={cardRef} className="title-ticket-card" aria-label="主菜单">
          {ticketSvgMetrics && (
            <svg
              className="title-ticket-svg"
              width={ticketSvgMetrics.w}
              height={ticketSvgMetrics.h}
              viewBox={`0 0 ${ticketSvgMetrics.w} ${ticketSvgMetrics.h}`}
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="titleTicketFill" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#fffdf9" />
                  <stop offset="100%" stopColor="#f5ede0" />
                </linearGradient>
                <clipPath id="titleTicketClip">
                  <path d={ticketSvgMetrics.path} />
                </clipPath>
              </defs>
              <g clipPath="url(#titleTicketClip)">
                <rect
                  x={0}
                  y={0}
                  width={ticketSvgMetrics.w}
                  height={ticketSvgMetrics.h}
                  fill="url(#titleTicketFill)"
                />
                <rect x={0} y={0} width={ticketSvgMetrics.w / 3 + 1} height={5} fill="#ff4d94" />
                <rect
                  x={ticketSvgMetrics.w / 3}
                  y={0}
                  width={ticketSvgMetrics.w / 3 + 1}
                  height={5}
                  fill="#4cb5ff"
                />
                <rect
                  x={(ticketSvgMetrics.w * 2) / 3}
                  y={0}
                  width={ticketSvgMetrics.w / 3 + 1}
                  height={5}
                  fill="#ffd84d"
                />
              </g>
              <line
                x1={ticketSvgMetrics.x0 + ticketSvgMetrics.nr + 5}
                y1={ticketSvgMetrics.dividerY}
                x2={ticketSvgMetrics.x1 - ticketSvgMetrics.nr - 5}
                y2={ticketSvgMetrics.dividerY}
                stroke="#d4972a"
                strokeWidth={1.6}
                strokeDasharray="5 4"
              />
              <path d={ticketSvgMetrics.path} fill="none" stroke="#d4972a" strokeWidth={2} />
            </svg>
          )}

          <div className="title-ticket-main">
            {savedRunPreview ? (
              <>
                <button
                  type="button"
                  className="pixel-btn pixel-btn-primary title-ticket-primary is-resume"
                  onClick={onResumeRun}
                >
                  <span className="title-ticket-cta-left">
                    <GameIcon name="play" size={14} />
                    <span>继续公演</span>
                  </span>
                  <span className="pixel-tag tag-gold" style={{ fontSize: 10.5 }}>
                    Act {savedRunPreview.act} ·{' '}
                    {savedRunPreview.difficulty === 'million_mix' ? 'MM' : '普通'}
                  </span>
                </button>
                <button
                  type="button"
                  className="pixel-btn title-ticket-secondary"
                  onClick={onStartNewGame}
                >
                  <GameIcon name="sparkles" size={13} />
                  <span>开启新巡演</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                className="pixel-btn pixel-btn-primary title-ticket-primary"
                onClick={onStartNewGame}
              >
                <GameIcon name="play" size={14} />
                <span>开始游戏</span>
              </button>
            )}
          </div>

          <div ref={dividerRef} className="title-ticket-stub">
            <div className="title-ticket-util-row">
              <button
                type="button"
                className="pixel-btn title-ticket-util-btn"
                onClick={onOpenCodex}
              >
                <GameIcon name="book" size={13} />
                <span>剧场图鉴 {codexPct}%</span>
              </button>
              <button
                type="button"
                className="pixel-btn title-ticket-util-btn"
                onClick={onOpenAbout}
              >
                <GameIcon name="info" size={13} />
                <span>关于本作</span>
              </button>
            </div>
          </div>
        </nav>
      </div>

      <footer className="title-corner-meta">
        <span>{ABOUT_CONFIG.version} · UNOFFICIAL FAN GAME</span>
      </footer>
    </main>
  );
}
