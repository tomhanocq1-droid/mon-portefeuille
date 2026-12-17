import test from 'node:test';
import assert from 'node:assert/strict';
import S from '../strategies.js';
import M from '../core.js';
import C from '../convictions.js';
import V from '../valuation.js';
import P from '../conviction-store.js';
import R from '../radar.js';
import {normalizeCompany} from '../scripts/sec-fundamentals.mjs';

const now=Date.parse('2026-12-17T14:00:00Z'),day=86400000;
const row={symbol:'SYN',name:'Exemple',cik:12,version:3,periodEnd:'2026-09-30',updatedAt:'2026-11-12',values:[.15,.12,.17,2,0,.2],currency:'USD'};
const security=C.instrument(row);
const quote={symbol:'SYN',price:40,currency:'USD',at:now};
const rows=Array.from({length:6},(_,i)=>({start:(2025-i)+'-10-01',end:(2026-i)+'-09-30',dividendPerShare:2/(1.1**i),eps:4,fcf:60,commonDividendsPaid:20,outstanding:10,roce:.17,shares:10}));
const detail={...row,annual:rows,splitDetected:false,splitAfterPeriod:false,shareBasisRisk:false};
const valuation={valuation:true,safety:.2,metrics:V.metrics(detail,quote,[],now)};
const values=S.values(row,valuation,detail,quote,now);
const [quality,value,dividends]=S.models();
const rule=S.rule('revenueGrowth','gt',.1);
const record={name:'Mes règles',criteria:[rule]};
const db=S.save(S.empty(),record,now),first=S.active(db);
const revise=(doc=db)=>S.save(doc,{name:first.name,id:first.id,base:first.versionId,criteria:[{...rule,threshold:.2}]},now+day);
test('Stratégies · sept critères par défaut, mêmes limites strictes et inclusives',()=>{
  assert.equal(S.active(S.empty()).id,quality.id);
  for(const vector of [row.values,[.1,.1,.15,3,0,.1],[null,.2,null,4,.02,-.1]]){
    const input=S.values({...row,values:vector},valuation,null,quote,now);
    assert.deepEqual(S.evaluate(quality,input).rows.map(r=>r.ok),[...M.checks({values:vector}),true]);
  }
  assert.equal(S.evaluate(quality,values).passed,7);
  assert.equal(S.evaluate(S.models(.25)[0],values).passed,6);
  assert.notEqual(S.models(.25)[0].versionId,quality.versionId);
});
test('Stratégies · DCF indicatif exclu, aucune note complète artificielle',()=>{
  const x=S.evaluate(quality,S.values(row,{indicativeSafety:.8,safety:.9,valuation:null},null,quote,now));
  assert.deepEqual([x.match,x.known,x.passed,x.requiredMissing,x.failed,x.score],[false,6,6,1,0,6/7]);
  assert.equal(S.evaluate(quality,{}).score,null);
});
test('Stratégies · importance, obligations et facultatifs séparés',()=>{
  const profile={criteria:[rule,S.rule('fcfGrowth','gte',.1,false,'high'),S.rule('leverage','lt',2,false)]};
  const x=S.evaluate(profile,{revenueGrowth:.2,leverage:2});
  assert.deepEqual([x.match,x.passed,x.failed,x.known,x.missing,x.points,x.possible,x.score],[true,1,1,2,1,1,4,.25]);
  const y=S.evaluate(profile,{revenueGrowth:.1,fcfGrowth:.4,leverage:1});
  assert.deepEqual([y.match,y.requiredFailed,y.points],[false,1,3]);
  assert.equal(S.evaluate({criteria:[{...rule,required:false}]},{}).match,false);
});
test('Stratégies · six opérateurs et intervalles fermés',()=>{
  for(const [op,ok] of Object.entries({gt:false,gte:true,lt:false,lte:true,eq:true,between:true})){
    assert.equal(S.compare(.1,{op,threshold:.1,upper:.2}),ok);
    assert.equal(S.compare(null,{op,threshold:0}),null);
  }
  assert.equal(S.compare(.2,{op:'between',threshold:.1,upper:.2}),true);
  assert.equal(S.compare(.21,{op:'between',threshold:.1,upper:.2}),false);
});
test('Stratégies · PER, rendement FCF et Value avec un seul cours récent',()=>{
  assert.equal(values.pe,10);assert.equal(values.fcfYield,.15);
  assert.equal(S.evaluate(value,values).passed,5);
  for(const q of [null,{...quote,currency:'EUR'},{...quote,at:now-5*day},{...quote,symbol:'XYZ'}]){
    const x=S.values(row,valuation,detail,q,now);
    assert.equal(x.pe,null);assert.equal(x.fcfYield,null);assert.equal(x.dividendYield,null);
  }
});
test('Stratégies · comptes incompatibles, anciens ou futurs, pas de réutilisation',()=>{
  for(const d of [{...detail,cik:22},{...detail,updatedAt:'2026-11-10'},{...detail,periodEnd:'2025-09-30'}]){
    const x=S.values(row,valuation,d,quote,now);assert.equal(x.pe,null);assert.equal(x.dividendYield,null);
  }
  for(const r of [{...row,periodEnd:'2024-01-01'},{...row,periodEnd:'2027-01-01'},{...row,status:'stale'}]){
    assert.equal(S.evaluate(quality,S.values(r,null,null,null,now)).known,0);
  }
});
test('Dividendes · déclaration par action, couverture sur paiements ordinaires et variation sur cinq ans',()=>{
  assert.equal(values.dividendYield,.05);assert.equal(values.payout,.5);assert.equal(values.coverage,3);
  assert.ok(Math.abs(values.dividendGrowth-.1)<1e-10);
  assert.equal(S.evaluate(dividends,values).passed,5);
  const partial={...row,strategyFacts:S.annualIndicators(rows,detail)};
  assert.equal(S.evaluate(dividends,S.values(partial,null,null,quote,now)).passed,5);
});
test('Dividendes · exercice manquant, division par zéro, perte et fractionnement',()=>{
  const partial=structuredClone(rows);partial[2]=null;
  assert.equal(S.annualIndicators(partial,detail).dividendGrowth,null);
  const negative={...rows[0],fcf:-20,eps:-1};
  const x=S.annualIndicators([negative],detail);
  assert.equal(x.payout,null);assert.equal(x.coverage,-1);
  assert.equal(S.annualIndicators([{...negative,commonDividendsPaid:0}],detail).coverage,null);
  assert.equal(S.annualIndicators(rows,{splitDetected:true}).dividendGrowth,null);
  assert.equal(S.annualIndicators(rows,{shareBasisRisk:true}).dps,null);
  assert.equal(S.annualIndicators(rows,{splitAfterPeriod:true}).payout,null);
  assert.equal(S.annualIndicators([{...negative,dividendPerShare:undefined}],detail).dps,null);
});
test('Dividendes · concepts US-GAAP annuels uniquement, pas de substitution du total',()=>{
  const fact=(val,unit='USD',start='2025-10-01')=>({units:{[unit]:[{start,end:'2026-09-30',form:'10-K',val,filed:'2026-11-12'}]}});
  const payload={Revenues:fact(100),CommonStockDividendsPerShareDeclared:fact(2,'USD/shares'),PaymentsOfDividendsCommonStock:fact(20),PaymentsOfDividends:fact(80)};
  const parse=()=>normalizeCompany({facts:{'us-gaap':payload}},row,new Date(now)).annual[0];
  assert.equal(parse().dividendPerShare,2);assert.equal(parse().commonDividendsPaid,20);
  payload.CommonStockDividendsPerShareDeclared=fact(2,'USD/shares','2026-07-01');
  delete payload.PaymentsOfDividendsCommonStock;
  assert.equal(parse().dividendPerShare,null);assert.equal(parse().commonDividendsPaid,null);
});
test('Stratégies · modèle intact, versions successives et conflit entre deux fenêtres',()=>{
  const updated=revise();
  assert.equal(S.active(updated).version,2);
  assert.equal(first.criteria[0].threshold,.1);
  assert.deepEqual(updated.strategies[0].versions[0],first);
  assert.deepEqual(S.list(updated)[0],quality);
  assert.throws(()=>revise(updated),/autre version/);
  const many=S.save(updated,{...record,name:'Autre méthode'});
  assert.equal(S.list(many).length,5);
  assert.throws(()=>S.save(db,{...record,name:'Value'}),/utilisé/);
});
test('Stratégies · dates de création et de révision, intégrité des modèles conservés',()=>{
  const strategy=revise().strategies[0];
  assert.equal(strategy.createdAt,now);assert.equal(strategy.updatedAt,now+day);
  assert.throws(()=>S.validate({...db,strategies:[{...strategy,updatedAt:now}]}));
  const copy=S.snapshot(quality,now);assert.equal(copy.createdAt,now);assert.ok(S.validSnapshot(copy));
  assert.equal(S.validSnapshot({...copy,updatedAt:0}),false);
  copy.criteria[0].threshold=.8;assert.equal(quality.criteria[0].threshold,.1);
});
test('Stratégies · aucun seuil vide, intervalle inversé, unité falsifiée ou identifiant inconnu',()=>{
  for(const broken of [{metric:'__proto__'},{threshold:NaN},{threshold:null},{op:'between',upper:0},{unit:'USD'},{period:'TTM'},{importance:'?'},{required:1}]){
    assert.throws(()=>S.save(db,{name:'Erreur',criteria:[{...rule,...broken}]}));
  }
  assert.throws(()=>S.validate({...db,active:'autre'}));
  const altered=structuredClone(quality);altered.criteria[0].threshold=.05;
  assert.equal(S.validSnapshot(altered),false);
});
test('Thèse · la version sélectionnée conserve sa définition après modification',()=>{
  for(const v of [first,...S.models(),C.strategy(.3,now)]){
    const draft=C.newDraft(security,null,null,.2,now);
    draft.content.strategy=structuredClone(v);draft.content.summary='Analyse';
    const doc=C.saveVersion(C.empty(),draft,C.financialSnapshot(security,row,null,now),now);
    const copy=JSON.stringify(doc);
    revise();assert.equal(JSON.stringify(C.validate(doc)),copy);
    assert.deepEqual(doc.theses[0].versions[0].content.strategy,v);
  }
});
function memory(){
  const data=new Map();
  const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  return {storage,data,repo:P.repository(storage)};
}
test('Sauvegarde · transfert intégral et conservation lors des restaurations V6 et V6.1',()=>{
  const a=memory(),b=memory();
  a.repo.mutateStrategies(()=>revise());const payload=a.repo.extra();
  b.repo.restore({trades:[]},payload);
  assert.deepEqual(b.repo.readStrategies(),payload.strategies);
  for(const format of [1,2]){
    b.repo.restore({trades:[]},{format,analysis:null,convictions:C.empty(),radar:R.empty()});
    assert.deepEqual(b.repo.readStrategies(),payload.strategies);
  }
  assert.throws(()=>b.repo.restore({}, {...payload,strategies:{}}));
  assert.deepEqual(b.repo.readStrategies(),payload.strategies);
});
test('Sauvegarde · annulation complète si l’écriture du portefeuille échoue',()=>{
  const {storage,data,repo}=memory();
  repo.mutateStrategies(()=>db);storage.setItem('mp-v1','ancien');
  const before=Object.fromEntries(data),write=storage.setItem;
  storage.setItem=(key,val)=>{if(key==='mp-v1'&&val!=='ancien')throw Error('quota');write(key,val);};
  assert.throws(()=>repo.restore({trades:[]},{...repo.extra(),strategies:revise()}),/quota/);
  assert.deepEqual(Object.fromEntries(data),before);
});
const profile={name:'Test · v1',versionId:first.versionId,possible:1};
const observation=(options={})=>({security,scope:'strategy',periodEnd:'2025-09-30',sourceAt:now-day,methodVersion:3,currency:'USD',quoteAt:null,reviewedAt:null,result:S.evaluate(first,{revenueGrowth:.05}),...options});
const baseline=()=>R.updateSelection(R.empty(),profile,[observation()],now);
const yes={periodEnd:'2026-09-30',sourceAt:now,result:S.evaluate(first,{revenueGrowth:.2})};
test('Radar · entrée et sortie avec deux exercices consécutifs de la même version',()=>{
  const before=baseline(),after=R.updateSelection(before,profile,[observation(yes)],now);
  assert.equal(before.events.length,0);assert.equal(after.events[0].type,'selectionUp');
  assert.equal(after.events[0].strategyVersion,first.versionId);
  assert.equal(R.updateSelection(after,profile,[observation(yes)],now).events.length,1);
  const start=R.updateSelection(R.empty(),profile,[observation({result:yes.result})],now);
  assert.equal(R.updateSelection(start,profile,[observation({...yes,result:observation().result})],now).events[0].type,'selectionDown');
});
test('Radar · pas de signal au changement de version, révision, perte de données ou de comparabilité',()=>{
  const before=baseline();
  for(const patch of [{split:true},{currency:'EUR'},{periodEnd:'2025-09-30'},{methodVersion:4},{result:S.evaluate(first,{})},{reviewedAt:now}]){
    assert.equal(R.updateSelection(before,profile,[observation({...yes,...patch})],now).events.length,0);
  }
  assert.equal(R.updateSelection(before,{...profile,versionId:S.active(revise()).versionId},[observation(yes)],now).events.length,0);
  assert.equal(R.updateSelection(before,null,[],now).selection,null);
});
test('Radar · un cours plus récent est nécessaire à périmètre financier stable',()=>{
  const init=R.updateSelection(R.empty(),profile,[observation({quoteAt:now-day})],now);
  const changed=observation({quoteAt:now,result:yes.result});
  assert.equal(R.updateSelection(init,profile,[changed],now).events[0].type,'selectionUp');
  assert.equal(R.updateSelection(init,profile,[{...changed,quoteAt:now-day}],now).events.length,0);
});
