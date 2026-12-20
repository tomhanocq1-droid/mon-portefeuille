let calView = new Date(new Date().getFullYear(), new Date().getMonth(), 1, 12), calSelected = null, calScope = 'watch';
let calendarCache = {}, calendarTimer, calLastAttempt = new Map(), calendarInFlight = new Set();
const CAL_TTL = 6 * 3600000;
try { const stored = JSON.parse(localStorage.getItem('mp-calendar-v2')); if (stored && typeof stored === 'object' && !Array.isArray(stored)) for (const [k,v] of Object.entries(stored)) if (v && Number.isFinite(v.at) && Array.isArray(v.events)) calendarCache[k] = { at: v.at, events: MP.normalizeEvents(v.events) }; } catch { /* disposable cache; never touch portfolio data */ }
function portfolioSymbols() { try { return Object.values(calc().p).filter(a => a.q > 1e-8).map(a => s.assets[a.id]?.symbol).filter(Boolean).map(x => x.toUpperCase()); } catch { return []; } }
function watchSymbols() { return new Set([...portfolioSymbols(), ...s.watch.map(x => x.toUpperCase())]); }
function calendarRange() {
  const cells = MP.monthCells(calView.getFullYear(), calView.getMonth());
  return { from: cells[0].date, to: cells.at(-1).date, key: calView.getFullYear() + '-' + String(calView.getMonth() + 1).padStart(2, '0') };
}
function mergedEvents(scope=calScope) {
  const map = new Map();
  Object.values(calendarCache).sort((a,b) => a.at-b.at).forEach(entry => entry.events.forEach(r => map.set(r.symbol + ':' + r.date, r)));
  for (const r of s.manualEvents) map.set(r.symbol + ':' + r.date, { ...r, status: ['confirmed', 'estimated'].includes(r.status) ? r.status : 'unknown', source: 'Saisie personnelle' });
  const symbols = scope === 'discovery' ? new Set(window.MPDiscoveryUI?.symbols()||[]) : scope === 'portfolio' ? new Set(portfolioSymbols()) : scope === 'favorites' ? new Set(s.watch.map(x => x.toUpperCase())) : watchSymbols();
  return [...map.values()].filter(r => scope === 'all' || symbols.has(r.symbol.toUpperCase())).sort((a,b) => a.date.localeCompare(b.date) || a.symbol.localeCompare(b.symbol));
}
function eventTime(r) { return r.hour === 'bmo' ? 'Avant ouverture · marché US' : r.hour === 'amc' ? 'Après clôture · marché US' : r.hour === 'dmh' ? 'Pendant la séance US' : 'Horaire non communiqué'; }
function eventStatus(r) { return r.status === 'confirmed' ? 'Confirmée par votre source' : r.status === 'estimated' ? 'Date estimée' : 'Confirmation non fournie'; }
function eventCompany(symbol) {
  if(secData&&!companyIndex.has(symbol))return '<strong>'+esc(symbol)+'</strong>';
  return '<button class="event-open" data-event-company="'+esc(symbol)+'">'+esc(symbol)+icon('next')+'</button>';
}
function drawCalendar() {
  const range = calendarRange(), today = MP.localISO(), events = mergedEvents();
  $('cal-month').textContent = calView.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  const counts=new Map();for(const event of events)counts.set(event.date,(counts.get(event.date)||0)+1);
  $('cal-grid').innerHTML = MP.monthCells(calView.getFullYear(), calView.getMonth()).map(cell => {
    const count=counts.get(cell.date)||0;
    return `<button data-day="${cell.date}" class="${cell.inMonth ? '' : 'outside'} ${cell.date === today ? 'today' : ''} ${cell.date === calSelected ? 'selected' : ''} ${count ? 'has-events' : ''}" aria-pressed="${cell.date === calSelected}" ${cell.date === today ? 'aria-current="date"' : ''} aria-label="${esc(new Date(cell.date + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }))}, ${count} publication${count === 1 ? '' : 's'}"><span>${cell.day}</span><i class="day-dot ${count ? '' : 'empty'}" aria-hidden="true"></i></button>`;
  }).join('');
  const next = events.find(r => r.date >= today);
  $('next-event').innerHTML = next ? `<div class="next-top"><div><div class="eyebrow">PROCHAINE PUBLICATION CONNUE</div><h3>${eventCompany(next.symbol)}</h3><small>${new Date(next.date + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} · ${esc(eventTime(next))}</small></div><div class="countdown">${MP.dayDistance(next.date) === 0 ? 'Aujourd’hui' : 'J − ' + MP.dayDistance(next.date)}</div></div><p>${esc(eventStatus(next))}</p>` : '<div class="eyebrow">PROCHAINE PUBLICATION</div><h3>Aucune date connue</h3><small>Les prochaines publications apparaîtront ici.</small>';
  const month = range.key, rows = events.filter(r => calSelected ? r.date === calSelected : r.date.startsWith(month));
  $('cal-selected-title').textContent = calSelected ? new Date(calSelected + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) : 'Publications du mois';
  $('cal-clear').classList.toggle('hidden', !calSelected);
  $('cal-results').innerHTML = rows.map(r => `<article class="event-card"><div class="event-date"><strong>${+r.date.slice(8)}</strong>${new Date(r.date + 'T12:00:00').toLocaleDateString('fr-FR', { month: 'short' })}</div><div class="event-info">${eventCompany(r.symbol)}<small>${esc(eventTime(r))}</small><span class="event-status ${r.status}">${esc(eventStatus(r))}</span>${r.note ? '<small>' + esc(r.note) + '</small>' : ''}</div><small>${esc(r.source)}</small></article>`).join('') || '<div class="empty-state"><strong>Rien à signaler' + (calSelected ? ' ce jour' : ' pour ce filtre') + '</strong><p>' + (calScope !== 'all' && !watchSymbols().size ? 'Ajoute des favoris dans le screener ou des positions dans ton portefeuille.' : 'Une absence de date ne signifie pas une absence de résultats. Essaie le filtre Marché ou actualise.') + '</p></div>';
  $('cal-manual').innerHTML = s.manualEvents.slice().sort((a,b) => a.date.localeCompare(b.date)).map(r => `<div class="line"><div><strong>${esc(r.symbol)}</strong><small>${esc(r.date)} · ${esc(r.note || 'Date personnelle')}</small></div><div class="actions"><button class="text-button" data-cal-edit="${esc(r.id)}">Modifier</button><button class="text-button" data-cal-delete="${esc(r.id)}" aria-label="Retirer la date de ${esc(r.symbol)}">Retirer</button></div></div>`).join('');
  const cached = calendarCache[range.key];
  document.dispatchEvent(new Event('mp-calendar'));
  if (!calendarInFlight.has(range.key)) $('calendar-status').textContent = cached ? 'Finnhub · actualisé le ' + new Date(cached.at).toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) + (Date.now() - cached.at > CAL_TTL ? ' · Données à actualiser.' : ' · Actualisation toutes les 6 h.') : !s.fhKey ? 'Connecte Finnhub dans Réglages pour afficher les dates. Les dates personnelles restent disponibles.' : 'Ce mois n’a pas encore été chargé.';
}
async function refreshCalendar(force = false) {
  const range = calendarRange(), cached = calendarCache[range.key];
  if (!s.fhKey || document.hidden || $('calendar').classList.contains('hidden')) { drawCalendar(); return; }
  if (calendarInFlight.has(range.key)) return;
  if (!force && cached && Date.now() - cached.at < CAL_TTL) { drawCalendar(); return; }
  if (Date.now() - (calLastAttempt.get(range.key) || 0) < (force ? 60000 : 15 * 60000)) { $('calendar-status').textContent = 'Une actualisation vient d’être tentée. Réessaie dans quelques minutes.'; return; }
  const keyAtStart = s.fhKey;
  calendarInFlight.add(range.key); calLastAttempt.set(range.key, Date.now()); $('cal-refresh').disabled = true;
  $('calendar-status').textContent = 'Chargement des publications…';
  let error = null;
  try {
    const data = await getJSON('https://finnhub.io/api/v1/calendar/earnings?' + new URLSearchParams({ from: range.from, to: range.to, token: keyAtStart }));
    const events = MP.normalizeEvents(data.earningsCalendar);
    if (s.fhKey !== keyAtStart) return;
    calendarCache[range.key] = { at: Date.now(), events };
    calendarCache = Object.fromEntries(Object.entries(calendarCache).sort((a,b) => b[1].at-a[1].at).slice(0, 6));
    try { localStorage.setItem('mp-calendar-v2', JSON.stringify(calendarCache)); } catch { /* public cache may be discarded, private storage untouched */ }
  } catch (e) { error = 'Actualisation impossible. ' + (cached ? 'Les dernières dates restent affichées. ' : '') + safeError(e); }
  finally {
    calendarInFlight.delete(range.key); $('cal-refresh').disabled = calendarInFlight.has(calendarRange().key); drawCalendar();
    if (error && range.key === calendarRange().key) $('calendar-status').textContent = error;
  }
}
function changeMonth(offset) {
  const next = new Date(calView.getFullYear(), calView.getMonth() + offset, 1, 12);
  if (Math.abs(MP.dayDistance(MP.localISO(next))) > 760) return;
  calView = next; calSelected = null; drawCalendar(); clearTimeout(calendarTimer); calendarTimer = setTimeout(() => refreshCalendar(), 300);
}
$('cal-prev').onclick = () => changeMonth(-1); $('cal-next').onclick = () => changeMonth(1);
$('cal-today').onclick = () => { const now = new Date(); calView = new Date(now.getFullYear(), now.getMonth(), 1, 12); calSelected = MP.localISO(); drawCalendar(); refreshCalendar(); };
$('cal-clear').onclick = () => { calSelected = null; drawCalendar(); };
$('cal-grid').onclick = e => { const b = e.target.closest('[data-day]'); if (b) { calSelected = b.dataset.day; drawCalendar(); } };
$('cal-refresh').onclick = () => refreshCalendar(true);
$('cal-filters').onclick = e => { const b = e.target.closest('[data-scope]'); if (!b) return; calScope = b.dataset.scope; $('cal-filters').querySelectorAll('button').forEach(x => { x.classList.toggle('selected', x === b); x.setAttribute('aria-pressed', x === b); }); drawCalendar(); };

let editingEvent=null;
function resetEvent(){
  editingEvent=null;$('cal-form').reset();$('cal-save').textContent='Ajouter la date';$('cal-cancel').classList.add('hidden');
}
$('cal-cancel').onclick=resetEvent;
$('cal-form').onsubmit=e=>{
  e.preventDefault();const data=Object.fromEntries(new FormData(e.target));data.symbol=data.symbol.trim().toUpperCase();
  if(!/^[A-Z0-9.^:/-]{1,30}$/.test(data.symbol)||!MP.validDate(data.date)){notifyUser('Vérifie le symbole et la date.');return;}
  if(data.status==='confirmed'&&!data.note.trim()){notifyUser('Indique la source qui confirme cette date.');return;}
  try{
    if(editingEvent&&!s.manualEvents.some(v=>v.id===editingEvent)){resetEvent();notifyUser('Cette date a déjà été supprimée.');return;}
    const event={...data,id:editingEvent||crypto.randomUUID()};
    const manualEvents=editingEvent?s.manualEvents.map(v=>v.id===editingEvent?event:v):[...s.manualEvents,event];
    const next={...s,manualEvents};save(next);s=next;resetEvent();drawCalendar();notifyUser('Date personnelle enregistrée.');
  }catch(error){notifyUser(safeError(error));}
};
$('cal-manual').onclick=e=>{
  const edit=e.target.closest('[data-cal-edit]')?.dataset.calEdit,del=e.target.closest('[data-cal-delete]')?.dataset.calDelete;
  if(edit){
    const row=s.manualEvents.find(r=>r.id===edit);if(!row)return;
    editingEvent=edit;
    for(const k of ['symbol','date','status','hour','note'])$('cal-form').elements[k].value=row[k]||'';
    $('cal-save').textContent='Enregistrer la date';$('cal-cancel').classList.remove('hidden');$('cal-form').elements.symbol.focus();
  }
  if(del&&confirm('Supprimer cette date personnelle ?')){
    try{const next={...s,manualEvents:s.manualEvents.filter(x=>x.id!==del)};save(next);s=next;if(del===editingEvent)resetEvent();drawCalendar();notifyUser('Date supprimée.');}catch(error){notifyUser(safeError(error));}
  }
};
document.addEventListener('mp-tab', e => {
  if(e.detail!=='agenda'&&e.detail!=='calendar')return;
  if(e.detail==='agenda'||calScope==='discovery'){
    calScope=e.detail==='agenda'?'discovery':'watch';
    for(const b of $('cal-filters').querySelectorAll('[data-scope]')){
      b.classList.toggle('selected',b.dataset.scope===calScope);
      b.setAttribute('aria-pressed',String(b.dataset.scope===calScope));
    }
  }
  drawCalendar();refreshCalendar();
});
document.addEventListener('mp-keys', () => { calendarCache = {}; calLastAttempt.clear(); try { localStorage.removeItem('mp-calendar-v2'); } catch {} drawCalendar(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshCalendar(); });
setInterval(() => { if (!document.hidden && !$('calendar').classList.contains('hidden')) { drawCalendar(); refreshCalendar(); } }, 60000);
drawCalendar();
