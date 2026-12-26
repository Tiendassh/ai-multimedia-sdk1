const CACHE_PREFIX = 'gac-pwa-';
const CACHE = 'gac-pwa-v02';
const APP_PATH = '/gusty-ai-control/';
const ASSETS = ['./', './index.html', './styles.css', './app.js', './manifest.webmanifest'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE)
          .map(key => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then(response => {
          const copy = response.clone();
          void caches.open(CACHE).then(cache => cache.put('./index.html', copy));
          return response;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then(cached =>
      cached ||
      fetch(event.request).then(response => {
        if (response.ok) {
          const copy = response.clone();
          void caches.open(CACHE).then(cache => cache.put(event.request, copy));
        }
        return response;
      })
    )
  );
});

// Web Push delivery is completed by the authenticated backend in a later phase.
// Keep this handler payload-only: never include credentials or private task data.
self.addEventListener('push', event => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data ? event.data.text() : '' };
  }

  const title = typeof payload.title === 'string' ? payload.title : 'GUSTY AI CONTROL';
  const options = {
    body: typeof payload.body === 'string' ? payload.body : 'Hay una actualización en tu centro de operaciones.',
    tag: typeof payload.tag === 'string' ? payload.tag : 'gac-activity',
    data: { url: typeof payload.url === 'string' ? payload.url : APP_PATH }
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const requestedUrl = new URL(
    event.notification.data && typeof event.notification.data.url === 'string'
      ? event.notification.data.url
      : APP_PATH,
    self.location.origin
  );
  const targetUrl = requestedUrl.origin === self.location.origin && requestedUrl.pathname.startsWith(APP_PATH)
    ? requestedUrl.href
    : new URL(APP_PATH, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(windowClients => {
      const existing = windowClients.find(client => {
        const clientUrl = new URL(client.url);
        return clientUrl.origin === self.location.origin && clientUrl.pathname.startsWith(APP_PATH);
      });
      if (existing) {
        if ('navigate' in existing) void existing.navigate(targetUrl);
        return existing.focus();
      }
      return self.clients.openWindow(targetUrl);
    })
  );
});
