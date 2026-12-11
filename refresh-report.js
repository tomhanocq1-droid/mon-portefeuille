/* A local view of the portfolio refresh. Opening it never requests a quote. */
(() => {
  const panel=$('refresh-dialog'), button=$('refresh-detail');
  const shortTime=timestamp=>new Date(timestamp).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit',second:'2-digit'});
  const reasons={
    missing:'Symbole de cotation manquant.',
    symbol:'Symbole non reconnu par Twelve Data.',
    price:'Aucun cours fourni pour ce symbole.',
    access:'Le fournisseur ne donne pas accès à ce cours avec ta clé.',
    auth:'La clé de cotation a été refusée.',
    quota:'Le fournisseur a limité les demandes.',
    dailyQuota:'Le budget quotidien de cotations de l’application est atteint.',
    batch:'En attente du prochain lot de cotations.',
    network:'Connexion interrompue au dernier essai.',
    timeout:'Le dernier appel a dépassé le délai d’attente.',
    source:'La source n’a pas fourni de réponse exploitable.',
    key:'Clé de cotation à renseigner dans Réglages.',
    waiting:'En attente d’un appel.',
    paused:'En attente de la reprise.',
    running:'Demande en cours…'
  };
  const editLabels={missing:'Renseigner le symbole',symbol:'Vérifier le symbole',price:'Vérifier le symbole',fx:'Vérifier la devise'};
  let previousTrades, positions=[], wake;
  function setText(id,text) {
    const element=$(id);
    if (element.textContent!==text) element.textContent=text;
  }
  function currentPositions() {
    if (previousTrades!==s.trades) {
      positions=Object.values(calc().p).filter(p=>p.q>1e-8);
      previousTrades=s.trades;
    }
    return positions;
  }
  function rowFor(position,sweep,now,run) {
    const {id}=position, asset=s.assets[id]||{};
    const received=sweep && hasSweepReceipt(sweep,id,asset,now);
    let code='waiting';
    if (received) code='received';
    else if (!asset.symbol) code='missing';
    else if (!s.key) code='key';
    else if (run?.current===id) code='running';
    else if (sweep?.issues && Object.hasOwn(sweep.issues,id)) code=sweep.issues[id];
    else if (run?.stop) code='paused';
    const reason=code==='received'?'Reçu à '+shortTime(asset.updatedAt)+' · '+euro(asset.price)+' par titre'
      :code==='fx'?'Taux '+(asset.currency||'EUR')+'/EUR indisponible. Le cours en euros attend la conversion.'
      :reasons[code]||reasons.waiting;
    return {id,name:position.name||asset.symbol||id,symbol:asset.symbol||'',code,reason};
  }
  function entry(row) {
    const edit=Object.hasOwn(editLabels,row.code)?editLabels[row.code]:'';
    return '<div class="refresh-entry"><strong>'+esc(row.name)+'</strong>'+
      (row.symbol && row.symbol!==row.name?'<small>'+esc(row.symbol)+'</small>':'')+
      '<span class="'+(row.code==='received'?'':'reason')+'">'+esc(row.reason)+'</span>'+
      (edit?'<button class="text-button" data-edit="'+esc(row.id)+'" aria-label="'+esc(edit+' · '+row.name)+'">'+edit+'</button>':'')+'</div>';
  }
  function updateList(id,html) {
    const list=$(id);
    // Keep an action under the finger or keyboard focus while another position updates.
    if (list._lastMarkup===html) return;
    const focused=list.contains(document.activeElement)?document.activeElement.dataset.edit:null;
    list.innerHTML=html;
    list._lastMarkup=html;
    if (focused && panel.open) Array.from(list.querySelectorAll('[data-edit]')).find(el=>el.dataset.edit===focused)?.focus({preventScroll:true});
  }
  function instructions(run,now,missingKey) {
    if (missingKey) return 'Ajoute ta clé Twelve Data pour recevoir les cours.';
    switch (run?.stop) {
      case 'storage': return 'Échec de l’enregistrement sur cet appareil. Exporte une sauvegarde dans Réglages.';
      case 'auth': return 'Vérifie la clé Twelve Data enregistrée dans Réglages.';
      case 'network': return 'Vérifie ta connexion puis reprends l’actualisation.';
      case 'timeout': return 'Le fournisseur a mis trop de temps à répondre. Tu peux reprendre l’actualisation.';
      case 'cancelled': return 'Actualisation arrêtée. Tu peux reprendre les cours manquants.';
      case 'quota': return run.retryAt>now?'Quota du fournisseur atteint. Tu peux réessayer à partir de '+shortTime(run.retryAt)+'.':'Le quota a été atteint au dernier essai. Tu peux réessayer.';
      case 'dailyQuota': return run.retryAt>now?'Budget quotidien atteint. Reprise possible le '+seenDate(run.retryAt)+'.':'Le budget quotidien a été renouvelé. Tu peux reprendre.';
      case 'source': return 'Le fournisseur est indisponible. Réessaie plus tard.';
      default: return '';
    }
  }
  function draw() {
    clearTimeout(wake);
    const now=Date.now(), held=currentPositions(), run=refreshRun;
    const visible=held.length>0 || Boolean(run) || storageLocked;
    button.hidden=!visible;
    if (!visible) return;
    let sweep=run?.sweep||s.chartPriceSweep;
    if (!(Number.isFinite(sweep?.startedAt) && sweep.startedAt<=now && now-sweep.startedAt<=SWEEP_MAX_AGE)) sweep=null;
    const rows=held.map(p=>rowFor(p,sweep,now,run));
    const received=rows.filter(row=>row.code==='received'), missing=rows.filter(row=>row.code!=='received');
    const count=received.length, total=rows.length;
    const latest=s.snapshots.at(-1), previous=s.snapshots.at(-2);
    const complete=total>0 && count===total && run?.phase==='complete' && Boolean(latest);
    const unchangedSincePoint=complete && previous && euro(previous.value)===euro(latest.value);
    const noKey=!s.key && total>0;
    const advice=instructions(run,now,noKey);
    const summary=storageLocked?'Données locales protégées':!total?'Aucune position ouverte':
      count+' cours sur '+total+(count>1?' reçus':' reçu');
    let note;
    if (storageLocked) note='Consulte le message de récupération en haut de l’accueil.';
    else if (!total) note='Aucun cours à actualiser.';
    else if (run?.phase==='running') note=[run.step,run.live].filter(Boolean).join(' · ')||'Préparation des cotations…';
    else if (complete) note=unchangedSincePoint?'Point enregistré · même valeur que le relevé précédent.':'Nouveau point enregistré dans la courbe.';
    else if (advice) note=advice;
    else if (missing.length===1 && missing[0].code!=='waiting') note=missing[0].name+' · '+missing[0].reason;
    else if (!missing.length) note='Actualise les cours pour enregistrer le prochain point.';
    else note='La courbe attend '+(missing.length===1?'le dernier cours.':'les '+missing.length+' cours manquants.');

    setText('refresh-count',summary);
    setText('status',note);
    button.dataset.complete=String(complete);
    $('refresh-fill').style.width=(total?100*count/total:0)+'%';
    if (panel.open) {
      setText('refresh-dialog-count',summary);
      const {known,value}=pricedPositions(held,s.assets);
      const comparable=known.length>0 && known.length===run?.initial?.count;
      const partial=known.length<total;
      let amount='';
      if (total && !known.length) amount='Le montant attend un premier cours en euros.';
      else if (total && run?.savedPrices>0 && comparable) {
        const label=partial?'Le montant partiel':'Le montant affiché';
        amount=euro(run.initial.value)===euro(value)?label+' reste à '+euro(value)+', comme au début de cette actualisation.'
          :label+' est passé de '+euro(run.initial.value)+' à '+euro(value)+' pendant cette actualisation.';
      } else if (total && run?.phase==='partial' && !run.savedPrices) {
        amount='Le montant affiché utilise les cours déjà connus. Aucun nouveau cours en euros n’a été enregistré pendant cet essai.';
      } else if (total) {
        amount=complete?'Tous les titres sont valorisés avec les cours reçus en euros.':'Le montant utilise le dernier cours connu de chaque position.';
      }
      if (known.length && partial) amount+=' Il couvre '+known.length+' position'+(known.length>1?'s':'')+' sur '+total+'.';
      setText('refresh-amount',amount);
      setText('refresh-observation',!total?'':complete?(unchangedSincePoint?'Un nouveau point a été enregistré. La valeur des titres est identique au relevé précédent, au centime près.':'Un nouveau point a été enregistré avec les cours reçus.')
        :'Le prochain point de la courbe attend un cours pour chaque titre et, si nécessaire, son taux de change en euros.');
      setText('refresh-last',latest?'Dernier relevé de la courbe · '+seenDate(latest.t)+' · '+euro(latest.value):'Aucun relevé dans la courbe pour le moment.');
      const batchHint=missing.some(row=>row.code==='batch')?'Les titres restants passent dans le prochain lot pour respecter le quota gratuit.':'';
      const hint=advice||(run?.phase==='running'?'':batchHint);
      setText('refresh-instruction',hint);
      $('refresh-instruction').hidden=!hint;
      setText('refresh-settings',run?.stop==='storage'?'Ouvrir les sauvegardes':'Ouvrir les réglages de cotation');
      $('refresh-settings').hidden=!(noKey || run?.stop==='auth' || run?.stop==='storage');
      $('refresh-retry').hidden=busy || noKey || storageLocked || !missing.some(row=>row.code!=='missing') || run?.stop==='auth' || run?.stop==='storage' || run?.retryAt>now;
      updateList('refresh-missing',missing.length?'<h3>Positions en attente</h3>'+missing.map(entry).join(''):'');
      $('refresh-received').hidden=!count;
      setText('refresh-received-count',count+' position'+(count>1?'s actualisées':' actualisée'));
      updateList('refresh-received-list',received.map(entry).join(''));
    }
    // Refresh local labels when the provider pause or the six-hour collection window expires.
    const nextWake=Math.min(...[sweep?sweep.startedAt+SWEEP_MAX_AGE+1:0,run?.retryAt].filter(t=>t>now));
    if (Number.isFinite(nextWake)) wake=setTimeout(draw,nextWake-now);
  }
  button.onclick=()=>{openSheet('refresh-dialog');draw();};
  $('refresh-retry').addEventListener('click',()=>refresh());
  $('refresh-settings').addEventListener('click',()=>{
    history.replaceState({mpPage:'settings'},'');
    panel.close();
    displayPage('settings',true);
    if(refreshRun?.stop==='storage') $('backup').scrollIntoView({block:'center'});
    else $('api').scrollIntoView({block:'center'});
  });
  for (const event of ['mp-refresh','mp-portfolio','mp-keys']) document.addEventListener(event,draw);
  window.addEventListener('popstate',draw);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)draw();});
  draw();
})();
