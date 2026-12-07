/* Pure helpers shared by the app and offline tests. No network or storage access. */
(function (root) {
  'use strict';
  const finite = value => typeof value === 'number' && Number.isFinite(value);
  function localISO(date = new Date()) {
    return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
  }
  function validDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(value + 'T12:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }
  const safeId = value => typeof value === 'string' && value.length > 0 && value.length <= 160 && !['__proto__', 'prototype', 'constructor'].includes(value);
  function validateTrades(trades) {
    if (!Array.isArray(trades)) throw Error('Liste des opérations invalide.');
    const ids = new Set();
    for (const t of trades) {
      if (!t || !['buy', 'sell', 'div', 'deposit', 'withdraw'].includes(t.type) || !validDate(t.date) ||
          !finite(t.amount) || t.amount < 0 || !finite(t.fee) || t.fee < 0 || !finite(t.qty) || t.qty < 0 ||
          !safeId(t.uid) || ids.has(t.uid) || (['buy', 'sell'].includes(t.type) && (!safeId(t.id) || t.qty <= 0))) {
        throw Error('Opération invalide : vérifie la date, les montants et la quantité.');
      }
      ids.add(t.uid);
    }
    return trades;
  }
  function calculate(trades) {
    validateTrades(trades);
    const p = Object.create(null);
    let real = 0, div = 0, fees = 0, flows = 0, buys = 0;
    for (const t of [...trades].sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''))) {
      fees += t.fee;
      if (t.type === 'div') { div += t.amount - t.fee; continue; }
      if (t.type === 'deposit' || t.type === 'withdraw') { flows += (t.type === 'deposit' ? 1 : -1) * t.amount - t.fee; continue; }
      const a = p[t.id] ??= { id: t.id, name: t.name, q: 0, cost: 0 };
      if (t.type === 'buy') { a.q += t.qty; a.cost += t.amount + t.fee; buys += t.amount + t.fee; }
      else {
        if (a.q <= 0 || t.qty > a.q + 1e-8) throw Error('Vente sans historique d’achat suffisant : ' + (t.name || t.id));
        const sold = Math.min(t.qty, a.q), cost = a.cost * sold / a.q;
        real += t.amount - t.fee - cost; a.q -= sold; a.cost -= cost;
        if (a.q < 1e-8) { a.q = 0; a.cost = 0; }
      }
    }
    if (![real, div, fees, flows, buys, ...Object.values(p).flatMap(a => [a.q, a.cost])].every(finite)) throw Error('Montants trop élevés pour un calcul fiable.');
    return { p, real, div, fees, flows, buys };
  }
  function validateState(state) {
    if (!state || typeof state !== 'object' || !state.assets || Array.isArray(state.assets)) throw Error('Sauvegarde invalide.');
    calculate(state.trades);
    for (const [id, asset] of Object.entries(state.assets)) {
      if (!safeId(id) || !asset || typeof asset !== 'object' || (asset.price != null && (!finite(asset.price) || asset.price <= 0))) throw Error('Cotation invalide dans la sauvegarde.');
    }
    for (const key of ['key', 'fhKey', 'fmpKey']) if (state[key] != null && typeof state[key] !== 'string') throw Error('Format de clé invalide.');
    if (state.watch != null && (!Array.isArray(state.watch) || !state.watch.every(safeId))) throw Error('Favoris invalides.');
    if (state.manualEvents != null && (!Array.isArray(state.manualEvents) || !state.manualEvents.every(e => e && safeId(e.id) && safeId(e.symbol) && validDate(e.date)))) throw Error('Dates manuelles invalides.');
    return state;
  }
  const rules = [
    ['Croissance du CA', .10, 'gt'], ['Croissance du FCF', .10, 'gt'],
    ['ROCE moyen', .15, 'gt'], ['Dette nette / FCF', 3, 'lt'],
    ['Évolution des actions', 0, 'le'], ['Marge FCF moyenne', .10, 'gt']
  ];
  function checks(row) {
    return rules.map((rule, i) => {
      const value = row.values?.[i];
      return !finite(value) ? null : rule[2] === 'gt' ? value > rule[1] : rule[2] === 'lt' ? value < rule[1] : value <= rule[1];
    });
  }
  function collectionProgress(rows) {
    const mapped=rows.filter(r=>r.cik),analyzed=mapped.filter(r=>r.attemptedAt);
    return {total:rows.length,mapped:mapped.length,analyzed:analyzed.length,pending:mapped.length-analyzed.length,unmapped:rows.length-mapped.length,complete:analyzed.filter(r=>checks(r).every(v=>v!==null)).length};
  }
  function qualityMatch(checks, minimum) {return checks.length===6&&checks.every(v=>v!==null)&&checks.filter(Boolean).length>=minimum;}
  function monthCells(year, month) {
    const start = new Date(year, month, 1, 12), offset = (start.getDay() + 6) % 7;
    return Array.from({ length: 42 }, (_, i) => { const d = new Date(year, month, i - offset + 1, 12); return { date: localISO(d), day: d.getDate(), inMonth: d.getMonth() === month }; });
  }
  function dayDistance(date, today = localISO()) {
    if (!validDate(date) || !validDate(today)) return null;
    return Math.round((Date.parse(date + 'T12:00:00Z') - Date.parse(today + 'T12:00:00Z')) / 86400000);
  }
  function normalizeEvents(rows) {
    if (!Array.isArray(rows)) throw Error('Calendrier non disponible.');
    const map = new Map();
    for (const r of rows) {
      if (!r || !validDate(r.date) || typeof r.symbol !== 'string' || !/^[A-Z0-9.^:/-]{1,30}$/i.test(r.symbol)) continue;
      const symbol = r.symbol.toUpperCase();
      // Finnhub's documented earnings calendar has no confirmed-date flag.
      map.set(symbol + ':' + r.date, { symbol, date: r.date, hour: ['bmo', 'amc', 'dmh'].includes(r.hour) ? r.hour : '', status: 'unknown', source: 'Finnhub' });
    }
    return [...map.values()].sort((a, b) => a.date.localeCompare(b.date) || a.symbol.localeCompare(b.symbol));
  }
  const api = { finite, localISO, validDate, validateTrades, validateState, calculate, rules, checks, qualityMatch, collectionProgress, monthCells, dayDistance, normalizeEvents };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MP = api;
})(globalThis);
