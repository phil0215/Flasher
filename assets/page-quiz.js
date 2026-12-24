// 星卡片网页版 · 随机抽查（自测「会 / 不会」→ 正确率 + 错题重做）
(function (root) {
  'use strict';
  var C = root.FCore, Store = root.FStore, FUI = root.FUI;
  var icon = C.icon, esc = C.esc;

  var q = makeState({});
  var qTimerId = 0;

  function clearTimer() {
    if (qTimerId) { try { root.clearInterval(qTimerId); } catch (e) {} qTimerId = 0; }
  }

  // 撤销或关闭退出确认后把焦点还给主视图，避免 Space 再次触发按钮而不是翻面
  function focusMain() {
    var v = document.getElementById('view');
    if (v && v.focus) {
      try { v.focus({ preventScroll: true }); } catch (e) { try { v.focus(); } catch (e2) {} }
    }
  }

  function startTimer() {
    clearTimer();
    if (root.setInterval) qTimerId = root.setInterval(function () {
      if (q.phase !== 'running') { clearTimer(); return; }
      var el = document.getElementById('quizTimer');
      if (el) el.textContent = timerText();
    }, 500);
  }

  function makeState(cfg) {
    return {
      phase: 'setup', deckId: cfg.deckId || 0, count: cfg.count != null ? cfg.count : 20, tag: cfg.tag || '',
      queue: [], idx: 0, revealed: false, results: [], startTs: 0, cardShownAt: 0,
      accMs: 0, runStartTs: 0,
      reason: '', fromWrong: false
    };
  }

  function drawQueue() {
    return Store.buildQueue(q.deckId, { mode: 'random', tag: q.tag, limit: q.count });
  }

  function activeElapsedMs() {
    return (q.accMs || 0) + (q.runStartTs ? Math.max(0, Date.now() - q.runStartTs) : 0);
  }

  function timerText() {
    if (!q.startTs) return '00:00';
    return C.fmtTimer(Math.floor(activeElapsedMs() / 1000));
  }

  function start(ids, fromWrong) {
    // 另一标签页可能刚删掉 / 暂停了要抽查的卡片：先合并最新库并剔除失效 ID，避免渲染到不存在的卡片
    Store.syncBeforeWrite();
    var clean = (ids || []).filter(function (id) {
      var c = Store.getCard(id);
      return !!c && c.suspended !== 1;
    });
    if (clean.length === 0) {
      C.toast('所选卡片已在其他标签页被删除或暂停，没有可抽查的卡片', 'err');
      return false;
    }
    q.queue = clean;
    q.idx = 0; q.revealed = false; q.results = [];
    q.startTs = Date.now(); q.cardShownAt = Date.now();
    q.accMs = 0; q.runStartTs = q.startTs;
    q.phase = 'running'; q.fromWrong = !!fromWrong; q.reason = '';
    startTimer();
    root.FApp.rerender(false);
    if (root.scrollTo) { try { root.scrollTo(0, 0); } catch (e) {} }
    return true;
  }

  function answer(ok) {
    if (q.phase !== 'running' || !q.revealed) return;
    var card = Store.getCard(q.queue[q.idx]);
    if (!card) { q.idx++; next(); return; }
    var elapsed = Math.max(0, Math.round((Date.now() - q.cardShownAt) / 1000));
    // 抽查不改调度、不写复习记录：不调用 Store.gradeCard（cram 分支什么都不改，只白做一次深拷贝），只记本轮对错与用时
    q.results.push({ cardId: card.id, ok: !!ok, elapsed: elapsed });
    q.idx++;
    next();
  }

  function next() {
    if (q.idx >= q.queue.length) { finish('done'); return; }
    q.revealed = false;
    q.cardShownAt = Date.now();
    root.FApp.rerender(true);
  }

  function finish(reason) {
    clearTimer();
    if (q.runStartTs) {
      q.accMs = activeElapsedMs();
      q.runStartTs = 0;
    }
    q.phase = 'summary';
    q.reason = reason || 'done';
    root.FApp.rerender(false);
    if (root.scrollTo) { try { root.scrollTo(0, 0); } catch (e) {} }
  }

  function exitQuiz() {
    if (q.phase !== 'running') return;
    if (q.results.length === 0) { clearTimer(); q.runStartTs = 0; q.phase = 'setup'; root.FApp.rerender(true); return; }
    var left = Math.max(0, q.queue.length - q.results.length);
    C.openConfirm({
      title: '结束本次抽查？',
      message: '已完成 ' + q.results.length + ' / ' + q.queue.length + ' 题；剩下 ' + left + ' 题将跳过，只统计已完成的题目。抽查不改动复习进度，也不会写入复习记录。',
      okText: '结束并查看结果', cancelText: '继续抽查',
      returnFocusSelector: '#view',
      onOk: function () { finish('exit'); }
    });
  }

  function redoWrong() {
    Store.syncBeforeWrite();
    var wrong = q.results.filter(function (r) { return !r.ok; }).map(function (r) { return r.cardId; });
    if (wrong.length === 0) { C.toast('没有错题啦'); return; }
    start(wrong, true);
  }

  function undo() {
    if ((q.phase !== 'running' && q.phase !== 'summary') || q.results.length === 0) return;
    var fromSummary = q.phase === 'summary';
    q.results.pop();
    q.idx = Math.max(0, q.idx - 1);
    // 若当前 idx 已经越过队列末尾（刚结算前），回退到上一题
    if (q.idx >= q.queue.length) q.idx = q.queue.length - 1;
    q.phase = 'running';
    if (fromSummary) q.reason = '';
    q.revealed = true;
    q.cardShownAt = Date.now();
    if (fromSummary) {
      // 小结页停留时间不算抽查用时；撤销后从当前时刻继续累计
      q.runStartTs = Date.now();
      startTimer();
    }
    C.toast('已撤销上一题');
    root.FApp.rerender(true);
    focusMain();
  }

  function renderSetup() {
    var preview = drawQueue();
    var tags = Store.tagList();
    var counts = [10, 20, 30, 50, 0];
    if (counts.indexOf(q.count) < 0) counts.push(q.count);
    return '<div class="page page-quiz">' +
      '<div class="page-head"><div><h1>' + icon('shuffle', 22) + ' 随机抽查</h1><p class="page-desc">随机抽一组卡片自测：先自己想答案，再显示背面，点「会」或「不会」。抽查不改调度、不写复习记录。</p></div></div>' +
      '<div class="quiz-setup">' +
        '<section class="card">' +
          '<div class="form-grid">' +
            '<div class="field"><label for="qzDeck">牌组</label><select class="select" id="qzDeck" data-quiz="deckId">' + FUI.deckOptions(q.deckId, { all: true, allLabel: '全部牌组' }) + '</select></div>' +
            '<div class="field"><label for="qzCount">抽题数量</label><select class="select" id="qzCount" data-quiz="count">' + counts.sort(function (a, b) { return a - b; }).map(function (v) {
              return '<option value="' + v + '"' + (v === q.count ? ' selected' : '') + '>' + (v === 0 ? '全部卡片' : v + ' 张') + '</option>';
            }).join('') + '</select></div>' +
            '<div class="field"><label for="qzTag">标签筛选</label><select class="select" id="qzTag" data-quiz="tag"><option value="">全部标签</option>' +
              tags.map(function (t) { return '<option value="' + esc(t.tag) + '"' + (q.tag === t.tag ? ' selected' : '') + '>#' + esc(t.tag) + '（' + t.count + '）</option>'; }).join('') +
              (q.tag && tags.every(function (t) { return t.tag !== q.tag; }) ? '<option value="' + esc(q.tag) + '" selected>#' + esc(q.tag) + '（0）</option>' : '') +
            '</select></div>' +
          '</div>' +
        '</section>' +
        '<section class="card study-preview-card">' +
          '<div class="preview-num"><b>' + preview.length + '</b><span>张卡片可抽</span></div>' +
          '<div class="preview-actions">' +
            (preview.length > 0
              ? '<button class="btn btn-primary btn-lg" type="button" data-action="quiz-start">' + icon('shuffle', 18) + ' 开始抽查</button>'
              : '<button class="btn btn-primary btn-lg" type="button" disabled>' + icon('shuffle', 18) + ' 开始抽查</button><p class="hint">没有可抽查的卡片：换个牌组 / 标签，或先添加卡片。</p>') +
          '</div>' +
        '</section>' +
      '</div></div>';
  }

  function renderRunning() {
    var card = Store.getCard(q.queue[q.idx]);
    if (!card) return renderSetup();
    var vm = Store.cardVM(card);
    var pos = q.idx + 1, total = q.queue.length;
    var pct = Math.round(q.idx / Math.max(1, total) * 100);
    return '<div class="page page-quiz page-quiz-run">' +
      '<h1 class="sr-only">' + (q.fromWrong ? '错题重做' : '随机抽查') + (vm.deck ? ' · ' + esc(vm.deck.name) : '') + '，第 ' + pos + ' / ' + total + ' 题</h1>' +
      '<div class="study-top card">' +
        '<div class="study-top-left"><span class="pill mode-pill">' + (q.fromWrong ? '错题重做' : '随机抽查') + '</span>' +
          (vm.deck ? '<span class="study-deck">' + esc(vm.deck.name) + '</span>' : '') + '</div>' +
        '<div class="study-progress-text"><b>' + pos + '</b> / ' + total + '</div>' +
        '<div class="study-top-right">' +
          '<span class="study-timer" id="quizTimer">' + esc(timerText()) + '</span>' +
          '<button class="btn btn-ghost btn-sm" type="button" data-action="quiz-undo" aria-label="撤销上一题" title="撤销上一题"' + (q.results.length ? '' : ' disabled') + '>' + icon('undo', 15) + '<span>撤销</span></button>' +
          '<button class="btn btn-ghost btn-sm" type="button" data-action="quiz-exit" aria-label="退出抽查" title="退出抽查">' + icon('x', 15) + '<span>退出</span></button>' +
        '</div>' +
      '</div>' +
      '<div class="bar study-bar" aria-hidden="true"><i style="width:' + pct + '%"></i></div>' +
      '<article class="study-card card">' +
        '<div class="study-card-meta">' + FUI.statePill(vm) + (vm.tags ? '<span class="tag-row">' + FUI.tagChips(vm.tags) + '</span>' : '') + '</div>' +
        '<div class="study-face front"><span class="face-tag">正面</span><div class="study-text">' + C.nl2br(vm.front) + '</div></div>' +
        (q.revealed
          ? '<div class="study-face back"><span class="face-tag">背面</span><div class="study-text">' + C.nl2br(vm.back || '（空白背面）') + '</div></div>' +
            '<div class="quiz-answer-row">' +
              '<button class="btn quiz-no" type="button" data-action="quiz-answer" data-ok="0">' + icon('x', 18) + ' 不会 <kbd>1</kbd></button>' +
              '<button class="btn quiz-yes" type="button" data-action="quiz-answer" data-ok="1">' + icon('check', 18) + ' 会 <kbd>2</kbd></button>' +
            '</div>'
          : '<div class="reveal-row"><button class="btn btn-primary btn-lg" type="button" data-action="quiz-reveal">' + icon('eye', 18) + ' 显示答案 <kbd>Space</kbd></button></div>') +
      '</article>' +
      '<p class="study-keys"><span class="study-keys-kb">快捷键：<kbd>Space</kbd> 显示答案 · <kbd>1</kbd> 不会 · <kbd>2</kbd> 会 · <kbd>Z</kbd> 撤销 · <kbd>Esc</kbd> 退出</span></p>' +
      '</div>';
  }

  function renderSummary() {
    var total = q.results.length;
    var totalQ = Math.max(q.queue.length, total);
    var skipped = Math.max(0, totalQ - total);
    var early = q.reason === 'exit' && skipped > 0;
    var ok = q.results.filter(function (r) { return r.ok; }).length;
    var pct = total > 0 ? Math.round(ok / total * 100) : 0;
    var elapsedSum = q.results.reduce(function (a, r) { return a + (r.elapsed || 0); }, 0);
    var ring = root.FCharts ? root.FCharts.ring({ size: 140, stroke: 12, percent: total > 0 ? ok / total : 0, big: ok + '/' + total, sub: '答对题数', ariaLabel: '答对 ' + ok + ' 题，共 ' + total + ' 题' }) : '<b>' + ok + '/' + total + '</b>';
    var wrong = q.results.filter(function (r) { return !r.ok; });
    var rows = q.results.map(function (r, i) {
      var c = Store.getCard(r.cardId);
      var n = c ? Store.getNote(c.noteId) : null;
      return '<li class="result-row"><span class="result-idx">' + (i + 1) + '</span>' +
        '<span class="result-front">' + esc(n ? n.front : '（卡片已删除）') + '</span>' +
        '<span class="pill ' + (r.ok ? 'g-good' : 'g-again') + '">' + (r.ok ? '会' : '不会') + '</span>' +
        '<span class="result-meta">' + esc(C.fmtDuration(r.elapsed)) + '</span></li>';
    }).join('');
    var wrongHtml = wrong.length === 0 ? '' :
      '<section class="card"><div class="card-head"><h2>本次答错</h2><span class="count-badge warn">' + wrong.length + '</span></div><ul class="wrong-review-list">' +
        wrong.map(function (r) {
          var c = Store.getCard(r.cardId);
          var n = c ? Store.getNote(c.noteId) : null;
          return '<li><b>' + esc(n ? n.front : '（卡片已删除）') + '</b><p>' + C.nl2br(n ? (n.back || '（空白背面）') : '') + '</p></li>';
        }).join('') + '</ul></section>';
    return '<div class="page page-quiz page-quiz-summary">' +
      '<section class="card summary-hero">' +
        '<div class="summary-ring">' + ring + '</div>' +
        '<div class="summary-main">' +
          '<span class="eyebrow">' + (q.fromWrong ? '错题重做' : '随机抽查') + ' · 结果</span>' +
          '<h1>' + (total === 0 ? '没有完成任何抽查' : (early ? ('已完成 ' + total + ' / ' + totalQ + ' 题') : (pct >= 80 ? '掌握得不错！' : (pct >= 60 ? '再巩固一下' : '需要多复习几遍')))) + '</h1>' +
          '<p class="page-desc">' + (early ? '已提前结束 · ' : '') + '原队列 ' + totalQ + ' 题，完成 ' + total + ' 题' + (early ? '（未做 ' + skipped + ' 题）' : '') + ' · 答对 ' + ok + ' 题，答错 ' + (total - ok) + ' 题' + (total > 0 ? '，完成题正确率 ' + pct + '%' : '') + ' · 答题用时 ' + esc(C.fmtDuration(elapsedSum)) + '</p>' +
          '<div class="hero-actions">' +
            (total > 0 ? '<button class="btn btn-ghost" type="button" data-action="quiz-undo">' + icon('undo', 16) + ' 撤销上一题</button>' : '') +
            (wrong.length > 0 ? '<button class="btn btn-primary" type="button" data-action="quiz-redo-wrong">' + icon('refresh', 16) + ' 只重做错题（' + wrong.length + '）</button>' : '') +
            '<button class="btn btn-ghost" type="button" data-action="quiz-again">' + icon('shuffle', 16) + ' 再抽一组</button>' +
            '<a class="btn btn-ghost" href="index.html">' + icon('home', 16) + ' 返回工作台</a>' +
          '</div>' +
        '</div>' +
      '</section>' +
      (total > 0 ? '<section class="card"><div class="card-head"><h2>逐题结果</h2><span class="count-badge">' + total + '</span></div><ol class="result-list">' + rows + '</ol></section>' : '') +
      wrongHtml +
      '</div>';
  }

  root.FApp.registerPage('quiz', {
    title: '随机抽查',
    pickDeck: function () { return q.deckId > 0 ? q.deckId : 0; },
    // 正在抽查时不允许别的标签页的存储同步打断（否则队列/撤销栈会被重绘冲掉）
    isBusy: function () { return !!(q && q.phase === 'running'); },
    init: function (ctx) {
      clearTimer();
      var c = parseInt(ctx.count, 10);
      q = makeState({
        deckId: FUI.validDeckId(ctx.deck),
        count: (!isNaN(c) && c >= 0) ? c : 20,
        tag: ctx.tag || ''
      });
    },
    render: function () {
      Store.refresh();
      if (q.phase !== 'running' && q.deckId > 0 && !Store.getDeck(q.deckId)) q.deckId = 0;
      if (q.phase === 'setup') return renderSetup();
      if (q.phase === 'running') return renderRunning();
      return renderSummary();
    },
    onChange: function (t) {
      var field = t && t.getAttribute ? t.getAttribute('data-quiz') : null;
      if (!field) return;
      if (field === 'deckId') q.deckId = parseInt(t.value, 10) || 0;
      else if (field === 'count') q.count = Math.max(0, parseInt(t.value, 10) || 0);
      else if (field === 'tag') q.tag = t.value || '';
      else return;
      root.FApp.rerender(true);
    },
    onAction: function (action, el) {
      if (action === 'quiz-start') {
        Store.syncBeforeWrite();
        var ids = drawQueue();
        if (ids.length === 0) { C.toast('没有可抽查的卡片', 'err'); return true; }
        start(ids, false);
        return true;
      }
      if (action === 'quiz-reveal') {
        if (q.phase === 'running' && !q.revealed) { q.revealed = true; root.FApp.rerender(true); }
        return true;
      }
      if (action === 'quiz-answer') { answer(el.getAttribute('data-ok') === '1'); return true; }
      if (action === 'quiz-undo') { undo(); return true; }
      if (action === 'quiz-exit') { exitQuiz(); return true; }
      if (action === 'quiz-redo-wrong') { redoWrong(); return true; }
      if (action === 'quiz-again') {
        Store.syncBeforeWrite();
        var again = drawQueue();
        if (again.length === 0) { C.toast('没有可抽查的卡片', 'err'); return true; }
        start(again, false);
        return true;
      }
      return false;
    },
    onKeydown: function (ev) {
      if (q.phase === 'running') {
        if (ev.key === 'Escape') { exitQuiz(); return true; }
        if (ev.key === ' ' || ev.key === 'Spacebar' || ev.code === 'Space') {
          if (!q.revealed) { q.revealed = true; root.FApp.rerender(true); }
          return true;
        }
        if (ev.key === '1' || ev.key === '2') { if (q.revealed) answer(ev.key === '2'); return true; }
        if (ev.key === 'z' || ev.key === 'Z') { undo(); return true; }
        return false;
      }
      if (q.phase === 'summary') {
        if (ev.key === 'z' || ev.key === 'Z') { undo(); return true; }
        if (ev.key === 'Enter') {
          var wrong = q.results.filter(function (r) { return !r.ok; });
          if (wrong.length > 0) redoWrong();
          else {
            Store.syncBeforeWrite();
            var ids = drawQueue();
            if (ids.length > 0) start(ids, false);
            else C.toast('没有可抽查的卡片', 'err');
          }
          return true;
        }
      }
      return false;
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);