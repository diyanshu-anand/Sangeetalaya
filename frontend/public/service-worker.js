
const CACHE_NAME = "sangeetalaya-static-v1";

const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.json",
  "./logo192.png",
  "./logo512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(APP_SHELL);
    })
  );

  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter(
            (cacheName) =>
              cacheName.startsWith("sangeetalaya-") &&
              cacheName !== CACHE_NAME
          )
          .map((cacheName) => caches.delete(cacheName))
      );
    })
  );

  self.clients.claim();
});

// Cache only same-origin static assets.
// Never cache API responses, authentication, payments, or live-class data.

self.addEventListener("fetch", (event) => {
  const request = event.request;

  if (request.method !== "GET") return;

  const url = new URL(request.url);

  if (url.origin !== self.location.origin) return;

  // Never cache backend API requests.
  if (url.pathname.includes("/api/")) return;

  // Serve the cached app shell when offline navigation fails.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const cachedPage = await caches.match(
          new URL("./index.html", self.registration.scope).href
        );

        return cachedPage || Response.error();
      })
    );
    return;
  }

  // Cache only static assets.
  const isStaticAsset =
    /\.(?:js|css|png|jpg|jpeg|svg|ico|woff2?)$/i.test(url.pathname);

  if (!isStaticAsset) return;

  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      if (cachedResponse) return cachedResponse;

      return fetch(request).then(async (networkResponse) => {
        if (networkResponse.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, networkResponse.clone());
        }

        return networkResponse;
      });
    })
  );
});
