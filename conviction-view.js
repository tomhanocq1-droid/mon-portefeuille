/* Private editing and read-only views. The public catalog supplies observations, never personal notes. */
(() => {
  const C=MPConvictions, P=MPPrivate, dialog=$('thesis-dialog');
  const statusText={met:'Respectée',unmet:'Non respectée',manual:'Vérification manuelle nécessaire',missing:'Données indisponibles',stale:'Données anciennes'};
  const dt=t=>t?seenDate(t):'Indisponible', val=(v,unit='%')=>MP.finite(v)?(unit==='%'?100*v:v).toLocaleString('fr-FR',{maximumFractionDigits:2})+' '+unit:'Indisponible';
  const display=(v,unit)=>MP.finite(v)?String(Number((unit==='%'?v*100:v).toPrecision(12))):'';
  const num=raw=>raw.trim()===''?null:Number.isFinite(Number(raw))?Number(raw):null;
  const options=(pairs,active)=>pairs.map(([k,v])=>'<option value="'+esc(k)+'"'+(String(active)===String(k)?' selected':'')+'>'+esc(v)+'</option>').join('');
  const financialRule=r=>r.kind==='financial';
  const securityLabel=i=>i.symbol+' · '+i.mic+(i.cik?' · CIK '+i.cik:' · CIK indisponible');
  let doc=C.empty(),issue='',view='theses',editor=null,reading=null,historyIndex=null,pending=Promise.resolve();
  const retained=new Map();
  let outstandingWrites=0,refreshing=false,refreshNote='',displayedIssuerChange=false;
  function load() {
    try {doc=P.read();issue=P.recoveryError||'';} catch {issue='Le stockage des convictions est illisible. Tu peux exporter la copie originale.';}
  }
  load();
  const thesisFor=sec=>doc.theses.find(t=>C.sameSecurity(t.security,sec));
  const reference=sec=>doc.references.find(r=>C.sameSecurity(r.security,sec));
  function message(text) {$('thesis-message').textContent=text;}
  function draftError(e){return e.name==='QuotaExceededError'?'Stockage plein. Exporte ta saisie avant de fermer.':safeError(e);}
  async function change(fn) {
    if(issue)throw Error(issue);
    doc=await P.change(fn);
    drawList();
  }
  function queue(task) {
    const run=pending.then(task);
    pending=run.catch(()=>{});
    return run;
  }
  async function setReference(sec,raw,currency) {
    return change(d=>{
      const prev=d.references.find(r=>C.sameSecurity(r.security,sec)), refs=d.references.filter(r=>!C.sameSecurity(r.security,sec));
      if(raw!==null) refs.push({...prev||C.stamp(Date.now()),updatedAt:Math.max(Date.now(),prev?.updatedAt??0),security:sec,raw,currency});
      return {...d,references:refs};
    });
  }
  function persistDraft(session) {
    const snap=structuredClone(session.draft);
    outstandingWrites++;
    return queue(async()=>{
      await change(d=>{
        const stored=d.drafts.find(x=>x.id===snap.id);
        if((stored?.updatedAt||null)!==session.persistedAt)throw Error('Ce brouillon a changé dans un autre onglet. Exporte ta saisie avant de continuer.');
        return {...d,drafts:[...d.drafts.filter(x=>x.id!==snap.id),snap]};
      });
      session.persistedAt=snap.updatedAt;session.writeError=false;retained.delete(snap.id);
      if(editor===session)message('Brouillon conservé sur cet appareil.');
    }).catch(e=>{session.writeError=true;retained.set(snap.id,session);drawList();if(editor===session)message(draftError(e));}).finally(()=>{outstandingWrites--;});
  }
  function updateDraft() {
    if(!editor)return;
    editor.draft.updatedAt=Math.max(Date.now(),editor.draft.updatedAt+1);
    persistDraft(editor);
  }
  function bestFinancial(sec) {
    const row=companyIndex.get(sec.symbol),existing=thesisFor(sec);
    if(!row)return existing?.latest||C.financialSnapshot(sec,null,null);
    if(!C.sameSecurity(sec,C.instrument(row)))return C.financialSnapshot(sec,null,null);
    const snapshot=C.financialSnapshot(sec,row,MPCompany.cachedFacts(row));
    if(!existing||!snapshot.periodEnd)return snapshot;
    return C.updateLatest({theses:[existing]},snapshot).theses[0].latest;
  }
  const scope=r=>r.kind==='manual'?'Vérification personnelle':C.metrics[r.metric][1];
  function goal(r) {
    if(r.kind==='manual')return r.note||'Condition qualitative';
    const unit=C.metrics[r.metric][2];
    return C.ops[r.op]+' '+val(r.threshold,unit)+(r.op==='between'?' et '+val(r.upper,unit):'');
  }
  function countText(content,financial) {
    const n=C.tally(content.rules,financial);
    if(!n.evaluated)return n.unknown?'Aucune hypothèse évaluable · '+n.unknown+' à vérifier':'Aucune hypothèse renseignée';
    return 'Hypothèses respectées · '+n.met+' sur '+n.evaluated+(n.unknown?' · '+n.unknown+' à vérifier':'');
  }
  function issuerChanged(sec) {
    const row=companyIndex.get(sec.symbol);
    return !!row&&!C.sameSecurity(sec,C.instrument(row));
  }
  function drawList() {
    if(!$('thesis-list'))return;
    $('thesis-list').hidden=view!=='theses';$('conviction-favorites').hidden=view!=='watch';
    for(const b of document.querySelectorAll('[data-conviction-view]'))b.setAttribute('aria-pressed',String(b.dataset.convictionView===view));
    const company=window.MPCompany?.thesisContext();
    if(company&&$('company-thesis'))$('company-thesis').textContent=thesisFor(C.instrument(company.row))?'Consulter ma thèse':'Créer ma thèse';
    const status=$('conviction-state');status.hidden=!(issue||refreshNote);status.textContent=issue||refreshNote;
    if(issue){const b=document.createElement('button');b.textContent='Exporter la copie originale';b.className='text-button';b.onclick=()=>{const raw=localStorage.getItem(P.KEY);if(raw!==null)downloadJSON({original:raw},'convictions-recuperation.json');};status.append(b);}
    if(view!=='theses')return;
    const cards=[...doc.theses].sort((a,b)=>b.updatedAt-a.updatedAt).map(t=>{
      const v=t.versions.at(-1),c=v.content;
      return '<button class="thesis-card" data-thesis-id="'+esc(t.id)+'"><small>'+esc(t.security.symbol)+' · '+C.statuses[c.status]+'</small><strong>'+esc(t.security.name)+'</strong>'+(c.summary?'<span>'+esc(c.summary.slice(0,160))+'</span>':'')+'<small>'+esc(issuerChanged(t.security)?'Émetteur à vérifier · comparaison suspendue':countText(c,t.latest))+'</small></button>';
    }).join('');
    const visibleDrafts=new Map(doc.drafts.map(d=>[d.id,d]));for(const [id,s] of retained)visibleDrafts.set(id,s.draft);
    const drafts=[...visibleDrafts.values()].map(d=>'<button class="thesis-card" data-thesis-draft="'+esc(d.id)+'"><small>Brouillon · '+esc(d.security.symbol)+'</small><strong>Reprendre ma saisie</strong></button>').join('');
    $('thesis-list').innerHTML=cards||drafts?cards+drafts+'<button id="thesis-refresh" class="text-button"'+(refreshing?' disabled':'')+'>'+(refreshing?'Consultation du catalogue…':'Actualiser les données SEC')+'</button>':'<div class="empty-state"><h2>Ta première conviction</h2><p>Ouvre une entreprise dans Explorer, puis touche « Créer ma thèse » pour noter pourquoi tu la suis.</p><button class="secondary" data-go="screener">Ouvrir Explorer</button></div>';
  }
  function title(sec,text) {$('thesis-security').textContent=securityLabel(sec);$('thesis-title').textContent=text;}
  function show() {openSheet('thesis-dialog',C.securityKey(editor?.draft.security||reading.security));}
  function start(d) {
    const stored=doc.drafts.find(v=>v.id===d.id);
    editor=retained.get(d.id)||{draft:structuredClone(d),persistedAt:stored?.updatedAt||null,step:0,writeError:false};
    reading=null;historyIndex=null;title(d.security,'Ma thèse');show();drawEditor();message(stored?'Brouillon repris.':'');
    if(!stored)persistDraft(editor);
  }
  function fromCompany(ctx,attach) {
    if(issue){notifyUser(issue);return;}
    const sec=C.instrument(ctx.row),t=thesisFor(sec);
    if(t&&!attach){detail(t);return;}
    const saved=[...[...retained.values()].map(x=>x.draft),...doc.drafts].find(d=>C.sameSecurity(d.security,sec)),valuation=MPReverseView.capture(ctx);
    const draft=saved?structuredClone(saved):C.newDraft(sec,t,valuation,ctx.threshold);
    if(!saved&&!t&&window.MPStrategyUI)draft.content.strategy=MPStrategies.snapshot(MPStrategyUI.active());
    start(draft);
    if(attach){editor.draft.valuation=valuation;editor.step=2;updateDraft();drawEditor();}
  }
  function revision(t) {
    const saved=[...[...retained.values()].map(x=>x.draft),...doc.drafts].find(d=>C.sameSecurity(d.security,t.security));
    start(saved||C.newDraft(t.security,t,null,t.versions.at(-1).content.strategy?.safety??.2));
  }
  function cleanClose() {
    if(editor?.writeError && !confirm('La saisie est uniquement en mémoire. Fermer cette fiche ?'))return;
    dialog.close();
  }
  $('thesis-close').onclick=async()=>{await pending;cleanClose();};
  dialog.addEventListener('cancel',e=>{e.preventDefault();$('thesis-close').click();});
  dialog.addEventListener('close',()=>{if(!dialog.open){editor=null;reading=null;historyIndex=null;}});
  function strategyOptions(v){
    const choices=MPStrategyUI.list();
    if(v&&!choices.some(s=>s.versionId===v.versionId))choices.unshift(v);
    return options([...choices.map(s=>[s.versionId,MPStrategyUI.label(s)+(s===v?' · enregistrée':'')]),['none','Sans stratégie']],v?.versionId||'none');
  }
  function notesPage(c) {
    const area=k=>'<label>'+C.notes[k]+'<textarea name="'+k+'" maxlength="8000" rows="'+(k==='summary'?3:2)+'">'+esc(c[k])+'</textarea></label>';
    return area('summary')+'<div class="grid"><label>Statut<select name="status">'+options(Object.entries(C.statuses),c.status)+'</select></label><label>Conviction personnelle<select name="confidence">'+options([['','Non renseignée'],...[1,2,3,4,5].map(i=>[i,i+' / 5'])],c.confidence??'')+'</select></label></div><label>Horizon d’investissement<input name="horizon" maxlength="200" value="'+esc(c.horizon)+'" placeholder="Par exemple, cinq ans"></label><label>Stratégie associée<select name="strategy">'+strategyOptions(c.strategy)+'</select></label><details><summary>Approfondir ma thèse</summary>'+C.fields.filter(k=>k!=='summary').map(area).join('')+'<details><summary>Aide à la rédaction</summary><p>Qui paie pour le produit ? Quel avantage souhaites-tu vérifier dans le temps ? Quel fait observable te ferait changer d’avis ?</p></details></details>';
  }
  function ruleForm(r,index) {
    const manual=r.kind==='manual',unit=C.metrics[r.metric]?.[2]||'%';
    return '<div class="thesis-rule" data-rule-id="'+esc(r.id)+'"><div class="thesis-rule-summary"><strong>'+(r.role==='trigger'?'Condition':'Hypothèse')+' '+(index+1)+'</strong><button type="button" class="text-button" data-rule-remove="'+esc(r.id)+'">Retirer</button></div>'+
      '<label>Type<select data-rule-field="kind">'+options([['financial','Financière'],['manual','Qualitative · à vérifier']],r.kind)+'</select></label>'+
      (manual?'':'<label>Indicateur et période<select data-rule-field="metric">'+options(Object.entries(C.metrics).map(([k,v])=>[k,v[0]+' · '+v[1]]),r.metric)+'</select></label><div class="grid"><label>Comparaison<select data-rule-field="op">'+options(Object.entries(C.ops),r.op)+'</select></label><label>Seuil ('+unit+')<input data-rule-field="threshold" type="number" step="any" inputmode="decimal" value="'+display(r.threshold,unit)+'"></label></div>'+(r.op==='between'?'<label>Borne supérieure ('+unit+')<input data-rule-field="upper" type="number" step="any" value="'+display(r.upper,unit)+'"></label>':''))+
      '<label>Importance<select data-rule-field="importance">'+options([['normal','Normale'],['high','Élevée']],r.importance)+'</select></label><label>'+(manual?'Point à vérifier':'Explication facultative')+'<textarea data-rule-field="note" maxlength="1500">'+esc(r.note)+'</textarea></label></div>';
  }
  function rulesPage(c) {
    const group=(role,label,action)=>'<h3>'+label+'</h3>'+c.rules.filter(r=>r.role===role).map(ruleForm).join('')+'<button type="button" class="secondary wide" data-rule-add="'+role+'">'+action+'</button>';
    return group('assumption','Mes hypothèses','Ajouter une hypothèse')+group('trigger','Ce qui pourrait remettre en question ma conviction','Ajouter une condition de réexamen');
  }
  function valuationInfo(v) {
    if(!v)return '<p>Aucune valorisation rattachée.</p>';
    const a=v.scenarios[v.scenario],ref=v.reference;
    return '<div class="thesis-observation"><b>Valorisation du '+esc(dt(v.createdAt))+'</b><small>'+C.scenarioLabels[v.scenario]+' · '+(a.confirmed?'personnel confirmé':'indicatif')+'</small>'+(!MP.finite(v.reverseGrowth)&&v.reverseReason?'<small>'+esc(v.reverseReason)+'</small>':'')+'<div class="thesis-compare"><span><small>Cours de référence</small><b>'+esc(ref?val(ref.price,ref.currency):'Indisponible')+'</b></span><span><small>Valeur par action</small><b>'+esc(val(v.intrinsic,a.currency))+'</b></span><span><small>Croissance implicite</small><b>'+val(v.reverseGrowth)+'</b></span><span><small>Rendement exigé</small><b>'+val(v.requiredReturn)+'</b></span></div><small>'+esc(ref?ref.source+' · '+dt(ref.at):'Cours non disponible')+'</small><small>Dernier cours de marché connu · '+esc(v.marketQuote?val(v.marketQuote.price,v.marketQuote.currency)+' · '+dt(v.marketQuote.at):'indisponible')+'</small><details><summary>Trois scénarios et hypothèses conservées</summary>'+C.scenarioNames.map(name=>{
      const x=v.scenarios[name];return '<p><b>'+C.scenarioLabels[name]+'</b> · '+esc(x.method.toUpperCase())+' · '+(x.confirmed?'personnel confirmé':'indicatif')+'</p><small>Flux initial '+val(x.fcf,x.currency)+' · '+val(x.shares,'actions')+' · '+(x.years??'—')+' ans · croissance '+val(x.growth)+' · actualisation '+val(x.discount)+' · croissance terminale '+val(x.terminal)+(x.method==='fcff'?' · dette et ajustements '+val(x.netDebt,x.currency):'')+' · exercice '+esc(x.sourcePeriod||'inconnu')+'</small>';
    }).join('')+'</details></div>';
  }
  function valuationPage(d) {
    const c=d.content;
    return valuationInfo(d.valuation)+'<label>Prix cible personnel par action ('+esc(c.currency)+')<input name="target" type="number" step="any" min="0" inputmode="decimal" value="'+(c.target??'')+'"></label><label>Marge de sécurité recherchée (%)<input name="safety" type="number" min="0" max="99.9999" step="any" inputmode="decimal" value="'+display(c.safety,'%')+'"></label>';
  }
  function drawEditor() {
    if(!editor)return;
    const {draft:d,step}=editor;
    $('thesis-body').innerHTML='<div class="thesis-steps" aria-label="Étapes de la thèse">'+['Conviction','Hypothèses','Valorisation'].map((v,i)=>'<button data-thesis-step="'+i+'"'+(i===step?' aria-current="step"':'')+'>'+v+'</button>').join('')+'</div><form id="thesis-form">'+[notesPage,rulesPage,()=>valuationPage(d)][step](d.content)+'<div class="actions"><button id="thesis-save">Enregistrer '+(d.baseVersion?'la révision':'ma thèse')+'</button>'+(step<2?'<button type="button" class="secondary" data-thesis-step="'+(step+1)+'">Continuer</button>':'')+'</div></form><details><summary>Gérer le brouillon</summary><button class="text-button" id="thesis-export-draft">Exporter ma saisie</button><button class="text-button" id="thesis-discard">Abandonner ce brouillon</button></details>';
    $('thesis-form').onsubmit=saveEditor;
    $('thesis-export-draft').onclick=()=>downloadJSON(editor.draft,'brouillon-conviction.json');
    $('thesis-discard').onclick=async()=>{
      if(!confirm('Abandonner uniquement ce brouillon ? Les révisions enregistrées seront conservées.'))return;
      const session=editor;await pending;
      try{await change(d=>({...d,drafts:d.drafts.filter(x=>x.id!==session.draft.id)}));retained.delete(session.draft.id);drawList();dialog.close();}catch(e){message(draftError(e));}
    };
  }
  async function saveEditor(event) {
    event.preventDefault();
    const session=editor,draft=structuredClone(session.draft),snapshot={...bestFinancial(draft.security),...C.stamp(Date.now())};
    $('thesis-save').disabled=true;
    await pending;
    try {
      await change(d=>{
        const saved=d.drafts.find(x=>x.id===draft.id);
        if(saved&&saved.updatedAt!==session.persistedAt)throw Error('Le brouillon a changé dans un autre onglet.');
        return C.saveVersion(d,draft,snapshot);
      });
      document.dispatchEvent(new Event('mp-thesis-saved'));
      retained.delete(draft.id);if(editor===session){detail(thesisFor(draft.security));message('Version enregistrée sur cet appareil.');}
    } catch(e){if(editor===session){message(draftError(e));$('thesis-save').disabled=false;}}
  }
  $('thesis-body').addEventListener('input',e=>{
    if(!editor||!e.target.closest('#thesis-form'))return;
    const el=e.target,c=editor.draft.content,field=el.dataset.ruleField,oldStep=editor.step;
    let redraw=false;
    if(field) {
      const r=c.rules.find(x=>x.id===el.closest('[data-rule-id]').dataset.ruleId);
      if(!r)return;
      if(field==='metric'||field==='kind'){r.baseline=null;r.threshold=null;r.upper=null;}
      const n=num(el.value);
      r[field]=['threshold','upper'].includes(field)?(n===null?null:C.metrics[r.metric][2]==='%'?n/100:n):el.value;
      r.updatedAt=Math.max(Date.now(),r.updatedAt);redraw=['metric','kind','op'].includes(field);
    } else if(C.fields.includes(el.name)||['horizon','status'].includes(el.name))c[el.name]=el.value;
    else if(el.name==='confidence'||el.name==='target')c[el.name]=num(el.value);
    else if(el.name==='safety'){const n=num(el.value);c.safety=n===null?null:n/100;}
    else if(el.name==='strategy'){
      const chosen=MPStrategyUI.list().find(s=>s.versionId===el.value);
      if(el.value==='none')c.strategy=null;
      else if(chosen)c.strategy=MPStrategies.snapshot(chosen);
      else return;
    }
    else return;
    updateDraft();if(redraw&&oldStep===editor.step)drawEditor();
  });
  $('thesis-body').addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.thesisStep!==undefined && editor){editor.step=Number(b.dataset.thesisStep);drawEditor();dialog.scrollTop=0;}
    if(b.dataset.ruleAdd && editor){editor.draft.content.rules.push(C.makeRule(Date.now(),b.dataset.ruleAdd));updateDraft();drawEditor();}
    if(b.dataset.ruleRemove && editor){editor.draft.content.rules=editor.draft.content.rules.filter(r=>r.id!==b.dataset.ruleRemove);updateDraft();drawEditor();}
  });
  function observedRule(r,f,at=Date.now()) {
    const ev=C.evaluate(r,f,at),trigger=r.role==='trigger',unit=C.metrics[r.metric]?.[2]||'%';
    const label=trigger&&ev.state==='met'?'À réexaminer':trigger&&ev.state==='unmet'?'Seuil non atteint':statusText[ev.state];
    return '<div class="thesis-observation"><div class="thesis-rule-summary"><b>'+esc(r.kind==='manual'?r.note:C.metrics[r.metric][0])+'</b><span class="thesis-badge '+(trigger&&ev.state==='met'?'triggered':trigger?'':ev.state)+'">'+label+'</span></div><small>'+esc(scope(r))+' · importance '+(r.importance==='high'?'élevée':'normale')+'</small>'+
      (financialRule(r)?'<p>Seuil '+esc(goal(r))+'</p><div class="thesis-compare"><span><small>À la création de l’hypothèse</small><b>'+val(r.baseline?.value,unit)+'</b><small>'+esc(r.baseline?.periodEnd||'Exercice inconnu')+'</small></span><span><small>Valeur observée</small><b>'+val(ev.value,unit)+'</b><small>'+esc(f?.periodEnd||'Exercice inconnu')+'</small></span></div>':'')+
      (financialRule(r)&&r.note?'<small>'+esc(r.note)+'</small>':'')+'</div>';
  }
  function changes(v,f) {
    const points=[];
    const comparable=v.financial.methodVersion===f.methodVersion && v.financial.currency===f.currency;
    if(!comparable && f.periodEnd)points.push('Le périmètre ou la méthode SEC a changé. Vérifie la comparabilité des deux observations.');
    for(const rule of v.content.rules) {
      const was=C.evaluate(rule,v.financial,v.createdAt),now=C.evaluate(rule,f);
      if(rule.role==='trigger'&&now.state==='met')points.push('Condition atteinte · '+(C.metrics[rule.metric]?.[0]||rule.note)+' '+goal(rule));
      if(rule.role==='assumption'&&now.state==='unmet')points.push((comparable&&was.state==='met'?'Hypothèse passée sous surveillance · ':'Seuil personnel non respecté · ')+C.metrics[rule.metric][0]+' '+goal(rule));
      if(rule.kind==='manual')points.push('À vérifier personnellement · '+rule.note);
    }
    if(f.periodEnd && v.financial.periodEnd && f.periodEnd!==v.financial.periodEnd) points.unshift('Nouvel exercice disponible · '+f.periodEnd);
    else if(f.periodEnd===v.financial.periodEnd&&Object.keys(C.metrics).some(k=>MP.finite(f.values[k])&&MP.finite(v.financial.values[k])&&f.values[k]!==v.financial.values[k])) points.unshift('Les chiffres du même exercice ont été révisés dans la source.');
    if(v.content.rules.some(r=>C.evaluate(r,f).state==='stale'))points.push('Les comptes disponibles ont plus de 550 jours.');
    return points;
  }
  function revisionDifference(previous,v) {
    if(!previous)return '<small>Version initiale de la thèse.</small>';
    const a=previous.content,b=v.content,lines=[];
    if(v.createdAt<previous.createdAt)lines.push('L’heure de cet appareil précède celle de la version précédente. Les versions suivent l’ordre des enregistrements.');
    const settings={...C.notes,horizon:'Horizon',status:'Statut',confidence:'Conviction personnelle',target:'Prix cible',safety:'Marge de sécurité',strategy:'Stratégie'};
    const show=(k,x)=>x==null||x===''?'Non renseigné':k==='strategy'?MPStrategyUI.label(x):k==='status'?C.statuses[x]:k==='safety'?val(x):String(x);
    for(const [k,label] of Object.entries(settings))if(JSON.stringify(a[k])!==JSON.stringify(b[k]))lines.push(label+' · '+show(k,a[k])+' → '+show(k,b[k]));
    const describe=r=>(r.kind==='manual'?r.note:C.metrics[r.metric][0]+' '+goal(r)+(r.note?' · '+r.note:''))+' · importance '+(r.importance==='high'?'élevée':'normale');
    for(const r of b.rules) {
      const old=a.rules.find(x=>x.id===r.id);
      if(!old)lines.push('Hypothèse ou condition ajoutée · '+(r.kind==='manual'?r.note:C.metrics[r.metric][0]+' '+goal(r)));
      else if(describe(old)!==describe(r))lines.push((r.role==='trigger'?'Condition révisée · ':'Hypothèse révisée · ')+describe(old)+' → '+describe(r));
    }
    for(const r of a.rules)if(!b.rules.some(x=>x.id===r.id))lines.push('Hypothèse ou condition retirée · '+(r.kind==='manual'?r.note:C.metrics[r.metric][0]));
    if(previous.valuation?.id!==v.valuation?.id)lines.push('Nouvel instantané de valorisation rattaché.');
    return lines.length?'<ul>'+lines.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'<small>Réexamen enregistré avec les mêmes hypothèses personnelles.</small>';
  }
  function personalInfo(c) {
    return '<p>Horizon · '+esc(c.horizon||'Non renseigné')+' · conviction '+(c.confidence?c.confidence+'/5':'non renseignée')+'</p><p>Stratégie · '+esc(MPStrategyUI.label(c.strategy))+' · cible '+val(c.target,c.currency)+' · marge recherchée '+val(c.safety)+'</p>'+
      MPStrategyUI.details(c.strategy)+C.fields.filter(k=>k!=='summary'&&c[k]).map(k=>'<b>'+C.notes[k]+'</b><p class="thesis-copy">'+esc(c[k])+'</p>').join('');
  }
  function drawDetail() {
    if(!reading||!dialog.open)return;
    const t=thesisFor(reading.security)||reading, v=t.versions.at(-1),c=v.content;
    const changed=issuerChanged(t.security);displayedIssuerChange=changed;
    const f=changed?C.financialSnapshot(t.security,null,null):t.latest,points=changes(v,f);
    if(changed)points.unshift('L’identifiant SEC du titre a changé. Vérifie l’émetteur avant de comparer les comptes.');
    const next=!changed&&mergedEvents('all').find(e=>e.symbol===t.security.symbol&&e.date>=MP.localISO());
    const date=next?next.date+' · '+eventStatus(next):'Date inconnue';
    const n=historyIndex!==null&&t.versions[historyIndex]?historyIndex:t.versions.length-1, historical=t.versions[n];
    const group=(role,label)=>{const list=c.rules.filter(r=>r.role===role);return list.length?'<h3>'+label+'</h3>'+list.map(r=>observedRule(r,f)).join(''):'';};
    title(t.security,t.security.name);
    $('thesis-body').innerHTML='<small>'+C.statuses[c.status]+' · créée le '+esc(dt(t.createdAt))+'</small><p class="thesis-copy">'+esc(c.summary||'Tu peux compléter les raisons de ta conviction lors du prochain réexamen.')+'</p><p><strong>'+esc(countText(c,f))+'</strong></p><button id="review-thesis" class="wide">Réexaminer ma thèse</button><small>Dernière révision · '+esc(dt(v.createdAt))+'</small><small>Prochaine publication · '+esc(date)+'</small>'+
      (points.length?'<h3>Points à réexaminer</h3><ul>'+points.map(p=>'<li>'+esc(p)+'</li>').join('')+'</ul>':'')+group('assumption','Suivi des hypothèses')+group('trigger','Conditions de remise en question')+
      '<small>SEC EDGAR · exercice '+esc(f.periodEnd||'inconnu')+' · données du '+esc(dt(f.sourceAt))+'</small><details><summary>Conviction et valorisation personnelles</summary>'+
      personalInfo(c)+valuationInfo(v.valuation)+'</details>'+
      '<details id="thesis-history"><summary>Historique des révisions ('+t.versions.length+')</summary><label>Version enregistrée<select id="thesis-history-select">'+options(t.versions.map((x,i)=>[i,'Version '+(i+1)+' · '+dt(x.createdAt)]).reverse(),n)+'</select></label><div id="thesis-historical"><h3>Changements depuis la version précédente</h3>'+revisionDifference(t.versions[n-1],historical)+'<p class="thesis-copy">'+esc(historical.content.summary)+'</p><small>Statut · '+C.statuses[historical.content.status]+'</small>'+personalInfo(historical.content)+
      '<small>Instantané SEC · '+esc(historical.financial.periodEnd||'Exercice indisponible')+' · enregistré le '+esc(dt(historical.createdAt))+'</small>'+historical.content.rules.map(r=>observedRule(r,historical.financial,historical.createdAt)).join('')+valuationInfo(historical.valuation)+'</div></details>';
    $('review-thesis').onclick=()=>revision(t);
    $('thesis-history-select').onchange=e=>{historyIndex=Number(e.target.value);drawDetail();$('thesis-history').open=true;$('thesis-history-select').focus({preventScroll:true});};
  }
  function detail(t) {
    if(!t)return;
    editor=null;reading=t;historyIndex=null;title(t.security,'Ma conviction');show();drawDetail();message('');dialog.scrollTop=0;
  }
  function reopen(key) {
    if(dialog.open)return;
    const t=doc.theses.find(t=>C.securityKey(t.security)===key),d=doc.drafts.find(x=>C.securityKey(x.security)===key);
    if(d)start(d);else if(t)detail(t);
  }
  const factAttempts=new Set();
  let syncing=false,again=false;
  async function synchronize() {
    if(syncing){again=true;return;}
    if(issue||!secData||!doc.theses.length)return;
    syncing=true;
    const beforeId=reading&&thesisFor(reading.security)?.latest.id;
    try {
      drawList();
      const observations=[];
      for(const t of doc.theses) {
        const sec=t.security,row=companyIndex.get(sec.symbol);
        if(!row||!C.sameSecurity(sec,C.instrument(row)))continue;
        let facts=MPCompany.cachedFacts(row);
        const rules=t.versions.at(-1).content.rules;
        const needsDetail=rules.some(r=>financialRule(r)&&typeof C.metrics[r.metric][3]!=='number');
        const signature=C.securityKey(sec)+'|'+row.periodEnd+'|'+row.updatedAt;
        if(needsDetail && !document.hidden && row.cik && row.periodEnd && !factAttempts.has(signature) &&
          !(facts?.cik && facts.updatedAt===row.updatedAt) && MPCompany.thesisContext()?.row.symbol!==sec.symbol) {
          factAttempts.add(signature);
          try{facts=await MPCompany.loadThesisFacts(row);}catch{/* An unavailable annual detail cannot validate a hypothesis. */}
        }
        observations.push(C.financialSnapshot(sec,row,facts));
      }
      if(observations.length)await change(d=>observations.reduce((doc,f)=>C.updateLatest(doc,f),d));
      if(reading&&dialog.open&&(beforeId!==thesisFor(reading.security)?.latest.id||displayedIssuerChange!==issuerChanged(reading.security))){const expanded=$('thesis-history')?.open;drawDetail();if(expanded&&$('thesis-history'))$('thesis-history').open=true;}
    } catch(e){$('conviction-state').hidden=false;$('conviction-state').textContent=draftError(e);}
    finally{syncing=false;if(again){again=false;queueMicrotask(synchronize);}}
  }
  async function refreshCatalog() {
    refreshing=true;refreshNote='';factAttempts.clear();drawList();
    try {
      const loaded=await loadSEC();
      refreshNote=loaded?'Catalogue consulté. '+$('research-status').textContent:'Catalogue indisponible. Les dernières observations enregistrées restent visibles.';
    } catch { refreshNote='Impossible de consulter le catalogue. Réessaie plus tard.'; }
    finally {refreshing=false;drawList();}
  }
  document.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b)return;
    if(b.dataset.convictionView){view=b.dataset.convictionView;drawList();if(view==='watch')drawFavorites();}
    if(b.dataset.thesisId)detail(doc.theses.find(t=>t.id===b.dataset.thesisId));
    if(b.dataset.thesisDraft){const d=retained.get(b.dataset.thesisDraft)?.draft||doc.drafts.find(d=>d.id===b.dataset.thesisDraft);if(d)start(d);}
    if(b.id==='thesis-refresh'&&!refreshing)refreshCatalog();
  });
  document.addEventListener('mp-tab',e=>{if(e.detail==='favorites'){drawList();if(doc.theses.length&&!secData)loadSEC();}});
  for(const name of ['mp-catalog','mp-analysis'])document.addEventListener(name,synchronize);
  document.addEventListener('mp-calendar',()=>{if(reading&&dialog.open)drawDetail();});
  document.addEventListener('mp-private-restored',()=>{editor=null;reading=null;if(dialog.open)dialog.close();load();drawList();synchronize();});
  window.addEventListener('beforeunload',event=>{
    if(outstandingWrites||retained.size){event.preventDefault();event.returnValue='';}
  });
  window.addEventListener('storage',e=>{if(e.key===P.KEY){load();drawList();if(reading&&dialog.open)drawDetail();}});
  window.MPConvictionUI={review:sec=>{const t=thesisFor(sec);if(t&&!issue)revision(t);else notifyUser('Thèse indisponible sur cet appareil.');},has:row=>!!thesisFor(C.instrument(row)),fromCompany,reference,setReference,reopen};
  drawList();
  if(doc.theses.length&&!issue&&!document.hidden)loadSEC();
})();
