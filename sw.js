javascript
const CACHE_NAME = 'km-app-v13';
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
                            if (res && (res.ok || res.type === 'opaque')) {
                                return cache.put(url, res);
                            }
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

    if (req.mode === 'navigate') {
        return (
            (await caches.match('./index.html', { ignoreSearch: true })) ||
            (await caches.match('./', { ignoreSearch: true }))
        );
    }

    if (req.url.includes('countries-110m.json')) {
        for (const u of [
            'https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json',
            'https://unpkg.com/world-atlas@2/countries-110m.json'
        ]) {
            const hit = await caches.match(u, { ignoreSearch: true });
            if (hit) return hit;
        }
    }

    if (req.url.includes('topojson-client')) {
        return await caches.match(
            'https://unpkg.com/topojson-client@3/dist/topojson-client.min.js',
            { ignoreSearch: true }
        );
    }

    return null;
}

self.addEventListener('fetch', (e) => {
    const req = e.request;
    if (req.method !== 'GET') return;

    // 1. Page navigations: Cache-first, update in background so offline never shows "You're offline"
    if (req.mode === 'navigate') {
        e.respondWith(
            caches.open(CACHE_NAME).then(async (cache) => {
                const cached =
                    (await cache.match('./index.html', { ignoreSearch: true })) ||
                    (await cache.match('./', { ignoreSearch: true })) ||
                    (await caches.match(req, { ignoreSearch: true }));

                const networkFetch = fetch(req)
                    .then((res) => {
                        if (res && res.status === 200) {
                            cache.put('./index.html', res.clone());
                            cache.put('./', res.clone());
                        }
                        return res;
                    })
                    .catch(() => null);

                return cached || (await networkFetch) || new Response('Offline', { status: 503 });
            })
        );
        return;
    }

    // 2. Google Map tiles: Cache-first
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

    // 3. Everything else (including countries-110m.json & topojson-client): Cache-first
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
