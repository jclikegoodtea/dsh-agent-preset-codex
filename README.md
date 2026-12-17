# dsh-agent-preset-codex

> 版本 0.2.4 ｜ 面向 DeepSeek Harness 0.3.0-rc.1（0.2.2-rc.x 请用 0.1.3）｜ MIT ｜ 源码：<https://github.com/jclikegoodtea/dsh-agent-preset-codex>

给 DeepSeek Harness 增加**两个**「Codex 行为版」Agent 预设，装一个包、出两个，各自独立出现在下拉里：

| 预设 | preset id | 执行根 | 差别 |
|---|---|---|---|
| **Codex-lite** | `codex-lite` | 宿主默认（native） | 与 standard 相同，工具按原生方式逐个暴露 |
| **Codex-PTC-lite** | `codex-ptc-lite` | `tool-registry-ptc` | 模型只直接看到 `run_code`，其余工具在程序里调用 |

选中任一个，模型都按这套作业方式来——先动手、后汇报，不自造阻塞，已授权的动作不再追问——而 DSH 的工具描述、压缩策略、Plan Mode 全部保持官方原样。两个预设的子插件列表逐字相同，唯一差异就是 PTC 那条执行根，和官方 `ptc` 预设相对 `standard` 的差别是同一种做法；提示词也只有一份（`prompt-text.js`），两个预设共用。

正文按 Codex 提示词所规范的作业模式写成：保留它的行为取向（先动手、做完再报、不自造阻塞、已授权不再追问），语义对齐，措辞与结构按 DSH 的工具集重写；详见文末「出处与许可」。

装完之后它们就是两个普通预设，和内置的 standard / ptc / minimal 并列，随时切回。

## 它改了什么

只改一处：系统提示里的**人设段**。

| 系统提示的段 | 两个预设都一致 |
|---|---|
| `deployment:persona-prefix`（部署人设） | 换成按 Codex 作业约定重写的行为提示词，约 11 KB（142 行） |
| `harness:identity`（"You are an AI agent powered by …"） | 不动 |
| 工具描述 | 不动 |
| 压缩策略 | 不动 |
| Plan Mode | 不动 |

PTC 版多做的事只有一件：把执行根换成 `tool-registry-ptc`，工具清单本身不变——模型看到的是 `run_code`，其余工具在程序里调。

行为提示词的 `# Voice` 段规定了**工作产出**的表达方式：汇报、说明、结论、计划用精炼、准确、可读的中文，不长篇大论、不循环论证；代码、命令、路径、标识符与引用原文保持原样；用户或项目要求其它语言时跟随。

`# Voice` 下的 `## Persona` 小节（661 字符）管另一件事：用户要求人设时，人设只作用于**回复首句、尾句、工具调用之间的短句**这三处，正文照常平实；对称呼的要求（怎么称呼用户、怎么自称）除此之外全局适用，不论它是用户直接提的还是人设文件里带的——只有对外发布的文档用中性称呼。它不看任何特定插件或工作区，只认「用户是否要求了人设」，没人要求时不生效。

`# While you work` 按本机 Codex 0.171.0-alpha.13.2 的 `## Intermediate commentary` 逐句对齐：动手前先说一句要做什么、过程中保持稳定更新、用户超过一分钟没听到你会觉得卡住；不在过程更新里放阻塞性提问或最终答案。旧版那句 `Do not narrate routine steps` 与上游语义相反，已删除。

为给人设首句留位置，`# The last message` 由 `Lead with the outcome` 改为 outcome 落在第一句带内容的话上，人设开头可以排在它前面。

**与人设的关系**：本预设占用系统提示里的 `deployment:persona-prefix`（部署人设那一格）。如果你在这一格里放了自定义的 AI 人设——自己的插件也好、改配置也好——会和这段行为提示词冲突：同一个位置只能有一段文字，装上本预设后由行为提示词接管，原来的人设被顶掉。想让人设和行为提示词并存，把人设放到另一个 `name` 的提示词段里。另外本预设把语气也收了一道：`## Persona` 规定人设只作用于回复首句、尾句与工具调用之间的短句，正文平实；Claude 版没有这一条。

## 工具集

工具清单是 DSH 0.3.0 `standard` 预设的拷贝，去掉四组：

- `schedule_*`（定时任务）
- `workflow`（工作流引擎）
- `subagent_fork`（分叉子代理）
- `tool-plugin-market`（插件市场工具，官方预设里本来就是 `disabled: true`）

其余与 standard 一致，包括 `plan-mode`、压缩、`subagent`、文档（`tool-document`）、`tool-cordis` 与 Web 工具；`apply_patch` 跟随 standard 的默认（0.3.0 起默认开启）。

## 0.2.4：浏览器工作优先使用 CUA

针对受限权限（非 full-access）会话中模型偶尔改走 Edge 无头模式、在沙箱里碰壁的问题，在 `# Browser work` 加入一条选型规则：需要打开或操作网页时，直接使用本会话可用的 computer-use 工具（`cua_run_code`，或在提供 `cua` 时用它）；只有 CUA 不可用，或某条 CUA 路线失败且无法恢复时，才改用其他获准办法；用户拒绝的权限不得绕过。

规则不枚举其他浏览器方式，也不重复宿主的“后台优先、少打扰”指引——CUA 手册已要求从最不打扰的 Level 4 开始。本版只新增这段行为提示词并同步校验断言，未改工具清单或执行机制；这一版尚未复测，下面的实测数据不包含它。

## 0.2.3：调整过度验证

2026-12-15 晚在 `deepseek-V4.1-flash-1214` 上测试时观察到过度验证，这一版收紧了行为提示词里的验证与收尾表述：

- 完成标准改为请求的结果存在且可用；理解、修改、检查是同一件事，不是分开交付的三个步骤。
- 小任务按任务分量验证：一次阅读、一次实现、一次针对明确要求的验证，通过即停。额外的检查、重试或打磨必须有具体理由——明确要求或观察到的失败；「可能更好」「为完整起见」不算。
- 用能抓住实际风险的最简检查。小任务不再加第二套验收脚本、独立审计脚本、复审子代理或额外报告；自造的检查器失败时不反复调试它，回到直接检查或主实现自带的校验。
- 收尾只报实质性的未完成项、未验证项和影响使用的假设，不制造额外验收标准。界面任务只确认主路径可见、可操作，不做非必要的视觉打磨；插图、手写 SVG、动画与额外断点按需添加。

本版功能上只改了行为提示词，没有改工具清单或执行机制；校验脚本同步更新了断言。这一版尚未复测，下面的实测数据不包含它。

## 实测数据（2026-12，27 次运行）

> 这组数据是在 **DSH 0.2.2-rc.5** 上测的（2026-12-12），0.3.0 尚未复测，先作参考。
>
> 这一版提示词后来又改过三轮：2026-12-14 晚补了 `## Persona`、工作过程的两个通道和「outcome 落在第一句带内容的话上」；2026-12-15 晚（0.2.3）针对 `deepseek-V4.1-flash-1214` 上观察到的过度验证收紧了验证与收尾表述；2026-12-18（0.2.4）加入受限权限下的浏览器/CUA 选型规则。这些改动都没有复测。

三个任务 × 三个版本 × 每个 3 次 = 27 次运行，同一台机器、同一模型（`deepseek-flash/high`）、同样的权限设置。每次新开一个会话，只发一次任务文本，跑完用同一个验收脚本判定。**三个任务全部通过**，所以下面比较的是花费，不是完成与否。

三个版本：

- **本预设**：Codex 行为版。
- **精简预设**：工具与本预设完全相同（68 个，工具清单逐字节一致），只是去掉了这段行为提示词。它代表「不加提示词」的基准。
- **标准预设**：DeepSeek Harness 自带的 `standard`，比本预设多 6 个工具（`schedule_create`、`schedule_edit`、`schedule_list`、`schedule_view`、`subagent_fork`、`workflow`），共 74 个。

| 任务 | 版本 | 实付（元） | 输入·命中缓存 | 输入·未命中 | 命中率 | 输出 token | 步数 |
|---|---|---|---|---|---|---|---|
| 从零做一个三页静态站点<br>（数据固定 8 条） | **本预设** | **0.170** | 2,435,968 | 34,056 | 98.7% | **22,003** | 55 |
| | 精简预设 | 0.214 | 1,243,264 | 17,257 | 98.9% | 42,878 | 21 |
| | 标准预设 | 0.397 | 5,727,488 | 41,647 | 99.2% | 60,243 | 67 |
| 修一个分页 bug | **本预设** | **0.019** | 268,544 | 4,621 | 97.9% | **2,255** | 10 |
| | 精简预设 | 0.026 | 298,368 | 6,270 | 97.5% | 3,543 | 11 |
| | 标准预设 | 0.025 | 296,576 | 9,001 | 97.1% | 2,394 | 10 |
| 统一 40 篇文档的标题层级 | **本预设** | **0.173** | 1,129,216 | 22,251 | 98.6% | **32,137** | 24 |
| | 精简预设 | 0.228 | 1,717,376 | 36,561 | 98.1% | 39,274 | 27 |
| | 标准预设 | 0.250 | 1,466,752 | 41,379 | 98.5% | 48,500 | 26 |

表中的数字都是 3 次运行的中位数；步数指模型的一次推理轮次；命中率 = 命中缓存的输入 ÷（命中 + 未命中）。

**需要先知道的**：

- 每个组合只跑了 3 次，只给中位数。同一版本、同一任务，最好和最差能差到 **6.7 倍**（站点任务，9 步到 60 步），所以上面的百分比是方向，不是承诺的倍数。
- 实付金额会随服务商价格和缓存命中率变化。换服务商或换计费时段，绝对金额会变；「本预设更便宜」这个相对结论比绝对金额更稳。
- 只测了三个当场做完的短任务；长任务、多轮返工没有测。

## 安装

```powershell
dsh plugin --profile desktop add dsh-agent-preset-codex
```

也可以在 Web 端「插件」页里安装包名。**新包首次加载需要重启 DSH。**

装完在「插件」页能看到标题「Codex 行为版预设」、说明与图标；Agent 预设下拉里则多出 **Codex-lite** 与 **Codex-PTC-lite** 两项。

## 使用

1. 打开**空白会话**（已发过话的会话不能换预设，会报 `agent-preset/locked`）。
2. 设置 → Agent 预设 → 选「Codex-lite」或「Codex-PTC-lite」。

想让它成为新会话的默认值，把 `agent-preset-registry` 的 `selectedDefault` 改成对应 id：

```yaml
- id: agent-preset-registry
  name: '@deepseek-ai/dsh-agent-preset-registry'
  config:
    default: standard
    selectedDefault: codex-lite
```

## 兼容性

- `engines.dsh`: `>=0.3.0-rc.1 <0.4.0-0`，即 0.3.0 的 rc 线与后续 0.3.x。
- **0.2.2-rc.x 及更早请用 0.1.3**。从 0.2.3-alpha.2 起，宿主把 `@deepseek-ai/dsh-tool-office` 改名为 `@deepseek-ai/dsh-tool-document`（工具同时由 `office_*` 改为 `document_*`），旧清单在新宿主上解析不到；而 `config.plugins` 是整体替换语义，一行失败整组预设就挂不上——表现是模式选择器里静默消失，日志里什么都没有。0.1.4 起本预设按 0.3.0 的清单重写。
- 预设的 `config.plugins` 在 DSH 里是**整体替换**语义，所以清单必须自带全套。清单按 DSH 0.3.0 抄写：DSH 升级后若新增了工具，本预设**不会**自动获得，需要更新 `presets/*.patch.yml` 的清单，或先切回 standard。
- 面向 desktop / web profile。headless profile 没有文档服务时，`tool-document` 可能挂载失败；纯终端用途请改用 standard。

## 零依赖

- `dependencies` 为空，无安装脚本，无编译步骤。运行时只用宿主自带的 `@deepseek-ai/*` 包。
- 提示词内嵌在 `prompt-text.js` 里：不需要 Codex 客户端、`codex.exe` 或任何外部文件。
- 不含本机绝对路径。两份预设补丁里唯一的 `!!js` 表达式（技能目录定位）在宿主进程里求值。

## 自带校验

```powershell
node verify.mjs
```

检查模块导出、人设段注册、提示词正文关键条款、两份补丁的 id/order 与「除 PTC 执行根外逐字一致」、`files` 清单完整性，以及补丁里有没有本机路径或私有包名残留。

再验证一次 DSH 侧的装配（不改动任何现有 profile）：

```powershell
$env:DSH_HOME = '<一个临时目录>'
dsh --profile probe --from-default-profile web --patch '<本包>\presets\codex-lite.patch.yml' --dump-config
```

输出里应出现 `id: codex-lite` 这一行及其子项；换成 `codex-ptc-lite.patch.yml` 则应看到 `id: codex-ptc-lite` 与 `tool-registry-ptc`。

## 已知限制

- 正文约 11 KB（142 行），是 persona 段里偏长的那一档，每个请求都要付这笔固定成本。
- 本包只提供**行为层**。如果不做工具描述覆盖，工具本身的指导就到不了位——这是刻意的取舍，见上文「它改了什么」。
- 只在 Windows 上实测；macOS / Linux 未测。
- 预设本身不含任何业务逻辑，别指望它替你决定什么时候用哪个预设。

## 出处与许可

- 正文（`prompt-text.js`）是对 Codex 这类「自驱型」agent 提示词所规范的行为模式的重写：作业取向保持一致，要求按相同语义落成文本，再按 DSH 的工具集（read/write/edit、glob/grep、pwsh、jobs、todo、subagent、ask_user_question）重新组织。它不是上游原文的复制，也没有整段照搬。
- 效果：使用体感上接近在 Codex 里干活——来回确认更少、半成品更少。**已有对照测试**：见上文「实测数据」，同工具集、同任务、同模型下实付低 21–27%、输出 token 低 18–49%（只跑 3 次，取中位数，不构成统计结论；数据来自 0.2.4 之前的提示词，后续改写未复测）。
- 代码（`index.js`、`verify.mjs`、补丁结构）与正文一并以 MIT 发布，见 `LICENSE`。
- 与 OpenAI、Codex 无隶属关系；包名里的 Codex 只说明它模仿的是哪一种作业风格。

## 卸载

```powershell
dsh plugin --profile desktop remove dsh-agent-preset-codex
```

或在「插件」页停用。卸载后预设行随之消失，其它预设不受影响。

---

## English summary

`dsh-agent-preset-codex` adds two Agent presets to DeepSeek Harness from one package: **Codex-lite** (`codex-lite`, host-native execution) and **Codex-PTC-lite** (`codex-ptc-lite`, execution through `tool-registry-ptc`, the way the shipped `ptc` preset differs from `standard`). Both swap the deployment persona section for a behaviour prompt built on the working conventions a self-driving coding agent such as Codex is designed around, and leave the harness identity line in place; DSH tool descriptions, compaction, and plan mode stay untouched. Their child plugin lists are byte-identical apart from the PTC execution root, and they share one prompt file. The tool list mirrors the DSH 0.3.0 `standard` preset without scheduled tasks, workflows, subagent forks, and the plugin-market tool.

Install with `dsh plugin --profile desktop add dsh-agent-preset-codex`, restart DSH, then pick "Codex-lite" or "Codex-PTC-lite" in Settings → Agent presets from a blank session. No runtime dependencies, no build step, no local paths. Requires DSH `>=0.3.0-rc.1 <0.4.0-0`. For 0.2.2-rc.x use 0.1.3: the host renamed `@deepseek-ai/dsh-tool-office` to `@deepseek-ai/dsh-tool-document` (and the `office_*` tools to `document_*`) in 0.2.3-alpha.2, so the older list cannot activate on 0.3.x and the preset would silently drop out of the selector.

The prompt is a behavioural rewrite rather than a copy: it keeps the conventions a self-driving coding agent such as Codex is built on, restated in the same sense for DSH's tool set, with no third-party prompt text reproduced. Day-to-day it feels close to working in Codex — fewer round trips, fewer half-finished results.

Version 0.2.3 revises the prompt to curb over-verification observed on `deepseek-V4.1-flash-1214` on the evening of 2026-12-15: verification is scaled to the task, a small clear task stops after one targeted check against the stated requirements, and extra checks, QA harnesses, reviewer subagents or polish rounds need a concrete requirement or an observed failure. This revision has not been re-benchmarked; the measurements above predate it.

Version 0.2.4 adds a Browser work rule for sandboxed sessions: when not in full-access mode and a task needs a browser, use the session's computer-use tools directly; if CUA is unavailable or cannot recover, continue with another permitted approach and never bypass a user denial. It does not enumerate browser alternatives or repeat the host's background-first CUA guidance. This revision has not been re-benchmarked.

A controlled test run on DSH 0.2.2-rc.5 (27 runs: 3 presets × 3 tasks × 3 repetitions, all tasks passed) measured it against a control with a byte-identical tool set and only this behaviour prompt removed: **21–27% lower billed cost and 18–49% fewer output tokens**, with equal or fewer steps on the two tasks that have objective acceptance criteria. n=3, medians only — treat the percentages as a direction, not a multiplier, and expect absolute cost to move with provider pricing and cache hit rate.
