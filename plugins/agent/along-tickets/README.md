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

列表上方可分别选择**用户**和**目标**，默认是「全部用户」和「全部目标」。两个筛选条件与原有状态筛选取交集；选择不相符的用户和目标会显示「没有符合筛选条件的工单」，不会自动清空选择。选择全部即可取消对应条件。目标按所属用户和目标 ID 区分，同名目标不会混在一起；旧记录缺少身份或目标时仍可在全部列表中查看，并有「未记录用户」「未关联目标」选项。

用户、目标选项来自当前工单历史，列表卡片也显示相应信息。用户身份优先取记录中的绑定 actor，目标兼容旧 `scope.goal`、当前事件的 `goal_id` 和 goal thread。配置可选的 `alongStateDir` 后，会只读查询该目录的 `along.sqlite`，按用户 ID 匹配当前昵称，按用户 ID 与目标 ID 匹配当前目标名称。改名后刷新即可在历史工单和用户筛选中看到新昵称。用户主动清空昵称时显示用户 ID，尚未同步昵称的工单沿用历史显示名或用户 ID。
新建目标时原始请求可能尚无目标 ID；配置目标库后，插件还会读取 `work_link` 与已应用的 `changeset`，在核对所属用户后关联创建工单，使目标筛选包含该目标的创建过程。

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
`alongStateDir` 默认为空；云端可设为 `/var/lib/along/data`，以显示当前昵称和目标名称。

## HTTP 接口

| 方法与路径 | 作用 |
| --- | --- |
| `GET /plugin/along-tickets/state` | 工单摘要列表、状态计数、编排会话 id、读取时间 |
| `GET /plugin/along-tickets/ticket?id=<ticketId>` | 一张工单的完整历史 |

两个接口都只服务本机回环，返回 `{ ok: true, … }` 或 `{ ok: false, error: { code, message } }`。

## 版本记录

插件向「笔记」注册自己的版本记录（`@local/along-tickets`），发布时同步 `package.json` 版本与 `client.js` 里的 `entries`。
