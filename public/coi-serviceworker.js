/*!
 * Lightweight Cross-Origin Isolation Service Worker for GitHub Pages / Static Hosts.
 * Injects `Cross-Origin-Opener-Policy: same-origin` + `Cross-Origin-Embedder-Policy: credentialless`
 * + `Cross-Origin-Resource-Policy: same-origin` on same-origin HTML navigations AND dedicated Worker scripts
 * so `self.crossOriginIsolated === true` inside `kokoroWorker` (unlocking 8-thread SIMD WASM)
 * without touching cross-origin HuggingFace / jsDelivr / Gemini network streams.
 */
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) {
    return;
  }
  const needsIsolationHeaders =
    req.mode === 'navigate' ||
    req.destination === 'worker' ||
    req.destination === 'sharedworker' ||
    req.destination === 'script';
  if (!needsIsolationHeaders) {
    return;
  }
  if (req.cache === 'only-if-cached' && req.mode !== 'same-origin') {
    return;
  }

  event.respondWith(
    fetch(req)
      .then((response) => {
        if (!response || response.status === 0 || response.type === 'opaque') {
          return response;
        }
        const headers = new Headers(response.headers);
        headers.set('Cross-Origin-Opener-Policy', 'same-origin');
        headers.set('Cross-Origin-Embedder-Policy', 'credentialless');
        headers.set('Cross-Origin-Resource-Policy', 'same-origin');
        return new Response(response.body, {
          status: response.status,
          statusText: response.statusText,
          headers
        });
      })
      .catch(() => fetch(req))
  );
});
