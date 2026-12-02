import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { serve } from '../scripts/serve.mjs';
const require = createRequire(import.meta.url);
const { chromium, webkit } = process.env.PLAYWRIGHT_MODULE ? require(process.env.PLAYWRIGHT_MODULE) : await import('playwright');
const root = resolve(import.meta.dirname, '..'), server = await serve(root, 0), port = server.address().port;
const engine = process.env.BROWSER_ENGINE === 'webkit' ? webkit : chromium;
const browser = await engine.launch(process.env.BROWSER_EXECUTABLE ? { executablePath: process.env.BROWSER_EXECUTABLE } : {});
const evidence = resolve(process.env.TEST_OUTPUT || 'test-results'); await mkdir(evidence, { recursive: true });
let passed = 0;
const check = (condition, name) => { assert.ok(condition, name); passed++; console.log('PASS ' + name); };
const fakeState = { trades: [{ uid: 'test-buy', type: 'buy', id: 'TEST', name: 'Position de test', date: '2025-01-02', qty: 2, amount: 100, fee: 1 }], assets: { TEST: { symbol: 'TEST', currency: 'EUR', price: 60 } }, key: 'TWELVE_TEST_PLACEHOLDER', fmpKey: 'FMP_TEST_PLACEHOLDER', fhKey: 'FINNHUB_TEST_PLACEHOLDER', watch: ['TEST'], manualEvents: [], snapshots: [{t:1736000000000,value:120,gain:19}], research: { legacy: { source: 'FMP' } } };
// Synthetic values are restricted to intercepted requests in this test context.
const fakeIndex={version:1,total:3,processed:3,generatedAt:'2026-12-01T06:00:00Z',companies:[{symbol:'TEST',name:'Entreprise synthétique de test',cik:1,year:2025,periodEnd:'2025-12-31',attemptedAt:'2026-12-01',values:[.15,.12,.20,2,-.01,.15],reasons:[],status:'ready'},{symbol:'MISS',name:'Données manquantes de test',cik:2,attemptedAt:'2026-12-01',year:2025,periodEnd:'2025-12-31',values:[null,null,null,null,null,null]},{symbol:'FIVE',name:'Cinq critères de test',cik:3,attemptedAt:'2026-12-01',year:2025,periodEnd:'2025-12-31',values:[.15,.12,.20,2,.02,.15]}]};
try {
 const context = await browser.newContext({viewport:{width:393,height:852},deviceScaleFactor:1,isMobile:true,hasTouch:true,locale:'fr-FR',timezoneId:'Europe/Paris'});
 const page = await context.newPage(); const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.log('PAGE ERROR '+e.message)});page.on('dialog',d=>d.accept());
 let fmpRequests=0, calendarRequests=0;
 await context.route(/^https:\/\//,route=>{const url=route.request().url();if(url.includes('financialmodelingprep'))fmpRequests++;if(url.includes('calendar/earnings')){calendarRequests++;return route.fulfill({json:{earningsCalendar:[{symbol:'TEST',date:'2026-12-03',hour:'amc'},{symbol:'FIVE',date:'2026-12-10',hour:'bmo'}]}})}return route.fulfill({status:503,json:{error:'test offline'}})});
 await page.route('**/data/sec/index.json',route=>route.fulfill({json:fakeIndex}));
 await page.route('**/data/sec/TEST.json',route=>route.fulfill({json:{annual:[{end:'2025-12-31',revenue:100,fcf:20,roce:.2,shares:10}]}}));
 await page.clock.install({time:new Date('2026-12-01T10:00:00+01:00')});
 await page.addInitScript(state=>{if(!localStorage.getItem('mp-v1'))localStorage.setItem('mp-v1',JSON.stringify(state));},fakeState);
 await page.goto(`http://127.0.0.1:${port}`);await page.waitForTimeout(100);
 check((await page.locator('#value').textContent()).includes('120'),'valorisation existante préservée');
 const state=await page.evaluate(()=>JSON.parse(localStorage.getItem('mp-v1')));
 check(JSON.stringify(state.trades)===JSON.stringify(fakeState.trades),'transactions inchangées');
 check(state.key===fakeState.key&&state.fmpKey===fakeState.fmpKey&&state.fhKey===fakeState.fhKey,'trois clés conservées');
 check(await page.evaluate(()=>!!localStorage.getItem('mp-v1-before-sec-v1')),'copie de secours locale créée');
 await page.locator('[data-tab="screener"]').click();await page.locator('.stock-card').first().waitFor();
 check(await page.locator('.stock-card').count()===3,'catalogue complet affiché');
 await page.locator('[data-score="6"]').click();check(await page.locator('.stock-card').count()===1,'filtre 6/6 exact');
 await page.locator('[data-score="5"]').click();check(await page.locator('.stock-card').count()===2,'filtre 5/6 et 6/6');
 await page.locator('[data-company="TEST"]').click();await page.locator('#annual-detail table').waitFor();check(await page.locator('.ratio-row').count()===6,'détail des six ratios et exercices');await page.locator('#close-company').click();
 await page.locator('[data-watch="FIVE"]').click();await page.reload();await page.locator('[data-tab="screener"]').click();await page.locator('.stock-card').first().waitFor();await page.locator('[data-score="watch"]').click();check(await page.locator('.stock-card').count()===2,'favoris persistants après rechargement');
 await page.locator('#research-query').fill('<img src=x onerror=alert(1)>');check(await page.locator('.stock-card').count()===0,'recherche malveillante rendue sans injection');
 await page.locator('[data-tab="calendar"]').click();await page.locator('#calendar-status').filter({hasText:'actualisé'}).waitFor();
 check(await page.locator('#cal-grid button').count()===42,'véritable grille mensuelle de 42 jours');
 check((await page.locator('#next-event').textContent()).includes('J − 2'),'compte à rebours exact en jours');
 await page.locator('[data-scope="portfolio"]').click();check(await page.locator('.event-card').count()===1,'filtre portefeuille');
 await page.locator('[data-scope="all"]').click();check(await page.locator('.event-card').count()===2,'filtre marché');
 check(await page.locator('.event-status.confirmed').count()===0,'aucune confirmation Finnhub inventée');
 await page.locator('[data-day="2026-12-03"]').click();check(await page.locator('.event-card').count()===1,'sélection d’un jour');
 await page.locator('#cal-clear').click();await page.locator('#cal-next').click();check((await page.locator('#cal-month').textContent()).includes('janvier 2027'),'passage de décembre à janvier');
 await page.locator('#cal-prev').click();await page.locator('#cal-refresh').click();check(calendarRequests===1,'cache et anti-rebond évitent appels répétés');
 for(const width of [320,393,440,1024]){await page.setViewportSize({width,height:900});check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'aucun débordement à '+width+'px')}
 check(fmpRequests===0,'aucun appel FMP');check(errors.length===0,'aucune erreur JavaScript : '+errors.join('; '));

 await page.locator('[data-tab="settings"]').click();
 const downloadPromise=page.waitForEvent('download');await page.locator('#backup').click();const download=await downloadPromise;const backup=JSON.parse(await (await import('node:fs/promises')).readFile(await download.path(),'utf8'));
 check(!('key' in backup)&&!('fhKey' in backup)&&!('fmpKey' in backup),'export normal sans aucune clé');
 const beforeInvalid=await page.evaluate(()=>localStorage.getItem('mp-v1'));
 await page.locator('#restore').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...backup,trades:[{...backup.trades[0],amount:-100}]}))});
 check(await page.evaluate(()=>localStorage.getItem('mp-v1'))===beforeInvalid,'restauration invalide non destructive');
 await page.locator('#restore').setInputFiles({name:'valid.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))});
 const restored=await page.evaluate(()=>JSON.parse(localStorage.getItem('mp-v1')));
 check(restored.key===fakeState.key&&restored.fhKey===fakeState.fhKey&&restored.fmpKey===fakeState.fmpKey,'restauration valide conserve les trois clés');
 await context.close();
 const bad=await browser.newContext();const badPage=await bad.newPage();await badPage.addInitScript(()=>localStorage.setItem('mp-v1','{corrompu'));await badPage.goto(`http://127.0.0.1:${port}`);check(await badPage.evaluate(()=>localStorage.getItem('mp-v1'))==='{corrompu','stockage illisible jamais écrasé');check(await badPage.locator('#recover-original').isVisible(),'récupération des données illisibles disponible');await bad.close();
 const full=await browser.newContext();const fullPage=await full.newPage();await fullPage.addInitScript(state=>{localStorage.setItem('mp-v1',JSON.stringify(state));const set=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='mp-v1-before-sec-v1')throw new DOMException('Full','QuotaExceededError');return set.call(this,k,v)}},fakeState);await fullPage.goto(`http://127.0.0.1:${port}`);check((await fullPage.locator('#value').textContent()).includes('120'),'stockage plein : positions toujours lisibles');check(await fullPage.evaluate(()=>JSON.parse(localStorage.getItem('mp-v1')).trades.length)===1,'stockage plein : opérations intactes');await full.close();
 const offline=await browser.newContext();const offlinePage=await offline.newPage();await offlinePage.goto(`http://127.0.0.1:${port}`);await offlinePage.evaluate(async()=>{await navigator.serviceWorker.register('./sw.js');await navigator.serviceWorker.ready});await offlinePage.waitForFunction(()=>!!navigator.serviceWorker.controller);// WebKit's setOffline rejects SW navigation before the worker (microsoft/playwright#42775).
 if(process.env.BROWSER_ENGINE==='webkit')await new Promise(r=>server.close(r));else await offline.setOffline(true);
 await offlinePage.reload();check(await offlinePage.locator('[data-tab="calendar"]').isVisible(),'PWA : navigation disponible hors ligne');await offlinePage.locator('[data-tab="calendar"]').click();check(await offlinePage.locator('#cal-grid button').count()===42,'PWA : calendrier disponible hors ligne');await offline.close();
 console.log(`${passed} contrôles navigateur réussis.`);
} finally { await browser.close(); await new Promise(resolve=>server.close(resolve)); }
