import {test} from 'node:test';
import assert from 'node:assert/strict';
import V from '../valuation.js';
import M from '../core.js';
const a={method:'fcff',fcf:100,growth:0,years:5,discount:.1,terminal:0,netDebt:200,shares:10,currency:'USD',confirmed:true,reviewedAt:Date.now()};
for(const patch of [{discount:null},{terminal:null},{discount:undefined},{terminal:NaN}])test('sensibilité : champ absent ne vaut pas zéro '+JSON.stringify(patch),()=>{const r=V.sensitivity({...a,...patch});assert.deepEqual(r.cells,[]);assert.ok(r.reason)});
test('sensibilité : une croissance terminale explicitement nulle reste valide',()=>assert.equal(V.sensitivity(a).cells[2][2],V.dcf(a).perShare));
test('scénarios : enregistrer le pessimiste ne sauvegarde pas les autres brouillons',()=>{
  const defaults={pessimistic:a,central:{...a,growth:.05},optimistic:{...a,growth:.1}};
  const draft=V.scenarioRecord(null,'central',{...a,growth:.7},defaults,true);
  const saved=V.scenarioRecord(draft,'pessimistic',{...a,growth:-.1},defaults);
  assert.equal(saved.scenarios.central.growth,.05);assert.equal(saved.drafts.central.growth,.7);assert.equal(saved.scenarios.pessimistic.growth,-.1);
  assert.equal(defaults.pessimistic.growth,0);
});
test('scénarios : confirmer un scénario ne supprime que son propre brouillon',()=>{
 const defaults={pessimistic:a,central:a,optimistic:a};let r=V.scenarioRecord({extra:'conservé'},'central',{...a,growth:.07},defaults,true);
 r=V.scenarioRecord(r,'optimistic',{...a,growth:.2},defaults,true);r=V.scenarioRecord(r,'central',r.drafts.central,defaults);
 assert.equal(r.drafts.central,undefined);assert.equal(r.drafts.optimistic.growth,.2);assert.equal(r.extra,'conservé');assert.equal(r.scenarios.central.growth,.07);
});
test('filtres qualité : cinq validations avec un critère inconnu ne deviennent pas un score complet',()=>{assert.equal(M.qualityMatch([true,true,true,true,true,null],5),false);assert.equal(M.qualityMatch([true,true,true,true,true,false],5),true);assert.equal(M.qualityMatch(Array(6).fill(true),6),true)});
test('progression SEC : les sociétés sans CIK ne sont pas déclarées analysées',()=>{assert.deepEqual(M.collectionProgress([{cik:1,attemptedAt:'2026-12-01',values:[.2,.2,.2,1,-.1,.2]},{cik:2},{cik:null,attemptedAt:'2026-12-01'}]),{total:3,mapped:2,analyzed:1,pending:1,unmapped:1,complete:1})});
test('simulation indicative : une décote calculée ne valide pas le score personnel',()=>{const r=V.assessment(Array(6).fill(true),{...a,confirmed:false},{price:64,currency:'USD',at:Date.now()});near(r.indicativeSafety,.2);assert.equal(r.valuation,null);assert.equal(r.global,null);assert.match(r.reason,/indicative/)});
function near(a,b){assert.ok(Math.abs(a-b)<1e-10)}
test('fractionnement ancien : actions de clôture postérieures utilisables en V3, historique PER restant indisponible',()=>{const d={version:3,splitDetected:true,splitAfterPeriod:false,currency:'USD',annual:[{end:'2026-06-30',outstanding:10,eps:2,fcf:100}]};const q={price:20,currency:'USD',at:Date.parse('2026-12-07')};const m=V.metrics(d,q,[],q.at);assert.equal(m.marketCap,200);assert.equal(m.pe,10);assert.equal(m.historicalPE,null);assert.equal(V.metrics({...d,splitAfterPeriod:true},q,[],q.at).marketCap,null)});
