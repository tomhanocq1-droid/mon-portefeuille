const CACHE = 'portefeuille-v5-0-0';
const SHELL = ['./', './index.html', './manifest.json', './icon.svg', './app.css', './core.js', './network.js', './portfolio.js', './research.js', './calendar.js', './valuation.js', './market.js', './company.js', './analysis.css', './boot.js','./appearance.js','./interface.js'].map(path => /\.(js|css)$/.test(path) ? path+'?v=5.0.0' : path);
const SEC_CACHE = 'mp-public-sec';
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL.map(path => new Request(path, {cache: 'reload'})))).then(() => self.skipWaiting())));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('portefeuille-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim())));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url), base = new URL('./', self.location.href);
  const rawSEC = url.origin === 'https://raw.githubusercontent.com' && /^\/tomhanocq1-droid\/mon-portefeuille\/main\/data\/sec\/(index|[A-Z0-9.-]+)\.json$/.test(url.pathname);
  if (event.request.method !== 'GET' || (url.origin !== base.origin && !rawSEC)) return;
  const relative = url.pathname.slice(base.pathname.length);
  // No third-party response or URL containing a key is ever cached.
  const shell = SHELL.some(path => new URL(path, base).href === url.href);
  const sec = rawSEC || /^data\/sec\/(index|[A-Z0-9.-]+)\.json$/.test(relative);
  if ((!shell && !sec) || (sec && url.search)) return;
  event.respondWith((async () => {
    const cache = await caches.open(sec ? SEC_CACHE : CACHE);
    // Serve one coherent shell version; activation replaces the full shell atomically.
    if (shell) return (await cache.match(event.request)) || fetch(event.request);
    try {
      const response = await fetch(event.request, { cache: 'no-cache' });
      if (response.ok) try { await cache.put(event.request, response.clone()); } catch { /* A full disposable cache must not discard a valid network response. */ }
      if (!response.ok) return (await cache.match(event.request)) || response;
      return response;
    } catch { return (await cache.match(event.request)) || Response.error(); }
  })());
});
