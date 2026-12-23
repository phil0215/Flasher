// 星卡片网页版 · 使用指南
(function (root) {
  'use strict';
  var C = root.FCore;
  var icon = C.icon, esc = C.esc;

  var TOC = [
    ['help-start', '快速上手'], ['help-pages', '页面导航'], ['help-modes', '学习模式'], ['help-grades', '评分与调度'],
    ['help-keys', '快捷键'], ['help-data', '数据与备份'], ['help-cloud', '与鸿蒙端 / 云端的关系'], ['help-faq', '常见问题']
  ];

  root.FApp.registerPage('help', {
    title: '使用指南',
    render: function () {
      var toc = '<nav class="help-toc card" aria-label="本页目录"><b>' + icon('list', 16) + ' 本页目录</b><div class="help-toc-links">' +
        TOC.map(function (t) { return '<a href="#' + t[0] + '">' + esc(t[1]) + '</a>'; }).join('') + '</div></nav>';

      var html = '<div class="page page-help">' +
        '<div class="page-head"><div><h1>' + icon('book', 22) + ' 使用指南</h1><p class="page-desc">星卡片（Flasher）网页版 v2.0.0：本地优先的记忆卡应用，和鸿蒙端共用同一套 SM-2 调度与备份格式。</p></div>' +
        '<div class="page-actions"><a class="btn btn-primary btn-sm" href="index.html">' + icon('home', 15) + ' 回到工作台</a></div></div>' + toc +

        '<section class="card help-section" id="help-start"><h2>快速上手</h2>' +
          '<ol class="help-steps">' +
            '<li><b>新建牌组</b>：在「牌组」页点「新建牌组」，按科目或主题建一个牌组（例如 SAT 高频词）。牌组可以嵌套子牌组，父子牌组会合并进学习队列，但每日新卡 / 复习上限分别计算。</li>' +
            '<li><b>添加卡片</b>：点顶栏「新建卡片」，或者在牌组详情页点「新建卡片」。正面写问题 / 单词，背面写答案 / 释义，可以加空格分隔的标签。新建模式下输入框下方有「保存并再添一张」可以连续录入。</li>' +
            '<li><b>开始学习</b>：在工作台点「开始今日学习」，或者到「开始学习」页选牌组和模式。先看正面回忆答案，按空格或点「显示答案」查看背面，再按 1–4 评分。</li>' +
            '<li><b>看数据</b>：在「学习统计」查看评分量、保持率、热力图、到期预测和间隔分布；在「复习记录」查看每一次评分明细。</li>' +
          '</ol></section>' +

        '<section class="card help-section" id="help-pages"><h2>页面导航</h2>' +
          '<div class="table-wrap"><table class="help-table"><thead><tr><th>页面</th><th>能做什么</th></tr></thead><tbody>' +
            [['工作台', '核心数据总览、今日队列、牌组概览、薄弱卡片、最近复习、本月打卡；空状态提供三步上手与示例数据。'],
             ['牌组', '查看全部牌组（树形缩进）、今日待学与卡片数量，新建 / 编辑 / 删除 / 新建子牌组。'],
             ['牌组详情', '单个牌组的待学构成、学习选项、快捷入口、子牌组、最近复习、薄弱卡片。'],
             ['卡片浏览', '搜索正面 / 背面 / 标签，按牌组、标签、状态（全部 / 新卡 / 学习中 / 重学中 / 复习中 / 今日到期 / 错题 / 已星标 / 已暂停）筛选，7 种排序，分页，批量移动 / 暂停 / 恢复 / 删除；点卡片打开详情抽屉。'],
             ['错题回顾', '汇总遗忘过或最近评为「重来」的卡片，可按遗忘次数、最近出错、最近用时最长排序，一键进入错题重练。'],
             ['开始学习', '6 种学习模式，可选牌组、上限、新卡顺序、标签、限时；学习中支持题号总览、做题轨迹、撤销、星标、计时器；结束后给出正确率与逐题结果。'],
             ['随机抽查', '随机抽一组卡片自测「会 / 不会」，不改调度、不写复习记录，给出正确率，可只重做错题。'],
             ['学习统计', 'KPI、近 30 天评分量柱状图（含新卡与学习中评分）、近 26 周热力图、评分分布、卡片状态分布、未来 14 天到期预测、间隔分布、各牌组分布、近 14 天学习时长。'],
             ['复习记录', '按时间倒序分页查看每一次评分，可按牌组、评分、时间范围（7 / 30 / 90 天 / 全部时间）筛选，支持搜索卡片内容。'],
             ['设置', '深浅模式、30 个主题色 + 自定义颜色、字号、每日目标、新建牌组默认值、新卡顺序、默认限时、导出 / 导入备份、导出 CSV、示例数据、清空数据。'],
             ['使用指南', '你正在看的这一页。']].map(function (r) { return '<tr><td><b>' + esc(r[0]) + '</b></td><td>' + esc(r[1]) + '</td></tr>'; }).join('') +
          '</tbody></table></div></section>' +

        '<section class="card help-section" id="help-modes"><h2>学习模式</h2>' +
          '<div class="table-wrap"><table class="help-table"><thead><tr><th>模式</th><th>抽取范围</th><th>是否改调度</th></tr></thead><tbody>' +
            [['今日到期', '到期的学习/重学卡片（按到期时间排序）→ 各牌组按每日复习上限取到期复习卡 → 各牌组按每日新卡上限取新卡。', '改'],
             ['只学新卡', '只看没学过的新卡，按每个牌组的每日新卡上限与顺序抽取。', '改'],
             ['只复习到期', '只抽今天到期的复习卡，不引入新卡，受各牌组每日复习上限限制。', '改'],
             ['错题重练', '遗忘过（lapses>0）或最近一次评分为「重来」的卡片。', '改'],
             ['随机练习', '在范围内随机抽卡，适合考前速刷。', '不改，不写记录'],
             ['专项练习', '只抽复习阶段的卡片随机练习，不改调度。', '不改，不写记录']].map(function (r) {
              return '<tr><td><b>' + esc(r[0]) + '</b></td><td>' + esc(r[1]) + '</td><td>' + esc(r[2]) + '</td></tr>';
            }).join('') +
          '</tbody></table></div>' +
          '<p class="help-note">评分卡片时，按钮上会显示「如果选这个，下次什么时候再出现」的间隔预览。学习中的卡片评分后可能重新进入本次队列（放到队尾），但只有到了它的到期时间才会再次展示；如果本次队列剩下的都是没到期的学习/重学中卡片，会提前结算。</p></section>' +

        '<section class="card help-section" id="help-grades"><h2>评分与调度</h2>' +
          '<ul class="help-list">' +
            '<li><span class="pill g-again"><i class="dot"></i>重来</span> 没想起来。新卡 / 学习中：回到第 1 步（牌组设置的第 1 个学习步骤，默认 1 分钟）；复习卡：遗忘次数 +1，难度系数 −0.2（最低 1.3），进入重学流程。</li>' +
            '<li><span class="pill g-hard"><i class="dot"></i>困难</span> 想起来了但很吃力。学习/重学中：停在当前步骤并 ×1.5 分钟；复习卡：难度系数 −0.15，间隔 ×1.2。</li>' +
            '<li><span class="pill g-good"><i class="dot"></i>良好</span> 正常答对。学习/重学中：进入下一步骤；最后一步后毕业，间隔 = 牌组的「毕业间隔」（重学卡为原间隔 ×0.75）；复习卡：间隔 × 难度系数。</li>' +
            '<li><span class="pill g-easy"><i class="dot"></i>轻松</span> 太简单了。学习阶段直接毕业，间隔 = max(牌组的「轻松间隔」, 毕业间隔 + 2)；复习卡：难度系数 +0.15（最高 3.5），间隔 × 难度系数 × 1.3。</li>' +
          '</ul>' +
          '<p class="help-note">难度系数（ease）默认 2.5；复习间隔会加 ±5% 的随机抖动（大于 2 天时），避免同一天的卡片挤在一起。保持率 = 近 30 天复习阶段评分中「良好 + 轻松」的占比；如果近 30 天没有复习阶段的记录，显示为「—」。</p></section>' +

        '<section class="card help-section" id="help-keys"><h2>快捷键</h2>' +
          '<div class="table-wrap"><table class="help-table"><thead><tr><th>按键</th><th>作用</th></tr></thead><tbody>' +
            [['Space', '学习中：显示答案（还没显示背面时）'], ['1 / 2 / 3 / 4', '学习中：重来 / 困难 / 良好 / 轻松（显示答案之后）'],
             ['Z', '撤销上一张评分（学习 / 抽查）'], ['Esc', '关闭弹窗或抽屉；学习 / 抽查中退出'],
             ['Ctrl+K 或 ⌘K', '打开命令面板：搜索页面、操作和卡片'], ['/', '打开命令面板（未在输入时）'],
             ['Enter', '在小结页：错题重练 / 再来一轮；在命令面板：打开当前选中项'], ['↑ / ↓', '命令面板中选择上下项']].map(function (r) {
              return '<tr><td><kbd>' + esc(r[0]) + '</kbd></td><td>' + esc(r[1]) + '</td></tr>';
            }).join('') +
          '</tbody></table></div></section>' +

        '<section class="card help-section" id="help-data"><h2>数据与备份</h2>' +
          '<ul class="help-list">' +
            '<li>数据保存在浏览器的 localStorage（键名 <code>flasher_web_v1</code>），不需要登录，也不会自动上传到任何服务器。</li>' +
            '<li>「设置 → 数据」可以导出 JSON 备份（包含 decks / noteTypes / notes / cards / revlog；其中 noteTypes 是兼容占位，网页版评分记录的 phase 字段随备份保留，用于还原复习阶段口径），也可以导出笔记 CSV（牌组、正面、背面、标签、创建时间）。</li>' +
            '<li>导入备份会把内容<b>追加</b>到当前数据，自动重新编号，不会覆盖或删除已有牌组与卡片；导入前建议先导出当前备份。</li>' +
            '<li>清理浏览器缓存、更换浏览器、使用无痕窗口都会丢失本机数据，请定期导出 JSON 备份。</li>' +
            '<li>星标（marked）与设置属于本机显示偏好，JSON 备份只包含牌组、笔记、卡片与复习记录。</li>' +
          '</ul></section>' +

        '<section class="card help-section" id="help-cloud"><h2>与鸿蒙端 / 云端的关系</h2>' +
          '<ul class="help-list">' +
            '<li>鸿蒙端（星卡片 / Flasher，包名 com.XiaoLi.Flasher）和网页版共用同一套 SM-2 调度规则、30 个主题预设和备份字段结构。</li>' +
            '<li>后端 StarCard 服务（v2.0 接口契约）部署在阿里云上，目前是 HTTP 明文：HTTPS 页面直接请求会被浏览器的混合内容策略拦截，所以网页版暂未接入账号与云同步。</li>' +
            '<li>无需账号、无后端依赖：网页版只有静态文件，任何静态服务器（例如 GitHub Pages）都能托管；但首次打开和刷新仍需联网加载静态资源，数据本身只保存在当前浏览器。</li>' +
          '</ul></section>' +

        '<section class="card help-section" id="help-faq"><h2>常见问题</h2>' +
          '<details><summary>为什么有些卡片今天学了一次就不再出现？</summary><p>学习/重学中的卡片（再次出现在队列里的那些）要等到下一次到期时间才会展示；如果剩余队列都是还没到期的学习/重学中卡片，本次学习会直接结算，等几分钟后再点「开始今日学习」就能看到它们。</p></details>' +
          '<details><summary>导出 JSON 备份能导入鸿蒙端吗？</summary><p>字段结构一致（顶层为 decks、noteTypes、notes、cards、revlog），鸿蒙端和网页版共用同一份备份格式。网页版导出文件中的 noteTypes 是兼容用的占位结构，导入时会忽略；自增编号由接收端重新分配。网页版评分记录还会带上可选的 <code>phase</code> 字段来区分学习步骤与复习评分，若旧版鸿蒙端不识别未知字段，请先保留原备份再用实机验证导入结果。</p></details>' +
          '<details><summary>为什么统计页的「保持率」显示 —？</summary><p>保持率只统计近 30 天复习阶段的评分（不含新卡和首次学习的评分）。如果近 30 天还没有复习阶段的记录，就显示「—」，避免用学习初期的数据造成误解。</p></details>' +
          '<details><summary>删除牌组会发生什么？</summary><p>删除牌组会连同其所有子牌组下的卡片、笔记与复习记录一起删除，无法恢复。删除前会弹窗确认并显示受影响的卡片数量。</p></details>' +
          '<details><summary>怎么快速开始体验？</summary><p>在「工作台」空状态、「牌组」页或「设置 → 数据」里点「载入示例数据」，会追加 SAT 高频词、易混词、英语语法、数学公式 4 个牌组、30 张卡片和近 21 天的复习记录。</p></details>' +
        '</section>' +

        '</div>';
      return html;
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);