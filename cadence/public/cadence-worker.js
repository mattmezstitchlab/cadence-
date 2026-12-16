// Only the static shell is cached here. All private content lives in the encrypted device store.
const SHELL = 'cadence-static-v1';
self.addEventListener('install', (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (req.mode === 'navigate' && url.pathname === '/') {
    event.respondWith(
      (async () => {
        const shell = await caches.open(SHELL);
        try {
          const response = await fetch(req, { signal: AbortSignal.timeout(7500) });
          if (response.ok) return response;
          return (await shell.match('/')) || response;
        } catch {
          return (await shell.match('/')) || Response.error();
        }
      })(),
    );
  } else if (url.pathname.startsWith('/assets/') || url.pathname === '/favicon.svg') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(SHELL);
        const hit = await cache.match(req, { ignoreSearch: true });
        if (hit) return hit;
        const fresh = await fetch(req);
        if (fresh.ok && (await cache.match('/'))) await cache.put(req, fresh.clone());
        return fresh;
      })(),
    );
  }
});
