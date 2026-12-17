/* The Radar reads the existing catalogue and caches. Only loadSEC can make a network request here. */
(function(){
  'use strict';
  const R=MPRadar,C=MPConvictions,P=MPPrivate;
  let data=R.empty(),filter='recent',limit=15,loading=false,error='',notice='',timer=null,catalogAt=0;
  const labels={held:'En portefeuille',follow:'Suivi',strategy:'Quality Growth'};
  const filters={recent:'Changements récents',unread:'Événements non lus',history:'Historique',hidden:'Événements masqués',
    opportunity:'À étudier',review:'À revoir',calendar:'Résultats à venir'};
  const date=d=>MP.validDate(d)?new Date(d+'T12:00:00').toLocaleDateString('fr-FR',{day:'numeric',month:'short',year:'numeric'}):'—';
  const key=C.securityKey;
  function read(){
    try{data=P.readRadar();error='';}
    catch{error='Historique du Radar illisible. La copie locale est conservée.';}
  }
  function headline(msg){const el=$('radar-state');el.hidden=!msg;el.textContent=msg;}
  function problem(e){
    error=e?.name==='QuotaExceededError'?'Stockage plein. Le dernier suivi est conservé. Exporte ta sauvegarde dans Réglages.':
      'Suivi suspendu. Les données existantes sont protégées. Vérifie la sauvegarde dans Réglages.';
    headline(error);
  }
  function collect(existing,now){
    const positions=new Set(portfolioSymbols()),follow=new Set(watchSymbols()),personal=P.read(),analysis=P.readAnalysis()||P.emptyAnalysis();
    const theses=new Map(personal.theses.filter(t=>!['closed','archived'].includes(t.versions.at(-1).content.status)).map(t=>[key(t.security),t]));
    const dates=new Map(),today=MP.localISO(new Date(now));
    for(const event of mergedEvents('all')){
      if(event.date>=today&&!dates.has(event.symbol))dates.set(event.symbol,{date:event.date,status:event.status,source:event.source,hour:event.hour||''});
    }
    const last=new Map(existing.baselines.map(b=>[b.security.symbol,b]));
    const symbols=new Set([...follow,...Object.keys(analysis.companies)]);
    for(const t of theses.values())symbols.add(t.security.symbol);
    const active=MPStrategies.active(P.readStrategies(),analysis.threshold);
    const standard=active.id==='quality-growth';
    // Compare even an issuer that has just left the 5/6 group.
    if(standard)for(const b of last.values())if(b.scope==='strategy'&&R.quality(b)>=5)symbols.add(b.security.symbol);
    if(standard)for(const row of prepared)if(row.known===6&&row.score>=5)symbols.add(row.symbol);
    const open=MPCompany.thesisContext();
    if(open)symbols.add(open.row.symbol);
    const items=[],suspended=[];
    for(const symbol of symbols){
      const row=companyIndex.get(symbol),previous=last.get(symbol);
      let sec;
      try{if(row?.cik)sec=C.instrument(row);}catch{ /* Unrecognised listing, keep its last reference. */ }
      const t=sec&&theses.get(key(sec)),version=t?.versions.at(-1);
      const changed=previous&&!C.sameSecurity(previous.security,sec);
      const boundElsewhere=personal.theses.some(x=>x.security.symbol===symbol&&!C.sameSecurity(x.security,sec));
      if(!sec?.cik||(!t&&(changed||boundElsewhere))){
        if(previous&&previous.scope!=='strategy')suspended.push({...previous,earnings:null});
        continue;
      }
      const saved=analysis.companies[symbol]?.scenarios?.central;
      const attached=version?.valuation?.scenarios.central;
      const central=saved?.confirmed?saved:attached?.confirmed?attached:saved;
      const tracked=positions.has(symbol)||follow.has(symbol)||!!t||!!saved?.confirmed;
      if(!tracked&&row.score<5&&!last.has(symbol)&&open?.row.symbol!==symbol)continue;
      const scope=positions.has(symbol)?'held':tracked?'follow':'strategy';
      const detail=MPCompany.cachedFacts(row);
      let financial=C.financialSnapshot(sec,row,detail,now);
      if(t&&!financial.hasDetail&&t.latest.hasDetail&&financial.periodEnd===t.latest.periodEnd&&
        financial.methodVersion===t.latest.methodVersion&&financial.currency===t.latest.currency&&financial.sourceAt===t.latest.sourceAt)financial=t.latest;
      items.push({security:sec,financial,split:!!(row.splitAfterPeriod||row.shareBasisRisk||detail?.splitAfterPeriod||detail?.shareBasisRisk),
        version,thesisId:t?.id,scope,central,threshold:analysis.threshold,quote:tracked?MPMarket.peek(symbol):null,
        earnings:tracked?dates.get(symbol):null});
    }
    const observations=[];
    let profile=null;
    if(!standard){
      const possible=active.criteria.reduce((n,r)=>n+(r.importance==='high'?2:1),0);
      profile={name:MPStrategyUI.label(active),versionId:active.versionId,possible};
      const priced=active.criteria.some(r=>['safety','pe','fcfYield','dividendYield'].includes(r.metric));
      const dcf=active.criteria.some(r=>r.metric==='safety');
      const scopes=new Map(items.map(item=>[item.security.symbol,item.scope]));
      for(const row of prepared){
        if(!row.cik||!row.periodEnd||!row.updatedAt)continue;
        const quote=priced?MPMarket.peek(row.symbol):null;
        if(priced&&!MPV.quoteUsable(quote,row.currency,now))continue;
        const result=MPStrategyUI.evaluate(active,row,priced?valuationFor(row):null,MPCompany.cachedFacts(row),quote);
        if(result.missing)continue;
        let security;
        try{security=C.instrument(row);}catch{continue;}
        observations.push({security,scope:scopes.get(row.symbol)||'strategy',periodEnd:row.periodEnd,sourceAt:Date.parse(row.updatedAt),
          currency:row.currency,methodVersion:row.version,quoteAt:quote?.at??null,
          reviewedAt:dcf?analysis.companies[row.symbol]?.scenarios.central?.reviewedAt??null:null,
          split:!!(row.splitAfterPeriod||row.shareBasisRisk),result});
      }
    }
    return {items,suspended,profile,observations};
  }
  function schedule(){
    clearTimeout(timer);
    timer=setTimeout(()=>{timer=null;scan();},70);
  }
  async function scan(){
    if(!secData||document.hidden||storageLocked)return;
    try{
      data=await P.locked(()=>P.mutateRadar(current=>{
        const at=Date.now();
        const {items,suspended,profile,observations}=collect(current,at);
        const next=R.updateSelection(R.scan(current,items,at),profile,observations,at);
        return {...next,baselines:next.baselines.concat(suspended)};
      }));
      error='';
    }catch(e){problem(e);}
    draw();
  }
  async function refresh(){
    if(loading||document.hidden||storageLocked)return;
    loading=true;notice='';draw();
    try{
      if(!await loadSEC())notice='Catalogue SEC indisponible. Dernières observations conservées.';
      else {notice='';clearTimeout(timer);await scan();}
    }catch{notice='Actualisation interrompue. Réessaie plus tard.';}
    finally{loading=false;draw();}
  }
  function connected(sec){
    const row=companyIndex.get(sec.symbol);
    if(!row)return false;
    try{return C.sameSecurity(sec,C.instrument(row));}catch{return false;}
  }
  function observationDates(e){
    if(e.fromPeriod&&e.toPeriod)return date(e.fromPeriod)+' → '+date(e.toPeriod);
    if(e.fromAt&&e.toAt&&Math.floor(e.fromAt/60000)===Math.floor(e.toAt/60000)){
      const clock=t=>new Date(t).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit',second:'2-digit'});
      return date(MP.localISO(new Date(e.toAt)))+' · '+clock(e.fromAt)+' → '+clock(e.toAt);
    }
    return [e.fromAt,e.toAt].filter(Boolean).map(seenDate).join(' → ');
  }
  function eventCard(e){
    const id=esc(e.id),hidden=e.state==='hidden',unread=e.state==='new';
    const value=x=>e.unit==='date'?date(x):R.format(x,e.unit);
    const dated=observationDates(e);
    const canReview=e.thesisId&&window.MPConvictionUI?.has(e.security);
    const dateOnly=e.type==='earnings';
    const current=dateOnly&&data.baselines.find(b=>C.sameSecurity(b.security,e.security)&&b.earnings?.date===e.to)?.earnings;
    const archivedDate=dateOnly&&(e.to<MP.localISO()||!current);
    const liveDate=current&&!archivedDate&&filter!=='history';
    const title=archivedDate?'Ancienne date de résultats':R.names[e.type];
    const explanation=liveDate?eventStatus(current)+' · '+eventTime(current)+'.':e.text;
    const text=dateOnly?(archivedDate?'Date annoncée à l’époque · ':'Publication prévue le ')+date(e.to)+'. '+explanation:e.text;
    return '<div class="radar-event" data-kind="'+esc(e.group)+'" data-event="'+id+'">'+
      '<div class="radar-title"><h3>'+(unread?'<i aria-label="Non lu"></i>':'')+esc(title)+'</h3></div>'+
      (dateOnly?'':'<div class="radar-change"><span>'+esc(value(e.from))+'</span><span aria-hidden="true">→</span><strong>'+esc(value(e.to))+'</strong></div>')+
      '<p>'+esc(text)+'</p>'+(dateOnly?'':'<small class="radar-threshold">'+esc(e.threshold)+'</small>')+
      '<details><summary>Détails et source</summary><small>'+esc(liveDate?current.source:e.source)+'</small><small>'+esc(dated)+'</small>'+
      '<small>Détecté le '+esc(seenDate(e.createdAt))+'</small><small>'+esc(e.strategy)+' · XNAS · CIK '+e.security.cik+'</small>'+
      (e.quality!==null?'<small>Qualité au relevé · '+e.quality+'/6</small>':'')+
      (dateOnly&&e.from&&e.from!==e.to?'<small>Date précédente · '+esc(date(e.from))+'</small>':'')+
      '<div class="radar-actions">'+(canReview&&connected(e.security)?'<button class="text-button" data-radar-action="open">Ouvrir la fiche</button>':'')+
      '<button class="text-button" data-radar-action="'+(hidden?'read':'hidden')+'">'+(hidden?'Réafficher':'Masquer')+'</button></div></details>'+
      (!hidden?'<div class="radar-actions">'+
        (canReview?'<button data-radar-action="review" class="secondary">Réexaminer ma thèse</button>':
        connected(e.security)?'<button data-radar-action="open" class="secondary">Voir la fiche</button>':'')+
        '<button class="text-button" data-radar-action="'+(unread?'read':'new')+'">'+(unread?'Marquer lu':'Marquer non lu')+'</button></div>':'')+'</div>';
  }
  function companyGroup(list){
    const e=list[0],sec=e.security;
    const sub=list.slice(1);
    return '<article class="radar-card" data-radar-company="'+esc(sec.symbol)+'">'+
      '<div class="radar-company"><strong>'+esc(sec.symbol)+'</strong><small>'+esc(e.strategyVersion?e.strategy:labels[e.scope])+'</small></div>'+
      '<small class="radar-name">'+esc(sec.name)+'</small>'+eventCard(e)+
      (sub.length?'<details class="radar-others"><summary>'+sub.length+(sub.length===1?' autre événement':' autres événements')+'</summary>'+
        sub.map(eventCard).join('')+'</details>':'')+'</article>';
  }
  function references(){
    const watched=data.baselines.filter(b=>b.scope!=='strategy');
    if(!watched.length)return '';
    return '<details id="radar-references" class="methodology"><summary>Mes références ('+watched.length+')</summary>'+
      watched.map(b=>{
        const p=b.price,sec=b.security;
        const quote=p?R.format(p.value,p.currency)+' · '+seenDate(p.at):'Cours Nasdaq à charger dans la fiche';
        const hints=[secData&&!connected(sec)?'Émetteur à vérifier · suivi suspendu':'',b.stale?'Comptes anciens':'',b.expired?'DCF à revoir':'',p&&!MPV.quoteUsable({price:p.value,currency:p.currency,at:p.at},p.currency)?'Dernier cours ancien':''].filter(Boolean);
        return '<div class="radar-ref"><div><strong>'+esc(sec.symbol)+'</strong> · '+labels[b.scope]+
          '<small>'+esc(quote)+'</small><small>Exercice · '+date(b.financial?.periodEnd)+'</small>'+
          (hints.length?'<small class="radar-warn">'+esc(hints.join(' · '))+'</small>':'')+'</div>'+
          (connected(sec)?'<button class="text-button" data-radar-symbol="'+esc(sec.symbol)+'">Fiche</button>':'')+'</div>';
      }).join('')+'</details>';
  }
  function draw(){
    const recent=R.recent(data),unread=recent.filter(e=>e.state==='new');
    $('radar-dot').hidden=!unread.length;
    if(activePage!=='radar')return;
    const groups={recent,unread,opportunity:unread.filter(e=>e.group==='opportunity'),review:unread.filter(e=>e.group==='review'),
      calendar:recent.filter(e=>e.group==='calendar').sort((a,b)=>a.to.localeCompare(b.to)),
      history:data.events.filter(e=>e.state!=='hidden').sort((a,b)=>b.createdAt-a.createdAt),hidden:data.events.filter(e=>e.state==='hidden')};
    for(const [id,k] of [['positive','opportunity'],['review','review'],['dates','calendar']]){
      $('radar-'+id).textContent=new Set(groups[k].map(e=>key(e.security))).size;
    }
    $('radar-refresh').disabled=loading||storageLocked;
    $('radar-refresh').setAttribute('aria-busy',String(loading));
    $('radar-updated').textContent=data.checkedAt?'Dernière vérification · '+seenDate(data.checkedAt):'En attente d’un premier relevé';
    const catalog=secData?.generatedAt;
    $('radar-coverage').textContent=data.baselines.length+' titres observés · Catalogue SEC '+(catalog?'du '+seenDate(catalog):'indisponible')+
      '. Le suivi inclut tes positions, tes favoris et tes thèses actives. '+
      (data.selection?data.selection.name+' · '+Object.keys(data.selection.rows).length+' évaluations complètes et comparables. Une nouvelle version repart sans alerte.':
        'Quality Growth suit aussi les entreprises à 5/6 ou 6/6.');
    headline(error||(storageLocked?'Stockage protégé.':loading?'Consultation des comptes publics…':notice));
    for(const b of $('radar').querySelectorAll('[data-radar-filter]'))b.setAttribute('aria-pressed',String(b.dataset.radarFilter===filter));
    const selected=groups[filter],byCompany=new Map();
    for(const e of selected){
      const k=key(e.security);
      if(!byCompany.has(k))byCompany.set(k,[]);
      byCompany.get(k).push(e);
    }
    const feed=$('radar-feed');
    const active=new Set([...feed.querySelectorAll('details[open]')].map(d=>d.id||d.closest('[data-event]')?.dataset.event||d.closest('article')?.dataset.radarCompany));
    const empty=filter==='recent'?
      '<div class="radar-empty">'+icon('radar')+'<h2>'+(data.checkedAt?'Aucun changement récent':'Commencer le suivi')+'</h2>'+
      '<p>Ajoute une entreprise à tes favoris ou crée une thèse dans Explorer. Le Radar comparera les prochains relevés à tes références.</p><button class="secondary" data-go="screener">Ouvrir Explorer</button></div>':
      '<p class="radar-empty">'+(filter==='calendar'?'Aucune publication connue dans les 30 jours. Consulte le calendrier pour charger les dates.':'Aucun événement dans cette vue.')+'</p>';
    const html='<div class="section-label"><h2>'+filters[filter]+'</h2><small>'+selected.length+(selected.length===1?' événement':' événements')+'</small></div>'+
      (selected.length?[...byCompany.values()].slice(0,limit).map(companyGroup).join(''):empty)+(filter==='recent'?references():'');
    if(feed.dataset.view!==filter||html!==previousHTML){
      feed.innerHTML=html;feed.dataset.view=filter;previousHTML=html;
      for(const d of feed.querySelectorAll('details'))d.open=active.has(d.id||d.closest('[data-event]')?.dataset.event||d.closest('article')?.dataset.radarCompany);
    }
    $('radar-more').hidden=byCompany.size<=limit;
  }
  let previousHTML='';
  $('radar-refresh').onclick=refresh;
  $('radar-more').onclick=()=>{limit+=15;draw();};
  $('radar').addEventListener('click',async e=>{
    const button=e.target.closest('button');
    if(!button)return;
    const k=button.dataset.radarFilter,action=button.dataset.radarAction;
    if(k){filter=filter===k?'recent':k;limit=15;draw();return;}
    if(button.dataset.radarSymbol){
      const b=data.baselines.find(b=>b.security.symbol===button.dataset.radarSymbol);
      if(b&&connected(b.security))showCompany(b.security.symbol);
      return;
    }
    if(!action)return;
    const item=data.events.find(x=>x.id===button.closest('[data-event]')?.dataset.event);
    if(!item)return;
    if(action==='review'){MPConvictionUI.review(item.security);return;}
    if(action==='open'){if(connected(item.security))showCompany(item.security.symbol);return;}
    try{
      data=await P.locked(()=>P.mutateRadar(doc=>R.mark(doc,item.id,action)));
      error='';draw();
    }catch(ex){problem(ex);}
  });
  function resume(){
    if(document.hidden)return;
    let relevant=activePage==='radar'||watchSymbols().size||data.baselines.length;
    if(!relevant&&!secData)try{relevant=Object.keys(P.readAnalysis()?.companies||{}).length>0;}catch{ /* The protected store reports its own error. */ }
    if(relevant&&(!secData||Date.now()-catalogAt>6*3600000))refresh();
    else if(secData)schedule();
  }
  document.addEventListener('mp-catalog',()=>{catalogAt=Date.now();});
  document.addEventListener('mp-tab',e=>{if(e.detail==='radar'){draw();resume();}});
  for(const name of ['mp-catalog','mp-strategy','mp-company-open','mp-analysis','mp-thesis-saved','mp-watch','mp-portfolio','mp-calendar']){
    document.addEventListener(name,()=>{if(secData)schedule();else if(name==='mp-watch'||name==='mp-portfolio')resume();});
  }
  document.addEventListener('mp-private-restored',()=>{read();draw();resume();});
  document.addEventListener('visibilitychange',resume);
  window.addEventListener('storage',e=>{if(e.key===P.RADAR){read();draw();}});
  window.MPRadarView={refresh};
  read();draw();resume();
})();
