---
scope: package:skills
code-paths:
  - skills
---

# 技能包

本包把每项能力作为一个独立的 `SKILL.md` 分发；技能责任边界遵循[领域上下文](../../requirements/CONTEXT.md)。根 `README.md` 负责面向用户的安装和使用说明；技能目录不依赖仓库内的构建、插件或服务运行时。

## 公开边界

- `skills/<name>/SKILL.md`：技能的名称、调用方式、适用场景和完成条件。
- `skills/<name>/references/`：仅在对应技能要求时读取的补充规则；它们不构成独立技能。
- `old-skills/`：退出现行集合的归档，位于 `skills/` 外，不进入 `npx skills` 公开技能目录。
- `README.md`：`npx skills` 的安装和更新入口，以及完整技能目录。

## 职责地图

- 任务分诊与交付：`cs`、`cs-feat`、`cs-issue`、`cs-refactor`、`cs-code-review`、`cs-audit`。
- 项目理解与读者文档：`cs-explain`、`cs-learn`、`cs-docs`。
- 项目当前态：`cs-domain`、`cs-onboard`、`cs-docs-neat`、`domain-modeling`。
- 临时任务续接：`cs-checkpoint`。
- 目标与方案澄清：`cs-goal`、`cs-ui-design`、`grilling`、`grill-with-docs`、`cs-req`。

`cs`、`cs-onboard`、`cs-docs-neat`、`cs-checkpoint` 和 `grill-with-docs` 需要用户显式调用；其余技能可按请求自动选择。完整判定以各自的 `SKILL.md` frontmatter 为准。

## 产品主线

`package:skills` 是 CodeStable 的核心产品。它是一套以项目理解为核心、由开发者请求驱动的 AI 编程技能：开发者可以提出编程任务、项目问题或探索请求，即使并不了解项目当前状态；技能负责理解相关代码事实和开发者需求，并完成相应工作。开发者想进一步了解时，可以按自己的意愿查看、追问和学习项目，而不必把掌握实现细节作为使用前提。

- 项目理解是技能包的首要目标，编程任务是主要场景。
- AI 需要理解完成请求所需的真实项目，以及开发者提出请求的需求、意图和约束。
- 开发者可以只掌握项目的大致用途和自己的目标；当前状态、具体调用和实现细节由 AI 按请求调查，不要求开发者预先掌握。
- 解释、带读和读者文档服务于开发者的主动理解，不是每次任务的强制流程。
- `package:dashboard` 是技能包之外的可选只读辅助包，用于查看项目当前态、历史和 Git 派生状态；它不定义或执行技能工作。
- 技能不主动评价项目是否值得修改，不做无请求的项目治理或全面扫描，也不把每个请求扩张为全面审计或教学。

## 关键依赖与边界

- 日常事实查询、局部修复和常规审查由当前 agent 直接执行；只有高风险最终差异在冻结后进入独立 Pi 会话或人工审查，技能包因此无需子代理插件或自动派发运行时。
- `cs-domain` 的项目记忆规则唯一由 `skills/cs-domain/references/memory-model.md` 定义；`cs-onboard`、`cs-goal` 和 `grill-with-docs` 按需引用它；已发现的局部规范冲突由 `cs-domain` 的局部修复分支处理。
- `cs-goal` 只把从零想法或现有整体偏离感收敛成已确认的产品主线，不产出解决方案、界面设计或代码；`cs-feat` 在用户要求直接交付时以内嵌 Goal Read 承接目标型委托，不自动串联 `cs-goal`，独立视觉方案仍由 `cs-ui-design` 拥有。
- `cs-explain` 拥有当前项目的即时解释，并按问题选择文字、图、树、伪代码、diff 或临时 HTML；`cs-learn` 只在当前对话中用项目代码、测试和必要的一手资料带读并验证理解；`cs-docs` 仅在用户要求长期材料时按 `skills/cs-docs/references/flow-doc.md` 写独立读者流程文档。
- `cs-req` 拥有用户语需求文档及其可选伴生技术实现文档；二者是独立于项目记忆的导出物，需求正文面向非技术读者，技术文档服务对应需求的实现交接。意图未定时先由 `cs-goal` 收敛，通用指南、API 参考与长期读者流程材料仍由 `cs-docs` 拥有。技术分支、事实探索与澄清规则由 `skills/cs-req/SKILL.md` 定义，技术成文、生命周期与交接门禁仅由其 `references/technical-doc.md` 定义；按需求实施时的文档维护范围与变更判断由 `cs-req/references/development-sync.md` 唯一定义，`cs-req` 与 `cs-feat` 共用。设计稿与参考包的分维度取材由 `cs-req/references/source-matrix.md` 唯一定义，`cs-req` 与 `cs-feat` 按需共用。
- `cs-checkpoint` 在 `.tmp/checkpoints/` 为多个大型任务维护命名的当前快照；只有一个时自动选择，完成即删，不进入项目记忆或默认工作集。
- `grilling` 唯一定义设计树、轮次和前沿；调用它的技能只维护自身状态，不复制访谈算法。
- `cs-issue` 默认走轻量修复；故障风险或记录价值需要更强证据时，才披露诊断循环。`cs-code-review` 分开判断项目标准与需求符合度。实现、修复、重构和审查共用[测试价值](../../../skills/cs-code-review/references/test-value.md)作为验证选择与持久测试增删的唯一规则；验证证据不自动成为长期测试资产。
- `cs-refactor` 拥有保持契约的重构与代码精简，删除前核实职责、消费者和必要保护；`cs-feat` 仅清除本次替代的旧逻辑，不自动扩张为专项清理。
- 模块边界发生变化时，`cs-feat`、`cs-refactor` 和 `cs-code-review` 按需使用 `skills/cs-refactor/references/module-depth.md`。

## 代码锚点

- `skills/cs/SKILL.md`
- `skills/cs-goal/SKILL.md`
- `skills/cs-explain/SKILL.md`
- `skills/cs-learn/SKILL.md`
- `skills/cs-docs/SKILL.md`
- `skills/cs-docs/references/flow-doc.md`
- `skills/cs-req/SKILL.md`
- `skills/cs-req/references/technical-doc.md`
- `skills/cs-checkpoint/SKILL.md`
- `skills/cs-domain/SKILL.md`
- `skills/cs-domain/references/memory-model.md`
- `skills/cs-refactor/references/module-depth.md`
- `skills/cs-issue/SKILL.md`
- `skills/cs-code-review/SKILL.md`
- `skills/cs-feat/SKILL.md`
- `skills/grilling/SKILL.md`
- `skills/grill-with-docs/SKILL.md`
