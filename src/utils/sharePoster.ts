import { ABOUT_CONFIG } from '../data/aboutConfig';
import {
  getIdolAssets,
  getIdolStageSprite,
  getRelicAsset,
  getTrainingAsset,
} from '../data/assetManifest';
import type { SpriteId } from '../data/atlasManifest.generated';
import { getTodayBirthdayIdols, IDOL_MAP, IDOLS } from '../data/idols';
import { RELIC_MAP } from '../data/relics';
import { CAMP_SYNERGIES, UNIT_SYNERGIES } from '../data/synergies';
import { computePartySynergies } from '../engine/battleEngine';
import type { Camp, IdolId, RunState, Specialty } from '../types/game';
import { drawSprite, preloadSprites } from './atlasRuntime';

export const POSTER_W = 900;
const CARD_X = 26;
const CARD_Y = 26;
const CARD_W = 848;
const STAGE_X = 54;
const STAGE_Y = 202;
const STAGE_W = 792;
const SYN_X = 54;
const SYN_W = 792;
const REL_X = 54;
const REL_W = 792;
const MIN_STUB_Y = CARD_Y + 936; // yields cardH = 1148, posterH = 1200 (3:4) on standard runs

const CAMP_HEX: Record<Camp, string> = {
  princess: '#ff4d94',
  fairy: '#4cb5ff',
  angel: '#eab308',
};

const SPEC_SHORT: Record<Specialty, string> = {
  vocal: 'Vo',
  dance: 'Da',
  visual: 'Vi',
};

const SPEC_HEX: Record<Specialty, string> = {
  vocal: '#e11d48',
  dance: '#0284c7',
  visual: '#ca8a04',
};

const FONT_SANS =
  "'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif";
const FONT_DISPLAY = FONT_SANS;
const FONT_NUM = "'JetBrains Mono', 'SFMono-Regular', ui-monospace, monospace";

export interface RunGradeInfo {
  grade: string;
  label: string;
}

export interface RunEasterBadges {
  pureCamp: Camp | null;
  hasBirthdayIdol: boolean;
}

export function computeRunEasterBadges(
  run: RunState,
  isVictory: boolean,
  now?: Date,
): RunEasterBadges {
  if (!isVictory) {
    return { pureCamp: null, hasBirthdayIdol: false };
  }
  let pureCamp: Camp | null = null;
  if (run.activeOrder.length === 5) {
    const camp = IDOL_MAP[run.activeOrder[0]].camp;
    const allActiveSameCamp = run.activeOrder.every((id) => IDOL_MAP[id].camp === camp);
    if (allActiveSameCamp) {
      const deployedSet = new Set<IdolId>([...run.activeOrder, ...run.benchOrder]);
      if (IDOLS.filter((i) => i.camp === camp).every((i) => deployedSet.has(i.id))) {
        pureCamp = camp;
      }
    }
  }

  return {
    pureCamp,
    hasBirthdayIdol: getTodayBirthdayIdols(now).some((id) => Boolean(run.roster[id])),
  };
}

export function computeRunGrade(run: RunState, isVictory: boolean): RunGradeInfo {
  const { activeUnitIds } = computePartySynergies(run.activeOrder, run.benchOrder);
  const hasThreeStar = Object.values(run.roster).some((e) => e.stars === 3);

  if (isVictory) {
    if (run.difficulty === 'million_mix') {
      if (activeUnitIds.length >= 4) {
        return { grade: 'SSS+', label: '百万协奏极境' };
      }
      return { grade: 'SSS', label: '终演制霸' };
    }
    if (activeUnitIds.length >= 2 || hasThreeStar) {
      return { grade: 'SS', label: '璀璨谢幕' };
    }
    return { grade: 'S', label: '公演达成' };
  }
  if (run.act >= 3) {
    return { grade: 'A', label: '幕间休止' };
  }
  return { grade: 'B', label: '整装再起' };
}

export interface PosterLayoutCoord {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SharePosterLayout {
  cardX: number;
  cardY: number;
  cardW: number;
  cardH: number;
  posterH: number;
  stageY: number;
  stageH: number;
  ribbonY: number;
  ribbonH: number;
  benchCoords: PosterLayoutCoord[];
  synY: number;
  synH: number;
  badgeCoords: PosterLayoutCoord[];
  relY: number;
  relH: number;
  relicCoords: PosterLayoutCoord[];
  stubY: number;
  statY: number;
  footerY: number;
}

export function computeSharePosterLayout(params: {
  benchCount: number;
  badgeWidths: number[];
  relicCount: number;
}): SharePosterLayout {
  const { benchCount, badgeWidths, relicCount } = params;

  // 1. Bench / Reserve ribbon inside Stage Showcase (wraps 9 per row, zero clipping)
  const benchPerRow = 9;
  const chipSize = 50;
  const chipGap = 10;
  const startBx = STAGE_X + 196;
  const ribbonY = STAGE_Y + 286;
  const benchCoords: PosterLayoutCoord[] = [];
  for (let i = 0; i < benchCount; i += 1) {
    const col = i % benchPerRow;
    const row = Math.floor(i / benchPerRow);
    benchCoords.push({
      x: startBx + col * (chipSize + chipGap),
      y: ribbonY + 14 + row * (chipSize + chipGap),
      w: chipSize,
      h: chipSize,
    });
  }
  const benchRows = benchCount === 0 ? 1 : Math.ceil(benchCount / benchPerRow);
  const ribbonH =
    benchCount === 0
      ? 80
      : 14 + benchRows * chipSize + (benchRows - 1) * chipGap + 14;
  const stageH = 286 + ribbonH;

  // 2. Synergy Box (wraps ALL badges across as many rows as needed, zero break)
  const synY = STAGE_Y + stageH + 16;
  const rowH = 36;
  const rowGap = 8;
  const maxX = SYN_X + SYN_W - 16;
  let bx = SYN_X + 16;
  let by = synY + 46;
  const badgeCoords: PosterLayoutCoord[] = [];

  for (const bw of badgeWidths) {
    if (bx + bw > maxX && bx > SYN_X + 16) {
      bx = SYN_X + 16;
      by += rowH + rowGap;
    }
    badgeCoords.push({ x: bx, y: by, w: bw, h: rowH });
    bx += bw + 8;
  }
  const synContentBottom = badgeCoords.length > 0 ? by + rowH : synY + 92;
  const synH = Math.max(116, synContentBottom - synY + 18);

  // 3. Relic Trophy Rack (wraps ALL relics 12 per row, zero slice)
  const relY = synY + synH + 14;
  const tileSize = 52;
  const tileGap = 10;
  const perRow = Math.floor((REL_W - 32 + tileGap) / (tileSize + tileGap));
  const startRx = REL_X + 16;
  const startRy = relY + 46;
  const relicCoords: PosterLayoutCoord[] = [];
  for (let i = 0; i < relicCount; i += 1) {
    const col = i % perRow;
    const row = Math.floor(i / perRow);
    relicCoords.push({
      x: startRx + col * (tileSize + tileGap),
      y: startRy + row * (tileSize + tileGap),
      w: tileSize,
      h: tileSize,
    });
  }
  const relRows = relicCount === 0 ? 0 : Math.ceil(relicCount / perRow);
  const relH =
    relicCount === 0
      ? 112
      : Math.max(132, 46 + relRows * tileSize + (relRows - 1) * tileGap + 20);

  // 4. Ticket Stub & Dynamic Height (keeps 900x1200 minimum, expands when needed)
  const stubY = Math.max(MIN_STUB_Y, relY + relH + 18);
  const statY = stubY + 22;
  const footerY = stubY + 143;
  const cardH = stubY + 212 - CARD_Y;
  const posterH = cardH + CARD_Y * 2;

  return {
    cardX: CARD_X,
    cardY: CARD_Y,
    cardW: CARD_W,
    cardH,
    posterH,
    stageY: STAGE_Y,
    stageH,
    ribbonY,
    ribbonH,
    benchCoords,
    synY,
    synH,
    badgeCoords,
    relY,
    relH,
    relicCoords,
    stubY,
    statY,
    footerY,
  };
}

/**
 * Traces the outer perimeter of the ticket card with rounded corners AND true inward
 * semicircular tear-off notches along the left and right edges at y = stubY.
 */
function traceTicketCardPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  cornerR: number,
  stubY: number,
  notchR: number,
) {
  const r = Math.min(cornerR, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, stubY - notchR);
  // Right edge inward semicircle (12 o'clock -> 9 o'clock -> 6 o'clock)
  ctx.arc(x + w, stubY, notchR, -Math.PI / 2, Math.PI / 2, true);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, stubY + notchR);
  // Left edge inward semicircle (6 o'clock -> 3 o'clock -> 12 o'clock)
  ctx.arc(x, stubY, notchR, Math.PI / 2, -Math.PI / 2, true);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function clampText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

function formatDateStamp(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}.${m}.${day}`;
}

function drawPixelSprite(
  ctx: CanvasRenderingContext2D,
  spriteId: SpriteId,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const prev = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  drawSprite(ctx, spriteId, Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  ctx.imageSmoothingEnabled = prev;
}

export async function downloadRunSharePoster(
  run: RunState,
  isVictory: boolean,
  rescueMessage: string | null,
): Promise<void> {
  if (typeof document === 'undefined') return;
  if ('fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore font loading errors
    }
  }

  const activeIds = run.activeOrder.slice(0, 5);
  const activeSet = new Set(activeIds);
  const benchAndReserveIds = [
    ...run.benchOrder.filter((id) => !activeSet.has(id)),
    ...(Object.keys(run.roster) as IdolId[]).filter(
      (id) => !activeSet.has(id) && !run.benchOrder.includes(id),
    ),
  ];

  const neededSprites: SpriteId[] = [
    ...activeIds.map((id) => getIdolStageSprite(id, true, id === 'anna')),
    ...benchAndReserveIds.map((id) => getIdolAssets(id).portrait),
    ...(['princess', 'fairy', 'angel'] as Camp[]).map((camp) => getTrainingAsset(camp)),
    ...run.relicIds.map((rid) => getRelicAsset(rid)),
  ];
  await preloadSprites(neededSprites);

  const { campCounts, activeUnitIds, partialUnitIds } = computePartySynergies(
    run.activeOrder,
    run.benchOrder,
  );
  interface SynBadge {
    text: string;
    bg: string;
    border: string;
    ink: string;
    campIcon?: Camp;
  }
  const badges: SynBadge[] = [];
  for (const cs of CAMP_SYNERGIES) {
    const cnt = campCounts[cs.camp];
    if (cnt >= 2) {
      const tier = cnt >= 4 ? '4人共鸣' : '2人共鸣';
      badges.push({
        text: `${cs.label} ${tier}`,
        bg: '#fff8e6',
        border: CAMP_HEX[cs.camp],
        ink: '#241714',
        campIcon: cs.camp,
      });
    }
  }
  for (const uid of activeUnitIds) {
    const u = UNIT_SYNERGIES.find((item) => item.id === uid);
    if (u) {
      badges.push({
        text: `★ ${u.name}`,
        bg: '#fef9c3',
        border: u.accentColor,
        ink: '#713f12',
      });
    }
  }
  for (const uid of partialUnitIds) {
    const u = UNIT_SYNERGIES.find((item) => item.id === uid);
    if (u) {
      badges.push({
        text: `◐ ${u.name}`,
        bg: '#f5ede0',
        border: '#c29968',
        ink: '#563e34',
      });
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = POSTER_W;
  canvas.height = 1200;
  const measureCtx = canvas.getContext('2d');
  if (!measureCtx) return;

  measureCtx.font = `800 13.5px ${FONT_SANS}`;
  const badgeWidths = badges.map((b) => {
    const iconExtra = b.campIcon ? 26 : 0;
    return Math.min(260, Math.ceil(measureCtx.measureText(b.text).width) + 24 + iconExtra);
  });

  const layout = computeSharePosterLayout({
    benchCount: benchAndReserveIds.length,
    badgeWidths,
    relicCount: run.relicIds.length,
  });

  canvas.height = layout.posterH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const { cardX, cardY, cardW, cardH, posterH, stubY } = layout;

  // 1. Outer deep theater night backdrop
  const outerGrad = ctx.createLinearGradient(0, 0, 0, posterH);
  outerGrad.addColorStop(0, '#0e0b24');
  outerGrad.addColorStop(0.55, '#1b1132');
  outerGrad.addColorStop(1, '#261330');
  ctx.fillStyle = outerGrad;
  ctx.fillRect(0, 0, POSTER_W, posterH);

  ctx.fillStyle = 'rgba(255, 225, 90, 0.25)';
  const starCount = Math.round((posterH / 1200) * 24);
  for (let i = 0; i < starCount; i += 1) {
    const sx = ((i * 193 + 47) % (POSTER_W - 20)) + 10;
    const sy = ((i * 271 + 31) % (posterH - 20)) + 10;
    ctx.fillRect(sx, sy, 2, 2);
  }

  // 2. Main Gilded Ticket Card clipped to true inward semicircular notch path
  const notchR = 15;
  ctx.save();
  traceTicketCardPath(ctx, cardX, cardY, cardW, cardH, 20, stubY, notchR);
  ctx.clip();

  const cardGrad = ctx.createLinearGradient(0, cardY, 0, cardY + cardH);
  cardGrad.addColorStop(0, '#fffdf9');
  cardGrad.addColorStop(0.75, '#faf3e5');
  cardGrad.addColorStop(1, '#f3e5ce');
  ctx.fillStyle = cardGrad;
  ctx.fillRect(cardX, cardY, cardW, cardH);

  const segW = cardW / 3;
  ctx.fillStyle = '#ff4d94';
  ctx.fillRect(cardX, cardY, segW + 1, 9);
  ctx.fillStyle = '#4cb5ff';
  ctx.fillRect(cardX + segW, cardY, segW + 1, 9);
  ctx.fillStyle = '#ffd84d';
  ctx.fillRect(cardX + segW * 2, cardY, segW + 1, 9);
  ctx.restore();

  // Outer brass (or prismatic SSS+) frame following exact inward semicircular notches
  const gradeInfo = computeRunGrade(run, isVictory);
  const isTripleSPlus = gradeInfo.grade === 'SSS+';
  const easter = computeRunEasterBadges(run, isVictory);
  if (isTripleSPlus) {
    const rbGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
    rbGrad.addColorStop(0, '#ff4d94');
    rbGrad.addColorStop(0.25, '#ffd84d');
    rbGrad.addColorStop(0.5, '#4cb5ff');
    rbGrad.addColorStop(0.75, '#c084fc');
    rbGrad.addColorStop(1, '#ff4d94');
    ctx.strokeStyle = rbGrad;
    ctx.lineWidth = 4.5;
  } else {
    ctx.strokeStyle = '#d4972a';
    ctx.lineWidth = 3;
  }
  traceTicketCardPath(ctx, cardX, cardY, cardW, cardH, 20, stubY, notchR);
  ctx.stroke();

  // Inner subtle decorative frames split cleanly above & below the tear-off notches
  ctx.strokeStyle = 'rgba(123, 34, 54, 0.22)';
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, cardX + 9, cardY + 13, cardW - 18, stubY - cardY - 30, 12);
  ctx.stroke();
  drawRoundedRect(
    ctx,
    cardX + 9,
    stubY + 17,
    cardW - 18,
    cardY + cardH - stubY - 29,
    12,
  );
  ctx.stroke();

  // ================= BAND 1: FINALE HEADER =================
  const diffLabel =
    run.difficulty === 'million_mix' ? 'MILLION MIX · 4幕真结局' : 'NORMAL · 3幕公演';

  ctx.font = `800 14px ${FONT_SANS}`;
  const diffW = ctx.measureText(diffLabel).width + 26;
  ctx.fillStyle = run.difficulty === 'million_mix' ? '#fef08a' : '#f5ede0';
  ctx.strokeStyle = run.difficulty === 'million_mix' ? '#ca8a04' : '#a8846a';
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, 54, 54, diffW, 30, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = run.difficulty === 'million_mix' ? '#713f12' : '#4a2f26';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(diffLabel, 67, 69);

  const gradeText = `${gradeInfo.grade} · ${gradeInfo.label}`;
  const gradeW = ctx.measureText(gradeText).width + 26;
  const gradeX = 54 + diffW + 10;
  if (isTripleSPlus) {
    const pillGrad = ctx.createLinearGradient(gradeX, 54, gradeX + gradeW, 84);
    pillGrad.addColorStop(0, '#ff4d94');
    pillGrad.addColorStop(0.45, '#f59e0b');
    pillGrad.addColorStop(0.75, '#0284c7');
    pillGrad.addColorStop(1, '#9333ea');
    ctx.fillStyle = pillGrad;
    drawRoundedRect(ctx, gradeX, 54, gradeW, 30, 8);
    ctx.fill();
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
  } else {
    ctx.fillStyle = isVictory ? '#9e2144' : '#563e34';
    drawRoundedRect(ctx, gradeX, 54, gradeW, 30, 8);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
  }
  ctx.fillText(gradeText, gradeX + 13, 69);

  const headerStamps: { text: string; bg: string; border: string; ink: string; lineWidth: number }[] = [];
  if (easter.pureCamp) {
    headerStamps.push({
      text: `✦ ALL ${easter.pureCamp.toUpperCase()}`,
      bg: '#fffbeb',
      border: CAMP_HEX[easter.pureCamp],
      ink: easter.pureCamp === 'angel' ? '#a16207' : CAMP_HEX[easter.pureCamp],
      lineWidth: 2,
    });
  }
  if (easter.hasBirthdayIdol) {
    headerStamps.push({
      text: '🎂 BIRTHDAY LIVE',
      bg: '#fef3c7',
      border: '#d97706',
      ink: '#92400e',
      lineWidth: 1.8,
    });
  }
  let stampX = gradeX + gradeW + 8;
  const maxStampRight = cardX + cardW - 120;
  ctx.font = `900 12px ${FONT_SANS}`;
  for (const st of headerStamps) {
    const w = ctx.measureText(st.text).width + 20;
    if (stampX + w > maxStampRight) break;
    ctx.fillStyle = st.bg;
    ctx.strokeStyle = st.border;
    ctx.lineWidth = st.lineWidth;
    drawRoundedRect(ctx, stampX, 55, w, 28, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = st.ink;
    ctx.fillText(st.text, stampX + 10, 69);
    stampX += w + 8;
  }

  ctx.textAlign = 'right';
  ctx.font = `700 15px ${FONT_NUM}`;
  ctx.fillStyle = '#785b4d';
  ctx.fillText(formatDateStamp(), cardX + cardW - 28, 69);

  ctx.textAlign = 'center';
  ctx.font = `900 36px ${FONT_SANS}`;
  ctx.fillStyle = isVictory ? '#9e2144' : '#881337';
  const headline = isVictory ? '★ 巡演大成功 · ENCORE CLEAR! ★' : '剧场冒险暂时休止';
  ctx.fillText(headline, POSTER_W / 2, 126);

  const subtitle = rescueMessage
    ? `「${rescueMessage}」`
    : isVictory
      ? run.difficulty === 'normal'
        ? '三幕暴走剧本已平息 · 解锁 Million Mix 4 幕真结局模式'
        : '全四幕时空裂隙制霸 · 765 剧场奏响终演华章'
      : '重整阵容与共鸣节奏，再次登上星光舞台吧！';
  ctx.font = `600 17px ${FONT_SANS}`;
  ctx.fillStyle = '#563e34';
  ctx.fillText(clampText(ctx, subtitle, 760), POSTER_W / 2, 168);

  // ================= BAND 2: SPOTLIGHT STAGE SHOWCASE =================
  const { stageY, stageH, ribbonY, benchCoords } = layout;

  ctx.save();
  drawRoundedRect(ctx, STAGE_X, stageY, STAGE_W, stageH, 16);
  ctx.clip();

  const stageBg = ctx.createLinearGradient(0, stageY, 0, stageY + stageH);
  stageBg.addColorStop(0, '#13102c');
  stageBg.addColorStop(0.7, '#221740');
  stageBg.addColorStop(1, '#2d1633');
  ctx.fillStyle = stageBg;
  ctx.fillRect(STAGE_X, stageY, STAGE_W, stageH);

  ctx.fillStyle = 'rgba(130, 22, 54, 0.52)';
  ctx.beginPath();
  ctx.moveTo(STAGE_X, stageY);
  ctx.lineTo(STAGE_X + 74, stageY);
  ctx.quadraticCurveTo(STAGE_X + 34, stageY + 140, STAGE_X + 54, stageY + stageH);
  ctx.lineTo(STAGE_X, stageY + stageH);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(STAGE_X + STAGE_W, stageY);
  ctx.lineTo(STAGE_X + STAGE_W - 74, stageY);
  ctx.quadraticCurveTo(
    STAGE_X + STAGE_W - 34,
    stageY + 140,
    STAGE_X + STAGE_W - 54,
    stageY + stageH,
  );
  ctx.lineTo(STAGE_X + STAGE_W, stageY + stageH);
  ctx.closePath();
  ctx.fill();

  const deckY = stageY + 236;
  const deckGrad = ctx.createLinearGradient(0, deckY, 0, stageY + stageH);
  deckGrad.addColorStop(0, '#3a2235');
  deckGrad.addColorStop(1, '#190f24');
  ctx.fillStyle = deckGrad;
  ctx.fillRect(STAGE_X, deckY, STAGE_W, stageY + stageH - deckY);

  ctx.strokeStyle = 'rgba(255, 225, 90, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(STAGE_X, deckY);
  ctx.lineTo(STAGE_X + STAGE_W, deckY);
  ctx.stroke();

  const count = Math.max(1, activeIds.length);
  const slotSpan = Math.min(150, (STAGE_W - 60) / count);
  const startCx = STAGE_X + STAGE_W / 2 - ((count - 1) * slotSpan) / 2;

  activeIds.forEach((id, idx) => {
    const cx = startCx + idx * slotSpan;
    const idolCfg = IDOL_MAP[id];
    const entry = run.roster[id];
    const campCol = CAMP_HEX[idolCfg.camp];

    const cone = ctx.createRadialGradient(cx, stageY + 130, 8, cx, stageY + 150, 108);
    cone.addColorStop(0, `${campCol}44`);
    cone.addColorStop(0.6, `${campCol}18`);
    cone.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cone;
    ctx.fillRect(cx - 110, stageY, 220, 250);

    ctx.fillStyle = `${campCol}33`;
    ctx.strokeStyle = campCol;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(cx, stageY + 216, 48, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    drawPixelSprite(ctx, getIdolStageSprite(id, true, id === 'anna'), cx - 58, stageY + 98, 116, 116);

    const starsStr = '★'.repeat(entry?.stars ?? 1);
    ctx.font = `900 15px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe15a';
    ctx.fillText(starsStr, cx, stageY + 86);

    const pillW = 122;
    const pillH = 28;
    ctx.fillStyle = 'rgba(13, 10, 32, 0.86)';
    ctx.strokeStyle = campCol;
    ctx.lineWidth = 1.5;
    drawRoundedRect(ctx, cx - pillW / 2, stageY + 234, pillW, pillH, 7);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = SPEC_HEX[idolCfg.specialty];
    drawRoundedRect(ctx, cx - pillW / 2 + 6, stageY + 240, 26, 16, 4);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 10.5px ${FONT_NUM}`;
    ctx.fillText(SPEC_SHORT[idolCfg.specialty], cx - pillW / 2 + 19, stageY + 248);

    ctx.fillStyle = '#f8fafc';
    ctx.font = `800 13.5px ${FONT_SANS}`;
    ctx.textAlign = 'left';
    ctx.fillText(clampText(ctx, idolCfg.name, 78), cx - pillW / 2 + 37, stageY + 249);
  });

  ctx.fillStyle = 'rgba(255, 225, 90, 0.85)';
  ctx.font = `800 12px ${FONT_DISPLAY}`;
  ctx.textAlign = 'left';
  ctx.fillText(`MAIN CAST · 前排主力 (${activeIds.length})`, STAGE_X + 18, stageY + 24);

  ctx.fillStyle = 'rgba(9, 7, 22, 0.72)';
  ctx.fillRect(STAGE_X, ribbonY, STAGE_W, stageY + stageH - ribbonY);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(STAGE_X, ribbonY);
  ctx.lineTo(STAGE_X + STAGE_W, ribbonY);
  ctx.stroke();

  ctx.fillStyle = '#d6ccff';
  ctx.font = `800 13px ${FONT_SANS}`;
  ctx.textAlign = 'left';
  ctx.fillText(`后援与随行伙伴 (${benchAndReserveIds.length})`, STAGE_X + 18, ribbonY + 40);

  if (benchAndReserveIds.length === 0) {
    ctx.fillStyle = 'rgba(200, 206, 255, 0.58)';
    ctx.font = `600 13px ${FONT_SANS}`;
    ctx.fillText('精锐单排直通 · 无替补成员', STAGE_X + 205, ribbonY + 40);
  } else {
    benchAndReserveIds.forEach((bid, idx) => {
      const coord = benchCoords[idx];
      const bCfg = IDOL_MAP[bid];
      const bEntry = run.roster[bid];
      const { x: bx, y: by, w: chipSize } = coord;

      ctx.fillStyle = '#f5e6cc';
      ctx.strokeStyle = CAMP_HEX[bCfg.camp];
      ctx.lineWidth = 2;
      drawRoundedRect(ctx, bx, by, chipSize, chipSize, 8);
      ctx.fill();
      ctx.stroke();

      drawPixelSprite(ctx, getIdolAssets(bid).portrait, bx + 2, by + 2, chipSize - 4, chipSize - 4);

      ctx.fillStyle = 'rgba(12, 10, 28, 0.88)';
      drawRoundedRect(ctx, bx + chipSize - 24, by + chipSize - 16, 24, 16, 4);
      ctx.fill();
      ctx.fillStyle = '#ffe15a';
      ctx.font = `900 10px ${FONT_NUM}`;
      ctx.textAlign = 'center';
      ctx.fillText(`★${bEntry?.stars ?? 1}`, bx + chipSize - 12, by + chipSize - 8);
    });
  }

  ctx.restore();

  ctx.strokeStyle = '#d4972a';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, STAGE_X, stageY, STAGE_W, stageH, 16);
  ctx.stroke();

  // ================= BAND 3: ALL SYNERGIES & ALL RELICS =================
  const { synY, synH, badgeCoords, relY, relH, relicCoords } = layout;

  ctx.fillStyle = 'rgba(255, 253, 249, 0.84)';
  ctx.strokeStyle = 'rgba(74, 47, 38, 0.22)';
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, SYN_X, synY, SYN_W, synH, 12);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.font = `900 15px ${FONT_SANS}`;
  ctx.fillStyle = '#241714';
  ctx.fillText(
    `激活羁绊与阵营共鸣 · 组合 ${activeUnitIds.length}/${UNIT_SYNERGIES.length}`,
    SYN_X + 16,
    synY + 24,
  );

  if (badges.length === 0) {
    ctx.font = `600 14px ${FONT_SANS}`;
    ctx.fillStyle = '#785b4d';
    ctx.fillText('本局未激活完整阵营或组合羁绊', SYN_X + 16, synY + 74);
  } else {
    badges.forEach((b, idx) => {
      const { x: bx, y: by, w: bw, h: rowH } = badgeCoords[idx];
      const iconExtra = b.campIcon ? 26 : 0;

      ctx.fillStyle = b.bg;
      ctx.strokeStyle = b.border;
      ctx.lineWidth = 1.8;
      drawRoundedRect(ctx, bx, by, bw, rowH, 8);
      ctx.fill();
      ctx.stroke();

      if (b.campIcon) {
        drawPixelSprite(ctx, getTrainingAsset(b.campIcon), bx + 8, by + 6, 24, 24);
      }
      ctx.font = `800 13.5px ${FONT_SANS}`;
      ctx.fillStyle = b.ink;
      ctx.textAlign = 'left';
      ctx.fillText(
        clampText(ctx, b.text, bw - 18 - iconExtra),
        bx + 12 + iconExtra,
        by + rowH / 2,
      );
    });
  }

  ctx.fillStyle = 'rgba(255, 253, 249, 0.84)';
  ctx.strokeStyle = 'rgba(74, 47, 38, 0.22)';
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, REL_X, relY, REL_W, relH, 12);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.font = `900 15px ${FONT_SANS}`;
  ctx.fillStyle = '#241714';
  ctx.fillText(`剧场遗物陈列 (${run.relicIds.length} 件)`, REL_X + 16, relY + 24);

  if (run.relicIds.length === 0) {
    ctx.font = `600 14px ${FONT_SANS}`;
    ctx.fillStyle = '#785b4d';
    ctx.fillText('本局未获取任何剧场遗物', REL_X + 16, relY + 76);
  } else {
    run.relicIds.forEach((rid, idx) => {
      const { x: tx, y: ty, w: tileSize } = relicCoords[idx];
      const rel = RELIC_MAP[rid];
      const borderCol = rel?.hidden
        ? '#eab308'
        : rel?.rarity === 'rare'
          ? '#d97706'
          : rel?.rarity === 'cursed'
            ? '#e11d48'
            : '#8c6b53';

      ctx.fillStyle = rel?.hidden ? '#fefce8' : '#fff8eb';
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = rel?.rarity === 'rare' || rel?.rarity === 'cursed' || rel?.hidden ? 2.4 : 1.5;
      drawRoundedRect(ctx, tx, ty, tileSize, tileSize, 9);
      ctx.fill();
      ctx.stroke();

      const pad = 7;
      drawPixelSprite(
        ctx,
        getRelicAsset(rid),
        tx + pad,
        ty + pad,
        tileSize - pad * 2,
        tileSize - pad * 2,
      );
    });
  }

  // ================= BAND 4: PERFORATED TICKET STUB =================
  ctx.save();
  ctx.setLineDash([8, 6]);
  ctx.strokeStyle = '#c48f38';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cardX + notchR + 8, stubY);
  ctx.lineTo(cardX + cardW - notchR - 8, stubY);
  ctx.stroke();
  ctx.restore();

  const statItems = [
    { label: '抵达幕数', val: `Act ${run.act}` },
    { label: '获胜场次', val: String(run.stats.battlesWon) },
    { label: '总计回合', val: String(run.stats.totalTurns) },
    { label: '旋律共鸣', val: String(run.stats.resonancesTriggered) },
    { label: '必杀释放', val: String(run.stats.ultimatesUsed) },
  ];
  const statGap = 12;
  const statW = (792 - statGap * 4) / 5;
  const statY = layout.statY;
  const statH = 92;

  statItems.forEach((item, idx) => {
    const sx = 54 + idx * (statW + statGap);
    ctx.fillStyle = '#fffdf9';
    ctx.strokeStyle = 'rgba(74, 47, 38, 0.2)';
    ctx.lineWidth = 1.5;
    drawRoundedRect(ctx, sx, statY, statW, statH, 10);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = `900 26px ${FONT_NUM}`;
    ctx.fillStyle = '#ad2254';
    ctx.fillText(item.val, sx + statW / 2, statY + 38);

    ctx.font = `700 13px ${FONT_SANS}`;
    ctx.fillStyle = '#785b4d';
    ctx.fillText(item.label, sx + statW / 2, statY + 70);
  });

  // Brand footer (NO Seed)
  const { footerY } = layout;
  ctx.save();
  ctx.translate(68, footerY);
  ctx.fillStyle = '#ff4d94';
  ctx.beginPath();
  ctx.moveTo(-12, 0);
  ctx.lineTo(-6, -7);
  ctx.lineTo(0, 0);
  ctx.lineTo(-6, 7);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#4cb5ff';
  ctx.beginPath();
  ctx.moveTo(12, 0);
  ctx.lineTo(6, -7);
  ctx.lineTo(0, 0);
  ctx.lineTo(6, 7);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ffd84d';
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(7, 0);
  ctx.lineTo(0, 10);
  ctx.lineTo(-7, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.textAlign = 'left';
  ctx.font = `900 22px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#9e2144';
  ctx.fillText('MILLION ENCORE!', 92, footerY - 2);

  ctx.font = `700 13px ${FONT_SANS}`;
  ctx.fillStyle = '#785b4d';
  ctx.fillText('765 剧场异世界回合制冒险 Roguelike', 320, footerY);

  ctx.textAlign = 'right';
  ctx.font = `800 12.5px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#9a5b06';
  ctx.fillText('765PRO FINALE TICKET', cardX + cardW - 28, footerY);

  drawRoundedRect(ctx, REL_X, footerY + 21, REL_W, 26, 7);
  ctx.fillStyle = 'rgba(255, 253, 249, 0.76)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(196, 143, 56, 0.45)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.font = `700 12.5px ${FONT_NUM}`;
  ctx.fillStyle = '#9e2144';
  ctx.fillText(clampText(ctx, ABOUT_CONFIG.publicUrl, REL_W - 40), POSTER_W / 2, footerY + 34);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png'),
  );
  if (!blob) return;

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const stamp = formatDateStamp().replace(/\./g, '');
  link.href = url;
  link.download = `MILLION-ENCORE-${isVictory ? 'CLEAR' : 'RUN'}-${stamp}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
