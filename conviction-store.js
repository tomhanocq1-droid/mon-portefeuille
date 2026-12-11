/* Private data only. This module has no network access. The restore journal is removed on commit. */
(function(root) {
  'use strict';
  const C=typeof module==='object'?require('./convictions.js'):root.MPConvictions;
  const KEY='mp-convictions-v6', ANALYSIS='mp-analysis-v4', PORTFOLIO='mp-v1', JOURNAL='mp-restore-v6-pending';
  const keys=[KEY,ANALYSIS,PORTFOLIO];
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
    function recover() {
      const raw=storage.getItem(JOURNAL);
      if (raw===null) return;
      const before=JSON.parse(raw);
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
    function extra() { return {format:1,convictions:read(),analysis:readAnalysis()}; }
    function validateExtra(x) {
      if (!x || x.format!==1 || !Object.hasOwn(x,'analysis')) throw Error('Version de sauvegarde V6 inconnue.');
      C.validate(x.convictions);
      if(x.analysis!==null) analysis(x.analysis);
      return x;
    }
    function restore(portfolio,x) {
      validateExtra(x);
      recover();
      const before=Object.fromEntries(keys.map(k=>[k,storage.getItem(k)]));
      storage.setItem(JOURNAL,JSON.stringify(before));
      try {
        storage.setItem(KEY,JSON.stringify(x.convictions));
        if (x.analysis===null) storage.removeItem(ANALYSIS); else storage.setItem(ANALYSIS,JSON.stringify(x.analysis));
        storage.setItem(PORTFOLIO,JSON.stringify(portfolio));
        storage.removeItem(JOURNAL);
      } catch(error) { recover(); throw error; }
    }
    return {read,readAnalysis,mutate,recover,extra,validateExtra,restore};
  }
  if(typeof module==='object'&&module.exports){module.exports={repository,analysis,KEY,ANALYSIS,JOURNAL};return;}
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
  root.MPPrivate={...db,KEY,analysis,emptyAnalysis,recoveryError,locked,change:fn=>locked(()=>db.mutate(fn))};
})(globalThis);
