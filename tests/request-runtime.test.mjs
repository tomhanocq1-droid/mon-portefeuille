import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import M from '../market.js';
const source=readFileSync(new URL('../market.js',import.meta.url),'utf8');
const flush=async()=>{for(let i=0;i<30;i++)await Promise.resolve()};
function runtime(locks) {
  let now=Date.parse('2026-12-04T12:00:00Z'), id=0;
  const timers=new Map(), storage=new Map();
  class Clock extends Date {static now(){return now}}
  const context=vm.createContext({Date:Clock,URL,URLSearchParams,AbortController,DOMException,console,
    setTimeout:(fn,delay)=>{timers.set(++id,{fn,at:now+delay});return id},clearTimeout:id=>timers.delete(id),
    localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},
    navigator:{locks},s:{key:'TEST_PLACEHOLDER'},storageLocked:false});
  vm.runInContext(source,context);
  return {api:context.MPMarket,storage,timers,async tick(ms){now+=ms;for(const [id,t] of timers)if(t.at<=now){timers.delete(id);t.fn()}await flush()}};
}
const url='https://api.twelvedata.com/price?symbol=TEST&apikey=TEST_PLACEHOLDER';
test('requête déjà annulée : aucun appel ni crédit consommé',async()=>{
  const r=runtime(), c=new AbortController();c.abort();let calls=0;
  const result=r.api.request(url,async()=>{calls++;return {}},{signal:c.signal}).catch(e=>e);
  await flush();assert.equal(calls,0);assert.equal((await result).name,'AbortError');assert.equal(r.storage.has('mp-td-budget-v4'),false);
});
test('verrou détenu par un autre onglet : attente bornée et erreur lisible',async()=>{
  const r=runtime({request:(_name,options)=>new Promise((resolve,reject)=>options?.signal?.addEventListener('abort',()=>reject(options.signal.reason)))});
  let outcome; r.api.request(url,async()=>({})).then(()=>outcome='unexpected',e=>outcome=e.message);
  await flush();await r.tick(90001);assert.match(outcome||'',/attente|long|réessaie/i);
});
test('quota fournisseur atteint : les requêtes suivantes échouent sans attendre ni appeler',async()=>{
  const r=runtime();let calls=0;
  await r.api.request(url,async()=>{calls++;throw Object.assign(Error('quota'),{quota:true})}).catch(()=>{});
  let failed=false;r.api.request(url,async()=>{calls++}).catch(e=>failed=e.quota===true);
  await flush();assert.equal(failed,true);assert.equal(calls,1);
});
test('annuler une attente de quota libère la file sans consommer un crédit',async()=>{
  const r=runtime(), c=new AbortController();let calls=0, cancelled=false;
  await r.api.request(url,async()=>{calls++});
  r.api.request(url,async()=>{calls++},{signal:c.signal}).catch(()=>cancelled=true);
  await flush();c.abort();await flush();assert.equal(cancelled,true);
  const next=r.api.request(url,async()=>{calls++});await flush();await r.tick(9000);await next;
  assert.equal(calls,2);assert.equal(JSON.parse(r.storage.get('mp-td-budget-v4')).count,2);
});
test('horloge future dans le suivi des quotas : jamais une attente de plusieurs jours',()=>{
  assert.throws(()=>M.budget({last:Date.now()+86400000}),/horloge|date|quota/i);
});
