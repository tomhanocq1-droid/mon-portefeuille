/* Financial mathematics only. Amounts and shares use base units, rates are fractions. */
(function (root) {
  'use strict';
  const finite = x => typeof x === 'number' && Number.isFinite(x);
  const divide = (a, b) => finite(a) && finite(b) && b > 0 ? a / b : null;
  const DAY = 86400000;
  const shareRisk = detail => detail?.shareBasisRisk || detail?.splitAfterPeriod || (detail?.version!==3 && detail?.splitDetected);
  function dcf(a) {
    const errors = [];
    if (!a || !['fcff', 'fcfe', 'fcfe-proxy'].includes(a.method)) errors.push('Choisis une méthode de flux.');
    if (!finite(a?.fcf) || a.fcf <= 0) errors.push('Ce modèle à croissance constante exige un flux de départ positif. Pour un retournement, saisis un flux normalisé documenté.');
    if (!Number.isInteger(a?.years) || a.years < 5 || a.years > 10) errors.push('La projection doit durer de 5 à 10 ans.');
    if (!finite(a?.growth) || a.growth <= -1 || a.growth > 1) errors.push('La croissance doit être supérieure à −100 % et au plus égale à 100 %.');
    if (!finite(a?.discount) || a.discount <= 0 || a.discount > 1) errors.push('Le taux d’actualisation doit être compris entre 0 % exclu et 100 %.');
    if (!finite(a?.terminal) || a.terminal <= -1 || a.terminal >= a.discount) errors.push('La croissance terminale doit être supérieure à −100 % et inférieure au taux d’actualisation.');
    if (!finite(a?.shares) || a.shares <= 0) errors.push('Un nombre d’actions strictement positif est nécessaire.');
    if (a?.method === 'fcff' && !finite(a.netDebt)) errors.push('Renseigne la dette nette, y compris si elle est nulle ou négative.');
    if (errors.length) return { valid: false, errors, perShare: null };
    const flows = Array.from({ length: a.years }, (_, i) => {
      const year = i + 1, cash = a.fcf * (1 + a.growth) ** year;
      return { year, cash, present: cash / (1 + a.discount) ** year };
    });
    const terminalValue = flows.at(-1).cash * (1 + a.terminal) / (a.discount - a.terminal);
    const terminalPresent = terminalValue / (1 + a.discount) ** a.years;
    const presentFlows = flows.reduce((v, f) => v + f.present, 0), discountedValue = presentFlows + terminalPresent;
    // FCFE already belongs to equity: neither subtract debt nor add cash again.
    const equity = discountedValue - (a.method === 'fcff' ? a.netDebt : 0), perShare = equity / a.shares;
    if (![terminalValue, terminalPresent, presentFlows, equity, perShare].every(finite)) return { valid: false, errors: ['Hypothèses trop élevées pour un calcul fiable.'], perShare: null };
    return { valid: true, errors: [], flows, terminalValue, terminalPresent, presentFlows, discountedValue, enterprise: a.method === 'fcff' ? discountedValue : null, equity, perShare, terminalWeight: divide(terminalPresent, discountedValue) };
  }
  // The admissible growth interval is shared with dcf(). Only the price residual certifies a root.
  function reverseDCF(assumptions, reference) {
    const fail=reason=>({valid:false, growth:null, reason});
    if (!finite(reference?.price) || reference.price<=0) return fail('Renseigne un cours de référence strictement positif.');
    if (!/^[A-Z]{3}$/.test(reference.currency||'') || assumptions?.currency!==reference.currency) return fail('Le cours et les flux doivent être exprimés dans la même devise.');
    const model=growth=>dcf({...assumptions,growth});
    const base=model(0);
    if (!base.valid) return fail(base.errors.join(' '));
    let low=-1+Number.EPSILON, high=1;
    const target=reference.price, tolerance=target*1e-8;
    const left=model(low), right=model(high);
    if (!left.valid || !right.valid) return fail('Les montants dépassent la précision numérique du modèle.');
    if (target<left.perShare || target>right.perShare) return fail('Aucune solution dans la plage de croissance du modèle (−100 % exclu à +100 %).');
    function found(growth,result,iterations) {
      return {valid:true, growth, price:result.perShare, residual:result.perShare-target, iterations, tolerance, reason:''};
    }
    if (left.perShare===target) return found(low,left,0);
    if (right.perShare===target) return found(high,right,0);
    for(let i=1;i<=128;i++) {
      const mid=low+(high-low)/2, result=model(mid);
      if (!result.valid) return fail('Le calcul intermédiaire dépasse la précision disponible.');
      if (Math.abs(result.perShare-target)<=tolerance) return found(mid,result,i);
      if (mid===low || mid===high) break;
      if (result.perShare<target) low=mid; else high=mid;
    }
    return fail('La précision demandée sur le cours n’a pas été atteinte.');
  }
  function comparison(intrinsic, price) {
    return { upside: intrinsic > 0 ? divide(intrinsic - price, price) : null, safety: price > 0 ? divide(intrinsic - price, intrinsic) : null };
  }
  function quoteUsable(q, currency = 'USD', now = Date.now()) {
    return finite(q?.price) && q.price > 0 && q.currency === currency && finite(q.at) && now - q.at >= -300000 && now - q.at <= 4 * DAY;
  }
  function assessment(quality, assumptions, quote, threshold = .2, now = Date.now()) {
    const result = dcf(assumptions), known = quality.filter(x => x !== null).length, passed = quality.filter(x => x === true).length;
    const reviewed = assumptions?.confirmed === true && finite(assumptions.reviewedAt) && now - assumptions.reviewedAt <= 90 * DAY && now >= assumptions.reviewedAt;
    const eligible = result.valid && result.perShare > 0 && reviewed && quoteUsable(quote, assumptions.currency, now) && finite(threshold) && threshold >= 0 && threshold < 1;
    const compare = eligible ? comparison(result.perShare, quote.price) : { safety: null, upside: null };
    const valuation = eligible ? compare.safety + 1e-12 >= threshold : null;
    const indicative = result.valid && result.perShare>0 && quoteUsable(quote,assumptions.currency,now) ? comparison(result.perShare,quote.price) : {safety:null,upside:null};
    const reason = !result.valid ? 'Hypothèses DCF incomplètes ou invalides.' : result.perShare<=0 ? 'Valeur des capitaux propres non positive.' : !quote ? 'Cours à charger à l’ouverture de la fiche.' : !quoteUsable(quote,assumptions.currency,now) ? 'Cours trop ancien, futur ou dans une autre devise.' : !reviewed ? 'Hypothèses à vérifier et enregistrer ; simulation indicative.' : '';
    return { ...compare, indicativeSafety:indicative.safety,indicativeUpside:indicative.upside,reason,intrinsic: result.valid ? result.perShare : null, valuation, known, passed, global: known === 6 && valuation !== null ? passed + Number(valuation) : null, reviewed, result };
  }
  function sensitivity(a) {
    if (!finite(a?.discount) || !finite(a?.terminal)) return {discounts:[],terminals:[],cells:[],reason:'Renseigne le taux d’actualisation et la croissance terminale pour afficher la sensibilité.'};
    const discounts = [-.02, -.01, 0, .01, .02].map(x => a.discount + x);
    const terminals = [-.01, -.005, 0, .005, .01].map(x => a.terminal + x);
    return { discounts, terminals, cells: discounts.map(discount => terminals.map(terminal => dcf({ ...a, discount, terminal }).perShare)) };
  }
  function scenarioRecord(record, name, candidate, defaults, draft = false) {
    if (!['pessimistic','central','optimistic'].includes(name)) throw Error('Scénario inconnu.');
    const scenarios={...defaults,...record?.scenarios}, drafts={...record?.drafts};
    if(draft)drafts[name]=structuredClone(candidate);
    else {if(!dcf(candidate).valid)throw Error('Hypothèses invalides : scénario non enregistré.');scenarios[name]=structuredClone(candidate);delete drafts[name]}
    return {...record,scenarios,drafts};
  }
  function metrics(detail, quote, history = [], now = Date.now()) {
    const annual = detail?.annual || [], a = annual[0];
    const empty = { marketCap: null, ev: null, pe: null, historicalPE: null, evEbitda: null, evFcf: null, priceFcf: null, fcfYield: null };
    const age = a?.end ? (now - Date.parse(a.end)) / DAY : Infinity;
    if (!a || age > 550 || age < 0 || !quoteUsable(quote, detail.currency, now)) return { ...empty, reason: 'Cours récent et comptes annuels comparables nécessaires.' };
    // Issuer-wide XBRL shares cannot price an ADR or a specific class without conversion.
    if (shareRisk(detail)) return { ...empty, reason: 'Périmètre des actions à vérifier (ADR, classes ou fractionnement). Aucun ratio par action automatique.' };
    const cashFlow=finite(a.fcf)?a.fcf:a.fcfExpanded, fcfBasis=finite(a.fcf)?'corporels':finite(a.fcfExpanded)?'corporels et incorporels':'indisponible';
    const marketCap = finite(a.outstanding) && a.outstanding > 0 ? quote.price * a.outstanding : null;
    const ev = finite(marketCap) && finite(a.netDebt) && finite(a.preferredEquity) && finite(a.noncontrolling) ? marketCap + a.netDebt + a.preferredEquity + a.noncontrolling : null;
    const samples = annual.slice(0, 5).map(r => {
      if (!r || !(r.eps > 0)) return null;
      const p = history.filter(p => p.date <= r.end && (Date.parse(r.end) - Date.parse(p.date)) / DAY <= 7 && p.adjustment === 'none').sort((x, y) => y.date.localeCompare(x.date))[0];
      return p && p.currency === detail.currency ? divide(p.close, r.eps) : null;
    });
    const contiguous = annual.slice(0, 5).every((r, i, rows) => r && (!i || Math.abs((Date.parse(rows[i-1].start) - Date.parse(r.end)) / DAY - 1) <= 7));
    return { marketCap, ev, pe: divide(quote.price, a.eps), historicalPE: !detail.splitDetected && samples.length === 5 && contiguous && samples.every(finite) ? samples.reduce((x, y) => x + y, 0) / 5 : null,
      evEbitda: finite(ev) && ev > 0 ? divide(ev, a.ebitda) : null, evFcf: finite(ev) && ev > 0 ? divide(ev, cashFlow) : null,
      priceFcf: divide(marketCap, cashFlow), fcfYield: divide(cashFlow, marketCap), fcfBasis, period: a.end, currency: detail.currency,
      reason: 'Ratios sur le dernier exercice annuel, pas TTM. '+(fcfBasis==='corporels et incorporels'?'FCF élargi : investissements corporels et incorporels déduits. ':'')+'Capitalisation estimée avec les actions de clôture ; EV indisponible si préférentielles ou intérêts minoritaires non renseignés.' };
  }
  function defaults(detail, now = Date.now()) {
    const a = detail?.annual?.[0], age = a ? now - Date.parse(a.end) : Infinity, recent = age >= 0 && age <= 550 * DAY;
    return Object.fromEntries([['pessimistic', .02, .12, .01], ['central', .05, .10, .02], ['optimistic', .08, .09, .025]].map(([key, growth, discount, terminal]) => [key, {
      method: 'fcfe-proxy', fcf: recent ? finite(a.fcf) ? a.fcf : finite(a.fcfExpanded) ? a.fcfExpanded : null : null, growth, discount, terminal, years: 5,
      netDebt: recent ? a.netDebt ?? null : null, shares: recent && !shareRisk(detail) ? a.outstanding ?? null : null,
      currency: detail?.currency || 'USD', sourcePeriod: a?.end || null, fcfBasis:finite(a?.fcf)?'corporels':finite(a?.fcfExpanded)?'corporels et incorporels':null, confirmed: false, reviewedAt: null, source: 'SEC + hypothèses proposées'
    }]));
  }
  const api = { finite, divide, dcf, reverseDCF, comparison, quoteUsable, assessment, sensitivity, scenarioRecord, metrics, defaults };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MPV = api;
})(globalThis);
