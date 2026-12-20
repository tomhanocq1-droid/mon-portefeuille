import test from 'node:test';
import assert from 'node:assert/strict';
import F from '../research-performance.js';
const day=86400000,t=Date.parse('2026-03-19T07:00:00Z'),date='2026-03-19';
const x={cik:42,symbol:'SYN',category:'Growth'};
const index={latest:{day:date,selection:x,createdAt:new Date(t).toISOString()},days:[{day:date,selection:x}]};
const q=(price,at=t)=>({symbol:'SYN',currency:'USD',price,at});
const init=F.observe(F.empty(),index,q(100),x,t);
test('Historique · référence datée, pas de reconstitution avec un cours ultérieur',()=>{
  assert.equal(init.items[0].start.price,100);
  assert.strictEqual(F.observe(init,index,q(120),x,t+5000),init);
  for(const [quote,when,identity] of [[q(80,t+10),t+100,x],[q(80,t-5*day),t,x],[q(80),t+day,x],
    [q(80),t,{...x,cik:900}],[{...q(80),currency:'EUR'},t,x],[q(80),t,{...x,shareBasisRisk:true}]]){
    assert.equal(F.observe(F.empty(),index,quote,identity,when).items.length,0);
  }
});
test('Historique · observation exacte à chaque horizon sans écraser une perte',()=>{
  for(const n of F.horizons){
    const time=t+n*day;
    const doc=F.observe(init,index,q(80,time),x,time);
    assert.strictEqual(F.observe(doc,index,q(110,time+5000),x,time+5000),doc);
    const stats=F.statistics(doc,index,n,time);
    assert.equal(stats.available,1);assert.equal(stats.positive,0);assert.ok(Math.abs(stats.average+.2)<1e-10);
    assert.equal(stats.median,stats.average);assert.equal(stats.byCategory.Growth,stats.average);
  }
});
test('Historique · pas de point hors échéance, futur ou fractionnement',()=>{
  const due=t+day*7;
  assert.strictEqual(F.observe(init,index,q(80,due+day),x,due+day),init);
  assert.strictEqual(F.observe(init,index,q(80,due),{...x,splitDetected:true},due),init);
  assert.strictEqual(F.observe(init,index,q(80,due+1),x,due),init);
  const stats=F.statistics(init,index,7,due);
  assert.equal(stats.mature,1);assert.equal(stats.available,0);assert.equal(stats.average,null);
  assert.throws(()=>F.validate({version:1,items:[...init.items,...init.items]}));
});
test('Historique · médiane, catégories et société sans cours dans le dénominateur de couverture',()=>{
  const days=['2026-01-03','2026-01-08','2026-01-10','2026-01-15','2026-01-16'];
  const doc=F.validate({version:1,items:[40,100,110,190].map((price,i)=>{
    const at=Date.parse(days[i]+'T16:00:00Z');
    return {...x,day:days[i],start:q(100,at),observations:{7:q(price,at+7*day)}};
  })});
  const stats=F.statistics(doc,{days:days.map(day=>({day,selection:x}))},7,t);
  assert.equal(stats.available,4);assert.equal(stats.mature,5);assert.equal(stats.positive,.5);
  assert.ok(Math.abs(stats.median-.05)<1e-10);assert.ok(Math.abs(stats.average-.1)<1e-10);
  assert.equal(stats.worst.change,-.6);assert.ok(Math.abs(stats.best.change-.9)<1e-10);
});
