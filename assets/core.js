// 星卡片网页版核心工具层：DOM 助手、格式化、主题、弹窗 / 抽屉 / Toast、图标库
(function (root) {
  'use strict';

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

  // 24×24 线性图标库
  var ICONS = {
    home: '<path d="M3 10.5 12 3l9 7.5V21H3Z"/><path d="M9 21v-7h6v7"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/><path d="m3 17 9 5 9-5" opacity=".55"/>',
    cards: '<rect x="4" y="5" width="16" height="14" rx="3"/><path d="M4 10h16"/><path d="M8 15h4"/>',
    play: '<path d="M7 4.5v15l12-7.5-12-7.5Z"/>',
    shuffle: '<path d="M3 7h4l4 10h6"/><path d="m14 4 3 3-3 3"/><path d="M3 17h4l2.2-5.5"/><path d="M21 7h-3"/><path d="m17 14 3 3-3 3"/><path d="M21 17h-3"/>',
    wrong: '<path d="M5 4h14v17l-7-4-7 4V4Z"/><path d="M9.5 9.5l5 5M14.5 9.5l-5 5"/>',
    stats: '<path d="M5 20V10M12 20V4M19 20v-7"/><path d="M3 20h18"/>',
    history: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    settings: '<circle cx="12" cy="12" r="3.2"/><path d="M12 3v2.4M12 18.6V21M4.2 7.5l2.1 1.2M17.7 15.3l2.1 1.2M4.2 16.5l2.1-1.2M17.7 8.7l2.1-1.2"/>',
    help: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5v-15Z"/><path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5A2.5 2.5 0 0 1 4 20.5Z"/><path d="M9 8h7M9 11.5h5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13"/><path d="M10 11v6M14 11v6"/>',
    pause: '<circle cx="12" cy="12" r="8.5"/><path d="M10 9v6M14 9v6"/>',
    star: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9 6.8 19.7l1-5.9L3.5 9.7l5.9-.8L12 3.5Z" fill="currentColor" stroke="none"/>',
    starLine: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9 6.8 19.7l1-5.9L3.5 9.7l5.9-.8L12 3.5Z"/>',
    flag: '<path d="M5 21V4"/><path d="M5 5h11l-2 3.5 2 3.5H5"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    check: '<path d="m4.5 12.5 5 5L19.5 6.5"/>',
    chevronLeft: '<path d="m15 6-6 6 6 6"/>',
    chevronRight: '<path d="m9 6 6 6-6 6"/>',
    chevronDown: '<path d="m6 9 6 6 6-6"/>',
    chevronUp: '<path d="m6 15 6-6 6 6"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
    filter: '<path d="M4 5h16l-6 7.5V19l-4 2v-8.5L4 5Z"/>',
    download: '<path d="M12 4v11"/><path d="m7.5 11 4.5 4.5L16.5 11"/><path d="M4 20h16"/>',
    upload: '<path d="M12 16V5"/><path d="m7.5 9 4.5-4.5L16.5 9"/><path d="M4 20h16"/>',
    sparkle: '<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z"/><path d="m19 16 .8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z"/>',
    tag: '<path d="M3.5 12.5V4h8.5l8 8-8.5 8.5-8-8Z"/><circle cx="8" cy="8" r="1.3"/>',
    arrowRight: '<path d="M4 12h16"/><path d="m14 6 6 6-6 6"/>',
    grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.8"/>',
    refresh: '<path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v4.5h-4.5"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><path d="M12 7.6v.2"/>',
    target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
    zap: '<path d="M13 2.5 4.5 13.5H11l-1 8 8.5-11H12l1-8Z"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12"/><path d="M4 6h.2M4 12h.2M4 18h.2"/>',
    more: '<circle cx="5" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.4" fill="currentColor" stroke="none"/>',
    folder: '<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h5l2 2.5h8A1.5 1.5 0 0 1 21 9v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18V6.5Z"/>',
    book: '<path d="M5 4.5h6a3 3 0 0 1 3 3V20a2.5 2.5 0 0 0-2.5-2.5H5V4.5Z"/><path d="M19 4.5h-5v15.5h2.5A2.5 2.5 0 0 1 19 20V4.5Z"/>'
  };

  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function nl2br(s) { return esc(s).replace(/\r?\n/g, '<br>'); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function clampInt(raw, lo, hi, fallback) {
    var n = parseInt(raw, 10);
    if (!isFinite(n)) n = fallback;
    return Math.max(lo, Math.min(hi, n));
  }
  function clampNum(raw, lo, hi, fallback) {
    var n = Number(raw);
    if (!isFinite(n)) n = fallback;
    return Math.max(lo, Math.min(hi, n));
  }

  function icon(name, size) {
    var s = size || 18;
    var body = ICONS[name] || ICONS.info;
    return '<svg class="ic" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + '</svg>';
  }
  function hasClass(el, cls) { return !!(el && el.classList && el.classList.contains(cls)); }
  function toggleClass(el, cls, on) {
    if (!el || !el.classList) return;
    if (on === undefined) { if (el.classList.contains(cls)) el.classList.remove(cls); else el.classList.add(cls); }
    else if (on) el.classList.add(cls); else el.classList.remove(cls);
  }

  // ---------- 颜色与主题 ----------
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
    try { return !!(root.matchMedia && root.matchMedia('(prefers-color-scheme: dark)').matches); } catch (e) { return false; }
  }
  function settings() {
    var st = root.FStore && root.FStore.state ? root.FStore.state.settings : null;
    return st || { colorMode: 'system', themeIndex: 0, customHex: '#F0605F', fontScale: 'std' };
  }
  function isDark() {
    var mode = settings().colorMode;
    return mode === 'dark' || (mode === 'system' && systemDark());
  }
  function themeInfo() {
    var st = settings();
    var preset = (st.themeIndex >= 0 && st.themeIndex < THEMES.length) ? THEMES[st.themeIndex] : null;
    var base = preset ? preset.color : (tryNormalizeHex(st.customHex) || '#F0605F');
    var end = preset ? preset.end : mixHex(base, '#FFFFFF', 0.25);
    var name = preset ? (preset.name + ' · ' + preset.group) : ('自定义 ' + base);
    return { base: base, end: end, name: name, preset: preset, isCustom: !preset };
  }
  function applyTheme() {
    var st = settings();
    var dark = isDark();
    var info = themeInfo();
    var de = document.documentElement;
    de.setAttribute('data-color-mode', dark ? 'dark' : 'light');
    if (st.fontScale === 'lg') de.setAttribute('data-font', 'lg'); else de.removeAttribute('data-font');
    var rgb = rgbOf(info.base);
    // 对比度感知：按钮文字、作为文字色使用时的主题墨色都保证可读
    var onP = pickOnColor(info.base), onPEnd = pickOnColor(info.end);
    // 主题墨色要用于页面底色、卡片、surface-2 抽屉底以及 9%~14% 主题色浅底（标签 / 胶囊 / 选中态）；
    // 按最不利的底色计算：surface-2 上叠 14% 主题色（亮色 #F7F8FA、深色 #1C2028），保证 30 套预设下均达 4.5:1 以上
    var inkBg = mixHex(info.base, dark ? '#1C2028' : '#F7F8FA', 0.86);
    var ink = readableInk(info.base, inkBg);
    var vars = {
      '--primary': info.base, '--primary-rgb': rgb.join(','), '--primary-end': info.end,
      '--on-primary': onP, '--on-primary-end': onPEnd,
      '--primary-ink': ink, '--primary-ink-rgb': rgbOf(ink).join(',')
    };
    for (var k in vars) de.style.setProperty(k, vars[k]);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#0E1014' : '#F5F6F8');
    // 主题快照：各页面 <head> 的内联脚本在样式/正文绘制前先读它，把深浅色与主题色在首帧就位，
    // 深色用户刷新 / 首次打开时不会先闪一下白底（只存算好的主题值，不存任何学习数据）
    // 只在 Store 已载入真实设置时写快照，避免启动早期用默认值覆盖掉用户上次的深色快照
    if (root.FStore && root.FStore.state && root.FStore.state.settings) {
      try {
        root.localStorage.setItem('flasher_web_theme_v1', JSON.stringify({
          colorMode: st.colorMode, font: st.fontScale === 'lg' ? 'lg' : '', vars: vars
        }));
      } catch (e) {}
    }
  }

  function srgbLin(v) {
    v = v / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  }
  function luminance(hex) {
    var c = rgbOf(hex);
    return 0.2126 * srgbLin(c[0]) + 0.7152 * srgbLin(c[1]) + 0.0722 * srgbLin(c[2]);
  }
  function contrastRatio(a, b) {
    var la = luminance(a), lb = luminance(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  }
  function pickOnColor(bg) {
    // 用纯白与近黑两档备选，保证亮色主题（如青绿 / 橙红 / 玫红）按钮文字也能达到 4.5:1
    return contrastRatio(bg, '#FFFFFF') >= contrastRatio(bg, '#000000') ? '#FFFFFF' : '#000000';
  }
  function readableInk(base, bgHex) {
    if (contrastRatio(base, bgHex) >= 4.6) return base;
    var target = luminance(bgHex) > 0.4 ? '#000000' : '#FFFFFF';
    var best = base;
    for (var i = 1; i <= 20; i++) {
      best = mixHex(base, target, i * 0.05);
      if (contrastRatio(best, bgHex) >= 4.6) return best;
    }
    return best;
  }

  // ---------- 时间与格式化 ----------
  // day = FScheduler.dayNum(ts)（本地时区下的天数序号），反推本地日期。
  // 注意：day 的数值对应「本地日历日」编码成的 UTC 零点；不能直接减当前时区偏移，
  // 否则 UTC 负偏移时区（如美国）会整体退回前一天，且夏令时切换后偏移还会变化。
  function dateFromDay(day) {
    var u = new Date(day * 86400000);
    // 取编码日期的年月日，再构造本地正午；正午可避开夏令时切换日的零点边界问题
    return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate(), 12, 0, 0, 0);
  }
  function fmtDate(ts) {
    var d = new Date(ts);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function fmtClock(ts) {
    var d = new Date(ts);
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function fmtDateTime(ts) { return fmtDate(ts) + ' ' + fmtClock(ts); }
  function fmtShortDay(day) {
    var d = dateFromDay(day);
    return (d.getMonth() + 1) + '/' + d.getDate();
  }
  function fmtMonthDay(day) {
    var d = dateFromDay(day);
    return (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }
  function weekdayLabel(day) {
    var names = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    return names[dateFromDay(day).getDay()];
  }
  function relDayLabel(day, today) {
    var t = today === undefined ? (root.FScheduler ? root.FScheduler.today() : 0) : today;
    var diff = day - t;
    if (diff === 0) return '今天';
    if (diff === -1) return '昨天';
    if (diff === -2) return '前天';
    if (diff === 1) return '明天';
    if (diff === 2) return '后天';
    return fmtMonthDay(day);
  }
  function relTime(ts) {
    var diff = Math.max(0, Date.now() - ts);
    var min = Math.floor(diff / 60000);
    if (min < 1) return '刚刚';
    if (min < 60) return min + ' 分钟前';
    var h = Math.floor(min / 60);
    if (h < 24) return h + ' 小时前';
    var d = Math.floor(h / 24);
    if (d < 30) return d + ' 天前';
    return fmtDate(ts);
  }
  function fmtDuration(sec) {
    sec = Math.max(0, Math.round(sec));
    if (sec < 60) return sec + ' 秒';
    var m = Math.floor(sec / 60);
    if (m < 60) return m + ' 分 ' + (sec % 60) + ' 秒';
    return Math.floor(m / 60) + ' 小时 ' + (m % 60) + ' 分';
  }
  function fmtTimer(sec) {
    sec = Math.max(0, Math.floor(sec));
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return (h > 0 ? pad2(h) + ':' : '') + pad2(m) + ':' + pad2(s);
  }
  function fmtPercent(num, den) {
    if (!den) return '—';
    return Math.round(num / den * 100) + '%';
  }
  function fileStamp() {
    var d = new Date();
    return d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '-' + pad2(d.getHours()) + pad2(d.getMinutes());
  }

  function lsGet(key, fallback) {
    try {
      var v = root.localStorage.getItem(key);
      return v == null ? fallback : v;
    } catch (e) { return fallback; }
  }
  function lsSet(key, value) {
    try { root.localStorage.setItem(key, value); return true; } catch (e) { return false; }
  }
  function downloadText(filename, text, mime) {
    var blob = new Blob([text], { type: (mime || 'text/plain') + ';charset=utf-8' });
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

  // ---------- Toast ----------
  function toast(msg, type) {
    var host = document.getElementById('toastRoot');
    if (!host) return;
    var el = document.createElement('div');
    el.className = 'toast' + (type ? ' toast-' + type : '');
    el.textContent = msg;
    host.appendChild(el);
    if (typeof setTimeout === 'function') {
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 2400);
    }
  }

  // 持久化结果统一反馈：写入失败时不能再用“已保存 / 已删除 / 已切换”误报成功
  function toastSaved(ok, okMsg, failMsg) {
    if (ok) toast(okMsg, 'ok');
    else toast(failMsg || '操作已保留在当前页面，但写入本机存储失败，刷新后会丢失；请先导出备份', 'err');
  }

  // ---------- 弹窗 / 抽屉 ----------
  var confirmCb = null;
  var modalCloseCb = null;
  var lastModalFocus = null;
  var modalReturnSelector = null;
  var lastDrawerFocus = null;
  var FOCUSABLE_SEL = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  function restoreFocus(el) {
    var target = (el && el !== document.body && el !== document.documentElement && document.contains(el) && el.focus && !el.disabled) ? el : document.getElementById('view');
    if (!target || !target.focus) return;
    try { target.focus({ preventScroll: true }); } catch (e) { try { target.focus(); } catch (e2) {} }
  }
  function focusDialogFirst(container, opts) {
    var f = null;
    if (opts && opts.focusSelector) f = container.querySelector(opts.focusSelector);
    if (!f && !(opts && opts.noFocus)) f = container.querySelector('[data-autofocus]');
    if (!f && !(opts && opts.noFocus)) f = container.querySelector('input:not([type="hidden"]), textarea, select');
    if (!f) f = container.querySelector(FOCUSABLE_SEL);
    if (f && f.focus) { try { f.focus(); } catch (e) {} }
  }
  function trapFocusKey(ev) {
    if (ev.key !== 'Tab') return;
    // 命令面板有自己的焦点圈定，避免和弹窗 / 抽屉的 Trap 互相抢焦点
    if (document.querySelector('#paletteRoot .palette')) return;
    var container = null;
    // 只把真实可见的控件算进焦点圈：手机侧栏里隐藏的「收起侧栏」按钮不能当成最后一个焦点，否则 Tab 会提前逃出菜单
    var visibleFocusables = function (rootEl) {
      return Array.prototype.slice.call(rootEl.querySelectorAll(FOCUSABLE_SEL)).filter(function (el) {
        var node = el, guard = 0;
        while (node && node.nodeType === 1 && guard < 32) {
          var cs = root.getComputedStyle ? root.getComputedStyle(node) : null;
          if (cs && (cs.display === 'none' || cs.visibility === 'hidden')) return false;
          node = node.parentElement; guard++;
        }
        return true;
      });
    };
    var mr = document.getElementById('modalRoot');
    if (mr && mr.querySelector('.modal')) container = mr.querySelector('.modal');
    else {
      var dr = document.getElementById('drawerRoot');
      if (dr && dr.querySelector('.drawer')) container = dr.querySelector('.drawer');
    }
    if (!container && document.documentElement.classList.contains('rail-open')) {
      var rail = document.getElementById('rail');
      if (rail && (!root.matchMedia || root.matchMedia('(max-width: 720px)').matches)) container = rail;
    }
    if (!container) return;
    var items = visibleFocusables(container);
    if (!items.length) return;
    var first = items[0], last = items[items.length - 1], active = document.activeElement;
    if (!container.contains(active)) { if (ev.preventDefault) ev.preventDefault(); first.focus(); return; }
    if (ev.shiftKey && active === first) { if (ev.preventDefault) ev.preventDefault(); last.focus(); }
    else if (!ev.shiftKey && active === last) { if (ev.preventDefault) ev.preventDefault(); first.focus(); }
  }
  if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('keydown', trapFocusKey);

  function openModal(html, opts) {
    opts = opts || {};
    var mr = document.getElementById('modalRoot');
    if (!mr) return;
    if (!mr.innerHTML) { lastModalFocus = document.activeElement; modalReturnSelector = null; }
    modalCloseCb = typeof opts.onClose === 'function' ? opts.onClose : null;
    if (opts.returnFocusSelector) modalReturnSelector = opts.returnFocusSelector;
    mr.innerHTML = '<div class="modal-mask" data-modal-mask><div class="modal' + (opts.wide ? ' modal-wide' : '') + (opts.small ? ' modal-sm' : '') + '" role="dialog" aria-modal="true">' + html + '</div></div>';
    var modal = mr.querySelector('.modal');
    if (modal) {
      var heading = modal.querySelector('.modal-head h2, h2');
      if (heading) {
        if (!heading.id) heading.id = 'modalTitle';
        modal.setAttribute('aria-labelledby', heading.id);
      } else if (opts.label) modal.setAttribute('aria-label', opts.label);
    }
    document.documentElement.classList.add('has-modal');
    if (modal && !opts.noFocus) focusDialogFirst(modal, { focusSelector: opts.focusSelector });
  }
  function closeModal() {
    var mr = document.getElementById('modalRoot');
    if (mr) mr.innerHTML = '';
    document.documentElement.classList.remove('has-modal');
    confirmCb = null;
    var onClose = modalCloseCb; modalCloseCb = null;
    var prev = lastModalFocus; lastModalFocus = null;
    var afterSel = modalReturnSelector; modalReturnSelector = null;
    var finishClose = function () {
      if (onClose) { try { onClose(); } catch (e) {} }
    };
    if (afterSel) {
      var afterEl = null;
      try { afterEl = document.querySelector(afterSel); } catch (e) {}
      if (afterEl && afterEl.focus) {
        try { afterEl.focus({ preventScroll: true }); } catch (e) { try { afterEl.focus(); } catch (e2) {} }
        finishClose();
        return;
      }
    }
    restoreFocus(prev);
    finishClose();
  }
  function openConfirm(opts) {
    confirmCb = opts.onOk || null;
    openModal(
      '<div class="modal-head"><h2>' + esc(opts.title || '确认操作') + '</h2><button class="icon-btn" type="button" data-modal-close aria-label="关闭">' + icon('x') + '</button></div>' +
      '<div class="modal-body"><p class="confirm-msg">' + (opts.html || esc(opts.message || '')) + '</p></div>' +
      '<div class="modal-foot"><button class="btn btn-ghost" type="button" data-modal-close>' + esc(opts.cancelText || '取消') + '</button>' +
      '<button class="btn ' + (opts.danger ? 'btn-danger' : 'btn-primary') + '" type="button" data-modal-ok>' + esc(opts.okText || '确定') + '</button></div>',
      // 所有确认弹窗默认把焦点放在「取消 / 继续」这一侧，而不是主操作按钮：
      // 删除、清空等危险操作本来就不能一按回车就执行；「结束本次学习 / 抽查」这类弹窗若默认聚焦「结束并查看小结」，
      // 用户按 Esc 唤出确认后顺手再按一次回车就会把做到一半的练习直接结束。想要继续，回车 / 空格都留在安全选项上。
      { small: true, focusSelector: '.modal-foot .btn-ghost[data-modal-close]', returnFocusSelector: opts.returnFocusSelector, onClose: opts.onClose }
    );
  }
  function runConfirm() {
    var cb = confirmCb;
    confirmCb = null;
    var r = cb ? cb() : undefined;
    if (r !== false) closeModal();
    else confirmCb = cb;
  }
  function openDrawer(html, opts) {
    opts = opts || {};
    var dr = document.getElementById('drawerRoot');
    if (!dr) return;
    var wasOpen = !!dr.querySelector('.drawer');
    var oldBody = wasOpen ? dr.querySelector('.drawer-body') : null;
    var prevScroll = oldBody ? oldBody.scrollTop : 0;
    if (!wasOpen) lastDrawerFocus = document.activeElement;
    dr.innerHTML = '<div class="drawer-mask" data-drawer-mask></div><aside class="drawer" role="dialog" aria-modal="true">' + html + '</aside>';
    var drawer = dr.querySelector('.drawer');
    if (drawer) {
      var title = drawer.querySelector('.drawer-title, .drawer-head h2');
      if (title) {
        if (!title.id) title.id = 'drawerTitle';
        drawer.setAttribute('aria-labelledby', title.id);
      } else drawer.setAttribute('aria-label', '卡片详情');
      if (!wasOpen) {
        var f = drawer.querySelector('[data-drawer-close]') || drawer.querySelector(FOCUSABLE_SEL);
        if (f && f.focus) { try { f.focus(); } catch (e) {} }
      } else {
        // 抽屉内操作（星标 / 暂停 / 保存编辑）后原地刷新：保留滚动位置并把焦点还给对应按钮
        var newBody = drawer.querySelector('.drawer-body');
        if (newBody) newBody.scrollTop = prevScroll;
        var target = opts.focusSelector ? drawer.querySelector(opts.focusSelector) : null;
        if (target && target.focus) { try { target.focus({ preventScroll: true }); } catch (e) { try { target.focus(); } catch (e2) {} } }
      }
    }
    document.documentElement.classList.add('has-drawer');
  }
  function closeDrawer() {
    var dr = document.getElementById('drawerRoot');
    if (dr) dr.innerHTML = '';
    document.documentElement.classList.remove('has-drawer');
    var prev = lastDrawerFocus; lastDrawerFocus = null;
    // 弹窗盖在抽屉上时（例如正在编辑卡片、另一标签页把卡片删了导致抽屉收起），
    // 焦点必须留在弹窗里，不能还给被遮住的页面按钮
    var mr = document.getElementById('modalRoot');
    if (mr && mr.querySelector('.modal')) {
      if (!mr.contains(document.activeElement)) {
        var mf = mr.querySelector(FOCUSABLE_SEL);
        if (mf && mf.focus) { try { mf.focus({ preventScroll: true }); } catch (e) { try { mf.focus(); } catch (e2) {} } }
      }
      return;
    }
    restoreFocus(prev);
  }

  root.FCore = {
    THEMES: THEMES,
    CUSTOM_THEME: CUSTOM_THEME,
    $: $, $$: $$, esc: esc, nl2br: nl2br, pad2: pad2,
    clampInt: clampInt, clampNum: clampNum,
    icon: icon, hasClass: hasClass, toggleClass: toggleClass,
    tryNormalizeHex: tryNormalizeHex, rgbOf: rgbOf, rgbToHex: rgbToHex, mixHex: mixHex,
    systemDark: systemDark, isDark: isDark, themeInfo: themeInfo, applyTheme: applyTheme,
    luminance: luminance, contrastRatio: contrastRatio, pickOnColor: pickOnColor, readableInk: readableInk,
    dateFromDay: dateFromDay, fmtDate: fmtDate, fmtClock: fmtClock, fmtDateTime: fmtDateTime,
    fmtShortDay: fmtShortDay, fmtMonthDay: fmtMonthDay, weekdayLabel: weekdayLabel, relDayLabel: relDayLabel,
    relTime: relTime, fmtDuration: fmtDuration, fmtTimer: fmtTimer, fmtPercent: fmtPercent, fileStamp: fileStamp,
    lsGet: lsGet, lsSet: lsSet, downloadText: downloadText,
    toast: toast, toastSaved: toastSaved, openModal: openModal, closeModal: closeModal, openConfirm: openConfirm, runConfirm: runConfirm,
    openDrawer: openDrawer, closeDrawer: closeDrawer
  };
})(typeof window !== 'undefined' ? window : globalThis);