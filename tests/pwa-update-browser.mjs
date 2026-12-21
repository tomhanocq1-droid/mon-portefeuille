import {chromium,webkit} from 'playwright';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..');
const html=await readFile(resolve(root,'index.html'),'utf8');
const {version}=JSON.parse(await readFile(resolve(root,'package.json'),'utf8'));
const cacheName='portefeuille-v'+version.replaceAll('.','-'), versionTag='>v'+version+'</span>';
let deployment='legacy',catalogOnline=false;
// Reproduce the deployed V4 cache-first policy, including its query bypass.
const legacyWorker=`const CACHE='portefeuille-v4-valuation';
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(['./','./company.js'])).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).search)return;e.respondWith(caches.open(CACHE).then(async c=>(await c.match(e.request))||fetch(e.request)))})`;
const server=createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://localhost');let file=u.pathname.replace(/^\/mon-portefeuille\//,'')||'index.html';if(file.includes('..'))throw Error('path');
 // The Radar requests the index on startup. A new valid response would legitimately replace the
 // migration marker. Exercise the outage, network recovery and offline reuse as separate steps.
 if(file==='data/sec/index.json'){
   res.writeHead(catalogOnline?200:503,{'Content-Type':'application/json','Cache-Control':'no-store'});
   res.end(JSON.stringify(catalogOnline?{version:2,companies:[],marker:'reconnected'}:{error:'offline'}));return;
 }
 let body=file==='index.html'?html:file==='sw.js'&&deployment==='legacy'?legacyWorker:await readFile(resolve(root,file));
 if(file==='index.html'&&deployment==='legacy')body=String(body).replaceAll('?v='+version,'').replace(/<script src="boot\.js">\s*<\/script>/,'').replace('v'+version,'v4.0.0');
 res.writeHead(200,{'Content-Type':({'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.svg':'image/svg+xml'})[extname(file)]||'text/plain','Cache-Control':'no-store'});res.end(body);
 }catch{res.writeHead(404);res.end('Not found')}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port+'/mon-portefeuille/';
const engine=process.env.BROWSER_ENGINE||'chromium',browser=await(engine==='webkit'?webkit:chromium).launch();let passed=0;
const check=(condition,label)=>{assert.ok(condition,label);passed++;console.log('PASS PWA '+label)};
const saved=JSON.stringify({trades:[],assets:{},key:'',fhKey:'TEST_PLACEHOLDER',watch:['AAA'],snapshots:[{t:1736000000000,value:123,gain:2}]});
try{
 const context=await browser.newContext({viewport:{width:402,height:874}}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(raw=>{if(!localStorage.getItem('mp-v1'))localStorage.setItem('mp-v1',raw)},saved);
 await page.goto(origin+'#portefeuille');await page.evaluate(async()=>{await navigator.serviceWorker.register('./sw.js');await navigator.serviceWorker.ready});await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 await page.evaluate(async()=>{const cache=await caches.open('portefeuille-v4-valuation');await cache.put('./data/sec/index.json',Response.json({version:2,companies:[],marker:'migration-test'}));await cache.put('./company.js',new Response('throw Error("Obsolete cached company module")',{headers:{'Content-Type':'text/javascript'}}))});
 deployment='fixed';
 await page.goto(origin+'?update=1'+'#portefeuille');
 check(await page.evaluate(()=>!!window.MPCompany),'nouveau HTML avec ancien worker : aucun ancien module mélangé');
 check(errors.length===0,'aucune exception de version pendant la transition');
 await page.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();await r.update()});
 // CacheStorage creates a name at install start. Wait for activation AND populated entries.
 await (async()=>{for(let attempt=0;attempt<400;attempt++){if(await page.evaluate(async({cacheName,versionTag})=>{const r=await navigator.serviceWorker.getRegistration();if(r.installing||r.waiting||r.active?.state!=='activated'||(await caches.keys()).includes('portefeuille-v4-valuation'))return false;const c=await caches.open(cacheName),response=await c.match(new URL('./',location.href).href);return !!response&&(await response.text()).includes(versionTag)},{cacheName,versionTag}))return;await page.waitForTimeout(50)}throw Error('Activation du cache incomplète après 20 secondes')})();
 const cachedHTML=await page.evaluate(async(cacheName)=>{const c=await caches.open(cacheName);return(await c.match(new URL('./',location.href).href)).text()},cacheName);
 check(cachedHTML.includes(versionTag),'le cache installé contient le nouveau document HTML');
 await page.goto(origin+'#portefeuille');
 check((await page.locator('.device-tag').textContent())==='v'+version,'nouvelle version chargée à la même origine et au même chemin : '+await page.locator('.device-tag').textContent());
 check(await page.evaluate(()=>localStorage.getItem('mp-v1'))===saved,'mise à jour : stockage mp-v1 strictement inchangé');
 check(await page.evaluate(async()=>{const cache=await caches.open('mp-public-sec');return (await (await cache.match(new URL('./data/sec/index.json',location.href))).json()).marker==='migration-test'}),'catalogue SEC mis en cache préservé pendant la mise à jour');
 await page.waitForFunction(()=>typeof secData!=='undefined'&&secData?.marker==='migration-test');
 check(await page.evaluate(()=>secData.marker==='migration-test'),'le Radar relit le catalogue migré pendant une panne SEC');
 catalogOnline=true;
 await page.locator('nav [data-tab="radar"]').click();
 await page.locator('#radar-refresh').click();
 await page.waitForFunction(()=>secData?.marker==='reconnected');
 check(await page.evaluate(async()=>{const cache=await caches.open('mp-public-sec');return (await (await cache.match(new URL('./data/sec/index.json',location.href))).json()).marker==='reconnected'}),'nouveau catalogue enregistré après rétablissement du réseau');
 const keys=await page.evaluate(async(cacheName)=>{const c=await caches.open(cacheName);return(await c.keys()).map(r=>r.url)},cacheName);
 check(['discovery.js','discovery.css','discovery-view.js','research-performance.js','strategies.js','strategy.css','strategy-view.js','radar.js','radar.css','radar-view.js','refresh-report.js'].every(asset=>keys.some(k=>k.endsWith('/'+asset+'?v='+version)))&&!keys.some(k=>/apikey=|token=/.test(k)),'fichiers versionnés en cache, aucune URL privée');
 await page.locator('#analysis-return').click();
 await page.waitForFunction(()=>document.querySelector('#d-body .d-hero,#d-body .d-empty')&&!document.getElementById('d-refresh').disabled);
 const day=await page.evaluate(async()=>{const cache=await caches.open('mp-public-discovery-v7');return (await (await cache.match(new URL('./data/discovery/index.json',location.href))).json()).latest.day});
 check(/^\d{4}-\d{2}-\d{2}$/.test(day),'rapport daté conservé avant déconnexion');
 // WebKit's offline navigation emulation bypasses service workers; stop the actual server instead.
 if(engine==='webkit')await new Promise(r=>server.close(r));else await context.setOffline(true);
 await page.reload();
 await page.locator('#d-status').filter({hasText:'conservée'}).waitFor();
 check(await page.locator('#d-body .d-hero,#d-body .d-empty').first().isVisible()&&await page.locator('#d-refresh').isEnabled(),'dernière analyse accessible après fermeture du réseau');
 await page.locator('#discovery [data-go=settings]').click();await page.locator('#d-explorer').click();
 await page.waitForFunction(()=>typeof secData!=='undefined'&&secData?.marker==='reconnected');
 check(await page.evaluate(()=>!!window.MPStrategyUI&&!!window.MPRadarView&&secData.marker==='reconnected'),'Radar hors ligne et dernière version du catalogue retrouvés');
 check(await page.locator('#research-query').isVisible(),'après mise à jour : navigation hors ligne fonctionnelle');
 await context.close();
 if(engine==='webkit')await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const fresh=await browser.newContext({viewport:{width:402,height:874}}),broken=await fresh.newPage();
 await broken.route('**/company.js?v=*',route=>route.abort());
 await broken.goto('http://127.0.0.1:'+server.address().port+'/mon-portefeuille/'+'#portefeuille');
 check(await broken.locator('#app-update button').isVisible(),'module indisponible : action de récupération visible');
 await broken.screenshot({path:'test-results/debug-recovery-'+engine+'.png'});
 await fresh.close();console.log(passed+' contrôles de mise à jour réussis.');
}finally{await browser.close();await new Promise(r=>server.close(r))}
