/* Travel Scanner: scoring. Five parts, each 0 to 100, combined with weights HR can change. */
(function (root) {
  'use strict';
  var D = (root.TS && root.TS.data) || (typeof require === 'function' ? require('./data.js') : null);

  var PARTS = [
    { key: 'rel', label: 'Relevance', what: 'How many of the event\u2019s topics match the department\u2019s work.' },
    { key: 'roi', label: 'ROI', what: 'What the team will bring back, and value for money per person.' },
    { key: 'leg', label: 'Long-term legacy', what: 'What stays in the company after the trip.' },
    { key: 'str', label: 'Strategic planning', what: 'Fit with this year\u2019s priority topics.' },
    { key: 'goal', label: 'Goals alignment', what: 'Which company goals the trip supports.' }
  ];
  function clamp(x) { return Math.max(0, Math.min(100, Math.round(x))); }
  function overlap(a, b) { return (a || []).filter(function (t) { return (b || []).indexOf(t) >= 0; }); }

  /* event topics against a department's topics */
  function relevance(deptTopics, evTopics) {
    var hit = overlap(evTopics, deptTopics), n = hit.length, all = (evTopics || []).length || 1;
    var base = [0, 48, 72, 88, 96][Math.min(4, n)];
    return { pct: n ? clamp(base + (n / all - 0.5) * 8) : 0, hit: hit };
  }
  function pts(list, ids) { return (ids || []).reduce(function (s, id) { var x = list.filter(function (g) { return g.id === id; })[0]; return s + (x ? x.pts : 0); }, 0); }
  /* S$1,500 a person or less scores 100, S$10,000 or more scores 0 */
  function valueForMoney(perPax) { return clamp(100 - (perPax - 1500) / 85); }
  function goalsFor(evTopics, goals) { return goals.filter(function (g) { return overlap(g.topics, evTopics).length; }).map(function (g) { return g.id; }); }

  /* q = { dept, topics, perPax, gains[], stays[], goals[] } */
  function score(q, cfg) {
    var dept = cfg.depts.filter(function (d) { return d.id === q.dept; })[0] || { topics: [] };
    var rel = relevance(dept.topics, q.topics), out = clamp(pts(D.GAINS, q.gains)), vfm = valueForMoney(q.perPax || 0);
    var pr = overlap(q.topics, cfg.priority), fit = goalsFor(q.topics, cfg.goals), good = overlap(q.goals, fit);
    var parts = {
      rel: rel.pct,
      roi: clamp(out * 0.7 + vfm * 0.3),
      leg: clamp(pts(D.STAYS, q.stays)),
      str: pr.length >= 2 ? 100 : pr.length === 1 ? 65 : 15,
      goal: good.length >= 2 ? 100 : good.length === 1 ? 75 : (q.goals || []).length ? 40 : 0
    };
    var w = cfg.weights, tw = 0, t = 0;
    PARTS.forEach(function (p) { tw += +w[p.key] || 0; t += (+w[p.key] || 0) * parts[p.key]; });
    return { total: tw ? Math.round(t / tw) : 0, parts: parts, hit: rel.hit, priority: pr, vfm: vfm, outcomes: out };
  }
  /* how well known an event is: its size and how long it has run */
  function standing(ev, year) {
    var yrs = ev.since ? Math.max(0, year - ev.since) : 6; return clamp([0, 38, 62, 82, 100][ev.sz || 1] * 0.7 + Math.min(100, 22 + yrs * 2.4) * 0.3);
  }
  /* what should be looked at first: team match counts most, then company priorities, standing and value */
  function importance(ev, match, perPax, cfg) {
    var pr = overlap(ev.topics, cfg.priority).length, y = +String(ev.from).slice(0, 4), p = { team: match, prio: pr >= 2 ? 100 : pr ? 65 : 20, name: standing(ev, y), value: valueForMoney(perPax) };
    return { total: clamp(p.team * 0.5 + p.prio * 0.15 + p.name * 0.2 + p.value * 0.15), parts: p };
  }
  function band(n) { return n >= 75 ? 'Strong' : n >= 55 ? 'Fair' : 'Weak'; }

  var api = { PARTS: PARTS, relevance: relevance, score: score, overlap: overlap, goalsFor: goalsFor, band: band, valueForMoney: valueForMoney, importance: importance, standing: standing };
  root.TS = root.TS || {}; root.TS.score = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
