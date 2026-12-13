import test from 'node:test';
import assert from 'node:assert/strict';
import C from '../convictions.js';
import V from '../valuation.js';
import P from '../conviction-store.js';
const at=Date.parse('2026-12-11T12:00:00Z'), day=86400000;
const row={name:'Entreprise fictive',symbol:'SYN',exchange:'Nasdaq',cik:123,version:3,currency:'USD',periodEnd:'2025-12-31',updatedAt:'2026-02-01',values:[.12,.13,.16,2,-.01,.22]};
const sec=C.instrument(row);
const detail={...row,shareBasisRisk:false,splitDetected:false,splitAfterPeriod:false,annual:[{end:'2025-12-31',start:'2025-01-01',fcf:80,shares:102,operatingMargin:.22,margin:.1,roce:.3,outstanding:10},{end:'2024-12-31',start:'2024-01-01',fcf:90,shares:100},{end:'2023-12-31',start:'2023-01-01',fcf:100,shares:100}]};
const annual=()=>C.financialSnapshot(sec,row,detail,at);
const a={method:'fcfe',fcf:100,growth:.08,discount:.1,terminal:.02,years:5,netDebt:30,shares:10,currency:'USD',confirmed:true,reviewedAt:at};
const ref=(price,currency='USD')=>({price,currency,at,source:'Saisie personnelle'});
for(const method of ['fcfe','fcff','fcfe-proxy'])for(const growth of [-.25,0,.08,.8,1]){
  test('DCF inversé retrouve la croissance '+growth+' en '+method,()=>{
    const inputs={...a,growth,method},target=V.dcf(inputs).perShare,r=V.reverseDCF({...inputs,growth:null},ref(target));
    assert.ok(r.valid,r.reason);assert.ok(Math.abs(r.growth-growth)<1e-7);assert.ok(Math.abs(r.residual)<=target*1e-8);
  });
}
test('perpétuité constante connue et ajustement de dette une seule fois',()=>{
  const base={...a,growth:0,terminal:0};
  assert.ok(Math.abs(V.dcf(base).perShare-100)<1e-12);
  for(const [method,netDebt,price] of [['fcff',30,97],['fcff',-30,103],['fcfe',30,100],['fcfe',-30,100]]){
    const inverse=V.reverseDCF({...base,netDebt,method},ref(price));assert.ok(inverse.valid);assert.ok(Math.abs(inverse.growth)<1e-8);
  }
  assert.ok(Math.abs(V.reverseDCF({...a,fcf:a.fcf*1e6,shares:a.shares*1e6},ref(V.dcf(a).perShare)).growth-a.growth)<1e-7);
});
test('flux non positifs, devise incompatible, prix non positif ou hypothèses incorrectes donnent un motif',()=>{
  for(const [s,q] of [[{fcf:null},ref(80)],[{fcf:-3},ref(80)],[{shares:0},ref(80)],[{discount:0},ref(80)],[{terminal:.1},ref(80)],[{},ref(0)],[{},ref(-1)],[{},ref(20,'EUR')],[{},null],[{method:'fcff',netDebt:null},ref(59)]]){
    const x=V.reverseDCF({...a,...s},q);assert.equal(x.growth,null);assert.ok(x.reason);
  }
});
test('croissance hors plage, valeur intrinsèque négative et précision extrême',()=>{
  assert.equal(V.reverseDCF(a,ref(1e20)).valid,false);
  const x={...a,method:'fcff',netDebt:1e12};assert.ok(V.dcf(x).perShare<0);assert.equal(V.reverseDCF(x,ref(5)).growth,null);
  assert.equal(V.reverseDCF({...a,method:'fcff',netDebt:100},ref(1e-280)).growth,null);
  assert.equal(V.reverseDCF({...a,fcf:1e308},ref(20)).growth,null);
});
test('métriques SEC, exercices contigus et périmètre des actions',()=>{
  const s=annual();assert.equal(s.values.fcfGrowth,.13);assert.equal(s.values.operatingMargin,.22);
  assert.ok(Math.abs(s.values.dilution-.02)<1e-10);assert.equal(s.values.fallingFCF,2);
  assert.equal(C.financialSnapshot(sec,row,{...detail,splitDetected:true},at).values.dilution,null);
  assert.equal(C.financialSnapshot(sec,row,{...detail,annual:[detail.annual[0],detail.annual[2]]},at).values.dilution,null);
  const wrong=C.financialSnapshot(sec,{...row,cik:456},detail,at);assert.equal(wrong.values.fcfGrowth,null);
  assert.throws(()=>C.instrument({...row,exchange:'NYSE'}));assert.equal(C.financialSnapshot(sec,row,{...detail,cik:456},at).values.operatingMargin,null);
});
const rule={...C.makeRule(at),metric:'fcfGrowth',threshold:.1};
test('seuils stricts, égalité, bornes inclusives et taux zéro',()=>{
  for(const [op,value,expected] of [['gt',.1,false],['gte',.1,true],['lt',.1,false],['lte',.1,true],['eq',.1,true],['between',.15,true],['between',.2,true],['between',.25,false]])assert.equal(C.compare(value,{...rule,op,upper:.2}),expected);
  assert.equal(C.evaluate({...rule,threshold:0},{...annual(),values:{fcfGrowth:0}},at).state,'unmet');
});
test('les anciennes, absentes et qualitatives restent hors du dénominateur',()=>{
  const f=annual(),manual={...C.makeRule(at),kind:'manual',note:'Vérifier le produit'};
  assert.equal(C.evaluate(rule,f,at).state,'met');
  assert.equal(C.evaluate(rule,{...f,periodEnd:'2023-12-31'},at).state,'stale');
  assert.equal(C.evaluate(rule,{...f,periodEnd:'2030-01-01'},at).state,'missing');
  assert.equal(C.evaluate(rule,{...f,values:{}},at).state,'missing');assert.equal(C.evaluate(manual,f,at).state,'manual');
  assert.deepEqual(C.tally([rule,manual,{...rule,threshold:.8},{...rule,role:'trigger'}],f,at),{met:1,evaluated:2,unknown:1});
});
test('comparaison historique réservée au proxy FCFE sur le même périmètre',()=>{
  const f=annual(),base={...a,method:'fcfe-proxy',fcfBasis:'corporels',sourcePeriod:f.periodEnd};
  assert.equal(C.comparableGrowth(base,f,at),.13);
  for(const change of [{method:'fcff'},{method:'fcfe'},{fcfBasis:'saisie manuelle'},{fcfBasis:'corporels et incorporels'},{currency:'EUR'},{sourcePeriod:'2024-12-31'}])assert.equal(C.comparableGrowth({...base,...change},f,at),null);
});
function example() {
  const f=annual(),scenarios=Object.fromEntries(C.scenarioNames.map(k=>[k,{...a}]));
  const v=C.valuationSnapshot(sec,scenarios,'central',ref(V.dcf(a).perShare),.2,f,at);
  const d=C.newDraft(sec,null,v,.2,at);d.content.summary='Motif initial';d.content.rules.push(structuredClone(rule));
  return {d,scenarios,doc:C.saveVersion(C.empty(),d,f,at)};
}
test('instantanés indépendants du formulaire, des données ultérieures et de la stratégie',()=>{
  const {doc,d,scenarios}=example(),first=structuredClone(doc.theses[0].versions[0]);d.content.summary='Modifié';scenarios.central.discount=.5;
  assert.deepEqual(doc.theses[0].versions[0],first);const fresh=C.financialSnapshot(sec,{...row,periodEnd:'2026-09-30',updatedAt:'2026-12-01',values:[null,.03,null,null,null,null]},null,at+day);
  const tracked=C.updateLatest(doc,fresh);assert.deepEqual(tracked.theses[0].versions[0],first);assert.equal(C.evaluate(rule,tracked.theses[0].latest,at+day).state,'unmet');
  const next=C.newDraft(sec,tracked.theses[0],null,.4,at+day);next.content.summary='Nouvelle analyse';next.content.strategy=C.strategy(.3);
  const revised=C.saveVersion(tracked,next,fresh,at+day);assert.equal(revised.theses[0].versions.length,2);
  assert.equal(revised.theses[0].versions[0].content.strategy.safety,.2);assert.equal(revised.theses[0].versions[1].content.rules[0].baseline.value,.13);
  assert.deepEqual(revised.theses[0].versions[0],first);assert.throws(()=>C.saveVersion(revised,next,fresh,at+day),/révision/);
});
test('révision après restauration sur un appareil légèrement en retard',()=>{
  const {doc}=example(),previous=structuredClone(doc.theses[0].versions[0]),earlier=at-15000;
  const draft=C.newDraft(sec,doc.theses[0],null,.2,earlier);
  draft.content.rules=[{...C.makeRule(earlier),kind:'manual',note:'Vérification après import'}];
  const next=C.saveVersion(doc,draft,annual(),earlier),versions=next.theses[0].versions;
  assert.equal(versions.length,2);
  assert.deepEqual(versions[0],previous);
  assert.equal(versions[1].createdAt,earlier);
  assert.equal(versions[1].previousVersionId,previous.id);
  assert.deepEqual(C.tally(versions[1].content.rules,annual(),earlier),{met:0,evaluated:0,unknown:1});
  assert.equal(C.validate(JSON.parse(JSON.stringify(next))).theses[0].versions[1].content.rules[0].note,'Vérification après import');
  const reordered=structuredClone(next);reordered.theses[0].versions.reverse();
  assert.throws(()=>C.validate(reordered),/historique/);
});
test('les anciennes révisions sans lien restent lisibles et contrôlées',()=>{
  const {doc}=example(),previous=doc.theses[0].versions[0];
  delete previous.previousVersionId;
  assert.equal(C.validate(doc),doc);
  const old=structuredClone(previous);
  old.id='older-version';old.createdAt=at-5000;
  doc.theses[0].versions.push(old);
  assert.throws(()=>C.validate(doc),/historique/);
});
test('relecture de catalogue partiel et données arrivées hors ordre',()=>{
  const {doc}=example(),partial=C.financialSnapshot(sec,row,null,at+1);
  assert.equal(C.updateLatest(doc,partial),doc);
  assert.equal(C.updateLatest(doc,{...annual(),periodEnd:'2024-12-31'}),doc);
  const changed=C.updateLatest(doc,{...annual(),values:{...annual().values,fcfGrowth:null}});
  assert.equal(C.evaluate(rule,changed.theses[0].latest,at).state,'missing');
});
function storage(){
  const m=new Map();let failing=null;
  return {getItem:k=>m.get(k)??null,setItem:(k,v)=>{if(k===failing){failing=null;throw Error('plein');}m.set(k,v);},removeItem:k=>m.delete(k),fail:k=>{failing=k;}};
}
test('migration à vide sans écriture et refus d’un format futur ou corrompu',()=>{
  const s=storage(),store=P.repository(s);s.setItem('mp-v1','ancien');assert.deepEqual(store.read(),C.empty());assert.equal(s.getItem(P.KEY),null);
  for(const raw of ['{','{"schemaVersion":2}']){s.setItem(P.KEY,raw);assert.throws(()=>store.mutate(()=>C.empty()));assert.equal(s.getItem(P.KEY),raw);}
  assert.equal(s.getItem('mp-v1'),'ancien');
});
test('sauvegarde, restauration et annulation atomique si stockage plein',()=>{
  const s=storage(),store=P.repository(s),{doc}=example();store.mutate(()=>doc);
  s.setItem('mp-v1','original');const extra=store.extra();
  assert.deepEqual(extra.convictions,doc);const invalid=structuredClone(extra);invalid.convictions.theses[0].versions[0].content.rules[0].threshold='incorrect';
  assert.throws(()=>store.restore({},invalid));assert.equal(s.getItem('mp-v1'),'original');
  s.fail('mp-v1');assert.throws(()=>store.restore({trades:[]},{...extra,convictions:C.empty()}));
  assert.deepEqual(store.read(),doc);assert.equal(s.getItem('mp-v1'),'original');assert.equal(s.getItem(P.JOURNAL),null);
  store.restore({trades:[]},extra);assert.deepEqual(store.read(),doc);
});
test('reprise après interruption entre deux écritures, sans altérer les favoris ou hypothèses DCF',()=>{
  const s=storage(),store=P.repository(s),old={'mp-v1':'ancien', [P.KEY]:null,[P.ANALYSIS]:'calculs initiaux'};
  s.setItem(P.JOURNAL,JSON.stringify(old));s.setItem('mp-v1','partiel');s.setItem(P.KEY,'partiel');s.setItem('autre','favoris');
  store.recover();assert.equal(s.getItem('mp-v1'),'ancien');assert.equal(s.getItem(P.KEY),null);assert.equal(s.getItem(P.ANALYSIS),'calculs initiaux');assert.equal(s.getItem('autre'),'favoris');
});
test('révision du même exercice et données futures ou d’une autre devise',()=>{
  const changed={...row,updatedAt:'2026-03-01',values:[.15,.11,null,null,null,null]};
  assert.equal(C.financialSnapshot(sec,changed,detail,at).values.operatingMargin,null);
  assert.equal(C.financialSnapshot(sec,row,{...detail,currency:'EUR'},at).values.roce,null);
  assert.equal(C.financialSnapshot(sec,{...row,updatedAt:'2030-01-01'},detail,at).values.revenueGrowth,null);
  const old=example().doc;
  const missing=C.financialSnapshot(sec,{...changed,periodEnd:null,values:[]},null,at+day);
  const newer=C.updateLatest(old,missing);assert.equal(C.evaluate(rule,newer.theses[0].latest,at+day).state,'missing');
  assert.equal(old.theses[0].versions[0].financial.values.fcfGrowth,.13);
});
test('la version de la stratégie identifie sa marge de sécurité historique',()=>{
  assert.equal(C.strategy(.2,at).versionId,C.strategy(.2,at+day).versionId);
  assert.notEqual(C.strategy(.2,at).versionId,C.strategy(.25,at).versionId);
  assert.equal(C.strategy(.2,at).criteria.length,7);
});
