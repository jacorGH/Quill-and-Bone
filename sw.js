// Offline cache for the app shell. Bump VERSION whenever you push changes.
const VERSION = 'qab-v0.7.1';
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css',
  'js/main.js', 'js/game.js', 'js/renderer.js', 'js/gl.js', 'js/math.js', 'js/pixel.js', 'js/art.js',
  'js/world.js', 'js/regions.js', 'js/content.js', 'data/world.json', 'data/assets.json', 'js/entities.js', 'js/fx.js', 'js/ui.js', 'js/input.js', 'js/audio.js', 'js/data.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/keyart.jpg', 'icons/favicon-48.png',
];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
// network-first so GitHub pushes show up right away; cache is the offline fallback
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then((r) => { const copy = r.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request)));
});
