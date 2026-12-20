import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../sw.js',import.meta.url),'utf8');
function worker(cache,fetcher){
  const handlers={};
  vm.runInNewContext(source,{URL,Request,Response,caches:{open:async()=>cache},fetch:fetcher,self:{location:{href:'https://example.test/mon-portefeuille/sw.js'},addEventListener:(name,fn)=>handlers[name]=fn}});
  return url=>{let response;handlers.fetch({request:new Request(url),respondWith:value=>response=value});return response};
}
test('cache SEC plein : une réponse réseau valide reste utilisable',async()=>{
  const handle=worker({match:async()=>undefined,put:async()=>{throw new DOMException('Full','QuotaExceededError')}},async()=>Response.json({version:2,companies:[]}));
  const response=await handle('https://example.test/mon-portefeuille/data/sec/index.json');
  assert.equal(response.status,200);assert.equal((await response.json()).version,2);
});
test('worker : aucune interception des URL privées et des ressources hors périmètre',()=>{
  const handle=worker({},()=>{throw Error('unexpected')});
  for(const url of ['https://api.twelvedata.com/price?apikey=TEST_PLACEHOLDER','https://example.test/mon-portefeuille/data/sec/index.json?token=TEST_PLACEHOLDER','https://example.test/other/portfolio.js'])assert.equal(handle(url),undefined);
});

test('V7 · accès hors ligne par fragment, sans ignorer les paramètres privés',async()=>{
  const base='https://example.test/mon-portefeuille/';
  const handle=worker({match:async url=>url===base?new Response('shell'):null},()=>{throw Error('offline')});
  assert.equal(await (await handle(base+'#portefeuille')).text(),'shell');
  assert.equal(handle(base+'?aléa=1#portefeuille'),undefined);
});
