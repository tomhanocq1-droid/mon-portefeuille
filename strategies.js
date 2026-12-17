/* Versioned local rules. No network, storage or UI dependencies. */
(function(root){
  'use strict';
  const node=typeof module==='object'&&module.exports;
  const M=node?require('./core.js'):root.MP,V=node?require('./valuation.js'):root.MPV;
  const annual='Dernier exercice',market='Cours et dernier exercice',five='Moyenne sur 5 ans',cagr='Croissance annualisée sur 5 ans';
  const metrics={
    revenueGrowth:['Chiffre d’affaires',cagr,'%',0],fcfGrowth:['FCF',cagr,'%',1],
    roceAverage:['ROCE',five,'%',2],leverage:['Dette nette / FCF',annual,'×',3],
    sharesChange:['Nombre d’actions','Variation cumulée sur 5 ans','%',4],marginAverage:['Marge de FCF',five,'%',5],
    safety:['Marge de sécurité','Cours et DCF central confirmé','%'],pe:['PER',market,'×'],fcfYield:['Rendement du FCF',market,'%'],
    dividendYield:['Rendement du dividende déclaré',market,'%'],payout:['Dividende déclaré / BPA dilué',annual,'%'],
    dividendGrowth:['Dividende déclaré par action',cagr,'%'],coverage:['FCF / dividendes ordinaires versés',annual,'×'],
    operatingMargin:['Marge opérationnelle',annual,'%'],netMargin:['Marge nette',annual,'%'],fcfMargin:['Marge de FCF',annual,'%'],
    roce:['ROCE',annual,'%'],roe:['ROE',annual,'%'],dilution:['Nombre d’actions','Variation sur 1 an','%'],
    revenueChange:['Chiffre d’affaires','Variation sur 1 an','%'],fcfChange:['FCF','Variation sur 1 an','%'],
    dividendChange:['Dividende déclaré par action','Variation sur 1 an','%']
  };
  const ops={gt:'>',gte:'≥',lt:'<',lte:'≤',eq:'=',between:'entre'};
  const finite=M.finite,own=(obj,x)=>typeof x==='string'&&Object.hasOwn(obj,x);
  const object=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
  const validTime=x=>Number.isSafeInteger(x)&&x>0&&x<8640000000000000;
  const rule=(metric,op='gt',threshold=null,required=true,importance='normal',upper=null)=>
    ({metric,period:metrics[metric][1],unit:metrics[metric][2],op,threshold,upper,required,importance});
  const builtin=['quality-growth','value','dividends'];
  function models(threshold=.2){
    const keys=Object.keys(metrics);
    const quality=M.rules.map(([,limit,op],i)=>rule(keys[i],op==='le'?'lte':op,limit));
    return [
      ['quality-growth','Quality Growth',[...quality,rule('safety','gte',threshold)]],
      ['value','Value',[rule('pe','lt',15),rule('fcfYield','gt',.05),rule('safety','gte',threshold),rule('leverage','lt',3),rule('roceAverage','gt',.12)]],
      ['dividends','Dividendes',[rule('dividendYield','gte',.025),rule('payout','lte',.7),rule('dividendGrowth','gt',0),rule('coverage','gte',1.25),rule('leverage','lt',3)]]
    ].map(([id,name,criteria])=>({id,name,version:1,versionId:id+'-1'+(id==='dividends'?'':'-'+threshold),criteria,
      ...(id==='dividends'?{}:{safety:threshold})}));
  }
  const empty=()=>({schemaVersion:1,active:builtin[0],strategies:[]});
  const list=(db,threshold)=>[...models(threshold),...db.strategies.map(g=>g.versions.at(-1))];
  const active=(db,threshold)=>list(db,threshold).find(v=>v.id===db.active);
  function snapshot(v,at=Date.now()){
    return structuredClone(builtin.includes(v.id)?{...v,createdAt:at,updatedAt:at}:v);
  }
  function validRule(r){
    return object(r)&&own(metrics,r.metric)&&r.period===metrics[r.metric][1]&&r.unit===metrics[r.metric][2]&&
      own(ops,r.op)&&finite(r.threshold)&&(r.op==='between'?finite(r.upper)&&r.upper>=r.threshold:r.upper===null)&&
      ['normal','high'].includes(r.importance)&&typeof r.required==='boolean';
  }
  const validId=id=>typeof id==='string'&&/^s-[a-f0-9-]{8,40}$/i.test(id);
  const validName=x=>typeof x==='string'&&x.trim().length>0&&x.length<=60;
  const validRules=a=>Array.isArray(a)&&a.length>0&&a.length<=40&&a.every(validRule);
  function validSnapshot(v){
    if(!object(v)||!validName(v.name)||!validRules(v.criteria))return false;
    if(builtin.includes(v.id)){
      if((v.createdAt!==undefined||v.updatedAt!==undefined)&&(!validTime(v.createdAt)||v.updatedAt!==v.createdAt))return false;
      if(v.id!=='dividends'&&!(finite(v.safety)&&v.safety>=0&&v.safety<1))return false;
      const template=models(v.safety).find(m=>m.id===v.id);
      return v.name===template.name&&v.version===1&&v.versionId===template.versionId&&JSON.stringify(v.criteria)===JSON.stringify(template.criteria);
    }
    return validId(v.id)&&Number.isSafeInteger(v.version)&&v.version>0&&v.versionId===v.id+'-v'+v.version&&
      validTime(v.createdAt)&&validTime(v.updatedAt)&&v.updatedAt>=v.createdAt;
  }
  function validate(db){
    if(!object(db)||db.schemaVersion!==1||!Array.isArray(db.strategies))throw Error('Version de stratégies inconnue.');
    const ids=new Set(builtin);
    for(const g of db.strategies){
      if(!object(g)||!validId(g.id)||ids.has(g.id)||!Array.isArray(g.versions)||!g.versions.length||
        !validTime(g.createdAt)||g.createdAt!==g.versions[0]?.createdAt||g.updatedAt!==g.versions.at(-1)?.updatedAt||
        !g.versions.every((v,i)=>validSnapshot(v)&&v.id===g.id&&v.version===i+1&&v.createdAt===g.versions[0].createdAt&&
          (!i||v.updatedAt>=g.versions[i-1].updatedAt)))throw Error('Historique de stratégie illisible.');
      ids.add(g.id);
    }
    if(!ids.has(db.active))throw Error('Stratégie active introuvable.');
    return db;
  }
  function save(db,draft,at=Date.now(),newId=()=> 's-'+crypto.randomUUID()){
    validate(db);
    if(!validName(draft.name))throw Error('Donne un nom à ta stratégie.');
    if(!validRules(draft.criteria))throw Error('Vérifie les seuils et les bornes de chaque intervalle.');
    const previous=db.strategies.find(g=>g.id===draft.id),last=previous?.versions.at(-1);
    if(draft.id&&(!last||last.versionId!==draft.base))throw Error('Une autre version existe. Rouvre la stratégie avant de la modifier.');
    const name=draft.name.trim(),id=previous?.id||newId();
    if(list(db).some(s=>s.id!==id&&s.name.toLocaleLowerCase('fr')===name.toLocaleLowerCase('fr')))throw Error('Ce nom est déjà utilisé.');
    const version=(last?.version||0)+1;
    const record={id,name,version,versionId:id+'-v'+version,createdAt:last?.createdAt??at,updatedAt:Math.max(at,last?.updatedAt||0),criteria:structuredClone(draft.criteria)};
    const next={id,createdAt:record.createdAt,updatedAt:record.updatedAt,versions:[...(previous?.versions||[]),record]};
    return validate({...db,active:id,strategies:previous?db.strategies.map(g=>g.id===id?next:g):[...db.strategies,next]});
  }
  // Catalogue and cached filings share the same conservative accounting definitions.
  function annualIndicators(rows,flags={}){
    const [a,b]=rows||[];
    if(!a)return {};
    const consecutive=(x,y)=>x&&y&&M.validDate(x.start)&&M.validDate(y.end)&&M.dayDistance(x.start,y.end)>=1&&M.dayDistance(x.start,y.end)<=8;
    const change=k=>consecutive(a,b)&&finite(a[k])&&a[k]>=0&&finite(b[k])&&b[k]>0?a[k]/b[k]-1:null;
    const common=!flags.shareBasisRisk&&!flags.splitAfterPeriod;
    const comparable=common&&flags.splitDetected===false;
    const dps=common&&finite(a.dividendPerShare)&&a.dividendPerShare>=0?a.dividendPerShare:null;
    const growth=comparable&&rows.length>=6&&rows.slice(0,6).every((x,i)=>finite(x?.dividendPerShare)&&x.dividendPerShare>=0&&(!i||consecutive(rows[i-1],x)))&&rows[5].dividendPerShare>0?
      (dps/rows[5].dividendPerShare)**.2-1:null;
    return {roce:a.roce,roe:a.roe,operatingMargin:a.operatingMargin,netMargin:a.netMargin,fcfMargin:a.margin,
      revenueChange:change('revenue'),fcfChange:change('fcf'),dilution:comparable?change('shares'):null,
      dps,payout:V.divide(dps,a.eps),coverage:V.divide(a.fcf,a.commonDividendsPaid),
      dividendGrowth:growth,dividendChange:comparable?change('dividendPerShare'):null};
  }
  function values(row,v,detail,quote,now=Date.now()){
    const out={},age=(now-Date.parse(row?.periodEnd))/86400000;
    const valid=row?.cik&&row.status!=='stale'&&M.validDate(row.periodEnd)&&age>=0&&age<=550&&!(Date.parse(row.updatedAt)>now+300000);
    const match=valid&&detail?.symbol===row.symbol&&Number(detail.cik)===Number(row.cik)&&detail.periodEnd===row.periodEnd&&
      detail.annual?.[0]?.end===row.periodEnd&&detail.currency===row.currency&&(!row.updatedAt||row.updatedAt===detail.updatedAt);
    const current=quote?.symbol===row?.symbol&&V.quoteUsable(quote,row?.currency,now);
    if(valid){
      const ext=match?annualIndicators(detail.annual,detail):row.strategyFacts||{};
      for(const [key,def] of Object.entries(metrics))out[key]=Number.isInteger(def[3])?row.values?.[def[3]]:ext[key];
      const safe=!row.shareBasisRisk&&!row.splitAfterPeriod&&!detail?.shareBasisRisk&&!detail?.splitAfterPeriod;
      if(!safe)for(const k of ['payout','dividendGrowth','dividendChange','dilution'])out[k]=null;
      out.dividendYield=safe&&current?V.divide(ext.dps,quote.price):null;
      out.pe=match&&safe&&current&&v?.metrics?.pe>0?v.metrics.pe:null;
      out.fcfYield=match&&safe&&current?v?.metrics?.fcfYield:null;
    }
    // Only the confirmed, saved central assessment contributes. An indicative value is never substituted.
    out.safety=v?.valuation===true||v?.valuation===false?v.safety:null;
    return out;
  }
  function compare(value,r){
    if(!finite(value))return null;
    const x=r.threshold,eps=1e-12;
    switch(r.op){
      case 'gt':return value>x;
      case 'lt':return value<x;
      case 'gte':return value+eps>=x;
      case 'lte':return value<=x;
      case 'eq':return Math.abs(value-x)<=eps;
      case 'between':return value+eps>=x&&value<=r.upper+eps;
    }
  }
  function evaluate(strategy,inputs){
    let passed=0,failed=0,missing=0,requiredFailed=0,requiredMissing=0,points=0,possible=0,required=0;
    const rows=strategy.criteria.map(r=>{
      const value=finite(inputs[r.metric])?inputs[r.metric]:null,ok=compare(value,r),weight=r.importance==='high'?2:1;
      possible+=weight;
      if(r.required)required++;
      if(ok===true){points+=weight;passed++;}
      else if(ok===false){failed++;if(r.required)requiredFailed++;}
      else {missing++;if(r.required)requiredMissing++;}
      return {rule:r,value,ok};
    });
    const total=rows.length,known=passed+failed;
    return {rows,passed,failed,missing,requiredFailed,requiredMissing,required,known,total,points,possible,
      score:known?points/possible:null,match:required?!requiredFailed&&!requiredMissing:passed===total};
  }
  const api={metrics,ops,rule,models,empty,list,active,snapshot,validSnapshot,validate,save,annualIndicators,values,evaluate,compare,builtin};
  if(node)module.exports=api;else root.MPStrategies=api;
})(globalThis);
