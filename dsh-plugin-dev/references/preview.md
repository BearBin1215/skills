# 隔离预览与插件更新

## 先隔离再运行

帮助和配置查询也可能初始化 profile。手动运行时从空目录启动，设置临时 `DSH_HOME`、`DSH_AGENTS_HOME` 和 `DSH_TELEMETRY_DISABLED=1`，安装与验证使用同一 CLI 和 profile。

[preview.mjs](../scripts/preview.mjs) 自动隔离 DSH 数据，仍保留系统用户目录。只测可信包，按需另行隔离用户、凭据和网络。以下命令从技能目录运行，默认用 PATH 上的 `dsh`，可加 `--cli "<启动器路径>"`。

## 静态检查

```sh
node scripts/preview.mjs "<插件目录或 .tgz>" --check
```

默认检查 `web`，可用 `--profile sdk` 等 CLI 内置 profile。核对 `Registered` 的包名、版本和来源。`Config layer: found` 只说明发现来源标记。目标行缺失时 CLI 仍可能成功，留意 `Patch warning`。

纯配置包可直接覆盖既有行，无需空 Host 或 Client。`config` 整体替换，保留仍需的字段。用 `dsh web --dump-config` 按 `id` 比较安装前、启用后、停用后的值，再验证实际行为。转储不执行 `!!js`。避免用 `--from-default-profile` 做探测，它会替换目标 profile。

## 临时 Web 预览

```sh
node scripts/preview.mjs "<插件目录或 .tgz>"
```

检查 `Preview overrides`。若覆盖了待测行，例如预览本身关闭了 `registryProbeEnabled`，在隔离目录直接运行 `dsh web --no-open --host 127.0.0.1 --port 0`，按需用 `--patch` 保留其他覆盖。

- 在独立浏览器打开登录链接。入口缺失先查 Host 启动错误和依赖，再查 Client 注册。新页面、刷新和重启后都可能出现引导弹窗，窄屏还可能有导航抽屉。实际点击或输入验证可用性。
- 无需账号时可加 `--no-account-ui`。系统目录选择器无法自动操作时，加 `--source "<同版源码根目录>"` 切换为浏览器选择器。`--patch "<测试补丁.yml>"` 在预览覆盖后加载，可挂载[只读探针](delivery.md#工具与界面联动)。
- 按 Enter 停止并清理。输入 `restart` 后回车沿用当前安装和临时数据重启。关闭旧页面，等 `Restarting Web` 后用新链接和新浏览器上下文回读。
- 自动化时持续读取 stdout 和 stderr，只在内存提取回环登录链接，避免令牌进入日志或截图。保持 stdin 开放，写 `restart\n` 重启或 `\n` 停止，等待脚本退出。

## 更新指定环境

核对目标数据目录、profile 和安装来源，避免沿用临时环境。运行中优先使用插件管理界面或服务。Desktop 用 CLI 更新前确认应用已完全退出，使用内置启动器。

- `link:` 在链接目录构建，未自动生效时触发重载。
- `file:` 用重新打包的产物走同版升级流程。出现 `already-installed` 时检查实际加载来源。需卸载时先核实是否保留设置。

按管理器结果决定是否重启，在原实例复验改动。
