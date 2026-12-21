/* Navigation and local display preferences. History stores view and selection identifiers on this device. */
const researchPages=['discovery','monitor','archive','agenda'];
const pages = [...researchPages,'home', 'screener', 'radar', 'favorites', 'calendar', 'transactions', 'settings'];
const scrollPositions = new Map();
let activePage = 'discovery', positionId = null, viewRevision = 0;
const pageControl = name => document.querySelector('nav [data-tab="'+name+'"]');
const seenDate = raw => raw ? new Date(raw).toLocaleString('fr-FR',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}) : 'Date inconnue';
function displayPage(name, reset=false) {
  if (!pages.includes(name)) name='discovery';
  if(name!==activePage) scrollPositions.set(activePage,window.scrollY);
  viewRevision++;
  activePage=name;
  const secondary=!researchPages.includes(name);
  $('analysis-nav').classList.toggle('hidden',secondary);
  $('portfolio-nav').classList.toggle('hidden',!secondary);
  $('analysis-return').classList.toggle('hidden',!secondary);
  for(const key of pages)if(key!=='agenda')$(key).classList.toggle('hidden',key!==(name==='agenda'?'calendar':name));
  document.querySelectorAll('nav [data-tab]').forEach(button=>{
    const active=button.dataset.tab===(['settings','transactions'].includes(name)?'home':name);
    button.classList.toggle('active',active);
    if(active)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');
  });
  document.dispatchEvent(new CustomEvent('mp-tab',{detail:name}));
  scrollTo(0,reset?0:scrollPositions.get(name)||0);
}
function visitPage(name, reset=false) {
  if(!pages.includes(name))return;
  if(name!==activePage)history.pushState({mpPage:name},'');
  displayPage(name,reset);
}
function markDialog(id, target) {
  if(history.state?.mpDialog===id)return;
  history.pushState({mpPage:activePage,mpDialog:id,target},'');
}
function openSheet(id,target) { if(!$(id).open)$(id).showModal();markDialog(id,target); }
function openPosition(id){
  const pos=calc().p[id],asset=s.assets[id]||{},form=$('asset-form');
  if(!pos||pos.q<=0)return;
  positionId=id;
  $('position-title').textContent=pos.name||id;
  $('position-summary').innerHTML='<small>'+esc(asset.symbol||id)+' · '+pos.q.toLocaleString('fr-FR')+' titres</small><p>Prix de revient unitaire '+euro(pos.cost/pos.q)+'</p><p>Dernier cours en euros '+euro(asset.price)+'</p>';
  form.elements.symbol.value=asset.symbol||'';form.elements.currency.value=asset.currency||'EUR';form.elements.price.value='';
  $('asset-error').textContent='';
  openSheet('position-dialog',id);
}
$('asset-form').onsubmit=e=>{
  e.preventDefault();const form=e.currentTarget,old=s.assets[positionId]||{},currency=form.elements.currency.value.trim().toUpperCase();
  const raw=form.elements.price.value.trim(),price=Number(raw),symbol=form.elements.symbol.value.trim().toUpperCase();
  if(raw&&(!MP.finite(price)||price<=0)){$('asset-error').textContent='Le cours doit être positif.';return;}
  const manual=raw?{price,updatedAt:null,stamp:'Manuel '+new Date().toLocaleDateString('fr-FR')}:{};
  const changed=symbol!==old.symbol||currency!==(old.currency||'EUR');
  const asset={...old,...(changed?{updatedAt:null,stamp:'Ancien cours en euros, à vérifier'}:{}),symbol,currency,...manual};
  try{
    const invalidate=changed||Boolean(raw);
    const next={...s,chartPriceSweep:invalidate?sweepAfterPositionEdit(s,positionId):s.chartPriceSweep,assets:{...s.assets,[positionId]:asset}};
    save(next);if(invalidate){refreshController?.abort();refreshRun=null;}s=next;render();$('position-dialog').close();notifyUser('Position mise à jour.');
  }catch(error){$('asset-error').textContent=safeError(error);}
};
function fillFilters(){
  const form=$('filters-form'),sector=form.elements.sector,was=advancedFilters.sector||'';
  $('screen-sort').value=screenOrder;
  const values=new Set(prepared.map(row=>row.sector||window.MPCompany?.sector(row.symbol)).filter(Boolean));
  if(was)values.add(was);
  sector.innerHTML='<option value="">Tous les secteurs</option>'+[...values].sort().map(v=>'<option>'+esc(v)+'</option>').join('');
  sector.disabled=!values.size;sector.title=values.size?'':'Secteur absent du catalogue et des fiches en cache';
  if(!values.size)sector.options[0].text='Secteur indisponible';
  for(const el of form.elements)if(el.name)el.value=advancedFilters[el.name]??'';
}
$('open-filters').onclick=()=>{fillFilters();openSheet('filters-dialog');};
$('filters-form').onsubmit=e=>{
  e.preventDefault();advancedFilters={};screenOrder=$('screen-sort').value;
  for(const [key,val] of new FormData(e.target))if(val.trim()!=='')advancedFilters[key]=key==='sector'?val:Number(val);
  screenLimit=50;drawResearch();$('filters-dialog').close();
};
$('clear-advanced').onclick=()=>{for(const el of $('filters-form').elements)if(el.name)el.value='';$('screen-sort').value='quality';};
function drawFavorites(){
  const nextDates=new Map();
  for(const e of mergedEvents('all'))if(e.date>=MP.localISO()&&!nextDates.has(e.symbol))nextDates.set(e.symbol,e.date);
  const items=s.watch.map(symbol=>{
    const row=companyIndex.get(symbol),v=row?valuationFor(row):null;
    return {symbol,row,v,quote:MPMarket.peek(symbol),date:nextDates.get(symbol)};
  });
  const sort=$('favorites-sort').value;
  const knownFirst=(a,b)=>MP.finite(a)&&MP.finite(b)?b-a:MP.finite(a)?-1:MP.finite(b)?1:0;
  items.sort((a,b)=>(sort==='date'?(a.date||'9999').localeCompare(b.date||'9999'):sort==='safety'?knownFirst(a.v?.safety,b.v?.safety):sort==='score'?knownFirst(a.v?.global,b.v?.global)||knownFirst(a.row?.known?a.row.score:null,b.row?.known?b.row.score:null):0)||(a.row?.name||a.symbol).localeCompare(b.row?.name||b.symbol,'fr'));
  $('favorites-count').textContent=items.length+' société'+(items.length>1?'s':'')+' suivie'+(items.length>1?'s':'');
  function amount(v,c){return MP.finite(v)&&c?v.toLocaleString('fr-FR',{maximumFractionDigits:2})+' '+esc(c):'—';}
  function metric(label,value){return '<div><small>'+label+'</small><b>'+value+'</b></div>';}
  $('favorite-list').innerHTML=items.map(({symbol,row,v,quote,date})=>{
    const quality=row?.known===6?row.score+'/6':row?.known?row.score+' validés · '+row.known+'/6 évaluables':'Non évaluée';
    return '<article class="favorite-card"><div class="favorite-head"><button class="stock-main" data-fav-company="'+esc(symbol)+'"><strong>'+esc(symbol)+'</strong><small>'+esc(row?.name||'Nom indisponible')+'</small></button><button class="star-button on" data-fav-remove="'+esc(symbol)+'" aria-label="Retirer '+esc(symbol)+' des favoris">'+icon('star')+'</button></div><div class="favorite-metrics">'+metric('Dernier cours connu',amount(quote?.price,quote?.currency))+metric('Variation de séance',asPercent(quote?.change))+metric('Qualité',quality)+metric('Score global',v?.global!=null?v.global+'/7':'—')+metric(v?.valuation==null&&MP.finite(v?.indicativeSafety)?'Décote indicative':'Marge de sécurité',asPercent(v?.safety??v?.indicativeSafety))+metric(v?.reviewed?'Valeur personnelle':'Valeur indicative',amount(v?.intrinsic,v?.currency))+'</div><small>'+esc(quote?'Cours du '+seenDate(quote.at):'Aucun cours en cache')+'</small><small>Prochains résultats · '+(date?esc(new Date(date+'T12:00:00').toLocaleDateString('fr-FR')):'Date inconnue')+'</small></article>';
  }).join('')||'<div class="empty-state"><strong>Aucun favori</strong><p>Touche l’étoile d’une société dans Explorer pour la suivre ici.</p><button class="secondary" data-go="screener">Ouvrir Explorer</button></div>';
}
function drawHomeEvent(){
  const e=mergedEvents('watch').find(e=>e.date>=MP.localISO());
  $('home-next').innerHTML=e?eventCompany(e.symbol)+'<small>'+esc(new Date(e.date+'T12:00:00').toLocaleDateString('fr-FR',{day:'numeric',month:'long'}))+' · '+esc(eventTime(e))+' · '+esc(eventStatus(e))+'</small>':'<small>Aucune date connue pour les positions et les favoris.</small>';
}
function sourceInfo(){
  const times=Object.values(s.assets).map(a=>a.updatedAt).filter(MP.finite);
  const cal=Object.values(calendarCache).map(c=>c.at).filter(MP.finite);
  $('source-times').textContent='Twelve Data · '+(s.key?'clé enregistrée':'clé absente')+(times.length?' · dernier cours reçu le '+seenDate(Math.max(...times)):' · aucun cours daté')+'. Finnhub · '+(s.fhKey?'clé enregistrée':'clé absente')+(cal.length?' · calendrier du '+seenDate(Math.max(...cal)):'')+'. SEC · '+(secData?$('sec-coverage').textContent:'couverture disponible dans Explorer')+'.';
}
$('favorites-sort').onchange=drawFavorites;
$('history-link').onclick=()=>{visitPage('transactions');$('operation-history').focus({preventScroll:true});$('operation-history').scrollIntoView();};
$('export-operations').onclick=()=>{
  const keys=['date','type','id','name','qty','amount','fee','currency'];
  const quoted=value=>{
    let text=String(value??'');
    if(/^[=+\-@\t\r]/.test(text))text="'"+text;
    return '"'+text.replaceAll('"','""')+'"';
  };
  const rows=[['Date','Type','Identifiant','Nom','Quantité','Montant EUR','Frais EUR','Devise'],...s.trades.map(t=>keys.map(k=>t[k]))];
  const url=URL.createObjectURL(new Blob(['\uFEFF'+rows.map(row=>row.map(quoted).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='operations-portefeuille.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
document.addEventListener('click',e=>{
  const button=e.target.closest('button');
  if(button?.dataset.tab)visitPage(button.dataset.tab,button.dataset.tab==='transactions');
  else if(button?.dataset.go)visitPage(button.dataset.go);
  else if(button?.hasAttribute('data-back-home')){if(history.state?.mpPage===activePage&&['settings','transactions'].includes(activePage))history.back();else visitPage('home');}
  else if(button?.hasAttribute('data-dismiss'))button.closest('dialog')?.close();
  else if(button?.dataset.favRemove)toggleWatch(button.dataset.favRemove);
  else if(button?.dataset.favCompany||button?.dataset.eventCompany)showCompany(button.dataset.favCompany||button.dataset.eventCompany);
});
for(const dialog of document.querySelectorAll('dialog')){
  dialog.addEventListener('close',()=>{if(!dialog.open&&history.state?.mpDialog===dialog.id)history.back();});
}
document.addEventListener('mp-company-open',e=>markDialog('company-dialog',e.detail));
window.addEventListener('popstate',e=>{
  const state=e.state||{};
  for(const d of document.querySelectorAll('dialog[open]'))if(d.id!==state.mpDialog)d.close();
  if(activePage!==(state.mpPage||'discovery'))displayPage(state.mpPage||'discovery');
  if(state.mpDialog==='thesis-dialog')window.MPConvictionUI?.reopen(state.target);
  if(state.mpDialog==='report-dialog')window.MPDiscoveryUI?.report(state.target);
  if(state.mpDialog==='strategy-dialog')window.MPStrategyUI?.open();
  if(state.mpDialog==='position-dialog')openPosition(state.target);
  if(state.mpDialog==='refresh-dialog')openSheet('refresh-dialog');
  if(state.mpDialog==='filters-dialog'){fillFilters();openSheet('filters-dialog');}
  if(state.mpDialog==='company-dialog'&&!$('company-dialog').open)showCompany(state.target);
});
document.addEventListener('mp-tab',e=>{
  if(e.detail==='favorites'){drawFavorites();if(!secData&&s.watch.length)loadSEC();}
  if(e.detail==='home')drawHomeEvent();
  if(e.detail==='settings')sourceInfo();
});
for(const evt of ['mp-catalog','mp-watch','mp-calendar','mp-portfolio','mp-keys','mp-analysis']){
  document.addEventListener(evt,()=>{if(activePage==='favorites')drawFavorites();if(activePage==='home')drawHomeEvent();if(activePage==='settings')sourceInfo();});
}
if('scrollRestoration' in history)history.scrollRestoration='manual';
const initial=history.state?.mpPage||(location.hash==='#portefeuille'?'home':'discovery');
history.replaceState({mpPage:initial},'',location.hash==='#portefeuille'?location.pathname+location.search:location.href);displayPage(initial);
if(matchMedia('(display-mode: standalone)').matches||navigator.standalone){
  let start=null;
  document.addEventListener('touchstart',e=>{
    start=e.touches.length===1&&activePage==='home'&&scrollY<=0&&!document.querySelector('dialog[open]')&&!e.target.closest('input,button,svg,select,summary')?{x:e.touches[0].clientX,y:e.touches[0].clientY}:null;
  },{passive:true});
  document.addEventListener('touchcancel',()=>{start=null;},{passive:true});
  document.addEventListener('touchend',e=>{
    const point=e.changedTouches[0];if(start&&activePage==='home'&&scrollY<=0&&point.clientY-start.y>90&&Math.abs(point.clientX-start.x)<35&&!busy)refresh();start=null;
  },{passive:true});
}

