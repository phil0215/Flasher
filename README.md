# 星卡片 · Flasher（网页版）

星卡片（Flasher）是本地优先的间隔重复记忆卡应用。本仓库同时是：

- **网页版应用**：https://phil0215.github.io/Flasher/
- **开发日志**：`logs/YYYY-MM-DD.md`（与本地日志同步）

## 网页版功能

纯静态站点（HTML + CSS + 原生 JS），无需构建、无第三方依赖，数据全部保存在浏览器本机 `localStorage`（key：`flasher_web_v1`）。

| 模块 | 说明 |
| --- | --- |
| 首页 | 今日待学总览（新卡 / 复习 / 学习中）、连续打卡、今日已复习、本月打卡、卡片总数；牌组树列表（学习 / 加卡 / 选项 / 删除） |
| 牌组 | 支持父子牌组；每日新卡上限、每日复习上限、学习步骤（分钟）、毕业间隔、轻松间隔；删除牌组级联删除卡片与复习记录 |
| 卡片 | 新建 / 编辑 / 删除 / 暂停恢复；按牌组、状态筛选；搜索正面、背面、标签 |
| 学习 | 点击或空格翻面；重来 / 困难 / 良好 / 轻松四个评分按钮带间隔预览；学习中卡片答完后重新排入队列（几步后再次出现）；撤销上次评分；键盘 1–4 评分、Z 撤销、Esc 退出；完成页统计 |
| 调度 | 与鸿蒙端 `Scheduler.ets` 同口径的简化 SM-2：学习步骤、重学按原间隔 75% 恢复、间隔上限 36500 天、熟练度系数 1.3–3.5、轻松间隔 `max(easyInterval, graduateInterval+2)`、>2 天的间隔 ±5% 浮动 |
| 统计 | 近 26 周复习热力图、未来 30 天到期预测、近 30 天评分分布、间隔分布、卡片状态（新卡 / 学习中 / 重学 / 欠熟练 / 已熟练 / 已暂停）、保持率、连续打卡、本月打卡 |
| 设置 | 深浅模式（跟随系统 / 浅色 / 深色）、30 个主题预设（与鸿蒙端一致）+ 自定义十六进制色 |
| 备份 | 导出 JSON 备份（结构与鸿蒙端 `BackupData` 互通，可互相导入）、追加导入 JSON、导出笔记 CSV（带 BOM）、清空全部数据 |

## 目录结构

```
index.html            页面骨架（侧边栏 / 顶栏 / 内容区 / 移动端底部导航）
assets/
  style.css           全部样式（CSS 变量控制主题与深浅色）
  scheduler.js        SM-2 调度器（window.FScheduler）
  db.js               localStorage 持久化、备份导入导出、CSV（window.FDB）
  store.js            牌组统计 / 队列构建 / 评分落库 / 撤销 / 统计查询（window.FStore）
  app.js              界面渲染、学习流程、弹窗与事件
  icon.svg            站点图标
logs/                 开发日志（与本地同步）
.nojekyll             关闭 Jekyll，静态文件原样发布
```

## 本地运行

直接双击 `index.html`，或在目录下起一个静态服务器：

```bash
python3 -m http.server 8080
# 打开 http://localhost:8080/
```

## 数据说明

- 数据仅存当前浏览器；清除站点数据会丢失，请定期在「设置 → 导出备份」保存 JSON。
- 备份 JSON 与鸿蒙端导出格式一致（`decks / noteTypes / notes / cards / revlog`，revlog 为 snake_case），导入时全部 ID 重新映射，追加而不覆盖。
- 云同步暂未开放：后端 `47.106.37.17` 目前是明文 HTTP 接口，HTTPS 页面会被浏览器拦截混合内容；等后端配好 HTTPS 域名后再接账号登录与同步。

## 开发日志

- 网页端日志：仓库 `logs/YYYY-MM-DD.md`（例如 `logs/2026-12-23.md`）
- 本地日志：`/storage/Users/currentUser/WorkBuddy/2026-12-11-14-50-06/Flasher资料/开发日志/YYYY-MM-DD.md`
- 鸿蒙端工程：`/storage/Users/currentUser/Documents/DevEcoStudioProjects/Flasher`（包名 `com.XiaoLi.Flasher`）
- 网页端本地工作副本：`/storage/Users/currentUser/Documents/FlasherWeb/`

每次改动记录固定结构：用户指令 → 我的理解 → 本地端（鸿蒙）改动 → 网页端改动 → 目的与预期效果 → 验证情况 → 待后续。