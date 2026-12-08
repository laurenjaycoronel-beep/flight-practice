/* Flight Command Practice: offline support (v5).
   The page tries the network first (up to 2 seconds) so people always get the newest version; with no signal or a slow one it opens the saved copy.
   If a newer version arrives later, the open page is told so it can offer a Reload button.
   Other files from this site and the fonts: saved on first use, refreshed in the background. */
var CACHE = 'fc-offline-v5';
var CORE = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-180.png', 'icon-maskable-512.png'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(CORE.map(function (u) { return c.add(u).catch(function () {}); }));
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
function fontHost(u) { return u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com'; }
function tell(msg, only) {
  if (only) { try { only.postMessage(msg); } catch (er) {} return Promise.resolve(); }
  return self.clients.matchAll({ type: 'window' }).then(function (cs) { cs.forEach(function (cl) { try { cl.postMessage(msg); } catch (er) {} }); });
}
function buildOf(resp) {
  return resp.clone().text().then(function (t) { var m = /<meta name="fc-build" content="([^"]+)"/.exec(t.slice(0, 6000)); return m ? m[1] : ''; }).catch(function () { return ''; });
}
function refreshPage(c, url, only) {
  return fetch(url, { cache: 'no-cache' }).then(function (r) {
    if (!(r && r.ok)) throw new Error('bad');
    var cp = r.clone();
    return Promise.all([c.put('index.html', cp), buildOf(r)]).then(function (x) { return tell({ type: 'fc-build', build: x[1], checked: !!only }, only); });
  });
}
self.addEventListener('fetch', function (e) {
  var req = e.request; if (req.method !== 'GET') return;
  var u = new URL(req.url);
  if (req.mode === 'navigate' && !/\/(index\.html)?$/.test(u.pathname)) return;
  var isApp = /\/(index\.html)?$/.test(u.pathname);
  if (req.mode === 'navigate' && u.origin === location.origin && isApp) {
    e.respondWith(caches.open(CACHE).then(function (c) {
      var url = new URL('index.html', self.registration.scope).href;
      var net = fetch(url, { cache: 'no-cache' }).then(function (r) { if (!(r && r.ok)) throw new Error('bad'); c.put('index.html', r.clone()); return r; });
      var quiet = net.then(function (r) { return r; }, function () { return null; });
      e.waitUntil(quiet);
      var wait = new Promise(function (res) { setTimeout(function () { res(null); }, 2000); });
      return Promise.race([quiet, wait]).then(function (r) {
        if (r) return r;
        return c.match('index.html').then(function (hit) {
          if (hit) return hit;
          return quiet.then(function (r2) { return r2 || caches.match('./') || fetch(req); });
        });
      });
    }));
    return;
  }
  if (u.origin === location.origin || fontHost(u)) {
    e.respondWith(caches.match(req).then(function (hit) {
      var net = fetch(req).then(function (r) {
        if (r && (r.ok || r.type === 'opaque')) { var cp = r.clone(); caches.open(CACHE).then(function (c) { c.put(req, cp); }); }
        return r;
      }).catch(function () { return hit; });
      return hit || net;
    }));
  }
});
self.addEventListener('message', function (e) {
  if (!e.data || e.data.type !== 'check') return;
  var src = e.source;
  e.waitUntil(caches.open(CACHE).then(function (c) { return refreshPage(c, 'index.html', src); }).catch(function () { return tell({ type: 'fc-build', build: '', checked: true, failed: true }, src); }));
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var target = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (cs) {
    for (var i = 0; i < cs.length; i++) { if (cs[i].url.indexOf(target.replace(/^\.\//, '')) >= 0 && 'focus' in cs[i]) return cs[i].focus(); }
    return self.clients.openWindow(target);
  }));
});
