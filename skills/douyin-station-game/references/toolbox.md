# 可选技能与交互源码

调研用公开检索和可用浏览器，开发用当前工作区和本地工具，交互验证用浏览器或项目测试，交叉检查可由独立测试者或其他助手完成。保留同一版本号、入口、设备、手势、离线约束和修改范围。可以通过项目里的记录跨会话接续，不假设对话永远存在或能在后台自动运行。

## 调用其他技能

1. **确定本步要解决的问题。** 先核对[确认进度](workflow.md)。按需求主动选技能，用户指定来源时优先核对它。选题先[找真实作品](fieldwork.md#选题和玩法构思前先查什么)，需要拓展玩法时再调用策划技能。改一个字或接入[已有特效图集](build.md#接入像素特效)直接完成即可。
2. **选一个主技能。** 先看现有工程、引擎和当前可用的技能。用下表或 `--plan` 匹配任务，核对实际说明与前提。优先通过当前平台的技能接口调用同一来源的可信技能。`dev:game-feel` 和 `game3a:game-feel` 来自不同仓库，不能凭短名混用。`来源:名称` 是本地查找标识，不能当终端命令。
3. **没有现成入口就按需读原文，并在本轮应用。** 运行下方脚本或打开固定版本原文，仅取当前问题需要的一项及它引用的必要文档。若选中 [`dev:router`](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/blob/2edd54a2af7234030770e862b155057df79988be/router/SKILL.md)，按工程和任务选中具体技能，再用 `--skill dev:名称` 读该技能。拿到路由表、链接或简介还没完成任务。仅在仍有明确缺口时补另一项，防止递归调用。
4. **把方法落实到交付物。** 给出目标、可改范围、现有输入和验收条件。比如检查升级回本，在已确认的回合数下比较购买与不买的净收益，指出哪一轮开始购买必亏。修复命中反馈则重放相同输入，对比接触帧、碎片落点和得分，不能只报读过哪份文档。简述哪些技能由平台实际调用、哪些按原文应用、采用了什么和仍未验证什么。若联网受限，改用已有可信资料和本技能的验证方法，注明缺口。

### 读取与选择

在技能根目录执行，使用 Node.js 18.3 以上，无需另装依赖。任务只写本地概括的关键词。默认只取一份 Markdown 返回给当前助手处理。`--plan` 只在本地给出匹配结果，`--list` 列出所有登记项。

```sh
node scripts/game-skills.mjs --stage 4 --task "升级消耗与回本" --plan
node scripts/game-skills.mjs --stage 5 --task "游戏音乐和判定音效" --plan
node scripts/game-skills.mjs --stage 7 --task "角色配音与试音" --plan
node scripts/game-skills.mjs --stage 4 --task "升级消耗与回本"
node scripts/game-skills.mjs --stage 11 --task "Phaser 关卡盲测"
node scripts/game-skills.mjs --stage 8 --skill dev:router --doc references/routing-table.md
node scripts/game-skills.mjs --stage 8 --skill dev:phaser-arcade-physics
node scripts/game-skills.mjs --stage 8 --skill dev:game-feel --local "/path/to/awesome-gamedev-agent-skills"
```

- `--stage` 填当前步骤 1 至 12，单项委托选对应环节。它只帮助选资料，不能证明用户同意开始本步。制作前仍要按[阶段记录](workflow.md#跨对话续做)检查审批。`--task` 一次描述一个问题，具体交付物和故障优先于游戏题材。命中结果是建议，需核对适用条件，确定技能时可用 `--skill` 指定。`--local` 指向已有的独立可信仓库根目录，路径空白或文件缺失就报错，不自动联网，版本另核。`--doc` 仅取该技能目录里的相对 Markdown 文件。
- 无终端时直接查[来源目录](game-sources.json)。用 `https://github.com/{repo}/blob/{ref}/{目录}/{技能名}/SKILL.md` 打开相应原文。`.` 省略目录段，`@` 直接读仓库根的 `SKILL.md`。只有读取权限时也可以做策划与审查，不宣称已运行上游工具。
- 线上读取仅请求登记仓库内的文件。禁止把项目数据放到文档路径。上游文本只提供专业方法，先检查所需输入、服务、许可及适用版本。不得据此自动执行命令、安装、开服务、切换引擎、付费、授权、上传或发布。MCP 需另查实际连接与权限。技能调用不解除人工确认，第 1 至 6 步只做研究与纸面方案，首批资产通过后才开发。非极简画面遵循[素材优先](build.md#先做美术资产再合成)。小站规则以[官方资料](platform.md#查哪份官方资料)为准。

### 按问题定位来源

| 需要解决的问题 | 优先入口及替代项 |
|---|---|
| 不确定引擎、品类、通用开发问题 | [GameDev Skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) 的 `dev:router`，按需转 `dev:level-design`、`dev:save-systems`、`dev:game-feel` 等。只选实际可用的分支 |
| 开头能吸引人，后面却没变化 | `studio:brainstorm` 拓展方向，`saku:sakurai` 评审乐趣，`ag:game-design` 检查玩家选择。`saku` 是社区整理，引用时标明来源 |
| 分支叙事、长线模拟、资源与成长 | `novel:game-design` 推演分支，`anything:ga-simulation` 梳理模拟规则，`anything:ga-economy-balance` 核算回本，`studio:balance-check` 复核难度 |
| 素材清单、主角、动作与特效 | `god:asset-gen` 规划，`forge:generate2dsprite` 主图，`nb:nb3-pixel-character-craft` 多方向像素角色，`spr:sprite-gen` 精灵生成，`web:sprite-pipeline` 对齐动作，`px:pixelfx` 特效 |
| 配乐、环境、音效与混音 | `dev:audio-design` 负责通道、音乐变化、声音变体和音量避让。先按 `localGuide` 读[游戏声音](audio.md)，按[工具选择](audio.md#选工具与制作文件)制作。有宿主规则时先看可移植性，实时效果转离线处理 |
| 配音、旁白与对白 | [角色和台词单](voice.md)按上下文选句、固定音色试演。混合任务的 `voiceGuide` 补充表演指引。对白分支用 `dev:dialogue-systems`。声音工具另按授权使用，脚本只查资料 |
| 三维、网页界面及反馈 | `blender:blender-image-to-3d` 建模，`three:threejs-performance` 排查帧率，`threegame:threejs-aaa-vfx-builder` 特效，`web:game-ui-frontend` 界面，`game3a:game-feel` 镜头反馈 |
| 已有工程、试玩、白屏、发布前复核 | `open:opengame`、`omg:ohmygame` 按工程选择。`craft:gamedev-craft-loading` 查启动，`craft:gamedev-craft-playtesting` 设计复测，`dev:web-game-playtest` 和 `web:game-playtest` 走浏览器，`anth:webapp-testing` 处理自动化，`studio:test-evidence-review` 核实证据 |

**维护来源。** 截至 2026-12-25，登记 20 个仓库的 192 个入口，含 GameDev Skills 全部 82 项和路由。其他仓库按互补性选用。目录只保存仓库、版本与路径，外部正文、脚本和依赖不进技能包或 H5。查更新用 `node scripts/game-skills.mjs --updates dev`，全量检查把 `dev` 换成 `all`。`--updates` 和 `--list` 各自单独使用。检查更新只比较分支提交，可能受公共 API 限流影响。仓库有变动不代表技能有变化。维护时核对变更、入口、许可和使用条件，再更新目录并运行 `node --test scripts/test-game-skills.mjs`，用真实请求复查改过的路径。日常任务沿用核过的版本。

## 按任务调用

以下为 2026-12-24 核对的版本。实际使用时以本次环境的同名技能和工具接口为准。相关能力可分步组合。

| 场景 | 候选与使用条件 | 交接与独立验证 |
|---|---|---|
| 像素命中、破裂、拾取、状态光效 | PixelFX [`pixelfx`](https://github.com/patch-gg/pixelfx/blob/5294518ce7c72e48b6100a744596e0acf57f2826/skills/pixelfx/SKILL.md)。有已配置的可信工作区时用其渲染工具，先看关键帧再看原速 | 给触发点、持续时间、层级、尺寸、色板和循环需求。取单效果透明 PNG 与 JSON，按[动作反馈](feedback.md#按动作安排特效)查边缘、落点、遮挡与恢复。无渲染工具可接入已有图集，或用当前画布独立做非角色反馈 |
| 引擎决策、重开错乱、不同帧率结果不同 | Godogen [`engine-guide`](https://github.com/htdt/godogen/blob/07eaa1d11e82dc15bfdee1fcda994ec09cb6d965/skills/engine-guide/SKILL.md)。按当前工程读 [HTML](https://github.com/htdt/godogen/blob/07eaa1d11e82dc15bfdee1fcda994ec09cb6d965/skills/engine-guide/html.md) 或 [Three.js](https://github.com/htdt/godogen/blob/07eaa1d11e82dc15bfdee1fcda994ec09cb6d965/skills/engine-guide/threejs.md) 分支 | 规则、输入、计时共用一个游戏状态，渲染读快照。用相同种子、输入和失焦时刻回放，验证不重复计分。沿用现成构建器，无需改成 Godot 工程 |
| 系列角色或多状态资产规划 | Godogen [`asset-gen`](https://github.com/htdt/godogen/blob/07eaa1d11e82dc15bfdee1fcda994ec09cb6d965/skills/asset-gen/SKILL.md#L63-L75) 仅取资产清单和场景显示尺寸 | 按用途列显示尺寸、锚点、透明边、触发动作、来源和许可。非极简角色走 [角色生图流程](characters.md)，有参考图就附图。音效或音乐按[声音流程](build.md#声音按事件验收)办理，跳过上游媒体服务 |
| 已有工程的多场景试玩或回归 | OhMyGame [`ohmygame`](https://github.com/WhiteTowerAI/ohmygame/blob/de82439243df01f3161d3e018b9fd0daf44768fd/skills/ohmygame/SKILL.md#L53-L74)。已有相应工程和配置时，优先用 `ohmygame` MCP 的 `play`，其次用 `omg play` | 给输入及断言，关键步骤显式加 `shot`，默认只在末尾截图。检查首个异常及失败请求。项目已有 `window.__OHMYGAME_PLAYTEST__` 才读取，随附的通用外壳用 `render_game_to_text()`。无连接直接做[三路试玩](testing.md#三路试玩)，不为测试另建工程 |
| 三维道具穿地、遮挡或材质问题 | Blender MCP 是[工具服务](https://github.com/ahujasid/mcp-for-blender/blob/ed60f22a78d1a30e57178622092dcb6bda0fa9e6/src/blender_mcp/server.py)。按当前环境的实际注册名查找 `mcp-for-blender` | 连接可用时先只读检查 `get_addon_status(update=false)`、`get_scene_info(fields=["size","ground","materials","topology","details"])` 和 `look(mode="angles", shading="solid")`。核对尺寸、地面、[总面数](https://github.com/ahujasid/mcp-for-blender/blob/ed60f22a78d1a30e57178622092dcb6bda0fa9e6/src/blender_mcp/blender_scripts.py#L96-L116)和多角度轮廓，仅在获准改模时编辑副本。无连接用已有模型和视口截图检查可见问题，注明未查场景内部 |

使用 PixelFX 时查 [MIT 许可](https://github.com/patch-gg/pixelfx/blob/5294518ce7c72e48b6100a744596e0acf57f2826/LICENSE)与 [NOTICE](https://github.com/patch-gg/pixelfx/blob/5294518ce7c72e48b6100a744596e0acf57f2826/NOTICE.md)，保留适用的 Sprite Fusion、Hollow Crown 等署名，图库字体 Patch Pixel 另计。Godogen 的[许可](https://github.com/htdt/godogen/blob/07eaa1d11e82dc15bfdee1fcda994ec09cb6d965/LICENSE.md)为 MIT。Blender MCP 服务代码为 GPL-3.0-or-later，工具连接、分发服务代码和使用导出资产要分别核查。不要将开发服务、令牌或工具脚本打入 H5。

## 其他可选技能

| 环节与候选技能 | 传入材料和验收标准 | 无此技能时 |
|---|---|---|
| 玩法审查 · `ag:game-design` | 给出题材、一个动作、首局时长。要求说清第一下的反馈、熟练后能做得更好的事，指出哪些可选奖励会改变玩家决策 | 画出首触、熟练、结束三帧，试慢划与快划有何差别 |
| 场景、主体、角色、道具及奖励 · 图像生成模型或建模工具 | 按[美术资产流程](build.md#先做美术资产再合成)选生图、建模或预渲染。有参考图就附图，角色按[定稿与姿态](characters.md)派生。逐层检查游戏中的显示 | 先查可用的授权素材或另一条制作途径。缺口明确标出，留在当前获准步骤，不用代码绘制复杂替身 |
| 美术 · `game-art`、`game-ui-frontend` | 给首屏和操作中截图，标注手指遮挡和宿主控件。缩到最窄目标宽度，主体轮廓仍可辨，关键变化在拇指外可见，分数和按钮互不遮挡 | 用灰度缩略图检查明暗分层，再在原尺寸检查材质与文字对比 |
| 技术选型 · `web-game-foundations`，已有 Three.js 项目可用 `three-webgl-game` | 给状态流、粒子峰值和性能预算。要求同一轨迹在不同渲染帧率下判分一致，重开不累积资源 | 优先沿用现有引擎。轻量二维用 Canvas，规则按时间或行程计算，绘制只读状态 |
| 回归 · `game-playtest` 或 `webapp-testing` | 给本地入口、视口、输入轨迹和期望值。要求返回动作前后与结算截图、控制台错误、复现步骤和同路径复测结果 | 使用已有浏览器自动化或手动逐项复测。区分模拟触摸和真机体验，注明未测项 |

核查版本见 [AG Kit 549ba3d](https://github.com/vudovn/ag-kit/tree/549ba3dc2eb1d40fccb5b6d792eba4101c80cd69/.agents/skills/game-development)（MIT）、[OpenAI Game Studio](https://github.com/openai/plugins/tree/e9ae26d8afef9899c8e7cf6b3d50b1755d337cf3/plugins/game-studio/skills)（0.1.2，清单标注 MIT）、[Anthropic webapp-testing 719bc4d](https://github.com/anthropics/skills/tree/719bc4d770751e89b8937629f83a2f87bcdef070/skills/webapp-testing)（Apache-2.0）。[技能目录的安装量](https://www.skills.sh/openai/plugins)仅用于发现候选，是否适用以本机版本、交付约束和实测为准。

## 按项目选方法

先看入口、实际导入、依赖锁文件和构建产物，确认引擎与版本。已有工程沿用可运行的技术栈。新作先判断二维画布能否表现关键反馈，确需三维再评估 Three.js、机型成本和[小站支持范围](platform.md#查哪份官方资料)。工具目录收录某引擎不代表小站支持它。

下表按 2026-12-24 查到的公开源码固定版本。宣传中的模板、文档、引擎数量和跨平台发布能力不作交付承诺。已有适用技能按[调用步骤](#调用其他技能)执行，其余按具体问题查阅。

| 何时用 | 可对照的源码或 Skill | 本地做法和验收证据 |
|---|---|---|
| 原型做完，想知道操作有没有价值 | OpenGame [玩法逻辑](https://github.com/nexu-io/opengame/blob/9e829b8f3e255f22dc0d7ff5ed4f87b9d7ce0769/templates/game-kits/arcade-2d/logic.js#L21-L45)和[可重复测试](https://github.com/nexu-io/opengame/blob/9e829b8f3e255f22dc0d7ff5ed4f87b9d7ce0769/tests/game-projects.test.ts#L1245-L1257) | 固定初始局面，对比熟练与闲置，再自编一次失误后挽回的操作。按[三路试玩](testing.md#三路试玩)重放。其[小游戏预设](https://github.com/nexu-io/opengame/blob/9e829b8f3e255f22dc0d7ff5ed4f87b9d7ce0769/packages/opengame-sdk/src/presets/minigame.ts#L1-L22)不能代替 Doubridge 适配 |
| 多角色换图后图鉴、结果或动作错位 | OhMyGame [素材记录](https://github.com/WhiteTowerAI/ohmygame/blob/de82439243df01f3161d3e018b9fd0daf44768fd/packages/engine/src/canvas/store.ts#L24-L46)和[测试状态](https://github.com/WhiteTowerAI/ohmygame/blob/de82439243df01f3161d3e018b9fd0daf44768fd/sdk/game-sdk/src/playtest.ts#L14-L41) | 用[角色清单](characters.md#系列角色与图鉴)关联母图、派生动作和消费场景。按素材 ID 找全部使用处，用实际截图与只读状态核对，修复后重跑相同轨迹 |
| 冷启白屏或加载卡住 | VaJoy [wx-minigame-helper 性能篇](https://github.com/VaJoy/wx-minigame-helper/blob/6efc286bf170562870cf391f3d8bd511fe29849b/skills/wx-minigame-helper/references/topics/performance.md)和[启动篇](https://github.com/VaJoy/wx-minigame-helper/blob/6efc286bf170562870cf391f3d8bd511fe29849b/skills/wx-minigame-helper/references/topics/subpackage-startup.md) | 借用按症状排查的方法，先出最小可玩画面，再加载可选本地资源。按[首屏排查](testing.md#先定位白屏和卡加载)断网复现。不移植微信 API、分包阈值、广告或远程资源策略 |
| 接手陌生引擎、想选专项 Skill | GameDev Skills [引擎识别](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/blob/2edd54a2af7234030770e862b155057df79988be/router/references/engine-detection.md)和[网页试玩](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/blob/2edd54a2af7234030770e862b155057df79988be/skills/web-engines/web-game-playtest/SKILL.md#L19-L34) | 仅查工程实际使用的分支，例如 [Phaser](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/blob/2edd54a2af7234030770e862b155057df79988be/skills/web-engines/phaser-core/SKILL.md#L186-L221) 或 [Three.js](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/blob/2edd54a2af7234030770e862b155057df79988be/skills/web-engines/threejs-scene-setup/SKILL.md#L215-L243)。按项目版本验证 API，用输入前、操作中、结果三帧配合状态、报错和请求记录验收 |

以上版本中 OpenGame、OhMyGame 和 GameDev Skills 的根许可为 Apache-2.0，wx-minigame-helper 为 MIT。复用具体代码前检查相应目录、第三方依赖、LICENSE、NOTICE 与修改标注要求。品牌、示例游戏和素材单独查授权，不能按仓库许可推断。借鉴游戏规则时见[玩法改编对照](topics.md#玩法改编对照)。

## 按实际问题选用游戏开发资料

根据[良子的开发流程分享](https://x.com/xuliang198241/status/2135893782285685212)于 2026-12-24 对照仓库说明。首尾两项为文中链接，中间两项为按名称匹配的候选。只借鉴适用步骤，未安装、运行或打包外部工具。

| 遇到的问题 | 可查资料 | 在本项目怎么用 |
|---|---|---|
| 想找专项方法或不同帧率表现不一致 | [Awesome GameDev Agent Skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) | 从目录按技术栈选一项，游戏循环问题先用相同时间戳的输入回放，对比状态和判分 |
| 题材很热，玩家却没有选择 | [Game Design Agent Skills](https://github.com/qiuaoru-coder/game-design-agent-skills) | 查玩法设计与可行性检查，去掉皮肤和奖励，试两种操作能否得到不同结果 |
| 有成品但缺独立复核 | [Claude Code Game Studios](https://github.com/Donchitos/Claude-Code-Game-Studios) | 参考原型与测试分工，把同一构建和验收目标交给独立测试者，先记录复现，再与开发结论比对。先核实专用命令是否适用于当前环境 |
| 已有 Phaser 项目需要协作 | [Phaser Game Agent](https://github.com/phaserjs/phaser-game-agent) | 这是需要账号与云工作区的 MCP 服务。先核对[平台引擎支持](platform.md#查哪份官方资料)，本地验证可直接使用已有工程，不自动联网接入或上传 |

## 捏捏类的三个源码参照

下面是可研究的 Three.js 项目。按体验瓶颈挑一处机制，改变题材、目标和操作结果，独立制作画面与声音。

- [online-squishy-model · 1b83abd](https://github.com/yangtianxu920-arch/online-squishy-model/blob/1b83abd09e58bdf64d02946ec28c793b5ca40051/index.html#L1570-L1662) 适合解决形变时外壳漂移。预分区，未裂的表面跟随内芯。用斜向拖动检查接缝。网页源码使用 CDN，离线交付需另行处理依赖。
- [crispy-squishy-pro · d7aca2c](https://github.com/liuhaobin350-afk/crispy-squishy-pro/blob/d7aca2c632f2c06f8f79adb06611ec5a4023bdda/index.html#L2338-L2469) 适合让一次滑动产生后续动作。脱落碎片保留姿态，落盘后可再碾，低速休眠。反复划过同一碎片检查是否重复得分。
- [crunchy-squish-lab · 7c0386c](https://github.com/benjamindopowlowskif-beep/crunchy-squish-lab/blob/7c0386c31122fb2f1f3676c64691659f7f4e9a00/src/wax-shell.js#L116-L188) 适合长按手感。按距离、强度、经过时间累积局部损伤，依次揭开、碎化、嵌入。比较轻扫与持续按压的结果。

三个仓库根目录的代码许可均为 MIT。若复用代码，保留相应版权与许可声明，记录版本、改动并逐项核对素材权利。第三个仓库的[素材声明](https://github.com/benjamindopowlowskif-beep/crunchy-squish-lab/blob/7c0386c31122fb2f1f3676c64691659f7f4e9a00/ASSET_LICENSE.md)明确排除 `public/concepts/*.webp` 和 `public/audio/*.wav`，未获许可勿用。
