import type { CampSynergyConfig, UnitSynergyConfig } from '../types/game';

/**
 * 9 zero-missing-member official Unit synergies with Cut-in RPG Ultimates.
 */
export const UNIT_SYNERGIES: UnitSynergyConfig[] = [
  {
    id: 'strawberry_pop_moon',
    name: 'STRAWBERRY POP MOON',
    members: ['mirai', 'shizuka', 'tsubasa'],
    effectSummary: '全队攻击 +16%，开局获得 +20 护盾。',
    ultimateSummary: '全体高伤暴击，全队 2 回合攻击 +25%（可叠至 +75%）。',
    cutInLine: '三颗流星，现在交汇在同一片夜空！',
    accentColor: '#ff6ba9',
  },
  {
    id: 'd_zeal',
    name: 'D/Zeal',
    members: ['shizuka', 'julia'],
    effectSummary: '静香或茱莉亚释放 2 AP 技能后追加穿甲追击。',
    ultimateSummary: '单体穿甲暴击重斩，对破甲目标伤害 ×1.5。',
    cutInLine: '歌声与吉他重叠——这就是我们的 D/Zeal！',
    accentColor: '#4e8dff',
  },
  {
    id: 'ophiuchus',
    name: 'Ophiuchus',
    members: ['kaori', 'tsumugi'],
    effectSummary: '护盾跨回合保留 58%，全队护盾与后援回复 +20%。',
    ultimateSummary: '全队回复 30% 生命，对敌方全体造成星光伤害。',
    cutInLine: '静谧星光之下，共鸣悄然奏响。',
    accentColor: '#8d8cff',
  },
  {
    id: 'seichou_chu_lover',
    name: '成长Chu→LOVER!!',
    members: ['yuriko', 'anna'],
    effectSummary: '百合子与杏奈释放技能额外 +3% Encore。',
    ultimateSummary: '全体元气暴击横扫，并返还 +1 AP。',
    cutInLine: '心意加速中！两个人的心动同步上线♪',
    accentColor: '#ff7ed4',
  },
  {
    id: 'charlotte_charlotte',
    name: 'Charlotte・Charlotte',
    members: ['matsuri', 'emily'],
    effectSummary: '战斗开局全队获得 +14 护盾。',
    ultimateSummary: '全队 +45 护盾与 1 层灵巧（可叠加），并造成全体暴击伤害。',
    cutInLine: '镜中公主的茶会，现在开席なのです！',
    accentColor: '#6de3d1',
  },
  {
    id: 'decided',
    name: 'Decided',
    members: ['matsuri', 'konomi'],
    effectSummary: '触发全队护盾或战斗内获金时，全队本场攻击 +3%（可叠至 +120%）。',
    ultimateSummary: '单体高额暴击爆破，获得 +45G 并全队回复 18% 生命。',
    cutInLine: '决意与优雅共存，绝不退让的舞台！',
    accentColor: '#f598b6',
  },
  {
    id: 'aile',
    name: 'アイル',
    members: ['tsubasa', 'julia', 'mizuki'],
    effectSummary: '全队暴伤 +30%，瑞希技能与追击无视护盾。',
    ultimateSummary: '单体 3 段必暴连斩，敌方全体施加 2 回合破甲。',
    cutInLine: '把未完成的旋律，唱成属于三人的飞翔之翼！',
    accentColor: '#ffbe4f',
  },
  {
    id: 'otome_storm',
    name: '乙女ストーム！',
    members: ['mirai', 'tsubasa', 'yuriko', 'anna', 'mizuki'],
    partialCount: 3,
    partialEffectSummary: '3人：每回合全队首招伤害 ×1.18。',
    partialUltimateSummary: '全体疾风暴击打击，并返还 +1 AP。',
    effectSummary: '每回合全队首招伤害 ×1.75，上限与起始 +1 AP。',
    ultimateSummary: '全体毁灭风暴暴击，并返还 +3 AP。',
    cutInLine: '五人的青春风暴，谁也挡不住！Growing Storm!!',
    accentColor: '#ff5277',
  },
  {
    id: 'team_8th',
    name: 'MILLIONSTARS Team8th',
    members: ['mirai', 'shizuka', 'tsubasa', 'kaori', 'tsumugi'],
    partialCount: 3,
    partialEffectSummary: '3人：战斗开局全队攻击 +10%。',
    partialUltimateSummary: '全体穿甲暴击，全队回复 18% 生命并打断敌方蓄力。',
    effectSummary: '战斗开局全队攻击 +20%，并获得 +18 护盾。',
    ultimateSummary: '全体穿甲暴击，全队回复 35% 生命与 +40 护盾并打断蓄力。',
    cutInLine: '从这里开始的连接，将延续到下一个舞台！',
    accentColor: '#77c3ff',
  },
];

export const CAMP_SYNERGIES: CampSynergyConfig[] = [
  {
    camp: 'princess',
    label: 'Princess',
    color: '#ff4d94',
    thresholds: [
      { count: 2, summary: '全队技能基础伤害 +15%。' },
      { count: 4, summary: '每次协同或反击追伤后，追加 1 次赤红暴击追击。' },
    ],
  },
  {
    camp: 'fairy',
    label: 'Fairy',
    color: '#4cb5ff',
    thresholds: [
      { count: 2, summary: '全队暴击率 +20%，破甲易伤提至 +45%。' },
      { count: 4, summary: '旋律共鸣轨的伤害与护盾倍率 ×1.4。' },
    ],
  },
  {
    camp: 'angel',
    label: 'Angel',
    color: '#ffd84d',
    thresholds: [
      { count: 2, summary: '战后金币 +25%，Encore 充能速度 +25%。' },
      { count: 4, summary: '开局及每回合上限 +1 AP，后援回血翻倍。' },
    ],
  },
];
