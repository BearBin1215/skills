# 隔离预览与故障排查

## 选择运行环境

按照[开发准备](preparation.md)确定目标版本后，使用对应的 CLi 执行 `dsh plugin --help` 核对可用命令。优先使用 Desktop 内置的 CLi。若单独安装 npm 版，应根据 `@deepseek-ai/dsh` 的 `engines.node` 字段选择 Node.js 版本，并确认可通过 `PATH` 调用 `pnpm`。

预览脚本使用 Node.js 24 或更高版本的内置模块，无需安装第三方依赖。可使用 DSH Desktop 随附的内置 Node。若没有符合版本要求的 Node.js，可使用 Desktop 内置的 CLi 进行[手动预览](#手动预览)。

以下流程已在 Windows 上使用 Desktop 内置的 DSH `0.4.0-rc.1` CLi 验证。使用其他版本时，应重新核对命令行参数和配置项。

## 使用脚本预览

按照[开发与预览](../SKILL.md#开发与预览)中的命令运行[预览脚本](../scripts/preview.mjs)。若省略 `--cli`，脚本将从 `PATH` 中查找 `dsh`。每次运行均使用独立的 `DSH_HOME` 和 `DSH_AGENTS_HOME`，创建空的启动目录和工作区，仅继承指定的环境变量。若插件依赖外部服务，应在临时 profile 中按需配置相应服务。运行前应审查插件源码及其依赖，仅加载可信代码。

### 检查安装与配置

指定 `--check` 时，脚本安装本地组合包并执行 `--dump-config`，随后退出。退出码为 0 表示组合包已注册且配置组合成功。插件的实际运行效果仍需在预览环境中验证。

若补丁仅覆盖现有配置行，脚本可能输出 `inspect manually`。此时可按[手动预览](#手动预览)中的步骤查看目标配置行的 `patched by` 标记。若补丁未匹配目标行或出现配置警告，应先核对实际生效的配置值。

### 启动与结束预览

省略 `--check` 时，脚本在 `127.0.0.1` 的随机端口上启动 Web 服务。浏览器自动化测试如需操作目录选择器，可追加 `--source "<同版官方源码根目录>"`。此参数仅用于加载 `apps/web/tests/pin-browse-picker.overlay.yml` 补丁，使目录选择器显示在网页内。

登录链接包含授权信息，仅限在本机临时浏览器会话中使用。自动化测试应由父进程提取 `dsh web: ` 后的地址，避免在共享日志或截图中泄露链接。

预览期间应保持脚本的标准输入可用。关闭测试页面后，在启动脚本的终端按 Enter 键，或向脚本的标准输入写入换行符。等待脚本终止 Web 服务并清理临时目录后再关闭终端。在 Windows 上，脚本会终止本次启动的 CLI 及其子进程。强制关闭终端可能导致进程或临时文件残留。

## 验证插件功能

完成首次启动引导后，选择本次预览临时目录下的 `workspace` 作为工作区。在「插件」页面确认插件已启用，并根据插件的功能验证实际行为。

- **界面组件**应在目标页面和相应的会话状态下显示。若输入框旁的组件仅在部分会话中显示，应分别检查空白会话和已有内容的会话所使用的插槽。在 `0.4.0-rc.1` 中，选择工作区后的空白会话使用 `conversation.hero.options`，已有内容的会话使用 `conversation.composer.dock`。其他版本的插槽及显示条件以对应版本的源码为准。
- **命令、工具或服务**应通过实际入口触发，核对返回结果、状态变化和异常提示。若功能依赖外部服务，应区分插件自身的错误与服务配置或连接问题。

### 验证插件重载

通过目录链接安装的插件无需重复安装。修改源码后，按项目要求重新构建。在预览环境的「插件」页面停用插件，检查相关组件是否消失或服务是否停止。重新启用后，确认修改已生效且仅加载一个实例。

若修改未生效，应核对实际加载的文件和浏览器控制台中的错误信息。修改包清单、依赖或入口文件后，应重新启动预览。

## 手动预览

### 准备临时环境

在独立的终端会话或子进程中，将 CLI 文件、插件目录及可选补丁的路径转换为绝对路径。创建并进入独立的空目录，避免加载项目中的 `.env` 文件。环境变量的变更应仅对当前临时进程及其子进程生效。请勿复用日常使用的 DSH 数据目录或修改系统级环境变量。手动预览会继承当前终端的环境变量，启动前应检查服务配置及凭据是否适用于本次测试。

使用 PowerShell 时，将 `$cli` 和 `$plugin` 分别设为 CLI 文件和插件目录的绝对路径。

```powershell
$lab = Join-Path ([IO.Path]::GetTempPath()) ('dsh-preview-' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $lab | Out-Null
Set-Location -LiteralPath $lab
New-Item -ItemType Directory -Path workspace,Documents | Out-Null
$env:DSH_HOME = Join-Path $lab 'home'
$env:DSH_AGENTS_HOME = Join-Path $lab 'agents'
$env:DSH_TELEMETRY_DISABLED = '1'
```

使用 Bash 或其他兼容 POSIX 的 shell 时，按相同要求设置 `cli` 和 `plugin`。执行后续命令时，将 `& $cli` 替换为 `"$cli"`，将 `$plugin` 替换为 `"$plugin"`。

```sh
lab=$(mktemp -d) && cd "$lab" || exit 1
mkdir workspace Documents
export DSH_HOME="$PWD/home" DSH_AGENTS_HOME="$PWD/agents" DSH_TELEMETRY_DISABLED=1
```

### 配置预览环境

将以下内容保存为临时目录下的 `local.yml`，并将 `<临时目录>/Documents` 替换为前述 `Documents` 目录的绝对路径。Windows 路径可使用正斜杠。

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

### 启动与清理

以下命令依次初始化 Web 配置、安装本地组合包、检查生效配置并启动 Web 服务。若任一命令失败，应先排查原因。浏览器自动化测试如需使用网页内的目录选择器，应在 `--patch ./local.yml` 之前指定对应版本的目录选择器补丁。所有 `--patch` 参数均应位于应用参数之前。

```powershell
& $cli web --dump-default-config
& $cli plugin --profile web add $plugin
& $cli web --patch ./local.yml --dump-config
& $cli web --patch ./local.yml --no-open --host 127.0.0.1 --port 0
```

仅在临时环境中查看配置输出。启动 Web 服务前，确认目标配置层和配置行均已加载、参数有效，且未被优先级更高的配置覆盖。

停止 Web 服务后，在同一临时环境中执行 `& $cli plugin --profile web remove <包名>`，并复查配置树。若 `node_modules` 中仍存在指向插件源码的目录链接，核实链接目标后仅删除链接本身。切换至临时目录之外，再删除本次创建的临时目录并关闭终端。清理时不得沿链接递归删除源码或移除日常使用的 DSH 数据。

## 在指定的 profile 中安装插件

若用户明确要求在日常环境中安装插件，应先退出临时环境，再选择目标 profile。Web 和 Desktop 分别管理各自的插件。通过目录链接安装的插件依赖原始源码路径。移动或删除源码目录前，应先卸载插件。

- **Web** 可通过 `dsh plugin --profile web add "<插件绝对路径>"` 安装插件，通过 `dsh plugin --profile web remove <包名>` 卸载插件。
- **Desktop** 支持在应用内添加本地插件目录。若需通过 CLI 管理 `desktop`，应先启动 Desktop 完成 profile 初始化，随后完全退出应用。使用 **Desktop 内置的 CLI** 执行上述命令时，将 `--profile web` 替换为 `--profile desktop`。操作完成后重新启动应用。npm 版 CLI 无法管理该保留 profile。
