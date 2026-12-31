---
name: dsh-plugin-dev
description: 在 DeepSeek Harness（DSH）之外开发、调试或验证 DSH 插件时使用，涵盖同版文档定位、隔离预览、重载、安装包和会话验证。在 DSH 内开发时直接使用官方 dsh-doc。
---

# 在外部环境开发 DSH 插件

沿用项目的构建和测试流程。咨询和审查保持只读。仅在用户明确要求时操作日常 profile 或对外发布。

## 定位同版 dsh-doc

从目标应用或项目预览脚本定位启动器，用该启动器执行 `dsh --version`，保留预发布后缀。Desktop 内置启动器位于安装目录的 `resources/runtime/cli/bin/dsh`，Windows 下为 `dsh.cmd`。开发依赖和本地源码的当前分支可能与运行版本不同。

优先读取目标安装中 `@deepseek-ai/dsh-agent-preset` 的 `skills/dsh-doc/SKILL.md`。若外部工具无法读取 Desktop 的 `app.asar` 等安装资源，可从本地源码按完整标签读取，无需切换分支。

```sh
git -C "<DSH 源码目录>" show "dsh-v<版本>:packages/preset/agent-preset/skills/dsh-doc/SKILL.md"
```

本地缺少标签时，按相同路径读取 `https://raw.githubusercontent.com/deepseek-ai/deepseek-harness/dsh-v<版本>/` 下的文件。按 `dsh-doc` 索引查阅插件接口、模板和验证规范。外部环境缺少 DSH 会话内的工具时，使用同版源码、CLI 和应用界面核实行为。

## 按目标选择验证方式

| 目标 | 操作 |
| --- | --- |
| 仅改测试、注释或开发文档 | 运行相关项目检查，可跳过 DSH 预览 |
| 检查安装与配置组合 | 用[临时预览](references/preview.md#临时-web-预览)的 `--check` 核对注册和静态配置 |
| 调试协议或 Host 逻辑 | 优先复用项目的隔离环境，构建后[重载](references/preview.md#重载与升级)，通过实际 DSH 调用和功能断言验证，按需使用 [SDK 或模型夹具](references/session.md) |
| 调试界面、交互或文案 | 优先复用项目的隔离 Web 环境，链接插件目录，构建后[重载](references/preview.md#重载与升级)，在实际页面验证 |
| 验证工具、随包技能或原生审批 | 在 [DSH 会话](references/session.md)中选择模型夹具或真实模型 |
| 验收交付包 | 用最终 `.tgz` [全新安装](references/preview.md#临时-web-预览)，按改动范围验证实际调用、资源或界面 |
| 更新指定环境 | 先检查运行状态、目标 profile 和安装来源，再选择[安装与重载入口](references/preview.md#更新指定环境) |

交付时说明实际使用的 DSH 版本、验证环境、结果和影响结论的未验证项。
