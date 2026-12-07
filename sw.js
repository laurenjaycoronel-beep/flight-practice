/* Flight Command Practice: offline support (v4).
   The page opens instantly from the saved copy (even with no signal), then checks for a newer one in the background.
   If a newer version arrived, the open page is told so it can offer a Reload button.
   Other files from this site and the fonts: saved on first use, refreshed in the background. */
var CACHE = 'fc-offline-v4';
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
      return c.match('index.html').then(function (hit) {
        var bg = refreshPage(c, new URL('index.html', self.registration.scope).href).catch(function () {});
        e.waitUntil(bg);
        if (hit) return hit;
        return fetch(req).catch(function () { return caches.match('./'); });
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
