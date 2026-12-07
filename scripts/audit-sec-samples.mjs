import {execFileSync} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
let agent=process.env.SEC_USER_AGENT;
if(!agent){const contact=execFileSync('git',['log','-50','--format=%ae'],{encoding:'utf8'}).split('\n').find(x=>/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x)&&!/noreply|github-actions|bot@/i.test(x));if(!contact)throw Error('Contact SEC manquant.');agent='MonPortefeuille/4.1 '+contact}
await mkdir('.audit/sec',{recursive:true});
for(const[symbol,cik]of Object.entries({MSFT:789019,ADBE:796343,NVDA:1045810,AAPL:320193,GOOGL:1652044})){
  await new Promise(r=>setTimeout(r,700));
  const url=`https://data.sec.gov/api/xbrl/companyfacts/CIK${String(cik).padStart(10,'0')}.json`;
  const response=await fetch(url,{headers:{'User-Agent':agent},signal:AbortSignal.timeout(45000)});
  if(!response.ok)throw Error(`Collecte ${symbol} : HTTP ${response.status}`);
  const data=await response.json();
  await writeFile(`.audit/sec/${symbol}.json`,JSON.stringify(data));
  console.log(`${symbol} : faits publics SEC enregistrés.`);
}
