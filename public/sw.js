// Lightweight installability service worker for RESQ (production only).
// Intentionally avoids caching Firebase Auth, Firestore, or Google Maps APIs.

const OFFLINE_FALLBACK_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta name="theme-color" content="#08090B" />
    <title>RESQ — Offline</title>
    <style>
      html, body {
        margin: 0;
        height: 100%;
        background: #08090B;
        color: #FFFFFF;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 24px;
        text-align: center;
      }
      .card {
        max-width: 340px;
        background: #111113;
        border: 1px solid rgba(255,255,255,0.1);
        border-radius: 20px;
        padding: 24px;
      }
      h1 { font-size: 18px; margin: 0 0 8px; }
      p { font-size: 14px; color: #A1A1AA; margin: 0 0 18px; line-height: 1.5; }
      a {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 100%;
        height: 44px;
        border-radius: 12px;
        background: #DC2626;
        color: #FFFFFF;
        font-weight: 600;
        font-size: 14px;
        text-decoration: none;
      }
    </style>
  </head>
  <body>
    <main class="card">
      <h1>Connection Unavailable</h1>
      <p>RESQ requires an active data connection for live GPS dispatch. For immediate help, call emergency services.</p>
      <a href="tel:112">Call Emergency 112</a>
    </main>
  </body>
</html>`;

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  // Never intercept cross-origin requests (Firebase Auth, Firestore, Google Maps, Fonts)
  if (url.origin !== self.location.origin) return;

  // Never intercept Firebase Auth handlers or backend API routes
  if (url.pathname.startsWith('/__/') || url.pathname.startsWith('/api/')) return;

  // Network-only pass-through for same-origin navigation & static assets (no stale cache)
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request).catch(
        () =>
          new Response(OFFLINE_FALLBACK_HTML, {
            status: 200,
            headers: { 'Content-Type': 'text/html; charset=utf-8' },
          })
      )
    );
    return;
  }

  event.respondWith(fetch(event.request));
});
