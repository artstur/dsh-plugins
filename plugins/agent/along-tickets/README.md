# Along 工单 / Along Tickets

Along 交给 DSH Super Agent 集群的每一次编排，都值得能被人复盘：为什么决定做、谁授权的、执行到哪一步、结果如何。这个插件把这条链路显示为 DSH Web 侧边栏里的一个只读面板。

## 数据从哪里来

Along 通过 along-health 桥接（`dsh-superagent` 的 along Source）把动态任务交给 Super Agent 集群。运行时会为每次请求落三份记录到 `<stateDir>/orchestrator.sqlite`：

| 记录 | 用处 |
| --- | --- |
| `trigger` | Along 发来的原始请求（goal、message、snapshot）与送达信息 |
| `decision` | 评估结论（accept / reject）、原因文本、命中的规则与方向判定 |
| `ticket` | 工单本身：授权 mandate、执行会话与目录、执行报告、结束状态 |

面板按 `ticket.createdAt` 倒序展示，每行给出「编排原因」和「结果」的摘要；点开一张工单可以看到完整请求原文、评估与规则、执行记录与报告。

每张工单的**发起时间**都会明确写出：列表卡片右上角是「发起时间 + 时间」，详情标题行与「来自 Along 的请求」小节也用「发起时间」标注（取工单的 `createdAt`；缺少触发器时间时回退到工单创建时间）。

## 只读

- Host 半边通过 `sqlite3 -readonly` 读取 `orchestrator.sqlite`，不写入 Along 的任何数据。
- 插件不打开、不修改、不删除沿路运行时创建的 DSH 会话。
- 没有配置 `stateDir`、数据库不存在或 `sqlite3` 缺失时，面板显示对应的提示而不是报错崩溃。

## 配置

```yaml
- id: along-tickets
  name: '@local/along-tickets'
  config:
    enabled: true
    stateDir: /absolute/path/to/along-health-runtime/state   # 含 orchestrator.sqlite
```

可选字段：`dbFile`（默认 `orchestrator.sqlite`）、`sqlite`（默认 `/usr/bin/sqlite3`）、`timeoutMs`（默认 8000）。

## HTTP 接口

| 方法与路径 | 作用 |
| --- | --- |
| `GET /plugin/along-tickets/state` | 工单摘要列表、状态计数、编排会话 id、读取时间 |
| `GET /plugin/along-tickets/ticket?id=<ticketId>` | 一张工单的完整历史 |

两个接口都只服务本机回环，返回 `{ ok: true, … }` 或 `{ ok: false, error: { code, message } }`。

## 版本记录

插件向「笔记」注册自己的版本记录（`@local/along-tickets`），发布时同步 `package.json` 版本与 `client.js` 里的 `entries`。
