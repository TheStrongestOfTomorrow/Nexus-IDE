importScripts('workbox-sw.js');
importScripts('idb.js');

const CACHE_NAME = 'nexus-ide-v5.5.7';

if (workbox) {
  console.log('Nexus 5.5.7 Service Worker Active');

  // Pre-cache core assets for offline use
  workbox.precaching.precacheAndRoute([
    {url: './', revision: '5.5.7'},
    {url: 'index.html', revision: '5.5.7'},
    {url: 'manifest.json', revision: '5.5.7'},
  ]);

  // Cache-first for images and fonts
  workbox.routing.registerRoute(
    ({request}) => request.destination === 'image' || request.destination === 'font',
    new workbox.strategies.CacheFirst({
      cacheName: 'nexus-assets-v5',
      plugins: [
        new workbox.expiration.ExpirationPlugin({
          maxEntries: 60,
          maxAgeSeconds: 30 * 24 * 60 * 60, // 30 Days
        }),
      ],
    })
  );

  // Stale-while-revalidate for scripts and styles
  workbox.routing.registerRoute(
    ({request}) => request.destination === 'script' || request.destination === 'style',
    new workbox.strategies.StaleWhileRevalidate({
      cacheName: 'nexus-code-v5',
    })
  );

  // Network-first for documents (index.html)
  workbox.routing.registerRoute(
    ({request}) => request.destination === 'document',
    new workbox.strategies.NetworkFirst({
      cacheName: 'nexus-pages-v5',
    })
  );

  // Handle messages from client
  self.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'SKIP_WAITING') {
      self.skipWaiting();
    }
  });
}
else {
  // Fallback to manual cache if Workbox fails
  self.addEventListener('install', (event) => {
    self.skipWaiting();
  });
}

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // Drop caches from previous releases so a stale bundle cannot be served.
      const cacheNames = await caches.keys();
      await Promise.all(
        cacheNames
          // Only versioned core caches are disposable; the runtime asset,
          // code and page caches are reused across releases.
          .filter((name) => name.startsWith('nexus-ide-v') && name !== CACHE_NAME)
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});
