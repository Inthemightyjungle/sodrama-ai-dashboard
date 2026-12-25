/* Travel Scanner: keeps a copy of the app on the device, so it opens fast and works without internet.
   tools/stamp.js fills in the version and the list of files. Run it after every change. */
'use strict';
const VERSION = 'ea99035596';
const FILES = [
  'index.html',
  'app.webmanifest?v=ea99035596',
  'css/app.css?v=ea99035596',
  'css/old.css?v=ea99035596',
  'js/ai.js?v=ea99035596',
  'js/app.js?v=ea99035596',
  'js/blur.js?v=ea99035596',
  'js/box.js?v=ea99035596',
  'js/cloud.js?v=ea99035596',
  'js/cost.js?v=ea99035596',
  'js/covers.js?v=ea99035596',
  'js/data.js?v=ea99035596',
  'js/events.js?v=ea99035596',
  'js/export.js?v=ea99035596',
  'js/feedback.js?v=ea99035596',
  'js/first.js?v=ea99035596',
  'js/hr.js?v=ea99035596',
  'js/jszip.min.js?v=ea99035596',
  'js/keys.js?v=ea99035596',
  'js/last.js?v=ea99035596',
  'js/list.js?v=ea99035596',
  'js/options.js?v=ea99035596',
  'js/past.js?v=ea99035596',
  'js/plan.js?v=ea99035596',
  'js/score.js?v=ea99035596',
  'js/send.js?v=ea99035596',
  'js/setup.js?v=ea99035596',
  'js/share.js?v=ea99035596',
  'js/solo.js?v=ea99035596',
  'js/store.js?v=ea99035596',
  'js/template.js?v=ea99035596',
  'js/tlist.js?v=ea99035596',
  'js/ui.js?v=ea99035596',
  'js/where.js?v=ea99035596',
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
  if (f === 'setup.json') { e.respondWith(fresh(e.request, 'setup.json')); return; }
  if (e.request.mode === 'navigate') { if (f === '' || f === 'index.html') e.respondWith(page(e)); return; }
  e.respondWith(caches.open(APP).then(function (c) { return c.match(e.request); }).then(function (r) { return r || (/^(img|map)\//.test(f) ? kept(e.request) : fetch(e.request)); }));
});
