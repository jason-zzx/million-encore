import { useEffect, useLayoutEffect, useRef, type MouseEvent, type PointerEvent } from 'react';
import { getEnemyAsset, getIdolAssets, getIdolStageSprite } from '../data/assetManifest';
import type { SpriteId } from '../data/atlasManifest.generated';
import { IDOL_MAP } from '../data/idols';
import { audioEngine } from '../engine/audioEngine';
import { getBossPhaseDmgMult } from '../engine/battleEngine';
import type {
  BattleEnemyState,
  BattleEvent,
  BattleState,
  EnemyId,
  IdolId,
  SpeedMode,
  VfxKind,
} from '../types/game';
import { drawSprite, preloadSprites } from '../utils/atlasRuntime';
import { getCanvasHpTextColor, getHpBarColor } from '../utils/hpColor';
import { useLongPress } from '../utils/longPress';

interface BattleCanvasProps {
  battle: BattleState;
  biomeKey: 'courtyard' | 'tokusatsu' | 'castle' | 'rift';
  selectedIdolId: IdolId;
  reorderSourceId?: IdolId | null;
  speed: SpeedMode;
  onSelectIdol: (idolId: IdolId) => void;
  onSelectEnemy: (enemyUid: string) => void;
  onInspectIdol?: (idolId: IdolId) => void;
  onInspectEnemy?: (enemyId: EnemyId, liveEnemy?: BattleEnemyState) => void;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  big?: boolean;
  life: number;
  maxLife: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

interface VfxEffect {
  kind: VfxKind;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  life: number;
  maxLife: number;
  crit?: boolean;
}

interface OverheadBubble {
  entityKey: string;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface BuffAuraState {
  life: number;
  maxLife: number;
  color: string;
  kind: 'buff' | 'heal' | 'shield';
}

interface ResonanceSplash {
  type: 'vo3' | 'da3' | 'vi3' | 'trinity' | 'jam';
  title: string;
  subtitle: string;
  color: string;
  life: number;
  maxLife: number;
}

interface PendingQueuedEvent {
  ev: BattleEvent;
  delayLeft: number;
}

interface EnemyBox {
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
  uid: string;
}

export function BattleCanvas({
  battle,
  biomeKey,
  selectedIdolId,
  reorderSourceId = null,
  speed,
  onSelectIdol,
  onSelectEnemy,
  onInspectIdol,
  onInspectEnemy,
}: BattleCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const longPress = useLongPress();
  const idolBoundsRef = useRef<
    { x: number; y: number; w: number; h: number; cx: number; cy: number; idolId: IdolId }[]
  >([]);
  const lastKnownIdolBoundsRef = useRef<
    Map<IdolId, { x: number; y: number; w: number; h: number; cx: number; cy: number; idolId: IdolId }>
  >(new Map());
  const enemyBoundsRef = useRef<EnemyBox[]>([]);
  const lastKnownEnemyBoundsRef = useRef<Map<string, EnemyBox>>(new Map());
  const enemyDeathFadeRef = useRef<Map<string, number>>(new Map());
  const prevEnemyHpRef = useRef<Map<string, number>>(new Map());

  const floatingRef = useRef<FloatingText[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const vfxRef = useRef<VfxEffect[]>([]);
  const bubblesRef = useRef<OverheadBubble[]>([]);
  const attackLungeRef = useRef<Map<IdolId, number>>(new Map());
  const buffAuraRef = useRef<Map<IdolId, BuffAuraState>>(new Map());
  const koAnimRef = useRef<
    Map<
      IdolId,
      {
        idolId: IdolId;
        vividOn: boolean;
        cx: number;
        baseY: number;
        size: number;
        life: number;
        maxLife: number;
      }
    >
  >(new Map());
  const lastVividOnRef = useRef<Map<IdolId, boolean>>(new Map());
  const swapEntranceRef = useRef<Map<IdolId, { delay: number; life: number; maxLife: number }>>(new Map());
  const enemyHitRef = useRef<Map<string, number>>(new Map());
  const enemyLungeRef = useRef<Map<string, number>>(new Map());
  const resonanceSplashRef = useRef<ResonanceSplash | null>(null);
  const pendingEventsRef = useRef<PendingQueuedEvent[]>([]);
  const shakeRef = useRef<number>(0);

  const lastBattleIdRef = useRef<string>('');
  const lastProcessedSeqRef = useRef<number>(0);

  const stateRef = useRef({ battle, biomeKey, selectedIdolId, reorderSourceId, speed });
  stateRef.current = { battle, biomeKey, selectedIdolId, reorderSourceId, speed };

  // Reset VFX/sequence tracking whenever a new battle starts
  if (lastBattleIdRef.current !== battle.battleId) {
    lastBattleIdRef.current = battle.battleId;
    lastProcessedSeqRef.current = 0;
    floatingRef.current = [];
    particlesRef.current = [];
    vfxRef.current = [];
    bubblesRef.current = [];
    attackLungeRef.current.clear();
    buffAuraRef.current.clear();
    koAnimRef.current.clear();
    lastVividOnRef.current.clear();
    swapEntranceRef.current.clear();
    lastKnownIdolBoundsRef.current.clear();
    enemyHitRef.current.clear();
    enemyLungeRef.current.clear();
    lastKnownEnemyBoundsRef.current.clear();
    enemyDeathFadeRef.current.clear();
    prevEnemyHpRef.current = new Map(battle.enemies.filter((e) => e.hp > 0).map((e) => [e.uid, e.hp]));
    resonanceSplashRef.current = null;
    pendingEventsRef.current = [];
    shakeRef.current = 0;
  }

  // Preload atlas pages cleanly (including bench & Anna OFF/ON sprites so form switches render immediately)
  useEffect(() => {
    const spriteIds: SpriteId[] = [];
    for (const a of [...battle.active, ...battle.bench]) {
      lastVividOnRef.current.set(a.id, a.vividOn);
      const assets = getIdolAssets(a.id);
      spriteIds.push(assets.stageIdle, assets.stageAppeal);
      if (assets.stageOnIdle) spriteIds.push(assets.stageOnIdle);
      if (assets.stageOnAppeal) spriteIds.push(assets.stageOnAppeal);
    }
    for (const e of battle.enemies) {
      spriteIds.push(getEnemyAsset(e.configId));
    }
    void preloadSprites(spriteIds);
  }, [battle.active, battle.bench, battle.enemies]);

  // Enqueue newly emitted BattleEvents synchronously on commit before any RAF reads updated state
  useLayoutEffect(() => {
    const newEvents = battle.events.filter((ev) => ev.id > lastProcessedSeqRef.current);
    if (newEvents.length === 0) return;
    lastProcessedSeqRef.current = newEvents[newEvents.length - 1].id;

    for (const ev of newEvents) {
      const grp = ev.delayGroup ?? 0;
      const delay = grp === 0 ? 0 : (grp * 0.62) / stateRef.current.speed;
      pendingEventsRef.current.push({ ev, delayLeft: delay });
    }
  }, [battle.events]);

  // Single-mount 60fps arena loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = 640;
    let height = 340;
    let lastBW = 0;
    let lastBH = 0;
    let animTime = 0;
    let lastNow = performance.now();

    const dispatchBattleEvent = (ev: BattleEvent) => {
      if (ev.kind === 'bubble') {
        const entityKey = ev.actorId ?? ev.sourceEnemyUid;
        if (entityKey) {
          bubblesRef.current = [
            ...bubblesRef.current.filter((b) => b.entityKey !== entityKey),
            { entityKey, text: ev.text, color: ev.color, life: 155, maxLife: 155 },
          ];
        }
        return;
      }

      const actorBox = ev.actorId
        ? idolBoundsRef.current.find((b) => b.idolId === ev.actorId) ??
          lastKnownIdolBoundsRef.current.get(ev.actorId)
        : undefined;
      // Fallback to lastKnownEnemyBoundsRef ensures killing blows ALWAYS spawn hit VFX & numbers!
      const targetEnemyBox = ev.targetEnemyUid
        ? enemyBoundsRef.current.find((b) => b.uid === ev.targetEnemyUid) ??
          lastKnownEnemyBoundsRef.current.get(ev.targetEnemyUid)
        : undefined;
      const sourceEnemyBox = ev.sourceEnemyUid
        ? enemyBoundsRef.current.find((b) => b.uid === ev.sourceEnemyUid) ??
          lastKnownEnemyBoundsRef.current.get(ev.sourceEnemyUid)
        : undefined;
      const targetIdolBox = ev.targetIdolId
        ? idolBoundsRef.current.find((b) => b.idolId === ev.targetIdolId) ??
          lastKnownIdolBoundsRef.current.get(ev.targetIdolId)
        : undefined;

      if (ev.subtitle === 'lucky') {
        audioEngine.playLuckyTrigger();
        const anchorX = targetEnemyBox?.cx ?? targetIdolBox?.cx ?? width * 0.5;
        const anchorY = targetEnemyBox?.y ?? targetIdolBox?.y ?? height * 0.35;
        floatingRef.current.push({
          x: anchorX,
          y: Math.max(24, anchorY - 10),
          text: ev.text,
          color: '#ffe15a',
          big: true,
          life: 105,
          maxLife: 105,
        });
        for (let p = 0; p < 16; p += 1) {
          const ang = (Math.PI * 2 * p) / 16;
          const spd = 1.4 + Math.random() * 2.0;
          particlesRef.current.push({
            x: anchorX,
            y: anchorY + 18,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - 0.8,
            color: p % 2 === 0 ? '#ffe15a' : '#ffffff',
            size: 4,
            life: 44,
            maxLife: 44,
          });
        }
        return;
      }

      // KO collapse animation for defeated idol
      if (ev.kind === 'ko' && ev.targetIdolId) {
        audioEngine.playCombatSfx('ko');
        const koBox = targetIdolBox ?? idolBoundsRef.current[0];
        if (koBox) {
          koAnimRef.current.set(ev.targetIdolId, {
            idolId: ev.targetIdolId,
            vividOn: lastVividOnRef.current.get(ev.targetIdolId) ?? false,
            cx: koBox.cx,
            baseY: koBox.y + koBox.w,
            size: koBox.w,
            life: 46,
            maxLife: 46,
          });
          shakeRef.current = Math.max(shakeRef.current, 0.95);
          for (let p = 0; p < 16; p += 1) {
            const ang = (Math.PI * 2 * p) / 16;
            const spd = 1.2 + Math.random() * 2.1;
            particlesRef.current.push({
              x: koBox.cx,
              y: koBox.cy,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd - 0.8,
              color: p % 2 === 0 ? '#ff4d6d' : '#ffffff',
              size: 4,
              life: 36,
              maxLife: 36,
            });
          }
          floatingRef.current.push({
            x: koBox.cx,
            y: koBox.y + 4,
            text: '体力耗尽!',
            color: '#ff4d6d',
            big: true,
            life: 84,
            maxLife: 84,
          });
        }
        return;
      }

      // Bench swap-in / reposition entrance dash
      if (ev.kind === 'swap' && ev.targetIdolId) {
        audioEngine.playCombatSfx('swap');
        const hasPendingKo = koAnimRef.current.size > 0;
        swapEntranceRef.current.set(ev.targetIdolId, {
          delay: hasPendingKo ? 16 : 0,
          life: 30,
          maxLife: 30,
        });
        buffAuraRef.current.set(ev.targetIdolId, {
          life: 52,
          maxLife: 52,
          color: ev.color,
          kind: 'buff',
        });
        if (targetIdolBox) {
          floatingRef.current.push({
            x: targetIdolBox.cx,
            y: targetIdolBox.y + 2,
            text: ev.text,
            color: ev.color,
            life: 76,
            maxLife: 76,
          });
        }
        return;
      }

      // Resonance splash & full-arena wave
      if (
        ev.resonanceType &&
        (ev.kind === 'resonance' || ev.kind === 'interrupt' || ev.resonanceType === 'jam')
      ) {
        audioEngine.playResonanceSfx(ev.resonanceType, ev.kind === 'interrupt');
        const subMap: Record<NonNullable<BattleEvent['resonanceType']>, string> = {
          vo3: '全体敌人穿透伤害 & 2回合破甲！',
          da3: '回复 +2 AP & 赋予前卫灵巧闪避！',
          vi3: '全队护盾强化 & +35% Encore 充能！',
          trinity:
            ev.kind === 'interrupt'
              ? 'BREAK!! 打断敌方蓄力 & 全体虚弱！'
              : '全敌重创 & 陷入2回合虚弱！',
          jam: '杂音格干扰了本次共鸣…',
        };
        resonanceSplashRef.current = {
          type: ev.resonanceType,
          title: ev.text,
          subtitle: ev.subtitle ?? subMap[ev.resonanceType],
          color: ev.color,
          life: 108,
          maxLife: 108,
        };
        shakeRef.current = Math.max(shakeRef.current, ev.resonanceType === 'jam' ? 0.5 : 1.0);
        vfxRef.current.push({
          kind: 'resonance',
          x1: 0,
          y1: height * 0.45,
          x2: width,
          y2: height * 0.45,
          color: ev.color,
          life: 52,
          maxLife: 52,
        });
        for (let p = 0; p < 28; p += 1) {
          const ang = (Math.PI * 2 * p) / 28;
          const spd = 1.8 + Math.random() * 2.4;
          particlesRef.current.push({
            x: width * 0.5,
            y: height * 0.36,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd * 0.65,
            color: p % 2 === 0 ? '#ffffff' : ev.color,
            size: p % 3 === 0 ? 5 : 3,
            life: 48,
            maxLife: 48,
          });
        }
        return;
      }

      // Enemy attacks & actions
      if (ev.sourceEnemyUid) {
        if (ev.kind === 'status' && ev.text.includes('灵巧闪避')) {
          audioEngine.playCombatSfx('evade');
        } else if (ev.kind === 'damage' && ev.targetIdolId) {
          audioEngine.playCombatSfx(ev.text === '护盾格挡' ? 'shield_block' : 'enemy_hit');
        } else if (ev.kind === 'shield') {
          audioEngine.playCombatSfx('shield_gain');
        } else if (ev.kind === 'status' && ev.vfx === 'buff') {
          audioEngine.playCombatSfx('buff');
        }
        if (ev.vfx === 'enemy_attack' || ev.vfx === 'enemy_aoe') {
          enemyLungeRef.current.set(ev.sourceEnemyUid, 1.0);
          shakeRef.current = Math.max(
            shakeRef.current,
            ev.vfx === 'enemy_aoe' || ev.kind === 'damage' ? 0.9 : 0.45,
          );
          if (sourceEnemyBox && targetIdolBox) {
            vfxRef.current.push({
              kind: ev.vfx,
              x1: sourceEnemyBox.cx,
              y1: sourceEnemyBox.cy,
              x2: targetIdolBox.cx,
              y2: targetIdolBox.cy,
              color: '#ff4d6d',
              life: 32,
              maxLife: 32,
            });
          }
          if (ev.kind === 'status' && ev.targetIdolId && targetIdolBox) {
            buffAuraRef.current.set(ev.targetIdolId, {
              life: 44,
              maxLife: 44,
              color: ev.color,
              kind: 'buff',
            });
          }
        }
      }

      // Idol offensive attack against enemy -> ONLY offensive attacks lunge forward
      if (ev.targetEnemyUid && targetEnemyBox) {
        const numericAmt = parseInt(ev.text.replace(/\D/g, ''), 10) || 0;
        const isBig = ev.text.includes('暴击') || numericAmt >= 80;
        const vfxKind = ev.vfx ?? 'slash';
        audioEngine.playCombatSfx(
          vfxKind === 'beam' ? 'beam' : vfxKind === 'aoe' ? 'aoe' : 'slash',
          { crit: isBig },
        );

        if (ev.kind === 'damage' && ev.actorId) {
          attackLungeRef.current.set(ev.actorId, 1.0);
        }
        enemyHitRef.current.set(ev.targetEnemyUid, 1.0);
        shakeRef.current = Math.max(shakeRef.current, isBig ? 0.78 : 0.55);

        vfxRef.current.push({
          kind: vfxKind,
          x1: actorBox?.cx ?? width * 0.32,
          y1: actorBox?.cy ?? height * 0.5,
          x2: targetEnemyBox.cx,
          y2: targetEnemyBox.cy,
          color: ev.color,
          life: 36,
          maxLife: 36,
          crit: isBig,
        });

        floatingRef.current.push({
          x: targetEnemyBox.cx + (Math.random() * 18 - 9),
          y: targetEnemyBox.y + 8,
          text: ev.text,
          color: ev.color,
          big: isBig,
          life: isBig ? 94 : 74,
          maxLife: isBig ? 94 : 74,
        });

        for (let p = 0; p < (isBig ? 18 : 11); p += 1) {
          const ang = (Math.PI * 2 * p) / (isBig ? 18 : 11) + Math.random() * 0.3;
          const spd = 1.1 + Math.random() * 2.2;
          particlesRef.current.push({
            x: targetEnemyBox.cx,
            y: targetEnemyBox.cy,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - 0.7,
            color: p % 2 === 0 ? '#ffffff' : ev.color,
            size: p % 3 === 0 ? 4 : 3,
            life: 38,
            maxLife: 38,
          });
        }
        return;
      }

      // Heal / Shield / Buff aura on idol(s) -> NEVER triggers forward attack lunge!
      if (ev.vfx === 'heal' || ev.vfx === 'shield' || ev.vfx === 'buff') {
        audioEngine.playCombatSfx(
          ev.vfx === 'heal' ? 'heal' : ev.vfx === 'shield' ? 'shield_gain' : 'buff',
        );
        const targets = targetIdolBox
          ? [targetIdolBox]
          : ev.sourceEnemyUid
            ? []
            : idolBoundsRef.current;

        for (const tb of targets) {
          buffAuraRef.current.set(tb.idolId, {
            life: 54,
            maxLife: 54,
            color: ev.color,
            kind: ev.vfx,
          });
          vfxRef.current.push({
            kind: ev.vfx,
            x1: tb.cx,
            y1: tb.cy,
            x2: tb.cx,
            y2: tb.cy,
            color: ev.color,
            life: 42,
            maxLife: 42,
          });
        }

        const anchor =
          targetIdolBox ??
          sourceEnemyBox ??
          actorBox ??
          (idolBoundsRef.current[Math.floor(idolBoundsRef.current.length / 2)] || undefined);
        if (anchor) {
          floatingRef.current.push({
            x: anchor.cx,
            y: anchor.y + 4,
            text: ev.text,
            color: ev.color,
            life: 72,
            maxLife: 72,
          });
        }
        return;
      }

      if (ev.targetIdolId && targetIdolBox) {
        floatingRef.current.push({
          x: targetIdolBox.cx,
          y: targetIdolBox.y + 4,
          text: ev.text,
          color: ev.color,
          life: 72,
          maxLife: 72,
        });
      }
    };

    const syncSize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const nw = Math.max(240, Math.floor(rect.width));
      const nh = Math.max(170, Math.floor(rect.height));
      const bw = Math.floor(nw * dpr);
      const bh = Math.floor(nh * dpr);
      width = nw;
      height = nh;
      if (bw !== lastBW || bh !== lastBH) {
        canvas.width = bw;
        canvas.height = bh;
        lastBW = bw;
        lastBH = bh;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;
    };

    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(canvas);

    const drawArenaBackdrop = (t: number, biome: BattleCanvasProps['biomeKey'], floorTop: number) => {
      const sky = ctx.createLinearGradient(0, 0, 0, height);
      if (biome === 'courtyard') {
        sky.addColorStop(0, '#120e28');
        sky.addColorStop(0.65, '#251e4d');
        sky.addColorStop(1, '#141029');
      } else if (biome === 'tokusatsu') {
        sky.addColorStop(0, '#070c22');
        sky.addColorStop(0.65, '#13224a');
        sky.addColorStop(1, '#080e20');
      } else if (biome === 'castle') {
        sky.addColorStop(0, '#1c0818');
        sky.addColorStop(0.65, '#34122a');
        sky.addColorStop(1, '#140712');
      } else {
        sky.addColorStop(0, '#09061d');
        sky.addColorStop(0.65, '#221252');
        sky.addColorStop(1, '#0b061f');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);

      for (let i = 0; i < 24; i += 1) {
        const sx = Math.floor((((i * 43) % 100) / 100) * width);
        const sy = Math.floor((((i * 23) % 58) / 100) * height);
        const alpha = 0.2 + 0.35 * Math.abs(Math.sin(t * 1.6 + i));
        ctx.fillStyle = `rgba(240, 244, 255, ${alpha.toFixed(2)})`;
        ctx.fillRect(sx, sy, i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1);
      }

      if (biome === 'courtyard') {
        ctx.fillStyle = '#4a1830';
        ctx.fillRect(0, 0, 22, floorTop);
        ctx.fillRect(width - 22, 0, 22, floorTop);
        ctx.fillStyle = '#752344';
        ctx.fillRect(22, 0, 6, floorTop);
        ctx.fillRect(width - 28, 0, 6, floorTop);

        const flags = ['#ff4d94', '#ffd84d', '#4cb5ff'];
        for (let fx = 34; fx < width - 40; fx += 24) {
          const sag = Math.sin((fx / width) * Math.PI) * 14;
          ctx.fillStyle = flags[Math.floor(fx / 24) % flags.length];
          ctx.beginPath();
          ctx.moveTo(fx, 10 + sag);
          ctx.lineTo(fx + 14, 10 + sag);
          ctx.lineTo(fx + 7, 22 + sag);
          ctx.closePath();
          ctx.fill();
        }
      } else if (biome === 'tokusatsu') {
        const bWidths = [38, 52, 32, 60, 44, 50, 36];
        let bx = 0;
        let idx = 0;
        while (bx < width) {
          const bw = bWidths[idx % bWidths.length];
          const bh = 48 + ((idx * 37) % 62);
          ctx.fillStyle = '#0c1533';
          ctx.fillRect(bx, floorTop - bh, bw - 2, bh);
          ctx.fillStyle = idx % 2 === 0 ? 'rgba(76, 181, 255, 0.3)' : 'rgba(255, 77, 148, 0.25)';
          for (let wy = floorTop - bh + 8; wy < floorTop - 8; wy += 10) {
            ctx.fillRect(bx + 6, wy, bw - 14, 3);
          }
          bx += bw;
          idx += 1;
        }
        for (let s = 0; s < 2; s += 1) {
          const ox = width * (s === 0 ? 0.25 : 0.75);
          const sway = Math.sin(t * 0.8 + s * 2) * 70;
          ctx.fillStyle = s === 0 ? 'rgba(76, 181, 255, 0.1)' : 'rgba(255, 216, 77, 0.1)';
          ctx.beginPath();
          ctx.moveTo(ox - 12, floorTop);
          ctx.lineTo(ox + 12, floorTop);
          ctx.lineTo(ox + sway + 65, 0);
          ctx.lineTo(ox + sway - 65, 0);
          ctx.closePath();
          ctx.fill();
        }
      } else if (biome === 'castle') {
        ctx.fillStyle = 'rgba(255, 86, 118, 0.22)';
        ctx.beginPath();
        ctx.arc(width * 0.52, height * 0.24, 46, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ff6b8b';
        ctx.beginPath();
        ctx.arc(width * 0.52, height * 0.24, 32, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#230b1f';
        ctx.fillRect(0, floorTop - 26, width, 26);
        for (let mx = 0; mx < width; mx += 36) {
          ctx.fillRect(mx, floorTop - 38, 18, 12);
        }
      } else {
        ctx.strokeStyle = 'rgba(182, 118, 255, 0.25)';
        ctx.lineWidth = 2;
        for (let r = 0; r < 3; r += 1) {
          const rad = 42 + r * 36 + Math.sin(t * 1.5 + r) * 6;
          ctx.beginPath();
          ctx.ellipse(width * 0.5, height * 0.34, rad * 1.7, rad * 0.65, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      const floorGrad = ctx.createLinearGradient(0, floorTop, 0, height);
      if (biome === 'courtyard') {
        floorGrad.addColorStop(0, '#2a2248');
        floorGrad.addColorStop(1, '#120e24');
      } else if (biome === 'castle') {
        floorGrad.addColorStop(0, '#2b1228');
        floorGrad.addColorStop(1, '#110612');
      } else {
        floorGrad.addColorStop(0, '#1a1b42');
        floorGrad.addColorStop(1, '#09091c');
      }
      ctx.fillStyle = floorGrad;
      ctx.fillRect(0, floorTop, width, height - floorTop);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.fillRect(0, floorTop, width, 1);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.lineWidth = 1;
      for (let g = 1; g < 7; g += 1) {
        const tx = (width * g) / 7;
        const bx = width * 0.5 + (tx - width * 0.5) * 1.32;
        ctx.beginPath();
        ctx.moveTo(tx, floorTop);
        ctx.lineTo(bx, height);
        ctx.stroke();
      }
    };

    const traceRoundRect = (x: number, y: number, w: number, h: number, r: number) => {
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(x, y, w, h, r);
      } else {
        ctx.rect(x, y, w, h);
      }
    };

    const drawBubble = (cx: number, topY: number, text: string, color: string, alpha: number) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = 'bold 11px sans-serif';
      const maxW = Math.min(185, width * 0.45);
      const tw = Math.min(maxW, Math.max(60, ctx.measureText(text).width + 14));
      const bx = Math.round(Math.max(6, Math.min(width - tw - 6, cx - tw / 2)));
      const by = Math.max(6, Math.round(topY - 24));
      traceRoundRect(bx, by, tw, 20, 5);
      ctx.fillStyle = '#fffaf2';
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.stroke();
      const tipX = Math.round(Math.max(bx + 8, Math.min(bx + tw - 8, cx)));
      ctx.fillStyle = color;
      ctx.fillRect(tipX - 2, by + 20, 4, 3);
      ctx.fillStyle = '#241816';
      ctx.textAlign = 'center';
      ctx.fillText(text, bx + tw / 2, by + 14, tw - 10);
      ctx.restore();
    };

    const drawMiniBadges = (cx: number, topY: number, badges: { text: string; color: string }[]) => {
      if (badges.length === 0) return;
      ctx.save();
      ctx.font = 'bold 9px monospace';
      const shown = badges.slice(0, 3);
      const padX = 4;
      const gap = 3;
      const widths = shown.map((b) => Math.ceil(ctx.measureText(b.text).width) + padX * 2);
      const totalW = widths.reduce((s, w) => s + w, 0) + gap * (shown.length - 1);
      let rx = Math.round(cx - totalW / 2);
      for (let i = 0; i < shown.length; i += 1) {
        const bw = widths[i];
        ctx.fillStyle = 'rgba(10, 8, 26, 0.86)';
        ctx.fillRect(rx, topY, bw, 13);
        ctx.strokeStyle = shown[i].color;
        ctx.lineWidth = 1;
        ctx.strokeRect(rx + 0.5, topY + 0.5, bw - 1, 12);
        ctx.fillStyle = shown[i].color;
        ctx.textAlign = 'center';
        ctx.fillText(shown[i].text, rx + bw / 2, topY + 10);
        rx += bw + gap;
      }
      ctx.restore();
    };

    const drawFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastNow) / 1000));
      lastNow = now;
      const st = stateRef.current;
      animTime += dt * st.speed;
      const t = animTime;
      ctx.imageSmoothingEnabled = false;

      if (shakeRef.current > 0) {
        shakeRef.current = Math.max(0, shakeRef.current - dt * 3.8);
      }
      const sx = shakeRef.current > 0 ? Math.round((Math.random() - 0.5) * 6 * shakeRef.current) : 0;
      const sy = shakeRef.current > 0 ? Math.round((Math.random() - 0.5) * 4 * shakeRef.current) : 0;

      ctx.save();
      ctx.translate(sx, sy);

      const floorTop = Math.floor(height * 0.55);
      drawArenaBackdrop(t, st.biomeKey, floorTop);

      // Decay animation timers comfortably at 1x speed
      for (const [k, v] of attackLungeRef.current.entries()) {
        const nv = v - dt * 1.65 * st.speed;
        if (nv <= 0) attackLungeRef.current.delete(k);
        else attackLungeRef.current.set(k, nv);
      }
      for (const [k, aura] of buffAuraRef.current.entries()) {
        aura.life -= dt * 60 * st.speed;
        if (aura.life <= 0) buffAuraRef.current.delete(k);
      }
      for (const [k, ka] of koAnimRef.current.entries()) {
        ka.life -= dt * 60 * st.speed;
        if (ka.life <= 0) koAnimRef.current.delete(k);
      }
      for (const [k, se] of swapEntranceRef.current.entries()) {
        if (se.delay > 0) {
          se.delay -= dt * 60 * st.speed;
        } else {
          se.life -= dt * 60 * st.speed;
          if (se.life <= 0) swapEntranceRef.current.delete(k);
        }
      }
      for (const [k, v] of enemyHitRef.current.entries()) {
        const nv = v - dt * 1.85 * st.speed;
        if (nv <= 0) enemyHitRef.current.delete(k);
        else enemyHitRef.current.set(k, nv);
      }
      for (const [k, v] of enemyLungeRef.current.entries()) {
        const nv = v - dt * 1.65 * st.speed;
        if (nv <= 0) enemyLungeRef.current.delete(k);
        else enemyLungeRef.current.set(k, nv);
      }

      // 2. Active Idols (Backline left -> Frontline [0] rightmost) with HP/MaxHP above name
      const visualIdols = [...st.battle.active].reverse();
      const activeCount = Math.max(1, visualIdols.length);
      const isNarrow = width < 540;
      const twoRowMobile = isNarrow && activeCount >= 4;
      const idolSize = twoRowMobile ? 46 : isNarrow ? 54 : activeCount > 4 ? 62 : 72;

      const idolBounds: typeof idolBoundsRef.current = [];

      const frontIdolId = st.battle.active.find((a) => !a.ko)?.id ?? st.battle.active[0]?.id;
      visualIdols.forEach((idol, visIdx) => {
        const cfg = IDOL_MAP[idol.id];
        const isFrontline = idol.id === frontIdolId;

        let cx: number;
        let baseY: number;
        if (twoRowMobile) {
          const frontCount = 2;
          const backCount = activeCount - frontCount;
          if (visIdx < backCount) {
            const frac = backCount === 1 ? 0.5 : visIdx / (backCount - 1);
            cx = 30 + frac * (width * 0.34);
            baseY = floorTop + Math.floor((height - floorTop) * 0.16);
          } else {
            const fIdx = visIdx - backCount;
            const frac = fIdx / Math.max(1, frontCount - 1);
            cx = 44 + frac * (width * 0.32);
            baseY = floorTop + Math.floor((height - floorTop) * 0.6);
          }
        } else {
          const leftStart = isNarrow ? 16 : Math.max(24, width * 0.04);
          const leftSpan = width * (isNarrow ? 0.42 : 0.43);
          const frac = activeCount === 1 ? 0.65 : visIdx / (activeCount - 1);
          cx = leftStart + leftSpan * (0.08 + frac * 0.84);
          const rowShift = (visIdx % 2) * (isNarrow ? 14 : 22) + 4;
          baseY = floorTop + Math.floor((height - floorTop) * 0.34) + rowShift;
        }

        const lungePulse = attackLungeRef.current.get(idol.id) ?? 0;
        const aura = buffAuraRef.current.get(idol.id);
        const swapEnt = swapEntranceRef.current.get(idol.id);
        const hidingForKo = Boolean(swapEnt && swapEnt.delay > 0);
        const enterProg = swapEnt && swapEnt.delay <= 0 ? 1 - swapEnt.life / swapEnt.maxLife : 1;
        const enterEase = 1 - Math.pow(1 - enterProg, 3);
        const enterShiftX = swapEnt && swapEnt.delay <= 0 ? -(1 - enterEase) * 52 : 0;
        const lungeX = lungePulse > 0 ? Math.sin(lungePulse * Math.PI) * 18 : 0;
        const bob = idol.ko ? 0 : Math.abs(Math.sin(t * 3 + visIdx * 0.9)) * 3;
        const drawX = Math.round(cx - idolSize / 2 + lungeX + enterShiftX);
        const drawY = Math.round(baseY - idolSize - bob);
        const isSelected = !idol.ko && st.selectedIdolId === idol.id;
        const isReorderSource = !idol.ko && st.reorderSourceId === idol.id;

        if (!hidingForKo) {
          ctx.fillStyle = 'rgba(4, 3, 12, 0.55)';
          ctx.beginPath();
          ctx.ellipse(cx + enterShiftX, baseY + 2, idolSize * 0.36, 6, 0, 0, Math.PI * 2);
          ctx.fill();

          if (swapEnt && swapEnt.delay <= 0) {
            ctx.save();
            ctx.globalAlpha = Math.max(0, 0.85 * (1 - enterProg));
            ctx.strokeStyle = '#6be0ff';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.ellipse(cx, baseY + 2, idolSize * (0.55 - enterProg * 0.15), 9, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }

          if (aura) {
            const ap = 1 - aura.life / aura.maxLife;
            ctx.save();
            ctx.globalAlpha = Math.max(0, 1 - ap * 0.8);
            ctx.strokeStyle = aura.color;
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.ellipse(cx, baseY + 2, idolSize * (0.36 + ap * 0.24), 8 + ap * 4, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = aura.color;
            ctx.globalAlpha = Math.max(0, 0.22 * (1 - ap));
            ctx.fillRect(cx - idolSize * 0.38, drawY - 6, idolSize * 0.76, idolSize + 8);
            ctx.restore();
          }

          if (isReorderSource) {
            ctx.strokeStyle = '#4cb5ff';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.ellipse(cx, baseY + 2, idolSize * 0.46, 8, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.font = 'bold 10px sans-serif';
            ctx.fillStyle = '#4cb5ff';
            ctx.textAlign = 'center';
            ctx.fillText('⇄ 待换位', cx, drawY - 8);
          } else if (isSelected) {
            const ringPulse = 0.75 + 0.25 * Math.sin(t * 5);
            ctx.strokeStyle = `rgba(255, 225, 90, ${ringPulse.toFixed(2)})`;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.ellipse(cx, baseY + 2, idolSize * 0.42, 7, 0, 0, Math.PI * 2);
            ctx.stroke();

            const arrowY = drawY - 8 + Math.sin(t * 6) * 2;
            ctx.fillStyle = '#ffe15a';
            ctx.beginPath();
            ctx.moveTo(cx - 5, arrowY - 5);
            ctx.lineTo(cx + 5, arrowY - 5);
            ctx.lineTo(cx, arrowY + 1);
            ctx.closePath();
            ctx.fill();
          }

          const spriteId = getIdolStageSprite(idol.id, lungePulse > 0.2, idol.vividOn);
          ctx.save();
          if (idol.ko) ctx.globalAlpha = 0.35;
          else if (swapEnt && swapEnt.delay <= 0) ctx.globalAlpha = Math.min(1, 0.35 + enterEase * 0.65);
          ctx.beginPath();
          ctx.rect(drawX - 4, 0, idolSize + 8, baseY + 2);
          ctx.clip();
          drawSprite(ctx, spriteId, drawX, drawY, idolSize, idolSize);
          ctx.restore();
        }

        // HP & Shield Bar + HP/MaxHP Readout ABOVE Idol Name (#11)
        const barW = Math.max(44, idolSize * 0.8);
        const bx = Math.round(cx - barW / 2);
        const by = baseY + 6;
        ctx.fillStyle = '#090714';
        ctx.fillRect(bx - 1, by - 1, barW + 2, 6);
        const hpRatio = Math.max(0, Math.min(1, idol.hp / Math.max(1, idol.maxHp)));
        ctx.fillStyle = getHpBarColor(idol.hp, idol.maxHp);
        ctx.fillRect(bx, by, Math.round(barW * hpRatio), 4);
        if (idol.shield > 0) {
          ctx.fillStyle = '#6be0ff';
          ctx.fillRect(bx, by - 2, Math.min(barW, Math.round((idol.shield / 60) * barW)), 2);
        }

        ctx.font = 'bold 9.5px monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = getCanvasHpTextColor(idol.hp, idol.maxHp, idol.ko);
        ctx.fillText(`${idol.hp}/${idol.maxHp}`, cx, by + 14);

        ctx.font = 'bold 10px sans-serif';
        ctx.fillStyle = isSelected ? '#ffe15a' : '#e4e6ff';
        ctx.fillText(isFrontline ? `🛡${cfg.name}` : cfg.name, cx, by + 25);

        const badges: { text: string; color: string }[] = [];
        if (idol.id === 'anna') {
          badges.push({
            text: idol.vividOn ? '⚡ON' : 'OFF',
            color: idol.vividOn ? '#d8b4fe' : '#94a3b8',
          });
        }
        if (idol.swordStacks > 0) badges.push({ text: `✦${idol.swordStacks}/6`, color: '#60a5fa' });
        if (idol.marks > 0) badges.push({ text: `✿${idol.marks}/6`, color: '#c4b5fd' });
        if (idol.nextCritGuaranteed || st.battle.partyNextCrit)
          badges.push({ text: '🎯暴', color: '#ff8ad4' });
        if (idol.evadeCharges > 0) {
          badges.push({
            text: idol.evadeBonusStacks > 0 ? `💨+${idol.evadeBonusStacks}` : '💨1',
            color: '#93c5fd',
          });
        }
        const totalAtkBuff = idol.atkBuffPct + idol.tempAtkBuffPct;
        if (totalAtkBuff > 0) badges.push({ text: `▲+${totalAtkBuff}%`, color: '#ffe15a' });
        if (idol.weakTurns > 0) badges.push({ text: `⬇虚弱${idol.weakTurns}`, color: '#c084fc' });
        if (idol.shield > 0) badges.push({ text: `🛡${idol.shield}`, color: '#6be0ff' });
        drawMiniBadges(cx, by + 28, badges);

        const boundBox = {
          x: drawX,
          y: drawY,
          w: idolSize,
          h: idolSize + 44,
          cx,
          cy: drawY + idolSize * 0.45,
          idolId: idol.id,
        };
        idolBounds.push(boundBox);
        lastKnownIdolBoundsRef.current.set(idol.id, boundBox);
      });
      idolBoundsRef.current = idolBounds;

      // Render KO collapse animation for idols who just fell and were substituted
      for (const ka of koAnimRef.current.values()) {
        const prog = 1 - ka.life / ka.maxLife;
        const ky = Math.round(ka.baseY - ka.size + prog * 14);
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - prog);
        ctx.translate(ka.cx, ky + ka.size / 2);
        ctx.rotate(-0.18 * prog);
        const drawn = drawSprite(
          ctx,
          getIdolStageSprite(ka.idolId, false, ka.vividOn),
          -ka.size / 2,
          -ka.size / 2,
          ka.size,
          ka.size,
        );
        if (drawn && prog < 0.32) {
          ctx.fillStyle = 'rgba(255, 77, 109, 0.5)';
          ctx.fillRect(-ka.size / 2, -ka.size / 2, ka.size, ka.size);
        }
        ctx.restore();
      }

      // 3. Right Side: Enemies & Bosses + Killing-Blow Death-Fade Preservation
      const enemies = st.battle.enemies;
      const rightStart = width * (isNarrow ? 0.54 : 0.56);
      const rightW = width * (isNarrow ? 0.43 : 0.4);
      const enemyBounds: EnemyBox[] = [];

      enemies.forEach((enemy, idx) => {
        const totalSlots = enemies.length;
        const posRatio = totalSlots === 1 ? 0.5 : (idx + 0.5) / totalSlots;
        const cx = rightStart + rightW * posRatio;
        const baseSize = enemy.spriteSize === 96 ? (isNarrow ? 78 : 104) : isNarrow ? 52 : 68;
        const rowShift = (idx % 2) * (isNarrow ? 12 : 20) + 4;
        const baseY = floorTop + Math.floor((height - floorTop) * 0.36) + rowShift;

        const isVisuallyAlive =
          enemy.hp > 0 ||
          (prevEnemyHpRef.current.has(enemy.uid) &&
            pendingEventsRef.current.some(
              (item) =>
                item.delayLeft > 0 &&
                item.ev.kind === 'damage' &&
                item.ev.targetEnemyUid === enemy.uid,
            ));

        const hitPulse = enemyHitRef.current.get(enemy.uid) ?? 0;
        const lungePulse = enemyLungeRef.current.get(enemy.uid) ?? 0;
        const shakeX = hitPulse > 0 ? Math.sin(hitPulse * Math.PI * 6) * 5 : 0;
        const lungeLeft = lungePulse > 0 ? -Math.sin(lungePulse * Math.PI) * 22 : 0;
        const floatY = isVisuallyAlive ? Math.sin(t * 2.5 + idx * 1.4) * 3 : 0;
        const drawX = Math.round(cx - baseSize / 2 + shakeX + lungeLeft);
        const drawY = Math.round(baseY - baseSize - floatY);

        const box: EnemyBox = {
          x: drawX,
          y: drawY - 24,
          w: baseSize,
          h: baseSize + 68,
          cx,
          cy: drawY + baseSize * 0.45,
          uid: enemy.uid,
        };
        lastKnownEnemyBoundsRef.current.set(enemy.uid, box);

        if (!isVisuallyAlive) {
          if (prevEnemyHpRef.current.delete(enemy.uid)) {
            enemyDeathFadeRef.current.set(enemy.uid, 1.0);
          }
          const fade = enemyDeathFadeRef.current.get(enemy.uid);
          if (fade && fade > 0) {
            ctx.save();
            ctx.globalAlpha = Math.max(0, fade);
            const drawn = drawSprite(
              ctx,
              getEnemyAsset(enemy.configId),
              drawX,
              drawY + Math.round((1 - fade) * 10),
              baseSize,
              baseSize,
            );
            if (drawn && fade > 0.65) {
              ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
              ctx.fillRect(drawX, drawY, baseSize, baseSize);
            }
            ctx.restore();
            const nextFade = fade - dt * 1.75 * st.speed;
            if (nextFade <= 0) enemyDeathFadeRef.current.delete(enemy.uid);
            else enemyDeathFadeRef.current.set(enemy.uid, nextFade);
          }
          return;
        }

        if (enemy.hp > 0) prevEnemyHpRef.current.set(enemy.uid, enemy.hp);
        const displayHp = enemy.hp > 0 ? enemy.hp : (prevEnemyHpRef.current.get(enemy.uid) ?? 0);
        const isTarget = st.battle.selectedEnemyUid === enemy.uid;

        ctx.fillStyle = 'rgba(4, 3, 12, 0.58)';
        ctx.beginPath();
        ctx.ellipse(cx, baseY + 2, baseSize * 0.42, 6, 0, 0, Math.PI * 2);
        ctx.fill();

        if (isTarget) {
          const pad = 4 + Math.sin(t * 6) * 2;
          const bLen = 10;
          const rx1 = drawX - pad;
          const ry1 = drawY - pad;
          const rx2 = drawX + baseSize + pad;
          const ry2 = drawY + baseSize + pad;
          ctx.strokeStyle = '#ff4d94';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(rx1, ry1 + bLen); ctx.lineTo(rx1, ry1); ctx.lineTo(rx1 + bLen, ry1);
          ctx.moveTo(rx2 - bLen, ry1); ctx.lineTo(rx2, ry1); ctx.lineTo(rx2, ry1 + bLen);
          ctx.moveTo(rx1, ry2 - bLen); ctx.lineTo(rx1, ry2); ctx.lineTo(rx1 + bLen, ry2);
          ctx.moveTo(rx2 - bLen, ry2); ctx.lineTo(rx2, ry2); ctx.lineTo(rx2, ry2 - bLen);
          ctx.stroke();
        }

        if (drawSprite(ctx, getEnemyAsset(enemy.configId), drawX, drawY, baseSize, baseSize) && hitPulse > 0.4) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
          ctx.fillRect(drawX, drawY, baseSize, baseSize);
        }
        if (enemy.isRainbowRare) {
          const hue = (t * 140 + idx * 60) % 360;
          ctx.save();
          ctx.strokeStyle = `hsla(${hue}, 95%, 65%, 0.88)`;
          ctx.lineWidth = 2.5;
          traceRoundRect(drawX - 3, drawY - 3, baseSize + 6, baseSize + 6, 8);
          ctx.stroke();
          ctx.fillStyle = `hsla(${(hue + 90) % 360}, 95%, 68%, 0.16)`;
          ctx.fillRect(drawX - 2, drawY - 2, baseSize + 4, baseSize + 4);
          ctx.restore();
          if (Math.random() < 0.18) {
            particlesRef.current.push({
              x: drawX + Math.random() * baseSize,
              y: drawY + Math.random() * baseSize,
              vx: (Math.random() - 0.5) * 0.8,
              vy: -0.6 - Math.random() * 0.9,
              color: `hsl(${Math.floor(Math.random() * 360)}, 95%, 70%)`,
              size: 3,
              life: 26,
              maxLife: 26,
            });
          }
        }

        // Next-Turn Enemy Intent Pill
        const intent = enemy.currentIntent;
        const isDanger = intent.type === 'charge' || intent.type === 'charged_ult';
        const weakMult = enemy.weakTurns > 0 ? 0.72 : 1.0;
        const prankMult = st.battle.relicIds.includes('twins_prank_spring') ? 1.18 : 1.0;
        const phaseMult = getBossPhaseDmgMult(enemy);
        const dmgMult = weakMult * prankMult * phaseMult;
        const basePwr = intent.power ?? enemy.atk;
        const pwr = Math.round(basePwr * dmgMult);
        const modSuffix =
          ((intent.hits ?? 1) > 1 ? `×${intent.hits}` : '') +
          (intent.shieldPierceRatio ? ' 穿盾' : '');
        const resistSuffix =
          isDanger && enemy.interruptCount >= 1 && enemy.armor > 0
            ? enemy.chargeInterruptHits >= 1
              ? ' [抗1/2]'
              : ' [抗]'
            : '';
        let intentText = '';
        if (intent.type === 'attack') intentText = `⚔ 前卫 ${pwr}${modSuffix} · ${intent.label}`;
        else if (intent.type === 'backline_attack') intentText = `🏹 后排 ${pwr}${modSuffix}`;
        else if (intent.type === 'aoe_attack') intentText = `💥 全体 ${pwr}${modSuffix} · ${intent.label}`;
        else if (intent.type === 'armor') {
          const atkPart =
            intent.power && intent.power > 0
              ? ` ⚔${Math.round(intent.power * dmgMult)}${modSuffix}`
              : '';
          intentText = `🛡 +${intent.armor ?? 22}${atkPart} · ${intent.label}`;
        } else if (intent.type === 'charge') {
          intentText =
            enemy.interruptCount >= 1
              ? `⚡ 蓄力${resistSuffix}`
              : `⚡ 蓄力 +${Math.max(18, Math.round(enemy.maxHp * 0.06))}盾`;
        } else if (intent.type === 'charged_ult') {
          if (enemy.configId === 'boss_million_phantom' && enemy.phase >= 3) {
            const pwrAll = Math.round((intent.power ?? enemy.atk * 1.8) * 0.72 * dmgMult);
            intentText = `⚠ 全体必杀 ${pwrAll}${modSuffix}${resistSuffix}`;
          } else {
            intentText = `⚠ 必杀 ${pwr}${modSuffix}${resistSuffix} · ${intent.label}`;
          }
        } else if (intent.type === 'noise_jam') {
          if (enemy.configId === 'boss_million_phantom' && enemy.phase >= 2) {
            const baseNoisePwr = Math.round((intent.power ?? enemy.atk * 0.75) * dmgMult);
            intentText = `♪ 全体杂音 ${Math.round(baseNoisePwr * 0.65)}${modSuffix}`;
          } else {
            const singleNoisePwr = Math.round((intent.power ?? enemy.atk * 0.75) * dmgMult);
            intentText = `♪ 杂音 ${singleNoisePwr}${modSuffix}`;
          }
        } else if (intent.type === 'stunned') {
          intentText = '✦ 失衡跳过';
        } else if (intent.type === 'escape') {
          intentText = '💨 溜之大吉！';
        } else {
          intentText = `⬇ 前卫 ${pwr}${modSuffix} · ${intent.label}`;
        }

        ctx.font = 'bold 10px sans-serif';
        const pillW = Math.min(width * 0.46, Math.max(82, ctx.measureText(intentText).width + 14));
        const px = Math.round(Math.max(width * 0.47, Math.min(width - pillW - 6, cx - pillW / 2)));
        const py = Math.max(8, drawY - 22);
        traceRoundRect(px, py, pillW, 18, 5);
        ctx.fillStyle =
          intent.type === 'escape'
            ? '#451a03'
            : isDanger
              ? '#59102c'
              : intent.type === 'backline_attack'
                ? '#2e164c'
                : '#171336';
        ctx.fill();
        ctx.strokeStyle =
          intent.type === 'escape'
            ? '#fbbf24'
            : isDanger
              ? '#ff4d7d'
              : intent.type === 'backline_attack'
                ? '#c084fc'
                : '#6f67c9';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = isDanger || intent.type === 'escape' ? '#ffe15a' : '#f8faff';
        ctx.textAlign = 'center';
        ctx.fillText(intentText, px + pillW / 2, py + 13, pillW - 8);

        // Enemy HP + Shield Bar + Name + Debuff Badges
        const eBarW = Math.max(58, baseSize * 0.9);
        const ebx = Math.round(cx - eBarW / 2);
        const eby = baseY + 6;
        ctx.fillStyle = '#090714';
        ctx.fillRect(ebx - 1, eby - 1, eBarW + 2, 7);
        ctx.fillStyle = '#ff4d7d';
        ctx.fillRect(ebx, eby, Math.round(eBarW * Math.max(0, displayHp / enemy.maxHp)), 5);
        if (enemy.armor > 0) {
          ctx.fillStyle = '#8cc8ff';
          ctx.fillRect(ebx, eby - 2, Math.min(eBarW, Math.round((enemy.armor / 60) * eBarW)), 2);
        }

        ctx.font = 'bold 9.5px monospace';
        ctx.fillStyle = '#f8faff';
        ctx.fillText(`${displayHp}/${enemy.maxHp}`, cx, eby + 14);

        ctx.font = 'bold 10px sans-serif';
        ctx.fillStyle = enemy.isRainbowRare
          ? `hsl(${Math.floor((t * 140) % 360)}, 95%, 76%)`
          : enemy.tier === 'boss'
            ? '#ffe15a'
            : enemy.tier === 'elite'
              ? '#e0b0ff'
              : '#d8dcff';
        const tierPrefix = enemy.isRainbowRare
          ? '🌈 '
          : enemy.tier === 'boss'
            ? '👑 '
            : enemy.tier === 'elite'
              ? '★ '
              : '';
        ctx.fillText(`${tierPrefix}${enemy.name}`, cx, eby + 25, Math.max(96, rightW * 0.95));

        const eBadges: { text: string; color: string }[] = [];
        if (enemy.armor > 0) eBadges.push({ text: `🛡${enemy.armor}`, color: '#8cc8ff' });
        if (enemy.vulnerableTurns > 0)
          eBadges.push({ text: `💔破甲${enemy.vulnerableTurns}`, color: '#fb923c' });
        if (enemy.weakTurns > 0)
          eBadges.push({ text: `⬇虚弱${enemy.weakTurns}`, color: '#c084fc' });
        drawMiniBadges(cx, eby + 28, eBadges);

        if (enemy.hp > 0) enemyBounds.push(box);
      });
      enemyBoundsRef.current = enemyBounds;

      // Flush ready queued choreography events AFTER idolBounds & lastKnownEnemyBounds are updated
      const remainingQueue: PendingQueuedEvent[] = [];
      for (const item of pendingEventsRef.current) {
        item.delayLeft -= dt;
        if (item.delayLeft <= 0) {
          dispatchBattleEvent(item.ev);
        } else {
          remainingQueue.push(item);
        }
      }
      pendingEventsRef.current = remainingQueue;

      // 4. Overhead Speech Bubbles
      const aliveBubbles: OverheadBubble[] = [];
      for (const b of bubblesRef.current) {
        b.life -= dt * 60 * st.speed;
        if (b.life > 0) {
          const iBox = idolBounds.find((ib) => ib.idolId === b.entityKey);
          const eBox =
            enemyBounds.find((eb) => eb.uid === b.entityKey) ??
            lastKnownEnemyBoundsRef.current.get(b.entityKey);
          const targetBox = iBox ?? eBox;
          if (targetBox) {
            const alpha = Math.min(1, b.life / 24);
            drawBubble(targetBox.cx, targetBox.y, b.text, b.color, alpha);
          }
          aliveBubbles.push(b);
        }
      }
      bubblesRef.current = aliveBubbles;

      // 5. Combat VFX Shapes
      const aliveVfx: VfxEffect[] = [];
      for (const v of vfxRef.current) {
        v.life -= dt * 60 * st.speed;
        if (v.life <= 0) continue;
        const p = 1 - v.life / v.maxLife;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - p * 0.82);

        if (v.kind === 'slash') {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(v.x2, v.y2, 26, -Math.PI * 0.65 + p * 0.4, Math.PI * 0.35 + p * 0.4);
          ctx.stroke();
          ctx.strokeStyle = v.color;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(v.x2, v.y2, 22, -Math.PI * 0.7 + p * 0.4, Math.PI * 0.3 + p * 0.4);
          ctx.stroke();
        } else if (v.kind === 'beam' || v.kind === 'enemy_attack' || v.kind === 'enemy_aoe') {
          const bx = v.x1 + (v.x2 - v.x1) * Math.min(1, p * 1.4);
          const by = v.y1 + (v.y2 - v.y1) * Math.min(1, p * 1.4);
          ctx.strokeStyle = v.color;
          ctx.lineWidth = v.kind === 'enemy_aoe' ? 5 : 3;
          ctx.beginPath();
          ctx.moveTo(v.x1, v.y1);
          ctx.lineTo(bx, by);
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(Math.round(bx - 4), Math.round(by - 4), 8, 8);
        } else if (v.kind === 'aoe') {
          ctx.fillStyle = v.color;
          ctx.fillRect(Math.round(v.x2 - 14), 0, 28, Math.round(v.y2 + 24));
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(Math.round(v.x2 - 4), 0, 8, Math.round(v.y2 + 24));
        } else if (v.kind === 'heal') {
          ctx.fillStyle = '#4dffb8';
          const hy = Math.round(v.y1 - p * 24);
          ctx.fillRect(Math.round(v.x1 - 2), hy - 7, 4, 14);
          ctx.fillRect(Math.round(v.x1 - 7), hy - 2, 14, 4);
        } else if (v.kind === 'shield') {
          ctx.strokeStyle = '#6be0ff';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(v.x1, v.y1, 18 + p * 14, 0, Math.PI * 2);
          ctx.stroke();
        } else if (v.kind === 'buff') {
          ctx.strokeStyle = v.color;
          ctx.lineWidth = 2.5;
          for (let c = 0; c < 2; c += 1) {
            const by = Math.round(v.y1 - p * 22 - c * 8);
            ctx.beginPath();
            ctx.moveTo(v.x1 - 8, by + 5);
            ctx.lineTo(v.x1, by - 3);
            ctx.lineTo(v.x1 + 8, by + 5);
            ctx.stroke();
          }
        } else if (v.kind === 'resonance') {
          const bandH = Math.max(8, Math.round(44 * (1 - p)));
          ctx.fillStyle = v.color;
          ctx.fillRect(0, Math.round(v.y1 - bandH / 2), width, bandH);
        }
        if (v.crit) {
          ctx.strokeStyle = '#ffe15a';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(v.x2, v.y2, 12 + p * 34, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
        aliveVfx.push(v);
      }
      vfxRef.current = aliveVfx;

      // 5B. Dramatic Resonance Spectacle Banner & Waves
      if (resonanceSplashRef.current) {
        const sp = resonanceSplashRef.current;
        sp.life -= dt * 60 * st.speed;
        const prog = 1 - sp.life / sp.maxLife;
        const alpha = sp.life < 20 ? Math.max(0, sp.life / 20) : Math.min(1, prog * 5);

        ctx.save();
        ctx.globalAlpha = alpha;

        if (sp.type === 'vo3') {
          ctx.strokeStyle = '#ff5c93';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(width * 0.72, height * 0.48, 24 + prog * 110, 0, Math.PI * 2);
          ctx.stroke();
        } else if (sp.type === 'da3') {
          ctx.strokeStyle = '#4cb5ff';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.ellipse(width * 0.25, height * 0.56, 36 + prog * 80, 18 + prog * 36, 0, 0, Math.PI * 2);
          ctx.stroke();
        } else if (sp.type === 'vi3') {
          ctx.strokeStyle = '#ffd84d';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(width * 0.25, height * 0.52, 28 + prog * 95, 0, Math.PI * 2);
          ctx.stroke();
        } else if (sp.type === 'trinity') {
          const cols = ['#ff5c93', '#4cb5ff', '#ffd84d'];
          cols.forEach((c, idx) => {
            ctx.strokeStyle = c;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(0, height * (0.2 + idx * 0.14));
            ctx.lineTo(width, height * (0.2 + idx * 0.14));
            ctx.stroke();
          });
        }

        const banW = Math.min(width - 24, 380);
        const banX = Math.round((width - banW) / 2);
        const banY = Math.round(height * 0.14);
        ctx.fillStyle = 'rgba(12, 9, 32, 0.92)';
        ctx.fillRect(banX, banY, banW, 46);
        ctx.strokeStyle = sp.color;
        ctx.lineWidth = 2.5;
        ctx.strokeRect(banX, banY, banW, 46);
        ctx.textAlign = 'center';
        ctx.font = 'bold 14px sans-serif';
        ctx.fillStyle = sp.color;
        ctx.fillText(`✦ ${sp.title} ✦`, width / 2, banY + 20, banW - 16);
        ctx.font = 'bold 11px sans-serif';
        ctx.fillStyle = '#f8faff';
        ctx.fillText(sp.subtitle, width / 2, banY + 37, banW - 16);

        ctx.restore();
        if (sp.life <= 0) {
          resonanceSplashRef.current = null;
        }
      }

      // 6. Particles & Floating Combat Numbers
      const aliveP: Particle[] = [];
      for (const p of particlesRef.current) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.06;
        p.life -= dt * 60 * st.speed;
        if (p.life > 0) {
          ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
          ctx.fillStyle = p.color;
          ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
          aliveP.push(p);
        }
      }
      particlesRef.current = aliveP;

      const aliveF: FloatingText[] = [];
      ctx.textAlign = 'center';
      for (const f of floatingRef.current) {
        f.y -= 0.34 * dt * 60 * st.speed;
        f.life -= dt * 60 * st.speed;
        if (f.life > 0) {
          ctx.font = f.big ? 'bold 16px monospace' : 'bold 13px monospace';
          ctx.globalAlpha = Math.min(1, (f.life / f.maxLife) * 1.6);
          ctx.fillStyle = '#070512';
          ctx.fillText(f.text, Math.round(f.x) + 1.5, Math.round(f.y) + 1.5);
          ctx.fillStyle = f.color;
          ctx.fillText(f.text, Math.round(f.x), Math.round(f.y));
          aliveF.push(f);
        }
      }
      ctx.globalAlpha = 1;
      floatingRef.current = aliveF;

      ctx.restore();
      rafId = requestAnimationFrame(drawFrame);
    };

    rafId = requestAnimationFrame(drawFrame);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const hitTestStage = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;

    for (const eb of enemyBoundsRef.current) {
      if (x >= eb.x && x <= eb.x + eb.w && y >= eb.y && y <= eb.y + eb.h) {
        return { kind: 'enemy' as const, uid: eb.uid };
      }
    }
    for (const ib of idolBoundsRef.current) {
      if (x >= ib.x && x <= ib.x + ib.w && y >= ib.y && y <= ib.y + ib.h) {
        return { kind: 'idol' as const, idolId: ib.idolId };
      }
    }
    return null;
  };

  const handlePointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    const hit = hitTestStage(e.clientX, e.clientY);
    if (!hit) return;
    if (hit.kind === 'enemy') {
      longPress.start(e, () => {
        const live = stateRef.current.battle.enemies.find((en) => en.uid === hit.uid);
        if (live) onInspectEnemy?.(live.configId, live);
      });
      return;
    }
    longPress.start(e, () => onInspectIdol?.(hit.idolId));
  };

  const handleClick = (e: MouseEvent<HTMLCanvasElement>) => {
    const hit = hitTestStage(e.clientX, e.clientY);
    if (!hit) return;
    if (hit.kind === 'enemy') {
      audioEngine.playUiClick('select');
      onSelectEnemy(hit.uid);
      return;
    }
    const clicked = stateRef.current.battle.active.find((a) => a.id === hit.idolId);
    if (!clicked || clicked.ko) return;
    audioEngine.playUiClick('select');
    onSelectIdol(hit.idolId);
  };

  return (
    <canvas
      ref={canvasRef}
      className="stage-canvas pixel-img"
      onPointerDown={handlePointerDown}
      onPointerMove={longPress.onPointerMove}
      onPointerUp={longPress.onPointerEnd}
      onPointerCancel={longPress.onPointerEnd}
      onPointerLeave={longPress.onPointerEnd}
      onClickCapture={longPress.onClickCapture}
      onContextMenu={longPress.onContextMenu}
      onClick={handleClick}
      aria-label="MILLION ENCORE Battle Arena"
    />
  );
}
