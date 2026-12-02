function safeError(error) {
  let message = String(error?.message || error);
  for (const key of [s.key, s.fmpKey, s.fhKey]) if (key) { message = message.split(key).join('[masqué]'); message = message.split(encodeURIComponent(key)).join('[masqué]'); }
  return message.replace(/(apikey|token)=([^&\s]+)/gi, '$1=[masqué]').slice(0, 250);
}
async function getJSON(url) {
  let response;
  try { response = await fetch(url, { signal: AbortSignal.timeout(20000), cache: 'no-store', referrerPolicy: 'no-referrer' }); }
  catch { throw Error('Connexion impossible. Vérifie le réseau puis réessaie.'); }
  if (response.status === 401 || response.status === 403) throw Error('Accès refusé. Vérifie ta clé dans Réglages.');
  if (response.status === 402) throw Error('Cette source demande un abonnement. Aucun abonnement n’a été souscrit.');
  if (response.status === 429) throw Error('Limite de requêtes atteinte. Réessaie dans quelques minutes.');
  if (!response.ok) throw Error('Source momentanément indisponible (HTTP ' + response.status + ').');
  let data; try { data = await response.json(); } catch { throw Error('Réponse de la source illisible.'); }
  if (data.error || data.status === 'error') throw Error('La source ne peut pas fournir ces données. Vérifie ta clé et les symboles.');
  return data;
}
