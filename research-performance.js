/* Observations kept on the device. Never reconstruct a missing selection price retrospectively. */
(function(root){
  'use strict';
  const node=typeof module==='object'&&module.exports;
  const M=node?require('./core.js'):root.MP,V=node?require('./valuation.js'):root.MPV,D=node?require('./discovery.js'):root.MPDiscovery;
  const horizons=[7,30,90,365],empty=()=>({version:1,items:[]});
  const validPoint=p=>M.finite(p?.price)&&p.price>0&&M.finite(p.at)&&p.at>0&&p.currency==='USD';
  function validate(doc){
    if(doc?.version!==1||!Array.isArray(doc.items)||new Set(doc.items.map(x=>x.day)).size!==doc.items.length||
      !doc.items.every(x=>M.validDate(x.day)&&D.symbol(x.symbol)&&Number.isSafeInteger(x.cik)&&validPoint(x.start)&&
        x.observations&&typeof x.observations==='object'&&Object.entries(x.observations).every(([h,p])=>
        horizons.includes(+h)&&validPoint(p)&&M.dayDistance(D.date(p.at),x.day)===+h&&p.at>x.start.at)))
      throw Error('Relevés locaux illisibles. Les originaux sont conservés.');
    return doc;
  }
  const key=(entry,pick)=>entry.symbol===pick.symbol&&entry.cik===pick.cik;
  function observe(doc,index,quote,identity,now=Date.now()){
    validate(doc);
    if(!identity||quote?.symbol!==identity.symbol||!V.quoteUsable(quote,'USD',now)||quote.at>now||identity.splitAfterPeriod||identity.shareBasisRisk)return doc;
    const day=D.date(now),point={price:quote.price,at:quote.at,currency:'USD'};
    const pick=index.latest.selection;
    let changed=false;
    const items=doc.items.map(item=>{
      if(!key(item,identity)||item.start.at>=quote.at)return item;
      const horizon=M.dayDistance(D.date(quote.at),item.day);
      if(!horizons.includes(horizon)||item.observations[horizon]||identity.splitDetected)return item;
      changed=true;
      return {...item,observations:{...item.observations,[horizon]:point}};
    });
    if(pick&&key(identity,pick)&&index.latest.day===day&&!items.some(x=>x.day===day)&&Date.parse(index.latest.createdAt)<=now&&
       quote.at<=Date.parse(index.latest.createdAt)){
      items.push({day,symbol:identity.symbol,cik:identity.cik,start:point,observations:{}});changed=true;
    }
    return changed?validate({version:1,items}):doc;
  }
  function statistics(doc,index,horizon,now=Date.now()){
    const picks=index.days.filter(e=>e.selection),mature=picks.filter(e=>M.dayDistance(D.date(now),e.day)>=horizon);
    const results=[];
    for(const entry of mature){
      const asset=doc.items.find(r=>r.day===entry.day&&key(r,entry.selection)),end=asset?.observations[horizon];
      if(end&&end.at<=now)results.push({day:entry.day,symbol:asset.symbol,category:entry.selection.category,change:end.price/asset.start.price-1});
    }
    results.sort((a,b)=>a.change-b.change);
    const n=results.length,avg=rows=>rows.length?rows.reduce((sum,r)=>sum+r.change,0)/rows.length:null;
    return {results,total:picks.length,mature:mature.length,available:n,positive:n?results.filter(r=>r.change>0).length/n:null,
      average:avg(results),median:n?(results[Math.floor((n-1)/2)].change+results[Math.floor(n/2)].change)/2:null,
      worst:results[0]||null,best:results.at(-1)||null,byCategory:Object.fromEntries(Object.keys(D.weights).map(k=>[k,avg(results.filter(r=>r.category===k))]))};
  }
  const api={horizons,empty,validate,observe,statistics};
  if(node)module.exports=api;else root.MPResearchPerformance=api;
})(globalThis);
