import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ABOUT_CONFIG } from '../aboutConfig';
import { parseAboutRichText } from '../../components/GuideAndAboutModals';
import { ACTS } from '../acts';
import { getIdolStageSprite, getMapBackgroundAsset, getTitleBackgroundAsset } from '../assetManifest';
import { CARD_MAP, TACTICAL_CARDS } from '../cards';
import { ENEMIES, ENEMY_MAP } from '../enemies';
import { THEATER_EVENTS } from '../events';
import { IDOLS, IDOL_MAP } from '../idols';
import { RELICS, RELIC_MAP } from '../relics';
import { SCENARIOS } from '../scenarios';
import { STARTER_PACKS } from '../starters';
import { buildStoryScene, type StorySceneKey } from '../story';
import { CAMP_SYNERGIES, UNIT_SYNERGIES } from '../synergies';
import type { Camp, IdolId, Specialty } from '../../types/game';

function readPngDimensions(filePath: string): { width: number; height: number } {
  const buf = fs.readFileSync(filePath);
  expect(buf.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  return { width, height };
}

describe('MILLION ENCORE! RPG Data & Asset Integrity', () => {
  it('has 12 idols with 4-4-4 Camp and GREE-canon 5 Vo / 3 Da / 4 Vi distribution (all 3 specs per camp)', () => {
    expect(IDOLS).toHaveLength(12);

    const campCounts: Record<Camp, number> = { princess: 0, fairy: 0, angel: 0 };
    const specCounts: Record<Specialty, number> = { vocal: 0, dance: 0, visual: 0 };
    const specsPerCamp: Record<Camp, Set<Specialty>> = {
      princess: new Set(),
      fairy: new Set(),
      angel: new Set(),
    };

    for (const idol of IDOLS) {
      campCounts[idol.camp] += 1;
      specCounts[idol.specialty] += 1;
      specsPerCamp[idol.camp].add(idol.specialty);
      expect(IDOL_MAP[idol.id]).toBe(idol);
      expect(idol.skill1.apCost).toBe(1);
      expect(idol.skill2.apCost).toBe(2);
      expect(idol.star3Awakening.name.length).toBeGreaterThan(1);
      expect(idol.star3Awakening.summary.length).toBeGreaterThan(5);
      expect(idol.stageBubbles.length).toBeGreaterThanOrEqual(2);
    }

    expect(campCounts).toEqual({ princess: 4, fairy: 4, angel: 4 });
    expect(specCounts).toEqual({ vocal: 5, dance: 3, visual: 4 });
    expect(specsPerCamp.princess.size).toBe(3);
    expect(specsPerCamp.fairy.size).toBe(3);
    expect(specsPerCamp.angel.size).toBe(3);
  });

  it('has 9 valid official unit synergies and every idol belongs to at least 1 unit', () => {
    expect(UNIT_SYNERGIES).toHaveLength(9);
    expect(CAMP_SYNERGIES).toHaveLength(3);

    const coveredIdols = new Set<IdolId>();
    for (const unit of UNIT_SYNERGIES) {
      expect(unit.members.length).toBeGreaterThanOrEqual(2);
      for (const memberId of unit.members) {
        expect(IDOL_MAP[memberId]).toBeDefined();
        coveredIdols.add(memberId);
      }
    }
    expect(coveredIdols.size).toBe(12);
  });

  it('has 4 disjoint 3-idol starter packs covering all 12 idols, each activating >=1 unit synergy', () => {
    expect(STARTER_PACKS).toHaveLength(4);
    const seen = new Set<IdolId>();

    for (const pack of STARTER_PACKS) {
      expect(pack.idolIds).toHaveLength(3);
      expect(pack.idolIds).toContain(pack.leaderId);
      expect(RELIC_MAP[pack.starterRelicId]).toBeDefined();
      for (const cardId of pack.starterPocketCardIds) {
        expect(CARD_MAP[cardId]).toBeDefined();
      }
      for (const id of pack.idolIds) {
        expect(seen.has(id)).toBe(false);
        seen.add(id);
      }

      const packSet = new Set<IdolId>(pack.idolIds);
      const activeUnits = UNIT_SYNERGIES.filter((u) =>
        u.members.every((m) => packSet.has(m)),
      );
      expect(activeUnits.length).toBeGreaterThanOrEqual(1);
    }

    expect(seen.size).toBe(12);
  });

  it('has valid scenarios, 4 acts with canon enemy encounters, cards, and relics', () => {
    const unlocked = SCENARIOS.filter((s) => s.unlocked);
    expect(unlocked).toHaveLength(1);
    expect(unlocked[0].id).toBe('theater_tour');

    expect(ACTS).toHaveLength(4);
    for (const act of ACTS) {
      expect(act.mobEncounters.length).toBeGreaterThanOrEqual(3);
      expect(act.eliteEncounters.length).toBeGreaterThanOrEqual(1);
      for (const group of [...act.mobEncounters, ...act.eliteEncounters, act.bossEncounter]) {
        for (const enemyId of group) {
          expect(ENEMY_MAP[enemyId]).toBeDefined();
        }
      }
    }

    expect(TACTICAL_CARDS.length).toBeGreaterThanOrEqual(8);
    expect(RELICS.length).toBeGreaterThanOrEqual(23);
    expect(THEATER_EVENTS.length).toBeGreaterThanOrEqual(10);

    // Terminology consistency & canon villain cast checks
    for (const ev of THEATER_EVENTS) {
      for (const ch of ev.choices) {
        expect(ch.effectSummary.length).toBeGreaterThan(4);
        expect(ch.effectSummary).not.toContain('代价：无');
      }
    }
    expect(ENEMY_MAP.dark_sailor.name).toContain('高山纱代子');
    expect(ENEMY_MAP.four_kings_shadow.name).toContain('松田亚利沙');
    expect(ENEMY_MAP.boss_demon_queen.name).toContain('天空桥朋花');

    const keys: StorySceneKey[] = [
      'prologue',
      'act_1_intro',
      'act_2_intro',
      'act_3_intro',
      'act_4_intro',
      'boss_intro_1',
      'boss_intro_2',
      'boss_intro_3',
      'boss_intro_4',
      'epilogue_normal',
      'epilogue_mm',
    ];
    for (const pack of STARTER_PACKS) {
      for (const key of keys) {
        const scene = buildStoryScene(key, pack.leaderId, pack.idolIds);
        expect(scene.lines.length).toBeGreaterThanOrEqual(2);
      }
    }

    // Verify authentic canon Chupacabra reaction without 4th-wall boss meta phrasing
    const boss1Mirai = buildStoryScene('boss_intro_1', 'mirai', ['mirai', 'shizuka', 'tsubasa']);
    expect(boss1Mirai.lines.map((l) => l.text).join(' ')).not.toContain('第一幕的守关头目');
    expect(boss1Mirai.lines.map((l) => l.text).join(' ')).toContain('卓柏卡布拉');

    // Verify Shizuka's comedic panic vs Mirai's excitement in prologue
    const proMirai = buildStoryScene('prologue', 'mirai', ['mirai', 'shizuka', 'tsubasa']);
    expect(proMirai.lines[1].text).toContain('RPG');
    expect(proMirai.lines[2].text).toContain('等等');
  });

  it('has all 36 idol PNGs (64x64), 16 enemy PNGs, 32x32 item icons, and 4 map backgrounds on disk', () => {
    const publicIdolsDir = path.resolve(process.cwd(), 'public/assets/idols');
    for (const idol of IDOLS) {
      const idlePath = path.join(publicIdolsDir, idol.id, 'stage-idle.png');
      const appealPath = path.join(publicIdolsDir, idol.id, 'stage-appeal.png');
      const portraitPath = path.join(publicIdolsDir, idol.id, 'portrait.png');

      expect(fs.existsSync(idlePath)).toBe(true);
      expect(fs.existsSync(appealPath)).toBe(true);
      expect(fs.existsSync(portraitPath)).toBe(true);

      expect(readPngDimensions(idlePath)).toEqual({ width: 64, height: 64 });
      expect(readPngDimensions(appealPath)).toEqual({ width: 64, height: 64 });
      expect(readPngDimensions(portraitPath)).toEqual({ width: 64, height: 64 });

      if (idol.id === 'anna') {
        const onIdlePath = path.join(publicIdolsDir, 'anna', 'stage-on-idle.png');
        const onAppealPath = path.join(publicIdolsDir, 'anna', 'stage-on-appeal.png');
        expect(fs.existsSync(onIdlePath)).toBe(true);
        expect(fs.existsSync(onAppealPath)).toBe(true);
        expect(readPngDimensions(onIdlePath)).toEqual({ width: 64, height: 64 });
        expect(readPngDimensions(onAppealPath)).toEqual({ width: 64, height: 64 });
        expect(getIdolStageSprite('anna', false, false)).toBe('/assets/idols/anna/stage-idle.png');
        expect(getIdolStageSprite('anna', true, false)).toBe('/assets/idols/anna/stage-appeal.png');
        expect(getIdolStageSprite('anna', false, true)).toBe('/assets/idols/anna/stage-on-idle.png');
        expect(getIdolStageSprite('anna', true, true)).toBe('/assets/idols/anna/stage-on-appeal.png');
      }
    }

    const publicEnemiesDir = path.resolve(process.cwd(), 'public/assets/enemies');
    expect(ENEMIES).toHaveLength(16);
    for (const enemy of ENEMIES) {
      expect(enemy.flavorBio.length).toBeGreaterThan(10);
      expect(enemy.battleLines.length).toBeGreaterThanOrEqual(2);
      const enemyPath = path.join(publicEnemiesDir, `${enemy.id}.png`);
      expect(fs.existsSync(enemyPath)).toBe(true);
      expect(readPngDimensions(enemyPath)).toEqual({
        width: enemy.spriteSize,
        height: enemy.spriteSize,
      });
    }

    const publicRelicsDir = path.resolve(process.cwd(), 'public/assets/relics');
    for (const relic of RELICS) {
      const iconPath = path.join(publicRelicsDir, `${relic.id}.png`);
      expect(fs.existsSync(iconPath)).toBe(true);
      expect(readPngDimensions(iconPath)).toEqual({ width: 32, height: 32 });
    }

    const publicCardsDir = path.resolve(process.cwd(), 'public/assets/cards');
    for (const card of TACTICAL_CARDS) {
      const iconPath = path.join(publicCardsDir, `${card.id}.png`);
      expect(fs.existsSync(iconPath)).toBe(true);
      expect(readPngDimensions(iconPath)).toEqual({ width: 32, height: 32 });
    }

    const publicTrainingsDir = path.resolve(process.cwd(), 'public/assets/trainings');
    for (const camp of ['princess', 'fairy', 'angel'] as const) {
      const iconPath = path.join(publicTrainingsDir, `${camp}.png`);
      expect(fs.existsSync(iconPath)).toBe(true);
      expect(readPngDimensions(iconPath)).toEqual({ width: 32, height: 32 });
    }

    const publicDir = path.resolve(process.cwd(), 'public');
    for (const biome of ['courtyard', 'tokusatsu', 'castle', 'rift'] as const) {
      const relUrl = getMapBackgroundAsset(biome).replace(/^\//, '');
      const mapPath = path.join(publicDir, relUrl);
      expect(fs.existsSync(mapPath)).toBe(true);
      expect(readPngDimensions(mapPath)).toEqual({ width: 480, height: 270 });
    }

    const titleBgRel = getTitleBackgroundAsset().replace(/^\//, '');
    const titleBgPath = path.join(publicDir, titleBgRel);
    expect(fs.existsSync(titleBgPath)).toBe(true);
    expect(readPngDimensions(titleBgPath)).toEqual({ width: 1280, height: 720 });
  });

  it('has valid configurable ABOUT_CONFIG metadata and parses markdown/bare links', () => {
    expect(ABOUT_CONFIG.gameTitle).toBe('MILLION ENCORE!');
    expect(ABOUT_CONFIG.subtitle.length).toBeGreaterThan(2);
    expect(ABOUT_CONFIG.positioning.length).toBeGreaterThan(10);
    expect(ABOUT_CONFIG.links.length).toBeGreaterThanOrEqual(1);
    expect(ABOUT_CONFIG.credits.length).toBeGreaterThanOrEqual(1);
    expect(ABOUT_CONFIG.fanDisclaimer.length).toBeGreaterThan(10);

    const parsed = parseAboutRichText(
      '素材：[百万官网](https://millionlive-theaterdays.idolmaster-official.jp/)\n社区 (https://example.com)',
    );
    expect(parsed).toEqual([
      { type: 'text', text: '素材：' },
      {
        type: 'link',
        label: '百万官网',
        url: 'https://millionlive-theaterdays.idolmaster-official.jp/',
      },
      { type: 'text', text: '\n社区 (' },
      { type: 'link', label: 'https://example.com', url: 'https://example.com' },
      { type: 'text', text: ')' },
    ]);
  });
});
