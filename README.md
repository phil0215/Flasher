# 星卡片 · Flasher（网页版 v2）

星卡片（Flasher）是本地优先的间隔重复记忆卡应用。本仓库同时是：

- **网页版应用**：https://phil0215.github.io/Flasher/
- **开发日志**：`logs/YYYY-MM-DD.md`（与本地日志同步）

v2 由单页升级为**多页面静态应用**：11 个 HTML 页面 + 共享的 `assets/*.js` 模块，纯静态、无需构建、无第三方依赖，数据全部保存在浏览器本机 `localStorage`（key：`flasher_web_v1`）。

## 页面

| 页面 | 文件 | 说明 |
| --- | --- | --- |
| 工作台 | `index.html` | 问候与今日目标进度、5 个 KPI、今日队列组成、牌组概览、薄弱卡片、最近动态、本月打卡点阵；空状态三步引导 + 载入示例数据 |
| 牌组 | `decks.html` | 树形牌组列表、统计概览、新建 / 编辑 / 删除（至少保留一个牌组） |
| 牌组详情 | `deck.html?id=` | 牌组统计、待学构成、快捷入口（学习 / 抽查 / 浏览 / 错题 / 记录 / 新建子牌组）、子牌组、最近记录、薄弱卡片 |
| 学习 | `study.html?deck=&mode=&limit=&order=&tag=&min=` | 三阶段：设置（牌组 / 6 种模式 / 上限 / 新卡顺序 / 标签 / 限时）→ 答题（翻面、四档评分 + 间隔预览、撤销、星标、题号总览、做题轨迹、计时）→ 小结（正确率环、逐题结果、加强重练错题、再来一轮） |
| 随机抽查 | `quiz.html?deck=&count=&tag=` | 自测「会 / 不会」，不写调度、不写复习记录；结果页正确率、错题清单、只重做错题、再抽一组 |
| 卡片浏览 | `browse.html?deck=&state=&tag=` | 搜索（正面 / 背面 / 标签）、按牌组 / 状态 / 标签筛选、排序与翻页、勾选批量移动 / 暂停 / 恢复 / 删除、卡片详情抽屉 |
| 错题回顾 | `wrong.html?deck=` | 薄弱卡片（遗忘过或最近评为重来）列表，按遗忘次数 / 最近 / 用时排序，分页 |
| 统计 | `stats.html` | 近 30 天复习量柱状、26 周热力图、评分分布、卡片状态分布、未来 14 天到期预测、间隔分布、各牌组分布、近 14 天时长 |
| 复习记录 | `history.html?deck=` | 全部评分记录，按牌组 / 评分 / 时间范围（7 / 30 / 90 天 / 全部时间）筛选、搜索、分页，点卡片打开抽屉 |
| 设置 | `settings.html` | 深浅模式（跟随系统 / 浅色 / 深色）、30 个主题预设 + 自定义颜色（取色器 + 十六进制）、字号、学习默认值、导出 JSON 备份、导出笔记 CSV、导入备份、载入示例、清空数据 |
| 使用指南 | `help.html` | 快速上手、页面导航、学习模式、评分与调度、快捷键、数据与备份、与鸿蒙端云端的关系、FAQ |

全局：左侧分组侧栏（可折叠，移动端为抽屉）+ 底部 tabbar；顶栏面包屑、命令面板（`Ctrl+K` / `/`，可搜页面、操作、卡片）、深浅色切换、新建卡片；卡片详情抽屉（正面 / 背面 / 状态 / 到期 / 难度 / 间隔 / 轨迹 / 星标 / 暂停 / 编辑 / 删除）；弹窗表单（牌组、卡片，支持「保存并再添一张」）。

## 学习模式

| 模式 | 参数 | 说明 | 写调度 |
| --- | --- | --- | --- |
| 今日到期 | `due` | 到期的学习/重学卡片 → 到期复习卡 → 新卡（先清到期学习/复习，再学新卡） | 是 |
| 只学新卡 | `new` | 按各牌组每日新卡上限抽取新卡 | 是 |
| 只复习到期 | `review` | 只抽今天到期的复习卡 | 是 |
| 错题重练 | `wrong` | 遗忘过或最近评为「重来」的卡片 | 是 |
| 随机练习 | `random` | 随机抽卡自测 | 否（不写记录） |
| 专项练习 | `cram` | 只抽复习卡随机练习 | 否（不写记录） |

## 调度与统计口径

- 调度器 `assets/scheduler.js` 与鸿蒙端 `Scheduler.ets` 同口径的简化 SM-2：学习步骤（如 1, 10 分钟）、重学按原间隔 75% 恢复、间隔上限 36500 天、难度系数 1.3–3.5 浮动 ±5%、轻松间隔在新建 / 编辑牌组时校验至少为毕业间隔 + 2 天（毕业间隔上限相应为 3648 天）；导入的旧数据或直接写入状态仍用 `max(easyInterval, graduateInterval+2)` 兜底。
- 每个牌组按自己的每日新卡 / 每日复习上限独立取卡，再汇总到父牌组，首页「今日待学」= 实际进队数量。
- 评分记录带 `phase`（1 = 复习阶段评分，0 = 新卡 / 学习步骤）；30 天保持率只统计复习阶段评分，无数据时为 `-1` 显示「—」。
- 队列里未到期的学习卡不会立刻重抽：有别的可学卡就挪到队尾，没有就结束并在小结提示最早多久后再来学。

## 目录结构

```
index.html / decks.html / deck.html / study.html / quiz.html / browse.html
wrong.html / stats.html / history.html / settings.html / help.html   11 个页面骨架（body[data-page]，按序加载脚本）
assets/
  core.js        主题与 30 套配色、对比度工具、DOM/格式化/弹窗/抽屉/Toast/下载（window.FCore）
  scheduler.js   SM-2 调度（window.FScheduler）
  db.js          localStorage 持久化、备份导入导出、CSV、示例数据（window.FDB）
  store.js       牌组统计 / 队列构建 / 评分落库 / 撤销 / 星标 / 浏览筛选 / 统计查询（window.FStore）
  charts.js      SVG 图表：环形图 / 柱状 / 热力图 / 圆环分布 / 条形分布（window.FCharts）
  ui.js          评分与状态徽章、牌组弹窗、卡片弹窗、卡片详情抽屉（window.FUI）
  app.js         导航壳、页面注册（FApp.registerPage）、命令面板、全局事件委托与键盘（window.FApp）
  page-*.js      11 个页面脚本（page-home / decks / deck / study / quiz / browse / wrong / stats / history / settings / help）
  style.css      全部样式（CSS 变量控制主题与深浅色，含移动端与 prefers-reduced-motion）
  icon.svg       站点图标
logs/            开发日志（与本地同步）
.nojekyll        关闭 Jekyll，静态文件原样发布
```

## 本地运行

直接双击 `index.html`，或在目录下起一个静态服务器：

```bash
python3 -m http.server 8080
# 打开 http://localhost:8080/
```

## 数据说明

- 数据仅存当前浏览器；清除站点数据会丢失，请定期在「设置 → 导出 JSON 备份」保存。
- 备份 JSON 与鸿蒙端导出格式互通（`decks / noteTypes / notes / cards / revlog`，revlog 为 snake_case），导入时全部 ID 重新映射、追加而不覆盖；`marked`（星标）为网页端扩展字段，不导出给鸿蒙。网页端导出的 revlog 在记录带有效 `phase` 时会保留该可选字段，确保导入后「复习阶段」口径不丢失；鸿蒙端是否忽略未知字段需实机导入复核。
- 存储写入失败或读取到坏数据时会在页面顶部显示警告，并尽量把原始坏数据另存一份。
- 云同步暂未开放：后端 `47.106.37.17` 目前是明文 HTTP 接口，HTTPS 页面会被浏览器拦截混合内容；等后端配好 HTTPS 域名后再接账号登录与同步。

## 开发日志

- 网页端日志：仓库 `logs/YYYY-MM-DD.md`（例如 `logs/2026-12-23.md`）
- 本地日志：`/storage/Users/currentUser/WorkBuddy/2026-12-11-14-50-06/Flasher资料/开发日志/YYYY-MM-DD.md`
- 鸿蒙端工程：`/storage/Users/currentUser/Documents/DevEcoStudioProjects/Flasher`（包名 `com.XiaoLi.Flasher`）
- 网页端本地工作副本：`/storage/Users/currentUser/Documents/FlasherWeb_v2/`（v2 多页面版；旧单页版已由本次提交替换）

每次改动记录固定结构：用户指令 → 我的理解 → 本地端（鸿蒙）改动 → 网页端改动 → 目的与预期效果 → 验证情况 → 待后续。