/* Shared reproducible calculations. No DOM, storage, requests or private state. */
(function(root){
  'use strict';
  const node=typeof module==='object'&&module.exports;
  const M=node?require('./core.js'):root.MP,V=node?require('./valuation.js'):root.MPV;
  const {finite,validDate}=M,DAY=86400000,method='recherche-1.0',threshold=65;
  const paris=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'});
  const date=now=>paris.format(new Date(now));
  const symbol=s=>typeof s==='string'&&/^[A-Z0-9][A-Z0-9.-]{0,29}$/.test(s);
  const known=x=>x===true||x===false;
  const compare=(x,test)=>finite(x)?test(x):null;
  const delta=(a,b)=>finite(a)&&finite(b)?a-b:null;
  const variation=(a,b)=>finite(a)&&finite(b)&&b>0?a/b-1:null;
  const weights={
    Quality:    [32,14,12,12,16,14],
    Value:      [17, 8,35,10,18,12],
    Growth:     [18,31,12,17,10,12],
    Turnaround: [10,10,10,39,19,12]
  };
  const labels=['Qualité','Croissance','Valorisation','Dynamique','Maîtrise des risques','Fiabilité'];
  const names=[...M.rules.map(x=>x[0]),'Marge de sécurité confirmée'];
  function scenarios(detail,at){
    return Object.entries(V.defaults(detail,at)).map(([id,a])=>{
      const result=V.dcf(a);
      return {id,growth:a.growth,discount:a.discount,years:a.years,terminal:a.terminal,fcf:a.fcf,shares:a.shares,basis:a.fcfBasis,
        perShare:result.valid&&result.perShare>0?result.perShare:null};
    });
  }
  function coherence(row,d,at){
    if(!row||!symbol(row.symbol)||!Number.isSafeInteger(row.cik)||row.cik<=0||row.exchange!=='Nasdaq'||row.status!=='ready'||
      row.version!==3||!validDate(row.periodEnd)||row.currency!=='USD'||row.source!=='SEC EDGAR')return 'périmètre';
    const age=at-Date.parse(row.periodEnd),checked=at-Date.parse(row.updatedAt);
    if(!(age>=0&&age<=550*DAY&&checked>=0&&checked<=35*DAY))return 'ancienneté';
    if(!d||!['symbol','periodEnd','updatedAt','cik','version','currency','source'].every(k=>row[k]===d[k])||
       !Array.isArray(d.annual)||d.annual.length>10||d.annual[0]?.end!==row.periodEnd||
       !Array.isArray(row.values)||row.values.length!==6||!row.values.every(x=>x===null||finite(x))||
       JSON.stringify(row.values)!==JSON.stringify(d.values))return 'incohérence';
    const cutoff=new Date(at).toISOString().slice(0,10);
    for(const entry of d.annual.slice(0,6)){
      if(entry===null)continue;
      if(!validDate(entry.end)||entry.end>row.periodEnd||!validDate(entry.start)||entry.start>=entry.end||
        Object.values(entry.inputs||{}).some(v=>v?.filed&&(!validDate(v.filed)||v.filed>cutoff)))return 'chronologie';
    }
    return '';
  }
  const adjacent=(a,b)=>a&&b&&M.dayDistance(a.start,b.end)>=1&&M.dayDistance(a.start,b.end)<=8&&
    M.dayDistance(a.end,b.end)>=345&&M.dayDistance(a.end,b.end)<=385;
  const change=(a,b,k)=>adjacent(a,b)?delta(a[k],b[k]):null;
  function rank(row,detail,at,market=null){
    const checks=M.checks(row);
    const [a,b,c]=detail.annual;
    const series=!!(adjacent(a,b)&&adjacent(b,c));
    const increasing=k=>series&&[a,b,c].every(x=>finite(x[k]))?a[k]>b[k]&&b[k]>c[k]:null;
    const positive=k=>series&&[a,b,c].every(x=>finite(x[k]))?[a,b,c].every(x=>x[k]>0):null;
    const gain=k=>compare(change(a,b,k),v=>v>0);
    const debtImproving=compare(change(a,b,'netDebt'),v=>v<0);
    const complete=checks.filter(known).length;
    const shares=detail.shareBasisRisk===false&&detail.splitAfterPeriod===false&&finite(a.outstanding)&&a.outstanding>0;
    const months=at-Date.parse(a.end);
    const validQuote=shares&&market?.quote?.symbol===row.symbol&&V.quoteUsable(market.quote,'USD',at);
    const q=validQuote?market.quote:null;
    const v=V.assessment(checks,market?.central,q,market?.threshold??.2,at),m=V.metrics(detail,q,[],at);
    const valueChecks=[v.valuation,compare(m.pe,x=>x>0&&x<15),compare(m.fcfYield,x=>x>.05)];
    const components=[
      [checks[2],checks[5],positive('fcf'),positive('netIncome')],
      [checks[0],checks[1],gain('revenue'),gain('netIncome')],
      valueChecks,
      [increasing('operatingMargin'),increasing('fcf'),gain('netIncome'),gain('margin')],
      [checks[3],checks[4],compare(a.operatingMargin,x=>x>0),debtImproving],
      [complete===6,complete>=5,months<=400*DAY,shares,series]
    ];
    const gates={
      Quality:checks[2]&&checks[5]&&checks[3]&&positive('fcf')&&positive('netIncome'),
      Value:valueChecks.every(Boolean)&&checks[3]&&a.netIncome>0&&a.operatingMargin>0,
      Growth:checks[0]&&checks[1]&&gain('revenue')&&gain('netIncome')&&a.operatingMargin>0&&
        (checks[3]===true||checks[3]===null&&checks[2]===true&&checks[5]===true),
      Turnaround:increasing('operatingMargin')&&increasing('fcf')&&gain('netIncome')&&a.ebit>0&&debtImproving
    };
    const factors=components.map(arr=>({pass:arr.filter(x=>x===true).length,known:arr.filter(known).length,total:arr.length}));
    const eligible=series&&complete>=4&&shares&&a.fcf>0&&a.revenue>0&&months<=460*DAY&&a.ebit>0;
    const families=Object.keys(weights).filter(k=>eligible&&gates[k]).map(category=>{
      const breakdown=weights[category].map((w,i)=>w*factors[i].pass/factors[i].total);
      const score=Math.round(breakdown.reduce((sum,n)=>sum+n,0)*10)/10;
      return {category,score,breakdown:breakdown.map(n=>Math.round(n*100)/100)};
    }).sort((a,b)=>b.score-a.score);
    return {checks:[...checks,v.valuation],factors,families,complete,eligible,choice:families[0]||null};
  }
  function choose(candidates,history,day){
    const seen=new Set(history.filter(e=>e.selection&&M.dayDistance(day,e.day)<30).map(e=>e.selection.cik));
    return candidates.filter(c=>c.rank.choice?.score>=threshold&&!seen.has(c.row.cik))
      .sort((a,b)=>b.rank.choice.score-a.rank.choice.score||b.rank.complete-a.rank.complete||
      b.row.periodEnd.localeCompare(a.row.periodEnd)||a.row.symbol.localeCompare(b.row.symbol))[0]||null;
  }
  function validChecks(values){
    return Array.isArray(values)&&values.length===7&&values.every(v=>known(v)||v===null);
  }
  function validChanges(u){
    const a=u?.before,b=u?.after;
    if(!symbol(a?.symbol)||a.symbol!==b?.symbol||!Number.isSafeInteger(a.cik)||a.cik!==b.cik||
       !validDate(a.periodEnd)||!validDate(b.periodEnd)||!Array.isArray(u.events))return false;
    return u.events.every(e=>typeof e?.note==='string'&&typeof e.title==='string'&&e.symbol===a.symbol&&
      (e.type!=='quarter'||validDate(b.quarter?.current?.end)&&validDate(b.quarter?.filed)));
  }
  function validReport(r){
    const pick=r?.selection,n=r?.counts;
    return r?.schema===1&&validDate(r.day)&&typeof r.method==='string'&&finite(Date.parse(r.createdAt))&&date(r.createdAt)===r.day&&
      n&&['total','examined','screened','qualified'].every(k=>Number.isSafeInteger(n[k])&&n[k]>=0)&&
      n.total>=n.examined&&n.examined>=n.screened&&n.screened>=n.qualified&&
      Array.isArray(r.updates)&&r.updates.every(validChanges)&&
      (pick===null||symbol(pick?.symbol)&&Number.isSafeInteger(pick.cik)&&pick.cik>0&&
        typeof pick.name==='string'&&Object.hasOwn(weights,pick.category)&&finite(pick.score)&&pick.score>=0&&pick.score<=100&&
        validDate(pick.periodEnd)&&pick.periodEnd<=r.day&&validChecks(pick.checks)&&pick.method===r.method&&
        pick.currency==='USD'&&finite(Date.parse(pick.collectedAt))&&Date.parse(pick.collectedAt)<=Date.parse(r.createdAt)&&
        ['numbers','strengths','risks','review','factors','breakdown','scenarios','annual','sources','weights'].every(k=>Array.isArray(pick[k]))&&
        pick.annual.length===3&&pick.annual.every(a=>validDate(a?.end))&&pick.annual[0]?.end===pick.periodEnd&&
        pick.factors.length===6&&pick.factors.every(f=>Number.isInteger(f?.known)&&Number.isInteger(f.total)&&f.known>=0&&f.known<=f.total)&&
        pick.breakdown.length===6&&pick.breakdown.every(finite)&&pick.weights.length===6&&pick.weights.every(n=>finite(n)&&n>0)&&
        pick.scenarios.length===3&&pick.scenarios.every((s,i)=>['pessimistic','central','optimistic'][i]===s?.id&&(s.perShare===null||finite(s.perShare)))&&
        pick.sources.every(s=>s&&validDate(s.filed)&&typeof s.accession==='string')&&
        pick.numbers.length===6&&pick.numbers.every(n=>finite(n)||n===null));
  }
  function validIndex(x){
    return x?.schema===1&&validReport(x.latest)&&Array.isArray(x.days)&&x.days.at(-1)?.day===x.latest.day&&
      x.days.at(-1).method===x.latest.method&&x.days.at(-1).selection?.symbol===x.latest.selection?.symbol&&
      x.days.at(-1).selection?.cik===x.latest.selection?.cik&&x.days.at(-1)?.selection?.score===x.latest.selection?.score&&
      x.days.every((e,i)=>validDate(e?.day)&&typeof e.method==='string'&&(!i||x.days[i-1].day<e.day)&&(e.selection===null||
        symbol(e.selection?.symbol)&&Number.isSafeInteger(e.selection.cik)&&typeof e.selection.name==='string'&&finite(e.selection.score)))&&
      Array.isArray(x.watch)&&x.watch.every(v=>symbol(v?.symbol)&&Number.isSafeInteger(v.cik)&&validDate(v.first)&&validDate(v.periodEnd)&&typeof v.name==='string'&&validChecks(v.checks))&&
      Array.isArray(x.events)&&x.events.every(e=>symbol(e?.symbol)&&validDate(e.day)&&typeof e.title==='string'&&typeof e.note==='string');
  }
  const api={date,method,threshold,weights,labels,names,coherence,rank,choose,scenarios,variation,delta,adjacent,validReport,validIndex,symbol};
  if(node)module.exports=api;else root.MPDiscovery=api;
})(globalThis);
