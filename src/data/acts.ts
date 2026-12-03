import type { ActConfig } from '../types/game';

export const ACTS: ActConfig[] = [
  {
    act: 1,
    title: 'Act 1 · 秘境与玩偶大暴走',
    worldName: '765 剧场·暴走游园庭院',
    biomeKey: 'courtyard',
    activeCap: 3,
    benchCap: 1,
    mobEncounters: [
      ['akane_doll', 'akane_doll'],
      ['mini_chupa', 'akane_doll'],
      ['mini_chupa', 'mini_chupa'],
    ],
    eliteEncounters: [['gyokai_trooper', 'akane_doll']],
    bossEncounter: ['boss_chupacabra'],
    bossTitle: '断崖绝壁卓柏卡布拉王',
  },
  {
    act: 2,
    title: 'Act 2 · 星光特摄都市',
    worldName: '偶像英雄·夜霓虹战区',
    biomeKey: 'tokusatsu',
    activeCap: 4,
    benchCap: 2,
    mobEncounters: [
      ['destrudo_grunt', 'destrudo_grunt'],
      ['death_chuppa', 'destrudo_grunt'],
      ['destrudo_grunt', 'death_chuppa'],
    ],
    eliteEncounters: [['dark_sailor', 'destrudo_grunt']],
    bossEncounter: ['boss_destraon'],
    bossTitle: '暗黑巨兽デストラオン',
  },
  {
    act: 3,
    title: 'Act 3 · 剑与魔法魔王城',
    worldName: '天空骑士团·魔王殿',
    biomeKey: 'castle',
    activeCap: 5,
    benchCap: 3,
    mobEncounters: [
      ['grimoire_mimic', 'giroppon_golem'],
      ['grimoire_mimic', 'grimoire_mimic'],
      ['giroppon_golem', 'giroppon_golem'],
    ],
    eliteEncounters: [['four_kings_shadow', 'grimoire_mimic']],
    bossEncounter: ['boss_demon_queen'],
    bossTitle: '天空魔王·天空桥朋花',
  },
  {
    act: 4,
    title: 'Act 4 · 765 时空裂隙',
    worldName: 'MILLION PHANTOM 终极舞台',
    biomeKey: 'rift',
    activeCap: 5,
    benchCap: 3,
    mobEncounters: [
      ['escape_error', 'noise_phantom'],
      ['noise_phantom', 'noise_phantom'],
      ['escape_error', 'escape_error'],
    ],
    eliteEncounters: [
      ['akane_doll_mk2', 'noise_phantom'],
      ['death_chuppa', 'four_kings_shadow'],
    ],
    bossEncounter: ['boss_million_phantom'],
    bossTitle: '终焉剧本聚合体',
  },
];

export const ACT_MAP: Record<1 | 2 | 3 | 4, ActConfig> = {
  1: ACTS[0],
  2: ACTS[1],
  3: ACTS[2],
  4: ACTS[3],
};
