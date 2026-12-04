import {chromium,webkit} from 'playwright';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..');
const html=await readFile(resolve(root,'index.html'),'utf8');
let deployment='legacy';const workerResponses=[];
// Reproduce the deployed V4 cache-first policy, including its query bypass.
const legacyWorker=`const CACHE='portefeuille-v4-valuation';
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(['./','./company.js'])).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).search)return;e.respondWith(caches.open(CACHE).then(async c=>(await c.match(e.request))||fetch(e.request)))})`;
const server=createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://localhost');let file=u.pathname.replace(/^\/mon-portefeuille\//,'')||'index.html';if(file.includes('..'))throw Error('path');
 let body=file==='index.html'?html:file==='sw.js'&&deployment==='legacy'?legacyWorker:await readFile(resolve(root,file));
 if(file==='sw.js')workerResponses.push({deployment,prefix:String(body).slice(0,100)});
 if(file==='sw.js'&&deployment==='fixed')body=String(body)+`\nself.addEventListener('message',e=>{if(e.data==='inspect')e.waitUntil((async()=>{const entries={};for(const k of await caches.keys())entries[k]=(await(await caches.open(k)).keys()).map(r=>r.url);e.ports[0].postMessage({version:CACHE,url:self.location.href,entries})})())});`;
 if(file==='index.html'&&deployment==='legacy')body=String(body).replaceAll('?v=4.0.1','').replace('<script src="boot.js"></script>','').replace('v4.0.1','v4.0.0');
 res.writeHead(200,{'Content-Type':({'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.svg':'image/svg+xml'})[extname(file)]||'text/plain','Cache-Control':'no-store'});res.end(body);
 }catch{res.writeHead(404);res.end('Not found')}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port+'/mon-portefeuille/';
const engine=process.env.BROWSER_ENGINE||'chromium',browser=await(engine==='webkit'?webkit:chromium).launch();let passed=0;
const check=(condition,label)=>{assert.ok(condition,label);passed++;console.log('PASS PWA '+label)};
const saved=JSON.stringify({trades:[],assets:{},key:'',fhKey:'TEST_PLACEHOLDER',watch:['AAA'],snapshots:[{t:1736000000000,value:123,gain:2}]});
try{
 const context=await browser.newContext({viewport:{width:402,height:874}}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(raw=>{if(!localStorage.getItem('mp-v1'))localStorage.setItem('mp-v1',raw)},saved);
 await page.goto(origin);await page.evaluate(async()=>{await navigator.serviceWorker.register('./sw.js');await navigator.serviceWorker.ready});await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 await page.evaluate(async()=>{const cache=await caches.open('portefeuille-v4-valuation');await cache.put('./company.js',new Response('throw Error("Obsolete cached company module")',{headers:{'Content-Type':'text/javascript'}}))});
 deployment='fixed';
 await page.goto(origin+'?update=1');
 check(await page.evaluate(()=>!!window.MPCompany),'nouveau HTML avec ancien worker : aucun ancien module mélangé');
 check(errors.length===0,'aucune exception de version pendant la transition');
 await page.evaluate(async()=>{window.previousController=navigator.serviceWorker.controller;const r=await navigator.serviceWorker.getRegistration();await r.update()});
 await page.waitForFunction(async()=>navigator.serviceWorker.controller!==window.previousController&&(await navigator.serviceWorker.getRegistration()).active?.state==='activated'&&(await caches.keys()).includes('portefeuille-v4-0-1'));
 console.log('PWA worker responses',JSON.stringify(workerResponses));
 if(engine==='chromium')for(const worker of context.serviceWorkers())console.log('PWA worker runtime',await worker.evaluate(async()=>({version:typeof CACHE!=='undefined'?CACHE:'unknown',cacheNames:await caches.keys()})).catch(e=>e.message));
 const cachedHTML=await page.evaluate(async()=>{const c=await caches.open('portefeuille-v4-0-1'),keys=(await c.keys()).map(r=>r.url),response=await c.match(new URL('./',location.href).href);if(!response){const worker=await new Promise(resolve=>{setTimeout(()=>resolve({noReply:true,active:navigator.serviceWorker.controller?.scriptURL}),2000);const channel=new MessageChannel();channel.port1.onmessage=e=>resolve(e.data);navigator.serviceWorker.controller.postMessage('inspect',[channel.port2])});throw Error('Document absent du cache : '+JSON.stringify({keys,location:location.href,worker}))}return response.text()});
 check(cachedHTML.includes('>v4.0.1</span>'),'le cache installé contient le nouveau document HTML');
 await page.goto(origin);
 check((await page.locator('.device-tag').textContent())==='v4.0.1','nouvelle version chargée à la même origine et au même chemin : '+await page.locator('.device-tag').textContent());
 check(await page.evaluate(()=>localStorage.getItem('mp-v1'))===saved,'mise à jour : stockage mp-v1 strictement inchangé');
 const keys=await page.evaluate(async()=>{const c=await caches.open('portefeuille-v4-0-1');return(await c.keys()).map(r=>r.url)});
 check(keys.some(k=>k.endsWith('company.js?v=4.0.1'))&&!keys.some(k=>/apikey=|token=/.test(k)),'fichiers versionnés en cache, aucune URL privée');
 // WebKit's offline navigation emulation bypasses service workers; stop the actual server instead.
 if(engine==='webkit')await new Promise(r=>server.close(r));else await context.setOffline(true);
 await page.reload();await page.locator('[data-tab="screener"]').click();
 check(await page.locator('#research-query').isVisible(),'après mise à jour : navigation hors ligne fonctionnelle');
 await context.close();
 if(engine==='webkit')await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const fresh=await browser.newContext({viewport:{width:402,height:874}}),broken=await fresh.newPage();
 await broken.route('**/company.js?v=*',route=>route.abort());
 await broken.goto('http://127.0.0.1:'+server.address().port+'/mon-portefeuille/');
 check(await broken.locator('#app-update button').isVisible(),'module indisponible : action de récupération visible');
 await broken.screenshot({path:'test-results/debug-recovery-'+engine+'.png'});
 await fresh.close();console.log(passed+' contrôles de mise à jour réussis.');
}finally{await browser.close();await new Promise(r=>server.close(r))}
