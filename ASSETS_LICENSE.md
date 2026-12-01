# 许可范围与资产版权声明 / License Scope & Asset Notice

本仓库（**MILLION ENCORE!**）采用 **「原创源代码与游戏资产/第三方 IP 分轨许可」** 方案。使用、修改、分发本仓库中的任何内容前，请先区分其所属类别。

This repository (**MILLION ENCORE!**) uses **split licensing** between its original source code and game assets / third-party intellectual property. Before using, modifying, or distributing any content in this repository, please verify which category it belongs to.

---

## 1. 原创源代码 / Original Source Code — `GPL-3.0-only`

Copyright © 2026 jason-zzx and MILLION ENCORE! contributors

### 中文说明

本项目的所有**原创程序源代码、引擎逻辑、前端组件、样式表、单元测试、构建配置与离线处理脚本**，均依据 **GNU General Public License v3.0 only (`GPL-3.0-only`)** 授权发布，完整条款见根目录 [LICENSE](./LICENSE)。

适用范围包括但不限于：

- `src/engine/`、`src/components/`、`src/utils/`、`src/styles/`、`src/types/`、`src/App.tsx`、`src/main.tsx`、`src/vite-env.d.ts`
- `src/data/` 中的 TypeScript 数据结构、类型定义、资源路径解析与单元测试代码（**不含**其中涉及原作 IP 的角色名称、设定与剧情文案，见第 2 节）
- `scripts/` 下的离线构建与像素化处理脚本
- `index.html`、`vite.config.ts`、`tsconfig*.json`、`package.json`

**关键约束：**

- 您可以依照 `GPL-3.0-only` 自由阅读、运行、修改与再分发上述原创源代码；
- 任何基于本源代码修改并对外分发的衍生作品，**必须同样以 `GPL-3.0-only` 协议公开完整对应的源代码**；
- `GPL-3.0-only` 仅授予对本仓库**原创代码**的著作权许可，**不授予任何第三方知识产权或商标的使用许可**。如您计划基于本引擎构建其他公开或商业项目，必须自行移除并替换第 2 节所列的全部第三方 IP 内容与同人衍生素材。

### English Notice

All **original program source code, game engine logic, frontend components, stylesheets, unit tests, build configurations, and offline processing scripts** in this project are licensed under the **GNU General Public License v3.0 only (`GPL-3.0-only`)**. See the root [LICENSE](./LICENSE) file for the full license text.

This scope includes, without limitation:

- `src/engine/`, `src/components/`, `src/utils/`, `src/styles/`, `src/types/`, `src/App.tsx`, `src/main.tsx`, and `src/vite-env.d.ts`
- TypeScript data structures, type definitions, asset path resolvers, and unit test code under `src/data/` (**excluding** character names, worldbuilding lore, and story text related to the original IP; see Section 2)
- Offline build and pixel-art processing scripts under `scripts/`
- `index.html`, `vite.config.ts`, `tsconfig*.json`, and `package.json`

**Key Terms:**

- You may freely inspect, run, modify, and redistribute the original source code above under the terms of `GPL-3.0-only`.
- Any derivative work based on and distributed from this source code **must also release its complete corresponding source code under `GPL-3.0-only`**.
- `GPL-3.0-only` grants copyright permission solely for the **original code** in this repository and **does not grant any license to third-party intellectual property or trademarks**. If you intend to build another public or commercial project on top of this engine, you must remove and replace all third-party IP content and fan-derivative assets listed in Section 2.

---

## 2. 第三方版权与原作 IP 相关内容 / Third-Party Copyright & Original IP Content — 严禁商用 / Non-Commercial Fan-Work Only

### 中文说明

本项目为基于 **《THE iDOLM@STER MILLION LIVE!》（偶像大师 百万现场）** 创作的**非官方、非盈利粉丝同人游戏**，与 **Bandai Namco Entertainment Inc.** 无任何官方隶属、授权或合作关系。

以下内容**不适用** [LICENSE](./LICENSE) 中的 `GPL-3.0-only` 开源许可，其相关著作权、角色权与商标权归 **Bandai Namco Entertainment Inc.** 及各自原权利方所有：

- **原作角色与世界观文本**：`src/data/`（`idols.ts`、`synergies.ts`、`enemies.ts`、`events.ts`、`relics.ts`、`cards.ts`、`acts.ts`、`starters.ts`、`scenarios.ts`、`story.ts` 等）及 `docs/design.md` 中涉及《THE iDOLM@STER MILLION LIVE!》的角色名、组合名、曲名、技能典故、剧情与设定文案；
- **包含原作角色与吉祥物特征的原创同人像素美术**：
  - `assets/sprites/idols/` 与对应打包图集 `src/assets/atlases/` 中描绘原作偶像角色特征的独立原创像素头像与战斗立绘；
  - `assets/sprites/enemies/` 与对应打包图集 `src/assets/atlases/` 中描绘原作角色或吉祥物外观特征的独立原创同人敌方立绘（例如 `dark_sailor.png`、`four_kings_shadow.png`、`boss_demon_queen.png`、`akane_doll.png`、`akane_doll_mk2.png`、`mini_chupa.png`、`death_chuppa.png`、`boss_chupacabra.png` 等）；
  - 以上全部视觉像素资产均为本项目独立创作，**不包含任何直接缩放、抠图或描图自官方原画/官方商标的素材**；但由于其中包含原作角色形象与名梗设计，其对应的角色形象与原设定知识产权仍归原权利方所有，不适用开源许可（仅限非盈利同好交流，严禁任何商业用途）。
  - 本仓库已追踪文件中不包含官方音频或官方原图文件（本地被 `.gitignore` 忽略的 `public/audio/local/`、`assets_raw/` 亦严禁用于商业或随发行版对外分发）。

**使用限制：**

- 上述内容仅限粉丝同好在非盈利前提下用于交流、学习与二次创作欣赏；
- **严禁用于任何形式的商业用途、付费倒卖、众筹盈利、广告变现或冒充官方发布**；
- 如原权利方认为本仓库中的任何素材侵犯其合法权益，请通过 GitHub Issue 联系仓库维护者，我们将在收到通知后第一时间予以配合移除。

### English Notice

This project is an **unofficial, non-profit fan game** based on **THE iDOLM@STER MILLION LIVE!**, and is not affiliated with, endorsed by, or associated with **Bandai Namco Entertainment Inc.**

The following materials are **excluded** from the `GPL-3.0-only` license in [LICENSE](./LICENSE). All copyrights, character rights, and trademarks remain the property of **Bandai Namco Entertainment Inc.** and their respective rights holders:

- **Original IP Character & Lore Text**: Character names, unit names, song titles, skill references, story dialogue, and setting text related to *THE iDOLM@STER MILLION LIVE!* in `src/data/` (`idols.ts`, `synergies.ts`, `enemies.ts`, `events.ts`, `relics.ts`, `cards.ts`, `acts.ts`, `starters.ts`, `scenarios.ts`, `story.ts`, etc.) and `docs/design.md`.
- **Original Fan-Art Pixel Assets Depicting Original IP Characters & Mascots**:
  - Character portraits and battle sprites under `assets/sprites/idols/` (and packed `src/assets/atlases/`) independently created as original pixel fan art;
  - Enemy pixel sprites under `assets/sprites/enemies/` (and packed `src/assets/atlases/`) depicting fan-derivative characters or mascots (such as `dark_sailor.png`, `four_kings_shadow.png`, `boss_demon_queen.png`, `akane_doll.png`, `akane_doll_mk2.png`, `mini_chupa.png`, `death_chuppa.png`, `boss_chupacabra.png`, etc.);
  - All visual pixel assets in this repository are independently created original fan art and **do not use, scale, trace, or adapt official game card art or official logos**. Because they depict third-party IP characters and motifs, their character likenesses and underlying IP rights remain subject to the original rights holders, are excluded from the open-source license, and must remain strictly non-commercial.
  - Tracked files in this repository contain no official audio or official image assets (and gitignored local directories such as `public/audio/local/` and `assets_raw/` must never be distributed commercially or bundled into public releases).

**Usage Restrictions:**

- These materials are intended solely for non-profit fan appreciation, community exchange, and educational study.
- **Any commercial use, paid resale, monetized crowdfunding, ad monetization, or misrepresentation as an official release is strictly prohibited.**
- If any rights holder believes that any material in this repository infringes their rights, please contact the repository maintainer via GitHub Issues, and it will be promptly removed upon notification.

---

## 3. 原创非 IP 美术资产 / Original Non-IP Assets — `CC BY-NC-SA 4.0`

### 中文说明

对于本项目中完全原创、且**不包含**任何第三方角色或商标形象的通用视觉素材（例如 `src/assets/maps/`、`src/assets/ui/title_bg.png`，以及 `assets/sprites/cards/`、`assets/sprites/relics/`、`assets/sprites/trainings/`、`assets/sprites/enemies/` 中不含原作角色/吉祥物形象的通用像素图标与敌人素材），在未另行说明的情况下，采用 **[知识共享 署名-非商业性使用-相同方式共享 4.0 国际许可协议（CC BY-NC-SA 4.0）](https://creativecommons.org/licenses/by-nc-sa/4.0/)** 发布：

- **署名（BY）**：必须注明原作者与出处链接；
- **非商业性使用（NC）**：不得将素材用于商业用途；
- **相同方式共享（SA）**：若基于这些原创素材进行再创作并分发，必须沿用相同协议发布。

> 若某项单独资产同时包含第三方 IP 元素（如原作角色/道具梗），则始终优先受第 2 节约束。

### English Notice

Original generic visual assets created for this project that **do not contain** any third-party characters or trademarks (for example, `src/assets/maps/`, `src/assets/ui/title_bg.png`, and generic non-IP icons or enemy sprites under `assets/sprites/cards/`, `assets/sprites/relics/`, `assets/sprites/trainings/`, and `assets/sprites/enemies/`) are licensed, unless otherwise noted, under **[Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International (CC BY-NC-SA 4.0)](https://creativecommons.org/licenses/by-nc-sa/4.0/)**:

- **Attribution (BY)**: You must give appropriate credit and provide a link to the original source.
- **NonCommercial (NC)**: You may not use the material for commercial purposes.
- **ShareAlike (SA)**: If you remix, transform, or build upon these original assets, you must distribute your contributions under the same license.

> If any individual asset also incorporates third-party IP elements (such as official character or canon item references), Section 2 always takes precedence.

---

## 4. 鸣谢与第三方开源依赖 / Credits & Third-Party Open-Source Dependencies

- **原作 / Original Work**：THE iDOLM@STER MILLION LIVE! © Bandai Namco Entertainment Inc.
- **主要前端开源依赖（均与 `GPL-3.0-only` 兼容）/ Major Frontend Dependencies (all compatible with `GPL-3.0-only`)**：
  - `react`, `react-dom`, `vite`, `vitest`, `@vitejs/plugin-react`, `@types/*` — MIT License
  - `typescript` — Apache License 2.0
