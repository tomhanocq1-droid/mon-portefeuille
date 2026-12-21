/* Recovery and updates never modify portfolio storage. Loaded before application modules. */
(function () {
  let registration;
  function notice(message) {
    let panel=document.getElementById('app-update');
    if(!panel){panel=document.createElement('aside');panel.id='app-update';panel.className='app-update';panel.setAttribute('role','status');document.body.append(panel)}
    panel.replaceChildren();const text=document.createElement('span');text.textContent=message;
    const button=document.createElement('button');button.textContent='Recharger l’application';
    button.onclick=async()=>{button.disabled=true;try{await Promise.race([registration?.update(),new Promise(resolve=>setTimeout(resolve,3000))])}catch{/* offline cache remains available */}location.reload()};
    panel.append(text,button);
  }
  // An unavailable module must leave a readable recovery action, never inert navigation alone.
  document.addEventListener('DOMContentLoaded',()=>{if(!window.MPDiscoveryUI||!window.MPStrategyUI||!window.MPRadarView||!window.MPConvictionUI||!window.MPCompany||typeof window.refresh!=='function'||typeof window.visitPage!=='function'||!document.getElementById('refresh-detail')?.onclick)notice('Le chargement est incomplet. Recharge l’application ; tes données locales sont conservées.')});
  if('serviceWorker' in navigator && location.protocol==='https:') {
    const controlled=!!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange',()=>{if(controlled)notice('Une mise à jour est prête. Enregistre tes saisies avant de recharger.')});
    navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(value=>{registration=value}).catch(()=>{});
  }
})();
