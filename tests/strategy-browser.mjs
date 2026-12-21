/* Fictional companies only. No account or real key. */
import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import {mkdir,readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {serve} from '../scripts/serve.mjs';
const engine=process.env.BROWSER_ENGINE||'chromium';
const server=await serve(resolve(import.meta.dirname,'..'),0);
const url='http://127.0.0.1:'+server.address().port+'/';
const browser=await(engine==='webkit'?webkit:chromium).launch();
const time=Date.parse('2026-12-17T14:00:00Z'),device={viewport:{width:402,height:874},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:'fr-FR',timezoneId:'Europe/Paris',reducedMotion:'reduce'};
const seed={trades:[{id:'SYN',uid:'demo',type:'buy',qty:1,amount:20,fee:0,date:'2026-02-01',name:'Position fictive'}],
  assets:{SYN:{symbol:'SYN',currency:'USD',price:70}},watch:['LAB'],key:'',fhKey:'',snapshots:[{t:time-200,value:70,gain:50}]};
let update=false;
const row=symbol=>({symbol,name:'Société de démonstration',cik:{SYN:41,LAB:42,NEW:43}[symbol],exchange:'Nasdaq',
  currency:'USD',version:3,periodEnd:update?'2026-09-30':'2025-09-30',updatedAt:update?'2026-12-16':'2026-11-01',
  attemptedAt:'2026-12-16',status:'ready',values:[symbol==='NEW'?null:symbol==='SYN'&&!update ? .15 : .04,.14,.17,2,0,.2]});
const key='mp-strategies-v62',errors=[],providers=[];
let count=0;
function check(ok,label){assert.ok(ok,label);count++;console.log('PASS STRAT '+label);}
const tab=(p,name)=>p.locator('nav [data-tab="'+name+'"]').click();
const data=(p,k=key)=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),k);
const snap=(p,name)=>p.screenshot({path:'test-results/strategy-'+name+'-'+engine+'.png',animations:'disabled'});
async function setup(ctx){
  const p=await ctx.newPage();p.setDefaultTimeout(7500);
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
  p.on('dialog',d=>d.accept());await p.clock.install({time:new Date(time)});
  await p.addInitScript(seed=>{if(!localStorage.getItem('mp-v1'))localStorage.setItem('mp-v1',JSON.stringify(seed));},seed);
  await p.route(/^https:\/\//,r=>{providers.push(new URL(r.request().url()).hostname);return r.abort();});
  await p.route('**/data/sec/index.json',r=>r.fulfill({json:{version:2,companies:['SYN','LAB','NEW'].map(row),generatedAt:'2026-12-16'}}));
  await p.route('**/data/sec/SYN.json',r=>r.fulfill({json:{...row('SYN'),annual:[{end:row('SYN').periodEnd,start:'2024-10-01',fcf:60e6,shares:10e6,outstanding:10e6,netDebt:30e6,margin:.2}]}}));
  await p.goto(url+'#portefeuille');return p;
}
try{
  await mkdir('test-results',{recursive:true});
  const ctx=await browser.newContext(device),p=await setup(ctx);
  const el=sel=>p.locator(sel),click=sel=>el(sel).click();
  const close=async()=>{await click('#strategy-close');await p.waitForFunction(()=>!history.state?.mpDialog);};
  const field=k=>el('.strategy-rule[open] [data-field="'+k+'"]');
  const fit=()=>p.evaluate(()=>[document.documentElement,...document.querySelectorAll('dialog[open],.strategy-rule,.strategy-model')].every(e=>e.scrollWidth<=e.clientWidth+1));
  await tab(p,'screener');await el('[data-company=SYN]').waitFor();
  check(await el('#active-strategy').innerText()==='Quality Growth'&&await el('.check').count()===21,'modèle historique actif et sept critères préservés');
  await el('#explore-strategy').tap();await snap(p,'liste');
  check(await el('.strategy-model').count()===3&&await fit(),'trois modèles accessibles au toucher');
  await click('[data-activate=dividends]');await el('.strategy-model.chosen').filter({hasText:'Dividendes'}).waitFor();await close();
  await el('#strategy-filter').selectOption('match');
  check(await el('.stock-card').count()===0,'aucune entreprise sans chiffres de dividendes dans la sélection');
  await el('#strategy-filter').selectOption('missing');
  check(await el('.stock-card').count()===3,'chiffres manquants visibles');
  await click('#explore-strategy');await click('[data-edit=value]');
  check(await el('.strategy-rule').count()===5,'Value modifiable par copie');
  await click('#strategy-back');await click('#strategy-new');
  await el('#strategy-name').fill('Croissance durable');
  await click('#strategy-save');await el('#strategy-message').filter({hasText:'seuils'}).waitFor();
  check((await data(p)).strategies.length===0,'un seuil vide ne devient jamais zéro');
  await field('op').selectOption('between');await field('text').fill('10,5');await field('top').fill('25');
  await field('importance').selectOption('high');
  await el('#strategy-dialog').evaluate(d=>d.scrollTop=0);await snap(p,'editeur');
  await click('#strategy-add');await field('metric').selectOption('roceAverage');await field('period').selectOption('roce');
  check(await field('period').inputValue()==='roce','choix de la période annuelle du ROCE');
  await field('period').selectOption('roceAverage');await field('text').fill('12');await field('required').uncheck();
  await click('.strategy-rule[open] [data-move="-1"]');
  await click('#strategy-add');await click('.strategy-rule[open] [data-remove]');
  check(await el('.strategy-rule').count()===2&&/ROCE/.test(await el('.strategy-rule summary').first().innerText()),'ajout, déplacement et retrait de règles');
  await close();await click('#explore-strategy');
  check(await el('#strategy-name').inputValue()==='Croissance durable','saisie conservée à la réouverture');
  await click('#strategy-save');await el('.strategy-model.chosen').filter({hasText:'Croissance durable'}).waitFor();
  const id=(await data(p)).active,original=(await data(p)).strategies[0].versions[0];
  check(original.criteria[1].threshold===.105&&original.criteria[1].upper===.25&&original.criteria[1].importance==='high'&&!original.criteria[0].required,'unités, virgule française, pondération et obligation enregistrées');
  await close();
  for(const [mode,symbol] of [['match','SYN'],['full','SYN'],['missing','NEW'],['fail','LAB']]){
    await el('#strategy-filter').selectOption(mode);
    check(await el('.stock-card').count()===1&&await el('[data-company='+symbol+']').isVisible(),'filtre '+mode+' cohérent');
  }
  await el('#strategy-filter').selectOption('rank');
  check(await el('[data-company]').first().getAttribute('data-company')==='SYN','classement par note active');
  await click('[data-company=SYN]');await p.waitForFunction(()=>document.getElementById('company-load-state').textContent.includes('Comptes annuels'));
  await click('#company-strategy summary');
  check(await el('.strategy-item').count()===2&&(await el('#company-strategy').innerText()).includes('3/3 pts'),'détail de la note par entreprise');
  await el('#company-strategy').evaluate(d=>d.scrollIntoView({block:'center'}));await snap(p,'score');
  await click('#company-thesis');
  check(await el('[name=strategy]').inputValue()===original.versionId,'thèse initialisée avec la stratégie active');
  await el('[name=summary]').fill('Suivre la croissance des ventes.');
  await click('#thesis-save');await el('#review-thesis').waitFor();
  await click('#thesis-close');await p.waitForFunction(()=>history.state?.mpDialog==='company-dialog');
  await click('#close-company');await p.waitForFunction(()=>!history.state?.mpDialog);
  await p.waitForFunction(()=>Object.keys(JSON.parse(localStorage.getItem('mp-radar-v61'))?.selection?.rows||{}).length===2);
  check(!(await data(p,'mp-radar-v61')).events.some(e=>e.strategyVersion),'la première observation ne crée aucune alerte de stratégie');
  update=true;await tab(p,'radar');
  check((await el('#radar-strategy').innerText()).includes('Croissance durable'),'méthode et version visibles dans le Radar');
  await click('#radar-refresh');
  await p.waitForFunction(()=>JSON.parse(localStorage.getItem('mp-radar-v61')).events.some(e=>e.type==='selectionDown'));
  check((await data(p,'mp-radar-v61')).events.filter(e=>e.type==='selectionDown').length===1,'sortie de la sélection détectée une fois sur nouveaux comptes');
  await tab(p,'screener');await click('#explore-strategy');await click('[data-edit="'+id+'"]');
  await field('text').fill('18');await click('#strategy-save');await el('.strategy-model.chosen').filter({hasText:'v2'}).waitFor();
  const version=(await data(p,'mp-convictions-v6')).theses[0].versions[0];
  assert.deepEqual(version.content.strategy,original);
  check((await data(p)).strategies[0].versions.length===2,'version précédente intacte dans la thèse');
  await click('.strategy-model.chosen > details > summary');await click('[data-reuse]');
  check(await field('text').inputValue()==='12','reprise des critères historiques sans écrasement');
  for(const width of [320,375,402]){
    await p.setViewportSize({width,height:874});check(await fit(),'éditeur sans débordement à '+width+' points');
  }
  await click('#strategy-back');await close();await p.reload();await tab(p,'screener');
  check((await el('#active-strategy').innerText()).includes('v2'),'stratégie et version conservées après rechargement');
  await tab(p,'home');await click('[data-tab=settings]');await el('#theme-choice').selectOption('dark');
  await click('#settings-strategy');check(await fit()&&await el('.strategy-model').count()===4,'gestion des stratégies dans Réglages en mode sombre');await close();
  const download=p.waitForEvent('download');await click('#backup');
  const file=JSON.parse(await readFile(await(await download).path(),'utf8'));
  assert.deepEqual(file.convictionBackup.strategies,await data(p));
  check(!['key','fmpKey','fhKey'].some(k=>Object.hasOwn(file,k)),'historique des stratégies dans la sauvegarde sans clés');
  const portfolio=await data(p,'mp-v1');
  for(const k of ['trades','watch','snapshots'])assert.deepEqual(portfolio[k],seed[k]);
  check(providers.length===0,'portefeuille intact et aucun appel de cotation supplémentaire');
  check(errors.length===0,'aucune exception JavaScript '+errors.join(', '));
  await ctx.close();console.log(count+' contrôles Stratégies réussis sur '+engine+'.');
}finally{await browser.close();await new Promise(r=>server.close(r));}
