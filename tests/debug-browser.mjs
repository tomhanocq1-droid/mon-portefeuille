import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
import {serve} from '../scripts/serve.mjs';
import {resolve} from 'node:path';
const server=await serve(resolve(import.meta.dirname,'..'),0), origin='http://127.0.0.1:'+server.address().port;
const engine=process.env.BROWSER_ENGINE||'chromium',browser=await (engine==='webkit'?webkit:chromium).launch();
let passed=0;const check=(condition,label)=>{assert.ok(condition,label);passed++;console.log('PASS DEBUG '+label)};
const now=Date.parse('2026-12-04T12:00:00Z');
// Isolated synthetic data only. No account data or real provider credentials.
const state={trades:[{uid:'a',id:'AAA',name:'Position A',date:'2025-01-02',type:'buy',qty:2,amount:100,fee:1},{uid:'b',id:'BBB',name:'Position B',date:'2025-01-02',type:'buy',qty:1,amount:30,fee:1}],assets:{AAA:{symbol:'AAA',currency:'USD',price:60},BBB:{symbol:'BBB',currency:'EUR',price:40}},key:'TWELVE_TEST_PLACEHOLDER',fhKey:'FINNHUB_TEST_PLACEHOLDER',fmpKey:'FMP_TEST_PLACEHOLDER',watch:['AAA'],snapshots:[{t:now-86400000,value:160,gain:28}]};
const row={symbol:'AAA',name:'Fixture',cik:1,attemptedAt:'2026-12-01',periodEnd:'2025-12-31',values:[.15,.12,.20,2,-.01,.15]};
try{
 const context=await browser.newContext({viewport:{width:402,height:874},isMobile:true,hasTouch:true,locale:'fr-FR'});
 const page=await context.newPage(),errors=[],calls=[];let mode='slow',hold=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.clock.install({time:new Date(now)});
 await page.addInitScript(s=>{if(!localStorage.getItem('mp-v1'))localStorage.setItem('mp-v1',JSON.stringify(s))},state);
 await context.route(/^https:\/\//,async route=>{
  const u=new URL(route.request().url());calls.push({path:u.pathname,symbol:u.searchParams.get('symbol'),at:await page.evaluate(()=>Date.now()).catch(()=>0)});
  if(mode==='slow'){hold.push(route);return}
  if(mode==='quota')return route.fulfill({status:429,json:{code:429,status:'error'}});
  if(u.pathname==='/price')return route.fulfill({json:{price:u.searchParams.get('symbol')==='USD/EUR'?'0.9':u.searchParams.get('symbol')==='AAA'?'70':'80'}});
  if(u.pathname==='/quote')return route.fulfill({json:{symbol:u.searchParams.get('symbol'),exchange:'NASDAQ',close:'70',currency:'USD',timestamp:now/1000}});
  return route.fulfill({status:503,json:{error:'test'}});
 });
 await page.route('**/data/sec/index.json',route=>route.fulfill({json:{version:2,total:4000,processed:4000,generatedAt:new Date(now).toISOString(),companies:[row,{...row,symbol:'BBB'},...Array.from({length:3998},(_,i)=>({...row,symbol:'T'+i}))]}}));
 await page.route(/\/data\/sec\/(AAA|BBB)\.json/,route=>route.fulfill({json:{...row,symbol:route.request().url().includes('BBB')?'BBB':'AAA',currency:'USD',annual:[{end:'2025-12-31',fcf:100,revenue:500,outstanding:10,netDebt:20}]}}));
 await page.goto(origin+'#portefeuille');await page.waitForFunction(()=>document.getElementById('status').textContent.includes('Réception'));
 check(await page.locator('#refresh').isEnabled(),'actualisation reste actionnable pendant le réseau lent');
 check((await page.locator('#status').textContent()).includes('1/2'),'progression visible dès le premier titre');
 await page.screenshot({path:'test-results/debug-refresh-'+engine+'.png'});
 await page.locator('#refresh').click();await page.waitForFunction(()=>!document.getElementById('refresh').hasAttribute('aria-busy'));
 check((await page.locator('#status').textContent()).includes('arrêtée'),'arrêt immédiat pendant un appel réseau');
 check(await page.evaluate(()=>localStorage.getItem('mp-v1'))===JSON.stringify(state),'annulation avant réception préserve exactement le portefeuille');
 for(const r of hold)await r.abort().catch(()=>{});hold=[];mode='ok';
 await page.locator('#refresh').click();
 for(let i=0;i<5;i++){await page.clock.fastForward(10000);await page.waitForTimeout(100)}
 await page.waitForFunction(()=>!document.getElementById('refresh').hasAttribute('aria-busy'));
 check((await page.locator('#value').textContent()).includes('206'),'valeur mise à jour : 2 × 70 × 0,9 + 80 = 206 EUR');
 const after=await page.evaluate(()=>JSON.parse(localStorage.getItem('mp-v1')));
 check(JSON.stringify(after.trades)===JSON.stringify(state.trades)&&after.key===state.key&&after.fhKey===state.fhKey&&after.fmpKey===state.fmpKey,'transactions et trois clés inchangées');
 check(after.snapshots[0].value===160&&after.snapshots.at(-1).value===206,'historique précédent conservé et nouvelle mesure exacte');
 // Rapidly abandoned company requests must not block home refresh or the next company.
 await page.evaluate(()=>localStorage.setItem('mp-td-budget-v4',JSON.stringify({day:'2026-12-04',count:3,last:Date.now()})));
 await page.locator('[data-tab="screener"]').click();await page.locator('.stock-card').first().waitFor();
 check(await page.locator('.stock-card').count()===50,'catalogue de 4 000 entreprises affiché progressivement');
 await page.locator('#research-query').fill('AAA');await page.locator('[data-company="AAA"]').click();
 await page.waitForFunction(()=>document.getElementById('company-load-state').textContent.includes('quota'));
 const beforeQuote=calls.filter(c=>c.path==='/quote').length;
 await page.locator('#close-company').click();await page.locator('#research-query').fill('BBB');await page.locator('[data-company="BBB"]').click();
 await page.waitForFunction(()=>document.getElementById('company-load-state').textContent.includes('quota'));
 await page.clock.fastForward(10000);await page.waitForFunction(()=>document.getElementById('company-heading').textContent.includes('70 USD'));
 check(calls.filter(c=>c.path==='/quote').length===beforeQuote+1,'fiche fermée : cotation en attente annulée sans crédit');
 check(calls.filter(c=>c.path==='/quote').at(-1).symbol==='BBB','seule la fiche encore ouverte reçoit son cours');
 await page.locator('[data-company-tab="financials"]').click();await page.locator('#annual-fold > summary').click();check(await page.locator('#annual-detail table').isVisible(),'états financiers accessibles après changement rapide de fiche');
 await page.screenshot({path:'test-results/debug-company-'+engine+'.png'});
 await page.locator('#close-company').click();await page.locator('[data-tab="home"]').click();mode='quota';
 const before429=calls.length;await page.locator('#refresh').click();await page.clock.fastForward(10000);await page.waitForFunction(()=>!document.getElementById('refresh').hasAttribute('aria-busy'));
 check(calls.length===before429+1,'quota atteint : arrêt du cycle sans rafale sur les autres positions');
 check((await page.locator('#value').textContent()).includes('206'),'quota atteint : dernier montant conservé');
 await page.locator('#refresh').click();await page.waitForFunction(()=>!document.getElementById('refresh').hasAttribute('aria-busy'));
 check(calls.length===before429+1,'réessai pendant le cooldown : aucun appel ni bouton bloqué');
 check(errors.length===0,'aucune exception JavaScript : '+errors.join('; '));
 await context.close();
 const rotation=await browser.newContext(),rp=await rotation.newPage(),requested=[];
 await rp.clock.install({time:new Date(now)});
 const many={...state,trades:Array.from({length:9},(_,i)=>({...state.trades[1],id:'P'+i,uid:'p'+i,qty:1})),assets:Object.fromEntries(Array.from({length:9},(_,i)=>['P'+i,{symbol:'P'+i,currency:'EUR',price:10}]))};
 await rp.addInitScript(s=>localStorage.setItem('mp-v1',JSON.stringify(s)),many);
 await rotation.route(/^https:\/\//,route=>{requested.push(new URL(route.request().url()).searchParams.get('symbol'));return route.fulfill({json:{price:'80'}})});
 await rp.goto(origin+'#portefeuille');
 for(let i=0;i<10;i++){await rp.clock.fastForward(10000);await rp.waitForTimeout(100)}
 await rp.waitForFunction(()=>!document.getElementById('refresh').hasAttribute('aria-busy'));
 check(requested.length===8,'grand portefeuille : au maximum huit crédits par cycle');
 await rp.locator('#refresh').click();await rp.clock.fastForward(10000);await rp.waitForFunction(()=>JSON.parse(localStorage.getItem('mp-v1')).assets.P8.price===80);
 check(requested[8]==='P8','grand portefeuille : la neuvième position passe en premier au cycle suivant');
 await rp.waitForFunction(()=>!document.getElementById('refresh').hasAttribute('aria-busy'));check(await rp.evaluate(()=>JSON.parse(localStorage.getItem('mp-v1')).snapshots.at(-1).value===720),'grand portefeuille : la mesure complète est enregistrée');
 check((await rp.locator('#value').textContent()).includes('720'),'grand portefeuille : tous les cours finissent par être actualisés');
 await rotation.close();console.log(passed+' contrôles de déblocage réussis.');
}finally{await browser.close();await new Promise(r=>server.close(r))}
