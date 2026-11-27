// Uygulama dosyalarını telefonda saklar, internet olmasa da açılır.
// Güncelleme sonrası eski önbellek kalırsa AD değerini değiştirin (foto-v2 gibi).
const AD = 'foto-v4';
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
  const u = new URL(r.url);
  // Galeriden "Paylaş → Ekspertiz Foto" ile gelen fotolar
  if (r.method === 'POST' && u.origin === location.origin && u.pathname.endsWith('/paylas')) {
    e.respondWith((async () => {
      try {
        const fd = await r.formData();
        const c = await caches.open('paylasilan');
        let i = 0;
        for (const f of fd.getAll('fotolar')) {
          if (typeof f === 'string') continue;
          await c.put(
            new URL('paylasilan-' + Date.now() + '-' + (i++), self.registration.scope).href,
            new Response(f, { headers: { 'Content-Type': f.type || 'image/jpeg', 'X-Ad': encodeURIComponent(f.name || 'foto.jpg') } })
          );
        }
      } catch (err) {}
      return Response.redirect(new URL('./?paylasildi=1', self.registration.scope).href, 303);
    })());
    return;
  }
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
