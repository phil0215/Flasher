// 星卡片网页版 · 卡片浏览（搜索 / 筛选 / 排序 / 分页 / 批量操作 / 详情抽屉）
(function (root) {
  'use strict';
  var C = root.FCore, S = root.FScheduler, Store = root.FStore, FUI = root.FUI;
  var icon = C.icon, esc = C.esc;

  var STATES = [
    { k: 'all', label: '全部' }, { k: 'new', label: '新卡' }, { k: 'learn', label: '学习中' }, { k: 'relearn', label: '重学中' },
    { k: 'review', label: '复习中' }, { k: 'due', label: '今日到期' }, { k: 'wrong', label: '错题' }, { k: 'marked', label: '已星标' }, { k: 'suspended', label: '已暂停' }
  ];
  var SORTS = [['created', '创建时间'], ['due', '到期时间'], ['ease', '难度系数'], ['interval', '当前间隔'], ['lapses', '遗忘次数'], ['state', '状态'], ['front', '正面文字']];
  var PAGE_SIZES = [20, 50, 100];

  var st = { q: '', deckId: 0, state: 'all', tag: '', sort: 'created', desc: true, page: 1, pageSize: 20, selected: {} };

  function filtered() {
    return Store.browse({ q: st.q, deckId: st.deckId, state: st.state, tag: st.tag, sort: st.sort, desc: st.desc, needLastGrade: st.state === 'wrong' });
  }

  function selectedIds() {
    return Object.keys(st.selected).map(Number).filter(function (id) { return !!Store.getCard(id); });
  }

  function pageRows(all) {
    return all.slice((st.page - 1) * st.pageSize, st.page * st.pageSize);
  }

  function paginationHtml(total, pages) {
    if (pages <= 1) return '';
    var cur = st.page;
    var nums = [];
    var add = function (p) { if (nums.indexOf(p) < 0 && p >= 1 && p <= pages) nums.push(p); };
    add(1); add(2);
    for (var p = cur - 1; p <= cur + 1; p++) add(p);
    add(pages - 1); add(pages);
    nums.sort(function (a, b) { return a - b; });
    var parts = [], prev = 0;
    nums.forEach(function (n) {
      if (n - prev > 1) parts.push('<span class="page-gap">…</span>');
      parts.push('<button class="page-btn' + (n === cur ? ' active' : '') + '" type="button" data-action="browse-page" data-page="' + n + '"' + (n === cur ? ' aria-current="page"' : '') + '>' + n + '</button>');
      prev = n;
    });
    return '<nav class="pagination" aria-label="分页">' +
      '<button class="page-btn" type="button" data-action="browse-page" data-page="' + (cur - 1) + '"' + (cur <= 1 ? ' disabled' : '') + ' aria-label="上一页">' + icon('chevronLeft', 15) + '</button>' +
      parts.join('') +
      '<button class="page-btn" type="button" data-action="browse-page" data-page="' + (cur + 1) + '"' + (cur >= pages ? ' disabled' : '') + ' aria-label="下一页">' + icon('chevronRight', 15) + '</button>' +
      '<span class="page-info">第 ' + cur + ' / ' + pages + ' 页 · 共 ' + total + ' 张</span></nav>';
  }

  function resultsHtml() {
    var all = filtered();
    var pages = Math.max(1, Math.ceil(all.length / st.pageSize));
    if (st.page > pages) st.page = pages;
    if (st.page < 1) st.page = 1;
    var rows = pageRows(all);
    var selCount = selectedIds().length;
    var hasFilter = !!(st.q || st.deckId || st.state !== 'all' || st.tag);
    var summary = '<div class="list-summary"><span>共 <b>' + all.length + '</b> 张卡片' + (selCount ? ' · 已选 <b>' + selCount + '</b> 张' : '') + '</span>' +
      '<span class="list-summary-actions">' +
        // 「选择本页」必须放在批量栏外面：批量栏只有在已选卡片后才显示，把全选入口藏进去会出现“先勾一张才看见全选”的死循环
        (rows.length > 0 ? '<button class="link-btn" type="button" data-action="browse-select-page">' + icon('check', 13) + ' 选择本页</button>' : '') +
        (hasFilter ? '<button class="link-btn" type="button" data-action="browse-reset">' + icon('refresh', 13) + ' 清空筛选</button>' : '') +
      '</span></div>';
    if (rows.length === 0) {
      return summary + '<div class="empty"><b>' + (hasFilter ? '没有符合条件的卡片' : '还没有卡片') + '</b><p>' + (hasFilter ? '试试修改搜索词、标签或筛选条件。' : '新建第一张卡片，或者先载入示例数据体验。') + '</p>' +
        '<div class="empty-actions">' +
          (hasFilter ? '<button class="btn btn-ghost" type="button" data-action="browse-reset">' + icon('refresh', 16) + ' 清空筛选条件</button>' : '') +
          '<button class="btn btn-primary" type="button" data-action="new-note">' + icon('plus', 16) + ' 新建卡片</button>' +
          (!hasFilter ? '<button class="btn btn-ghost" type="button" data-action="seed-demo">' + icon('sparkle', 16) + ' 载入示例数据</button>' : '') +
        '</div></div>';
    }
    var list = '<div class="card-list">' + rows.map(function (row) {
      var c = row.card, n = row.note;
      var deck = Store.getDeck(c.deckId);
      var vm = { stateKey: row.stateKey, stateLabel: S.stateLabel(c.state, c.suspended) };
      var checked = !!st.selected[c.id];
      return '<div class="card-row' + (checked ? ' selected' : '') + '" data-row="' + c.id + '">' +
        '<label class="row-check-hit"><input type="checkbox" class="row-check" data-action="browse-check" data-id="' + c.id + '"' + (checked ? ' checked' : '') + ' aria-label="选择卡片：' + esc(String((n && n.front) || '').slice(0, 40) || ('#' + c.id)) + '"></label>' +
        '<button class="row-main" type="button" data-action="open-card" data-card="' + c.id + '">' +
          '<span class="row-front">' + esc(n ? n.front : '（笔记已丢失）') + '</span>' +
          '<span class="row-sub">' + esc(deck ? deck.name : '未知牌组') + (n && n.tags ? ' · ' + esc(n.tags) : '') + '</span>' +
        '</button>' +
        '<div class="row-meta">' + FUI.statePill(vm) +
          (Store.isMarked(c.id) ? '<span class="star-flag" role="img" aria-label="已星标" title="已星标">' + icon('star', 13) + '</span>' : '') +
          '<span class="row-due">' + esc(S.dueLabel(c)) + '</span>' +
          (c.lapses > 0 ? '<span class="row-lapses" title="复习阶段遗忘次数">遗忘 ' + c.lapses + '</span>' : '') +
        '</div>' +
      '</div>';
    }).join('') + '</div>';
    return summary + list + paginationHtml(all.length, pages);
  }

  function refreshResults() {
    var box = document.getElementById('browseResults');
    if (box) box.innerHTML = resultsHtml();
  }

  // 搜索时只刷新结果区以保留输入框焦点，但批量栏在结果区外，选择被清空时要同步隐藏与计数
  function refreshBulkBar() {
    var bar = document.querySelector('.bulk-bar');
    if (!bar) return;
    var n = selectedIds().length;
    bar.classList.toggle('show', n > 0);
    var b = bar.querySelector('.bulk-info b');
    if (b) b.textContent = n;
  }

  // 抽屉里编辑移动/暂停/删除卡片后，当前筛选结果可能已不包含它；把隐藏卡片从选择里剔除，防止批量误删
  function pruneSelection() {
    var allowed = {};
    filtered().forEach(function (row) { allowed[row.card.id] = true; });
    Object.keys(st.selected).forEach(function (id) {
      if (!allowed[Number(id)]) delete st.selected[Number(id)];
    });
  }

  function openBulkMove() {
    Store.syncBeforeWrite();
    var ids = selectedIds();
    if (ids.length === 0) return;
    var first = Store.getCard(ids[0]);
    var cur = first && Store.getDeck(first.deckId) ? first.deckId : FUI.defaultDeckId();
    C.openModal(
      // 用 form 包起来：鼠标点「移动」或键盘在目标牌组下拉框里按回车都会走到同一个提交路径
      '<form data-form="action" data-submit-action="browse-bulk-move-ok" novalidate>' +
      '<div class="modal-head"><h2>移动 ' + ids.length + ' 张卡片</h2><button class="icon-btn" type="button" data-modal-close aria-label="关闭">' + icon('x') + '</button></div>' +
      '<div class="modal-body"><div class="field"><label for="bulkMoveSelect">目标牌组</label><select id="bulkMoveSelect" class="select" data-autofocus>' + FUI.deckOptions(cur) + '</select></div>' +
      '<p class="hint">移动只改变卡片所属牌组，不改变复习进度。</p></div>' +
      '<div class="modal-foot"><button class="btn btn-ghost" type="button" data-modal-close>取消</button><button class="btn btn-primary" type="submit" data-primary-submit>移动</button></div>' +
      '</form>',
      { small: true }
    );
  }

  function bulkDelete() {
    var ids = selectedIds();
    if (ids.length === 0) return;
    C.openConfirm({
      title: '删除 ' + ids.length + ' 张卡片',
      message: '将同时删除对应的笔记与复习记录，无法恢复。',
      okText: '删除', danger: true,
      onOk: function () {
        var removed = Store.deleteCards(ids);
        var saved = Store.lastPersistOk !== false;
        st.selected = {};
        if (removed > 0) C.toastSaved(saved, '已删除 ' + removed + ' 张卡片', '已从当前页面删除 ' + removed + ' 张卡片，但写入本机存储失败，刷新后会恢复；请先导出备份');
        else C.toast('所选卡片已在其他标签页被删除', 'err');
        root.FApp.rerender(true);
      }
    });
  }

  root.FApp.registerPage('browse', {
    title: '卡片浏览',
    // 卡片浏览页自己右上角已有主按钮「新建卡片」，再叠一个顶栏同名红按钮就是两个一模一样的 CTA 上下挨着
    hideNew: true,
    pickDeck: function () { return st.deckId > 0 ? st.deckId : 0; },
    init: function (ctx) {
      st = {
        q: ctx.q || '', deckId: FUI.validDeckId(ctx.deck), state: ctx.state || 'all', tag: ctx.tag || '',
        sort: 'created', desc: true, page: 1, pageSize: 20, selected: {}
      };
      if (!STATES.some(function (s) { return s.k === st.state; })) st.state = 'all';
    },
    render: function () {
      Store.refresh();
      // 筛选中的牌组被其他标签页删除后，下拉会回落显示“全部牌组”，筛选状态必须同步归零，不能拿已删 ID 继续筛出 0 张
      if (st.deckId > 0 && !Store.getDeck(st.deckId)) { st.deckId = 0; st.selected = {}; }
      pruneSelection();
      var tags = Store.tagList();
      var selCount = selectedIds().length;
      var toolbar = '<div class="browse-toolbar card">' +
        '<div class="search-box">' + icon('search', 17) +
          '<input id="browseSearch" class="input search-input" type="search" placeholder="搜索正面、背面或标签（空格分隔多个关键词）" value="' + esc(st.q) + '" data-browse-input="q" autocomplete="off" aria-label="搜索卡片">' +
        '</div>' +
        '<div class="browse-selects">' +
          '<select class="select select-sm" data-browse="deckId" aria-label="按牌组筛选">' + FUI.deckOptions(st.deckId, { all: true }) + '</select>' +
          '<select class="select select-sm" data-browse="tag" aria-label="按标签筛选"><option value="">全部标签</option>' +
            tags.map(function (t) { return '<option value="' + esc(t.tag) + '"' + (st.tag === t.tag ? ' selected' : '') + '>#' + esc(t.tag) + '（' + t.count + '）</option>'; }).join('') +
            (st.tag && tags.every(function (t) { return t.tag !== st.tag; }) ? '<option value="' + esc(st.tag) + '" selected>#' + esc(st.tag) + '</option>' : '') +
          '</select>' +
          '<select class="select select-sm" data-browse="sort" aria-label="排序方式">' +
            SORTS.map(function (s) { return '<option value="' + s[0] + '"' + (st.sort === s[0] ? ' selected' : '') + '>' + s[1] + '</option>'; }).join('') +
          '</select>' +
          '<button class="btn btn-ghost btn-sm" type="button" data-action="browse-dir" title="切换升序 / 降序">' + icon(st.desc ? 'chevronDown' : 'chevronUp', 15) + (st.desc ? ' 降序' : ' 升序') + '</button>' +
          '<select class="select select-sm" data-browse="pageSize" aria-label="每页数量">' + PAGE_SIZES.map(function (n) { return '<option value="' + n + '"' + (st.pageSize === n ? ' selected' : '') + '>每页 ' + n + ' 张</option>'; }).join('') + '</select>' +
        '</div>' +
        '<div class="chip-row" role="group" aria-label="按状态筛选">' + STATES.map(function (s) {
          return '<button class="filter-chip' + (st.state === s.k ? ' active' : '') + '" type="button" data-action="browse-state" data-state="' + s.k + '" aria-pressed="' + (st.state === s.k) + '">' + s.label + '</button>';
        }).join('') + '</div>' +
      '</div>';
      var bulk = '<div class="bulk-bar' + (selCount > 0 ? ' show' : '') + '">' +
        '<span class="bulk-info">已选 <b>' + selCount + '</b> 张</span>' +
        '<button class="btn btn-ghost btn-sm" type="button" data-action="browse-clear-selection">清空选择</button>' +
        '<span class="bulk-spacer"></span>' +
        '<button class="btn btn-ghost btn-sm" type="button" data-action="browse-bulk-move">' + icon('folder', 14) + ' 移动到牌组</button>' +
        '<button class="btn btn-ghost btn-sm" type="button" data-action="browse-bulk-suspend">' + icon('pause', 14) + ' 暂停</button>' +
        '<button class="btn btn-ghost btn-sm" type="button" data-action="browse-bulk-resume">' + icon('play', 14) + ' 恢复</button>' +
        '<button class="btn btn-danger-ghost btn-sm" type="button" data-action="browse-bulk-delete">' + icon('trash', 14) + ' 删除</button>' +
      '</div>';
      return '<div class="page page-browse">' +
        '<div class="page-head"><div><h1>' + icon('cards', 22) + ' 卡片浏览</h1><p class="page-desc">搜索、筛选和批量管理所有卡片；点击卡片打开详情抽屉，查看做题轨迹或编辑内容。</p></div>' +
        '<div class="page-actions"><button class="btn btn-primary" type="button" data-action="new-note">' + icon('plus', 16) + ' 新建卡片</button></div></div>' +
        toolbar + bulk +
        '<div id="browseResults" class="browse-results">' + resultsHtml() + '</div>' +
        '</div>';
    },
    onInput: function (t) {
      if (t && t.getAttribute && t.getAttribute('data-browse-input') === 'q') {
        var qNext = t.value || '';
        if (qNext !== st.q) {
          st.selected = {};
          refreshBulkBar();
        }
        st.q = qNext;
        st.page = 1;
        refreshResults();
      }
    },
    onChange: function (t) {
      var f = t && t.getAttribute ? t.getAttribute('data-browse') : null;
      if (!f) return;
      if (f === 'deckId') { st.deckId = parseInt(t.value, 10) || 0; st.selected = {}; }
      else if (f === 'tag') { st.tag = t.value || ''; st.selected = {}; }
      else if (f === 'sort') st.sort = t.value || 'created';
      else if (f === 'pageSize') st.pageSize = Math.max(5, parseInt(t.value, 10) || 20);
      else return;
      st.page = 1;
      root.FApp.rerender(true);
    },
    onAction: function (action, el) {
      if (action === 'browse-state') { st.state = el.getAttribute('data-state') || 'all'; st.selected = {}; st.page = 1; root.FApp.rerender(true); return true; }
      if (action === 'browse-dir') { st.desc = !st.desc; st.page = 1; root.FApp.rerender(true); return true; }
      if (action === 'browse-page') {
        var p = parseInt(el.getAttribute('data-page'), 10);
        if (p >= 1) { st.page = p; root.FApp.rerender(false); if (root.scrollTo) { try { root.scrollTo(0, 0); } catch (e) {} } }
        return true;
      }
      if (action === 'browse-clear-q') { st.q = ''; st.selected = {}; st.page = 1; root.FApp.rerender(true); return true; }
      if (action === 'browse-reset') { st.q = ''; st.deckId = 0; st.state = 'all'; st.tag = ''; st.selected = {}; st.page = 1; root.FApp.rerender(true); return true; }
      if (action === 'browse-check') {
        var id = parseInt(el.getAttribute('data-id'), 10) || 0;
        if (id > 0) {
          var on = (el.checked !== undefined) ? !!el.checked : !st.selected[id];
          if (on) st.selected[id] = true; else delete st.selected[id];
          root.FApp.rerender(true);
        }
        return true;
      }
      if (action === 'browse-select-page') {
        pageRows(filtered()).forEach(function (row) { st.selected[row.card.id] = true; });
        root.FApp.rerender(true);
        return true;
      }
      if (action === 'browse-clear-selection') { st.selected = {}; root.FApp.rerender(true); return true; }
      if (action === 'browse-bulk-move') { openBulkMove(); return true; }
      if (action === 'browse-bulk-move-ok') {
        Store.syncBeforeWrite();
        var sel = document.getElementById('bulkMoveSelect');
        var target = sel ? (parseInt(sel.value, 10) || 0) : 0;
        var ids = selectedIds();
        var deck = Store.getDeck(target);
        if (ids.length === 0) {
          C.closeModal();
          C.toast('所选卡片已在其他标签页被删除', 'err');
          root.FApp.rerender(true);
          return true;
        }
        if (!deck) {
          // 目标牌组已被另一标签页删除：刷新下拉让用户重选，不能拿已删 ID 移动后误报“无需移动”
          if (sel) sel.innerHTML = FUI.deckOptions(FUI.defaultDeckId());
          C.toast('目标牌组已在其他标签页被删除，请重新选择', 'err');
          return true;
        }
        var moved = Store.moveCards(ids, target);
        C.closeModal();
        if (moved > 0) {
          var movedSaved = Store.lastPersistOk !== false;
          st.selected = {};
          C.toastSaved(movedSaved, '已移动 ' + moved + ' 张卡片到「' + deck.name + '」', '已移动 ' + moved + ' 张卡片，但写入本机存储失败，刷新后会回到原牌组；请先导出备份');
        } else {
          // 没有任何变化时不清空选择，避免用户刚选好的卡片被白白取消
          C.toast('所选卡片已经在「' + deck.name + '」中，无需移动');
        }
        root.FApp.rerender(true);
        return true;
      }
      if (action === 'browse-bulk-suspend') {
        var ids2 = selectedIds(); if (ids2.length === 0) return true;
        var paused = Store.suspendCards(ids2, true);
        if (paused > 0) {
          var pausedSaved = Store.lastPersistOk !== false;
          st.selected = {};
          C.toastSaved(pausedSaved, '已暂停 ' + paused + ' 张卡片', '已暂停 ' + paused + ' 张卡片，但写入本机存储失败，刷新后会恢复学习；请先导出备份');
        } else {
          C.toast('所选卡片已经是暂停状态');
        }
        root.FApp.rerender(true);
        return true;
      }
      if (action === 'browse-bulk-resume') {
        var ids3 = selectedIds(); if (ids3.length === 0) return true;
        var resumed = Store.suspendCards(ids3, false);
        if (resumed > 0) {
          var resumedSaved = Store.lastPersistOk !== false;
          st.selected = {};
          C.toastSaved(resumedSaved, '已恢复 ' + resumed + ' 张卡片', '已恢复 ' + resumed + ' 张卡片，但写入本机存储失败，刷新后会回到暂停状态；请先导出备份');
        } else {
          C.toast('所选卡片已经在学习队列中');
        }
        root.FApp.rerender(true);
        return true;
      }
      if (action === 'browse-bulk-delete') { bulkDelete(); return true; }
      return false;
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);