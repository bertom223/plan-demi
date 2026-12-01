// Service hors ligne : l'app s'ouvre même sans réseau.
// Les pages de l'app : réseau d'abord (pour recevoir les mises à jour), puis copie locale.
const CACHE = 'demi-v1';
const SHELL = ['./', 'index.html', 'manifest.webmanifest',
  ...Array.from({ length: 10 }, (_, i) => `icons/icon-${i + 1}.png`)];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // relais, Strava, polices : pas de cache ici
  e.respondWith(
    fetch(e.request)
      .then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
        return res;
      })
      .catch(() => caches.match(e.request).then(r => r || caches.match('index.html')))
  );
});
