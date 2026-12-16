# ModelRadar

在线同步前，在仓库 Settings → Secrets and variables → Actions 添加 `EXPORT_DATA_API_KEY`（只填密钥，不含 `Bearer ` 前缀）。本地同步使用同名环境变量。只有同步步骤接收密钥；缺少密钥或下载失败即停止，离线构建不需要密钥。 仅禾维 AI 报价请求携带密钥，CodexRadar 请求不携带。

Node.js 22，无需安装依赖。中文首页为 `/`，英文首页为 `/en/`。不要手改生成的 HTML。

```sh
node scripts/sync-data.mjs       # 首次构建必需。联网拉取三份临时输入，不会自动重建
node scripts/build.mjs           # 从 reference 本地快照生成根目录静态站
node scripts/verify.mjs          # 检查数据、SEO、站内链接和外链规则
node --test scripts/*.test.mjs   # 评分、对比、周报、收录策略和出站事件
node scripts/build.mjs --dist    # 在干净工作区生成仅含公开页面和资源的 dist
node scripts/verify.mjs --dist
node scripts/check-deployment.mjs --digest  # 计算 dist 关键页面的 SHA-256 摘要
```

## 数据与收录

`reference/` 仅存放本地构建输入，不进 Git 或 Pages。首次同步会创建目录，并以仓库预览的站点地图检查轮次；发布前还会与线上版本比较。发布物只允许通过校验的 `dist/` 文件。

- 评分和套餐额度来自 codexradar.com，价格来自 禾维 AI。上线前需确认新域名满足各数据源的使用和署名要求。各数据源独立标注时间（UTC+8）。额度估算不是个人余额，渠道名称由商家自述。
- `/compare/` 对比两个模型的得分及渠道报价，`/performance/` 检查相邻轮次变化，`/effort/` 比较同一轮不同推理强度，`/weekly/` 汇总截至最新测评日的七个自然日。各页均有 `/en/` 对应版本。不同评分协议分开统计，缺测不补零。
- 站内链接与 canonical 统一使用目录地址。直接打开 `index.html` 时，`assets/site.js` 仅在 `file:` 下补齐文件名。
- 暂无已发布估算的厂商额度页保留访问，标记 `noindex,follow`，不进入 Sitemap。恢复有效估算后，下一次构建自动恢复收录资格和双语标记。
- `scripts/layout.mjs` 在中文首页的 `<head>` 生成 Bing 验证标签，验证成功后仍须保留。首次上线后在 Bing Webmaster Tools 完成验证并提交 `https://modelradar.github.io/sitemap.xml`。

## 导流与统计

- 全站顶部代充按钮直达 `https://www.hvoyai.com/recharge/`，不加参数，不替换 codexradar.com 的来源链接。禾维可按着陆页和来源域名 `modelradar.github.io` 识别带 Referrer 的访问。来源缺失时不能据此归因。
- `scripts/links.mjs` 为其他禾维 AI 链接添加 `utm_source=modelradar`、`utm_medium=referral`、`utm_campaign=model-selection`，`utm_content` 标识语言、页面类型与入口，`utm_term` 可标记模型或厂商。没有匹配报价时不生成具体模型榜单链接。
- `assets/site.js` 将禾维出站点击写入浏览器 `window.dataLayer`，事件名为 `modelradar_outbound`，包含语言、页面路径、目标路径、入口和条目。代充入口标识为 `header-recharge`。事件不会自动上报或持久化。订单归因需要主站记录来源并关联支付成功事件，不能将点击算作购买。

## 发布

1. 在仓库 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**，避免分支发布覆盖刷新后的站点。无需设置 `MODELRADAR_PUBLISH`。
2. `.github/workflows/pages.yml` 在推送 `main`、每天北京时间 09:53、13:53、17:53、21:53 或手动运行时都刷新三份快照。仅 `modelradar/modelradar.github.io` 的 `main` 可部署。`node scripts/check-freshness.mjs` 对照线上轮次、最新测评时间、价格和额度时间，缺轮次或回退即停止；测评、报价、额度分别超过 72、36、24 小时在 Actions 中告警。同步、构建或校验失败时不发布。工作流只上传 `dist`，不向仓库写回快照。
   上游实测点若早于档位列表新增合法档位（如 `persistent`），解析时按首次出现顺序追加，不修改原始快照。未知模型、非法档位、重复点和越界得分仍拒绝。
3. 发布后 `verify-live` 对比线上首页、Sitemap、最新轮次、额度和报价页与本次构建的摘要。校验失败不自动回滚。需要复查时运行 `EXPECTED_DIGEST='替换为该次构建的摘要' node scripts/check-deployment.mjs`，不要用不同快照生成的摘要比较。更换域名时同步更新 `scripts/layout.mjs` 的 `origin`。
