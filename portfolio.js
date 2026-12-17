
const $=id=>document.getElementById(id), euro=n=>Number.isFinite(n)?n.toLocaleString('fr-FR',{style:'currency',currency:'EUR'}):'—', esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])), sign=n=>n>=0?'pos':'neg';let s;let storageLocked=false;let originalStorage=null;
try { originalStorage=localStorage.getItem('mp-v1');s=originalStorage?MP.validateState(JSON.parse(originalStorage)):{trades:[],assets:{},key:''}; }
catch { storageLocked=true;s={trades:[],assets:{},key:''}; }
if(window.MPPrivate?.recoveryError)storageLocked=true;
if(!storageLocked&&originalStorage){try{if(!localStorage.getItem('mp-v1-before-sec-v1'))localStorage.setItem('mp-v1-before-sec-v1',originalStorage)}catch{storageLocked=true}}
let chartMode='value',chartRange=0;function cleanSnapshots(a){return (Array.isArray(a)?a:[]).filter(p=>p&&Number.isFinite(p.t)&&p.t>0&&Number.isFinite(p.value)&&p.value>=0&&Number.isFinite(p.gain)).sort((a,b)=>a.t-b.t)}s.snapshots=cleanSnapshots(s.snapshots);
// A snapshot is an observation at receipt time, in EUR and excluding cash balances.
// A price sweep may span several eight-credit requests, for up to six hours.
const SWEEP_MAX_AGE = 6 * 3600000;
let refreshRun = null;
function stateWithSnapshot(state, calculation, positions, observedAt) {
  const value = positions.reduce((sum, p) => sum + p.q * state.assets[p.id].price, 0);
  const cost = positions.reduce((sum, p) => sum + p.cost, 0);
  const gain = value - cost + calculation.real + calculation.div;
  if (!Number.isFinite(value) || !Number.isFinite(gain)) throw Error('Valorisation hors limites.');
  const last = state.snapshots.at(-1);
  if (!positions.length && last?.value === 0 && last.gain === gain) return state;
  // Append actual observations. Preserve even nearby earlier measurements.
  const snapshots = [...state.snapshots, { t: observedAt, value, gain }];
  return { ...state, snapshots };
}
function observeClosedPortfolio(state, calculation) {
  if (!state.trades.some(t => t.type === 'sell') || Object.values(calculation.p).some(p => p.q > 1e-8)) return state;
  return stateWithSnapshot(state, calculation, [], Date.now());
}
function resumePriceSweep(state, now) {
  const previous = state.chartPriceSweep;
  if (Number.isFinite(previous?.startedAt) && previous.startedAt <= now && now - previous.startedAt <= SWEEP_MAX_AGE) {
    return { startedAt: previous.startedAt, receipts: { ...previous.receipts }, attempts: { ...previous.attempts }, issues: { ...previous.issues } };
  }
  return { startedAt: now, receipts: {}, attempts: {}, issues: {} };
}
function sweepAfterPositionEdit(state, id) {
  if (!state.chartPriceSweep) return null;
  const sweep = resumePriceSweep(state, Date.now());
  delete sweep.receipts[id];
  delete sweep.attempts[id];
  delete sweep.issues[id];
  return sweep;
}
function hasSweepReceipt(sweep, id, asset, now) {
  const receipt = sweep.receipts && Object.hasOwn(sweep.receipts, id) && sweep.receipts[id];
  return Boolean(receipt && now - sweep.startedAt <= SWEEP_MAX_AGE && asset && receipt.symbol === asset.symbol && receipt.currency === (asset.currency || 'EUR') &&
    receipt.price === asset.price && Number.isFinite(asset.price) && asset.price > 0 &&
    Number.isFinite(receipt.at) && receipt.at === asset.updatedAt && receipt.at >= sweep.startedAt && receipt.at <= now && now - receipt.at <= SWEEP_MAX_AGE);
}

function drawChart() {
  const plot = $('chart-plot'), readout = $('chart-readout'), caption = $('chart-point');
  const history = s.snapshots || [], now = Date.now();
  const start = chartRange ? now - chartRange * 86400000 : 0;
  // Les anciennes sauvegardes peuvent contenir plusieurs relevés au même instant.
  // Une seule position sur l'axe du temps, sans modifier la sauvegarde.
  const points = history.filter((p, index) =>
    p.t >= start && p.t <= now && p.t !== history[index + 1]?.t
  );
  for (const button of $('chart-mode').querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.mode === chartMode));
  }
  for (const button of $('chart-period').querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(Number(button.dataset.range) === chartRange));
  }
  if (!points.length) {
    readout.textContent = '—';
    caption.textContent = '';
    plot.innerHTML = '<div class="chart-empty"></div>';
    plot.firstElementChild.textContent = history.some(p => p.t <= now) && chartRange
      ? 'Aucune mesure sur cette période. Choisis « Tout » pour voir les mesures enregistrées.'
      : 'Aucune mesure disponible. Actualise les cours pour commencer l’historique.';
    return;
  }

  const first = points[0], last = points.at(-1), span = last.t - first.t;
  const left = 5, right = 335, top = 10, bottom = 143;
  const x = p => span ? left + (p.t - first.t) / span * (right - left) : (left + right) / 2;
  let min = first[chartMode], max = min;
  for (const p of points) {
    min = Math.min(min, p[chartMode]);
    max = Math.max(max, p[chartMode]);
  }
  const padding = Math.max((max - min) * .12, Math.abs(max) * .005, 1);
  const y = p => bottom - (p[chartMode] - min + padding) / (max - min + 2 * padding) * (bottom - top);
  const color = chartMode === 'gain' && last.gain < 0 ? 'var(--fail)' : 'var(--blue)';
  const dateOptions = {day:'2-digit', month:'short', year:'numeric'};
  const timeOptions = {hour:'2-digit', minute:'2-digit', ...(span > 0 && span < 60000 ? {second:'2-digit'} : {})};
  const sameDay = new Date(first.t).toDateString() === new Date(last.t).toDateString();
  const axisFormat = new Intl.DateTimeFormat('fr-FR', sameDay ? timeOptions : dateOptions);
  const detailFormat = new Intl.DateTimeFormat('fr-FR', {...dateOptions, ...timeOptions});
  const axisLabel = (t, position, anchor) =>
    `<text x="${position}" y="160" fill="var(--muted)" font-size="10" text-anchor="${anchor}">${esc(axisFormat.format(t))}</text>`;
  const axes = span
    ? axisLabel(first.t, left, 'start') + axisLabel(last.t, right, 'end')
    : axisLabel(first.t, x(first), 'middle');
  const path = points.length > 1 ? points.map(p => x(p).toFixed(2) + ',' + y(p).toFixed(2)).join(' ') : '';
  const shape = path ? `<polygon points="${left},${bottom} ${path} ${right},${bottom}" fill="url(#chartfill)"/>
    <polyline points="${path}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>` : '';
  const grid = [top,(top+bottom)/2,bottom].map(v =>
    `<text x="${left+2}" y="${v===top?v+9:v-3}" font-size="8" fill="var(--muted)">${esc(new Intl.NumberFormat("fr-FR",{notation:"compact",maximumFractionDigits:1}).format(max+padding-(v-top)/(bottom-top)*(max-min+2*padding)))}</text><line x1="${left}" x2="${right}" y1="${v}" y2="${v}" stroke="var(--line)" stroke-dasharray="4 4"/>`
  ).join('');
  const modeName = chartMode === 'gain' ? 'Gains et pertes' : 'Valorisation';
  const role = points.length > 1
    ? `tabindex="0" role="slider" aria-valuemin="1" aria-valuemax="${points.length}"` : 'role="img"';
  plot.innerHTML = `<svg viewBox="0 0 340 166" ${role} aria-label="${modeName} du portefeuille">
    <defs><linearGradient id="chartfill" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${color}" stop-opacity=".18"/><stop offset="100%" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
    ${grid}${shape}<line id="chart-cursor" y1="${top}" y2="${bottom}" stroke="var(--muted)" opacity=".55" stroke-dasharray="3 4"/><circle id="chart-dot" r="4" fill="${color}"/>${axes}</svg>`;

  const svg = plot.firstElementChild, dot = $('chart-dot');
  let selected = -1;
  function show(index) {
    if (selected === index) return;
    selected = index;
    const p = points[index], timestamp = detailFormat.format(p.t);
    readout.textContent = euro(p[chartMode]);
    caption.textContent = timestamp + (points.length === 1 ? ' · Une seule mesure sur cette période' : '');
    $('chart-cursor').setAttribute('x1',x(p)); $('chart-cursor').setAttribute('x2',x(p));
    dot.setAttribute('cx', x(p));
    dot.setAttribute('cy', y(p));
    if (points.length > 1) {
      svg.setAttribute('aria-valuenow', index + 1);
      svg.setAttribute('aria-valuetext', timestamp + ' · ' + readout.textContent);
    }
  }
  show(points.length - 1);
  if (!span) return;
  function inspect(event) {
    const rect = svg.getBoundingClientRect();
    if (!rect.width) return;
    const chartX = (event.clientX - rect.left) / rect.width * 340;
    const at = first.t + (chartX - left) / (right - left) * span;
    let low = 0, high = points.length - 1;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (points[mid].t < at) low = mid + 1;
      else high = mid;
    }
    show(low > 0 && at - points[low - 1].t < points[low].t - at ? low - 1 : low);
  }
  let activePointer = null;
  svg.addEventListener('pointerdown', event => {
    if (event.isPrimary === false) return;
    activePointer = event.pointerId;
    inspect(event);
  });
  svg.addEventListener('pointermove', event => {
    if (event.pointerType === 'mouse' || event.pointerId === activePointer) inspect(event);
  });
  for (const type of ['pointerup','pointercancel','lostpointercapture']) {
    svg.addEventListener(type, event => {
      if (activePointer === event.pointerId) activePointer = null;
    });
  }
  svg.addEventListener('keydown', event => {
    const targets = {ArrowLeft:selected - 1, ArrowRight:selected + 1, Home:0, End:points.length - 1};
    if (!Object.hasOwn(targets,event.key)) return;
    event.preventDefault();
    show(Math.max(0, Math.min(points.length - 1, targets[event.key])));
  });
}

$('chart-mode').onclick = event => {
  const button = event.target.closest('button[data-mode]');
  if (!button) return;
  chartMode = button.dataset.mode;
  $('chart-mode').querySelectorAll('button').forEach(b => b.classList.toggle('selected', b === button));
  drawChart();
};
$('chart-period').onclick = event => {
  const button = event.target.closest('button[data-range]');
  if (!button) return;
  chartRange = Number(button.dataset.range);
  $('chart-period').querySelectorAll('button').forEach(b => b.classList.toggle('selected', b === button));
  drawChart();
};
function save(next=s){if(storageLocked)throw Error('Sauvegarde protégée : exporte les données originales avant de poursuivre.');try{localStorage.setItem('mp-v1',JSON.stringify(next));return true}catch{const message='Stockage plein ou inaccessible. Exporte une sauvegarde avant de fermer cette page.';$('storage-alert').textContent=message;$('storage-alert').classList.remove('hidden');throw Error(message)}}function calc(trades=s.trades){return MP.calculate(trades)}
function identify(t){const codes={'US68389X1054':'ORCL','US75734B1008':'RDDT','US78392B2060':'SKHY','US55087P1049':'LYFT','US5949181045':'MSFT','US00724F1012':'ADBE','US3377381088':'FISV','US0378331005':'AAPL','US0231351067':'AMZN','US67066G1040':'NVDA','US88160R1014':'TSLA','US30303M1027':'META'};let sym=codes[t.id];if(sym){let m=s.assets[t.id]??={};if(!m.symbol){m.symbol=sym;m.currency='USD'}}}function autoIdentify(){for(const t of s.trades)identify(t)};let previousTrades=null,previousSnapshots=null;
function pricedPositions(positions, assets) {
  const known=positions.filter(p=>MP.finite(assets[p.id]?.price));
  return {known, value:known.reduce((sum,p)=>sum+p.q*assets[p.id].price,0)};
}
function render(){
  autoIdentify();
  let c;
  try { c=calc(); } catch(error) { $('status').textContent=error.message; return; }
  const positions=Object.values(c.p).filter(a=>a.q>1e-8);
  const {known,value}=pricedPositions(positions,s.assets);
  const cost=positions.reduce((sum,p)=>sum+p.cost,0);
  const complete=known.length===positions.length;
  const latent=complete?value-cost:null, total=complete?latent+c.real+c.div:null;
  const pct=n=>Number.isFinite(n)?n.toLocaleString('fr-FR',{maximumFractionDigits:2})+' %':'—';
  $('value').textContent=complete?euro(value):known.length?euro(value)+'*':'Cours en attente';
  $('gain').innerHTML=Number.isFinite(total)?`<strong class="${sign(total)}">${total>0?'+':''}${euro(total)}${c.buys?' · '+pct(100*total/c.buys)+' des achats cumulés':''}</strong>`:'<strong>Performance incomplète</strong>';
  const dates=known.map(p=>s.assets[p.id].updatedAt).filter(t=>MP.finite(t)&&t>0&&t<=Date.now());
  const dated=known.length>0&&dates.length===known.length;
  const last=dates.length?Math.max(...dates):null;
  const recent=complete&&dated&&Date.now()-Math.min(...dates)<=15*60000;
  $('freshness').textContent=!positions.length?'Portefeuille vide':!complete?'Couverture incomplète':recent?'Cours reçus récemment':dated?'Derniers cours en cache':'Cours manuels ou non datés';
  $('freshness').className='freshness '+(recent?'recent':positions.length?'stale':'');
  $('coverage').textContent=positions.length?(complete?'':'* Valeur partielle · ')+known.length+'/'+positions.length+' positions'+(last?' · reçu le '+new Date(last).toLocaleString('fr-FR',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):''):'Ajoute ta première opération.';
  function tile(label,amount,hint='',colored=false){
    return `<div class="tile"><small>${label}</small><strong class="${colored&&MP.finite(amount)?sign(amount):''}">${euro(amount)}</strong>${hint?'<small>'+hint+'</small>':''}</div>`;
  }
  $('metrics').innerHTML=tile('Capital en positions',cost,'Coût des titres détenus, frais inclus')+tile('Variation du jour',null,'Clôtures en euros indisponibles')+tile('Gains latents',latent,'',true)+tile('Gains réalisés',c.real,'',true);
  $('extra-metrics').innerHTML=tile('Achats cumulés, frais inclus',c.buys)+tile('Dividendes nets',c.div)+tile('Frais enregistrés',c.fees)+tile('Résultat total',total);
  $('positions').innerHTML=positions.map(a=>{
    const m=s.assets[a.id]||{}, v=MP.finite(m.price)?a.q*m.price:null, ticker=m.symbol||a.id;
    return `<button class="position-row" data-edit="${esc(a.id)}" aria-label="Détail de ${esc(a.name||ticker)}"><span class="stock-logo" aria-hidden="true">${esc(ticker.slice(0,2))}</span><span><strong>${esc(a.name||ticker)}</strong><small>${esc(ticker)} · ${a.q.toLocaleString('fr-FR')} titres</small></span><span class="right"><strong>${euro(v)}</strong><small class="${MP.finite(v)?sign(v-a.cost):''}">${MP.finite(v)&&a.cost>0?pct(100*(v-a.cost)/a.cost):'—'}</small></span></button>`;
  }).join('')||'<small>Aucune position ouverte.</small>';
  const weights=known.map(p=>({p,w:value?100*p.q*s.assets[p.id].price/value:0})).sort((a,b)=>b.w-a.w);
  const color=i=>'var(--allocation-'+(1+i%5)+')';
  $('allocation').innerHTML=weights.length?'<div class="allocation-band" aria-hidden="true">'+weights.map(({w},i)=>`<i style="width:${w}%;background:${color(i)}"></i>`).join('')+'</div>'+weights.map(({p,w},i)=>`<div class="alloc-line"><span><i class="swatch" style="background:${color(i)}"></i>${esc(p.name||p.id)}</span><b>${pct(w)}</b></div>`).join('')+(!complete?'<small>Répartition des seules positions valorisées.</small>':''):'<small>La répartition apparaîtra avec les premières cotations.</small>';
  const names={buy:'Achat',sell:'Vente',div:'Dividende',deposit:'Versement',withdraw:'Retrait'};
  if(previousTrades!==s.trades){previousTrades=s.trades;$('history').innerHTML=[...s.trades].reverse().map(t=>`<div class="line"><div><strong>${esc(t.name||names[t.type])}</strong><small>${esc(t.date)} · ${esc(names[t.type])} ${t.qty||''}</small></div><div class="right">${euro(t.amount)}<br><button class="danger" data-delete="${esc(t.uid)}">Supprimer</button></div></div>`).join('')||'<small>Aucune opération.</small>';}
  if(previousSnapshots!==s.snapshots){previousSnapshots=s.snapshots;drawChart();}
  document.dispatchEvent(new Event('mp-portfolio'));
}
function commit(ts,assets=s.assets){
  const calculation = calc(ts);
  const next = observeClosedPortfolio({ ...s, assets, trades: ts, chartPriceSweep: null }, calculation);
  save(next); refreshController?.abort(); refreshRun=null; s=next; render();
}

$('trade').date.value=MP.localISO();
function validateTrade(form,showError){
  const security=['buy','sell'].includes(form.type.value);
  const id=form.elements.id,qty=form.qty;
  qty.required=security;
  qty.disabled=!security;
  id.setCustomValidity(security&&!id.value.trim()&&!form.symbol.value.trim()?'Renseigne l’ISIN ou le symbole.':'');
  qty.setCustomValidity(security&&!(Number(qty.value)>0)?'La quantité doit être positive.':'');
  form.amount.setCustomValidity(form.amount.value!==''&&!(Number(form.amount.value)>0)?'Le montant doit être positif.':'');
  $('trade-error').textContent=showError?(Array.from(form.elements).find(el=>el.willValidate&&!el.validity.valid)?.validationMessage||''):'';
}
$('trade').addEventListener('input',e=>validateTrade(e.currentTarget,true));
$('trade').addEventListener('invalid',e=>{$('trade-error').textContent=e.target.validationMessage;},true);
$('trade').onsubmit=e=>{
  e.preventDefault();const form=e.currentTarget;
  validateTrade(form,true);if(!form.reportValidity())return;
  const t=Object.fromEntries(new FormData(form));
  t.amount=Number(t.amount);t.qty=['buy','sell'].includes(t.type)?Number(t.qty):0;t.fee=Number(t.fee);
  t.id=(t.id||t.symbol||'').trim().toUpperCase();t.uid=crypto.randomUUID?.()||String(Date.now());
  try {
    const assets={...s.assets};
    if(t.id&&['buy','sell'].includes(t.type))assets[t.id]={...assets[t.id],symbol:t.symbol.trim()||assets[t.id]?.symbol||'',currency:t.currency};
    commit([...s.trades,t],assets);notifyUser('Opération enregistrée.');form.reset();form.date.value=MP.localISO();validateTrade(form,false);
  } catch(error){$('trade-error').textContent=safeError(error);}
};
document.addEventListener('click',e=>{
  const id=e.target.closest('[data-edit]')?.dataset.edit, del=e.target.closest('[data-delete]')?.dataset.delete;
  if(id)openPosition(id);
  if(del&&confirm('Supprimer cette opération du portefeuille ?')){
    try{commit(s.trades.filter(t=>t.uid!==del));notifyUser('Opération supprimée.');}catch(error){notifyUser(safeError(error));}
  }
});

function parseCSV(text){text=text.replace(/^\uFEFF/,'');let first=text.split(/\r?\n/)[0],sep=first.includes(';')?';':',',rows=[],r=[],v='',q=false;for(let i=0;i<text.length;i++){let c=text[i];if(c==='"'){if(q&&text[i+1]==='"'){v+='"';i++}else q=!q}else if(!q&&c===sep){r.push(v);v=''}else if(!q&&c==='\n'){r.push(v.replace(/\r$/,''));rows.push(r);r=[];v=''}else v+=c}if(v||r.length){r.push(v.replace(/\r$/,''));rows.push(r)}return rows}const norm=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim(),num=x=>{let v=String(x??'').replace(/[\s\u202f]/g,'');if(v.includes(',')&&v.includes('.'))v=v.lastIndexOf(',')>v.lastIndexOf('.')?v.replace(/\./g,'').replace(',','.'):v.replace(/,/g,'');else if(v.includes(','))v=v.replace(',','.');return v===''?NaN:Number(v)};function importCSV(text){let [h,...rows]=parseCSV(text),n=h.map(norm),idx=(re)=>n.findIndex(x=>re.test(x)),di=idx(/^date$/),ti=idx(/^(heure|time)$/),pi=idx(/^(produit|product)$/),ii=idx(/isin/),qi=idx(/^(quantite|quantity)$/),vi=idx(/^(valeur|value|montant)\s*\(?eur\)?$/),to=idx(/^(total(?:\s*\(?eur\)?)?|montant negocie eur)$/),pr=idx(/^(cours|price|prix)$/);if([di,pi,ii,qi,vi,to].some(i=>i<0))throw Error('Colonnes non reconnues : export Transactions avec Valeur EUR et Total EUR requis.');let out=[],errors=[];for(let [i,r] of rows.entries()){if(!r.some(x=>x.trim()))continue;let raw=r[di],date=/^\d{2}[\/.-]\d{2}[\/.-]\d{4}$/.test(raw)?raw.split(/[\/.-]/).reverse().join('-'):raw,qty=num(r[qi]),amount=Math.abs(num(r[vi])),total=Math.abs(num(r[to])),id=r[ii]?.trim(),fee=qty>0?total-amount:amount-total;if(!MP.validDate(date)||!id||!qty||!Number.isFinite(amount)||!Number.isFinite(total)||fee<-.02){errors.push(i+2);continue}let time=r[ti]||'',uid='csv:'+JSON.stringify([date,time,id,qty,amount,total,r[r.length-1]]);out.push({uid,date,time,id,name:r[pi],type:qty>0?'buy':'sell',qty:Math.abs(qty),amount,fee:Math.max(0,fee),currency:r[pr+1]||'EUR'})}return {out,errors}}$('csv').onchange=async e=>{if(!e.target.files.length)return;$('preview').textContent='Lecture du fichier…';try{let {out,errors}=importCSV(await e.target.files[0].text()),seen=new Set(s.trades.map(t=>t.uid)),fresh=out.filter(t=>{if(seen.has(t.uid))return false;seen.add(t.uid);return true});$('preview').innerHTML=`<p>${fresh.length} nouvelles opérations, ${out.length-fresh.length} doublons, ${errors.length} lignes ignorées ${esc(errors.join(', '))}.</p><small>${fresh.slice(0,5).map(t=>esc(t.date+' '+t.name+' '+t.type+' '+euro(t.amount))).join('<br>')}</small><button id="confirmimport">Confirmer l’import</button>`;$('confirmimport').onclick=()=>{try{calc([...s.trades,...fresh]);const assets={...s.assets};for(let t of fresh)assets[t.id]??={currency:t.currency,symbol:''};commit([...s.trades,...fresh],assets);$('preview').textContent='Import terminé. Les symboles connus sont reconnus automatiquement.';if(s.key)refresh()}catch(e){alert(e.message)}}}catch(e){$('preview').textContent='Import impossible : '+e.message}finally{e.target.value=''}};
$('api').value=s.key||'';$('savekey').onclick=()=>{try{const next={...s,key:$('api').value.trim()};save(next);if(next.key!==s.key){refreshController?.abort();refreshRun=null;}s=next;notifyUser('Clé de cotation enregistrée.');if(busy){document.dispatchEvent(new Event('mp-refresh'));}else refresh()}catch(error){notifyUser(safeError(error))}};let busy=false, refreshController=null;
function signalRefresh() { document.dispatchEvent(new Event('mp-refresh')); }
async function refresh() {
  if (busy) return;
  if (storageLocked) { signalRefresh(); return; }
  const calculation = calc(), positions = Object.values(calculation.p).filter(p => p.q > 1e-8);
  const run = refreshRun = {
    sweep:resumePriceSweep(s,Date.now()), phase:'idle', current:null, live:'', stop:'', retryAt:0
  };
  if (!positions.length) {
    try {
      const next = observeClosedPortfolio(s,calculation);
      if (next !== s) { save(next); s=next; drawChart(); }
    } catch { run.stop='storage'; }
    signalRefresh();
    return;
  }
  if (!s.key) { signalRefresh(); return; }

  busy=true;
  run.phase='running';
  const initial=pricedPositions(positions,s.assets);
  run.initial={count:initial.known.length,value:initial.value};
  run.savedPrices=0;
  refreshController=new AbortController();
  const signal=refreshController.signal, expected=s.trades, requestKey=s.key;
  const prices=new Map(), deferred=[];
  const now=Date.now();
  // A restored legacy sweep may already contain every receipt but have no matching saved point.
  if (positions.every(p=>hasSweepReceipt(run.sweep,p.id,s.assets[p.id],now))) run.sweep=resumePriceSweep({},now);
  const pending=positions.filter(p=>!hasSweepReceipt(run.sweep,p.id,s.assets[p.id],now));
  const lastAttempt = id => Number.isFinite(run.sweep.attempts[id]) ? run.sweep.attempts[id] : 0;
  pending.sort((a,b)=>lastAttempt(a.id)-lastAttempt(b.id));
  $('refresh').textContent='Arrêter l’actualisation';
  $('refresh').setAttribute('aria-busy','true');
  signalRefresh();

  function checkCurrent() {
    signal.throwIfAborted();
    if (refreshRun!==run || s.trades!==expected || s.key!==requestKey) throw new DOMException('Actualisation interrompue.','AbortError');
  }
  function persist(next, sweep) {
    checkCurrent();
    try { save(next); } catch (error) { throw Object.assign(error,{storageFailure:true}); }
    s=next;
    run.sweep=sweep;
  }
  function quote(symbol) {
    checkCurrent();
    if (!prices.has(symbol)) {
      const url='https://api.twelvedata.com/price?'+new URLSearchParams({symbol,apikey:requestKey});
      const request=getJSON(url,{signal,onStatus:message=>{run.live=message;signalRefresh();}}).then(data=>{
        const price=typeof data.price==='string'||typeof data.price==='number' ? Number(data.price) : NaN;
        if (!Number.isFinite(price)||price<=0) throw Object.assign(Error('Cours indisponible.'),{reason:'price'});
        return price;
      });
      // Share both successes and failures for a symbol or exchange rate within this batch.
      prices.set(symbol,request);
    }
    return prices.get(symbol);
  }
  try {
    for (const [index,p] of pending.entries()) {
      checkCurrent();
      const asset=s.assets[p.id];
      if (!asset?.symbol) continue;
      const currency=asset.currency||'EUR', pair=currency+'/EUR';
      const needed=new Set([asset.symbol,...(currency==='EUR'?[]:[pair])].filter(sym=>!prices.has(sym)));
      if (prices.size+needed.size>8) { deferred.push(p.id); continue; }
      run.current=p.id;
      run.step=(index+1)+'/'+pending.length+' · '+(p.name||asset.symbol);
      run.live='Chargement…';
      signalRefresh();
      let converting=false;
      try {
        let price=await quote(asset.symbol);
        if (currency!=='EUR') { converting=true; price*=await quote(pair); }
        if (!Number.isFinite(price)||price<=0) throw Object.assign(Error('Conversion indisponible.'),{reason:'price'});
        checkCurrent();
        const at=Date.now(), previous=run.sweep;
        const sweep={...previous,receipts:{...previous.receipts,[p.id]:{symbol:asset.symbol,currency,price,at}},
          attempts:{...previous.attempts,[p.id]:at},issues:{...previous.issues}};
        delete sweep.issues[p.id];
        let next={...s,assets:{...s.assets,[p.id]:{...asset,price,updatedAt:at,stamp:'Cours reçu '+new Date(at).toLocaleString('fr-FR')}},chartPriceSweep:sweep};
        const complete=positions.every(row=>hasSweepReceipt(sweep,row.id,next.assets[row.id],at));
        if (complete) next=stateWithSnapshot({...next,chartPriceSweep:null},calculation,positions,at);
        persist(next,sweep);
        run.savedPrices++;
        run.current=null;
        if (complete) run.phase='complete';
        render();
        if (complete) break;
      } catch (error) {
        checkCurrent();
        if (error.storageFailure) throw error;
        const reason=error.name==='TimeoutError'?'timeout':(error.reason||(error.quota?'quota':'source'));
        const shared=['auth','network','timeout','quota','dailyQuota'].includes(reason);
        const issue=converting&&!shared?'fx':reason;
        const previous=run.sweep;
        const sweep={...previous,attempts:{...previous.attempts,[p.id]:Date.now()},issues:{...previous.issues,[p.id]:issue}};
        persist({...s,chartPriceSweep:sweep},sweep);
        run.current=null;
        if (shared) { run.stop=reason; run.retryAt=error.retryAt||0; break; }
      }
    }
    if (deferred.length && run.phase!=='complete') {
      const issues={...run.sweep.issues};
      for (const id of deferred) if (!Object.hasOwn(issues,id)) issues[id]='batch';
      const sweep={...run.sweep,issues};
      persist({...s,chartPriceSweep:sweep},sweep);
    }
  } catch (error) {
    run.stop=error.storageFailure?'storage':signal.aborted||error.name==='AbortError'?'cancelled':'source';
  } finally {
    run.current=null;
    if (run.phase==='running') run.phase='partial';
    busy=false;
    refreshController=null;
    $('refresh').innerHTML=icon('refresh')+'Actualiser les cours';
    $('refresh').removeAttribute('aria-busy');
    signalRefresh();
    if (s.key && s.key!==requestKey) refresh();
  }
}
$('refresh').onclick=()=>busy?refreshController.abort():refresh();
setInterval(()=>{if(!document.hidden&&s.key&&!storageLocked)refresh()},900000);
// An iPhone can suspend a tab while it holds a cross-tab quota lock. Release it first.
document.addEventListener('visibilitychange',()=>{if(document.hidden)refreshController?.abort()});


function downloadJSON(data,name){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
$('backup').onclick=()=>{
  try {
    const {key,fmpKey,fhKey,...portfolio}=s;
    downloadJSON({...portfolio,convictionBackup:MPPrivate.extra()},'mon-portefeuille.json');
  } catch { notifyUser('Sauvegarde complète impossible. Vérifie le stockage des convictions, des stratégies, du Radar et des hypothèses.'); }
};
$('restore').onchange=async e=>{
  try {
    if(!e.target.files.length)return;
    if(storageLocked)throw Error('Les données originales sont protégées. Exporte-les avant toute restauration.');
    const {convictionBackup,...raw}=JSON.parse(await e.target.files[0].text());
    const d=MP.validateState(raw);
    if(convictionBackup!==undefined)MPPrivate.validateExtra(convictionBackup);
    const message=convictionBackup?.format===3?'Restaurer le portefeuille, le Radar, les stratégies, les convictions et les hypothèses DCF de cette sauvegarde ? Les clés actuelles seront conservées.':convictionBackup?.format===2?'Restaurer le portefeuille, le Radar, les convictions et les hypothèses DCF de cette sauvegarde ? Les clés actuelles seront conservées.':convictionBackup?'Restaurer le portefeuille, les convictions et les hypothèses DCF de cette sauvegarde ? Les clés actuelles seront conservées.':'Restaurer ce portefeuille ? Les clés, convictions et hypothèses DCF actuelles seront conservées.';
    if(!confirm(message))return;
    await MPPrivate.locked(()=>{
      const next={...s,...d,key:s.key,fmpKey:s.fmpKey,fhKey:s.fhKey,chartPriceSweep:null,snapshots:cleanSnapshots(d.snapshots),research:d.research||{},watch:d.watch||[],manualEvents:d.manualEvents||[]};
      if(convictionBackup===undefined)save(next);else MPPrivate.restore(next,convictionBackup);
      refreshController?.abort();refreshRun=null;s=next;
      if(convictionBackup!==undefined) { MPCompany.reloadPersonal();document.dispatchEvent(new Event('mp-private-restored')); }
      render();drawResearch();drawCalendar();
    });
    notifyUser('Sauvegarde restaurée.');
  } catch(error){alert(safeError(error));}finally{e.target.value='';}
};
$('reset').onclick=()=>{if(storageLocked)return alert('Les données originales restent protégées.');if(confirm('Supprimer les opérations, favoris et dates de cet appareil ? Une copie de secours locale sera conservée.')){try{localStorage.setItem('mp-v1-before-reset',JSON.stringify(s));const next={...s,chartPriceSweep:null,trades:[],assets:{},snapshots:[],research:{},watch:[],manualEvents:[]};save(next);refreshController?.abort();refreshRun=null;s=next;render();drawResearch();drawCalendar()}catch(e){alert(safeError(e))}}};
render();
if(storageLocked){$('storage-alert').classList.remove('hidden');$('storage-alert').innerHTML='Les données locales sont protégées : lecture ou sauvegarde impossible. Les écritures sont suspendues. <button id="recover-original" class="secondary">Exporter les données originales</button>';$('recover-original').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([originalStorage||''],{type:'application/json'}));a.download='mon-portefeuille-recuperation-privee.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};}
if(!storageLocked && (s.key || s.trades.some(t=>t.type==='sell')))refresh();

