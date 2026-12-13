(function (root) {
  'use strict';
  const DAY = 86400000;
  function budget(previous = {}, now = Date.now()) {
    if (!previous || typeof previous !== 'object' || Array.isArray(previous) || ['last','blockedUntil'].some(k => previous[k] != null && (!Number.isFinite(previous[k]) || previous[k] < 0 || previous[k] > now + 60000))) throw Error('Date du suivi des quotas incohérente. Vérifie l’horloge de cet appareil.');
    const day = new Date(now).toISOString().slice(0, 10);
    const count = previous.day === day && Number.isInteger(previous.count) && previous.count >= 0 ? previous.count : 0;
    if (count >= 750) throw Object.assign(Error('Budget quotidien de sécurité atteint. Les données en cache restent disponibles ; réessaie demain.'), {quota:true, reason:'dailyQuota', retryAt: Date.parse(day+'T00:00:00Z') + DAY});
    return { day, count: count + 1, last: now, wait: Math.max(0, 9000 - (now - (previous.last || 0)), (previous.blockedUntil || 0) - now) };
  }
  function normalizeQuote(data, symbol, now = Date.now()) {
    const price = Number(data.close), at = Number(data.timestamp) * 1000;
    if (data.symbol !== symbol || !(price > 0) || !Number.isFinite(price) || !Number.isFinite(at) || at <= 0 || !/^[A-Z]{3}$/.test(data.currency || '') || !['NASDAQ', 'XNAS'].includes(data.exchange) && data.mic_code !== 'XNAS') throw Error('Cotation non comparable au titre Nasdaq demandé.');
    return { symbol, price, at, fetchedAt: now, currency: data.currency, change: (typeof data.percent_change === 'number' || typeof data.percent_change === 'string' && data.percent_change.trim() !== '') && Number.isFinite(Number(data.percent_change)) ? Number(data.percent_change) / 100 : null, source: 'Twelve Data', exchange: data.exchange, timezone: data.exchange_timezone || null };
  }
  function normalizeHistory(data, symbol, adjustment) {
    if (data.meta?.symbol !== symbol || !/^[A-Z]{3}$/.test(data.meta?.currency || '') || !['NASDAQ','XNAS'].includes(data.meta.exchange) && data.meta.mic_code !== 'XNAS' || !Array.isArray(data.values)) throw Error('Historique non comparable au titre demandé.');
    return data.values.filter(p => /^\d{4}-\d{2}-\d{2}( \d{2}:\d{2}:\d{2})?$/.test(p.datetime) && Number.isFinite(Number(p.close)) && Number(p.close) > 0).map(p => ({ date: p.datetime, close: Number(p.close), currency: data.meta.currency, adjustment, timezone: data.meta.exchange_timezone || 'Marché US' })).sort((a,b) => a.date.localeCompare(b.date));
  }
  const pure = { budget, normalizeQuote, normalizeHistory };
  if (typeof module !== 'undefined' && module.exports) { module.exports = pure; return; }
  let queue = Promise.resolve(), memory = {}, pending = new Map();
  const activeRequests = new Set();
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => {if(document.hidden)for(const controller of activeRequests)controller.abort()});
  try {
    const saved = JSON.parse(localStorage.getItem('mp-market-v4'));
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) for (const [id, entry] of Object.entries(saved)) {
      if (!entry || !Number.isFinite(entry.at) || entry.at>Date.now()+300000) continue;
      const q=entry.data;
      if (/^quote:[A-Z0-9.-]+$/.test(id) && q && q.symbol===id.slice(6) && Number.isFinite(q.price) && q.price>0 && Number.isFinite(q.at) && q.at>0 && q.at<=Date.now()+300000 && /^[A-Z]{3}$/.test(q.currency)) memory[id]=entry;
      if (/^history:[A-Z0-9.-]+:(daily|raw|max|intraday)$/.test(id) && Array.isArray(q) && q.length<=5000 && q.every(p=>p && typeof p.date==='string' && Number.isFinite(p.close) && p.close>0 && /^[A-Z]{3}$/.test(p.currency))) memory[id]=entry;
    }
  } catch { /* disposable cache */ }
  function persist() {
    const entries = Object.entries(memory).filter(([,v]) => v && Number.isFinite(v.at)).sort((a,b) => b[1].at-a[1].at);
    let bytes = 0; memory = Object.fromEntries(entries.filter(([,v]) => { bytes += JSON.stringify(v).length; return bytes < 1800000; }).slice(0,80));
    try { localStorage.setItem('mp-market-v4', JSON.stringify(memory)); } catch { /* keep memory, never modify mp-v1 */ }
  }
  function request(url, fetcher, {signal: callerSignal, onStatus} = {}) {
    const parsed = new URL(url);
    if (!['/price','/quote','/time_series'].includes(parsed.pathname) || (parsed.searchParams.get('symbol') || '').includes(',')) return Promise.reject(Error('Cette requête dépasse le périmètre des cotations gratuites.'));
    const controller = new AbortController(), signal = controller.signal;
    activeRequests.add(controller);
    const cancel = () => controller.abort(callerSignal.reason);
    if (callerSignal?.aborted) cancel(); else callerSignal?.addEventListener('abort', cancel, {once:true});
    const deadline = setTimeout(() => controller.abort(Object.assign(Error('Attente trop longue. Les derniers cours sont conservés ; réessaie.'), {name:'TimeoutError'})), 90000);
    const notify = message => { if (!signal.aborted) onStatus?.(message); };
    const job = async () => {
      signal.throwIfAborted();
      if (storageLocked) throw Error('Le stockage est protégé. Les appels de cotation sont suspendus.');
      if (parsed.searchParams.get('apikey') !== s.key) throw Error('Clé modifiée pendant l’attente : relance l’actualisation.');
      let ledger; try { ledger = JSON.parse(localStorage.getItem('mp-td-budget-v4') || '{}'); } catch { throw Error('Suivi des quotas indisponible sur cet appareil.'); }
      const reservation = budget(ledger);
      if (ledger.blockedUntil > Date.now()) throw Object.assign(Error('Quota temporairement atteint. Réessaie dans une minute ; les derniers cours sont conservés.'), {quota:true, reason:'quota', retryAt:ledger.blockedUntil});
      if (reservation.wait) {
        notify('Prochain appel dans '+Math.ceil(reservation.wait/1000)+' s · quota gratuit');
        await new Promise((resolve, reject) => {
          const abort = () => {clearTimeout(timer);reject(signal.reason)};
          const timer = setTimeout(() => {signal.removeEventListener('abort',abort);resolve()}, reservation.wait);
          signal.addEventListener('abort',abort,{once:true});
        });
      }
      signal.throwIfAborted();
      if (parsed.searchParams.get('apikey') !== s.key) throw Error('Clé modifiée : actualisation annulée.');
      const next = budget(ledger, Date.now());
      try { localStorage.setItem('mp-td-budget-v4', JSON.stringify({ day: next.day, count: next.count, last: Date.now() })); } catch { throw Error('Stockage indisponible : impossible de suivre les quotas.'); }
      notify('Réception du cours…');
      try { return await fetcher(signal); } catch (e) {
        if (e.quota) {
          e.retryAt = Date.now()+60000;
          try { localStorage.setItem('mp-td-budget-v4', JSON.stringify({day:next.day, count:next.count, last:Date.now(), blockedUntil:e.retryAt})); } catch { /* no retry loop */ }
        }
        throw e;
      }
    };
    notify('En attente d’un appel disponible…');
    const next = queue.then(() => {signal.throwIfAborted();return navigator.locks?.request ? navigator.locks.request('mp-twelve-data', {signal}, job) : job()});
    queue = next.catch(() => {});
    // Cancellation must settle the caller even before its turn in the queue.
    let abort;
    const cancelled = new Promise((resolve,reject) => {abort=()=>reject(signal.reason);if(signal.aborted)abort();else signal.addEventListener('abort',abort,{once:true})});
    return Promise.race([next,cancelled]).finally(() => {activeRequests.delete(controller);clearTimeout(deadline);signal.removeEventListener('abort',abort);callerSignal?.removeEventListener('abort',cancel)});
  }
  async function cached(id, ttl, loader, signal, force = false, onStatus) {
    signal?.throwIfAborted();
    if (!force && memory[id] && Date.now() - memory[id].at < ttl) {onStatus?.('Cache local · aucune requête envoyée');return memory[id].data;}
    if (pending.has(id) && !pending.get(id).signal?.aborted) return pending.get(id).promise;
    const promise = loader().then(data => { signal?.throwIfAborted();memory[id] = { at: Date.now(), data }; persist(); return data; }).finally(() => {if(pending.get(id)?.promise===promise)pending.delete(id)});
    pending.set(id, {promise,signal}); return promise;
  }
  const apiURL = (path, params) => 'https://api.twelvedata.com/' + path + '?' + new URLSearchParams({ ...params, apikey: s.key });
  async function quote(symbol, options = {}) {
    if (!s.key) throw Error('Ajoute ta clé Twelve Data dans Réglages pour afficher les cours.');
    return cached('quote:'+symbol, 15*60000, async () => normalizeQuote(await getJSON(apiURL('quote', {symbol, exchange:'NASDAQ'}),options), symbol), options.signal, options.force, options.onStatus);
  }
  async function history(symbol, kind = 'daily', options = {}) {
    if (!s.key) throw Error('La courbe nécessite ta clé Twelve Data.');
    const params = kind === 'intraday' ? { interval:'5min', outputsize:'78', adjust:'none' } : kind === 'max' ? { interval:'1month', outputsize:'5000', adjust:'splits' } : kind === 'raw' ? { interval:'1day', outputsize:'3000', adjust:'none' } : { interval:'1day', outputsize:'1500', adjust:'splits' };
    return cached('history:'+symbol+':'+kind, kind === 'intraday' ? 15*60000 : DAY, async () => {
      const rows = normalizeHistory(await getJSON(apiURL('time_series', {symbol, exchange:'NASDAQ', ...params}),options), symbol, params.adjust);
      if (!rows.length) throw Error('Aucun historique disponible pour cette période avec cette source.');
      return rows;
    }, options.signal, options.force, options.onStatus);
  }
  root.MPMarket = { ...pure, request, quote, history, peek: symbol => memory['quote:'+symbol]?.data || null };
})(globalThis);
