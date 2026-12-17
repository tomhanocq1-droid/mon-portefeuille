/* Private decision records. All dates in storage are epoch milliseconds or fiscal ISO dates. */
(function(root) {
  'use strict';
  const C=typeof module==='object'?require('./core.js'):root.MP;
  const V=typeof module==='object'?require('./valuation.js'):root.MPV;
  const S=typeof module==='object'?require('./strategies.js'):root.MPStrategies;
  const DAY=86400000;
  const metrics={
    revenueGrowth:['Croissance du chiffre d’affaires','CAGR 5 ans','%',0],
    fcfGrowth:['Croissance du FCF','CAGR 5 ans','%',1],
    roceAverage:['ROCE moyen','Moyenne 5 exercices','%',2],
    leverage:['Dette nette / FCF','Dernier exercice','×',3],
    sharesChange:['Évolution des actions','Variation cumulée 5 ans','%',4],
    marginAverage:['Marge de FCF moyenne','Moyenne 5 exercices','%',5],
    operatingMargin:['Marge opérationnelle','Dernier exercice','%','operatingMargin'],
    fcfMargin:['Marge de FCF','Dernier exercice','%','margin'],
    roce:['ROCE','Dernier exercice','%','roce'],
    dilution:['Dilution annuelle','Deux exercices consécutifs','%'],
    fallingFCF:['Baisses consécutives du FCF','Trois derniers exercices','ex.']
  };
  const ops={gt:'>',gte:'≥',lt:'<',lte:'≤',eq:'=',between:'entre'};
  const statuses={analysis:'En analyse',watch:'À surveiller',held:'Détenue',closed:'Clôturée',archived:'Archivée'};
  const notes={summary:'Pourquoi cette entreprise m’intéresse',business:'Modèle économique',advantage:'Avantages concurrentiels',growth:'Perspectives de croissance',risks:'Principaux risques',invalidation:'Ce qui pourrait remettre en question ma conviction'};
  const scenarioLabels={pessimistic:'Pessimiste',central:'Central',optimistic:'Optimiste'};
  const fields=Object.keys(notes), scenarioNames=Object.keys(scenarioLabels);
  const finite=C.finite, plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
  const optionalNumber=x=>x===null||finite(x), iso=x=>typeof x==='string'&&C.validDate(x);
  const date=x=>Number.isSafeInteger(x)&&x>0, str=(s,max=8000)=>typeof s==='string'&&s.length<=max;
  const id=x=>typeof x==='string'&&/^[\w.-]{1,100}$/.test(x)&&!['constructor','prototype','__proto__'].includes(x);
  const currency=x=>typeof x==='string'&&/^[A-Z]{3}$/.test(x);
  const unique=(list,key)=>new Set(list.map(key)).size===list.length;
  const own=(object,key)=>Object.hasOwn(object,key);
  const newId=()=>crypto.randomUUID();
  const stamp=at=>({id:newId(),createdAt:at,updatedAt:at});
  const validStamp=v=>plain(v)&&id(v.id)&&date(v.createdAt)&&date(v.updatedAt)&&v.updatedAt>=v.createdAt;
  const empty=()=>({schemaVersion:1,theses:[],drafts:[],references:[]});
  function instrument(row) {
    if (!row || !/^[A-Z0-9][A-Z0-9.-]{0,29}$/.test(row.symbol) || (row.exchange && !['Nasdaq','NASDAQ','XNAS'].includes(row.exchange))) throw Error('Titre Nasdaq non identifiable.');
    const cik=Number(row.cik);
    return {symbol:row.symbol,name:String(row.name||row.symbol).slice(0,250),mic:'XNAS',cik:Number.isSafeInteger(cik)&&cik>0?cik:null};
  }
  const securityKey=i=>[i.mic,i.symbol,i.cik??'inconnu'].join(':');
  function sameSecurity(a,b) { return !!a && !!b && securityKey(a)===securityKey(b); }
  const validSecurity=i=>plain(i)&&i.mic==='XNAS'&&typeof i.symbol==='string'&&/^[A-Z0-9][A-Z0-9.-]{0,29}$/.test(i.symbol)&&str(i.name,250)&&(i.cik===null||Number.isSafeInteger(i.cik)&&i.cik>0);
  const valueOrNull=v=>finite(v)?v:null;
  function consecutive(newer,older) {
    if (!iso(newer?.end)||!iso(older?.end)||!iso(newer?.start)) return false;
    const gap=(Date.parse(newer.start)-Date.parse(older.end))/DAY;
    const span=(Date.parse(newer.end)-Date.parse(older.end))/DAY;
    return gap>=1 && gap<=8 && span>=345 && span<=385;
  }
  function financialSnapshot(security,row,detail,at=Date.now()) {
    const observed=Date.parse(row?.updatedAt||row?.attemptedAt);
    const matches=row&&sameSecurity(security,instrument(row))&&security.cik!==null&&!(observed>at+300000);
    const period=matches&&iso(row.periodEnd)?row.periodEnd:null;
    const facts=matches&&detail&&detail.symbol===security.symbol&&Number(detail.cik)===security.cik&&detail.periodEnd===period&&detail.currency===row.currency&&(!row.updatedAt||row.updatedAt===detail.updatedAt)?detail:null;
    const [a,b,c]=facts?.annual||[];
    const annual=a?.end===period?a:null;
    const values=Object.fromEntries(Object.entries(metrics).map(([k,def])=>[k,valueOrNull(typeof def[3]==='number'&&matches?row.values?.[def[3]]:annual?.[def[3]])]));
    if (annual && consecutive(annual,b)) {
      if (facts.shareBasisRisk===false && facts.splitDetected===false && !facts.splitAfterPeriod && b.shares>0 && annual.shares>0) values.dilution=valueOrNull(annual.shares/b.shares-1);
      if (consecutive(b,c) && [annual.fcf,b.fcf,c.fcf].every(finite)) values.fallingFCF=annual.fcf<b.fcf?(b.fcf<c.fcf?2:1):0;
    }
    const updated=matches?observed:NaN;
    return {...stamp(at),security:structuredClone(security),source:'SEC EDGAR',hasDetail:!!annual,periodEnd:period,currency:matches&&currency(row.currency)?row.currency:null,
      sourceAt:Number.isFinite(updated)&&updated<=at+300000?updated:null,methodVersion:matches&&Number.isInteger(row.version)?row.version:null,values};
  }
  const stale=(s,now)=>s?.periodEnd && now-Date.parse(s.periodEnd)>550*DAY;
  function compare(value,rule) {
    switch(rule.op) {
      case 'gt':return value>rule.threshold;case 'gte':return value>=rule.threshold;
      case 'lt':return value<rule.threshold;case 'lte':return value<=rule.threshold;
      case 'eq':return Math.abs(value-rule.threshold)<=Number.EPSILON*4*Math.max(1,Math.abs(value),Math.abs(rule.threshold));
      case 'between':return value>=rule.threshold && value<=rule.upper;
      default:return false;
    }
  }
  function evaluate(rule,snapshot,now=Date.now()) {
    if (rule.kind==='manual') return {state:'manual',value:null};
    const value=valueOrNull(snapshot?.values?.[rule.metric]);
    if (!iso(snapshot?.periodEnd)||Date.parse(snapshot.periodEnd)>now) return {state:'missing',value:null};
    if (stale(snapshot,now)) return {state:'stale',value};
    if (value===null) return {state:'missing',value};
    return {state:compare(value,rule)?'met':'unmet',value};
  }
  function tally(rules,snapshot,now) {
    const all=rules.filter(r=>r.role==='assumption').map(r=>evaluate(r,snapshot,now).state);
    const met=all.filter(s=>s==='met').length, evaluated=met+all.filter(s=>s==='unmet').length;
    return {met,evaluated,unknown:all.length-evaluated};
  }
  function comparableGrowth(a,financial,at=Date.now()) {
    if (a?.method!=='fcfe-proxy'||a.fcfBasis!=='corporels'||a.sourcePeriod!==financial?.periodEnd||a.currency!==financial?.currency) return null;
    const checked=evaluate({kind:'financial',metric:'fcfGrowth',op:'gt',threshold:0},financial,at);
    return ['met','unmet'].includes(checked.state)?checked.value:null;
  }
  function strategy(threshold=.2,at=Date.now()) {
    return {id:'quality-growth',version:1,versionId:'quality-growth-v1-'+String(threshold),createdAt:at,updatedAt:at,name:'Quality Growth',safety:threshold,
      criteria:C.rules.map(([name,threshold,op])=>({name,threshold,op})).concat({name:'Marge de sécurité personnelle confirmée',op:'gte',threshold})};
  }
  function valuationSnapshot(security,scenarios,scenario,ref,threshold,financial,at=Date.now(),market=null) {
    const inputs=structuredClone(scenarios), a=inputs[scenario], forward=V.dcf(a);
    const quote=ref && finite(ref.price)&&ref.price>0 && currency(ref.currency) && date(ref.at) ? {price:ref.price,currency:ref.currency,at:ref.at,source:ref.source} : null;
    const inverse=V.reverseDCF(a,quote);
    return {...stamp(at),security:structuredClone(security),scenarios:inputs,scenario,reference:quote,
      marketQuote:market?.symbol===security.symbol && finite(market.price)&&market.price>0&&currency(market.currency)&&date(market.at)&&market.at<=at+300000?{price:market.price,currency:market.currency,at:market.at,source:'Twelve Data'}:null,
      intrinsic:valueOrNull(forward.perShare),threshold,reverseGrowth:inverse.growth,reverseReason:inverse.reason,
      historicalGrowth:comparableGrowth(a,financial,at),requiredReturn:valueOrNull(a.discount)};
  }
  function validScenario(a) {
    return plain(a)&&['fcff','fcfe','fcfe-proxy'].includes(a.method)&&currency(a.currency)&&
      ['fcf','growth','discount','terminal','netDebt','shares','years'].every(k=>optionalNumber(a[k]))&&typeof a.confirmed==='boolean'&&optionalNumber(a.reviewedAt);
  }
  const validFinancial=f=>validStamp(f)&&validSecurity(f.security)&&typeof f.hasDetail==='boolean'&&f.source==='SEC EDGAR'&&(f.periodEnd===null||iso(f.periodEnd))&&
    (f.sourceAt===null||date(f.sourceAt))&&(f.currency===null||currency(f.currency))&&(f.methodVersion===null||Number.isInteger(f.methodVersion))&&plain(f.values)&&Object.keys(metrics).every(k=>optionalNumber(f.values[k]));
  const validValuation=v=>v===null||validStamp(v)&&validSecurity(v.security)&&scenarioNames.includes(v.scenario)&&plain(v.scenarios)&&scenarioNames.every(k=>validScenario(v.scenarios[k]))&&
    (v.reference===null||plain(v.reference)&&currency(v.reference.currency)&&finite(v.reference.price)&&v.reference.price>0&&date(v.reference.at)&&['Twelve Data','Saisie personnelle'].includes(v.reference.source))&&
    (v.marketQuote===null||plain(v.marketQuote)&&v.marketQuote.source==='Twelve Data'&&currency(v.marketQuote.currency)&&finite(v.marketQuote.price)&&v.marketQuote.price>0&&date(v.marketQuote.at))&&
    ['intrinsic','threshold','reverseGrowth','historicalGrowth','requiredReturn'].every(k=>optionalNumber(v[k]))&&str(v.reverseReason);
  function validRule(r,draft=false) {
    return validStamp(r)&&['assumption','trigger'].includes(r.role)&&['normal','high'].includes(r.importance)&&str(r.note,1500)&&
      (r.baseline===null||plain(r.baseline)&&optionalNumber(r.baseline.value)&&(r.baseline.periodEnd===null||iso(r.baseline.periodEnd))&&date(r.baseline.at))&&
      (r.kind==='manual'?(draft||r.note.trim().length>0):r.kind==='financial'&&own(metrics,r.metric)&&own(ops,r.op)&&
       (draft?optionalNumber(r.threshold):finite(r.threshold))&&optionalNumber(r.upper)&&(draft||r.op!=='between'||finite(r.upper)&&r.upper>=r.threshold));
  }
  function validContent(v,draft=false) {
    return plain(v)&&fields.every(k=>str(v[k]))&&str(v.horizon,200)&&own(statuses,v.status)&&
      (v.confidence===null||Number.isInteger(v.confidence)&&v.confidence>=1&&v.confidence<=5)&&
      (v.strategy===null||S.validSnapshot(v.strategy)||v.strategy?.id==='quality-growth'&&v.strategy.version===1&&v.strategy.versionId==='quality-growth-v1-'+String(v.strategy.safety)&&date(v.strategy.createdAt)&&v.strategy.updatedAt===v.strategy.createdAt&&finite(v.strategy.safety)&&v.strategy.safety>=0&&v.strategy.safety<1&&JSON.stringify(v.strategy.criteria)===JSON.stringify(strategy(v.strategy.safety).criteria))&&
      (v.target===null||finite(v.target)&&v.target>0)&&(v.safety===null||finite(v.safety)&&v.safety>=0&&v.safety<1)&&currency(v.currency)&&
      Array.isArray(v.rules)&&v.rules.length<=80&&unique(v.rules,r=>r?.id)&&v.rules.every(r=>validRule(r,draft));
  }
  const validVersion=(v,sec)=>validStamp(v)&&validContent(v.content)&&validFinancial(v.financial)&&sameSecurity(sec,v.financial.security)&&validValuation(v.valuation)&&(!v.valuation||sameSecurity(sec,v.valuation.security));
  // A restored device can have an earlier clock. Preserve actual timestamps and use
  // the predecessor to verify append order. Legacy snapshots only have timestamps.
  function follows(version,previous) {
    if (own(version,'previousVersionId')) return version.previousVersionId===(previous?.id??null);
    return !previous||(!own(previous,'previousVersionId')&&version.createdAt>=previous.createdAt);
  }
  function validate(doc) {
    if (!plain(doc)||doc.schemaVersion!==1||!Array.isArray(doc.theses)||!Array.isArray(doc.drafts)||
      !unique(doc.theses,t=>t?.id)||!unique(doc.theses,t=>t?.security&&securityKey(t.security))||!unique(doc.drafts,d=>d?.id)) throw Error('Format de sauvegarde des convictions inconnu.');
    if (!Array.isArray(doc.references)||!unique(doc.references,r=>r?.security&&securityKey(r.security))||
      !doc.references.every(r=>validStamp(r)&&validSecurity(r.security)&&str(r.raw,60)&&currency(r.currency))) throw Error('Cours de référence personnel invalide.');
    for (const t of doc.theses) {
      if (!validStamp(t)||!validSecurity(t.security)||!Array.isArray(t.versions)||!t.versions.length||!unique(t.versions,v=>v?.id)||
        !t.versions.every((v,i)=>validVersion(v,t.security)&&follows(v,t.versions[i-1]))||
        !validFinancial(t.latest)||!sameSecurity(t.security,t.latest.security)) throw Error('Thèse ou historique invalide. Les données locales sont protégées.');
    }
    for (const d of doc.drafts) if (!validStamp(d)||!validSecurity(d.security)||!(d.baseVersion===null||id(d.baseVersion))||
      !validContent(d.content,true)||!validValuation(d.valuation)||d.valuation&&!sameSecurity(d.valuation.security,d.security)) throw Error('Brouillon de conviction invalide.');
    return doc;
  }
  function blank(currencyCode='USD',threshold=.2,at=Date.now()) {
    return {...Object.fromEntries(fields.map(k=>[k,''])),status:'analysis',confidence:null,horizon:'',strategy:strategy(threshold,at),target:null,safety:threshold,currency:currencyCode,rules:[]};
  }
  function makeRule(at,role='assumption') {
    return {...stamp(at),kind:'financial',role,metric:'revenueGrowth',op:'gt',threshold:null,upper:null,importance:'normal',note:'',baseline:null};
  }
  function newDraft(sec,thesis,valuation,threshold,at=Date.now()) {
    const version=thesis?.versions.at(-1);
    return {...stamp(at),security:structuredClone(sec),baseVersion:version?.id||null,content:version?structuredClone(version.content):blank(valuation?.scenarios.central.currency||'USD',threshold,at),
      valuation:structuredClone(version?version.valuation:valuation||null)};
  }
  function saveVersion(doc,draft,financial,at=Date.now()) {
    if (!validContent(draft.content)) throw Error('Vérifie les seuils, les intervalles et le texte des hypothèses manuelles.');
    if (!sameSecurity(draft.security,financial.security)) throw Error('Ces comptes correspondent à un autre titre.');
    const previous=doc.theses.find(t=>sameSecurity(t.security,draft.security)), last=previous?.versions.at(-1);
    if ((last?.id||null)!==draft.baseVersion) throw Error('Une autre révision a été enregistrée. Ton brouillon est conservé.');
    const content=structuredClone(draft.content);
    for(const rule of content.rules) {
      const old=last?.content.rules.find(r=>r.id===rule.id&&r.metric===rule.metric&&r.kind===rule.kind);
      rule.baseline=old?.baseline||{value:rule.kind==='financial'?valueOrNull(financial.values[rule.metric]):null,periodEnd:financial.periodEnd,at};
    }
    const version={...stamp(at),previousVersionId:last?.id??null,content,financial:structuredClone(financial),valuation:structuredClone(draft.valuation)};
    const thesis={...(previous||stamp(at)),updatedAt:Math.max(at,previous?.updatedAt??0),security:structuredClone(draft.security),versions:[...(previous?.versions||[]),version],latest:structuredClone(financial)};
    const next={...doc,theses:[...doc.theses.filter(t=>t.id!==thesis.id),thesis],drafts:doc.drafts.filter(d=>d.id!==draft.id)};
    return validate(next);
  }
  function updateLatest(doc,financial) {
    const t=doc.theses.find(t=>sameSecurity(t.security,financial.security));
    if (!t) return doc;
    if (!financial.periodEnd) {
      // Only a newer, explicitly dated source can supersede an observation with unavailable data.
      if (!financial.sourceAt || financial.sourceAt<=(t.latest.sourceAt||0)) return doc;
      return {...doc,theses:doc.theses.map(x=>x.id===t.id?{...x,latest:financial}:x)};
    }
    if (t.latest.periodEnd>financial.periodEnd ||
        t.latest.periodEnd===financial.periodEnd && financial.sourceAt && t.latest.sourceAt>financial.sourceAt) return doc;
    const prev=t.latest;
    if (prev.periodEnd===financial.periodEnd && prev.sourceAt===financial.sourceAt && prev.methodVersion===financial.methodVersion && prev.currency===financial.currency && prev.hasDetail && !financial.hasDetail) {
      const values={...financial.values};
      for (const [k,def] of Object.entries(metrics)) if (typeof def[3]!=='number') values[k]=prev.values[k];
      financial={...financial,hasDetail:true,values};
    }
    if (prev.periodEnd===financial.periodEnd && prev.sourceAt===financial.sourceAt && prev.methodVersion===financial.methodVersion && prev.currency===financial.currency && JSON.stringify(prev.values)===JSON.stringify(financial.values)) return doc;
    return {...doc,theses:doc.theses.map(x=>x.id===t.id?{...x,latest:financial}:x)};
  }
  const api={metrics,ops,statuses,notes,fields,scenarioNames,scenarioLabels,empty,stamp,newId,instrument,sameSecurity,securityKey,financialSnapshot,valuationSnapshot,validScenario,compare,evaluate,tally,comparableGrowth,strategy,blank,makeRule,newDraft,validate,saveVersion,updateLatest};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.MPConvictions=api;
})(globalThis);
