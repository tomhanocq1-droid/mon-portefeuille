import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeCompany} from '../scripts/sec-fundamentals.mjs';
import V from '../valuation.js';
const now=new Date('2026-12-07T12:00:00Z');
const facts=s=>JSON.parse(readFileSync(new URL('./fixtures/v41/'+s+'.json',import.meta.url)));
const run=s=>{const p=facts(s);return normalizeCompany(p,{symbol:s,cik:p.cik,name:p.entityName},now)};
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-9,`${x} != ${y}`);
test('Microsoft FY2026 : total de dette vérifié, aucune partie courante ajoutée deux fois',()=>{
 const r=run('MSFT'),a=r.annual[0];assert.equal(a.debt,40294000000);assert.equal(a.cash,20935000000);assert.equal(a.netDebt,19359000000);
 assert.equal(a.depreciation,34300000000+4700000000);assert.equal(a.ebitda,155237000000+39000000000);assert.match(a.inputs.debtScope.sourceURL,/sec.gov/);
 const b=r.annual[1];assert.equal(b.debt,43151000000);assert.equal(b.netDebt,12909000000);assert.equal(b.ebitda,156528000000);
});
test('Adobe FY2025 et FY2024 : LongTermDebt est ici non courant',()=>{const r=run('ADBE');assert.equal(r.annual[0].debt,6210000000);assert.equal(r.annual[0].netDebt,779000000);assert.equal(r.annual[1].debt,5628000000);assert.equal(r.annual[1].netDebt,-1985000000)});
test('variante LongTermDebt : aucun alias générique ni déduction de zéro',()=>{const p=facts('ADBE');p.cik=1;const a=normalizeCompany(p,{symbol:'TEST',cik:1},now).annual[0];assert.equal(a.debt,null);assert.equal(a.netDebt,null)});
test('Nvidia : FCF élargi disponible, périmètre historique strict conservé',()=>{
 const r=run('NVDA'),a=r.annual[0];assert.equal(a.fcf,null);assert.equal(a.fcfExpanded,102718000000-6042000000);assert.equal(r.annual[1].fcfExpanded,60853000000);
 assert.equal(a.inputs.productiveCapex.tag,'PaymentsToAcquireProductiveAssets');assert.equal(r.values[1],null);assert.equal(r.values[3],null);assert.equal(r.values[5],null);
 const d=V.defaults(r,now.getTime());assert.equal(d.central.fcf,a.fcfExpanded);assert.equal(d.central.fcfBasis,'corporels et incorporels');assert.equal(d.central.confirmed,false);
});
const reference={
 MSFT:[.1457190738095313,.03604273274160441,.28237226449911573,.2889963724304716,-.01563535179541542,.2734953720193219],
 ADBE:[.13057654594156753,.13166711980319734,.3416235687913554,.07907023954527,-.11374506134331464,.3988654162637121],
 NVDA:[.6689858183148778,null,.5179326676682008,null,null,null],
 AAPL:[.05532012269212494,.07917246932665778,.6333090129046567,null,-.1221066874427289,.26843099975195206],
 GOOGL:[.1715483907713573,.1132802934679571,.2711667171360953,null,null,.217622940786078]
};
for(const[symbol,values]of Object.entries(reference))test(symbol+' : six critères recoupés sur les faits SEC archivés',()=>{const r=run(symbol);r.values.forEach((v,i)=>values[i]===null?assert.equal(v,null):near(v,values[i]));assert.ok(r.annual[0].inputs.revenue.accession);assert.ok(r.annual[0].inputs.revenue.unit==='USD')});
for(const symbol of Object.keys(reference))test(symbol+' : ratios annuels et indisponibilités avec un cours de TEST explicite',()=>{
 const r=run(symbol),a=r.annual[0];
 // 100 USD is a synthetic mathematical input, never a market quote or public app record.
 const q={price:100,currency:'USD',at:now.getTime()},m=V.metrics(r,q,[],now.getTime());
 if(r.shareBasisRisk||r.splitAfterPeriod){assert.equal(m.pe,null);assert.equal(m.fcfYield,null);return}
 near(m.marketCap,100*a.outstanding);near(m.pe,100/a.eps);const fcf=a.fcf??a.fcfExpanded;
 if(fcf!==null){near(m.fcfYield,fcf/(100*a.outstanding));near(m.priceFcf,100*a.outstanding/fcf)}
 assert.equal(m.historicalPE,null);assert.equal(m.ev,null);assert.equal(m.evEbitda,null);assert.equal(m.evFcf,null);assert.equal(m.period,a.end);assert.equal(m.currency,'USD');
});
test('D&A : un agrégat total ne doit pas recevoir à nouveau ses composantes',()=>{const p=facts('NVDA');const a=normalizeCompany(p,{symbol:'NVDA'},now).annual[0];assert.equal(a.depreciation,2843000000)});
test('D&A : une composante absente ne vaut pas zéro',()=>{const p=facts('MSFT');delete p.facts['us-gaap'].AmortizationOfIntangibleAssets;assert.equal(normalizeCompany(p,{symbol:'MSFT'},now).annual[0].ebitda,null)});
