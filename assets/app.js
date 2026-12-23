// 星卡片网页版界面层：视图渲染、学习流程、弹窗与事件
(function () {
  'use strict';

  var S = window.FScheduler;
  var DB = window.FDB;
  var Store = window.FStore;

  // 与鸿蒙端 ThemeStore.THEME_PRESETS 完全一致的 30 个主题预设
  var THEMES = [
    { name: '迹得红', color: '#F0605F', end: '#F88C82', group: '族彩绘' },
    { name: '便单黄', color: '#F5A623', end: '#FFD166', group: '族彩绘' },
    { name: '一杯绿', color: '#8BC34A', end: '#C5E1A5', group: '族彩绘' },
    { name: '响记青', color: '#4FC3F7', end: '#B3E5FC', group: '族彩绘' },
    { name: '清心蓝', color: '#2196F3', end: '#90CAF9', group: '族彩绘' },
    { name: '捷传幻紫', color: '#CE93D8', end: '#F0D3F5', group: '协奏曲' },
    { name: '拾语粉白', color: '#F4C6D0', end: '#FCE4EC', group: '协奏曲' },
    { name: '归结粉蓝', color: '#A8B8C8', end: '#E8B4C0', group: '协奏曲' },
    { name: '一赏粉黄', color: '#F0B08A', end: '#FFE0B2', group: '协奏曲' },
    { name: '汇鉴粉金', color: '#C9B49F', end: '#EDE0D4', group: '协奏曲' },
    { name: '校径青绿', color: '#0F8B8D', end: '#80CBC4', group: '协奏曲' },
    { name: '开物晴紫', color: '#B39DDB', end: '#D1C4E9', group: '协奏曲' },
    { name: '权知冰蓝', color: '#A0D8E8', end: '#D4F1F9', group: '协奏曲' },
    { name: '燃力红', color: '#F05A3C', end: '#FFAB91', group: '基石色' },
    { name: '魔法紫', color: '#AB47BC', end: '#CE93D8', group: '基石色' },
    { name: '樱花粉', color: '#F48FB1', end: '#F8BBD0', group: '基石色' },
    { name: '创新蓝', color: '#3F51B5', end: '#7986CB', group: '峥嵘调' },
    { name: '先锋金', color: '#D4AF37', end: '#F0DC82', group: '峥嵘调' },
    { name: '型格紫', color: '#8E24AA', end: '#BA68C8', group: '峥嵘调' },
    { name: '盛典蓝', color: '#90A4AE', end: '#CFD8DC', group: '峥嵘调' },
    { name: '稻定绿', color: '#AED581', end: '#DCEDC8', group: '峥嵘调' },
    { name: '新春红', color: '#F4511E', end: '#FFAB91', group: '节韵礼' },
    { name: '春日粉', color: '#F8BBD0', end: '#FCE4EC', group: '节韵礼' },
    { name: '夏日蓝', color: '#81D4FA', end: '#B3E5FC', group: '节韵礼' },
    { name: '秋日红', color: '#E64A19', end: '#FF8A65', group: '节韵礼' },
    { name: '经典', color: '#3F51B5', end: '#7986CB', group: '迹得定制' },
    { name: '春节', color: '#D32F2F', end: '#E57373', group: '迹得定制' },
    { name: '黑金', color: '#F9A825', end: '#FFE082', group: '迹得定制' },
    { name: '少女', color: '#E91E63', end: '#F48FB1', group: '迹得定制' },
    { name: '海盐', color: '#4FC3F7', end: '#B3E5FC', group: '迹得定制' }
  ];
  var CUSTOM_THEME = 30;

  var UI = {
    tab: 'home',
    cardFilter: { q: '', deckId: 0, state: 'all' },
    study: null,
    modal: null
  };

  var viewEl, titleEl, topAddBtn, modalRoot, toastRoot;

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function nl2br(s) { return esc(s).replace(/\r?\n/g, '<br>'); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function toast(msg) {
    var el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    toastRoot.appendChild(el);
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 2000);
  }

  // ---------- 主题 ----------
  function tryNormalizeHex(raw) {
    var h = String(raw == null ? '' : raw).trim().replace(/^#/, '');
    if (/^[0-9a-fA-F]{3}$/.test(h)) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
    if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
    return '#' + h.toUpperCase();
  }

  function rgbOf(hex) {
    var h = String(hex || '').replace('#', '');
    if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  function rgbToHex(rgb) {
    return '#' + rgb.map(function (v) {
      var s = Math.max(0, Math.min(255, Math.round(v))).toString(16).toUpperCase();
      return s.length < 2 ? '0' + s : s;
    }).join('');
  }
  function mixHex(a, b, ratio) {
    var ca = rgbOf(a), cb = rgbOf(b);
    return rgbToHex([
      ca[0] + (cb[0] - ca[0]) * ratio,
      ca[1] + (cb[1] - ca[1]) * ratio,
      ca[2] + (cb[2] - ca[2]) * ratio
    ]);
  }
  function systemDark() {
    try { return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches); } catch (e) { return false; }
  }
  function isDarkNow() {
    var mode = Store.state.settings.colorMode;
    return mode === 'dark' || (mode === 'system' && systemDark());
  }
  function applyTheme() {
    var st = Store.state.settings;
    var dark = isDarkNow();
    document.documentElement.setAttribute('data-color-mode', dark ? 'dark' : 'light');
    var preset = (st.themeIndex >= 0 && st.themeIndex < THEMES.length) ? THEMES[st.themeIndex] : null;
    var base = preset ? preset.color : (tryNormalizeHex(st.customHex) || '#F0605F');
    var rgb = rgbOf(base);
    document.documentElement.style.setProperty('--primary', base);
    document.documentElement.style.setProperty('--primary-rgb', rgb.join(','));
    var end = preset ? preset.end : mixHex(base, '#FFFFFF', 0.25);
    document.documentElement.style.setProperty('--primary-end', end);
    var lum = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
    document.documentElement.style.setProperty('--on-primary', lum > 0.72 ? '#18202B' : '#FFFFFF');
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#000000' : '#F5F6F8');
  }

  // ---------- 工具 ----------
  function dateFromDay(day) {
    var d = new Date(day * 86400000);
    return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
  }
  function fileStamp() {
    var d = new Date();
    return d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '-' + pad2(d.getHours()) + pad2(d.getMinutes());
  }
  function fmtDuration(sec) {
    if (sec < 60) return sec + ' 秒';
    return Math.floor(sec / 60) + ' 分 ' + (sec % 60) + ' 秒';
  }
  function clampInt(raw, lo, hi, fallback) {
    var n = parseInt(raw, 10);
    if (!isFinite(n)) n = fallback;
    return Math.max(lo, Math.min(hi, n));
  }
  function downloadText(filename, text, mime) {
    var blob = new Blob([text], { type: mime + ';charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      if (a.parentNode) a.parentNode.removeChild(a);
      URL.revokeObjectURL(url);
    }, 300);
  }
  function deckOptionList(selectedId, exclude) {
    var rows = Store.deckRows();
    var html = '';
    rows.forEach(function (r) {
      if (exclude && exclude[r.deck.id]) return;
      var indent = '';
      for (var i = 0; i < r.depth; i++) indent += '\u3000';
      html += '<option value="' + r.deck.id + '"' + (r.deck.id === selectedId ? ' selected' : '') + '>' + indent + esc(r.deck.name) + '</option>';
    });
    return html;
  }
  function defaultDeckForNew() {
    if (UI.tab === 'cards' && UI.cardFilter.deckId > 0 && Store.getDeck(UI.cardFilter.deckId)) return UI.cardFilter.deckId;
    var rows = Store.deckRows();
    return rows.length > 0 ? rows[0].deck.id : Store.state.decks[0].id;
  }

  // ---------- 导航与总渲染 ----------
  var TITLES = { home: '首页', cards: '卡片', stats: '统计', settings: '设置', study: '学习' };

  function render() {
    titleEl.textContent = TITLES[UI.tab] || '星卡片';
    topAddBtn.classList.toggle('hidden', !(UI.tab === 'home' || UI.tab === 'cards'));
    $$('.nav-item, .tab-item').forEach(function (el) {
      var nav = el.getAttribute('data-nav');
      var active = UI.tab === 'study' ? nav === 'home' : nav === UI.tab;
      el.classList.toggle('active', active);
    });
    var html = '';
    if (UI.tab === 'home') html = renderHome();
    else if (UI.tab === 'cards') html = renderCards();
    else if (UI.tab === 'stats') html = renderStats();
    else if (UI.tab === 'settings') html = renderSettings();
    else if (UI.tab === 'study') html = renderStudy();
    viewEl.innerHTML = html;
  }

  function switchTab(tab) {
    if (tab === UI.tab && tab !== 'study') { window.scrollTo(0, 0); return; }
    UI.tab = tab;
    UI.study = null;
    render();
    window.scrollTo(0, 0);
  }

  // ---------- 首页 ----------
  function renderHome() {
    var s = Store;
    var totals = { due: 0, dueNew: 0, dueRev: 0, dueLearn: 0 };
    s.decksVM.forEach(function (vm) {
      var d = vm.deck;
      var parent = d.parentId > 0 ? s.getVM(d.parentId) : null;
      if (d.parentId <= 0 || !parent || parent === vm) {
        totals.due += vm.due;
        totals.dueNew += vm.dueNew;
        totals.dueRev += vm.dueRev;
        totals.dueLearn += vm.dueLearn;
      }
    });

    var html = '';
    html += '<section class="card hero">' +
      '<div class="hero-info">' +
        '<div class="eyebrow">今日待学</div>' +
        '<div class="hero-num">' + totals.due + '<span>张</span></div>' +
        '<div class="hero-chips">' +
          '<span class="chip primary">新卡 ' + totals.dueNew + '</span>' +
          '<span class="chip">复习 ' + totals.dueRev + '</span>' +
          '<span class="chip">学习中 ' + totals.dueLearn + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="hero-actions">' +
        '<button class="btn btn-primary btn-lg" type="button" data-action="study-all"' + (totals.due === 0 ? ' disabled' : '') + '>开始学习</button>' +
        (totals.due === 0 ? '<div class="hero-done">今日任务已完成，可以加几张新卡</div>' : '') +
      '</div>' +
    '</section>';

    html += '<div class="stat-grid">' +
      statCell(s.streak + ' 天', '连续打卡') +
      statCell(s.todayRevDone, '今日已复习') +
      statCell(s.monthCheckDays + ' 天', '本月打卡') +
      statCell(s.totalCards, '卡片总数') +
    '</div>';

    var rows = s.deckRows();
    html += '<div class="section-head"><h2>牌组</h2>' +
      '<button class="btn btn-ghost btn-sm" type="button" data-action="add-deck">＋ 新建牌组</button></div>';

    if (rows.length === 0) {
      html += '<div class="card empty"><b>还没有牌组</b>点击「新建牌组」开始整理记忆卡</div>';
    } else {
      html += '<div class="deck-list">';
      rows.forEach(function (r) {
        var d = r.deck;
        var vm = s.getVM(d.id) || { due: 0, dueNew: 0, dueRev: 0, dueLearn: 0, total: 0 };
        var canDelete = s.state.decks.length > 1;
        html += '<div class="card deck-row" style="margin-left:' + (r.depth * 22) + 'px">' +
          '<div class="deck-main">' +
            '<div class="deck-name">' + esc(d.name) + '</div>' +
            '<div class="deck-meta">待学 ' + vm.due + ' · 新卡 ' + vm.dueNew + ' / 复习 ' + vm.dueRev + ' / 学习中 ' + vm.dueLearn + ' · 共 ' + vm.total + ' 张</div>' +
          '</div>' +
          '<div class="deck-actions">' +
            '<button class="btn btn-primary btn-sm" type="button" data-action="study-deck" data-deck="' + d.id + '"' + (vm.due === 0 ? ' disabled' : '') + '>学习</button>' +
            '<button class="btn btn-ghost btn-sm" type="button" data-action="add-note" data-deck="' + d.id + '">加卡</button>' +
            '<button class="btn btn-ghost btn-sm" type="button" data-action="edit-deck" data-deck="' + d.id + '">选项</button>' +
            '<button class="btn btn-ghost btn-sm" type="button" data-action="delete-deck" data-deck="' + d.id + '"' + (canDelete ? '' : ' disabled title="至少保留一个牌组"') + '>删除</button>' +
          '</div>' +
        '</div>';
      });
      html += '</div>';
    }
    return html;
  }

  function statCell(v, label) {
    return '<div class="card stat-cell"><div class="v">' + esc(v) + '</div><div class="l">' + esc(label) + '</div></div>';
  }

  // ---------- 卡片浏览器 ----------
  function filteredCards() {
    var s = Store;
    var f = UI.cardFilter;
    var q = f.q.trim().toLowerCase();
    var idset = null;
    if (f.deckId > 0 && s.getDeck(f.deckId)) {
      idset = {};
      s.descendants(f.deckId).forEach(function (id) { idset[id] = true; });
    }
    var cardByNote = {};
    s.state.cards.forEach(function (c) { cardByNote[c.noteId] = c; });
    var out = [];
    s.state.notes.forEach(function (n) {
      var c = cardByNote[n.id];
      if (!c) return;
      if (idset && !idset[c.deckId]) return;
      if (f.state !== 'all') {
        if (f.state === 'suspended') {
          if (c.suspended !== 1) return;
        } else {
          if (c.suspended === 1) return;
          if (f.state === 'new' && c.state !== S.STATE_NEW) return;
          if (f.state === 'learn' && !(c.state === S.STATE_LEARN || c.state === S.STATE_RELEARN)) return;
          if (f.state === 'review' && c.state !== S.STATE_REVIEW) return;
        }
      }
      if (q) {
        var hay = (n.front + '\n' + n.back + '\n' + n.tags).toLowerCase();
        if (hay.indexOf(q) < 0) return;
      }
      out.push({ note: n, card: c });
    });
    out.sort(function (a, b) { return (b.card.created - a.card.created) || (b.card.id - a.card.id); });
    return out;
  }

  function renderCardListInner() {
    var list = filteredCards();
    if (list.length === 0) {
      var hasAny = Store.state.cards.length > 0;
      return '<div class="card empty">' + (hasAny
        ? '<b>没有符合条件的卡片</b>换个关键词或筛选条件试试'
        : '<b>还没有卡片</b>点击右上角「新建卡片」，或回到首页在牌组里加卡') + '</div>';
    }
    var deckName = {};
    Store.state.decks.forEach(function (d) { deckName[d.id] = d.name; });
    var html = '<div class="card-list">';
    list.forEach(function (item) {
      var n = item.note, c = item.card;
      var badgeCls = c.suspended === 1 ? 'susp' : c.state === S.STATE_NEW ? 'new' : (c.state === S.STATE_LEARN || c.state === S.STATE_RELEARN) ? 'learn' : 'review';
      var badgeText = S.stateLabel(c.state, c.suspended);
      var tags = (n.tags || '').split(/\s+/).filter(Boolean).map(function (t) { return '<span class="chip">#' + esc(t) + '</span>'; }).join('');
      html += '<div class="card card-item">' +
        '<div class="card-item-main">' +
          '<div class="card-item-front">' + (esc(n.front) || '（空白正面）') + '</div>' +
          '<div class="card-item-back">' + (esc(n.back) || '（空白背面）') + '</div>' +
          '<div class="card-item-meta">' +
            '<span class="badge ' + badgeCls + '">' + esc(badgeText) + '</span>' +
            '<span>' + esc(deckName[c.deckId] || '未知牌组') + '</span>' +
            '<span>' + esc(S.dueLabel(c)) + '</span>' + tags +
          '</div>' +
        '</div>' +
        '<div class="card-item-actions">' +
          '<button class="btn btn-ghost btn-sm" type="button" data-action="edit-note" data-note="' + n.id + '">编辑</button>' +
          '<button class="btn btn-ghost btn-sm" type="button" data-action="toggle-suspend" data-card="' + c.id + '" data-suspend="' + (c.suspended === 1 ? '0' : '1') + '">' + (c.suspended === 1 ? '恢复' : '暂停') + '</button>' +
          '<button class="btn btn-ghost btn-sm" type="button" data-action="delete-note" data-note="' + n.id + '">删除</button>' +
        '</div>' +
      '</div>';
    });
    html += '</div>';
    return html;
  }

  function renderCards() {
    var f = UI.cardFilter;
    if (f.deckId > 0 && !Store.getDeck(f.deckId)) f.deckId = 0;
    var stateOpts = [['all', '全部状态'], ['new', '新卡'], ['learn', '学习中'], ['review', '复习'], ['suspended', '已暂停']];
    var html = '<div class="toolbar">' +
      '<input id="cardSearch" class="input" type="search" placeholder="搜索正面、背面或标签" value="' + esc(f.q) + '" autocomplete="off">' +
      '<select id="filterDeck" class="select" aria-label="按牌组筛选"><option value="0">全部牌组</option>' + deckOptionList(f.deckId, null) + '</select>' +
      '<select id="filterState" class="select" aria-label="按状态筛选">' +
        stateOpts.map(function (o) { return '<option value="' + o[0] + '"' + (f.state === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') +
      '</select>' +
    '</div>' +
    '<div id="cardListWrap">' + renderCardListInner() + '</div>';
    return html;
  }

  // ---------- 统计 ----------
  function renderStats() {
    var s = Store;
    var hm = s.heatmap(182);
    var cells = hm.map(function (d) {
      var c = d.count;
      var lv = c === 0 ? 0 : c <= 2 ? 1 : c <= 5 ? 2 : c <= 10 ? 3 : 4;
      return '<i class="hm-cell' + (lv ? ' l' + lv : '') + '" title="' + dateFromDay(d.day) + '：' + c + ' 次"></i>';
    }).join('');

    var fc = s.forecast(30);
    var fcSum = fc.reduce(function (a, b) { return a + b; }, 0);
    var maxF = Math.max.apply(null, fc.concat([1]));
    var bars = fc.map(function (v, i) {
      var h = v > 0 ? Math.max(6, Math.round(v / maxF * 100)) : 2;
      var label = i === 0 ? '今天' : i + ' 天后';
      return '<div class="bar' + (i === 0 ? ' today' : '') + '" style="height:' + h + '%" title="' + label + '：' + v + ' 张"></div>';
    }).join('');

    var gc = s.gradeCounts(30);
    var gcTotal = gc[0] + gc[1] + gc[2] + gc[3];
    var gradeColors = ['#E5484D', '#F08A24', 'var(--primary)', 'var(--primary-end)'];
    var gradeRows = S.GRADE_NAMES.map(function (name, i) {
      var pct = gcTotal ? Math.round(gc[i] / gcTotal * 100) : 0;
      return '<div class="dist-row"><span class="dist-label">' + name + '</span>' +
        '<div class="dist-track"><i style="width:' + pct + '%;background:' + gradeColors[i] + '"></i></div>' +
        '<span class="dist-val">' + gc[i] + ' 次</span></div>';
    }).join('');

    var ib = s.intervalBuckets();
    var ibTotal = ib.reduce(function (a, b) { return a + b; }, 0);
    var ibLabels = ['<1 天', '1–2 天', '2–4 天', '4–8 天', '8–22 天', '≥22 天'];
    var ibRows = ibLabels.map(function (label, i) {
      var pct = ibTotal ? Math.round(ib[i] / ibTotal * 100) : 0;
      return '<div class="dist-row"><span class="dist-label">' + label + '</span>' +
        '<div class="dist-track"><i style="width:' + pct + '%;background:rgba(var(--primary-rgb),.65)"></i></div>' +
        '<span class="dist-val">' + ib[i] + ' 次</span></div>';
    }).join('');

    var sc = s.cardStateCounts();
    var pills = [
      ['新卡', sc.newCount], ['学习中', sc.learnCount], ['重学', sc.relearnCount],
      ['欠熟练', sc.young], ['已熟练', sc.mature], ['已暂停', sc.suspended]
    ].map(function (p) {
      return '<div class="state-pill"><span>' + p[0] + '</span><b>' + p[1] + '</b></div>';
    }).join('');

    var html = '';
    html += '<div class="stats-grid">' +
      statCell(s.todayRevDone, '今日已复习') +
      statCell(s.streak + ' 天', '连续打卡') +
      statCell(Math.round(s.retention * 100) + '%', '近30天保持率') +
      statCell(s.totalCards, '卡片总数') +
    '</div>';

    html += '<div class="card panel"><h3>复习热力图<small>近 26 周 · 共 ' + hm.reduce(function (a, b) { return a + b.count; }, 0) + ' 次</small></h3>' +
      '<div class="heatmap">' + cells + '</div>' +
      '<div class="heat-legend"><span>少</span><i></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i><span>多</span></div>' +
    '</div>';

    html += '<div class="card panel"><h3>未来 30 天到期预测<small>共 ' + fcSum + ' 张</small></h3>' +
      '<div class="forecast">' + bars + '</div>' +
      '<div class="forecast-axis"><span>今天</span><span>15 天后</span><span>30 天后</span></div>' +
    '</div>';

    html += '<div class="card panel"><h3>评分分布<small>近 30 天 · ' + gcTotal + ' 次</small></h3>' + gradeRows + '</div>';

    html += '<div class="card panel"><h3>间隔分布<small>复习后间隔 · ' + ibTotal + ' 次</small></h3>' + ibRows + '</div>';

    html += '<div class="card panel"><h3>卡片状态<small>共 ' + s.totalCards + ' 张（不含暂停）</small></h3>' +
      '<div class="state-pills">' + pills + '</div></div>';

    return html;
  }

  // ---------- 设置 ----------
  function renderSettings() {
    var st = Store.state.settings;
    var mode = st.colorMode;
    var modes = [['system', '跟随系统'], ['light', '浅色'], ['dark', '深色']];
    var seg = modes.map(function (m) {
      return '<button type="button" data-action="set-color-mode" data-mode="' + m[0] + '"' + (mode === m[0] ? ' class="active"' : '') + '>' + m[1] + '</button>';
    }).join('');
    var isCustom = !(st.themeIndex >= 0 && st.themeIndex < THEMES.length);
    var currentName = isCustom ? ('自定义 ' + (tryNormalizeHex(st.customHex) || '#F0605F')) : (THEMES[st.themeIndex].name + ' · ' + THEMES[st.themeIndex].group);
    var swatches = THEMES.map(function (t, i) {
      return '<button class="swatch' + (!isCustom && st.themeIndex === i ? ' selected' : '') + '" type="button" data-action="pick-theme" data-index="' + i + '" title="' + esc(t.name) + '（' + esc(t.group) + '）" style="background:' + t.color + '"></button>';
    }).join('');

    var html = '';
    html += '<div class="card set-card">' +
      '<h3>外观</h3>' +
      '<div class="set-row"><div><b>深浅模式</b><p>跟随系统时随设备自动切换</p></div><div class="seg">' + seg + '</div></div>' +
      '<div class="set-block"><b>主题色</b><p>当前：' + esc(currentName) + '（共 30 个预设，与鸿蒙端一致）</p>' +
        '<div class="swatch-grid">' + swatches + '</div>' +
        '<div class="custom-hex"><input id="customHexInput" class="input" maxlength="7" placeholder="#F0605F" value="' + esc(isCustom ? (tryNormalizeHex(st.customHex) || '#F0605F') : '#F0605F') + '" autocomplete="off" spellcheck="false">' +
        '<button class="btn btn-ghost btn-sm" type="button" data-action="apply-custom-hex">应用自定义颜色</button></div>' +
      '</div>' +
    '</div>';

    html += '<div class="card set-card">' +
      '<h3>数据</h3>' +
      '<div class="data-row"><div><b>导出备份</b><p>下载 JSON 备份，格式与鸿蒙端互通，可在鸿蒙端「导入备份」恢复</p></div><button class="btn btn-ghost btn-sm" type="button" data-action="export-backup">导出备份</button></div>' +
      '<div class="data-row"><div><b>导入备份</b><p>追加导入网页端或鸿蒙端导出的 JSON 备份，不会覆盖现有数据</p></div><button class="btn btn-ghost btn-sm" type="button" data-action="import-backup">选择文件</button></div>' +
      '<div class="data-row"><div><b>导出笔记 CSV</b><p>导出全部笔记的表格文件（含 BOM，可直接用 Excel 打开）</p></div><button class="btn btn-ghost btn-sm" type="button" data-action="export-csv">导出 CSV</button></div>' +
      '<div class="data-row"><div><b>清空全部数据</b><p>删除本机所有牌组、卡片与复习记录，不可恢复</p></div><button class="btn btn-danger btn-sm" type="button" data-action="clear-data">清空数据</button></div>' +
      '<input type="file" id="backupFile" accept=".json,application/json" class="hidden">' +
    '</div>';

    html += '<div class="card set-card">' +
      '<h3>关于</h3>' +
      '<p class="about-line"><b>星卡片 1.0.0 · Flasher 网页版</b></p>' +
      '<p class="about-line">调度算法与鸿蒙端一致：学习步骤、毕业间隔、轻松间隔、熟练度系数（简化 SM-2）。</p>' +
      '<p class="about-line">所有数据仅保存在当前浏览器本地（localStorage），清除浏览器数据会丢失，请定期导出备份。</p>' +
      '<p class="about-line">云同步暂未开放：后端目前为明文 HTTP 接口，HTTPS 页面会被浏览器拦截混合内容，等后端接入 HTTPS 后再接入账号与同步。</p>' +
    '</div>';

    return html;
  }

  // ---------- 学习 ----------
  function studyDeck(st, card) {
    var d = st.deckId > 0 ? Store.getDeck(st.deckId) : null;
    if (!d) d = Store.getDeck(card.deckId);
    if (!d) d = Store.state.decks[0];
    return d;
  }

  function startStudy(deckId) {
    var deck = deckId > 0 ? Store.getDeck(deckId) : null;
    if (deckId > 0 && !deck) { toast('牌组不存在'); return; }
    var queue = Store.buildQueue(deckId, false);
    if (queue.length === 0) { toast('当前没有待学卡片，先去加几张卡吧'); return; }
    UI.study = {
      deckId: deckId,
      deckName: deck ? deck.name : '全部牌组',
      queue: queue,
      initialCount: queue.length,
      idx: 0,
      flipped: false,
      reviewed: 0,
      againCount: 0,
      startAt: Date.now(),
      cardShownAt: Date.now(),
      undo: null,
      finished: false
    };
    UI.tab = 'study';
    render();
    window.scrollTo(0, 0);
  }

  function advanceStudy(st) {
    st.idx++;
    st.flipped = false;
    st.cardShownAt = Date.now();
    if (st.idx >= st.queue.length) st.finished = true;
  }

  function flipCard() {
    var st = UI.study;
    if (!st || st.finished || st.flipped) return;
    st.flipped = true;
    var y = window.scrollY;
    render();
    window.scrollTo(0, y);
  }

  function gradeStudy(g) {
    var st = UI.study;
    if (!st || st.finished || !st.flipped || !(g >= 0 && g <= 3)) return;
    var card = Store.getCard(st.queue[st.idx]);
    if (!card) {
      advanceStudy(st);
      render();
      return;
    }
    var deck = studyDeck(st, card);
    var elapsed = Math.max(0, Math.round((Date.now() - st.cardShownAt) / 1000));
    var res = Store.gradeCard(card, g, deck, elapsed, false);
    st.reviewed++;
    if (g === S.G_AGAIN) st.againCount++;
    var undo = { snapshot: res.snapshot, revlogId: res.revlogId, grade: g, inserted: false, insertAt: -1 };
    if (card.state === S.STATE_LEARN || card.state === S.STATE_RELEARN) {
      var insertAt = Math.min(st.idx + 4, st.queue.length);
      st.queue.splice(insertAt, 0, card.id);
      undo.inserted = true;
      undo.insertAt = insertAt;
    }
    st.undo = undo;
    advanceStudy(st);
    render();
    window.scrollTo(0, 0);
  }

  function undoStudy() {
    var st = UI.study;
    if (!st || !st.undo) return;
    var u = st.undo;
    if (u.inserted && u.insertAt >= 0 && u.insertAt < st.queue.length) st.queue.splice(u.insertAt, 1);
    Store.undoGrade(u.snapshot, u.revlogId);
    if (st.idx > 0) st.idx--;
    st.reviewed = Math.max(0, st.reviewed - 1);
    if (u.grade === S.G_AGAIN) st.againCount = Math.max(0, st.againCount - 1);
    st.undo = null;
    st.flipped = false;
    st.finished = false;
    st.cardShownAt = Date.now();
    toast('已撤销上次评分');
    var y = window.scrollY;
    render();
    window.scrollTo(0, y);
  }

  function renderSummary(st) {
    var elapsed = Math.max(0, Math.round((Date.now() - st.startAt) / 1000));
    return '<div class="card summary">' +
      '<div class="big" style="color:var(--primary)">✓</div>' +
      '<h2>本轮学习完成</h2>' +
      '<p>' + esc(st.deckName) + '</p>' +
      '<div class="summary-stats">' +
        '<div class="summary-stat"><b>' + st.reviewed + '</b><span>复习张数</span></div>' +
        '<div class="summary-stat"><b>' + st.againCount + '</b><span>重来次数</span></div>' +
        '<div class="summary-stat"><b>' + fmtDuration(elapsed) + '</b><span>用时</span></div>' +
        '<div class="summary-stat"><b>' + st.initialCount + '</b><span>初始数量</span></div>' +
      '</div>' +
      '<div class="summary-actions">' +
        (st.undo ? '<button class="btn btn-ghost" type="button" data-action="study-undo">撤销上次</button>' : '') +
        '<button class="btn btn-primary" type="button" data-action="study-again" data-deck="' + st.deckId + '">再学一轮</button>' +
        '<button class="btn btn-ghost" type="button" data-action="study-back">返回首页</button>' +
      '</div>' +
    '</div>';
  }

  function renderStudy() {
    var st = UI.study;
    if (!st) return '';
    if (st.finished) return '<div class="study-wrap">' + renderSummary(st) + '</div>';
    var card = Store.getCard(st.queue[st.idx]);
    if (!card) {
      advanceStudy(st);
      if (st.finished) return '<div class="study-wrap">' + renderSummary(st) + '</div>';
      return '<div class="study-wrap"><div class="card empty"><b>卡片已不存在</b>返回首页重新开始学习</div></div>';
    }
    var note = Store.getNote(card.noteId);
    if (!note) {
      advanceStudy(st);
      if (st.finished) return '<div class="study-wrap">' + renderSummary(st) + '</div>';
      return '<div class="study-wrap"><div class="card empty"><b>笔记已不存在</b>返回首页重新开始学习</div></div>';
    }
    var deck = studyDeck(st, card);
    var total = st.queue.length;
    var pct = total > 0 ? Math.round(st.idx / total * 100) : 0;
    var tags = (note.tags || '').split(/\s+/).filter(Boolean).map(function (t) {
      return '<span class="chip">#' + esc(t) + '</span>';
    }).join('');

    var html = '<div class="study-wrap">';
    html += '<div class="study-top">' +
      '<button class="btn btn-ghost btn-sm" type="button" data-action="study-back">← 返回</button>' +
      '<div class="study-title">' + esc(st.deckName) + ' · 第 ' + (st.idx + 1) + ' / ' + total + ' 张</div>' +
      '<div class="study-top-actions">' + (st.undo ? '<button class="btn btn-ghost btn-sm" type="button" data-action="study-undo">撤销</button>' : '<span></span>') + '</div>' +
    '</div>';
    html += '<div class="progress"><i style="width:' + pct + '%"></i></div>';

    html += '<article class="card flash-card" data-action="study-flip" role="button" tabindex="0" aria-label="点击翻面">' +
      '<div class="flash-side-label">正面</div>' +
      '<div class="flash-text">' + nl2br(note.front || '（空白正面）') + '</div>';
    if (st.flipped) {
      html += '<div class="flash-divider"></div>' +
        '<div class="flash-back"><div class="flash-side-label">背面</div>' +
        '<div class="flash-text">' + nl2br(note.back || '（空白背面）') + '</div></div>';
    }
    if (tags) html += '<div class="flash-tags">' + tags + '</div>';
    html += '</article>';

    if (st.flipped) {
      var pv = S.previews(card, deck);
      html += '<div class="grade-row">';
      for (var g = 0; g < 4; g++) {
        html += '<button class="grade-btn" type="button" data-action="study-grade" data-grade="' + g + '">' +
          S.GRADE_NAMES[g] + '<small>' + esc(pv[g]) + '</small></button>';
      }
      html += '</div>';
      html += '<div class="flash-hint">键盘：空格翻面 · 1–4 评分 · Z 撤销 · Esc 退出</div>';
    } else {
      html += '<div class="flash-hint">点击卡片或按空格翻面</div>';
    }
    html += '</div>';
    return html;
  }

  // ---------- 弹窗 ----------
  function openModal(html) {
    modalRoot.innerHTML = '<div class="modal-mask" data-modal-mask><div class="modal" role="dialog" aria-modal="true">' + html + '</div></div>';
    var first = modalRoot.querySelector('input:not([type="hidden"]), textarea, select');
    if (first) {
      setTimeout(function () {
        try { first.focus(); } catch (e) {}
      }, 30);
    }
  }

  function closeModal() {
    modalRoot.innerHTML = '';
    UI.modal = null;
  }

  function openConfirm(title, messageHtml, okLabel, onOk) {
    UI.modal = { type: 'confirm', onOk: onOk };
    openModal('<h3>' + esc(title) + '</h3>' +
      '<p class="modal-note" style="font-size:13px;color:var(--text-2);line-height:1.65">' + messageHtml + '</p>' +
      '<div class="modal-foot"><button class="btn btn-ghost" type="button" data-modal-close>取消</button>' +
      '<button class="btn btn-danger" type="button" data-modal-ok>' + esc(okLabel) + '</button></div>');
  }

  function openDeckDialog(deckId) {
    var deck = deckId > 0 ? Store.getDeck(deckId) : null;
    if (deckId > 0 && !deck) { toast('牌组不存在'); return; }
    var isEdit = !!deck;
    var d = deck || { id: 0, name: '', parentId: -1, newPerDay: 20, revPerDay: 200, steps: [1, 10], graduateInterval: 1, easyInterval: 4 };
    UI.modal = { type: 'deck', deckId: d.id };
    var exclude = null;
    if (isEdit) {
      exclude = {};
      Store.descendants(deck.id).forEach(function (id) { exclude[id] = true; });
    }
    var parentOpts = '<option value="-1"' + (d.parentId <= 0 ? ' selected' : '') + '>无（顶层牌组）</option>' + deckOptionList(d.parentId, exclude);
    openModal('<h3>' + (isEdit ? '牌组选项' : '新建牌组') + '</h3>' +
      '<form id="deckForm">' +
        '<div class="form-row"><label>名称</label><input class="input" name="name" maxlength="40" required value="' + esc(d.name) + '" placeholder="例如：SAT 词汇"></div>' +
        '<div class="form-row"><label>父牌组</label><select class="select" name="parentId">' + parentOpts + '</select></div>' +
        '<div class="form-grid">' +
          '<div class="form-row"><label>每日新卡上限</label><input class="input" name="newPerDay" type="number" min="0" max="9999" value="' + d.newPerDay + '"></div>' +
          '<div class="form-row"><label>每日复习上限</label><input class="input" name="revPerDay" type="number" min="0" max="9999" value="' + d.revPerDay + '"></div>' +
        '</div>' +
        '<div class="form-row"><label>学习步骤（分钟，逗号分隔）</label><input class="input" name="steps" value="' + esc(d.steps.join(',')) + '" placeholder="1,10"></div>' +
        '<div class="form-grid">' +
          '<div class="form-row"><label>毕业间隔（天）</label><input class="input" name="graduateInterval" type="number" min="1" max="3650" value="' + d.graduateInterval + '"></div>' +
          '<div class="form-row"><label>轻松间隔（天）</label><input class="input" name="easyInterval" type="number" min="2" max="3650" value="' + d.easyInterval + '"></div>' +
        '</div>' +
        '<p class="modal-note">学习步骤内选择「良好」走到最后一步即毕业；「轻松」直接按轻松间隔毕业。顶层牌组的今日新卡上限为其所有子牌组上限之和。</p>' +
        '<div class="modal-foot"><button class="btn btn-ghost" type="button" data-modal-close>取消</button><button class="btn btn-primary" type="submit">保存</button></div>' +
      '</form>');
  }

  function openNoteDialog(noteId, deckId) {
    var note = noteId > 0 ? Store.getNote(noteId) : null;
    if (noteId > 0 && !note) { toast('卡片不存在'); return; }
    var isEdit = !!note;
    var n = note || { front: '', back: '', tags: '', deckId: deckId };
    if (!isEdit && (!n.deckId || !Store.getDeck(n.deckId))) n.deckId = defaultDeckForNew();
    UI.modal = { type: 'note', noteId: isEdit ? note.id : 0 };
    openModal('<h3>' + (isEdit ? '编辑卡片' : '新建卡片') + '</h3>' +
      '<form id="noteForm">' +
        '<div class="form-row"><label>牌组</label><select class="select" name="deckId">' + deckOptionList(n.deckId, null) + '</select></div>' +
        '<div class="form-row"><label>正面（问题 / 提示）</label><textarea class="textarea" name="front" rows="4" placeholder="要记住的问题">' + esc(n.front) + '</textarea></div>' +
        '<div class="form-row"><label>背面（答案 / 解释）</label><textarea class="textarea" name="back" rows="4" placeholder="答案或补充说明">' + esc(n.back) + '</textarea></div>' +
        '<div class="form-row"><label>标签（空格分隔，可留空）</label><input class="input" name="tags" value="' + esc(n.tags) + '" placeholder="例如：数学 单词" autocomplete="off"></div>' +
        '<div class="modal-foot"><button class="btn btn-ghost" type="button" data-modal-close>取消</button><button class="btn btn-primary" type="submit">保存</button></div>' +
      '</form>');
  }

  function submitDeckForm(form) {
    if (!UI.modal || UI.modal.type !== 'deck') return;
    var deckId = UI.modal.deckId;
    var fd = new FormData(form);
    var name = String(fd.get('name') || '').trim();
    if (!name) { toast('请填写牌组名称'); return; }
    var parentId = parseInt(fd.get('parentId'), 10);
    if (!(parentId > 0)) parentId = -1;
    if (deckId > 0) {
      if (parentId === deckId || Store.descendants(deckId).indexOf(parentId) >= 0) {
        toast('不能选择自身或子牌组作为父牌组');
        return;
      }
    }
    if (parentId > 0 && !Store.getDeck(parentId)) parentId = -1;
    var newPerDay = clampInt(fd.get('newPerDay'), 0, 9999, 20);
    var revPerDay = clampInt(fd.get('revPerDay'), 0, 9999, 200);
    var steps = DB.parseSteps(String(fd.get('steps') || ''));
    var grad = clampInt(fd.get('graduateInterval'), 1, 3650, 1);
    var easy = clampInt(fd.get('easyInterval'), 2, 3650, 4);
    if (easy < grad + 2) easy = grad + 2;
    Store.saveDeck({
      id: deckId, name: name, parentId: parentId, newPerDay: newPerDay, revPerDay: revPerDay,
      steps: steps, graduateInterval: grad, easyInterval: easy
    });
    closeModal();
    toast(deckId > 0 ? '已保存牌组选项' : '已创建牌组');
    render();
  }

  function submitNoteForm(form) {
    if (!UI.modal || UI.modal.type !== 'note') return;
    var noteId = UI.modal.noteId;
    var fd = new FormData(form);
    var deckId = parseInt(fd.get('deckId'), 10);
    if (!(deckId > 0) || !Store.getDeck(deckId)) deckId = defaultDeckForNew();
    var front = String(fd.get('front') || '').trim();
    var back = String(fd.get('back') || '').replace(/\r\n/g, '\n').trim();
    var tags = String(fd.get('tags') || '').trim().replace(/\s+/g, ' ');
    if (!front) { toast('请填写正面内容'); return; }
    if (noteId > 0) {
      Store.updateNote(noteId, deckId, front, back, tags);
      toast('已保存卡片');
    } else {
      Store.addNote(deckId, front, back, tags);
      toast('已添加卡片');
    }
    closeModal();
    render();
  }

  function handleImportFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(String(reader.result || ''));
        var stat = DB.importBackup(Store.state, data);
        Store.persist();
        applyTheme();
        toast('已导入：' + stat.decks + ' 个牌组、' + stat.cards + ' 张卡片、' + stat.revlog + ' 条复习记录');
        render();
      } catch (err) {
        toast('导入失败：' + (err && err.message ? err.message : '文件格式不正确'));
      }
    };
    reader.onerror = function () { toast('读取文件失败'); };
    reader.readAsText(file);
  }

  // ---------- 事件 ----------
  function onViewClick(e) {
    var el = e.target.closest('[data-action]');
    if (!el || el.disabled) return;
    var a = el.getAttribute('data-action');
    var deckId = parseInt(el.getAttribute('data-deck') || '0', 10) || 0;
    var noteId = parseInt(el.getAttribute('data-note') || '0', 10) || 0;
    var cardId = parseInt(el.getAttribute('data-card') || '0', 10) || 0;

    if (a === 'study-all') { startStudy(0); return; }
    if (a === 'study-deck') { startStudy(deckId); return; }
    if (a === 'add-deck') { openDeckDialog(0); return; }
    if (a === 'edit-deck') { openDeckDialog(deckId); return; }
    if (a === 'delete-deck') {
      var d = Store.getDeck(deckId);
      if (!d) return;
      if (Store.state.decks.length <= 1) { toast('至少保留一个牌组'); return; }
      var ids = Store.descendants(deckId);
      var idset = {};
      ids.forEach(function (x) { idset[x] = true; });
      var cardCount = Store.state.cards.filter(function (c) { return idset[c.deckId]; }).length;
      var subCount = ids.length - 1;
      openConfirm('删除牌组', '将删除牌组「<b>' + esc(d.name) + '</b>」' + (subCount > 0 ? '及其 ' + subCount + ' 个子牌组' : '') +
        '，共 <b>' + cardCount + '</b> 张卡片和对应复习记录，<b>无法恢复</b>。', '删除', function () {
        if (UI.cardFilter.deckId > 0 && idset[UI.cardFilter.deckId]) UI.cardFilter.deckId = 0;
        Store.deleteDeck(deckId);
        toast('已删除牌组');
        render();
      });
      return;
    }
    if (a === 'add-note') { openNoteDialog(0, deckId > 0 ? deckId : defaultDeckForNew()); return; }
    if (a === 'edit-note') { openNoteDialog(noteId, 0); return; }
    if (a === 'delete-note') {
      var n = Store.getNote(noteId);
      if (!n) return;
      var brief = n.front.length > 24 ? n.front.slice(0, 24) + '…' : n.front;
      openConfirm('删除卡片', '将删除卡片「<b>' + esc(brief) + '</b>」和它的复习记录，<b>无法恢复</b>。', '删除', function () {
        Store.deleteNote(noteId);
        toast('已删除卡片');
        render();
      });
      return;
    }
    if (a === 'toggle-suspend') {
      var toSuspend = el.getAttribute('data-suspend') === '1';
      Store.setSuspend(cardId, toSuspend);
      toast(toSuspend ? '已暂停卡片' : '已恢复卡片');
      render();
      return;
    }
    if (a === 'study-back') { UI.study = null; UI.tab = 'home'; render(); window.scrollTo(0, 0); return; }
    if (a === 'study-flip') { flipCard(); return; }
    if (a === 'study-grade') { gradeStudy(parseInt(el.getAttribute('data-grade'), 10)); return; }
    if (a === 'study-undo') { undoStudy(); return; }
    if (a === 'study-again') {
      var q = Store.buildQueue(deckId, false);
      if (q.length === 0) { toast('当前没有待学卡片'); return; }
      startStudy(deckId);
      return;
    }
    if (a === 'pick-theme') {
      var idx = parseInt(el.getAttribute('data-index'), 10);
      if (!(idx >= 0 && idx < THEMES.length)) return;
      Store.state.settings.themeIndex = idx;
      Store.persist();
      applyTheme();
      render();
      toast('已切换主题色：' + THEMES[idx].name);
      return;
    }
    if (a === 'apply-custom-hex') {
      var input = $('#customHexInput');
      var hex = tryNormalizeHex(input ? input.value : '');
      if (!hex) { toast('请输入 6 位十六进制颜色，例如 #F0605F'); return; }
      Store.state.settings.customHex = hex;
      Store.state.settings.themeIndex = CUSTOM_THEME;
      Store.persist();
      applyTheme();
      render();
      toast('已应用自定义颜色 ' + hex);
      return;
    }
    if (a === 'set-color-mode') {
      var mode = el.getAttribute('data-mode');
      if (['system', 'light', 'dark'].indexOf(mode) < 0) return;
      Store.state.settings.colorMode = mode;
      Store.persist();
      applyTheme();
      render();
      toast(mode === 'system' ? '已跟随系统深浅色' : mode === 'dark' ? '已切换深色模式' : '已切换浅色模式');
      return;
    }
    if (a === 'export-backup') {
      var data = DB.exportBackup(Store.state);
      downloadText('星卡片备份-' + fileStamp() + '.json', JSON.stringify(data, null, 2), 'application/json');
      toast('备份已导出（' + data.cards.length + ' 张卡片）');
      return;
    }
    if (a === 'import-backup') {
      var fileEl = $('#backupFile');
      if (fileEl) fileEl.click();
      return;
    }
    if (a === 'export-csv') {
      if (Store.state.notes.length === 0) { toast('还没有笔记可导出'); return; }
      downloadText('星卡片笔记-' + fileStamp() + '.csv', DB.exportNotesCsv(Store.state), 'text/csv');
      toast('已导出 ' + Store.state.notes.length + ' 条笔记');
      return;
    }
    if (a === 'clear-data') {
      openConfirm('清空全部数据', '将删除本机所有牌组、卡片与复习记录，并恢复为默认牌组，<b>无法恢复</b>。建议先导出备份。', '清空', function () {
        DB.reset(Store.state);
        UI.cardFilter = { q: '', deckId: 0, state: 'all' };
        Store.persist();
        toast('已清空全部数据');
        render();
      });
      return;
    }
  }

  function onViewInput(e) {
    if (e.target && e.target.id === 'cardSearch') {
      UI.cardFilter.q = e.target.value;
      var wrap = $('#cardListWrap');
      if (wrap) wrap.innerHTML = renderCardListInner();
    }
  }

  function onViewChange(e) {
    var t = e.target;
    if (!t) return;
    if (t.id === 'backupFile') {
      handleImportFile(t.files && t.files[0]);
      t.value = '';
      return;
    }
    if (t.id === 'filterDeck') {
      UI.cardFilter.deckId = parseInt(t.value, 10) || 0;
      render();
      return;
    }
    if (t.id === 'filterState') {
      UI.cardFilter.state = t.value;
      render();
      return;
    }
  }

  function onModalClick(e) {
    if (e.target && e.target.hasAttribute && e.target.hasAttribute('data-modal-mask')) { closeModal(); return; }
    if (e.target.closest('[data-modal-close]')) { closeModal(); return; }
    var ok = e.target.closest('[data-modal-ok]');
    if (ok && UI.modal && UI.modal.type === 'confirm') {
      var cb = UI.modal.onOk;
      closeModal();
      if (cb) cb();
    }
  }

  function onModalSubmit(e) {
    e.preventDefault();
    var form = e.target;
    if (form.id === 'deckForm') submitDeckForm(form);
    else if (form.id === 'noteForm') submitNoteForm(form);
  }

  function onKeydown(e) {
    if (UI.modal) {
      if (e.key === 'Escape') closeModal();
      return;
    }
    if (UI.tab !== 'study' || !UI.study) return;
    var tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    var st = UI.study;
    if (e.key === ' ' || e.key === 'Enter') {
      if (tag === 'BUTTON' || e.ctrlKey || e.metaKey || e.altKey) return;
      if (st.finished) return;
      e.preventDefault();
      flipCard();
      return;
    }
    if (e.key === 'z' || e.key === 'Z' || e.key === 'Backspace') {
      // 总结页同样允许撤销上一次评分
      if (st.undo) {
        e.preventDefault();
        undoStudy();
      }
      return;
    }
    if (e.key === 'Escape') {
      UI.study = null;
      UI.tab = 'home';
      render();
      window.scrollTo(0, 0);
      return;
    }
    if (st.finished) return;
    if (st.flipped && ['1', '2', '3', '4'].indexOf(e.key) >= 0) {
      e.preventDefault();
      gradeStudy(parseInt(e.key, 10) - 1);
      return;
    }
  }

  function bindEvents() {
    viewEl.addEventListener('click', onViewClick);
    viewEl.addEventListener('input', onViewInput);
    viewEl.addEventListener('change', onViewChange);
    modalRoot.addEventListener('click', onModalClick);
    modalRoot.addEventListener('submit', onModalSubmit);
    document.addEventListener('keydown', onKeydown);

    $$('.nav-item, .tab-item').forEach(function (el) {
      el.addEventListener('click', function () { switchTab(el.getAttribute('data-nav')); });
    });
    topAddBtn.addEventListener('click', function () { openNoteDialog(0, defaultDeckForNew()); });

    try {
      var mq = window.matchMedia('(prefers-color-scheme: dark)');
      if (mq && mq.addEventListener) {
        mq.addEventListener('change', function () {
          if (Store.state.settings.colorMode === 'system') applyTheme();
        });
      }
    } catch (e) {}
  }

  function init() {
    viewEl = $('#view');
    titleEl = $('#pageTitle');
    topAddBtn = $('#topAddBtn');
    modalRoot = $('#modalRoot');
    toastRoot = $('#toastRoot');
    Store.init();
    applyTheme();
    bindEvents();
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();