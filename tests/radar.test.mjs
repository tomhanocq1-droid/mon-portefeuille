import test from 'node:test';
import assert from 'node:assert/strict';
import C from '../convictions.js';
import R from '../radar.js';
import P from '../conviction-store.js';
import V from '../valuation.js';
const at=Date.parse('2026-12-17T14:00:00Z'),day=86400000;
const sec=C.instrument({name:'Émetteur synthétique',symbol:'SYN',cik:42,exchange:'Nasdaq'});
const prices=[.16,.14,.21,1,-.01,.18],changes=[.11,.07,.17,3.8,.04,.12];
const metric=(name,threshold,role='assumption')=>({...C.makeRule(at,role),metric:name,threshold,importance:'high'});
const version={id:'v1',content:{...C.blank('USD',.2,at),target:110,rules:[metric('fcfGrowth',.1),metric('leverage',3,'trigger')]}};
const central={fcf:100e6,shares:10e6,years:5,discount:.1,terminal:.02,netDebt:20e6,growth:.05,method:'fcfe-proxy',currency:'USD',reviewedAt:at-day,confirmed:true};
const intrinsic=V.dcf(central).perShare;
function metrics(second=false,values=second?changes:prices){
  return C.financialSnapshot(sec,{...sec,currency:'USD',periodEnd:second?'2026-09-30':'2025-09-30',
    updatedAt:second?'2026-12-17':'2026-12-01',version:3,values},null,at);
}
const quote=(price,t=at)=>({symbol:'SYN',currency:'USD',price,at:t});
const item=(options={})=>({security:sec,scope:'follow',financial:metrics(),version,thesisId:'thesis',central,threshold:.2,...options});
const first=(options={})=>R.scan(R.empty(),[item(options)],at);
const next=(doc,options={},t=at+1000)=>R.scan(doc,[item(options)],t);
const types=doc=>doc.events.map(x=>x.type);
const find=(doc,type)=>doc.events.find(e=>e.type===type);
test('Radar · première collecte sans franchissement fictif, même sous la cible',()=>{
  const base=first({quote:quote(90)});
  assert.equal(base.events.length,0);assert.equal(base.baselines[0].price.value,90);
  assert.equal(next(base,{quote:quote(90)}).events.length,0);
});
test('Radar · la vérification progresse sans redater une référence issue du cache',()=>{
  const base=first({quote:quote(130)}),again=next(base,{quote:quote(130)},at+3600000);
  assert.equal(again.checkedAt,at+3600000);assert.deepEqual(again.baselines,base.baselines);
  const updated=next(again,{quote:quote(128,at+4100000)},at+4200000);
  assert.equal(updated.baselines[0].at,at+4200000);
  assert.equal(updated.baselines[0].price.at,at+4100000);
});
test('Radar · cible personnelle, marge dans les deux sens et écart significatif',()=>{
  const a=first({quote:quote(130)}),b=next(a,{quote:quote(95,at+1)});
  assert.ok(find(b,'target'));assert.ok(find(b,'safetyUp'));assert.ok(find(b,'gap'));
  assert.equal(find(b,'target').from,130);assert.equal(find(b,'target').to,95);
  assert.equal(find(b,'target').version,'v1');assert.equal(find(b,'target').quality,6);
  assert.ok(find(next(b,{quote:quote(140,at+2)}),'safetyDown'));
  assert.deepEqual(next(b,{quote:quote(95,at+1)}).events,b.events);
});
test('Radar · seuil strict pour le prix, inclusif pour la marge et priorité aux seuils personnels',()=>{
  const a=first({quote:quote(130)});
  assert.equal(find(next(a,{quote:quote(110,at+1)}),'target'),undefined);
  assert.equal(find(next(a,{quote:quote(intrinsic*.8,at+1)}),'safetyUp').priority,340);
  const x=first({quote:quote(110)});
  assert.ok(find(next(x,{quote:quote(109,at+1)}),'target'));
});
test('Radar · cotations invalides, cache hors ordre, opération sur titres, autre devise',()=>{
  const a=first({quote:quote(130)});
  for(const q of [null,quote(-1,at+1),quote(90,at),quote(90,at-20),quote(90,at-6*day),quote(90,at+day),{...quote(90,at+1),currency:'EUR'},{...quote(90,at+1),symbol:'ZZZ'}])
    assert.equal(next(a,{quote:q}).events.length,0);
  assert.equal(next(a,{quote:quote(80,at+1),split:true}).events.filter(e=>e.type!=='basis').length,0);
});
test('Radar · ni variation du modèle ni nouvelle thèse assimilée à un mouvement du marché',()=>{
  const a=first({quote:quote(130)});
  assert.equal(next(a,{quote:quote(85,at+1),version:{...version,id:'v2'}}).events.length,0);
  for(const model of [{...central,growth:.2},{...central,confirmed:false},{...central,reviewedAt:at-100*day},null]){
    const b=next(a,{quote:quote(85,at+1),central:model});assert.deepEqual(types(b),['target']);
  }
});
test('Radar · comparaisons de qualité, dette, marges, croissance et conditions personnelles',()=>{
  const base=first(),snapshot=structuredClone(base),d=next(base,{financial:metrics(true)});
  assert.deepEqual(base,snapshot);
  for(const kind of ['scoreDown','criterionDown','growth','debt','margin','assumption','trigger','review'])assert.ok(find(d,kind),kind);
  assert.equal(find(d,'scoreDown').from,6);assert.equal(find(d,'scoreDown').to,3);
  assert.equal(find(d,'assumption').priority,450);assert.equal(find(d,'assumption').from,.14);
  assert.equal(find(d,'assumption').fromPeriod,'2025-09-30');assert.equal(find(d,'assumption').toPeriod,'2026-09-30');
  assert.equal(d.events.filter(e=>e.type==='growth').length,2);
  assert.deepEqual(next(d,{financial:metrics(true)}).events,d.events);
});
test('Radar · redressement d’une entreprise de la stratégie sans thèse',()=>{
  const plain={scope:'strategy',version:null,thesisId:null};
  const b=next(first({...plain,financial:metrics(false,changes)}),{...plain,financial:metrics(true,prices)});
  assert.ok(find(b,'scoreUp'));assert.ok(find(b,'accounts'));assert.ok(find(b,'criterionUp'));
  assert.equal(find(b,'scoreUp').priority,120);assert.equal(find(b,'scoreUp').strategy,'Quality Growth');
});
test('Radar · données manquantes exclues du score, aucun faux échec financier',()=>{
  const b=next(first(),{financial:metrics(true,Array(6).fill(null))});
  assert.deepEqual(types(b),['review']);assert.equal(b.events[0].quality,null);
  assert.equal(next(first(),{financial:null}).events.length,0);
  const partial=next(first(),{financial:metrics(true,[.16,.07,.21,1,null,.18])});
  assert.ok(find(partial,'assumption'));assert.ok(!find(partial,'scoreDown'));
});
test('Radar · révision du même exercice et données antérieures hors ordre',()=>{
  const corrected={...metrics(false,changes),sourceAt:at};
  const d=next(first(),{financial:corrected});
  assert.deepEqual(types(d),['correction']);assert.equal(find(d,'correction').group,'info');
  assert.deepEqual(next(d).events,d.events);
  assert.deepEqual(next(d).baselines[0].financial,d.baselines[0].financial);
});
test('Radar · changements de périmètre, exercice décalé, nouveau CIK et autre place isolés',()=>{
  for(const change of [{methodVersion:4},{currency:'CAD'},{periodEnd:'2026-04-30'}]){
    const d=next(first(),{financial:{...metrics(true),...change}});assert.deepEqual(types(d),['review','basis']);
  }
  for(const change of [{mic:'XPAR'},{cik:null},{cik:43}]){
    const d=next(first({quote:quote(145)}),{security:{...sec,...change},financial:metrics(true),quote:quote(85,at+1)});
    assert.equal(d.events.length,0);
  }
});
test('Radar · hypothèse qualitative jamais validée et détail SEC arrivant en deux temps',()=>{
  const manual={...C.makeRule(at),kind:'manual',note:'Vérification humaine'};
  const v={...version,content:{...version.content,rules:[manual,metric('operatingMargin',.2)]}};
  const old=metrics(),fresh=metrics(true);
  old.hasDetail=true;old.values.operatingMargin=.25;
  const a=first({version:v,financial:old}),b=next(a,{version:v,financial:fresh});
  assert.ok(!find(b,'assumption'));
  fresh.hasDetail=true;fresh.values.operatingMargin=.12;
  const d=next(b,{version:v,financial:fresh});
  assert.equal(d.events.filter(e=>e.type==='assumption').length,1);assert.equal(find(d,'assumption').from,.25);
});
test('Radar · baisse de marge annuelle en points et absence de doublons',()=>{
  const a=metrics(),b=metrics(true,prices);a.hasDetail=b.hasDetail=true;
  a.values.operatingMargin=.25;b.values.operatingMargin=.22;
  a.values.fcfMargin=.12;b.values.fcfMargin=.11;
  const d=next(first({financial:a}),{financial:b});
  assert.equal(d.events.filter(e=>e.type==='margin').length,1);
  assert.equal(find(d,'margin').from,.25);
  assert.deepEqual(next(d,{financial:b}).events,d.events);
});
test('Radar · deux cours frais à une semaine d’intervalle conservent leurs dates',()=>{
  const d=next(first({quote:quote(130)}),{quote:quote(95,at+7*day)},at+7*day);
  const e=find(d,'target');assert.equal(e.fromAt,at);assert.equal(e.toAt,at+7*day);
});
test('Radar · rappels de fraîcheur seulement au passage des bornes',()=>{
  const a=first(),b=next(a,{},at+120*day),c=next(b,{},at+122*day);
  assert.ok(find(b,'stale'));assert.ok(find(b,'dcf'));assert.deepEqual(c.events,b.events);
});
test('Radar · une date connue à venir, aucun doublon, report et passage dans les archives',()=>{
  const earnings={date:'2027-01-10',hour:'amc',status:'unknown',source:'Finnhub'};
  const a=first({earnings});assert.deepEqual(types(a),['earnings']);assert.ok(a.events[0].text.includes('Confirmation non fournie'));
  assert.deepEqual(next(a,{earnings}).events,a.events);
  const b=next(a,{earnings:{...earnings,date:'2027-01-12'}});
  assert.equal(b.events.length,2);assert.equal(R.recent(b,'2026-12-17',at).length,1);
  assert.equal(R.recent(b,'2027-01-13',at).length,0);
  assert.equal(first({earnings:{...earnings,date:'2027-03-05'}}).events.length,0);
});
test('Radar · la position détenue passe avant les autres événements, une lecture et un masquage persistent',()=>{
  let d=next(first({scope:'held',quote:quote(130)}),{scope:'held',quote:quote(90,at+1)});
  const e=d.events[0];assert.ok(e.priority>=500);
  d=R.mark(d,e.id,'read',at+2000);assert.equal(d.events[0].state,'read');
  d=R.mark(d,e.id,'hidden',at+3000);assert.ok(!R.recent(d,'2026-12-17',at+3000).some(x=>x.id===e.id));
  const later=next(d,{scope:'held',quote:quote(90,at+1)},at+4000);
  assert.deepEqual(later.events,d.events);assert.equal(R.mark(d,e.id,'new',at+5000).events[0].state,'new');
  assert.throws(()=>R.mark(d,e.id,'bogus'));
});
function local(){
  const values=new Map();let failing=null;
  return {getItem:k=>values.get(k)??null,setItem:(k,v)=>{if(k===failing){failing=null;throw Error('plein');}values.set(k,v);},removeItem:k=>values.delete(k),fail:k=>{failing=k;}};
}
test('Radar · export et restauration complets, ancien format, stockage corrompu',()=>{
  const a=local(),db=P.repository(a),d=next(first(),{financial:metrics(true)});
  db.mutateRadar(()=>d);const x=db.extra();assert.deepEqual(x.radar,d);
  const b=local(),restored=P.repository(b);restored.restore({trades:[]},x);assert.deepEqual(restored.readRadar(),d);
  restored.restore({trades:[]},{format:1,analysis:null,convictions:C.empty()});assert.deepEqual(restored.readRadar(),d);
  const invalid=structuredClone(x);invalid.radar.events[0].type='inconnu';
  assert.throws(()=>restored.restore({},invalid));assert.deepEqual(restored.readRadar(),d);
  b.setItem(P.RADAR,'{"schemaVersion":99}');assert.throws(()=>restored.mutateRadar(()=>d));assert.equal(b.getItem(P.RADAR),'{"schemaVersion":99}');
});
test('Radar · annulation de la restauration et reprise après interruption',()=>{
  const s=local(),db=P.repository(s),d=next(first(),{financial:metrics(true)});
  db.mutateRadar(()=>d);s.setItem('mp-v1','ancien');s.fail('mp-v1');
  assert.throws(()=>db.restore({trades:[]},{...db.extra(),radar:R.empty()}));assert.deepEqual(db.readRadar(),d);
  const journal={'mp-v1':'ancien',[P.RADAR]:JSON.stringify(d),[P.KEY]:null,[P.ANALYSIS]:null};
  s.setItem(P.JOURNAL,JSON.stringify(journal));s.setItem(P.RADAR,JSON.stringify(R.empty()));
  db.recover();assert.deepEqual(db.readRadar(),d);assert.equal(s.getItem('mp-v1'),'ancien');
});
