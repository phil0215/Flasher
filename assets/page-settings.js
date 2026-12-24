// 星卡片网页版 · 设置（外观 / 学习 / 数据 / 关于）
(function (root) {
  'use strict';
  var C = root.FCore, S = root.FScheduler, Store = root.FStore, DB = root.FDB;
  var icon = C.icon, esc = C.esc;

  var NUM_SETTINGS = [
    { key: 'dailyGoal', label: '每日目标', min: 1, max: 2000, step: 1, unit: '张 / 天', hint: '工作台「今日目标」进度条按这个数值计算' },
    { key: 'defaultNewPerDay', label: '新建牌组默认每日新卡', min: 0, max: 9999, step: 1, unit: '张', hint: '只影响之后新建的牌组' },
    { key: 'defaultRevPerDay', label: '新建牌组默认每日复习上限', min: 0, max: 9999, step: 1, unit: '张', hint: '只影响之后新建的牌组' }
  ];

  function segBtn(action, value, current, label) {
    return '<button class="seg-btn' + (current === value ? ' active' : '') + '" type="button" data-action="' + action + '" data-mode="' + value + '" aria-pressed="' + (current === value) + '">' + label + '</button>';
  }

  function swatchesHtml(st) {
    var groups = [];
    var order = [];
    C.THEMES.forEach(function (t, i) {
      if (order.indexOf(t.group) < 0) { order.push(t.group); groups[t.group] = []; }
      groups[t.group].push({ t: t, i: i });
    });
    var active = st.themeIndex >= 0 && st.themeIndex < C.THEMES.length ? st.themeIndex : -1;
    var curName = C.themeInfo().name;
    return '<div class="theme-current">当前主题：<b>' + esc(curName) + '</b></div>' +
      order.map(function (g) {
        return '<div class="theme-group"><div class="theme-group-name">' + esc(g) + '</div><div class="theme-swatches">' +
          groups[g].map(function (x) {
            return '<button class="swatch' + (x.i === active ? ' active' : '') + '" type="button" data-action="set-theme" data-i="' + x.i + '" title="' + esc(x.t.name) + '" aria-label="主题：' + esc(x.t.name) + '" aria-pressed="' + (x.i === active) + '" style="--sw:' + x.t.color + ';--sw2:' + x.t.end + '"></button>';
          }).join('') + '</div></div>';
      }).join('') +
      '<div class="theme-custom">' +
        '<label class="theme-custom-label" for="customColor">自定义颜色</label>' +
        '<input type="color" id="customColor" class="color-input" value="' + esc(C.tryNormalizeHex(st.customHex) || '#F0605F') + '" data-custom-color aria-label="自定义主题颜色">' +
        '<input type="text" id="customHex" class="input hex-input" maxlength="7" value="' + esc(st.customHex || '#F0605F') + '" data-custom-hex aria-label="自定义主题色值" spellcheck="false">' +
        '<button class="btn btn-ghost btn-sm' + (st.themeIndex === C.CUSTOM_THEME ? ' active' : '') + '" type="button" data-action="set-custom">' + (st.themeIndex === C.CUSTOM_THEME ? '正在使用自定义' : '使用自定义颜色') + '</button>' +
      '</div>';
  }

  // 只更新主题相关节点（色块选中态 / 当前主题名 / 自定义按钮文案），不整页重绘：
  // 整页 innerHTML 替换若发生在「输入框失焦 → 鼠标正按在旁边按钮上」的瞬间，会把紧接着的第一次点击吞掉。
  function syncThemeUI() {
    var st = Store.state.settings;
    var active = st.themeIndex >= 0 && st.themeIndex < C.THEMES.length ? st.themeIndex : -1;
    var cur = document.querySelector('.theme-current b');
    if (cur) cur.textContent = C.themeInfo().name;
    // 「外观」卡头同样写着「主题名 · 深/浅色」：自定义取色/输入色值时只做局部同步、不整页重绘，这里必须一并更新
    var hint = document.querySelector('#set-appearance .card-hint');
    if (hint) hint.textContent = C.themeInfo().name + ' · ' + (C.isDark() ? '深色' : '浅色');
    C.$$('.swatch').forEach(function (el) {
      var on = parseInt(el.getAttribute('data-i'), 10) === active;
      el.classList.toggle('active', on);
      el.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var btn = document.querySelector('[data-action="set-custom"]');
    if (btn) {
      var using = st.themeIndex === C.CUSTOM_THEME;
      btn.classList.toggle('active', using);
      btn.textContent = using ? '正在使用自定义' : '使用自定义颜色';
    }
    var hex = document.getElementById('customHex');
    if (hex) hex.value = st.customHex || '#F0605F';
    var col = document.getElementById('customColor');
    if (col) col.value = C.tryNormalizeHex(st.customHex) || '#F0605F';
  }

  function dataStats() {
    var s = Store.state;
    var bytes = 0;
    try {
      var json = JSON.stringify(s);
      bytes = (typeof Blob !== 'undefined') ? new Blob([json]).size : json.length;
    } catch (e) {}
    var size = bytes >= 1024 * 1024 ? (bytes / 1024 / 1024).toFixed(2) + ' MB' : (bytes >= 1024 ? (bytes / 1024).toFixed(1) + ' KB' : bytes + ' B');
    var rows = [
      ['牌组', s.decks.length + ' 个'],
      ['笔记', s.notes.length + ' 条'],
      ['卡片', s.cards.length + ' 张' + (Store.totalCards !== s.cards.length ? '（未暂停 ' + Store.totalCards + ' 张）' : '')],
      ['复习记录', s.revlog.length + ' 条'],
      ['星标卡片', (s.marked || []).length + ' 张'],
      ['本地数据占用（约）', size]
    ];
    return '<dl class="data-stats">' + rows.map(function (r) { return '<div><dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd></div>'; }).join('') + '</dl>';
  }

  function handleImport(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(String(reader.result || ''));
        // 导入是追加：先把其他标签页的新数据合并进当前 state，避免导入时覆盖对方刚写入的卡片
        Store.syncBeforeWrite();
        var added = DB.importBackup(Store.state, data) || {};
        var saved = Store.persist();
        root.FApp.rerender(false);
        if (saved) C.toast('已导入备份：' + (added.decks || 0) + ' 个牌组 · ' + (added.cards || 0) + ' 张卡片 · ' + (added.revlog || 0) + ' 条记录', 'ok');
        else C.toast('已导入到当前页面，但写入本机存储失败，刷新后会丢失；请先导出备份并清理存储空间', 'err');
      } catch (e) {
        C.toast('导入失败：' + ((e && e.message) || '文件格式不正确'), 'err');
      }
    };
    reader.onerror = function () { C.toast('读取文件失败', 'err'); };
    reader.readAsText(file);
  }

  root.FApp.registerPage('settings', {
    title: '设置',
    render: function () {
      var st = Store.state.settings;
      var info = C.themeInfo();
      var dark = C.isDark();

      var appearance = '<section class="card settings-card" id="set-appearance">' +
        '<div class="card-head"><h2>' + icon('sun', 18) + ' 外观</h2><span class="card-hint">' + esc(info.name) + ' · ' + (dark ? '深色' : '浅色') + '</span></div>' +
        '<div class="setting-row"><div class="setting-label"><b>深浅模式</b><small>跟随系统时，会随系统的浅色 / 深色自动切换</small></div>' +
          '<div class="seg" role="group" aria-label="深浅模式">' + segBtn('set-colormode', 'system', st.colorMode, '跟随系统') + segBtn('set-colormode', 'light', st.colorMode, '浅色') + segBtn('set-colormode', 'dark', st.colorMode, '深色') + '</div></div>' +
        '<div class="setting-block"><div class="setting-label"><b>主题色</b><small>30 个预设与鸿蒙端一致，也可以自定义任意颜色</small></div>' +
          '<div class="theme-panel">' + swatchesHtml(st) + '</div></div>' +
        '<div class="setting-row"><div class="setting-label"><b>字号</b><small>大号字体会整体放大界面文字，适合平板或远距离观看</small></div>' +
          '<div class="seg" role="group" aria-label="字号">' + segBtn('set-fontscale', 'std', st.fontScale === 'lg' ? '' : 'std', '标准') + segBtn('set-fontscale', 'lg', st.fontScale === 'lg' ? 'lg' : '', '大号') + '</div></div>' +
      '</section>';

      var lmOpts = [0, 10, 15, 25, 45];
      if (lmOpts.indexOf(Number(st.limitMinutes)) < 0) lmOpts.push(Number(st.limitMinutes));
      lmOpts.sort(function (a, b) { return a - b; });
      var learning = '<section class="card settings-card" id="set-learning">' +
        '<div class="card-head"><h2>' + icon('zap', 18) + ' 学习</h2></div>' +
        '<div class="form-grid">' +
          NUM_SETTINGS.map(function (f) {
            return '<div class="field"><label for="set-' + f.key + '">' + esc(f.label) + '</label>' +
              '<div class="input-unit"><input id="set-' + f.key + '" class="input" type="number" min="' + f.min + '" max="' + f.max + '" step="' + f.step + '" value="' + esc(String(st[f.key])) + '" data-setting="' + f.key + '"><span>' + esc(f.unit) + '</span></div>' +
              '<span class="hint">' + esc(f.hint) + '</span></div>';
          }).join('') +
          '<div class="field"><label for="set-newOrder">新卡顺序</label><select id="set-newOrder" class="select" data-setting="newOrder">' +
            '<option value="created"' + (st.newOrder !== 'random' ? ' selected' : '') + '>按创建顺序（先添加的先学）</option>' +
            '<option value="random"' + (st.newOrder === 'random' ? ' selected' : '') + '>随机顺序</option></select>' +
            '<span class="hint">学习设置页里可以临时覆盖</span></div>' +
          '<div class="field"><label for="set-limitMinutes">默认限时</label><select id="set-limitMinutes" class="select" data-setting="limitMinutes">' +
            lmOpts.map(function (v) { return '<option value="' + v + '"' + (Number(st.limitMinutes) === v ? ' selected' : '') + '>' + (v === 0 ? '不限时' : v + ' 分钟') + '</option>'; }).join('') + '</select>' +
            '<span class="hint">学习时长到点后自动结算</span></div>' +
        '</div>' +
      '</section>';

      var data = '<section class="card settings-card" id="set-data">' +
        '<div class="card-head"><h2>' + icon('download', 18) + ' 数据</h2><span class="card-hint">全部数据保存在当前浏览器</span></div>' +
        dataStats() +
        '<div class="setting-block"><div class="setting-label"><b>备份与恢复</b><small>导出 JSON 可完整备份牌组、卡片与复习记录；CSV 只导出笔记内容，方便导入 Excel / Anki 等其他工具</small></div>' +
          '<div class="btn-row">' +
            '<button class="btn btn-primary btn-sm" type="button" data-action="export-backup">' + icon('download', 15) + ' 导出 JSON 备份</button>' +
            '<button class="btn btn-ghost btn-sm" type="button" data-action="export-csv">' + icon('download', 15) + ' 导出笔记 CSV</button>' +
            '<label class="btn btn-ghost btn-sm file-btn">' + icon('upload', 15) + ' 导入备份<input type="file" id="importFile" accept="application/json,.json" data-import></label>' +
          '</div>' +
          '<p class="hint">导入会把备份追加到当前数据（自动重新编号，不会覆盖已有牌组与卡片），建议先导出一份备份。</p></div>' +
        '<div class="setting-block"><div class="setting-label"><b>示例数据与清空</b><small>示例数据会追加 4 个牌组、30 张卡片和近 21 天的复习记录，不影响已有内容</small></div>' +
          '<div class="btn-row">' +
            '<button class="btn btn-ghost btn-sm" type="button" data-action="seed-demo">' + icon('sparkle', 15) + ' 载入示例数据</button>' +
            '<button class="btn btn-danger-ghost btn-sm" type="button" data-action="clear-data">' + icon('trash', 15) + ' 清空全部数据</button>' +
          '</div></div>' +
        (Store.storageWarning ? '<p class="warn-inline">' + esc(Store.storageWarning) + '</p>' : '') +
      '</section>';

      var about = '<section class="card settings-card" id="set-about">' +
        '<div class="card-head"><h2>' + icon('info', 18) + ' 关于</h2><span class="card-hint">v2.0.0</span></div>' +
        '<div class="about-box">' +
          '<div class="about-brand"><span class="brand-mark" aria-hidden="true">星</span><div><b>星卡片 · Flasher</b><small>本地优先的记忆卡应用（SM-2 间隔重复）</small></div></div>' +
          '<ul class="about-list">' +
            '<li>所有牌组、卡片与复习记录都保存在当前浏览器的本地存储里，不上传服务器，也不需要账号。</li>' +
            '<li>调度算法与鸿蒙端 Scheduler.ets 保持一致：学习步骤 → 毕业间隔 → SM-2 复习（难度系数 1.3–3.5）。</li>' +
            '<li>云端同步暂未接入：服务端目前是 HTTP，HTTPS 页面会拦截混合内容请求。</li>' +
            '<li>换浏览器或换设备前，请先到「数据」里导出 JSON 备份，再在新设备导入。</li>' +
          '</ul>' +
          '<div class="btn-row"><a class="btn btn-ghost btn-sm" href="help.html">' + icon('book', 15) + ' 使用指南</a>' +
            '<a class="btn btn-ghost btn-sm" href="https://github.com/phil0215/Flasher" target="_blank" rel="noopener">' + icon('arrowRight', 15) + ' GitHub 仓库</a></div>' +
        '</div>' +
      '</section>';

      return '<div class="page page-settings">' +
        '<div class="page-head"><div><h1>' + icon('settings', 22) + ' 设置</h1><p class="page-desc">外观、学习默认值与数据管理。所有设置改动会立即保存到本机。</p></div></div>' +
        '<div class="settings-grid">' + appearance + learning + data + about + '</div>' +
        '</div>';
    },
    onInput: function (t) {
      if (t && t.id === 'customColor') {
        var hex = C.tryNormalizeHex(t.value);
        if (!hex) return;
        Store.state.settings.customHex = hex;
        Store.state.settings.themeIndex = C.CUSTOM_THEME;
        C.applyTheme();
        syncThemeUI();
      }
    },
    onChange: function (t) {
      if (!t) return;
      Store.syncBeforeWrite();
      var st = Store.state.settings;
      if (t.id === 'customColor') {
        var hex = C.tryNormalizeHex(t.value) || st.customHex;
        st.customHex = hex;
        st.themeIndex = C.CUSTOM_THEME;
        var colorSaved = Store.persist();
        C.applyTheme();
        C.toastSaved(colorSaved, '已应用自定义颜色 ' + hex, '自定义颜色已应用到当前页面，但写入本机存储失败，刷新后会恢复原主题');
        syncThemeUI();
        return;
      }
      if (t.id === 'customHex') {
        var norm = C.tryNormalizeHex(t.value);
        if (!norm) { C.toast('请输入有效的颜色，例如 #F0605F', 'err'); syncThemeUI(); return; }
        st.customHex = norm;
        st.themeIndex = C.CUSTOM_THEME;
        var hexSaved = Store.persist();
        C.applyTheme();
        C.toastSaved(hexSaved, '已应用自定义颜色 ' + norm, '自定义颜色已应用到当前页面，但写入本机存储失败，刷新后会恢复原主题');
        syncThemeUI();
        return;
      }
      if (t.id === 'importFile') {
        if (t.files && t.files[0]) {
          var picked = t.files[0];
          try { t.value = ''; } catch (e) {}
          handleImport(picked);
        }
        return;
      }
      var key = t.getAttribute ? t.getAttribute('data-setting') : null;
      if (!key) return;
      if (key === 'newOrder') {
        st.newOrder = t.value === 'random' ? 'random' : 'created';
      } else if (key === 'limitMinutes') {
        st.limitMinutes = C.clampInt(t.value, 0, 240, Number(st.limitMinutes));
      } else if (key === 'dailyGoal') {
        st.dailyGoal = C.clampInt(t.value, 1, 2000, st.dailyGoal);
      } else if (key === 'defaultNewPerDay') {
        st.defaultNewPerDay = C.clampInt(t.value, 0, 9999, st.defaultNewPerDay);
      } else if (key === 'defaultRevPerDay') {
        st.defaultRevPerDay = C.clampInt(t.value, 0, 9999, st.defaultRevPerDay);
      } else return;
      var settingSaved = Store.persist();
      C.toastSaved(settingSaved, '设置已保存', '设置已应用到当前页面，但写入本机存储失败，刷新后会恢复原设置');
      // 不整页重绘：只把钳制后的数值写回输入框。整页重绘会在失焦瞬间换掉 DOM，
      // 用户改完数字顺手点旁边的「大号」「浅色」等按钮时，第一次点击会被吞掉（要点两下）。
      if (t.tagName === 'INPUT') {
        var shown = String(st[key]);
        if (t.value !== shown) t.value = shown;
      }
    },
    onAction: function (action, el) {
      Store.syncBeforeWrite();
      var st = Store.state.settings;
      if (action === 'set-colormode') {
        var mode = el.getAttribute('data-mode');
        if (['system', 'light', 'dark'].indexOf(mode) < 0) return true;
        st.colorMode = mode;
        var modeSaved = Store.persist();
        C.applyTheme();
        C.toastSaved(modeSaved, mode === 'system' ? '已跟随系统深浅色' : (mode === 'dark' ? '已切换为深色模式' : '已切换为浅色模式'), '深浅色已应用到当前页面，但写入本机存储失败，刷新后会恢复原设置');
        root.FApp.rerender(true);
        return true;
      }
      if (action === 'set-theme') {
        var i = parseInt(el.getAttribute('data-i'), 10);
        if (!(i >= 0 && i < C.THEMES.length)) return true;
        st.themeIndex = i;
        var themeSaved = Store.persist();
        C.applyTheme();
        C.toastSaved(themeSaved, '已换主题：' + C.THEMES[i].name, '主题已应用到当前页面，但写入本机存储失败，刷新后会恢复原主题');
        root.FApp.rerender(true);
        return true;
      }
      if (action === 'set-custom') {
        var inp = document.getElementById('customHex');
        var norm = C.tryNormalizeHex(inp ? inp.value : st.customHex);
        if (!norm) { C.toast('请输入有效的颜色，例如 #F0605F', 'err'); return true; }
        st.customHex = norm;
        st.themeIndex = C.CUSTOM_THEME;
        var hexSaved = Store.persist();
        C.applyTheme();
        C.toastSaved(hexSaved, '已应用自定义颜色 ' + norm, '自定义颜色已应用到当前页面，但写入本机存储失败，刷新后会恢复原主题');
        root.FApp.rerender(true);
        return true;
      }
      if (action === 'set-fontscale') {
        var scale = el.getAttribute('data-mode') === 'lg' ? 'lg' : 'std';
        st.fontScale = scale;
        var fontSaved = Store.persist();
        C.applyTheme();
        C.toastSaved(fontSaved, scale === 'lg' ? '已切换为大号字体' : '已切换为标准字号', '字号已应用到当前页面，但写入本机存储失败，刷新后会恢复原字号');
        root.FApp.rerender(true);
        return true;
      }
      if (action === 'export-backup') {
        try {
          var data = DB.exportBackup(Store.state);
          C.downloadText('flasher-backup-' + C.fileStamp() + '.json', JSON.stringify(data, null, 2), 'application/json');
          C.toast('已导出 JSON 备份', 'ok');
        } catch (e) { C.toast('导出失败：' + ((e && e.message) || '未知错误'), 'err'); }
        return true;
      }
      if (action === 'export-csv') {
        try {
          C.downloadText('flasher-notes-' + C.fileStamp() + '.csv', DB.exportNotesCsv(Store.state), 'text/csv');
          C.toast('已导出笔记 CSV', 'ok');
        } catch (e) { C.toast('导出失败：' + ((e && e.message) || '未知错误'), 'err'); }
        return true;
      }
      if (action === 'clear-data') {
        C.openConfirm({
          title: '清空全部数据？',
          message: '将删除全部牌组、卡片、笔记与复习记录，并恢复到初始状态（保留外观等设置）。此操作无法撤销，建议先导出备份。',
          okText: '清空全部数据', danger: true,
          onOk: function () {
            DB.reset(Store.state);
            var cleared = Store.persist();
            root.FApp.rerender(false);
            if (cleared) C.toast('已清空全部数据', 'ok');
            else C.toast('已在当前页面清空，但写入本机存储失败，刷新后可能恢复旧数据', 'err');
          }
        });
        return true;
      }
      return false;
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);