/* Travel Scanner: access keys, and trips sent without one ("Temp"). Used with a shared database (cloud.js).
   Plain data in, plain data out. What a key opens is decided by firestore.rules, not here. */
(function (root) {
  'use strict';
  var TS = root.TS = root.TS || {}, ABC = 'ABCDEFGHJKMNPQRSTVWXYZ23456789', LONG = { team: 12, link: 16, hr: 16, start: 20 }, DAY = 864e5, DAYS = 14, YEAR = 400; // no 0, 1, I, L, O or U: they are easy to misread

  function draw(n, abc) { // every letter has the same chance
    var s = '', top = 256 - 256 % abc.length, b, i; while (s.length < n) { b = root.crypto.getRandomValues(new Uint8Array(n * 2)); for (i = 0; i < b.length && s.length < n; i++) if (b[i] < top) s += abc.charAt(b[i] % abc.length); } return s;
  }
  function make(kind) { return draw(LONG[kind], ABC); }
  function once() { return draw(20, 'abcdefghjkmnpqrstvwxyz23456789'); }
  function show(k) { return k.replace(/(.{4})(?=.)/g, '$1-'); }
  function hide(k) { return show(k.slice(0, 4) + k.slice(4).replace(/./g, '\u2022')); }

  /* what someone typed or pasted: a key in any spelling, or a message with a key in it. '' when there is none */
  function tidy(t) {
    t = String(t == null ? '' : t).toUpperCase().replace(/[\u00ad\u200b-\u200f\u2060\ufeff]/g, '').replace(/[\u2010-\u2015\u2212]/g, '-').replace(/-\s+/g, '-');
    var m = /(?:^|[^A-Z0-9-])((?:[A-Z0-9]{4}-){2,4}[A-Z0-9]{4})(?![A-Z0-9-])/.exec(t), s; if (m) return m[1].replace(/-/g, '');
    if (/@|:\/\//.test(t)) return ''; s = t.replace(/[^A-Z0-9]/g, ''); return s.length >= 12 && s.length <= 20 ? s : '';
  }

  /* ---------- links: the code sits after the #, and browsers never send that part to the web server ---------- */
  function link(at, code, start) { return String(at).split('#')[0].split('?')[0].replace(/index\.html$/, '') + '#' + (start ? 'start' : 'go') + '=' + code; }
  function readLink(t) { // Outlook and Teams wrap links, so look inside those too
    t = String(t == null ? '' : t); for (var i = 0, m, d; i < 4; i++) { m = /[#&?](go|start)=([A-Za-z0-9]{12,20})(?![A-Za-z0-9])/.exec(t); if (m) return { k: m[2].toUpperCase(), start: m[1] === 'start' }; try { d = decodeURIComponent(t); } catch (e) { d = t; } if (d === t) break; t = d; } return null;
  }

  /* proof that the key was typed just now. The rules work out the same and compare */
  async function proof(k, n) { var b = new Uint8Array(await root.crypto.subtle.digest('SHA-256', new TextEncoder().encode(k + ':' + n))), s = '', i; for (i = 0; i < b.length; i++) s += (b[i] < 16 ? '0' : '') + b[i].toString(16); return s; }

  /* ---------- HR's desk: which trips count, which are Temp, and which Temp ones are too old ----------
     teams: every trip in the departments' spaces, by id. guests: what devices without a department key left, by device.
     Nothing a sender wrote is trusted: each trip goes through box.js, and its id has to fit its department and year. */
  function late(at, now, days) { return at < now - (days || DAYS) * DAY; }
  function ms(x) { return typeof x === 'number' ? x : x && x.toMillis ? x.toMillis() : NaN; }
  function good(r, id) { var c = TS.box.clean(r, id); return c && id.indexOf(c.dept + '-' + c.fy + '-') === 0 ? c : null; }
  function sort(teams, guests, now) {
    var o = { real: {}, temp: [], gone: [] }, k, u, g, at, r, t, s, old, left, put = function (r, from, at) { at = Math.min(at, now); o.temp.push({ r: r, from: from, at: at, left: DAYS - Math.floor((now - at) / DAY), dup: false }); };
    for (k in teams || {}) { r = good(teams[k], k); if (!r) continue; if (!teams[k].temp) o.real[k] = r; else if (late(r.ts, now)) o.gone.push(['teams/' + r.dept + '/trips/' + k]); else put(r, '', r.ts); }
    for (u in guests || {}) {
      g = guests[u]; if (!g || typeof g !== 'object') continue; at = ms(g.at); if (!(at > 0)) at = now; old = []; left = 0;
      for (k in g.items || {}) { r = good(g.items[k], k); s = r && g.items[k].s; t = r ? Math.min(r.ts, at) : at; if (late(t, now, s && YEAR)) { old.push(k); continue; } left++; if (r && !s) put(r, u, t); } // the sender's clock can be wrong, the database's is not. What HR has answered (s) stays with the sender for a year
      if (!left && (old.length || late(at, now))) o.gone.push(['guests/' + u]); else old.forEach(function (x) { o.gone.push(['guests/' + u, x]); });
    }
    o.temp.sort(function (a, b) { return b.at - a.at; }).forEach(function (t) { t.dup = Object.prototype.hasOwnProperty.call(o.real, t.r.id); }); return o;
  }

  TS.keys = { make: make, once: once, show: show, hide: hide, tidy: tidy, link: link, readLink: readLink, proof: proof, sort: sort, late: late };
  if (typeof module !== 'undefined' && module.exports) module.exports = TS.keys;
})(typeof window !== 'undefined' ? window : globalThis);
