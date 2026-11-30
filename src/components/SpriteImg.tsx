import { type ImgHTMLAttributes, useEffect, useState } from 'react';
import type { SpriteId } from '../data/atlasManifest.generated';
import { getSpriteDataUrlSync, preloadSprites } from '../utils/atlasRuntime';

const TRANSPARENT_PLACEHOLDER =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

interface SpriteImgProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  sprite: SpriteId;
}

/** Render a sprite from the shared runtime atlas inside a standard <img> element. */
export function SpriteImg({ sprite, className, ...rest }: SpriteImgProps) {
  const syncUrl = getSpriteDataUrlSync(sprite);
  const [, bump] = useState(0);

  useEffect(() => {
    if (syncUrl) return;
    let cancelled = false;
    void preloadSprites([sprite]).then(() => {
      if (!cancelled) bump((n) => n + 1);
    });
    return () => {
      cancelled = true;
    };
  }, [sprite, syncUrl]);

  return (
    <img
      src={syncUrl ?? TRANSPARENT_PLACEHOLDER}
      className={className ? `pixel-img ${className}` : 'pixel-img'}
      {...rest}
    />
  );
}
