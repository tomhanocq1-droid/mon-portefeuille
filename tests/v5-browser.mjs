import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {chromium,webkit} from 'playwright';
import {serve} from '../scripts/serve.mjs';
const engine=process.env.BROWSER_ENGINE||'chromium';
const browser=await(engine==='webkit'?webkit:chromium).launch();
const server=await serve(resolve(import.meta.dirname,'..'),0);
const url='http://127.0.0.1:'+server.address().port;
const now=Date.parse('2026-12-09T12:00:00Z');
const portfolio={trades:[{id:'AAA',uid:'fixture',name:'Position de test',date:'2025-01-02',qty:2,amount:80,fee:2,type:'buy'}],assets:{AAA:{symbol:'AAA',currency:'EUR',price:55}},snapshots:[{t:now-86400000,value:110,gain:28}],watch:['AAA'],manualEvents:[],key:'',fhKey:'',fmpKey:''};
const row={symbol:'AAA',name:'Société de test',cik:1,attemptedAt:'2026-12-07',periodEnd:'2025-12-31',year:2025,sector:'Secteur de démonstration',values:[.18,.13,.2,2,-.01,.16]};
let passed=0;
function check(v,label){assert.ok(v,label);passed++;console.log('PASS V5 '+label);}
try{
 const ctx=await browser.newContext({viewport:{width:402,height:874},isMobile:true,hasTouch:true,locale:'fr-FR'});
 const page=await ctx.newPage(),errors=[],providers=[];let detailOffline=false;
 page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.clock.install({time:new Date(now)});
 await page.addInitScript(seed=>{if(!localStorage.getItem('mp-v1'))localStorage.setItem('mp-v1',JSON.stringify(seed));},portfolio);
 await ctx.route(/^https:\/\//,route=>{providers.push(new URL(route.request().url()).hostname);return route.abort();});
 await page.route('**/data/sec/index.json',r=>r.fulfill({json:{version:3,companies:[row,{...row,symbol:'BBB',name:'Autre société',sector:null,values:[null,null,null,null,null,null]},{symbol:'WAIT',name:'En attente',cik:2}]}}));
 await page.route('**/data/sec/AAA.json',r=>detailOffline?r.abort():r.fulfill({json:{...row,currency:'USD',annual:[{start:'2025-01-01',end:'2025-12-31',revenue:1e6,fcf:100e6,outstanding:10e6},{start:'2024-01-01',end:'2024-12-31',revenue:0.9e6}]}}));
 await page.goto(url+'#portefeuille');
 const tab=name=>page.locator('nav [data-tab="'+name+'"]').click();
 const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('mp-v1')));
 check((await page.locator('#portfolio-nav button').allTextContents()).map(s=>s.trim()).join('|')==='Accueil|Explorer|Radar|Convictions|Calendrier','cinq outils historiques préservés');
 check(await page.locator('#portfolio-nav button:not(.active) .icon').evaluateAll(nodes=>nodes.every(el=>{const css=getComputedStyle(el);return el.getBoundingClientRect().width-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight)>=20;})),'icônes des cinq onglets lisibles');
 check(await page.locator('#value').innerText()==='110,00 €','valeur hors liquidités');
 await page.locator('[data-edit="AAA"]').click();await page.locator('#asset-form [name="price"]').fill('60');await page.locator('#asset-form button').click();
 check((await saved()).assets.AAA.price===60,'cours manuel enregistré');check((await saved()).snapshots.length===1,'saisie manuelle sans instantané inventé');
 await page.locator('#history-link').click();check(await page.locator('#operation-history').isVisible(),'accès à l’historique');await tab('home');
 await page.locator('[data-tab="settings"]').click();await page.locator('#theme-choice').selectOption('dark');
 check(await page.locator('html').getAttribute('data-theme')==='dark','mode sombre');await page.reload();check(await page.locator('html').getAttribute('data-theme')==='dark','thème conservé');
 await tab('home');await page.locator('[data-tab="settings"]').click();await page.locator('#theme-choice').selectOption('auto');await page.emulateMedia({colorScheme:'light'});check(await page.locator('html').getAttribute('data-theme')==='light','mode système clair');await page.emulateMedia({colorScheme:'dark'});await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark');check(true,'mode système suit les changements');
 await page.locator('#theme-choice').selectOption('light');await tab('screener');await page.locator('.stock-card').first().waitFor();
 check(await page.locator('.stock-card .check').count()===21,'sept critères accessibles pour chaque entreprise');
 await page.locator('#open-filters').click();await page.locator('#filters-form [name="growth"]').fill('15');await page.locator('#filters-form').getByRole('button',{name:'Appliquer'}).click();check(await page.locator('.stock-card').count()===1,'filtre financier et valeurs manquantes exclues');
 await page.locator('#open-filters').click();await page.locator('#screen-sort').selectOption('yield');await page.locator('#clear-advanced').click();await page.locator('#filters-dialog [data-dismiss]').click();
 check(await page.locator('.stock-card').count()===1,'fermer les filtres conserve la sélection appliquée');
 await tab('favorites');await page.locator('[data-conviction-view=watch]').click();await page.locator('[data-fav-company="AAA"]').click();await page.locator('#company-heading').waitFor();
 await page.waitForFunction(()=>document.getElementById('company-load-state').textContent.includes('Comptes annuels'));await page.locator('[data-company-tab="financials"]').click();
 const chart=page.locator('#financial-chart svg');await chart.scrollIntoViewIfNeeded();const box=await chart.boundingBox();const touch={pointerType:'touch',pointerId:8,isPrimary:true,clientY:box.y+box.height/2};
 await chart.dispatchEvent('pointerdown',{...touch,buttons:1,clientX:box.x+2});check(await chart.getAttribute('aria-valuenow')==='0','lecture du premier exercice au toucher');await chart.dispatchEvent('pointermove',{...touch,buttons:0,clientX:box.x+box.width-2});check(await chart.getAttribute('aria-valuenow')==='1','glissement tactile des états financiers sans bouton enfoncé');await chart.dispatchEvent('pointercancel',touch);
 await page.goBack();await page.waitForFunction(()=>!document.getElementById('company-dialog').open);
 check(await page.locator('#favorite-list').isVisible(),'retour de fiche vers Favoris');check((await page.locator('.favorite-metrics').innerText()).includes('USD'),'valeur indicative issue des comptes mis en cache visible en favori');detailOffline=true;
 await tab('screener');check(await page.locator('.stock-card').count()===1,'filtre conservé en navigation');
 await page.locator('#open-filters').click();await page.locator('#clear-advanced').click();await page.locator('#filters-form').getByRole('button',{name:'Appliquer'}).click();
 await page.locator('[data-watch="BBB"]').click();await tab('favorites');check((await saved()).watch.join(',')==='AAA,BBB','liste de favoris historique réutilisée');
 for(const value of ['score','safety','date','name'])await page.locator('#favorites-sort').selectOption(value);
 await page.locator('[data-fav-remove="BBB"]').click();check((await saved()).watch.join(',')==='AAA','retrait de favori conservé');
 await tab('calendar');await page.locator('.manual-card > summary').click();const form=page.locator('#cal-form');
 await form.locator('[name="symbol"]').fill('AAA');await form.locator('[name="date"]').fill('2026-12-12');await form.locator('[name="note"]').fill('Démonstration');await page.locator('#cal-save').click();
 const id=(await saved()).manualEvents[0].id;await page.locator('[data-cal-edit]').click();await form.locator('[name="date"]').fill('2026-12-13');await page.locator('#cal-save').click();
 const events=(await saved()).manualEvents;check(events.length===1&&events[0].id===id&&events[0].date==='2026-12-13','modification de date en place');
 await tab('home');check((await page.locator('#home-next').innerText()).includes('13 décembre'),'prochain événement sur l’accueil');
 await page.locator('#home-next [data-event-company]').click();await page.waitForFunction(()=>document.getElementById('company-load-state').textContent.includes('Comptes en cache'));check((await page.locator('#company-heading').innerText()).includes('USD'),'états en cache conservés lors d’une coupure réseau');await page.locator('#close-company').click();
 await tab('calendar');await page.locator('[data-cal-delete]').click();check((await saved()).manualEvents.length===0,'suppression de la date après confirmation');
 for(const size of [{width:320,height:680},{width:402,height:874},{width:874,height:402},{width:1024,height:900}]){
   await page.setViewportSize(size);
   for(const name of ['home','screener','radar','favorites','calendar']){
     await tab(name);check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' sans débordement à '+size.width);
   }
 }
 check(providers.length===0,'consultation des favoris et filtres sans appel de cotation');
 check(errors.length===0,'aucune exception JavaScript '+errors.join(', '));
 console.log(passed+' contrôles V5 réussis sur '+engine+'.');
}finally{await browser.close();await new Promise(r=>server.close(r));}

