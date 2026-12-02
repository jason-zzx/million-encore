import {
  createContext,
  Fragment,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

export interface KeywordDef {
  title: string;
  desc: string;
}

export const KEYWORD_DEFS: Record<string, KeywordDef> = {
  灵巧: {
    title: '灵巧',
    desc: '上限 1 层；受击时消耗 1 层完全闪避该次伤害，并回敬 55% 攻击力的穿透反击。已有灵巧时再次获得会转为反击增伤（每层 +35%，上限 3 层，反击后清空）。',
  },
  破甲: {
    title: '破甲',
    desc: '受到的攻击伤害 +35%。敌方每次行动后持续时间 -1 回合，重复施加可累加回合数。',
  },
  虚弱: {
    title: '虚弱',
    desc: '造成的攻击伤害 -28%。敌方每次行动后持续时间 -1 回合，重复施加可累加回合数。',
  },
  剑气: {
    title: '剑气',
    desc: '最上静香专属层数（上限 6 层），其他队友出招也会 +1 层，用于提升其水月秘剑与个人爆发伤害（每层 +35%）。',
  },
  印记: {
    title: '印记',
    desc: '白石䌷专属层数（上限 6 层），用于提升其花舞终结与个人爆发伤害（每层 +45%）。',
  },
  下击必暴: {
    title: '下击必暴',
    desc: '下次攻击技能必定暴击（基础暴伤 150%），触发后消耗。',
  },
  穿透伤害: {
    title: '穿透伤害',
    desc: '直接扣减目标生命值，无视敌方护盾。',
  },
  护盾: {
    title: '护盾',
    desc: '优先抵扣受到的常规伤害；我方护盾在下回合开始时默认保留 50%。',
  },
  杂音: {
    title: '杂音',
    desc: '敌方注入共鸣轨的干扰音符；集满 3 格时若含杂音，本次共鸣失效并清空轨道。',
  },
  三维协奏: {
    title: '三维协奏',
    desc: 'Vo + Da + Vi 触发：全体敌人受到 (54 + 幕数×22) 伤害，全队 +20 护盾，施加至少 2 回合虚弱，并打断蓄力（打断额外 +2 回合破甲）。',
  },
  穿透和声: {
    title: '穿透和声',
    desc: 'Vo × 3 触发：全体敌人受到 (48 + 幕数×18) 穿透伤害，施加 2 回合破甲与 1 回合虚弱。',
  },
  疾风连舞: {
    title: '疾风连舞',
    desc: 'Da × 3 触发：每回合首次 +2 AP（同回合后续 +1 AP），前卫获得 1 层灵巧（溢出转为反击增伤）。',
  },
  星光耀斑: {
    title: '星光耀斑',
    desc: 'Vi × 3 触发：全队获得 +(24 + 幕数×6) 护盾，并充能 +35% Encore。',
  },
  旋律共鸣: {
    title: '旋律共鸣',
    desc: '释放技能时向共鸣轨写入自身音符（Vo / Da / Vi），集满 3 格立即触发同色爆发或三色「三维协奏」。',
  },
};

const KEYWORD_ALIASES: Record<string, keyof typeof KEYWORD_DEFS> = {
  无视护盾: '穿透伤害',
  穿甲: '穿透伤害',
  杂音格: '杂音',
};

// Longest-match-first regex over auto-linked terms (excluding standalone "护盾")
const KEYWORD_REGEX =
  /(穿透伤害|无视护盾|三维协奏|穿透和声|疾风连舞|星光耀斑|旋律共鸣|下击必暴|杂音格|灵巧|破甲|虚弱|剑气|印记|穿甲|杂音)/g;

interface ActiveTooltipState {
  key: string;
  title: string;
  desc: string;
  anchorRect: {
    top: number;
    left: number;
    right: number;
    bottom: number;
    width: number;
    height: number;
  };
}

interface KeywordTooltipContextValue {
  activeKey: string | null;
  toggleKeyword: (rawTerm: string, anchorEl: HTMLElement) => void;
  closeTooltip: () => void;
}

const KeywordTooltipContext = createContext<KeywordTooltipContextValue>({
  activeKey: null,
  toggleKeyword: () => {},
  closeTooltip: () => {},
});

export function useKeywordTooltip() {
  return useContext(KeywordTooltipContext);
}

export function resolveKeywordDef(rawTerm: string): { key: string; def: KeywordDef } | null {
  const mappedKey = KEYWORD_ALIASES[rawTerm] ?? rawTerm;
  const def = KEYWORD_DEFS[mappedKey];
  if (!def) return null;
  return { key: mappedKey, def };
}

export function KeywordTooltipProvider({ children }: { children: ReactNode }) {
  const [tooltip, setTooltip] = useState<ActiveTooltipState | null>(null);
  const [coords, setCoords] = useState<{ left: number; top: number; ready: boolean }>({
    left: 0,
    top: 0,
    ready: false,
  });
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const closeTooltip = useCallback(() => {
    setTooltip(null);
  }, []);

  const toggleKeyword = useCallback((rawTerm: string, anchorEl: HTMLElement) => {
    const resolved = resolveKeywordDef(rawTerm);
    if (!resolved) return;
    const rect = anchorEl.getBoundingClientRect();
    setTooltip((prev) => {
      if (
        prev &&
        prev.key === resolved.key &&
        Math.abs(prev.anchorRect.left - rect.left) < 2 &&
        Math.abs(prev.anchorRect.top - rect.top) < 2
      ) {
        return null;
      }
      setCoords({ left: 0, top: 0, ready: false });
      return {
        key: resolved.key,
        title: resolved.def.title,
        desc: resolved.def.desc,
        anchorRect: {
          top: rect.top,
          left: rect.left,
          right: rect.right,
          bottom: rect.bottom,
          width: rect.width,
          height: rect.height,
        },
      };
    });
  }, []);

  useLayoutEffect(() => {
    if (!tooltip || !popoverRef.current) return;
    const popRect = popoverRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 8;

    const anchorCenterX = tooltip.anchorRect.left + tooltip.anchorRect.width / 2;
    const maxLeft = Math.max(margin, vw - popRect.width - margin);
    const left = Math.min(maxLeft, Math.max(margin, anchorCenterX - popRect.width / 2));

    let top: number;
    if (tooltip.anchorRect.top > popRect.height + 16) {
      top = tooltip.anchorRect.top - popRect.height - 8;
    } else {
      top = Math.min(vh - popRect.height - margin, tooltip.anchorRect.bottom + 8);
    }
    top = Math.max(margin, top);

    setCoords({ left: Math.round(left), top: Math.round(top), ready: true });
  }, [tooltip]);

  useEffect(() => {
    if (!tooltip) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (popoverRef.current && target && popoverRef.current.contains(target)) {
        return;
      }
      if (target && target.closest('.kw-term, .kw-trigger')) {
        return;
      }
      setTooltip(null);
    };
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setTooltip(null);
    };
    const onViewportChange = () => setTooltip(null);

    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
  }, [tooltip]);

  return (
    <KeywordTooltipContext.Provider
      value={{ activeKey: tooltip?.key ?? null, toggleKeyword, closeTooltip }}
    >
      {children}
      {tooltip && (
        <div
          ref={popoverRef}
          role="dialog"
          aria-label={tooltip.title}
          className="kw-tooltip-popover"
          style={{
            left: coords.left,
            top: coords.top,
            visibility: coords.ready ? 'visible' : 'hidden',
          }}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="kw-tooltip-head">
            <strong>{tooltip.title}</strong>
            <span
              role="button"
              tabIndex={0}
              className="kw-tooltip-close"
              aria-label="关闭名词解释"
              onClick={() => setTooltip(null)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setTooltip(null);
                }
              }}
            >
              ×
            </span>
          </div>
          <div className="kw-tooltip-body">{tooltip.desc}</div>
        </div>
      )}
    </KeywordTooltipContext.Provider>
  );
}

export function KeywordTrigger({
  keyword,
  children,
  className = 'kw-term',
}: {
  keyword: string;
  children?: ReactNode;
  className?: string;
}) {
  const { toggleKeyword } = useKeywordTooltip();

  const handleClick = (e: MouseEvent<HTMLSpanElement>) => {
    e.stopPropagation();
    e.preventDefault();
    toggleKeyword(keyword, e.currentTarget);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLSpanElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.stopPropagation();
      e.preventDefault();
      toggleKeyword(keyword, e.currentTarget);
    }
  };

  return (
    <span
      role="button"
      tabIndex={0}
      className={className}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
    >
      {children ?? keyword}
    </span>
  );
}

export function KeywordText({ text }: { text: string }) {
  const parts = text.split(KEYWORD_REGEX);
  if (parts.length === 1) return <>{text}</>;
  return (
    <>
      {parts.map((part, idx) => {
        if (!part) return null;
        if (idx % 2 === 1 && resolveKeywordDef(part)) {
          return (
            <KeywordTrigger key={`${part}_${idx}`} keyword={part}>
              {part}
            </KeywordTrigger>
          );
        }
        return <Fragment key={idx}>{part}</Fragment>;
      })}
    </>
  );
}
