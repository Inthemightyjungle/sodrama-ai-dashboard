/* Travel Scanner: "Show me the itinerary". Pick a flight, a landing day and a hotel, and see what each choice does to the cost and the day. */
(function (root) {
  'use strict';
  var TS = root.TS, D = TS.data, C = TS.cost, U = TS.ui, A = TS.app, doc = document, st = TS.st;
  var esc = U.esc, icon = U.icon, plural = U.plural, money = U.money;
  var WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  /* the day, in minutes */
  var LEAVE = 150, GATE = 180, HOMEWARD = 75, OPEN = 540, SHUT = 1050, BED = 1350, WAKE = 450, CHECKIN = 840;

  /* ---------- maps load one at a time, when a trip needs one ---------- */
  var MAP = {};
  TS.mapIn = function (k, o) { MAP[k] = o; A.paint(); };
  function load(k) {
    if (!k || MAP[k]) return; if (D.VENUE[k] && D.VENUE[k][4] === 0) { MAP[k] = 'none'; return; } MAP[k] = 'wait'; var s = doc.createElement('script');
    s.src = 'map/' + k + '.js'; s.onerror = function () { MAP[k] = 'none'; A.paint(); }; doc.head.appendChild(s);
  }
  function start(e) { st.plan = { id: e && e.id, last: null, prev: null }; var v = e && C.venueOf(e); if (v) load(v.key); }

  /* ---------- a dotted world: for each 3 degrees of latitude, where the land is ---------- */
  var LAND = { 75: '-120-80 -60-20 55 66 88 112 138 148', 72: '-157-155 -125-105 -95-75 -55-23 68 76 80 130', 69: '-165-141 -141-82 -75-67 -51-25 15 60 66 180', 66: '-166-86 -73-62 -53-35 -24-14 12 180', 63: '-164-91 -72-64 -51-42 8 18 21 179', 60: '-165-141 -141-95 -78-65 -45-43 5 17 21 153 160 170', 57: '-158-152 -136-130 -130-92 -77-62 -6-2 8 17 21 138 156 163', 54: '-130-82 -79-57 -10-6 -3 0 9 137 142 143 155 160', 51: '-128-80 -79-55 -10-8 -5 1 3 140 142 143', 48: '-124-65 -59-54 -4 140 142 143', 45: '-124-61 -1 12 15 30 37 47 51 136 142 143', 42: '-124-71 -9 3 9 9 12 15 19 28 41 49 52 131 140 143', 39: '-123-75 -9 0 9 9 16 17 20 23 26 49 53 118 121 122 125 128 140 141', 36: '-121-76 -6-2 -1 11 28 120 126 129 133 140', 33: '-117-79 -8 11 12 12 21 23 35 120 130 132', 30: '-115-113 -111-90 -85-81 -10 32 35 48 50 122', 27: '-114-112 -110-97 -82-80 -13 34 36 50 53 120', 24: '-112-110 -107-98 -83-78 -16 35 38 57 67 89 90 118 121 121', 21: '-105-97 -90-87 -77-75 -157-157 -17 37 40 59 70 87 92 108 110 110', 18: '-103-94 -91-88 -74-68 -16 38 42 57 73 84 95 106 109 110 120 122', 15: '-93-83 -17 39 43 51 74 80 95 109 120 121', 12: '-87-84 -72-72 -16 51 75 80 99 99 102 109 122 125', 9: '-84-78 -76-60 -13 50 77 78 80 81 99 99 105 106 118 118 123 126', 6: '-77-52 -10 48 80 82 100 103 116 118 124 126', 3: '-78-51 10 46 97 100 102 103 112 118', 0: '-80-50 10 42 100 103 109 117 120 120 128 128', '-3': '-80-40 10 40 102 106 111 116 119 122 132 142', '-6': '-81-35 12 39 106 109 139 147', '-9': '-79-35 13 39 113 116 124 127 142 148', '-12': '-77-38 13 40 49 49 131 136 142 143', '-15': '-76-39 12 40 47 50 124 136 142 145', '-18': '-71-40 12 37 44 49 122 146', '-21': '-70-41 13 35 44 48 115 149', '-24': '-70-46 14 35 44 47 113 151', '-27': '-71-48 15 33 114 153', '-30': '-71-50 17 31 115 153', '-33': '-71-53 18 28 116 123 134 136 138 152', '-36': '-73-57 137 150 174 175', '-39': '-73-62 144 146 174 178', '-42': '-74-64 145 148 171 174', '-45': '-74-67 167 171', '-48': '-75-66', '-51': '-74-69', '-54': '-72-65' };
  Object.keys(LAND).forEach(function (k) { LAND[k] = (LAND[k].match(/-?\d+/g) || []).map(Number); });
  var AT = { SIN: [1.36, 104], 'Hong Kong': [22.3, 114], Shenzhen: [22.6, 113.8], Guangzhou: [23.4, 113.3], 'Kuala Lumpur': [2.7, 101.7], Haikou: [19.9, 110.5], Brunei: [4.9, 114.9], Taipei: [25.1, 121.2], Tokyo: [35.7, 140], Seoul: [37.5, 126.5], Shanghai: [31.1, 121.8], 'Ho Chi Minh City': [10.8, 106.7], Manila: [14.5, 121], Doha: [25.3, 51.6], Bahrain: [26.3, 50.6], Delhi: [28.6, 77.1], Istanbul: [41.3, 28.7], Muscat: [23.6, 58.3], 'Abu Dhabi': [24.4, 54.6], Beijing: [40, 116.5], Jeddah: [21.7, 39.2], Helsinki: [60.3, 25], Frankfurt: [50, 8.6], Riyadh: [24.9, 46.7], Dubai: [25.2, 55.4], Paris: [49, 2.5], Zurich: [47.5, 8.6], 'Los Angeles': [33.9, -118.4], 'San Francisco': [37.6, -122.4], Vancouver: [49.2, -123.2], London: [51.5, -.4], Seattle: [47.4, -122.3], Atlanta: [33.6, -84.4], Toronto: [43.7, -79.6], Dallas: [32.9, -97] };
  var DEST = { PVG: [31.1, 121.8], HGH: [30.2, 120.4], PEK: [40, 116.5], SZX: [22.6, 113.8], CAN: [23.4, 113.3], HKG: [22.3, 114], TPE: [25.1, 121.2], TYO: [35.7, 140], KIX: [34.4, 135.2], ICN: [37.5, 126.5], PUS: [35.2, 129], BKK: [13.7, 100.7], KUL: [2.7, 101.7], CGK: [-6.1, 106.7], SYD: [-33.9, 151.2], MEL: [-37.7, 144.8], DXB: [25.2, 55.4], LON: [51.5, -.4], AMS: [52.3, 4.8], BRU: [50.9, 4.5], PAR: [49, 2.5], BER: [52.4, 13.5], FRA: [50, 8.6], NCE: [43.7, 7.2], BCN: [41.3, 2.1], LIS: [38.8, -9.1], LAS: [36.1, -115.2], LAX: [33.9, -118.4], SFO: [37.6, -122.4], SEA: [47.4, -122.3], CHI: [42, -87.9], NYC: [40.6, -73.8], AUS: [30.2, -97.7], ORL: [28.4, -81.3], MSY: [30, -90.3] };
  function world(e, p) {
    var to = DEST[C.geo(e).iata]; if (!to) return ''; var f = p.fl || {}, small = root.innerWidth < 640, W = 1000, H = small ? 620 : 400, vias = String(f.via || '').split(', ').map(function (x) { return AT[x] && { n: x, a: AT[x] }; }).filter(Boolean);
    var west = vias.length && vias[0].a[1] < 90 && vias[0].a[1] > -30, turn = function (l) { return to[1] < -30 && !west && l < 0 ? l + 360 : l; };
    var pts = [{ n: 'Singapore', a: AT.SIN }].concat(vias, [{ n: e.city, a: to }]).map(function (q) { return { n: q.n, la: q.a[0], lo: turn(q.a[1]) }; });
    var los = pts.map(function (q) { return q.lo; }), las = pts.map(function (q) { return q.la; }), l0 = Math.min.apply(null, los), l1 = Math.max.apply(null, los), b0 = Math.min.apply(null, las), b1 = Math.max.apply(null, las), Y = 1.12;
    var room = small ? .8 : .5, span = Math.max(100, (l1 - l0) + 44, (b1 - b0) * Y * W / (H * room)), k = W / span, cx = (l0 + l1) / 2, cy = (b0 + b1) / 2 - (small ? 0 : H * .12 / (Y * k));
    var X = function (lo) { return (lo - cx) * k + W / 2; }, Yp = function (la) { return H / 2 - (la - cy) * Y * k; }, dots = '', la, i, lo;
    for (la = 75; la >= -54; la -= 3) {
      var y = Yp(la); if (y < -4 || y > H + 4) continue; var L = LAND[la] || [];
      for (lo = Math.floor((cx - span / 2) / 3) * 3; lo <= cx + span / 2 + 3; lo += 3) { var w = ((lo + 180) % 360 + 360) % 360 - 180, on = false; for (i = 0; i < L.length && !on; i += 2) on = w >= L[i] - 1 && w <= L[i + 1] + 1; if (on) dots += 'M' + X(lo).toFixed(0) + ' ' + y.toFixed(0) + 'h0'; }
    }
    var P = pts.map(function (q) { return { n: q.n, x: X(q.lo), y: Yp(q.la) }; }), arc = function (list, up) {
      var s = 'M' + list[0].x.toFixed(1) + ' ' + list[0].y.toFixed(1);
      for (var j = 1; j < list.length; j++) { var a = list[j - 1], b = list[j], dx = b.x - a.x, dy = b.y - a.y, len = Math.sqrt(dx * dx + dy * dy) || 1, bend = up * Math.min(95, len * .24), nx = -dy / len, ny = dx / len; if (ny > 0) { nx = -nx; ny = -ny; } if (Math.abs(ny) < .25) nx = -Math.abs(nx), ny = -Math.abs(ny); s += 'Q' + ((a.x + b.x) / 2 + nx * bend).toFixed(1) + ' ' + ((a.y + b.y) / 2 + ny * bend).toFixed(1) + ' ' + b.x.toFixed(1) + ' ' + b.y.toFixed(1); }
      return s;
    };
    var out = arc(P, 1), back = arc(P.slice().reverse(), -.55), sig = (f.id || '') + '-' + (f.via || '');
    return '<svg class="world" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true" data-k="w-' + esc(e.id + sig) + '"><path class="dots" style="stroke-width:' + (k * 1.4).toFixed(1) + '" d="' + dots + '"/><path class="arc back" d="' + back + '"/><path class="arc out" pathLength="1" d="' + out + '"/>'
      + P.map(function (q, n) { var end = n === 0 || n === P.length - 1, right = q.x > W * .72, by = P[P.length - 1], quiet = !end && Math.abs(q.x - by.x) + Math.abs(q.y - by.y) < 130; return '<g class="stop' + (end ? ' end' : '') + '"><circle cx="' + q.x.toFixed(1) + '" cy="' + q.y.toFixed(1) + '" r="' + (end ? 9 : 6) + '"/><text x="' + (q.x + (right ? -18 : 18)).toFixed(1) + '" y="' + (q.y + 7 + (n === 0 ? 14 : -8)).toFixed(1) + '"' + (right ? ' text-anchor="end"' : '') + '>' + (quiet ? '' : esc(q.n)) + '</text></g>'; }).join('')
      + '<g class="jetp" style="offset-path:path(\'' + out + '\')"><path d="M-15 0c6-2.600 12-3.600 18-3.600L-3-14h5l10 10.600c5 .200 8 1.400 9 3.400-1 2-4 3.200-9 3.400L2 14h-5l6-10.400C-3 3.600-9 2.600-15 0zM-15 0l-4-6h3.500l4.500 5M-15 0l-4 6h3.500l4.500-5"/></g></svg>';
  }

  /* ---------- the hours ---------- */
  function ride(p) { var l = p.lines.filter(function (x) { return x.key === 'loc'; })[0], c = l && l.pick; return c && c.min != null ? c.min : p.hotel && p.hotel.min != null ? p.hotel.min : 20; }
  function facts(e, p) {
    var s = p.sc, v = C.venueOf(e), go = v ? C.XFER[v.area] || 45 : 45, wait = p.long ? 70 : 50, r = ride(p), inn = s.landMin + wait + go;
    var o = { go: go, wait: wait, ride: r, inn: inn, door: LEAVE + s.dur + wait + go, first: OPEN, last: SHUT };
    if (s.arr === 0) o.first = Math.max(OPEN, Math.ceil((inn + 30 + r) / 5) * 5);
    if (s.post === 0) o.last = Math.min(SHUT, Math.floor((s.rdep - GATE - go) / 5) * 5);
    o.lost = Math.max(0, Math.min(SHUT, o.first) - OPEN) + Math.max(0, SHUT - Math.max(OPEN, o.last));
    o.rest = s.arr === 0 ? 0 : s.arr * 1440 + (OPEN - r - 45) - inn; // hotel door to the first morning
    return o;
  }
  /* every block of the trip, split into days */
  function dayRows(e, p) {
    var s = p.sc, f = facts(e, p), rows = {}, order = [], city = e.city, tzDiff = C.offset(s.tz, s.land) !== 480, one = s.out === s.land && s.landMin > s.dep && Math.abs(C.offset(s.tz, s.land) - 480) < 300;
    var put = function (date, z, a, b, kind, label, tip) {
      if (b <= a) return; if (a < 0) { put(C.addDays(date, -1), z, a + 1440, Math.min(b, 0) + 1440, kind, label, tip); a = 0; if (b <= 0) return; }
      if (b > 1440) { put(C.addDays(date, 1), z, Math.max(a, 1440) - 1440, b - 1440, kind, label, tip); b = 1440; if (a >= 1440) return; }
      var k = date + z; if (!rows[k]) { rows[k] = { date: date, z: z, b: [] }; order.push(k); } rows[k].b.push({ a: a, b: b, kind: kind, label: label, tip: tip });
    };
    var hh = C.clock, sg = one ? 'l' : 'a', i, day;
    /* out */
    put(s.out, sg, s.dep - LEAVE, s.dep - LEAVE + 30, 'cab', 'Cab', 'Leave home|' + hh(s.dep - LEAVE)); put(s.out, sg, s.dep - LEAVE + 30, s.dep, 'air', 'Changi', 'At Changi Airport|' + hh(s.dep - LEAVE + 30) + ' to ' + hh(s.dep));
    var ft = 'Fly to ' + city + '|' + hh(s.dep) + ' Singapore time\nLands ' + hh(s.landMin) + ' ' + city + ' time\n' + C.span(s.dur);
    if (one) put(s.out, 'l', s.dep, s.landMin, 'fly', C.span(s.dur), ft);
    else { put(s.out, sg, s.dep, Math.min(1440, s.dep + s.dur), 'fly', C.span(s.dur), ft); var rem = s.dep + s.dur - 1440; if (rem > 0) put(s.land, 'l', Math.max(s.land === s.out ? -9999 : 0, s.landMin - rem), s.landMin, 'fly', 'In the air', ft); }
    put(s.land, 'l', s.landMin, s.landMin + f.wait, 'air', 'Airport', 'Passport and bags|About ' + f.wait + ' min'); put(s.land, 'l', s.landMin + f.wait, f.inn, 'cab', 'Cab', 'Cab to the hotel|About ' + f.go + ' min');
    /* the first day on the ground */
    if (s.early && s.arr > 0) { if (s.room) put(s.land, 'l', f.inn, Math.max(f.inn + 180, 780), 'bed', 'Rest', 'Room is ready when you land|Rest until lunch'); else if (f.inn < CHECKIN) put(s.land, 'l', f.inn, CHECKIN, 'wait', 'Wait for room', 'Leave your bags at the hotel|Rooms usually open at 14:00'); }
    /* nights */
    var lastNight = C.daysBetween(s.land, s.back) - (s.rdep < 300 ? 1 : 0), leave = s.rdep - GATE - f.go;
    for (i = 0; i < lastNight; i++) { day = C.addDays(s.land, i); var from = i === 0 ? Math.max(BED, f.inn) : BED, to = 1440 + WAKE; if (C.addDays(day, 1) === s.back && leave < WAKE) to = 1440 + Math.max(0, leave); put(day, 'l', from, to, 'bed', 'Hotel', 'Sleep at the hotel|' + (p.hotel ? p.hotel.label : '')); }
    /* event days */
    for (i = 0; i < p.d; i++) {
      day = C.addDays(s.first, i); var a = i === 0 ? f.first : OPEN, b = i === p.d - 1 ? f.last : SHUT, foot = p.lines.filter(function (x) { return x.key === 'loc'; })[0], way = foot && foot.pick.id === 'walk' ? 'walk' : foot && foot.pick.id === 'pub' ? 'metro' : 'cab';
      if (b <= a) { put(day, 'l', OPEN, SHUT, 'miss', 'Missed', 'You would miss this day'); continue; }
      put(day, 'l', a - f.ride, a, way, '', 'To the event|' + f.ride + ' min'); put(day, 'l', a, b, 'event', p.d > 1 ? 'Event, day ' + (i + 1) : 'Event', e.name + '|' + hh(a) + ' to ' + hh(b) + '\nUsual show hours, check the programme');
      if (!(i === p.d - 1 && s.post === 0)) put(day, 'l', b, b + f.ride, way, '', 'Back to the hotel|' + f.ride + ' min');
    }
    /* back */
    put(s.back, 'l', leave, leave + f.go, 'cab', 'Cab', 'Leave for the airport|' + hh(leave)); put(s.back, 'l', leave + f.go, s.rdep, 'air', 'Airport', 'At the airport|3 hours before take-off');
    var same = s.homeOn === s.back && s.homeMin > s.rdep, bt = 'Fly home|' + hh(s.rdep) + ' ' + city + ' time\nLands ' + hh(s.homeMin) + ' Singapore time\n' + C.span(s.rdur);
    if (same) put(s.back, 'l', s.rdep, s.homeMin, 'fly', C.span(s.rdur), bt); else { put(s.back, 'l', s.rdep, Math.min(1440, s.rdep + s.rdur), 'fly', C.span(s.rdur), bt); var r2 = s.rdep + s.rdur - 1440; if (r2 > 0) put(s.homeOn, 'z', Math.max(C.daysBetween(s.back, s.homeOn) > 1 ? -9999 : 0, s.homeMin - r2), s.homeMin, 'fly', 'In the air', bt); }
    put(s.homeOn, same ? 'l' : 'z', s.homeMin, s.homeMin + 30, 'air', '', 'Changi Airport|Passport and bags'); put(s.homeOn, same ? 'l' : 'z', s.homeMin + 30, s.homeMin + HOMEWARD, 'cab', '', 'Cab home|Home by ' + hh(s.homeMin + HOMEWARD));
    /* quiet days in between still get a row */
    for (day = s.land; day <= s.back; day = C.addDays(day, 1)) if (!rows[day + 'l']) { rows[day + 'l'] = { date: day, z: 'l', b: [] }; order.push(day + 'l'); }
    order.sort(); var zone = '';
    return order.map(function (k) {
      var r = rows[k], n = C.daysBetween(s.first, r.date), t = r.z === 'l' && n >= 0 && n < p.d ? (p.d > 1 ? 'Event day ' + (n + 1) : 'Event day') : r.date === s.out && r.z !== 'z' && (r.z === 'a' || one) ? 'Fly out' : r.z === 'a' ? 'Leave home' : r.date === s.homeOn && r.z !== 'a' && r.date >= s.back ? (r.date === s.back ? 'Fly home' : 'Home') : r.date === s.back ? 'Fly home' : r.date === s.land ? 'Arrive' : r.z === 'z' ? 'In the air' : r.date < s.first ? 'Rest day' : 'Extra day';
      r.t = t; var zn = tzDiff ? (r.z === 'l' ? city + ' time' : 'Singapore time') : ''; r.zone = zn === zone ? '' : zn; zone = zn; r.b.sort(function (x, y) { return x.a - y.a; }); return r;
    });
  }
  var ICON = { fly: 'plane', cab: 'car', walk: 'walk', metro: 'metro', air: 'pin', bed: 'moon', event: 'ticket', wait: 'clock', miss: 'alert' };
  function homeRows(e, p) { var L = []; for (var i = 0; i < p.d; i++) L.push({ date: C.addDays(p.sc.first, i), z: 'l', t: p.d > 1 ? 'Event day ' + (i + 1) : 'Event day', zone: '', b: [{ a: OPEN - 40, b: OPEN, kind: 'metro', label: '', tip: 'To the event|About 40 min' }, { a: OPEN, b: SHUT, kind: 'event', label: 'Event', tip: e.name + '|09:00 to 17:30\nUsual show hours, check the programme' }, { a: SHUT, b: SHUT + 40, kind: 'metro', label: '', tip: 'Home|About 40 min' }] }); return L; }
  function dayView(e, p) {
    var n = D.CATS[e.cat].n;
    return '<div class="dv"><div class="dv-s" aria-hidden="true"><span></span><div>' + ['00', '06', '12', '18', '24'].map(function (x) { return '<i>' + x + '</i>'; }).join('') + '</div></div><ol>' + (p.home ? homeRows(e, p) : dayRows(e, p)).map(function (r) {
      var x = C.pd(r.date), words = r.b.map(function (b) { return C.clock(b.a) + ' ' + (b.label || b.tip.split('|')[0]); }).join(', ');
      return '<li data-k="dv-' + r.date + r.z + '" class="' + (/^Event/.test(r.t) ? 'on' : '') + '"><div class="dv-d"><b>' + WD[x.getDay()] + ' ' + C.fmtDate(r.date, true) + '</b><small>' + r.t + (r.zone ? '<span>, ' + esc(r.zone) + '</span>' : '') + '</small></div><div class="dv-t" role="img" aria-label="' + esc(words) + '">'
        + r.b.map(function (b) { var w = (b.b - b.a) / 14.4; return '<span class="bk ' + b.kind + (b.kind === 'event' ? ' k' + n : '') + '" style="left:' + (b.a / 14.4).toFixed(2) + '%;width:' + w.toFixed(2) + '%" data-tip="' + esc(b.tip) + '">' + (w >= 2.2 ? icon(ICON[b.kind]) : '') + (w >= 10 && b.label ? '<em>' + esc(b.label) + '</em>' : '') + '</span>'; }).join('') + '</div></li>';
    }).join('') + '</ol></div>';
  }

  /* ---------- the street map ---------- */
  /* put the venue name where it covers the fewest pins */
  function labelAt(M, n) {
    var z = root.innerWidth < 640 ? 1.9 : 1, w = (n.length * 12.4 + 10) * z, x = M.v[0], y = M.v[1], C4 = [[34, 8, 'start', x + 30 * z, y - 16 * z], [-34, 8, 'end', x - 30 * z - w, y - 16 * z], [0, -46, 'middle', x - w / 2, y - 66 * z], [0, 62, 'middle', x - w / 2, y + 40 * z]], best = null;
    var pts = M.h.filter(Boolean);
    C4.forEach(function (c, i) {
      var x0 = c[3], y0 = c[4], hit = pts.filter(function (q) { return q[0] > x0 - 18 * z && q[0] < x0 + w + 18 * z && q[1] > y0 - 14 * z && q[1] < y0 + 40 * z; }).length * 3 + i * .1;
      if (x0 < 8 || x0 + w > 992) hit += 20; if (y0 < 6 || y0 > 610) hit += 20;
      if (!best || hit < best.h) best = { h: hit, x: c[0], y: c[1], a: c[2] };
    });
    return best;
  }
  function streets(e, p, L, tier) {
    var v = C.venueOf(e), M = v && MAP[v.key], h = p.hotel || {}, link = U.safeUrl(C.dirLink(e, h.label ? h : null));
    if (!v || M === 'none') return '<div class="mapx empty"><p>' + icon('pin') + ' No street map for this place yet.</p><a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent((e.venue || '') + ' ' + e.city) + '">Open Google Maps' + icon('out') + '</a></div>';
    if (!M || M === 'wait') return '<div class="mapx empty"><span class="spin"></span><p>Loading the map</p></div>';
    var r = h.ix != null && M.t[h.ix], cat = D.CATS[e.cat], km = Math.round(1000 * M.k), far = h.ix == null || !M.h[h.ix], vn = v.sure ? v.name : 'Event area', la = labelAt(M, vn);
    var way = p.lines.filter(function (x) { return x.key === 'loc'; })[0].pick;
    return '<svg class="mapx" viewBox="0 0 1000 640" role="img" aria-label="Map around ' + esc(v.name) + '. ' + (r ? esc(h.label) + ' is ' + r[1] + ' km away.' : '') + '" data-k="m-' + v.key + '"><rect class="ml" width="1000" height="640"/><path class="mp" d="' + M.p + '"/><path class="mw" fill-rule="evenodd" d="' + M.w + '"/>'
      + (M.rv || []).map(function (x) { return '<path class="mr" style="stroke-width:' + x[1] + '" d="' + x[0] + '"/>'; }).join('') + '<path class="mr" style="stroke-width:3" d="' + (M.rs || '') + '"/>'
      + '<path class="r4" d="' + M.r[3] + '"/><path class="r3" d="' + M.r[2] + '"/><path class="r2" d="' + M.r[1] + '"/><path class="r1" d="' + M.r[0] + '"/>'
      + (r ? '<g data-k="rt-' + esc(h.id) + '"><path class="rtc" d="' + r[0] + '"/><path class="rt" pathLength="1" d="' + r[0] + '"/><g class="cabp" style="offset-path:path(\'' + r[0] + '\')"><g class="ps"><circle r="15"/></g></g></g>' : '')
      + L.map(function (x) { var q = x.c.ix != null && M.h[x.c.ix]; if (!q || x.c.id === h.id) return ''; return '<g class="pin' + ((x.c.st > 3 ? 4 : 3) === tier ? '' : ' dim') + '" transform="translate(' + q[0] + ' ' + q[1] + ')" data-k="pn-' + esc(x.c.id) + '" data-act="photel" data-v="' + esc(x.c.id) + '" data-tip="' + esc(x.c.label + '|' + x.c.st + '-star, ' + money(x.c.s) + ' a night' + (x.c.min != null ? '\n' + x.c.min + ' min to the event' : '')) + '" aria-hidden="true"><g class="ps"><circle r="17"/><text y="6.500" text-anchor="middle">' + x.n + '</text></g></g>'; }).join('')
      + (far ? '' : '<g class="pin on" transform="translate(' + M.h[h.ix][0] + ' ' + M.h[h.ix][1] + ')" data-k="pn-on" aria-hidden="true"><g class="ps"><circle r="23"/><g transform="translate(-13 -13) scale(1.080)" class="pi">' + icon('bed').replace(/<svg[^>]*>|<\/svg>/g, '') + '</g></g></g>')
      + '<g class="ven k' + cat.n + '" transform="translate(' + M.v[0] + ' ' + M.v[1] + ')" data-k="ven"><g class="ps"><circle class="halo" r="34"/><circle r="23"/><g transform="translate(-13 -13) scale(1.080)" class="pi">' + icon('ticket').replace(/<svg[^>]*>|<\/svg>/g, '') + '</g><text class="vn" x="' + la.x + '" y="' + la.y + '" text-anchor="' + la.a + '">' + esc(vn) + '</text></g></g>'
      + '<g class="msc" transform="translate(28 604)"><path d="M0-8V0H' + km + 'V-8"/><text x="' + (km + 12) + '" y="4">1 km</text></g></svg>'
      + '<div class="map-f"><span class="ways seg" role="group" aria-label="How you get to the event">' + p.lines.filter(function (x) { return x.key === 'loc'; })[0].all.filter(function (c) { return /^(cab|walk|pub)$/.test(c.id); }).map(function (c) { return '<button type="button" aria-pressed="' + (way.id === c.id) + '" data-act="pway" data-v="' + c.id + '">' + icon(c.id === 'walk' ? 'walk' : c.id === 'pub' ? 'metro' : 'car') + (c.min != null ? c.min + ' min' : esc(c.label)) + (c.s ? '<span class="lbl2">' + money(c.s) + ' a day</span>' : '') + '</button>'; }).join('') + '</span>'
      + '<span class="map-l">' + (link ? '<a class="lnk" href="' + esc(link) + '" target="_blank" rel="noopener">Google Maps' + icon('out') + '</a>' : '') + '<small>\u00a9 <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a></small></span></div>'
      + (v.sure ? '' : '<p class="note">' + icon('info') + '<span>The exact venue is not out yet. This shows the usual one.</span></p>') + (far && h.label ? '<p class="note">' + icon('info') + '<span>' + esc(h.label) + ' is not on this map, so the ride is a guess.</span></p>' : '');
  }

  /* ---------- ready-made plans ---------- */
  function bundles(e, d, p) {
    var at = function (o) { var x = {}; for (var k in d) x[k] = d[k]; x.picks = {}; for (k in d.picks) x.picks[k] = d.picks[k]; ['flight', 'hotel', 'loc'].forEach(function (k) { if (o[k]) x.picks[k] = o[k]; else delete x.picks[k]; }); x.arr = x.post = null; x.room = o.room; return x; };
    var line = function (k) { return p.lines.filter(function (l) { return l.key === k; })[0]; }, F = line('flight').all.filter(function (c) { return !/^(own|live|alt)/.test(c.id); }), H = line('hotel') ? line('hotel').all.filter(function (c) { return !/^(own|live)/.test(c.id); }) : [];
    if (!F.length || !H.length) return [];
    var low = function (L, f) { return L.slice().sort(function (a, b) { return f(a) - f(b); })[0]; }, n = Math.max(1, p.nights), can = function (h) { return h.km != null && h.km <= 1.6 ? 'walk' : h.km != null ? 'pub' : ''; };
    var h1 = low(H, function (h) { return h.s * n + (can(h) === 'walk' ? 0 : 8 * p.d) + (h.km == null ? 40 : 0); }), h2 = low(H.filter(function (h) { return h.st > 3 && h.km != null && (h.g || 8) >= 7.8; }).concat(H.filter(function (h) { return h.st > 3; }).slice(0, 1)), function (h) { return (h.km == null ? 9 : h.km) - (h.g || 8) * .15; });
    var f1 = low(F, function (f) { return f.s; }), f2 = low(F.filter(function (f) { return f.svc === 'F'; }), function (f) { return (f.stops || 0) * 400 + (f.dur || 900) + (f.rdur || 900); });
    return [['low', 'Cheapest', 'coins', { flight: f1.id, hotel: h1.id, loc: can(h1), room: false }], ['mid', 'Usual trip', 'check', {}], ['easy', 'Easiest', 'moon', { flight: (f2 || F[0]).id, hotel: (h2 || H[0]).id }]].map(function (b) { var dd = at(b[3]), q = A.planOf(e, dd); return { id: b[0], t: b[1], ic: b[2], d: dd, p: q, f: facts(e, q) }; });
  }
  function sig(d, p) { return [p.fl && p.fl.id, p.hotel && p.hotel.id, p.lines.filter(function (l) { return l.key === 'loc'; }).map(function (l) { return l.pick.id; })[0], p.sc.arr, p.sc.post, p.sc.early ? p.sc.room : ''].join('|'); }

  function brief(m) { return Math.floor(m / 60) + ' h ' + (m % 60 ? Math.round(m % 60) : '00'); }
  function delta(n, unit, bad) { if (!n) return ''; var up = n > 0, t = unit === 's' ? money(Math.abs(n)) : unit === 'm' ? C.span(Math.abs(n)) : Math.abs(n) + (unit || ''); return '<i class="dl ' + ((up ? 1 : 0) === (bad ? 1 : 0) ? 'dn' : 'gd') + '">' + (up ? '+' : '\u2212') + t + '</i>'; }
  function daySeg(key, now, L, base, act) {
    return '<div class="seg big" role="group" aria-label="' + key + '">' + L.map(function (x) { var dt = C.pd(C.addDays(base, x[0])); return '<button type="button" aria-pressed="' + (now === x[2]) + '" data-act="' + act + '" data-v="' + x[2] + '"><b>' + WD[dt.getDay()] + ' ' + dt.getDate() + ' ' + C.MON[dt.getMonth()] + '</b><small>' + x[1] + '</small></button>'; }).join('') + '</div>';
  }

  function view(e) {
    if (!e) return '<div class="amb" data-k="amb" style="background-image:url(' + TS.blur['sky'] + ')"></div><main id="main" class="wrap" data-k="plan"><section class="pane empty" style="margin-top:60px"><h1 tabindex="-1">Event not found</h1><p>It may belong to another year.</p><a class="btn solid" href="#search">Back to search</a></section></main>';
    var d = A.draftOf(e), p = A.planOf(e, d), k = A.imgOf(e), s = p.sc, n = Math.max(1, p.pax), f = p.home ? null : facts(e, p);
    var head = '<div class="amb" data-k="amb" style="background-image:url(' + (TS.blur[k] || TS.blur.night) + ')"></div><main id="main" class="wrap plan" data-k="plan"><header class="ph-h"><a class="btn" href="#trip-' + esc(e.id) + '">' + icon('back') + 'Trip and costs</a><div><h1 tabindex="-1">Your trip to ' + esc(e.city) + '</h1><p>' + esc(e.name) + ', ' + C.fmtRange(e.from, e.to) + '</p></div>' + (p.home ? '' : '<button type="button" class="btn" data-act="preset">' + icon('refresh') + 'Start again</button>') + '</header>';
    if (p.home) return head + '<section class="pane pl-sec"><h2>Day by day</h2>' + dayView(e, p) + '</section>' + A.foot() + '</main>';
    /* what changed since the last choice */
    var P = st.plan && st.plan.id === e.id ? st.plan : (st.plan = { id: e.id }), m = { c: p.perPax, door: f.door, ride: f.ride, n: p.nights, rest: Math.round(f.rest / 30) / 2, lost: f.lost, g: sig(d, p) };
    if (!P.last || P.last.g !== m.g || P.last.c !== m.c) { P.prev = P.last; P.last = m; } var was = P.prev || m;
    var B = bundles(e, d, p), line = function (key) { return p.lines.filter(function (l) { return l.key === key; })[0]; }, FL = line('flight'), HL = line('hotel');
    var swap = function (key, id) { var x = {}; for (var q in d) x[q] = d[q]; x.picks = {}; for (q in d.picks) x.picks[q] = d.picks[q]; x.picks[key] = id; return A.planOf(e, x); };
    var tier = st.tier[e.id] || (p.hotel && p.hotel.st === 3 ? 3 : 4), num = 0, L = (HL ? HL.all : []).slice().sort(function (a, b) { return (a.st || 9) - (b.st || 9); }).map(function (c) { return { c: c, n: ++num }; });
    var via = p.fl && p.fl.via ? 'via ' + p.fl.via : '', ticket = function (h, date, a, b, from, to, dur, plus) { var x = C.pd(date); return '<div class="tick"><span>' + h + ' <b>' + WD[x.getDay()] + ' ' + C.fmtDate(date, true) + '</b></span><div><p><b class="num">' + C.clock(a) + '</b><small>' + esc(from) + '</small></p><i>' + icon('plane') + '<small>' + C.span(dur) + (via ? '<br>' + esc(via) : '') + '</small></i><p><b class="num">' + C.clock(b) + (plus ? '<sup>+' + plus + '</sup>' : '') + '</b><small>' + esc(to) + '</small></p></div></div>'; };
    var warn = [];
    if (f.last <= OPEN) warn.push('This flight home leaves before the last event day starts. Fly home later.'); else if (f.last < SHUT) warn.push('To catch this flight you leave the event at ' + C.clock(f.last) + ' on the last day.');
    if (f.first >= SHUT) warn.push('This flight lands too late for the first event day.'); else if (f.first > OPEN) warn.push('You reach the event at about ' + C.clock(f.first) + ' on day one.');
    var cost = p.lines.filter(function (l) { return l.amt > 0; }), base = p.perPax || 1, SH = { flight: 'Flight', hotel: 'Hotel', per: 'Allowance', tk: 'Ticket', air: 'Transfers', loc: 'To the event', ins: 'Insurance', train: 'Train' };
    return head
      + (B.length ? '<div class="bun" role="group" aria-label="Ready-made plans">' + B.map(function (b) { var on = sig(d, p) === sig(b.d, b.p); return '<button type="button" class="glass bunb" aria-pressed="' + on + '" data-act="pbun" data-v="' + b.id + '" data-k="bn-' + b.id + '">' + icon(b.ic) + '<span><b>' + b.t + '</b><small>' + C.span(b.f.door) + ' door to door</small></span><strong class="num">' + money(b.p.perPax) + '</strong></button>'; }).join('') + '</div>' : '')

      /* 1. the flight */
      + '<section class="pane pl-sec" id="pl-fly" data-k="pl-fly"><div class="flymap">' + world(e, p) + '<div class="ticks2">' + ticket('Out', s.out, s.dep, s.landMin, 'Singapore', e.city, s.dur, s.shift) + ticket('Home', s.back, s.rdep, s.homeMin, e.city, 'Singapore', s.rdur, C.daysBetween(s.back, s.homeOn)) + '</div></div>'
      + '<div class="tixs" role="radiogroup" aria-label="Flight">' + FL.all.map(function (c) {
        var on = c.id === FL.pick.id, q = on ? p : swap('flight', c.id), dd = q.perPax - p.perPax, qs = q.sc;
        return '<button type="button" class="tix" role="radio" aria-checked="' + on + '" data-act="pfly" data-v="' + esc(c.id) + '" data-k="fx-' + esc(c.id) + '"><span class="tx-h">' + (c.al ? '<i class="al">' + esc(c.al) + '</i>' : '') + '<b>' + esc(c.label) + '</b></span><span class="tx-p"><b class="num">' + money(c.s) + '</b>' + (on ? '' : delta(dd, 's', 1)) + '</span><span class="tx-l">' + (c.dep ? 'Lands <b>' + C.clock(qs.landMin) + '</b>' : 'Times not known') + '</span><small>' + (c.stops == null ? '' : c.stops ? plural(c.stops, 'stop') : 'Direct') + (c.dur ? ', ' + C.span(c.dur) : '') + (c.svc ? '<br>' + (c.svc === 'B' ? 'Budget' : 'Full service') : '') + '</small></button>';
      }).join('') + '</div>'
      + '<div class="when"><div><h3>Land</h3>' + daySeg('Land', s.arr, [[-3, '3 days before', 3], [-2, '2 days before', 2], [-1, 'Day before', 1], [0, 'Same day', 0]], s.first, 'parr') + '</div><div><h3>Fly home</h3>' + daySeg('Fly home', s.post, [[0, 'Last day', 0], [1, 'Next day', 1], [2, '2 days after', 2]], s.last, 'ppost') + '</div></div>'
      + (s.early && s.arr > 0 ? '<label class="tog"><input type="checkbox" data-in="proom"' + (s.room ? ' checked' : '') + '><span></span><b>Room ready when we land at ' + C.clock(s.landMin) + '</b><small>Pays for one more night</small></label>' : '')
      + warn.map(function (w) { return '<p class="note warn" role="status">' + icon('alert') + '<span>' + w + '</span></p>'; }).join('')
      + '<p class="srcl"><span>' + esc(C.BASIS[FL.pick.b].label) + '. Flight times are samples, so check before you book.</span>' + (U.safeUrl(FL.pick.url) ? '<a class="lnk" href="' + esc(U.safeUrl(FL.pick.url)) + '" target="_blank" rel="noopener">Google Flights' + icon('out') + '</a>' : '') + (U.safeUrl(FL.pick.ref) ? '<a class="lnk" href="' + esc(U.safeUrl(FL.pick.ref)) + '" target="_blank" rel="noopener">' + esc(FL.pick.refgo) + icon('out') + '</a>' : '') + '</p></section>'

      /* 2. the hotel and the way there */
      + '<section class="pane pl-sec" id="pl-hot" data-k="pl-hot"><div class="stay"><div class="mapw">' + streets(e, p, L, tier) + '</div><div class="hl"><div class="hl-h"><h2>Hotel</h2><div class="seg" role="group" aria-label="Hotel class">' + [3, 4].map(function (t) { return '<button type="button" aria-pressed="' + (tier === t) + '" data-act="tier" data-v="' + t + '" data-id="' + esc(e.id) + '">' + t + '-star</button>'; }).join('') + '</div></div><div class="hls" role="radiogroup" aria-label="Hotels">'
      + L.filter(function (x) { return x.c.id === 'own' || /^live/.test(x.c.id) && !x.c.st || (x.c.st > 3 ? 4 : 3) === tier; }).map(function (x) {
        var c = x.c, on = c.id === HL.pick.id, q = on ? p : swap('hotel', c.id), dd = q.perPax - p.perPax;
        return '<button type="button" class="hr1" role="radio" aria-checked="' + on + '" data-act="photel" data-v="' + esc(c.id) + '" data-k="hx-' + esc(c.id) + '"><i class="pn">' + (on ? icon('bed') : x.n) + '</i><span><b>' + esc(c.label) + '</b><small>' + (c.min != null ? icon('car') + c.min + ' min' : 'Place not on map') + (c.g ? icon('star') + c.g.toFixed(1) : '') + '</small></span><span class="hr-p"><b class="num">' + money(c.s) + '</b>' + (on ? '<small>a night</small>' : delta(dd, 's', 1) || '<small>same</small>') + '</span></button>';
      }).join('') + '</div>' + (HL && U.safeUrl(HL.pick.url) ? '<p class="srcl"><span>' + esc(C.BASIS[HL.pick.b].label) + '</span><a class="lnk" href="' + esc(U.safeUrl(HL.pick.url)) + '" target="_blank" rel="noopener">See rooms' + icon('out') + '</a></p>' : '') + '</div></div></section>'

      /* 3. the days */
      + '<section class="pane pl-sec" data-k="pl-day"><div class="hl-h"><h2>Day by day</h2><div class="days-c"><span>Days at the event</span>' + A.stepper('days', p.d, 1, Math.max(1, Math.min(7, C.daysBetween(e.a || e.from, e.to) + 1)), 'days at the event') + '</div></div>' + dayView(e, p) + '</section>'

      /* 4. where the money goes */
      + '<section class="pane pl-sec" data-k="pl-cost"><div class="hl-h"><h2>' + money(p.perPax) + ' for one person</h2><a class="btn sm" href="#trip-' + esc(e.id) + '" data-act="puse" data-id="' + esc(e.id) + '">' + icon('pen') + 'Edit any price</a></div><div class="split">' + cost.concat(p.buffer ? [{ key: 'buf', amt: p.buffer, icon: 'shield' }] : []).map(function (l, i) { var w = l.amt / base * 100, nm = SH[l.key] || 'Price buffer'; return '<div class="sp s' + (i % 4) + (w > 9 ? '' : ' thin') + '" style="flex-grow:' + Math.max(1.5, w).toFixed(1) + ';--w:' + w.toFixed(1) + '%" data-tip="' + esc(nm + '|' + money(l.amt)) + '" data-k="sp-' + l.key + '">' + icon(l.key === 'loc' ? 'car' : l.icon) + '<b class="num">' + money(l.amt) + '</b><span>' + nm + '</span></div>'; }).join('') + '</div></section>'

      /* always in view: what this choice did */
      + '<div class="fx glass" data-k="fx" role="status" aria-live="polite"><div class="fx-m"><span>One person</span><b class="num">' + money(p.perPax) + '</b>' + delta(p.perPax - was.c, 's', 1) + '</div><div class="fx-x"><span>Door to door</span><b>' + brief(f.door) + '</b>' + delta(f.door - was.door, 'm', 1) + '</div><div class="fx-x"><span>To the event</span><b>' + f.ride + ' min</b>' + delta(f.ride - was.ride, ' min', 1) + '</div><div class="fx-x"><span>Hotel nights</span><b>' + p.nights + '</b>' + delta(p.nights - was.n, '', 1) + '</div><div class="fx-x"><span>Rest before day one</span><b>' + (f.rest > 0 ? (m.rest >= 24 ? Math.floor(m.rest / 24) + ' d ' + Math.round(m.rest % 24) + ' h' : Math.round(m.rest) + ' h') : 'None') + '</b>' + (P.prev && Math.abs(m.rest - was.rest) >= 1 ? delta(Math.round(m.rest - was.rest), ' h', 0) : '') + '</div><button type="button" class="btn solid" data-act="puse" data-id="' + esc(e.id) + '">' + icon('check') + 'Use this plan</button></div>' + A.foot() + '</main>';
  }

  function pick(k, v) { A.edit(function (d) { d.picks[k] = v; if (k === 'hotel') delete d.picks.loc; }); }
  var X = A.acts;
  X.pfly = function (t) { pick('flight', t.dataset.v); };
  X.photel = function (t) { var e = A.evGet(st.trip), p = A.planOf(e, A.draftOf(e)), h = p.lines.filter(function (l) { return l.key === 'hotel'; })[0], c = h && h.all.filter(function (x) { return x.id === t.dataset.v; })[0]; if (c && c.st) st.tier[e.id] = c.st > 3 ? 4 : 3; pick('hotel', t.dataset.v); };
  X.pway = function (t) { pick('loc', t.dataset.v); };
  X.parr = function (t) { A.edit(function (d) { d.arr = +t.dataset.v; }); };
  X.ppost = function (t) { A.edit(function (d) { d.post = +t.dataset.v; }); };
  X.preset = function () { A.edit(function (d) { ['flight', 'hotel', 'loc'].forEach(function (k) { delete d.picks[k]; }); delete d.arr; delete d.post; delete d.room; }); delete st.tier[st.trip]; };
  X.pbun = function (t) { var e = A.evGet(st.trip), d0 = A.draftOf(e), b = bundles(e, d0, A.planOf(e, d0)).filter(function (x) { return x.id === t.dataset.v; })[0]; if (!b) return; delete st.tier[e.id]; A.edit(function (d) { d.picks = b.d.picks; delete d.arr; delete d.post; if (b.d.room == null) delete d.room; else d.room = b.d.room; }); };
  X.puse = function (t, ev) { if (ev) ev.preventDefault(); A.go('#trip-' + t.dataset.id); };
  A.ins.proom = function (t) { A.edit(function (d) { d.room = t.checked; }); };

  TS.plan = { view: view, start: start, rows: dayRows, facts: facts, bundles: bundles };
})(window);
