const CACHE_VERSION = 'v14';
const APP_CACHE = `gallinero-app-${CACHE_VERSION}`;
const IS_DEVELOPMENT_ORIGIN =
  self.location.hostname === 'localhost' ||
  self.location.hostname === '127.0.0.1' ||
  Boolean(self.location.port);
const PRECACHE = [
  '/manifest.json',
  '/logo-iwagranja-horizontal.webp',
  '/logo-iwagranja.webp',
  '/logo-iwagranja-mark.webp',
  '/icon-192.png',
  '/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(APP_CACHE).then((cache) =>
      Promise.allSettled(
        PRECACHE.map((url) =>
          fetch(url, { credentials: 'omit' }).then((res) => {
            if (res.ok) return cache.put(url, res);
          })
        )
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('gallinero-') && k !== APP_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Turbopack reuses development chunk URLs while replacing their factories.
  // Never serve or store those mutable assets through the offline cache.
  if (IS_DEVELOPMENT_ORIGIN && url.pathname.startsWith('/_next/')) return;

  // Los datos de la API se gestionan de forma estructurada e idempotente en IndexedDB.
  if (url.pathname.startsWith('/api/')) return;

  const accept = request.headers.get('accept') || '';
  const isRscRequest = url.searchParams.has('_rsc') || request.headers.get('rsc') === '1';
  const isHtmlRequest = request.mode === 'navigate' || (!isRscRequest && accept.includes('text/html'));

  // Los documentos y payloads RSC pueden contener datos de la sesión.
  if (isRscRequest) return;
  if (isHtmlRequest) {
    e.respondWith(fetch(request).catch(() => new Response(
      'Sin conexión. Continúa en una pestaña de IwaGranja que ya esté abierta o vuelve a conectarte para abrir este módulo.',
      { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } }
    )));
    return;
  }

  const isImmutableNextStatic = url.pathname.startsWith('/_next/static/');
  if (!isImmutableNextStatic && !PRECACHE.includes(url.pathname)) return;
  e.respondWith(
    caches.open(APP_CACHE).then((cache) => cache.match(request)).then((cached) => {
      if (cached && isImmutableNextStatic) {
        return cached;
      }

      const network = fetch(request, { credentials: 'omit' })
        .then((res) => {
          if (res.ok && res.type === 'basic') {
            const clone = res.clone();
            caches.open(APP_CACHE).then((c) => c.put(request, clone));
          }
          return res;
        })
        .catch(() => cached || new Response('', { status: 504 }));

      return cached || network;
    })
  );
});

// Soporte para Background Sync (Android/Chrome)
self.addEventListener('sync', (event) => {
  if (event.tag === 'gallinero-sync' || event.tag === 'sync-gallinero-records') {
    event.waitUntil(
      self.clients.matchAll({ type: 'window' }).then((clients) => {
        clients.forEach((client) => {
          client.postMessage({ type: 'GALLINERO_TRIGGER_SYNC' });
        });
      })
    );
  }
});

// Mensajes opcionales del cliente para activar inmediatamente el SW actualizado
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
  // C2: push local de briefings, solo si el cliente ya verificó el permiso del usuario.
  if (event.data && event.data.type === 'SHOW_BRIEFING_NOTIFICATION') {
    const payload = sanitizeBriefingPushPayload(event.data.payload);
    event.waitUntil(
      self.registration.showNotification(payload.title, {
        body: payload.body,
        tag: payload.tag,
        icon: '/icon-192.png',
        badge: '/icon-192.png',
        data: { url: payload.url },
      })
    );
  }
});

// C2: privacidad — la notificación nunca lleva datos sensibles de la granja
// (hallazgos, cifras, nombres). Solo título genérico + conteo de novedades.
function sanitizeBriefingPushPayload(raw) {
  const count = Math.max(0, Math.floor(Number(raw && raw.unreadCount) || 0));
  return {
    title: 'Gina te informa',
    body:
      count === 1
        ? 'Tienes 1 novedad de tu granja. Ábrela en IwaGranja.'
        : 'Tienes ' + count + ' novedades de tu granja. Ábrelas en IwaGranja.',
    url: '/inicio',
    tag: 'gina-briefing',
  };
}

self.addEventListener('push', (event) => {
  let raw = null;
  try {
    raw = event.data ? event.data.json() : null;
  } catch {
    raw = null;
  }
  const payload = sanitizeBriefingPushPayload(raw);
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      tag: payload.tag,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      data: { url: payload.url },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/inicio';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          client.focus();
          if ('navigate' in client) client.navigate(targetUrl).catch(() => undefined);
          return;
        }
      }
      return self.clients.openWindow(targetUrl);
    })
  );
});
