import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import M from '../core.js';
import V from '../valuation.js';
import D from '../discovery.js';
import {collect,generate,run,updates} from '../scripts/discovery-ledger.mjs';
import {interim} from '../scripts/interim.mjs';
const date='2026-12-20',at=Date.parse(date+'T07:00:00Z'),day=86400000;
const row={name:'Émetteur synthétique',symbol:'SYN',cik:42,exchange:'Nasdaq',periodEnd:'2026-09-30',
  updatedAt:'2026-12-19T13:00:00Z',currency:'USD',source:'SEC EDGAR',version:3,status:'ready',values:[.15,.12,.17,1,0,.2]};
const detail={...row,shareBasisRisk:false,splitAfterPeriod:false,splitDetected:false,annual:[0,1,2].map(n=>({
  start:(2025-n)+'-10-01',end:(2026-n)+'-09-30',revenue:100-10*n,fcf:20-n,ebit:26-n,margin:.2-n*.01,
  netIncome:17-n,netDebt:20+n,operatingMargin:.26-n*.01,outstanding:10,eps:1.7
}))};
const rank=(r=row,d=detail,m)=>D.rank(r,d,at,m);
const input=(r=row,d=detail)=>({rows:[{row:r,detail:d,rank:rank(r,d)}],counts:{total:1,examined:1,screened:1,qualified:1},catalogAt:row.updatedAt});
test('V7 · Paris, changement d’heure et clé du jour',()=>{
  assert.equal(D.date('2026-06-01T22:30:00Z'),'2026-06-02');
  assert.equal(D.date('2026-12-01T22:30:00Z'),'2026-12-01');
  assert.equal(D.date('2026-10-25T01:30:00Z'),'2026-10-25');
});
test('V7 · les sept critères et les trois DCF historiques sont inchangés',()=>{
  const r=rank();assert.deepEqual(r.checks,[...M.checks(row),null]);
  assert.equal(r.choice.score,90);assert.equal(r.choice.category,'Turnaround');
  for(const s of D.scenarios(detail,at))assert.equal(s.perShare,V.dcf(V.defaults(detail,at)[s.id]).perShare);
  assert.deepEqual(rank({...row,values:[.10,.10,.15,3,0,.10]}).checks,[false,false,false,false,true,false,null]);
});
test('V7 · pondérations complètes, facteurs inconnus sans points',()=>{
  for(const w of Object.values(D.weights))assert.equal(w.reduce((a,b)=>a+b),100);
  const x=rank();assert.equal(x.factors[2].known,0);assert.equal(x.choice.breakdown[2],0);
  assert.equal(rank({...row,values:[null,null,null,null,null,null]}).choice,null);
  assert.ok(x.families.some(f=>f.category==='Quality'));assert.ok(x.families.some(f=>f.category==='Growth'));
});
test('V7 · Value exige un cours et une valorisation confirmée',()=>{
  const quote={symbol:'SYN',price:10,currency:'USD',at},central={...V.defaults(detail,at).central,confirmed:true,reviewedAt:at};
  const match=m=>rank(row,detail,m).families.some(f=>f.category==='Value');
  assert.equal(match({quote,central}),true);
  assert.equal(match({quote,central:{...central,confirmed:false}}),false);
  assert.equal(match({quote:{...quote,symbol:'XYZ'},central}),false);
  assert.equal(match({quote:{...quote,at:at-6*day},central}),false);
});
test('V7 · mauvaise identité, comptes anciens, dates futures et valeurs incohérentes',()=>{
  assert.equal(D.coherence(row,detail,at),'');
  for(const patch of [{cik:666},{symbol:'ERR'},{updatedAt:'2026-01-01'},{values:Array(6).fill(null)},{currency:'EUR'}])
    assert.ok(D.coherence(row,{...detail,...patch},at));
  for(const patch of [{updatedAt:'2027-01-01'},{updatedAt:'2026-01-01'},{periodEnd:'2024-01-01'}])
    assert.ok(D.coherence({...row,...patch},{...detail,...patch},at));
  const d=structuredClone(detail);d.annual[0].inputs={x:{filed:'2026-12-21'}};
  assert.equal(D.coherence(row,d,at),'chronologie');
});
test('V7 · aucun choix forcé, FCF négatif, rupture de série et actions non comparables',()=>{
  const d=structuredClone(detail);d.annual[0].fcf=-1;
  for(const f of [d,{...detail,shareBasisRisk:true},{...detail,annual:detail.annual.slice(0,2)}]){
    const index=generate(input(row,f),null,at);assert.equal(index.latest.selection,null);assert.ok(index.latest.reason);
  }
  assert.equal(D.choose([{row,rank:{choice:{score:64.9}}}],[],date),null);
});
test('V7 · dédoublonnage par émetteur, même après changement de symbole',()=>{
  const first=generate(input(),null,at),before=JSON.stringify(first);
  const second=generate(input({...row,symbol:'NEW'}),first,at+day);
  assert.equal(second.latest.selection,null);assert.equal(second.watch.length,1);
  assert.equal(JSON.stringify(first),before);assert.throws(()=>generate(input(),first,at),/déjà/);
  assert.equal(D.choose(input().rows,first.days,D.date(at+30*day)).row.symbol,'SYN');
});
test('V7 · aucune donnée privée dans le rapport ou le suivi',()=>{
  const secret='SYNTHETIC_PRIVATE_SENTINEL';
  const d={...detail,key:secret,fhKey:secret,assets:secret,
    annual:detail.annual.map(a=>({...a,trades:[secret],inputs:{x:{filed:'2026-10-31',accession:'0001234567-26-123456',form:{key:secret}}}})),
    interim:{end:'2026-09-30',filed:'2026-11-05',key:secret,summary:secret,current:{start:'2026-07-01',end:'2026-09-30',sales:1,assets:secret},prior:null}};
  const index=generate(input({...row,watch:[secret],fmpKey:secret},d),null,at);
  assert.equal(index.watch[0].quarter.current.sales,1);
  assert.equal(JSON.stringify(index).includes(secret),false);
  assert.equal(generate(input(row,{...d,interim:{...d.interim,filed:'2027-01-03'}}),null,at).watch[0].quarter,null);
  assert.equal(index.latest.selection.reference,null);assert.ok(D.validIndex(index));
  assert.equal(D.validIndex({...index,days:[]}),false);
});
test('V7 · rejet d’un index incomplet avant remplacement de la copie hors ligne',()=>{
  const base=generate(input(),null,at);
  for(const damage of [
    x=>x.latest.selection.scenarios.reverse(),x=>x.watch[0].checks.pop(),
    x=>x.days[0].selection.symbol='OTHER',x=>x.latest.selection.collectedAt='2027-01-02T00:00:00Z',
    x=>x.latest.updates=[{before:{},after:{},events:[{type:'quarter',note:'x'}]}]
  ]){
    const damaged=structuredClone(base);damage(damaged);assert.equal(D.validIndex(damaged),false);
  }
});
test('V7 · dérives, nouveaux comptes et dédoublonnage des changements',()=>{
  const before=generate(input(),null,at).watch[0];
  const after={...before,periodEnd:'2027-09-30',checks:[false,null,...before.checks.slice(2)],margin:.20,fcf:12,central:12};
  const events=updates(before,after,'2027-12-09');
  assert.deepEqual(events.map(x=>x.type),['annual','criteria','margin','fcf','dcf']);
  assert.ok(!events[1].note.includes('FCF'));assert.equal(updates(after,after,date).length,0);
  assert.equal(updates(before,{...after,cik:90},date).length,0);
});
test('V7 · trimestre comparable et exclusion des flux cumulés sur neuf mois',()=>{
  const concept=(value,prior)=>({units:{USD:[{start:'2026-07-01',end:'2026-09-30',filed:'2026-11-04',form:'10-Q',val:value},
    {start:'2025-07-01',end:'2025-09-30',filed:'2026-11-04',form:'10-Q',val:prior}]}});
  const data={Revenues:concept(120,100),OperatingIncomeLoss:concept(24,18),NetIncomeLoss:concept(12,10),
    NetCashProvidedByUsedInOperatingActivities:concept(21,15),PaymentsToAcquirePropertyPlantAndEquipment:concept(4,3)};
  const x=()=>interim({facts:{'us-gaap':data}},new Date(at));
  assert.equal(x().current.fcf,17);assert.equal(x().prior.fcf,12);assert.ok(x().summary.includes('+20'));
  data.NetCashProvidedByUsedInOperatingActivities.units.USD[0].start='2026-01-01';
  assert.equal(x().current.fcf,null);
  const prev={symbol:'SYN',cik:42,periodEnd:'2025-12-31'},next={...prev,quarter:x()};
  assert.equal(updates(prev,next,date)[0].type,'quarter');assert.equal(updates(next,next,date).length,0);
});
test('V7 · double lancement, panne, catalogue ancien, archive endommagée, aucune réécriture',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'mp-discovery-'));
  const opts={input:dir,output:join(dir,'public'),now:at,minimum:1},file=join(opts.output,date+'.json');
  const save=(name,data)=>writeFile(join(dir,name+'.json'),JSON.stringify(data));
  try{
    await save('index',{total:1,companies:[row],generatedAt:new Date(at-60000).toISOString()});await save('SYN',detail);
    assert.ok((await run(opts)).created);
    const original=await readFile(file,'utf8');
    assert.equal((await run(opts)).created,false);
    await assert.rejects(run({...opts,now:at+2*day}),/ancien/);
    await rm(join(dir,'SYN.json'));await assert.rejects(collect(dir,at),/peu/);
    assert.equal(await readFile(file,'utf8'),original);
    await writeFile(file,'{}');await assert.rejects(run(opts),/Archive/);
    assert.equal(await readFile(file,'utf8'),'{}');
  }finally{await rm(dir,{recursive:true,force:true});}
});

test('V7 · archives réelles successives, notes de périmètre et absence de dette exploitable',async()=>{
  const read=async file=>JSON.parse(await readFile(new URL('../data/discovery/'+file+'.json',import.meta.url),'utf8'));
  const [a,b,index]=await Promise.all(['2026-12-20','2026-12-21','index'].map(read));
  for(const entry of [a,b]){
    assert.ok(D.validReport(entry));
    const day=index.days.find(e=>e.day===entry.day);
    assert.equal(day.selection.cik,entry.selection.cik);
    assert.equal(day.selection.score,entry.selection.score);
    assert.equal(entry.selection.checks[6],null);
    assert.equal(entry.selection.reference,null);
  }
  assert.notEqual(a.selection.cik,b.selection.cik);
  assert.equal(a.selection.score,81.3);assert.equal(b.selection.score,80.6);
  assert.deepEqual(b.selection.checks,[true,true,true,null,true,true,null]);
  assert.equal(b.selection.annual[0].fcf,533252000-36152000);
  assert.equal(b.selection.annual[0].revenue,1771326000-119964000);
  assert.match(b.selection.scope,/logiciels internes/);
});
