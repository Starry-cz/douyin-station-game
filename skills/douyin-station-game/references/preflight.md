# 投稿前离线预检

本地试玩合集按单件检查。`python scripts/preflight.py "试玩目录" --gallery --report "新报告.json"` 逐个扫描 `games/*.html`。没有正式作品包和草稿时 `PENDING` 是预期状态，仍返回非零。核对每条错误、提醒和待核项。内嵌 WAV 与 WebP 会提示后续格式核对。目录总量不代表单件投稿包体，不能上传整个合集。`produce.cjs` 使用相同检查，分列浏览器结果和平台状态。

受托检查作品时，先看实际文件和本次范围，找对应构建的现有草稿、存档样本与布局记录。有输入就运行下方脚本，无需安装小站工具、联网、登录或上传。仅有网页也可以先查。只有策划或截图时按下表四类风险说明缺口，别制造一个看似通过的作品包。

## 核对版本与来源

**分清上传与投稿。** 按[官网使用说明](https://creator.douyin.com/doubridge/interact_bridge_cli/install.md)，受托查询的 `list --json` 涉及云端作品，按说明展示最近至多 10 项。处理完成不表示已投稿，看不到同名也不能排除旧稿。按作品标识、版本、实际投稿状态核对，有歧义保留 `alreadySubmitted: null`。本地预检无需查询账号。

2026-12-24 核对的[官方 CLI 版本](https://creator.douyin.com/doubridge/interact_bridge_cli/latest/VERSION)和[配套资料版本](https://creator.douyin.com/doubridge/interact_bridge_cli/skill/latest/VERSION)均为 **1.3.0**。2026-12-25 复核两个版本端点均为 **1.3.1**。本次补核[音频章节](audio.md#小站与浏览器)，其他预检项仍沿用 1.3.0 基线。本地脚本只读文件，不联网自动更新。首次核查或投稿前按[官方指引](https://creator.douyin.com/doubridge/portal/guide)复查版本。版本不同或无法验证时仍可跑旧规则找问题，但要标注落差，不能宣称当前规则全部通过。

核查依据为[官方资料包 1.3.0](https://lf-douyin-game-fe.douyinstatic.com/obj/venus/douyin_interact_bridge_cli/release/skill/releases/1.3.0/douyin-interact-bridge-skill.zip)中的下列章节。版本路径以[官方发布脚本](https://creator.douyin.com/doubridge/interact_bridge_cli/skill/install.ps1)为准。只读公开资料无需执行安装器。具备正式使用条件后，按[平台对接](platform.md)读取对应版本本地文档。规则变化时一起复核脚本参数、比较符、测试和本说明。

| 风险 | 官方资料包内依据 | 本地能核到哪里 |
|---|---|---|
| 推荐页误用手势 | `references/container.md` 第 3 节、`checklist.md` 第 1 节 | 检索双击处理线索，用[模板回归](testing.md)实测首击、长按、拖动、连击及切场景。正式包另跑官方自检 |
| 原生控件被遮挡 | `references/container.md` 第 3 至 5 节及安全区 SDK 接入 | 可核对给定快照的几何关系。截图只能预演，手势归属和动态变化另测 |
| 包体、断点与云档 | `references/checklist.md` 最终产物、`resources.md`、`dy.md`、`sdk.md` | 查 ZIP、代码、格式、外部资源线索与单份存档大小。弱网、慢读和真实恢复另测 |
| 已投稿后尝试更新 | `references/checklist.md` 上传和投稿、[创作手册](https://bytedance.larkoffice.com/wiki/P0Xpw9opjiWSTGkRJAwcQGHhneo#PfY3dlnIKo0NEyxsWsycOVNMnmf) | 比对投稿声明、标题、封面和话题。脚本不查账号，不会新建或上传作品 |

## 运行

从技能目录运行 Python 3.9+，仅用标准库。Windows 可用 `py -3` 替代 `python`。把示例路径换成实际文件，报告放在作品目录外，重复运行换新文件名。参数可单独省略。

```sh
python scripts/preflight.py "项目/index.html"
python scripts/preflight.py "产物/作品.zip" --draft "资料/draft.json" --save "验证/archive.txt" --layout "验证/layout.json" --report "验证/候选01.json"
```

草稿 `draft.json` 示例。封面相对于草稿文件。可在临时目录自行整理已知字段，缺项留空，不要求用户先写 JSON。`alreadySubmitted` 为 `null` 表示未知，明确尚未投稿才填 `false`。例如用户只说明已投稿，传 `{"alreadySubmitted":true}` 并在报告中注明依据为用户说明。不能为通过脚本把未知改成否。不得在记录里放凭证。

```json
{
  "title": "捏个平安果",
  "cover": "cover.png",
  "topics": ["#抖音小站", "#平安夜"],
  "alreadySubmitted": null,
  "usesCloudSave": true
}
```

标题 1 至 30 字，脚本按 Unicode 码点估算，复杂表情以发布页计数为准。供给封面用 9:16 PNG 或 JPG。脚本读图片头与尺寸，实际解码、画面可读性和 3:4 裁切用[四入口工具](../assets/entry-preview.html)检查。话题列表按独立标签核对。

`--save` 传最终提交给 `dy.saveArchive(text)` 的单份 UTF-8 序列化文本样本，不用整个游戏目录、内存对象或存档截图代替。官方写 **500 KB**，未注明十进制或二进制口径。预检以 500,000 字节为保守目标，500,001 至 512,000 标待核，超过 512,000 阻断。不要为了减小体积截断快照或省略有效进度。无需跨次进度时省略参数，明确 `usesCloudSave: false`。空白快照、声明不用云档但代码出现直接读写调用都列为待核。静态扫描无法区分注释和实际执行路径，仍须核对业务逻辑。

## 检查布局快照

`--layout` 接收项目导出的矩形数组，以下是假设的测试数据，格式由本工具约定。每条使用同一个内容视口和同一坐标系，矩形均为 `[左,上,右,下]`。`hits` 为实际交互热区，别只量图标。不同设备、首帧、判定高峰、切页后和窗口变化可各列一条。

```json
[
  {"scene":"feed","safeArea":[10,60,380,650],"avoidAreas":[[320,300,380,600]],"hits":{"入口":[115,540,275,590]}},
  {"scene":"detail","safeArea":[20,60,380,800],"avoidAreas":[],"right44ptStart":346,"hits":{"挑战":[110,300,280,480]}}
]
```

从 `dy.watchSafeArea` 实际快照换算 `safeArea` 和 `avoidAreas`。确认没有额外避让区才能填空数组。详情的 `right44ptStart` 是设备右侧 44pt 热区左边界的横坐标，按设备已核实的映射转换，不能直接填 44 或复制示例。缺快照、缺坐标时明确标待核。输出只覆盖传入的矩形，未传布局文件时不执行碰撞判断。

## 包体和资源

- 最终 ZIP **严格小于 50 MiB**。解压总量 **不超过 256 MiB**，条目数 **不超过 10,000**，路径最多 1,024 字节。JS/JSON 单文件最多 16 MiB，合计最多 64 MiB。按 1 MiB = 1,048,576 字节比较，脚本同时计入 MJS、CJS。
- 根目录核对 `game.js`、`game.json`、`project.config.json`，后两项为 JSON 对象。查方向、横屏 Feed 按钮配置、分包根路径和对应入口。无法读取、加密、重复或不规范路径按本地风险阻断。只读 ZIP，不执行包中代码。源目录和 HTML 的大小不能代替 ZIP 实测。
- 素材随包提供，检查硬编码的网络地址，离线启动再遍历全部关键画面。疑似外部加载按待核处理，需排除注释、已移除的依赖等情况。静态扫描不覆盖动态拼接、完整模块图、JS 语法或运行时行为。CLI 和宿主检测仍须另做。
- 不在正式包保留 WOFF2。WebP 可能在平台编译时被剔除，透明图用 PNG，不透明图可用 JPG。OGG 与 WAV 要检查交付格式，正式音频用有权使用的 44.1 kHz MP3。运行时合成与效果处理按 `common.runtime-audio` 核对，不能用本地播放成功推断通过。

### 音频检查的边界

- 报告 `audioRules` 标注 1.3.1，`metrics.mp3RatesHz` 列出可识别采样率的文件数，`metrics.mp3Unverified` 是待复核数。脚本最多取每个 MP3 开头 64 KiB，跳过可识别的 ID3 标签，检查连续两帧。采样率不符、标签过大或无法确认时，正式产物列待核。WAV、OGG 等提醒转码，检查最终包别带母带。
- 运行时合成与效果 API 只做静态线索检查。正式产物疑点待核，本地预演只提示。变量间接调用、字符串、压缩混淆和二进制可能误报或漏检。用官方 `check` 核查转换产物。最后按[听音验收](audio.md#听音验收)验证实际播放，尤其是宿主开声滑入推荐页、切页、离屏、回前台和用户关声。

## 检查结果怎么用

| 结论 | 退出码 | 下一步操作 |
|---|---:|---|
| `BLOCK` | 1 | 报实际值、边界与文件位置，修源文件或构建配置后重查。已投稿则停止同作品更新 |
| `PENDING` | 1 | 列缺项或待确认信号。仅本地版可照常交付，不能声称可投稿 |
| `LOCAL_OK` | 0 | 仅本次自动项目无阻断。逐条看 `warnings` 和 `manual`，标注未测环境、声明来源和提醒项 |
| 输入或报告错误 | 2 | 查路径、JSON、参数和重名，不覆盖原报告 |

对照[断点测试](testing.md#正式候选的断点测试)和[投稿清单](operations.md#投稿前逐项核对)补足证据。官方校验、样式审核、内容审核与用户决定分开记录。没有实际权限时停在本地，不能拿 `LOCAL_OK` 代替这些结果。

维护脚本时运行 `python scripts/test_preflight.py`。用临时构造的包验证边界，测试样本不得用于投稿。
