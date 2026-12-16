# ModelRadar · 模型雷达

- 品牌图形：`assets/radar.svg`，沿用原站同心圆与扫描线，改为开放圆环。文字标识 ModelRadar。
- 界面：`assets/site.css`，浅色背景 `#f7f8fa`、白色面板、文字 `#172033`、品牌蓝 `#2563eb`。深色面板 `#161d29`。中文优先使用苹方，西文字体使用本机 Geist 或 Helvetica Neue，数据用等宽字体。没有远程字体依赖。
- 趋势：蓝圆、橙方、青菱形。颜色跟随对比槽而非榜单排名；历史数据表提供精确读数。涨跌使用箭头或正负号。
- 分享图：`assets/share.png`（1200 × 630），中英文页面共用浅色背景、蓝色雷达与 ModelRadar 字标。
- 本地预览：在此目录运行 `node scripts/build.mjs`，然后打开 `index.html`。模板在 `scripts/`，其中 `compare.mjs` 生成模型对比页，`analysis-pages.mjs` 生成表现分析、推理强度和周报。不要直接修改生成文件。默认数据表已静态生成，切换强度、趋势图和主题使用 JavaScript。
- 数据：`reference/intelligence-trends.json` 是由 `scripts/sync-data.mjs` 更新的 codexradar.com 四任务测评快照，不是实时请求。按北京时间展示轮次开始时间，不按导入时间标记更新。计算差值时仅比较相邻、同协议、同模型、同推理强度的有效分数，取到一位小数。
