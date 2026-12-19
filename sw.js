const CACHE_NAME = 'watercam-v62';
const ASSETS = [
  './',
  './index.html',
  './intro.html',
  './calibrate.html',
  './style.css',
  './calibrate.css',
  './config.js',
  './exif.js',
  './vault.js',
  './engine_v2.js',
  './presets_v2.js',
  './templates.js',
  './app.js',
  './calibrate.js',
  './calibrate_schema.js',
  './calibrate_controls.js',
  './calibrate_inspector.js',
  './icon.svg',
  './assets/fonts/time-num.woff',
  './assets/fonts/tag-heavy.woff',
  './manifest.webmanifest',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
