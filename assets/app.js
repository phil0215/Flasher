// 星卡片网页版应用外壳：导航、顶栏、页面注册、命令面板、全局事件与快捷键
(function (root) {
  'use strict';

  var C = root.FCore, Store = root.FStore, FUI = root.FUI, S = root.FScheduler;

  // 主导航页面（与鸿蒙端功能对齐，并参考 SAT-Math 的站点架构扩展为多页应用）
  var PAGES = {
    home: { label: '工作台', short: '工作台', href: 'index.html', icon: 'home', group: '概览', tab: 'home' },
    decks: { label: '牌组', short: '牌组', href: 'decks.html', icon: 'layers', group: '概览', tab: 'cards' },
    browse: { label: '卡片浏览', short: '浏览', href: 'browse.html', icon: 'cards', group: '概览', tab: 'cards' },
    wrong: { label: '错题回顾', short: '错题', href: 'wrong.html', icon: 'wrong', group: '概览', tab: 'cards' },
    study: { label: '开始学习', short: '学习', href: 'study.html', icon: 'play', group: '学习', tab: 'study' },
    quiz: { label: '随机抽查', short: '抽查', href: 'quiz.html', icon: 'shuffle', group: '学习', tab: 'study' },
    stats: { label: '学习统计', short: '统计', href: 'stats.html', icon: 'stats', group: '数据', tab: 'stats' },
    history: { label: '复习记录', short: '记录', href: 'history.html', icon: 'history', group: '数据', tab: 'stats' },
    settings: { label: '设置', short: '设置', href: 'settings.html', icon: 'settings', group: '系统', tab: 'settings' },
    help: { label: '使用指南', short: '指南', href: 'help.html', icon: 'help', group: '系统', tab: 'settings' }
  };
  var EXTRA = { deck: { label: '牌组详情', href: 'decks.html', icon: 'layers', group: '', tab: 'cards' } };
  var NAV_GROUPS = [
    { name: '概览', items: ['home', 'decks', 'browse', 'wrong'] },
    { name: '学习', items: ['study', 'quiz'] },
    { name: '数据', items: ['stats', 'history'] },
    { name: '系统', items: ['settings', 'help'] }
  ];
  var TABS = [
    { id: 'home', label: '工作台', icon: 'home', href: 'index.html' },
    { id: 'cards', label: '卡片', icon: 'cards', href: 'browse.html' },
    { id: 'study', label: '学习', icon: 'play', href: 'study.html' },
    { id: 'stats', label: '统计', icon: 'stats', href: 'stats.html' },
    { id: 'settings', label: '设置', icon: 'settings', href: 'settings.html' }
  ];

  var defs = {};
  var current = '';
  var currentCtx = {};
  var currentDef = null;
  var paletteOpen = false;
  var paletteIndex = 0;
  var paletteLastFocus = null;
  var resizeTimer = 0;
  var lastWinW = 0;
  var storageTimer = 0;
  var syncPending = false;
  var lastRenderDay = 0;
  var imeComposing = false;
  var imeEndGuardUntil = 0;
  var lastSyncToast = '';

  function $(sel) { return document.querySelector(sel); }
  function pageInfo(id) { return PAGES[id] || EXTRA[id] || { label: id, icon: 'info', tab: '' }; }
  function registerPage(id, def) { defs[id] = def; }

  function safeDecodeQueryPart(s) {
    var raw = String(s == null ? '' : s).replace(/\+/g, ' ');
    try { return decodeURIComponent(raw); } catch (e) { return raw; }
  }

  function parseQuery() {
    var out = {};
    var qs = '';
    try { qs = root.location && root.location.search ? String(root.location.search).replace(/^\?/, '') : ''; } catch (e) { return out; }
    if (!qs) return out;
    qs.split('&').forEach(function (kv) {
      if (!kv) return;
      var i = kv.indexOf('=');
      var k = i < 0 ? kv : kv.slice(0, i);
      var v = i < 0 ? '' : kv.slice(i + 1);
      // 单个无效百分号编码不应让整条 URL 的其他筛选参数一起失效
      out[safeDecodeQueryPart(k)] = safeDecodeQueryPart(v);
    });
    return out;
  }

  function railHtml() {
    var groups = NAV_GROUPS.map(function (g) {
      var items = g.items.map(function (id) {
        var p = PAGES[id];
        return '<a class="nav-item" href="' + p.href + '" data-nav="' + id + '" aria-label="' + C.esc(p.label) + '" title="' + C.esc(p.label) + '">' + C.icon(p.icon, 18) + '<span class="nav-label">' + C.esc(p.label) + '</span></a>';
      }).join('');
      return '<div class="nav-group"><div class="nav-group-name">' + C.esc(g.name) + '</div>' + items + '</div>';
    }).join('');
    return '<aside class="rail" id="rail" aria-label="主导航">' +
      '<a class="brand" href="index.html" aria-label="星卡片 Flasher" title="星卡片 Flasher 工作台"><span class="brand-mark" aria-hidden="true"><svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" focusable="false"><path d="M12 2.5l2.7 6.8 6.8 2.7-6.8 2.7L12 21.5l-2.7-6.8L2.5 12l6.8-2.7z"/></svg></span><span class="brand-text nav-label"><b>星卡片</b><small>Flasher</small></span></a>' +
      '<nav class="rail-nav">' + groups + '</nav>' +
      '<div class="rail-foot"><button class="rail-toggle" type="button" data-action="toggle-rail" aria-label="收起侧栏" aria-controls="rail" aria-expanded="true">' + C.icon('menu', 16) + '<span class="nav-label">收起侧栏</span></button><span class="rail-ver nav-label">v2.0.0</span></div>' +
      '</aside><div class="rail-backdrop" data-action="toggle-rail" aria-hidden="true"></div>';
  }

  function topHtml() {
    return '<header class="topbar">' +
      '<button class="icon-btn only-mobile" type="button" data-action="toggle-rail" aria-label="打开导航" aria-controls="rail" aria-expanded="false">' + C.icon('menu') + '</button>' +
      '<nav class="crumb" aria-label="面包屑"><a href="index.html">星卡片</a><span class="crumb-sep" aria-hidden="true">›</span><b id="crumbNow">工作台</b></nav>' +
      '<div class="topbar-actions">' +
        '<button class="icon-btn" type="button" data-action="open-palette" title="搜索与跳转（Ctrl+K）" aria-label="搜索与跳转">' + C.icon('search') + '</button>' +
        '<button class="icon-btn" type="button" data-action="toggle-theme" id="themeToggle" title="切换深浅色" aria-label="切换深浅色">' + C.icon('moon') + '</button>' +
        '<button class="btn btn-primary btn-sm top-new" type="button" data-action="new-note" id="topNewBtn" aria-label="新建卡片">' + C.icon('plus', 16) + '<span>新建卡片</span></button>' +
      '</div></header>';
  }

  function tabbarHtml() {
    return '<nav class="tabbar" aria-label="快捷导航">' + TABS.map(function (t) {
      return '<a class="tab-item" href="' + t.href + '" data-tab="' + t.id + '">' + C.icon(t.icon, 20) + '<span>' + C.esc(t.label) + '</span></a>';
    }).join('') + '</nav>';
  }

  function buildShell() {
    var rootEl = document.getElementById('appRoot');
    if (!rootEl) return;
    rootEl.innerHTML = '<a class="skip-link" href="#view">跳到主要内容</a>' +
      '<div class="app" id="appShell">' + railHtml() +
      '<div class="shell">' + topHtml() +
      '<main id="view" class="view" tabindex="-1"></main>' +
      '<footer class="site-foot"><span>星卡片 · Flasher 网页版 v2.0.0</span><span>本地优先 · 数据只保存在当前浏览器</span><span><a href="help.html">使用指南</a></span></footer>' +
      '</div>' + tabbarHtml() + '</div>';
  }

  function refreshThemeIcon() {
    var btn = document.getElementById('themeToggle');
    if (btn) btn.innerHTML = C.icon(C.isDark() ? 'sun' : 'moon');
  }

  function render() {
    Store.refresh();
    lastRenderDay = S.today();
    C.applyTheme();
    var info = pageInfo(current);
    var def = defs[current] || null;
    var view = document.getElementById('view');
    var crumb = document.getElementById('crumbNow');
    if (crumb) crumb.textContent = (def && def.title) ? def.title : info.label;
    document.title = ((def && def.title) ? def.title : info.label) + ' · 星卡片 Flasher';
    C.$$('.nav-item').forEach(function (el) {
      var nav = el.getAttribute('data-nav');
      var active = nav === current || (current === 'deck' && nav === 'decks');
      el.classList.toggle('active', active);
      if (active) el.setAttribute('aria-current', 'page'); else el.removeAttribute('aria-current');
    });
    C.$$('.tab-item').forEach(function (el) {
      var tabActive = el.getAttribute('data-tab') === info.tab;
      el.classList.toggle('active', tabActive);
      if (tabActive) el.setAttribute('aria-current', 'page'); else el.removeAttribute('aria-current');
    });
    var topNew = document.getElementById('topNewBtn');
    if (topNew) topNew.classList.toggle('hidden', !!(def && def.hideNew));
    refreshThemeIcon();
    if (!view) return;
    if (!def) {
      view.innerHTML = '<div class="empty"><h1 class="empty-title">页面脚本未加载</h1><p>找不到「' + C.esc(info.label) + '」页面的脚本，请刷新页面重试。</p><a class="btn btn-primary" href="index.html">返回工作台</a></div>';
      return;
    }
    currentDef = def;
    var warn = Store.storageWarning ? '<div class="warn-banner" role="alert">' + C.icon('info', 16) + ' ' + C.esc(Store.storageWarning) + '</div>' : '';
    var html = '';
    try {
      html = def.render(currentCtx);
    } catch (e) {
      html = '<div class="empty"><h1 class="empty-title">页面渲染出错</h1><p>' + C.esc((e && e.message) || String(e)) + '</p></div>';
    }
    view.innerHTML = warn + html;
    if (def.afterRender) { try { def.afterRender(currentCtx); } catch (e2) {} }
  }

  function focusKeyFor(el) {
    if (!el || !el.getAttribute || !el.closest) return '';
    var view = document.getElementById('view');
    if (!view || !view.contains(el)) return '';
    if (el.id) return '#' + el.id;
    var attrs = [];
    for (var i = 0; i < el.attributes.length; i++) {
      var a = el.attributes[i];
      if (a.name.indexOf('data-') === 0 && a.name !== 'data-autofocus') {
        attrs.push('[' + a.name + '="' + String(a.value).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"]');
      }
    }
    if (!attrs.length) return '';
    return String(el.tagName || '').toLowerCase() + attrs.join('');
  }

  function rerender(keepScroll) {
    var y = (root.scrollY !== undefined ? root.scrollY : 0) || 0;
    var active = document.activeElement;
    var oldView = document.getElementById('view');
    var focusOnView = !!active && active === oldView;
    var hadViewFocus = !!(active && oldView && oldView.contains(active));
    var focusSel = focusOnView ? '' : focusKeyFor(active);
    render();
    if (keepScroll !== false && root.scrollTo) root.scrollTo(0, y);
    var restored = false;
    if (focusSel) {
      try {
        var target = document.querySelector('#view ' + focusSel);
        if (target && target.focus && !target.disabled) {
          try { target.focus({ preventScroll: true }); } catch (e) { target.focus(); }
          // 隐藏的批量栏按钮（display:none）无法获得焦点，必须确认 activeElement 真的落上去再算恢复成功
          restored = document.activeElement === target;
        }
      } catch (e2) {}
    }
    // 重渲染后原焦点控件已消失或变成隐藏控件（删除牌组 / 清空数据 / 批量移动、暂停、恢复等）：把焦点收回到主视图，别让键盘和读屏掉回 BODY
    if (!restored && (focusOnView || hadViewFocus)) {
      var view = document.getElementById('view');
      if (view && view.focus) { try { view.focus({ preventScroll: true }); } catch (e3) { try { view.focus(); } catch (e4) {} } }
    }
  }

  function isMobileNav() {
    try { return !!(root.matchMedia && root.matchMedia('(max-width: 720px)').matches); } catch (e) { return false; }
  }

  function syncRailToggleLabel() {
    var de = document.documentElement;
    var btn = document.querySelector('.rail-toggle');
    if (btn) {
      var collapsed = de.classList.contains('rail-collapsed');
      btn.setAttribute('aria-label', collapsed ? '展开侧栏' : '收起侧栏');
      btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    }
    var topBtn = document.querySelector('.only-mobile[data-action="toggle-rail"]');
    if (topBtn) topBtn.setAttribute('aria-expanded', de.classList.contains('rail-open') ? 'true' : 'false');
  }

  function closeMobileRail(restoreFocus) {
    var de = document.documentElement;
    if (!de.classList.contains('rail-open')) return;
    de.classList.remove('rail-open');
    syncRailToggleLabel();
    if (restoreFocus) {
      var topBtn = document.querySelector('.only-mobile[data-action="toggle-rail"]');
      if (topBtn && topBtn.focus) { try { topBtn.focus({ preventScroll: true }); } catch (e) { try { topBtn.focus(); } catch (e2) {} } }
    }
  }

  function toggleRail() {
    var de = document.documentElement;
    if (isMobileNav()) {
      if (de.classList.contains('rail-open')) {
        closeMobileRail(true);
      } else {
        de.classList.add('rail-open');
        syncRailToggleLabel();
        var first = document.querySelector('#rail .nav-item');
        if (first && first.focus) { try { first.focus({ preventScroll: true }); } catch (e) { try { first.focus(); } catch (e2) {} } }
      }
    } else {
      de.classList.toggle('rail-collapsed');
      C.lsSet('flasher_rail_collapsed', de.classList.contains('rail-collapsed') ? '1' : '0');
      syncRailToggleLabel();
    }
  }

  function syncRailMode() {
    var de = document.documentElement;
    if (isMobileNav()) {
      de.classList.remove('rail-collapsed');
      de.classList.remove('rail-open');
    } else {
      de.classList.remove('rail-open');
      if (C.lsGet('flasher_rail_collapsed', '0') === '1') de.classList.add('rail-collapsed');
      else de.classList.remove('rail-collapsed');
    }
    syncRailToggleLabel();
  }

  function toggleTheme() {
    // 主题偏好也要写回整份 state：先合并其他标签页刚写入的数据，避免切个深浅色把别人刚加的卡片覆盖掉
    Store.syncBeforeWrite();
    var dark = C.isDark();
    Store.state.settings.colorMode = dark ? 'light' : 'dark';
    var saved = Store.persist();
    C.applyTheme();
    C.toastSaved(saved, dark ? '已切换到浅色模式' : '已切换到深色模式', '深浅色已应用到当前页面，但写入本机存储失败，刷新后会恢复原主题');
    rerender(true);
  }

  function seedDemo() {
    C.openConfirm({
      title: '载入示例数据',
      message: '将追加 4 个牌组（SAT 高频词 / 易混词 / 英语语法 / 数学公式）、30 张卡片和近 21 天的复习记录，不会影响已有卡片。',
      okText: '载入示例',
      onOk: function () {
        var r = Store.seedDemo();
        rerender(true);
        if (r.saved) C.toast('已载入示例：' + r.decks + ' 个牌组 · ' + r.cards + ' 张卡片 · ' + r.revlog + ' 条记录', 'ok');
        else C.toast('示例已载入当前页面，但写入本机存储失败，刷新后会丢失；请先导出备份并清理存储空间', 'err');
      }
    });
  }

  function pickDeck() {
    if (currentDef && currentDef.pickDeck) {
      try { var d = currentDef.pickDeck(currentCtx); if (d > 0) return d; } catch (e) {}
    }
    return 0;
  }

  function dispatchAction(action, el, ev) {
    if (currentDef && currentDef.onAction && currentDef.onAction(action, el, ev) === true) return true;
    if (action === 'new-note') {
      FUI.openNoteDialog(0, pickDeck(), function () { rerender(true); });
      return true;
    }
    if (action === 'open-palette') { openPalette(); return true; }
    if (action === 'toggle-theme') { toggleTheme(); return true; }
    if (action === 'toggle-rail') { toggleRail(); return true; }
    if (action === 'seed-demo') { seedDemo(); return true; }
    if (action === 'open-card') {
      var cid = parseInt(el.getAttribute('data-card'), 10) || 0;
      if (cid > 0) FUI.openCardDrawer(cid, function () { rerender(true); });
      return true;
    }
    return false;
  }

  // ---------- 命令面板（Ctrl+K） ----------
  function paletteItems(q) {
    q = String(q || '').trim();
    var ql = q.toLowerCase();
    var items = [];
    Object.keys(PAGES).forEach(function (id) {
      var p = PAGES[id];
      if (!q || p.label.toLowerCase().indexOf(ql) >= 0 || p.group.indexOf(q) >= 0 || p.short.indexOf(q) >= 0) {
        items.push({ kind: 'page', icon: p.icon, title: p.label, sub: '页面 · ' + p.group, href: p.href });
      }
    });
    var acts = [
      { action: 'new-note', icon: 'plus', title: '新建卡片', sub: '操作' },
      { action: 'toggle-theme', icon: 'moon', title: '切换深浅色', sub: '操作' },
      { action: 'seed-demo', icon: 'sparkle', title: '载入示例数据', sub: '操作 · 追加 4 个牌组与 30 张卡片' }
    ];
    acts.forEach(function (a) {
      if (!q || a.title.indexOf(q) >= 0) items.push({ kind: 'action', icon: a.icon, title: a.title, sub: a.sub, action: a.action });
    });
    if (q) {
      var rows = Store.browse({ q: q, sort: 'created', desc: true }).slice(0, 8);
      rows.forEach(function (row) {
        var deck = Store.getDeck(row.card.deckId);
        items.push({
          kind: 'card', cardId: row.card.id, icon: 'cards',
          title: row.note ? row.note.front : '（无正面）',
          sub: '卡片 · ' + (deck ? deck.name : '未知牌组') + ' · ' + S.stateLabel(row.card.state, row.card.suspended)
        });
      });
    }
    return items.slice(0, 14);
  }

  function renderPaletteResults(q) {
    var list = document.getElementById('paletteList');
    if (!list) return;
    var items = paletteItems(q);
    if (items.length === 0) {
      list.innerHTML = '<div class="pal-empty">没有匹配的页面或卡片</div>';
      return;
    }
    if (paletteIndex >= items.length) paletteIndex = 0;
    list.innerHTML = items.map(function (it, i) {
      var inner = '<span class="pal-ic">' + C.icon(it.icon || 'arrowRight', 16) + '</span>' +
        '<span class="pal-text"><b>' + C.esc(it.title) + '</b><small>' + C.esc(it.sub || '') + '</small></span>' +
        (it.kind === 'page' ? '<span class="pal-go">' + C.icon('arrowRight', 14) + '</span>' : '');
      var cls = 'pal-item' + (i === paletteIndex ? ' active' : '');
      if (it.kind === 'page') return '<a class="' + cls + '" href="' + it.href + '" data-pal-href="' + it.href + '">' + inner + '</a>';
      if (it.kind === 'card') return '<button type="button" class="' + cls + '" data-pal-card="' + it.cardId + '">' + inner + '</button>';
      return '<button type="button" class="' + cls + '" data-pal-action="' + it.action + '">' + inner + '</button>';
    }).join('');
  }

  function openPalette() {
    var host = document.getElementById('paletteRoot');
    if (!host) return;
    // 弹窗 / 抽屉打开时不叠加命令面板，避免两层 dialog 抢焦点
    var mr0 = document.getElementById('modalRoot'), dr0 = document.getElementById('drawerRoot');
    if ((mr0 && mr0.innerHTML) || (dr0 && dr0.innerHTML)) return;
    if (!paletteOpen) paletteLastFocus = document.activeElement;
    host.innerHTML = '<div class="pal-mask" data-pal-mask><div class="palette" role="dialog" aria-modal="true" aria-label="搜索与跳转">' +
      '<div class="pal-head">' + C.icon('search', 18) + '<input id="paletteInput" class="pal-input" placeholder="搜索页面、卡片或操作…" aria-label="搜索页面、卡片或操作" autocomplete="off" spellcheck="false">' +
      '<button class="pal-close" type="button" data-pal-close aria-label="关闭搜索面板 Esc">Esc</button></div>' +
      '<div class="pal-list" id="paletteList"></div>' +
      '<div class="pal-foot"><span><kbd>↑</kbd><kbd>↓</kbd> 选择</span><span><kbd>Enter</kbd> 打开</span><span><kbd>Esc</kbd> 关闭</span></div>' +
      '</div></div>';
    paletteOpen = true;
    document.documentElement.classList.add('has-palette');
    paletteIndex = 0;
    renderPaletteResults('');
    var inp = document.getElementById('paletteInput');
    if (inp && inp.focus) { try { inp.focus(); } catch (e) {} }
  }

  function closePalette() {
    var host = document.getElementById('paletteRoot');
    if (host) host.innerHTML = '';
    paletteOpen = false;
    document.documentElement.classList.remove('has-palette');
    var prev = paletteLastFocus; paletteLastFocus = null;
    if (prev && document.contains(prev) && prev.focus) { try { prev.focus({ preventScroll: true }); } catch (e) { try { prev.focus(); } catch (e2) {} } }
  }

  function trapPaletteTab(ev) {
    var box = document.querySelector('#paletteRoot .palette');
    if (!box) return;
    var items = C.$$('a[href], button:not([disabled]), input:not([disabled])', box);
    if (items.length === 0) return;
    var first = items[0], last = items[items.length - 1], active = document.activeElement;
    if (!box.contains(active)) { if (ev.preventDefault) ev.preventDefault(); first.focus(); return; }
    if (ev.shiftKey && active === first) { if (ev.preventDefault) ev.preventDefault(); last.focus(); }
    else if (!ev.shiftKey && active === last) { if (ev.preventDefault) ev.preventDefault(); first.focus(); }
  }

  function movePalette(delta) {
    var items = C.$$('#paletteList .pal-item');
    if (items.length === 0) return;
    paletteIndex = (paletteIndex + delta + items.length) % items.length;
    items.forEach(function (el, i) { el.classList.toggle('active', i === paletteIndex); });
    if (items[paletteIndex].scrollIntoView) { try { items[paletteIndex].scrollIntoView({ block: 'nearest' }); } catch (e) {} }
  }

  function handlePaletteKey(ev) {
    if (ev.key === 'ArrowDown') { if (ev.preventDefault) ev.preventDefault(); movePalette(1); return true; }
    if (ev.key === 'ArrowUp') { if (ev.preventDefault) ev.preventDefault(); movePalette(-1); return true; }
    if (ev.key === 'Enter') {
      if (ev.preventDefault) ev.preventDefault();
      var items = C.$$('#paletteList .pal-item');
      var el = items[paletteIndex];
      if (el && el.click) el.click();
      return true;
    }
    return false;
  }

  // ---------- 全局事件 ----------
  function onClick(ev) {
    onClickInner(ev);
    // 之前因做题中 / 焦点还在输入控件而跳过的同步：用户点了这一下，条件可能已解除。
    // 放到下一拍再检查，等这次点击的默认行为（链接跳转、表单提交）先走完，避免把刚要用的节点重绘掉。
    if (syncPending && root.setTimeout) {
      root.setTimeout(function () { if (syncPending) resyncIfChanged(); }, 0);
    }
  }

  function onClickInner(ev) {
    var t = ev.target;
    if (!t || !t.closest) return;
    // 命令面板
    if (t.hasAttribute && t.hasAttribute('data-pal-mask')) { closePalette(); return; }
    if (t.closest('[data-pal-close]')) { closePalette(); return; }
    var palCard = t.closest('[data-pal-card]');
    if (palCard) {
      var cid = parseInt(palCard.getAttribute('data-pal-card'), 10) || 0;
      closePalette();
      if (cid > 0) FUI.openCardDrawer(cid, function () { rerender(true); });
      return;
    }
    var palAct = t.closest('[data-pal-action]');
    if (palAct) {
      var pact = palAct.getAttribute('data-pal-action');
      closePalette();
      dispatchAction(pact, palAct, ev);
      return;
    }
    // 弹窗
    if (t.closest('[data-modal-close]') || (t.hasAttribute && t.hasAttribute('data-modal-mask'))) { C.closeModal(); return; }
    if (t.closest('[data-modal-ok]')) { C.runConfirm(); return; }
    // 抽屉
    if (t.closest('[data-drawer-close]') || (t.hasAttribute && t.hasAttribute('data-drawer-mask'))) { C.closeDrawer(); return; }
    var drAct = t.closest('[data-drawer-action]');
    if (drAct) { FUI.onDrawerAction(drAct); return; }
    // data-action
    var actEl = t.closest('[data-action]');
    if (actEl && !actEl.disabled) {
      var action = actEl.getAttribute('data-action');
      var handled = dispatchAction(action, actEl, ev);
      if (!handled) { /* 未处理的 action 忽略 */ }
    }
  }

  function onSubmit(ev) {
    var form = ev.target && ev.target.closest ? ev.target.closest('form[data-form]') : null;
    if (form) {
      if (ev.preventDefault) ev.preventDefault();
      FUI.onModalSubmit(form, ev);
    }
  }

  function onInput(ev) {
    var t = ev.target;
    if (!t) return;
    if (t.id === 'paletteInput') {
      paletteIndex = 0;
      renderPaletteResults(t.value);
      return;
    }
    if (currentDef && currentDef.onInput) currentDef.onInput(t, ev);
  }

  function onChange(ev) {
    var t = ev.target;
    if (!t) return;
    if (currentDef && currentDef.onChange) currentDef.onChange(t, ev);
  }

  function onKeydown(ev) {
    // 输入法组合期间（中文拼音选词等）的 Enter / Esc / 方向键属于输入法，不能当成页面快捷键：
    // 否则牌组 / 卡片弹窗会在选词时误提交或直接关闭丢稿，命令面板也会被关闭、误移选中项或误打开条目。
    // 部分 Safari 会在 compositionend 之后才派发确认选词的那一次 Enter（isComposing 已是 false），用短暂保护窗兜住。
    if (imeComposing || ev.isComposing || ev.keyCode === 229 || ev.which === 229 || Date.now() < imeEndGuardUntil) return;
    var mod = ev.ctrlKey || ev.metaKey;
    if (mod && (ev.key === 'k' || ev.key === 'K')) {
      if (ev.preventDefault) ev.preventDefault();
      if (paletteOpen) closePalette(); else openPalette();
      return;
    }
    // 其余带 Ctrl / ⌘ / Alt 的组合键留给浏览器与系统：Ctrl+1…4 切标签页、Ctrl+Z 撤销、Ctrl+Space 切输入法。
    // 不能漏进页面快捷键，否则做题时按一次 Ctrl+1 会被当成「重来」评分、Ctrl+Space 直接把答案翻出来。
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    var t = ev.target;
    var tag = t && t.tagName ? String(t.tagName).toUpperCase() : '';
    var typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || !!(t && t.isContentEditable);
    // 弹窗表单里按回车走主按钮（单行输入框 / 下拉框都算；新建卡片时不要误触“保存并再添一张”）
    if (ev.key === 'Enter' && (tag === 'INPUT' || tag === 'SELECT') && t && t.closest) {
      var formEl = t.closest('form[data-form]');
      var primary = formEl ? formEl.querySelector('[data-primary-submit]') : null;
      if (primary) {
        if (ev.preventDefault) ev.preventDefault();
        primary.click();
        return;
      }
    }
    if (ev.key === 'Escape') {
      if (paletteOpen) { closePalette(); return; }
      var mr = document.getElementById('modalRoot');
      if (mr && mr.innerHTML) { C.closeModal(); return; }
      var dr = document.getElementById('drawerRoot');
      if (dr && dr.innerHTML) { C.closeDrawer(); return; }
      if (document.documentElement.classList.contains('rail-open')) { closeMobileRail(true); return; }
      if (typing) { if (t.blur) { try { t.blur(); } catch (e) {} } return; }
      if (currentDef && currentDef.onKeydown) { currentDef.onKeydown(ev); }
      return;
    }
    if (paletteOpen) {
      if (ev.key === 'Tab') { trapPaletteTab(ev); return; }
      if (handlePaletteKey(ev)) return;
    }
    if (typing) return;
    // 弹窗 / 抽屉打开时不把按键交给页面（避免在题号弹窗里按数字误评分）
    var mrOpen = document.getElementById('modalRoot');
    if (mrOpen && mrOpen.innerHTML) return;
    var drOpen = document.getElementById('drawerRoot');
    if (drOpen && drOpen.innerHTML) return;
    // 焦点在按钮 / 链接等交互控件上时，只把 Space / Enter 留给控件本身；
    // 数字评分、Z 撤销、/ 搜索等页面快捷键仍应生效，否则点一次星标或撤销后整个键盘流就被卡死。
    var interactive = !!(t && t.closest && t.closest('button, a[href], summary, [role="button"], [role="link"], [contenteditable="true"]'));
    var activationKey = ev.key === ' ' || ev.key === 'Spacebar' || ev.code === 'Space' || ev.key === 'Enter';
    if (interactive && activationKey) return;
    if (currentDef && currentDef.onKeydown) {
      var handled = currentDef.onKeydown(ev);
      if (handled === true) { if (ev.preventDefault) ev.preventDefault(); return; }
    }
    if (ev.key === '/') {
      if (ev.preventDefault) ev.preventDefault();
      openPalette();
    }
  }

  // ---------- 本机存储同步（多标签页 / 浏览器后退从 bfcache 恢复） ----------
  // 统一走 Store.syncFromStorage()：只有本机存储内容确实变了才重绘，没变不动。
  // 只有两种情况下让路（记为 pending，等下一次点击再补）：正在做题（队列/撤销栈不能被打断）、
  // 焦点还在主视图的输入控件里（不能让人正在敲的字失焦）。
  function resyncIfChanged() {
    if (currentDef && currentDef.isBusy && currentDef.isBusy()) { syncPending = true; return false; }
    // 只在「焦点还在主视图的输入控件里」时让路：重绘 #view 不能让用户正在敲的搜索词 / 设置项失焦。
    // 弹窗与抽屉挂在 #modalRoot / #drawerRoot，重绘 #view 不会动到里面已填的内容，
    // 所以弹窗开着也照常同步：这样随后点保存时写进去的就是最新数据，不会把别的标签页刚写入的记录覆盖掉。
    var view = document.getElementById('view');
    var ae = document.activeElement;
    if (view && ae && view.contains(ae) && ae.tagName && /^(INPUT|TEXTAREA|SELECT)$/i.test(String(ae.tagName))) { syncPending = true; return false; }
    syncPending = false;
    if (!Store.syncFromStorage()) return false;
    lastSyncToast = '';
    if (root.FUI && root.FUI.reconcileAfterSync) {
      try { lastSyncToast = root.FUI.reconcileAfterSync() || ''; } catch (e2) {}
    }
    rerender(true);
    return true;
  }

  function onStorageEvent(ev) {
    if (ev && ev.key !== null && ev.key !== root.FDB.KEY) return;
    try { if (ev && ev.storageArea && root.localStorage && ev.storageArea !== root.localStorage) return; } catch (e) {}
    // 另一个标签页连续保存多次（批量操作）时合并成一次：等它安静 120ms 再读，保证读到的是最后一次写入
    if (storageTimer) { try { root.clearTimeout(storageTimer); } catch (e2) {} }
    storageTimer = root.setTimeout(function () {
      storageTimer = 0;
      if (resyncIfChanged()) {
        if (lastSyncToast) { C.toast(lastSyncToast, 'err'); lastSyncToast = ''; }
        else C.toast('已同步其他标签页的数据更改', 'ok');
      }
    }, 120);
  }

  function onPageShow(ev) {
    if (ev && ev.persisted) resyncIfChanged();
  }

  // 切回前台（visibilitychange）：平板分屏切走再切回时数据可能已被其他标签页改过（走同步）；
  // 页面挂了一夜已经跨天时「今日已学 / 今日待学 / 连续打卡」要按新的一天重算，不能还停在昨天的数字。
  function onVisibilityChange() {
    if (document.visibilityState !== 'visible') return;
    if (resyncIfChanged()) return;
    if (currentDef && currentDef.isBusy && currentDef.isBusy()) return;
    if (S.today() !== lastRenderDay) rerender(true);
  }

  // ---------- 窗口尺寸变化（拖动窗口 / 分屏 / 平板旋转） ----------
  // 只对声明了 rerenderOnResize 的页面做防抖重排：统计页的 SVG 柱图按新宽度重新计算 viewBox，
  // 窄屏/分屏后坐标文字不会再被整体缩小到看不清；宽度变化不足 8px（如滚动条出现）不打扰。
  function onWindowResize() {
    if (resizeTimer) { try { root.clearTimeout(resizeTimer); } catch (e) {} }
    resizeTimer = root.setTimeout(function () {
      resizeTimer = 0;
      var w = root.innerWidth || 0;
      if (Math.abs(w - lastWinW) < 8) return;
      lastWinW = w;
      if (!currentDef) return;
      if (currentDef.rerenderOnResize) rerender(true);
      else if (currentDef.onResize) { try { currentDef.onResize(w); } catch (e2) {} }
    }, 140);
  }

  function bindGlobal() {
    document.addEventListener('click', onClick);
    document.addEventListener('submit', onSubmit);
    document.addEventListener('input', onInput);
    document.addEventListener('change', onChange);
    document.addEventListener('keydown', onKeydown);
    document.addEventListener('compositionstart', function () { imeComposing = true; imeEndGuardUntil = 0; });
    document.addEventListener('compositionend', function () {
      imeComposing = false;
      imeEndGuardUntil = Date.now() + 60;
    });
    if (root.addEventListener) {
      root.addEventListener('resize', onWindowResize);
      root.addEventListener('orientationchange', onWindowResize);
      root.addEventListener('storage', onStorageEvent);
      root.addEventListener('pageshow', onPageShow);
    }
    document.addEventListener('visibilitychange', onVisibilityChange);
    // 页面长期开着跨过午夜（电脑常驻 / 平板挂屏）：每 60 秒对一次日期，跨天就按新的一天重算
    // 「今日待学 / 今日已学 / 连续打卡 / 本月打卡」，不用等切走再切回来；做题中让路（isBusy）。
    if (root.setInterval) {
      root.setInterval(function () {
        if (typeof document.visibilityState === 'string' && document.visibilityState !== 'visible') return;
        if (!currentDef) return;
        if (currentDef.isBusy && currentDef.isBusy()) return;
        if (S.today() !== lastRenderDay) rerender(true);
      }, 60000);
    }
    if (root.matchMedia) {
      try {
        var mq = root.matchMedia('(prefers-color-scheme: dark)');
        if (mq && mq.addEventListener) mq.addEventListener('change', function () {
          if (Store.state.settings.colorMode === 'system') {
            C.applyTheme(); refreshThemeIcon();
            // 设置页「外观」卡头的「浅色 / 深色」是渲染时写死的文本；跟随系统切到深色后必须同步，不能页面已变深还写着浅色
            if (current === 'settings') {
              var hint = document.querySelector('#set-appearance .card-hint');
              if (hint) hint.textContent = C.themeInfo().name + ' · ' + (C.isDark() ? '深色' : '浅色');
            }
          }
        });
      } catch (e) {}
      try {
        var mqNav = root.matchMedia('(max-width: 720px)');
        if (mqNav && mqNav.addEventListener) mqNav.addEventListener('change', function () { syncRailMode(); });
      } catch (e) {}
    }
  }

  function boot() {
    Store.init();
    lastWinW = root.innerWidth || 0;
    var pageId = '';
    try { pageId = (document.body && document.body.getAttribute('data-page')) || ''; } catch (e) {}
    current = defs[pageId] ? pageId : (defs.home ? 'home' : pageId);
    currentCtx = parseQuery();
    C.applyTheme();
    buildShell();
    bindGlobal();
    syncRailMode();
    if (defs[current] && defs[current].init) {
      try { defs[current].init(currentCtx); } catch (e3) {}
    }
    render();
  }

  root.FApp = {
    PAGES: PAGES,
    EXTRA: EXTRA,
    defs: defs,
    registerPage: registerPage,
    boot: boot,
    render: render,
    rerender: rerender,
    dispatchAction: dispatchAction,
    openPalette: openPalette,
    closePalette: closePalette,
    toggleTheme: toggleTheme,
    seedDemo: seedDemo,
    query: parseQuery,
    go: function (pageId, ctx) {
      current = defs[pageId] ? pageId : 'home';
      currentCtx = ctx || {};
      if (defs[current] && defs[current].init) {
        try { defs[current].init(currentCtx); } catch (e) {}
      }
      C.applyTheme();
      render();
    },
    getCtx: function () { return currentCtx; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(typeof window !== 'undefined' ? window : globalThis);