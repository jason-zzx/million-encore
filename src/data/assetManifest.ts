import type { AudioManifest, Camp, EnemyId, IdolAssetPaths, IdolId, UnitId } from '../types/game';

/**
 * Decoupled asset path resolvers.
 * Replace any PNG inside public/assets/idols/<id>/ or public/assets/enemies/ without changing code.
 */
export function getIdolAssets(idolId: IdolId): IdolAssetPaths {
  const base = `/assets/idols/${idolId}`;
  if (idolId === 'anna') {
    return {
      stageIdle: `${base}/stage-idle.png`,
      stageAppeal: `${base}/stage-appeal.png`,
      stageOnIdle: `${base}/stage-on-idle.png`,
      stageOnAppeal: `${base}/stage-on-appeal.png`,
      portrait: `${base}/portrait.png`,
    };
  }
  return {
    stageIdle: `${base}/stage-idle.png`,
    stageAppeal: `${base}/stage-appeal.png`,
    portrait: `${base}/portrait.png`,
  };
}

export function getIdolStageSprite(
  idolId: IdolId,
  appeal = false,
  vividOn = false,
): string {
  const assets = getIdolAssets(idolId);
  if (idolId === 'anna' && vividOn) {
    return appeal
      ? (assets.stageOnAppeal ?? assets.stageAppeal)
      : (assets.stageOnIdle ?? assets.stageIdle);
  }
  return appeal ? assets.stageAppeal : assets.stageIdle;
}

export function getEnemyAsset(enemyId: EnemyId): string {
  return `/assets/enemies/${enemyId}.png`;
}

export function getRelicAsset(relicId: string): string {
  return `/assets/relics/${relicId}.png`;
}

export function getCardAsset(cardId: string): string {
  return `/assets/cards/${cardId}.png`;
}

export function getTrainingAsset(camp: Camp): string {
  return `/assets/trainings/${camp}.png`;
}

export function getMapBackgroundAsset(
  biomeKey: 'courtyard' | 'tokusatsu' | 'castle' | 'rift',
): string {
  return `/assets/maps/${biomeKey}.png`;
}

export function getTitleBackgroundAsset(): string {
  return '/assets/ui/title_bg.png';
}

/**
 * Scene BGM manifest + optional local song overrides (gitignored under public/audio/local/).
 */
export const AUDIO_MANIFEST: AudioManifest = {
  sceneBgm: {
    title: '/audio/bgm/title_theater.ogg',
    map: '/audio/bgm/map_adventure.ogg',
    shop: '/audio/bgm/shop_atelier.ogg',
    event: '/audio/bgm/event_talk.ogg',
    battle_normal: '/audio/bgm/battle_stage.ogg',
    battle_boss: '/audio/bgm/battle_climax.ogg',
  },
  localSongOverrides: {
    strawberry_pop_moon: '/audio/local/strawberry_pop_moon.mp3',
    d_zeal: '/audio/local/d_zeal.mp3',
    ophiuchus: '/audio/local/ophiuchus.mp3',
    seichou_chu_lover: '/audio/local/seichou_chu_lover.mp3',
    charlotte_charlotte: '/audio/local/charlotte_charlotte.mp3',
    decided: '/audio/local/decided.mp3',
    aile: '/audio/local/aile.mp3',
    otome_storm: '/audio/local/otome_storm.mp3',
    team_8th: '/audio/local/team_8th.mp3',
  } satisfies Record<UnitId, string>,
};
