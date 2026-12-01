import castleMapUrl from '../assets/maps/castle.png';
import courtyardMapUrl from '../assets/maps/courtyard.png';
import riftMapUrl from '../assets/maps/rift.png';
import tokusatsuMapUrl from '../assets/maps/tokusatsu.png';
import titleBgUrl from '../assets/ui/title_bg.png';
import type { AudioManifest, Camp, EnemyId, IdolAssetPaths, IdolId, UnitId } from '../types/game';
import type { SpriteId } from './atlasManifest.generated';

const MAP_BACKGROUNDS = {
  courtyard: courtyardMapUrl,
  tokusatsu: tokusatsuMapUrl,
  castle: castleMapUrl,
  rift: riftMapUrl,
} as const;

/**
 * Decoupled sprite ID & hashed background resolvers.
 * Replace any PNG inside assets/sprites/ and run `pnpm build:atlases`,
 * or replace backgrounds inside src/assets/.
 */
export function getIdolAssets(idolId: IdolId): IdolAssetPaths {
  if (idolId === 'anna') {
    return {
      stageIdle: 'idols/anna/stage-idle',
      stageAppeal: 'idols/anna/stage-appeal',
      stageOnIdle: 'idols/anna/stage-on-idle',
      stageOnAppeal: 'idols/anna/stage-on-appeal',
      portrait: 'idols/anna/portrait',
    };
  }
  return {
    stageIdle: `idols/${idolId}/stage-idle` as SpriteId,
    stageAppeal: `idols/${idolId}/stage-appeal` as SpriteId,
    portrait: `idols/${idolId}/portrait` as SpriteId,
  };
}

export function getIdolStageSprite(
  idolId: IdolId,
  appeal = false,
  vividOn = false,
): SpriteId {
  const assets = getIdolAssets(idolId);
  if (idolId === 'anna' && vividOn) {
    return appeal
      ? (assets.stageOnAppeal ?? assets.stageAppeal)
      : (assets.stageOnIdle ?? assets.stageIdle);
  }
  return appeal ? assets.stageAppeal : assets.stageIdle;
}

export function getEnemyAsset(enemyId: EnemyId): SpriteId {
  return `enemies/${enemyId}` as SpriteId;
}

export function getRelicAsset(relicId: string): SpriteId {
  return `relics/${relicId}` as SpriteId;
}

export function getCardAsset(cardId: string): SpriteId {
  return `cards/${cardId}` as SpriteId;
}

export function getTrainingAsset(camp: Camp): SpriteId {
  return `trainings/${camp}` as SpriteId;
}

export function getMapBackgroundAsset(
  biomeKey: 'courtyard' | 'tokusatsu' | 'castle' | 'rift',
): string {
  return MAP_BACKGROUNDS[biomeKey];
}

export function getTitleBackgroundAsset(): string {
  return titleBgUrl;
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
    tristar_vision: '/audio/local/tristar_vision.mp3',
    hanasakuya: '/audio/local/hanasakuya.mp3',
    tintme: '/audio/local/tintme.mp3',
    escape: '/audio/local/escape.mp3',
    cut_cut_cut: '/audio/local/cut_cut_cut.mp3',
    hello_your_angel: '/audio/local/hello_your_angel.mp3',
    last_actress: '/audio/local/last_actress.mp3',
    burning_girl: '/audio/local/burning_girl.mp3',
    cleasky: '/audio/local/cleasky.mp3',
    understand_understand: '/audio/local/understand_understand.mp3',
    mighty_sailors: '/audio/local/mighty_sailors.mp3',
    taurus: '/audio/local/taurus.mp3',
  } satisfies Record<UnitId, string>,
};
