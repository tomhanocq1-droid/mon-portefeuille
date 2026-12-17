/* Personal strategies are computed from the current catalogue and local caches only. */
(function(){
  'use strict';
  const P=MPPrivate,S=MPStrategies,dialog=$('strategy-dialog'),body=$('strategy-body'),message=$('strategy-message');
  const currentThreshold=()=>MPCompany.threshold();
  let db=S.empty(),issue='',draft=null,busy=false;
  const list=()=>S.list(db,currentThreshold()),active=()=>S.active(db,currentThreshold());
  const custom=v=>v&&!S.builtin.includes(v.id);
  const label=v=>v?v.name+(custom(v)?' · v'+v.version:''):'Sans stratégie';
  const opt=(value,name,selected)=>'<option value="'+esc(value)+'"'+(selected?' selected':'')+'>'+esc(name)+'</option>';
  const human=(x,unit)=>MP.finite(x)?Number((x*(unit==='%'?100:1)).toPrecision(12)).toLocaleString('fr-FR',{maximumFractionDigits:8,useGrouping:false}):'';
  const value=(n,unit)=>MP.finite(n)?human(n,unit)+' '+unit:'Indisponible';
  const goal=r=>S.ops[r.op]+' '+value(r.threshold,r.unit)+(r.op==='between'?' et '+value(r.upper,r.unit):'');
  const title=r=>S.metrics[r.metric][0]+' '+goal(r);
  const meta=r=>r.period+' · '+(r.required?'obligatoire':'facultatif')+(r.importance==='high'?' · double poids':'');
  function details(v){
    if(!v)return '';
    const rules=v.criteria.map((r,i)=>{
      const normalized=r.metric?r:S.models(v.safety)[0].criteria[i];
      return '<li>'+esc(title(normalized))+'<small>'+esc(meta(normalized))+'</small></li>';
    });
    return '<details class="strategy-history"><summary>Voir les '+rules.length+' critères enregistrés</summary><ol>'+rules.join('')+'</ol></details>';
  }
  function evaluate(v,row,assessment,detail=MPCompany.cachedFacts(row),q=MPMarket.peek(row.symbol)){
    return S.evaluate(v,S.values(row,assessment,detail,q));
  }
  function score(result){
    if(!result.known)return 'Non évaluée';
    return result.points+'/'+result.possible+' pts'+(result.missing?' · partiel':'');
  }
  const filters={
    match:x=>x.match,full:x=>x.passed===x.total,missing:x=>x.missing>0,fail:x=>x.requiredFailed>0
  };
  function context(){
    const v=active(),mode=$('strategy-filter').value,normal=v.id==='quality-growth';
    const rank=mode==='rank'||(!normal&&screenOrder==='quality');
    const cache=new Map();
    function result(row,valued){
      if(!cache.has(row.symbol))cache.set(row.symbol,evaluate(v,row,valued(row)));
      return cache.get(row.symbol);
    }
    function line(row,valued){
      const x=result(row,valued),state=x.requiredFailed?'fail':x.match?'ok':'unknown';
      return '<small class="card-context strategy-result" data-state="'+state+'">'+esc(label(v))+' · '+score(x)+
        (x.missing?' · '+x.missing+' indispo.':'')+(x.requiredFailed?' · '+x.requiredFailed+' oblig. manqué(s)':'')+'</small>';
    }
    return {rank,filter:(r,valued)=>!filters[mode]||filters[mode](result(r,valued)),
      compare:(a,b,valued)=>{
        const x=result(a,valued),y=result(b,valued);
        return (y.score??-1)-(x.score??-1)||y.known-x.known||a.symbol.localeCompare(b.symbol);
      },line:(r,valued)=>normal&&mode==='all'?'':line(r,valued)};
  }
  function card(row,v,d,q){
    if(issue)return '<small>'+esc(issue)+'</small>';
    const strategy=active(),x=evaluate(strategy,row,v,d,q);
    const reason=k=>k==='safety'?'Cours récent et DCF central personnel confirmé requis.':
      ['pe','fcfYield','dividendYield'].includes(k)?'Cours récent et données annuelles par action comparables requis.':
      ['dividendGrowth','coverage','payout','dividendChange'].includes(k)?'Dividendes ordinaires ou base comparable manquants.':'Données SEC récentes et comparables requises.';
    return '<details class="strategy-score" id="company-strategy"><summary>'+esc(label(strategy))+' · '+score(x)+'</summary>'+
      '<div class="strategy-counts"><span>Validés <b>'+x.passed+'</b></span><span>Manqués <b>'+x.failed+'</b></span><span>Évaluables <b>'+x.known+'/'+x.total+'</b></span><span>Indisponibles <b>'+x.missing+'</b></span></div>'+
      '<p>Obligatoires manqués · '+x.requiredFailed+'<br>Obligatoires indisponibles · '+x.requiredMissing+'</p>'+
      x.rows.map(({rule:r,value:n,ok})=>'<div class="strategy-item" data-state="'+(ok===true?'ok':ok===false?'fail':'unknown')+'"><strong>'+esc(title(r))+'</strong><b>'+
        (ok===null?'Indisponible':(ok?'Validé':'Manqué')+' · '+value(n,r.unit))+'</b><small>'+esc(meta(r))+'</small>'+(ok===null?'<small>'+reason(r.metric)+'</small>':'')+'</div>').join('')+
      '<small>SEC EDGAR · clôture '+esc(row.periodEnd||'inconnue')+' · '+esc(row.currency||'devise inconnue')+
      (q?.at?' · cours du '+esc(new Date(q.at).toLocaleDateString('fr-FR')):'')+'. Les critères inconnus restent dans le total.</small></details>';
  }
  function read(){
    try{db=P.readStrategies();issue='';}catch{issue='Stratégies illisibles. Copie locale conservée, modifications suspendues.';}
  }
  function paint(){
    const v=active(),mode=$('strategy-filter').value;
    $('strategy-filter').disabled=!!issue;
    $('radar-strategy').hidden=!!issue||v.id==='quality-growth';
    $('radar-strategy').textContent='Sélection · '+label(v)+' ›';
    $('active-strategy').textContent=issue?'Indisponible':label(v);
    $('settings-strategy-label').textContent=issue||'Active · '+label(v);
    const hint=mode==='match'?'Toutes les obligations doivent être vérifiées. Sans obligation, tous les critères doivent être validés.':
      mode==='rank'?'Note pondérée sur le total, données manquantes incluses.':'';
    const dividends=v.criteria.some(r=>['dividendGrowth','dividendYield','payout','coverage','dividendChange'].includes(r.metric));
    $('strategy-hint').textContent=issue||[hint,dividends?'Dividendes disponibles selon les publications SEC et la collecte en cours.':'',v.id!=='quality-growth'?'Les filtres /6 et /7 restent ceux de Quality Growth.':''].filter(Boolean).join(' ');
    $('strategy-hint').hidden=!$('strategy-hint').textContent;
  }
  function refresh(){
    paint();screenLimit=50;drawResearch();document.dispatchEvent(new Event('mp-strategy'));
  }
  function showList(notice=''){
    draft=null;message.classList.remove('invalid');
    $('strategy-title').textContent='Mes stratégies';
    message.textContent=issue||notice;
    if(issue){body.replaceChildren();return;}
    body.innerHTML='<p class="strategy-intro">Choisis les règles appliquées dans Explorer, le Radar et tes nouvelles thèses.</p>'+
      list().map(v=>{
        const chosen=v.id===db.active,versions=db.strategies.find(g=>g.id===v.id)?.versions;
        return '<article class="strategy-model'+(chosen?' chosen':'')+'"><div><strong>'+esc(label(v))+'</strong>'+(chosen?'<span>Active</span>':'')+'</div>'+
          '<small>'+v.criteria.length+' critères · '+(custom(v)?'Personnelle':v.id==='dividends'?'Selon les publications SEC':'Modèle')+'</small>'+
          '<div class="strategy-actions">'+(chosen?'':'<button class="secondary" data-activate="'+v.id+'">Activer</button>')+
          '<button class="text-button" data-edit="'+v.id+'">'+(custom(v)?'Modifier':'Personnaliser')+'</button></div>'+
          (versions?.length>1?'<details><summary>Historique · '+versions.length+' versions</summary>'+versions.slice().reverse().map(w=>'<div class="strategy-revision"><b>'+esc(label(w))+'</b><small>'+new Date(w.updatedAt).toLocaleDateString('fr-FR')+'</small>'+details(w)+
          (w===v?'':'<button class="text-button" data-reuse="'+w.versionId+'">Reprendre ces règles</button>')+'</div>').join('')+'</details>':'')+'</article>';
      }).join('')+
      '<button class="wide" id="strategy-new">Créer une stratégie</button>'+
      '<details class="strategy-help"><summary>Comprendre la note</summary><p>Un critère normal vaut 1 point, un critère important 2. La note rapporte les points validés à tous les points possibles, même quand un chiffre manque.</p><p>La sélection exige tous les critères obligatoires. Sans critère obligatoire, il faut tous les valider. Compare les entreprises avec la même version.</p><p>Les modèles sont des exemples pédagogiques. Personnaliser un modèle crée une copie. Les dividendes apparaissent au fil des mises à jour SEC.</p></details>';
    dialog.scrollTop=0;
  }
  function open(){
    read();openSheet('strategy-dialog');
    if(draft)drawEditor();else showList();
  }
  const decimal=str=>{
    const clean=str.trim().replace(',','.');
    return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(clean)&&Number.isFinite(Number(clean))?Number(clean):null;
  };
  const entry=r=>({...structuredClone(r),text:human(r.threshold,r.unit),top:human(r.upper,r.unit)});
  function edit(v){
    const previous=custom(v)?list().find(x=>x.id===v.id):null;
    draft={id:previous?.id,base:previous?.versionId,name:previous?.name||(v?(v.name+' perso'):''),
      rules:(v?.criteria||[S.rule('revenueGrowth')]).map(entry),expanded:new Set([0])};
    drawEditor();dialog.scrollTop=0;
  }
  function fields(r,i){
    const metric=S.metrics[r.metric][0],pairs=Object.entries(S.metrics);
    const periods=pairs.filter(([,a])=>a[0]===metric);
    const input=(key,name)=>'<label>'+name+' ('+r.unit+')<input data-field="'+key+'" inputmode="decimal" autocomplete="off" maxlength="24" value="'+esc(r[key])+'" placeholder="À définir"></label>';
    return '<details class="strategy-rule" data-index="'+i+'"'+(draft.expanded.has(i)?' open':'')+'><summary><span>'+(i+1)+'</span> <b>'+esc(title(normalized(r)))+'</b></summary>'+
      '<label>Indicateur<select data-field="metric">'+[...new Set(pairs.map(([,a])=>a[0]))].map(name=>opt(pairs.find(([,a])=>a[0]===name)[0],name,name===metric)).join('')+'</select></label>'+
      '<label>Période<select data-field="period"'+(periods.length===1?' disabled':'')+'>'+periods.map(([k,a])=>opt(k,a[1],k===r.metric)).join('')+'</select></label>'+
      '<div class="strategy-grid"><label>Condition<select data-field="op">'+Object.entries({gt:'Supérieur à',gte:'Au moins',lt:'Inférieur à',lte:'Au plus',eq:'Égal à',between:'Intervalle'}).map(([k,name])=>opt(k,name,r.op===k)).join('')+'</select></label>'+
      input('text',r.op==='between'?'Minimum':'Seuil')+(r.op==='between'?input('top','Maximum'):'')+
      '<label>Importance<select data-field="importance">'+opt('normal','Normale · 1 pt',r.importance==='normal')+opt('high','Haute · 2 pts',r.importance==='high')+'</select></label>'+
      '<label class="strategy-check"><input type="checkbox" data-field="required"'+(r.required?' checked':'')+'>Obligatoire</label></div>'+
      '<div class="strategy-actions"><button class="secondary" data-move="-1" aria-label="Monter ce critère"'+(i===0?' disabled':'')+'>↑</button>'+
      '<button class="secondary" data-move="1" aria-label="Descendre ce critère"'+(i===draft.rules.length-1?' disabled':'')+'>↓</button>'+
      '<button class="text-button" data-remove>Retirer</button></div></details>';
  }
  function drawEditor(){
    $('strategy-title').textContent=draft.id?'Modifier les règles':'Ma stratégie';
    message.textContent='';
    body.innerHTML='<label>Nom<input id="strategy-name" maxlength="60" placeholder="Nom de ma stratégie" value="'+esc(draft.name)+'"></label>'+
      '<small>Les seuils en % se saisissent en points. Exemple, 15 pour 15 %.</small>'+
      draft.rules.map(fields).join('')+
      '<button id="strategy-add" class="secondary wide"'+(draft.rules.length>=40?' disabled':'')+'>Ajouter un critère</button>'+
      '<div class="strategy-actions strategy-save"><button id="strategy-back" class="text-button">Annuler</button><button id="strategy-save">Enregistrer et activer</button></div>';
  }
  function expanded(){
    if(draft)draft.expanded=new Set([...body.querySelectorAll('details[open][data-index]')].map(el=>Number(el.dataset.index)));
  }
  function reveal(i){
    draft.expanded=new Set([i]);drawEditor();body.querySelector('[data-index="'+i+'"]')?.scrollIntoView({block:'nearest'});
  }
  function normalized(r){
    const convert=str=>{const n=decimal(str);return n===null?null:n/(r.unit==='%'?100:1);};
    return S.rule(r.metric,r.op,convert(r.text),r.required,r.importance,r.op==='between'?convert(r.top):null);
  }
  async function commit(fn){
    if(busy)return;
    busy=true;body.inert=true;
    try{
      db=await P.locked(()=>P.mutateStrategies(fn));issue='';$('strategy-filter').value='all';
      refresh();showList('Stratégie active · '+label(active()));
    }catch(error){
      message.classList.add('invalid');
      message.textContent=error.name==='QuotaExceededError'?'Stockage plein. Ta saisie reste ouverte.':safeError(error);
      message.scrollIntoView({block:'nearest'});
    }finally{busy=false;body.inert=false;}
  }
  body.addEventListener('input',e=>{
    if(!draft)return;
    const el=e.target,k=el.dataset.field;
    if(el.id==='strategy-name')draft.name=el.value;
    if(!k||el.tagName==='SELECT')return;
    const box=el.closest('[data-index]'),r=draft.rules[box.dataset.index];
    r[k]=el.type==='checkbox'?el.checked:el.value;
    box.querySelector('summary b').textContent=title(normalized(r));
  });
  body.addEventListener('change',e=>{
    const el=e.target;
    if(!draft||el.tagName!=='SELECT')return;
    const i=Number(el.closest('[data-index]').dataset.index),k=el.dataset.field,r=draft.rules[i];
    expanded();
    if(k==='metric'||k==='period'){
      const next=S.rule(el.value,r.op,null,r.required,r.importance);
      draft.rules[i]=entry(next);
    }else r[k]=el.value;
    drawEditor();
  });
  body.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b||busy)return;
    const {activate,edit:id,reuse,move}=b.dataset;
    if(activate)return commit(doc=>({...doc,active:activate}));
    if(id)return edit(list().find(x=>x.id===id));
    if(reuse)return edit(db.strategies.flatMap(g=>g.versions).find(v=>v.versionId===reuse));
    if(b.id==='strategy-new')return edit();
    if(!draft)return;
    expanded();
    if(b.id==='strategy-back'){
      if(confirm('Abandonner cette modification ?'))showList();
    }else if(b.id==='strategy-save'){
      const record={...draft,criteria:draft.rules.map(normalized)};
      return commit(doc=>S.save(doc,record));
    }else if(b.id==='strategy-add'){
      draft.rules.push(entry(S.rule('revenueGrowth')));reveal(draft.rules.length-1);
    }else if(move||b.hasAttribute('data-remove')){
      const i=Number(b.closest('[data-index]').dataset.index);
      const [r]=draft.rules.splice(i,1);
      if(move)draft.rules.splice(i+Number(move),0,r);
      reveal(move?i+Number(move):Math.max(0,i-1));
    }
  });
  $('strategy-close').onclick=()=>{expanded();dialog.close();};
  dialog.addEventListener('close',expanded);
  document.querySelectorAll('[data-strategy-open]').forEach(b=>b.onclick=open);
  $('strategy-filter').onchange=()=>{paint();screenLimit=50;drawResearch();};
  document.addEventListener('mp-analysis',paint);
  document.addEventListener('mp-private-restored',()=>{draft=null;read();refresh();});
  window.addEventListener('storage',e=>{
    if(e.key!==P.STRATEGIES)return;
    read();refresh();
    if(dialog.open&&!draft)showList();
  });
  read();paint();
  window.MPStrategyUI={active,list,context:()=>issue?null:context(),open,card,evaluate,label,details};
  if(typeof secData!=='undefined'&&secData)drawResearch();
})();
