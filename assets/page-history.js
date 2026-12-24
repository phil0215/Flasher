// 星卡片网页版 · 复习记录（分页 / 搜索 / 筛选）
(function (root) {
  'use strict';
  var C = root.FCore, S = root.FScheduler, Store = root.FStore, FUI = root.FUI;
  var icon = C.icon, esc = C.esc;

  var RANGES = [['7', '近 7 天'], ['30', '近 30 天'], ['90', '近 90 天'], ['0', '全部时间']];
  var GRADES = [['', '全部评分'], ['0', '重来'], ['1', '困难'], ['2', '良好'], ['3', '轻松']];
  var SIZES = [20, 50, 100];

  var st = { deckId: 0, grade: '', range: '30', q: '', page: 1, pageSize: 20 };

  function queryPage() {
    return Store.revlogPage({
      deckId: st.deckId, grade: st.grade === '' ? undefined : Number(st.grade),
      range: Number(st.range) || 0, q: st.q, page: st.page, pageSize: st.pageSize
    });
  }

  function paginationHtml(res) {
    if (res.pages <= 1) return '';
    return '<nav class="pagination" aria-label="分页">' +
      '<button class="page-btn" type="button" data-action="history-page" data-page="' + (res.page - 1) + '"' + (res.page <= 1 ? ' disabled' : '') + ' aria-label="上一页">' + icon('chevronLeft', 15) + '</button>' +
      '<span class="page-info">第 ' + res.page + ' / ' + res.pages + ' 页</span>' +
      '<button class="page-btn" type="button" data-action="history-page" data-page="' + (res.page + 1) + '"' + (res.page >= res.pages ? ' disabled' : '') + ' aria-label="下一页">' + icon('chevronRight', 15) + '</button></nav>';
  }

  function resultsHtml() {
    var res = queryPage();
    st.page = res.page;
    var rangeLimited = st.range !== '0';
    var rangeLabel = (RANGES.filter(function (x) { return x[0] === st.range; })[0] || ['', '近 30 天'])[1];
    var hasFilter = !!(st.q || st.deckId || st.grade !== '' || st.range !== '30');
    var summary = '<div class="list-summary"><span>共 <b>' + res.total + '</b> 条记录' + (rangeLimited ? ' · ' + rangeLabel : '') + (hasFilter ? '（已筛选）' : '') + '</span>' +
      (hasFilter ? '<button class="link-btn" type="button" data-action="history-reset">' + icon('refresh', 13) + ' 重置筛选</button>' : '') + '</div>';
    if (res.total === 0) {
      var emptyTitle = rangeLimited ? rangeLabel + '没有符合条件的复习记录' : '没有符合条件的复习记录';
      var emptyDesc = hasFilter
        ? (rangeLimited ? '试试放宽时间范围、评分或清空搜索词；也可能更早的记录没有显示，可点「查看全部时间」。' : '试试放宽时间范围、评分或清空搜索词。')
        : (rangeLimited ? '当前只查看' + rangeLabel + '的记录，更早的复习记录可能还没显示。可点「查看全部时间」后再确认。' : '完成一次学习后，这里会出现每张卡片的评分记录。');
      return summary + '<div class="empty"><b>' + esc(emptyTitle) + '</b><p>' + esc(emptyDesc) + '</p>' +
        '<div class="empty-actions">' + (rangeLimited ? '<button class="btn btn-ghost" type="button" data-action="history-show-all">' + icon('clock', 16) + ' 查看全部时间</button>' : '') + (hasFilter ? '<button class="btn btn-ghost" type="button" data-action="history-reset">' + icon('refresh', 16) + ' 重置筛选</button>' : '') + '<a class="btn btn-primary" href="study.html">' + icon('play', 16) + ' 开始学习</a></div></div>';
    }
    var rows = res.rows.map(function (row) {
      var r = row.r, n = row.note;
      var next = FUI.intervalAfterText(r);
      return '<tr>' +
        '<td class="his-time">' + esc(C.fmtDateTime(r.ts)) + '</td>' +
        '<td class="his-card"><button class="link-card" type="button" data-action="open-card" data-card="' + row.card.id + '">' + esc(n ? n.front : '（笔记已丢失）') + '</button></td>' +
        '<td class="his-deck">' + esc(row.deck ? row.deck.name : '—') + '</td>' +
        '<td class="his-grade">' + FUI.gradePill(r.grade) + '</td>' +
        '<td class="his-next">' + esc(next) + '</td>' +
        '<td class="his-elapsed">' + esc(C.fmtDuration(r.elapsed)) + '</td>' +
      '</tr>';
    }).join('');
    return summary + '<div class="history-table-wrap"><table class="history-table"><thead><tr><th class="his-time">时间</th><th class="his-card">卡片</th><th class="his-deck">牌组</th><th class="his-grade">评分</th><th class="his-next">评分后间隔</th><th class="his-elapsed">用时</th></tr></thead><tbody>' + rows + '</tbody></table></div>' + paginationHtml(res);
  }

  function refreshResults() {
    var box = document.getElementById('historyResults');
    if (box) box.innerHTML = resultsHtml();
  }

  root.FApp.registerPage('history', {
    title: '复习记录',
    pickDeck: function () { return st.deckId; },
    init: function (ctx) {
      st = {
        deckId: FUI.validDeckId(ctx.deck),
        grade: ['0', '1', '2', '3'].indexOf(ctx.grade) >= 0 ? ctx.grade : '',
        range: ['7', '30', '90', '0'].indexOf(ctx.range) >= 0 ? ctx.range : '30',
        q: ctx.q || '', page: 1, pageSize: 20
      };
    },
    render: function () {
      Store.refresh();
      if (st.deckId > 0 && !Store.getDeck(st.deckId)) st.deckId = 0;
      var head = '<div class="page-head"><div><h1>' + icon('history', 22) + ' 复习记录</h1><p class="page-desc">按时间倒序查看每一次评分：评分结果、评分后的间隔与用时。点击卡片可打开详情抽屉。</p></div>' +
        '<div class="page-actions"><a class="btn btn-ghost btn-sm" href="stats.html">' + icon('stats', 15) + ' 学习统计</a><a class="btn btn-ghost btn-sm" href="settings.html">' + icon('download', 15) + ' 备份数据</a></div></div>';
      var toolbar = '<div class="browse-toolbar card">' +
        '<div class="search-box">' + icon('search', 17) +
          '<input id="historySearch" class="input search-input" type="search" placeholder="搜索卡片正面、背面或标签" value="' + esc(st.q) + '" data-history-input="q" autocomplete="off" aria-label="搜索复习记录">' +
        '</div>' +
        '<div class="browse-selects">' +
          '<select class="select select-sm" data-history="deckId" aria-label="按牌组筛选">' + FUI.deckOptions(st.deckId, { all: true }) + '</select>' +
          '<select class="select select-sm" data-history="grade" aria-label="按评分筛选">' + GRADES.map(function (g) { return '<option value="' + g[0] + '"' + (st.grade === g[0] ? ' selected' : '') + '>' + g[1] + '</option>'; }).join('') + '</select>' +
          '<select class="select select-sm" data-history="range" aria-label="时间范围">' + RANGES.map(function (r) { return '<option value="' + r[0] + '"' + (st.range === r[0] ? ' selected' : '') + '>' + r[1] + '</option>'; }).join('') + '</select>' +
          '<select class="select select-sm" data-history="pageSize" aria-label="每页条数">' + SIZES.map(function (n) { return '<option value="' + n + '"' + (st.pageSize === n ? ' selected' : '') + '>每页 ' + n + ' 条</option>'; }).join('') + '</select>' +
        '</div>' +
      '</div>';
      return '<div class="page page-history">' + head + toolbar + '<div id="historyResults" class="history-results">' + resultsHtml() + '</div></div>';
    },
    onInput: function (t) {
      if (t && t.getAttribute && t.getAttribute('data-history-input') === 'q') {
        st.q = t.value || '';
        st.page = 1;
        refreshResults();
      }
    },
    onChange: function (t) {
      var f = t && t.getAttribute ? t.getAttribute('data-history') : null;
      if (!f) return;
      if (f === 'deckId') st.deckId = parseInt(t.value, 10) || 0;
      else if (f === 'grade') st.grade = String(t.value == null ? '' : t.value);
      else if (f === 'range') st.range = String(t.value || '30');
      else if (f === 'pageSize') st.pageSize = Math.max(5, parseInt(t.value, 10) || 20);
      else return;
      st.page = 1;
      root.FApp.rerender(true);
    },
    onAction: function (action, el) {
      if (action === 'history-page') {
        var p = parseInt(el.getAttribute('data-page'), 10);
        if (p >= 1) { st.page = p; root.FApp.rerender(false); if (root.scrollTo) { try { root.scrollTo(0, 0); } catch (e) {} } }
        return true;
      }
      if (action === 'history-show-all') {
        st.range = '0'; st.page = 1;
        root.FApp.rerender(true);
        return true;
      }
      if (action === 'history-reset') {
        st.q = ''; st.deckId = 0; st.grade = ''; st.range = '30'; st.page = 1;
        root.FApp.rerender(true);
        return true;
      }
      return false;
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);