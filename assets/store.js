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

  var Store = {
    state: null,
    decksVM: [],
    todayDue: 0,
    totalCards: 0,
    retention: 0,
    todayRevDone: 0,
    yesterdayRevDone: 0,
    streak: 0,
    monthRevCounts: [],
    monthCheckDays: 0,

    init: function () {
      this.state = DB.load();
      this.refresh();
    },

    persist: function () {
      DB.save(this.state);
      this.refresh();
    },

    // 重新计算牌组统计与仪表盘数据（与鸿蒙端 Store.refresh 同口径）
    refresh: function () {
      var state = this.state;
      var decks = state.decks;
      var t = S.today();
      var now = Date.now();
      var vmById = {};
      var vms = decks.map(function (d) {
        var vm = { deck: d, due: 0, dueLearn: 0, dueRev: 0, dueNew: 0, total: 0 };
        vmById[d.id] = vm;
        return vm;
      });

      var introducedToday = {};
      state.cards.forEach(function (c) {
        var vm = vmById[c.deckId];
        if (!vm || c.suspended === 1) return;
        if (c.firstDay === t) introducedToday[c.deckId] = (introducedToday[c.deckId] || 0) + 1;
        vm.total += 1;
        if (c.state === S.STATE_NEW) {
          vm.dueNew += 1;
        } else if (c.state === S.STATE_LEARN || c.state === S.STATE_RELEARN) {
          if (c.dueTs <= now) vm.dueLearn += 1;
        } else if (c.state === S.STATE_REVIEW) {
          if (c.dueDay <= t) vm.dueRev += 1;
        }
      });

      vms.forEach(function (vm) {
        var introduced = introducedToday[vm.deck.id] || 0;
        var remain = Math.max(0, vm.deck.newPerDay - introduced);
        vm.dueNew = Math.min(vm.dueNew, remain);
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

      // 近 367 天每日复习数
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

      // 保持率（近 30 天）
      var total30 = 0, good30 = 0;
      state.revlog.forEach(function (r) {
        if (r.day >= t - 30) { total30++; if (r.grade >= 2) good30++; }
      });
      this.retention = total30 > 0 ? good30 / total30 : 0;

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
      var self = this;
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
      this.state.notes = this.state.notes.filter(function (n) { return !idset[n.deckId]; });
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

    // ---------- 学习队列（与鸿蒙端 Store.buildQueue 同口径） ----------
    buildQueue: function (deckId, cram) {
      var state = this.state;
      var t = S.today();
      var now = Date.now();
      var ids = deckId > 0 ? this.descendants(deckId) : state.decks.map(function (d) { return d.id; });
      var idset = {};
      ids.forEach(function (id) { idset[id] = true; });
      var deck = deckId > 0 ? this.getDeck(deckId) : null;
      var cards = state.cards.filter(function (c) { return idset[c.deckId] && c.suspended === 0; });

      if (cram) {
        var pool = cards.filter(function (c) { return c.state === S.STATE_REVIEW; });
        return shuffle(pool).map(function (c) { return c.id; });
      }

      var learn = cards.filter(function (c) {
        return (c.state === S.STATE_LEARN || c.state === S.STATE_RELEARN) && c.dueTs <= now;
      }).sort(function (a, b) { return a.dueTs - b.dueTs; });

      var review = cards.filter(function (c) {
        return c.state === S.STATE_REVIEW && c.dueDay <= t;
      }).sort(function (a, b) { return a.dueDay - b.dueDay; });

      var newCards = cards.filter(function (c) { return c.state === S.STATE_NEW; })
        .sort(function (a, b) { return a.created - b.created; });

      var newLimit = deck ? deck.newPerDay : 20;
      var revLimit = deck ? deck.revPerDay : 200;
      if (!deck) {
        // 全部牌组：各牌组每日上限之和
        var allNew = 0, allRev = 0;
        for (var a = 0; a < state.decks.length; a++) {
          allNew += state.decks[a].newPerDay;
          allRev += state.decks[a].revPerDay;
        }
        newLimit = allNew; revLimit = allRev;
      } else if (deck.parentId <= 0) {
        var nSum = 0, rSum = 0;
        for (var i = 0; i < ids.length; i++) {
          var sub = this.getDeck(ids[i]);
          if (sub) { nSum += sub.newPerDay; rSum += sub.revPerDay; }
        }
        newLimit = nSum; revLimit = rSum;
      }
      var introduced = 0;
      state.cards.forEach(function (c) {
        if (idset[c.deckId] && c.suspended === 0 && c.firstDay === t) introduced++;
      });
      newLimit = Math.max(0, newLimit - introduced);

      var cardDeck = {};
      state.cards.forEach(function (c) { cardDeck[c.id] = c.deckId; });
      var reviewToday = 0;
      state.revlog.forEach(function (r) {
        if (r.day === t && cardDeck[r.cardId] !== undefined && idset[cardDeck[r.cardId]]) reviewToday++;
      });
      var revQuota = Math.max(0, revLimit - reviewToday);

      var queue = learn.concat(newCards.slice(0, newLimit), review.slice(0, revQuota));
      return queue.map(function (c) { return c.id; });
    },

    // 评分：返回快照与 revlog id 供撤销
    gradeCard: function (card, grade, deck, elapsedSec, cram) {
      var snapshot = JSON.parse(JSON.stringify(card));
      var ts = Date.now();
      S.applyGrade(card, grade, deck, ts);
      var revlogId = -1;
      if (!cram) {
        revlogId = DB.nextId(this.state, 'revlog');
        this.state.revlog.push({
          id: revlogId, cardId: card.id, ts: ts, day: card.lastDay, grade: grade,
          intervalAfter: card.interval, elapsed: Math.max(0, Math.round(elapsedSec))
        });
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
      var from = S.today() - (days || 30);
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