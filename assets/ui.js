// 星卡片网页版共享组件层：评分 / 状态徽章、牌组与卡片弹窗、卡片详情抽屉
(function (root) {
  'use strict';

  var C = root.FCore, S = root.FScheduler, Store = root.FStore, DB = root.FDB;
  var esc = C.esc, icon = C.icon;

  var GRADE_CLS = ['g-again', 'g-hard', 'g-good', 'g-easy'];
  var GRADE_NAME = ['重来', '困难', '良好', '轻松'];

  function gradePill(g) {
    if (!(g >= 0 && g <= 3)) return '<span class="pill">未评分</span>';
    return '<span class="pill ' + GRADE_CLS[g] + '"><i class="dot"></i>' + GRADE_NAME[g] + '</span>';
  }

  function statePill(vm) {
    var k = typeof vm === 'string' ? vm : vm.stateKey;
    var label = typeof vm === 'string' ? vm : vm.stateLabel;
    return '<span class="pill st-' + esc(k) + '">' + esc(label) + '</span>';
  }

  function tagChips(tags) {
    var parts = String(tags || '').split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '';
    return parts.map(function (t) { return '<span class="chip">#' + esc(t) + '</span>'; }).join('');
  }

  // 牌组下拉选项
  function deckOptions(selectedId, opts) {
    opts = opts || {};
    var rows = Store.deckRows();
    var html = '';
    if (opts.all) html += '<option value="0"' + (selectedId === 0 ? ' selected' : '') + '>' + esc(opts.allLabel || '全部牌组') + '</option>';
    if (opts.none) html += '<option value="-1"' + (selectedId === -1 ? ' selected' : '') + '>' + esc(opts.noneLabel || '无（顶层牌组）') + '</option>';
    rows.forEach(function (r) {
      if (opts.exclude && opts.exclude[r.deck.id]) return;
      var indent = '';
      for (var i = 0; i < r.depth; i++) indent += '\u3000';
      html += '<option value="' + r.deck.id + '"' + (r.deck.id === selectedId ? ' selected' : '') + '>' + indent + esc(r.deck.name) + '</option>';
    });
    return html;
  }

  function excludeTree(deckId) {
    var o = {};
    if (deckId > 0) Store.descendants(deckId).forEach(function (id) { o[id] = true; });
    return o;
  }

  function defaultDeckId() {
    var rows = Store.deckRows();
    return rows.length > 0 ? rows[0].deck.id : (Store.state.decks[0] ? Store.state.decks[0].id : 1);
  }

  // URL 里的牌组 id 若已失效（旧书签 / 牌组被删），回落到全部牌组，避免下拉显示“全部”却筛 0 条
  function validDeckId(raw) {
    var id = parseInt(raw, 10) || 0;
    return id > 0 && Store.getDeck(id) ? id : 0;
  }

  function fval(form, name) {
    var el = form && form.elements ? form.elements[name] : null;
    return el ? String(el.value == null ? '' : el.value) : '';
  }

  // ---------- 牌组弹窗 ----------
  function openDeckDialog(deckId, parentId, onDone) {
    var d = deckId > 0 ? Store.getDeck(deckId) : null;
    var editing = !!d;
    var st = Store.state.settings;
    var data;
    if (editing) {
      data = { name: d.name, parentId: d.parentId, newPerDay: d.newPerDay, revPerDay: d.revPerDay, steps: d.steps.slice(), graduateInterval: d.graduateInterval, easyInterval: d.easyInterval };
    } else {
      data = { name: '', parentId: (parentId !== undefined && parentId !== null) ? parentId : -1, newPerDay: st.defaultNewPerDay, revPerDay: st.defaultRevPerDay, steps: [1, 10], graduateInterval: 1, easyInterval: 4 };
    }
    var exclude = editing ? excludeTree(deckId) : null;
    var html = '<form data-form="deck" novalidate>' +
      '<div class="modal-head"><h2>' + (editing ? '编辑牌组' : '新建牌组') + '</h2><button class="icon-btn" type="button" data-modal-close aria-label="关闭">' + icon('x') + '</button></div>' +
      '<div class="modal-body">' +
        '<input type="hidden" name="id" value="' + (editing ? deckId : 0) + '">' +
        '<div class="field"><label for="dkName">牌组名称</label><input id="dkName" name="name" class="input" maxlength="40" required value="' + esc(data.name) + '" placeholder="例如：SAT 词汇" autocomplete="off"></div>' +
        '<div class="field"><label for="dkParent">父牌组</label><select id="dkParent" name="parentId" class="select">' + deckOptions(data.parentId, { none: true, noneLabel: '无（顶层牌组）', exclude: exclude }) + '</select>' +
          '<p class="hint">子牌组会合并进父牌组的学习队列，父子牌组的每日上限分别生效。</p></div>' +
        '<div class="form-grid">' +
          '<div class="field"><label for="dkNew">每日新卡上限</label><input id="dkNew" name="newPerDay" type="number" min="0" max="9999" class="input" value="' + data.newPerDay + '"></div>' +
          '<div class="field"><label for="dkRev">每日复习上限</label><input id="dkRev" name="revPerDay" type="number" min="0" max="9999" class="input" value="' + data.revPerDay + '"></div>' +
          '<div class="field"><label for="dkSteps">学习步骤（分钟）</label><input id="dkSteps" name="steps" class="input" value="' + esc(data.steps.join(', ')) + '" placeholder="1, 10" autocomplete="off"><span class="hint">逗号分隔，例如 1, 10</span></div>' +
          '<div class="field"><label for="dkGrad">毕业间隔（天）</label><input id="dkGrad" name="graduateInterval" type="number" min="1" max="3648" class="input" value="' + data.graduateInterval + '"><span class="hint">点「良好」毕业后的间隔，最多 3648 天</span></div>' +
          '<div class="field"><label for="dkEasy">轻松间隔（天）</label><input id="dkEasy" name="easyInterval" type="number" min="3" max="3650" class="input" value="' + data.easyInterval + '"><span class="hint">点「轻松」时使用，至少比毕业间隔多 2 天</span></div>' +
        '</div>' +
        '<p class="form-note">' + (editing ? '修改每日上限只影响之后的学习队列，不会改变已有卡片的复习进度。' : '新建后可以在牌组详情页随时修改这些选项。') + '</p>' +
      '</div>' +
      '<div class="modal-foot"><button class="btn btn-ghost" type="button" data-modal-close>取消</button><button class="btn btn-primary" type="submit" data-primary-submit>' + (editing ? '保存修改' : '创建牌组') + '</button></div>' +
      '</form>';
    C.openModal(html);
    dialogCb = { kind: 'deck', editing: editing, deckId: deckId, onDone: onDone };
  }

  function submitDeckForm(form) {
    // 弹窗打开期间另一标签页可能改过数据：先合并最新库，再校验父级 / 重名目标并保存
    Store.syncBeforeWrite();
    var id = C.clampInt(fval(form, 'id'), 0, 1e9, 0);
    var name = fval(form, 'name').trim().slice(0, 40);
    if (!name) { C.toast('请输入牌组名称', 'err'); return; }
    var parentId = C.clampInt(fval(form, 'parentId'), -1, 1e9, -1);
    var formExclude = id > 0 ? excludeTree(id) : null;
    if (parentId > 0 && !Store.getDeck(parentId)) {
      // 弹窗打开期间另一标签页删掉了所选父牌组：不能悄悄改成顶层牌组后还报“已保存”，让用户重选
      var parentSel = form.elements ? form.elements.parentId : null;
      if (parentSel) parentSel.innerHTML = deckOptions(-1, { none: true, noneLabel: '无（顶层牌组）', exclude: formExclude });
      C.toast('所选父牌组已在其他标签页被删除，请重新选择父牌组', 'err');
      return;
    }
    if (id > 0 && parentId > 0 && formExclude[parentId]) {
      C.toast('不能把牌组设为自己的子牌组', 'err');
      return;
    }
    var stepsRaw = fval(form, 'steps').trim();
    var stepParts = stepsRaw.split(/[,，\s]+/).filter(Boolean);
    var stepsValid = stepParts.length > 0 && stepParts.every(function (tok) {
      return /^\d+$/.test(tok) && Number(tok) >= 1 && Number(tok) <= 43200;
    });
    if (!stepsValid) {
      C.toast('学习步骤需填写 1–43200 的整数分钟，用逗号分隔（例如 1, 10）', 'err');
      var stepsEl = form.elements ? form.elements.steps : null;
      if (stepsEl && stepsEl.focus) { try { stepsEl.focus(); } catch (e) {} }
      return;
    }
    // 编辑牌组时数字框被清空/填成非数字，应保留该牌组已有的值，不能静默退回全局默认值（否则改个名字就把自定义上限和毕业间隔洗掉）
    var existing = id > 0 ? Store.getDeck(id) : null;
    var data = {
      id: id, name: name, parentId: parentId,
      newPerDay: C.clampInt(fval(form, 'newPerDay'), 0, 9999, existing ? existing.newPerDay : 20),
      revPerDay: C.clampInt(fval(form, 'revPerDay'), 0, 9999, existing ? existing.revPerDay : 200),
      steps: DB.parseSteps(stepParts.join(',')),
      graduateInterval: C.clampInt(fval(form, 'graduateInterval'), 1, 3650, existing ? existing.graduateInterval : 1),
      easyInterval: C.clampInt(fval(form, 'easyInterval'), 2, 3650, existing ? existing.easyInterval : 4)
    };
    if (data.graduateInterval > 3648) {
      C.toast('毕业间隔最大可设为 3648 天，以便「轻松间隔」保持在上限 3650 天内（至少多 2 天）', 'err');
      var gradEl = form.elements ? form.elements.graduateInterval : null;
      if (gradEl && gradEl.focus) { try { gradEl.focus(); } catch (e) {} }
      return;
    }
    if (data.easyInterval < data.graduateInterval + 2) {
      C.toast('轻松间隔至少要比毕业间隔多 2 天（毕业 ' + data.graduateInterval + ' 天，至少 ' + (data.graduateInterval + 2) + ' 天）', 'err');
      var easyEl = form.elements ? form.elements.easyInterval : null;
      if (easyEl && easyEl.focus) { try { easyEl.focus(); } catch (e) {} }
      return;
    }
    var savedId = Store.saveDeck(data);
    var cb = dialogCb;
    if (!savedId) {
      // 编辑的牌组已被其他标签页删除：saveDeck 不会落库，不能接着弹“已保存牌组”
      C.closeModal();
      C.toast('保存失败：这个牌组已在其他标签页被删除', 'err');
      if (cb && cb.onDone) cb.onDone(null);
      return;
    }
    var saved = Store.lastPersistOk !== false;
    C.closeModal();
    if (saved) C.toast(id > 0 ? '已保存牌组：' + name : '已创建牌组：' + name, 'ok');
    else C.toast('牌组已保存到当前页面，但写入本机存储失败，刷新后会丢失；请先导出备份', 'err');
    if (cb && cb.onDone) cb.onDone(Store.getDeck(savedId) || null);
  }

  // ---------- 新建 / 编辑卡片弹窗 ----------
  var noteAddCount = 0;

  function openNoteDialog(noteId, deckId, onDone) {
    var n = noteId > 0 ? Store.getNote(noteId) : null;
    var editing = !!n;
    noteAddCount = 0;
    var card = editing ? Store.getCardByNote(noteId) : null;
    // 编辑时优先用调用方传来的当前卡片所属牌组：多卡笔记从第二张卡片的抽屉打开编辑时，
    // 不能总显示 getCardByNote 取到的第一张卡片的牌组，否则保存后会把整条笔记移错牌组。
    var dId = editing
      ? ((deckId > 0 && Store.getDeck(deckId)) ? deckId : ((card && Store.getDeck(card.deckId)) ? card.deckId : n.deckId))
      : ((deckId > 0 && Store.getDeck(deckId)) ? deckId : defaultDeckId());
    var html = '<form data-form="note" novalidate>' +
      '<div class="modal-head"><h2>' + (editing ? '编辑卡片' : '新建卡片') + '</h2><button class="icon-btn" type="button" data-modal-close aria-label="关闭">' + icon('x') + '</button></div>' +
      '<div class="modal-body">' +
        '<input type="hidden" name="noteId" value="' + (editing ? noteId : 0) + '">' +
        '<div class="field"><label for="ntDeck">牌组</label><select id="ntDeck" name="deckId" class="select">' + deckOptions(dId) + '</select></div>' +
        '<div class="field"><label for="ntFront">正面 <small>问题 / 单词 / 提示</small></label><textarea id="ntFront" name="front" class="textarea" rows="3" required data-autofocus placeholder="例如：abandon">' + esc(n ? n.front : '') + '</textarea></div>' +
        '<div class="field"><label for="ntBack">背面 <small>答案 / 释义 / 说明，可换行</small></label><textarea id="ntBack" name="back" class="textarea" rows="4" placeholder="例如：v. 放弃；抛弃">' + esc(n ? n.back : '') + '</textarea></div>' +
        '<div class="field"><label for="ntTags">标签 <small>空格或逗号分隔，用于筛选</small></label><input id="ntTags" name="tags" class="input" value="' + esc(n ? n.tags : '') + '" placeholder="例如：单词 核心" autocomplete="off"></div>' +
        '<p class="form-note" id="noteAddNote">' + (editing ? '保存后会同步更新这张卡片的正面、背面与所属牌组。' : '每张笔记会生成一张新卡，首次学习时进入「新卡」队列。') + '</p>' +
      '</div>' +
      '<div class="modal-foot">' +
        '<button class="btn btn-ghost" type="button" data-modal-close>取消</button>' +
        (editing ? '' : '<button class="btn btn-ghost" type="submit" name="after" value="again">保存并再添一张</button>') +
        '<button class="btn btn-primary" type="submit" name="after" value="save" data-primary-submit>' + (editing ? '保存修改' : '保存卡片') + '</button>' +
      '</div>' +
      '</form>';
    C.openModal(html);
    dialogCb = { kind: 'note', editing: editing, noteId: noteId, onDone: onDone };
  }

  function submitNoteForm(form, ev) {
    // 先合并其他标签页刚写入的数据，避免用本页旧 state 保存时覆盖掉另一页刚新增 / 修改的卡片
    Store.syncBeforeWrite();
    var noteId = C.clampInt(fval(form, 'noteId'), 0, 1e9, 0);
    var rawDeckId = parseInt(fval(form, 'deckId'), 10);
    var deckId = (rawDeckId > 0 && Store.getDeck(rawDeckId)) ? rawDeckId : 0;
    if (!deckId) {
      if (rawDeckId > 0) {
        // 所选牌组在弹窗打开期间被另一标签页删掉了：刷新下拉让用户重选，不能悄悄把卡片塞进默认牌组
        var deckSel = form.elements ? form.elements.deckId : null;
        if (deckSel) deckSel.innerHTML = deckOptions(defaultDeckId());
        C.toast('所选牌组已在其他标签页被删除，请重新选择牌组', 'err');
        return;
      }
      deckId = defaultDeckId();
    }
    var front = fval(form, 'front').trim();
    var back = fval(form, 'back').replace(/\s+$/, '');
    var tags = fval(form, 'tags');
    if (!front) { C.toast('正面不能为空', 'err'); return; }
    var cb = dialogCb;
    if (noteId > 0) {
      var updated = Store.updateNote(noteId, deckId, front, back, tags);
      if (!updated) {
        // 卡片/笔记已被其他标签页删除：关掉过期弹窗并明确报错，不能误报“已保存修改”
        C.closeModal();
        C.toast('保存失败：这张卡片已在其他标签页被删除', 'err');
        if (cb && cb.onDone) cb.onDone();
        return;
      }
      var savedEdit = Store.lastPersistOk !== false;
      C.closeModal();
      if (savedEdit) C.toast('已保存修改', 'ok');
      else C.toast('修改已保留在当前页面，但写入本机存储失败，刷新后会丢失；请先导出备份', 'err');
      if (cb && cb.onDone) cb.onDone();
      return;
    }
    var newNid = Store.addNote(deckId, front, back, tags);
    if (!newNid) {
      // 校验之后牌组恰好被另一标签页删除：保留草稿，刷新下拉让用户重选
      var deckSel2 = form.elements ? form.elements.deckId : null;
      if (deckSel2) deckSel2.innerHTML = deckOptions(defaultDeckId());
      C.toast('所选牌组已在其他标签页被删除，请重新选择牌组', 'err');
      return;
    }
    var savedAdd = Store.lastPersistOk !== false;
    if (!savedAdd) {
      C.closeModal();
      C.toast('卡片已添加到当前页面，但写入本机存储失败，刷新后会丢失；请先导出备份', 'err');
      if (cb && cb.onDone) cb.onDone();
      return;
    }
    noteAddCount++;
    var after = (ev && ev.submitter && ev.submitter.value) ? ev.submitter.value : 'save';
    if (after === 'again') {
      // 连续录入：清空输入框，保留牌组
      if (form.elements) {
        if (form.elements.front) form.elements.front.value = '';
        if (form.elements.back) form.elements.back.value = '';
        if (form.elements.tags) form.elements.tags.value = '';
      }
      var noteEl = root.document.getElementById('noteAddNote');
      if (noteEl) noteEl.textContent = '本次已连续添加 ' + noteAddCount + ' 张卡片，继续输入下一张。';
      C.toast('已添加第 ' + noteAddCount + ' 张', 'ok');
      var mr = root.document.getElementById('modalRoot');
      var f = mr && mr.querySelector ? mr.querySelector('#ntFront') : null;
      if (f && f.focus) { try { f.focus(); } catch (e) {} }
      if (cb && cb.onDone) cb.onDone();
      return;
    }
    C.closeModal();
    C.toast('已添加卡片', 'ok');
    if (cb && cb.onDone) cb.onDone();
  }

  // ---------- 卡片详情抽屉 ----------
  var drawerState = null;

  // 评分后的间隔：学习步骤/重学中的 0 天间隔不能只显示成“—”，否则和旧记录/无记录混淆
  function intervalAfterText(r) {
    if (!r) return '—';
    if (r.intervalAfter > 0) return S.fmtInterval(r.intervalAfter);
    if (r.phase === 0) return '步骤中';
    if (r.phase === 1) return '重学中';
    return '—';
  }

  function trailHtml(cardId) {
    var rows = Store.revlogOfCard(cardId, 12);
    if (rows.length === 0) return '<div class="empty-inline">还没有复习记录，开始学习后这里会出现做题轨迹。</div>';
    return '<ol class="trail-list">' + rows.map(function (r) {
      var intervalText = intervalAfterText(r);
      return '<li>' + gradePill(r.grade) +
        '<span class="trail-when">' + esc(C.fmtDateTime(r.ts)) + '</span>' +
        '<span class="trail-meta">间隔 ' + esc(intervalText) + ' · 用时 ' + esc(C.fmtDuration(r.elapsed)) + '</span>' +
        '</li>';
    }).join('') + '</ol>';
  }

  function cardDrawerHtml(cardId) {
    var c = Store.getCard(cardId);
    if (!c) return '<div class="drawer-head"><h2>卡片不存在</h2><button class="icon-btn" type="button" data-drawer-close aria-label="关闭">' + icon('x') + '</button></div>';
    var vm = Store.cardVM(c);
    var deck = vm.deck;
    var stepText = c.state === S.STATE_NEW ? '未开始'
      : ((c.state === S.STATE_LEARN || c.state === S.STATE_RELEARN) ? ('第 ' + (c.step + 1) + ' 步') : '已完成');
    var trailCount = Math.min(12, Store.revlogOfCard(cardId, 12).length);
    var trailHead = trailCount > 0 ? '最近 ' + trailCount + ' 次' : '暂无记录';
    return '<div class="drawer-head"><div><span class="eyebrow">卡片 #' + c.id + '</span><h2 class="drawer-title">' + esc(vm.front || '（空白正面）') + '</h2></div>' +
        '<button class="icon-btn" type="button" data-drawer-close aria-label="关闭">' + icon('x') + '</button></div>' +
      '<div class="drawer-body">' +
        '<div class="drawer-pills">' + statePill(vm) + (vm.marked ? '<span class="pill star-pill">' + icon('star', 12) + ' 已星标</span>' : '') +
          (vm.tags ? '<span class="tag-row">' + tagChips(vm.tags) + '</span>' : '') + '</div>' +
        '<div class="face-block"><span class="face-tag">正面</span><div class="face-text">' + C.nl2br(vm.front) + '</div></div>' +
        '<div class="face-block back"><span class="face-tag">背面</span><div class="face-text">' + C.nl2br(vm.back || '（空白背面）') + '</div></div>' +
        '<div class="meta-grid">' +
          '<div><span>状态</span><b>' + esc(vm.stateLabel) + '</b></div>' +
          '<div><span>到期</span><b>' + esc(vm.dueLabel) + '</b></div>' +
          '<div><span>牌组</span><b>' + (deck ? '<a href="deck.html?id=' + deck.id + '">' + esc(deck.name) + '</a>' : '—') + '</b></div>' +
          '<div><span>难度系数</span><b>' + c.ease.toFixed(2) + '</b></div>' +
          '<div><span>当前间隔</span><b>' + (c.state === S.STATE_RELEARN && c.interval > 0 ? '重学中（原 ' + esc(S.fmtInterval(c.interval)) + '）' : (c.interval > 0 ? esc(S.fmtInterval(c.interval)) : '—')) + '</b></div>' +
          '<div><span>学习步骤</span><b>' + stepText + '</b></div>' +
          '<div><span>复习遗忘次数</span><b>' + c.lapses + '</b></div>' +
          '<div><span>创建时间</span><b>' + esc(C.fmtDate(c.created)) + '</b></div>' +
          '<div><span>首次学习</span><b>' + (c.firstDay > 0 ? esc(C.fmtMonthDay(c.firstDay)) : '—') + '</b></div>' +
          '<div><span>上次学习</span><b>' + (c.lastDay > 0 ? esc(C.fmtMonthDay(c.lastDay)) : '—') + '</b></div>' +
        '</div>' +
        '<div class="drawer-section"><h3>做题轨迹 <small>' + trailHead + '</small></h3>' + trailHtml(cardId) + '</div>' +
      '</div>' +
      '<div class="drawer-foot">' +
        '<button class="btn btn-ghost btn-sm" type="button" data-drawer-action="edit">' + icon('edit', 15) + ' 编辑</button>' +
        '<button class="btn btn-ghost btn-sm" type="button" data-drawer-action="mark">' + icon(vm.marked ? 'star' : 'starLine', 15) + ' ' + (vm.marked ? '取消星标' : '星标') + '</button>' +
        '<button class="btn btn-ghost btn-sm" type="button" data-drawer-action="suspend">' + icon(c.suspended === 1 ? 'play' : 'pause', 15) + ' ' + (c.suspended === 1 ? '恢复学习' : '暂停') + '</button>' +
        '<button class="btn btn-danger-ghost btn-sm" type="button" data-drawer-action="delete">' + icon('trash', 15) + ' 删除</button>' +
      '</div>';
  }

  function openCardDrawer(cardId, onChanged) {
    drawerState = { cardId: cardId, onChanged: onChanged || null };
    C.openDrawer(cardDrawerHtml(cardId));
  }

  // 其他标签页同步后调用：详情抽屉里的卡片若已被删除，立即收起，避免继续展示一张“幽灵卡片”
  function reconcileAfterSync() {
    if (!drawerState) return '';
    if (Store.getCard(drawerState.cardId)) return '';
    drawerState = null;
    C.closeDrawer();
    return '这张卡片已在其他标签页被删除，已关闭详情';
  }

  function refreshDrawer(action) {
    if (!drawerState) return;
    if (!Store.getCard(drawerState.cardId)) { C.closeDrawer(); drawerState = null; return; }
    var sel = action === 'mark' ? '[data-drawer-action="mark"]'
      : (action === 'suspend' ? '[data-drawer-action="suspend"]'
      : (action === 'edit' ? '[data-drawer-action="edit"]' : '[data-drawer-close]'));
    C.openDrawer(cardDrawerHtml(drawerState.cardId), { focusSelector: sel });
  }

  function onDrawerAction(el) {
    if (!drawerState) return;
    // 抽屉操作前也先合并最新库：避免在同步防抖窗口内用旧 state 写回，把另一页刚删的卡片复活或覆盖新卡片
    Store.syncBeforeWrite();
    var act = el.getAttribute('data-drawer-action');
    var cardId = drawerState.cardId;
    var c = Store.getCard(cardId);
    if (!c) {
      drawerState = null;
      C.closeDrawer();
      C.toast('这张卡片已在其他标签页被删除', 'err');
      return;
    }
    var cb = drawerState.onChanged;
    if (act === 'edit') {
      var noteId = c.noteId;
      openNoteDialog(noteId, c.deckId, function () {
        drawerState = { cardId: cardId, onChanged: cb };
        refreshDrawer('edit');
        if (cb) cb();
      });
    } else if (act === 'mark') {
      var on = Store.toggleMark(cardId);
      if (on === null || on === undefined) {
        drawerState = null;
        C.closeDrawer();
        C.toast('这张卡片已在其他标签页被删除', 'err');
        if (cb) cb();
        return;
      }
      C.toastSaved(Store.lastPersistOk !== false, on ? '已加星标' : '已取消星标', '星标只保留在当前页面，写入本机存储失败，刷新后会恢复原状态；请先导出备份');
      refreshDrawer('mark');
      if (cb) cb();
    } else if (act === 'suspend') {
      var sus = c.suspended === 1 ? 0 : 1;
      Store.setSuspend(cardId, sus === 1);
      C.toastSaved(Store.lastPersistOk !== false, sus === 1 ? '已暂停这张卡片' : '已恢复学习', sus === 1 ? '已暂停这张卡片，但写入本机存储失败，刷新后会恢复学习' : '已恢复这张卡片，但写入本机存储失败，刷新后会回到暂停状态');
      refreshDrawer('suspend');
      if (cb) cb();
    } else if (act === 'delete') {
      C.openConfirm({
        title: '删除卡片',
        message: '将删除这张卡片与它的全部复习记录；如果这条笔记没有其他卡片，笔记也会一并删除，无法恢复。',
        okText: '删除', danger: true,
        onOk: function () {
          if (drawerState) drawerState.onChanged = null;
          // 只删当前这张卡片的记录与星标；共享同一笔记的其他卡片保留下来，最后一张删完才清理笔记
          var delRemoved = Store.deleteCards([cardId]);
          var delSaved = Store.lastPersistOk !== false;
          C.closeDrawer(); drawerState = null;
          if (delRemoved > 0) C.toastSaved(delSaved, '已删除卡片', '已从当前页面删除卡片，但写入本机存储失败，刷新后会恢复；请先导出备份');
          else C.toast('这张卡片已在其他标签页被删除', 'err');
          if (cb) cb();
        }
      });
    }
  }

  // 当前弹窗上下文
  var dialogCb = null;

  function onModalSubmit(form, ev) {
    var kind = form.getAttribute('data-form');
    if (kind === 'deck') submitDeckForm(form);
    else if (kind === 'note') submitNoteForm(form, ev);
    else if (kind === 'action') {
      // 通用弹窗表单（例如卡片浏览的「移动到牌组」）：回车 / 提交主按钮 → 交给页面自己的 action 处理
      var act = form.getAttribute('data-submit-action');
      if (act && root.FApp && root.FApp.dispatchAction) root.FApp.dispatchAction(act, form, ev);
    }
  }

  root.FUI = {
    gradePill: gradePill,
    statePill: statePill,
    tagChips: tagChips,
    deckOptions: deckOptions,
    defaultDeckId: defaultDeckId,
    validDeckId: validDeckId,
    excludeTree: excludeTree,
    intervalAfterText: intervalAfterText,
    openDeckDialog: openDeckDialog,
    openNoteDialog: openNoteDialog,
    openCardDrawer: openCardDrawer,
    reconcileAfterSync: reconcileAfterSync,
    refreshDrawer: refreshDrawer,
    onDrawerAction: onDrawerAction,
    onModalSubmit: onModalSubmit
  };
})(typeof window !== 'undefined' ? window : globalThis);