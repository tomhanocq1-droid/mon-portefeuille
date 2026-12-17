/* Private data only. This module has no network access. The restore journal is removed on commit. */
(function(root) {
  'use strict';
  const C=typeof module==='object'?require('./convictions.js'):root.MPConvictions;
  const KEY='mp-convictions-v6', ANALYSIS='mp-analysis-v4', PORTFOLIO='mp-v1', JOURNAL='mp-restore-v6-pending';
  const R=typeof module==='object'?require('./radar.js'):root.MPRadar;
  const S=typeof module==='object'?require('./strategies.js'):root.MPStrategies;
  const STRATEGIES='mp-strategies-v62';
  const RADAR='mp-radar-v61', originalKeys=[KEY,ANALYSIS,PORTFOLIO];
  const emptyAnalysis=()=>({threshold:.2,companies:{}});
  function analysis(value) {
    if (!value || !Number.isFinite(value.threshold)||value.threshold<0||value.threshold>=1||!value.companies||typeof value.companies!=='object'||Array.isArray(value.companies)) throw Error('Sauvegarde des hypothèses DCF invalide.');
    for(const [symbol,record] of Object.entries(value.companies)) {
      if (!/^[A-Z0-9.-]+$/.test(symbol)||!record?.scenarios||!C.scenarioNames.every(k=>C.validScenario(record.scenarios[k]))) throw Error('Scénario DCF invalide.');
      if (record.drafts!==undefined && (!record.drafts||typeof record.drafts!=='object'||Array.isArray(record.drafts)||!Object.entries(record.drafts).every(([k,s])=>C.scenarioNames.includes(k)&&C.validScenario(s)))) throw Error('Brouillon DCF invalide.');
    }
    return value;
  }
  function repository(storage) {
    const read=()=>{const raw=storage.getItem(KEY);return raw===null?C.empty():C.validate(JSON.parse(raw));};
    const readAnalysis=()=>{const raw=storage.getItem(ANALYSIS);return raw===null?null:analysis(JSON.parse(raw));};
    const readRadar=()=>{const raw=storage.getItem(RADAR);return raw===null?R.empty():R.validate(JSON.parse(raw));};
    const readStrategies=()=>{const raw=storage.getItem(STRATEGIES);return raw===null?S.empty():S.validate(JSON.parse(raw));};
    function mutateStrategies(fn) {
      const current=readStrategies(),next=fn(current);
      if(next!==current)storage.setItem(STRATEGIES,JSON.stringify(S.validate(next)));
      return next;
    }
    function mutateRadar(fn) {
      const current=readRadar(),next=fn(current);
      if(next!==current)storage.setItem(RADAR,JSON.stringify(R.validate(next)));
      return next;
    }
    function recover() {
      const raw=storage.getItem(JOURNAL);
      if (raw===null) return;
      const before=JSON.parse(raw);
      const keys=originalKeys.concat([RADAR,STRATEGIES].filter(k=>before&&Object.hasOwn(before,k)));
      if (!before || !keys.every(key=>Object.hasOwn(before,key)&&(before[key]===null||typeof before[key]==='string'))) throw Error('Sauvegarde de reprise illisible.');
      // Roll back only fixed application keys. The journal survives a second interruption.
      for (const key of keys) if (storage.getItem(key)!==before[key]) storage.removeItem(key);
      for (const key of keys) if (before[key]!==null && storage.getItem(key)!==before[key]) storage.setItem(key,before[key]);
      storage.removeItem(JOURNAL);
    }
    function mutate(fn) {
      const current=read(), next=fn(current);
      if (current!==next) storage.setItem(KEY,JSON.stringify(C.validate(next)));
      return next;
    }
    function extra() { return {format:3,convictions:read(),analysis:readAnalysis(),radar:readRadar(),strategies:readStrategies()}; }
    function validateExtra(x) {
      if (!x || ![1,2,3].includes(x.format) || !Object.hasOwn(x,'analysis')) throw Error('Version de sauvegarde V6 inconnue.');
      C.validate(x.convictions);
      if(x.format>=2)R.validate(x.radar);
      if(x.format>=3)S.validate(x.strategies);
      if(x.analysis!==null) analysis(x.analysis);
      return x;
    }
    function restore(portfolio,x) {
      validateExtra(x);
      recover();
      const keys=x.format===3?[...originalKeys,RADAR,STRATEGIES]:x.format===2?[...originalKeys,RADAR]:originalKeys;
      const before=Object.fromEntries(keys.map(k=>[k,storage.getItem(k)]));
      storage.setItem(JOURNAL,JSON.stringify(before));
      try {
        storage.setItem(KEY,JSON.stringify(x.convictions));
        if (x.analysis===null) storage.removeItem(ANALYSIS); else storage.setItem(ANALYSIS,JSON.stringify(x.analysis));
        if(x.format>=2)storage.setItem(RADAR,JSON.stringify(x.radar));
        if(x.format>=3)storage.setItem(STRATEGIES,JSON.stringify(x.strategies));
        storage.setItem(PORTFOLIO,JSON.stringify(portfolio));
        storage.removeItem(JOURNAL);
      } catch(error) { recover(); throw error; }
    }
    return {read,readAnalysis,mutate,readRadar,mutateRadar,readStrategies,mutateStrategies,recover,extra,validateExtra,restore};
  }
  if(typeof module==='object'&&module.exports){module.exports={repository,analysis,KEY,ANALYSIS,JOURNAL,RADAR,STRATEGIES};return;}
  let db, recoveryError='';
  try {
    db=repository(localStorage);
    if(localStorage.getItem(JOURNAL)!==null && navigator.locks?.request) {
      recoveryError='Reprise de la sauvegarde en cours.';
      navigator.locks.request('mp-private-v6',()=>db.recover()).then(()=>location.reload()).catch(()=>{});
    } else db.recover();
  } catch { recoveryError='La reprise des données privées est bloquée. Exporte les données originales avant toute modification.'; }
  let writeQueue=Promise.resolve();
  function locked(fn) {
    const job=()=>{if(recoveryError||storageLocked)throw Error(recoveryError||'Le stockage local est protégé.');return fn();};
    if (navigator.locks?.request) return navigator.locks.request('mp-private-v6',job);
    const result=writeQueue.then(job);writeQueue=result.catch(()=>{});return result;
  }
  root.MPPrivate={...db,KEY,RADAR,STRATEGIES,analysis,emptyAnalysis,recoveryError,locked,change:fn=>locked(()=>db.mutate(fn))};
})(globalThis);
