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
  const rows = (secData?.companies || []).map(safeSummary).map(r => ({ ...r, checks: MP.checks(r) })).filter(r => {
    const score = r.checks.filter(v => v === true).length;
    return (!query || (r.symbol + ' ' + r.name).toLocaleUpperCase('fr').includes(query)) &&
      (screenFilter === 'all' || screenFilter === 'watch' && s.watch.includes(r.symbol) || screenFilter === '5' && score >= 5 || screenFilter === '6' && score === 6);
  }).sort((a, b) => b.checks.filter(v => v === true).length - a.checks.filter(v => v === true).length || b.checks.filter(v => v !== null).length - a.checks.filter(v => v !== null).length || a.symbol.localeCompare(b.symbol));
  $('screen-count').textContent = rows.length.toLocaleString('fr-FR') + ' entreprise' + (rows.length === 1 ? '' : 's');
  $('screen-results').innerHTML = rows.slice(0, screenLimit).map(r => {
    const score = r.checks.filter(v => v === true).length, known = r.checks.filter(v => v !== null).length, favorite = s.watch.includes(r.symbol);
    const hint = !r.attemptedAt ? 'Analyse à venir' : r.status === 'stale' ? 'Données à actualiser' : known + '/6 évaluables · ' + (r.year || 'Historique incomplet');
    return `<article class="stock-card"><span class="stock-logo" aria-hidden="true">${esc(r.symbol.slice(0, 2))}</span><button class="stock-main" data-company="${esc(r.symbol)}" aria-label="Voir les ratios de ${esc(r.symbol)}"><strong>${esc(r.symbol)}</strong><small>${esc(r.name)}</small><small>${esc(hint)}</small></button><div class="score-box" aria-label="${score} critères validés, ${known} évaluables sur 6"><strong class="${score >= 5 ? 'pos' : ''}">${known ? score : '—'}<span>/6</span></strong><div class="score-dots" aria-hidden="true">${r.checks.map(c => '<i class="' + (c === true ? 'pass' : c === false ? 'fail' : '') + '"></i>').join('')}</div></div><button class="star-button ${favorite ? 'on' : ''}" data-watch="${esc(r.symbol)}" aria-pressed="${favorite}" aria-label="${favorite ? 'Retirer' : 'Ajouter'} ${esc(r.symbol)} ${favorite ? 'des' : 'aux'} favoris">${favorite ? '★' : '☆'}</button></article>`;
  }).join('') || '<div class="empty-state"><strong>' + (secData ? 'Aucune entreprise pour ce filtre' : 'Les données se préparent') + '</strong><p>' + (secData ? 'Essaie un autre score ou une autre recherche.' : 'Le catalogue SEC apparaîtra dès sa première mise à jour. Aucun ratio n’est estimé.') + '</p></div>';
  $('screen-more').classList.toggle('hidden', rows.length <= screenLimit);
}
async function loadSEC() {
  if (loadingSEC) return; loadingSEC = true; $('research-refresh').disabled = true;
  $('research-status').textContent = 'Actualisation des données publiques…';
  try {
    const data = await getJSON(SEC_DATA_BASE + 'index.json');
    if (data.version !== 1 || !Array.isArray(data.companies) || !data.companies.every(r => typeof r.symbol === 'string' && /^[A-Z0-9.-]+$/.test(r.symbol) && typeof r.name === 'string' && (r.values === undefined || Array.isArray(r.values) && r.values.length === 6 && r.values.every(v => v === null || MP.finite(v))))) throw Error('Catalogue SEC invalide.');
    secData = data;
    $('universe-count').textContent = data.total.toLocaleString('fr-FR') + ' titres';
    $('sec-progress').style.width = Math.min(100, 100 * data.processed / Math.max(1, data.total)) + '%';
    $('sec-coverage').textContent = data.processed.toLocaleString('fr-FR') + ' / ' + data.total.toLocaleString('fr-FR') + ' examinés · progression automatique quotidienne';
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
  let row = secData?.companies.find(r => r.symbol === symbol); if (!row) return;
  row = safeSummary(row);
  const dialog = $('company-dialog');
  const head = `<div class="dialog-head"><div><div class="eyebrow">ANALYSE FINANCIÈRE</div><h2>${esc(row.symbol)}</h2><small>${esc(row.name)}</small></div><button class="icon-button" id="close-company" aria-label="Fermer la fiche">×</button></div>`;
  const checks = MP.checks(row);
  $('company-content').innerHTML = head + `<p>${checks.filter(c => c === true).length} critères validés · ${checks.filter(c => c !== null).length}/6 évaluables</p>` + MP.rules.map((rule, i) => `<div class="ratio-row"><div class="ratio-top"><span>${rule[0]}</span><strong class="${checks[i] === true ? 'pos' : checks[i] === false ? 'neg' : ''}">${checks[i] === true ? '✓ ' : checks[i] === false ? '× ' : ''}${formatRatio(row.values?.[i], i)}</strong></div><small>${rule[2] === 'gt' ? 'Supérieur à' : rule[2] === 'lt' ? 'Inférieur à' : 'Inférieure ou égale à'} ${formatRatio(rule[1], i)}${checks[i] === null ? ' · ' + esc(row.reasons?.[i] || 'Données non encore disponibles.') : ''}</small></div>`).join('') + `<p><small>Exercice clos le ${esc(row.periodEnd || '—')} · Source SEC EDGAR</small></p><div id="annual-detail"><small>${row.attemptedAt && row.cik ? 'Chargement des exercices…' : 'Les états annuels ne sont pas encore disponibles.'}</small></div><p><a href="https://www.sec.gov/edgar/browse/?CIK=${encodeURIComponent(row.cik || '')}" target="_blank" rel="noopener noreferrer">Consulter les dépôts SEC</a></p><small>Les ratios sont au niveau de l’émetteur. Banques, assurances et ADR nécessitent une lecture spécifique.</small>`;
  $('close-company').onclick = () => dialog.close(); dialog.showModal();
  if (!row.attemptedAt || !row.cik) return;
  try {
    const detail = await getJSON(SEC_DATA_BASE + encodeURIComponent(symbol) + '.json');
    if (!dialog.open || document.querySelector('#company-content h2')?.textContent !== symbol) return;
    const money = n => !MP.finite(n) ? '—' : (n / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 1 });
    $('annual-detail').innerHTML = '<div class="annual-table"><table><caption>Exercices annuels · montants en M USD</caption><thead><tr><th>Clôture</th><th>CA</th><th>FCF</th><th>ROCE</th><th>Actions (M)</th></tr></thead><tbody>' + (detail.annual || []).map(r => r ? `<tr><td>${esc(r.end)}</td><td>${money(r.revenue)}</td><td>${money(r.fcf)}</td><td>${formatRatio(r.roce, 2)}</td><td>${money(r.shares)}</td></tr>` : '<tr><td colspan="5">Exercice manquant</td></tr>').join('') + '</tbody></table><small>Capitaux employés de clôture. FCF = flux opérationnel − achats d’immobilisations corporelles. Les fichiers sources conservent les concepts XBRL, dates et références des dépôts.</small></div>';
  } catch { if (dialog.open) $('annual-detail').textContent = 'Détail annuel momentanément indisponible.'; }
}
$('research-query').oninput = () => { screenLimit = 50; drawResearch(); };
$('screen-more').onclick = () => { screenLimit += 50; drawResearch(); };
$('research-refresh').onclick = loadSEC;
$('screen-filters').onclick = e => { const b = e.target.closest('[data-score]'); if (!b) return; screenFilter = b.dataset.score; screenLimit = 50; $('screen-filters').querySelectorAll('button').forEach(x => { x.classList.toggle('selected', x === b); x.setAttribute('aria-pressed', x === b); }); drawResearch(); };
$('screen-results').onclick = e => { const b = e.target.closest('button'); if (b?.dataset.watch) toggleWatch(b.dataset.watch); if (b?.dataset.company) showCompany(b.dataset.company); };
$('company-dialog').addEventListener('click', e => { if (e.target === e.currentTarget) e.currentTarget.close(); });
document.addEventListener('mp-tab', e => { if (e.detail === 'screener' && !secData) loadSEC(); });
$('diagnose').onclick = async () => { $('diag-result').textContent = 'Vérification en cours…'; await loadSEC(); $('diag-result').textContent = (secData ? 'SEC : catalogue disponible.' : 'SEC : collecte non disponible.') + '\n' + (s.fhKey ? 'Finnhub : clé présente sur cet appareil. Utilise Actualiser dans le calendrier pour tester.' : 'Finnhub : aucune clé enregistrée.'); };
drawResearch();
