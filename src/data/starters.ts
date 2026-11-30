import type { StarterPackConfig } from '../types/game';

/**
 * 4 completely disjoint 3-idol starter packs covering all 12 MVP idols.
 */
export const STARTER_PACKS: StarterPackConfig[] = [
  {
    id: 'starter_signals',
    name: '王道信号灯',
    tagline: '勇者 + 水月影忍 + 光刃战姬，均衡输出与高暴击的标准开局',
    leaderId: 'mirai',
    idolIds: ['mirai', 'shizuka', 'tsubasa'],
    starterRelicId: 'theater_ticket',
    starterPocketCardIds: ['wild_transpose'],
    accentColor: '#ff6ba9',
  },
  {
    id: 'starter_storm',
    name: '空想电波风暴',
    tagline: '天空勇者 + 圣剑姬骑士 + 沉默奇术师，主打高爆发与破甲控场',
    leaderId: 'yuriko',
    idolIds: ['yuriko', 'anna', 'mizuki'],
    starterRelicId: 'anna_handheld',
    starterPocketCardIds: ['sound_cleanse'],
    accentColor: '#a67dff',
  },
  {
    id: 'starter_tea_party',
    name: '童话与大人茶会',
    tagline: '大魔法师 + 破魔巫女 + 魅惑魔女，护盾续航兼备金币爆发',
    leaderId: 'matsuri',
    idolIds: ['matsuri', 'emily', 'konomi'],
    starterRelicId: 'marshmallow_jar',
    starterPocketCardIds: ['guard_formation'],
    accentColor: '#5ad2c1',
  },
  {
    id: 'starter_songstress',
    name: '歌姬与摇滚金泽',
    tagline: '圣咏修女 + 和风舞姬 + 任侠剑客，铜墙铁壁奶盾配穿甲灵舞',
    leaderId: 'kaori',
    idolIds: ['kaori', 'tsumugi', 'julia'],
    starterRelicId: 'unfinished_score',
    starterPocketCardIds: ['stamina_candy_pack'],
    accentColor: '#4cb5ff',
  },
];
