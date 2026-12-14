/* Praca bez internetu (tylko przez HTTPS albo localhost). Najpierw sieć: plik z sieci, gdy odpowie w 3,5 s, i od razu do pamięci.
 * Bez sieci albo przy wolnej sieci kopia z pamięci. Wzór: Tabliczka. */
const WERSJA = 'morfy-1e0eb6a994'; // podbija opublikuj.ps1 sumą plików
const LIMIT_MS = 3500;
const PLIKI = ['./', 'index.html', 'jezyk.css', 'styl.css', 'szablon.js', 'jezyk.js', 'app.js',
  'manifest.webmanifest', 'ikona.svg', 'ikona-180.png', 'ikona-192.png', 'ikona-512.png', 'ikona-maskowalna.png'];
self.addEventListener('install', (ev) => {
  ev.waitUntil(caches.open(WERSJA).then((c) => c.addAll(PLIKI.map((p) => new Request(p, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (ev) => {
  ev.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n !== WERSJA).map((n) => caches.delete(n)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (ev) => {
  const req = ev.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const zSieci = caches.open(WERSJA).then((c) => fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })
    .then(async (r) => { if (r.ok) await c.put(req, r.clone()); return r; }));
  ev.waitUntil(zSieci.catch(() => null));
  ev.respondWith((async () => {
    const r = await Promise.race([zSieci.catch(() => null), new Promise((ok) => setTimeout(ok, LIMIT_MS, null))]);
    if (r && r.ok) return r;
    const zPamieci = await caches.match(req, { ignoreSearch: true, cacheName: WERSJA });
    if (zPamieci) return zPamieci;
    return r || (await zSieci.catch(() => null)) || new Response('Brak sieci, a tego pliku nie ma w pamięci.', { status: 503 });
  })());
});