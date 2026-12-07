/* Ferrytale service worker (generated per build by build/sw-plugin.ts). */
const VERSION = '__VERSION__';
const CACHE = `ferrytale-${VERSION}`;
const PRECACHE = __PRECACHE__;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key.startsWith('ferrytale-') && key !== CACHE) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

// The page asks the waiting worker to take over when the player taps "Update".
self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Only our own origin; Supabase and other APIs always go to the network.
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    // App shell: the network when it answers quickly, else the cached shell (offline play).
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        try {
          const ctrl = new AbortController();
          const t = setTimeout(() => ctrl.abort(), 3500);
          const res = await fetch(req, { signal: ctrl.signal });
          clearTimeout(t);
          if (res.ok) cache.put('./', res.clone());
          return res;
        } catch {
          return (await cache.match('./', { ignoreVary: true })) ?? Response.error();
        }
      })(),
    );
    return;
  }
  event.respondWith(
    (async () => {
      const cached = await caches.match(req, { ignoreVary: true, ignoreSearch: url.pathname.startsWith('/icons/') });
      if (cached) return cached;
      const res = await fetch(req);
      if (res.ok && (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/'))) (await caches.open(CACHE)).put(req, res.clone());
      return res;
    })(),
  );
});

// ---- Web push: daily puzzle reminders

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data && event.data.text() };
  }
  const title = data.title || 'Ferrytale';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || 'A new Daily Puzzle is waiting at the dock.',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: data.tag || 'daily',
      data: { url: data.url || '/?open=daily&source=push' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/', self.location.origin).href;
  event.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const w of wins) {
        if (new URL(w.url).origin === self.location.origin) {
          await w.focus();
          w.postMessage({ type: 'open', url: target });
          return;
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});
