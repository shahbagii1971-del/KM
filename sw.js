javascript
const CACHE_NAME = 'km-app-v5';
const TILE_CACHE = 'km-tiles-v1';
const APP_SHELL = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png'];
const CDN_ASSETS = [
    'https://cdn.tailwindcss.com',
    'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css',
    'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
    'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
    'https://unpkg.com/topojson-client@3/dist/topojson-client.min.js',
    'https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json'
];

self.addEventListener('install', (e) => {
    e.waitUntil(
        caches.open(CACHE_NAME).then((cache) =>
            Promise.all([
                ...APP_SHELL.map((url) =>
                    fetch(url, { cache: 'reload' })
                        .then((res) => (res && res.ok ? cache.put(url, res) : null))
                        .catch(() => null)
                ),
                ...CDN_ASSETS.map((url) =>
                    fetch(url)
                        .then((res) => (res && (res.ok || res.type === 'opaque') ? cache.put(url, res) : null))
                        .catch(() => null)
                )
            ])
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

    if (req.mode === 'navigate') {
        e.respondWith(
            caches.match('./index.html', { ignoreSearch: true }).then((cachedShell) => {
                const networkFetch = fetch(req)
                    .then((res) => {
                        if (res && res.status === 200) {
                            const copy = res.clone();
                            caches.open(CACHE_NAME).then((c) => c.put('./index.html', copy));
                        }
                        return res;
                    })
                    .catch(() => cachedShell || caches.match('./', { ignoreSearch: true }));

                return cachedShell || networkFetch;
            })
        );
        return;
    }

    const url = req.url;
    if (url.includes('mt1.google.com/vt')) {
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
