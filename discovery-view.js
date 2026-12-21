/* Public daily reports and private overlays stay in separate stores. */
(function(){
  'use strict';
  const D=MPDiscovery,F=MPResearchPerformance,finite=MP.finite;
  const base=SEC_DATA_BASE.replace(/sec\/$/,'discovery/'),STORE='mp-research-marks-v7',CACHE='mp-public-discovery-v7';
  const date=d=>MP.validDate(d)?new Date(d+'T12:00:00Z').toLocaleDateString('fr-FR',{day:'numeric',month:'short',year:'numeric'}):'—';
  const time=t=>new Date(t).toLocaleString('fr-FR',{timeZone:'Europe/Paris',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
  const fmt=(n,d=1)=>finite(n)?n.toLocaleString('fr-FR',{maximumFractionDigits:d}):'—';
  const pct=n=>finite(n)?fmt(n*100)+' %':'—';
  const dollars=n=>finite(n)?fmt(n,2)+' $':'—';
  const money=n=>finite(n)?Math.abs(n)>=1e9?fmt(n/1e9,2)+' Md$':fmt(n/1e6,1)+' M$':'—';
  const multiple=n=>finite(n)?fmt(n,2)+'×':'—';
  const item=(name,value)=>'<div><small>'+esc(name)+'</small><strong>'+esc(value)+'</strong></div>';
  const list=a=>'<ul>'+a.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>';
  const button=(day,label='Voir l’analyse complète')=>'<button class="d-open" data-report="'+day+'">'+esc(label)+'<span aria-hidden="true">→</span></button>';
  const title=(name,hint)=>'<div class="d-section"><h2>'+esc(name)+'</h2><small>'+esc(hint||'')+'</small></div>';
  const blank=(name,hint)=>'<section class="d-empty"><h2>'+esc(name)+'</h2><p>'+esc(hint)+'</p></section>';
  const personal=x=>companyIndex.get(x.symbol)?.cik===x.cik;
  const quote=x=>{
    const row=companyIndex.get(x.symbol);
    if(row?.splitAfterPeriod||row?.shareBasisRisk)return null;
    const q=MPMarket.peek(x.symbol);
    return personal(x)&&q?.symbol===x.symbol&&MPV.quoteUsable(q,'USD')?q:null;
  };
  const id=x=>x.symbol+':'+x.cik;
  let index=null,busy=false,lastAttempt=0,quoteMessage='',priceTask=null,reportToken=0,horizon=30,historyLimit=30;
  let marks=F.empty(),marksIssue='',failed=false;
  function loadMarks(){
    try{const raw=localStorage.getItem(STORE);marks=raw?F.validate(JSON.parse(raw)):F.empty();marksIssue='';}
    catch{marksIssue='Historique des cours protégé. Impossible de lire la copie locale.';}
  }
  async function remember(x,q){
    if(!index||storageLocked||!q||!personal(x))return;
    try{
      await MPPrivate.locked(()=>{
        loadMarks();if(marksIssue)return;
        const next=F.observe(marks,index,q,companyIndex.get(x.symbol));
        if(next!==marks){localStorage.setItem(STORE,JSON.stringify(next));marks=next;}
      });
    }catch{marksIssue='Enregistrement local des cours indisponible. Les analyses publiques sont conservées.';}
  }
  function status(){
    const stale=index?.latest.day!==D.date(Date.now()),el=$('d-status');
    el.textContent=busy?'Actualisation du rapport…':!index?'':failed?'Réseau ou rapport indisponible. Dernière analyse conservée du '+date(index.latest.day)+'.':
      stale?'Dernière analyse disponible du '+date(index.latest.day)+'. Aucune nouvelle publication reçue aujourd’hui.':'';
    el.hidden=!el.textContent;
    $('d-refresh').disabled=busy;
    $('d-refresh').setAttribute('aria-busy',String(busy));
  }
  const compactCounts=r=>'<div class="d-counts">'+item('Examinées',fmt(r.counts.examined,0))+item('Présélection',fmt(r.counts.screened,0))+item('Admissibles',fmt(r.counts.qualified,0))+'</div>'+
    '<small class="d-provenance">'+fmt(r.counts.total,0)+' titres au catalogue · Analyse du '+esc(time(r.createdAt))+' à Paris</small>';
  function marketBlock(x){
    const q=quote(x),v=x.scenarios[1]?.perShare;
    if(!q)return '<small class="d-no-price">'+esc(quoteMessage||'Cours indisponible · valorisation à vérifier')+'</small>';
    const cap=q.price*x.annual[0].outstanding;
    return '<div class="d-market">'+item('Cours · '+time(q.at),dollars(q.price))+item('Capitalisation estimée',money(cap))+
      item('Écart au DCF indicatif',pct(MPV.comparison(v,q.price).upside))+'</div><small>Twelve Data · cours local en USD</small>';
  }
  function ring(x){
    return '<div class="d-ring" role="img" aria-label="Score de recherche '+fmt(x.score)+' sur 100"><svg viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="37"/><circle cx="42" cy="42" r="37" pathLength="100" stroke-dasharray="'+x.score+' 100"/></svg><strong>'+fmt(x.score)+'</strong><span>sur 100</span></div>';
  }
  function drawToday(){
    status();
    const el=$('d-body');
    if(!index){
      if(!busy)el.innerHTML=blank('Analyse indisponible','Le dernier rapport n’a pas pu être chargé. Tes données personnelles restent sur cet appareil.')+'<button class="wide" data-retry>Réessayer</button>';
      return;
    }
    const r=index.latest,x=r.selection,today=r.day===D.date(Date.now());
    $('d-date').textContent=new Date(r.day+'T12:00:00Z').toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'});
    if(!x){
      el.innerHTML=blank('Aucune nouvelle sélection',r.reason||'Aucune opportunité suffisamment convaincante pour cette analyse.')+compactCounts(r)+
        '<button class="secondary wide" data-go="archive">Voir les analyses précédentes</button>';return;
    }
    const main=x.checks.slice(0,6),count=main.filter(v=>v!==null).length;
    el.innerHTML='<section class="d-hero"><div class="d-top"><span>'+(today?'Entreprise du jour':'Dernière sélection')+'</span><span class="d-tag">'+esc(x.category)+'</span></div>'+
      '<div class="d-identity"><div><h2>'+esc(x.name)+'</h2><p>'+esc(x.symbol)+' · Nasdaq</p></div>'+ring(x)+'</div>'+
      '<div class="d-hero-stats">'+item('CA · 5 ans',pct(x.numbers[0]))+item('FCF · 5 ans',pct(x.numbers[1]))+item('ROCE moyen',pct(x.numbers[2]))+'</div>'+
      '<small>Croissances annualisées · clôture du '+date(x.periodEnd)+'</small>'+button(r.day)+'</section>'+compactCounts(r)+
      '<section class="d-reasons">'+title('Pourquoi ce choix',main.filter(Boolean).length+' sur 6'+(count<6?' · '+(6-count)+' N/D':''))+'<p>'+esc(x.reason)+'</p>'+
      (x.scope?'<small>'+esc(x.scope)+'</small>':'')+
      '<div class="d-point d-up"><h3>Points forts</h3>'+list(x.strengths)+'</div><div class="d-point d-down"><h3>Points de vigilance</h3>'+list(x.risks)+'</div></section>'+
      '<section>'+title('Valorisation','Indicative')+'<div id="d-market">'+marketBlock(x)+'</div>'+
      '<p>La note mesure l’intérêt du dossier. Elle ne prédit ni le cours ni le rendement.</p>'+button(r.day,'Détail et scénarios DCF')+'</section>'+
      '<button class="secondary wide" data-go="screener">Recherche avancée</button>';
  }
  function stateText(){
    if(!index)return busy?'Chargement des analyses…':'Aucun rapport accessible. Réessaie dans Découverte.';
    return failed||index.latest.day!==D.date(Date.now())?'Dernier rapport disponible · '+date(index.latest.day):'';
  }
  function eventCard(e){
    return '<article class="d-event"><small>'+esc(e.symbol)+' · '+date(e.day)+'</small><strong>'+esc(e.title)+'</strong><p>'+esc(e.note)+'</p>'+
      '<button class="text-button" data-report="'+e.day+'">Comparer les données</button></article>';
  }
  function valueReview(){
    // Only re-evaluate existing personal positions in the analysis cache. No API fan-out.
    const matches=[];
    let analysis;
    try{analysis=MPPrivate.readAnalysis();}catch{return '';}
    if(!analysis)return '';
    for(const [symbol,record] of Object.entries(analysis.companies)){
      const row=companyIndex.get(symbol);
      if(!row||!record.scenarios?.central?.confirmed)continue;
      const d=MPCompany.cachedFacts(row),q=quote(row);
      if(!q||D.coherence(row,d,Date.now()))continue;
      const rank=D.rank(row,d,Date.now(),{quote:q,central:record.scenarios.central,threshold:analysis.threshold});
      const match=rank.families.find(x=>x.category==='Value'&&x.score>=D.threshold);
      if(match)matches.push('<button class="text-button" data-facts="'+esc(symbol)+'" data-issuer="'+row.cik+'">'+esc(symbol)+' · '+fmt(match.score)+'/100</button>');
    }
    return '<section>'+title('Value','Sur cet appareil')+(matches.join('')||'<p>Aucun dossier vérifiable avec les cours et DCF personnels actuels.</p>')+
      '<small>Relecture des analyses disponibles. Une décote peut accompagner une activité en déclin. Vérifie les résultats avant toute décision.</small></section>';
  }
  function drawWatch(){
    const el=$('d-watch'),note=stateText();
    if(!index){el.innerHTML=blank('Suivi automatique',note);return;}
    const rich=[],movements=[];
    const companies=index.watch.map(x=>{
      const q=quote(x),initial=marks.items.find(y=>id(y)===id(x));
      const change=q&&initial&&q.at>initial.start.at?D.variation(q.price,initial.start.price):null;
      if(finite(change)&&Math.abs(change)>=.07&&!companyIndex.get(x.symbol)?.splitDetected)movements.push(x.symbol+' · '+pct(change)+' depuis le cours de référence du '+date(initial.day));
      if(q&&x.central>0&&q.price>x.central*1.20&&x.checks.slice(0,6).filter(Boolean).length>=5)
        rich.push(x.symbol+' · '+dollars(q.price)+' contre '+dollars(x.central)+' simulés');
      const current=x.checked===index.latest.day;
      const n=x.checks.slice(0,6).filter(v=>v===true).length,missing=x.checks.slice(0,6).filter(v=>v===null).length;
      return '<div class="d-watched"><button data-report="'+x.first+'"><span><strong>'+esc(x.symbol)+'</strong><small>'+esc(x.name)+'</small></span><b>'+n+'/6 ›</b></button>'+
        '<small>'+(current?'Suivi depuis le '+date(x.first):'Suivi en attente · dernier relevé du '+date(x.checked))+' · '+(q?dollars(q.price)+' le '+time(q.at):'Cours non disponible')+(missing?' · '+missing+(missing===1?' critère inconnu':' critères inconnus'):'')+'</small>'+
        '<button class="text-button" data-facts="'+esc(x.symbol)+'" data-issuer="'+x.cik+'">Fiche actuelle</button></div>';
    }).join('');
    el.innerHTML=(note?'<p>'+esc(note)+'</p>':'')+'<section>'+title('Entreprises suivies',index.watch.length+(index.watch.length>1?' titres':' titre'))+(companies||'<p>La première sélection apparaîtra ici.</p>')+
      '<small>Liste de recherche distincte de tes positions et favoris. Les notes sur 6 portent sur les fondamentaux.</small></section>'+
      (movements.length?'<section><h2>Variation d’au moins 7 %</h2>'+list(movements)+'</section>':'')+
      '<section>'+title('Changements récents','Comptes SEC')+(index.events.slice(0,30).map(eventCard).join('')||'<p>Aucun changement détecté depuis le premier relevé.</p>')+'</section>'+
      '<section><h2>Qualité à prix élevé</h2>'+(rich.length?list(rich):'<p>Aucun dossier identifiable avec les cours disponibles.</p>')+
      '<small>Au moins cinq critères validés et cours supérieur de plus de 20 % au DCF central indicatif. Comparaison limitée aux cours récents présents sur cet appareil.</small></section>'+
      valueReview()+'<button class="secondary wide" data-go="radar">Ouvrir mon Radar personnel</button>';
  }
  function drawHistory(){
    const el=$('d-history');
    if(!index){el.innerHTML=blank('Archives',stateText());return;}
    const stats=F.statistics(marks,index,horizon);
    const dates=[...index.days].reverse();
    el.innerHTML='<section>'+title('Bilan théorique',stats.total+' sélection'+(stats.total===1?'':'s'))+
      '<div class="d-periods">'+F.horizons.map(h=>'<button data-horizon="'+h+'" aria-pressed="'+(h===horizon)+'">'+h+' j</button>').join('')+'</div>'+
      (stats.mature?'<p>Performances mesurées · '+stats.available+' sur '+stats.mature+'</p>':'')+
      (stats.available?'<div class="d-counts">'+item('En hausse',pct(stats.positive))+item('Moyenne',pct(stats.average))+item('Médiane',pct(stats.median))+'</div>'+
        '<p>Meilleure · '+esc(stats.best.symbol)+' '+pct(stats.best.change)+'<br>Moins bonne · '+esc(stats.worst.symbol)+' '+pct(stats.worst.change)+'</p>'+
        Object.entries(stats.byCategory).filter(([,n])=>finite(n)).map(([k,n])=>item(k,pct(n))).join(''):
        '<p>'+(stats.mature?'Cours de référence ou de fin manquants.':'La première période complète reste à venir.')+'</p>')+
      '<details><summary>Conventions et limites</summary><p>Cours observés sur cet appareil, en USD, hors frais et dividendes. Référence disponible à la publication, conservée le jour même. Un cours manquant à l’échéance reste absent. Les fractionnements connus bloquent la comparaison.</p><p>Nasdaq-100 indisponible avec les droits de diffusion vérifiés.</p></details></section>'+
      (marksIssue?'<p>'+esc(marksIssue)+'</p>':'')+(stateText()?'<p>'+esc(stateText())+'</p>':'')+
      title('Toutes les analyses',dates.length+(dates.length>1?' jours':' jour'))+
      dates.slice(0,historyLimit).map(d=>{
        const pick=d.selection,res=stats.results.find(r=>r.day===d.day),ref=pick&&marks.items.find(a=>a.day===d.day&&id(a)===id(pick));
        return '<button class="d-archive" data-report="'+d.day+'"><span><small>'+date(d.day)+'</small><strong>'+esc(pick?.name||'Sans sélection')+'</strong><small>'+
          esc(pick?pick.symbol+' · '+pick.category+' · '+d.method:d.method)+'</small>'+(pick?'<small>Référence · '+(ref?dollars(ref.start.price):'indisponible')+(res?' · '+pct(res.change):'')+'</small>':'')+
          '</span><b>'+(pick?fmt(pick.score)+'/100':'')+' ›</b></button>';
      }).join('')+(dates.length>historyLimit?'<button class="secondary wide" data-older>Voir la suite</button>':'');
  }
  function drawResults(){
    const events=index?.events.filter(e=>['annual','quarter'].includes(e.type))||[];
    $('d-calendar').innerHTML=activePage==='agenda'?'<details class="d-filings"><summary>Dernières publications analysées · '+events.length+'</summary>'+
      (events.slice(0,30).map(eventCard).join('')||'<p>La première mise à jour comparable apparaîtra ici.</p>')+'</details>':'';
  }
  function changes(r){
    return r.updates.map(u=>{
      const a=u.before,b=u.after;
      const quarterly=u.events.some(x=>x.type==='quarter'),q=quarterly?b.quarter:null;
      const previous=q?q.prior:a,current=q?q.current:b;
      const metric=(label,k,format)=>'<tr><th>'+label+'</th><td>'+format(previous?.[k])+'</td><td>'+format(current[k])+'</td></tr>';
      return '<section>'+title(b.symbol,quarterly?'10-Q':'Exercice')+list(u.events.map(e=>e.title+' · '+e.note))+
        '<table><thead><tr><th>USD</th><th>'+date(q?previous?.end:a.periodEnd)+'</th><th>'+date(current.end||b.periodEnd)+'</th></tr></thead><tbody>'+
        metric('CA',q?'sales':'revenue',money)+metric('Marge op.','margin',pct)+metric('Bénéfice',q?'income':'netIncome',money)+metric('FCF','fcf',money)+
        (q?'':metric('DCF indicatif','central',dollars))+'</tbody></table><small>'+(q?'Dépôt du '+date(q.filed)+'. Les critères annuels et le DCF restent fondés sur le dernier exercice complet.':'Comptes annuels SEC.')+
        ' Consensus indisponible.</small></section>';
    }).join('');
  }
  function reportHTML(r){
    const x=r.selection;
    if(!x)return blank('Sans sélection',r.reason)+compactCounts(r)+changes(r);
    const live=index.latest.day===r.day&&r.day===D.date(Date.now()),q=live?quote(x):null;
    const annual=x.annual[0],reference=marks.items.find(p=>p.day===r.day&&id(x)===id(p));
    const metrics=MPV.metrics({annual:x.annual,version:3,currency:x.currency},q);
    const labels={pessimistic:'Pessimiste',central:'Central',optimistic:'Optimiste'};
    const checked=x.checks.filter(v=>v!==null).length;
    const future=live&&personal(x)?mergedEvents('all').find(e=>e.symbol===x.symbol&&e.date>=MP.localISO()):null;
    const currentDCF=live&&personal(x)?valuationFor(companyIndex.get(x.symbol)):null;
    const selected=x.checks.map((v,i)=>{
      const rule=MP.rules[i],goal=i===6?'DCF central personnel requis':({le:'≤',gt:'>',lt:'<'})[rule[2]]+' '+formatRatio(rule[1],i);
      return '<div class="d-criterion" data-pass="'+String(v)+'"><span>'+esc(D.names[i])+'<small>'+esc(goal)+'</small></span><b>'+
        (v===null?'Indisponible':(v?'✓ ':'✕ ')+formatRatio(x.numbers[i],i))+'</b></div>';
    }).join('');
    const bars=x.factors.map((f,i)=>'<div class="d-bar"><span>'+esc(D.labels[i])+'</span><b>'+fmt(x.breakdown[i],2)+' / '+fmt(x.weights[i],0)+'</b>'+
      '<progress max="'+Number(x.weights[i])+'" value="'+Number(x.breakdown[i])+'"></progress><small>'+fmt(f.known,0)+' sur '+fmt(f.total,0)+' mesurables</small></div>').join('');
    const projections=x.scenarios.map(s=>'<article class="d-model"><strong>'+esc(labels[s.id])+'</strong><b>'+dollars(s.perShare)+'</b>'+
      '<small>Croissance '+pct(s.growth)+' · Taux '+pct(s.discount)+' · Perpétuité '+pct(s.terminal)+'</small>'+
      (q?'<small>Potentiel théorique '+pct(MPV.comparison(s.perShare,q.price).upside)+'</small>':'')+'</article>').join('');
    const source=x.sources.find(s=>/^\d{10}-\d{2}-\d{6}$/.test(s.accession));
    const href=source?'https://www.sec.gov/Archives/edgar/data/'+x.cik+'/'+source.accession.replaceAll('-','')+'/'+source.accession+'-index.html':'https://www.sec.gov/edgar/browse/?CIK='+x.cik;
    const yr=(name,k,format)=>'<tr><th>'+name+'</th>'+[...x.annual].reverse().map(a=>'<td>'+format(a[k])+'</td>').join('')+'</tr>';
    const years=[...x.annual].reverse().map(a=>'<th>'+esc(a.end.slice(0,4))+'</th>').join('');
    return '<small>'+esc(x.symbol)+' · Nasdaq · '+esc(x.industry||'Secteur non renseigné')+'</small>'+
      '<h2 class="d-report-name">'+esc(x.name)+'</h2><p>'+esc(x.business||'Description de l’activité non renseignée dans les données disponibles.')+'</p>'+
      '<section>'+title(x.category,fmt(x.score)+'/100')+'<p>'+esc(x.reason)+'</p><div class="d-point d-up"><h3>Points forts</h3>'+list(x.strengths)+'</div><div class="d-point d-down"><h3>Risques et limites</h3>'+list(x.risks)+'</div>'+
      '<details><summary>Détail de la note</summary>'+bars+'<small>Les éléments non mesurés ne rapportent aucun point. Méthode '+esc(r.method)+'. Seuil de recherche de 65/100.</small></details></section>'+
      '<section>'+title('Sept critères',checked+'/7 évaluables')+selected+'<small>État à la publication. La valorisation personnelle ne modifie jamais la note publique.</small></section>'+
      '<section>'+title('Comptes annuels','USD')+(x.scope?'<p>'+esc(x.scope)+'</p>':'')+'<table><thead><tr><th>Exercice</th>'+years+'</tr></thead><tbody>'+
      yr('Ventes','revenue',money)+yr('Résultat net','netIncome',money)+yr('FCF','fcf',money)+yr('Marge op.','operatingMargin',pct)+yr('Marge FCF','margin',pct)+yr('ROCE','roce',pct)+yr('Dette nette','netDebt',money)+'</tbody></table>'+
      '<small>Clôture du '+date(x.periodEnd)+' · SEC EDGAR · M = millions, Md = milliards.</small></section>'+
      '<section>'+title('Valorisation','Simulation')+
      '<small>Référence au jour de la sélection · '+(reference?dollars(reference.start.price)+' le '+time(reference.start.at):'indisponible')+'</small>'+
      (live?marketBlock(x):'')+(q?'<div class="d-counts">'+item('PER',multiple(metrics.pe))+item('EV / EBITDA',multiple(metrics.evEbitda))+item('FCF yield',pct(metrics.fcfYield))+'</div>':'')+
      (currentDCF?.valuation!=null?'<p>Marge personnelle actuelle · '+pct(currentDCF.safety)+' · '+(currentDCF.valuation?'seuil atteint':'sous ton seuil')+'</p>':'')+
      '<p>Hypothèses sur cinq ans, flux actionnaire approché. FCF initial '+money(x.scenarios[1]?.fcf)+' pour '+fmt(annual.outstanding/1e6,2)+' millions d’actions.</p>'+
      projections+'<small>Les trois estimations dépendent des hypothèses retenues. Aucune performance garantie.</small></section>'+
      '<section><h2>À réexaminer</h2>'+list(x.review)+'<p>Prochaine échéance · '+(future?date(future.date)+' · '+esc(eventStatus(future))+' · '+esc(eventTime(future)):'aucune date vérifiée')+'</p>'+
      '<small>Aucun catalyseur ni avantage concurrentiel déduit des seuls ratios.</small></section>'+
      changes(r)+'<section>'+title('Sources',r.method)+'<p>Rapport du '+time(r.createdAt)+' · heure de Paris. Collecte SEC du '+time(x.collectedAt)+'.</p>'+
      '<a href="'+href+'" target="_blank" rel="noopener noreferrer">Consulter le dépôt SEC'+(source?' du '+date(source.filed):'')+' ↗</a>'+
      '<details><summary>Dépôts utilisés</summary>'+list(x.sources.map(s=>date(s.filed)+' · '+s.form+' · '+s.accession))+'</details></section>'+
      '<button data-facts="'+esc(x.symbol)+'" data-issuer="'+x.cik+'" class="wide">Ouvrir la fiche et le DCF</button>';
  }
  async function cached(file,valid){
    try{
      const data=await (await (await caches.open(CACHE)).match(new URL(base+file,location.href))).json();
      if(valid(data))return data;
    }catch{/* No cache available yet. */}
    return null;
  }
  async function keep(file,data){
    try{const c=await caches.open(CACHE);await c.put(new URL(base+file,location.href),Response.json(data));}catch{/* Full or disabled cache. */}
  }
  // A mobile browser can reopen an empty CacheStorage after a reload. Only the
  // public index has this independent backup. Never consume the portfolio's localStorage.
  function checkpoint(next){
    return new Promise(resolve=>{
      let db,done=false,value=null;
      function finish(result=null){
        if(done)return;
        done=true;clearTimeout(timer);db?.close();resolve(result);
      }
      const timer=setTimeout(()=>finish(),1500);
      try{
        const open=indexedDB.open('mp-research-public-v7',1);
        open.onupgradeneeded=()=>open.result.createObjectStore('reports');
        open.onerror=open.onblocked=()=>finish();
        open.onsuccess=()=>{
          db=open.result;
          if(done){db.close();return;}
          try{
            const tx=db.transaction('reports',next?'readwrite':'readonly');
            tx.onabort=tx.onerror=()=>finish();
            tx.oncomplete=()=>finish(value);
            const store=tx.objectStore('reports'),read=store.get('latest');
            read.onsuccess=()=>{
              try{
                if(D.validIndex(read.result))value=read.result;
                if(next&&!done&&(!value||value.latest.day<next.latest.day))store.put(next,'latest');
              }catch{finish();}
            };
          }catch{finish();}
        };
      }catch{finish();}
    });
  }
  async function restore(){
    const candidates=await Promise.all([cached('index.json',D.validIndex),checkpoint()]);
    return candidates.filter(x=>x&&Date.parse(x.latest.createdAt)<=Date.now()+300000)
      .sort((a,b)=>b.latest.day.localeCompare(a.latest.day))[0]||null;
  }
  async function report(day){
    if(!index||!MP.validDate(day)||!index.days.some(e=>e.day===day))return;
    const serial=++reportToken,el=$('d-report-content');
    $('d-report-title').textContent='Analyse du '+date(day);
    el.innerHTML='<p role="status">Ouverture du rapport…</p>';
    openSheet('report-dialog',day);$('report-dialog').scrollTop=0;
    const file=day+'.json',entry=index.days.find(e=>e.day===day);
    const test=x=>D.validReport(x)&&x.day===day&&x.method===entry.method&&x.selection?.cik===entry.selection?.cik&&
      x.selection?.symbol===entry.selection?.symbol&&x.selection?.score===entry.selection?.score;
    try{
      let r=index.latest.day===day?index.latest:await cached(file,test);
      if(!r){
        r=await getJSON(base+file);
        if(!test(r))throw Error();
        void keep(file,r);
      }
      if(serial===reportToken)el.innerHTML=reportHTML(r);
    }catch{if(serial===reportToken)el.innerHTML=blank('Rapport indisponible','Connecte-toi pour charger cette archive. Les autres analyses restent accessibles.');}
  }
  $('report-dialog').addEventListener('close',()=>{reportToken++;});
  function draw(){
    if(activePage==='discovery')drawToday();
    if(activePage==='monitor')drawWatch();
    if(activePage==='archive')drawHistory();
    if(activePage==='agenda'||activePage==='calendar')drawResults();
  }
  function cancelPrice(){
    priceTask?.abort();priceTask=null;
  }
  async function localPrices(){
    if(priceTask||!index||document.hidden||!researchPages.includes(activePage)||!s.key||storageLocked)return;
    const context=index.latest,token=new AbortController();
    priceTask=token;
    try{
      if(!secData&&!await loadSEC())return;
      if(token.signal.aborted||context!==index.latest)return;
      const x=context.selection;
      const due=marks.items.find(m=>F.horizons.some(h=>MP.dayDistance(D.date(Date.now()),m.day)===h&&!m.observations[h]));
      // One current price and at most one older issuer per refresh. Maturities take priority.
      const oldest=index.watch.filter(w=>w.symbol!==x?.symbol&&personal(w)&&!quote(w))
        .sort((a,b)=>(MPMarket.peek(a.symbol)?.at||0)-(MPMarket.peek(b.symbol)?.at||0))[0];
      const targets=[x&&context.day===D.date(Date.now())?x:null,due||oldest];
      const requested=new Set();
      for(const target of targets){
        if(!target||requested.has(target.symbol)||!personal(target)||token.signal.aborted)continue;
        requested.add(target.symbol);
        if(target===x){quoteMessage='Consultation du cours…';if($('d-market'))$('d-market').innerHTML=marketBlock(x);}
        const q=await MPMarket.quote(target.symbol,{signal:token.signal});
        if(token.signal.aborted||context!==index.latest)return;
        await remember(target,q);quoteMessage='';
      }
    }catch(error){if(!token.signal.aborted)quoteMessage=error.quota?'Quota atteint. Les comptes restent accessibles.':'Cours indisponible. Les comptes restent accessibles.';}
    finally{
      if(priceTask===token){
        priceTask=null;
        if($('d-market')&&context.selection)$('d-market').innerHTML=marketBlock(context.selection);
        if(activePage!=='discovery')draw();
      }
    }
  }
  async function refresh(force=false){
    if(document.hidden||busy||!researchPages.includes(activePage))return;
    if(!force&&index&&Date.now()-lastAttempt<15*60000){draw();return;}
    busy=true;lastAttempt=Date.now();status();
    try{
      if(!index){
        index=await restore();
        if(index)draw();
      }
      const candidate=await getJSON(base+'index.json');
      if(!D.validIndex(candidate)||Date.parse(candidate.latest.createdAt)>Date.now()+300000||
        (index&&index.days.some((old,i)=>candidate.days[i]?.day!==old.day||candidate.days[i]?.selection?.cik!==old.selection?.cik||
          candidate.days[i]?.selection?.score!==old.selection?.score))||
        (index&&(candidate.latest.day<index.latest.day||candidate.days.length<index.days.length)))throw Error();
      const different=index?.latest.day!==candidate.latest.day;
      if(different){cancelPrice();quoteMessage='';}
      index=candidate;failed=false;
      await Promise.all([keep('index.json',index),keep(index.latest.day+'.json',index.latest),checkpoint(index)]);
    }catch{failed=true;}
    finally{
      busy=false;status();draw();
      if(activePage==='agenda')drawCalendar();
      if(index)void localPrices();
    }
  }
  async function openFacts(b){
    const symbol=b.dataset.facts,cik=Number(b.dataset.issuer),rev=viewRevision;
    b.disabled=true;
    try{
      if(!secData)await loadSEC();
      if(rev!==viewRevision||!b.isConnected)return;
      if(!companyIndex.has(symbol)||Number(companyIndex.get(symbol).cik)!==cik){
        notifyUser('Fiche actuelle indisponible ou émetteur différent. Le rapport initial est conservé.');return;
      }
      await showCompany(symbol);
    }finally{b.disabled=false;}
  }
  document.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b)return;
    if(b.dataset.report)void report(b.dataset.report);
    if(b.dataset.facts)void openFacts(b);
    if(b.hasAttribute('data-retry')||b.id==='d-refresh')void refresh(true);
    if(b.dataset.horizon){horizon=Number(b.dataset.horizon);drawHistory();}
    if(b.hasAttribute('data-older')){historyLimit+=30;drawHistory();}
  });
  document.addEventListener('mp-tab',e=>{
    if(!researchPages.includes(e.detail)){cancelPrice();drawResults();return;}
    draw();void refresh();
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelPrice();else void refresh();});
  document.addEventListener('mp-analysis',()=>{
    if(!index)return;
    const x=MPCompany.thesisContext()?.row;
    if(x&&index.watch.some(w=>id(w)===id(x)))void remember(x,quote(x));
    if(activePage==='monitor')drawWatch();
    if(activePage==='discovery'&&index.latest.selection&&$('d-market'))$('d-market').innerHTML=marketBlock(index.latest.selection);
  });
  window.addEventListener('online',()=>void refresh(true));
  window.addEventListener('pageshow',e=>{
    if(e.persisted||!lastAttempt)void refresh();
  });
  setInterval(()=>{if(!document.hidden&&researchPages.includes(activePage))void refresh();},15*60000);
  loadMarks();
  window.MPDiscoveryUI={report,refresh,symbols:()=>index?.watch.map(x=>x.symbol)||[]};
  if(researchPages.includes(activePage))void refresh();
})();
