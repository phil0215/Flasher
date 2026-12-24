// 星卡片网页版业务层：牌组统计、队列构建、评分落库、撤销与各类查询
(function (root) {
  'use strict';

  var S = root.FScheduler;
  var DB = root.FDB;

  function shuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  function normalizeTags(tags) {
    var parts = String(tags == null ? '' : tags).split(/[\s,，]+/).filter(Boolean);
    var seen = {}, out = [];
    for (var i = 0; i < parts.length; i++) {
      if (!seen[parts[i]]) { seen[parts[i]] = true; out.push(parts[i]); }
    }
    return out.join(' ');
  }

  // 一条评分记录是否算“复习”（评分前卡片处于复习阶段）。
  // 新记录用 phase 精确标记；旧备份没有 phase 时按 intervalAfter>0 兜底。
  function isReviewLog(r) {
    if (r.phase === 0) return false;
    if (r.phase === 1) return true;
    return r.intervalAfter > 0;
  }

  // 搜索词：空格分词；支持用户直接输入 #标签（标签本身不带 # 存储）
  function searchTokens(q) {
    return String(q || '').trim().toLowerCase().split(/\s+/).filter(Boolean)
      .map(function (t) { return t.replace(/^#+/, ''); }).filter(Boolean);
  }

  var Store = {
    state: null,
    decksVM: [],
    todayDue: 0,
    totalCards: 0,
    retention: -1,
    todayRevDone: 0,
    yesterdayRevDone: 0,
    streak: 0,
    monthRevCounts: [],
    monthCheckDays: 0,
    storageWarning: '',
    lastPersistOk: true,

    init: function () {
      this.state = DB.load();
      this.storageWarning = '';
      var loadErr = typeof DB.getLoadError === 'function' ? DB.getLoadError() : '';
      if (loadErr) {
        this.storageWarning = '读取本机数据失败：' + loadErr + '。当前显示的是空白数据，原始数据已尽量另存；请先在「设置」里导出/检查备份，再继续保存新内容。';
      }
      this.refresh();
    },

    persist: function () {
      var ok = DB.save(this.state);
      this.lastPersistOk = ok;
      var err = typeof DB.getSaveError === 'function' ? DB.getSaveError() : '';
      this.storageWarning = ok ? '' : ('本机存储写入失败（' + (err || '浏览器存储不可用') + '）：本次修改只保留在当前页面，关闭页面就会丢失，请立即到「设置」里导出备份。');
      this.refresh();
      return ok;
    },

    // 写入前先把其他标签页刚写入的数据合并进来：学习进行中或弹窗打开时页面同步会被延后，
    // 若直接 persist，本页的旧 state 会整份覆盖另一标签页刚新增 / 修改的卡片、牌组与复习记录。
    // 本页写入失败（lastPersistOk=false）时保持内存数据，不能被存储里的旧内容冲掉。
    syncBeforeWrite: function () {
      return this.syncFromStorage();
    },

    // 本页内存数据可能落后于本机存储：其他标签页写入（storage 事件）或浏览器后退从 bfcache 恢复（pageshow）。
    // 只有存储里的原始文本确实变了才重新读取并重算，返回 true 让调用方重绘；没变、或本页刚写入失败（改动只在内存里）时返回 false，不打断用户。
    syncFromStorage: function () {
      if (this.lastPersistOk === false) return false;
      var before = typeof DB.getLastText === 'function' ? DB.getLastText() : null;
      var now = before;
      try {
        if (typeof localStorage !== 'undefined') now = localStorage.getItem(DB.KEY);
      } catch (e) {
        return false;
      }
      if (now === before) return false;
      this.state = DB.load();
      this.storageWarning = '';
      var loadErr = typeof DB.getLoadError === 'function' ? DB.getLoadError() : '';
      if (loadErr) {
        this.storageWarning = '读取本机数据失败：' + loadErr + '。当前显示的是空白数据，原始数据已尽量另存；请先在「设置」里导出/检查备份，再继续保存新内容。';
      }
      this.refresh();
      return true;
    },

    // 重新计算牌组统计与仪表盘数据（各牌组先按自己的每日上限算“今天还能学多少”，再汇总给父牌组）
    refresh: function () {
      var state = this.state;
      var decks = state.decks;
      var t = S.today();
      var now = Date.now();
      var vmById = {};
      var raw = {};
      var vms = decks.map(function (d) {
        var vm = { deck: d, due: 0, dueLearn: 0, dueRev: 0, dueNew: 0, total: 0, totalAll: 0 };
        vmById[d.id] = vm;
        raw[d.id] = { newCount: 0, learn: 0, rev: 0, total: 0, totalAll: 0 };
        return vm;
      });

      var cardDeck = {};
      state.cards.forEach(function (c) {
        cardDeck[c.id] = c.deckId;
        var r = raw[c.deckId];
        if (!r) return;
        r.totalAll += 1;
        if (c.suspended === 1) return;
        r.total += 1;
        if (c.state === S.STATE_NEW) {
          r.newCount += 1;
        } else if (c.state === S.STATE_LEARN || c.state === S.STATE_RELEARN) {
          if (c.dueTs <= now) r.learn += 1;
        } else if (c.state === S.STATE_REVIEW) {
          if (c.dueDay <= t) r.rev += 1;
        }
      });

      // 今日已引入的新卡（按卡片所在牌组）与今日已完成的“复习”次数。
      // 今日已学过的新卡即使随后被暂停，也已占用当天的新卡名额，不能把名额退回去再抽一张。
      var introducedToday = {};
      state.cards.forEach(function (c) {
        if (c.firstDay === t && raw[c.deckId]) introducedToday[c.deckId] = (introducedToday[c.deckId] || 0) + 1;
      });
      var reviewToday = {};
      state.revlog.forEach(function (r) {
        if (r.day !== t || !isReviewLog(r)) return;
        var d = cardDeck[r.cardId];
        if (d !== undefined && raw[d]) reviewToday[d] = (reviewToday[d] || 0) + 1;
      });

      vms.forEach(function (vm) {
        var d = vm.deck;
        var r = raw[d.id];
        vm.total = r.total;
        vm.totalAll = r.totalAll;
        vm.dueLearn = r.learn;
        vm.dueRev = Math.min(r.rev, Math.max(0, d.revPerDay - (reviewToday[d.id] || 0)));
        vm.dueNew = Math.min(r.newCount, Math.max(0, d.newPerDay - (introducedToday[d.id] || 0)));
        vm.due = vm.dueLearn + vm.dueRev + vm.dueNew;
      });

      // 子牌组统计并入父牌组（按深度从深到浅，保证多级嵌套逐级汇总）
      var depthOf = function (d) {
        var depth = 0, cur = d, guard = 0;
        while (cur && cur.parentId > 0 && vmById[cur.parentId] && guard < 32) {
          cur = vmById[cur.parentId].deck; depth++; guard++;
        }
        return depth;
      };
      vms.slice().sort(function (a, b) { return depthOf(b.deck) - depthOf(a.deck); }).forEach(function (vm) {
        if (vm.deck.parentId > 0 && vmById[vm.deck.parentId] && vmById[vm.deck.parentId] !== vm) {
          var p = vmById[vm.deck.parentId];
          p.due += vm.due; p.dueLearn += vm.dueLearn; p.dueRev += vm.dueRev;
          p.dueNew += vm.dueNew; p.total += vm.total; p.totalAll += vm.totalAll;
        }
      });

      var todayDue = 0;
      for (var i = 0; i < vms.length; i++) {
        var d = vms[i].deck;
        var parentExists = d.parentId > 0 && vmById[d.parentId];
        if (d.parentId <= 0 || !parentExists) todayDue += vms[i].due;
      }
      this.decksVM = vms;
      this.todayDue = todayDue;
      this.totalCards = state.cards.filter(function (c) { return c.suspended !== 1; }).length;

      // 近 367 天每日评分次数（用于趋势 / 连续打卡），以及今日 / 昨日实际学过的卡片数（去重）
      var fromDay = t - 366;
      var dayCount = {};
      var todaySet = {}, yestSet = {};
      var cardIds = {};
      state.cards.forEach(function (c) { cardIds[c.id] = true; });
      state.revlog.forEach(function (r) {
        if (r.day >= fromDay && r.day <= t) dayCount[r.day] = (dayCount[r.day] || 0) + 1;
        if (r.day === t && cardIds[r.cardId]) todaySet[r.cardId] = true;
        else if (r.day === t - 1 && cardIds[r.cardId]) yestSet[r.cardId] = true;
      });
      this.todayRevDone = Object.keys(todaySet).length;
      this.yesterdayRevDone = Object.keys(yestSet).length;

      var streak = 0;
      var cursor = dayCount[t] ? t : t - 1;
      while (dayCount[cursor]) { streak++; cursor--; }
      this.streak = streak;

      // 保持率（近 30 天，含今天共 30 天；只统计复习阶段的评分）
      var total30 = 0, good30 = 0;
      state.revlog.forEach(function (r) {
        if (r.day >= t - 29 && r.day <= t && isReviewLog(r)) {
          total30++;
          if (r.grade >= 2) good30++;
        }
      });
      this.retention = total30 > 0 ? good30 / total30 : -1;

      // 本月打卡点阵
      var nowDate = new Date();
      var year = nowDate.getFullYear(), month = nowDate.getMonth();
      var daysInMonth = new Date(year, month + 1, 0).getDate();
      var arr = [];
      var checked = 0;
      for (var day = 1; day <= daysInMonth; day++) {
        var dayTs = new Date(year, month, day, 0, 0, 0, 0).getTime();
        var idx = S.dayNum(dayTs);
        var c = dayCount[idx] || 0;
        arr.push(c);
        if (c > 0) checked++;
      }
      this.monthRevCounts = arr;
      this.monthCheckDays = checked;
    },

    getDeck: function (id) {
      for (var i = 0; i < this.state.decks.length; i++) {
        if (this.state.decks[i].id === id) return this.state.decks[i];
      }
      return null;
    },

    getCard: function (id) {
      for (var i = 0; i < this.state.cards.length; i++) {
        if (this.state.cards[i].id === id) return this.state.cards[i];
      }
      return null;
    },

    getNote: function (id) {
      for (var i = 0; i < this.state.notes.length; i++) {
        if (this.state.notes[i].id === id) return this.state.notes[i];
      }
      return null;
    },

    getCardByNote: function (noteId) {
      for (var i = 0; i < this.state.cards.length; i++) {
        if (this.state.cards[i].noteId === noteId) return this.state.cards[i];
      }
      return null;
    },

    getVM: function (deckId) {
      for (var i = 0; i < this.decksVM.length; i++) {
        if (this.decksVM[i].deck.id === deckId) return this.decksVM[i];
      }
      return null;
    },

    // 按「父 → 子」顺序展开牌组列表
    deckRows: function () {
      var decks = this.state.decks;
      var children = {};
      var known = {};
      decks.forEach(function (d) { known[d.id] = true; });
      var roots = [];
      decks.forEach(function (d) {
        if (d.parentId > 0 && known[d.parentId] && d.parentId !== d.id) {
          (children[d.parentId] = children[d.parentId] || []).push(d);
        } else {
          roots.push(d);
        }
      });
      var sortFn = function (a, b) { return (a.created - b.created) || (a.id - b.id); };
      roots.sort(sortFn);
      var rows = [];
      var visited = {};
      function walk(d, depth) {
        if (visited[d.id]) return;
        visited[d.id] = true;
        rows.push({ deck: d, depth: depth });
        var kids = (children[d.id] || []).slice().sort(sortFn);
        for (var i = 0; i < kids.length; i++) walk(kids[i], depth + 1);
      }
      roots.forEach(function (r) { walk(r, 0); });
      // 防御环状父子关系：未走访到的剩余牌组按根展示
      decks.forEach(function (d) { if (!visited[d.id]) walk(d, 0); });
      return rows;
    },

    childrenOf: function (deckId) {
      return this.state.decks.filter(function (d) { return d.parentId === deckId && d.id !== deckId; })
        .sort(function (a, b) { return (a.created - b.created) || (a.id - b.id); });
    },

    descendants: function (rootId) {
      var out = [rootId];
      var changed = true;
      while (changed) {
        changed = false;
        for (var i = 0; i < this.state.decks.length; i++) {
          var d = this.state.decks[i];
          if (d.parentId > 0 && out.indexOf(d.parentId) >= 0 && out.indexOf(d.id) < 0) {
            out.push(d.id);
            changed = true;
          }
        }
      }
      return out;
    },

    // ---------- 牌组操作 ----------
    saveDeck: function (data) {
      this.syncBeforeWrite();
      var d;
      if (data.id > 0) {
        d = this.getDeck(data.id);
        if (!d) return;
        d.name = data.name;
        d.parentId = data.parentId;
        d.newPerDay = data.newPerDay;
        d.revPerDay = data.revPerDay;
        d.steps = data.steps;
        d.graduateInterval = data.graduateInterval;
        d.easyInterval = data.easyInterval;
      } else {
        d = {
          id: DB.nextId(this.state, 'deck'),
          name: data.name,
          parentId: data.parentId,
          newPerDay: data.newPerDay,
          revPerDay: data.revPerDay,
          steps: data.steps,
          graduateInterval: data.graduateInterval,
          easyInterval: data.easyInterval,
          created: Date.now()
        };
        this.state.decks.push(d);
      }
      this.persist();
      return d.id;
    },

    deleteDeck: function (id) {
      this.syncBeforeWrite();
      var ids = this.descendants(id);
      var idset = {};
      ids.forEach(function (x) { idset[x] = true; });
      var removedCards = {};
      this.state.cards = this.state.cards.filter(function (c) {
        if (idset[c.deckId]) { removedCards[c.id] = true; return false; }
        return true;
      });
      // 只保留仍有关联卡片的笔记，顺手清掉历史遗留的孤儿笔记
      var liveNotes = {};
      this.state.cards.forEach(function (c) { liveNotes[c.noteId] = true; });
      this.state.notes = this.state.notes.filter(function (n) { return liveNotes[n.id]; });
      this.state.revlog = this.state.revlog.filter(function (r) { return !removedCards[r.cardId]; });
      this.state.decks = this.state.decks.filter(function (d) { return !idset[d.id]; });
      var known = {};
      this.state.decks.forEach(function (d) { known[d.id] = true; });
      this.state.decks.forEach(function (d) { if (d.parentId > 0 && !known[d.parentId]) d.parentId = -1; });
      this.state.marked = (this.state.marked || []).filter(function (cid) { return !removedCards[cid]; });
      if (this.state.decks.length === 0) {
        this.state.decks.push(DB.defaultState().decks[0]);
        this.state.seq.deck = Math.max(this.state.seq.deck, 1);
      }
      this.persist();
    },

    // ---------- 笔记 / 卡片操作 ----------
    addNote: function (deckId, front, back, tags) {
      this.syncBeforeWrite();
      if (!this.getDeck(deckId)) return 0;
      var t = Date.now();
      var nid = DB.nextId(this.state, 'note');
      var cid = DB.nextId(this.state, 'card');
      this.state.notes.push({
        id: nid, deckId: deckId, front: front, back: back, tags: normalizeTags(tags),
        modelId: 1, fieldsJson: '', importGuid: '', created: t, modified: t
      });
      this.state.cards.push({
        id: cid, noteId: nid, deckId: deckId, state: S.STATE_NEW, dueTs: 0, dueDay: 0,
        interval: 0, ease: 2.5, step: 0, lapses: 0, suspended: 0, lastDay: 0, firstDay: 0, created: t
      });
      this.persist();
      return nid;
    },

    updateNote: function (noteId, deckId, front, back, tags) {
      this.syncBeforeWrite();
      var n = this.getNote(noteId);
      // 返回是否真的改到了笔记：多标签页下另一页可能已删除这条卡片，弹窗不能把“没找到”当成保存成功
      if (!n) return false;
      n.deckId = deckId;
      n.front = front;
      n.back = back;
      n.tags = normalizeTags(tags);
      n.modified = Date.now();
      // 一条笔记可能在鸿蒙端备份里对应多张卡片：编辑笔记所属牌组时，全部关联卡片一起移动，
      // 不能只改 getCardByNote 取到的第一张，否则其余卡片会留在旧牌组、和笔记归属分裂。
      this.state.cards.forEach(function (c) { if (c.noteId === noteId) c.deckId = deckId; });
      this.persist();
      return true;
    },

    deleteNote: function (noteId) {
      this.syncBeforeWrite();
      var cardIds = {};
      this.state.cards = this.state.cards.filter(function (c) {
        if (c.noteId === noteId) { cardIds[c.id] = true; return false; }
        return true;
      });
      this.state.notes = this.state.notes.filter(function (n) { return n.id !== noteId; });
      this.state.revlog = this.state.revlog.filter(function (r) { return !cardIds[r.cardId]; });
      this.state.marked = (this.state.marked || []).filter(function (cid) { return !cardIds[cid]; });
      this.persist();
    },

    // 批量删除卡片（连同没有其他卡片引用的笔记与对应复习记录）
    deleteCards: function (cardIds) {
      this.syncBeforeWrite();
      var idset = {};
      (cardIds || []).forEach(function (id) { idset[id] = true; });
      var removed = 0;
      this.state.cards = this.state.cards.filter(function (c) {
        if (idset[c.id]) { removed++; return false; }
        return true;
      });
      // 同一条笔记可能对应多张卡片：只删其中一张时保留笔记，等最后一张关联卡片删掉后再清理笔记，避免其余卡片变成「笔记已丢失」
      var liveNotes = {};
      this.state.cards.forEach(function (c) { if (c.noteId > 0) liveNotes[c.noteId] = true; });
      this.state.notes = this.state.notes.filter(function (n) { return !!liveNotes[n.id]; });
      this.state.revlog = this.state.revlog.filter(function (r) { return !idset[r.cardId]; });
      this.state.marked = (this.state.marked || []).filter(function (cid) { return !idset[cid]; });
      this.persist();
      return removed;
    },

    // 批量移动卡片到指定牌组
    moveCards: function (cardIds, deckId) {
      this.syncBeforeWrite();
      if (!this.getDeck(deckId)) return 0;
      var idset = {};
      (cardIds || []).forEach(function (id) { idset[id] = true; });
      var moved = 0;
      var noteTouched = {};
      this.state.cards.forEach(function (c) {
        if (idset[c.id] && c.deckId !== deckId) {
          c.deckId = deckId; moved++;
          noteTouched[c.noteId] = true;
        }
      });
      // 多卡笔记被拆到不同牌组时，笔记的归属牌组跟随仍在原牌组的第一张卡片（全部移动时就是目标牌组）
      var firstDeck = {};
      this.state.cards.forEach(function (c) {
        if (firstDeck[c.noteId] === undefined) firstDeck[c.noteId] = c.deckId;
      });
      this.state.notes.forEach(function (n) {
        if (noteTouched[n.id]) {
          if (firstDeck[n.id] !== undefined) n.deckId = firstDeck[n.id];
          n.modified = Date.now();
        }
      });
      if (moved > 0) this.persist();
      return moved;
    },

    setSuspend: function (cardId, suspended) {
      this.syncBeforeWrite();
      var c = this.getCard(cardId);
      if (!c) return;
      c.suspended = suspended ? 1 : 0;
      this.persist();
    },

    suspendCards: function (cardIds, suspended) {
      this.syncBeforeWrite();
      var idset = {};
      (cardIds || []).forEach(function (id) { idset[id] = true; });
      var changed = 0;
      this.state.cards.forEach(function (c) {
        var want = suspended ? 1 : 0;
        if (idset[c.id] && c.suspended !== want) { c.suspended = want; changed++; }
      });
      if (changed > 0) this.persist();
      return changed;
    },

    // ---------- 星标 ----------
    isMarked: function (cardId) {
      return (this.state.marked || []).indexOf(cardId) >= 0;
    },

    toggleMark: function (cardId) {
      this.syncBeforeWrite();
      // 卡片已被其他标签页删除：不能把已删 ID 塞进星标列表
      if (!this.getCard(cardId)) return null;
      if (!this.state.marked) this.state.marked = [];
      var i = this.state.marked.indexOf(cardId);
      var on;
      if (i >= 0) { this.state.marked.splice(i, 1); on = false; }
      else { this.state.marked.push(cardId); on = true; }
      this.persist();
      return on;
    },

    // ---------- 学习队列 ----------
    // buildQueue(deckId, {mode:'due'|'cram'|'wrong'|'new'|'review'|'random', limit, order, tag})
    buildQueue: function (deckId, opts) {
      var state = this.state;
      var t = S.today();
      var now = Date.now();
      var ids = deckId > 0 ? this.descendants(deckId) : state.decks.map(function (d) { return d.id; });
      var idset = {};
      ids.forEach(function (id) { idset[id] = true; });
      var cards = state.cards.filter(function (c) { return idset[c.deckId] && c.suspended === 0; });

      var o = (opts && typeof opts === 'object') ? opts : {};
      var mode = o.mode || 'due';

      // 标签过滤（任意模式）
      if (o.tag) {
        var noteById = {};
        state.notes.forEach(function (n) { noteById[n.id] = n; });
        cards = cards.filter(function (c) {
          var n = noteById[c.noteId];
          return n && (' ' + n.tags + ' ').indexOf(' ' + o.tag + ' ') >= 0;
        });
      }

      if (mode === 'cram') {
        return shuffle(cards.filter(function (c) { return c.state === S.STATE_REVIEW; })).map(function (c) { return c.id; });
      }
      if (mode === 'wrong') {
        var lgMap = this.lastGrades();
        var wrong = cards.filter(function (c) {
          return c.lapses > 0 || (lgMap[c.id] && lgMap[c.id].grade === S.G_AGAIN);
        });
        var wq = shuffle(wrong).map(function (c) { return c.id; });
        return o.limit > 0 ? wq.slice(0, o.limit) : wq;
      }
      if (mode === 'random' || mode === 'all') {
        var all = shuffle(cards.slice()).map(function (c) { return c.id; });
        return o.limit > 0 ? all.slice(0, o.limit) : all;
      }

      var introduced = {};
      var isNew = {};
      var cardDeck = {};
      state.cards.forEach(function (c) {
        cardDeck[c.id] = c.deckId;
        if (c.firstDay === t && idset[c.deckId]) introduced[c.deckId] = (introduced[c.deckId] || 0) + 1;
      });
      var reviewToday = {};
      state.revlog.forEach(function (r) {
        if (r.day !== t || !isReviewLog(r)) return;
        var d = cardDeck[r.cardId];
        if (d !== undefined && idset[d]) reviewToday[d] = (reviewToday[d] || 0) + 1;
      });
      // 学习页显式选了「按创建顺序」时必须覆盖全局「随机」设置，反之才回落到全局默认
      var newOrderRandom = o.order === 'random' ? true : (o.order === 'created' ? false : state.settings.newOrder === 'random');

      if (mode === 'new') {
        var newByDeck = {};
        cards.forEach(function (c) { if (c.state === S.STATE_NEW) (newByDeck[c.deckId] = newByDeck[c.deckId] || []).push(c); });
        var newSel = [];
        ids.forEach(function (id) {
          var d = Store.getDeck(id);
          if (!d) return;
          var np = (newByDeck[id] || []).slice().sort(function (a, b) { return (a.created - b.created) || (a.id - b.id); });
          if (newOrderRandom) shuffle(np);
          var nq = Math.max(0, d.newPerDay - (introduced[id] || 0));
          for (var i = 0; i < np.length && i < nq; i++) newSel.push(np[i]);
        });
        if (newOrderRandom) shuffle(newSel);
        else newSel.sort(function (a, b) { return (a.created - b.created) || (a.id - b.id); });
        var nOut = newSel.map(function (c) { return c.id; });
        if (o.limit > 0) nOut = nOut.slice(0, o.limit);
        return nOut;
      }
      if (mode === 'review') {
        // 只复习到期：仍按各牌组自己的每日复习上限取卡，并扣除今日已完成的复习次数
        var cardDeckR = {};
        state.cards.forEach(function (c) { cardDeckR[c.id] = c.deckId; });
        var reviewTodayR = {};
        state.revlog.forEach(function (r) {
          if (r.day !== t || !isReviewLog(r)) return;
          var rd = cardDeckR[r.cardId];
          if (rd !== undefined && idset[rd]) reviewTodayR[rd] = (reviewTodayR[rd] || 0) + 1;
        });
        var revByDeckR = {};
        cards.forEach(function (c) {
          if (c.state === S.STATE_REVIEW && (o.includeFuture || c.dueDay <= t)) {
            (revByDeckR[c.deckId] = revByDeckR[c.deckId] || []).push(c);
          }
        });
        var revSelR = [];
        ids.forEach(function (id) {
          var d = Store.getDeck(id);
          if (!d) return;
          var rp = (revByDeckR[id] || []).slice().sort(function (a, b) { return (a.dueDay - b.dueDay) || (a.id - b.id); });
          var rq2 = Math.max(0, d.revPerDay - (reviewTodayR[id] || 0));
          for (var j = 0; j < rp.length && j < rq2; j++) revSelR.push(rp[j]);
        });
        var rq = shuffle(revSelR).map(function (c) { return c.id; });
        return o.limit > 0 ? rq.slice(0, o.limit) : rq;
      }

      // mode === 'due'：到期的学习中/重学中卡片 → 各牌组按每日复习上限取到期复习卡 → 各牌组按每日新卡上限取新卡
      var learn = cards.filter(function (c) {
        return (c.state === S.STATE_LEARN || c.state === S.STATE_RELEARN) && c.dueTs <= now;
      }).sort(function (a, b) { return (a.dueTs - b.dueTs) || (a.id - b.id); });

      var newByDeck2 = {};
      var revByDeck = {};
      cards.forEach(function (c) {
        if (c.state === S.STATE_NEW) (newByDeck2[c.deckId] = newByDeck2[c.deckId] || []).push(c);
        else if (c.state === S.STATE_REVIEW && c.dueDay <= t) (revByDeck[c.deckId] = revByDeck[c.deckId] || []).push(c);
      });
      var newSel2 = [];
      var revSel = [];
      ids.forEach(function (id) {
        var d = Store.getDeck(id);
        if (!d) return;
        var np = (newByDeck2[id] || []).slice().sort(function (a, b) { return (a.created - b.created) || (a.id - b.id); });
        if (newOrderRandom) shuffle(np);
        var nq = Math.max(0, d.newPerDay - (introduced[id] || 0));
        for (var i = 0; i < np.length && i < nq; i++) newSel2.push(np[i]);
        var rp = (revByDeck[id] || []).slice().sort(function (a, b) { return (a.dueDay - b.dueDay) || (a.id - b.id); });
        var rq2 = Math.max(0, d.revPerDay - (reviewToday[id] || 0));
        for (var j = 0; j < rp.length && j < rq2; j++) revSel.push(rp[j]);
      });
      if (newOrderRandom) shuffle(newSel2);
      else newSel2.sort(function (a, b) { return (a.created - b.created) || (a.id - b.id); });
      revSel.sort(function (a, b) { return (a.dueDay - b.dueDay) || (a.id - b.id); });

      var queue = learn.concat(revSel, newSel2);
      var out = queue.map(function (c) { return c.id; });
      if (o.limit > 0) out = out.slice(0, o.limit);
      return out;
    },

    // 当前范围内还没到时间的学习中 / 重学中卡片（用于学习小结提醒）
    learningPending: function (deckId, tag) {
      var state = this.state;
      var ids = deckId > 0 ? this.descendants(deckId) : state.decks.map(function (d) { return d.id; });
      var idset = {};
      ids.forEach(function (id) { idset[id] = true; });
      var noteById = {};
      state.notes.forEach(function (n) { noteById[n.id] = n; });
      var now = Date.now();
      var out = [];
      state.cards.forEach(function (c) {
        if (c.suspended === 1 || !idset[c.deckId]) return;
        if (c.state !== S.STATE_LEARN && c.state !== S.STATE_RELEARN) return;
        if (c.dueTs <= now) return;
        if (tag) {
          var n = noteById[c.noteId];
          if (!(n && (' ' + n.tags + ' ').indexOf(' ' + tag + ' ') >= 0)) return;
        }
        out.push(c);
      });
      out.sort(function (a, b) { return (a.dueTs || 0) - (b.dueTs || 0) || a.id - b.id; });
      return { count: out.length, nextDueTs: out.length ? out[0].dueTs : 0 };
    },

    // 评分：返回快照与 revlog id 供撤销；cram=true 时不改调度、不写 revlog（用于专项练习 / 随机抽查）
    gradeCard: function (card, grade, deck, elapsedSec, cram) {
      if (!cram) this.syncBeforeWrite();
      var liveCard = (card && card.id) ? this.getCard(card.id) : null;
      if (liveCard) card = liveCard;
      else if (!cram) return null;
      if (!card) return null;
      var wasReview = card.state === S.STATE_REVIEW;
      var snapshot = JSON.parse(JSON.stringify(card));
      if (cram) return { snapshot: snapshot, revlogId: -1, card: card };
      var ts = Date.now();
      S.applyGrade(card, grade, deck, ts);
      var revlogId = DB.nextId(this.state, 'revlog');
      // 学习 / 重学步骤中还没有天级间隔：intervalAfter 记 0，避免把重学卡保留的旧间隔误记成新间隔
      var inSteps = card.state === S.STATE_LEARN || card.state === S.STATE_RELEARN;
      this.state.revlog.push({
        id: revlogId, cardId: card.id, ts: ts, day: card.lastDay, grade: grade,
        intervalAfter: inSteps ? 0 : card.interval, elapsed: Math.max(0, Math.round(elapsedSec)),
        phase: wasReview ? 1 : 0
      });
      this.persist();
      return { snapshot: snapshot, revlogId: revlogId, card: card };
    },

    undoGrade: function (snapshot, revlogId) {
      this.syncBeforeWrite();
      var card = this.getCard(snapshot.id);
      if (card) {
        var keepSuspended = card.suspended;
        var keys = ['noteId', 'deckId', 'state', 'dueTs', 'dueDay', 'interval', 'ease', 'step',
          'lapses', 'suspended', 'lastDay', 'firstDay', 'created'];
        for (var i = 0; i < keys.length; i++) card[keys[i]] = snapshot[keys[i]];
        // 撤销评分只还原调度字段；评分后另一标签页对这张卡片的暂停操作不能被顺手撤销
        if (snapshot.suspended !== keepSuspended) card.suspended = keepSuspended;
      }
      if (revlogId > 0) {
        this.state.revlog = this.state.revlog.filter(function (r) { return r.id !== revlogId; });
      }
      this.persist();
    },

    // ---------- 查询与筛选（浏览 / 错题 / 弹窗） ----------
    cardVM: function (card) {
      var note = this.getNote(card.noteId);
      var deck = this.getDeck(card.deckId);
      var key = card.suspended === 1 ? 'suspended'
        : card.state === S.STATE_NEW ? 'new'
        : card.state === S.STATE_LEARN ? 'learn'
        : card.state === S.STATE_RELEARN ? 'relearn' : 'review';
      return {
        card: card, note: note, deck: deck, stateKey: key,
        stateLabel: S.stateLabel(card.state, card.suspended),
        dueLabel: S.dueLabel(card),
        front: note ? note.front : '（笔记已丢失）',
        back: note ? note.back : '',
        tags: note ? note.tags : '',
        marked: this.isMarked(card.id)
      };
    },

    // 浏览筛选：q 关键字（空格分词 AND）、deckId（含子牌组）、state、tag、sort、desc
    browse: function (opts) {
      opts = opts || {};
      var state = this.state;
      var deckId = Number(opts.deckId) || 0;
      var ids = deckId > 0 ? this.descendants(deckId) : null;
      var idset = null;
      if (ids) { idset = {}; ids.forEach(function (id) { idset[id] = true; }); }
      var noteById = {};
      state.notes.forEach(function (n) { noteById[n.id] = n; });
      var qTokens = searchTokens(opts.q);
      var lastGrades = null;
      if (opts.needLastGrade) lastGrades = this.lastGrades();
      var list = [];
      var st = opts.state || 'all';
      // 「今日到期」与首页 / 学习页实际进队口径一致：受各牌组每日新卡与复习上限约束，
      // 不能把超出今日配额的新卡、复习卡也列成“今日到期”。
      var dueSet = null;
      if (st === 'due') {
        dueSet = {};
        this.buildQueue(deckId, { mode: 'due', tag: opts.tag }).forEach(function (id) { dueSet[id] = true; });
      }
      for (var i = 0; i < state.cards.length; i++) {
        var c = state.cards[i];
        if (idset && !idset[c.deckId]) continue;
        var n = noteById[c.noteId];
        var stKey = c.suspended === 1 ? 'suspended'
          : c.state === S.STATE_NEW ? 'new'
          : c.state === S.STATE_LEARN ? 'learn'
          : c.state === S.STATE_RELEARN ? 'relearn' : 'review';
        if (st === 'marked') { if (!this.isMarked(c.id)) continue; }
        else if (st === 'due') {
          if (!dueSet[c.id]) continue;
        } else if (st === 'wrong') {
          if (c.suspended === 1) continue;
          var lgRec = lastGrades ? lastGrades[c.id] : null;
          if (!(c.lapses > 0 || (lgRec && lgRec.grade === S.G_AGAIN))) continue;
        } else if (st !== 'all' && stKey !== st) continue;
        if (opts.tag && !(n && (' ' + n.tags + ' ').indexOf(' ' + opts.tag + ' ') >= 0)) continue;
        if (qTokens.length > 0) {
          var hay = ((n ? (n.front + ' ' + n.back + ' ' + n.tags) : '')).toLowerCase();
          var okAll = true;
          for (var k = 0; k < qTokens.length; k++) { if (hay.indexOf(qTokens[k]) < 0) { okAll = false; break; } }
          if (!okAll) continue;
        }
        list.push({
          card: c, note: n, stateKey: stKey,
          lastGrade: (opts.needLastGrade && lastGrades && lastGrades[c.id]) ? lastGrades[c.id].grade : -1
        });
      }
      var sort = opts.sort || 'created';
      var dir = opts.desc ? -1 : 1;
      list.sort(function (a, b) {
        var va, vb;
        if (sort === 'front') { va = a.note ? a.note.front : ''; vb = b.note ? b.note.front : ''; return dir * String(va).localeCompare(String(vb), 'zh'); }
        if (sort === 'due') {
          var dueKey = function (c) {
            if (c.suspended === 1) return 1e15;
            if (c.state === S.STATE_NEW) return 1e14;
            if (c.state === S.STATE_LEARN || c.state === S.STATE_RELEARN) return c.dueTs;
            return c.dueDay * 86400000;
          };
          va = dueKey(a.card); vb = dueKey(b.card);
        } else if (sort === 'ease') { va = a.card.ease; vb = b.card.ease; }
        else if (sort === 'interval') { va = a.card.interval; vb = b.card.interval; }
        else if (sort === 'lapses') { va = a.card.lapses; vb = b.card.lapses; }
        else if (sort === 'state') { va = a.card.state; vb = b.card.state; }
        else { va = a.card.created; vb = b.card.created; }
        if (va === vb) return dir * (a.card.id - b.card.id);
        return va < vb ? -dir : dir;
      });
      return list;
    },

    // 所有标签及数量：按实际卡片计数，与按标签筛选后列表里的卡片数保持一致
    // （多卡笔记的每张卡片都算一张；同一张卡片的重复标签只计一次；没有关联卡片的孤儿笔记不计入）
    tagList: function () {
      var noteById = {};
      this.state.notes.forEach(function (n) { noteById[n.id] = n; });
      var map = {};
      this.state.cards.forEach(function (c) {
        var n = noteById[c.noteId];
        if (!n) return;
        var seen = {};
        String(n.tags || '').split(/[\s,，]+/).filter(Boolean).forEach(function (tg) {
          if (seen[tg]) return;
          seen[tg] = true;
          map[tg] = (map[tg] || 0) + 1;
        });
      });
      return Object.keys(map).map(function (t) { return { tag: t, count: map[t] }; })
        .sort(function (a, b) { return b.count - a.count || a.tag.localeCompare(b.tag, 'zh'); });
    },

    // 最近一次评分的映射：cardId -> { grade, ts, elapsed, lastAgainTs }
    lastGrades: function () {
      var map = {};
      var rev = this.state.revlog.slice().sort(function (a, b) { return a.ts - b.ts || a.id - b.id; });
      rev.forEach(function (r) {
        var row = map[r.cardId] || { grade: r.grade, ts: r.ts, elapsed: r.elapsed, lastAgainTs: 0 };
        row.grade = r.grade; row.ts = r.ts; row.elapsed = r.elapsed;
        if (r.grade === S.G_AGAIN) row.lastAgainTs = r.ts;
        map[r.cardId] = row;
      });
      return map;
    },

    // 薄弱 / 错题卡片：lapses>0 或最近一次评分为「重来」，按遗忘次数、最近评分时间倒序
    // includeSuspended=true 时也返回已暂停卡片，用于错题页区分“没有错题”与“错题都被暂停了”
    weakCards: function (limit, includeSuspended) {
      var lg = this.lastGrades();
      var out = [];
      for (var i = 0; i < this.state.cards.length; i++) {
        var c = this.state.cards[i];
        if (c.suspended === 1 && !includeSuspended) continue;
        var last = lg[c.id];
        if (c.lapses > 0 || (last && last.grade === S.G_AGAIN)) {
          out.push({
            card: c, lapses: c.lapses, lastGrade: last ? last.grade : -1,
            lastTs: last ? last.ts : 0, lastElapsed: last ? last.elapsed : 0,
            lastAgainTs: last ? (last.lastAgainTs || (last.grade === S.G_AGAIN ? last.ts : 0)) : 0
          });
        }
      }
      out.sort(function (a, b) { return (b.lapses - a.lapses) || (b.lastTs - a.lastTs) || (a.card.id - b.card.id); });
      if (limit > 0) out = out.slice(0, limit);
      return out;
    },

    revlogOfCard: function (cardId, limit) {
      var rows = [];
      for (var i = 0; i < this.state.revlog.length; i++) {
        if (this.state.revlog[i].cardId === cardId) rows.push(this.state.revlog[i]);
      }
      rows.sort(function (a, b) { return b.ts - a.ts || b.id - a.id; });
      return limit > 0 ? rows.slice(0, limit) : rows;
    },

    // 复习记录分页查询
    revlogPage: function (opts) {
      opts = opts || {};
      var t = S.today();
      var range = Number(opts.range) || 0; // 0 = 全部
      var fromDay = range > 0 ? t - range + 1 : -Infinity;
      var g = opts.grade;
      var hasGrade = g === 0 || g === 1 || g === 2 || g === 3 || g === '0' || g === '1' || g === '2' || g === '3';
      g = hasGrade ? Number(g) : null;
      var deckId = Number(opts.deckId) || 0;
      var idset = null;
      if (deckId > 0) { idset = {}; this.descendants(deckId).forEach(function (id) { idset[id] = true; }); }
      var qTokens = searchTokens(opts.q);
      var cardById = {}, noteById = {};
      this.state.cards.forEach(function (c) { cardById[c.id] = c; });
      this.state.notes.forEach(function (n) { noteById[n.id] = n; });
      var rows = [];
      for (var i = 0; i < this.state.revlog.length; i++) {
        var r = this.state.revlog[i];
        if (r.day < fromDay || r.day > t) continue;
        if (g !== null && r.grade !== g) continue;
        var c = cardById[r.cardId];
        if (!c) continue;
        if (idset && !idset[c.deckId]) continue;
        var n = noteById[c.noteId];
        if (qTokens.length > 0) {
          var hay = ((n ? (n.front + ' ' + n.back + ' ' + n.tags) : '')).toLowerCase();
          var okAll = true;
          for (var k = 0; k < qTokens.length; k++) { if (hay.indexOf(qTokens[k]) < 0) { okAll = false; break; } }
          if (!okAll) continue;
        }
        rows.push({ r: r, card: c, note: n, deck: this.getDeck(c.deckId) });
      }
      rows.sort(function (a, b) { return b.r.ts - a.r.ts || b.r.id - a.r.id; });
      var total = rows.length;
      var pageSize = Math.max(5, Number(opts.pageSize) || 20);
      var pages = Math.max(1, Math.ceil(total / pageSize));
      var page = Math.max(1, Math.min(pages, Number(opts.page) || 1));
      var start = (page - 1) * pageSize;
      return { total: total, page: page, pages: pages, pageSize: pageSize, rows: rows.slice(start, start + pageSize), all: rows };
    },

    recentRev: function (limit) {
      var cardById = {};
      this.state.cards.forEach(function (c) { cardById[c.id] = c; });
      var rows = [];
      for (var i = 0; i < this.state.revlog.length; i++) {
        var r = this.state.revlog[i];
        var c = cardById[r.cardId];
        if (!c) continue;
        rows.push({ r: r, card: c, note: this.getNote(c.noteId), deck: this.getDeck(c.deckId) });
      }
      rows.sort(function (a, b) { return b.r.ts - a.r.ts || b.r.id - a.r.id; });
      return limit > 0 ? rows.slice(0, limit) : rows;
    },

    // ---------- 统计查询 ----------
    // 热力图数据与柱状图数据是同一口径（近 days 天每天评分次数），只保留一份实现，避免日后两处口径改歪
    heatmap: function (days) {
      return this.dailyCounts(days);
    },

    dailyCounts: function (days) {
      var t = S.today();
      var start = t - days + 1;
      var map = {};
      this.state.revlog.forEach(function (r) {
        if (r.day >= start && r.day <= t) map[r.day] = (map[r.day] || 0) + 1;
      });
      var out = [];
      for (var d = start; d <= t; d++) out.push({ day: d, count: map[d] || 0 });
      return out;
    },

    dailyElapsed: function (days) {
      var t = S.today();
      var start = t - days + 1;
      var map = {};
      this.state.revlog.forEach(function (r) {
        if (r.day >= start && r.day <= t) map[r.day] = (map[r.day] || 0) + (r.elapsed || 0);
      });
      var out = [];
      for (var d = start; d <= t; d++) out.push({ day: d, seconds: map[d] || 0 });
      return out;
    },

    forecast: function (days) {
      var t = S.today();
      var buckets = new Array(days);
      for (var i = 0; i < days; i++) buckets[i] = 0;
      this.state.cards.forEach(function (c) {
        if (c.state !== S.STATE_REVIEW || c.suspended === 1) return;
        var idx = c.dueDay <= t ? 0 : c.dueDay - t;
        if (idx >= 0 && idx < days) buckets[idx]++;
      });
      return buckets;
    },

    gradeCounts: function (days) {
      var n = days || 30;
      var from = S.today() - n + 1;
      var out = [0, 0, 0, 0];
      this.state.revlog.forEach(function (r) {
        if (r.day >= from && r.grade >= 0 && r.grade < 4) out[r.grade]++;
      });
      return out;
    },

    // 与鸿蒙端统计页同口径：5 档（1 天 / 2–3 天 / 4–7 天 / 8–21 天 / ≥22 天）。
    // 学习步骤中的评分 intervalAfter 记为 0 会被跳过；毕业 / 复习评分记录实际天级间隔。
    intervalBuckets: function () {
      var out = [0, 0, 0, 0, 0];
      this.state.revlog.forEach(function (r) {
        var v = r.intervalAfter;
        if (!(v > 0)) return;
        var b;
        if (v < 2) b = 0;
        else if (v < 4) b = 1;
        else if (v < 8) b = 2;
        else if (v < 22) b = 3;
        else b = 4;
        out[b]++;
      });
      return out;
    },

    cardStateCounts: function () {
      var out = { newCount: 0, learnCount: 0, relearnCount: 0, young: 0, mature: 0, suspended: 0 };
      this.state.cards.forEach(function (c) {
        if (c.suspended === 1) { out.suspended++; return; }
        if (c.state === S.STATE_NEW) out.newCount++;
        else if (c.state === S.STATE_LEARN) out.learnCount++;
        else if (c.state === S.STATE_RELEARN) out.relearnCount++;
        else if (c.state === S.STATE_REVIEW) {
          if (c.interval < 21) out.young++; else out.mature++;
        }
      });
      return out;
    },

    // 指定牌组子树内的状态统计
    stateCountsFor: function (deckId) {
      var ids = this.descendants(deckId);
      var idset = {};
      ids.forEach(function (id) { idset[id] = true; });
      var out = { newCount: 0, learnCount: 0, relearnCount: 0, young: 0, mature: 0, suspended: 0, total: 0 };
      this.state.cards.forEach(function (c) {
        if (!idset[c.deckId]) return;
        out.total++;
        if (c.suspended === 1) { out.suspended++; return; }
        if (c.state === S.STATE_NEW) out.newCount++;
        else if (c.state === S.STATE_LEARN) out.learnCount++;
        else if (c.state === S.STATE_RELEARN) out.relearnCount++;
        else if (c.state === S.STATE_REVIEW) {
          if (c.interval < 21) out.young++; else out.mature++;
        }
      });
      return out;
    },

    // 牌组子树内最近复习记录
    deckRecentRev: function (deckId, limit) {
      var ids = {};
      this.descendants(deckId).forEach(function (id) { ids[id] = true; });
      var cardById = {};
      this.state.cards.forEach(function (c) { cardById[c.id] = c; });
      var rows = [];
      for (var i = 0; i < this.state.revlog.length; i++) {
        var r = this.state.revlog[i];
        var c = cardById[r.cardId];
        if (!c || !ids[c.deckId]) continue;
        rows.push({ r: r, card: c, note: this.getNote(c.noteId), deck: this.getDeck(c.deckId) });
      }
      rows.sort(function (a, b) { return b.r.ts - a.r.ts || b.r.id - a.r.id; });
      return limit > 0 ? rows.slice(0, limit) : rows;
    },

    totalRevs: function () { return this.state.revlog.length; },

    totalElapsedSec: function () {
      var s = 0;
      this.state.revlog.forEach(function (r) { s += r.elapsed || 0; });
      return s;
    },

    avgElapsedSec: function () {
      var n = this.state.revlog.length;
      return n > 0 ? this.totalElapsedSec() / n : 0;
    },

    // 各顶层牌组卡片与到期分布，用于统计页
    deckBreakdown: function () {
      var self = this;
      var map = {};
      this.state.decks.forEach(function (d) {
        map[d.id] = { total: 0, due: 0 };
      });
      this.decksVM.forEach(function (vm) {
        if (map[vm.deck.id]) { map[vm.deck.id].total = vm.totalAll; map[vm.deck.id].due = vm.due; }
      });
      var roots = this.state.decks.filter(function (d) { return d.parentId <= 0 || !self.getDeck(d.parentId); });
      return roots.map(function (d) {
        return { deck: d, total: map[d.id].total, due: map[d.id].due, children: self.childrenOf(d.id).length };
      }).sort(function (a, b) { return b.total - a.total || a.deck.id - b.deck.id; });
    },

    // 追加示例数据
    seedDemo: function () {
      this.syncBeforeWrite();
      var res = DB.seedDemo(this.state);
      res.saved = this.persist();
      return res;
    }
  };

  root.FStore = Store;
})(typeof window !== 'undefined' ? window : globalThis);