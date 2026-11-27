// Uygulama dosyalarını telefonda saklar, internet olmasa da açılır.
// Güncelleme sonrası eski önbellek kalırsa AD değerini değiştirin (foto-v2 gibi).
const AD = 'foto-v3';
const DOSYALAR = ['./', 'index.html', 'manifest.json', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(AD).then((c) => c.addAll(DOSYALAR)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((k) => Promise.all(k.filter((x) => x !== AD).map((x) => caches.delete(x))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith(
    caches.match(r, { ignoreSearch: true }).then((c) => {
      const ag = fetch(r).then((res) => {
        if (res.ok) { const k = res.clone(); caches.open(AD).then((x) => x.put(r, k)); }
        return res;
      }).catch(() => c);
      return c || ag;
    })
  );
});
