/* Synthetic issuers and network responses only, including the demo screenshots. */
import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import {mkdir,readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {serve} from '../scripts/serve.mjs';
import C from '../convictions.js';
const engine=process.env.BROWSER_ENGINE||'chromium';
const server=await serve(resolve(import.meta.dirname,'..'),0);
const url='http://127.0.0.1:'+server.address().port+'/';
const browser=await(engine==='webkit'?webkit:chromium).launch();
const time=Date.parse('2026-12-17T14:00:00Z'),device={viewport:{width:402,height:874},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:'fr-FR',timezoneId:'Europe/Paris',reducedMotion:'reduce'};
const portfolio={trades:[{id:'SYN',uid:'demo',type:'buy',qty:1,amount:20,fee:0,date:'2026-02-01',name:'Position fictive'}],
  assets:{SYN:{symbol:'SYN',currency:'USD',price:70}},watch:['LAB'],key:'',fhKey:'',snapshots:[{t:time-200,value:70,gain:50}],
  manualEvents:[{id:'date-test',symbol:'LAB',date:'2026-12-22',status:'estimated',hour:'amc'}]};
let newIssuer=false;
const row=(symbol,updated)=>({name:symbol==='SYN'?'Entreprise de démonstration':'Laboratoire fictif',symbol,cik:symbol==='SYN'?(newIssuer?445566:112233):990011,exchange:'Nasdaq',
  currency:'USD',version:3,periodEnd:updated?'2026-09-30':'2025-09-30',updatedAt:updated?'2026-12-16':'2026-11-01',
  attemptedAt:'2026-12-16',status:'ready',values:updated&&symbol==='SYN'?[.15,.07,.17,2,0,.2]:[.15,.14,.17,2,0,.2]});
const sec=C.instrument(row('SYN',false)),draft=C.newDraft(sec,null,null,.2,time-90000);
draft.content.summary='Suivre la croissance du flux de trésorerie disponible.';
draft.content.target=110;
draft.content.rules=[{...C.makeRule(time-80000),metric:'fcfGrowth',threshold:.1,importance:'high'}];
const convictions=C.saveVersion(C.empty(),draft,C.financialSnapshot(sec,row('SYN',false),null,time-70000),time-60000);
const quote=(price,at)=>({'quote:SYN':{at,data:{symbol:'SYN',exchange:'NASDAQ',price,currency:'USD',source:'Twelve Data',at}}});
const key='mp-radar-v61',errors=[],providers=[];
let updated=false,offline=false,count=0;
function check(ok,label){assert.ok(ok,label);count++;console.log('PASS RADAR '+label);}
const tab=(p,name)=>p.locator('nav [data-tab="'+name+'"]').click();
const data=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
const snap=async(p,name)=>{await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:'test-results/radar-'+name+'-'+engine+'.png',animations:'disabled'});};
async function setup(ctx,seed){
  const p=await ctx.newPage();p.setDefaultTimeout(7500);
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
  p.on('dialog',d=>d.accept());await p.clock.install({time:new Date(time)});
  await p.addInitScript(seed=>{
    if(!localStorage.getItem('mp-v1'))for(const [k,v] of Object.entries(seed))localStorage.setItem(k,JSON.stringify(v));
  },seed);
  await p.route(/^https:\/\//,r=>{providers.push(new URL(r.request().url()).hostname);return r.abort();});
  await p.route('**/data/sec/index.json',r=>offline?r.abort():r.fulfill({json:{version:2,companies:[row('SYN',updated),row('LAB',false)],generatedAt:'2026-12-16'}}));
  await p.route('**/data/sec/LAB.json',r=>r.fulfill({json:{...row('LAB',false),annual:[]}}));
  await p.goto(url+'#portefeuille');return p;
}
try{
  await mkdir('test-results',{recursive:true});
  const ctx=await browser.newContext(device);
  const p=await setup(ctx,{'mp-v1':portfolio,'mp-convictions-v6':convictions,'mp-market-v4':quote(130,time-50000)});
  await p.waitForFunction(k=>JSON.parse(localStorage.getItem(k))?.baselines.length===2,key);
  const before=await data(p);
  check(before.events.length===1&&before.events[0].type==='earnings','premier relevé à l’ouverture sans faux franchissement');
  check(before.baselines.find(b=>b.scope==='held').price.value===130,'cours validé distinct du montant en euros');
  await tab(p,'radar');
  check(await p.locator('#radar-dates').innerText()==='1'&&(await p.locator('#radar-feed').innerText()).includes('Date estimée'),'calendrier personnel, date et statut');
  await p.locator('[data-radar-action=open]').first().click();await p.locator('#close-company').waitFor();
  check(await p.locator('#company-dialog').isVisible(),'accès à la fiche depuis le Radar');
  await p.locator('#close-company').click();await p.waitForFunction(()=>!history.state?.mpDialog);
  updated=true;await p.locator('#radar-refresh').click();
  await p.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).events.some(x=>x.type==='assumption'),key);
  const original=await data(p);
  check(original.events.some(e=>e.type==='criterionDown')&&original.events.some(e=>e.type==='scoreDown'),'nouveaux comptes et évolution de qualité');
  check(await p.locator('.radar-card').first().getAttribute('data-radar-company')==='SYN'&&await p.locator('#radar-review').innerText()==='1','priorité à la position et regroupement par société');
  await p.locator('#radar-refresh').click();await p.waitForFunction(()=>!document.getElementById('radar-refresh').disabled);
  check((await data(p)).events.length===original.events.length,'actualisation sans doublon');
  await p.evaluate(q=>localStorage.setItem('mp-market-v4',JSON.stringify(q)),quote(102,time-1000));
  await p.reload();await tab(p,'radar');
  await p.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).events.some(x=>x.type==='target'),key);
  check(await p.locator('#radar-positive').innerText()==='1','passage sous la cible au retour dans l’application');
  await snap(p,'synthese');
  await p.locator('[data-radar-filter=opportunity]').click();
  check((await p.locator('#radar-feed').innerText()).includes('102 USD')&&(await p.locator('#radar-feed').innerText()).includes('110 USD'),'filtre des seuils et prix en devise native');
  await p.locator('.radar-event summary').first().click();await snap(p,'cible');
  check((await p.locator('.radar-event details').first().textContent()).includes('14:59:10')&&(await p.locator('.radar-event details').first().textContent()).includes('14:59:59'),'deux cours de la même minute distingués à la seconde');
  check(await p.locator('.radar-event details .radar-actions').first().evaluate(el=>el.lastElementChild.getBoundingClientRect().left-el.firstElementChild.getBoundingClientRect().right>=12),'actions pour ouvrir et masquer suffisamment espacées');
  check((await p.locator('#radar-feed').innerText()).includes('Twelve Data'),'provenance et horodatage accessibles');
  await p.locator('[data-radar-action=read]').first().click();
  await p.waitForFunction(()=>document.getElementById('radar-positive').textContent==='0');
  await p.locator('[data-radar-filter=calendar]').click();
  const summary=p.locator('.radar-event summary').first();await summary.click();
  await p.locator('[data-radar-action=hidden]').first().click();await p.waitForFunction(()=>document.getElementById('radar-dates').textContent==='0');
  await p.reload();await tab(p,'radar');await p.locator('[data-radar-filter=hidden]').click();
  check(await p.locator('[data-radar-company=LAB]').isVisible()&&(await data(p)).events.find(e=>e.type==='target').state==='read','masquage et lecture conservés après redémarrage');
  await p.locator('.radar-event summary').first().click();await p.locator('[data-radar-action=read]').first().click();
  await p.waitForFunction(()=>document.getElementById('radar-dates').textContent==='1');
  await p.locator('[data-radar-filter=unread]').click();
  check(await p.locator('.radar-card').count()===1,'filtre non lus et réaffichage');
  await p.locator('[data-radar-action=review]').first().click();
  check((await p.locator('#thesis-form [name=summary]').inputValue())===draft.content.summary,'réexaminer ouvre le bon brouillon sans écraser la thèse');
  await p.locator('#thesis-close').click();await p.waitForFunction(()=>!history.state?.mpDialog);
  await p.locator('[data-radar-filter=history]').click();
  check(await p.locator('.radar-card').count()===2,'historique complet par société');
  await p.locator('[data-radar-filter=recent]').click();
  for(const width of [320,402]){
    await p.setViewportSize({width,height:874});
    check(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&[...document.querySelectorAll('#portfolio-nav button')].every(b=>b.getBoundingClientRect().width>=44&&b.scrollWidth<=b.clientWidth+1)),'aucun débordement à '+width+' points');
  }
  await tab(p,'home');await p.locator('[data-tab=settings]').click();await p.locator('#theme-choice').selectOption('dark');
  const downloaded=p.waitForEvent('download');await p.locator('#backup').click();
  const file=JSON.parse(await readFile(await(await downloaded).path(),'utf8'));
  check(file.convictionBackup.radar.events.length===(await data(p)).events.length&&!Object.hasOwn(file,'key')&&!Object.hasOwn(file,'fhKey'),'sauvegarde incluant le Radar sans clés');
  await tab(p,'radar');await p.locator('[data-radar-filter=review]').click();await snap(p,'sombre');
  const second=await browser.newContext(device);
  const q=await setup(second,{'mp-v1':{trades:[],assets:{},key:'',watch:[]}});
  await q.locator('[data-tab=settings]').click();
  await q.locator('#restore').setInputFiles({name:'demo.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
  await q.waitForFunction(k=>!!JSON.parse(localStorage.getItem(k))?.events.length,key);
  check(JSON.stringify((await data(q)).events)===JSON.stringify(file.convictionBackup.radar.events),'restauration sur profil vierge, statuts et identifiants intacts');
  await tab(q,'radar');offline=true;await q.locator('#radar-refresh').click();
  await q.locator('#radar-state').filter({hasText:'indisponible'}).waitFor();
  check(await q.locator('#radar-refresh').isEnabled()&&await q.locator('.radar-card').count()===2,'panne SEC signalée sans effacer le fil');
  offline=false;newIssuer=true;
  const previousReference=(await data(q)).baselines.find(b=>b.security.symbol==='SYN');
  await q.locator('#radar-refresh').click();
  await q.locator('#radar-references > summary').click();
  await q.locator('.radar-warn').filter({hasText:'suivi suspendu'}).waitFor();
  await q.locator('#radar-refresh').click();await q.waitForFunction(()=>!document.getElementById('radar-refresh').disabled);
  const oldReference=(await data(q)).baselines.find(b=>b.security.symbol==='SYN');
  assert.deepEqual(oldReference,previousReference,'la suspension doit conserver la référence complète de la position de test');
  check(oldReference.security.cik===112233&&oldReference.at===previousReference.at,'changement de CIK persistant, référence conservée et comparaison suspendue');
  check(providers.length===0,'aucun appel de cotation ou de calendrier supplémentaire');
  check(errors.length===0,'aucune exception JavaScript '+errors.join(', '));
  await second.close();await ctx.close();
  console.log(count+' contrôles Radar réussis sur '+engine+'.');
}finally{await browser.close();await new Promise(r=>server.close(r));}
