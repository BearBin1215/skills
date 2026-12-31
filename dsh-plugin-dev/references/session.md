# 在 DSH 会话中验证插件

以下方法在 npm 版 `0.4.1-alpha.1` 实测。用固定调用验证工具执行和技能正文加载。验证模型自主选择时用[真实对话](#自定义-sdk-或真实模型)。

## 本地 SDK 模型夹具

[sdk-check.mjs](../scripts/sdk-check.mjs) 在临时 `sdk` profile 安装可信包，运行单轮顺序调用并清理。无需密钥，工具仍会真实执行。`--sdk-root` 指向能解析同版 `@deepseek-ai/dsh-sdk-client` 的项目，默认当前目录。

```sh
node "<技能目录>/scripts/sdk-check.mjs" "<插件目录或 .tgz>" ./steps.json --sdk-root "<SDK 项目目录>"
```

`steps.json` 按受测契约填写。`includes` 匹配任一文本块内的片段，`equals` 精确匹配唯一文本块。按需加载的工具先安排发现步骤。

```json
[
  {"name":"skill","args":{"name":"word-budget"},"includes":"不修剪或归一化文本"},
  {"name":"word_budget","args":{"text":"中文😀","budget":5},"includes":"\"utf8Bytes\":10"},
  {"name":"word_budget","args":{"text":"x","budget":-1},"error":true,"includes":"budget"}
]
```

[适配器](../scripts/sdk-fixture.mjs)逐步检查 `request.tools` 中的工具名，并拦截实参命中根层简写的常见错误。完整 Schema 需另验。工具缺失时查 Host 启动错误和注册方式。

- `defineTool` 接受按参数名组织的简写。必填参数用 `required: true`，可选参数省略 `required`。写 `required: false` 会导致注册失败。
- 直接用 `ctx.tools.register` 注册原始定义时，`parameters` 传完整 JSON Schema，字段放在 `properties`，必填名列在对象的 `required` 数组里。误传简写时固定调用仍可能成功。

## 原生审批

`tools/pre-execute` 中 `exec.arguments` 已是对象。仅处理自己的工具，保留其他策略的拒绝和取消。需审批时返回 `kind: "ask"`，写入留到批准后的执行阶段。

给预计请求审批的步骤声明 `approval`，每步最多一次。未计划请求一律拒绝并报错。仅在可信隔离环境加 `--allow-once` 才能批准下例第二步。拒绝和批准后分别独立回读。

```json
[
  {"name":"save_note","args":{"text":"test"},"approval":"rejected","error":true,"includes":"rejected"},
  {"name":"save_note","args":{"text":"test"},"approval":"allowed-once","includes":"created"}
]
```

[审批探针](../scripts/sdk-approvals.mjs)按会话、`callId`、工具名和参数匹配 `approval/request`，按 `id` 关联 `approval/asked` 和 `approval/decided`。拒绝须有 `APPROVAL_REJECTED`。`APPROVAL_UNAVAILABLE` 表示服务不可用，检查同一 profile 启动时的 stderr。

仅当出现 `approval ... missing systemPrompt` 时，核实原行依赖，用独立补丁对照启动，保留原配置和权限策略。交付前确认目标环境能否独立运行。

```yaml
- id: approval
  inject: [sessionProjections, systemPrompt]
```

## 自定义 SDK 或真实模型

参见同版 `packages/sdk/client/README.zh.md` 与 `packages/sdk/protocol/README.zh.md`。

- 安装和启动共用 `dshHome` 与 profile。`processCwd` 是进程目录，`cwd` 是会话工作区。显式 `env` 整体替换父环境，保留 PATH 和隔离变量。`llm-pi-ai` 可用 `apiKeyEnv` 引用子进程密钥，避免记录凭据和完整请求。
- 原生审批启用 `approvalRequests: true`，依次执行 `harness.client.start()`、`harness.client.onRequest(handler)`、`await harness.start()`。在 `finally` 中关闭客户端。
- 用中性任务测试自主选择。`harness.run()` 默认新建会话，多轮复用 `const session = harness.session()`，逐次 `session.run()`。追问用 `onUserQuestion` 应答，否则工具可能返回 `NO_PROVIDER`。
- 逐轮检查 `result.events`。用 `tool/call` 的 `data.callId` 关联 `tool/result` 的 `data.message.toolCallId`，核对顺序、JSON 字符串 `data.arguments`、`isError` 与 `content`。`completed` 也可能含工具错误。超时或中断后先查副作用再重试。
