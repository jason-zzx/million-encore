import type { TacticalCardConfig } from '../types/game';

/**
 * Single-use-per-battle Producer Tactical Pocket Cards.
 */
export const TACTICAL_CARDS: TacticalCardConfig[] = [
  {
    id: 'wild_transpose',
    name: '万能转调',
    targetMode: 'none',
    summary: '补齐当前共鸣轨所需音符，立即触发三维协奏或同色爆发。',
    effectKey: 'complete_resonance',
    shopPrice: 55,
  },
  {
    id: 'stamina_candy_pack',
    name: '紧急体力糖',
    targetMode: 'none',
    summary: '全队回复 28% 生命，并获得 +14 护盾。',
    effectKey: 'heal_party_28',
    shopPrice: 50,
  },
  {
    id: 'encore_overdrive',
    name: '极限安可指令',
    targetMode: 'none',
    summary: '本回合 +2 AP，并充能 +25% Encore。',
    effectKey: 'gain_2_ap_25_encore',
    shopPrice: 60,
  },
  {
    id: 'guard_formation',
    name: '紧急换防',
    targetMode: 'none',
    summary: '全队获得 +30 护盾与 1 层灵巧（溢出转为反击增伤）。',
    effectKey: 'party_shield_and_evade',
    shopPrice: 50,
  },
  {
    id: 'sound_cleanse',
    name: '音控净化',
    targetMode: 'single_enemy',
    summary: '清除共鸣轨杂音，削减目标 30 护盾并施加 2 回合破甲。',
    effectKey: 'cleanse_and_break',
    shopPrice: 45,
  },
  {
    id: 'double_harmony',
    name: '和声共鸣增幅',
    targetMode: 'active_idol',
    summary: '使选中偶像 2 回合攻击 +30%（可叠至 +75%），且下击必暴（不叠加）。',
    effectKey: 'buff_selected_idol',
    shopPrice: 52,
  },
  {
    id: 'shield_breaker_chord',
    name: '破盾震音炮',
    targetMode: 'none',
    summary: '削减敌方全体 45 护盾，并造成 45 点穿透伤害。',
    effectKey: 'break_all_shields',
    shopPrice: 58,
  },
  {
    id: 'quick_encore_charge',
    name: '疾速安可电池',
    targetMode: 'none',
    summary: '+45% Encore 充能，并回复 +1 AP。',
    effectKey: 'charge_encore_45',
    shopPrice: 55,
  },
];

export const CARD_MAP: Record<string, TacticalCardConfig> = Object.fromEntries(
  TACTICAL_CARDS.map((c) => [c.id, c]),
);
