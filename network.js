function safeError(error) {
  if(error?.name==='AbortError')return 'Chargement interrompu. Tu peux réessayer.';
  let message = String(error?.message || error);
  for (const key of [s.key, s.fmpKey, s.fhKey]) if (key) { message = message.split(key).join('[masqué]'); message = message.split(encodeURIComponent(key)).join('[masqué]'); }
  return message.replace(/(apikey|token)=([^&\s]+)/gi, '$1=[masqué]').slice(0, 250);
}
async function getJSON(url, options = {}) {
  if (new URL(url, location.href).hostname === 'api.twelvedata.com') return MPMarket.request(url, signal => fetchJSON(url, {signal}), options);
  return fetchJSON(url, options);
}
// Keep provider text (which may echo the request) out of local reports.
function quoteSourceError(code, message = '') {
  let reason = 'source', text = 'La source est momentanément indisponible.';
  if (code === 401) { reason = 'auth'; text = 'Clé refusée. Vérifie ta clé dans Réglages.'; }
  else if (code === 402 || code === 403) { reason = 'access'; text = 'Cette donnée est inaccessible avec les droits de ta clé.'; }
  else if (code === 429) { reason = 'quota'; text = 'Limite de requêtes atteinte. Réessaie plus tard.'; }
  else if (code === 400 && /symbol|ticker/i.test(message)) { reason = 'symbol'; text = 'La source ne reconnaît pas le symbole demandé.'; }
  else if (code === 404) { reason = 'price'; text = 'La source ne trouve aucune donnée pour cette demande.'; }
  return Object.assign(Error(text), {reason, quota: reason === 'quota'});
}
async function fetchJSON(url, {signal} = {}) {
  const controller = new AbortController(), cancel=()=>controller.abort(signal.reason);
  if(signal?.aborted)cancel();else signal?.addEventListener('abort',cancel,{once:true});
  const timer=setTimeout(()=>controller.abort(Object.assign(Error('La source met trop de temps à répondre. Réessaie.'),{name:'TimeoutError'})),20000);
  try {
    let response;
    try { response = await fetch(url, {signal: controller.signal, cache: 'no-store', referrerPolicy: 'no-referrer'}); }
    catch { if(controller.signal.aborted)throw controller.signal.reason;throw Object.assign(Error('Connexion impossible. Vérifie le réseau puis réessaie.'),{reason:'network'}); }
    let data;
    try { data = await response.json(); } catch { if(controller.signal.aborted)throw controller.signal.reason; }
    if (!response.ok) throw quoteSourceError(response.status, data?.message);
    if (!data || typeof data !== 'object') throw Error('Réponse de la source illisible.');
    if (data.error || data.status === 'error') throw quoteSourceError(Number(data.code), data.message);
    return data;
  } finally {clearTimeout(timer);signal?.removeEventListener('abort',cancel);}
}
