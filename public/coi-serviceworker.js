/*!
 * Lightweight Cross-Origin Isolation Service Worker for GitHub Pages / Static Hosts.
 * Injects `Cross-Origin-Opener-Policy: same-origin` + `Cross-Origin-Embedder-Policy: credentialless`
 * ONLY on HTML navigation requests so `SharedArrayBuffer` unlocks multi-threaded SIMD WASM (up to 8 threads)
 * for Kokoro-82M without intercepting cross-origin HuggingFace / jsDelivr / Gemini streams.
 */
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.mode !== 'navigate') {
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
        return new Response(response.body, {
          status: response.status,
          statusText: response.statusText,
          headers
        });
      })
      .catch(() => fetch(req))
  );
});
