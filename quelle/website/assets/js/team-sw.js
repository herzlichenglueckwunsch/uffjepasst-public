/* Service Worker des Team-Bereichs (Scope /team/).
   1. Push empfangen und anzeigen (Notfälle bleiben stehen, bis sie angetippt werden)
   2. Grundgerüst offline verfügbar halten – Meldungsinhalte werden NIE gecacht. */

var CACHE = 'sis-team-v2';
var SHELL = ['/team/', '/assets/css/site.css', '/assets/css/team.css', '/assets/js/team.js', '/assets/js/qrcode.js', '/assets/icons/icon-192.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).catch(function () {}).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf('/team/api/') === 0 || url.pathname.indexOf('/api/') === 0) return;
  var istShell = url.pathname.indexOf('/team') === 0 || SHELL.indexOf(url.pathname) !== -1;
  if (!istShell) return;
  e.respondWith(fetch(req).then(function (res) {
    if (res && res.ok && res.type === 'basic') { var k = res.clone(); caches.open(CACHE).then(function (c) { c.put(url.pathname.indexOf('/team') === 0 ? '/team/' : req, k); }); }
    return res;
  }).catch(function () {
    return caches.match(req).then(function (hit) { return hit || caches.match('/team/'); });
  }));
});

self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Awareness', {
    body: d.body || '',
    tag: d.tag || 'awareness',
    renotify: true,
    requireInteraction: !!d.emergency,
    icon: '/assets/icons/icon-192.png',
    badge: '/assets/icons/favicon-32.png',
    vibrate: d.emergency ? [200, 80, 200, 80, 400] : [120],
    data: { url: d.url || '/team/' },
  }));
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var ziel = (e.notification.data && e.notification.data.url) || '/team/';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (liste) {
    for (var i = 0; i < liste.length; i++) {
      if (liste[i].url.indexOf('/team') !== -1 && 'focus' in liste[i]) { liste[i].postMessage({ url: ziel }); return liste[i].focus(); }
    }
    if (self.clients.openWindow) return self.clients.openWindow(ziel);
  }));
});
