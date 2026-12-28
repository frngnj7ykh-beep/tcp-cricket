/* TCP Cricket — Offline-Resilient Service Worker */
const CACHE_NAME = 'tcp-cricket-shell-v20261228e';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './stats.js',
  './roles.js',
  './players-roles.js',
  './sync-guard.js',
  './batter-fix.js',
  './toss.js',
  './team-picker.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

function isCacheableGet(request) {
  if (request.method !== 'GET') return false;
  try {
    const url = new URL(request.url);
    // Never cache Firestore/Auth API traffic — SDK handles offline persistence
    if (
      url.hostname.includes('firestore.googleapis.com') ||
      url.hostname.includes('identitytoolkit.googleapis.com') ||
      url.hostname.includes('securetoken.googleapis.com') ||
      url.hostname.includes('googleapis.com') && url.pathname.includes('/v1/')
    ) {
      return false;
    }
    return url.origin === self.location.origin || url.hostname === 'www.gstatic.com';
  } catch (_) {
    return false;
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (!isCacheableGet(req)) return;

  const url = new URL(req.url);
  const isIcon = /\.(png|svg|ico|webp)$/i.test(url.pathname);
  const isSameOrigin = url.origin === self.location.origin;

  if (isIcon || !isSameOrigin) {
    // Cache-first for icons & pinned Firebase CDN SDK scripts
    event.respondWith(
      caches.match(req, { ignoreSearch: isSameOrigin }).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && (res.ok || res.type === 'opaque')) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        }).catch(() => cached);
      })
    );
    return;
  }

  // Network-first for HTML & JS so deploys arrive immediately when online,
  // falling back to cached shell when offline at the ground
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((cached) => {
        if (cached) return cached;
        if (req.mode === 'navigate') return caches.match('./index.html');
        return new Response('Offline', { status: 503, statusText: 'Offline' });
      }))
  );
});
