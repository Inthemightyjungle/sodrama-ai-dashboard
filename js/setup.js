/* Travel Scanner: a company's own setup. Its teams, goals, rates and prices, trips already taken, name and logo.

   The public copy of this app carries only a made-up sample. A real setup is locked with a long random key (AES-GCM,
   256 bits) into the file setup.json. The key is in the staff link, after the #. Browsers never send that part of a
   link to the web server, so the file can sit in public and still be unreadable to anyone without the link.

   apply() lays a setup over the sample. lock() and unlock() turn a setup into the locked file and back. */
(function (root) {
  'use strict';
  var TS = root.TS, D = TS.data, C = TS.cost, F = TS.fb, NAME = 'travel-scan-setup-1';
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function str(x, n) { return typeof x === 'string' ? x.trim().slice(0, n) : ''; }

  /* the sample as it was when the page loaded */
  var BASE = clone({ CONFIG: D.CONFIG, COUNTRY: D.COUNTRY, CITY: D.CITY, EVENTS: D.EVENTS }), LABEL = {};
  for (var b in C.BASIS) LABEL[b] = C.BASIS[b].label;

  /* change some fields of an entry. null takes a field away */
  function patch(e, p) { for (var k in p) { if (p[k] === null) delete e[k]; else e[k] = clone(p[k]); } return e; }
  function patchAll(o, p) { for (var n in p || {}) if (p[n]) o[n] = patch(has(o, n) ? o[n] : {}, p[n]); return o; }
  function blockOf(list) {
    var L = (Array.isArray(list) ? list : []).filter(function (w) { return typeof w === 'string' && w.trim().length > 1; }).map(function (w) { return w.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'); });
    return L.length ? new RegExp('(^|[^a-z0-9])(' + L.join('|') + ')(?![a-z0-9])', 'i') : null;
  }
  function good(p) { return !!p && typeof p === 'object' && p.v === 1 && !!p.cfg && Array.isArray(p.cfg.depts) && p.cfg.depts.length > 0; }

  /* lay a company's setup over the sample. apply(null) goes back to the sample. Safe to call again */
  function apply(p) {
    if (p !== null && !good(p)) throw { code: 'file' };
    p = p ? clone(p) : { cfg: {} }; var o = p.org || {}, c = clone(BASE.CONFIG), ev = clone(BASE.EVENTS), k;
    for (k in p.cfg) if (p.cfg[k] != null) c[k] = p.cfg[k];
    D.CONFIG = c; D.COUNTRY = patchAll(clone(BASE.COUNTRY), p.country); D.CITY = patchAll(clone(BASE.CITY), p.city);
    ev.forEach(function (e) { if (p.ev && has(p.ev, e.id)) patch(e, p.ev[e.id]); }); D.EVENTS = ev;
    for (k in LABEL) C.BASIS[k].label = (p.basis && str(p.basis[k], 60)) || LABEL[k];
    D.ORG = { id: str(p.id, 40), name: str(o.name, 40), full: str(o.full, 80), logo: /^data:image\/(png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+\/=]+$/.test(o.logo || '') ? o.logo : '' };
    D.PAST = p.past || {}; D.FB = p.fb || {}; D.WORDS = Array.isArray(p.words) ? p.words : []; D.BLOCK = F.block = blockOf(p.words); D.CLUES = p.clues || {};
    TS.setup.at = +p.at || 0; TS.setup.on = !!p.v; TS.setup.pack = p.v ? p : null;
  }
  /* "Acme travel requests", or "Travel requests" when there is no company name */
  function named(s) { return D.ORG.name ? D.ORG.name + ' ' + s : s.charAt(0).toUpperCase() + s.slice(1); }

  /* ---------- locking ---------- */
  function b64(u8) { var s = '', i; for (i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return root.btoa(s); }
  function bytes(t) { var s = root.atob(t), u = new Uint8Array(s.length), i; for (i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
  function web(t) { return t.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function newKey() { return web(b64(root.crypto.getRandomValues(new Uint8Array(32)))); }
  function keyOf(k) { return root.crypto.subtle.importKey('raw', bytes(k.replace(/-/g, '+').replace(/_/g, '/')), 'AES-GCM', false, ['encrypt', 'decrypt']); }
  function how(iv) { return { name: 'AES-GCM', iv: iv, additionalData: new TextEncoder().encode(NAME) }; }
  async function lock(p, key) {
    var iv = root.crypto.getRandomValues(new Uint8Array(12)), data = await root.crypto.subtle.encrypt(how(iv), await keyOf(key), new TextEncoder().encode(JSON.stringify(p)));
    return { about: 'A locked company setup for Travel Scanner. It opens only with the staff link.', v: 1, iv: b64(iv), data: b64(new Uint8Array(data)) };
  }
  async function unlock(f, key) {
    if (!f || typeof f !== 'object' || f.v !== 1 || typeof f.iv !== 'string' || typeof f.data !== 'string') throw { code: 'file' };
    var t; try { t = await root.crypto.subtle.decrypt(how(bytes(f.iv)), await keyOf(key), bytes(f.data)); } catch (e) { throw { code: 'key' }; }
    return JSON.parse(new TextDecoder().decode(t));
  }

  /* ---------- the staff link ---------- */
  /* finds the key in a link, a page address or a pasted message. Outlook and Teams wrap links, so look inside those too */
  /* copying from an email or a PDF can break the link over a few lines, so gaps inside it are fine */
  var GAP = '[\\s\\u00ad\\u200b-\\u200d\\u2060\\ufeff]*', WHOLE = /[#&?]k=([\w-]{43})(?![\w-])/, SPLIT = new RegExp('[#&?]k=' + GAP + '((?:[\\w-]' + GAP + '){42}[\\w-])(?![\\w-])'), HR = new RegExp('^(?:\\S*?|' + GAP + ')[&?]hr=1(?!\\d)');
  function readLink(t) {
    t = String(t == null ? '' : t);
    for (var i = 0; i < 4; i++) {
      var m = WHOLE.exec(t) || SPLIT.exec(t); if (m && m[1].split(/[^\w-]+/).length < 5) return { key: m[1].replace(/[^\w-]+/g, ''), hr: HR.test(t.slice(m.index + m[0].length)) };
      var d; try { d = decodeURIComponent(t); } catch (e) { d = t.replace(/%([0-7][0-9a-f])/gi, function (x, h) { return String.fromCharCode(parseInt(h, 16)); }); } if (d === t) break; t = d;
    }
    return null;
  }
  function link(at, key, hr) { return String(at).split('#')[0].split('?')[0].replace(/index\.html$/, '') + '#k=' + key + (hr ? '&hr=1' : ''); }

  TS.setup = { on: false, at: 0, pack: null, apply: apply, named: named, newKey: newKey, lock: lock, unlock: unlock, readLink: readLink, link: link, clone: clone };
  D.FB = {}; D.BLOCK = F.block = null; D.CLUES = {};
  if (typeof module !== 'undefined' && module.exports) module.exports = TS.setup;
})(typeof window !== 'undefined' ? window : globalThis);
