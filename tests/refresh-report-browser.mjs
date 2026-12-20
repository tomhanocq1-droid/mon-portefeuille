import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {serve} from '../scripts/serve.mjs';

const engine=process.env.BROWSER_ENGINE||'chromium';
const browser=await (engine==='webkit'?webkit:chromium).launch();
const server=await serve(resolve(import.meta.dirname,'..'),0);
const url='http://127.0.0.1:'+server.address().port;
const now=Date.parse('2026-12-10T11:00:00Z'), errors=[];
let passed=0;
function check(condition,label) { assert.ok(condition,label); passed++; console.log('PASS SUIVI '+label); }
// All portfolios, quotes and credentials below are synthetic and stay inside browser contexts.
function seed(n) {
  const ids=Array.from({length:n},(_,i)=>'T'+(i+1));
  return {key:'TEST_QUOTE_PLACEHOLDER',watch:['DEMO'],fhKey:'TEST_CALENDAR_PLACEHOLDER',
    trades:ids.map(id=>({id,uid:'buy-'+id,name:'Titre '+id,date:'2025-01-03',type:'buy',qty:1,amount:10,fee:0})),
    assets:Object.fromEntries(ids.map(id=>[id,{symbol:id,currency:'EUR',price:10}])),
    snapshots:[{t:now-86400000,value:n*10,gain:0}]};
}
async function open(state,respond,{failWrite=false}={}) {
  const ctx=await browser.newContext({viewport:{width:402,height:874},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:'fr-FR',timezoneId:'Europe/Paris'});
  const calls=[], page=await ctx.newPage();
  page.on('pageerror',e=>errors.push(String(e)));
  await page.clock.install({time:new Date(now)});
  await page.addInitScript(({state,failWrite})=>{
    if (!localStorage.getItem('mp-v1')) localStorage.setItem('mp-v1',JSON.stringify(state));
    if (failWrite) {
      const set=Storage.prototype.setItem;
      Storage.prototype.setItem=function(key,value) {
        if (key==='mp-v1') throw new DOMException('Full','QuotaExceededError');
        return set.call(this,key,value);
      };
    }
  },{state,failWrite});
  await ctx.route(/^https:\/\//,route=>{
    const u=new URL(route.request().url());
    if (u.hostname!=='api.twelvedata.com' || u.pathname!=='/price') return route.abort();
    const symbol=u.searchParams.get('symbol');
    calls.push(symbol);
    return respond(route,symbol);
  });
  await page.goto(url+'#portefeuille');
  return {ctx,page,calls};
}
const saved=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('mp-v1')));
const idle=p=>p.waitForFunction(()=>!document.getElementById('refresh').hasAttribute('aria-busy'));
async function finishBatch(p) {
  for (let i=0;i<12 && await p.locator('#refresh').getAttribute('aria-busy');i++) {
    await p.waitForTimeout(100);
    await p.clock.fastForward(9500);
  }
  await idle(p);
}
try {
  await mkdir('test-results',{recursive:true});
  const many=seed(9);
  let hold=false, lastRoute;
  const {ctx,page,calls}=await open(many,(r,sym)=>{
    if (hold && sym==='T9') { lastRoute=r; return; }
    return r.fulfill({json:{price:'10'}});
  });
  await finishBatch(page);
  check(calls.length===8 && await page.locator('#refresh-count').innerText()==='8 cours sur 9 reçus','huit réceptions réelles sur neuf malgré neuf prix en cache');
  check((await saved(page)).snapshots.length===1,'un lot incomplet n’ajoute aucun point');
  await page.locator('#refresh-detail').tap();
  check((await page.locator('#refresh-missing').innerText()).includes('Titre T9') && (await page.locator('#refresh-missing').innerText()).includes('prochain lot'),'le titre restant et la limite du lot sont identifiés');
  await page.locator('#refresh-received summary').tap();
  check(await page.locator('#refresh-received-list .refresh-entry').count()===8 && calls.length===8,'consulter les huit réceptions ne consomme aucun crédit');
  await page.locator('#refresh-received summary').tap();
  await page.screenshot({path:'test-results/suivi-detail-'+engine+'.png'});
  await page.setViewportSize({width:320,height:680});
  check(await page.locator('#refresh-dialog').evaluate(d=>d.scrollWidth<=d.clientWidth+1),'la fiche reste lisible sur 320 px');
  await page.setViewportSize({width:402,height:874});
  await page.locator('#refresh-dialog [data-dismiss]').tap();
  await page.waitForFunction(()=>!history.state?.mpDialog);
  await page.screenshot({path:'test-results/suivi-accueil-'+engine+'.png'});
  hold=true;
  await page.reload();
  await page.locator('#refresh-detail').tap();
  check(await page.locator('#refresh-dialog-count').innerText()==='8 cours sur 9 reçus','la progression est restaurée après rechargement');
  await page.clock.fastForward(9500);
  await page.waitForFunction(()=>document.getElementById('status').textContent.includes('Réception'));
  for(let i=0;i<40 && !lastRoute;i++)await page.waitForTimeout(25);
  assert.ok(lastRoute,'expected final quote request');
  await lastRoute.fulfill({json:{price:'10'}});
  await idle(page);
  const completed=await saved(page);
  check(calls.join(',')==='T1,T2,T3,T4,T5,T6,T7,T8,T9','la reprise demande uniquement le neuvième titre');
  check(completed.snapshots.length===2 && completed.snapshots.at(-1).value===90 && completed.snapshots.at(-1).t>completed.snapshots[0].t,'deux relevés distincts et datés au même montant de 90 EUR');
  check((await page.locator('#refresh-amount').innerText()).includes('comme au début de cette actualisation') && (await page.locator('#refresh-observation').innerText()).includes('identique au relevé précédent') && (await page.locator('#refresh-dialog-count').innerText()).startsWith('9 cours'),'montant identique et nouveau point simultanément expliqués');
  check(JSON.stringify(completed.trades)===JSON.stringify(many.trades) && completed.key===many.key && completed.fhKey===many.fhKey && completed.watch[0]==='DEMO','transactions, clés et favoris conservés');
  await ctx.close();

  const edit=seed(3);
  edit.assets.T2.currency='USD'; edit.assets.T3.symbol='';
  let fxOK=false;
  const editCase=await open(edit,(r,sym)=>sym==='USD/EUR'&&!fxOK?r.fulfill({status:404,json:{code:404,status:'error'}}):r.fulfill({json:{price:sym==='USD/EUR'?'0.9':'20'}}));
  const ep=editCase.page;
  await finishBatch(ep); await ep.locator('#refresh-detail').tap();
  check((await ep.locator('#refresh-missing').innerText()).includes('Taux USD/EUR indisponible') && (await saved(ep)).assets.T2.price===10,'un taux absent conserve le prix en euros et bloque la réception du titre');
  await ep.getByRole('button',{name:'Renseigner le symbole · Titre T3',exact:true}).tap();
  await ep.locator('#asset-form [name=symbol]').fill('NEW');
  await ep.locator('#asset-form button').tap();
  await ep.waitForFunction(()=>history.state?.mpDialog==='refresh-dialog');
  check(await ep.locator('#refresh-dialog').isVisible() && (await ep.locator('#refresh-count').innerText()).startsWith('1 cours'),'corriger le symbole revient au suivi et conserve le cours reçu');
  fxOK=true; await ep.locator('#refresh-retry').tap(); await finishBatch(ep);
  check(editCase.calls.filter(sym=>sym==='T1').length===1 && (await saved(ep)).snapshots.at(-1).value===58,'la reprise cible les titres manquants et applique le taux avant de tracer 58 EUR');
  await editCase.ctx.close();

  const noKey=seed(1); noKey.key='';
  const needsKey=await open(noKey,r=>r.abort());
  await needsKey.page.locator('#refresh-detail').tap();
  await needsKey.page.locator('#refresh-settings').tap();
  check(await needsKey.page.locator('#api').isVisible(),'une clé absente mène aux réglages de cotation');
  await needsKey.page.goBack();
  check(await needsKey.page.locator('#home').isVisible() && needsKey.calls.length===0,'le retour sur l’accueil ne lance aucun appel');
  await needsKey.ctx.close();

  const rate=await open(seed(2),r=>r.fulfill({status:429,json:{code:429,status:'error'}}));
  await idle(rate.page); await rate.page.locator('#refresh-detail').tap();
  check((await rate.page.locator('#refresh-instruction').innerText()).includes('à partir de') && await rate.page.locator('#refresh-retry').isHidden(),'un quota affiche la première heure de réessai et suspend la reprise');
  await rate.page.clock.fastForward(61000);
  check(await rate.page.locator('#refresh-retry').isVisible() && rate.calls.length===1,'la reprise se réactive sans envoyer de requête à la fin de la pause');
  await rate.ctx.close();

  const denied=await open(seed(2),r=>r.fulfill({json:{code:401,status:'error',message:'TEST_QUOTE_PLACEHOLDER'}}));
  await idle(denied.page); await denied.page.locator('#refresh-detail').tap();
  check(await denied.page.locator('#refresh-settings').isVisible() && denied.calls.length===1 && !(await denied.page.locator('#refresh-dialog').innerText()).includes('TEST_QUOTE_PLACEHOLDER'),'clé refusée identifiable, valeur de la clé masquée et lot arrêté');
  await denied.ctx.close();
  const unavailable=await open(seed(1),r=>r.abort());
  await idle(unavailable.page); await unavailable.page.locator('#refresh-detail').tap();
  check((await unavailable.page.locator('#refresh-missing').innerText()).includes('Connexion') && (await saved(unavailable.page)).snapshots.length===1,'un problème réseau conserve le dernier relevé et propose de reprendre');
  await unavailable.ctx.close();
  const full=await open(seed(1),r=>r.fulfill({json:{price:'50'}}),{failWrite:true});
  await idle(full.page); await full.page.locator('#refresh-detail').tap();
  check((await full.page.locator('#refresh-dialog-count').innerText()).startsWith('0 cours') && (await full.page.locator('#refresh-instruction').innerText()).includes('enregistrement') && (await saved(full.page)).snapshots.length===1,'échec de sauvegarde sans fausse réception ni faux point');
  await full.ctx.close();
  check(errors.length===0,'aucune exception JavaScript pendant les parcours '+engine+': '+errors.join(', '));
  console.log(passed+' contrôles du suivi réussis.');
} finally { await browser.close(); await new Promise(resolve=>server.close(resolve)); }
