import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ABOUT_CONFIG } from '../aboutConfig';
import { parseAboutRichText } from '../../components/GuideAndAboutModals';
import { ACTS } from '../acts';
import {
  getCardAsset,
  getEnemyAsset,
  getIdolAssets,
  getIdolStageSprite,
  getMapBackgroundAsset,
  getRelicAsset,
  getTitleBackgroundAsset,
  getTrainingAsset,
} from '../assetManifest';
import { ATLAS_FRAMES, ATLAS_PAGES, type SpriteId } from '../atlasManifest.generated';
import { CARD_MAP, TACTICAL_CARDS } from '../cards';
import { ENEMIES, ENEMY_MAP } from '../enemies';
import { THEATER_EVENTS } from '../events';
import { getTodayBirthdayIdols, IDOL_BIRTHDAYS, IDOLS, IDOL_MAP } from '../idols';
import { CATALOG_RELICS, OWNER_RELIC_MAP, RELICS, RELIC_MAP } from '../relics';
import { SCENARIOS } from '../scenarios';
import { STARTER_PACKS } from '../starters';
import { buildStoryScene, getRescueDialogue, type StorySceneKey } from '../story';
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
  it('has 21 idols with 7-7-7 Camp and 7 Vo / 6 Da / 8 Vi distribution (all 3 specs per camp)', () => {
    expect(IDOLS).toHaveLength(21);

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

    expect(campCounts).toEqual({ princess: 7, fairy: 7, angel: 7 });
    expect(specCounts).toEqual({ vocal: 7, dance: 6, visual: 8 });
    expect(specsPerCamp.princess.size).toBe(3);
    expect(specsPerCamp.fairy.size).toBe(3);
    expect(specsPerCamp.angel.size).toBe(3);
  });

  it('has 21 valid zero-missing-member unit synergies and every idol belongs to >=2 full units', () => {
    expect(UNIT_SYNERGIES).toHaveLength(21);
    expect(CAMP_SYNERGIES).toHaveLength(3);

    const unitCountPerIdol = new Map<IdolId, number>();
    for (const unit of UNIT_SYNERGIES) {
      expect(unit.members.length).toBeGreaterThanOrEqual(2);
      for (const memberId of unit.members) {
        expect(IDOL_MAP[memberId]).toBeDefined();
        unitCountPerIdol.set(memberId, (unitCountPerIdol.get(memberId) ?? 0) + 1);
      }
    }
    expect(unitCountPerIdol.size).toBe(21);
    for (const idol of IDOLS) {
      expect(unitCountPerIdol.get(idol.id) ?? 0).toBeGreaterThanOrEqual(2);
    }
  });

  it('has 4 disjoint 3-idol starter packs covering 12 starter idols, each activating >=1 unit synergy and unique starter relic', () => {
    expect(STARTER_PACKS).toHaveLength(4);
    const seen = new Set<IdolId>();
    const seenRelics = new Set<string>();

    for (const pack of STARTER_PACKS) {
      expect(pack.idolIds).toHaveLength(3);
      expect(pack.idolIds).toContain(pack.leaderId);
      const relic = RELIC_MAP[pack.starterRelicId];
      expect(relic).toBeDefined();
      expect(relic.rarity).toBe('starter');
      expect(seenRelics.has(pack.starterRelicId)).toBe(false);
      seenRelics.add(pack.starterRelicId);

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
    expect(RELICS.filter((r) => r.rarity === 'starter')).toHaveLength(4);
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
    expect(RELICS.length).toBeGreaterThanOrEqual(27);
    expect(CATALOG_RELICS).toHaveLength(26);
    expect(CATALOG_RELICS.every((r) => !r.hidden)).toBe(true);
    expect(RELIC_MAP.p_business_card?.hidden).toBe(true);
    expect(Object.keys(OWNER_RELIC_MAP)).toHaveLength(10);
    for (const [rid, owner] of Object.entries(OWNER_RELIC_MAP)) {
      expect(RELIC_MAP[rid]).toBeDefined();
      expect(IDOL_MAP[owner.idolId]).toBeDefined();
    }
    expect(Object.keys(IDOL_BIRTHDAYS)).toHaveLength(21);
    for (const idol of IDOLS) {
      const bday = IDOL_BIRTHDAYS[idol.id];
      expect(bday.month).toBeGreaterThanOrEqual(1);
      expect(bday.month).toBeLessThanOrEqual(12);
      expect(bday.day).toBeGreaterThanOrEqual(1);
      expect(bday.day).toBeLessThanOrEqual(31);
    }
    expect(getTodayBirthdayIdols(new Date(2026, 5, 28))).toEqual(['mirai']);
    expect(THEATER_EVENTS.length).toBeGreaterThanOrEqual(12);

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

    // Verify Tomoka Act 3 Boss light/dark mirror easter egg and strict Maria speech discipline
    const mirrorIntro = buildStoryScene('boss_intro_3', 'tsumugi', ['tsumugi', 'emily', 'tomoka']);
    const mirrorIntroText = mirrorIntro.lines.map((l) => l.text).join(' ');
    expect(mirrorIntroText).toContain('うふふ♪');
    expect(mirrorIntroText).not.toContain('ほほほ');

    const mirrorRescue = getRescueDialogue('boss_demon_queen', ['tsumugi', 'emily', 'tomoka']) ?? '';
    expect(mirrorRescue).toContain('うふふ♪');
    expect(mirrorRescue).not.toContain('ほほほ');
    expect(IDOL_MAP.tomoka.stageBubbles.join(' ')).not.toContain('ほほほ');
  });

  it('has all source PNGs, packed <=1024x1024 atlases, synchronized manifest frames, and hashed background assets', () => {
    const publicAssetsDir = path.resolve(process.cwd(), 'public/assets');
    expect(fs.existsSync(publicAssetsDir)).toBe(false);

    const spritesDir = path.resolve(process.cwd(), 'assets/sprites');
    const atlasesDir = path.resolve(process.cwd(), 'src/assets/atlases');

    const assertAtlasFrame = (spriteId: SpriteId, width: number, height: number) => {
      const frame = ATLAS_FRAMES[spriteId];
      expect(frame).toBeDefined();
      expect(frame.w).toBe(width);
      expect(frame.h).toBe(height);
      const page = ATLAS_PAGES[frame.page];
      expect(page).toBeDefined();
      expect(frame.x).toBeGreaterThanOrEqual(0);
      expect(frame.y).toBeGreaterThanOrEqual(0);
      expect(frame.x + frame.w).toBeLessThanOrEqual(page.width);
      expect(frame.y + frame.h).toBeLessThanOrEqual(page.height);
    };

    for (const page of Object.values(ATLAS_PAGES)) {
      const pagePath = path.join(atlasesDir, page.file);
      expect(fs.existsSync(pagePath)).toBe(true);
      expect(page.width).toBeLessThanOrEqual(1024);
      expect(page.height).toBeLessThanOrEqual(1024);
      expect(readPngDimensions(pagePath)).toEqual({ width: page.width, height: page.height });
    }

    const sourcePngCount = fs
      .readdirSync(spritesDir, { recursive: true })
      .filter((f) => String(f).endsWith('.png')).length;
    expect(Object.keys(ATLAS_FRAMES)).toHaveLength(sourcePngCount);

    const idolsDir = path.join(spritesDir, 'idols');
    for (const idol of IDOLS) {
      const idlePath = path.join(idolsDir, idol.id, 'stage-idle.png');
      const appealPath = path.join(idolsDir, idol.id, 'stage-appeal.png');
      const portraitPath = path.join(idolsDir, idol.id, 'portrait.png');

      expect(fs.existsSync(idlePath)).toBe(true);
      expect(fs.existsSync(appealPath)).toBe(true);
      expect(fs.existsSync(portraitPath)).toBe(true);

      expect(readPngDimensions(idlePath)).toEqual({ width: 64, height: 64 });
      expect(readPngDimensions(appealPath)).toEqual({ width: 64, height: 64 });
      expect(readPngDimensions(portraitPath)).toEqual({ width: 64, height: 64 });

      const idolAssets = getIdolAssets(idol.id);
      assertAtlasFrame(idolAssets.stageIdle, 64, 64);
      assertAtlasFrame(idolAssets.stageAppeal, 64, 64);
      assertAtlasFrame(idolAssets.portrait, 64, 64);

      if (idol.id === 'anna') {
        const onIdlePath = path.join(idolsDir, 'anna', 'stage-on-idle.png');
        const onAppealPath = path.join(idolsDir, 'anna', 'stage-on-appeal.png');
        expect(fs.existsSync(onIdlePath)).toBe(true);
        expect(fs.existsSync(onAppealPath)).toBe(true);
        expect(readPngDimensions(onIdlePath)).toEqual({ width: 64, height: 64 });
        expect(readPngDimensions(onAppealPath)).toEqual({ width: 64, height: 64 });
        expect(getIdolStageSprite('anna', false, false)).toBe('idols/anna/stage-idle');
        expect(getIdolStageSprite('anna', true, false)).toBe('idols/anna/stage-appeal');
        expect(getIdolStageSprite('anna', false, true)).toBe('idols/anna/stage-on-idle');
        expect(getIdolStageSprite('anna', true, true)).toBe('idols/anna/stage-on-appeal');
        assertAtlasFrame('idols/anna/stage-on-idle', 64, 64);
        assertAtlasFrame('idols/anna/stage-on-appeal', 64, 64);
      }
    }

    const enemiesDir = path.join(spritesDir, 'enemies');
    expect(ENEMIES).toHaveLength(16);
    for (const enemy of ENEMIES) {
      expect(enemy.flavorBio.length).toBeGreaterThan(10);
      expect(enemy.battleLines.length).toBeGreaterThanOrEqual(2);
      const enemyPath = path.join(enemiesDir, `${enemy.id}.png`);
      expect(fs.existsSync(enemyPath)).toBe(true);
      expect(readPngDimensions(enemyPath)).toEqual({
        width: enemy.spriteSize,
        height: enemy.spriteSize,
      });
      assertAtlasFrame(getEnemyAsset(enemy.id), enemy.spriteSize, enemy.spriteSize);
    }

    const relicsDir = path.join(spritesDir, 'relics');
    for (const relic of RELICS) {
      const iconPath = path.join(relicsDir, `${relic.id}.png`);
      expect(fs.existsSync(iconPath)).toBe(true);
      expect(readPngDimensions(iconPath)).toEqual({ width: 32, height: 32 });
      assertAtlasFrame(getRelicAsset(relic.id), 32, 32);
    }

    const cardsDir = path.join(spritesDir, 'cards');
    for (const card of TACTICAL_CARDS) {
      const iconPath = path.join(cardsDir, `${card.id}.png`);
      expect(fs.existsSync(iconPath)).toBe(true);
      expect(readPngDimensions(iconPath)).toEqual({ width: 32, height: 32 });
      assertAtlasFrame(getCardAsset(card.id), 32, 32);
    }

    const trainingsDir = path.join(spritesDir, 'trainings');
    for (const camp of ['princess', 'fairy', 'angel'] as const) {
      const iconPath = path.join(trainingsDir, `${camp}.png`);
      expect(fs.existsSync(iconPath)).toBe(true);
      expect(readPngDimensions(iconPath)).toEqual({ width: 32, height: 32 });
      assertAtlasFrame(getTrainingAsset(camp), 32, 32);
    }

    const srcAssetsDir = path.resolve(process.cwd(), 'src/assets');
    for (const biome of ['courtyard', 'tokusatsu', 'castle', 'rift'] as const) {
      const mapPath = path.join(srcAssetsDir, 'maps', `${biome}.png`);
      expect(fs.existsSync(mapPath)).toBe(true);
      expect(readPngDimensions(mapPath)).toEqual({ width: 480, height: 270 });
      expect(getMapBackgroundAsset(biome).length).toBeGreaterThan(0);
    }

    const titleBgPath = path.join(srcAssetsDir, 'ui', 'title_bg.png');
    expect(fs.existsSync(titleBgPath)).toBe(true);
    expect(readPngDimensions(titleBgPath)).toEqual({ width: 1280, height: 720 });
    expect(getTitleBackgroundAsset().length).toBeGreaterThan(0);
  });

  it('has valid configurable ABOUT_CONFIG metadata and parses markdown/bare links', () => {
    expect(ABOUT_CONFIG.gameTitle).toBe('MILLION ENCORE!');
    expect(ABOUT_CONFIG.subtitle.length).toBeGreaterThan(2);
    expect(ABOUT_CONFIG.publicUrl).toMatch(/^https?:\/\//);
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
