import { useSyncExternalStore } from 'react';
import { audioEngine } from '../engine/audioEngine';
import type { AudioMode } from '../types/game';
import { GameIcon, type GameIconName } from './GameIcons';

const AUDIO_META: Record<AudioMode, { icon: GameIconName; label: string; title: string }> = {
  mute: { icon: 'volume-mute', label: 'OFF', title: '声音：OFF（静音，点击开启全声音 ON）' },
  all: { icon: 'volume-all', label: 'ON', title: '声音：ON（全开，点击切换为仅音效 SE）' },
  sfx: { icon: 'volume-sfx', label: 'SE', title: '声音：SE（仅音效，点击关闭静音 OFF）' },
};

const subscribe = (listener: () => void) => audioEngine.subscribe(listener);
const getSnapshot = () => audioEngine.getMode();

interface AudioModeButtonProps {
  className?: string;
  compact?: boolean;
}

export function AudioModeButton({ className = '', compact = false }: AudioModeButtonProps) {
  const mode = useSyncExternalStore(subscribe, getSnapshot);
  const meta = AUDIO_META[mode];
  return (
    <button
      type="button"
      data-audio-toggle="true"
      className={`pixel-btn audio-mode-btn ${compact ? 'btn-sm' : ''} ${mode === 'mute' ? 'is-muted' : ''} ${className}`.trim()}
      onClick={() => audioEngine.cycleMode()}
      title={meta.title}
      aria-label={meta.title}
    >
      <GameIcon name={meta.icon} size={compact ? 12 : 13} />
      <span>{meta.label}</span>
    </button>
  );
}
