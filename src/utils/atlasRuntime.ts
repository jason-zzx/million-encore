import {
  ATLAS_FRAMES,
  ATLAS_PAGES,
  type AtlasPageId,
  type SpriteId,
} from '../data/atlasManifest.generated';

const loadedAtlases = new Map<AtlasPageId, HTMLImageElement>();
const pendingAtlases = new Map<AtlasPageId, Promise<HTMLImageElement | null>>();
const spriteDataUrls = new Map<SpriteId, string>();
let scratchCanvas: HTMLCanvasElement | null = null;

/** Load and cache an atlas page once; safe to call concurrently for the same page. */
export function loadAtlasPage(pageId: AtlasPageId): Promise<HTMLImageElement | null> {
  const cached = loadedAtlases.get(pageId);
  if (cached) return Promise.resolve(cached);

  const inflight = pendingAtlases.get(pageId);
  if (inflight) return inflight;

  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.onload = () => {
      pendingAtlases.delete(pageId);
      loadedAtlases.set(pageId, img);
      resolve(img);
    };
    img.onerror = () => {
      pendingAtlases.delete(pageId);
      resolve(null);
    };
    img.src = ATLAS_PAGES[pageId].url;
  });

  pendingAtlases.set(pageId, promise);
  return promise;
}

/** Preload all unique atlas pages needed for the given sprite IDs. */
export async function preloadSprites(spriteIds: readonly SpriteId[]): Promise<void> {
  const pages = new Set<AtlasPageId>();
  for (const id of spriteIds) {
    const frame = ATLAS_FRAMES[id];
    if (frame) pages.add(frame.page);
  }
  await Promise.all(Array.from(pages, loadAtlasPage));
}

/** Draw a sprite from its loaded atlas onto a 2D canvas; returns false if still loading. */
export function drawSprite(
  ctx: CanvasRenderingContext2D,
  spriteId: SpriteId,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
): boolean {
  const frame = ATLAS_FRAMES[spriteId];
  if (!frame) return false;
  const img = loadedAtlases.get(frame.page);
  if (!img) return false;
  ctx.drawImage(img, frame.x, frame.y, frame.w, frame.h, dx, dy, dw, dh);
  return true;
}

/** Synchronously return a cached PNG data URL for a sprite if its atlas is loaded. */
export function getSpriteDataUrlSync(spriteId: SpriteId): string | null {
  const cachedUrl = spriteDataUrls.get(spriteId);
  if (cachedUrl) return cachedUrl;

  const frame = ATLAS_FRAMES[spriteId];
  if (!frame) return null;
  const img = loadedAtlases.get(frame.page);
  if (!img) return null;

  if (!scratchCanvas) scratchCanvas = document.createElement('canvas');
  scratchCanvas.width = frame.w;
  scratchCanvas.height = frame.h;
  const ctx = scratchCanvas.getContext('2d');
  if (!ctx) return null;

  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, frame.x, frame.y, frame.w, frame.h, 0, 0, frame.w, frame.h);

  const dataUrl = scratchCanvas.toDataURL('image/png');
  spriteDataUrls.set(spriteId, dataUrl);
  return dataUrl;
}
