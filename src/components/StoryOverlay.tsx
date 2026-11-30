import { useState } from 'react';
import { getEnemyAsset, getIdolAssets } from '../data/assetManifest';
import type { SpriteId } from '../data/atlasManifest.generated';
import type { StoryScene } from '../data/story';
import type { EnemyId, IdolId } from '../types/game';
import { GameIcon } from './GameIcons';
import { SpriteImg } from './SpriteImg';

interface StoryOverlayProps {
  scene: StoryScene;
  onFinish: () => void;
}

export function StoryOverlay({ scene, onFinish }: StoryOverlayProps) {
  const [lineIdx, setLineIdx] = useState(0);
  const current = scene.lines[lineIdx];
  const isLast = lineIdx >= scene.lines.length - 1;

  if (!current) {
    onFinish();
    return null;
  }

  let portraitSprite: SpriteId | null = null;
  if (current.speakerType === 'idol' && current.speakerId) {
    portraitSprite = getIdolAssets(current.speakerId as IdolId).portrait;
  } else if (current.speakerType === 'enemy' && current.speakerId) {
    portraitSprite = getEnemyAsset(current.speakerId as EnemyId);
  }

  const advance = () => {
    if (isLast) {
      onFinish();
    } else {
      setLineIdx((i) => i + 1);
    }
  };

  return (
    <div className="modal-backdrop" onClick={advance}>
      <div
        className="modal-panel pixel-box story-dialog-panel"
        style={{ maxWidth: 640 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="section-heading">
          <div className="heading-title">
            <GameIcon name="book" size={16} />
            <span>{scene.title}</span>
          </div>
          <div className="heading-actions">
            <span className="story-step-pill">
              {lineIdx + 1} / {scene.lines.length}
            </span>
            <button type="button" className="pixel-btn btn-sm" onClick={onFinish}>
              <span>跳过</span>
              <GameIcon name="skip" size={12} />
            </button>
          </div>
        </div>

        <div
          key={lineIdx}
          className={`story-line-card story-line-animate ${current.speakerType === 'narrator' ? 'narrator' : ''}`}
          onClick={advance}
        >
          {portraitSprite && (
            <SpriteImg
              sprite={portraitSprite}
              alt={current.speakerName ?? ''}
              className="story-portrait"
            />
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1, minWidth: 0 }}>
            <span
              className="story-speaker-badge"
              style={{
                color:
                  current.speakerType === 'enemy'
                    ? '#b91c1c'
                    : current.speakerType === 'narrator'
                      ? '#7b2236'
                      : '#1d4ed8',
              }}
            >
              {current.speakerName ?? '剧场旁白'}
            </span>
            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>{current.text}</p>
          </div>
        </div>

        <div className="story-footer-row">
          <span className="story-tap-hint">点击对话框继续</span>
          <button type="button" className="pixel-btn pixel-btn-primary" onClick={advance}>
            <span>{isLast ? '继续出发' : '下一句'}</span>
            <GameIcon name="play" size={12} />
          </button>
        </div>
      </div>
    </div>
  );
}
