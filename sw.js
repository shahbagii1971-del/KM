javascript
const CACHE_NAME = 'km-app-v2';
const TILE_CACHE = 'km-tiles-v1';
const APP_SHELL = ['./', './index.html', './manifest.json'];

self.addEventListener('install', (e) => {
    e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(APP_SHELL)));
    self.skipWaiting();
});

self.addEventListener('activate', (e) => {
    e.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(keys.filter((k) => k !== CACHE_NAME && k !== TILE_CACHE).map((k) => caches.delete(k)))
        )
    );
    self.clients.claim();
});

self.addEventListener('fetch', (e) => {
    const url = e.request.url;
    if (e.request.mode === 'navigate') {
        e.respondWith(
            fetch(e.request).then((res) => {
                const copy = res.clone();
                caches.open(CACHE_NAME).then((c) => c.put('./index.html', copy));
                return res;
            }).catch(() => caches.match('./index.html'))
        );
        return;
    }
    if (url.includes('mt1.google.com/vt')) {
        e.respondWith(
            caches.open(TILE_CACHE).then((cache) =>
                cache.match(e.request).then((cached) => {
                    if (cached) return cached;
                    return fetch(e.request).then((res) => {
                        cache.put(e.request, res.clone());
                        return res;
                    }).catch(() => cached);
                })
            )
        );
        return;
    }
    e.respondWith(
        caches.match(e.request).then((cached) => cached || fetch(e.request).then((res) => {
            if (e.request.method === 'GET' && res.status === 200) {
                const copy = res.clone();
                caches.open(CACHE_NAME).then((c) => c.put(e.request, copy));
            }
            return res;
        }).catch(() => cached))
    );
});
