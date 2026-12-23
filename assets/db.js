// 星卡片网页版数据层：localStorage 持久化 + 备份导入导出（与鸿蒙端 BackupData 结构兼容）
(function (root) {
  'use strict';

  var KEY = 'flasher_web_v1';
  var memory = null;

  function now() { return Date.now(); }

  function defaultDeck(id) {
    return {
      id: id,
      name: '默认牌组',
      parentId: -1,
      newPerDay: 20,
      revPerDay: 200,
      steps: [1, 10],
      graduateInterval: 1,
      easyInterval: 4,
      created: now()
    };
  }

  function defaultState() {
    return {
      v: 1,
      decks: [defaultDeck(1)],
      notes: [],
      cards: [],
      revlog: [],
      settings: { colorMode: 'system', themeIndex: 0, customHex: '#F0605F' },
      seq: { deck: 1, note: 0, card: 0, revlog: 0 }
    };
  }

  function parseSteps(s) {
    if (Array.isArray(s)) {
      var out = [];
      for (var i = 0; i < s.length; i++) {
        var v = Number(s[i]);
        if (Number.isFinite(v) && v > 0) out.push(Math.round(v));
      }
      return out.length > 0 ? out : [1];
    }
    if (typeof s === 'string') {
      var arr = [];
      var parts = s.split(',');
      for (var j = 0; j < parts.length; j++) {
        var n = parseInt(parts[j].trim(), 10);
        if (!isNaN(n) && n > 0) arr.push(n);
      }
      return arr.length > 0 ? arr : [1];
    }
    return [1, 10];
  }

  function num(v, fallback) {
    var n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }

  function normalizeDeck(d) {
    var src = d && typeof d === 'object' ? d : {};
    var id = num(src.id, 0);
    return {
      id: id > 0 ? Math.floor(id) : 0,
      name: String(src.name == null ? '未命名牌组' : src.name).slice(0, 60) || '未命名牌组',
      parentId: num(src.parentId !== undefined ? src.parentId : src.parent_id, -1),
      newPerDay: Math.max(0, Math.min(9999, Math.floor(num(src.newPerDay !== undefined ? src.newPerDay : src.new_per_day, 20)))),
      revPerDay: Math.max(0, Math.min(9999, Math.floor(num(src.revPerDay !== undefined ? src.revPerDay : src.rev_per_day, 200)))),
      steps: parseSteps(src.steps !== undefined ? src.steps : '1,10'),
      graduateInterval: Math.max(1, Math.floor(num(src.graduateInterval !== undefined ? src.graduateInterval : src.graduate_interval, 1))),
      easyInterval: Math.max(2, Math.floor(num(src.easyInterval !== undefined ? src.easyInterval : src.easy_interval, 4))),
      created: num(src.created, now())
    };
  }

  function normalizeNote(n) {
    var src = n && typeof n === 'object' ? n : {};
    return {
      id: num(src.id, 0),
      deckId: num(src.deckId !== undefined ? src.deckId : src.deck_id, 1),
      front: String(src.front == null ? '' : src.front),
      back: String(src.back == null ? '' : src.back),
      tags: String(src.tags == null ? '' : src.tags),
      modelId: 1,
      fieldsJson: '',
      importGuid: String(src.importGuid !== undefined ? src.importGuid : (src.import_guid !== undefined ? src.import_guid : '')),
      created: num(src.created, now()),
      modified: num(src.modified, num(src.created, now()))
    };
  }

  function normalizeCard(c) {
    var src = c && typeof c === 'object' ? c : {};
    return {
      id: num(src.id, 0),
      noteId: num(src.noteId !== undefined ? src.noteId : src.note_id, 0),
      deckId: num(src.deckId !== undefined ? src.deckId : src.deck_id, 1),
      state: Math.max(0, Math.min(3, Math.floor(num(src.state, 0)))),
      dueTs: num(src.dueTs !== undefined ? src.dueTs : src.due_ts, 0),
      dueDay: num(src.dueDay !== undefined ? src.dueDay : src.due_day, 0),
      interval: num(src.interval, 0),
      ease: num(src.ease, 2.5),
      step: Math.max(0, Math.floor(num(src.step, 0))),
      lapses: Math.max(0, Math.floor(num(src.lapses, 0))),
      suspended: num(src.suspended, 0) === 1 ? 1 : 0,
      lastDay: num(src.lastDay !== undefined ? src.lastDay : src.last_day, 0),
      firstDay: num(src.firstDay !== undefined ? src.firstDay : src.first_day, 0),
      created: num(src.created, now())
    };
  }

  function normalizeRevlog(r) {
    var src = r && typeof r === 'object' ? r : {};
    return {
      id: num(src.id, 0),
      cardId: num(src.cardId !== undefined ? src.cardId : src.card_id, 0),
      ts: num(src.ts, now()),
      day: num(src.day, 0),
      grade: Math.max(0, Math.min(3, Math.floor(num(src.grade, 0)))),
      intervalAfter: num(src.intervalAfter !== undefined ? src.intervalAfter : src.interval_after, 0),
      elapsed: Math.max(0, Math.floor(num(src.elapsed, 0)))
    };
  }

  function normalizeState(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.decks) || !Array.isArray(raw.notes) ||
        !Array.isArray(raw.cards) || !Array.isArray(raw.revlog)) {
      return defaultState();
    }
    var st = defaultState();
    st.decks = raw.decks.map(normalizeDeck).filter(function (d) { return d.id > 0; });
    if (st.decks.length === 0) st.decks.push(defaultDeck(1));
    var ids = {};
    st.decks.forEach(function (d) { ids[d.id] = true; });
    st.notes = raw.notes.map(normalizeNote).filter(function (n) { return n.id > 0; });
    st.cards = raw.cards.map(normalizeCard).filter(function (c) { return c.id > 0; });
    st.revlog = raw.revlog.map(normalizeRevlog).filter(function (r) { return r.id > 0; });
    var s = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
    st.settings = {
      colorMode: ['system', 'light', 'dark'].indexOf(s.colorMode) >= 0 ? s.colorMode : 'system',
      themeIndex: Number.isInteger(s.themeIndex) ? s.themeIndex : 0,
      customHex: typeof s.customHex === 'string' ? s.customHex : '#F0605F'
    };
    var max = function (arr) { var m = 0; for (var i = 0; i < arr.length; i++) { if (arr[i].id > m) m = arr[i].id; } return m; };
    var q = raw.seq && typeof raw.seq === 'object' ? raw.seq : {};
    st.seq = {
      deck: Math.max(max(st.decks), Math.floor(num(q.deck, 0)), 1),
      note: Math.max(max(st.notes), Math.floor(num(q.note, 0)), 0),
      card: Math.max(max(st.cards), Math.floor(num(q.card, 0)), 0),
      revlog: Math.max(max(st.revlog), Math.floor(num(q.revlog, 0)), 0)
    };
    return st;
  }

  function load() {
    try {
      var raw = null;
      if (typeof localStorage !== 'undefined') raw = localStorage.getItem(KEY);
      if (raw === null) raw = memory;
      if (!raw) return defaultState();
      return normalizeState(JSON.parse(raw));
    } catch (e) {
      return defaultState();
    }
  }

  function save(state) {
    try {
      var text = JSON.stringify(state);
      if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, text);
      else memory = text;
    } catch (e) {
      // 存储不可用（隐私模式/超配额）时仍保持内存状态可用
      try { memory = JSON.stringify(state); } catch (e2) {}
    }
  }

  function nextId(state, kind) {
    state.seq[kind] = (state.seq[kind] || 0) + 1;
    return state.seq[kind];
  }

  // 与鸿蒙端 Db.exportAll 的 BackupData 结构一致，可直接被鸿蒙端「导入备份」读取
  function exportBackup(state) {
    var created = now();
    return {
      decks: state.decks.map(function (d) {
        return {
          id: d.id, name: d.name, parentId: d.parentId, newPerDay: d.newPerDay, revPerDay: d.revPerDay,
          steps: d.steps.slice(), graduateInterval: d.graduateInterval, easyInterval: d.easyInterval, created: d.created
        };
      }),
      noteTypes: [{
        id: 1, name: '基础',
        fields: [{ name: '正面', ord: 0, kind: 0 }, { name: '背面', ord: 1, kind: 0 }],
        frontField: 0, backField: 1, cardCount: 1, created: created
      }],
      notes: state.notes.map(function (n) {
        return {
          id: n.id, deckId: n.deckId, front: n.front, back: n.back, tags: n.tags,
          modelId: 1, fieldsJson: '', importGuid: n.importGuid || '', created: n.created, modified: n.modified
        };
      }),
      cards: state.cards.map(function (c) {
        return {
          id: c.id, noteId: c.noteId, deckId: c.deckId, state: c.state, dueTs: c.dueTs, dueDay: c.dueDay,
          interval: c.interval, ease: c.ease, step: c.step, lapses: c.lapses, suspended: c.suspended,
          lastDay: c.lastDay, firstDay: c.firstDay, created: c.created
        };
      }),
      revlog: state.revlog.map(function (r) {
        return {
          card_id: r.cardId, ts: r.ts, day: r.day, grade: r.grade,
          interval_after: r.intervalAfter, elapsed: r.elapsed
        };
      })
    };
  }

  // 追加导入：校验结构 → 重映射全部 ID → 写入 state（保持导入数据的层级与关联）
  function importBackup(state, data) {
    if (!data || typeof data !== 'object' || !Array.isArray(data.decks) || !Array.isArray(data.notes) ||
        !Array.isArray(data.cards) || !Array.isArray(data.revlog)) {
      throw new Error('备份文件结构无效');
    }
    var oldDecks = data.decks.map(normalizeDeck);
    var oldNotes = data.notes.map(normalizeNote);
    var oldCards = data.cards.map(normalizeCard);
    var oldRev = data.revlog.map(normalizeRevlog);

    var deckById = {};
    oldDecks.forEach(function (d) { if (d.id > 0) deckById[d.id] = d; });
    // 按父级深度升序插入（父牌组先于子牌组），并对旧数据中的环/悬空父级做兜底
    function depthOf(d) {
      var depth = 0, cur = d, guard = 0;
      while (cur && cur.parentId > 0 && deckById[cur.parentId] && guard < 32) {
        var p = deckById[cur.parentId];
        if (p === cur) break;
        depth++; cur = p; guard++;
      }
      return depth;
    }
    oldDecks.sort(function (a, b) { return depthOf(a) - depthOf(b) || a.id - b.id; });

    var deckMap = {};
    oldDecks.forEach(function (d) {
      var nd = normalizeDeck(d);
      nd.id = nextId(state, 'deck');
      nd.created = now();
      var newParent = d.parentId > 0 && deckMap[d.parentId] !== undefined ? deckMap[d.parentId] : -1;
      nd.parentId = newParent;
      if (d.parentId > 0 && deckMap[d.parentId] === undefined) nd.parentId = -1;
      deckMap[d.id] = nd.id;
      state.decks.push(nd);
    });

    var noteMap = {};
    oldNotes.forEach(function (n) {
      var nn = normalizeNote(n);
      nn.id = nextId(state, 'note');
      nn.deckId = deckMap[n.deckId] !== undefined ? deckMap[n.deckId] : state.decks[0].id;
      nn.created = num(n.created, now());
      nn.modified = num(n.modified, nn.created);
      noteMap[n.id] = nn.id;
      state.notes.push(nn);
    });

    var cardMap = {};
    var addedCards = 0;
    oldCards.forEach(function (c) {
      var nc = normalizeCard(c);
      if (noteMap[c.noteId] === undefined) return; // 孤儿卡片跳过
      nc.id = nextId(state, 'card');
      nc.noteId = noteMap[c.noteId];
      nc.deckId = deckMap[c.deckId] !== undefined ? deckMap[c.deckId] : state.decks[0].id;
      nc.created = num(c.created, now());
      cardMap[c.id] = nc.id;
      state.cards.push(nc);
      addedCards++;
    });

    var addedRev = 0;
    oldRev.forEach(function (r) {
      if (cardMap[r.cardId] === undefined) return;
      var nr = normalizeRevlog(r);
      nr.id = nextId(state, 'revlog');
      nr.cardId = cardMap[r.cardId];
      state.revlog.push(nr);
      addedRev++;
    });

    return { decks: oldDecks.length, notes: oldNotes.length, cards: addedCards, revlog: addedRev };
  }

  function csvCell(v) {
    var s = String(v == null ? '' : v);
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function exportNotesCsv(state) {
    var deckName = {};
    state.decks.forEach(function (d) { deckName[d.id] = d.name; });
    var lines = ['牌组,正面,背面,标签,创建时间'];
    state.notes.forEach(function (n) {
      var date = new Date(n.created);
      var ds = date.getFullYear() + '-' + ('0' + (date.getMonth() + 1)).slice(-2) + '-' + ('0' + date.getDate()).slice(-2);
      lines.push([csvCell(deckName[n.deckId] || ''), csvCell(n.front), csvCell(n.back), csvCell(n.tags), ds].join(','));
    });
    return '\uFEFF' + lines.join('\r\n');
  }

  function reset(state) {
    var fresh = defaultState();
    state.decks = fresh.decks;
    state.notes = fresh.notes;
    state.cards = fresh.cards;
    state.revlog = fresh.revlog;
    state.seq = fresh.seq;
    return state;
  }

  root.FDB = {
    KEY: KEY,
    defaultState: defaultState,
    parseSteps: parseSteps,
    normalizeState: normalizeState,
    load: load,
    save: save,
    nextId: nextId,
    exportBackup: exportBackup,
    importBackup: importBackup,
    exportNotesCsv: exportNotesCsv,
    reset: reset
  };
})(typeof window !== 'undefined' ? window : globalThis);