import { ENEMY_MAP } from './enemies';
import { IDOL_MAP } from './idols';
import type { Difficulty, EnemyId, IdolId } from '../types/game';

export interface StoryLine {
  speakerType: 'narrator' | 'idol' | 'enemy';
  speakerId?: IdolId | EnemyId;
  speakerName?: string;
  text: string;
}

export interface StoryScene {
  id: string;
  title: string;
  lines: StoryLine[];
}

export type StorySceneKey =
  | 'prologue'
  | 'act_1_intro'
  | 'act_2_intro'
  | 'act_3_intro'
  | 'act_4_intro'
  | 'boss_intro_1'
  | 'boss_intro_2'
  | 'boss_intro_3'
  | 'boss_intro_4'
  | 'epilogue_normal'
  | 'epilogue_mm';

function idolLabel(id: IdolId): string {
  const c = IDOL_MAP[id];
  return `${c.name} (${c.rpgClass})`;
}

/**
 * In-character Idol Dialogue Pools keyed by Million Live traits & personality!
 */
const PROLOGUE_LINES: Record<IdolId, string> = {
  mirai: '哇啊——！？刚刚舞台灯光一闪，整个排练室居然和剧本里的异世界连在一起啦！超厉害的，就像 RPG 开场一样诶！',
  shizuka: '等、等等一下啊！为什么普通排练到一半会突然掉进异世界里呀！！制作人你倒是快想想办法呀——！？',
  tsubasa: 'えへへ～这样反倒比一直反复走台位有趣多了嘛♪ 对了静香，你慌张得都要同手同脚咯～',
  yuriko: '来了……！剧本中沉睡的异界之门终于在今天响应呼唤了！风之战士七尾百合子，现在正式拔剑出阵！',
  anna: '哈啊……游戏机里常见的异世界迷宫，居然在剧场实景上线了……不过 Switch ON 的话杏奈也能全力通关就是了！',
  mizuki: '情况确认完毕。总之我们似乎卷进了暴走剧本里面……なんです。其实我也有一点慌，只是没表现在脸上。',
  matsuri: 'ほ？茶会才刚刚摆好热红茶，门扉就变成奇幻世界了なのです！看来公主只能优雅地把怪兽全变成棉花糖了なのです♪',
  emily: '这、莫非是戏本化实之“异界奇谭”……！？虽有些措手不及，但以大和抚子之礼节，艾米莉定会用破魔之箭护卫诸位！',
  konomi: '咳哼！都别慌，越是这种突发状况越要靠最稳重可靠的大姐姐——本小姐来压阵……喂、你们怎么先往前走了啊别丢下我！',
  kaori: '哎呀呀，彩排时的灯光突然变成了不可思议的传送门呢。愿纯白的歌声护佑大家，一起稳步前进吧♪',
  tsumugi: '莫、莫非这一切都是制作人为了锻炼偶像们的野外求生能力而暗中准备的严酷特训……！？虽然难以理解，但白石䌷绝不会认输的！',
  julia: '喂喂，搭档，这展开也太离谱了吧……算了，既然都到这份上了，就用摇滚和歌声把这群失控剧本全劈开吧！',
  kotoha: '大家不要慌张，先确认彼此的站位和道具……只要像平时彩排那样互相配合，一定能平安回去的！',
  iku: '哇…舞台一下子变成真正的冒险世界了！别把我看成普通小孩哦，这次就由我来带大家好好探索吧♪',
  umi: '好耶——！感觉比平常的体能训练还要刺激嘛！只要全速冲刺，不管什么异世界关卡都能一口气突破！',
  megumi: '哇哦，这个展开虽然有点超纲，不过既然都站在异界舞台上了，就让我们潇洒地漂亮通关吧♪',
  tomoka: 'うふふ♪ 真是不可思议的奇幻剧幕呢。只要有制作人与诸位并肩同行，哪怕前面是迷雾重重的异界也无需担忧哦♪',
  momoko: '哼、制作人可别光顾着看风景哦！不管跑到哪个世界，舞台的主角位置桃子可都不会让给别人♪',
  elena: '哇啊～好壮观的异界景色！既然连舞台都在闪闪发光，大家就一起用狂欢节的气势开心闯关吧♪',
  tamaki: '大哥哥快看！好像有很多平时见不到的宝藏和怪兽在等着咱们呢！ハイホー探险队，全员出发——♪',
  miya: '唔——周围的风景一口气全都变样了呢。不过越是这种时候，越要不慌不忙地走好每一步哦～',
};

const CHUPACABRA_REACTIONS: Record<IdolId, string> = {
  mirai: '哇啊！？那个毛茸茸的大块头……不就是剧场秘境池塘和海边沙滩排球赛上经常闹事的卓柏卡布拉王吗！？',
  shizuka: '为什么剧场偶像的异世界里会蹲着一只这么巨大的未确认生物啊！！而且它摆出接球架势难道还要打沙滩排球吗！？',
  tsubasa: '呀——居然是超有名的断崖绝壁卓柏卡布拉王♪ 不过体积变这么大，摸起来好像会超软绵的诶～？',
  yuriko: '居然是连钓竿都差点钓不起来的传说级 UMA——断崖绝壁卓柏卡布拉王！！风之战士的旅途终于迎来宿命的咆哮了吗！',
  anna: '那个……跟“Do the IDOL”沙滩决战时一模一样的卓柏卡布拉王だぞっ！HP 条看着超长，简直像游戏隐藏大 Boss！',
  mizuki: '这是在剧场池塘里也很难钓上来的稀有生物……なんです。今天不用鱼竿，直接用魔法扑克放倒它。',
  matsuri: 'ほ？断崖绝壁卓柏卡布拉王居然也跑来参加公主的茶会了吗なのです？不过大声吼叫是不礼貌的，要好好教训它なのです！',
  emily: '莫、莫非那便是传闻栖息于悬崖之巅的西洋怪兽……！虽有些骇人，但艾米莉的弓箭绝不退缩！',
  konomi: '哈啊？！海边沙排特辑那会儿折腾得要命的卓柏卡布拉王怎么真跑到眼前来了！？制作人，这不在预算加班费里吧！',
  kaori: '哎呀，那位浑身长满绒毛的先生就是卓柏卡布拉王吗？叫声好洪亮呀，简直和男低音咏叹调一样呢♪',
  tsumugi: '连、连这种传闻中的未确认生物都实体化了！？剧场后台池塘平时到底养着什么不得了的东西啊……！',
  julia: '切，真亏那只大块头卓柏卡布拉从剧场池塘一路跑到这断崖上面。来吧，用舞台音浪让它老实躺平！',
  kotoha: '那只巨大的卓柏卡布拉王，气势比彩排剧本里写得还要凶猛呢……大家记得注意轮换护盾，别被正面震飞了！',
  iku: '好大一只毛茸茸的怪兽！不过只要大家齐心协力展开防护，再强的咆哮也一定能顶住的！',
  umi: '噢噢——！块头那么大，打起来肯定特别带劲！看我冲上去先给它来一记直拳！',
  megumi: '哇，这只卓柏卡布拉王连体型都强化了一圈啊！正好，拿它当成咱们连携配合的试金石吧♪',
  tomoka: 'うふふ♪ 站在悬崖上放声咆哮的卓柏卡布拉先生，精神似乎太过于充沛了呢。就由我们用圣咏让它稍微冷静一下吧♪',
  momoko: '个头大可不代表就能赢过桃子！制作人，看好怎么从正面打破它的架势吧！',
  elena: '好厉害的吼声！不过越是热闹的对手，越适合用桑巴节奏把它掀翻呢～♪',
  tamaki: '哇啊！是超级大只的卓柏卡布拉王！感觉跟恐龙一样威风呢——要跟它痛快较量一场哦♪',
  miya: '嗯——站在悬崖上的卓柏卡布拉先生，看上去有点不好对付呢。慢慢拆解它的动作吧～',
};

const EPILOGUE_REACTIONS: Record<IdolId, string> = {
  mirai: '太棒了制作人！大家全都平安回到 765 剧场啦——刚才那场冒险好像唱完一整场安可一样痛快，下回也请继续指教★',
  shizuka: '哈啊…终于回到正常的排练室了……下次彩排前能不能先把道具箱锁好啊制作人！……不过，肚子正好饿了，一起去吃碗热乌冬吧。',
  tsubasa: '回到剧场啦～♪ 刚才那趟虽然跑得累死人了，但和制作人还有大家一起闯关真的好开心，待会要请我吃超棒的牛排大餐才行哦！',
  yuriko: '异界的星辰归于宁静，风之战士七尾百合子的传说也顺利落下帷幕……呼，这次能写成整整三大本冒险小说了！',
  anna: '顺利通关返回剧场存档点……这次冒险拿到的经验值超足，晚点回休息室再和制作人复盘一下吧。',
  mizuki: '765 剧场平安无事。魔术顺利收官……なんです。……不过，大家都没事真是太好了。',
  matsuri: 'ほ？精彩绝伦的梦幻冒险茶会圆满落幕なのです♪ 来，美咲小姐已经把真正的棉花糖和红茶端上来了なのです～',
  emily: '一切皆已平息，剧场再度恢复晴朗……今日能与诸位并肩而行，乃艾米莉永生难忘之雅事！',
  konomi: '哎呀～折腾这么一圈可真累人！不过最后总算顺利把所有剧本都收拾好了，今晚剧场的庆功宴就由大人气场的我来主持吧♪',
  kaori: '大家平安回来比什么都重要♪ 这段跨越几个世界的合奏体验，一定能让接下来的正式公演更加闪耀吧。',
  tsumugi: '原、原来并非制作人的恶趣味特训，而是真的发生了异世界剧本暴走吗……实在非常抱歉我刚才擅自误会了！但这确实是很宝贵的经历。',
  julia: '总算把那群吵闹的家伙全摆平了。走吧搭档，排练室里的吉他正等着咱们正式开唱呢！',
  kotoha: '呼……所有成员都平安归队真是太好了。制作人，接下来的剧场公演也请继续交给我们吧！',
  iku: '圆满通关回家啦！今天的冒险故事，我一定要一字不漏地写进冒险笔记里才行♪',
  umi: '呼——！痛痛快快大闹了一场，状态简直好到不行！制作人，趁热打铁再来一组公演排练吧♪',
  megumi: '完美收工！和大家一起闯过这么多异界关卡，感觉默契比以前更上一层楼了呢♪',
  tomoka: 'うふふ♪ 所有的剧幕都已温柔地归回原位了呢。今天真是段令圣母也倍感欣慰的精彩旅程，辛苦您了，制作人♪',
  momoko: '这下可证明桃子也是能独当一面的主力了吧？……作为奖励，回去以后可要多陪桃子聊会儿天哦，哥哥。',
  elena: '大家一起平安凯旋啦♪ 今晚就在剧场休息室里办一场热热闹闹的庆功派对吧！',
  tamaki: '探险大成功——♪ 带回了好多闪闪发光的回忆和战利品呢，大哥哥！下次再去更厉害的地方冒险吧！',
  miya: '唔——不知不觉就平安回到剧场了呢。看来这一局，是大家一起稳稳赢下来了哦～♪',
};

function pickCompanion(partyIds: IdolId[], exclude: IdolId[]): IdolId {
  return partyIds.find((id) => !exclude.includes(id)) ?? partyIds[0] ?? 'mirai';
}

export function buildStoryScene(
  key: StorySceneKey,
  leaderId: IdolId,
  partyIds: IdolId[],
  difficulty: Difficulty = 'normal',
): StoryScene {
  const uniqueParty = Array.from(new Set(partyIds));
  const c2 = pickCompanion(uniqueParty, [leaderId]);
  const c3 = pickCompanion(uniqueParty, [leaderId, c2]);

  if (key === 'prologue') {
    const lines: StoryLine[] = [
      {
        speakerType: 'narrator',
        speakerName: '剧场旁白',
        text: '午后的 765PRO LIVE THEATER 原本正进行着常规巡演彩排。突然，舞台侧翼那口封存着历代剧目与愚人节企划原稿的剧本箱剧烈震颤，迸发出刺眼的三色光芒——',
      },
      {
        speakerType: 'idol',
        speakerId: leaderId,
        speakerName: idolLabel(leaderId),
        text: PROLOGUE_LINES[leaderId],
      },
    ];
    if (c2 !== leaderId) {
      lines.push({
        speakerType: 'idol',
        speakerId: c2,
        speakerName: idolLabel(c2),
        text: PROLOGUE_LINES[c2],
      });
    }
    if (c3 !== leaderId && c3 !== c2) {
      lines.push({
        speakerType: 'idol',
        speakerId: c3,
        speakerName: idolLabel(c3),
        text: PROLOGUE_LINES[c3],
      });
    }
    return {
      id: 'prologue',
      title: '序章 · 剧本光门开启之时',
      lines,
    };
  }

  if (key === 'act_1_intro') {
    const shizukaOrC2 = uniqueParty.includes('shizuka') ? 'shizuka' : c2;
    return {
      id: 'act_1_intro',
      title: '第一幕 · 765 剧场暴走游园庭院',
      lines: [
        {
          speakerType: 'narrator',
          speakerName: '剧场旁白',
          text: '光门另一端，是一片挂满节日彩旗的剧场庭院。只是放眼望去，走廊和草坪上密密麻麻站满了目光狂热的「量产型茜酱玩偶」，远处峭壁上还传来了奇怪的怪叫声。',
        },
        {
          speakerType: 'idol',
          speakerId: shizukaOrC2,
          speakerName: idolLabel(shizukaOrC2),
          text:
            shizukaOrC2 === 'shizuka'
              ? '等一下！！为什么地上全都是茜酱的等身大玩偶啊！？「把全人类变成茜酱」这种愚人节企划怎么真的跑出来动了啊——！'
              : `前面那群摇摇晃晃的玩偶似乎被失控魔力驱动着…大家小心别被它们围住，先沿着庭院小路寻找散落的剧场伙伴吧！`,
        },
      ],
    };
  }

  if (key === 'act_2_intro') {
    const sayokoOrC2 = c2;
    return {
      id: 'act_2_intro',
      title: '第二幕 · 偶像英雄 星光特摄都市',
      lines: [
        {
          speakerType: 'narrator',
          speakerName: '剧场旁白',
          text: '跨越庭院尽头，天色骤然化作探照灯交错的特摄夜都市。邪恶军团「デストルドー」的战斗员正在霓虹高架下巡逻。',
        },
        {
          speakerType: 'idol',
          speakerId: sayokoOrC2,
          speakerName: idolLabel(sayokoOrC2),
          text:
            sayokoOrC2 === 'shizuka'
              ? '这回直接进到「偶像英雄」的特摄片场了吗！？而且刚刚好像瞥见纱代子……不对，是ダークセーラー的身影往街区深处走了，千万不能放着不管！'
              : `这里是《偶像英雄》的都市战区！听说连「ダークセーラー」都被暗黑剧本缠住了心神，得赶快去把她唤醒才行！`,
        },
      ],
    };
  }

  if (key === 'act_3_intro') {
    return {
      id: 'act_3_intro',
      title: '第三幕 · 剑与魔法 天空魔王城',
      lines: [
        {
          speakerType: 'narrator',
          speakerName: '剧场旁白',
          text: '猩红满月高悬于古堡尖塔之上，《莉莉骑士与天空骑士团》中的魔王城幻影正在散发沉重的魔力压迫感。',
        },
        {
          speakerType: 'idol',
          speakerId: leaderId,
          speakerName: idolLabel(leaderId),
          text:
            leaderId === 'yuriko'
              ? '终于抵达魔王殿前了……！哪怕王座之上坐着的是那位「天空魔王」，勇者小队也绝不会退缩半步！'
              : `穿过这座剑与魔法的城堡，一定就能找到让剧场剧本恢复正常的源头！大家把状态调整到最好，准备迎接魔王殿的决战吧！`,
        },
      ],
    };
  }

  if (key === 'act_4_intro') {
    return {
      id: 'act_4_intro',
      title: '终极幕 · Million Mix 765 时空裂隙',
      lines: [
        {
          speakerType: 'narrator',
          speakerName: '剧场旁白',
          text: '在剧本最深处的时空裂隙内，近未来仿生体与破碎的不协和音正不断翻涌，整片剧场的残响正在等待一场彻底的协奏净化。',
        },
        {
          speakerType: 'idol',
          speakerId: leaderId,
          speakerName: idolLabel(leaderId),
          text: `连近未来剧目的角色都被拉进这条时空裂隙里了…制作人，就让我们在这里唱响压轴的《MILLION ENCORE》吧！`,
        },
      ],
    };
  }

  if (key === 'boss_intro_1') {
    const responder = c2 !== leaderId ? c2 : leaderId;
    return {
      id: 'boss_intro_1',
      title: '断崖绝壁的咆哮',
      lines: [
        {
          speakerType: 'enemy',
          speakerId: 'boss_chupacabra',
          speakerName: '断崖绝壁卓柏卡布拉王',
          text: '卓柏卡布拉ァァァ——！！Do the IDOL!!（在断崖绝壁之巅接下本王的吼声吧！！）',
        },
        {
          speakerType: 'idol',
          speakerId: leaderId,
          speakerName: idolLabel(leaderId),
          text: CHUPACABRA_REACTIONS[leaderId],
        },
        ...(responder !== leaderId
          ? [
              {
                speakerType: 'idol' as const,
                speakerId: responder,
                speakerName: idolLabel(responder),
                text:
                  responder === 'shizuka'
                    ? '总而言之这只怪兽气势太吓人了！制作人，快下达指挥，别被它一嗓子吼下悬崖啊——！'
                    : '看来光讲道理是行不通了，大家全员摆好架势迎击吧！',
              },
            ]
          : []),
      ],
    };
  }

  if (key === 'boss_intro_2') {
    return {
      id: 'boss_intro_2',
      title: '特摄都市 · 钢铁巨兽现身',
      lines: [
        {
          speakerType: 'enemy',
          speakerId: 'boss_destraon',
          speakerName: '暗黑巨兽デストラオン',
          text: '吼嗷——！！デストルドー终极兵器展开！把这些多管闲事的小小偶像全数轰成夜空星尘吧！',
        },
        {
          speakerType: 'idol',
          speakerId: c2,
          speakerName: idolLabel(c2),
          text:
            c2 === 'shizuka'
              ? '居然把《偶像英雄》里那台超大只的暗黑巨兽放出来镇场子了……！？制作人，这怎么看都不像普通彩排道具能应付的大小吧！！'
              : `好、好巨大的装甲怪兽！不过在特摄剧里，越是庞大的巨兽，就越要靠正统的英雄合奏正面对决把它轰飞！`,
        },
      ],
    };
  }

  if (key === 'boss_intro_3') {
    if (uniqueParty.includes('tomoka')) {
      const other = pickCompanion(uniqueParty, ['tomoka']);
      const lines: StoryLine[] = [
        {
          speakerType: 'enemy',
          speakerId: 'boss_demon_queen',
          speakerName: '天空魔王·天空桥朋花',
          text: 'うふふ♪ 真是奇妙的镜面呢……竟然能在这里，迎面见到依然站在光明骑士团身侧的“另一个自己”。',
        },
        {
          speakerType: 'idol',
          speakerId: 'tomoka',
          speakerName: idolLabel('tomoka'),
          text: 'うふふ♪ 彼此彼此呢，坐在高高王座上的“我”。不过即便身披魔王的外衣，您眼里注视着的，也依然是迷途的小猪仔们吧？',
        },
        {
          speakerType: 'enemy',
          speakerId: 'boss_demon_queen',
          speakerName: '天空魔王·天空桥朋花',
          text: 'うふふ♪ 既然连圣母都这么说了，那这场光与暗的共演，就更不能怠慢制作人与子豚ちゃん们了呢。请优雅地献上您们的合奏吧♪',
        },
      ];
      if (other !== 'tomoka') {
        lines.push({
          speakerType: 'idol',
          speakerId: other,
          speakerName: idolLabel(other),
          text: '总、总觉得两位朋花小姐用这么温柔的语气对峙，气场反而更加深不可测了……总之大家一定要稳住阵脚！',
        });
      }
      return {
        id: 'boss_intro_3',
        title: '魔王殿 · 光与暗的圣母镜像',
        lines,
      };
    }
    return {
      id: 'boss_intro_3',
      title: '魔王殿 · 俯瞰苍穹的王座',
      lines: [
        {
          speakerType: 'enemy',
          speakerId: 'boss_demon_queen',
          speakerName: '天空魔王·天空桥朋花',
          text: '欢迎光临天空魔王殿，迷途的「子豚ちゃん」们～♪ 既然闯到这里来了，可要拿出配得上本魔王的演出取悦我才行哦？',
        },
        {
          speakerType: 'idol',
          speakerId: leaderId,
          speakerName: idolLabel(leaderId),
          text:
            leaderId === 'matsuri'
              ? 'ほ？朋花小姐的魔王演技简直入木三分なのです！不过公主的魔法茶会也不会输给魔王殿的，请看好吧なのです♪'
              : `朋花小姐连那句经典的「子豚ちゃん」都毫无破绽地喊出来了……不愧是天空魔王！只能全力演奏把她拉回舞台了！`,
        },
      ],
    };
  }

  if (key === 'boss_intro_4') {
    return {
      id: 'boss_intro_4',
      title: '裂隙尽头 · 终焉剧本聚合体',
      lines: [
        {
          speakerType: 'enemy',
          speakerId: 'boss_million_phantom',
          speakerName: '终焉剧本聚合体',
          text: '一切剧目终将停止回响——三色光芒，就在这片虚无剧场彻底熄灭吧！',
        },
        {
          speakerType: 'idol',
          speakerId: leaderId,
          speakerName: idolLabel(leaderId),
          text: `765 剧场的舞台才不会这么简单被改写呢！汇聚到这里的所有歌声，现在就当作最盛大的终幕礼物收下吧！`,
        },
      ],
    };
  }

  if (key === 'epilogue_mm') {
    return {
      id: 'epilogue_mm',
      title: '真结局 · 闪耀回归的 765 剧场',
      lines: [
        {
          speakerType: 'narrator',
          speakerName: '剧场旁白',
          text: '终焉聚合体在三色协奏的光柱中化作温暖星尘散去，四座异界舞台平稳收束，765PRO LIVE THEATER 再度沐浴在熟悉的排练灯光之下。',
        },
        {
          speakerType: 'idol',
          speakerId: leaderId,
          speakerName: idolLabel(leaderId),
          text: EPILOGUE_REACTIONS[leaderId],
        },
        ...(c2 !== leaderId
          ? [
              {
                speakerType: 'idol' as const,
                speakerId: c2,
                speakerName: idolLabel(c2),
                text: EPILOGUE_REACTIONS[c2],
              },
            ]
          : []),
      ],
    };
  }

  const hasTomokaMirror = uniqueParty.includes('tomoka');
  return {
    id: 'epilogue_normal',
    title: '闭幕安可 · 回到 765 剧场',
    lines: [
      {
        speakerType: 'narrator',
        speakerName: '剧场旁白',
        text: hasTomokaMirror
          ? '伴随着王座上的天空魔王与圣母朋花相视一笑、光暗两道幻影重新融回同一份剧本之中，暴走剧本的封面缓缓合拢，柔和的光门送着众人平安踏回 765 剧场的排练室。'
          : '伴随着天空魔王清醒时那抹优雅而温柔的微笑，暴走剧本的封面缓缓合拢，柔和的光门送着众人平安踏回 765 剧场的排练室。',
      },
      {
        speakerType: 'idol',
        speakerId: leaderId,
        speakerName: idolLabel(leaderId),
        text: EPILOGUE_REACTIONS[leaderId],
      },
      ...(c2 !== leaderId
        ? [
            {
              speakerType: 'idol' as const,
              speakerId: c2,
              speakerName: idolLabel(c2),
              text:
                difficulty === 'normal'
                  ? '……说起来，剧本封底好像还闪着一抹「Million Mix」的微光呢。不过那些就等大家喝完茶休息够了再说吧♪'
                  : EPILOGUE_REACTIONS[c2],
            },
          ]
        : []),
    ],
  };
}

export function getRescueDialogue(enemyId: EnemyId, partyIds: IdolId[]): string | undefined {
  if (enemyId === 'boss_demon_queen' && partyIds.includes('tomoka')) {
    return '天空桥朋花：「うふふ♪ 光明与暗影的剧本终于再次合而为一了呢。无论是圣母还是魔王，都会一如既往地守护着您与子豚ちゃん们哦，制作人♪」';
  }
  return ENEMY_MAP[enemyId].rescueDialogue;
}
