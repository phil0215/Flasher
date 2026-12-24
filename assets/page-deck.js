// 星卡片网页版 · 牌组详情
(function (root) {
  'use strict';
  var C = root.FCore, S = root.FScheduler, Store = root.FStore, FUI = root.FUI;
  var icon = C.icon, esc = C.esc;

  function deckIdFrom(ctx) {
    return parseInt(ctx && ctx.id, 10) || 0;
  }

  function chainHtml(deck) {
    var parts = [], cur = deck, guard = 0;
    while (cur && guard < 16) { parts.unshift(cur); cur = cur.parentId > 0 ? Store.getDeck(cur.parentId) : null; guard++; }
    // 面包屑从「全部牌组」起头：顶层牌组不会再出现「小字牌组名 + 大标题牌组名」重复两遍
    return '<a href="decks.html">全部牌组</a><span class="crumb-sep">›</span>' + parts.map(function (d, i) {
      if (i === parts.length - 1) return '<span>' + esc(d.name) + '</span>';
      return '<a href="deck.html?id=' + d.id + '">' + esc(d.name) + '</a><span class="crumb-sep">›</span>';
    }).join('');
  }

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
        if (!saved) {
          C.toast('牌组已在当前页面删除，但写入本机存储失败，刷新后会恢复；请先导出备份', 'err');
          root.FApp.rerender(true);
          return;
        }
        // 跳转到牌组列表后由列表页弹出「已删除牌组」提示；在跳转前 toast 会随当前页面卸载而看不见
        // 用 replace 而不是 href：浏览器后退时不该回到刚刚已删除的详情页（bfcache 恢复旧 DOM 还会显示已删牌组）
        var target = 'decks.html?deleted=' + encodeURIComponent(d.name);
        if (root.location.replace) root.location.replace(target);
        else root.location.href = target;
      }
    });
  }

  function renderNotFound() {
    // 找不到牌组时整页只有空状态，标题必须是 h1，否则屏幕阅读器和 axe 判定页面无一级标题
    return '<div class="empty"><h1 class="empty-title">找不到这个牌组</h1><p>它可能已被删除，或者链接里的编号不正确。</p><a class="btn btn-primary" href="decks.html">' + icon('layers', 16) + ' 返回牌组列表</a></div>';
  }

  root.FApp.registerPage('deck', {
    title: '牌组详情',
    // 页面右上角已有归属本牌组的「新建卡片」，顶栏再挂一个同名红按钮就是两个一样的 CTA 上下挨着（与卡片浏览页同一处理）
    hideNew: true,
    pickDeck: function (ctx) { return deckIdFrom(ctx); },
    render: function (ctx) {
      Store.refresh();
      var id = deckIdFrom(ctx);
      var d = Store.getDeck(id);
      if (!d) return '<div class="page page-deck">' + renderNotFound() + '</div>';
      var vm = Store.getVM(id) || { total: 0, due: 0, dueNew: 0, dueRev: 0, dueLearn: 0 };
      var counts = Store.stateCountsFor(id);
      var kids = Store.childrenOf(id);
      var queue = Store.buildQueue(id, { mode: 'due' });
      var minEasy = d.graduateInterval + 2;
      var easyText = d.easyInterval < minEasy
        ? '轻松间隔 ' + d.easyInterval + ' 天（低于毕业 +2，实际按 ' + minEasy + ' 天执行，建议编辑修正）'
        : '轻松间隔 ' + d.easyInterval + ' 天';

      var head = '<div class="page-head">' +
        '<div>' +
          '<nav class="sub-crumb" aria-label="牌组层级">' + chainHtml(d) + '</nav>' +
          '<h1>' + icon('layers', 22) + ' ' + esc(d.name) + '</h1>' +
          '<p class="page-desc">每日新卡 ' + d.newPerDay + ' 张 · 每日复习上限 ' + d.revPerDay + ' 张 · 学习步骤 ' + esc(d.steps.join(' / ')) + ' 分钟 · 毕业间隔 ' + d.graduateInterval + ' 天 · ' + esc(easyText) + '</p>' +
        '</div>' +
        '<div class="page-actions">' +
          '<button class="btn btn-ghost btn-sm" type="button" data-action="new-card-in-deck" data-deck="' + id + '">' + icon('plus', 15) + ' 新建卡片</button>' +
          '<button class="btn btn-ghost btn-sm" type="button" data-action="edit-deck" data-id="' + id + '">' + icon('edit', 15) + ' 编辑牌组</button>' +
          '<button class="btn btn-ghost btn-sm" type="button" data-action="new-deck" data-parent="' + id + '">' + icon('folder', 15) + ' 新建子牌组</button>' +
          '<button class="btn btn-danger-ghost btn-sm" type="button" data-action="delete-deck" data-id="' + id + '">' + icon('trash', 15) + ' 删除</button>' +
          '<a class="btn btn-primary" href="study.html?deck=' + id + '&start=1">' + icon('play', 16) + ' 开始学习</a>' +
        '</div>' +
      '</div>';

      var cardParts = '新卡 ' + counts.newCount + ' · 学习中 ' + counts.learnCount + ' · 重学中 ' + counts.relearnCount + ' · 复习 ' + (counts.young + counts.mature);
      if (counts.suspended > 0) cardParts += ' · 暂停 ' + counts.suspended;
      var tiles = [
        { label: '待学', value: vm.due, sub: '学习/重学 ' + vm.dueLearn + ' · 复习 ' + vm.dueRev + ' · 新卡 ' + vm.dueNew, cls: 'hot' },
        { label: '全部卡片', value: counts.total, sub: cardParts, cls: '' },
        { label: '复习中', value: counts.young + counts.mature, sub: '年轻 ' + counts.young + ' · 成熟 ' + counts.mature, cls: '' },
        { label: '已暂停', value: counts.suspended, sub: '可在卡片浏览里恢复', cls: '' }
      ];
      var stats = '<section class="stat-grid stat-grid-4">' + tiles.map(function (t) {
        return '<div class="stat-tile' + (t.cls ? ' ' + t.cls : '') + '"><div class="stat-body"><span class="stat-label">' + esc(t.label) + '</span><b class="stat-value">' + t.value + '</b><small class="stat-sub">' + esc(t.sub) + '</small></div></div>';
      }).join('') + '</section>';

      // 快捷入口
      var quick = '<section class="quick-row">' +
        '<a class="quick-link" href="study.html?deck=' + id + '&start=1">' + icon('play', 18) + '<span><b>开始学习</b><small>今日可学 ' + queue.length + ' 张</small></span></a>' +
        '<a class="quick-link" href="study.html?deck=' + id + '&mode=cram">' + icon('zap', 18) + '<span><b>专项练习</b><small>只练复习卡，不改调度</small></span></a>' +
        '<a class="quick-link" href="quiz.html?deck=' + id + '">' + icon('shuffle', 18) + '<span><b>随机抽查</b><small>自测对错，给出正确率</small></span></a>' +
        '<a class="quick-link" href="browse.html?deck=' + id + '">' + icon('cards', 18) + '<span><b>浏览卡片</b><small>共 ' + counts.total + ' 张</small></span></a>' +
        '<a class="quick-link" href="wrong.html?deck=' + id + '">' + icon('wrong', 18) + '<span><b>错题回顾</b><small>遗忘过或最近评为重来</small></span></a>' +
        '<a class="quick-link" href="history.html?deck=' + id + '">' + icon('history', 18) + '<span><b>复习记录</b><small>筛选该牌组的复习历史</small></span></a>' +
      '</section>';

      // 子牌组
      var subHtml = '';
      if (kids.length > 0) {
        subHtml = '<section class="card"><div class="card-head"><h2>' + icon('folder', 18) + ' 子牌组</h2><span class="count-badge">' + kids.length + '</span></div><div class="subdeck-grid">' +
          kids.map(function (k) {
            var kv = Store.getVM(k.id) || { total: 0, totalAll: 0, due: 0 };
            return '<a class="subdeck" href="deck.html?id=' + k.id + '"><b>' + esc(k.name) + '</b><small>' + kv.totalAll + ' 张' + (kv.due > 0 ? ' · 待学 ' + kv.due : '') + '</small></a>';
          }).join('') + '</div></section>';
      }

      // 最近复习
      var recent = Store.deckRecentRev(id, 8);
      var recentHtml = '<section class="card"><div class="card-head"><h2>' + icon('history', 18) + ' 最近复习</h2><a class="link-more" href="history.html?deck=' + id + '">全部记录 ' + icon('chevronRight', 14) + '</a></div>' +
        (recent.length === 0
          ? '<div class="empty-inline">这个牌组还没有复习记录。</div>'
          : '<ul class="mini-list">' + recent.map(function (row) {
              return '<li><button class="mini-item" type="button" data-action="open-card" data-card="' + row.card.id + '">' +
                '<span class="mini-front">' + esc(row.note ? row.note.front : '（笔记已丢失）') + '</span>' +
                '<span class="mini-meta">' + FUI.gradePill(row.r.grade) + '<small>' + esc(C.fmtDateTime(row.r.ts)) + '</small></span></button></li>';
            }).join('') + '</ul>') +
        '</section>';

      // 薄弱卡片
      var weakRows = Store.browse({ deckId: id, state: 'wrong', needLastGrade: true, sort: 'lapses', desc: true }).slice(0, 6);
      var weakHtml = '<section class="card"><div class="card-head"><h2>' + icon('wrong', 18) + ' 薄弱卡片</h2><a class="link-more" href="wrong.html?deck=' + id + '">全部错题 ' + icon('chevronRight', 14) + '</a></div>' +
        (weakRows.length === 0
          ? '<div class="empty-inline">这个牌组暂无在学错题（已暂停卡片不计入）。</div>'
          : '<ul class="mini-list">' + weakRows.map(function (row) {
              return '<li><button class="mini-item" type="button" data-action="open-card" data-card="' + row.card.id + '">' +
                '<span class="mini-front">' + esc(row.note ? row.note.front : '（笔记已丢失）') + '</span>' +
                '<span class="mini-meta">' + (row.lastGrade >= 0 ? FUI.gradePill(row.lastGrade) : '') + '<small>' + (row.card.lapses > 0 ? '遗忘 ' + row.card.lapses + ' 次' : '尚未遗忘过') + '</small></span></button></li>';
            }).join('') + '</ul>' +
            '<div class="card-actions"><a class="btn btn-ghost btn-sm" href="study.html?deck=' + id + '&mode=wrong&start=1">' + icon('play', 15) + ' 重练错题</a></div>') +
        '</section>';

      return '<div class="page page-deck">' + head + stats + quick +
        '<div class="two-col">' + recentHtml + weakHtml + '</div>' + subHtml + '</div>';
    },
    onAction: function (action, el) {
      var id = deckIdFrom(root.FApp.getCtx());
      if (action === 'edit-deck') {
        FUI.openDeckDialog(id, undefined, function () { root.FApp.rerender(true); });
        return true;
      }
      if (action === 'delete-deck') {
        deleteDeck(id);
        return true;
      }
      if (action === 'new-deck') {
        var parent = parseInt(el.getAttribute('data-parent'), 10) || id;
        FUI.openDeckDialog(0, parent, function () { root.FApp.rerender(true); });
        return true;
      }
      if (action === 'new-card-in-deck') {
        FUI.openNoteDialog(0, id, function () { root.FApp.rerender(true); });
        return true;
      }
      return false;
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);