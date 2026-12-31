# 开发准备

开发前阅读与目标 DSH 版本一致的官方 `dsh-doc` 技能。可通过本地文件读取工具、Git 或浏览器查阅，无需另行安装技能或运行专用脚本。

## 确认目标版本

使用负责加载插件的 DSH 命令行工具（CLI）执行 `dsh --version`。若系统中同时安装了 Desktop 版和 npm 版，应核对实际执行的 CLI 路径。若 `PATH` 中未包含该命令，可在 Desktop 安装目录中查找 `resources/runtime/cli/bin/dsh`（Windows 下的文件名为 `dsh.cmd`），也可通过应用的版本信息确认目标版本。

版本号保留完整后缀。例如 `0.4.0-rc.1` 对应官方仓库的 `dsh-v0.4.0-rc.1` 标签。执行下列命令或访问原文时，将 `<版本>` 替换为完整版本号。

## 获取官方技能

优先读取本机安装包中的文件。若无法直接读取，可依次查阅本地源码仓库和 GitHub 上的对应版本标签。

### 本机安装包

定位目标 CLI 使用的 `@deepseek-ai/dsh-agent-preset` 包。确认该包 `version` 与目标 DSH 的完整版本号一致后，读取包内的 `skills/dsh-doc/SKILL.md`。

Desktop 版可能将该包保存在 `app.asar` 归档中。若现有工具无法读取归档，可直接查阅对应版本的源码，无需解包应用。

### 本地源码仓库

如果用户提供了克隆到本地的 DSH 源码仓库，直接读取指定标签中的文件：

```sh
git -C "<DSH 源码目录>" show "dsh-v<版本>:packages/preset/agent-preset/skills/dsh-doc/SKILL.md"
```

### GitHub

若本地缺少源码仓库或对应标签，可在 GitHub 的 `deepseek-ai/deepseek-harness` 仓库中选择目标版本的标签，或通过以下地址访问原文。

```text
https://raw.githubusercontent.com/deepseek-ai/deepseek-harness/dsh-v<版本>/packages/preset/agent-preset/skills/dsh-doc/SKILL.md
```

## 查阅参考资料与模板

根据 `SKILL.md` 中的索引查阅插件开发指南及当前任务所需的资料和模板。索引中的相对路径均以该版本的 `dsh-doc/` 目录为基准。通过 Git 或 GitHub 读取时，将命令或地址末尾的 `SKILL.md` 替换为索引中的相对路径。

若目录结构发生变化，应在同一标签下查找 `dsh-doc/SKILL.md`。若仍无法获取，应注明目标版本及尚未核实的接口，避免将默认分支或其他版本的说明作为开发依据。
