import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {run,collect,generate} from './discovery-ledger.mjs';
import D from '../discovery.js';
const verify=process.argv.includes('--verify');
const now=Date.now();
if(verify){
  const temp=await mkdtemp(join(tmpdir(),'discovery-public-'));
  try{
    const before=await readFile('data/discovery/index.json','utf8');
    const saved=JSON.parse(before);
    if(!D.validIndex(saved))throw Error('Historique invalide');
    for(const entry of saved.days){
      const report=JSON.parse(await readFile('data/discovery/'+entry.day+'.json','utf8'));
      if(!D.validReport(report)||report.day!==entry.day||entry.selection?.cik!==report.selection?.cik||entry.selection?.score!==report.selection?.score)
        throw Error('Archive invalide');
    }
    const first=await run({output:temp,now}),second=await run({output:temp,now});
    if(!first.created||second.created||JSON.stringify(first.index)!==JSON.stringify(second.index))throw Error('Relance non idempotente.');
    const {day,counts,selection}=first.index.latest;
    console.log('Essai indépendant',day,counts,selection?.symbol||'aucune sélection',selection?.score??'');
    if(saved.latest.day===day&&saved.latest.catalogAt===first.index.latest.catalogAt){
      const reproduced=generate(await collect('data/sec',Date.parse(saved.latest.createdAt)),null,Date.parse(saved.latest.createdAt));
      if(saved.days.length===1&&JSON.stringify(saved.latest)!==JSON.stringify(reproduced.latest))throw Error('Rapport initial non reproductible.');
    }else if(saved.latest.day<day){
      generate(await collect('data/sec',now),saved,now);
    }
    if(before!==await readFile('data/discovery/index.json','utf8'))throw Error('Archive modifiée pendant un essai.');
  }finally{await rm(temp,{recursive:true,force:true});}
}else{
  const {index,created}=await run({now});
  const {day,selection,counts}=index.latest;
  console.log(created?'Nouvelle analyse':'Analyse déjà enregistrée',day,counts,selection?.symbol||'aucune sélection',selection?.score??'');
}
