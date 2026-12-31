# 开发前准备

获取并加载 `dsh-doc` 技能。

## 确认运行版本

用将要加载插件的 CLI 执行 `dsh --version`，保留完整预发布后缀。Desktop 与 npm 版并存时，核对可执行文件路径。

- 验证 Desktop 插件时，用 `--cli` 指向安装目录中的 `resources/runtime/cli/bin/dsh`，Windows 下为 `dsh.cmd`。
- 使用 npm 版时，按 `@deepseek-ai/dsh` 的 `engines.node` 选择 Node.js 版本，并确认 `PATH` 中有 `pnpm`。

## 定位同版 dsh-doc

已有与目标版本匹配的技能目录时，直接读取其中的 `SKILL.md`。否则按以下顺序查找，找到后即可停止。

1. 在目标 CLI 使用的 `@deepseek-ai/dsh-agent-preset` **安装包**中读取 `skills/dsh-doc/SKILL.md`。若外部工具无法直接读取 Desktop 的 `app.asar`，可改查同版源码，无需解包或改动安装目录。
2. 已有**本地源码**时，按完整标签读取文件，无需切换分支。例如 `0.4.0-rc.1` 对应 `dsh-v0.4.0-rc.1`。

   ```sh
   git -C "<DSH 源码目录>" show "dsh-v<版本>:packages/preset/agent-preset/skills/dsh-doc/SKILL.md"
   ```

3. 本地缺少对应标签时，从**官方仓库**读取同一标签的原文。

   ```text
   https://raw.githubusercontent.com/deepseek-ai/deepseek-harness/dsh-v<版本>/packages/preset/agent-preset/skills/dsh-doc/SKILL.md
   ```

按官方索引选择相关资料，路径以该版本的 `dsh-doc/` 目录为基准。外部工具缺少 `cordis_inspect` 时，可对照同版源码并在预览中验证。无法确定版本或接口时，注明未核实的部分。
