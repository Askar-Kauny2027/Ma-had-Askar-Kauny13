/* ============================================================================
   Service Worker — Askar Kauny Pesantren (APK Smart PWA)
   - Cache aset shell & ikon saja
   - Network-first untuk HTML/aplikasi agar pembaruan langsung terlihat
   - Request Supabase (login, REST, functions, auth, storage, realtime) TIDAK
     pernah di-cache dan selalu lewat jaringan
   ========================================================================== */
const CACHE_VERSION = 'apk-smart-v2';
const SHELL_FILES = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => Promise.allSettled(SHELL_FILES.map((u) => cache.add(new Request(u, { cache: 'reload' })))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function isBypass(url) {
  if (url.origin !== self.location.origin) return true; // Supabase / CDN / eksternal
  if (/supabase\.co$/i.test(url.hostname)) return true;
  if (/\/(rest|auth|functions|storage|realtime)(\/|$)/i.test(url.pathname)) return true;
  return false;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (isBypass(url)) return; // biarkan browser menangani langsung

  const isNavigate = req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html');
  const isStatic = /\.(png|jpg|jpeg|webp|svg|ico|css|woff2?|ttf)$/i.test(url.pathname);

  if (isNavigate) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then((c) => c.put('./index.html', copy)).catch(() => {});
          return res;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_VERSION);
          return (await cache.match('./index.html')) || (await cache.match('./')) ||
            new Response('<h1>Offline</h1><p>Aplikasi belum tersimpan di cache. Sambungkan internet lalu muat ulang.</p>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
        })
    );
    return;
  }

  if (isStatic) {
    event.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE_VERSION).then((c) => c.put(req, copy)).catch(() => {});
        return res;
      }))
    );
    return;
  }

  // Dokumen/aset lain: network-first, fallback cache
  event.respondWith(
    fetch(req)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE_VERSION).then((c) => c.put(req, copy)).catch(() => {});
        return res;
      })
      .catch(() => caches.match(req))
  );
});
