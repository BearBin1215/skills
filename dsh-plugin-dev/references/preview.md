# 预览操作与故障排查

## 运行预览脚本

按[开发准备](preparation.md)选定 CLI，再[启动隔离预览](../SKILL.md#启动隔离预览)。省略 `--cli` 时使用 `PATH` 中的 `dsh`。脚本只用 Node.js 24 或更高版本的内置模块。可在 Desktop 的 `resources/runtime/primary-runtime/dependencies/node/bin/` 下查找 Node.js。没有合适的版本时，用内置 CLI [手动预览](#手动预览)。

脚本为每次预览单独创建 `DSH_HOME`、`DSH_AGENTS_HOME` 和工作区。需要外部服务时使用测试配置和测试凭据。以下预览流程在 Windows 上使用 DSH Desktop `0.4.0-rc.1` 内置 CLI 验证过，其他版本以对应的命令帮助和运行结果为准。

### 核对结果

`--check` 通过仅说明插件已注册且配置可组合。核对 `Registered` 中的包名、版本和来源。`Config layer: found` 表示配置中有该包新增或修改的条目。若显示 `inspect manually`，按[手动预览](#手动预览)检查 `--dump-config` 中的来源、覆盖关系和最终值。

完整预览时，在「插件」页面确认运行状态，再通过实际入口验证。会话界面可分别检查空白会话和已有会话。涉及概述、图标或本地化时，用最终安装包核对目标语言下的显示效果。

### 浏览器自动化

1. 若需在网页内选择目录，追加 `--source "<同版 DSH 源码根目录>"` 加载 `apps/web/tests/pin-browse-picker.overlay.yml`。
2. 保持脚本标准输入可写，由父进程提取 `dsh web:` 后的本机登录链接。仅在临时浏览器会话中打开，避免将授权信息写入日志或截图。
3. 关闭页面后向脚本写入换行符，等待脚本退出并清理临时目录。

## 重载与排查

| 安装来源 | 修改后如何验证 |
| --- | --- |
| `link:` 本地目录 | 按项目要求重新构建。若改动未自动生效，在「插件」页面停用该插件，等待停止后重新启用。确认新行为生效且没有重复加载。保留链接指向的目录。 |
| `file:` 本地 `.tgz` | 修改源码不会更新已安装的副本。重新打包，用新包启动一次独立预览。 |

若仍看到旧内容，先核对当前 profile、安装路径、版本和构建产物。修改依赖、入口或配置后，可用新的临时预览复查安装过程。遇到 `failed` 时先排查加载错误，遇到 `restart-required` 时按提示处理。

## 应用到指定的 profile

仅在用户明确要求时操作。离开临时环境，确认目标为 Web 或 Desktop，核对已安装的包名、版本、来源和启用状态。两者分别管理插件。

| 场景 | 操作 |
| --- | --- |
| 应用正在运行 | 优先使用「插件」页面。已链接的目录按上节重载。首次安装或升级本地包时，在「添加插件」中填入目录或新版 `.tgz` 的绝对路径，按需启用。 |
| CLI 管理 Web | 执行 `dsh plugin --profile web add "<绝对路径>"`。 |
| CLI 管理 Desktop | 确认 Desktop 已初始化该 profile 并完全退出应用。用 **Desktop 内置 CLI** 执行 `dsh plugin --profile desktop add "<绝对路径>"`，完成后重新打开应用。 |

在 Desktop `0.4.0-rc.1` 的「插件」页面，已验证可通过不同路径的新版 `.tgz` 直接更新，无需先卸载或重启。若返回 `already-installed`，先核对是否重复提交了同一来源。完成后核对运行版本、原有设置和实际功能。不要直接改写目标 profile 的配置或覆盖 `node_modules` 中的文件。

## 手动预览

在独立终端中使用 CLI 和插件的绝对路径。手动运行会继承终端环境，先排除日常凭据和服务配置，再进入空的临时目录，避免加载项目的 `.env`。

PowerShell 中先设置 `$cli` 和 `$plugin`，再执行以下命令。

```powershell
$ErrorActionPreference = 'Stop'
$lab = Join-Path ([IO.Path]::GetTempPath()) ('dsh-preview-' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $lab | Out-Null
Set-Location -LiteralPath $lab
New-Item -ItemType Directory -Path workspace,Documents | Out-Null
$env:DSH_HOME = Join-Path $lab 'home'
$env:DSH_AGENTS_HOME = Join-Path $lab 'agents'
$env:DSH_TELEMETRY_DISABLED = '1'
```

Bash 中先设置 `cli` 和 `plugin`，后续将 `& $cli` 和 `$plugin` 分别替换为 `"$cli"` 和 `"$plugin"`。

```sh
lab=$(mktemp -d) && cd "$lab" || exit 1
mkdir workspace Documents
export DSH_HOME="$PWD/home" DSH_AGENTS_HOME="$PWD/agents" DSH_TELEMETRY_DISABLED=1
```

在临时目录中创建 `local.yml`，将占位路径换为本次 `Documents` 目录的绝对路径。

```yaml
- id: session-log-deepseek
  config: { enabled: false }
- id: session-telemetry-otel
  disabled: true
- id: ui-plugin-manager
  config: { registryProbeEnabled: false }
- id: workspace-controller
  config: { documentsDirectory: '<临时目录>/Documents' }
```

逐条执行，失败时停止。仅在本机查看配置输出，确认生效值后再启动服务。额外的 `--patch` 放在 `--patch ./local.yml` 之前，所有补丁参数均放在应用参数之前。

```powershell
& $cli web --dump-default-config
& $cli plugin --profile web add $plugin
& $cli web --patch ./local.yml --dump-config
& $cli web --patch ./local.yml --no-open --host 127.0.0.1 --port 0
```

结束时只停止本次启动的服务。若临时 `node_modules` 中有指向源码的目录链接，核实目标后仅移除链接本身。切换到临时目录之外，删除本次创建的目录，再关闭临时终端。
