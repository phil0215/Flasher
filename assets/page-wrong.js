// 星卡片网页版 · 错题回顾
(function (root) {
  'use strict';
  var C = root.FCore, S = root.FScheduler, Store = root.FStore, FUI = root.FUI;
  var icon = C.icon, esc = C.esc;

  var st = { deckId: 0, sort: 'lapses', page: 1, pageSize: 15 };

  function filterDeck(list) {
    if (st.deckId <= 0) return list;
    var idset = {};
    Store.descendants(st.deckId).forEach(function (id) { idset[id] = true; });
    return list.filter(function (w) { return !!idset[w.card.deckId]; });
  }

  function allWrong() {
    var list = filterDeck(Store.weakCards(0));
    if (st.sort === 'recent') {
      // 「最近出错」按最近一次评为「重来」的时间排，不能拿之后一次评「良好」的时间来排
      list.sort(function (a, b) { return (b.lastAgainTs - a.lastAgainTs) || (b.lastTs - a.lastTs) || (b.lapses - a.lapses) || (a.card.id - b.card.id); });
    } else if (st.sort === 'elapsed') {
      list.sort(function (a, b) { return (b.lastElapsed - a.lastElapsed) || (b.lapses - a.lapses) || (a.card.id - b.card.id); });
    } else {
      list.sort(function (a, b) { return (b.lapses - a.lapses) || (b.lastTs - a.lastTs) || (a.card.id - b.card.id); });
    }
    return list;
  }

  function pausedWrong() {
    return filterDeck(Store.weakCards(0, true).filter(function (w) { return w.card.suspended === 1; }));
  }

  function paginationHtml(total, pages) {
    if (pages <= 1) return '';
    var cur = st.page;
    return '<nav class="pagination" aria-label="分页">' +
      '<button class="page-btn" type="button" data-action="wrong-page" data-page="' + (cur - 1) + '"' + (cur <= 1 ? ' disabled' : '') + ' aria-label="上一页">' + icon('chevronLeft', 15) + '</button>' +
      '<span class="page-info">第 ' + cur + ' / ' + pages + ' 页 · 共 ' + total + ' 张</span>' +
      '<button class="page-btn" type="button" data-action="wrong-page" data-page="' + (cur + 1) + '"' + (cur >= pages ? ' disabled' : '') + ' aria-label="下一页">' + icon('chevronRight', 15) + '</button></nav>';
  }

  root.FApp.registerPage('wrong', {
    title: '错题回顾',
    pickDeck: function () { return st.deckId; },
    init: function (ctx) {
      st = { deckId: FUI.validDeckId(ctx.deck), sort: ['lapses', 'recent', 'elapsed'].indexOf(ctx.sort) >= 0 ? ctx.sort : 'lapses', page: 1, pageSize: 15 };
    },
    render: function () {
      Store.refresh();
      if (st.deckId > 0 && !Store.getDeck(st.deckId)) st.deckId = 0;
      var all = allWrong();
      var paused = pausedWrong();
      var pages = Math.max(1, Math.ceil(all.length / st.pageSize));
      if (st.page > pages) st.page = pages;
      var rows = all.slice((st.page - 1) * st.pageSize, st.page * st.pageSize);
      var hardCount = all.filter(function (w) { return w.lastGrade === S.G_AGAIN; }).length;
      var sumLapses = all.reduce(function (a, w) { return a + w.lapses; }, 0);
      var maxLapses = all.reduce(function (a, w) { return Math.max(a, w.lapses); }, 0);
      var deck = st.deckId > 0 ? Store.getDeck(st.deckId) : null;
      // 错题回顾的「重练错题（N 张）」是直接开做的行动按钮：带 start=1 直接进入答题，不再落到设置页让人多点一次「开始学习」
      var practiceHref = 'study.html?mode=wrong&start=1' + (st.deckId > 0 ? '&deck=' + st.deckId : '');

      var head = '<div class="page-head">' +
        '<div><h1>' + icon('wrong', 22) + ' 错题回顾' + (deck ? ' <small>· ' + esc(deck.name) + '</small>' : '') + '</h1>' +
        '<p class="page-desc">这里汇总所有未暂停且「遗忘过」或「最近一次评为重来」的卡片，按薄弱程度排序。点击卡片查看详情与做题轨迹。</p></div>' +
        '<div class="page-actions">' +
          (deck ? '<a class="btn btn-ghost btn-sm" href="wrong.html">查看全部牌组错题</a>' : '') +
          (all.length > 0
            ? '<a class="btn btn-primary" href="' + practiceHref + '">' + icon('play', 16) + ' 重练错题（' + all.length + ' 张）</a>'
            : '<button class="btn btn-primary" type="button" disabled>' + icon('play', 16) + ' 重练错题</button>') +
        '</div>' +
      '</div>';

      // 2–4 号 KPI 都只统计在学错题（all 不含已暂停）：有已暂停错题时在说明里写明口径，避免与「全部错题」混淆
      var pausedNote = paused.length > 0 ? ' · 不含已暂停' : '';
      var tiles = [
        { label: '在学错题', value: all.length, sub: paused.length > 0 ? ('不含已暂停（全部 ' + (all.length + paused.length) + ' 张）') : '含所有子牌组', cls: all.length > 0 ? 'hot' : '' },
        { label: '最近评为「重来」', value: hardCount, sub: '最近一次评分是重来' + pausedNote, cls: '' },
        { label: '平均遗忘次数', value: all.length ? (sumLapses / all.length).toFixed(1) : '0', sub: '复习阶段 · 次 / 张' + pausedNote, cls: '' },
        { label: '最高遗忘次数', value: maxLapses, sub: '复习阶段 · 次' + pausedNote, cls: '' }
      ];
      var stats = '<section class="stat-grid stat-grid-4">' + tiles.map(function (t) {
        return '<div class="stat-tile' + (t.cls ? ' ' + t.cls : '') + '"><div class="stat-body"><span class="stat-label">' + esc(t.label) + '</span><b class="stat-value">' + esc(String(t.value)) + '</b><small class="stat-sub">' + esc(t.sub) + '</small></div></div>';
      }).join('') + '</section>';

      var toolbar = '<div class="list-toolbar card">' +
        '<span class="toolbar-title">排序</span>' +
        '<div class="chip-row">' +
          '<button class="filter-chip' + (st.sort === 'lapses' ? ' active' : '') + '" type="button" data-action="wrong-sort" data-sort="lapses" aria-pressed="' + (st.sort === 'lapses') + '">遗忘次数最多</button>' +
          '<button class="filter-chip' + (st.sort === 'recent' ? ' active' : '') + '" type="button" data-action="wrong-sort" data-sort="recent" aria-pressed="' + (st.sort === 'recent') + '">最近出错</button>' +
          '<button class="filter-chip' + (st.sort === 'elapsed' ? ' active' : '') + '" type="button" data-action="wrong-sort" data-sort="elapsed" aria-pressed="' + (st.sort === 'elapsed') + '">最近用时最长</button>' +
        '</div>' +
      '</div>';

      var pausedNotice = (all.length > 0 && paused.length > 0)
        ? '<p class="summary-pending">' + icon('pause', 15) + ' 另有 ' + paused.length + ' 张错题已暂停，未计入本页与重练。 <a class="link-btn" href="browse.html?state=suspended">查看已暂停卡片</a></p>'
        : '';
      var body;
      if (all.length === 0) {
        if (paused.length > 0) {
          body = '<div class="empty"><b>当前没有在学的错题</b><p>有 ' + paused.length + ' 张错题已暂停，不计入错题列表和重练；到卡片浏览里恢复后会重新出现在这里。</p>' +
            '<div class="empty-actions"><a class="btn btn-primary" href="browse.html?state=suspended">' + icon('pause', 16) + ' 查看已暂停卡片</a><a class="btn btn-ghost" href="study.html">' + icon('play', 16) + ' 开始学习</a></div></div>';
        } else {
          body = '<div class="empty"><b>太棒了，目前没有错题</b><p>复习时评为「重来」或曾遗忘过的卡片会自动进入这里，方便你集中重练。</p>' +
            '<div class="empty-actions"><a class="btn btn-primary" href="study.html">' + icon('play', 16) + ' 开始学习</a><a class="btn btn-ghost" href="quiz.html">' + icon('shuffle', 16) + ' 随机抽查</a></div></div>';
        }
      } else {
        body = '<div class="wrong-list">' + rows.map(function (w, i) {
          var c = w.card;
          var note = Store.getNote(c.noteId);
          var d = Store.getDeck(c.deckId);
          var vm = { stateKey: Store.cardVM(c).stateKey, stateLabel: S.stateLabel(c.state, c.suspended) };
          var rank = (st.page - 1) * st.pageSize + i + 1;
          return '<div class="wrong-row card">' +
            '<span class="wrong-rank">' + rank + '</span>' +
            '<button class="row-main" type="button" data-action="open-card" data-card="' + c.id + '">' +
              '<span class="row-front">' + esc(note ? note.front : '（笔记已丢失）') + '</span>' +
              '<span class="row-sub">' + esc(d ? d.name : '未知牌组') + (note && note.tags ? ' · ' + esc(note.tags) : '') + '</span>' +
            '</button>' +
            '<div class="row-meta">' +
              (w.lapses > 0 ? '<span class="pill lapses-pill" title="复习阶段遗忘次数">遗忘 ' + w.lapses + ' 次</span>' : '') +
              (w.lastGrade >= 0 ? FUI.gradePill(w.lastGrade) : '') +
              FUI.statePill(vm) +
              (w.lastTs > 0 ? '<span class="row-due" title="最近评分时间：' + esc(C.fmtDateTime(w.lastTs)) + '">' + esc(C.relTime(w.lastTs)) + '</span>' : '') +
              (w.lastElapsed > 0 ? '<span class="row-lapses">用时 ' + esc(C.fmtDuration(w.lastElapsed)) + '</span>' : '') +
            '</div>' +
          '</div>';
        }).join('') + '</div>' + paginationHtml(all.length, pages);
      }

      return '<div class="page page-wrong">' + head + stats + pausedNotice + (all.length > 0 ? toolbar : '') + body + '</div>';
    },
    onAction: function (action, el) {
      if (action === 'wrong-sort') { st.sort = el.getAttribute('data-sort') || 'lapses'; st.page = 1; root.FApp.rerender(true); return true; }
      if (action === 'wrong-page') {
        var p = parseInt(el.getAttribute('data-page'), 10);
        if (p >= 1) { st.page = p; root.FApp.rerender(false); if (root.scrollTo) { try { root.scrollTo(0, 0); } catch (e) {} } }
        return true;
      }
      return false;
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);