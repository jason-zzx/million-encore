export interface AboutLinkItem {
  label: string;
  url: string;
  displayText: string;
}

export interface AboutCreditItem {
  role: string;
  name: string;
  url?: string;
}

export interface AboutConfig {
  gameTitle: string;
  subtitle: string;
  version: string;
  publicUrl: string;
  positioning: string;
  highlights: string[];
  links: AboutLinkItem[];
  credits: AboutCreditItem[];
  showFanDisclaimer: boolean;
  fanDisclaimer: string;
}

/**
 * 「关于本作」与游戏公开信息配置。
 * 可在此直接修改项目定位、公开游玩地址（`publicUrl`，用于结算页面与战报海报）、仓库地址、版本与鸣谢名单。
 * 支持特性：
 * 1. 字符串中使用 `\n`（或反引号多行模板字符串）即可换行；
 * 2. credits 中支持三种方式贴链接：
 *    - 整行加 `url: 'https://...'`
 *    - Markdown 链接：`[显示文字](https://...)`
 *    - 直接粘贴 `https://...` 网址（自动识别为可点击链接）
 */
export const ABOUT_CONFIG: AboutConfig = {
  gameTitle: 'MILLION ENCORE!',
  subtitle: '765 剧场异世界回合制冒险 Roguelike',
  version: 'v0.1.0',
  publicUrl: 'https://million-encore.happydarl.ing',
  positioning:
    '以《偶像大师 百万现场》为主题的纯前端单机横版回合制小队 RPG Roguelike 同人游戏。765 剧场公演剧本发生时空暴走，制作人将带领偶像小队穿越各大剧目异世界，通过前排/后援战术轮换、三阵营羁绊与三格旋律共鸣轨，击败暴走魔物并献上终演 Encore！',
  highlights: [
    '21 位偶像 · 4 支经典开局小队',
    '前排/后援战术轮换',
    '阵营 × 旋律双轴共鸣',
    '21 组官方组合必杀 Cut-in',
    '双难度多幕异世界巡演',
  ],
  links: [
    {
      label: '开源仓库',
      url: 'https://github.com/jason-zzx/million-encore',
      displayText: 'GitHub · million-encore',
    },
  ],
  credits: [
    {
      role: '原作',
      name: 'THE iDOLM@STER MILLION LIVE!\r\n©Bandai Namco Entertainment Inc.',
    },
    {
      role: '程序',
      name: 'Google Gemini',
    },
    {
      role: '开源协议',
      name: '原创源码 [GPL-3.0-only](https://www.gnu.org/licenses/gpl-3.0.html)\n原作 IP 角色形象与文案除外',
    },
  ],
  showFanDisclaimer: true,
  fanDisclaimer:
    '本作为基于《THE iDOLM@STER MILLION LIVE!》创作的非官方、非盈利粉丝同人游戏，与万代南梦宫娱乐无关。本项目原创源代码依据 GNU GPL v3.0（GPL-3.0-only）开源，全部像素美术均为独立创作的同人作品；涉及原作的角色、设定及同人形象相关权利归原权利方所有，不适用开源许可，仅供同好交流，严禁用于任何商业用途或付费倒卖。',
};
