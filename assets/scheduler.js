// SM-2 间隔重复调度器（网页版，与鸿蒙端 entry/src/main/ets/scheduler/Scheduler.ets 保持一致）
(function (root) {
  'use strict';

  var STATE_NEW = 0;
  var STATE_LEARN = 1;
  var STATE_REVIEW = 2;
  var STATE_RELEARN = 3;

  var G_AGAIN = 0;
  var G_HARD = 1;
  var G_GOOD = 2;
  var G_EASY = 3;

  var GRADE_NAMES = ['重来', '困难', '良好', '轻松'];

  // 本地时区下的天数序号
  function dayNum(ts) {
    return Math.floor((ts - new Date(ts).getTimezoneOffset() * 60000) / 86400000);
  }

  function today() {
    return dayNum(Date.now());
  }

  function safeSteps(deck) {
    var out = [];
    var src = deck && Array.isArray(deck.steps) ? deck.steps : [];
    for (var i = 0; i < src.length; i++) {
      var s = Number(src[i]);
      if (Number.isFinite(s) && s > 0) out.push(s);
    }
    return out.length > 0 ? out : [1];
  }

  function fuzz(days) {
    if (days <= 2) return days;
    var f = 0.05 * days;
    return days + (Math.random() * 2 * f - f);
  }

  function fmtInterval(days) {
    if (days < 31) {
      return Math.max(1, Math.round(days)) + '天';
    }
    if (days < 365) {
      return Math.max(1, Math.round(days / 30)) + '月';
    }
    return (days / 365).toFixed(1) + '年';
  }

  function fmtMinutes(mins) {
    if (!(mins > 0)) return '不到1分钟';
    if (mins < 1) return '不到1分钟';
    // 先四舍五入再判断档位：59.5~59.99 分钟要进位成「1.0小时」，不能显示「60分钟」
    var rounded = Math.round(mins);
    if (rounded < 60) return rounded + '分钟';
    var h = mins / 60;
    return h.toFixed(h < 10 ? 1 : 0) + '小时';
  }

  // 对一张卡执行评分，返回更新后的卡片（原地修改，不落库）
  function applyGrade(c, grade, deck, now) {
    var t = today();
    var steps = safeSteps(deck);
    c.lastDay = t;
    if (c.state === STATE_NEW && c.firstDay === 0) {
      c.firstDay = t;
    }
    if (c.state === STATE_NEW || c.state === STATE_LEARN || c.state === STATE_RELEARN) {
      var stepIdx = Math.max(0, Math.min(c.step, steps.length - 1));
      if (grade === G_AGAIN) {
        c.state = c.state === STATE_RELEARN ? STATE_RELEARN : STATE_LEARN;
        c.step = 0;
        c.dueTs = now + steps[0] * 60000;
      } else if (grade === G_HARD) {
        c.state = c.state === STATE_RELEARN ? STATE_RELEARN : STATE_LEARN;
        c.step = stepIdx;
        c.dueTs = now + steps[stepIdx] * 60000 * 1.5;
      } else if (grade === G_GOOD) {
        var next = stepIdx + 1;
        if (next >= steps.length) {
          var wasRelearn = c.state === STATE_RELEARN;
          c.state = STATE_REVIEW;
          c.step = 0;
          if (wasRelearn) {
            c.interval = Math.max(1, c.interval * 0.75);
          } else {
            c.interval = deck && Number.isFinite(deck.graduateInterval) ? deck.graduateInterval : 1;
          }
          c.dueTs = 0;
          c.dueDay = t + Math.round(c.interval);
        } else {
          // 未毕业：新卡首次良好 → 进入学习中（否则新卡会永远停在“新卡”并被队列立即重新抽到）
          c.state = c.state === STATE_RELEARN ? STATE_RELEARN : STATE_LEARN;
          c.step = next;
          c.dueTs = now + steps[next] * 60000;
        }
      } else {
        // G_EASY 直接毕业
        var grad = deck && Number.isFinite(deck.graduateInterval) ? deck.graduateInterval : 1;
        var easy = deck && Number.isFinite(deck.easyInterval) ? deck.easyInterval : 4;
        c.state = STATE_REVIEW;
        c.step = 0;
        c.interval = Math.max(easy, grad + 2);
        c.dueTs = 0;
        c.dueDay = t + c.interval;
      }
    } else {
      // 复习阶段 SM-2
      if (grade === G_AGAIN) {
        c.lapses += 1;
        c.ease = Math.max(1.3, c.ease - 0.2);
        c.state = STATE_RELEARN;
        c.step = 0;
        c.dueTs = now + steps[0] * 60000;
      } else if (grade === G_HARD) {
        c.ease = Math.max(1.3, c.ease - 0.15);
        c.interval = Math.min(36500, Math.max(1, c.interval * 1.2));
        c.dueDay = t + Math.round(fuzz(c.interval));
      } else if (grade === G_GOOD) {
        c.interval = Math.min(36500, Math.max(1, c.interval * c.ease));
        c.dueDay = t + Math.round(fuzz(c.interval));
      } else {
        c.ease = Math.min(3.5, c.ease + 0.15);
        c.interval = Math.min(36500, Math.max(1, c.interval * c.ease * 1.3));
        c.dueDay = t + Math.round(fuzz(c.interval));
      }
    }
    return c;
  }

  // 四个评分按钮的间隔预览（顺序与 applyGrade 一致）
  function previews(c, deck) {
    var steps = safeSteps(deck);
    if (c.state === STATE_NEW || c.state === STATE_LEARN || c.state === STATE_RELEARN) {
      var stepIdx = Math.max(0, Math.min(c.step, steps.length - 1));
      var again = steps[0];
      var hard = steps[stepIdx] * 1.5;
      var good;
      if (stepIdx + 1 >= steps.length) {
        good = c.state === STATE_RELEARN
          ? fmtInterval(Math.max(1, c.interval * 0.75))
          : fmtInterval(deck && Number.isFinite(deck.graduateInterval) ? deck.graduateInterval : 1);
      } else {
        good = fmtMinutes(steps[stepIdx + 1]);
      }
      var grad = deck && Number.isFinite(deck.graduateInterval) ? deck.graduateInterval : 1;
      var easy = deck && Number.isFinite(deck.easyInterval) ? deck.easyInterval : 4;
      return [fmtMinutes(again), fmtMinutes(hard), good, fmtInterval(Math.max(easy, grad + 2))];
    }
    var step0 = steps[0];
    var pAgain = fmtMinutes(step0);
    var pHard = fmtInterval(Math.max(1, c.interval * 1.2));
    var pGood = fmtInterval(Math.max(1, c.interval * c.ease));
    var newEase = Math.min(3.5, c.ease + 0.15);
    var pEasy = fmtInterval(Math.max(1, c.interval * newEase * 1.3));
    return [pAgain, pHard, pGood, pEasy];
  }

  function stateLabel(state, suspended) {
    if (suspended === 1) return '已暂停';
    if (state === STATE_NEW) return '新卡';
    if (state === STATE_LEARN) return '学习中';
    if (state === STATE_RELEARN) return '重学中';
    return '复习';
  }

  function dueLabel(c) {
    if (c.suspended === 1) return '—';
    var t = today();
    if (c.state === STATE_NEW) return '未开始';
    if (c.state === STATE_LEARN || c.state === STATE_RELEARN) {
      var remain = c.dueTs - Date.now();
      if (remain <= 0) return '现在';
      if (remain < 60000) return '1分钟内';
      return fmtMinutes(remain / 60000) + '后';
    }
    var diff = c.dueDay - t;
    if (diff < 0) return '已逾期 ' + fmtInterval(-diff);
    if (diff === 0) return '今天到期';
    return fmtInterval(diff) + '后';
  }

  root.FScheduler = {
    STATE_NEW: STATE_NEW,
    STATE_LEARN: STATE_LEARN,
    STATE_REVIEW: STATE_REVIEW,
    STATE_RELEARN: STATE_RELEARN,
    G_AGAIN: G_AGAIN,
    G_HARD: G_HARD,
    G_GOOD: G_GOOD,
    G_EASY: G_EASY,
    GRADE_NAMES: GRADE_NAMES,
    dayNum: dayNum,
    today: today,
    applyGrade: applyGrade,
    previews: previews,
    stateLabel: stateLabel,
    dueLabel: dueLabel,
    fmtInterval: fmtInterval,
    fmtMinutes: fmtMinutes
  };
})(typeof window !== 'undefined' ? window : globalThis);