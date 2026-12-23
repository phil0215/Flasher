// 星卡片网页版图表层：纯 SVG / HTML 图表（不依赖任何第三方库）
(function (root) {
  'use strict';

  var C = root.FCore;
  function esc(s) { return C ? C.esc(s) : String(s == null ? '' : s); }

  // 环形进度：percent 0..1
  function ring(opts) {
    opts = opts || {};
    var size = opts.size || 132;
    var stroke = opts.stroke || 10;
    var pct = Math.max(0, Math.min(1, Number(opts.percent) || 0));
    var r = (120 - stroke) / 2;
    var circ = 2 * Math.PI * r;
    var dash = circ * pct;
    var color = opts.color || 'var(--primary)';
    var big = opts.big != null ? opts.big : Math.round(pct * 100) + '%';
    var sub = opts.sub || '';
    var aria = opts.ariaLabel || ('进度 ' + Math.round(pct * 100) + '%');
    return '<svg class="ring" width="' + size + '" height="' + size + '" viewBox="0 0 120 120" role="img" aria-label="' + esc(aria) + '">' +
      '<circle cx="60" cy="60" r="' + r + '" fill="none" stroke="var(--ring-bg)" stroke-width="' + stroke + '"/>' +
      '<circle cx="60" cy="60" r="' + r + '" fill="none" stroke="' + color + '" stroke-width="' + stroke + '" stroke-linecap="round" ' +
      'stroke-dasharray="' + dash.toFixed(2) + ' ' + circ.toFixed(2) + '" transform="rotate(-90 60 60)"/>' +
      '<text x="60" y="' + (sub ? 58 : 66) + '" text-anchor="middle" class="ring-big">' + esc(big) + '</text>' +
      (sub ? '<text x="60" y="78" text-anchor="middle" class="ring-sub">' + esc(sub) + '</text>' : '') +
      '</svg>';
  }

  // 热力图：列 = 周（周一 → 周日），行 = 星期几
  function heatmap(days, opts) {
    opts = opts || {};
    if (!days || days.length === 0) return '<div class="chart-empty">暂无学习记录</div>';
    var th = opts.thresholds || [1, 5, 10, 20];
    function level(c) {
      if (!c) return 0;
      if (c < th[1]) return 1;
      if (c < th[2]) return 2;
      if (c < th[3]) return 3;
      return 4;
    }
    // day 0 = 1970-01-01（周四），UTC 星期：0=周日 … 6=周六；换算成周一=0
    var firstDow = new Date(days[0].day * 86400000).getUTCDay();
    var pad = (firstDow + 6) % 7;
    var weeks = Math.ceil((pad + days.length) / 7);
    var monthLabels = [];
    for (var w = 0; w < weeks; w++) monthLabels.push('');
    var cells = '';
    for (var p = 0; p < pad; p++) cells += '<i class="hm-cell hm-pad" aria-hidden="true"></i>';
    var lastMonth = -1;
    var lastLabelCol = -10;
    var total = 0, active = 0, max = 0;
    for (var i = 0; i < days.length; i++) {
      var d = days[i];
      var idx = pad + i;
      var row = idx % 7;
      var col = Math.floor(idx / 7);
      var dt = C.dateFromDay(d.day);
      if (row === 0) {
        var m = dt.getMonth();
        if (m !== lastMonth) {
          // 两个月起始列太近时跳过后一个标签，避免窄屏上“6月7月”叠在一起
          if ((col > 0 || lastMonth === -1) && col - lastLabelCol >= 4) {
            monthLabels[col] = (m + 1) + '月';
            lastLabelCol = col;
          }
          lastMonth = m;
        }
      }
      total += d.count;
      if (d.count > 0) active++;
      if (d.count > max) max = d.count;
      var tip = C.fmtMonthDay(d.day) + ' · ' + d.count + ' 次';
      cells += '<i class="hm-cell lv' + level(d.count) + '" title="' + esc(tip) + '"></i>';
    }
    var gridCols = '';
    var monthCells = '';
    for (var c2 = 0; c2 < weeks; c2++) {
      gridCols += 'minmax(9px,1fr) ';
      monthCells += '<span class="hm-month">' + esc(monthLabels[c2] || '') + '</span>';
    }
    var html = '<div class="heatmap" role="img" aria-label="' + esc((opts.title || '热力图') + '：共 ' + total + ' 次评分，活跃 ' + active + ' 天，单日最多 ' + max + ' 次') + '">' +
      '<div class="hm-months" style="grid-template-columns:' + gridCols + '">' + monthCells + '</div>' +
      '<div class="hm-body"><div class="hm-days" aria-hidden="true"><span>一</span><span></span><span>三</span><span></span><span>五</span><span></span><span>日</span></div>' +
      '<div class="hm-grid" style="grid-template-columns:' + gridCols + '">' + cells + '</div></div>' +
      '<div class="hm-foot"><span class="hm-meta">共 ' + total + ' 次 · 活跃 ' + active + ' 天 · 单日最高 ' + max + ' 次</span>' +
      '<span class="hm-legend">少 <i class="hm-cell lv0"></i><i class="hm-cell lv1"></i><i class="hm-cell lv2"></i><i class="hm-cell lv3"></i><i class="hm-cell lv4"></i> 多</span></div>' +
      '</div>';
    return html;
  }

  // 柱状图（SVG）：values 数值数组，labels 可选标签数组（与 values 等长，或仅给首尾也可）
  function bars(values, labels, opts) {
    opts = opts || {};
    values = (values || []).map(function (v) { return Number(v) || 0; });
    labels = labels || [];
    var H = opts.height || 168;
    var W = (root.innerWidth && root.innerWidth <= 680) ? Math.max(300, root.innerWidth - 40) : 640;
    var padL = opts.yAxis ? 30 : 10, padR = 10, padT = opts.showValues ? 20 : 10, padB = labels.length ? 24 : 8;
    if (!values.length) return '<div class="chart-empty">' + esc(opts.emptyText || '暂无数据') + '</div>';
    var rawMax = Math.max.apply(null, values);
    var allZero = rawMax <= 0;
    // 带 Y 轴时把上限取成偶数，半格刻度就是整数（如最大值 13 → 14 / 7 / 0）
    var niceMax = rawMax > 0 ? Math.ceil(rawMax / 2) * 2 : 1;
    var max = opts.max != null ? opts.max : (opts.yAxis && !allZero ? niceMax : rawMax);
    if (allZero && max <= 0) max = opts.max != null ? opts.max : 1;
    var n = values.length;
    var plotW = W - padL - padR;
    var plotH = H - padT - padB;
    var step = plotW / n;
    var gap = n > 60 ? 0.8 : (n > 30 ? 1.4 : (n > 14 ? 2.5 : 5));
    var bw = Math.max(1.5, step - gap);
    var rects = '';
    var labelStep = n > 30 ? 7 : (n > 14 ? (W < 480 ? 7 : 3) : (n > 8 ? 2 : 1));
    for (var i = 0; i < n; i++) {
      var v = values[i];
      var h = max > 0 ? (v / max) * plotH : 0;
      if (v > 0 && h < 2) h = 2;
      var x = padL + i * step + (step - bw) / 2;
      var y = padT + plotH - h;
      var hot = opts.highlight === i;
      var valCls = 'c-bar' + (hot ? ' hot' : '') + (v === 0 ? ' zero' : '');
      var title = (labels[i] ? labels[i] + '：' : '') + v + (opts.unit || '');
      rects += '<rect class="' + valCls + '" x="' + x.toFixed(2) + '" y="' + y.toFixed(2) + '" width="' + bw.toFixed(2) + '" height="' + Math.max(0, h).toFixed(2) + '" rx="' + Math.min(3, bw / 2).toFixed(2) + '"><title>' + esc(title) + '</title></rect>';
      if (labels.length && i % labelStep === 0) {
        rects += '<text class="c-axis" x="' + (x + bw / 2).toFixed(2) + '" y="' + (H - 6) + '" text-anchor="middle">' + esc(labels[i]) + '</text>';
      }
      if (opts.showValues && n <= 14 && v > 0) {
        rects += '<text class="c-val" x="' + (x + bw / 2).toFixed(2) + '" y="' + Math.max(11, y - 4).toFixed(2) + '" text-anchor="middle">' + esc(v) + '</text>';
      }
    }
    var baseY = padT + plotH;
    var grid = '';
    if (opts.grid !== false) {
      for (var g = 0; g <= 2; g++) {
        var gy = padT + (plotH * g) / 2;
        grid += '<line class="c-grid" x1="' + padL + '" x2="' + (W - padR) + '" y1="' + gy.toFixed(1) + '" y2="' + gy.toFixed(1) + '"/>';
        if (opts.yAxis) {
          var axisTop = allZero ? 0 : Math.round(max);
          var axisVal = g === 0 ? axisTop : (g === 2 ? 0 : Math.round(axisTop / 2));
          grid += '<text class="c-axis" x="' + (padL - 6) + '" y="' + (gy + 3).toFixed(1) + '" text-anchor="end">' + axisVal + '</text>';
        }
      }
    }
    var svg = '<svg class="chart-svg" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid meet" role="img" aria-label="' + esc(opts.ariaLabel || '柱状图') + '">' +
      grid + rects + '<line class="c-base" x1="' + padL + '" x2="' + (W - padR) + '" y1="' + baseY + '" y2="' + baseY + '"/>' +
      '</svg>';
    if (opts.emptyText && allZero) return '<div class="chart-zero">' + svg + '<div class="chart-empty-note">' + esc(opts.emptyText) + '</div></div>';
    return svg;
  }

  // 水平条列表（HTML）：items = [{label, value, color}]
  function hbars(items, opts) {
    opts = opts || {};
    if (!items || items.length === 0) return '<div class="chart-empty">暂无数据</div>';
    var max = 0;
    items.forEach(function (it) { if (it.value > max) max = it.value; });
    if (max <= 0) max = 1;
    var total = 0;
    items.forEach(function (it) { total += it.value; });
    var rows = items.map(function (it) {
      var pct = Math.round((it.value / max) * 100);
      var share = total > 0 ? Math.round((it.value / total) * 100) : 0;
      return '<div class="hbar-row"><span class="hbar-label">' + esc(it.label) + '</span>' +
        '<span class="hbar-track"><i class="hbar-fill" style="width:' + Math.max(it.value > 0 ? 2 : 0, pct) + '%;background:' + (it.color || 'var(--primary)') + '"></i></span>' +
        '<span class="hbar-val">' + esc(it.value) + (opts.showShare ? '<small> · ' + share + '%</small>' : '') + '</span></div>';
    }).join('');
    return '<div class="hbars">' + rows + '</div>';
  }

  // 环形分段图（卡片状态分布）：items = [{label, value, color}]
  function donut(items, opts) {
    opts = opts || {};
    var list = (items || []).filter(function (x) { return x.value > 0; });
    var total = 0;
    list.forEach(function (x) { total += x.value; });
    var size = opts.size || 150;
    var stroke = opts.stroke || 18;
    var r = (120 - stroke) / 2;
    var circ = 2 * Math.PI * r;
    var acc = 0;
    var segs = '';
    if (total <= 0) {
      segs = '<circle cx="60" cy="60" r="' + r + '" fill="none" stroke="var(--ring-bg)" stroke-width="' + stroke + '"/>';
    } else {
      list.forEach(function (it) {
        var frac = it.value / total;
        var len = circ * frac;
        var dashOff = -circ * acc;
        segs += '<circle cx="60" cy="60" r="' + r + '" fill="none" stroke="' + (it.color || 'var(--primary)') + '" stroke-width="' + stroke + '" ' +
          'stroke-dasharray="' + Math.max(0.01, len - 1.2).toFixed(2) + ' ' + (circ - Math.max(0.01, len - 1.2)).toFixed(2) + '" ' +
          'stroke-dashoffset="' + dashOff.toFixed(2) + '" transform="rotate(-90 60 60)"><title>' + esc(it.label + '：' + it.value) + '</title></circle>';
        acc += frac;
      });
    }
    var svg = '<svg class="donut" width="' + size + '" height="' + size + '" viewBox="0 0 120 120" role="img" aria-label="' + esc(opts.ariaLabel || '占比图') + '">' + segs +
      '<text x="60" y="58" text-anchor="middle" class="ring-big">' + esc(total) + '</text>' +
      '<text x="60" y="76" text-anchor="middle" class="ring-sub">' + esc(opts.centerSub || '张') + '</text></svg>';
    var legend = '<ul class="donut-legend">' + (items || []).map(function (it) {
      var share = total > 0 ? Math.round((it.value / total) * 100) : 0;
      return '<li><i style="background:' + (it.color || 'var(--primary)') + '"></i><span class="dl-name">' + esc(it.label) + '</span><b>' + esc(it.value) + '</b><small>' + share + '%</small></li>';
    }).join('') + '</ul>';
    return '<div class="donut-wrap">' + svg + legend + '</div>';
  }

  root.FCharts = { ring: ring, heatmap: heatmap, bars: bars, hbars: hbars, donut: donut };
})(typeof window !== 'undefined' ? window : globalThis);