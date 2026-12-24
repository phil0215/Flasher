// 星卡片网页版 · 工作台（首页）
(function (root) {
  'use strict';
  var C = root.FCore, S = root.FScheduler, Store = root.FStore, FCharts = root.FCharts, FUI = root.FUI;
  var icon = C.icon, esc = C.esc;

  var TIPS = [
    '每天先清掉到期的学习/重学与复习卡，再学新卡，记忆最牢。',
    '评分「重来」的卡片会缩短间隔重新出现，不要觉得麻烦。',
    '在卡片浏览里可以搜索、按标签筛选、批量移动或暂停卡片。',
    '按 Ctrl+K（或 /）可以随时打开命令面板，搜索页面和卡片。',
    '定期到「设置 → 数据」导出 JSON 备份，本机数据只保存在当前浏览器。',
    '错题回顾页可以查看所有遗忘过的卡片，一键重新练习。'
  ];

  function greeting() {
    var h = new Date().getHours();
    if (h < 6) return '夜深了';
    if (h < 12) return '早上好';
    if (h < 18) return '下午好';
    return '晚上好';
  }

  function allCardsCount() { return Store.state.cards.length; }
  function allSuspended() { return allCardsCount() > 0 && Store.totalCards === 0; }

  function greetingText() {
    if (allCardsCount() === 0) return '从第一张卡片开始';
    if (allSuspended()) return '所有卡片都暂停了';
    if (Store.todayDue > 0) return '今天还有 <b>' + Store.todayDue + '</b> 张待学';
    var pend = Store.learningPending ? Store.learningPending(0, '') : { count: 0 };
    if (pend.count > 0) return '还有 <b>' + pend.count + '</b> 张卡片等待到时间';
    if (Store.todayRevDone > 0) return '今天的到期卡片已全部学完';
    return '今天还没有学习任务';
  }

  function renderKpis() {
    var ret = Store.retention < 0 ? '—' : C.fmtPercent(Math.round(Store.retention * 100), 100);
    var tiles = [
      { label: '连续打卡', value: Store.streak, unit: '天', icon: 'zap' },
      { label: '今日已学', value: Store.todayRevDone, unit: '张', icon: 'check' },
      { label: '今日待学', value: Store.todayDue, unit: '张', icon: 'clock' },
      { label: '保持率', value: ret, unit: '近 30 天', icon: 'target' },
      { label: '在学卡片', value: Store.totalCards, unit: '张', icon: 'cards' }
    ];
    return '<section class="stat-grid" aria-label="核心数据">' + tiles.map(function (t) {
      return '<div class="stat-tile"><span class="stat-ic">' + icon(t.icon, 16) + '</span><div class="stat-body"><span class="stat-label">' + esc(t.label) + '</span><b class="stat-value">' + esc(String(t.value)) + '<small>' + esc(t.unit) + '</small></b></div></div>';
    }).join('') + '</section>';
  }

  function renderOnboarding() {
    return '<section class="card onboarding">' +
      '<div class="card-head"><h2>' + icon('sparkle', 18) + ' 三步开始用星卡片</h2></div>' +
      '<ol class="steps-list">' +
        '<li><span class="step-num">1</span><div><b>新建牌组</b><p>按科目或主题建立牌组，支持多层嵌套，每个牌组可以单独设置每日新卡与复习上限。</p><button class="btn btn-primary btn-sm" type="button" data-action="new-deck">' + icon('plus', 15) + ' 新建牌组</button></div></li>' +
        '<li><span class="step-num">2</span><div><b>添加卡片</b><p>正面写问题 / 单词，背面写答案 / 释义，可以加标签，支持「保存并再添一张」连续录入。</p><button class="btn btn-ghost btn-sm" type="button" data-action="new-note">' + icon('plus', 15) + ' 新建卡片</button></div></li>' +
        '<li><span class="step-num">3</span><div><b>开始学习</b><p>按 SM-2 间隔重复调度，系统每天自动算出到期卡片与可学新卡。</p><a class="btn btn-ghost btn-sm" href="help.html">' + icon('book', 15) + ' 查看使用指南</a></div></li>' +
      '</ol>' +
      '<div class="onboard-demo"><button class="btn btn-ghost btn-sm" type="button" data-action="seed-demo">' + icon('sparkle', 15) + ' 先载入示例数据体验（4 个牌组 · 30 张卡片）</button></div>' +
      '</section>';
  }

  function renderQueueCard(queue, qLearn, qNew, qRev) {
    var total = queue.length;
    var body;
    if (total === 0) {
      if (allSuspended()) {
        body = '<div class="empty-inline">当前 ' + allCardsCount() + ' 张卡片全部处于暂停状态，所以没有可学的卡片。<br>到「卡片浏览」里恢复后，就能继续学习。</div>' +
          '<div class="card-actions"><a class="btn btn-primary btn-sm" href="browse.html?state=suspended">' + icon('cards', 15) + ' 查看已暂停卡片</a></div>';
      } else {
        var pend = Store.learningPending ? Store.learningPending(0, '') : { count: 0, nextDueTs: 0 };
        var wait = pend.nextDueTs ? Math.max(1, Math.ceil((pend.nextDueTs - Date.now()) / 60000)) : 0;
        var waitLine = pend.count > 0 ? ('还有 ' + pend.count + ' 张学习/重学中的卡片没到时间，最早约 ' + wait + ' 分钟后再来。') : '';
        body = '<div class="empty-inline">' + (waitLine || '今天没有到期的卡片。') + '<br>' + (waitLine ? '也可以先' : '可以') + '去「随机抽查」巩固，或到「牌组」里添加新卡片。</div>' +
          '<div class="card-actions"><a class="btn btn-ghost btn-sm" href="quiz.html">' + icon('shuffle', 15) + ' 随机抽查</a><a class="btn btn-ghost btn-sm" href="browse.html">浏览卡片</a></div>';
      }
    } else {
      body = '<div class="queue-total"><b>' + total + '</b><span>张待学</span></div>' +
        '<ul class="queue-breakdown">' +
          '<li><i class="qdot q-learn"></i>学习/重学<b>' + qLearn + '</b></li>' +
          '<li><i class="qdot q-rev"></i>复习<b>' + qRev + '</b></li>' +
          '<li><i class="qdot q-new"></i>新卡<b>' + qNew + '</b></li>' +
        '</ul>' +
        '<div class="card-actions"><a class="btn btn-primary" href="study.html?start=1">' + icon('play', 16) + ' 开始今日学习</a><a class="btn btn-ghost btn-sm" href="study.html?mode=cram">专项练习</a></div>';
    }
    return '<section class="card"><div class="card-head"><h2>' + icon('zap', 18) + ' 今日队列</h2><span class="count-badge">' + total + '</span></div>' + body + '</section>';
  }

  function renderDeckOverview() {
    var roots = Store.decksVM.filter(function (vm) { return vm.deck.parentId <= 0 || !Store.getDeck(vm.deck.parentId); });
    if (roots.length === 0) return '';
    roots.sort(function (a, b) { return (b.due - a.due) || (b.totalAll - a.totalAll) || (a.deck.id - b.deck.id); });
    return '<section class="card"><div class="card-head"><h2>' + icon('layers', 18) + ' 牌组概览</h2><a class="link-more" href="decks.html">全部牌组 ' + icon('chevronRight', 14) + '</a></div>' +
      '<div class="deck-mini-list">' + roots.map(function (vm) {
        var d = vm.deck;
        var kids = Store.childrenOf(d.id).length;
        return '<a class="deck-mini" href="deck.html?id=' + d.id + '">' +
          '<span class="deck-mini-ic">' + icon('layers', 16) + '</span>' +
          '<span class="deck-mini-name"><b>' + esc(d.name) + '</b><small>共 ' + vm.totalAll + ' 张' + (kids > 0 ? ' · ' + kids + ' 个子牌组' : '') + '</small></span>' +
          (vm.due > 0 ? '<span class="pill due-pill">待学 ' + vm.due + '</span>' : '<span class="pill muted-pill">已清空</span>') +
          '</a>';
      }).join('') + '</div></section>';
  }

  function renderWeakCard() {
    var weakAll = Store.weakCards(0);
    var weak = weakAll.slice(0, 5);
    var pausedWrong = Store.weakCards(0, true).filter(function (w) { return w.card.suspended === 1; });
    var body;
    if (weak.length === 0) {
      body = pausedWrong.length > 0
        ? '<div class="empty-inline">当前没有在学的错题；另有 ' + pausedWrong.length + ' 张错题已暂停，暂停期间不会出现在这里，也不会进入错题重练。</div>' +
          '<div class="card-actions"><a class="btn btn-ghost btn-sm" href="wrong.html">' + icon('wrong', 15) + ' 去错题回顾查看</a></div>'
        : '<div class="empty-inline">暂无错题记录。复习时评为「重来」或曾遗忘过的卡片会出现在这里。</div>';
    } else {
      body = '<ul class="mini-list">' + weak.map(function (w) {
        var note = Store.getNote(w.card.noteId);
        var front = note ? note.front : '（笔记已丢失）';
        return '<li><button class="mini-item" type="button" data-action="open-card" data-card="' + w.card.id + '">' +
          '<span class="mini-front">' + esc(front) + '</span>' +
          '<span class="mini-meta">' + (w.lastGrade >= 0 ? FUI.gradePill(w.lastGrade) : '') + '<small>' + (w.lapses > 0 ? '遗忘 ' + w.lapses + ' 次' : '尚未遗忘过') + '</small></span>' +
          '</button></li>';
      }).join('') + '</ul>' +
        '<div class="card-actions"><a class="btn btn-ghost btn-sm" href="wrong.html">' + icon('wrong', 15) + ' 查看全部错题</a></div>';
    }
    return '<section class="card"><div class="card-head"><h2>' + icon('wrong', 18) + ' 薄弱卡片</h2>' + (weakAll.length ? '<span class="count-badge warn">' + weakAll.length + '</span>' : '') + '</div>' + body + '</section>';
  }

  function renderRecent() {
    var rows = Store.recentRev(6);
    var body;
    if (rows.length === 0) {
      body = '<div class="empty-inline">还没有复习记录，完成学习评分后会出现在这里。</div>';
    } else {
      body = '<ul class="mini-list">' + rows.map(function (row) {
        var front = row.note ? row.note.front : '（笔记已丢失）';
        return '<li><button class="mini-item" type="button" data-action="open-card" data-card="' + row.card.id + '">' +
          '<span class="mini-front">' + esc(front) + '</span>' +
          '<span class="mini-meta">' + FUI.gradePill(row.r.grade) + '<small>' + esc(C.relTime(row.r.ts)) + '</small></span>' +
          '</button></li>';
      }).join('') + '</ul>' +
        '<div class="card-actions"><a class="btn btn-ghost btn-sm" href="history.html">' + icon('history', 15) + ' 全部复习记录</a></div>';
    }
    return '<section class="card"><div class="card-head"><h2>' + icon('history', 18) + ' 最近复习</h2></div>' + body + '</section>';
  }

  function renderMonthDots() {
    var arr = Store.monthRevCounts || [];
    var now = new Date();
    var todayD = now.getDate();
    var elapsed = Math.min(todayD, arr.length || todayD);
    var checked = 0;
    for (var k = 0; k < elapsed; k++) if (arr[k] > 0) checked++;
    var cells = arr.map(function (c, i) {
      var d = i + 1;
      if (d > todayD) {
        // 未来日期不计入分母，也不作为读屏可读的「0 次」打卡格
        return '<i class="month-dot future" aria-hidden="true" title="尚未到来">' + d + '</i>';
      }
      var tip = (now.getMonth() + 1) + '月' + d + '日：' + c + ' 次评分';
      return '<i class="month-dot' + (c > 0 ? ' on' : '') + (d === todayD ? ' today' : '') + '" role="img" aria-label="' + tip + '" title="' + tip + '">' + d + '</i>';
    }).join('');
    return '<section class="card"><div class="card-head"><h2>' + icon('target', 18) + ' 本月打卡</h2><span class="count-badge">' + checked + ' / ' + elapsed + ' 天</span></div>' +
      '<div class="month-dots" role="group" aria-label="本月每日评分次数（截至今天）">' + cells + '</div></section>';
  }

  function renderTip() {
    var tip = TIPS[S.today() % TIPS.length];
    return '<section class="card tip-card"><span class="tip-ic">' + icon('info', 16) + '</span><p>' + esc(tip) + '</p></section>';
  }

  root.FApp.registerPage('home', {
    title: '工作台',
    render: function (ctx) {
      var st = Store.state.settings;
      var goal = Math.max(1, st.dailyGoal || 50);
      var done = Store.todayRevDone;
      var pct = Math.min(100, Math.round(done / goal * 100));
      var queue = Store.buildQueue(0, { mode: 'due' });
      var qNew = 0, qLearn = 0, qRev = 0;
      queue.forEach(function (id) {
        var c = Store.getCard(id);
        if (!c) return;
        if (c.state === S.STATE_NEW) qNew++;
        else if (c.state === S.STATE_REVIEW) qRev++;
        else qLearn++;
      });
      var today = S.today();
      var pending = (Store.totalCards > 0 && Store.todayDue === 0 && !allSuspended() && Store.learningPending)
        ? Store.learningPending(0, '') : { count: 0, nextDueTs: 0 };
      var heroSub;
      if (Store.todayDue > 0) heroSub = '按间隔重复计划，先清到期的学习/重学与复习卡，再学新卡。';
      else if (allSuspended()) heroSub = '全部卡片都已暂停，暂停期间不会进入学习队列；到卡片浏览里恢复即可继续。';
      else if (pending.count > 0) {
        var waitMin = pending.nextDueTs ? Math.max(1, Math.ceil((pending.nextDueTs - Date.now()) / 60000)) : 0;
        heroSub = '还有 ' + pending.count + ' 张学习/重学中的卡片没到时间' + (waitMin ? '，最早约 ' + waitMin + ' 分钟后再来' : '') + '；到点后会自动进入今日队列。';
      } else if (Store.totalCards > 0) heroSub = '可以自由练习，或者添加新卡片。';
      else heroSub = '星卡片是一个本地优先的记忆卡应用：牌组、卡片、复习记录全部保存在当前浏览器。';
      var hero = '<section class="hero card">' +
        '<div class="hero-main">' +
          '<span class="eyebrow">' + esc(C.fmtDate(Date.now())) + ' · ' + esc(C.weekdayLabel(today)) + '</span>' +
          '<h1>' + esc(greeting()) + '，' + greetingText() + '</h1>' +
          '<p class="hero-sub">' + heroSub + '</p>' +
          '<div class="hero-actions">' +
            (Store.todayDue > 0 ? '<a class="btn btn-primary btn-lg" href="study.html?start=1">' + icon('play', 18) + ' 开始今日学习</a>' : '') +
            '<a class="btn btn-ghost" href="quiz.html">' + icon('shuffle', 16) + ' 随机抽查</a>' +
            // 「新建卡片」只保留顶栏那一个红色主按钮：hero 里再放一个同名 ghost 按钮，和顶栏红按钮上下重复
          '</div>' +
        '</div>' +
        '<div class="hero-goal">' +
          '<div class="goal-head"><span>今日目标</span><b>' + done + ' / ' + goal + '</b></div>' +
          '<div class="bar"><i style="width:' + pct + '%"></i></div>' +
          '<div class="goal-foot">' + (done >= goal ? '今日目标已完成' : '还差 ' + (goal - done) + ' 张完成今天的目标') + '</div>' +
        '</div>' +
      '</section>';

      // 只要还没有卡片就保留「三步开始」引导；否则新用户刚建完第一个牌组，引导就会消失
      var body = allCardsCount() === 0
        ? renderOnboarding() + renderKpis() + '<div class="home-grid">' + renderWeakCard() + renderMonthly() + '</div>'
        : renderKpis() +
          '<div class="home-grid">' +
            '<div class="home-col">' + renderQueueCard(queue, qLearn, qNew, qRev) + renderDeckOverview() + renderTip() + '</div>' +
            '<div class="home-col">' + renderWeakCard() + renderRecent() + renderMonthDots() + '</div>' +
          '</div>';
      return '<div class="page page-home">' + hero + body + '</div>';
    },
    onAction: function (action, el) {
      if (action === 'new-deck') {
        FUI.openDeckDialog(0, -1, function () { root.FApp.rerender(true); });
        return true;
      }
      return false;
    }
  });

  // 没有月度数据时占位用的轻量统计卡
  function renderMonthly() {
    return '<section class="card"><div class="card-head"><h2>' + icon('stats', 18) + ' 学习统计</h2><a class="link-more" href="stats.html">查看统计 ' + icon('chevronRight', 14) + '</a></div>' +
      '<div class="empty-inline">开始学习后，这里会显示你的复习热力图、正确率与到期预测。</div></section>';
  }
})(typeof window !== 'undefined' ? window : globalThis);