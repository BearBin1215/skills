# 隔离预览与插件更新

复用项目预览时，安装和验证使用同一 `DSH_HOME` 与 profile。`--from-default-profile web` 会替换自定义 profile，即使与 `--dump-config` 同用也会执行。只在创建或有意重置时使用。

若日常环境也链接了同一目录，原地构建会改变两边共用的文件。需要保持日常环境不变时，在独立副本中构建和预览。

## 临时 Web 预览

项目缺少预览入口或需要全新安装时，在本技能目录用 Node.js 24 及以上版本运行[预览脚本](../scripts/preview.mjs)。只传入可信的本地目录或安装包。脚本为每次运行创建独立的 `DSH_HOME`、`DSH_AGENTS_HOME` 和工作区。涉及外部服务或系统凭据库时需另行隔离。

```sh
node scripts/preview.mjs "<插件目录或 .tgz 的绝对路径>" --cli "<DSH 启动器的绝对路径>"
```

- `--cli` 指向可执行启动器，如 Windows 上的 `node_modules/.bin/dsh.cmd`。省略时使用 `PATH` 中的 `dsh`。使用 npm 版时确保 `pnpm` 可用。
- `--check` 在检查后退出。完整预览已包含此检查。核对 `Registered` 中的包名、版本和来源。`Config layer: found` 表示找到来源标记。若显示 `inspect manually`，即使退出码为零，也应按下方 CLI 步骤核对配置层。`--dump-config` 不启动应用或求值 `!!js`。
- `--source "<同版 DSH 源码根目录>"` 加载官方目录选择器测试补丁。仅当浏览器操作工具无法控制系统目录对话框、需要在网页内选择目录时使用。

在本机临时浏览器会话中打开 `dsh web:` 后的登录链接，按需选择临时目录中的 `workspace`。避免将带授权信息的链接写入日志或截图。验证后关闭页面，在启动终端按 Enter 并等待清理完成。自动化时保持标准输入可写，结束时向脚本写入换行符。

### 直接使用 CLI

预览脚本仅继承部分环境变量。需要专用变量或查看配置全文时，可直接使用同版 CLI。

1. 在独立终端进入空的临时目录，避免载入个人 `.env`。将 `DSH_HOME` 和 `DSH_AGENTS_HOME` 分别指向其中的新目录，设置 `DSH_TELEMETRY_DISABLED=1`。
2. 按脚本中的 `overlay` 创建 `local.yml`，将 `documentsDirectory` 设为临时目录内 `Documents` 的绝对路径。
3. 逐条执行以下命令，失败时停止。仅在本机查看配置。需要启动服务时再执行最后一行。

```sh
dsh web --dump-default-config
dsh plugin --profile web add "<插件目录或 .tgz 的绝对路径>"
dsh web --patch ./local.yml --dump-config
dsh web --patch ./local.yml --no-open --host 127.0.0.1 --port 0
```

结束后只停止本次启动的服务。移除临时链接时保留源码，再离开并清理本次临时目录。

## 重载与升级

| 已安装来源 | 修改后如何生效 |
| --- | --- |
| `link:` 本地目录 | 保留链接目标，按项目要求重新构建。若未自动生效，在「插件」页停用该插件，待停止后重新启用。 |
| `file:` 本地 `.tgz` | 重新打包。验收时用新包启动独立预览。更新已有安装时，可在「添加插件」中提交不同路径的新包，先观察应用结果再决定是否需要重启。 |

`already-installed` 不会触发重载。若仍显示旧内容，核对当前 profile、包名、来源和实际构建产物。同版本重新打包时，直接验证本次变更，单凭版本号无法区分构建。

## 更新指定环境

确认目标是 Web 还是 Desktop，核对当前安装来源和启用状态。先退出临时预览使用的环境，避免命令仍指向临时 profile。

- **应用运行中**，优先通过浏览器或电脑操作工具进入「插件」页，按[安装来源](#重载与升级)更新。首次安装时在「添加插件」中填入绝对路径。
- **通过 CLI 管理 Web**，执行 `dsh plugin --profile <目标名称> add "<绝对路径>"`，默认 Web profile 名为 `web`。
- **通过 CLI 管理 Desktop**，确认 Desktop 已初始化该 profile 且应用已完全退出。用 Desktop 内置启动器执行 `dsh plugin --profile desktop add "<绝对路径>"`，再打开应用。

完成后检查运行状态、原有设置和实际功能。避免手改 profile 或覆盖 `node_modules` 中的文件。
