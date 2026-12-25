# 抖音小站游戏工坊

<p align="center">
  <a href="https://github.com/Starry-cz/douyin-station-game/releases/latest/download/douyin-station-game.zip"><strong>下载 ZIP ↓</strong></a> ·
  <a href="#快速安装">安装</a> ·
  <a href="#第一次使用">上手</a> ·
  <a href="#作者作品">作品</a> ·
  <a href="#音乐与音效">音乐与音效</a> ·
  <a href="#角色配音">配音</a> ·
  <a href="#常见问题">FAQ</a>
</p>

给 AI 助手安装这个 [Agent Skill](https://agentskills.io/specification)，从一句生活观察开始，找同类游戏、比较玩法、打磨关卡，把想法做成竖屏 H5。已有策划案或项目，也可以单独评审剧情、设计配乐和角色配音、调音效或排查手感。

**你决定做到哪一步。** 只要选题就停在选题。制作新游戏时，初步方案、最终版方案、素材和原型分别等你确认。本地创作无需登录抖音。

## 作者作品

以下作品由作者使用这套 Skill 制作。**这里只展示截图，游戏工程和试玩文件保存在作者本机。**

### 小游戏合集

合集里有 33 款游戏。《大席开抢》要抢在对手前面夹菜，《这一网有条大鱼》则要找准时机画圈收网。[查看合集大图](docs/game-gallery.png)

![小游戏合集，包括大席开抢、捏爆周一和画圈捕鱼等作品](https://raw.githubusercontent.com/Starry-cz/douyin-station-game/55c7c0ef00f331944a4c373cdfd819bba2f905cc/docs/game-gallery.png)

### 放榜那天

中考 216 分，爸妈的直播间又等着清货。是先去读职校、跟师傅学一门手艺，还是跟家人出摊？这次选择从一张成绩单开始。[查看放榜日大图](docs/results-day.png)

![放榜那天，成绩单旁有五条可选的人生路线](https://raw.githubusercontent.com/Starry-cz/douyin-station-game/55c7c0ef00f331944a4c373cdfd819bba2f905cc/docs/results-day.png)

## 快速安装

**三种方式任选其一。** 想手动安装就下载 ZIP，熟悉终端可以直接用[命令行](#命令行安装)。如果你的 AI 助手有项目文件权限，也可以把下面这段话发给它。

```text
请帮我安装这个 GitHub 仓库中的技能。
Starry-cz/douyin-station-game
仅装到当前项目，保留完整技能文件夹。
若发现同名技能，先告诉我版本差异。
装好后，请读 SKILL.md 并说明
第 6、7 步分别要我确认什么。先别做游戏。
```

能说出第 6 步确认最终版方案、第 7 步确认首批素材，就说明助手读到了这套流程。

### 手动安装

1. [下载 douyin-station-game.zip](https://github.com/Starry-cz/douyin-station-game/releases/latest/download/douyin-station-game.zip)，解压后找到直接包含 `SKILL.md` 的 `douyin-station-game` 文件夹。
2. 把**整个文件夹**放进下表的一个位置。只给当前游戏使用就选「项目内」，希望每个项目都能用就选「个人目录」。父目录不存在时可自行创建。
3. 在助手中重新打开项目或新建会话，输入 `douyin-station-game` 查找技能。

| 助手 | 项目内，从项目根目录算起 | 个人目录 |
| --- | --- | --- |
| [Codex](https://developers.openai.com/codex/skills/) | `.agents/skills/` | `~/.agents/skills/` |
| [Claude Code](https://code.claude.com/docs/en/skills) | `.claude/skills/` | `~/.claude/skills/` |
| [Cursor](https://cursor.com/docs/context/skills) | `.cursor/skills/` | `~/.cursor/skills/` |

`~` 表示用户主目录。Windows 可在文件资源管理器地址栏输入 `%USERPROFILE%` 打开。其他助手可按各自支持的技能目录安装。

<details>
<summary><strong>展开检查文件夹是否放对</strong></summary>

以项目内的 `.agents/skills/` 为例，正确结构如下。

```text
你的项目/
└── .agents/
    └── skills/
        └── douyin-station-game/
            ├── SKILL.md
            ├── agents/
            ├── assets/
            ├── references/
            └── scripts/
```

如果路径里连续出现两次 `douyin-station-game`，把直接包含 `SKILL.md` 的那一层移到技能目录。若下载的是 GitHub 的 **Source code**，请从解压后的 [skills 目录](skills/douyin-station-game) 取出技能文件夹。

</details>

### 命令行安装

在游戏项目根目录打开终端，运行下面这条命令。按提示选择助手和安装范围。

```sh
npx skills add Starry-cz/douyin-station-game --skill douyin-station-game
```

[Skills CLI](https://github.com/vercel-labs/skills#quick-start) 当前要求 Node.js 22.20 或更高版本。希望所有项目都能用，可在命令末尾加 `-g`。只想查看仓库里有哪些技能，可改用 `npx skills add Starry-cz/douyin-station-game --list`。

## 第一次使用

在助手里选中技能，或直接在消息中点名。比如 [Codex CLI](https://developers.openai.com/codex/skills/) 可以输入 `$douyin-station-game`，[Claude Code](https://code.claude.com/docs/en/skills) 可以输入 `/douyin-station-game`。

复制下面这段话试一次。你可以把“过年吃席”换成早高峰、毕业季，或昨天碰到的一件小事。

```text
用 douyin-station-game 帮我做选题。
题目是「过年吃席，最后一块排骨谁先夹」。
先去国内外多个游戏平台找具体作品，
给我 3 种玩法，分别侧重单击、技巧和策略。
策略类要能玩多局，每局都有变化。
每款列出参考作品、链接、保留的乐趣，
还有第一下点哪里、输了会留下什么画面。
只做选题，等我选。先不生图、不写代码。
```

**第一次应该看到什么？** 三个可比较的方向、对应作品的直链，以及玩家做出选择后发生的事。助手应在这里停下来。若当前环境不能联网，先确认哪些参考仍待核查。

接下来可以这样回应。

| 你想做什么 | 可以直接说 |
| --- | --- |
| 选定方向 | 我选第 2 款。先给一页初步方案，演示第一次玩和第五次玩的区别。 |
| 退回修改 | 这版先不通过。后半程只有加速，给玩家一个值得冒险的新选择。 |
| 只确认，先停下 | 最终版方案 v2 通过。先暂停，等我通知再做素材。 |
| 恢复制作 | 按已确认的最终版方案 v2 做首批素材，先给我看图、听试音。 |

## 音乐与音效

**闭上眼，能听出苹果只是被捏了一下，还是已经破了？** 把一个笼统的“爆汁音效”拆成几个具体动作，才能跟得上玩家的手。

| 玩家动作 | 这时听到什么 | 什么时候留白 |
| --- | --- | --- |
| 慢慢捏紧 | 果皮绷紧，摩擦声越来越近 | 中途取消只留回弹 |
| 果皮破开 | 一下薄脆的裂声，紧跟一小团湿润的果肉声 | 一颗苹果只裂一次 |
| 汁液溅上托盘 | 几滴轻响，最后一滴远一点 | 同时落下的水滴合并，重新开始就停止 |

配乐也跟着局势变化。抢菜时可以在最后一盘加一层节奏，失手马上给碰盘声。换到剧情游戏，成绩揭晓时可以让校园人声渐远，等玩家选定路线再换音乐。

```text
用 douyin-station-game 帮我做声音方案。
对比普通命中、完美命中、差一点和主动取消。
写清动作发生时先响什么、背景音乐何时让位、
哪一句话只在特定选择后才说，以及静音时怎么看懂。
先给事件表和最需要试听的三个片段，不生成素材。
```

[游戏声音制作指南](skills/douyin-station-game/references/audio.md)包含配乐变化、拟音分层、混音、工具选择和手机听音验收。[单款 H5 模板](skills/douyin-station-game/references/audio.md#本地单款模板)可用 `--audio` 接入项目自己的音频清单，支持音乐循环、讲话时压低音乐和多种音效轮换。安装包不含音频素材。

**交付时要区分两个环境。** 浏览器模板预演推荐页时保持静音。正式小站配置了背景音乐时，应在推荐页可见时尝试播放，遵守宿主统一开关。按[平台说明](skills/douyin-station-game/references/platform.md#正式小站的声音)检查最终文件和真机。

## 角色配音

假设《大席开抢》里玩家刚说自己不吃，张大爷夹走最后一块肉，说了句 **“你不是说不吃吗？”**

| 演法 | 给声音演员或模型的指示 |
| --- | --- |
| 明明赢了还装客气 | 说到“不吃”前忍住笑，最后一个字轻轻收住。 |
| 真以为你不吃 | 看到你伸筷子才愣住。“你”字短一点，句尾扬起来。 |

这是根据截图编写的试音示例。假如玩家从没说过“不吃”，就换成“这块我可夹走啦”。下一道菜已经上桌，就让上一句停下来。想让角色听起来像在回应玩家，可以把下面这段发给助手。

```text
用 douyin-station-game 设计角色配音。
场景是对手刚抢走最后一道菜。
固定同一音色、同一句话，给两种演法。
标出停顿和重音，另写干净的字幕。
说清什么时候播，什么时候应该打断。
只做文字方案，先不合成。
```

[配音与表演指南](skills/douyin-station-game/references/voice.md)涵盖角色卡、台词单、分角色试音、字幕与游戏内听感检查。它说明了怎样借鉴 [Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS)、[IndexTTS2](https://github.com/index-tts/index-tts)、[CosyVoice](https://github.com/QwenAudio/CosyVoice) 和 [Fish Speech](https://github.com/fishaudio/fish-speech) 的方法。模型需另行提供或使用环境中已有的语音工具。安装技能不会下载模型或上传声音。

## 从选题到成品

新作分 [12 个确认步骤](skills/douyin-station-game/references/workflow.md)。下表每行列出相邻的两步，**两步分别确认**。你可以要求改稿、暂停，或回到较早的决定。批量制作时逐款确认。

| 阶段 | 前一步 | 后一步 |
| --- | --- | --- |
| 方向 | **01** 跨平台找作品，选题、定体量 | **02** 确认一页初步方案 |
| 玩法 | **03** 推演一局，确定选择、反馈和胜负 | **04** 设计关卡、成长、数值和存档 |
| 定稿 | **05** 确定美术、技术、声音方案和素材清单 | **06** 确认完整的最终版方案 |
| 原型 | **07** 确认首批素材，有声音时先听样带 | **08** 接入已确认素材，试玩核心机制 |
| 扩展 | **09** 补齐关卡、剧情、角色和奖励 | **10** 串起完整流程，交付试玩版 |
| 验收 | **11** 测试、调整、复测 | **12** 验收成品与交付文件 |

**第 6 步通过后才开始制作素材，第 7 步通过后才开发原型。** 复杂角色、背景和道具优先用授权素材、生图或建模。代码负责画面合成、动作、物理和交互。长线游戏的原型还要展示一个中后期难点，便于尽早判断玩法有没有深度。

## 已有项目也可以直接用

<details>
<summary><strong>剧情评审 · 为什么换了选项，结局还是一样？</strong></summary>

```text
用 douyin-station-game 评审我附上的人生模拟器策划案。
选一个少年时期的决定，沿着两条路线分别推演到成年。
指出哪些后果真正改变了后续可选行动，哪些只是换了文案。
只给改稿建议，不写代码。
```

参考 [长线模拟与分支叙事](skills/douyin-station-game/references/branching.md) 和 [玩法深度](skills/douyin-station-game/references/depth.md)。

</details>

<details>
<summary><strong>手感调优 · 松手时果壳碎了，为什么还是不解压？</strong></summary>

```text
用 douyin-station-game 检查当前详情页的捏压手感。
用同一段操作比较按下、变形、破壳、汁液飞溅和恢复的时机。
先复现，再只改反馈，保留分数、命中区和失败条件。
给出前后差异和还没验证的设备。
```

参考 [捏压手感](skills/douyin-station-game/references/squeeze.md) 和 [动作反馈](skills/douyin-station-game/references/feedback.md)。

</details>

<details>
<summary><strong>投稿前预检 · 哪些是阻断项，哪些还要真机验证？</strong></summary>

```text
用 douyin-station-game 对我提供的作品 ZIP 做本地预检。
检查包体、入口、外部资源、推荐页手势、存档和安全区。
检查 MP3 采样率与运行时音频处理，单列需要实听的项目。
把已发现的问题、缺少的材料、需要真机验证的部分分开写。
不要登录、授权、上传或投稿。
```

参考 [离线预检](skills/douyin-station-game/references/preflight.md) 和 [平台适配](skills/douyin-station-game/references/platform.md)。本地检查通过后，仍要按当期官方要求校验和验收。

</details>

## 常见问题

**装好了，助手仍找不到技能？**  
检查 `SKILL.md` 的位置和文件名，确认当前会话打开了正确的项目。若助手支持按文件读取指令，可以直接让它先读 [SKILL.md](skills/douyin-station-game/SKILL.md)，再按任务打开关联资料。只有聊天权限时，可先做策划和评审。

**需要先装齐其他技能吗？**  
不用。当前[来源目录](skills/douyin-station-game/references/game-sources.json)登记了 20 个仓库的 192 个入口。按任务优先使用已有技能，缺少时可按固定版本查阅原文。外部服务和渲染工具需在你的环境中可用。见[专项技能调用说明](skills/douyin-station-game/references/toolbox.md)。

**需要哪些工具？**  
阅读和写策划无需运行脚本。跨平台调研需要联网。本地构建使用 Node.js，投稿前预检使用 Python 3.9+，自动化试玩另需可用的 Playwright 和浏览器。没有图像模型或建模工具时，可以先确定资产清单和已有素材的缺口。

**怎样更新？**  
用 ZIP 安装的用户可先备份本地改动，再从 [Releases](https://github.com/Starry-cz/douyin-station-game/releases) 下载新包，替换技能文件夹。用 Skills CLI 安装的用户可按[更新说明](https://github.com/vercel-labs/skills/blob/main/docs/commands.md#skills-update)执行 `npx skills update douyin-station-game`。更新前，把游戏工程与阶段记录留在技能目录外。从带有示例的旧版迁移时，请将新版解压到空目录，避免混入上一版文件。

<details>
<summary><strong>维护者自检命令</strong></summary>

从含有 `SKILL.md` 的目录运行。下面的 `--plan` 只显示匹配建议，后续测试使用本地数据，不登录抖音。

```sh
node scripts/game-skills.mjs --stage 5 --task "BGM 和台词混音" --plan
node scripts/game-skills.mjs --stage 7 --task "给 NPC 做角色配音" --plan
node --test scripts/test-audio.mjs scripts/test-arcade-audio.cjs
node --test scripts/test-topics.mjs scripts/test-stages.cjs scripts/test-game-skills.mjs
node --test --test-name-pattern="筛选结果" scripts/test-batch.cjs
python scripts/test_preflight.py
```

Windows 上如果没有 `python` 命令，可以用 `py -3`。

</details>

---

这是一个面向抖音小站（Doubridge）的非官方创作工具。技能安装包与正式投稿作品包分别管理。发布前请核对[抖音小站官方指南](https://creator.douyin.com/doubridge/portal/guide)与素材使用权限。
