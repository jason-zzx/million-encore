import type { ActForecastConfig, SuddenBonusConfig, TheaterEventConfig } from '../types/game';

export const THEATER_EVENTS: TheaterEventConfig[] = [
  {
    id: 'ev_marshmallow_tea',
    title: '异世界露营的棉花糖下午茶',
    speakerId: 'matsuri',
    dialogue: 'ほ？制作人，公主带了满满一罐魔法棉花糖なのです！要不要趁休息分给大家补充魔力呢？',
    choices: [
      {
        id: 'eat_together',
        label: '全员一起享用甜点！',
        effectSummary: '全队回复 35% 生命，永久攻击 +3。',
        outcomeSummary: '全队回复 35% 生命，永久攻击 +3。',
        effectKey: 'heal_35_atk_3',
      },
      {
        id: 'pack_supplies',
        label: '打包换取旅途军需经费',
        effectSummary: '获得 +55G。',
        outcomeSummary: '获得 +55G。',
        effectKey: 'gain_funds_55',
      },
    ],
  },
  {
    id: 'ev_anna_dungeon_chest',
    title: '迷宫深处的闪光宝箱',
    speakerId: 'anna',
    dialogue: '制作人……这个箱子的涂装和杏奈玩过的 RPG 隐藏宝箱一模一样……里面有宝物也有陷阱，要怎么处理……',
    choices: [
      {
        id: 'open_direct',
        label: '强行拆解陷阱并开箱！',
        hasRisk: true,
        effectSummary: '全队损失 10% 当前生命，获得 1 件随机遗物与 +25G。',
        outcomeSummary: '全队承受 10% 生命擦伤，带走了宝物与 +25G！',
        effectKey: 'relic_for_10_hp',
      },
      {
        id: 'disarm_safe',
        label: '只收走箱子旁的补给包',
        effectSummary: '获得「紧急体力糖」与 +35G。',
        outcomeSummary: '获得「紧急体力糖」与 +35G。',
        effectKey: 'pocket_card_and_35',
      },
    ],
  },
  {
    id: 'ev_shizuka_udon',
    title: '驿站里的手打热乌冬',
    speakerId: 'shizuka',
    dialogue: '前面路过一家还在营业的暖心乌冬摊！制作人，吃碗热乌冬再继续往前赶路吧。',
    choices: [
      {
        id: 'extra_large_udon',
        label: '请全队吃豪华天妇罗乌冬',
        hasRisk: true,
        effectSummary: '花费 40G，全队回满生命且永久攻击 +3。',
        outcomeSummary: '花费 40G，全员回满生命且永久攻击 +3！',
        effectKey: 'pay_40_full_heal_atk_3',
      },
      {
        id: 'simple_udon',
        label: '免费试喝一碗清汤',
        effectSummary: '全队回复 25% 生命。',
        outcomeSummary: '全队回复 25% 生命。',
        effectKey: 'free_heal_25',
      },
    ],
  },
  {
    id: 'ev_mizuki_magic',
    title: '真壁瑞希的异界扑克占卜',
    speakerId: 'mizuki',
    dialogue: '制作人，请从这几张牌里选一张…なんです。魔术的结果，马上揭晓。',
    choices: [
      {
        id: 'draw_card',
        label: '抽取中间的神秘暗牌',
        hasRisk: true,
        effectSummary: '随机获得 1 件未持有的遗物。',
        outcomeSummary: '魔术成功！从牌背变出了以下遗物：',
        effectKey: 'gain_relic_only',
      },
      {
        id: 'take_supply',
        label: '收下稳妥的旅行筹码',
        effectSummary: '获得 +50G 与「万能转调」。',
        outcomeSummary: '获得 +50G 与 1 张「万能转调」。',
        effectKey: 'gain_50_and_wild',
      },
    ],
  },
  {
    id: 'ev_konomi_lecture',
    title: '木实姐的“冒险账本特训”',
    speakerId: 'konomi',
    dialogue: '就算穿越到剑与魔法的世界，旅行预算也得精打细算才行！来，先盘点一下战利品吧。',
    choices: [
      {
        id: 'count_gold',
        label: '整理行囊，变现多余物资',
        effectSummary: '获得 +65G。',
        outcomeSummary: '变现成功，获得 +65G。',
        effectKey: 'gain_funds_65',
      },
      {
        id: 'weapon_polish',
        label: '磨练装备与舞台身姿',
        effectSummary: '全员永久攻击 +3、最大生命 +15。',
        outcomeSummary: '全员永久攻击 +3、最大生命 +15！',
        effectKey: 'team_atk_3_hp_15',
      },
    ],
  },
  // ===== 5 NEW M2 RICH EVENTS =====
  {
    id: 'ev_minako_fried_rice',
    title: '美奈子中华餐馆的异界分店',
    speakerId: 'mirai',
    dialogue: '咦咦！？为什么异世界路边也摆着“佐竹饭店·大胃王特盛”的招牌呀——这份量也太惊人了吧！',
    choices: [
      {
        id: 'challenge_mega_rice',
        label: '挑战“美奈子的地狱特大份炒饭”！',
        hasRisk: true,
        effectSummary: '获得双刃遗物「美奈子的地狱特大份炒饭」：生命+35%、攻+18%、首回合AP-1。',
        outcomeSummary: '全员咽下比脸还大的炒饭山，收下双刃遗物！',
        effectKey: 'cursed_fried_rice_relic',
      },
      {
        id: 'normal_portion',
        label: '只要正常小份蛋炒饭并带走便当',
        effectSummary: '全队回复 30% 生命，并获得「紧急体力糖」。',
        outcomeSummary: '全队回复 30% 生命，并获得「紧急体力糖」。',
        effectKey: 'heal_30_and_candy',
      },
    ],
  },
  {
    id: 'ev_takagi_express',
    title: '高木社长的加密急件',
    speakerId: 'kaori',
    dialogue: '制作人，刚才一只信鸽送来了高木社长盖着火漆印的特急商业契约，好像能大幅降低旅商工坊的价格…',
    choices: [
      {
        id: 'sign_contract',
        label: '签下加急商业契约！',
        hasRisk: true,
        effectSummary: '获得双刃遗物「高木社长的加急契约」：工坊7折，开局全员耗血10%。',
        outcomeSummary: '契约成立！之后美咲工坊享 7 折，代价是开局耗血 10%。',
        effectKey: 'cursed_rush_contract_relic',
      },
      {
        id: 'collect_allowance',
        label: '婉拒加班，只领走差旅补贴与电池',
        effectSummary: '获得 +45G 与「疾速安可电池」。',
        outcomeSummary: '收下了 +45G 与「疾速安可电池」。',
        effectKey: 'funds_45_and_battery',
      },
    ],
  },
  {
    id: 'ev_yuriko_forbidden_grimoire',
    title: '风之战士的古书遗迹',
    speakerId: 'yuriko',
    dialogue: '这本浮在半空中的古代魔导书…散发着浓郁的奇幻冒险气息！好像记载着能够突破极限的秘技！',
    choices: [
      {
        id: 'study_grimoire',
        label: '全神贯注抄录奥义',
        hasRisk: true,
        effectSummary: '损失全队 20% 当前生命，随机 1 名未满星偶像升 1 星。',
        outcomeSummary: '克服反噬悟出奥义，小队成员完成星级突破！',
        effectKey: 'hp_20_star_up_idol',
      },
      {
        id: 'grab_bookmark',
        label: '从封底抽出一张古代锦囊',
        effectSummary: '获得「破盾震音炮」与「和声共鸣增幅」。',
        outcomeSummary: '收入「破盾震音炮」与「和声共鸣增幅」。',
        effectKey: 'two_attack_cards',
      },
    ],
  },
  {
    id: 'ev_julia_street_live',
    title: '废墟广场的即兴路演',
    speakerId: 'julia',
    dialogue: '这片废墟的回声意外很棒啊，搭档。要不要趁现在来一场不插电热身 Live，找回共鸣的手感？',
    choices: [
      {
        id: 'rock_encore',
        label: '全力轰鸣！练习三色共鸣合奏',
        effectSummary: '全员永久攻击 +4，获得「万能转调」。',
        outcomeSummary: '全员永久攻击 +4，并带走「万能转调」。',
        effectKey: 'atk_4_and_wild',
      },
      {
        id: 'busking_tips',
        label: '向路过的友善妖精收取打赏',
        effectSummary: '获得 +75G。',
        outcomeSummary: '小妖精们留下了 +75G！',
        effectKey: 'gain_funds_75',
      },
    ],
  },
  {
    id: 'ev_ami_mami_prank_box',
    title: '双子遗落的惊喜魔盒',
    speakerId: 'tsubasa',
    dialogue: '咦～盒盖上写着“给大哥和大家的超级加速神器，千万别转太紧♪——亚美真美”！怎么办制作人？',
    choices: [
      {
        id: 'wind_the_spring',
        label: '拧紧发条带着走！',
        hasRisk: true,
        effectSummary: '获得双刃遗物「亚美真美的恶作剧发条」：每回合+1AP，敌方伤害+18%。',
        outcomeSummary: '发条高速旋转！之后每回合 +1 AP，敌人伤害提高 18%。',
        effectKey: 'cursed_prank_spring_relic',
      },
      {
        id: 'sell_parts',
        label: '拆解零件卖给黑市商人换取安全补给',
        hasRisk: true,
        effectSummary: '花费 25G 换取 1 件随机常规遗物。',
        outcomeSummary: '花费 25G 从黑市商人手中换到了以下遗物：',
        effectKey: 'pay_25_random_relic',
      },
    ],
  },
  // ===== RARE THEATER EVENTS (~8% chance) =====
  {
    id: 'ev_pond_fishing',
    title: '剧场秘境池塘的传说垂钓',
    speakerId: 'mizuki',
    isRare: true,
    dialogue:
      '这里竟然藏着和剧场深处一模一样的秘境池塘…なんです。水面下似乎有金色反光，不过据说也有概率钓到极其暴躁的大家伙。',
    choices: [
      {
        id: 'cast_golden_rod',
        label: '甩出金色鱼竿！',
        hasRisk: true,
        effectSummary: '70% 钓到 1 件随机稀有遗物与 +45G；30% 钓出池塘暴怒卓柏卡布拉迎战（胜后掉落稀有遗物 3 选 1 与 +55G）。',
        outcomeSummary: '金色鱼线瞬间绷直——',
        effectKey: 'pond_legendary_fishing',
      },
      {
        id: 'feed_pond_fish',
        label: '在池畔稍作歇息并整理补给',
        effectSummary: '全队回复 30% 生命，并获得 1 张随机战术锦囊。',
        outcomeSummary: '池塘微风拂面，全队恢复状态并收好补给锦囊！',
        effectKey: 'pond_safe_rest',
      },
    ],
  },
  {
    id: 'ev_producer_card',
    title: '时光缝隙里遗落的制作人名片',
    speakerId: 'mirai',
    isRare: true,
    dialogue:
      '咦？制作人你看，剧本页脚夹着一张闪着三色金边的「765PRO 制作人名片」！背面好像还写着“无论何时都要守护大家的笑容”呢♪',
    choices: [
      {
        id: 'claim_p_card',
        label: '郑重收好「制作人的名片」',
        effectSummary: '获得隐藏稀有遗物「制作人的名片」：每战首挡致命伤（76HP+39盾），彩蝶反转概率翻倍。',
        outcomeSummary: '将信赖与约定收入怀中，获得了隐藏遗物：',
        effectKey: 'secret_p_business_card',
      },
      {
        id: 'leave_with_tip',
        label: '整理遗落经费与应急干粮',
        effectSummary: '获得 +76G 并全队回复 20% 生命。',
        outcomeSummary: '收下了 +76G 备用经费，全员状态轻快回升！',
        effectKey: 'gain_funds_76',
      },
    ],
  },
];

export const SUDDEN_BONUSES: SuddenBonusConfig[] = [
  {
    id: 'sudden_takagi_chest',
    title: '突发惊喜：高木社长的空投补给箱',
    speakerId: 'kaori',
    dialogue: '哎呀制作人，前面发现了一个印着 765 徽章的空投补给箱！里面装着社长特别准备的经费和秘宝呢♪',
    rewardLabel: '+55G 与 1 张「极限安可指令」',
    effectKey: 'bonus_gold_and_card',
  },
  {
    id: 'sudden_misaki_gift',
    title: '突发惊喜：美咲送来的新缝制护符',
    speakerId: 'mirai',
    dialogue: '太好啦制作人！刚才遇上巡逻的小鸟和美咲小姐，她特意托我把这件加护遗物交给大家！',
    rewardLabel: '获得下列随机遗物',
    effectKey: 'bonus_relic',
  },
  {
    id: 'sudden_tsubasa_snack',
    title: '突发惊喜：午后甜甜圈补给',
    speakerId: 'megumi',
    dialogue: '趁着怪物还没发现这里，大家先把这些刚带上的甜甜圈分着吃了吧♪ 补充好体力立刻就能精神满满继续出发！',
    rewardLabel: '全队回复 30% 生命，永久攻击 +3',
    effectKey: 'bonus_heal_and_atk',
  },
];

export const ACT_FORECASTS: ActForecastConfig[] = [
  {
    id: 'forecast_vocal_wind',
    title: '高歌回响之地',
    summary: '本幕 Vocal 偶像基础攻击 +15%。',
    effectKey: 'vocal_atk_15',
  },
  {
    id: 'forecast_dance_breeze',
    title: '疾风步履加护',
    summary: '本幕触发「Da×3」额外回复全队 10% 生命。',
    effectKey: 'da_resonance_heal',
  },
  {
    id: 'forecast_visual_prism',
    title: '星光折射领域',
    summary: '本幕开局全队 +18 护盾与 +15% Encore。',
    effectKey: 'start_shield_encore',
  },
  {
    id: 'forecast_gold_rush',
    title: '宝藏剧场嘉年华',
    summary: '本幕战斗金币掉落 +30%。',
    effectKey: 'gold_30',
  },
];
