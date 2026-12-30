/* Network first, and the local copy when offline, so nobody gets stuck on an old version. */
const CACHE = 'mundum-11';
const FILES = ['./', 'src/style.css', 'src/core.js', 'src/strings.js', 'src/samples.js', 'src/files.js', 'src/drafts.js', 'src/render.js', 'src/writing.js', 'src/paste.js', 'src/editor.js', 'src/zip.js', 'src/formulas.js', 'src/docx.js', 'src/changes.js', 'src/folding.js', 'src/glass.js', 'src/motion.js', 'src/app.js',
  'vendor/marked.min.js', 'vendor/purify.min.js', 'vendor/highlight.min.js', 'vendor/katex.min.js', 'icons/mundum.svg',
  'fonts/literata-latin-opsz-normal.woff2', 'fonts/literata-latin-opsz-italic.woff2',
  'fonts/instrument-sans-latin-wght-normal.woff2', 'fonts/jetbrains-mono-latin-wght-normal.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(k => k.startsWith('mundum-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return r;
  }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || Response.error()));
});
