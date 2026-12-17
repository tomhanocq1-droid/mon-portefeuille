/* Private DCF assumptions and public accounting cache never leave this browser. */
(function () {
  'use strict';
  const NAMES = {pessimistic:'Pessimiste', central:'Central', optimistic:'Optimiste'};
  const TABS = {overview:'Aperçu', financials:'États financiers', criteria:'Critères', valuation:'Valorisation', earnings:'Résultats'};
  const FIELDS = [
    ['revenue',"Chiffre d’affaires",'money'], ['ebit','Résultat opérationnel','money'], ['netIncome','Résultat net','money'],
    ['ebitda','EBITDA approché','money'], ['fcf','Free Cash Flow','money'], ['eps','BPA dilué','price'],
    ['operatingMargin','Marge opérationnelle','ratio'], ['netMargin','Marge nette','ratio'], ['margin','Marge FCF','ratio'],
    ['roce','ROCE','ratio'], ['roe','ROE de clôture','ratio'], ['netDebt','Dette nette','money'], ['cash','Trésorerie','money'], ['shares','Actions moyennes de base','shares']
  ];
  const EXPLAIN = [
    ['(CA final / CA initial)^(1/5) − 1','Mesure le rythme annuel moyen de croissance des ventes sur cinq ans. Six exercices consécutifs sont nécessaires.','revenue'],
    ['(FCF final / FCF initial)^(1/5) − 1','Le FCF est le flux de trésorerie opérationnel moins les achats d’immobilisations corporelles. Les deux bornes doivent être positives.','fcf'],
    ['Moyenne de 5 × [résultat opérationnel / (actifs − passifs courants)]','Mesure la rentabilité des capitaux employés de clôture, selon la convention historique du screener.','roce'],
    ['(Dette financière − trésorerie) / FCF annuel','Compare l’endettement net au cash généré. Une dette nette négative correspond à une trésorerie supérieure à la dette retenue.','netDebt'],
    ['Actions moyennes finales / actions moyennes initiales − 1','Une hausse indique une dilution nette du nombre moyen d’actions ; une baisse peut notamment refléter des rachats. Les splits empêchent une conclusion automatique.','shares'],
    ['Moyenne de 5 × (FCF / chiffre d’affaires)','Part des ventes transformée en trésorerie après les investissements corporels.','margin']
  ];
  let state = {threshold:.2, companies:{}}, facts = {}, current = null, serial = 0, storageIssue = '', analysisOriginal = null;
  try {
    const raw=analysisOriginal=localStorage.getItem('mp-analysis-v4'), x=raw?JSON.parse(raw):null;
    if(raw){
      MPPrivate.analysis(x);
      state=x;
    }
  } catch { storageIssue='Hypothèses locales illisibles : elles sont conservées sans écrasement.'; }
  try { const x=JSON.parse(localStorage.getItem('mp-fundamentals-v4')); if(x && typeof x==='object' && !Array.isArray(x)) facts=Object.fromEntries(Object.entries(x).filter(([symbol,v])=>/^[A-Z0-9.-]+$/.test(symbol)&&v&&Array.isArray(v.annual)&&v.annual.length<=10)); } catch { /* public disposable cache */ }
  const number = (n, digits=2) => MPV.finite(n) ? n.toLocaleString('fr-FR',{maximumFractionDigits:digits}) : '—';
  const pct = n => MPV.finite(n) ? number(n*100,1)+' %' : '—';
  const money = (n,currency='USD') => MPV.finite(n) ? number(n,2)+' '+currency : '—';
  const million = n => MPV.finite(n) ? number(n/1e6,1) : '—';
  const date = x => x ? new Date(x.length===10 ? x+'T12:00:00Z' : x).toLocaleDateString('fr-FR') : '—';
  const fmt = (v, type, currency='USD') => type==='ratio' ? pct(v) : type==='price' ? money(v,currency) : million(v);
  function write(next) {
    if(storageLocked || storageIssue) throw Error(storageIssue || 'Le portefeuille est protégé : sauvegarde suspendue.');
    try { localStorage.setItem('mp-analysis-v4',JSON.stringify(next)); state=next; } catch { throw Error('Stockage plein : les dernières hypothèses enregistrées sont conservées. Exporte tes sauvegardes.'); }
  }
  function cacheFacts(symbol, detail) {
    // Compact annual values, no personal data or provider keys.
    facts[symbol]={symbol,cik:detail.cik||null,profile:detail.profile||null,sector:detail.profile?.sector||null,updatedAt:detail.updatedAt,version:detail.version,splitAfterPeriod:detail.splitAfterPeriod,currency:detail.currency, periodEnd:detail.periodEnd, shareBasisRisk:detail.shareBasisRisk, splitDetected:detail.splitDetected, annual:(detail.annual||[]).map(r=>r ? Object.fromEntries(Object.entries(r).filter(([k])=>k!=='inputs')):null), at:Date.now()};
    facts=Object.fromEntries(Object.entries(facts).sort((a,b)=>(b[1].at||0)-(a[1].at||0)).slice(0,200));
    try{localStorage.setItem('mp-fundamentals-v4',JSON.stringify(facts))}catch{/* only this disposable cache is affected */}
    document.dispatchEvent(new Event('mp-analysis'));
  }
  function cachedFacts(row) {
    const saved=facts[row.symbol];
    return saved&&(!saved.cik||Number(saved.cik)===Number(row.cik))&&saved.periodEnd===row.periodEnd&&(!row.version||saved.version===row.version)?saved:null;
  }
  function summary(row) {
    const detail=cachedFacts(row), q=MPMarket.peek(row.symbol);
    const assumptions=state.companies[row.symbol]?.scenarios?.central||(detail?MPV.defaults(detail).central:null);
    const assessed=MPV.assessment(MP.checks(row),assumptions,q,state.threshold);
    return {...assessed,currency:assumptions?.currency||detail?.currency,sector:detail?.sector||row.sector,metrics:MPV.metrics(detail,q)};
  }
  function latestEvent(symbol) {
    return mergedEvents('all').find(e=>e.symbol===symbol && e.date>=MP.localISO());
  }
  function scores() { const a=current.scenarios.central;return MPV.assessment(MP.checks(current.row),current.dirty.central?{...a,confirmed:false}:a,current.quote,state.threshold); }
  function persistScenario(candidate, draft) {
    const symbol=current.row.symbol, record=MPV.scenarioRecord(state.companies[symbol],current.scenario,candidate,current.savedScenarios,draft);
    write({...state,companies:{...state.companies,[symbol]:record}});
    current.dirty[current.scenario]=draft;
    if(!draft){current.savedScenarios[current.scenario]=structuredClone(candidate);document.dispatchEvent(new Event('mp-analysis'));}
  }
  function draftMessage() { return storageIssue || (current.dirty[current.scenario]?'Brouillon conservé sur cet appareil · ce scénario n’est pas confirmé.':state.companies[current.row.symbol]?.scenarios?.[current.scenario]?.reviewedAt?'Scénario enregistré · les trois scénarios se sauvegardent séparément.':'Hypothèses proposées · à vérifier puis enregistrer pour ce scénario.'); }
  function metrics() { return MPV.metrics(current.detail,current.quote,current.rawHistory||[]); }
  const kpi=(title,value,cls='',hint='')=>`<div class="analysis-kpi"><small>${esc(title)}</small><strong class="${cls}">${esc(value)}</strong>${hint?`<small>${esc(hint)}</small>`:''}</div>`;
  function header() {
    const v=scores(),m=metrics(),q=current.quote,symbol=current.row.symbol,profile=current.detail?.profile;
    const favorite=s.watch.includes(symbol),quality=v.known?v.passed+'/6':'—',change=q?.change;
    const valuationLabel=v.valuation!==null?'Personnelle confirmée':MPV.finite(v.intrinsic)?'Simulation indicative':'Valeur indisponible';
    const sector=profile?.sector||current.row.sector||profile?.industry;
    $('company-heading').innerHTML=`<div class="company-identity"><button class="icon-button" id="close-company" aria-label="Retour, fermer la fiche">${icon('back')}</button><div><h2>${esc(symbol)}</h2><small>${esc(current.row.name)}</small></div><button id="company-watch" class="star-button ${favorite?'on':''}" aria-label="Ajouter ou retirer des favoris" aria-pressed="${favorite}">${icon('star')}</button></div><small class="exchange">Nasdaq${sector?' · '+esc(sector):''}</small><div class="security-price"><div><small>Dernier cours</small><strong>${money(q?.price,q?.currency)}</strong><small>${q?esc(date(new Date(q.at).toISOString()))+' · Twelve Data':'Cours indisponible'}</small></div><div class="quality-ring" style="--score:${v.passed/6*100}%" aria-label="Qualité ${quality}, ${v.known} critères évaluables"><b>${quality}</b><small>Qualité</small></div></div><div class="score-pills"><span>${v.known}/6 évaluables</span><span>Global <b>${v.global===null?'—/7':v.global+'/7'}</b></span>${MPV.finite(change)?'<span class="'+(change>=0?'positive':'negative')+'">'+pct(change)+' en séance</span>':''}</div><div class="company-kpis">${kpi('Valeur intrinsèque',money(v.intrinsic,current.scenarios.central.currency),'',valuationLabel)}${kpi(v.valuation===null?'Potentiel indicatif':'Potentiel',pct(v.valuation===null?v.indicativeUpside:v.upside))}${kpi(v.valuation===null?'Décote indicative':'Marge de sécurité',pct(v.valuation===null?v.indicativeSafety:v.safety),v.valuation===true?'pos':v.valuation===false?'neg':'')}</div><div class="multiples"><span>PER annuel <b>${MPV.finite(m.pe)?number(m.pe)+'×':'—'}</b></span><span>FCF Yield annuel <b>${pct(m.fcfYield)}</b></span></div>`;
    const thesisButton=document.createElement('button');
    thesisButton.id='company-thesis';thesisButton.className='secondary thesis-cta';
    thesisButton.textContent=window.MPConvictionUI?.has(current.row)?'Consulter ma thèse':'Créer ma thèse';
    thesisButton.onclick=()=>window.MPConvictionUI.fromCompany(thesisContext(),false);
    $('company-heading').append(thesisButton);
    if(window.MPStrategyUI)$('company-heading').insertAdjacentHTML('beforeend',MPStrategyUI.card(current.row,{...v,metrics:m},current.detail,q));
    $('close-company').onclick=()=>$('company-dialog').close();
    $('company-watch').onclick=()=>{toggleWatch(symbol);header();};
}
  function render() {
    header();
    $('company-tabs').innerHTML=Object.entries(TABS).map(([id,label])=>`<button role="tab" id="tab-${id}" aria-controls="panel-${id}" aria-selected="${current.tab===id}" data-company-tab="${id}" class="${current.tab===id?'selected':''}">${label}</button>`).join('');
    $('company-panels').innerHTML=Object.keys(TABS).map(id=>`<div id="panel-${id}" role="tabpanel" aria-labelledby="tab-${id}" ${current.tab===id?'':'hidden'}></div>`).join('');
    renderPanel();
  }
  function renderPanel() {
    const el=$('panel-'+current.tab);
    if(current.tab==='overview') overview(el);
    if(current.tab==='financials') financials(el);
    if(current.tab==='criteria') criteria(el);
    if(current.tab==='valuation') valuation(el);
    if(current.tab==='earnings') earnings(el);
  }
  function overview(el) {
    const p=current.detail?.profile||{}, q=current.quote, event=latestEvent(current.row.symbol), v=scores();
    el.innerHTML=`<div class="analysis-card"><div class="section-label"><h3>Cours de bourse</h3><span class="${!MPV.finite(q?.change)?'':q.change>=0?'pos':'neg'}">${pct(q?.change)} <small>séance</small></span></div><div id="price-chart"></div><div id="price-periods" class="chip-row"></div><button id="load-chart" class="secondary wide">${current.history?'Actualiser la courbe':'Charger la courbe'}</button><p class="footnote" id="price-note">Historique Twelve Data, selon l’accès gratuit de ta clé. Les périodes apparaissent quand des points sont disponibles.</p></div><div class="analysis-card"><h3>En bref</h3><ul class="fact-list">${synthesis().map(t=>'<li>'+esc(t)+'</li>').join('')}</ul><small>Lecture factuelle des comptes et de tes hypothèses. Aucun conseil d’achat.</small></div><div class="analysis-card"><h3>L’entreprise</h3><dl class="company-profile"><dt>Secteur</dt><dd>${esc(p.sector||'Non communiqué')}</dd><dt>Industrie SEC</dt><dd>${esc(p.industry||'Non disponible')}</dd><dt>Pays du siège</dt><dd>${esc(p.country||'Non disponible')}</dd><dt>Capitalisation estimée</dt><dd>${million(metrics().marketCap)} M ${esc(current.detail?.currency||'USD')}</dd><dt>Prochains résultats connus</dt><dd>${event?esc(date(event.date)):'Non disponibles'}</dd></dl><p>${esc(p.description||'La source publique ne fournit pas de description de l’activité pour cette entreprise.')}</p><small>Source SEC · ${date(current.detail?.updatedAt)}. Capitalisation avec le nombre d’actions publié à la clôture.</small></div>`;
    $('load-chart').onclick=()=>loadChart('daily');
    drawPrices();
  }
  function synthesis() {
    const checks=MP.checks(current.row), v=scores(), names=['Croissance des ventes','Croissance du cash-flow','Rentabilité des capitaux','Endettement net','Évolution des actions','Conversion des ventes en cash'];
    const messages=checks.map((c,i)=>c===null?names[i]+' : données insuffisantes.':names[i]+' : '+formatRatio(current.row.values[i],i)+' ; objectif '+(c?'atteint.':'non atteint.'));
    messages.push(v.valuation===null?'Valorisation : cours récent et hypothèses confirmées nécessaires.':'Selon le scénario central, la marge de sécurité de '+pct(v.safety)+(v.valuation?' atteint':' reste sous')+' le seuil personnel de '+pct(state.threshold)+'.');
    return messages;
  }
  function annual() { return (current.detail?.annual||[]).slice().reverse(); }
  function plot(id, points, field, type, bars=false, currency='USD') {
    const target=$(id);if(!target)return;
    const values=points.map(p=>p?.[field]), valid=values.filter(MPV.finite);
    if(!valid.length){target.innerHTML='<div class="chart-empty">Données non disponibles</div>';return}
    const low=Math.min(bars?0:Infinity,...valid), high=Math.max(bars?0:-Infinity,...valid), pad=Math.max((high-low)*.12,Math.abs(high)*.01,.01), min=low-pad,max=high+pad;
    const x=i=>24+i*352/Math.max(1,points.length-1), y=v=>154-(v-min)/(max-min)*130, baseline=y(0);
    let segments=[],line=[];
    values.forEach((v,i)=>{if(MPV.finite(v))line.push(x(i)+','+y(v));else if(line.length){segments.push(line);line=[]}});if(line.length)segments.push(line);
    const labels=p=>p?.date||p?.end||'Exercice manquant';
    target.innerHTML=`<div class="graph-readout" aria-live="polite"></div><svg viewBox="0 0 400 182" role="slider" tabindex="0" aria-label="Explorer le graphique avec les flèches" aria-valuemin="0" aria-valuemax="${points.length-1}" aria-valuenow="0">${[24,89,154].map(y=>`<path d="M16 ${y}H384" stroke="var(--line)" stroke-dasharray="3 4"/>`).join('')}${bars?values.map((v,i)=>MPV.finite(v)?`<rect x="${x(i)-Math.min(14,150/points.length)}" y="${Math.min(y(v),baseline)}" width="${Math.min(28,300/points.length)}" height="${Math.max(1,Math.abs(y(v)-baseline))}" rx="3" fill="${v<0?'var(--fail)':'var(--blue)'}"/>`:'').join(''):segments.map(s=>s.length===1?`<circle cx="${s[0].split(',')[0]}" cy="${s[0].split(',')[1]}" r="3" fill="var(--blue)"/>`:`<polyline points="${s.join(' ')}" fill="none" stroke="var(--blue)" stroke-width="2.5" stroke-linejoin="round"/>`).join('')}<circle class="graph-dot" r="4" fill="var(--ink)"/><text x="16" y="178" font-size="10" fill="var(--muted)">${esc(labels(points[0]).slice(0,10))}</text><text x="384" y="178" text-anchor="end" font-size="10" fill="var(--muted)">${esc(labels(points.at(-1)).slice(0,10))}</text></svg>`;
    const svg=target.querySelector('svg'), dot=target.querySelector('.graph-dot'); let selected=points.length-1;
    const show=i=>{selected=Math.max(0,Math.min(points.length-1,i));const p=points[selected], v=values[selected];target.querySelector('.graph-readout').textContent=fmt(v,type,currency)+(type==='money'?' M '+currency:type==='shares'?' M actions':'')+' · '+labels(p);svg.setAttribute('aria-valuenow',selected);svg.setAttribute('aria-valuetext',target.querySelector('.graph-readout').textContent);dot.style.display=MPV.finite(v)?'':'none';dot.setAttribute('cx',x(selected));dot.setAttribute('cy',MPV.finite(v)?y(v):0)};
    const inspect=e=>{const r=svg.getBoundingClientRect();show(Math.round(((e.clientX-r.left)/r.width*400-24)/352*(points.length-1)))};
    let activePointer=null;
    svg.onpointerdown=e=>{if(e.isPrimary===false)return;activePointer=e.pointerId;inspect(e);};
    svg.onpointermove=e=>{if(e.pointerType==='mouse'||e.pointerId===activePointer)inspect(e);};
    for(const type of ['pointerup','pointercancel','lostpointercapture'])svg.addEventListener(type,e=>{if(e.pointerId===activePointer)activePointer=null;});
    svg.onkeydown=e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();show(e.key==='Home'?0:e.key==='End'?points.length-1:selected+(e.key==='ArrowRight'?1:-1))}};show(selected);
  }
  function financials(el) {
    const rows=annual(), cur=current.detail?.currency||'USD';const fields=FIELDS.map(f=>f[0]==='fcf'&&!rows.some(r=>MPV.finite(r?.fcf))&&rows.some(r=>MPV.finite(r?.fcfExpanded))?['fcfExpanded','FCF élargi · corporels et incorporels','money']:f);
    el.innerHTML=`<div class="analysis-card"><h3>Les comptes dans le temps</h3><label>Indicateur<select id="financial-metric">${fields.map(([id,label])=>`<option value="${id}">${label}</option>`).join('')}</select></label><div id="financial-chart"></div><small>Exercices annuels · ${esc(cur)} · aucun chiffre TTM. Les trous indiquent des données manquantes.</small></div><details id="annual-fold" class="analysis-card"><summary>Tableau financier annuel</summary><div id="annual-detail" class="annual-table"><table><caption>SEC EDGAR · montants en M ${esc(cur)}, BPA en ${esc(cur)}, actions en millions</caption><thead><tr><th>Indicateur</th>${rows.map(r=>'<th>'+esc(r?.end||'—')+'</th>').join('')}</tr></thead><tbody>${fields.map(([id,label,type])=>`<tr><th>${label}</th>${rows.map(r=>'<td>'+esc(fmt(r?.[id],type,cur))+'</td>').join('')}</tr>`).join('')}</tbody></table></div><p class="footnote">EBITDA approché = résultat opérationnel + amortissements publiés. ROE = résultat net / capitaux propres de clôture. Les actions moyennes (qualité) et les actions en circulation de clôture (valorisation) sont distinctes.</p>${sources()}</details>`;
    $('financial-metric').value=fields.some(f=>f[0]===current.financialMetric)?current.financialMetric:fields[0][0];const draw=()=>{current.financialMetric=$('financial-metric').value;const f=fields.find(x=>x[0]===$('financial-metric').value);plot('financial-chart',rows,f[0],f[2],f[2]!=='ratio',cur)};$('financial-metric').onchange=draw;draw();
  }
  function sources() {
    const rows=current.detail?.annual||[];
    return `<details class="source-details"><summary>Sources, périodes et concepts comptables</summary>${rows.filter(Boolean).map(r=>`<div class="source-year"><b>Du ${esc(r.start)} au ${esc(r.end)}</b>${Object.entries(r.inputs||{}).filter(([,v])=>v).map(([k,v])=>`<small>${esc(k)} : ${esc(v.tag)} · ${esc(v.unit)} · déposé le ${esc(v.filed)} · ${esc(v.accession)}${v.note?' · '+esc(v.note):''}</small>`).join('')}</div>`).join('')}<p><a href="https://www.sec.gov/edgar/browse/?CIK=${encodeURIComponent(current.row.cik||'')}" target="_blank" rel="noopener noreferrer">Dépôts officiels SEC EDGAR</a></p></details>`;
  }
  function criteria(el) {
    const checks=MP.checks(current.row);
    el.innerHTML=MP.rules.map((r,i)=>`<article class="analysis-card ratio-row"><div class="ratio-top"><h3>${r[0]}</h3><span class="status-pill ${checks[i]===true?'positive':checks[i]===false?'negative':''}">${checks[i]===true?'Validé':checks[i]===false?'Non validé':'Indisponible'}</span></div><strong class="criterion-value ${checks[i]===true?'pos':checks[i]===false?'neg':''}">${formatRatio(current.row.values?.[i],i)}</strong><small>Objectif ${r[2]==='gt'?'&gt;':r[2]==='lt'?'&lt;':'≤'} ${formatRatio(r[1],i)}</small><div id="criterion-chart-${i}"></div><p>${EXPLAIN[i][1]}</p><details><summary>Formule et source</summary><p>${EXPLAIN[i][0]}</p><small>SEC EDGAR · exercices annuels en USD · clôture ${esc(current.row.periodEnd||'—')}</small>${checks[i]===null?'<p>'+esc(current.row.reasons?.[i]||'Historique incomplet.')+'</p>':''}</details></article>`).join('')+valuationCriterion()+sources();
    EXPLAIN.forEach((r,i)=>{const f=FIELDS.find(f=>f[0]===r[2]);plot('criterion-chart-'+i,annual().slice(-6),r[2],f[2],f[2]!=='ratio')});
  }
function valuationCriterion(){
  const v=scores(), status=v.valuation===null?'Indisponible':v.valuation?'Validé':'Non validé';
  return `<article class="analysis-card ratio-row"><div class="ratio-top"><h3>Valorisation</h3><span class="status-pill ${v.valuation===true?'positive':v.valuation===false?'negative':''}">${status}</span></div><strong class="criterion-value">${pct(v.safety)}</strong><small>Objectif ≥ ${pct(state.threshold)} de marge de sécurité</small><p>${esc(v.reason||'Comparaison avec la valeur du scénario central personnel enregistré.')}</p><details><summary>Formule et source</summary><p>(Valeur intrinsèque centrale − cours) / valeur intrinsèque centrale. Source du cours : Twelve Data. Hypothèses vérifiées sur cet appareil.</p></details></article>`;
}
  function valuation(el) {
    const a=current.scenarios[current.scenario], cur=a.currency;
    el.innerHTML=`<div id="valuation-results"></div><div class="analysis-card"><div class="section-label"><h3>Tes hypothèses DCF</h3><span class="source-pill">LOCAL</span></div><p>Les valeurs proposées sont des hypothèses modifiables, pas des prévisions. Valide chaque scénario après vérification.</p><div class="chip-row" id="scenario-tabs">${Object.entries(NAMES).map(([k,n])=>`<button data-scenario="${k}" class="${k===current.scenario?'selected':''}">${n}</button>`).join('')}</div><form id="dcf-form"><label>Méthode<select name="method"><option value="fcfe-proxy">FCFE approché · emprunt net nul</option><option value="fcfe">FCFE saisi · flux pour l’actionnaire</option><option value="fcff">FCFF saisi · flux pour l’entreprise</option></select></label><small id="dcf-method-summary"></small><details><summary>Comprendre cette méthode</summary><p class="method-note" id="dcf-method-note"></p></details><div class="dcf-grid"><label>Flux initial (M ${esc(cur)})<input name="fcf" type="number" step="any" inputmode="decimal"></label><label>Croissance annuelle (%)<input name="growth" type="number" step="any" inputmode="decimal"></label><label>Projection (années)<input name="years" type="number" min="5" max="10" step="1" inputmode="numeric"></label><label id="discount-label">Actualisation (%)<input name="discount" type="number" step="any" inputmode="decimal"></label><label>Croissance terminale (%)<input name="terminal" type="number" step="any" inputmode="decimal"></label><label>Dette nette / ajustements (M ${esc(cur)})<input name="netDebt" type="number" step="any" inputmode="decimal"></label><label>Actions en circulation (M)<input name="shares" type="number" step="any" inputmode="decimal"></label></div><small>${a.fcfBasis==='corporels et incorporels'?'FCF élargi : les investissements incorporels sont également déduits. ':''}Base proposée : exercice ${esc(a.sourcePeriod||'non disponible')} · ${esc(cur)}. Actions de clôture, à vérifier après un split, une émission ou des rachats. Les champs vides ne valent jamais zéro.</small><label class="check-label"><input name="confirmed" type="checkbox">J’ai vérifié ces flux, les actions et leur périmètre, ainsi que ces hypothèses.</label><div class="actions"><button type="submit">Enregistrer ce scénario</button><button type="button" class="secondary" id="dcf-revert">Revenir à l’enregistré</button></div><p id="dcf-save-state" class="status-message" role="status">${esc(draftMessage())}</p></form></div><section class="analysis-card" id="reverse-dcf"></section><details class="analysis-card" id="projection-fold"><summary>Flux prévisionnels</summary><div id="dcf-projections"></div></details><details class="analysis-card" id="sensitivity-fold"><summary>Matrice de sensibilité</summary><div id="dcf-sensitivity"></div></details><div class="analysis-card"><h3>Ratios de valorisation</h3><div id="valuation-ratios"></div><button id="load-historical-pe" class="secondary wide">Calculer le PER historique sur 5 ans</button><small id="historical-pe-status">Une requête de cours non ajustés, uniquement à la demande. Les cinq exercices doivent être comparables et bénéficiaires.</small></div>`;
    const form=$('dcf-form');
    for(const key of ['method','fcf','growth','years','discount','terminal','netDebt','shares'])form.elements[key].value=a[key]==null?'':['fcf','netDebt','shares'].includes(key)?a[key]/1e6:['growth','discount','terminal'].includes(key)?Number((a[key]*100).toPrecision(12)):a[key];
    form.elements.confirmed.checked=a.confirmed===true;
    const note=()=>{const method=form.elements.method.value;form.elements.netDebt.disabled=method!=='fcff';$('discount-label').firstChild.textContent=method==='fcff'?'WACC (%)':'Coût des fonds propres (%)';$('dcf-method-summary').textContent=method==='fcff'?'Flux avant financement ; dette et ajustements retirés une seule fois.':method==='fcfe'?'Flux pour les actionnaires ; dette déjà intégrée aux flux.':'Hypothèse à vérifier : emprunt net nul, hors acquisitions.';$('dcf-method-note').textContent=method==='fcff'?'FCFF : flux avant intérêts, après impôt et réinvestissements. Actualisation au WACC ; la dette nette et les autres créances prioritaires sont soustraites une seule fois. Inclue dans cet ajustement les préférentielles et minoritaires éventuels. Saisie manuelle requise pour éviter un FCFF fabriqué.':method==='fcfe'?'FCFE : flux après intérêts, impôts, réinvestissements et emprunt net. Actualisation au coût des fonds propres ; aucun retrait de dette ni ajout de trésorerie.':'Alternative explicitement simplifiée : CFO − investissements publiés (périmètre indiqué sous les champs), sous hypothèse d’emprunt net nul, hors acquisitions. Actualisation au coût des fonds propres. Ce n’est pas un FCFF ; aucune dette n’est soustraite.'};note();
    form.oninput=e=>{current.edited=true;if(e.target.name!=='confirmed')form.elements.confirmed.checked=false;const next=readForm();if(e.target.name==='method'){form.elements.fcf.value='';next.fcf=null}if(['method','fcf'].includes(e.target.name))next.fcfBasis='saisie manuelle';current.scenarios[current.scenario]=next;current.dirty[current.scenario]=true;note();renderValuationResults();header();try{persistScenario(next,true);$('dcf-revert').disabled=false;$('dcf-save-state').textContent=draftMessage()}catch(error){current.dirty[current.scenario]=true;$('dcf-save-state').textContent='Brouillon en mémoire uniquement. '+safeError(error)}};
    form.onsubmit=e=>{e.preventDefault();const next=readForm(), result=MPV.dcf(next);if(!result.valid){$('dcf-save-state').textContent=result.errors.join(' ');return}try{current.scenarios[current.scenario]=next;persistScenario(next,false);$('dcf-save-state').textContent='Scénario enregistré sur cet appareil.';$('dcf-revert').disabled=true;renderValuationResults();header();drawResearch()}catch(e){$('dcf-save-state').textContent=safeError(e)}};
    $('dcf-revert').disabled=!current.dirty[current.scenario];$('dcf-revert').onclick=()=>{if(!confirm('Abandonner le brouillon de ce scénario et revenir à la dernière version enregistrée ?'))return;try{const symbol=current.row.symbol,record=state.companies[symbol],drafts={...record?.drafts};delete drafts[current.scenario];write({...state,companies:{...state.companies,[symbol]:{...record,drafts}}});current.scenarios[current.scenario]=structuredClone(current.savedScenarios[current.scenario]);current.dirty[current.scenario]=false;valuation(el);header()}catch(e){$('dcf-save-state').textContent=safeError(e)}};
    $('scenario-tabs').onclick=e=>{const k=e.target.closest('[data-scenario]')?.dataset.scenario;if(k){current.scenario=k;valuation(el)}};
    $('load-historical-pe').onclick=async()=>{const active=current, button=$('load-historical-pe');button.disabled=true;$('historical-pe-status').textContent='Chargement à la demande…';try{const data=await MPMarket.history(active.row.symbol,'raw',{signal:active.controller.signal});if(current!==active)return;active.rawHistory=data;renderRatios();if($('historical-pe-status'))$('historical-pe-status').textContent='Cours non ajustés aux clôtures annuelles. Un split, une perte ou une période manquante rend la moyenne indisponible.'}catch(e){if(current===active&&$('historical-pe-status'))$('historical-pe-status').textContent=safeError(e)}finally{button.disabled=false}};
    renderValuationResults();renderRatios();
  }
  function readForm() {
    const f=$('dcf-form'), old=current.scenarios[current.scenario], a={...old,method:f.elements.method.value,confirmed:f.elements.confirmed.checked,source:'Hypothèses personnelles',reviewedAt:f.elements.confirmed.checked?Date.now():null};
    for(const k of ['fcf','growth','years','discount','terminal','netDebt','shares'])a[k]=f.elements[k].value.trim()===''?null:Number(f.elements[k].value)*(['fcf','netDebt','shares'].includes(k)?1e6:['growth','discount','terminal'].includes(k)?.01:1);
    return a;
  }
  function renderValuationResults() {
    if($('reverse-dcf')) MPReverseView.render(thesisContext());
    const v=scores(), a=current.scenarios[current.scenario], d=MPV.dcf(a), currency=a.currency;
    const vals=Object.entries(current.scenarios).map(([k,a])=>({key:k,currency:a.currency,...MPV.dcf(a),confirmed:a.confirmed&&!current.dirty[k]&&MPV.finite(a.reviewedAt)&&Date.now()>=a.reviewedAt&&Date.now()-a.reviewedAt<=90*86400000}));
    const centralCurrency=current.scenarios.central.currency;
    const comparableQuote=MPV.quoteUsable(current.quote,centralCurrency);
    const max=Math.max(1,...vals.filter(x=>x.currency===centralCurrency).map(v=>v.perShare||0),comparableQuote?current.quote.price:0)*1.12;
    const cursor=MPV.finite(v.intrinsic)&&v.intrinsic>0&&MPV.quoteUsable(current.quote,current.scenarios.central.currency)?Math.min(100,Math.max(0,current.quote.price/v.intrinsic/2*100)):null;
    $('valuation-results').innerHTML=`<div class="analysis-card valuation-summary"><div class="section-label"><h3>Valorisation centrale</h3><span class="status-pill ${v.valuation===true?'positive':v.valuation===false?'negative':''}">${v.valuation===true?'Décote suffisante':v.valuation===false?'Décote insuffisante':'À évaluer'}</span></div><small>Seuil personnel : ${pct(state.threshold)} · scénario central. ${v.valuation!==null?'Hypothèses personnelles confirmées et enregistrées.':'Simulation indicative · '+esc(v.reason)}</small><div class="dcf-totals valuation-key">${kpi('Cours connu',money(current.quote?.price,current.quote?.currency))}${kpi('Valeur centrale',money(v.intrinsic,current.scenarios.central.currency))}${kpi('Potentiel',pct(v.upside??v.indicativeUpside))}${kpi('Marge de sécurité',pct(v.safety??v.indicativeSafety))}</div><h3>Scénarios par action</h3><div class="scenario-comparison">${vals.map(x=>`<div class="scenario-bar"><span>${NAMES[x.key]}${x.confirmed?'':' *'}</span><i style="width:${x.currency===centralCurrency?Math.max(0,(x.perShare||0)/max*100):0}%"></i><strong>${money(x.perShare,x.currency)}${x.currency===centralCurrency?'':' · autre devise'}</strong></div>`).join('')}${comparableQuote?`<div class="quote-reference" style="left:${current.quote.price/max*100}%"><i></i><small style="transform:translateX(${current.quote.price/max>.5?-100:0}%)">Cours ${money(current.quote.price,centralCurrency)}</small></div>`:''}</div><small>* Simulation non confirmée. Chaque barre dépend de ses propres hypothèses.</small><div class="valuation-gauge ${cursor===null?'is-unavailable':''}" aria-label="Position du cours par rapport à la valeur intrinsèque"><div class="gauge-track">${cursor!==null?`<i style="left:${cursor}%"></i>`:''}</div><div class="gauge-labels"><span>Sous-évaluée</span><span>Proche</span><span>Surévaluée</span></div><small>${cursor===null?'Cours comparable et valeur positive nécessaires.':'Position selon les hypothèses centrales : cours / valeur = '+pct(current.quote.price/v.intrinsic)+'. Zones : moins de 80 %, 80–120 %, plus de 120 %. La jauge est illustrative ; le critère utilise ton seuil personnel.'}</small></div></div>`;
    $('dcf-projections').innerHTML=`<h3>Projection · scénario ${NAMES[current.scenario].toLowerCase()}</h3>${d.valid?`<div class="dcf-totals">${kpi('Valeur des capitaux propres',million(d.equity)+' M '+currency)}${kpi('Valeur par action',money(d.perShare,currency))}${kpi('Valeur terminale',million(d.terminalValue)+' M '+currency)}${kpi('Terminale actualisée',million(d.terminalPresent)+' M '+currency)}</div><div class="annual-table"><table><caption>Flux en M ${currency} · actualisation en fin d’année</caption><thead><tr><th>Année</th><th>Flux prévu</th><th>Flux actualisé</th></tr></thead><tbody>${d.flows.map(f=>`<tr><th>${f.year}</th><td>${million(f.cash)}</td><td>${million(f.present)}</td></tr>`).join('')}</tbody></table></div><small>Part de la valeur terminale : ${pct(d.terminalWeight)}. ${a.method==='fcff'?'Valeur d’entreprise : '+million(d.enterprise)+' M '+currency+' ; dette nette retirée : '+million(a.netDebt)+' M '+currency+'.':'Flux FCFE : la valeur actualisée appartient déjà aux actionnaires.'}${d.equity<=0?' Capitaux propres non positifs : critère non évaluable.':''}</small>`:`<p class="empty-state">${d.errors.map(esc).join('<br>')}</p>`}`;
    const matrix=MPV.sensitivity(a);if(matrix.reason){$('dcf-sensitivity').innerHTML='<h3>Sensibilité</h3><p class="empty-state">'+esc(matrix.reason)+'</p>';return}
    $('dcf-sensitivity').innerHTML=`<h3>Sensibilité · ${NAMES[current.scenario].toLowerCase()}</h3><small>Valeur par action en ${currency} · lignes : actualisation ; colonnes : croissance terminale. — = hypothèses invalides.</small><div class="annual-table"><table class="sensitivity"><thead><tr><th>r / g∞</th>${matrix.terminals.map(t=>'<th>'+pct(t)+'</th>').join('')}</tr></thead><tbody>${matrix.discounts.map((r,i)=>`<tr><th>${pct(r)}</th>${matrix.cells[i].map((value,j)=>`<td class="${i===2&&j===2?'central-cell':''} ${MPV.finite(value)&&current.quote&&value>current.quote.price?'pos':''}">${number(value,1)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }
  function renderRatios() {
    if(!$('valuation-ratios'))return;const m=metrics(), cur=current.detail?.currency||'USD';
    $('valuation-ratios').innerHTML=`<dl class="company-profile">${[['Capitalisation estimée',million(m.marketCap)+' M '+cur],['EV approchée',million(m.ev)+' M '+cur],['PER annuel',number(m.pe)+'×'],['PER moyen 5 clôtures',number(m.historicalPE)+'×'],['EV / EBITDA approché',number(m.evEbitda)+'×'],[m.fcfBasis==='corporels et incorporels'?'EV / FCF élargi':'EV / FCF',number(m.evFcf)+'×'],[m.fcfBasis==='corporels et incorporels'?'Price / FCF élargi':'Price / FCF',number(m.priceFcf)+'×'],[m.fcfBasis==='corporels et incorporels'?'FCF Yield élargi':'FCF Yield',pct(m.fcfYield)]].map(([l,v])=>`<dt>${l}</dt><dd>${v.startsWith('—')?'—':v}</dd>`).join('')}</dl><details><summary>Période, formules et limites</summary><p>${esc(m.reason)}</p><small>Exercice ${esc(current.detail?.periodEnd||'—')} · ${esc(cur)} · cours ${current.quote?date(new Date(current.quote.at).toISOString()):'indisponible'}. EV = capitalisation + dette nette + préférentielles + intérêts minoritaires. FCF = CFO − capex corporels ; FCF Yield = FCF / capitalisation. PER = cours / BPA dilué annuel. Historique = moyenne des cinq PER aux clôtures fiscales, cours non ajustés et BPA comparable.</small></details>`;
  }
  async function loadChart(kind, force = false) {
    const active=current;if($('load-chart'))$('load-chart').disabled=true;
    try{const rows=await MPMarket.history(active.row.symbol,kind,{force,signal:active.controller.signal,onStatus:message=>{if(current===active&&$('price-note'))$('price-note').textContent=message}});if(current!==active)return;if(kind==='intraday'){active.intraday=rows;active.pricePeriod='1d'}else if(kind==='max'){active.maxHistory=rows;active.pricePeriod='max'}else{active.history=rows;active.pricePeriod=active.pricePeriod||'1y'}if(active.tab==='overview')overview($('panel-overview'))}
    catch(e){if(current===active&&$('price-note'))$('price-note').textContent=safeError(e)}finally{if(current===active&&$('load-chart'))$('load-chart').disabled=false}
  }
  function drawPrices() {
    const daily=current.history||[], last=daily.at(-1)?.date, first=daily[0]?.date;
    const periods=[['1w','1S',7],['1m','1M',30],['6m','6M',183],['1y','1A',365],['5y','5A',1826]].filter(([, ,days])=>last&&Date.parse(last)-Date.parse(first)>=Math.min(days-3,days*.8)*86400000);
    const buttons=periods.map(([k,label])=>`<button data-price-period="${k}" class="${current.pricePeriod===k?'selected':''}">${label}</button>`).join('');
    $('price-periods').innerHTML=(current.intraday?'<button data-price-period="1d">1J</button>':'')+buttons+(current.maxHistory?'<button data-price-period="max">Max</button>':'');
    if(daily.length){$('load-chart').textContent='Consulter la courbe en cache (24 h)';$('price-note').innerHTML='Cours de clôture ajustés des splits, sans dividendes. Horaires dans le fuseau du marché.<div class="actions"><button id="reload-chart" class="text-button">Actualiser auprès de la source</button><button id="load-intraday" class="text-button">Explorer la dernière séance</button><button id="load-max" class="text-button">Charger le maximum disponible</button></div>';$('reload-chart').onclick=()=>loadChart('daily',true);$('load-intraday').onclick=()=>loadChart('intraday');$('load-max').onclick=()=>loadChart('max')}
    const draw=()=>{const period=current.pricePeriod;let points=period==='1d'?(current.intraday||[]):period==='max'?(current.maxHistory||[]):daily;
      if(period==='1d'&&points.length){const latest=points.at(-1).date.slice(0,10);points=points.filter(p=>p.date.startsWith(latest))}
      const days=periods.find(p=>p[0]===period)?.[2];if(days&&last)points=points.filter(p=>Date.parse(p.date)>=Date.parse(last)-days*86400000);
      plot('price-chart',points,'close','price',false,points[0]?.currency||'USD');$('price-periods').querySelectorAll('button').forEach(b=>b.classList.toggle('selected',b.dataset.pricePeriod===period))};
    if(!periods.some(p=>p[0]===current.pricePeriod)&&!['1d','max'].includes(current.pricePeriod))current.pricePeriod=periods.at(-1)?.[0];
    $('price-periods').onclick=e=>{const p=e.target.closest('[data-price-period]')?.dataset.pricePeriod;if(p){current.pricePeriod=p;draw()}};draw();
  }
  function earnings(el) {
    const e=latestEvent(current.row.symbol), a=current.detail?.annual?.[0];
    el.innerHTML=`<div class="analysis-card"><div class="eyebrow">PROCHAINE PUBLICATION CONNUE</div><h3>${e?date(e.date):'Date non disponible'}</h3>${e?`<div class="countdown">${MP.dayDistance(e.date)===0?'Aujourd’hui':'J − '+MP.dayDistance(e.date)}</div><p>${esc(eventTime(e))}</p><span class="status-pill">${esc(eventStatus(e))}</span><small>${esc(e.source||'Finnhub')} · dates susceptibles de changer</small>`:'<p>Actualise le calendrier Finnhub pour charger les dates annoncées. Une date absente ne signifie pas une absence de résultats.</p>'}<button id="company-calendar" class="secondary wide">Ouvrir le calendrier</button></div><div class="analysis-card"><h3>Derniers résultats annuels disponibles</h3><small>Exercice clos le ${esc(a?.end||'—')} · SEC EDGAR · ${esc(current.detail?.currency||'USD')}</small><div class="dcf-totals">${kpi('Chiffre d’affaires',million(a?.revenue)+' M USD')}${kpi('Résultat net',million(a?.netIncome)+' M USD')}${kpi('BPA dilué',money(a?.eps))}${kpi('FCF',million(a?.fcf)+' M USD')}</div>${sources()}</div>`;
    $('company-calendar').onclick=()=>{$('company-dialog').close();document.querySelector('[data-tab="calendar"]').click()};
  }
  async function refreshQuote(force = false) {
    const active=current;let cacheHit=false;$('company-refresh').disabled=true;$('company-load-state').textContent='Chargement du cours · les appels sont espacés pour respecter les quotas…';
    try{const q=await MPMarket.quote(active.row.symbol,{force,signal:active.controller.signal,onStatus:message=>{if(message.startsWith('Cache local'))cacheHit=true;if(current===active)$('company-load-state').textContent=message}});if(current!==active)return;active.quote=q;document.dispatchEvent(new Event('mp-analysis'));$('company-load-state').textContent=(MPV.quoteUsable(q,q.currency)?(cacheHit?'Cache local · reçu le '+date(q.fetchedAt):'Cours actualisé auprès de Twelve Data'):'Cours ancien : valorisation non évaluable')+' · '+new Date(q.at).toLocaleString('fr-FR')+' · '+q.currency;header();if(active.tab!=='valuation')renderPanel();else{renderValuationResults();renderRatios()}drawResearch()}
    catch(e){if(current===active)$('company-load-state').textContent=safeError(e)}finally{if(current===active)$('company-refresh').disabled=false}
  }
  async function open(symbol) {
    const row=companyIndex.get(symbol);if(!row)return;const cached=cachedFacts(row);
    current?.controller.abort();
    const token=++serial;
    current={reading:{},openDetails:{},row:safeSummary(row),detail:cached,quote:MPMarket.peek(symbol),tab:'overview',scenario:'central',scenarios:MPV.defaults(cached),controller:new AbortController(),dirty:{},savedScenarios:MPV.defaults(null)};
    $('company-content').innerHTML='<div id="company-heading"></div><div class="company-toolbar"><small id="company-load-state" role="status">Chargement des comptes publics…</small><button id="company-refresh" class="text-button">Actualiser le cours</button></div><div class="company-sticky"><div id="company-tabs" class="company-tabs" role="tablist" aria-label="Analyse entreprise"></div><button id="company-back" class="company-back" aria-label="Fermer et revenir">‹</button></div><div id="company-panels"></div>';
    $('company-refresh').onclick=()=>refreshQuote(true);$('company-back').onclick=()=>$('company-dialog').close();
    $('company-tabs').onclick=e=>{const t=e.target.closest('[data-company-tab]')?.dataset.companyTab;if(t&&t!==current.tab){const dialog=$('company-dialog');current.reading[current.tab]=dialog.scrollTop;current.openDetails[current.tab]=Array.from($('panel-'+current.tab).querySelectorAll('details[open][id]'),d=>d.id);current.tab=t;render();for(const id of current.openDetails[t]||[])if($(id))$(id).open=true;$('tab-'+t).focus({preventScroll:true});dialog.scrollTop=current.reading[t]??Math.min(current.reading[Object.keys(current.reading).at(-1)]||0,$('company-heading').offsetHeight);}};
    const saved=state.companies[symbol]?.scenarios;if(saved&&Object.keys(NAMES).every(k=>saved[k]&&typeof saved[k]==='object'))current.scenarios=structuredClone(saved);current.savedScenarios=structuredClone(current.scenarios);for(const[k,a]of Object.entries(state.companies[symbol]?.drafts||{})){if(NAMES[k]){current.scenarios[k]=structuredClone(a);current.dirty[k]=true;current.edited=true}}
    render();if(!$('company-dialog').open)$('company-dialog').showModal();document.dispatchEvent(new CustomEvent('mp-company-open',{detail:symbol}));
    try{if(row.attemptedAt&&row.cik){const detail=await getJSON(SEC_DATA_BASE+encodeURIComponent(symbol)+'.json',{signal:current.controller.signal});if(token!==serial)return;if(!Array.isArray(detail.annual)||detail.symbol!==symbol||(detail.cik&&row.cik&&Number(detail.cik)!==Number(row.cik))||!detail.annual.every(r=>r===null||typeof r==='object'&&MP.validDate(r.end)))throw Error('États financiers non disponibles.');current.detail=detail;cacheFacts(symbol,detail);if(!saved&&!current.edited){current.scenarios=MPV.defaults(detail);current.savedScenarios=structuredClone(current.scenarios)}if(current.edited&&current.tab==='valuation'){header();renderValuationResults();renderRatios();}else render();$('company-load-state').textContent='Comptes annuels SEC · clôture '+(detail.periodEnd||'non disponible')+' · '+(detail.currency||'devise indisponible');drawResearch()}else $('company-load-state').textContent='Collecte SEC encore en attente. Le DCF manuel reste disponible.'}
    catch(e){if(token===serial)$('company-load-state').textContent=(cached?'Comptes en cache · clôture '+cached.periodEnd+'. ':'')+safeError(e)}
    if(token===serial&&s.key&&!storageLocked)refreshQuote();
  }
  $('company-dialog').addEventListener('close',()=>{if($('company-dialog').open)return;serial++;current?.controller.abort();current=null;document.dispatchEvent(new Event('mp-analysis'));});
  $('valuation-threshold').value=state.threshold*100;
  $('valuation-settings').onsubmit=e=>{e.preventDefault();const raw=$('valuation-threshold').value, threshold=raw.trim()===''?NaN:Number(raw)/100;if(!MPV.finite(threshold)||threshold<0||threshold>=1){$('valuation-settings-status').textContent='Choisis un seuil entre 0 % inclus et 100 % exclu.';return}try{write({...state,threshold});document.dispatchEvent(new Event('mp-analysis'));$('valuation-settings-status').textContent='Seuil enregistré.';drawResearch()}catch(e){$('valuation-settings-status').textContent=safeError(e)}};
  $('dcf-export').onclick=()=>{const url=URL.createObjectURL(new Blob([storageIssue&&analysisOriginal?analysisOriginal:JSON.stringify({version:4,...state},null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='hypotheses-dcf.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
  function thesisContext() {
    if(!current)return null;
    const scenarios=structuredClone(current.scenarios);
    for(const name of Object.keys(scenarios)) if(current.dirty[name]) scenarios[name].confirmed=false;
    return {row:current.row,detail:current.detail,scenarios,scenario:current.scenario,quote:current.quote,threshold:state.threshold};
  }
  async function loadThesisFacts(row,signal) {
    const cached=cachedFacts(row);
    if(cached?.cik && Number(cached.cik)===Number(row.cik) && cached.updatedAt===row.updatedAt) return cached;
    if(!row.cik||!row.periodEnd||!row.attemptedAt)return null;
    const d=await getJSON(SEC_DATA_BASE+encodeURIComponent(row.symbol)+'.json',{signal});
    if(d.symbol!==row.symbol||Number(d.cik)!==Number(row.cik)||d.periodEnd!==row.periodEnd||!Array.isArray(d.annual)||d.annual.length>10||!d.annual.every(r=>r===null||MP.validDate(r?.end)))throw Error('Comptes annuels non comparables.');
    cacheFacts(row.symbol,d);return cachedFacts(row);
  }
  function reloadPersonal() {
    state=MPPrivate.readAnalysis()||MPPrivate.emptyAnalysis();
    storageIssue='';$('valuation-threshold').value=state.threshold*100;
  }
  window.MPCompany={open,summary,threshold:()=>state.threshold,thesisContext,cachedFacts,loadThesisFacts,reloadPersonal,hasLocal:symbol=>Boolean(state.companies[symbol]||facts[symbol]||MPMarket.peek(symbol)),sector:symbol=>facts[symbol]?.sector||null};
  drawResearch();
})();
