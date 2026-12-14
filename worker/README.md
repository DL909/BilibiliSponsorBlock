# 社区服务自检

部署前在绑定的 D1 数据库执行一次 [health.sql](health.sql)。已有社区库无需重建。首次启动测试库时，按 [社区测试工作流](../.github/workflows/tests.yml) 初始化各张表。

在用于部署的 Worker 配置中设置定时触发器，绑定名沿用 `SEGMENTS`，启用社区服务。下面的时间使用 UTC。

```json
{ "triggers": { "crons": ["5,35 * * * *"] } }
```

每小时第 5 和第 35 分钟，自检复用社区服务的只读处理逻辑，依次检查就绪状态、示例视频分 P 的标注和 14 天统计。统计检查同时核对类别合计与总数。自检只写 `service_checks`，按计划时间去重，保留 7 天。表中没有视频请求日志、用户标识或来源地址。

`GET /community/api/healthHistory` 按计划时间降序给出最近 48 条。每条包含毫秒时间戳 `scheduledAt`、`checkedAt` 及三个布尔结果 `ready`、`segments`、`overview`。新建空库缺少样例片段和统计数据，后两项会失败。请勿为通过检查向生产环境提交测试标注。

[状态页](https://yingluom.github.io/u/) 单独展示访问者网络的实时结果、服务端异常和缺失时段。服务端自检在 Worker 内部运行，无法证明外网连通性。每小时第 17 和第 47 分钟还有一条独立的 [GitHub 外部检查](../.github/workflows/service-health.yml)，可能受调度延迟影响。排查时分开核对三个来源。
