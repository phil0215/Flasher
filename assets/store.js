// 星卡片网页版业务层：牌组统计、队列构建、评分落库、撤销与统计查询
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

  // 一条评分记录是否算“复习”（评分前卡片处于复习阶段）。
  // 新记录用 phase 精确标记；旧备份没有 phase 时按 intervalAfter>0 兜底。
  function isReviewLog(r) {
    if (r.phase === 0) return false;
    if (r.phase === 1) return true;
    return r.intervalAfter > 0;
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
      var err = typeof DB.getSaveError === 'function' ? DB.getSaveError() : '';
      this.storageWarning = ok ? '' : ('本机存储写入失败（' + (err || '浏览器存储不可用') + '）：本次修改只保留在当前页面，关闭页面就会丢失，请立即到「设置」里导出备份。');
      this.refresh();
      return ok;
    },

    // 重新计算牌组统计与仪表盘数据
    refresh: function () {
      var state = this.state;
      var decks = state.decks;
      var t = S.today();
      var now = Date.now();
      var vmById = {};
      var raw = {};
      var vms = decks.map(function (d) {
        var vm = { deck: d, due: 0, dueLearn: 0, dueRev: 0, dueNew: 0, total: 0 };
        vmById[d.id] = vm;
        raw[d.id] = { newCount: 0, learn: 0, rev: 0, total: 0 };
        return vm;
      });

      var cardDeck = {};
      state.cards.forEach(function (c) {
        cardDeck[c.id] = c.deckId;
        if (c.suspended === 1) return;
        var r = raw[c.deckId];
        if (!r) return;
        r.total += 1;
        if (c.state === S.STATE_NEW) {
          r.newCount += 1;
        } else if (c.state === S.STATE_LEARN || c.state === S.STATE_RELEARN) {
          if (c.dueTs <= now) r.learn += 1;
        } else if (c.state === S.STATE_REVIEW) {
          if (c.dueDay <= t) r.rev += 1;
        }
      });

      // 今日已引入的新卡（按卡片所在牌组）与今日已完成的“复习”次数
      var introducedToday = {};
      state.cards.forEach(function (c) {
        if (c.suspended === 1) return;
        if (c.firstDay === t && raw[c.deckId]) {
          introducedToday[c.deckId] = (introducedToday[c.deckId] || 0) + 1;
        }
      });
      var reviewToday = {};
      state.revlog.forEach(function (r) {
        if (r.day !== t || !isReviewLog(r)) return;
        var d = cardDeck[r.cardId];
        if (d !== undefined && raw[d]) reviewToday[d] = (reviewToday[d] || 0) + 1;
      });

      // 每个牌组先按自己的每日上限算“今天还能学多少”，再原样汇总到父牌组。
      // 这样首页显示的待学数 = 点「开始学习」实际进入队列的卡片数。
      vms.forEach(function (vm) {
        var d = vm.deck;
        var r = raw[d.id];
        vm.total = r.total;
        vm.dueLearn = r.learn;
        var revRemain = Math.max(0, d.revPerDay - (reviewToday[d.id] || 0));
        vm.dueRev = Math.min(r.rev, revRemain);
        var newRemain = Math.max(0, d.newPerDay - (introducedToday[d.id] || 0));
        vm.dueNew = Math.min(r.newCount, newRemain);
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
          p.dueNew += vm.dueNew; p.total += vm.total;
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

      // 近 367 天每日学习数
      var fromDay = t - 366;
      var dayCount = {};
      state.revlog.forEach(function (r) {
        if (r.day >= fromDay && r.day <= t) dayCount[r.day] = (dayCount[r.day] || 0) + 1;
      });
      this.todayRevDone = dayCount[t] || 0;
      this.yesterdayRevDone = dayCount[t - 1] || 0;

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

    deckDepth: function (deck) {
      var depth = 0, cur = deck, guard = 0;
      while (cur && cur.parentId > 0 && guard < 32) {
        var p = this.getDeck(cur.parentId);
        if (!p || p.id === cur.id) break;
        depth++; cur = p; guard++;
      }
      return depth;
    },

    // 按「父 → 子」顺序展开牌组列表（用于首页列表渲染）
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
      if (this.state.decks.length === 0) {
        this.state.decks.push(DB.defaultState().decks[0]);
        this.state.seq.deck = Math.max(this.state.seq.deck, 1);
      }
      this.persist();
    },

    // ---------- 笔记 / 卡片操作 ----------
    addNote: function (deckId, front, back, tags) {
      var t = Date.now();
      var nid = DB.nextId(this.state, 'note');
      var cid = DB.nextId(this.state, 'card');
      this.state.notes.push({
        id: nid, deckId: deckId, front: front, back: back, tags: tags || '',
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
      var n = this.getNote(noteId);
      if (!n) return;
      n.deckId = deckId;
      n.front = front;
      n.back = back;
      n.tags = tags || '';
      n.modified = Date.now();
      var c = this.getCardByNote(noteId);
      if (c) c.deckId = deckId;
      this.persist();
    },

    deleteNote: function (noteId) {
      var cardIds = {};
      this.state.cards = this.state.cards.filter(function (c) {
        if (c.noteId === noteId) { cardIds[c.id] = true; return false; }
        return true;
      });
      this.state.notes = this.state.notes.filter(function (n) { return n.id !== noteId; });
      this.state.revlog = this.state.revlog.filter(function (r) { return !cardIds[r.cardId]; });
      this.persist();
    },

    setSuspend: function (cardId, suspended) {
      var c = this.getCard(cardId);
      if (!c) return;
      c.suspended = suspended ? 1 : 0;
      this.persist();
    },

    // ---------- 学习队列 ----------
    // 顺序：到期的学习中卡片 → 新卡（每个牌组各自受每日新卡上限约束）→ 到期复习卡（每个牌组各自受每日复习上限约束）
    buildQueue: function (deckId, cram) {
      var state = this.state;
      var t = S.today();
      var now = Date.now();
      var ids = deckId > 0 ? this.descendants(deckId) : state.decks.map(function (d) { return d.id; });
      var idset = {};
      ids.forEach(function (id) { idset[id] = true; });
      var cards = state.cards.filter(function (c) { return idset[c.deckId] && c.suspended === 0; });

      if (cram) {
        var pool = cards.filter(function (c) { return c.state === S.STATE_REVIEW; });
        return shuffle(pool).map(function (c) { return c.id; });
      }

      var learn = cards.filter(function (c) {
        return (c.state === S.STATE_LEARN || c.state === S.STATE_RELEARN) && c.dueTs <= now;
      }).sort(function (a, b) { return (a.dueTs - b.dueTs) || (a.id - b.id); });

      var newByDeck = {};
      var revByDeck = {};
      cards.forEach(function (c) {
        if (c.state === S.STATE_NEW) {
          (newByDeck[c.deckId] = newByDeck[c.deckId] || []).push(c);
        } else if (c.state === S.STATE_REVIEW && c.dueDay <= t) {
          (revByDeck[c.deckId] = revByDeck[c.deckId] || []).push(c);
        }
      });

      var introduced = {};
      var cardDeck = {};
      state.cards.forEach(function (c) {
        cardDeck[c.id] = c.deckId;
        if (c.suspended === 0 && c.firstDay === t && idset[c.deckId]) {
          introduced[c.deckId] = (introduced[c.deckId] || 0) + 1;
        }
      });
      var reviewToday = {};
      state.revlog.forEach(function (r) {
        if (r.day !== t || !isReviewLog(r)) return;
        var d = cardDeck[r.cardId];
        if (d !== undefined && idset[d]) reviewToday[d] = (reviewToday[d] || 0) + 1;
      });

      var newSel = [];
      var revSel = [];
      ids.forEach(function (id) {
        var d = Store.getDeck(id);
        if (!d) return;
        var np = (newByDeck[id] || []).slice().sort(function (a, b) { return (a.created - b.created) || (a.id - b.id); });
        var nq = Math.max(0, d.newPerDay - (introduced[id] || 0));
        for (var i = 0; i < np.length && i < nq; i++) newSel.push(np[i]);
        var rp = (revByDeck[id] || []).slice().sort(function (a, b) { return (a.dueDay - b.dueDay) || (a.id - b.id); });
        var rq = Math.max(0, d.revPerDay - (reviewToday[id] || 0));
        for (var j = 0; j < rp.length && j < rq; j++) revSel.push(rp[j]);
      });
      newSel.sort(function (a, b) { return (a.created - b.created) || (a.id - b.id); });
      revSel.sort(function (a, b) { return (a.dueDay - b.dueDay) || (a.id - b.id); });

      var queue = learn.concat(newSel, revSel);
      return queue.map(function (c) { return c.id; });
    },

    // 评分：返回快照与 revlog id 供撤销
    gradeCard: function (card, grade, deck, elapsedSec, cram) {
      var wasReview = card.state === S.STATE_REVIEW;
      var snapshot = JSON.parse(JSON.stringify(card));
      var ts = Date.now();
      S.applyGrade(card, grade, deck, ts);
      var revlogId = -1;
      if (!cram) {
        revlogId = DB.nextId(this.state, 'revlog');
        var entry = {
          id: revlogId, cardId: card.id, ts: ts, day: card.lastDay, grade: grade,
          intervalAfter: card.interval, elapsed: Math.max(0, Math.round(elapsedSec)),
          phase: wasReview ? 1 : 0
        };
        this.state.revlog.push(entry);
        this.persist();
      }
      return { snapshot: snapshot, revlogId: revlogId };
    },

    undoGrade: function (snapshot, revlogId) {
      var card = this.getCard(snapshot.id);
      if (card) {
        var keys = ['noteId', 'deckId', 'state', 'dueTs', 'dueDay', 'interval', 'ease', 'step',
          'lapses', 'suspended', 'lastDay', 'firstDay', 'created'];
        for (var i = 0; i < keys.length; i++) card[keys[i]] = snapshot[keys[i]];
      }
      if (revlogId > 0) {
        this.state.revlog = this.state.revlog.filter(function (r) { return r.id !== revlogId; });
      }
      this.persist();
    },

    // ---------- 统计查询 ----------
    heatmap: function (days) {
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

    intervalBuckets: function () {
      var out = [0, 0, 0, 0, 0, 0];
      this.state.revlog.forEach(function (r) {
        var v = r.intervalAfter;
        if (!(v > 0)) return;
        var b;
        if (v < 1) b = 0;
        else if (v < 2) b = 1;
        else if (v < 4) b = 2;
        else if (v < 8) b = 3;
        else if (v < 22) b = 4;
        else b = 5;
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
    }
  };

  root.FStore = Store;
})(typeof window !== 'undefined' ? window : globalThis);