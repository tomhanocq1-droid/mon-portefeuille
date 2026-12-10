import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import market from '../market.js';

const source=readFileSync(new URL('../network.js',import.meta.url),'utf8');
async function load(fetcher,quoteSource=true) {
  const sandbox=vm.createContext({AbortController,setTimeout,clearTimeout,fetch:fetcher});
  vm.runInContext(source,sandbox);
  return sandbox.fetchJSON('https://source.example/price',{quoteSource});
}
const cases=[
  [400,400,'The **symbol** or **figi** parameter is missing or invalid','symbol'],
  [200,400,'Invalid symbol supplied','symbol'],
  [400,400,'Invalid interval','source'],
  [404,404,'Data not found','price'],
  [200,401,'API key invalid','auth'],
  [403,403,'Unavailable under this plan','access'],
  [429,429,'Rate limit','quota'],
  [200,429,'Rate limit','quota'],
  [503,503,'Service unavailable','source']
];
for (const [status,code,message,expected] of cases) {
  test('diagnostic '+expected+' avec HTTP '+status+' et code '+code,async()=>{
    await assert.rejects(load(()=>Response.json({status:'error',code,message:message+' TEST_PRIVATE_PLACEHOLDER'},{status})),
      e=>e.reason===expected && e.quota===(expected==='quota') && !e.message.includes('TEST_PRIVATE_PLACEHOLDER'));
  });
}
test('coupure réseau et réponse illisible ont des diagnostics distincts',async()=>{
  await assert.rejects(load(()=>Promise.reject(TypeError('offline'))),e=>e.reason==='network');
  await assert.rejects(load(()=>new Response('not json')),/illisible/);
});
test('les autres sources conservent leur diagnostic HTTP',async()=>{
  await assert.rejects(load(()=>new Response('',{status:503}),false),/HTTP 503/);
});
test('le budget quotidien indique une reprise à minuit UTC même en fin de mois',()=>{
  const now=Date.parse('2026-12-31T23:59:50Z');
  assert.throws(()=>market.budget({day:'2026-12-31',count:750},now),
    e=>e.reason==='dailyQuota' && e.retryAt===Date.parse('2027-01-01T00:00:00Z'));
});
