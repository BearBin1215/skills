# 状态与交付

## 跨会话和多端状态

让 Host 校验和持久化，Client 与工具共用数据源。以下接口在 `0.4.1-alpha.1` 实测。

- **按 profile 存文件**时注入 `profileContext`，用 `ctx.profileContext.dir`。SDK 子进程可能没有 `DSH_PROFILE_DIR`，多个 profile 可共享 `DSH_HOME`。
- **按工作区隔离**时再注入 `workingDirectory`，调用时用 `ctx.workingDirectory.get(exec.agent.session)`。仅支持本地会话时检查 Agent 和远端工作区，避免回退到进程目录。
- **使用存储服务**时确认目标组合有后端。`storageDomain` 的域名和表名须匹配 `/^[a-z][a-z0-9_]*$/`，带连字符的包名会导致 Host 加载失败。

按承诺的行为选测，写入结果用独立查询或存储回读核实。

| 行为 | 验证方法 |
| --- | --- |
| 持久化与隔离 | 写入唯一标记，换会话、保留 home 和 profile 重启后分别回读。测试隔离时只切换工作区 |
| 多端冲突 | 两页先读相同状态。A 写入后 B 用旧状态提交，检查拒绝或合并结果、未提交输入与刷新后的数据 |
| 幂等与并发 | 同号同内容重放，再改内容重用编号，核对条数与原记录。另测真正同时写入 |
| 异常恢复 | 在临时副本模拟写失败或提交前中断。恢复后先走业务查询，再测重试和完整性。提前打开可写连接可能掩盖日志恢复问题 |

## 工具与界面联动

用[预览补丁](preview.md#临时-web-预览)在同一 Web Host 回读页面改动。探针留在包外，沿用应用认证，只开放固定只读操作。无需 Agent 的工具可经注册表和执行管线调用，模型可见性另用[会话验证](session.md)。

```js
const { results } = await ctx.tools.execute({
  calls: [{ type: 'tool-call', id: 'read-1', name: 'handoff_pending', arguments: '{}' }],
  signal: AbortSignal.timeout(10000),
})
// 核对 results[0].callId 和 results[0].result 中的 isError、content。
```

## 验收最终产物

1. 对照同版 `host-plugin.md` 检查压缩包的清单、补丁、入口、本地化、图标与资源导出。排除凭据、夹具、日志和开发数据。
2. 在[全新 profile](preview.md#静态检查)安装交付的 `.tgz`，从源码树外验证依赖和随包文件。用模块位置定位随包资源。
3. 同版本重新打包后用新包复测受影响行为。可用文件哈希关联验证记录。
