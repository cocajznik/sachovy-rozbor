// Engine (velký, neměnný) z mezipaměti, ostatní vždy čerstvé, bez připojení záložní kopie.
const C = 'rozbor-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('rozbor-') && x !== C).map(x => caches.delete(x)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const net = async () => { const r = await fetch(e.request, { cache: 'no-cache' }); if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(C).then(c => c.put(e.request, copy))); } return r; };
  e.respondWith(e.request.url.includes('/stockfish-') ? caches.match(e.request).then(h => h || net()) : net().catch(async () => (await caches.match(e.request)) || Response.error()));
});
