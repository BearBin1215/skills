---
name: dsh-plugin-dev
description: 在 DeepSeek Harness（DSH）会话外开发、调试、验证或交付 DSH 插件与组合包，涵盖 Host、Client、工具、随包技能和配置补丁。
---

# 开发与验证 DSH 插件

确认目标应用、profile 和预期行为，沿用项目构建与测试入口。已有实例的安装、重启和发布限于用户授权范围。

## 定位同版 dsh-doc

在[临时环境](references/preview.md#先隔离再运行)用目标启动器执行 `dsh --version`，保留预发布后缀。按该版 `dsh-doc` 索引选读对应接口和模板。

- npm 安装时，从 CLI 包解析 `@deepseek-ai/dsh-agent-preset/package.json`，读取该包的 `skills/dsh-doc/SKILL.md`。核对 CLI 的 `engines.node`，备好 `pnpm`。
- Desktop 启动器通常在应用资源目录 `runtime/cli/bin/`，Windows 用 `dsh.cmd`。
- 安装内文档不可读时，查[官方仓库](https://github.com/deepseek-ai/deepseek-harness)的同版标签。版本不确定时注明参考范围，实测所用接口。

```sh
git -C "<DSH 源码目录>" show "dsh-v<版本>:packages/preset/agent-preset/skills/dsh-doc/SKILL.md"
```

## 按需验证

- [安装和配置](references/preview.md#静态检查) · [Web 交互](references/preview.md#临时-web-预览) · [更新已有实例](references/preview.md#更新指定环境)
- [SDK 工具与随包技能](references/session.md) · [原生审批](references/session.md#原生审批) · [真实模型](references/session.md#自定义-sdk-或真实模型)
- [持久化、并发与多端状态](references/delivery.md#跨会话和多端状态) · [打包交付](references/delivery.md#验收最终产物)

交付时列明 DSH 完整版本、实际安装的构建、验证环境、结果和未覆盖范围。Desktop 专属行为需在 Desktop 验证。
