/* Travel Scanner: small helpers. Escaping, icons, in-place page updates, messages, tooltips. */
(function (root) {
  'use strict';
  var TS = root.TS = root.TS || {}, doc = document;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function safeUrl(u) { u = String(u || '').trim(); return /^https:\/\/[^\s"'<>]+$/i.test(u) ? u : ''; }
  function money(n) { n = Math.round(+n || 0); return (n < 0 ? '-' : '') + 'S$' + Math.abs(n).toLocaleString('en-SG'); }
  function short(n) { n = +n || 0; return n >= 1e6 ? 'S$' + (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? 'S$' + Math.round(n / 1e3) + 'K' : money(n); }
  function foreign(sgd, cur, fx) {
    if (!cur || cur === 'SGD' || !fx[cur]) return money(sgd);
    var v = sgd / fx[cur];
    try { return new Intl.NumberFormat('en-SG', { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format(v); } catch (e) { return cur + ' ' + Math.round(v).toLocaleString('en-SG'); }
  }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); }
  function listing(a) { return a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }

  var I = {
    brand: '<circle cx="12" cy="12" r="10.200"/><path fill="currentColor" stroke="none" transform="translate(11.900 12.100) rotate(45) scale(.235)" d="M0-31C2.900-27 3.700-21.500 3.700-15.500v7L29 9.500v4.800L3.700 6.800 3.100 20.500l7.700 5.800V30L0 27.300-10.800 30v-3.700l7.700-5.800L-3.700 6.800-29 14.300V9.500L-3.700-8.500v-7C-3.700-21.500-2.900-27 0-31z"/>',
    share: '<path d="M12 3.500v11M8 7.200l4-3.700 4 3.700M6.500 11H6a1.500 1.500 0 0 0-1.500 1.500V19A1.500 1.500 0 0 0 6 20.500h12a1.500 1.500 0 0 0 1.500-1.500v-6.500A1.500 1.500 0 0 0 18 11h-.500"/>', phone: '<rect x="6.500" y="2.500" width="11" height="19" rx="2.500"/><path d="M10.500 18.500h3"/>', link: '<path d="M10 14a4 4 0 0 0 5.700 0l3-3A4 4 0 0 0 13 5.300l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3A4 4 0 0 0 11 18.700l1-1"/>', key: '<circle cx="8" cy="15.800" r="4.500"/><path d="M11.300 12.500 20.500 3.300M15.800 8l3.200 3.200M12.900 10.900l1.900 1.900"/>', eye: '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="3"/>', lock: '<rect x="5" y="10.500" width="14" height="10" rx="2.500"/><path d="M8 10.500V7.500a4 4 0 0 1 8 0v3"/>', file: '<path d="M13.500 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.500zM13.500 3v5.500H19M8.500 13h7M8.500 16.500h7M12 13v3.500"/>', inbox: '<path d="M12 3.500v9M8.500 9.200l3.500 3.300 3.500-3.300M4 14v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4M4 14h4l1.500 2.500h5L16 14h4"/>',
    plane: '<path d="M17.8 19.2 16 11l3.500-3.500C21 6 21.500 4 21 3c-1-.500-3 0-4.500 1.500L13 8 4.800 6.200c-.500-.100-.900.100-1.100.500l-.300.500c-.200.500-.100 1 .300 1.300L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.500 5.300c.300.400.800.500 1.300.300l.500-.200c.400-.300.600-.700.500-1.200z"/>',
    car: '<path d="M5 17H3.500A1 1 0 0 1 2.500 16v-3.500L5 7.200A2 2 0 0 1 6.800 6h8.100a2 2 0 0 1 1.700.900L19.500 11l1.400.700a1.500 1.500 0 0 1 .600 1.300v3a1 1 0 0 1-1 1H19M9.500 17h5"/><circle cx="7.200" cy="17" r="2"/><circle cx="16.800" cy="17" r="2"/><path d="M4 11.500h15"/>',
    train: '<rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 11h14M8 21l2-4M16 21l-2-4M9 14.200h.010M15 14.200h.010"/>',
    bed: '<path d="M3 19v-7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v7M3 16h18M6.500 10V7.500A1.500 1.500 0 0 1 8 6h8a1.500 1.500 0 0 1 1.500 1.500V10"/>',
    metro: '<circle cx="12" cy="12" r="9"/><path d="M8 16V8.500l4 5 4-5V16"/>',
    ticket: '<path d="M3 9.500a2.600 2.600 0 0 1 0 5V17a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-2.500a2.600 2.600 0 0 1 0-5V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2zM14 5v2.500M14 10.800v2.400M14 16.500V19"/>',
    wallet: '<path d="M19 8V6a2 2 0 0 0-2-2H5.500a2 2 0 0 0 0 4H19a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5.500a2 2 0 0 1-2-2V6"/><path d="M16.500 14h.010"/>',
    umbrella: '<path d="M12 3v1M3 13a9 9 0 0 1 18 0zM12 13v5.500a2.200 2.200 0 0 1-4.400 0"/>',
    chip: '<rect x="6" y="6" width="12" height="12" rx="2.500"/><path d="M10 10h4v4h-4zM9.500 3v3M14.500 3v3M9.500 18v3M14.500 18v3M3 9.500h3M3 14.500h3M18 9.500h3M18 14.500h3"/>',
    clapper: '<path d="M4 11h16v7.500a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 18.500zM4 11l-.700-2.800a1.400 1.400 0 0 1 1-1.700l12.900-3.200a1.400 1.400 0 0 1 1.700 1l.700 2.700zM8.500 5.500l2.600 3.800M13.300 4.300l2.600 3.800"/>',
    headset: '<path d="M4 9.500A3 3 0 0 1 7 6.500h10a3 3 0 0 1 3 3v5a3 3 0 0 1-3 3h-1.500a3 3 0 0 1-2.300-1.100l-.500-.600a.900.900 0 0 0-1.400 0l-.500.600a3 3 0 0 1-2.300 1.100H7a3 3 0 0 1-3-3zM4 11H2.500M20 11h1.500"/>',
    stage: '<path d="M12 2.500V5M8.500 5h7l2 5.500h-11zM7 13.500 4 21M17 13.500 20 21M12 13.500V21"/>',
    people: '<circle cx="9" cy="8" r="3.300"/><path d="M3 20c0-3.300 2.700-5.500 6-5.500s6 2.200 6 5.500M16 4.900a3.300 3.300 0 0 1 0 6.200M17.500 14.900c2.100.700 3.500 2.500 3.500 5.100"/>',
    shield: '<path d="M12 3l7.500 2.600v5.600c0 4.600-3 8-7.500 9.800-4.500-1.800-7.500-5.200-7.500-9.800V5.600z"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3M9 21h6"/>',
    megaphone: '<path d="M3 10v4a1.500 1.500 0 0 0 1.500 1.500H7L18 20V4L7 8.500H4.500A1.500 1.500 0 0 0 3 10zM8 15.500 9.300 20h2.700M21 10v4"/>',
    spark: '<path d="M12 3l1.900 5.600a2 2 0 0 0 1.300 1.300L21 12l-5.800 2.100a2 2 0 0 0-1.300 1.300L12 21l-1.900-5.600a2 2 0 0 0-1.300-1.300L3 12l5.800-2.100a2 2 0 0 0 1.300-1.300z"/>',
    pen: '<path d="M4 20l1.200-4.700L16.400 4.100a2 2 0 0 1 2.900 0l.600.600a2 2 0 0 1 0 2.900L8.700 18.800zM14.300 6.200l3.500 3.500"/>',
    calendar: '<rect x="4" y="5" width="16" height="16" rx="2.500"/><path d="M4 10h16M8 3v4M16 3v4"/>',
    camera: '<rect x="3" y="7" width="12" height="11" rx="2.500"/><path d="M15 11.500 21 8v9l-6-3.500"/>',
    coins: '<circle cx="9" cy="9" r="5.500"/><path d="M15 7.300a5.500 5.500 0 1 1-7.700 7.700"/>',
    handshake: '<rect x="3" y="8" width="18" height="12" rx="2.500"/><path d="M9 8V6.500A1.500 1.500 0 0 1 10.500 5h3A1.500 1.500 0 0 1 15 6.500V8M3 13.500h18"/>',
    chat: '<path d="M4.500 4.500h15A1.500 1.500 0 0 1 21 6v9a1.500 1.500 0 0 1-1.500 1.500H12l-5 4v-4H4.500A1.500 1.500 0 0 1 3 15V6a1.500 1.500 0 0 1 1.500-1.500z"/>',
    server: '<rect x="4" y="4" width="16" height="7" rx="2"/><rect x="4" y="13" width="16" height="7" rx="2"/><path d="M8 7.500h.010M8 16.500h.010M12 7.500h4M12 16.500h4"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="M15.800 8.200l-2.200 5.400-5.400 2.200 2.200-5.400z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20.500 20.500 16 16"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
    down: '<path d="m6 9.500 6 6 6-6"/>', more: '<path d="M12 19V5.500M6 11.500l6-6 6 6"/>', less: '<path d="M12 5v13.500M6 12.500l6 6 6-6"/>', back: '<path d="M19 12H5M11 6l-6 6 6 6"/>', up: '<path d="m6 14.500 6-6 6 6"/>',
    list: '<path d="M10 6.500h10M10 12h10M10 17.500h10"/><path d="M4 6.500l1 1 1.800-2M4 12l1 1 1.800-2M4 17.500l1 1 1.800-2"/>', grip: '<path d="M9 6h.010M15 6h.010M9 12h.010M15 12h.010M9 18h.010M15 18h.010" stroke-width="2.800"/>', copy: '<rect x="8.500" y="8.500" width="11.500" height="11.500" rx="2.500"/><path d="M15.500 5.500V5A1.500 1.500 0 0 0 14 3.500H5A1.500 1.500 0 0 0 3.500 5v9A1.500 1.500 0 0 0 5 15.500h.500"/>',
    save: '<path d="M6.500 4h11v16L12 15.800 6.500 20z"/>', compare: '<rect x="3.500" y="5" width="7" height="14" rx="2"/><rect x="13.500" y="5" width="7" height="14" rx="2"/>',
    out: '<path d="M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5.200l3.300 2"/>', alert: '<path d="M12 4 2.800 20h18.400zM12 10v4.500M12 17.200h.010"/>',
    sliders: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.500"/><circle cx="8" cy="17" r="2.500"/>',
    download: '<path d="M12 4v11M7 10.500l5 5 5-5M4 20h16"/>', table: '<rect x="3.500" y="4.500" width="17" height="15" rx="2.500"/><path d="M3.500 10h17M3.500 15h17M10 10v9.500"/>',
    trash: '<path d="M4 7h16M9 7V4.500h6V7M6.500 7l1 13h9l1-13"/>', globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.500 2.600 3.800 5.600 3.800 9s-1.300 6.400-3.800 9c-2.500-2.600-3.800-5.600-3.800-9s1.300-6.400 3.800-9z"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.500M12 7.800h.010"/>', pin: '<path d="M12 21s7-6.200 7-11.500a7 7 0 0 0-14 0C5 14.800 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.500"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14.300-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14.300 4L20 15M20 20v-5h-5"/>', send: '<path d="M21 3 10.500 13.500M21 3l-6.500 18-4-7.500L3 9.500z"/>',
    home: '<path d="M4 11l8-7 8 7v8a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 19z"/>', moon: '<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z"/>',
    layers: '<path d="M12 3.500 3 8.500l9 5 9-5zM3 13l9 5 9-5"/>', gift: '<path d="M4 12h16v8H4zM3 8h18v4H3zM12 8v12M12 8c-2.500 0-4.500-.800-4.500-2.500S9 3.500 10 4.500 12 8 12 8zM12 8c2.500 0 4.500-.800 4.500-2.500S15 3.500 14 4.500 12 8 12 8z"/>',
    hist: '<path d="M3.500 12a8.500 8.500 0 1 0 2.700-6.200L3.500 8.300M3.500 4v4.300h4.300M12 7.500V12l3 1.800"/>', sort: '<path d="M4 7h11M4 12h8M4 17h5M18 6v12M15 15.200l3 3 3-3"/>', star: '<path d="M12 3.600l2.600 5.300 5.800.800-4.200 4.100 1 5.800-5.200-2.700-5.200 2.700 1-5.800-4.200-4.100 5.800-.800z"/>', walk: '<circle cx="13" cy="4.500" r="1.700"/><path d="M12.500 8.500 10 13l3 2.500V21M10 13l-1.500 4L6 20.500M12.500 8.500l3 3 2.500.500M12.500 8.500 9 10l-1 3"/>', land: '<path d="M3 20h18M20 14.500l-15.500-4.200-1.500-5 1.800.500 1.200 2 3.600 1L9 3.500l2 .500 4 6.200 4 1.100a1.700 1.700 0 0 1 1 3.200z"/>', flag: '<path d="M5 21V4M5 4.800c4-2 7 2 11 .200V13c-4 1.800-7-2.200-11-.200"/>',
    pause: '<path d="M9 6v12M15 6v12"/>', tag: '<path d="M4 4h7.500L20 12.500 12.500 20 4 11.500zM8 8h.010"/>', chart: '<path d="M4 20h16M7 16v-5M12 16V6M17 16v-8"/>'
  };
  function icon(n, c) { return '<svg class="i' + (c ? ' ' + c : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (I[n] || I.info) + '</svg>'; }

  /* five stars filled to the given average, drawn as one picture */
  var STARS = [0, 1, 2, 3, 4].map(function (n) {
    var d = ''; for (var k = 0; k < 10; k++) { var a = (36 * k - 90) * Math.PI / 180, q = k % 2 ? 4.7 : 9.6; d += (k ? 'L' : 'M') + (12 + 24 * n + q * Math.cos(a)).toFixed(1) + ' ' + (12.8 + q * Math.sin(a)).toFixed(1); } return d + 'z';
  }).join('');
  function stars(v) { var f = Math.floor(v), w = 24 * f + (v > f ? 2.9 + 18.2 * (v - f) : 0); return '<svg class="sts" viewBox="0 0 120 24" role="img" aria-label="' + (+v).toFixed(1).replace('.0', '') + ' of 5"><path d="' + STARS + '"/><svg width="' + w.toFixed(1) + '" height="24"><path d="' + STARS + '"/></svg></svg>'; }

  /* ---------- update the page in place, so focus, typing and scroll positions survive ---------- */
  function keyOf(n) { return n.nodeType === 1 ? (n.getAttribute('data-k') || n.id || '') : ''; }
  function syncAttrs(a, b) {
    var i, at = b.attributes, old = a.attributes;
    for (i = 0; i < at.length; i++) if (a.getAttribute(at[i].name) !== at[i].value) a.setAttribute(at[i].name, at[i].value);
    for (i = old.length - 1; i >= 0; i--) if (!b.hasAttribute(old[i].name)) a.removeAttribute(old[i].name);
  }
  function patch(a, b) {
    if (a.nodeType === 3) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
    if (a.nodeType !== 1) return;
    var was = a.getAttribute('value'); syncAttrs(a, b);
    var live = doc.activeElement === a, tag = a.nodeName;
    if (tag === 'INPUT') {
      if (a.type === 'checkbox' || a.type === 'radio') a.checked = b.hasAttribute('checked');
      else if (!live && was !== b.getAttribute('value') && a.value !== (b.getAttribute('value') || '')) a.value = b.getAttribute('value') || ''; // keep what someone is part-way through typing
      return;
    }
    if (tag === 'TEXTAREA') { if (!live && a.value !== b.value) a.value = b.value; return; }
    sync(a, b);
    if (tag === 'SELECT' && !live) { var s = b.querySelector('option[selected]'); if (s) a.value = s.value; }
  }
  function sync(a, b) {
    var keyed = {}, want = {}, n, cur = a.firstChild, next = Array.prototype.slice.call(b.childNodes);
    next.forEach(function (x) { want[keyOf(x)] = 1; });
    for (n = a.firstChild; n; n = n.nextSibling) { var k0 = keyOf(n); if (k0) keyed[k0] = n; }
    next.forEach(function (nb) {
      var k = keyOf(nb), na = null, c;
      if (k) na = keyed[k] || null;
      else { c = cur; while (c && keyOf(c)) c = c.nextSibling; if (c && c.nodeType === nb.nodeType && c.nodeName === nb.nodeName) na = c; }
      if (na && na.nodeName === nb.nodeName) {
        while (cur && cur !== na && keyOf(cur) && !want[keyOf(cur)]) { var gone = cur; cur = cur.nextSibling; a.removeChild(gone); } // clear what is leaving first: a part that is moved loses its focus
        if (na === cur) cur = cur.nextSibling; else a.insertBefore(na, cur);
        patch(na, nb);
      } else a.insertBefore(nb, cur);
    });
    while (cur) { var nx = cur.nextSibling; a.removeChild(cur); cur = nx; }
  }
  function render(el, html) { var t = doc.createElement('template'); t.innerHTML = html; sync(el, t.content); }

  /* ---------- messages ---------- */
  var toastT;
  /* a short message, with one thing to do about it when there is one */
  function toast(msg, act, label) {
    var el = doc.getElementById('toast'); if (!el) return;
    el.textContent = msg; if (act) { var b = doc.createElement('button'); b.type = 'button'; b.setAttribute('data-act', act); b.textContent = label; el.appendChild(b); }
    el.classList.toggle('do', !!act); el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(hush, act ? 8000 : Math.max(3600, msg.length * 65)); // long enough to read
  }
  function hush() { var el = doc.getElementById('toast'); if (el) el.classList.remove('on'); }
  /* put a text on the clipboard. Some browsers only allow the older way */
  async function copy(t) {
    try { await root.navigator.clipboard.writeText(t); return true; } catch (e) { /* the older way */ }
    var a = doc.createElement('textarea'), ok = false; a.value = t; a.style.cssText = 'position:fixed;opacity:0'; (doc.querySelector('dialog[open]') || doc.body).appendChild(a); a.select(); try { ok = doc.execCommand('copy'); } catch (x) { ok = false; } a.remove(); return ok;
  }

  /* ---------- tooltips on charts: data-tip="value|label" ---------- */
  var tip;
  function placeTip(t, x, y) {
    if (!tip) { tip = doc.createElement('div'); tip.className = 'tip'; tip.setAttribute('role', 'presentation'); doc.body.appendChild(tip); }
    var p = t.getAttribute('data-tip').split('|'), b = doc.createElement('b'); b.textContent = p[0]; tip.textContent = ''; tip.appendChild(b); tip.appendChild(doc.createTextNode(p.slice(1).join('\n')));
    tip.classList.add('on'); var r = tip.getBoundingClientRect();
    tip.style.left = Math.max(8, Math.min(root.innerWidth - r.width - 8, x - r.width / 2)) + 'px'; tip.style.top = (y - r.height - 14 < 8 ? y + 20 : y - r.height - 14) + 'px';
  }
  function hideTip() { if (tip) tip.classList.remove('on'); }
  doc.addEventListener('pointermove', function (e) { var t = e.target.closest && e.target.closest('[data-tip]'); if (t) placeTip(t, e.clientX, e.clientY); else hideTip(); }, { passive: true });
  doc.addEventListener('focusin', function (e) { var t = e.target.closest && e.target.closest('[data-tip]'); if (t && !(t.tagName === 'BUTTON' && !t.matches(':focus-visible'))) { // a button does its work on a tap, so its hint is only for the keyboard and the mouse
      var r = t.getBoundingClientRect(); placeTip(t, r.left + r.width / 2, r.top); } else hideTip(); });
  doc.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('button[data-tip]')) hideTip(); }); doc.addEventListener('focusout', hideTip); root.addEventListener('scroll', hideTip, { passive: true });

  TS.ui = { esc: esc, safeUrl: safeUrl, money: money, short: short, foreign: foreign, plural: plural, listing: listing, icon: icon, stars: stars, render: render, toast: toast, hush: hush, copy: copy };
})(window);
