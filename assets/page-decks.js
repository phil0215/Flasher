// 星卡片网页版 · 牌组列表
(function (root) {
  'use strict';
  var C = root.FCore, Store = root.FStore, FUI = root.FUI;
  var icon = C.icon, esc = C.esc;

  function renderRows(rows) {
    return rows.map(function (r) {
      var d = r.deck;
      var vm = Store.getVM(d.id) || { total: 0, due: 0, dueNew: 0, dueRev: 0, dueLearn: 0 };
      var kids = Store.childrenOf(d.id).length;
      return '<div class="deck-row" style="--indent:' + r.depth + '">' +
        '<div class="deck-row-main">' +
          '<span class="deck-ic" aria-hidden="true">' + icon(kids > 0 ? 'folder' : 'layers', 18) + '</span>' +
          '<a class="deck-name" href="deck.html?id=' + d.id + '"><b>' + esc(d.name) + '</b>' +
            '<small>每日新卡 ' + d.newPerDay + ' · 每日复习 ' + d.revPerDay + ' · 步骤 ' + esc(d.steps.join(' / ')) + ' 分钟' + (kids > 0 ? ' · ' + kids + ' 个子牌组' : '') + '</small></a>' +
          '<div class="deck-nums">' +
            '<span class="num' + (vm.due > 0 ? ' hot' : '') + '"><b>' + vm.due + '</b><small>待学</small></span>' +
            '<span class="num"><b>' + vm.totalAll + '</b><small>全部卡片</small></span>' +
          '</div>' +
          '<div class="deck-row-actions">' +
            '<button class="icon-btn" type="button" data-action="new-deck" data-parent="' + d.id + '" title="新建子牌组" aria-label="在「' + esc(d.name) + '」下新建子牌组">' + icon('plus', 16) + '</button>' +
            '<button class="icon-btn" type="button" data-action="edit-deck" data-id="' + d.id + '" title="编辑牌组" aria-label="编辑「' + esc(d.name) + '」">' + icon('edit', 16) + '</button>' +
            '<button class="icon-btn danger" type="button" data-action="delete-deck" data-id="' + d.id + '" title="删除牌组" aria-label="删除「' + esc(d.name) + '」">' + icon('trash', 16) + '</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  var pendingDeleted = '';

  function deleteDeck(id) {
    var d = Store.getDeck(id);
    if (!d) return;
    if (Store.state.decks.length <= 1) { C.toast('至少保留一个牌组', 'err'); return; }
    var counts = Store.stateCountsFor(id);
    var directKids = Store.childrenOf(id).length;
    var kids = Store.descendants(id).length - 1;
    var subCopy = '';
    if (kids > 0) {
      subCopy = directKids === kids ? '及其 ' + kids + ' 个子牌组'
        : '及其全部下级牌组（' + directKids + ' 个直接子牌组、' + (kids - directKids) + ' 个更深层牌组）';
    }
    C.openConfirm({
      title: '删除牌组「' + d.name + '」',
      message: '将同时删除该牌组' + subCopy + '下的 ' + counts.total + ' 张卡片（含笔记与复习记录），无法恢复。',
      okText: '删除', danger: true,
      onOk: function () {
        Store.deleteDeck(id);
        var saved = Store.lastPersistOk !== false;
        C.toastSaved(saved, '已删除牌组「' + d.name + '」', '牌组已在当前页面删除，但写入本机存储失败，刷新后会恢复；请先导出备份');
        root.FApp.rerender(true);
      }
    });
  }

  root.FApp.registerPage('decks', {
    title: '牌组',
    init: function (ctx) {
      pendingDeleted = (ctx && ctx.deleted) ? String(ctx.deleted) : '';
      // 提醒只展示一次：清掉地址栏的 ?deleted=…，刷新页面不再重复弹「已删除牌组」
      if (pendingDeleted && root.history && root.history.replaceState) {
        try { root.history.replaceState(null, '', root.location.pathname); } catch (e) {}
      }
    },
    render: function () {
      Store.refresh();
      if (pendingDeleted) {
        var deletedName = pendingDeleted;
        pendingDeleted = '';
        C.toast('已删除牌组「' + deletedName + '」', 'ok');
      }
      var rows = Store.deckRows();
      var rootCount = rows.filter(function (r) { return r.depth === 0; }).length;
      var st = Store.state.settings;
      var tiles = [
        { label: '全部牌组', value: rows.length, sub: '顶层 ' + rootCount + ' 个' },
        { label: '在学卡片', value: Store.totalCards, sub: '不含已暂停（全部 ' + Store.state.cards.length + ' 张）' },
        { label: '今日待学', value: Store.todayDue, sub: '学习 + 新卡 + 复习' },
        { label: '默认新卡 / 复习', value: st.defaultNewPerDay + ' / ' + st.defaultRevPerDay, sub: '新建牌组时的默认值' }
      ];
      var head = '<div class="page-head">' +
        '<div><h1>' + icon('layers', 22) + ' 牌组</h1><p class="page-desc">牌组是卡片的分组容器，支持多层嵌套。子牌组会合并进父牌组的学习队列，父子的每日上限分别生效。</p></div>' +
        '<div class="page-actions">' +
          '<button class="btn btn-ghost btn-sm" type="button" data-action="seed-demo">' + icon('sparkle', 15) + ' 载入示例</button>' +
          '<button class="btn btn-primary" type="button" data-action="new-deck">' + icon('plus', 16) + ' 新建牌组</button>' +
        '</div>' +
      '</div>';
      var stats = '<section class="stat-grid stat-grid-4">' + tiles.map(function (t) {
        return '<div class="stat-tile"><div class="stat-body"><span class="stat-label">' + esc(t.label) + '</span><b class="stat-value">' + esc(String(t.value)) + '</b><small class="stat-sub">' + esc(t.sub) + '</small></div></div>';
      }).join('') + '</section>';
      var list;
      if (rows.length === 0) {
        list = '<div class="empty"><b>还没有牌组</b><p>牌组是组织卡片的基本单位，例如「SAT 高频词」「英语语法」「数学公式」。</p><button class="btn btn-primary" type="button" data-action="new-deck">' + icon('plus', 16) + ' 新建第一个牌组</button></div>';
      } else {
        list = '<section class="card deck-list-card"><div class="card-head"><h2>全部牌组</h2><span class="count-badge">' + rows.length + '</span></div>' +
          '<div class="deck-tree">' + renderRows(rows) + '</div></section>' +
          '<p class="list-footnote">提示：点击牌组名称进入牌组详情，可以开始学习、查看薄弱卡片和最近复习记录。</p>';
      }
      return '<div class="page page-decks">' + head + stats + list + '</div>';
    },
    onAction: function (action, el) {
      if (action === 'new-deck') {
        var parent = parseInt(el.getAttribute('data-parent'), 10);
        if (!(parent > 0)) parent = -1;
        FUI.openDeckDialog(0, parent, function () { root.FApp.rerender(true); });
        return true;
      }
      if (action === 'edit-deck') {
        var id = parseInt(el.getAttribute('data-id'), 10) || 0;
        if (id > 0) FUI.openDeckDialog(id, undefined, function () { root.FApp.rerender(true); });
        return true;
      }
      if (action === 'delete-deck') {
        deleteDeck(parseInt(el.getAttribute('data-id'), 10) || 0);
        return true;
      }
      return false;
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);