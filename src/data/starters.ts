import type { StarterPackConfig } from '../types/game';

/**
 * 4 disjoint classic 3-idol unit starter packs (12 starter idols; remaining 9 idols recruited in-run).
 */
export const STARTER_PACKS: StarterPackConfig[] = [
  {
    id: 'starter_spm',
    name: 'Strawberry Pop Moon',
    tagline: '王道均衡速杀、剑气叠层与高暴击的标准开局',
    leaderId: 'mirai',
    idolIds: ['mirai', 'shizuka', 'tsubasa'],
    starterRelicId: 'theater_ticket',
    starterPocketCardIds: ['wild_transpose'],
    accentColor: '#ff6ba9',
  },
  {
    id: 'starter_tristar',
    name: 'TriStar Vision',
    tagline: '天然三色齐备的三维协奏与协同连携铁三角',
    leaderId: 'kotoha',
    idolIds: ['kotoha', 'megumi', 'elena'],
    starterRelicId: 'tristar_baton',
    starterPocketCardIds: ['double_harmony'],
    accentColor: '#4fb3a3',
  },
  {
    id: 'starter_hanasakuya',
    name: '花咲夜（Hanasakuya）',
    tagline: '开局激活 Fairy×2 且三色齐备的和风灵巧弹反、蓄印一闪与圣母控场队',
    leaderId: 'tsumugi',
    idolIds: ['tsumugi', 'emily', 'tomoka'],
    starterRelicId: 'hanasakuya_fan',
    starterPocketCardIds: ['guard_formation'],
    accentColor: '#a67dff',
  },
  {
    id: 'starter_tintme',
    name: 'TIntMe!',
    tagline: '高频 Vi×3 叠盾充能、探险获金与 Encore 下克上逆袭队',
    leaderId: 'momoko',
    idolIds: ['momoko', 'iku', 'tamaki'],
    starterRelicId: 'tintme_picture_book',
    starterPocketCardIds: ['quick_encore_charge'],
    accentColor: '#efb864',
  },
];
