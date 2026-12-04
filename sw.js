// Service Worker: speichert App und Kursdaten, damit der Chart auf dem iPad auch ohne Internet läuft.
// Bei Änderungen an der App die Versionsnummer erhöhen, dann holt sich das iPad die neue Version.
const VERSION = 'replay-app-202612050002';
const SHELL = [
  './', 'index.html', 'Replay.html', 'manifest.webmanifest',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  'app/ta.js', 'app/data.js', 'app/engine.js', 'app/runner.js', 'app/chart.js', 'app/drawings.js', 'app/replay_page.js',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => Promise.all(SHELL.map(f => c.add(new Request(f, { cache: 'reload' })).catch(() => null)))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('replay-app-') && k !== VERSION).map(k => caches.delete(k))))
    // alte Symbol-Liste (daten/index.js) wegwerfen, damit neue Symbole wie US100 erscheinen
    .then(() => caches.open('replay-daten')).then(c => c.keys().then(reqs => Promise.all(
      reqs.filter(r => r.url.endsWith('/daten/index.js')).map(r => c.delete(r)))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const url = new URL(req.url);
  if (url.searchParams.has('neu')) return;   // neue Kursdaten immer direkt aus dem Netz
  // Symbol-Liste: zuerst aus dem Netz (damit neue Symbole sofort da sind), offline aus dem Speicher
  if (url.pathname.endsWith('/daten/index.js')) {
    e.respondWith(fetch(req.url, { cache: 'no-cache' }).then(resp => {
      if (resp.ok) { const copy = resp.clone(); caches.open('replay-daten').then(c => c.put(req, copy)); }
      return resp;
    }).catch(() => caches.match(req, { ignoreSearch: true })));
    return;
  }
  // alles andere: zuerst aus dem Speicher, sonst aus dem Netz (und dann speichern)
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(resp => {
    if (resp.ok) {
      const copy = resp.clone();
      const daten = url.pathname.includes('/daten/');
      caches.open(daten ? 'replay-daten' : VERSION).then(c => c.put(daten ? url.origin + url.pathname : req, copy));
    }
    return resp;
  })));
});
