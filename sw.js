const CACHE = 'portefeuille-v7-0-0';
const SHELL = ['./', './index.html', './manifest.json', './icon.svg', './app.css', './core.js', './network.js', './portfolio.js', './research.js', './calendar.js', './valuation.js', './market.js', './company.js', './analysis.css', './boot.js','./appearance.js','./interface.js','./refresh-report.js','./convictions.js','./conviction-store.js','./reverse-view.js','./conviction-view.js','./radar.js','./radar-view.js','./radar.css','./strategies.js','./strategy-view.js','./strategy.css','./discovery.js','./research-performance.js','./discovery-view.js','./discovery.css'].map(path => /\.(js|css)$/.test(path) ? path+'?v=7.0.0' : path);
const SEC_CACHE = 'mp-public-sec';
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL.map(path => new Request(path, {cache: 'reload'})))).then(() => self.skipWaiting())));
function isPublicSec(url, base) {
  if (url.search) return false;
  const pattern=/^(?:index|[A-Z0-9.-]+)\.json$/;
  const raw='https://raw.githubusercontent.com/tomhanocq1-droid/mon-portefeuille/main/data/sec/';
  const local=new URL('data/sec/',base).href;
  return [local,raw].some(prefix=>url.href.startsWith(prefix)&&pattern.test(url.href.slice(prefix.length)));
}
self.addEventListener('activate', event => event.waitUntil((async () => {
  const base=new URL('./',self.location.href);
  const target=await caches.open(SEC_CACHE);
  const old=(await caches.keys()).filter(key=>key.startsWith('portefeuille-')&&key!==CACHE);
  for(const name of old){
    const previous=await caches.open(name);
    let copied=true;
    for(const request of await previous.keys()){
      if(!isPublicSec(new URL(request.url),base))continue;
      try{
        if(!await target.match(request)){const response=await previous.match(request);if(response?.ok)await target.put(request,response);}
      }catch{copied=false;}
    }
    if(copied)await caches.delete(name);
  }
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url), base = new URL('./', self.location.href);
  // A local view fragment is not part of the asset identity. Keep every query parameter.
  url.hash='';
  const rawSEC = url.origin === 'https://raw.githubusercontent.com' && /^\/tomhanocq1-droid\/mon-portefeuille\/main\/data\/sec\/(index|[A-Z0-9.-]+)\.json$/.test(url.pathname);
  if (event.request.method !== 'GET' || (url.origin !== base.origin && !rawSEC)) return;
  if(url.origin===base.origin&&!url.pathname.startsWith(base.pathname))return;
  // No third-party response or URL containing a key is ever cached.
  const shell = SHELL.some(path => new URL(path, base).href === url.href);
  const sec=isPublicSec(url,base);
  if ((!shell && !sec) || (sec && url.search)) return;
  event.respondWith((async () => {
    const cache = await caches.open(sec ? SEC_CACHE : CACHE);
    // Serve one coherent shell version; activation replaces the full shell atomically.
    if (shell) return (await cache.match(url.href)) || fetch(event.request);
    try {
      const response = await fetch(event.request, { cache: 'no-cache' });
      if (response.ok) try { await cache.put(event.request, response.clone()); } catch { /* A full disposable cache must not discard a valid network response. */ }
      if (!response.ok) return (await cache.match(event.request)) || response;
      return response;
    } catch { return (await cache.match(event.request)) || Response.error(); }
  })());
});
