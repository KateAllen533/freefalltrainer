// The build fills these in. The ground photos have their own cache, so an app update does not fetch them again.
const CACHES = __CACHES__;
const PREFIX = 'freefall-';

self.addEventListener('install', (event) => {
  event.waitUntil(
    Promise.all(
      Object.entries(CACHES).map(async ([name, files]) => {
        if (await caches.has(name)) return;
        try {
          const cache = await caches.open(name);
          await cache.addAll(files.map((file) => new Request(file, { cache: 'reload' })));
        } catch (error) {
          // Leave nothing half-filled behind, so the next visit tries again.
          await caches.delete(name);
          throw error;
        }
      }),
    ).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith(PREFIX) && !(k in CACHES)).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

// Saved copy first, so a jump never waits on the network. A new version loads on the next visit.
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  const wanted = request.mode === 'navigate' ? './' : request;
  event.respondWith(
    (async () => {
      for (const name of Object.keys(CACHES)) {
        const hit = await (await caches.open(name)).match(wanted, { ignoreSearch: true });
        if (hit) return hit;
      }
      return fetch(request);
    })(),
  );
});
