# dsh-agent-preset-codex

> 版本 0.1.2 ｜ 面向 DeepSeek Harness 0.2.2-rc.x（不支持 0.2.3-alpha.*）｜ MIT ｜ 源码：<https://github.com/jclikegoodtea/dsh-agent-preset-codex>

给 DeepSeek Harness 增加一个 **「Codex 行为版」Agent 预设**：选中它，模型按这套作业方式来——先动手、后汇报，不自造阻塞，已授权的动作不再追问——而 DSH 的工具、工具描述、压缩策略、Plan Mode 全部保持官方原样。

正文按 Codex 提示词所规范的作业模式写成：保留它的行为取向（先动手、做完再报、不自造阻塞、已授权不再追问），语义对齐，措辞与结构按 DSH 的工具集重写；详见文末「出处与许可」。

装完之后它就是一个普通预设，和内置的 standard / ptc / minimal 并列，随时切回。

## 它改了什么

只改一处：系统提示里的**人设段**。

| 系统提示的段 | 本预设 |
|---|---|
| `deployment:persona-prefix`（部署人设） | 换成按 Codex 作业约定重写的行为提示词，约 8.7 KB（118 行） |
| `harness:identity`（"You are an AI agent powered by …"） | 置空，避免与新提示词重复 |
| 工具描述 | 不动 |
| 压缩策略 | 不动 |
| Plan Mode | 不动 |

工具描述刻意不覆盖：早先的 Claude 移植版用复制的工具描述覆盖 `glob` / `grep`，DSH 升级后描述与实现脱节，导致结果溢出落盘失效。本包不复制描述，因此不存在这种漂移。

## 工具集

工具清单是 DSH 0.2.2 `standard` 预设的拷贝，去掉三组：

- `schedule_*`（定时任务）
- `workflow`（工作流引擎）
- `subagent_fork`（分叉子代理）

另外不带 `tool-plugin-market`（官方预设里本来就是 `disabled: true`，不贡献任何工具）。其余与 standard 一致，包括 `plan-mode`、压缩、`subagent`、Office 与 Web 工具。

## 安装

```powershell
dsh plugin --profile desktop add dsh-agent-preset-codex
```

也可以在 Web 端「插件」页里安装包名。**新包首次加载需要重启 DSH。**

装完在「插件」页能看到标题「Codex 行为版预设」、说明与图标。

## 使用

1. 打开**空白会话**（已发过话的会话不能换预设，会报 `agent-preset/locked`）。
2. 设置 → Agent 预设 → 选「Codex 行为版」。

想让它成为新会话的默认值，把 `agent-preset-registry` 的 `selectedDefault` 改成 `codex-behavior`：

```yaml
- id: agent-preset-registry
  name: '@deepseek-ai/dsh-agent-preset-registry'
  config:
    default: standard
    selectedDefault: codex-behavior
```

## 兼容性

- `engines.dsh`: `>=0.2.2-rc.1 <0.2.3-0`，即官网发布的 **0.2.2-rc.x** 这条稳定线。
- **不支持 `0.2.3-alpha.*`**。从 `0.2.3-alpha.3` 起，宿主不再发布 `@deepseek-ai/dsh-tool-office`，模型侧 Office 工具改由 `@deepseek-ai/dsh-tool-document` 提供；本预设的清单按 0.2.2 写，那一行在 alpha 上解析不到，而 `config.plugins` 是整体替换语义，一行失败整组预设就挂不上——表现是模式选择器里静默消失，日志里什么都没有。alpha 线的包名仍在频繁变动，暂不适配；等 0.2.3 正式线发布后再更新清单。
- 预设的 `config.plugins` 在 DSH 里是**整体替换**语义，所以清单必须自带全套。清单按 DSH 0.2.2 抄写：DSH 升级后若新增了工具，本预设**不会**自动获得，需要更新 `cordis.patch.yml` 的清单，或先切回 standard。
- 面向 desktop / web profile。headless profile 没有 Office 服务时，`tool-office` 可能挂载失败；纯终端用途请改用 standard。

## 零依赖

- `dependencies` 为空，无安装脚本，无编译步骤。运行时只用宿主自带的 `@deepseek-ai/*` 包。
- 提示词内嵌在 `prompt-text.js` 里：不需要 Codex 客户端、`codex.exe` 或任何外部文件。
- 不含本机绝对路径。`cordis.patch.yml` 里唯一的 `!!js` 表达式（技能目录定位）在宿主进程里求值。

## 自带校验

```powershell
node verify.mjs
```

检查模块导出、两段注册、提示词正文关键条款、`files` 清单完整性，以及补丁里有没有本机路径或私有包名残留。

再验证一次 DSH 侧的装配（不改动任何现有 profile）：

```powershell
$env:DSH_HOME = '<一个临时目录>'
dsh --profile probe --from-default-profile web --patch '<本包>\cordis.patch.yml' --dump-config
```

输出里应出现 `id: codex-behavior` 这一行及其子项。

## 已知限制

- 正文约 8.7 KB（118 行），是 persona 段里偏长的那一档，每个请求都要付这笔固定成本——比移植上游原稿的版本少了约 45%。
- 本包只提供**行为层**。如果不做工具描述覆盖，工具本身的指导就到不了位——这是刻意的取舍，见上文「它改了什么」。
- 只在 Windows 上实测；macOS / Linux 未测。
- 预设本身不含任何业务逻辑，别指望它替你决定什么时候用哪个预设。

## 出处与许可

- 正文（`prompt-text.js`）是对 Codex 这类「自驱型」agent 提示词所规范的行为模式的重写：作业取向保持一致，要求按相同语义落成文本，再按 DSH 的工具集（read/write/edit、glob/grep、pwsh、jobs、todo、subagent、ask_user_question）重新组织。它不是上游原文的复制，也没有整段照搬。
- 效果：使用体感上接近在 Codex 里干活——来回确认更少、半成品更少；但这是主观感受，尚无对照测试，补测后再更新本节。
- 代码（`index.js`、`verify.mjs`、补丁结构）与正文一并以 MIT 发布，见 `LICENSE`。
- 与 OpenAI、Codex 无隶属关系；包名里的 Codex 只说明它模仿的是哪一种作业风格。

## 卸载

```powershell
dsh plugin --profile desktop remove dsh-agent-preset-codex
```

或在「插件」页停用。卸载后预设行随之消失，其它预设不受影响。

---

## English summary

`dsh-agent-preset-codex` adds one Agent preset to DeepSeek Harness. The preset swaps the deployment persona section for a behaviour prompt built on the working conventions a self-driving coding agent such as Codex is designed around, and blanks the harness identity line; DSH tool descriptions, compaction, and plan mode stay untouched. The tool list mirrors the DSH 0.2.2 `standard` preset without scheduled tasks, workflows, and subagent forks.

Install with `dsh plugin --profile desktop add dsh-agent-preset-codex`, restart DSH, then pick "Codex 行为版" in Settings → Agent presets from a blank session. No runtime dependencies, no build step, no local paths. Requires DSH `>=0.2.2-rc.1 <0.2.3-0`, the 0.2.2-rc.x line shipped on the official download page. `0.2.3-alpha.*` is not supported: from `0.2.3-alpha.3` the host stopped publishing `@deepseek-ai/dsh-tool-office` and renamed the model-facing Office tools to `@deepseek-ai/dsh-tool-document`, so this preset's list cannot activate there and the preset silently drops out of the selector.

The prompt is a behavioural rewrite rather than a copy: it keeps the conventions a self-driving coding agent such as Codex is built on, restated in the same sense for DSH's tool set, with no third-party prompt text reproduced. Day-to-day it feels close to working in Codex — fewer round trips, fewer half-finished results — but that is an impression, not a measured result; controlled tests have not been run yet.
