// Conservative SEC Company Facts normalization. No inferred zeroes or interpolated facts.
export const VERSION = 2;
const finite = n => typeof n === 'number' && Number.isFinite(n);
const days = (a, b) => (Date.parse(a) - Date.parse(b)) / 86400000;
const forms = new Set(['10-K', '10-K/A', '20-F', '20-F/A', '40-F', '40-F/A']);
const tags = {
  revenue: ['RevenueFromContractWithCustomerExcludingAssessedTax', 'RevenueFromContractWithCustomerIncludingAssessedTax', 'Revenues', 'SalesRevenueNet'],
  cfo: ['NetCashProvidedByUsedInOperatingActivities'],
  capex: ['PaymentsToAcquirePropertyPlantAndEquipment'],
  ebit: ['OperatingIncomeLoss'], assets: ['Assets'], currentLiabilities: ['LiabilitiesCurrent'],
  cash: ['CashAndCashEquivalentsAtCarryingValue'], shares: ['WeightedAverageNumberOfSharesOutstandingBasic'],
  debtCurrent: ['DebtCurrent'], debtNoncurrent: ['LongTermDebtNoncurrent'],
  shortDebt: ['ShortTermBorrowings'], currentLongDebt: ['LongTermDebtCurrent'],
  netIncome: ['NetIncomeLoss'], eps: ['EarningsPerShareDiluted'],
  depreciation: ['DepreciationDepletionAndAmortization'],
  equity: ['StockholdersEquity'], outstanding: ['CommonStockSharesOutstanding'],
  preferredEquity: ['PreferredStockValue'], noncontrolling: ['MinorityInterest']
};
function candidates(facts, names, unit, duration) {
  return names.flatMap((tag, priority) => (facts[tag]?.units?.[unit] || []).filter(f =>
    forms.has(f.form) && finite(f.val) && /^\d{4}-\d{2}-\d{2}$/.test(f.end || '') &&
    (duration ? f.start && days(f.end, f.start) >= 330 && days(f.end, f.start) <= 400 : !f.start)
  ).map(f => ({ ...f, tag, unit, priority })));
}
function pick(facts, names, unit, period, duration = true) {
  const list = candidates(facts, names, unit, duration).filter(f => f.end === period.end && (!duration || f.start === period.start));
  // Prefer newest restatement, then the documented total-concept preference. Reject contradictions.
  list.sort((a, b) => String(b.filed).localeCompare(String(a.filed)) || a.priority - b.priority);
  if (!list.length) return null;
  const selected = list[0];
  if (list.some(f => f.filed === selected.filed && f.tag === selected.tag && f.val !== selected.val)) return null;
  return { value: selected.val, tag: selected.tag, unit, start: selected.start || null, end: selected.end, filed: selected.filed, accession: selected.accn, form: selected.form };
}
const ratio = (a, b) => finite(a) && finite(b) && b > 0 ? a / b : null;
const mean = a => a.length === 5 && a.every(finite) ? a.reduce((x, y) => x + y, 0) / 5 : null;
const growth = (a, b) => finite(a) && finite(b) && a > 0 && b > 0 ? (a / b) ** .2 - 1 : null;
export function normalizeCompany(payload, security, now = new Date()) {
  const base = { ...security, version: VERSION, source: 'SEC EDGAR', updatedAt: now.toISOString(), values: Array(6).fill(null), reasons: [], annual: [] };
  const facts = payload.facts?.['us-gaap'];
  if (!facts) return { ...base, status: 'unavailable', reasons: Array(6).fill('Taxonomie IFRS ou concepts personnalisés non pris en charge.') };
  // One currency for all six years. Foreign reporters with another currency remain explicit N/D.
  const unit = 'USD';
  const anchors = candidates(facts, [...tags.revenue, ...tags.cfo, ...tags.ebit], unit, true);
  const ends = [...new Set(anchors.map(f => f.end))].sort().reverse();
  if (!ends.length) return { ...base, status: 'unavailable', reasons: Array(6).fill('Aucun exercice annuel US-GAAP en USD disponible.') };
  const latest = ends[0];
  const periods = Array.from({ length: 10 }, (_, index) => {
    const expected = new Date(latest + 'T12:00:00Z'); expected.setUTCFullYear(expected.getUTCFullYear() - index);
    const end = ends.find(e => Math.abs(days(e, expected.toISOString().slice(0, 10))) <= 25);
    if (!end) return null;
    const matches = anchors.filter(f => f.end === end).sort((a, b) => String(b.filed).localeCompare(String(a.filed)) || a.priority - b.priority);
    return { start: matches[0].start, end };
  });
  const annual = periods.map(period => {
    if (!period) return null;
    const inputs = {};
    for (const [key, names] of Object.entries(tags)) inputs[key] = pick(facts, names, ['shares', 'outstanding'].includes(key) ? 'shares' : key === 'eps' ? 'USD/shares' : unit, period, ['revenue', 'cfo', 'capex', 'ebit', 'shares', 'netIncome', 'eps', 'depreciation'].includes(key));
    const v = key => inputs[key]?.value ?? null;
    const fcf = finite(v('cfo')) && finite(v('capex')) && v('capex') >= 0 ? v('cfo') - v('capex') : null;
    const ce = finite(v('assets')) && finite(v('currentLiabilities')) ? v('assets') - v('currentLiabilities') : null;
    // DebtCurrent already includes short-term borrowings: do not add them twice.
    let debt = finite(v('debtCurrent')) && finite(v('debtNoncurrent')) ? v('debtCurrent') + v('debtNoncurrent') : null;
    if (debt === null && ['shortDebt', 'currentLongDebt', 'debtNoncurrent'].every(k => finite(v(k)))) debt = v('shortDebt') + v('currentLongDebt') + v('debtNoncurrent');
    const netDebt = finite(debt) && finite(v('cash')) ? debt - v('cash') : null;
    const ebitda = finite(v('ebit')) && finite(v('depreciation')) && v('depreciation') >= 0 ? v('ebit') + v('depreciation') : null;
    return { ...period, revenue: v('revenue'), fcf, ebit: v('ebit'), capitalEmployed: ce, roce: ratio(v('ebit'), ce), debt, cash: v('cash'), netDebt, shares: v('shares'), margin: ratio(fcf, v('revenue')), netIncome: v('netIncome'), eps: v('eps'), depreciation: v('depreciation'), equity: v('equity'), outstanding: v('outstanding'), preferredEquity: v('preferredEquity'), noncontrolling: v('noncontrolling'), ebitda, operatingMargin: ratio(v('ebit'), v('revenue')), netMargin: ratio(v('netIncome'), v('revenue')), roe: ratio(v('netIncome'), v('equity')), inputs };
  });
  const a = annual[0], z = annual[5];
  const continuous = periods.slice(0, 6).every(Boolean) && periods.slice(1, 6).every((p, i) => Math.abs(days(periods[i].start, p.end) - 1) <= 7);
  const continuousFive = periods.slice(0,5).every(Boolean) && periods.slice(1,5).every((p,i) => Math.abs(days(periods[i].start,p.end)-1)<=7);
  const split = Object.entries(facts).some(([tag, value]) => /StockSplit.*(Ratio|Factor)|Stock.*SplitConversionRatio/i.test(tag) && Object.values(value.units || {}).flat().some(f => finite(f.val) && f.val !== 1 && f.end >= (periods[5]?.end || latest) && f.end <= latest));
  const shareRatio = ratio(a?.shares, z?.shares);
  const values = [continuous ? growth(a?.revenue, z?.revenue) : null, continuous ? growth(a?.fcf, z?.fcf) : null,
    continuousFive ? mean(annual.slice(0, 5).map(r => r?.roce)) : null, ratio(a?.netDebt, a?.fcf),
    continuous && !split && shareRatio !== null && a.shares > 0 ? shareRatio - 1 : null,
    continuousFive ? mean(annual.slice(0, 5).map(r => r?.margin)) : null];
  const reasons = [
    'Six exercices consécutifs et chiffres d’affaires strictement positifs nécessaires.',
    'Six exercices consécutifs et FCF aux deux bornes strictement positifs nécessaires.',
    'Cinq ROCE annuels complets et capitaux employés strictement positifs nécessaires.',
    'Dette financière complète, trésorerie et FCF strictement positif nécessaires. Une dette absente ne vaut pas zéro.',
    split ? 'Fractionnement d’actions détecté : série non validée à périmètre constant.' : 'Six exercices consécutifs et actions moyennes de base comparables nécessaires.',
    'Cinq marges annuelles complètes et chiffres d’affaires strictement positifs nécessaires.'
  ].map((reason, i) => values[i] === null ? reason : null);
  const stale = days(now.toISOString().slice(0, 10), latest) > 550;
  const shareBasisRisk = /depositary|\bADR\b|\bclass\s+[A-Z]\b/i.test(security.name || '');
  return { ...base, status: stale ? 'stale' : values.some(finite) ? 'ready' : 'unavailable', currency: unit, periodEnd: latest, year: +latest.slice(0, 4), annual, values: stale ? Array(6).fill(null) : values, reasons: stale ? Array(6).fill('Dernier exercice trop ancien (plus de 550 jours).') : reasons, splitDetected: split, shareBasisRisk };
}
export function parseNasdaq(text, mapping) {
  const [header, ...lines] = text.trim().split(/\r?\n/), columns = header.split('|');
  if (!columns.includes('Symbol') || !columns.includes('ETF')) throw Error('Répertoire Nasdaq invalide.');
  const cikMap = new Map((mapping.data || []).map(row => { const r = Object.fromEntries(mapping.fields.map((f, i) => [f, row[i]])); return [r.ticker, r]; }));
  return lines.map(line => Object.fromEntries(line.split('|').map((v, i) => [columns[i], v]))).filter(r =>
    r['Test Issue'] === 'N' && r.ETF === 'N' && /^[A-Z0-9.-]+$/.test(r.Symbol) &&
    !/\b(warrants?|rights?|units?|preferred|notes?|bonds?|debentures?|fund)\b/i.test((r['Security Name'] || '').split(' - ').slice(1).join(' - '))
  ).map(r => ({ symbol: r.Symbol, name: r['Security Name'], cik: cikMap.get(r.Symbol)?.cik ?? null, exchange: 'Nasdaq' })).sort((a, b) => a.symbol.localeCompare(b.symbol));
}
