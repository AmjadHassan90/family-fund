// بيخلي التطبيق يفتح بدون إنترنت: الشبكة أولاً، والنسخة المخزنة احتياط
const CACHE = 'fund-v11';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'manifest.webmanifest', 'crescent-192.png', 'crescent-512.png'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return; // ما بنخزن طلبات GitHub
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request))
  );
});
