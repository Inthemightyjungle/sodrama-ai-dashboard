/* Travel Scanner: keeps a copy of the app on the device, so it opens fast and works without internet.
   tools/stamp.js fills in the version and the list of files. Run it after every change. */
'use strict';
const VERSION = 'ab8a149f4c';
const FILES = [
  'index.html',
  'app.webmanifest?v=ab8a149f4c',
  'css/app.css?v=ab8a149f4c',
  'css/old.css?v=ab8a149f4c',
  'js/ai.js?v=ab8a149f4c',
  'js/app.js?v=ab8a149f4c',
  'js/blur.js?v=ab8a149f4c',
  'js/box.js?v=ab8a149f4c',
  'js/cloud.js?v=ab8a149f4c',
  'js/cost.js?v=ab8a149f4c',
  'js/covers.js?v=ab8a149f4c',
  'js/data.js?v=ab8a149f4c',
  'js/events.js?v=ab8a149f4c',
  'js/export.js?v=ab8a149f4c',
  'js/feedback.js?v=ab8a149f4c',
  'js/first.js?v=ab8a149f4c',
  'js/hr.js?v=ab8a149f4c',
  'js/jszip.min.js?v=ab8a149f4c',
  'js/keys.js?v=ab8a149f4c',
  'js/last.js?v=ab8a149f4c',
  'js/list.js?v=ab8a149f4c',
  'js/news.js?v=ab8a149f4c',
  'js/options.js?v=ab8a149f4c',
  'js/past.js?v=ab8a149f4c',
  'js/plan.js?v=ab8a149f4c',
  'js/scan.js?v=ab8a149f4c',
  'js/score.js?v=ab8a149f4c',
  'js/send.js?v=ab8a149f4c',
  'js/setup.js?v=ab8a149f4c',
  'js/share.js?v=ab8a149f4c',
  'js/solo.js?v=ab8a149f4c',
  'js/store.js?v=ab8a149f4c',
  'js/template.js?v=ab8a149f4c',
  'js/tlist.js?v=ab8a149f4c',
  'js/ui.js?v=ab8a149f4c',
  'js/where.js?v=ab8a149f4c',
  'fonts/archivo-var.woff',
  'icons/icon.svg',
  'icons/icon-192.png',
  'img/sky.jpg',
  'vendor/firebase-13.4.0/firebase-app.js',
  'vendor/firebase-13.4.0/firebase-auth.js',
  'vendor/firebase-13.4.0/firebase-firestore.js'
];
const APP = 'travel-scan-app-' + VERSION, PICS = 'travel-scan-pics-1', MAX = 160;

function fill() { return caches.open(APP).then(function (c) { return c.addAll(FILES.map(function (f) { return new Request(f, { cache: 'reload' }); })); }); }
self.addEventListener('install', function (e) { e.waitUntil(fill()); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (all) { return Promise.all(all.filter(function (n) { return /^travel-scan-app-/.test(n) && n !== APP; }).map(function (n) { return caches.delete(n); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('message', function (e) { if (e.data === 'go') self.skipWaiting(); });

/* the newest copy when online, the last one when not */
async function fresh(req, name) {
  const c = await caches.open(APP);
  try { const r = await fetch(req); if (r.ok) c.put(name, r.clone()); return r; } catch (x) { const old = await c.match(name); if (old) return old; throw x; }
}
/* the page itself. Other apps on the same web address can clear every copy, ours included, so put ours back when it is gone */
async function page(e) {
  const c = await caches.open(APP), had = await c.match('index.html'); if (had) return had;
  const r = await fetch(e.request); if (r.ok && (await r.clone().text()).indexOf('?v=' + VERSION) > 0) e.waitUntil(fill()); return r;
}
/* pictures and maps never change once made, so the copy on the device is good enough */
async function kept(req) {
  const c = await caches.open(PICS), had = await c.match(req); if (had) return had;
  const r = await fetch(req); if (r.ok && r.status === 200) { await c.put(req, r.clone()); const keys = await c.keys(); if (keys.length > MAX) await Promise.all(keys.slice(0, keys.length - MAX).map(function (k) { return c.delete(k); })); }
  return r;
}
self.addEventListener('fetch', function (e) {
  const u = new URL(e.request.url), home = new URL('./', self.location).pathname; if (e.request.method !== 'GET' || u.origin !== self.location.origin || u.pathname.indexOf(home) !== 0) return;
  const f = u.pathname.slice(home.length);
  if (f === 'setup.json' || f === 'found.json') { e.respondWith(fresh(e.request, f)); return; }
  if (e.request.mode === 'navigate') { if (f === '' || f === 'index.html') e.respondWith(page(e)); return; }
  e.respondWith(caches.open(APP).then(function (c) { return c.match(e.request); }).then(function (r) { return r || (/^(img|map)\//.test(f) ? kept(e.request) : fetch(e.request)); }));
});
