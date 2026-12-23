javascript
// ... existing code ...
const CACHE_NAME = 'km-app-v12';
const TILE_CACHE = 'km-tiles-v1';
const WORLD_URLS = [
    'https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json',
    'https://unpkg.com/world-atlas@2/countries-110m.json',
    'https://unpkg.com/topojson-client@3/dist/topojson-client.min.js'
];
const APP_SHELL = [
    './',
    './index.html',
    './manifest.json',
    ...WORLD_URLS
];

self.addEventListener('install', (e) => {
    e.waitUntil(
        caches.open(CACHE_NAME).then((cache) =>
            Promise.all(
                APP_SHELL.map((url) =>
                    fetch(new Request(url, { mode: 'cors', cache: 'reload' }))
                        .then((res) => {
                            if (res && res.ok) return cache.put(url, res);
                        })
                        .catch(() => {})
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

async function matchAnyCache(req) {
    const exact = await caches.match(req, { ignoreSearch: true });
    if (exact) return exact;
    if (req.url.includes('countries-110m.json')) {
        for (const u of [
            'https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json',
            'https://unpkg.com/world-atlas@2/countries-110m.json'
        ]) {
            const hit = await caches.match(u);
            if (hit) return hit;
        }
    }
    if (req.url.includes('topojson-client')) {
        const hit = await caches.match('https://unpkg.com/topojson-client@3/dist/topojson-client.min.js');
        if (hit) return hit;
    }
    return null;
}

self.addEventListener('fetch', (e) => {
    const req = e.request;
    if (req.method !== 'GET') return;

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
                        .catch(() => cached || new Response('', { status: 504 }));
                })
            )
        );
        return;
    }

    e.respondWith(
        matchAnyCache(req).then((cached) => {
            if (cached) return cached;
            return fetch(req)
                .then((res) => {
                    if (res && (res.status === 200 || res.type === 'opaque')) {
                        const copy = res.clone();
                        caches.open(CACHE_NAME).then((c) => c.put(req, copy));
                    }
                    return res;
                })
                .catch(() => cached || new Response('', { status: 504 }));
        })
    );
});
