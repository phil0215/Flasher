// 星卡片网页版 · 学习（今日到期 / 新卡 / 复习 / 错题 / 随机 / 专项）
(function (root) {
  'use strict';
  var C = root.FCore, S = root.FScheduler, Store = root.FStore, FUI = root.FUI;
  var icon = C.icon, esc = C.esc;

  var MODES = {
    due: { label: '今日到期', desc: '到期的学习/重学卡片 → 到期复习卡 → 新卡', icon: 'zap' },
    new: { label: '只学新卡', desc: '按牌组每日新卡上限抽取没学过的新卡', icon: 'sparkle' },
    review: { label: '只复习到期', desc: '只抽今天到期的复习卡（按牌组每日上限），不引入新卡', icon: 'refresh' },
    wrong: { label: '错题重练', desc: '遗忘过或最近评为「重来」的卡片', icon: 'wrong' },
    random: { label: '随机练习（不改调度）', desc: '随机抽卡自测，不写复习进度', icon: 'shuffle' },
    cram: { label: '专项练习（不改调度）', desc: '只抽复习卡随机练习，不影响间隔', icon: 'target' }
  };

  var st = makeState({});
  var trackedModalOpen = false;

  function makeState(cfg) {
    return {
      phase: 'setup', deckId: cfg.deckId || 0, mode: cfg.mode || 'due', limit: cfg.limit || 0,
      order: cfg.order || '', tag: cfg.tag || '', timeLimit: cfg.timeLimit || 0,
      queue: [], idx: 0, revealed: false, cardShownAt: 0, startTs: 0, limitDeadline: 0,
      accMs: 0, runStartTs: 0,
      results: [], undoStack: [], reason: '', summary: null, noSchedule: false, timerId: 0
    };
  }

  function clearTimer() {
    if (st && st.timerId) {
      try { root.clearInterval(st.timerId); } catch (e) {}
      st.timerId = 0;
    }
  }

  // 星标、撤销、关闭弹窗后把焦点还给主视图，避免 Space 再次触发刚才的按钮而不是显示答案
  function focusMain() {
    var v = document.getElementById('view');
    if (v && v.focus) {
      try { v.focus({ preventScroll: true }); } catch (e) { try { v.focus(); } catch (e2) {} }
    }
  }

  function isNoSched() {
    return !!(st.noSchedule || st.mode === 'cram' || st.mode === 'random');
  }

  function buildQueueFor(cfg) {
    var o;
    if (cfg.mode === 'cram') o = { mode: 'cram', tag: cfg.tag };
    else if (cfg.mode === 'random') o = { mode: 'random', tag: cfg.tag, limit: cfg.limit };
    else if (cfg.mode === 'wrong') o = { mode: 'wrong', tag: cfg.tag, limit: cfg.limit };
    else if (cfg.mode === 'new') o = { mode: 'new', tag: cfg.tag, limit: cfg.limit, order: cfg.order };
    else if (cfg.mode === 'review') o = { mode: 'review', tag: cfg.tag, limit: cfg.limit };
    else o = { mode: 'due', tag: cfg.tag, limit: cfg.limit, order: cfg.order };
    var q = Store.buildQueue(cfg.deckId, o);
    if (cfg.mode === 'cram' && cfg.limit > 0) q = q.slice(0, cfg.limit);
    return q;
  }

  function countStates(ids) {
    var n = 0, l = 0, r = 0, missing = 0;
    ids.forEach(function (id) {
      var c = Store.getCard(id);
      if (!c) { missing++; return; }
      if (c.state === S.STATE_NEW) n++;
      else if (c.state === S.STATE_REVIEW) r++;
      else l++;
    });
    return { n: n, l: l, r: r, missing: missing };
  }

  function activeElapsedMs() {
    return (st.accMs || 0) + (st.runStartTs ? Math.max(0, Date.now() - st.runStartTs) : 0);
  }

  function timerText() {
    if (!st.startTs) return '00:00';
    if (st.limitDeadline) {
      var remain = Math.max(0, Math.ceil((st.limitDeadline - Date.now()) / 1000));
      return '剩余 ' + C.fmtTimer(remain);
    }
    return C.fmtTimer(Math.floor(activeElapsedMs() / 1000));
  }

  function tick() {
    if (st.phase !== 'running') { clearTimer(); return; }
    var el = document.getElementById('studyTimer');
    if (el) {
      el.textContent = timerText();
      if (st.limitDeadline) {
        var remain = Math.ceil((st.limitDeadline - Date.now()) / 1000);
        el.classList.toggle('warn', remain <= 60);
      }
    }
    if (st.limitDeadline && Date.now() >= st.limitDeadline) finish('timeout');
  }

  function startTimer() {
    clearTimer();
    if (root.setInterval) {
      st.timerId = root.setInterval(tick, 500);
    }
  }

  // ---------- 开始 / 推进 / 评分 / 结算 ----------
  function startSession(ids, noSchedule) {
    // 另一标签页可能刚新增 / 删掉 / 暂停了卡片：先合并最新库再剔除失效 ID，避免带着旧队列开局或渲染到不存在的卡片
    Store.syncBeforeWrite();
    var clean = (ids || []).filter(function (id) {
      var c = Store.getCard(id);
      return !!c && c.suspended !== 1;
    });
    if (clean.length === 0) {
      C.toast('所选卡片已在其他标签页被删除或暂停，没有可练习的卡片', 'err');
      return false;
    }
    clearTimer();
    st.queue = clean;
    st.idx = 0; st.revealed = false; st.results = []; st.undoStack = [];
    st.startTs = Date.now(); st.cardShownAt = Date.now();
    st.accMs = 0; st.runStartTs = st.startTs;
    st.phase = 'running'; st.reason = ''; st.summary = null;
    if (noSchedule !== undefined) st.noSchedule = !!noSchedule;
    st.limitDeadline = st.timeLimit > 0 ? Date.now() + st.timeLimit * 60000 : 0;
    startTimer();
    root.FApp.rerender(false);
    if (root.scrollTo) { try { root.scrollTo(0, 0); } catch (e) {} }
    return true;
  }

  function waitingLearn(c) {
    return (c.state === S.STATE_LEARN || c.state === S.STATE_RELEARN) && c.dueTs > Date.now();
  }

  function advance() {
    if (st.idx >= st.queue.length) { finish('done'); return; }
    var guard = 0;
    var limit = st.queue.length + 2;
    while (st.idx < st.queue.length && guard < limit) {
      var id = st.queue[st.idx];
      var c = Store.getCard(id);
      if (!c || c.suspended === 1) { st.queue.splice(st.idx, 1); guard++; continue; }
      if (!isNoSched() && waitingLearn(c)) {
        // 学习中的卡片还没到下一次出现时间：如果后面还有别的卡片，就挪到队尾
        var hasOther = false;
        for (var j = st.idx + 1; j < st.queue.length; j++) {
          var o = Store.getCard(st.queue[j]);
          if (!o || o.suspended === 1) continue;
          if (!waitingLearn(o)) { hasOther = true; break; }
        }
        if (hasOther) { st.queue.splice(st.idx, 1); st.queue.push(id); guard++; continue; }
        st.idx = st.queue.length;
        break;
      }
      break;
    }
    if (st.idx >= st.queue.length) { finish('done'); return; }
    st.revealed = false;
    st.cardShownAt = Date.now();
  }

  function skipStaleCard() {
    C.toast('这张卡片已在其他标签页被删除或暂停，已自动跳过', 'err');
    st.queue.splice(st.idx, 1);
    advance();
    root.FApp.rerender(true);
  }

  function grade(g) {
    if (st.phase !== 'running' || !st.revealed) return;
    if (!(g >= 0 && g <= 3)) return;
    // 学习进行中页面同步会被延后；评分前必须先把另一标签页的新增 / 编辑合并进来，
    // 否则这次 persist 会把本页旧 state 整份写回，覆盖掉另一页刚添加的卡片。
    Store.syncBeforeWrite();
    var card = Store.getCard(st.queue[st.idx]);
    if (!card || card.suspended === 1) { skipStaleCard(); return; }
    var elapsed = Math.max(0, Math.round((Date.now() - st.cardShownAt) / 1000));
    var deck = Store.getDeck(card.deckId) || Store.state.decks[0];
    var noSched = isNoSched();
    var res = Store.gradeCard(card, g, deck, elapsed, noSched);
    if (!res) { skipStaleCard(); return; }
    card = res.card || card;
    if (!noSched && Store.lastPersistOk === false) {
      C.toast('评分已应用到当前页面，但写入本机存储失败，刷新后会恢复原评分；请先导出备份', 'err');
    }
    var inSteps = !noSched && (card.state === S.STATE_LEARN || card.state === S.STATE_RELEARN);
    var entry = {
      cardId: card.id, grade: g, elapsed: elapsed, noSched: noSched,
      // 记录评分当时的调度结果快照，避免同一张卡在本次学习中再次评分后，
      // 用「最终状态」反推前面每条结果的间隔，把重学步骤误显示成旧的天级间隔。
      intervalAfter: noSched ? null : (inSteps ? 0 : card.interval),
      stateAfter: noSched ? null : card.state,
      dueTsAfter: noSched ? 0 : card.dueTs
    };
    st.results.push(entry);
    var undo = { result: entry, snapshot: res.snapshot, revlogId: res.revlogId, idx: st.idx, appended: false };
    if (!noSched && (card.state === S.STATE_LEARN || card.state === S.STATE_RELEARN)) {
      if (st.queue.indexOf(card.id, st.idx + 1) < 0) {
        st.queue.push(card.id);
        undo.appended = true;
      }
    }
    st.undoStack.push(undo);
    st.idx++;
    advance();
    if (st.phase === 'running') root.FApp.rerender(true);
  }

  function undo() {
    var wasSummary = st.phase === 'summary';
    if ((st.phase !== 'running' && !wasSummary) || st.undoStack.length === 0) return;
    var u = st.undoStack[st.undoStack.length - 1];
    if (u.revlogId > 0) {
      // 撤销同样会写回整份 state：先合并其他标签页的更新，再还原被撤销的卡片与记录
      Store.syncBeforeWrite();
      if (!Store.getCard(u.snapshot.id)) {
        st.undoStack.pop();
        st.results.pop();
        if (wasSummary) { st.summary = computeSummary(); st.summary.wallMs = st.accMs || 0; }
        C.toast('这张卡片已在其他标签页被删除，无法撤销这次评分', 'err');
        root.FApp.rerender(true);
        focusMain();
        return;
      }
    }
    st.undoStack.pop();
    // 随机 / 专项练习没有改过卡片、也没写复习记录，撤销时不能多余地 persist（否则既无必要，也可能覆盖别的标签页）
    if (u.revlogId > 0) Store.undoGrade(u.snapshot, u.revlogId);
    st.results.pop();
    if (u.appended) {
      for (var i = st.queue.length - 1; i > u.idx; i--) {
        if (st.queue[i] === u.snapshot.id) { st.queue.splice(i, 1); break; }
      }
    }
    st.idx = u.idx;
    st.revealed = true;
    st.cardShownAt = Date.now();
    if (wasSummary) {
      st.phase = 'running';
      st.reason = '';
      st.summary = null;
      // 从小结撤销返回做题时重新开始计活跃时间：小结页停留的时间不能算进学习用时
      st.runStartTs = Date.now();
      // 小结页读了太久或原限时只剩几秒时，至少再给 1 分钟把刚撤销的这一张重新评完
      if (st.limitDeadline && st.limitDeadline < Date.now() + 60000) st.limitDeadline = Date.now() + 60000;
      startTimer();
    }
    if (u.revlogId > 0) C.toastSaved(Store.lastPersistOk !== false, '已撤销上一张评分', '已撤销上一张评分，但写入本机存储失败，刷新后这次评分可能仍在；请先导出备份');
    else C.toast('已撤销上一张评分', 'ok');
    root.FApp.rerender(true);
    focusMain();
  }

  // 小结页「加强重练错题」：另一标签页可能已删掉 / 暂停部分错题，先按最新库过滤并同步小结里的数量
  function redoWrongFromSummary() {
    if (!st.summary || !st.summary.wrongIds || st.summary.wrongIds.length === 0) return;
    Store.syncBeforeWrite();
    var liveWrong = st.summary.wrongIds.filter(function (id) {
      var c = Store.getCard(id);
      return !!c && c.suspended !== 1;
    });
    st.summary.wrongIds = liveWrong;
    if (liveWrong.length === 0) {
      startSession([], true);
      root.FApp.rerender(true);
      return;
    }
    startSession(liveWrong, true);
  }

  function computeSummary() {
    var total = st.results.length;
    var counts = [0, 0, 0, 0];
    var correct = 0, elapsedSum = 0;
    var wrongIds = [];
    st.results.forEach(function (r) {
      if (r.grade >= 0 && r.grade < 4) counts[r.grade]++;
      elapsedSum += r.elapsed || 0;
      if (r.grade >= S.G_GOOD) correct++; else if (wrongIds.indexOf(r.cardId) < 0) wrongIds.push(r.cardId);
    });
    var pend = (!isNoSched() && Store.learningPending) ? Store.learningPending(st.deckId, st.tag) : { count: 0, nextDueTs: 0 };
    return {
      total: total, counts: counts, correct: correct,
      accuracy: total > 0 ? correct / total : 0,
      elapsedSum: elapsedSum, wrongIds: wrongIds,
      wallMs: st.accMs || 0,
      reason: st.reason,
      pendingCount: pend.count || 0, pendingNextDueTs: pend.nextDueTs || 0
    };
  }

  function finish(reason) {
    // 限时到点自动结算时，若还停在「结束本次学习 / 题号总览 / 做题轨迹」弹窗上，先收掉弹窗，避免小结被旧弹窗盖住
    // （新建卡片弹窗不在此列，不能把用户没保存的草稿一并关掉）
    if (reason === 'timeout' && trackedModalOpen) {
      trackedModalOpen = false;
      C.closeModal();
    }
    clearTimer();
    if (st.runStartTs) {
      st.accMs = activeElapsedMs();
      st.runStartTs = 0;
    }
    st.phase = 'summary';
    st.reason = reason || 'done';
    st.summary = computeSummary();
    root.FApp.rerender(false);
    if (root.scrollTo) { try { root.scrollTo(0, 0); } catch (e) {} }
  }

  function exitStudy() {
    if (st.phase !== 'running') { st.phase = 'setup'; root.FApp.rerender(true); return; }
    if (st.results.length === 0) {
      clearTimer();
      st.phase = 'setup';
      root.FApp.rerender(true);
      return;
    }
    trackedModalOpen = true;
    C.openConfirm({
      title: '结束本次学习？',
      message: '已完成的 ' + st.results.length + ' 次评分会保留，未完成的不记录。',
      okText: '结束并查看小结', cancelText: '继续学习',
      returnFocusSelector: '#view',
      onClose: function () { trackedModalOpen = false; },
      onOk: function () { trackedModalOpen = false; finish('exit'); }
    });
  }

  // ---------- 弹窗：题号总览 / 当前卡片轨迹 ----------
  function openNav() {
    var html = '<div class="modal-head"><h2>题号总览 <small>' + (st.idx + 1) + ' / ' + st.queue.length + '</small></h2><button class="icon-btn" type="button" data-modal-close data-autofocus aria-label="关闭">' + icon('x') + '</button></div>' +
      '<div class="modal-body">' +
      '<div class="nav-legend"><span><i class="nav-dot cur"></i>当前</span><span><i class="nav-dot done"></i>已评分</span><span><i class="nav-dot todo"></i>未开始</span></div>' +
      '<div class="nav-grid">' + st.queue.map(function (id, i) {
        var c = Store.getCard(id);
        var note = c ? Store.getNote(c.noteId) : null;
        var cls = i === st.idx ? 'cur' : (i < st.idx ? 'done' : 'todo');
        var title = note ? note.front : '（已删除）';
        return '<span class="nav-cell ' + cls + '" title="' + esc(String(title).slice(0, 80)) + '">' + (i + 1) + '</span>';
      }).join('') + '</div>' +
      '<p class="hint">按顺序作答；已评分的卡片可以通过「撤销」回退，学习中未到期的卡片会自动排到队尾。</p>' +
      '</div>';
    trackedModalOpen = true;
    C.openModal(html, { small: true, returnFocusSelector: '#view', onClose: function () { trackedModalOpen = false; } });
  }

  function openTrail() {
    var card = st.phase === 'running' ? Store.getCard(st.queue[st.idx]) : null;
    var rows = card ? Store.revlogOfCard(card.id, 12) : [];
    var note = card ? Store.getNote(card.noteId) : null;
    var html = '<div class="modal-head"><h2>做题轨迹 <small>' + esc(note ? String(note.front).slice(0, 24) : '') + '</small></h2><button class="icon-btn" type="button" data-modal-close data-autofocus aria-label="关闭">' + icon('x') + '</button></div>' +
      '<div class="modal-body">' +
      (rows.length === 0
        ? '<div class="empty-inline">这张卡片还没有复习记录。</div>'
        : '<ol class="trail-list">' + rows.map(function (r) {
            return '<li>' + FUI.gradePill(r.grade) + '<span class="trail-when">' + esc(C.fmtDateTime(r.ts)) + '</span><span class="trail-meta">间隔 ' + esc(FUI.intervalAfterText(r)) + ' · 用时 ' + esc(C.fmtDuration(r.elapsed)) + '</span></li>';
          }).join('') + '</ol>') +
      '</div>';
    trackedModalOpen = true;
    C.openModal(html, { small: true, returnFocusSelector: '#view', onClose: function () { trackedModalOpen = false; } });
  }

  // ---------- 渲染：设置 ----------
  function limitOptions(cur) {
    var opts = [0, 10, 20, 30, 50, 100];
    if (opts.indexOf(cur) < 0) opts.push(cur);
    opts.sort(function (a, b) { return a - b; });
    return opts.map(function (v) {
      return '<option value="' + v + '"' + (v === cur ? ' selected' : '') + '>' + (v === 0 ? '全部' : v + ' 张') + '</option>';
    }).join('');
  }

  function renderSetup() {
    var cfg = st;
    var queue = buildQueueFor(cfg);
    var cs = countStates(queue);
    var tags = Store.tagList();
    var defaultOrder = Store.state.settings.newOrder === 'random' ? '随机' : '按创建顺序';
    var timeOpts = [0, 10, 15, 25, 45];
    if (timeOpts.indexOf(cfg.timeLimit) < 0) timeOpts.push(cfg.timeLimit);
    var modeBtns = Object.keys(MODES).map(function (k) {
      return '<button type="button" class="mode-card' + (cfg.mode === k ? ' active' : '') + '" data-action="study-mode" data-mode="' + k + '" aria-pressed="' + (cfg.mode === k) + '">' +
        '<span class="mode-ic">' + icon(MODES[k].icon, 18) + '</span><b>' + esc(MODES[k].label) + '</b><small>' + esc(MODES[k].desc) + '</small></button>';
    }).join('');
    var disabledOrder = cfg.mode !== 'due' && cfg.mode !== 'new';
    return '<div class="page page-study">' +
      '<div class="page-head"><div><h1>' + icon('play', 22) + ' 开始学习</h1><p class="page-desc">选择牌组与学习模式，系统按 SM-2 间隔重复调度生成本次队列；评分后按间隔安排下次复习。</p></div>' +
      '<div class="page-actions"><a class="btn btn-ghost btn-sm" href="quiz.html">' + icon('shuffle', 15) + ' 随机抽查</a><a class="btn btn-ghost btn-sm" href="wrong.html">' + icon('wrong', 15) + ' 错题回顾</a></div></div>' +
      '<div class="study-setup">' +
        '<section class="card"><div class="card-head"><h2><span class="step-chip">1</span> 选择牌组</h2></div>' +
          '<select class="select select-lg" data-study="deckId" aria-label="选择牌组">' + FUI.deckOptions(cfg.deckId, { all: true, allLabel: '全部牌组（含所有子牌组）' }) + '</select>' +
          '<p class="hint">选中父牌组时，会合并它所有子牌组的卡片与每日配额。</p></section>' +
        '<section class="card"><div class="card-head"><h2><span class="step-chip">2</span> 学习模式</h2></div><div class="mode-grid">' + modeBtns + '</div></section>' +
        '<section class="card"><div class="card-head"><h2><span class="step-chip">3</span> 本次选项</h2></div>' +
          '<div class="form-grid">' +
            '<div class="field"><label for="stLimit">本次上限</label><select class="select" id="stLimit" data-study="limit">' + limitOptions(cfg.limit) + '</select></div>' +
            '<div class="field"><label for="stOrder">新卡顺序</label><select class="select" id="stOrder" data-study="order"' + (disabledOrder ? ' disabled' : '') + '>' +
              '<option value=""' + (!cfg.order ? ' selected' : '') + '>默认（' + defaultOrder + '）</option>' +
              '<option value="created"' + (cfg.order === 'created' ? ' selected' : '') + '>按创建顺序</option>' +
              '<option value="random"' + (cfg.order === 'random' ? ' selected' : '') + '>随机</option></select></div>' +
            '<div class="field"><label for="stTag">标签筛选</label><select class="select" id="stTag" data-study="tag"><option value="">全部标签</option>' +
              tags.map(function (t) { return '<option value="' + esc(t.tag) + '"' + (cfg.tag === t.tag ? ' selected' : '') + '>#' + esc(t.tag) + '（' + t.count + '）</option>'; }).join('') +
              (cfg.tag && tags.every(function (t) { return t.tag !== cfg.tag; }) ? '<option value="' + esc(cfg.tag) + '" selected>#' + esc(cfg.tag) + '</option>' : '') +
            '</select></div>' +
            '<div class="field"><label for="stTime">限时</label><select class="select" id="stTime" data-study="timeLimit">' + timeOpts.sort(function (a, b) { return a - b; }).map(function (v) {
              return '<option value="' + v + '"' + (v === cfg.timeLimit ? ' selected' : '') + '>' + (v === 0 ? '不限时' : v + ' 分钟') + '</option>';
            }).join('') + '</select></div>' +
          '</div>' +
          (cfg.mode === 'cram' || cfg.mode === 'random' ? '<p class="form-note">当前模式为练习模式：评分只用于本轮小结，不会改动卡片的到期时间，也不写入复习记录。</p>' : '') +
        '</section>' +
        '<section class="card study-preview-card">' +
          '<div class="preview-num"><b>' + queue.length + '</b><span>张卡片可学</span></div>' +
          '<ul class="queue-breakdown">' +
            '<li><i class="qdot q-learn"></i>学习/重学<b>' + cs.l + '</b></li>' +
            '<li><i class="qdot q-rev"></i>复习<b>' + cs.r + '</b></li>' +
            '<li><i class="qdot q-new"></i>新卡<b>' + cs.n + '</b></li>' +
          '</ul>' +
          '<div class="preview-actions">' +
            (queue.length > 0
              ? '<button class="btn btn-primary btn-lg" type="button" data-action="study-start">' + icon('play', 18) + ' 开始学习</button>'
              : '<button class="btn btn-primary btn-lg" type="button" disabled>' + icon('play', 18) + ' 开始学习</button>') +
            (queue.length === 0 ? '<p class="hint">当前条件下没有可学的卡片：换一个模式 / 放宽上限或标签，或先到牌组里添加新卡片。</p>' : '<p class="hint">开始后可用键盘：Space 显示答案，1–4 评分，Z 撤销，Esc 退出。</p>') +
          '</div>' +
        '</section>' +
      '</div></div>';
  }

  // ---------- 渲染：学习中 ----------
  function renderRunning() {
    var card = Store.getCard(st.queue[st.idx]);
    if (!card) return renderSetup();
    var vm = Store.cardVM(card);
    var deck = vm.deck || Store.state.decks[0];
    var prev = S.previews(card, deck);
    var noSched = isNoSched();
    var pos = st.idx + 1, total = st.queue.length;
    var pct = Math.round(st.idx / Math.max(1, total) * 100);
    var modeLabel = st.noSchedule ? '加强练习' : (MODES[st.mode] ? MODES[st.mode].label : '学习');
    var names = ['重来', '困难', '良好', '轻松'];
    var hkeys = ['1', '2', '3', '4'];

    var gradesHtml = '<div class="grade-row">' + [0, 1, 2, 3].map(function (g) {
      var whenTxt = noSched ? '不改调度' : prev[g];
      // 无障碍名称需按屏幕可见顺序包含「档位 + 间隔 + 快捷键数字」，否则读屏 / 语音控制无法按可见文字定位按钮
      var ariaTxt = names[g] + ' ' + whenTxt + ' ' + hkeys[g] + '，按 ' + hkeys[g] + ' 键，' +
        (noSched ? '仅本轮练习、不改调度' : '下次 ' + prev[g] + '后再来');
      return '<button class="grade-btn g-' + g + '" type="button" data-action="study-grade" data-grade="' + g + '" aria-label="' + esc(ariaTxt) + '">' +
        '<span class="grade-name">' + names[g] + '</span><span class="grade-when">' + esc(whenTxt) + '</span><kbd>' + hkeys[g] + '</kbd></button>';
    }).join('') + '</div>';

    return '<div class="page page-study page-study-run">' +
      '<h1 class="sr-only">正在' + esc(modeLabel) + (deck ? ' · ' + esc(deck.name) : '') + '，第 ' + pos + ' / ' + total + ' 张</h1>' +
      '<div class="study-top card">' +
        '<div class="study-top-left"><span class="pill mode-pill">' + esc(modeLabel) + '</span>' +
          (deck ? '<span class="study-deck">' + esc(deck.name) + '</span>' : '') + '</div>' +
        '<div class="study-progress-text"><b>' + pos + '</b> / ' + total + '</div>' +
        '<div class="study-top-right">' +
          '<span class="study-timer" id="studyTimer">' + esc(timerText()) + '</span>' +
          '<button class="btn btn-ghost btn-sm" type="button" data-action="study-nav" aria-label="题号总览" title="题号总览">' + icon('grid', 15) + '<span>题号</span></button>' +
          '<button class="btn btn-ghost btn-sm" type="button" data-action="study-trail" aria-label="做题轨迹" title="做题轨迹">' + icon('history', 15) + '<span>轨迹</span></button>' +
          '<button class="btn btn-ghost btn-sm" type="button" data-action="study-undo" aria-label="撤销上一次评分" title="撤销上一次评分"' + (st.undoStack.length ? '' : ' disabled') + '>' + icon('undo', 15) + '<span>撤销</span></button>' +
          '<button class="btn btn-ghost btn-sm" type="button" data-action="study-exit" aria-label="退出学习" title="退出学习">' + icon('x', 15) + '<span>退出</span></button>' +
        '</div>' +
      '</div>' +
      '<div class="bar study-bar" aria-hidden="true"><i style="width:' + pct + '%"></i></div>' +
      '<article class="study-card card">' +
        '<div class="study-card-meta">' + FUI.statePill(vm) +
          (vm.tags ? '<span class="tag-row">' + FUI.tagChips(vm.tags) + '</span>' : '') +
          '<button class="icon-btn study-mark' + (vm.marked ? ' on' : '') + '" type="button" data-action="study-mark" title="' + (vm.marked ? '取消星标' : '星标这张卡片') + '" aria-label="' + (vm.marked ? '取消星标' : '星标这张卡片') + '" aria-pressed="' + (vm.marked ? 'true' : 'false') + '">' + icon(vm.marked ? 'star' : 'starLine', 17) + '</button>' +
        '</div>' +
        '<div class="study-face front"><span class="face-tag">正面</span><div class="study-text">' + C.nl2br(vm.front) + '</div></div>' +
        (st.revealed
          ? '<div class="study-face back"><span class="face-tag">背面</span><div class="study-text">' + C.nl2br(vm.back || '（空白背面）') + '</div></div>' + gradesHtml
          : '<div class="reveal-row"><button class="btn btn-primary btn-lg" type="button" data-action="study-reveal">' + icon('eye', 18) + ' 显示答案 <kbd>Space</kbd></button></div>') +
      '</article>' +
      '<p class="study-keys' + (noSched ? ' has-note' : '') + '"><span class="study-keys-kb">快捷键：<kbd>Space</kbd> 显示答案 · <kbd>1</kbd> 重来 · <kbd>2</kbd> 困难 · <kbd>3</kbd> 良好 · <kbd>4</kbd> 轻松 · <kbd>Z</kbd> 撤销 · <kbd>Esc</kbd> 退出</span>' +
        (noSched ? '<span class="study-keys-sep" aria-hidden="true"> · </span><span class="study-keys-note">当前模式不改调度、不写复习记录</span>' : '') + '</p>' +
      '</div>';
  }

  // ---------- 渲染：小结 ----------
  function renderSummary() {
    var sm = st.summary || computeSummary();
    var pct = sm.total > 0 ? Math.round(sm.accuracy * 100) : 0;
    var modeLabel = st.noSchedule ? '加强练习' : (MODES[st.mode] ? MODES[st.mode].label : '学习');
    var reasonText = sm.reason === 'timeout' ? '已到限定时间，自动结算' : (sm.reason === 'exit' ? '已提前结束，已评分的卡片会保留' : '本次队列已学完');
    var headText = sm.total === 0 ? '本次没有评分记录'
      : (sm.reason === 'exit' ? '已结束本次学习'
        : (sm.reason === 'timeout' ? '时间到，已自动结算'
          : (sm.accuracy >= 0.8 ? '表现不错！' : (sm.accuracy >= 0.6 ? '继续巩固' : '需要多练几遍'))));
    var pendingHtml = '';
    if (!st.noSchedule && sm.pendingCount > 0) {
      var waitMs = sm.pendingNextDueTs - Date.now();
      var waitTxt = waitMs <= 0 ? '现在' : (Math.max(1, Math.ceil(waitMs / 60000)) + ' 分钟后');
      pendingHtml = '<p class="summary-pending">' + icon('clock', 15) + ' 还有 ' + sm.pendingCount + ' 张学习/重学中的卡片没到时间，最早 ' + esc(waitTxt) + '再来学。</p>';
    }
    var names = ['重来', '困难', '良好', '轻松'];
    var ring = root.FCharts ? root.FCharts.ring({ size: 140, stroke: 12, percent: sm.accuracy, big: pct + '%', sub: '良好 + 轻松占比', ariaLabel: '正确率 ' + pct + '%' }) : '<b>' + pct + '%</b>';
    var rows = st.results.map(function (r, i) {
      var c = Store.getCard(r.cardId);
      var n = c ? Store.getNote(c.noteId) : null;
      var front = n ? n.front : '（卡片已删除）';
      var next;
      if (r.noSched) next = '未改调度';
      else if (r.stateAfter === S.STATE_LEARN || r.stateAfter === S.STATE_RELEARN) {
        var remainMs = r.dueTsAfter - Date.now();
        next = remainMs > 0 ? (Math.max(1, Math.ceil(remainMs / 60000)) + ' 分钟后') : '重学中';
      } else next = r.intervalAfter > 0 ? '下次间隔 ' + S.fmtInterval(r.intervalAfter) : '—';
      return '<li class="result-row">' +
        '<span class="result-idx">' + (i + 1) + '</span>' +
        '<span class="result-front">' + esc(front) + '</span>' +
        FUI.gradePill(r.grade) +
        '<span class="result-meta">' + esc(next) + ' · ' + esc(C.fmtDuration(r.elapsed)) + '</span>' +
        '</li>';
    }).join('');
    return '<div class="page page-study page-study-summary">' +
      '<section class="card summary-hero">' +
        '<div class="summary-ring">' + ring + '</div>' +
        '<div class="summary-main">' +
          '<span class="eyebrow">' + esc(modeLabel) + ' · 学习小结</span>' +
          '<h1>' + headText + '</h1>' +
          '<p class="page-desc">' + esc(reasonText) + ' · 共 ' + sm.total + ' 次评分 · 用时 ' + esc(C.fmtDuration(Math.round((sm.wallMs || 0) / 1000))) + '（答题 ' + esc(C.fmtDuration(sm.elapsedSum)) + '）</p>' +
          pendingHtml +
          '<ul class="grade-summary">' + [0, 1, 2, 3].map(function (g) {
            return '<li><span class="pill g-' + g + '">' + names[g] + '</span><b>' + sm.counts[g] + '</b></li>';
          }).join('') + '</ul>' +
          '<div class="hero-actions">' +
            (st.undoStack.length > 0 ? '<button class="btn btn-ghost" type="button" data-action="study-undo">' + icon('undo', 16) + ' 撤销上一次评分</button>' : '') +
            (sm.wrongIds.length > 0 ? '<button class="btn btn-primary" type="button" data-action="study-redo-wrong">' + icon('refresh', 16) + ' 加强重练错题（' + sm.wrongIds.length + '）</button>' : '') +
            '<button class="btn btn-ghost" type="button" data-action="study-restart">' + icon('undo', 16) + ' 再来一轮</button>' +
            '<a class="btn btn-ghost" href="study.html">' + icon('flag', 16) + ' 换个模式</a>' +
            '<a class="btn btn-ghost" href="index.html">' + icon('home', 16) + ' 返回工作台</a>' +
            '<a class="btn btn-ghost" href="stats.html">' + icon('stats', 16) + ' 查看统计</a>' +
          '</div>' +
        '</div>' +
      '</section>' +
      '<section class="card"><div class="card-head"><h2>逐题结果</h2><span class="count-badge">' + sm.total + '</span></div>' +
        (sm.total === 0 ? '<div class="empty-inline">还没有评分任何卡片。</div>' : '<ol class="result-list">' + rows + '</ol>') +
      '</section>' +
      '</div>';
  }

  // 小结页「再来一轮（含 Enter 快捷键）」统一走这里：有队列就重开，没有就回到设置页并说明原因
  function restartFromSummary() {
    // 小结页不是忙碌态：先合并学习期间另一标签页写入的卡片 / 删除，再按最新库组队列
    Store.syncBeforeWrite();
    // 加强练习（无调度重练）的「再来一轮」应重练同一批卡片：不能切回普通调度后提示“还有学习卡片没到时间”卡在小结页
    if (st.noSchedule && st.mode !== 'cram' && st.mode !== 'random') {
      var extraIds = (st.queue || []).filter(function (id) {
        var c = Store.getCard(id);
        return !!c && c.suspended !== 1;
      });
      if (extraIds.length > 0) { startSession(extraIds, true); return; }
      C.toast('当前没有可重练的卡片', 'err');
      st.phase = 'setup';
      root.FApp.rerender(true);
      return;
    }
    st.noSchedule = false;
    var q2 = buildQueueFor(st);
    if (q2.length === 0) {
      var pend2 = Store.learningPending ? Store.learningPending(st.deckId, st.tag) : { count: 0, nextDueTs: 0 };
      if (pend2.count > 0) {
        // 还有学习中的卡片没到时间：留在小结页，只提示大约多久后再来，避免把刚看完的小结清掉
        var waitMin = Math.max(1, Math.ceil((pend2.nextDueTs - Date.now()) / 60000));
        C.toast('还有 ' + pend2.count + ' 张学习/重学中的卡片没到时间，约 ' + waitMin + ' 分钟后再来', 'err');
        return;
      }
      C.toast('当前条件下没有可学的卡片', 'err');
      st.phase = 'setup';
      root.FApp.rerender(true);
      return;
    }
    startSession(q2, false);
  }

  root.FApp.registerPage('study', {
    title: '开始学习',
    pickDeck: function () { return st.deckId > 0 ? st.deckId : 0; },
    // 正在做题时不允许别的标签页的存储同步打断（否则队列/撤销栈会被重绘冲掉）
    isBusy: function () { return !!(st && st.phase === 'running'); },
    init: function (ctx) {
      clearTimer();
      trackedModalOpen = false;
      var mode = ctx.mode && MODES[ctx.mode] ? ctx.mode : 'due';
      // 未在链接里显式指定 min 时，沿用「设置 → 默认限时」；显式 min=0 才表示本次不限时
      var hasMin = ctx.min !== undefined && ctx.min !== null && String(ctx.min) !== '';
      var minVal = hasMin ? parseInt(ctx.min, 10) : NaN;
      var defaultLimit = Math.max(0, parseInt(Store.state.settings.limitMinutes, 10) || 0);
      st = makeState({
        deckId: FUI.validDeckId(ctx.deck),
        mode: mode,
        limit: Math.max(0, parseInt(ctx.limit, 10) || 0),
        order: ctx.order === 'created' || ctx.order === 'random' ? ctx.order : '',
        tag: ctx.tag || '',
        timeLimit: (Number.isFinite(minVal) && minVal >= 0) ? minVal : defaultLimit
      });
      // 从工作台 / 牌组页的「开始今日学习 / 开始学习」点进来（?start=1）时直接开考，不再让人多点一次「开始学习」；
      // 队列为空时安静地留在设置页，由用户自己换模式，不弹误导性的报错
      if (String(ctx.start) === '1') {
        var q0 = buildQueueFor(st);
        if (q0.length > 0) {
          st.queue = q0.slice();
          st.startTs = Date.now(); st.cardShownAt = Date.now();
          st.accMs = 0; st.runStartTs = st.startTs;
          st.phase = 'running'; st.noSchedule = false;
          st.limitDeadline = st.timeLimit > 0 ? Date.now() + st.timeLimit * 60000 : 0;
          startTimer();
        }
      }
    },
    render: function () {
      Store.refresh();
      if (st.phase !== 'running' && st.deckId > 0 && !Store.getDeck(st.deckId)) st.deckId = 0;
      if (st.phase === 'setup') return renderSetup();
      if (st.phase === 'running') return renderRunning();
      return renderSummary();
    },
    onChange: function (t) {
      var field = t && t.getAttribute ? t.getAttribute('data-study') : null;
      if (!field) return;
      if (field === 'deckId') st.deckId = parseInt(t.value, 10) || 0;
      else if (field === 'limit') st.limit = Math.max(0, parseInt(t.value, 10) || 0);
      else if (field === 'timeLimit') st.timeLimit = Math.max(0, parseInt(t.value, 10) || 0);
      else if (field === 'order') st.order = t.value || '';
      else if (field === 'tag') st.tag = t.value || '';
      else return;
      root.FApp.rerender(true);
    },
    onAction: function (action, el) {
      if (action === 'study-mode') {
        var m = el.getAttribute('data-mode');
        if (m && MODES[m]) { st.mode = m; root.FApp.rerender(true); }
        return true;
      }
      if (action === 'study-start') {
        Store.syncBeforeWrite();
        var q = buildQueueFor(st);
        if (q.length === 0) { C.toast('当前条件下没有可学的卡片', 'err'); return true; }
        st.noSchedule = false;
        startSession(q, false);
        return true;
      }
      if (action === 'study-reveal') {
        if (st.phase === 'running' && !st.revealed) { st.revealed = true; root.FApp.rerender(true); }
        return true;
      }
      if (action === 'study-grade') {
        grade(parseInt(el.getAttribute('data-grade'), 10));
        return true;
      }
      if (action === 'study-undo') { undo(); return true; }
      if (action === 'study-nav') { openNav(); return true; }
      if (action === 'study-trail') { openTrail(); return true; }
      if (action === 'study-exit') { exitStudy(); return true; }
      if (action === 'study-mark') {
        var c = st.phase === 'running' ? Store.getCard(st.queue[st.idx]) : null;
        if (c) {
          var on = Store.toggleMark(c.id);
          if (on === null || on === undefined) {
            // 另一标签页刚删了当前卡片：星标不能写进已删 ID，队列跳到下一张
            C.toast('这张卡片已在其他标签页被删除，已自动跳过', 'err');
            st.queue.splice(st.idx, 1);
            advance();
            root.FApp.rerender(true);
            focusMain();
            return true;
          }
          C.toastSaved(Store.lastPersistOk !== false, on ? '已加星标' : '已取消星标', '星标只保留在当前页面，写入本机存储失败，刷新后会恢复原状态；请先导出备份');
          root.FApp.rerender(true);
          focusMain();
        }
        return true;
      }
      if (action === 'study-redo-wrong') {
        redoWrongFromSummary();
        return true;
      }
      if (action === 'study-restart') {
        restartFromSummary();
        return true;
      }
      return false;
    },
    onKeydown: function (ev) {
      if (st.phase === 'running') {
        if (ev.key === 'Escape') { exitStudy(); return true; }
        if (ev.key === ' ' || ev.key === 'Spacebar' || ev.code === 'Space') {
          if (!st.revealed) { st.revealed = true; root.FApp.rerender(true); }
          return true;
        }
        if (ev.key === '1' || ev.key === '2' || ev.key === '3' || ev.key === '4') {
          if (st.revealed) grade(parseInt(ev.key, 10) - 1);
          return true;
        }
        if (ev.key === 'z' || ev.key === 'Z') { undo(); return true; }
        return false;
      }
      if (st.phase === 'summary' && (ev.key === 'z' || ev.key === 'Z') && st.undoStack.length > 0) {
        undo();
        return true;
      }
      if (st.phase === 'summary' && ev.key === 'Enter') {
        if (st.summary && st.summary.wrongIds.length > 0) {
          redoWrongFromSummary();
        } else {
          restartFromSummary();
        }
        return true;
      }
      return false;
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);