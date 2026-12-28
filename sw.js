// Always asks the server first and skips the browser's own cache, so a new version shows on the next visit. The copy kept here only covers being offline.
const CACHE = 'gentmode-app-10';
const SHELL = ['./', 'css/style.css', 'manifest.webmanifest', 'icons/icon-192.png', 'fonts/bodoni.woff2', 'fonts/bodoni-italic.woff2', 'fonts/figtree.woff2',
  ...['main', 'stage', 'figure', 'motion', 'engine', 'closet', 'editor', 'wardrobe', 'weather', 'sample-weather'].map((f) => `js/${f}.js`),
  ...['three.module', 'three.core', 'RoomEnvironment'].map((f) => `vendor/${f}.js`)];
self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))));
});
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  const old = (await caches.keys()).filter((k) => k.startsWith('gentmode-app-') && k !== CACHE);
  await Promise.all(old.map((k) => caches.delete(k)));
  await self.clients.claim();
  // Pages opened with an older version reload once, so nobody is left looking at it.
  if (old.length) for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url).catch(() => {});
})()));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }).then((r) => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy))); }
    return r;
  }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) ?? Response.error()));
});
