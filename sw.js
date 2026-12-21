// Evacuations Mobile PWA Service Worker — Offline-First (Core + Lazy OCR Model Cache)
const CORE_CACHE = "evac-pwa-core-v3.5.1";
const OCR_CACHE = "evac-pwa-ocr-v1.1";
const CORE_ASSETS = [
    "./",
    "./index.html",
    "./manifest.json"
];

self.addEventListener("install", function (event) {
    event.waitUntil(
        caches.open(CORE_CACHE).then(function (cache) {
            return cache.addAll(CORE_ASSETS);
        }).then(function () {
            return self.skipWaiting();
        })
    );
});

self.addEventListener("activate", function (event) {
    event.waitUntil(
        caches.keys().then(function (keys) {
            return Promise.all(
                keys.filter(function (k) { return k !== CORE_CACHE && k !== OCR_CACHE; })
                    .map(function (k) { return caches.delete(k); })
            );
        }).then(function () {
            return self.clients.claim();
        })
    );
});

self.addEventListener("fetch", function (event) {
    var req = event.request;
    if (req.method !== "GET") return;
    var url = new URL(req.url);
    // Strict same-origin policy: never proxy or cache third-party origins
    if (url.origin !== self.location.origin) return;

    // Cache-First for static OCR engine + ONNX/ORT models + WASM (heavy immutable assets)
    if (url.pathname.indexOf("/ocr/") !== -1) {
        event.respondWith(
            caches.open(OCR_CACHE).then(function (cache) {
                return cache.match(req).then(function (cached) {
                    if (cached) return cached;
                    return fetch(req).then(function (resp) {
                        if (resp && resp.ok) cache.put(req, resp.clone());
                        return resp;
                    });
                });
            })
        );
        return;
    }

    // Network-First with offline cache fallback for HTML / manifest / icons
    event.respondWith(
        fetch(req).then(function (resp) {
            if (resp && resp.ok) {
                var clone = resp.clone();
                caches.open(CORE_CACHE).then(function (cache) { cache.put(req, clone); });
            }
            return resp;
        }).catch(function () {
            return caches.match(req).then(function (cached) {
                return cached || caches.match("./index.html");
            });
        })
    );
});
