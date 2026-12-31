---
name: dsh-plugin-dev
description: 在 DeepSeek Harness（DSH）外部开发、调试或验证插件时使用。定位同版官方 dsh-doc，用临时 Web profile 预览源码目录或 .tgz 安装包，排查重载问题，按需应用到指定 profile。在 DSH 内开发时直接使用官方 dsh-doc，无需调用本技能。
---

# 在外部工具中开发 DSH 插件

本技能适用于在非 DSH 创造模式中开发适用于 DSH 的插件。基于官方 `dsh-doc` 补充外部开发所需说明，不重复其中内容。

外部工具通常无法调用 DSH 会话内的 `plugin_manager`。默认通过目标版本的 CLI 在临时 Web profile 中验证插件。咨询和审查保持只读，仅在用户明确要求时操作日常 profile 或对外发布。

## 开发与验证

涉及 DSH 行为时，先[定位目标版本的官方 dsh-doc](references/preparation.md)，按其索引查阅接口和规范。新建插件时将所需模板复制到工作区，修改已有插件时沿用项目的构建和检查流程。

| 任务 | 验证方式 |
| --- | --- |
| 仅改测试、注释或开发文档 | 运行相关项目检查，可跳过 DSH 预览 |
| 检查安装和配置组合 | 用 `--check` 核对包名、版本、安装来源和配置层 |
| 调试功能、界面或文案 | 以插件目录启动预览，在实际入口验证改动。继续开发时[重载插件](references/preview.md#重载与排查) |
| 验证交付包 | 以最终 `.tgz` 启动预览，核对版本、资源和关键功能 |
| 应用到用户指定的环境 | [核对目标 profile 和安装来源](references/preview.md#应用到指定的-profile)，再安装或重载 |

## 启动隔离预览

在本技能目录运行[预览脚本](scripts/preview.mjs)，传入可信的本地插件目录或安装包的绝对路径。

```sh
node scripts/preview.mjs "<插件目录或 .tgz 路径>" --cli "<DSH CLI 路径>"
```

默认先检查再启动 Web 服务。仅需检查时追加 `--check`，脚本会在检查后退出。

完整预览时，在本机打开终端输出的登录链接，按需选择临时目录中的 `workspace`。验证结束后关闭预览页，在启动终端按 Enter 并等待清理完成。

自动化、手动预览和清理见[预览操作与故障排查](references/preview.md)。交付时说明 DSH 版本、验证环境和结果，区分配置检查与运行验证，注明影响结论的未验证项。
