function safeError(error) {
  let message = String(error?.message || error);
  for (const key of [s.key, s.fmpKey, s.fhKey]) if (key) { message = message.split(key).join('[masqué]'); message = message.split(encodeURIComponent(key)).join('[masqué]'); }
  return message.replace(/(apikey|token)=([^&\s]+)/gi, '$1=[masqué]').slice(0, 250);
}
async function getJSON(url) {
  if (new URL(url, location.href).hostname === 'api.twelvedata.com') return MPMarket.request(url, () => fetchJSON(url));
  return fetchJSON(url);
}
async function fetchJSON(url) {
  let response;
  try { response = await fetch(url, { signal: AbortSignal.timeout(20000), cache: 'no-store', referrerPolicy: 'no-referrer' }); }
  catch { throw Error('Connexion impossible. Vérifie le réseau puis réessaie.'); }
  if (response.status === 401 || response.status === 403) throw Error('Accès refusé. Vérifie ta clé dans Réglages.');
  if (response.status === 402) throw Error('Cette source demande un abonnement. Aucun abonnement n’a été souscrit.');
  if (response.status === 429) throw Object.assign(Error('Limite de requêtes atteinte. Réessaie dans quelques minutes.'), {quota:true});
  if (!response.ok) throw Error('Source momentanément indisponible (HTTP ' + response.status + ').');
  let data; try { data = await response.json(); } catch { throw Error('Réponse de la source illisible.'); }
  if (data.error || data.status === 'error') throw Object.assign(Error(Number(data.code) === 429 ? 'Quota atteint. Les données en cache sont conservées.' : 'La source ne fournit pas ces données avec ta clé. Vérifie le symbole et les accès de l’offre gratuite.'), {quota:Number(data.code) === 429});
  return data;
}
