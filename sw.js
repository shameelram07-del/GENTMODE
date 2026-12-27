// Network first, so updates arrive straight away; the cache only covers being offline.
const CACHE = 'gentmode-app-3';
const SHELL = ['./', 'css/style.css', 'manifest.webmanifest', 'icons/icon-192.png', 'fonts/bodoni.woff2', 'fonts/bodoni-italic.woff2', 'fonts/figtree.woff2',
  ...['main', 'stage', 'figure', 'motion', 'person', 'engine', 'wardrobe', 'weather', 'sample-weather'].map((f) => `js/${f}.js`),
  ...['three.module', 'three.core', 'RoomEnvironment'].map((f) => `vendor/${f}.js`)];
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL))); });
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('gentmode-app-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy))); }
    return r;
  }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) ?? Response.error()));
});
