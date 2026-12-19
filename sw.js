/**
 * ColdBend Pro — Çevrimdışı Saha Kullanımı Service Worker (Network-First App Shell)
 * Harici API / kimlik doğrulama isteklerini asla önbelleklemez.
 */
const CACHE_NAME = 'coldbend-pro-shell-v1';
const SHELL_ASSETS = [
  './',
  './index.html',
  './style.css',
  './auth-gate.js',
  './engine.js',
  './db.js',
  './viewer3d.js',
  './app.js',
  './lib/three.min.js',
  './lib/OrbitControls.js',
  './lib/three-fallback.js',
  './manifest.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL_ASSETS))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  let url;
  try {
    url = new URL(event.request.url);
  } catch (_) {
    return;
  }
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(event.request).then((cached) => {
        if (cached) return cached;
        if (event.request.mode === 'navigate') return caches.match('./index.html');
        return undefined;
      }))
  );
});
