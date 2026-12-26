/* Travel Scanner: spotting new and changed events without any AI. Pure functions, no page access.
   The text of an event's own website goes in. Out comes: still the same, or worth a closer look. Only a closer look costs AI
   (see ai.js), and the same difference is never read twice. The web version and the weekly check use the same rules. */
(function (root) {
  'use strict';
  var D = (root.TS && root.TS.data) || (typeof require === 'function' ? require('./data.js') : null);
  var C = (root.TS && root.TS.cost) || (typeof require === 'function' ? require('./cost.js') : null);
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  /* ---------- the text of a page: no links, no markup, one kind of dash ---------- */
  function plain(s) {
    s = typeof s === 'string' ? s : ''; if (s.normalize) s = s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').normalize('NFKC');
    return s.replace(/&amp;/g, '&').replace(/&(?:ndash|mdash|#821[12]);/g, '-').replace(/&nbsp;/g, ' ').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1 ').replace(/(?:https?:\/\/|www\.)\S+/g, ' ')
      .replace(/[\u2010-\u2015\u2212\u301c\u3030~]+|(?:\s*[\u25b6\u25ba\u2192])+/g, '-').replace(/[*_#`>\\]+/g, ' ').replace(/\n+/g, ' / ').replace(/\s+/g, ' ').trim();
  }

  /* ---------- dates, however a website writes them ---------- */
  var MONTH = { jan: 1, feb: 2, fev: 2, mar: 3, apr: 4, avr: 4, abr: 4, may: 5, mai: 5, jun: 6, jui: 0, jul: 7, aug: 8, aou: 8, ago: 8, sep: 9, oct: 10, okt: 10, nov: 11, dec: 12, dez: 12, dic: 12 };
  function month(w) { w = w.toLowerCase(); return MONTH[w.slice(0, 3)] || (/^juin/.test(w) ? 6 : /^juil/.test(w) ? 7 : 0); }
  var M = '(jan(?:uary|uar|vier)?|feb(?:ruary|ruar|rero)?|fev(?:rier)?|mar(?:ch|s|zo|z)?|apr(?:il)?|avr(?:il)?|abr(?:il)?|mayo|may|mai|june|juni|juin|jun|july|juli|juillet|jul|aug(?:ust)?|aout|agosto|sept(?:ember|embre|iembre)?|sep|oct(?:ober|obre)?|okt(?:ober)?|nov(?:ember|embre|iembre)?|dec(?:ember|embre)?|dez(?:ember)?|dic(?:iembre)?)\\b\\.?';
  var P = '(?:\\s*\\([^()]{1,18}\\))?', W = '(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\\.?,?\\s+)?', N = '(\\d{1,2})(?:st|nd|rd|th|\\.)?' + P, OF = '\\s*(?:de |of )?', TO = '\\s*(?:-+|to|through|thru|until|till|au|bis|al)\\s*', AND = '\\s*(?:&|and|und|et|y)\\s*';
  var Y = '(20[23]\\d)', YL = '(?:\\s*,?\\s*(?:de |of )?(20[23]\\d|(?:2[4-9]|3[0-5])(?![\\d:.,/%-]|\\s*(?:am|pm|h\\b|%))))?', YS = '(?:\\s*,?\\s*(?:de |of )?' + Y + ')?', B = '(^|[^\\d:.,$\\u20ac\\u00a3/-])', JY = '(?:' + Y + '\\s*[\\u5e74\\ub144]\\s*)?', JM = '\\s*[\\u6708\\uc6d4]\\s*', JD = '\\s*[\\u65e5\\uc77c]';
  /* [pattern, which parts hold first year, month, day and last year, month, day]. The most telling ones come first. m: a month in words */
  var FORMS = [
    [Y + '[./-](\\d{1,2})[./-](\\d{1,2})' + P + TO + Y + '[./-](\\d{1,2})[./-](\\d{1,2})', [1, 2, 3, 4, 5, 6]],
    [Y + '[./-](\\d{1,2})[./-](\\d{1,2})' + P + '\\s*-+\\s*(\\d{1,2})[./](\\d{1,2})(?!\\d)', [1, 2, 3, 0, 4, 5]],
    [Y + '[./-](\\d{1,2})[./-](\\d{1,2})' + P + '\\s*-+\\s*(\\d{1,2})(?![\\d.:/])', [1, 2, 3, 0, 0, 4]],
    [JY + '(\\d{1,2})' + JM + '(\\d{1,2})(?:' + JD + ')?' + P + '\\s*(?:-+|\\u81f3|\\u5230)\\s*' + JY + '(?:(\\d{1,2})' + JM + ')?(\\d{1,2})' + JD, [1, 2, 3, 4, 5, 6]],
    ['(\\d{1,2})\\.(\\d{1,2})\\.' + Y + P + TO + '(\\d{1,2})\\.(\\d{1,2})\\.' + Y, [3, 2, 1, 6, 5, 4]],
    ['(\\d{1,2})\\.(\\d{1,2})\\.?\\s*-+\\s*(\\d{1,2})\\.(\\d{1,2})\\.' + Y, [0, 2, 1, 5, 4, 3]],
    ['(\\d{1,2})\\.?\\s*-+\\s*(\\d{1,2})\\.(\\d{1,2})\\.' + Y, [0, 0, 1, 4, 3, 2]],
    ['(\\d{1,2})/(\\d{1,2})' + P + '\\s*-+\\s*(\\d{1,2})/(\\d{1,2})' + P + ',?\\s*' + Y, [0, 1, 2, 5, 3, 4]],
    ['(\\d{1,2})/(\\d{1,2})' + P + '\\s*-+\\s*(\\d{1,2})' + P + ',?\\s*' + Y, [0, 1, 2, 4, 0, 3]],
    [M + '\\s+' + N + ',?\\s*' + Y + TO + W + M + '\\s+' + N + ',?\\s*' + Y, [3, 1, 2, 6, 4, 5]],
    [N + OF + M + '\\s*,?\\s*' + Y + TO + W + N + OF + M + '\\s*,?\\s*' + Y, [3, 2, 1, 6, 5, 4]],
    [M + '\\s+' + N + TO + W + M + '\\s+' + N + YS, [0, 1, 2, 5, 3, 4]],
    [N + OF + M + TO + W + N + OF + M + YL, [0, 2, 1, 5, 4, 3]],
    [M + '\\s+' + N + TO + W + N + '(?!\\s*:)' + YS, [0, 1, 2, 4, 0, 3]],
    [N + TO + W + N + OF + M + YL, [0, 0, 1, 4, 3, 2]],
    [M + '\\s+' + N + AND + N + '(?!\\s*:)' + YS, [0, 1, 2, 4, 0, 3], 1],
    [N + AND + N + OF + M + YL, [0, 0, 1, 4, 3, 2], 1],
    ['(\\d{1,2})\\.(\\d{1,2})' + P + '\\s*-+\\s*(\\d{1,2})\\.(\\d{1,2})' + P + '(?![\\d.])', [0, 1, 2, 0, 3, 4], 9],
    [M + '\\s+' + N + ',?\\s*' + Y, [3, 1, 2]], [N + OF + M + '\\s*,?\\s*' + Y, [3, 2, 1]], [Y + '\\s*[\\u5e74\\ub144]\\s*(\\d{1,2})' + JM + '(\\d{1,2})' + JD, [1, 2, 3]], [Y + '[./-](\\d{1,2})[./-](\\d{1,2})(?!\\d)', [1, 2, 3]]
  ].map(function (f) { return { re: new RegExp(B + f[0], 'gi'), at: f[1], next: f[2] || 0, one: f[1].length === 3 }; });
  /* words in front of a date that say it is not the show itself */
  var NOTSHOW = /deadline|call for|submi|appl(?:y|ication)|nominat|abstract|early.?bird|entries|set-?up|build-?up|move-?in|dismantl|\u516c\u52df|\u52df\u96c6|\u5fdc\u52df|\u5e03\u5c55|\u642d\u5efa|\u64a4\u5c55|\u62a5\u540d|\u5f81\u96c6|\uc811\uc218|\ubaa8\uc9d1/i;
  /* words around a date that say it is only a guess. They have to be about the dates: visitors may be expected, and a speaker may be to be confirmed */
  var DOUBT = '(?:estimated|expected|tentative|provisional|unconfirmed|predicted|projected|tbc|to be confirmed|(?:not|\\w*n.t)(?: yet)?(?: been)? (?:yet )?(?:announced|confirmed|published))';
  var GUESS = new RegExp('\\bdates?\\b[^.;|]{0,30}\\b' + DOUBT + '|\\b' + DOUBT + '\\b[^.;|]{0,24}\\bdates?\\b|\\(\\s*' + DOUBT + '\\s*\\)|\\b(?:tentative|provisional|expected|estimated)(?:ly)?\\s*[:|]|\\bexpected (?:to (?:be held|take place|return|run)|\\d|(?:' + M.replace(/\\b\\\.\?$/, '') + '))|based on (?:the )?(?:past|previous|last)', 'i');
  function valid(y, m, d) { var x = new Date(y, m - 1, d, 12); return m > 0 && m < 13 && d > 0 && x.getMonth() === m - 1; }

  /* every date range on a page: a and b (nothing when the year is not clear), m: months and days, y: 1 when the year stands with it, no: a deadline or set-up */
  function ranges(text, title) { return read(plain((typeof title === 'string' ? title : '') + ' | ' + (typeof text === 'string' ? text : ''))); }
  function read(t) {
    var s = t, out = [], years = [], x, re = /(^|[^\d])(20[23]\d)(?!\d)/g; while ((x = re.exec(t))) { years.push([x.index + x[1].length, +x[2]]); re.lastIndex--; }
    var head = t.slice(0, t.indexOf(' | ') + 1), ty = (head.match(/20[23]\d/g) || []).filter(function (v, i, a) { return a.indexOf(v) === i; });
    /* the year of a range that has none: the nearest one, rather before than after, else the one in the page's title */
    function year(i, j) {
      var best = 0, far = 1e9; years.forEach(function (y) { var d = y[0] < i ? i - y[0] - 4 : (y[0] - j) * 2; if (d < far && d < 240) { far = d; best = y[1]; } });
      return best || (ty.length === 1 ? +ty[0] : 0);
    }
    FORMS.forEach(function (f) {
      f.re.lastIndex = 0; var g;
      while ((g = f.re.exec(s))) {
        var i = g.index + g[1].length, j = g.index + g[0].length, v = f.at.map(function (k) { return k ? g[k + 1] : ''; }), num = function (w) { return !w ? 0 : /^\d+$/.test(w) ? +w : month(w); };
        f.re.lastIndex = Math.max(g.index + 1, j - 1); var y1 = num(v[0]), m1 = num(v[1]), d1 = num(v[2]), y2 = num(v[3]), m2 = num(v[4]), d2 = num(v[5]);
        if (y1 && y1 < 100) y1 += 2000; if (y2 && y2 < 100) y2 += 2000;
        if (f.one) { if (!valid(y1, m1, d1)) continue; x = y1 + '-' + pad(m1) + '-' + pad(d1); out.push({ a: x, b: x, m: x.slice(5) + ' ' + x.slice(5), y: 1, i: i, j: j, one: 1 }); }
        else {
          if (!m1) m1 = m2; if (!m2) m2 = m1; var told = !!(y1 || y2); if (!valid(2028, m1, d1) || !valid(2028, m2, d2)) continue;
          if (f.next === 1 && (m1 !== m2 || d2 !== d1 + 1) || f.next === 9 && (m1 !== m2 || d2 <= d1 || d2 - d1 > 9)) continue; // "22 and 23 May" is one show, "3 and 17 May" is not
          if (!told) { y1 = year(i, j); if (y1 && m2 < m1 && years.length) y2 = y1 + 1; } if (y2 && !y1) y1 = m2 < m1 ? y2 - 1 : y2; if (y1 && !y2) y2 = m2 < m1 ? y1 + 1 : y1;
          var a = y1 ? y1 + '-' + pad(m1) + '-' + pad(d1) : null, b = y1 ? y2 + '-' + pad(m2) + '-' + pad(d2) : null;
          if (a && (b < a || C.daysBetween(a, b) > 120) || !a && m2 === m1 && d2 < d1) continue;
          out.push({ a: a, b: b, m: pad(m1) + '-' + pad(d1) + ' ' + pad(m2) + '-' + pad(d2), y: told ? 1 : 0, i: i, j: j });
        }
        s = s.slice(0, i) + s.slice(i, j).replace(/\d/g, 'x') + s.slice(j); // read once
      }
    });
    out.forEach(function (r) { var w = t.slice(Math.max(0, r.i - 60), r.i).split(/[.!?|\u2022\u00b7] | \/ /).pop(); if (NOTSHOW.test(w)) r.no = 1; if (r.a && GUESS.test(t.slice(Math.max(0, r.i - 110), r.j + 90))) r.guess = 1; });
    out.forEach(function (r) { if (r.guess) out.forEach(function (q) { if (q.a === r.a && q.b === r.b) q.guess = 1; }); }); // said once, it holds for the whole page
    return out.sort(function (p, q) { return p.i - q.i; });
  }

  /* ---------- places ---------- */
  var ALSO = { Tokyo: '\u6771\u4eac \u4e1c\u4eac \u5e55\u5f35 \u5e55\u5f20 makuhari chiba', Osaka: '\u5927\u962a', Yokohama: '\u6a2a\u6d5c \u6a2a\u6ee8', Kyoto: '\u4eac\u90fd', Shanghai: '\u4e0a\u6d77', Beijing: '\u5317\u4eac', Hangzhou: '\u676d\u5dde', Shenzhen: '\u6df1\u5733', Guangzhou: '\u5e7f\u5dde \u5ee3\u5dde', 'Hong Kong': '\u9999\u6e2f', Taipei: '\u53f0\u5317 \u81fa\u5317', Seoul: '\uc11c\uc6b8 \u9996\u5c14', Busan: '\ubd80\uc0b0 \u91dc\u5c71', Singapore: '\u65b0\u52a0\u5761', Cologne: 'koln', Brussels: 'bruxelles brussel', Lisbon: 'lisboa' };
  function low(s) { return plain(s).toLowerCase(); }
  function names(city) { return [low(city)].concat((ALSO[city] || '').split(' ')).filter(Boolean); }
  function inText(t, city) { return names(city).some(function (n) { return t.indexOf(n) >= 0; }); }
  /* the words that make a venue or an odd place name recognisable */
  function words(s) { return low(s).split(/[^a-z0-9\u3040-\u9fff\uac00-\ud7af]+/).filter(function (w) { return w.length > 4 && !/^(centre|center|convention|exhibition|international|conference|national|world|expo|hall|halls|event|events)$/.test(w); }); }

  /* ---------- prices ---------- */
  var CUR = { 'us$': 'USD', '$': '$', '\u20ac': 'EUR', '\u00a3': 'GBP', 's$': 'SGD', 'hk$': 'HKD', 'nt$': 'TWD', 'a$': 'AUD', '\u00a5': 'JPY', rmb: 'CNY', rm: 'MYR', '\u20a9': 'KRW', '\u0e3f': 'THB' };
  function amounts(t, home) {
    var out = [], g, re = /(us\$|s\$|hk\$|nt\$|a\$|usd|sgd|eur|gbp|hkd|twd|aud|jpy|cny|rmb|krw|thb|myr|rm|[$\u20ac\u00a3\u00a5\u20a9\u0e3f])\s?(\d{1,3}(?:[,.']\d{3})+|\d+)(?:\.\d{2})?(?!\d|,\d)(\s*\+)?|(\d{1,3}(?:[,.']\d{3})+|\d+)(?:[.,]\d{2})?\s?(usd|sgd|eur|gbp|hkd|twd|aud|jpy|cny|rmb|krw|thb|myr|\u20ac)(?![a-z])/gi;
    while ((g = re.exec(t))) {
      var c = (g[1] || g[5]).toLowerCase(), v = +(g[2] || g[4]).replace(/[,.']/g, ''), cur = CUR[c] || c.toUpperCase(), i = g.index, near = t.slice(Math.max(0, i - 70), i + g[0].length + 50), after = t.slice(i + g[0].length, i + g[0].length + 14), before = t.slice(Math.max(0, i - 18), i);
      if (cur === '$') cur = /^(SGD|AUD|HKD|TWD)$/.test(home) ? home : 'USD'; var f = (D.CONFIG.fx || {})[cur];
      if (g[3] || !f || v * f < 10 || v * f > 9000 || /^\s*(?:off|discount|million|billion|m\b|bn)/i.test(after) || /(?:save|saving|worth|value|up to|off)\s*(?:of )?$/i.test(before) || !/pass|ticket|regist|admission|delegate|early.?bird|\bfees?\b|entry|badge|\u5165\u5834|\u95e8\u7968|\u7968|\ud2f0\ucf13|\u30c1\u30b1\u30c3\u30c8/i.test(near)) continue;
      out.push({ cur: cur, v: v, i: i, j: i + g[0].length });
    }
    return out;
  }

  /* what a search calls an offer is often only "no early bird found". An offer has a price, a discount or free entry, in one whole sentence, and is still on */
  var PRICE = /\d\s?%|(?:[$\u20ac\u00a3\u00a5\u20a9\u0e3f]|\b(?:eur|usd|gbp|sgd|jpy|hkd|twd|krw|thb|myr|aud|cny|rmb|rm))\s?\d|\d\s?(?:\u20ac|(?:eur|usd|gbp|sgd|jpy|hkd|twd|krw|thb|myr|aud|cny|rmb)\b)|\bfree\b|\b2-for-1\b|\btwo for one\b/i;
  var SALE = /early|\boff\b|\bsav(?:e|ing)|discount|until|before|\bby \d|listed at|\bfree\b|-for-1|for one|reduced|launch|\boffer/i;
  var NOSALE = /\b(?:no|not|none|unable|unknown|unclear|estimated|expected|usual(?:ly)?|often|typically|ended|closed|expired|was|were|gave|could|check|see)\b|n['\u2019]t\b|\bfree for\b/i, ME = /\bI\b/;
  function offer(t) {
    t = typeof t === 'string' ? plain(t) : ''; if (!t) return null; var S = t.replace(/\b(excl|incl|approx|e\.g|i\.e)\.\s/gi, '$1\u0001 ').split(/[.!?]\s+(?=[A-Z0-9$\u20ac\u00a3"'(])/), i, s, m, d; if (!/[.!?)]$/.test(t) && t.length > 85) S.pop(); // cut off by an older version
    for (i = 0; i < S.length; i++) {
      s = S[i].replace(/\u0001/g, '.').replace(/[.!?\s]+$/, ''); if (s.length > 90 || !PRICE.test(s) || !SALE.test(s) || NOSALE.test(s) || ME.test(s)) continue;
      m = /[,\s]*\b(?:until|till|through|before|by|ends?(?: on)?|valid (?:to|until))\s+(.{6,28})$/i.exec(s); d = m && read(m[1]).filter(function (r) { return r.one && r.a; })[0];
      return d && PRICE.test(s.slice(0, m.index)) ? { text: s.slice(0, m.index), until: d.a } : { text: s, until: null };
    }
    return null;
  }

  function hash(s) { var h = 5381, i; for (i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36); }
  /* the parts of a page that matter, with a little around them */
  function cut(t, spots, max) {
    var L = spots.map(function (p) { return [Math.max(0, p[0] - 90), Math.min(t.length, p[1] + 110)]; }).sort(function (a, b) { return a[0] - b[0]; }), out = [], used = 0;
    L.forEach(function (p) { var q = out[out.length - 1]; if (q && p[0] <= q[1]) q[1] = Math.max(q[1], p[1]); else out.push(p); });
    return out.map(function (p) { var x = used >= max ? '' : t.slice(p[0], p[1]).slice(0, max - used).trim(); used += x.length; return x; }).filter(Boolean).join(' ... ');
  }

  /* ---------- is this event still as we have it? ----------
     s: same   the page shows our dates
        sure   it shows them, and we had them as expected only
        ask    something is different. why: d dates, c city, p price, x cancelled or put off. x: what to read, h: the mark of this difference
        none   nothing about this year yet      ?  the page could not be read */
  function look(ev, page, o) {
    var title = plain(page && page.title), t = title + ' | ' + plain(page && page.text), l = t.toLowerCase(), one = ev.from === ev.to, fy = C.fyOf(ev.from); if (t.length < 6) return { s: '?' };
    var md = function (s) { return s.slice(5); }, first = [ev.from, ev.a].filter(Boolean), R = read(t).filter(function (r) { return !(o && o.named && r.guess); }), why = [], spots = [], facts = [], call = null;
    if (o && o.named) { call = []; places(ev, t).forEach(function (p) { var L = R.filter(function (r) { return !r.one && (r.i >= p[1] - 1 ? r.i - p[1] < 170 : p[0] - r.j >= 0 && p[0] - r.j < 60); }).sort(function (a, b) { return (a.i < p[1] - 1) - (b.i < p[1] - 1) || Math.abs(a.i - p[1]) - Math.abs(b.i - p[1]); }); if (L[0]) call.push(L[0]); }); } // in a list of shows, only the date next to the name
    var hit = R.filter(function (r) { return (!r.one || one) && (r.a ? first.indexOf(r.a) >= 0 && r.b === ev.to : first.map(md).indexOf(r.m.slice(0, 5)) >= 0 && r.m.slice(6) === md(ev.to)); });
    /* all: the whole show with its public days, where we keep to the trade days. And a directory that is a day or two off knows no better than we do */
    var all = Array.isArray(ev.all) && ev.all[0] <= ev.from && ev.all[1] >= ev.to ? ev.all : null, list = LISTING.test(host(page && page.url));
    if (!hit.length && (all || list)) hit = R.filter(function (r) { return !r.one && r.a && !r.no && (all && r.a === all[0] && r.b === all[1] || list && (r.a <= ev.from && r.b >= ev.to && C.daysBetween(r.a, r.b) <= C.daysBetween(ev.from, ev.to) + 3 || r.a >= ev.from && r.b <= ev.to)); });
    var other = hit.length ? [] : R.filter(function (r) { return !r.one && r.a && !r.no && C.fyOf(r.a) === fy && C.daysBetween(r.a, r.b) < 12 && !(o && o.not && o.not.indexOf(r.a + r.b) >= 0) && (!call || call.indexOf(r) >= 0); });
    if (other.length) { why.push('d'); other.slice(0, 4).forEach(function (r) { spots.push([r.i, r.j]); facts.push(r.a + r.b); }); }
    var near = hit.concat(other), by = function (n, k) { return near.some(function (r) { return Math.abs(r.i - n) < k || Math.abs(r.j - n) < k; }); };
    /* another city next to the date, and ours nowhere */
    if (near.length && !inText(l, ev.city) && !words(ev.city + ' ' + (ev.venue || '')).some(function (w) { return l.indexOf(w) >= 0; })) {
      var to = Object.keys(D.CITY).filter(function (c) { return c !== ev.city && names(c).some(function (n) { var i = l.indexOf(n); while (i >= 0) { if (by(i, 60)) { spots.push([i, i + n.length]); return true; } i = l.indexOf(n, i + 1); } return false; }); });
      if (to.length) { why.push('c'); facts.push(to.join()); }
    }
    /* the same show in several cities on one page: these dates stand next to another city than ours, so somebody has to read it */
    var next = function (c, r) { return names(c).some(function (n) { var i = l.indexOf(n); while (i >= 0) { if (i + n.length > r.i - 60 && i < r.j + 60) return true; i = l.indexOf(n, i + 1); } return false; }); };
    var away = other.some(function (r) { return !next(ev.city, r) && Object.keys(D.CITY).some(function (c) { return c !== ev.city && next(c, r); }); });
    /* prices: only when the page shows tickets in our currency and none of them is ours, or when we had none */
    var tk = (ev.tk || []).filter(function (x) { return x && x.b !== 'none'; }), A = near.length ? amounts(t, tk[0] && tk[0].cur || (ev.tk && ev.tk[0] || {}).cur) : [];
    if (tk.length) { A = A.filter(function (x) { return tk.some(function (k) { return k.cur === x.cur; }); }); if (A.some(function (x) { return tk.some(function (k) { return k.cur === x.cur && [k.p, k.lo, k.hi].some(function (p) { return p > 0 && Math.abs(p - x.v) <= p * 0.005; }); }); })) A = []; }
    if (A.length) { why.push('p'); A.slice(0, 5).forEach(function (x) { spots.push([x.i, x.j]); facts.push(x.cur + x.v); }); }
    /* cancelled or put off, said next to the date */
    var g, re = /cancell?ed|postponed|called off|will not take place|abgesagt|\u4e2d\u6b62|\u5ef6\u671f|\ucde8\uc18c|\uc5f0\uae30/g; while ((g = re.exec(l))) if (by(g.index, 90) && !/^\S*\s+(?:regist|order|book|ticket|pass)/.test(l.slice(g.index, g.index + 40))) { why.push('x'); spots.push([g.index, g.index + g[0].length]); facts.push('x'); break; }
    /* the same show on other days close by, on the same page: the site does not agree with itself, so it settles nothing */
    var len = C.daysBetween(ev.from, ev.to), torn = hit.length && R.some(function (r) { return !r.one && r.a && !r.no && !r.guess && hit.indexOf(r) < 0 && first.indexOf(r.a) < 0 && C.daysBetween(r.a, r.b) === len && Math.abs(C.daysBetween(ev.from, r.a)) < 30 && !(o && o.not && o.not.indexOf(r.a + r.b) >= 0) && (!call || call.indexOf(r) >= 0); });
    var out = { s: why.length ? 'ask' : hit.length ? 'same' : 'none' }; if (!torn && hit.some(function (r) { return r.a && !r.guess; }) && ev.st !== 'ok') { out.sure = 1; if (out.s === 'same') out.s = 'sure'; }
    if (why.length) { out.why = why; if (away) out.away = 1; out.h = hash(facts.sort().join('|')); out.x = title.slice(0, 120) + ' | ' + cut(t, spots, 560); out.r = other.map(function (r) { return [r.a, r.b]; }); out.guess = other.length > 0 && other.every(function (r) { return r.guess; }); out.dated = other.length > 0 && other.every(function (r) { return r.y || other.some(function (q) { return q.y && q.a === r.a && q.b === r.b; }); }); }
    return out;
  }

  /* ---------- several pages about one event ---------- */
  function norm(s) { return low(s).replace(/20\d\d/g, '').replace(/[^a-z0-9]+/g, ''); }
  function host(u) { var m = /^https?:\/\/(?:www\d?\.|m\.|en\.)?([^/:?#]+)/i.exec(String(u || '')); return m ? m[1].toLowerCase() : ''; }
  var AKA = { gdc: ['GDC'], waic: ['WAIC'], gtc: ['GTC'], reinvent: ['re:Invent'], filmart: ['FILMART'], atf: ['ATF', 'Asia TV Forum'], acfm: ['ACFM'], hqtw: ['\u8679\u6865\u56fd\u9645\u79d1\u6280\u5468'], tpgs: ['\u53f0\u5317\u96fb\u73a9\u5c55'] };
  /* where a page names the event. A short name has to stand on its own: IBC, not AIBC. Parts of a name only count when they are a name themselves */
  function places(e, t) {
    var out = [], esc2 = function (x) { return x.replace(/[^\w ]/g, '\\$&'); }, run = function (re) { var g; while ((g = re.exec(t))) { out.push([g.index + (g[1] || '').length, g.index + g[0].length]); if (g[0] === '') break; } };
    var full = plain(e.name).replace(/20\d\d/g, ' ').trim(), T = full.split(/[^A-Za-z0-9]+/).filter(Boolean); if (!T.length) return out;
    if (norm(full).length > 5) run(new RegExp('(^|[^A-Za-z0-9])' + T.join('[^A-Za-z0-9]{0,5}(?:20\\d\\d)?[^A-Za-z0-9]{0,3}') + '(?![A-Za-z])', 'gi')); else run(new RegExp('(^|[^A-Za-z])' + esc2(full) + '(?![A-Za-z])', 'g'));
    if (!out.length) plain(e.name).split(/\s*[()+]\s*| - |: /).slice(0, 4).concat(AKA[e.id] || []).forEach(function (x) {
      x = x.replace(/20\d\d/g, '').trim(); if (x === full || !x) return; if (/[^\x00-\x7f]/.test(x)) { var i = t.indexOf(x); if (i >= 0) out.push([i, i + x.length]); return; }
      if (/^[A-Z][A-Za-z:-]{2,8}$/.test(x) && x.toUpperCase() === x || (AKA[e.id] || []).indexOf(x) >= 0 || x.split(/\s+/).length > 2) run(new RegExp('(^|[^A-Za-z])(?:' + esc2(x) + '|' + esc2(x.toUpperCase()) + ')(?![A-Za-z])', 'g'));
    });
    return out;
  }
  function mentions(e, page) { return places(e, plain(page.title) + ' | ' + plain(page.text)).length > 0; }
  /* sites that list other people's events: useful, but not the organiser's word */
  var LISTING = /jufair|cantonfair|expofinder|exhibition-directory|annualmeeting|tradefair|tradeshow|eventseye|events?index|showsbee|nferias|luminik|expo-?(?:database|calendar|promoter)|conference-?(?:index|alert|list)|allconference|10times|clocate|neventum|gamespress/;
  /* what all pages say together. clear: one new date, with its year, on a page about this event. That needs no AI at all.
     o.found: the pages come from a search, so they have to name the event, and guesses do not count. o.known: our other events, whose dates are not this one's.
     told: good enough to call the dates official. The organiser's own website, or for pages from a search two websites that agree. Never a directory */
  function judge(ev, pages, o) {
    o = o || {}; var found = !!o.found, not = (o.known || []).filter(function (e) { return e.id !== ev.id && host(e.url) && pages.some(function (p) { return p && host(p.url) === host(e.url); }); }).map(function (e) { return e.from + e.to; });
    var L = pages.filter(function (p) { return p && !p.error && (!found || mentions(ev, p)); }).map(function (p) { return { p: p, v: look(ev, p, { not: not, named: found }) }; }).filter(function (x) { return x.v.s !== '?'; });
    var rank = function (x) { var h = host(x.p.url); return h && h === host(ev.url) ? 0 : LISTING.test(h) ? 2 : 1; }; L.forEach(function (x, i) { x.i = i; }); L.sort(function (x, y) { return rank(x) - rank(y) || x.i - y.i; }); // the best page first: it is the one people can open
    var sites = function (X) { return X.map(function (x) { return host(x.p.url); }).filter(function (h, i, a) { return h && a.indexOf(h) === i; }); }, word = function (X) { var h = sites(X).filter(function (x) { return !LISTING.test(x); }); return (found ? h.indexOf(host(ev.url)) >= 0 || h.length > 1 : h.length) ? 1 : 0; };
    if (!L.length) return { s: found && pages.length ? 'none' : '?' };
    var own = L.filter(function (x) { return x.v.s === 'ask' && host(x.p.url) && host(x.p.url) === host(ev.url); }), fine = L.filter(function (x) { return x.v.s === 'same' || x.v.s === 'sure'; }), sure = L.filter(function (x) { return x.v.sure; }), news = L.filter(function (x) { return x.v.s === 'ask'; });
    if (!own.length && fine.length && !(found && sites(news).length > sites(fine).length)) return { s: word(sure) ? 'sure' : 'same', url: fine[0].p.url, told: word(fine) };
    var A = own.length ? own : news, told = word(A) && !A.every(function (x) { return x.v.guess; }) ? 1 : 0; if (!A.length) return { s: 'none' };
    var why = [], days = [], hosts = [], h = [], out; A.forEach(function (x) { x.v.why.forEach(function (w) { if (why.indexOf(w) < 0) why.push(w); }); x.v.r.forEach(function (r) { if (days.indexOf(r.join()) < 0) days.push(r.join()); }); if (hosts.indexOf(host(x.p.url)) < 0) hosts.push(host(x.p.url)); if (h.indexOf(x.v.h) < 0) h.push(x.v.h); });
    out = { s: 'ask', why: why, h: h.length > 1 ? hash(h.sort().join()) : h[0], x: A.slice(0, 3).map(function (x) { return x.v.x.slice(0, A.length > 1 ? 360 : 700); }).join('\n'), url: A[0].p.url, told: told, r: days.map(function (d) { return d.split(','); }), pages: A.map(function (x) { return x.p; }) };
    if (why.join() === 'd' && days.length === 1 && A.every(function (x) { return x.v.dated && !x.v.away; }) && (found ? told : A.some(function (x) { return mentions(ev, { title: x.p.title, text: '' }); }) || hosts.length > 1 && A.every(function (x) { return mentions(ev, x.p); }))) out.clear = days[0].split(',');
    return out;
  }

  /* ---------- one show, one place on the list ---------- */
  function sameShow(a, b) {
    var p = norm(a.name), q = norm(b.name), home = low(a.city) === low(b.city) || !!a.from && !!b.from && a.from <= b.to && a.to >= b.from; if (!p || !q) return false; // the same city, or the same days
    return p === q ? home || p.length > 9 && !D.CITY[a.city] : home && Math.min(p.length, q.length) > 5 && (p.indexOf(q) >= 0 || q.indexOf(p) >= 0);
  }
  function good(s) { return /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(C.pd(s)); }
  function copy(e) { var o = {}; for (var k in e) o[k] = e[k]; return o; }
  /* a change laid over an event. The old map and the main days go when the place or the dates do */
  function lay(e, set) { var o = copy(e); if (set.venue || set.city) delete o.v; if (set.city && !set.venue) o.venue = set.city; if (set.from) { delete o.a; delete o.note; o.deal = null; delete o.shift; } for (var k in set) o[k] = set[k]; return o; }
  function okFix(f) { return !!f && f.fix === 1 && typeof f.id === 'string' && +f.fy > 2000 && f.set && typeof f.set === 'object' && (!f.set.from && !f.set.to || good(f.set.from) && good(f.set.to) && f.set.from <= f.set.to && C.fyOf(f.set.from) === +f.fy); }
  /* ours: the built-in events. found: what searches found. fixes: what changed since */
  function pool(ours, found, fixes) {
    var G = ours.map(function (e) { return { id: e.id, ours: true, e: e, real: {} }; }), at = {}, ids = {}; G.forEach(function (g) { g.real[C.fyOf(g.e.from)] = g.e; at[g.id] = g; });
    (found || []).forEach(function (f) {
      var al = (D.ALIAS || []).filter(function (x) { return x[0].test(f.name); })[0], g = al && at[al[1]] || G.filter(function (x) { return sameShow(x.e, f) || x.e.name === f.name && x.ours; })[0], y = C.fyOf(f.from), had;
      if (g && g.ours && g.e.city !== f.city && norm(g.e.name) === norm(f.name) && D.CITY[f.city] && !/asia|europe/i.test(f.name)) g = null; // the same name in another city is another show, unless it travels
      if (!g) { g = { id: f.id, e: f, real: {} }; g.real[y] = f; G.push(g); at[f.id] = g; return; }
      ids[f.id] = g.id; had = g.real[y]; if (had && (had.st === 'ok' || f.st !== 'ok')) return;
      if (!g.ours) { g.real[y] = f; return; } var set = {}; ['from', 'to', 'd', 'st', 'city', 'country', 'venue'].forEach(function (k) { if (f[k] != null) set[k] = f[k]; }); if (f.tk) set.tk = f.tk; if (f.url) set.url = f.url; g.real[y] = lay(g.e, set);
    });
    (fixes || []).forEach(function (f) { if (!okFix(f)) return; var g = at[f.id] || at[ids[f.id]]; if (!g) return; var y = +f.fy, e = g.real[y] || near(g, y) || g.e; e = lay(e, f.set); if (C.fyOf(e.from) !== y) return; e.chg = { at: String(f.at || ''), was: f.was && typeof f.was === 'object' ? f.was : {}, url: f.url || '' }; g.real[y] = e; if (f.set.from && e.st === 'ok') g.sure = 1; });
    G.forEach(function (g) { if (g.sure) Object.keys(g.real).forEach(function (y) { if (g.real[y].st !== 'ok' && !g.real[y].chg) delete g.real[y]; }); }); // official dates came in for one year: our guesses for the others follow those from now on
    return { G: G, ids: ids };
  }
  /* the show in a year nobody has dates for: follow the edition closest to it */
  function near(g, fy) {
    var y = Object.keys(g.real).map(Number).sort(function (a, b) { return Math.abs(a - fy) - Math.abs(b - fy) || b - a; }), i, o; for (i = 0; i < y.length; i++) { o = C.project(g.real[y[i]], fy); if (o) { if (o.chg || o.off) { o = copy(o); delete o.chg; delete o.off; } return o; } } return null;
  }
  function year(P, fy, today, all) {
    return P.G.map(function (g) { return g.real[fy] || near(g, fy); }).filter(function (e) { return e && e.to >= today && (all || !e.off); });
  }
  function canon(P, id) { return P.ids[id] || id; }

  /* ---------- who is due for a look ----------
     memo: for each event [last look, what it said, the difference that was read, last time we looked around for it] */
  var DAY = 864e5;
  function page(e) { return /^https:\/\//.test(e.url || '') && !/^(?:[\w-]+\.)*google\./.test(host(e.url)); }
  function due(L, memo, now) {
    var m = function (e) { return memo[e.id] || [0]; }, rest = function (e) { return e.st === 'ok' && /^(same|sure)$/.test(m(e)[1]) ? 6 * DAY : 20 * 36e5; };
    return L.filter(function (e) { return page(e) && now - m(e)[0] > rest(e); }).sort(function (a, b) { return (a.st === 'ok') - (b.st === 'ok') || m(a)[0] - m(b)[0]; });
  }
  /* expected dates, and nothing about them on the event's own page: search for them, now and then */
  function around(L, memo, now) {
    var m = function (e) { return memo[e.id] || []; };
    return L.filter(function (e) { return e.st !== 'ok' && (!page(e) || /^(none|\?)$/.test(m(e)[1] || '')) && now - (m(e)[3] || 0) > 10 * DAY; }).sort(function (a, b) { return (m(a)[3] || 0) - (m(b)[3] || 0); });
  }

  /* ---------- topics: one search counts for everyone ---------- */
  function topics(scans, fy) {
    var o = {}; for (var k in scans) { var m = /^(\d{4})-(.+)$/.exec(k), T = m && +m[1] === +fy ? m[2].split('.') : [], at = scans[k] && +scans[k].at; if (!at || !T.length || !T.every(function (t) { return D.TOPICS[t]; })) continue; T.forEach(function (t) { o[t] = Math.max(o[t] || 0, at); }); } return o;
  }
  function fresh(L, scans, fy, now, days) { var o = topics(scans, fy); return L.filter(function (t) { return !o[t] || now - o[t] > days * DAY; }).sort(function (a, b) { return (o[a] || 0) - (o[b] || 0); }); }

  /* ---------- what a plain web search brings back ---------- */
  var LISTS = /(^|\.)(10times|allconferencealerts?|conferencealerts?|conferenceindex|internationalconferencealerts?|waset|eventbrite|meetup|linkedin|facebook|instagram|youtube|tiktok|reddit|pinterest|x|twitter|wikipedia|medium)\.(com|org|net|co|sg)(\.\w+)?$/;
  function titleWords(s) { return low(s).replace(/20\d\d/g, '').split(/[^a-z0-9\u3040-\u9fff\uac00-\ud7af]+/).filter(function (w, i, a) { return w.length > 1 && a.indexOf(w) === i; }); }
  function alike(a, b) { var p = titleWords(a), q = titleWords(b), n = p.filter(function (w) { return q.indexOf(w) >= 0; }).length; return n > 0 && n >= Math.min(p.length, q.length) * 0.5; }
  /* L: pages that may hold an event we do not have, ten at most (or max) with those an earlier search in the same run found (have). about: pages about events we do have.
     seen: every page and its dates, so nobody reads it twice */
  function finds(pages, known, seen, fy, today, have, max) {
    var out = { L: [], about: [], seen: copy(seen) }; have = have || [];
    pages.forEach(function (p) {
      var h = host(p && p.url), k, R, mark; if (!h || p.error) return; k = hash(h + String(p.url).replace(/^https?:\/\/[^/]+/i, '').replace(/[?#].*$/, '').replace(/\/$/, '').toLowerCase());
      R = ranges(p.text, p.title).filter(function (r) { return !r.one && r.a && !r.no && C.fyOf(r.a) === fy && r.b >= today && C.daysBetween(r.a, r.b) < 12; }); mark = hash(R.map(function (r) { return r.a + r.b; }).filter(function (x, i, a) { return a.indexOf(x) === i; }).sort().join('|')); if (seen[k] === mark || out.seen[k] === mark) return;
      if (R.length && !LISTS.test(h)) {
        var ours = known.filter(function (e) { return mentions(e, p) || host(e.url) === h && R.some(function (r) { return r.a === e.from && r.b === e.to; }); });
        var says = ours.map(function (e) { return judge(e, [p], { found: 1 }); }), away = says.length && says.every(function (v) { return v.s === 'ask' && v.why.indexOf('c') >= 0; }); // our show's name, but in another city: a sister show we may not have
        if (ours.length && !away) ours.forEach(function (e, i) { if (says[i].s === 'ask' || says[i].s === 'sure') out.about.push([e.id, p]); });
        else if (!have.concat(out.L).some(function (x) { return x.r[0] === R[0].a && x.r[1] === R[0].b && alike(x.title, p.title); })) {
          if (have.length + out.L.length >= (max || 10)) return; var t = plain(p.title) + ' | ' + plain(p.text); out.L.push({ k: k, url: p.url, title: plain(p.title).slice(0, 120), r: [R[0].a, R[0].b], x: cut(t, [[0, 60]].concat(R.slice(0, 2).map(function (r) { return [r.i, r.j]; })), 480), page: p });
        }
      }
      out.seen[k] = mark;
    });
    return out;
  }

  /* ---------- what an answer may change: only what stands on the page ---------- */
  /* a name and nothing else: no address, no code, no long sentence */
  function named(s, n) { s = typeof s === 'string' ? s.replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim() : ''; return s.length > 1 && s.length <= n && s.split(' ').length < 13 && !/[=<>{}[\]|\\;"$%*#@^~`:]|\/\/|www\./.test(s) ? s : ''; }
  function fix(e, x, pages) {
    if (!x || typeof x !== 'object' || x.same) return null; var set = {}, was = {}, fy = C.fyOf(e.from), P = pages.filter(function (p) { return p && !p.error; }), all = P.map(function (p) { return plain(p.title) + ' | ' + plain(p.text); }).join(' | '), l = all.toLowerCase();
    var on = function (a, b) { return P.some(function (p) { return ranges(p.text, p.title).some(function (r) { return r.a === a && r.b === b; }); }); };
    if (good(x.from) && good(x.to) && x.from <= x.to && C.fyOf(x.from) === fy && C.daysBetween(x.from, x.to) < 15 && on(x.from, x.to)) {
      if (x.from !== e.from && x.from !== e.a || x.to !== e.to) { set.from = x.from; set.to = x.to; set.d = Math.min(4, C.daysBetween(x.from, x.to) + 1); was.from = e.from; was.to = e.to; }
      if (x.confirmed && e.st !== 'ok') { set.st = 'ok'; if (!set.from) was.st = e.st || 'exp'; } else if (x.confirmed === false && set.from) set.st = 'exp';
    }
    var city = named(x.city, 40), venue = named(x.venue, 80), w = words(venue);
    if (city && low(city) !== low(e.city) && inText(l, city)) { set.city = city; set.country = (D.CITY[city] || {}).country || (D.COUNTRY[x.country] ? x.country : 'Other'); was.city = e.city; was.country = e.country; }
    if (venue && norm(venue) !== norm(e.venue) && (l.indexOf(low(venue)) >= 0 || w.length && w.every(function (q) { return l.indexOf(q) >= 0; })) && !(e.venue && words(e.venue).length && words(e.venue).every(function (q) { return low(venue).indexOf(q) >= 0; }))) { set.venue = venue; was.venue = e.venue || ''; }
    if (Array.isArray(x.passes)) {
      var A = amounts(all, x.passes[0] && x.passes[0].currency), tk = x.passes.filter(function (p) { return p && +p.price > 0 && A.some(function (a) { return a.v === Math.round(+p.price) && a.cur === p.currency; }); }).slice(0, 4).map(function (p, i) { var v = Math.round(+p.price); return { id: 't' + (i + 1), label: named(p.label, 60) || 'Pass', p: v, cur: p.currency, lo: v, hi: v, b: 'web', src: 'Event website', url: P[0].url }; }), t0 = (e.tk || [])[0];
      if (tk.length && !(t0 && t0.b !== 'none' && tk.some(function (t) { return t.p === t0.p && t.cur === t0.cur; }))) { set.tk = tk; if (t0) { was.p = t0.p; was.cur = t0.cur; } }
    }
    if (x.cancelled === true && P.some(function (p) { return (look(e, p).why || []).indexOf('x') >= 0; })) set.off = 1;
    return Object.keys(set).length ? { fix: 1, id: e.id, fy: fy, set: set, was: was, url: P[0] && P[0].url || '' } : null;
  }
  function stack(old, now) { var o = copy(now), k, s = {}; for (k in old.set) s[k] = old.set[k]; for (k in now.set) s[k] = now.set[k]; o.set = s; return o; }

  /* ---------- what to do about it ----------
     by: the shared notes, for each event [last look, what its page said, the mark of the last difference that was dealt with, last search around].
     wide: the pages come from a search, not from the event's own address. Back comes fix: a change that is clear, ask: something to read first, or nothing to do */
  function hear(by, e, v, wide, now, fy) {
    var k = by[e.id] || [0, '', '', 0], r = by[e.id] = wide ? [k[0] || now, k[1] || 'none', k[2] || '', now] : [now, v.s, k[2] || '', k[3] || 0], f = null;
    if (v.s === 'sure') { if (!wide) r[1] = 'same'; return { fix: { fix: 1, id: e.id, fy: fy, set: { st: 'ok' }, was: { st: e.st || 'exp' }, url: v.url } }; }
    if (v.s !== 'ask') return {}; if (k[2] && k[2] === v.h) { if (!wide) r[1] = 'read'; return {}; } // dealt with before
    if (v.clear) f = fix(e, { from: v.clear[0], to: v.clear[1], confirmed: !!v.told }, v.pages);
    if (f) { if (!wide) r[1] = 'same'; r[2] = v.h; f.url = v.url; return { fix: f }; }
    if (!wide) r[1] = 'ask'; return { ask: { e: e, v: v, wide: wide } };
  }
  /* it was read, whatever came of it: this difference is done */
  function heeded(by, a) { by[a.e.id][2] = a.v.h; if (!a.wide) by[a.e.id][1] = 'read'; }
  /* somebody else may have looked at the same time: for each event the newest look counts */
  function newer(mine, theirs) { var o = copy(mine), k; for (k in theirs) if (!o[k] || theirs[k][0] > o[k][0]) o[k] = theirs[k]; return o; }

  /* ---------- the questions for the look-up ----------
     Only event names, cities, topics and years go out. Never a team, a person or a client */
  function openAsk() { return { objective: 'Dates, venue and ticket prices of this event in the next two years. Is it cancelled or postponed?', search_queries: ['event dates 2027 2028', 'venue', 'ticket prices'] }; }
  function listing(L) { return L.length < 2 ? L[0] || '' : L.slice(0, -1).join(', ') + ' and ' + L[L.length - 1]; }
  /* L: topics, or a team's own words. Each week the search asks a little differently, so new shows turn up */
  var ASK = ['conference expo', 'trade show', 'summit Asia', 'expo Singapore', 'forum Europe', 'exhibition China Japan'];
  function topicAsk(L, fy, week) {
    return { search_queries: L.map(function (t, i) { return ((D.SEEK || {})[t] || D.TOPICS[t] || t).replace(/[()&]/g, ' ').replace(/\s+/g, ' ').trim() + ' ' + ASK[(week + i) % ASK.length] + ' ' + fy; }),
      objective: 'Official pages of professional trade shows and conferences between April ' + fy + ' and March ' + (fy + 1) + ' about ' + listing(L.map(function (t) { return D.TOPICS[t] || t; })) + '. With dates and venue. Asia first, then Europe and the United States.' };
  }
  function eventAsk(E) {
    var L = E.map(function (e) { return { n: e.name.replace(/\([^)]*\)/g, ' ').replace(/20\d\d/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) + ' ' + e.from.slice(0, 4), c: e.city }; });
    return { search_queries: L.map(function (x) { return x.n + ' dates'; }), objective: 'Official dates and venue of ' + listing(L.map(function (x) { return x.n + ' in ' + x.c; })) };
  }
  /* the page that belongs to an address, also when the answer writes the address a little differently */
  function bare(u) { return String(u || '').replace(/^https?:\/\/(?:www\.)?/i, '').replace(/[?#].*$/, '').replace(/\/+$/, '').toLowerCase(); }
  function pageOf(P, u) { return P.filter(function (p) { return p.url === u; })[0] || P.filter(function (p) { return bare(p.url) === bare(u); })[0] || { url: u, error: 1 }; }

  /* one answer only holds so much text, so the last pages of a group can come back with a title and nothing else. Those are opened once more, fewer at a time.
     L: events, i: where we are, again: the ones on their second try. Eight pages in a group, or four */
  function batch(L, i, again) { var two = !!again[L[i].id], out = []; while (i < L.length && out.length < (two ? 4 : 8) && !!again[L[i].id] === two) out.push(L[i++]); return out; }
  function thin(p) { return !!p && !p.error && !/[0-9A-Za-z\u00c0-\uffff]/.test(typeof p.text === 'string' ? p.text : ''); }

  var api = { batch: batch, thin: thin, openAsk: openAsk, topicAsk: topicAsk, eventAsk: eventAsk, pageOf: pageOf, hear: hear, heeded: heeded, newer: newer, plain: plain, ranges: ranges, offer: offer, look: look, hash: hash, amounts: amounts, judge: judge, mentions: mentions, sameShow: sameShow, pool: pool, year: year, canon: canon, due: due, around: around, topics: topics, fresh: fresh, finds: finds, fix: fix, stack: stack, host: host, page: page, norm: norm };
  root.TS = root.TS || {}; root.TS.scan = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
