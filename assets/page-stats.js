// 星卡片网页版 · 学习统计
(function (root) {
  'use strict';
  var C = root.FCore, S = root.FScheduler, Store = root.FStore, FCharts = root.FCharts;
  var icon = C.icon, esc = C.esc;

  function dayLabel(day) {
    var d = C.dateFromDay(day);
    return (d.getMonth() + 1) + '/' + d.getDate();
  }

  function kpiTiles() {
    var st = Store.state.settings;
    var goal = Math.max(1, st.dailyGoal || 50);
    var tiles = [
      { label: '评分总次数', value: Store.totalRevs(), sub: '含新卡与复习', icon: 'history' },
      { label: '累计学习时长', value: C.fmtDuration(Store.totalElapsedSec()).replace(/\s+/g, ''), sub: '按每次评分用时汇总', icon: 'clock' },
      { label: '平均每次用时', value: Store.totalRevs() > 0 ? C.fmtDuration(Store.avgElapsedSec()).replace(/\s+/g, '') : '—', sub: '总用时 ÷ 评分次数', icon: 'zap' },
      { label: '保持率', value: Store.retention < 0 ? '—' : C.fmtPercent(Math.round(Store.retention * 100), 100), sub: '近 30 天复习阶段', icon: 'target' },
      { label: '连续打卡', value: Store.streak + ' 天', sub: '今日已学 ' + Store.todayRevDone + ' / ' + goal, icon: 'check' },
      { label: '在学卡片', value: Store.totalCards, sub: '不含已暂停（全部 ' + Store.state.cards.length + ' 张）', icon: 'cards' }
    ];
    return '<section class="stat-grid" aria-label="统计概览">' + tiles.map(function (t) {
      return '<div class="stat-tile"><span class="stat-ic">' + icon(t.icon, 16) + '</span><div class="stat-body"><span class="stat-label">' + esc(t.label) + '</span><b class="stat-value">' + esc(String(t.value)) + '</b><small class="stat-sub">' + esc(t.sub) + '</small></div></div>';
    }).join('') + '</section>';
  }

  function render30Bars() {
    var days = Store.dailyCounts(30);
    var vals = days.map(function (d) { return d.count; });
    var labels = days.map(function (d) { return dayLabel(d.day); });
    var total = vals.reduce(function (a, b) { return a + b; }, 0);
    var peak = 0, peakLabel = '';
    vals.forEach(function (v, i) { if (v > peak) { peak = v; peakLabel = labels[i]; } });
    var todayVal = vals.length ? vals[vals.length - 1] : 0;
    var aria = '近 30 天每日评分次数：共 ' + total + ' 次' + (peak > 0 ? '，单日最高 ' + peak + ' 次（' + peakLabel + '）' : '') + '，今天 ' + todayVal + ' 次';
    return '<section class="card"><div class="card-head"><h2>' + icon('stats', 18) + ' 近 30 天评分量</h2><span class="card-hint">单位：次</span></div>' +
      FCharts.bars(vals, labels, { height: 168, highlight: days.length - 1, unit: ' 次', yAxis: true, ariaLabel: aria, emptyText: '近 30 天还没有评分记录' }) +
      '</section>';
  }

  function renderHeatmap() {
    var days = Store.heatmap(182);
    return '<section class="card"><div class="card-head"><h2>' + icon('target', 18) + ' 近 26 周评分热力图</h2><span class="card-hint">按天统计评分次数</span></div>' +
      FCharts.heatmap(days, { title: '近 26 周评分热力图' }) + '</section>';
  }

  function renderGradeDonut() {
    var gc = Store.gradeCounts(30);
    var items = [
      { label: '重来', value: gc[0], color: 'var(--g-again)' },
      { label: '困难', value: gc[1], color: 'var(--g-hard)' },
      { label: '良好', value: gc[2], color: 'var(--g-good)' },
      { label: '轻松', value: gc[3], color: 'var(--g-easy)' }
    ];
    var total = gc[0] + gc[1] + gc[2] + gc[3];
    var aria = '近 30 天评分分布：共 ' + total + ' 次，' + items.map(function (it) { return it.label + ' ' + it.value + ' 次'; }).join('、');
    return '<section class="card"><div class="card-head"><h2>' + icon('target', 18) + ' 评分分布</h2><span class="card-hint">近 30 天 · 共 ' + total + ' 次</span></div>' +
      FCharts.donut(items, { size: 150, centerSub: '次评分', ariaLabel: aria }) + '</section>';
  }

  function renderStateDonut() {
    var c = Store.cardStateCounts();
    var items = [
      { label: '新卡', value: c.newCount, color: 'var(--c1)' },
      { label: '学习中', value: c.learnCount, color: 'var(--c2)' },
      { label: '重学中', value: c.relearnCount, color: 'var(--c3)' },
      { label: '年轻复习（<21 天）', value: c.young, color: 'var(--c4)' },
      { label: '成熟复习（≥21 天）', value: c.mature, color: 'var(--c5)' },
      { label: '已暂停', value: c.suspended, color: 'var(--c6)' }
    ];
    var aria = '卡片状态分布：共 ' + Store.state.cards.length + ' 张，' + items.map(function (it) { return it.label.replace(/（.*?）/g, '') + ' ' + it.value + ' 张'; }).join('、');
    return '<section class="card"><div class="card-head"><h2>' + icon('layers', 18) + ' 卡片状态分布</h2><span class="card-hint">全部卡片 · 共 ' + Store.state.cards.length + ' 张</span></div>' +
      FCharts.donut(items, { size: 150, centerSub: '张卡片', ariaLabel: aria }) + '</section>';
  }

  function renderForecast() {
    var f = Store.forecast(14);
    // 轴标签统一口径：今天 / 明天 / 后天 / +3天 … +13天（旧版后 11 格是裸数字「+3、+4…」，无单位且与前 3 格中文不统一）
    var labels = f.map(function (_, i) { return i === 0 ? '今天' : (i === 1 ? '明天' : (i === 2 ? '后天' : '+' + i + '天')); });
    var sum = f.reduce(function (a, b) { return a + b; }, 0);
    var todayCount = f.length ? f[0] : 0;
    var aria = '未来 14 天每日到期的未暂停复习卡数量（不含新卡、学习中与已暂停，今天包含已逾期卡）：共 ' + sum + ' 张，今天 ' + todayCount + ' 张';
    return '<section class="card"><div class="card-head"><h2>' + icon('clock', 18) + ' 到期预测</h2><span class="card-hint" title="只统计未暂停、当前处于复习阶段的卡片，不含新卡、学习中与已暂停；今天一栏包含已逾期的复习卡" aria-label="到期预测口径：只统计未暂停、当前处于复习阶段的卡片，不含新卡、学习中与已暂停；今天一栏包含已逾期的复习卡">仅复习卡 · 共 ' + sum + ' 张</span></div>' +
      FCharts.bars(f, labels, { height: 160, showValues: true, highlight: 0, unit: ' 张', ariaLabel: aria, emptyText: '未来 14 天没有到期的复习卡' }) +
      '</section>';
  }

  function renderIntervals() {
    var b = Store.intervalBuckets();
    var labels = ['1 天', '2–3 天', '4–7 天', '8–21 天', '≥22 天'];
    var colors = ['var(--c2)', 'var(--c3)', 'var(--c4)', 'var(--c5)', 'var(--c6)'];
    var items = b.map(function (v, i) { return { label: labels[i], value: v, color: colors[i] }; });
    var sum = b.reduce(function (a, v) { return a + v; }, 0);
    var emptyMsg = Store.totalRevs() === 0 ? '还没有评分记录'
      : (sum === 0 ? '现有评分都处于学习或重学步骤中（间隔为 0），还没有可统计的天级间隔' : '');
    return '<section class="card"><div class="card-head"><h2>' + icon('stats', 18) + ' 评分后的间隔分布</h2><span class="card-hint" title="按每次评分后的间隔统计，不含评分后仍在学习步骤、间隔为 0 的记录">含天级间隔的评分</span></div>' +
      (emptyMsg ? '<div class="chart-empty">' + esc(emptyMsg) + '</div>' : FCharts.hbars(items, { showShare: true })) + '</section>';
  }

  function renderDecks() {
    var rows = Store.deckBreakdown();
    var max = rows.reduce(function (a, r) { return Math.max(a, r.total); }, 0) || 1;
    var body;
    if (rows.length === 0) body = '<div class="chart-empty">还没有牌组</div>';
    else {
      body = '<div class="deck-stat-list">' + rows.map(function (r) {
        var pct = Math.round(r.total / max * 100);
        return '<a class="deck-stat-row" href="deck.html?id=' + r.deck.id + '">' +
          '<span class="deck-stat-name"><b>' + esc(r.deck.name) + '</b><small>' + r.total + ' 张 · 待学 ' + r.due + (r.children > 0 ? ' · ' + r.children + ' 个子牌组' : '') + '</small></span>' +
          '<span class="hbar-track"><i class="hbar-fill" style="width:' + Math.max(r.total > 0 ? 2 : 0, pct) + '%"></i></span>' +
          '<span class="hbar-val">' + r.total + '</span></a>';
      }).join('') + '</div>';
    }
    return '<section class="card"><div class="card-head"><h2>' + icon('layers', 18) + ' 各牌组卡片分布</h2><a class="link-more" href="decks.html">管理牌组 ' + icon('chevronRight', 14) + '</a></div>' + body + '</section>';
  }

  function renderElapsedBars() {
    var days = Store.dailyElapsed(14);
    var totalSec = days.reduce(function (a, d) { return a + d.seconds; }, 0);
    var vals = days.map(function (d) { return Math.round(d.seconds / 60); });
    // 用户只做了几十秒练习时，分钟取整会全是 0，不能误报“还没有学习记录”
    var useSeconds = totalSec > 0 && vals.every(function (v) { return v === 0; });
    if (useSeconds) vals = days.map(function (d) { return Math.round(d.seconds); });
    var unit = useSeconds ? ' 秒' : ' 分钟';
    var labels = days.map(function (d) { return dayLabel(d.day); });
    var peak = vals.reduce(function (a, b) { return Math.max(a, b); }, 0);
    var todayVal = vals.length ? vals[vals.length - 1] : 0;
    var aria = '近 14 天每日学习时长：总时长 ' + C.fmtDuration(totalSec) + '，单日最高 ' + peak + unit + '，今天 ' + todayVal + unit;
    return '<section class="card"><div class="card-head"><h2>' + icon('clock', 18) + ' 近 14 天学习时长</h2><span class="card-hint">单位：' + (useSeconds ? '秒' : '分钟') + '</span></div>' +
      FCharts.bars(vals, labels, { height: 150, showValues: true, highlight: days.length - 1, unit: unit, ariaLabel: aria, emptyText: totalSec === 0 ? '近 14 天还没有学习记录' : '' }) +
      '</section>';
  }

  root.FApp.registerPage('stats', {
    title: '学习统计',
    // 窗口 / 分屏 / 平板旋转改变宽度后按新宽度重排：SVG 柱图重新计算 viewBox 与刻度疏密，窄屏下坐标文字不再被压小
    rerenderOnResize: true,
    render: function () {
      Store.refresh();
      var empty = Store.totalRevs() === 0;
      var head = '<div class="page-head"><div><h1>' + icon('stats', 22) + ' 学习统计</h1><p class="page-desc">评分量、保持率、热力图、到期预测与间隔分布，全部由本机复习记录实时计算。</p></div>' +
        '<div class="page-actions"><a class="btn btn-ghost btn-sm" href="history.html">' + icon('history', 15) + ' 复习记录</a><a class="btn btn-primary btn-sm" href="study.html">' + icon('play', 15) + ' 开始学习</a></div></div>';
      var notice = empty
        ? '<section class="card tip-card"><span class="tip-ic">' + icon('info', 16) + '</span><p>还没有评分记录：完成一次学习或载入示例数据后，下面的图表才会有数据。<button class="link-btn" type="button" data-action="seed-demo">载入示例数据</button></p></section>'
        : '';
      return '<div class="page page-stats">' + head + notice + kpiTiles() +
        '<div class="stats-col">' +
          render30Bars() + renderHeatmap() +
          '<div class="two-col">' + renderGradeDonut() + renderStateDonut() + '</div>' +
          renderForecast() +
          '<div class="two-col">' + renderIntervals() + renderDecks() + '</div>' +
          renderElapsedBars() +
        '</div></div>';
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);