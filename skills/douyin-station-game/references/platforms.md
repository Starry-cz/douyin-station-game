# 从其他创作平台提取可验证的玩法

按 2026-12-24 可查的公开资料整理。每次围绕一个问题挑一两项即可。左栏是资料来源，中栏是可借鉴的思路，右栏是本项目提出的验证方法。没有实际试玩就标注「文档观察」。这些来源不能证明某题材正在抖音走热，也不代表本机已接入相应服务。

## 选题与第一下

| 资料 | 取哪一点 | 改成小站里的验证 |
|---|---|---|
| [TapTap 制造 · Maker](https://maker.taptap.cn/)与 [TapTap 开发建议](https://developer.taptap.cn/agents/) | 一个场景先做完一轮 | 暂时去掉图鉴和签到，首击、结果、重开还能否连贯完成 |
| [TapTap Play 创作指南](https://play.taptap.com/create/guide.md) | 演示给人留一步，熟练后有新选择 | 推荐页单击即可改变局面，演示不代打得分。比较首局和第五局，指出玩家会改变的一个决定 |
| [哔哩哔哩 Toy](https://www.bilibili.com/toy/intro)与[创作问答](https://www.bilibili.com/opus/1241171666570051585) | 用结果卡呈现操作差异 | 给两条真实轨迹，遮掉称号后仍能从图或数据看出差异。无需评论、分享或登录 |
| [抖音兴趣卡介绍](https://developer.open-douyin.com/forum/share/post/6b0ceac84a08e2f447d2a5f0)与[配套工具](https://developer.open-douyin.com/forum/share/post/6b13dc612b26efaf3dc88984) | 卡面先反馈，深入后再展开 | 用单击完成有意义的一步，详情保留成果并增加选择。兴趣卡的 CLI、包结构与技能只适用于对应产品 |
| [抖音小站指南](https://creator.douyin.com/doubridge/portal/guide)与[工具说明](https://creator.douyin.com/doubridge/interact_bridge_cli/install.md) | 正式规则的核对入口 | 优先按[对应版本规范](platform.md)检查推荐页、详情、安全区和存档。由 `douyin-interact-bridge-skill` 处理适配细节，正式操作须符合本次授权 |
| [小红书小工具文档](https://miniapp-sandbox.xiaohongshu.com/minitool/doc) | 容器能力与普通网页可能不同 | 断网、限制存储并切后台，记录必要资源与恢复表现。该产品上传页提供的口令和版本不能用于小站 |
| [腾讯游点灵](https://craft.qq.com/)与[团队访谈](https://news.yxrb.net/2026/1125/7890.html) | 从创作描述走到可玩反馈。访谈只供参考 | 将「更解压」改成可观察的变化，如首击立即出现压痕，松手后有回弹。用同一触点前后对照 |
| [网易星匣平台协议](https://www.virtualoverapp.com/cms/286061/xingxiasvrprotocol.html) | 只确认创作与分享场景 | 试做能独立看懂的一张成果图。检查是否由本局选择产生，逐项查素材权利。接口、技能与热榜均另核 |

## 快速迭代与交付

| 资料 | 取哪一点 | 改成小站里的验证 |
|---|---|---|
| [Google Playground](https://blog.google/innovation-and-ai/technology/ai/playground-experimental-gaming-platform/) | 快速改造、马上试玩 | 在自己的原型上固定输入和种子，只改回弹或目标速度之一。先约定什么结果能推翻改法 |
| Unity Spark [起草首版](https://docs.unity.com/en-us/unity-spark/create/assistant/game-design/start-new-game)与[试玩标注](https://docs.unity.com/en-us/unity-spark/create/test-debug/playtest/play-for-assistant) | 把最早出现差异的那帧交给开发者 | 标注操作、时间、位置、预期和实际，先修首个错误，原轨迹回放后再试边界输入 |
| [YouTube Playables Builder](https://www.youtube.com/playablesbuilder/)与 [Playables 设计规范](https://developers.google.com/youtube/gaming/playables/certification/requirements_design) | 区分创作工具和成品体验要求 | 局中改变视口，核对分数、倒计时、目标及命中坐标。只借测试思路，不套用其认证标准 |
| [Roblox Build](https://about.roblox.com/newsroom/2026/12/scaling-build-for-the-us-and-beyond) | 共享一份玩法说明后再分工 | 先约定事件、坐标、状态和资源名，再按需并行做逻辑、画面与测试。合并后验证单次输入只结算一次 |
| [Meta Horizon Create 与 Horizon Studio](https://developers.meta.com/blog/meta-connect-recap-horizon-create-and-horizon-studio/) | 从轻量原型到细化场景 | 保留上一份可玩构建和调参记录，换美术后在窄屏重放原输入，检查主体比例、遮挡和帧间隔 |

## 把证据带回筛选

- 记录「来源与日期 → 看到了什么 → 哪个动作值得试 → 本作改变了哪条规则 → 最便宜的反例」。同平台同一作品的转述合并，平台文档只支持方法。要说正在上升，另按[国内外信号](topics.md#国内外信号怎么用)查时间窗口与独立观测。
- 把候选写进[现有筛选流程](selection.md)。同一规则换主题计一个方向。若需要其他技能开发或复测，按[实际可用能力](toolbox.md#按任务调用)拆分。存在外部工具不等于降低成本，必须能在当前工程验证才调整估算。
- **示例，待验证。** 「捏平安果」推荐页让光标自动扫过金区，单击定格并当场裂开。详情保留首击成果，允许按压后松手。以同一种子比较「仅缩短金区」和「仅加快移动」。若两种落点都得到同一结果，或只有读长说明才懂，先修判定提示。待单项能区分操作再组合提难，检查失误可解释，奖励图不遮下一次机会。不能用这个样例宣称有流量或已通过审核。
