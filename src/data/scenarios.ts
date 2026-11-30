import type { ScenarioConfig } from '../types/game';

/**
 * Scenario plugin slots. MVP unlocks mainline Theater Adventure and shows locked preview cards.
 */
export const SCENARIOS: ScenarioConfig[] = [
  {
    id: 'theater_tour',
    title: '765 剧场时空冒险录',
    subtitle: '穿越暴走剧本异世界，集结伙伴与组合必杀技夺回剧场秩序！',
    themeTag: '主线冒险',
    unlocked: true,
    accentColor: '#c93b5b',
    actCountNormal: 3,
    actCountMM: 4,
  },
  {
    id: 'saint_million',
    title: '圣百万女学园·神秘校舍',
    subtitle: '学园异变篇双人共鸣规则与专属奇遇（后续版本开放）',
    themeTag: '扩展剧本',
    unlocked: false,
    lockReason: '后续版本开放',
    accentColor: '#38bdf8',
    actCountNormal: 3,
    actCountMM: 4,
  },
  {
    id: 'island_mansion',
    title: '孤岛洋馆的暴风雨夜',
    subtitle: '推理搜证探索模式与特殊 Boss 机制（后续版本开放）',
    themeTag: '扩展剧本',
    unlocked: false,
    lockReason: '后续版本开放',
    accentColor: '#a855f7',
    actCountNormal: 3,
    actCountMM: 4,
  },
];
