/* Red primero y copia local si no hay conexión: así nunca se queda en una versión vieja. */
const COPIA = 'mundum-1';
const BASE = ['./', 'estilo.css', 'app.js', 'nucleo.js', 'vendor/marked.min.js', 'vendor/purify.min.js', 'vendor/highlight.min.js',
  'iconos/mundum.svg', 'fuentes/literata-latin-opsz-normal.woff2', 'fuentes/literata-latin-opsz-italic.woff2',
  'fuentes/instrument-sans-latin-wght-normal.woff2', 'fuentes/jetbrains-mono-latin-wght-normal.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(COPIA).then(c => c.addAll(BASE)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith('mundum-') && k !== COPIA).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copia = r.clone(); e.waitUntil(caches.open(COPIA).then(c => c.put(e.request, copia))); }
    return r;
  }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || Response.error()));
});
