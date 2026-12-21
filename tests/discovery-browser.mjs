/* Actual dated public report. Private storage and mocked errors are isolated test profiles. */
import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import {mkdir,readFile} from 'node:fs/promises';
import {serve} from '../scripts/serve.mjs';
import {resolve} from 'node:path';
const engine=process.env.BROWSER_ENGINE||'chromium',root=resolve(import.meta.dirname,'..');
const server=await serve(root,0),url='http://127.0.0.1:'+server.address().port+'/';
const browser=await(engine==='webkit'?webkit:chromium).launch();
const initial=JSON.parse(await readFile(resolve(root,'data/discovery/2026-12-20.json'),'utf8'));
const pick=initial.selection,stamp=Date.parse(initial.createdAt);
const index={schema:1,latest:initial,days:[{day:initial.day,selection:pick,method:initial.method}],
  watch:[{...pick,first:initial.day,checked:initial.day,central:pick.scenarios[1].perShare}],events:[]};
const second=JSON.parse(await readFile(resolve(root,'data/discovery/2026-12-21.json'),'utf8'));
const twoDays={...index,latest:second,days:[...index.days,{day:second.day,method:second.method,selection:second.selection}],
  watch:[{...index.watch[0],checked:second.day},{...second.selection,first:second.day,checked:second.day,central:second.selection.scenarios[1].perShare}]};
const device={viewport:{width:402,height:874},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:'fr-FR',timezoneId:'Europe/Paris',reducedMotion:'reduce'};
const seed={trades:[{id:'SYN',uid:'demo',type:'buy',qty:1,name:'Position fictive',amount:20,date:'2026-02-01',fee:0}],
  assets:{SYN:{symbol:'SYN',price:21,currency:'EUR'}},watch:['LAB'],key:'',fhKey:'',snapshots:[{t:stamp-200,value:21,gain:1}]};
const errors=[],providers=[];
let count=0,mode='ok';
function check(ok,label){assert.ok(ok,label);count++;console.log('PASS V7 '+label);}
async function setup(ctx,state=seed){
  const p=await ctx.newPage();p.setDefaultTimeout(7500);
  await p.clock.install({time:new Date((mode==='second'?Date.parse(second.createdAt):stamp)+1000)});
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
  await p.addInitScript(s=>{if(!localStorage.getItem('mp-v1'))localStorage.setItem('mp-v1',JSON.stringify(s));},state);
  await p.route(/^https:\/\//,r=>{const host=new URL(r.request().url()).hostname;providers.push(host);
    if(host==='api.twelvedata.com'&&state.key==='TEST_PLACEHOLDER')return r.fulfill({status:429,headers:{'Access-Control-Allow-Origin':'*'},json:{status:'error',code:429}});
    return r.abort();});
  await ctx.route('**/data/discovery/index.json',r=>{
    if(mode==='second')return r.fulfill({json:twoDays});
    if(mode==='network')return r.fulfill({status:503,json:{error:'unavailable'}});
    if(mode==='quota')return r.fulfill({status:429,json:{error:'quota'}});
    if(mode==='corrupt')return r.fulfill({json:{schema:1,latest:{}}});
    if(mode==='none'){
      const d={...index.latest,selection:null,reason:'Aucune entreprise admissible.'};
      return r.fulfill({json:{schema:1,latest:d,days:[{day:d.day,method:d.method,selection:null}],watch:[],events:[]}});
    }
    return r.fulfill({json:index});
  });
  await p.goto(url);return p;
}
try{
  await mkdir('test-results',{recursive:true});
  const ctx=await browser.newContext(device),p=await setup(ctx);
  const el=k=>p.locator(k),tap=k=>el(k).first().tap(),tab=k=>tap('#analysis-nav [data-tab="'+k+'"]');
  const fit=()=>p.evaluate(()=>[document.documentElement,...document.querySelectorAll('dialog[open],.v7:not(.hidden) section,#analysis-nav:not(.hidden) button')].every(e=>e.scrollWidth<=e.clientWidth+1));
  const shot=async label=>{await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:'test-results/v7-'+label+'-'+engine+'.png',animations:'disabled'});};
  await el('.d-hero').waitFor();
  const tabs=el('nav:visible button:visible');
  assert.deepEqual(await tabs.evaluateAll(items=>items.map(b=>b.dataset.tab)),['discovery','monitor','archive','agenda']);
  const active=el('#analysis-nav [aria-current=page] span');
  check(await active.isVisible()&&(await active.innerText()).trim()==='Découverte','quatre onglets et découverte au démarrage');
  check((await el('.d-identity').innerText()).includes(pick.symbol)&&(await el('.d-identity').innerText()).includes('81,3'),'sélection SEC réelle et score exact');
  check((await el('.d-counts').innerText()).replace(/\s/g,'').includes(String(initial.counts.examined)),'couverture réelle');
  check(await fit(),'accueil sans débordement');
  await shot('decouverte');
  await tap('.d-hero [data-report]');await el('#report-dialog[open] .d-criterion').first().waitFor();
  check(await el('.d-criterion').count()===7&&await el('.d-criterion[data-pass=null]').count()===1,'sept critères dont valorisation indisponible');
  check(await el('.d-model').count()===3&&await fit(),'trois simulations et tableau financier lisibles');
  await shot('analyse');
  await el('.d-model').nth(1).evaluate(e=>e.scrollIntoView({block:'center'}));await shot('valorisation');
  await tap('#report-dialog [data-facts]');await el('#company-heading').waitFor();
  check((await el('#company-heading').innerText()).includes(pick.symbol),'fiche complète du même émetteur');
  await tap('#close-company');await p.waitForFunction(()=>history.state?.mpDialog==='report-dialog');
  await tap('#report-dialog [data-dismiss]');await p.waitForFunction(()=>!history.state?.mpDialog);
  await tab('monitor');await el('.d-watched').waitFor();await shot('surveillance');
  check((await el('#d-watch').innerText()).includes(pick.symbol),'surveillance distincte des favoris');
  await tab('archive');await el('.d-archive').waitFor();await shot('historique');
  for(const h of [7,30,90,365]){
    await tap('[data-horizon="'+h+'"]');
    check(await el('[data-horizon="'+h+'"]').getAttribute('aria-pressed')==='true'&&(await el('#d-history').innerText()).includes('à venir'),'horizon sans performance inventée '+h);
  }
  await tab('agenda');check(await el('#cal-grid button').count()>=28&&await el('[data-scope=discovery]').getAttribute('aria-pressed')==='true','calendrier des sélections');
  check(await el('#cal-filters button').evaluateAll(bs=>bs.length===5&&bs.every(e=>e.getBoundingClientRect().right<=innerWidth&&e.clientHeight>=44)),'cinq filtres visibles sans balayage horizontal');
  await shot('calendrier');
  for(const width of [320,375,402]){
    await p.setViewportSize({width,height:874});
    for(const k of ['discovery','monitor','archive','agenda']){await tab(k);check(await fit(),k+' à '+width+' points');}
  }
  await tab('discovery');await tap('#discovery [data-go=settings]');await tap('#d-portfolio');
  check(await el('#value').isVisible()&&await el('#chart').count()===1,'portefeuille et courbe accessibles dans les réglages');
  await tap('#analysis-return');await el('.d-hero').waitFor();
  assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('mp-v1'))),seed);
  check(providers.length===0,'stockage identique et aucune cotation sans clé');
  check(await p.evaluate(async()=>{
    const store=await caches.open('mp-public-discovery-v7');
    const res=await store.match(new URL('./data/discovery/index.json',location.href));
    return !!res&&MPDiscovery.validIndex(await res.json());
  }),'dernier rapport en cache validé avant les essais de panne');
  check(await p.evaluate(async()=>{
    const db=await new Promise((ok,no)=>{const r=indexedDB.open('mp-research-public-v7');r.onsuccess=()=>ok(r.result);r.onerror=no;});
    try{
      const data=await new Promise((ok,no)=>{const r=db.transaction('reports').objectStore('reports').get('latest');r.onsuccess=()=>ok(r.result);r.onerror=no;});
      return MPDiscovery.validIndex(data)&&!JSON.stringify(data).includes('TEST_PLACEHOLDER');
    }finally{db.close();}
  }),'copie indépendante et valide du rapport public');
  for(const problem of ['network','corrupt','quota']){
    if(problem==='corrupt')await p.evaluate(()=>caches.delete('mp-public-discovery-v7'));
    mode=problem;
    const requested=p.waitForResponse(r=>r.url().endsWith('/data/discovery/index.json'));
    await p.reload();
    const res=await requested;
    assert.equal(res.status(),{network:503,corrupt:200,quota:429}[mode]);
    await p.waitForFunction(()=>!document.getElementById('d-refresh').disabled);
    const info=await p.evaluate(async()=>({status:document.getElementById('d-status').textContent,
      active:history.state?.mpPage,cached:await caches.has('mp-public-discovery-v7'),time:Date.now(),
      retry:!!document.querySelector('[data-retry]'),visible:document.visibilityState}));
    assert.match(info.status,/conservée/,JSON.stringify(info));
    assert.ok(await el('#d-status').isVisible());
    check(await el('.d-hero').isVisible()&&await el('#d-refresh').isEnabled(),'dernière analyse valide préservée '+problem);
  }
  await ctx.close();
  const next=await browser.newContext(device);mode='network';const q=await setup(next);
  await q.locator('[data-retry]').waitFor();
  check(await q.locator('#d-body').isVisible(),'première connexion en panne avec action de reprise');
  mode='none';await q.locator('[data-retry]').click();
  await q.locator('#d-body').filter({hasText:'Aucune nouvelle sélection'}).waitFor();
  check(await q.locator('.d-hero').count()===0,'aucun remplacement fictif en journée sans sélection');
  await next.close();
  const limited=await browser.newContext(device);mode='ok';
  const l=await setup(limited,{trades:[],assets:{},watch:[],key:'TEST_PLACEHOLDER',fhKey:'',snapshots:[]});
  await l.locator('#d-market').filter({hasText:'Quota atteint'}).waitFor();
  check(await l.locator('.d-hero').isVisible()&&await l.locator('#d-refresh').isEnabled(),'quota Twelve Data sans écran bloqué');
  check(providers.length===1&&providers[0]==='api.twelvedata.com','une seule demande de cotation interceptée');
  check(!(await l.locator('body').innerText()).includes('TEST_PLACEHOLDER'),'clé absente des messages');
  await limited.close();
  mode='second';
  const extra=await browser.newContext(device),d=await setup(extra);
  const capture=async name=>{await d.evaluate(()=>scrollTo(0,0));await d.screenshot({path:'test-results/v7-'+name+'-'+engine+'.png',animations:'disabled'});};
  await d.locator('.d-hero').waitFor();
  check((await d.locator('.d-identity').innerText()).includes('PCTY')&&(await d.locator('.d-identity').innerText()).includes('80,6'),'second choix sur les comptes réels du 21 décembre');
  check(await d.locator('#d-body').getByText(/Les ventes excluent/).isVisible(),'périmètre du chiffre d’affaires et du FCF documenté');
  await capture('paylocity');
  await d.locator('.d-hero [data-report]').tap();
  await d.locator('#report-dialog[open] .d-criterion').first().waitFor();
  check(await d.locator('#report-dialog .d-criterion[data-pass=null]').count()===2,'dette non renseignée et valorisation non confirmée restent distinctes des échecs');
  await capture('analyse2');
  await d.locator('#report-dialog [data-dismiss]').tap();await d.waitForFunction(()=>!history.state?.mpDialog);
  await d.locator('#analysis-nav [data-tab=monitor]').tap();
  check(await d.locator('.d-watched').count()===2,'deux sociétés surveillées après deux sélections');
  await capture('suivi2');
  await d.locator('#analysis-nav [data-tab=archive]').tap();
  check(await d.locator('.d-archive').count()===2,'les deux rapports restent accessibles');
  await d.locator('.d-archive').last().tap();
  await d.locator('#report-dialog .d-report-name').filter({hasText:'Adobe'}).waitFor();
  check((await d.locator('#d-report-content').innerText()).includes('81,3'),'score et rapport originaux d’Adobe retrouvés après la deuxième analyse');
  await extra.close();
  check(errors.length===0,'aucune exception JavaScript '+errors.join(', '));
  console.log(count+' contrôles Découverte réussis sur '+engine+'.');
}finally{await browser.close();await new Promise(r=>server.close(r));}
