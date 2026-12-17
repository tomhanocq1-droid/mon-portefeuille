/* Public SEC data is deliberately kept separate from private portfolio storage. */
s.research ??= {}; s.watch ??= []; s.manualEvents ??= [];
$('fmp-key').value = s.fmpKey || ''; $('fh-key').value = s.fhKey || '';
$('research-save').onclick = () => { try { const next = { ...s, fmpKey: $('fmp-key').value.trim(), fhKey: $('fh-key').value.trim() }; save(next); s = next; notifyUser('Clés enregistrées sur cet appareil.'); document.dispatchEvent(new Event('mp-keys')); } catch (e) { alert(safeError(e)); } };
// Raw public files follow data commits even when a GITHUB_TOKEN push does not rebuild Pages.
const SEC_DATA_BASE = location.hostname === 'tomhanocq1-droid.github.io' ? 'https://raw.githubusercontent.com/tomhanocq1-droid/mon-portefeuille/main/data/sec/' : './data/sec/';
let secData = null, screenFilter = 'all', screenLimit = 50, loadingSEC = false;
const formatRatio = (value, index) => !MP.finite(value) ? '—' : index === 3 ? value.toLocaleString('fr-FR', { maximumFractionDigits: 2 }) + '×' : (value * 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 }) + ' %';
function safeSummary(row) {
  if(row.periodEnd && (!MP.validDate(row.periodEnd)||MP.dayDistance(row.periodEnd)>0))return {...row,values:Array(6).fill(null),status:'unavailable',reasons:Array(6).fill('Date d’exercice incohérente : aucun critère validé automatiquement.')};
  const stale = row.periodEnd && MP.dayDistance(row.periodEnd) < -550;
  return stale ? { ...row, values: Array(6).fill(null), status: 'stale', reasons: Array(6).fill('Exercice trop ancien : données à actualiser.') } : row;
}

let advancedFilters={},screenOrder='quality', companyIndex=new Map(), prepared=[], catalogDay='', secRequest=null;
const searchKey=text=>text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleUpperCase('fr');
const criteriaLabels=['CA','FCF','ROCE','Dette','Actions','Marge','Prix'];
const criterionNames=['Croissance du chiffre d’affaires','Croissance du FCF','ROCE moyen','Dette nette / FCF','Évolution des actions','Marge de FCF','Valorisation personnelle'];
const asPercent=n=>MP.finite(n)?(n*100).toLocaleString('fr-FR',{maximumFractionDigits:1})+' %':'—';
function prepareCompanies(){
  catalogDay=MP.localISO();
  prepared=(secData?.companies||[]).map(raw=>{
    const row=safeSummary(raw),checks=MP.checks(row);
    return {...row,checks,score:checks.filter(v=>v===true).length,known:checks.filter(v=>v!==null).length,searchKey:searchKey(row.symbol+' '+row.name)};
  });
  prepared.sort((a,b)=>b.score-a.score||b.known-a.known||a.symbol.localeCompare(b.symbol));
  companyIndex=new Map(prepared.map(row=>[row.symbol,row]));
}
function checkStrip(checks){
  return '<div class="checks">'+checks.map((v,i)=>{
    const state=v===true?'Validé':v===false?'Non validé':'Indisponible',name=criterionNames[i]+' · '+state;
    return `<span class="check ${v===true?'pass':v===false?'fail':''}" role="img" aria-label="${name}" title="${name}"><b aria-hidden="true">${v===true?'✓':v===false?'×':'−'}</b>${criteriaLabels[i]}</span>`;
  }).join('')+'</div>';
}
function valuationFor(row){return window.MPCompany?.hasLocal(row.symbol)?window.MPCompany.summary(row):null;}
function matchesAdvanced(row,v){
  const values={cap:v?.metrics?.currency==='USD'&&MP.finite(v.metrics.marketCap)?v.metrics.marketCap/1e6:null,growth:row.values?.[0],roce:row.values?.[2],debt:row.values?.[3],safety:v?.safety,yield:v?.metrics?.fcfYield,upside:v?.upside};
  for(const [key,limit] of Object.entries(advancedFilters)){
    if(key==='sector'){if((row.sector||v?.sector)!==limit)return false;continue;}
    const value=values[key],scaled=['cap','debt'].includes(key)?limit:limit/100;
    if(!MP.finite(value)||(key==='debt'?value>scaled:value<scaled))return false;
  }
  return true;
}
function drawResearch(){
  if(catalogDay!==MP.localISO())prepareCompanies();
  const search=searchKey($('research-query').value.trim()),sort=screenOrder;
  const byValue=['7','global6','quality-value'].includes(screenFilter)||sort!=='quality'||Object.keys(advancedFilters).length>0;
  const watch=new Set(s.watch), valuations=new Map(),strategy=window.MPStrategyUI?.context();
  function valued(row){if(!valuations.has(row.symbol))valuations.set(row.symbol,valuationFor(row));return valuations.get(row.symbol);}
  const rows=prepared.filter(r=>{
    if(search&&!r.searchKey.includes(search))return false;
    if(screenFilter==='watch'&&!watch.has(r.symbol)||screenFilter==='pending'&&(!r.cik||r.attemptedAt)||screenFilter==='incomplete'&&(r.cik&&!r.attemptedAt||r.known===6))return false;
    if((screenFilter==='5'||screenFilter==='6')&&!MP.qualityMatch(r.checks,Number(screenFilter)))return false;
    const v=byValue?valued(r):null;
    if(screenFilter==='7'&&v?.global!==7||screenFilter==='global6'&&!(v?.global>=6)||screenFilter==='quality-value'&&!(r.score>=5&&r.known===6&&v?.valuation===true))return false;
    if(strategy&&!strategy.filter(r,valued))return false;
    return !Object.keys(advancedFilters).length||matchesAdvanced(r,v);
  });
  if(strategy?.rank)rows.sort((a,b)=>strategy.compare(a,b,valued));
  else if(sort!=='quality'){
    const metric=r=>sort==='safety'?valued(r)?.safety:sort==='yield'?valued(r)?.metrics?.fcfYield:valued(r)?.upside;
    rows.sort((a,b)=>(metric(b)??-Infinity)-(metric(a)??-Infinity)||0);
  }
  $('screen-count').textContent=rows.length.toLocaleString('fr-FR')+' entreprise'+(rows.length===1?'':'s');
  $('screen-results').innerHTML=rows.slice(0,screenLimit).map(r=>{
    const v=valued(r), starred=watch.has(r.symbol), sector=r.sector||v?.sector;
    const hint=!r.cik?'Correspondance SEC indisponible':!r.attemptedAt?'Non analysée · collecte à venir':r.status==='stale'?'Exercice trop ancien':r.known+'/6 évaluables'+(r.year?' · '+r.year:'');
    const score=r.known===6?r.score+'/6':r.known?r.score+' validés':'—';
    return `<article class="stock-card"><button class="stock-main" data-company="${esc(r.symbol)}"><strong>${esc(r.symbol)}</strong><small>${esc(r.name)}${sector?' · '+esc(sector):''}</small></button><span class="score-box" aria-label="Score de qualité ${score}"><strong>${score}</strong></span><button class="star-button ${starred?'on':''}" data-watch="${esc(r.symbol)}" aria-pressed="${starred}" aria-label="${starred?'Retirer':'Ajouter'} ${esc(r.symbol)} ${starred?'des':'aux'} favoris">${icon('star')}</button><small class="card-context">${esc(hint)}${v?.global!=null?' · Global '+v.global+'/7':''}${MP.finite(v?.upside)?' · Potentiel '+asPercent(v.upside):MP.finite(v?.indicativeUpside)?' · Potentiel indicatif '+asPercent(v.indicativeUpside):''}</small>${strategy?.line(r,valued)||''}${checkStrip([...r.checks,v?.valuation??null])}<small class="card-context valuation-line">${esc(v?.reason||(v?.valuation==null?'Valorisation indisponible · cours et scénario personnel requis.':'Scénario personnel confirmé.'))}</small></article>`;
  }).join('')||(loadingSEC&&!secData?'<div role="status" class="skeleton">Chargement du catalogue…</div>':'<div class="empty-state"><strong>'+(secData?'Aucune entreprise pour ce filtre':'Catalogue indisponible')+'</strong><p>'+(secData?'Modifie la recherche ou les seuils.':'Actualise pour consulter les sociétés du Nasdaq.')+'</p></div>');
  $('screen-more').classList.toggle('hidden',rows.length<=screenLimit);
  const count=Object.keys(advancedFilters).length;
  $('open-filters').setAttribute('aria-label','Filtres avancés'+(count?' · '+count+' actifs':''));
  $('open-filters').classList.toggle('applied',count>0);
}
function loadSEC(){
  if(!secRequest)secRequest=fetchSEC().finally(()=>{secRequest=null;});
  return secRequest;
}
async function fetchSEC() {
  loadingSEC = true; if(!secData)drawResearch(); $('research-refresh').disabled = true;
  $('research-status').textContent = 'Actualisation des données publiques…';
  try {
    const data = await getJSON(SEC_DATA_BASE + 'index.json');
    if (![1,2,3].includes(data.version) || !Array.isArray(data.companies) || !data.companies.every(r => r && typeof r.symbol === 'string' && /^[A-Z0-9.-]+$/.test(r.symbol) && typeof r.name === 'string' && (r.values === undefined || Array.isArray(r.values) && r.values.length === 6 && r.values.every(v => v === null || MP.finite(v))))) throw Error('Catalogue SEC invalide.');
    secData=data;prepareCompanies();const progress=MP.collectionProgress(data.companies);
    $('universe-count').textContent = progress.total.toLocaleString('fr-FR') + ' titres';
    $('sec-progress').style.width = Math.min(100, 100 * progress.analyzed / Math.max(1, progress.total)) + '%';
    $('sec-coverage').textContent = progress.analyzed.toLocaleString('fr-FR')+' / '+progress.total.toLocaleString('fr-FR')+' analysés · '+progress.pending+' à traiter · '+progress.unmapped+' sans correspondance SEC';
    const age = data.generatedAt ? Math.floor((Date.now() - Date.parse(data.generatedAt)) / 86400000) : null;
    $('research-status').textContent = data.generatedAt ? 'Données du ' + new Date(data.generatedAt).toLocaleDateString('fr-FR') + (age > 8 ? ' · Mise à jour en retard.' : ' · Classement par score.') : 'Traitement SEC en attente de sa première exécution.';
    drawResearch();document.dispatchEvent(new Event('mp-catalog'));return true;
  } catch (error) {
    $('research-status').textContent = (secData ? 'Dernier catalogue conservé. ' : 'Catalogue indisponible. ') + safeError(error);
    if (!secData) $('sec-coverage').textContent = 'Première collecte SEC en attente';
    drawResearch();return false;
  } finally { loadingSEC=false; $('research-refresh').disabled=false;if(!secData)drawResearch(); }
}
function toggleWatch(symbol) {
  try { const next = { ...s, watch: s.watch.includes(symbol) ? s.watch.filter(x => x !== symbol) : [...s.watch, symbol] }; save(next); s = next; drawResearch(); drawCalendar(); document.dispatchEvent(new Event("mp-watch")); feedbackOnTap(); } catch (e) { alert(safeError(e)); }
}
async function showCompany(symbol) {
  try { if(!window.MPCompany)throw Error('La fiche n’a pas pu être chargée. Ferme puis rouvre l’application pour terminer sa mise à jour.');const startedOn=viewRevision;if(!secData)await loadSEC();if(startedOn!==viewRevision)return; if(!companyIndex.has(symbol)){notifyUser(secData?'Cette société ne figure pas dans le catalogue Nasdaq.':'Catalogue indisponible. Réessaie après actualisation.');return;} await window.MPCompany.open(symbol); }
  catch(error) { $('company-dialog').close();$('research-status').textContent='Fiche indisponible. '+safeError(error); }
}
$('research-query').oninput = () => { screenLimit = 50; drawResearch(); };
$('screen-more').onclick = () => { screenLimit += 50; drawResearch(); };
$('research-refresh').onclick = loadSEC;
$('screen-filters').onclick = e => { const b = e.target.closest('[data-score]'); if (!b) return; screenFilter = b.dataset.score; screenLimit = 50; $('screen-filters').querySelectorAll('button').forEach(x => { x.classList.toggle('selected', x === b); x.setAttribute('aria-pressed', x === b); }); drawResearch(); };
$('screen-results').onclick = e => { const star=e.target.closest('[data-watch]'); if(star){toggleWatch(star.dataset.watch);return;} const card=e.target.closest('.stock-card'); if(card)showCompany(card.querySelector('[data-company]').dataset.company); };
$('company-dialog').addEventListener('click', e => { if (e.target === e.currentTarget) e.currentTarget.close(); });
document.addEventListener('mp-tab', e => { if(e.detail==='screener'){if(secData)drawResearch();else loadSEC();} });
$('diagnose').onclick = async () => { $('diag-result').textContent = 'Vérification en cours…'; await loadSEC(); $('diag-result').textContent = (secData ? 'SEC : catalogue disponible.' : 'SEC : collecte non disponible.') + '\n' + (s.fhKey ? 'Finnhub : clé présente sur cet appareil. Utilise Actualiser dans le calendrier pour tester.' : 'Finnhub : aucune clé enregistrée.'); };
drawResearch();
