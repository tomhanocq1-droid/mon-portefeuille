/* Daily public ledger. Immutable snapshots and a rebuildable compact view. */
import {readFile,mkdir,writeFile,rename,unlink} from 'node:fs/promises';
import {resolve} from 'node:path';
import M from '../core.js';
import D from '../discovery.js';
import {buildReport} from './discovery-report.mjs';
import {publicQuarter} from './interim.mjs';
const id=x=>x.symbol+':'+x.cik;
const small=s=>s&&({symbol:s.symbol,cik:s.cik,name:s.name,score:s.score,category:s.category,periodEnd:s.periodEnd});
const optional=async file=>{try{return JSON.parse(await readFile(file,'utf8'));}catch(e){if(e.code==='ENOENT')return null;throw e;}};
export async function collect(input,now){
  const catalog=await optional(resolve(input,'index.json')),age=now-Date.parse(catalog?.generatedAt);
  if(!catalog||!(age>=0&&age<=40*3600000)||!Array.isArray(catalog.companies)||!catalog.companies.length||
    catalog.total!==catalog.companies.length)throw Error('Catalogue SEC incomplet ou trop ancien. Dernière analyse conservée.');
  const rejected={},rows=[],seen=new Set();
  for(const row of catalog.companies){
    if(!D.symbol(row?.symbol)||seen.has(row.symbol))throw Error('Catalogue incohérent ou titre en double.');
    seen.add(row.symbol);
    const detail=row.status==='ready'?await optional(resolve(input,row.symbol+'.json')):null;
    const err=D.coherence(row,detail,now);
    if(err){rejected[err]=(rejected[err]||0)+1;continue;}
    const rank=D.rank(row,detail,now);
    rows.push({row,detail,rank});
  }
  if(!rows.length||rows.length<catalog.companies.filter(r=>r.status==='ready'&&r.version===3).length*.8)
    throw Error('Trop peu de comptes vérifiés. Publication suspendue.');
  const counts={total:seen.size,examined:rows.length,screened:rows.filter(x=>x.rank.choice).length,
    qualified:rows.filter(x=>x.rank.choice?.score>=D.threshold).length,rejected};
  return {rows,counts,catalogAt:catalog.generatedAt};
}
function observe(previous,candidate,day,at){
  const {row,rank,detail}=candidate,annual=detail.annual[0];
  const central=D.scenarios(detail,at)[1].perShare;
  return {symbol:row.symbol,cik:row.cik,name:previous?.name||row.name.split(' - ')[0],first:previous?.first||day,
    periodEnd:annual.end,checked:day,sourceAt:row.updatedAt,checks:rank.checks,numbers:row.values,
    central,margin:annual.operatingMargin,fcf:annual.fcf,revenue:annual.revenue,netIncome:annual.netIncome,
    quarter:publicQuarter(detail.interim,new Date(at).toISOString().slice(0,10))||previous?.quarter||null,comparable:!detail.splitAfterPeriod&&!detail.shareBasisRisk&&!detail.splitDetected};
}
export function updates(before,after,day){
  if(!before||id(before)!==id(after))return [];
  const out=[];
  const event=(type,title,note,period=after.periodEnd)=>out.push({day,symbol:after.symbol,cik:after.cik,period,type,title,note});
  const q=after.quarter;
  if(q&&q.end>(before.quarter?.end||before.periodEnd)&&q.end<=day&&q.end>after.periodEnd){
    event('quarter','Nouveaux comptes intermédiaires',q.summary,q.end);
  }
  if(after.periodEnd<=before.periodEnd)return out;
  event('annual','Nouvel exercice annuel','Comparaison des comptes du '+before.periodEnd+' et du '+after.periodEnd+'.');
  const span=M.dayDistance(after.periodEnd,before.periodEnd);
  if(!(span>=345&&span<=385))return out;
  const changed=[];
  after.checks.slice(0,6).forEach((value,i)=>{
    const prior=before.checks[i];
    if(typeof prior==='boolean'&&typeof value==='boolean'&&prior!==value)changed.push(D.names[i]+(value?' désormais validé':' sous le seuil de validation'));
  });
  if(changed.length)event('criteria','Critères modifiés',changed.join(' · '));
  const points=D.delta(after.margin,before.margin);
  if(M.finite(points)&&Math.abs(points)>=.03-1e-12)event('margin','Marge opérationnelle',signed(100*points)+' points sur un an.');
  const flow=D.variation(after.fcf,before.fcf);
  if(M.finite(flow)&&Math.abs(flow)>=.20-1e-12)event('fcf','Variation du FCF',signed(100*flow)+' % sur un an.');
  const drift=D.variation(after.central,before.central);
  if(before.comparable&&after.comparable&&M.finite(drift)&&Math.abs(drift)>=.15-1e-12)
    event('dcf','Simulation centrale révisée',signed(100*drift)+' % avec les mêmes hypothèses indicatives.');
  return out;
}
const signed=n=>n.toLocaleString('fr-FR',{maximumFractionDigits:1,signDisplay:'exceptZero'});
export function generate(collection,prior,now){
  const {rows,counts,catalogAt}=collection,day=D.date(now),days=prior?.days||[];
  if(prior&&!D.validIndex(prior))throw Error('Historique illisible. Aucune réécriture.');
  if(prior?.latest.day>=day)throw Error('Date déjà traitée ou date antérieure.');
  const winner=D.choose(rows,days,day),selection=winner?buildReport(winner,now):null;
  const watch=new Map((prior?.watch||[]).map(x=>[id(x),x])),changes=[],events=[];
  for(const item of rows){
    const key=id(item.row),before=watch.get(key);
    if(!before&&key!==id(selection||{}))continue;
    const after=observe(before,item,day,now);
    if(before&&(after.periodEnd<before.periodEnd||after.sourceAt<before.sourceAt))continue;
    if(before?.quarter&&(!after.quarter||after.quarter.end<before.quarter.end))after.quarter=before.quarter;
    const added=updates(before,after,day);
    events.push(...added);
    if(added.length)changes.push({before,after,events:added});
    watch.set(key,after);
  }
  const latest={schema:1,day,createdAt:new Date(now).toISOString(),method:D.method,catalogAt,counts,selection,updates:changes,
    reason:selection?null:counts.qualified?'Les dossiers admissibles ont déjà été sélectionnés ces 30 derniers jours.':'Aucun dossier ne franchit le seuil de recherche avec des données suffisantes.'};
  const index={schema:1,latest,days:[...days,{day,method:D.method,selection:small(selection),events:events.length}],
    watch:[...watch.values()],events:[...events,...(prior?.events||[])]};
  if(!D.validIndex(index))throw Error('Analyse incohérente. Publication suspendue.');
  return index;
}
export async function run({input='data/sec',output='data/discovery',now=Date.now(),minimum=1000}={}){
  const file=resolve(output,'index.json'),day=D.date(now);
  const existing=await optional(file);
  if(existing&&!D.validIndex(existing))throw Error('Historique invalide.');
  if(existing?.latest.day===day){
    const archive=await optional(resolve(output,day+'.json'));
    if(JSON.stringify(archive)!==JSON.stringify(existing.latest))throw Error('Archive du jour absente ou incohérente.');
    return {index:existing,created:false};
  }
  const sampled=await collect(input,now);
  if(sampled.counts.total<minimum)throw Error('Univers incomplet, publication annulée.');
  const index=generate(sampled,existing,now);
  await mkdir(output,{recursive:true});
  // Exclusive archive creation also protects against concurrent manual launches.
  const snapshot=resolve(output,day+'.json'),tmp=file+'.'+process.pid+'.tmp';
  await writeFile(snapshot,JSON.stringify(index.latest)+'\n',{flag:'wx'});
  try{
    await writeFile(tmp,JSON.stringify(index)+'\n',{flag:'wx'});
    await rename(tmp,file);
  }catch(error){await unlink(snapshot);throw error;}
  return {index,created:true};
}
