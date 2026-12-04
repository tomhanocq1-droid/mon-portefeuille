/* Public SEC data is deliberately kept separate from private portfolio storage. */
s.research ??= {}; s.watch ??= []; s.manualEvents ??= [];
$('fmp-key').value = s.fmpKey || ''; $('fh-key').value = s.fhKey || '';
$('research-save').onclick = () => { try { const next = { ...s, fmpKey: $('fmp-key').value.trim(), fhKey: $('fh-key').value.trim() }; save(next); s = next; alert('Clés enregistrées sur cet appareil.'); document.dispatchEvent(new Event('mp-keys')); } catch (e) { alert(safeError(e)); } };
// Raw public files follow data commits even when a GITHUB_TOKEN push does not rebuild Pages.
const SEC_DATA_BASE = location.hostname === 'tomhanocq1-droid.github.io' ? 'https://raw.githubusercontent.com/tomhanocq1-droid/mon-portefeuille/main/data/sec/' : './data/sec/';
let secData = null, screenFilter = 'all', screenLimit = 50, loadingSEC = false;
const formatRatio = (value, index) => !MP.finite(value) ? '—' : index === 3 ? value.toLocaleString('fr-FR', { maximumFractionDigits: 2 }) + '×' : (value * 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 }) + ' %';
function safeSummary(row) {
  const stale = row.periodEnd && MP.dayDistance(row.periodEnd) < -550;
  return stale ? { ...row, values: Array(6).fill(null), status: 'stale', reasons: Array(6).fill('Exercice trop ancien : données à actualiser.') } : row;
}
function drawResearch() {
  const query = $('research-query').value.trim().toLocaleUpperCase('fr');
  const rows = (secData?.companies || []).map(safeSummary).map(r => ({ ...r, checks: MP.checks(r), valuation: window.MPCompany?.summary(r) })).filter(r => {
    const score = r.checks.filter(v => v === true).length;
    return (!query || (r.symbol + ' ' + r.name).toLocaleUpperCase('fr').includes(query)) &&
      (screenFilter === 'all' || screenFilter === 'watch' && s.watch.includes(r.symbol) || screenFilter === '5' && score >= 5 || screenFilter === '6' && score === 6 || screenFilter === '7' && r.valuation?.global === 7 || screenFilter === 'global6' && r.valuation?.global >= 6 || screenFilter === 'quality-value' && score >= 5 && r.valuation?.known === 6 && r.valuation?.valuation === true);
  }).sort((a, b) => { const mode=$('screen-sort')?.value; if(mode && mode !== 'quality'){ const metric=r=>mode==='safety'?r.valuation?.safety:mode==='yield'?r.valuation?.metrics?.fcfYield:r.valuation?.upside;const av=metric(a),bv=metric(b);if(MP.finite(av)!==MP.finite(bv))return MP.finite(av)?-1:1;if(MP.finite(av)&&av!==bv)return bv-av; } return b.checks.filter(v => v === true).length - a.checks.filter(v => v === true).length || b.checks.filter(v => v !== null).length - a.checks.filter(v => v !== null).length || a.symbol.localeCompare(b.symbol); });
  $('screen-count').textContent = rows.length.toLocaleString('fr-FR') + ' entreprise' + (rows.length === 1 ? '' : 's');
  $('screen-results').innerHTML = rows.slice(0, screenLimit).map(r => {
    const score = r.checks.filter(v => v === true).length, known = r.checks.filter(v => v !== null).length, favorite = s.watch.includes(r.symbol);
    const hint = !r.attemptedAt ? 'Analyse à venir' : r.status === 'stale' ? 'Données à actualiser' : known + '/6 évaluables · ' + (r.year || 'Historique incomplet');
    return `<article class="stock-card"><span class="stock-logo" aria-hidden="true">${esc(r.symbol.slice(0, 2))}</span><button class="stock-main" data-company="${esc(r.symbol)}" aria-label="Voir les ratios de ${esc(r.symbol)}"><strong>${esc(r.symbol)}</strong><small>${esc(r.name)}</small><small>${esc(hint)}</small><small class="valuation-line ${r.valuation?.valuation===true?'pos':r.valuation?.valuation===false?'neg':''}">${r.valuation?.global != null ? 'Global '+r.valuation.global+'/7 · ' : ''}${MP.finite(r.valuation?.safety)?'Décote '+(r.valuation.safety*100).toLocaleString('fr-FR',{maximumFractionDigits:1})+' %':'Valorisation à évaluer'}</small></button><div class="score-box" aria-label="${score} critères validés, ${known} évaluables sur 6"><strong class="${score >= 5 ? 'pos' : ''}">${known ? score : '—'}<span>/6</span></strong><div class="score-dots" aria-hidden="true">${r.checks.map(c => '<i class="' + (c === true ? 'pass' : c === false ? 'fail' : '') + '"></i>').join('')}</div></div><button class="star-button ${favorite ? 'on' : ''}" data-watch="${esc(r.symbol)}" aria-pressed="${favorite}" aria-label="${favorite ? 'Retirer' : 'Ajouter'} ${esc(r.symbol)} ${favorite ? 'des' : 'aux'} favoris">${favorite ? '★' : '☆'}</button></article>`;
  }).join('') || '<div class="empty-state"><strong>' + (secData ? 'Aucune entreprise pour ce filtre' : 'Les données se préparent') + '</strong><p>' + (secData ? 'Essaie un autre score ou une autre recherche.' : 'Le catalogue SEC apparaîtra dès sa première mise à jour. Aucun ratio n’est estimé.') + '</p></div>';
  $('screen-more').classList.toggle('hidden', rows.length <= screenLimit);
}
async function loadSEC() {
  if (loadingSEC) return; loadingSEC = true; $('research-refresh').disabled = true;
  $('research-status').textContent = 'Actualisation des données publiques…';
  try {
    const data = await getJSON(SEC_DATA_BASE + 'index.json');
    if (![1,2].includes(data.version) || !Array.isArray(data.companies) || !data.companies.every(r => typeof r.symbol === 'string' && /^[A-Z0-9.-]+$/.test(r.symbol) && typeof r.name === 'string' && (r.values === undefined || Array.isArray(r.values) && r.values.length === 6 && r.values.every(v => v === null || MP.finite(v))))) throw Error('Catalogue SEC invalide.');
    secData = data;
    $('universe-count').textContent = data.total.toLocaleString('fr-FR') + ' titres';
    $('sec-progress').style.width = Math.min(100, 100 * data.processed / Math.max(1, data.total)) + '%';
    $('sec-coverage').textContent = data.processed.toLocaleString('fr-FR') + ' / ' + data.total.toLocaleString('fr-FR') + ' examinés · mise à jour quotidienne';
    const age = data.generatedAt ? Math.floor((Date.now() - Date.parse(data.generatedAt)) / 86400000) : null;
    $('research-status').textContent = data.generatedAt ? 'Données du ' + new Date(data.generatedAt).toLocaleDateString('fr-FR') + (age > 8 ? ' · Mise à jour en retard.' : ' · Classement par score.') : 'Traitement SEC en attente de sa première exécution.';
    drawResearch();
  } catch (error) {
    $('research-status').textContent = (secData ? 'Dernier catalogue conservé. ' : 'Catalogue indisponible. ') + safeError(error);
    if (!secData) $('sec-coverage').textContent = 'Première collecte SEC en attente';
    drawResearch();
  } finally { loadingSEC = false; $('research-refresh').disabled = false; }
}
function toggleWatch(symbol) {
  try { const next = { ...s, watch: s.watch.includes(symbol) ? s.watch.filter(x => x !== symbol) : [...s.watch, symbol] }; save(next); s = next; drawResearch(); drawCalendar(); } catch (e) { alert(safeError(e)); }
}
async function showCompany(symbol) {
  try { if(!window.MPCompany)throw Error('La fiche n’a pas pu être chargée. Ferme puis rouvre l’application pour terminer sa mise à jour.');await window.MPCompany.open(symbol); }
  catch(error) { $('company-dialog').close();$('research-status').textContent='Fiche indisponible. '+safeError(error); }
}
$('screen-sort').onchange=()=>{screenLimit=50;drawResearch()};
$('research-query').oninput = () => { screenLimit = 50; drawResearch(); };
$('screen-more').onclick = () => { screenLimit += 50; drawResearch(); };
$('research-refresh').onclick = loadSEC;
$('screen-filters').onclick = e => { const b = e.target.closest('[data-score]'); if (!b) return; screenFilter = b.dataset.score; screenLimit = 50; $('screen-filters').querySelectorAll('button').forEach(x => { x.classList.toggle('selected', x === b); x.setAttribute('aria-pressed', x === b); }); drawResearch(); };
$('screen-results').onclick = e => { const b = e.target.closest('button'); if (b?.dataset.watch) toggleWatch(b.dataset.watch); if (b?.dataset.company) showCompany(b.dataset.company); };
$('company-dialog').addEventListener('click', e => { if (e.target === e.currentTarget) e.currentTarget.close(); });
document.addEventListener('mp-tab', e => { if (e.detail === 'screener' && !secData) loadSEC(); });
$('diagnose').onclick = async () => { $('diag-result').textContent = 'Vérification en cours…'; await loadSEC(); $('diag-result').textContent = (secData ? 'SEC : catalogue disponible.' : 'SEC : collecte non disponible.') + '\n' + (s.fhKey ? 'Finnhub : clé présente sur cet appareil. Utilise Actualiser dans le calendrier pour tester.' : 'Finnhub : aucune clé enregistrée.'); };
drawResearch();
