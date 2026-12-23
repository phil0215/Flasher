// 星卡片网页版数据层：localStorage 持久化 + 备份导入导出（与鸿蒙端 BackupData 结构兼容）
(function (root) {
  'use strict';

  var KEY = 'flasher_web_v1';
  var memory = null;
  // 最近一次从本机存储读到的 / 写入本机存储的原始文本；用于判断别的标签页是否改过存储（见 Store.syncFromStorage）
  var lastText = null;
  var loadError = '';
  var saveError = '';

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

  function defaultSettings() {
    return {
      colorMode: 'system',      // system | light | dark
      themeIndex: 0,            // 0-29 预设，30 自定义
      customHex: '#F0605F',
      dailyGoal: 50,            // 每日复习目标（张）
      defaultNewPerDay: 20,     // 新建牌组默认每日新卡
      defaultRevPerDay: 200,    // 新建牌组默认每日复习
      newOrder: 'created',      // created | random（新卡抽取顺序）
      limitMinutes: 25,         // 限时练习默认时长
      fontScale: 'std'          // std | lg
    };
  }

  function defaultState() {
    return {
      v: 1,
      decks: [defaultDeck(1)],
      notes: [],
      cards: [],
      revlog: [],
      marked: [],               // 星标卡片 id 列表（网页端扩展字段，不参与鸿蒙备份）
      settings: defaultSettings(),
      seq: { deck: 1, note: 0, card: 0, revlog: 0 }
    };
  }

  function parseSteps(s) {
    var MAX_STEP = 43200; // 30 天，防止误输入把卡片推到离谱的时间
    if (Array.isArray(s)) {
      var out = [];
      for (var i = 0; i < s.length; i++) {
        var v = Number(s[i]);
        if (Number.isFinite(v) && v >= 1 && v <= MAX_STEP) out.push(Math.round(v));
      }
      return out.length > 0 ? out : [1];
    }
    if (typeof s === 'string') {
      var arr = [];
      var parts = s.split(/[,，\s]+/);
      for (var j = 0; j < parts.length; j++) {
        var n = parseInt(parts[j].trim(), 10);
        if (!isNaN(n) && n >= 1 && n <= MAX_STEP) arr.push(n);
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
    var parentId = Math.floor(num(src.parentId !== undefined ? src.parentId : src.parent_id, -1));
    return {
      id: id > 0 ? Math.floor(id) : 0,
      name: String(src.name == null ? '未命名牌组' : src.name).slice(0, 60) || '未命名牌组',
      parentId: parentId > 0 ? parentId : -1,
      newPerDay: Math.max(0, Math.min(9999, Math.floor(num(src.newPerDay !== undefined ? src.newPerDay : src.new_per_day, 20)))),
      revPerDay: Math.max(0, Math.min(9999, Math.floor(num(src.revPerDay !== undefined ? src.revPerDay : src.rev_per_day, 200)))),
      steps: parseSteps(src.steps !== undefined ? src.steps : '1,10'),
      graduateInterval: Math.max(1, Math.min(3650, Math.floor(num(src.graduateInterval !== undefined ? src.graduateInterval : src.graduate_interval, 1)))),
      easyInterval: Math.max(2, Math.min(3650, Math.floor(num(src.easyInterval !== undefined ? src.easyInterval : src.easy_interval, 4)))),
      created: num(src.created, now())
    };
  }

  function normalizeTagString(tags) {
    var parts = String(tags == null ? '' : tags).split(/[\s,，]+/).filter(Boolean);
    var seen = {}, out = [];
    for (var i = 0; i < parts.length; i++) {
      if (!seen[parts[i]]) { seen[parts[i]] = true; out.push(parts[i]); }
    }
    return out.join(' ');
  }

  function normalizeNote(n) {
    var src = n && typeof n === 'object' ? n : {};
    return {
      id: num(src.id, 0),
      deckId: num(src.deckId !== undefined ? src.deckId : src.deck_id, 1),
      front: String(src.front == null ? '' : src.front),
      back: String(src.back == null ? '' : src.back),
      tags: normalizeTagString(src.tags),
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
      dueTs: Math.max(0, num(src.dueTs !== undefined ? src.dueTs : src.due_ts, 0)),
      dueDay: Math.floor(num(src.dueDay !== undefined ? src.dueDay : src.due_day, 0)),
      interval: Math.max(0, Math.min(36500, num(src.interval, 0))),
      ease: Math.max(1.3, Math.min(3.5, num(src.ease, 2.5))),
      step: Math.max(0, Math.min(999, Math.floor(num(src.step, 0)))),
      lapses: Math.max(0, Math.min(999999, Math.floor(num(src.lapses, 0)))),
      suspended: num(src.suspended, 0) === 1 ? 1 : 0,
      lastDay: Math.max(0, Math.floor(num(src.lastDay !== undefined ? src.lastDay : src.last_day, 0))),
      firstDay: Math.max(0, Math.floor(num(src.firstDay !== undefined ? src.firstDay : src.first_day, 0))),
      created: num(src.created, now())
    };
  }

  function normalizeRevlog(r) {
    var src = r && typeof r === 'object' ? r : {};
    var ts = num(src.ts, now());
    var day = num(src.day, 0);
    if (!(day > 0) && root.FScheduler && typeof root.FScheduler.dayNum === 'function') {
      day = root.FScheduler.dayNum(ts);
    }
    return {
      id: num(src.id, 0),
      cardId: num(src.cardId !== undefined ? src.cardId : src.card_id, 0),
      ts: ts,
      day: Math.floor(day),
      grade: Math.max(0, Math.min(3, Math.floor(num(src.grade, 0)))),
      intervalAfter: Math.max(0, Math.min(36500, num(src.intervalAfter !== undefined ? src.intervalAfter : src.interval_after, 0))),
      elapsed: Math.max(0, Math.min(86400, Math.floor(num(src.elapsed, 0)))),
      phase: src.phase === 0 || src.phase === 1 ? src.phase : undefined
    };
  }

  function normalizeSettings(s) {
    var src = s && typeof s === 'object' ? s : {};
    var out = defaultSettings();
    out.colorMode = ['system', 'light', 'dark'].indexOf(src.colorMode) >= 0 ? src.colorMode : 'system';
    out.themeIndex = Number.isInteger(src.themeIndex) ? Math.max(0, Math.min(30, src.themeIndex)) : 0;
    out.customHex = (root.FCore && typeof root.FCore.tryNormalizeHex === 'function' && root.FCore.tryNormalizeHex(src.customHex)) || '#F0605F';
    out.dailyGoal = Math.max(1, Math.min(2000, Math.floor(num(src.dailyGoal, 50))));
    out.defaultNewPerDay = Math.max(0, Math.min(9999, Math.floor(num(src.defaultNewPerDay, 20))));
    out.defaultRevPerDay = Math.max(0, Math.min(9999, Math.floor(num(src.defaultRevPerDay, 200))));
    out.newOrder = src.newOrder === 'random' ? 'random' : 'created';
    out.limitMinutes = Math.max(0, Math.min(240, Math.floor(num(src.limitMinutes, 25))));
    out.fontScale = src.fontScale === 'lg' ? 'lg' : 'std';
    return out;
  }

  function normalizeState(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.decks) || !Array.isArray(raw.notes) ||
        !Array.isArray(raw.cards) || !Array.isArray(raw.revlog)) {
      return defaultState();
    }
    var st = defaultState();
    st.decks = raw.decks.map(normalizeDeck).filter(function (d) { return d.id > 0; });
    if (st.decks.length === 0) st.decks.push(defaultDeck(1));
    st.notes = raw.notes.map(normalizeNote).filter(function (n) { return n.id > 0; });
    st.cards = raw.cards.map(normalizeCard).filter(function (c) { return c.id > 0; });
    st.revlog = raw.revlog.map(normalizeRevlog).filter(function (r) { return r.id > 0; });
    st.settings = normalizeSettings(raw.settings);
    var cardIds = {};
    st.cards.forEach(function (c) { cardIds[c.id] = true; });
    var seen = {};
    st.marked = (Array.isArray(raw.marked) ? raw.marked : []).filter(function (id) {
      id = Math.floor(num(id, 0));
      if (!cardIds[id] || seen[id]) return false;
      seen[id] = true;
      return true;
    });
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
    loadError = '';
    try {
      var raw = null;
      if (typeof localStorage !== 'undefined') raw = localStorage.getItem(KEY);
      if (raw === null) raw = memory;
      lastText = raw;
      if (!raw) return defaultState();
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.decks) || !Array.isArray(parsed.notes) ||
          !Array.isArray(parsed.cards) || !Array.isArray(parsed.revlog)) {
        throw new Error('本机数据结构不完整或已损坏');
      }
      return normalizeState(parsed);
    } catch (e) {
      loadError = (e && e.message) ? e.message : '数据解析失败';
      // 原始数据另存一份，避免后续保存把坏数据彻底覆盖
      try {
        if (typeof localStorage !== 'undefined') {
          var bad = localStorage.getItem(KEY);
          if (bad) localStorage.setItem(KEY + '_corrupt_' + now(), bad);
        }
      } catch (e2) {}
      return defaultState();
    }
  }

  function save(state) {
    try {
      var text = JSON.stringify(state);
      if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, text);
      memory = text;
      lastText = text;
      saveError = '';
      return true;
    } catch (e) {
      // 存储不可用（隐私模式/超配额）时仍保持内存状态可用
      saveError = (e && e.name ? e.name + '：' : '') + ((e && e.message) ? e.message : '存储不可用');
      try { memory = JSON.stringify(state); lastText = memory; } catch (e2) {}
      return false;
    }
  }

  function getLoadError() { return loadError; }
  function getSaveError() { return saveError; }
  function getLastText() { return lastText; }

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
        var row = {
          card_id: r.cardId, ts: r.ts, day: r.day, grade: r.grade,
          interval_after: r.intervalAfter, elapsed: r.elapsed
        };
        // 网页版扩展字段：没有 phase 时，复习评「重来」的步骤记录（interval_after=0）会被误当成新卡评分；
        // 仅在新记录带有效 phase 时输出，旧导出/鸿蒙格式保持原样。
        if (r.phase === 0 || r.phase === 1) row.phase = r.phase;
        return row;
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
    var usedNoteIds = {};
    oldCards.forEach(function (c) { if (c.noteId > 0) usedNoteIds[c.noteId] = true; });
    var liveNotes = oldNotes.filter(function (n) { return !!usedNoteIds[n.id]; });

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
    liveNotes.forEach(function (n) {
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

    return { decks: oldDecks.length, notes: liveNotes.length, cards: addedCards, revlog: addedRev };
  }

  function csvCell(v) {
    var s = String(v == null ? '' : v);
    // 防止表格软件把以 = + - @ 开头的内容当成公式执行（CSV 注入）
    if (/^[\t\r\n ]*[=+\-@]/.test(s)) s = "'" + s;
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function exportNotesCsv(state) {
    var deckName = {};
    state.decks.forEach(function (d) { deckName[d.id] = d.name; });
    var lines = ['牌组,正面,背面,标签,创建时间'];
    // 只导出仍有关联卡片的笔记（与标签统计 / 导入清洗口径一致，跳过历史遗留的孤儿笔记）
    var liveNotes = {};
    state.cards.forEach(function (c) { if (c.noteId > 0) liveNotes[c.noteId] = true; });
    state.notes.forEach(function (n) {
      if (!liveNotes[n.id]) return;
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
    state.marked = [];
    state.seq = fresh.seq;
    return state;
  }

  // ---------- 示例数据（本地演示 / 快速体验统计） ----------
  var DEMO_DECKS = [
    { name: 'SAT 高频词', parent: -1, newPerDay: 15, revPerDay: 100 },
    { name: '易混词', parent: 0, newPerDay: 5, revPerDay: 40 },
    { name: '英语语法', parent: -1, newPerDay: 10, revPerDay: 80 },
    { name: '数学公式', parent: -1, newPerDay: 10, revPerDay: 80 }
  ];
  var DEMO_NOTES = [
    [0, 'abandon', 'v. 放弃；抛弃；遗弃', '单词 核心'],
    [0, 'ubiquitous', 'adj. 无处不在的；十分普遍的', '单词 核心'],
    [0, 'pragmatic', 'adj. 务实的；讲求实际的', '单词 核心'],
    [0, 'candid', 'adj. 坦率的；直言不讳的', '单词 核心'],
    [0, 'resilient', 'adj. 有韧性的；能迅速恢复的', '单词 核心'],
    [0, 'ambiguous', 'adj. 模棱两可的；含糊不清的', '单词 核心'],
    [0, 'meticulous', 'adj. 一丝不苟的；极其仔细的', '单词 进阶'],
    [0, 'obsolete', 'adj. 过时的；被淘汰的', '单词 进阶'],
    [0, 'scrutinize', 'v. 仔细检查；详细审查', '单词 进阶'],
    [0, 'alleviate', 'v. 缓解；减轻', '单词 进阶'],
    [1, 'affect / effect', 'affect 是动词「影响」；effect 通常作名词「效果、影响」', '易混'],
    [1, 'adapt / adopt', 'adapt 适应、改编；adopt 采纳、收养', '易混'],
    [1, 'principle / principal', 'principle 原则；principal 校长、主要的', '易混'],
    [1, 'complement / compliment', 'complement 补充、补足；compliment 赞美', '易混'],
    [2, '虚拟语气（与现在事实相反）', 'if + 一般过去时，主句 would / could / should + 动词原形', '从句'],
    [2, 'comma splice 是什么', '两个独立分句只用逗号连接而没有连词，属于连写句错误', '句子结构'],
    [2, 'which 与 that 的用法区别', '限制性定语从句常用 that；非限制性定语从句用逗号隔开且只用 which', '从句'],
    [2, 'each / every 作主语', 'each、every 作主语时谓语动词用单数', '主谓一致'],
    [2, 'although 的用法', 'although / though / even though 引导让步状语从句，不能与 but 连用', '从句'],
    [2, '非谓语动词作状语', '主语是动作发出者用 doing；主语是动作承受者用 done', '非谓语'],
    [2, '从属连词与并列连词', 'because / although 是从属连词；and / but / so 是并列连词', '句子结构'],
    [2, '过去完成时 had done', '表示「过去的过去」：在某个过去时间点之前已经完成的动作', '时态'],
    [3, '一元二次方程求根公式', 'x = (-b ± √(b² − 4ac)) / 2a', '代数'],
    [3, '圆的面积', 'S = πr²', '几何'],
    [3, '三角形面积', 'S = ½ × 底 × 高', '几何'],
    [3, '等差数列通项公式', 'aₙ = a₁ + (n − 1)d', '数列'],
    [3, '球的体积', 'V = 4/3 · πr³', '几何'],
    [3, '正弦定理', 'a / sin A = b / sin B = c / sin C', '三角'],
    [3, '指数增长模型', 'y = a(1 + r)^t（r 为每期增长率）', '函数'],
    [3, '判别式 Δ = b² − 4ac', 'Δ > 0 两不等实根；Δ = 0 两相等实根；Δ < 0 无实根', '代数']
  ];

  // 追加示例数据（4 个牌组、30 张卡片、近 21 天约 90 条复习记录），返回追加条数
  function seedDemo(state) {
    var S = root.FScheduler;
    var t = S.today();
    var nowTs = now();
    var startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    var todayStart = startOfToday.getTime();
    var seed = 20261223;
    function rnd() {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    // 全新空白库（只有一个没动过的空「默认牌组」）点「载入示例数据」时，把这个空壳收走，让示例状态就是干净的 4 个示例牌组；
    // 已有任何卡片 / 笔记 / 历史或改过名的库一律不碰，只在末尾追加
    if (state.decks.length === 1 && state.decks[0].id === 1 && state.decks[0].name === '默认牌组' && state.cards.length === 0 && state.notes.length === 0 && state.revlog.length === 0) {
      state.decks = [];
    }
    var deckIds = [];
    var DAY_MS = 86400000;
    // 示例牌组 23 天前建好、卡片 22 天前加入、历史只落在最近 21 天，避免出现「复习记录早于创建 / 首次学习」的时间穿越
    DEMO_DECKS.forEach(function (dd, i) {
      var d = normalizeDeck({
        name: dd.name, parentId: dd.parent < 0 ? -1 : deckIds[dd.parent],
        newPerDay: dd.newPerDay, revPerDay: dd.revPerDay, steps: [1, 10], graduateInterval: 1, easyInterval: 4,
        created: nowTs - 23 * DAY_MS + i * 60000
      });
      d.id = nextId(state, 'deck');
      state.decks.push(d);
      deckIds.push(d.id);
    });

    var intervals = [1, 2, 3, 4, 6, 8, 12, 18, 25, 40];
    var demoStartDay = t - 20;
    var cardIds = [];
    var demoCards = [];
    DEMO_NOTES.forEach(function (row, i) {
      var nid = nextId(state, 'note');
      var cid = nextId(state, 'card');
      var created = nowTs - 22 * DAY_MS + i * 60000;
      var createdDay = S.dayNum(created);
      var note = normalizeNote({
        id: nid, deckId: deckIds[row[0]], front: row[1], back: row[2], tags: row[3], created: created, modified: created
      });
      note.id = nid;
      state.notes.push(note);
      var card = normalizeCard({ id: cid, noteId: nid, deckId: deckIds[row[0]], created: created });
      card.id = cid;
      var r = rnd();
      if (r < 0.2) {
        // 新卡
        card.state = S.STATE_NEW;
        card.firstDay = 0; card.lastDay = 0; card.dueTs = 0; card.dueDay = 0;
      } else if (r < 0.32) {
        // 学习中：今天首次学习并通过第 1 步，正在等第 2 步（10 分钟）到期
        card.state = S.STATE_LEARN;
        card.step = 1;
        card.firstDay = t;
        card.lastDay = t;
        card.dueTs = 0; // 生成本次学习记录后按「记录时间 + 10 分钟」写入
      } else {
        var iv = intervals[Math.floor(rnd() * intervals.length)];
        card.state = S.STATE_REVIEW;
        card.interval = iv;
        card.ease = Math.round((2.25 + rnd() * 0.45) * 100) / 100;
        card.lapses = rnd() < 0.5 ? Math.floor(rnd() * 3) : 0;
        card.step = 0;
        if (rnd() < 0.55) {
          // 今天或已过期（最近一次复习保留在最近 21 天内）
          card.lastDay = Math.max(demoStartDay, t - iv - Math.floor(rnd() * 4));
        } else {
          // 下次到期在未来
          card.lastDay = t - Math.floor(rnd() * Math.min(Math.max(1, iv - 1), 19));
        }
        card.dueDay = card.lastDay + iv;
        card.firstDay = Math.max(createdDay, demoStartDay, card.lastDay - Math.min(iv, 7));
        card.dueTs = 0;
      }
      state.cards.push(card);
      demoCards.push(card);
      cardIds.push(cid);
    });
    // 星标 3 张
    for (var m = 0; m < 3 && m < cardIds.length; m++) {
      var mid = cardIds[(m * 7) % cardIds.length];
      if (state.marked.indexOf(mid) < 0) state.marked.push(mid);
    }

    // 近 21 天复习历史（逐卡生成，保证每条记录都落在「首次学习 ~ 最近一次学习」之间）
    var noon = new Date();
    noon.setHours(12, 0, 0, 0);
    var noonToday = noon.getTime();
    function demoTs(day) {
      var ts = noonToday + (day - t) * DAY_MS + Math.floor((rnd() * 5 - 2.5) * 3600000);
      // 今天的记录不能落在未来（例如早上 8 点生成示例数据时，中午 12 点还没到）
      if (day >= t) {
        var span = Math.max(0, nowTs - todayStart);
        ts = todayStart + Math.floor(span * (0.25 + 0.73 * rnd()));
      }
      return ts;
    }
    // 只给本次示例卡片生成历史记录，绝不能让示例复习记录污染用户已有卡片（否则错题页与统计会被改写）
    var grades = [0, 0, 1, 1, 2, 2, 2, 2, 2, 3, 3];
    var addedRev = 0;
    // 学习中的示例卡：只有今天通过第 1 步的那一条学习记录（phase=0、步骤间隔=0），
    // 下一次到期严格等于该记录时间 + 第 2 步 10 分钟；不能拿复习阶段的分数冒充。
    demoCards.forEach(function (c) {
      if (c.state !== S.STATE_LEARN) return;
      var ago = Math.min(15 * 60000, Math.max(0, nowTs - todayStart));
      var logTs = nowTs - Math.floor(rnd() * (ago + 1));
      var logRow = normalizeRevlog({
        id: nextId(state, 'revlog'), cardId: c.id, ts: logTs, day: S.dayNum(logTs), grade: S.G_GOOD,
        intervalAfter: 0, elapsed: 5 + Math.floor(rnd() * 22), phase: 0
      });
      state.revlog.push(logRow);
      addedRev++;
      c.dueTs = logTs + 10 * 60000;
    });
    var pool = demoCards.filter(function (c) { return c.state === S.STATE_REVIEW; });
    pool.forEach(function (c) {
      var endDay = c.lastDay;
      var startDay = Math.max(S.dayNum(c.created), demoStartDay, c.firstDay);
      if (startDay > endDay) startDay = endDay;
      var spanDays = endDay - startDay + 1;
      var count = Math.min(spanDays, 4 + Math.floor(rnd() * 7));
      var cardLogs = [];
      for (var j = 0; j < count; j++) {
        var day = j === count - 1 ? endDay : (startDay + Math.floor(rnd() * spanDays));
        var ts = demoTs(day);
        var g = grades[Math.floor(rnd() * grades.length)];
        var baseIv = c.interval > 0 ? c.interval : 2;
        var ia = g === 0 ? 1 : g === 1 ? Math.max(1, Math.round(baseIv * 0.8)) : g === 2 ? Math.max(1, Math.round(baseIv * 1.6)) : Math.max(2, Math.round(baseIv * 2.1));
        var logRow = normalizeRevlog({
          id: nextId(state, 'revlog'), cardId: c.id, ts: ts, day: S.dayNum(ts), grade: g,
          intervalAfter: ia, elapsed: 5 + Math.floor(rnd() * 22), phase: 1
        });
        state.revlog.push(logRow);
        cardLogs.push(logRow);
        addedRev++;
      }
      // 示例数据也要自洽：复习卡最近一次评分不能是「重来」（真实调度里会进入重学中），
      // 且「复习遗忘次数」必须等于历史里评「重来」的次数，不能出现遗忘 0 次却记着重来、或遗忘 2 次却从未重来。
      if (cardLogs.length) {
        var lastRow = cardLogs[0];
        for (var k = 1; k < cardLogs.length; k++) {
          if (cardLogs[k].ts > lastRow.ts || (cardLogs[k].ts === lastRow.ts && cardLogs[k].id > lastRow.id)) lastRow = cardLogs[k];
        }
        if (lastRow.grade === 0) {
          lastRow.grade = 2;
          lastRow.intervalAfter = Math.max(1, Math.round((c.interval > 0 ? c.interval : 2) * 1.6));
        }
        c.lapses = cardLogs.filter(function (r) { return r.grade === 0; }).length;
      }
    });
    return { decks: deckIds.length, notes: DEMO_NOTES.length, cards: cardIds.length, revlog: addedRev };
  }

  root.FDB = {
    KEY: KEY,
    defaultDeck: defaultDeck,
    defaultSettings: defaultSettings,
    defaultState: defaultState,
    parseSteps: parseSteps,
    normalizeState: normalizeState,
    load: load,
    save: save,
    nextId: nextId,
    exportBackup: exportBackup,
    importBackup: importBackup,
    exportNotesCsv: exportNotesCsv,
    reset: reset,
    seedDemo: seedDemo,
    getLoadError: getLoadError,
    getSaveError: getSaveError,
    getLastText: getLastText
  };
})(typeof window !== 'undefined' ? window : globalThis);