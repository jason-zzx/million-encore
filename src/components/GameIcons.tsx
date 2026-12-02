import type { CSSProperties } from 'react';

export type GameIconName =
  | 'book'
  | 'skip'
  | 'play'
  | 'sword'
  | 'skull'
  | 'gift'
  | 'dice'
  | 'bag'
  | 'tea'
  | 'crown'
  | 'shield'
  | 'bolt'
  | 'music'
  | 'sparkles'
  | 'scroll'
  | 'coins'
  | 'swap'
  | 'info'
  | 'check'
  | 'close'
  | 'star'
  | 'arrow-left'
  | 'download'
  | 'external'
  | 'volume-all'
  | 'volume-sfx'
  | 'volume-mute';

interface GameIconProps {
  name: GameIconName;
  size?: number;
  className?: string;
  style?: CSSProperties;
}

export function GameIcon({ name, size = 15, className, style }: GameIconProps) {
  const sharedStyle: CSSProperties = {
    display: 'inline-block',
    verticalAlign: 'middle',
    flexShrink: 0,
    ...style,
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      style={sharedStyle}
    >
      {name === 'book' && (
        <>
          <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
          <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
        </>
      )}
      {name === 'skip' && (
        <>
          <polygon points="5 4 15 12 5 20 5 4" fill="currentColor" stroke="none" />
          <line x1="19" y1="5" x2="19" y2="19" />
        </>
      )}
      {name === 'play' && <polygon points="6 4 20 12 6 20 6 4" fill="currentColor" stroke="none" />}
      {name === 'sword' && (
        <>
          <path d="M14.5 17.5 3 6V3h3l11.5 11.5" />
          <path d="M13 19l6-6" />
          <path d="M16 16l4 4" />
          <path d="M19 21l2-2" />
          <path d="M14.5 6.5 18 3h3v3l-3.5 3.5" />
          <path d="m5 14 4 4" />
          <path d="m7 17-3 3" />
          <path d="m3 19 2 2" />
          <path d="m9.5 11.5-3 3" />
        </>
      )}
      {name === 'skull' && (
        <>
          <path d="M3.5 11a8.5 8.5 0 0 1 17 0v2.5c0 1.7-1.1 3-2.5 3.4V20a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 20v-3.1c-1.4-.4-2.5-1.7-2.5-3.4V11Z" />
          <circle cx="9" cy="11.5" r="1.75" fill="currentColor" stroke="none" />
          <circle cx="15" cy="11.5" r="1.75" fill="currentColor" stroke="none" />
          <path d="M12 14.5v1.5" />
          <path d="M10 18v3.5" />
          <path d="M14 18v3.5" />
        </>
      )}
      {name === 'gift' && (
        <>
          <polyline points="19 12 19 21 5 21 5 12" />
          <rect x="3" y="7.5" width="18" height="4.5" rx="1" />
          <line x1="12" y1="21" x2="12" y2="7.5" />
          <path d="M12 7.5H7.8a2.3 2.3 0 0 1 0-4.5C11 3 12 7.5 12 7.5z" />
          <path d="M12 7.5h4.2a2.3 2.3 0 0 0 0-4.5C13 3 12 7.5 12 7.5z" />
        </>
      )}
      {name === 'dice' && (
        <>
          <rect x="3" y="3" width="18" height="18" rx="3" />
          <circle cx="8.5" cy="8.5" r="1.2" fill="currentColor" stroke="none" />
          <circle cx="15.5" cy="8.5" r="1.2" fill="currentColor" stroke="none" />
          <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
          <circle cx="8.5" cy="15.5" r="1.2" fill="currentColor" stroke="none" />
          <circle cx="15.5" cy="15.5" r="1.2" fill="currentColor" stroke="none" />
        </>
      )}
      {name === 'bag' && (
        <>
          <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
          <line x1="3" y1="6" x2="21" y2="6" />
          <path d="M16 10a4 4 0 0 1-8 0" />
        </>
      )}
      {name === 'tea' && (
        <>
          <path d="M17 8h1a4 4 0 1 1 0 8h-1" />
          <path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z" />
          <line x1="6" y1="2" x2="6" y2="4" />
          <line x1="10" y1="2" x2="10" y2="4" />
          <line x1="14" y1="2" x2="14" y2="4" />
        </>
      )}
      {name === 'crown' && (
        <>
          <path d="M3 16.5 2.5 6.5l5 4L12 3.5l4.5 7 5-4L21 16.5H3Z" />
          <rect x="3" y="16.5" width="18" height="4" rx="1" />
        </>
      )}
      {name === 'shield' && (
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      )}
      {name === 'bolt' && (
        <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" fill="currentColor" stroke="none" />
      )}
      {name === 'music' && (
        <>
          <path d="M9 18V5l12-2v13" />
          <circle cx="6" cy="18" r="3" />
          <circle cx="18" cy="16" r="3" />
        </>
      )}
      {name === 'sparkles' && (
        <>
          <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z" />
          <path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16z" />
        </>
      )}
      {name === 'scroll' && (
        <>
          <path d="M8 21h12a2 2 0 0 0 2-2v-2H10v2a2 2 0 1 1-4 0V5a2 2 0 1 0-4 0v3h4" />
          <path d="M19 17V5a2 2 0 0 0-2-2H4" />
        </>
      )}
      {name === 'coins' && (
        <>
          <circle cx="9" cy="9" r="6" />
          <path d="M15.4 9.6a6 6 0 1 1-5.8 5.8" />
        </>
      )}
      {name === 'swap' && (
        <>
          <path d="m16 3 4 4-4 4" />
          <path d="M20 7H4" />
          <path d="m8 21-4-4 4-4" />
          <path d="M4 17h16" />
        </>
      )}
      {name === 'info' && (
        <>
          <circle cx="12" cy="12" r="9" />
          <line x1="12" y1="16" x2="12" y2="12" />
          <circle cx="12" cy="8" r="1" fill="currentColor" stroke="none" />
        </>
      )}
      {name === 'check' && <polyline points="20 6 9 17 4 12" />}
      {name === 'close' && (
        <>
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </>
      )}
      {name === 'star' && (
        <polygon
          points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"
          fill="currentColor"
          stroke="none"
        />
      )}
      {name === 'arrow-left' && (
        <>
          <line x1="19" y1="12" x2="5" y2="12" />
          <polyline points="12 19 5 12 12 5" />
        </>
      )}
      {name === 'download' && (
        <>
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="7 10 12 15 17 10" />
          <line x1="12" y1="15" x2="12" y2="3" />
        </>
      )}
      {name === 'external' && (
        <>
          <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
          <polyline points="15 3 21 3 21 9" />
          <line x1="10" y1="14" x2="21" y2="3" />
        </>
      )}
      {(name === 'volume-all' || name === 'volume-sfx' || name === 'volume-mute') && (
        <>
          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" stroke="none" />
          {name === 'volume-all' && (
            <>
              <path d="M15.5 8.5a5 5 0 0 1 0 7" />
              <path d="M18.5 5.5a9 9 0 0 1 0 13" />
            </>
          )}
          {name === 'volume-sfx' && <path d="M15.5 8.5a5 5 0 0 1 0 7" />}
          {name === 'volume-mute' && (
            <>
              <line x1="16" y1="9" x2="22" y2="15" />
              <line x1="22" y1="9" x2="16" y2="15" />
            </>
          )}
        </>
      )}
    </svg>
  );
}
