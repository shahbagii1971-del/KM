javascript
const CACHE_NAME = 'km-app-v7';
const TILE_CACHE = 'km-tiles-v1';
const APP_SHELL = [
    './',
    './index.html',
    './manifest.json',
    'https://unpkg.com/topojson-client@3/dist/topojson-client.min.js',
    'https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json'
];

self.addEventListener('install', (e) => {
    e.waitUntil(
        caches.open(CACHE_NAME).then((cache) =>
            Promise.all(
                APP_SHELL.map((url) =>
                    cache.add(url).catch(() => {})
                )
            )
        )
    );
    self.skipWaiting();
});

self.addEventListener('activate', (e) => {
    e.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(
                keys
                    .filter((k) => k !== CACHE_NAME && k !== TILE_CACHE)
                    .map((k) => caches.delete(k))
            )
        )
    );
    self.clients.claim();
});

self.addEventListener('fetch', (e) => {
    const req = e.request;
    if (req.method !== 'GET') return;

    // App shell (index.html) - always serve cached if offline
    if (req.mode === 'navigate') {
        e.respondWith(
            fetch(req)
                .then((res) => {
                    if (res && res.status === 200) {
                        const copy = res.clone();
                        caches.open(CACHE_NAME).then((c) => {
                            c.put('./index.html', copy.clone());
                            c.put('./', copy);
                        });
                    }
                    return res;
                })
                .catch(() =>
                    caches.match('./index.html', { ignoreSearch: true })
                        .then((r) => r || caches.match('./', { ignoreSearch: true }))
                )
        );
        return;
    }

    // Map tiles
    if (req.url.includes('mt1.google.com/vt')) {
        e.respondWith(
            caches.open(TILE_CACHE).then((cache) =>
                cache.match(req).then((cached) => {
                    if (cached) return cached;
                    return fetch(req)
                        .then((res) => {
                            if (res && res.status === 200) cache.put(req, res.clone());
                            return res;
                        })
                        .catch(() => cached || Response.error());
                })
            )
        );
        return;
    }

    // Everything else (Tailwind, FontAwesome, Leaflet, World Map, icons, images)
    // Cache-first so it works offline after one online load
    e.respondWith(
        caches.match(req, { ignoreSearch: true }).then((cached) => {
            if (cached) return cached;
            return fetch(req)
                .then((res) => {
                    if (res && (res.status === 200 || res.type === 'opaque')) {
                        const copy = res.clone();
                        caches.open(CACHE_NAME).then((c) => c.put(req, copy));
                    }
                    return res;
                })
                .catch(() => cached || Response.error());
        })
    );
});
