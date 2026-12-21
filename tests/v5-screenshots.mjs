import {chromium,webkit} from 'playwright';
import {mkdir,readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {serve} from '../scripts/serve.mjs';

const root=resolve(import.meta.dirname,'..');
const baseline=process.env.MP_BEFORE_ROOT;
const engine=process.env.BROWSER_ENGINE||'webkit';
const browser=await(engine==='webkit'?webkit:chromium).launch();
const index=JSON.parse(await readFile(resolve(root,'data/sec/index.json'),'utf8'));
const now=Date.parse('2026-12-09T12:00:00Z'),day=86400000;
const tickers=['MSFT','ADBE','NVDA'],names=['Microsoft','Adobe','NVIDIA'];
// Illustrative private positions only. No account data, provider keys or live quote calls.
const amounts=[1640,620,960],qty=[4,2,6],marks=[475,395,185];
const rows=tickers.map((symbol,i)=>({uid:'example-'+i,id:symbol,name:names[i],date:'2025-03-10',type:'buy',qty:qty[i],amount:amounts[i],fee:1}));
const demo={trades:rows,assets:Object.fromEntries(tickers.map((symbol,i)=>[symbol,{symbol,currency:'USD',price:marks[i],updatedAt:now-180000,stamp:'Démonstration'}])),key:'',watch:['MSFT','ADBE'],manualEvents:[{id:'example-date',symbol:'MSFT',date:'2026-12-14',status:'estimated',hour:'amc',note:'Exemple fictif',source:'Démonstration'}],snapshots:[3250,3300,3278,3360,3318,3480,3430,3515,3560,3485,3645,3600,3710,3660,3725,3800].map((value,i)=>({t:now-(15-i)*day,value,gain:value-3223}))};
const out=resolve(root,'test-results','comparaison');
await mkdir(out,{recursive:true});
try{
 for(const [phase,target] of [['avant',baseline],['apres',root]]){
  if(!target)continue;
  const previous=phase==='avant',server=await serve(resolve(target),0);
  const ctx=await browser.newContext({viewport:{width:402,height:874},deviceScaleFactor:3,hasTouch:true,isMobile:true,locale:'fr-FR',timezoneId:'Europe/Paris',reducedMotion:'reduce'});
  try{
   const page=await ctx.newPage();await page.clock.install({time:new Date(now)});
   await page.addInitScript(seed=>localStorage.setItem('mp-v1',JSON.stringify(seed)),demo);
   await ctx.route(/^https:\/\//,r=>r.abort());
   await ctx.route('**/data/sec/index.json',r=>r.fulfill({json:index}));
   await ctx.route('**/data/sec/MSFT.json',async r=>r.fulfill({contentType:'application/json',body:await readFile(resolve(root,'data/sec/MSFT.json'),'utf8')}));
   await page.goto('http://127.0.0.1:'+server.address().port+'#portefeuille');
   await page.addStyleTag({content:'body::after,dialog[open]::after{content:"DÉMONSTRATION";position:fixed;right:9px;bottom:72px;z-index:2000;padding:3px 6px;border-radius:4px;background:#1a293e;color:white;font:600 9px system-ui;letter-spacing:.07em;pointer-events:none}'});
   const shots=[];
   const shot=async label=>{const file=phase+'-'+label+'-'+engine+'.png';await page.screenshot({path:resolve(out,file),animations:'disabled'});shots.push(file);};
   const tab=k=>page.locator('nav [data-tab="'+k+'"]').click();
   await shot('accueil');await page.locator('#chart').scrollIntoViewIfNeeded();await shot('courbe');
   await tab('screener');await page.locator('.stock-card').first().waitFor();await shot('explorer');
   if(!previous){await page.locator('#open-filters').click();await shot('filtres');await page.locator('#filters-dialog [data-dismiss]').click();}
   await page.locator('#research-query').fill('MSFT');await page.locator('[data-company="MSFT"]').click();
   await page.waitForFunction(()=>document.getElementById('company-load-state').textContent.includes('Comptes annuels'));
   await shot('fiche');for(const [id,label] of [['financials','etats'],['criteria','criteres'],['valuation','valorisation'],['earnings','resultats']]){
    await page.locator('[data-company-tab="'+id+'"]').click();await page.locator('#panel-'+id).evaluate(el=>el.scrollIntoView({block:'start'}));await shot(label);
   }
   await page.locator('#close-company').click();
   if(previous){await page.locator('#research-query').fill('');await page.locator('[data-score="watch"]').click();}
   else {await tab('favorites');await page.locator('[data-conviction-view=watch]').click();}
   await shot('favoris');await tab('calendar');await shot('calendrier');
   if(previous)await tab('transactions');else{await tab('home');await page.locator('[data-tab="transactions"]').click();}
   await shot('operations');
   if(previous)await tab('settings');else{await tab('home');await page.locator('[data-tab="settings"]').click();}
   await shot('reglages');
   if(!previous){await page.locator('#theme-choice').selectOption('dark');await tab('home');await shot('accueil-sombre');await tab('screener');await shot('explorer-sombre');}
   console.log(phase+' : '+shots.length+' captures iPhone '+engine);
  }finally{await ctx.close();await new Promise(r=>server.close(r));}
 }
}finally{await browser.close();}

