/* Scenario inputs remain in the existing DCF form. Only a personal reference price is new. */
(function() {
  const C=MPConvictions;
  let active=null, generation=0, selected='implied',writing=null;
  const percent=v=>MP.finite(v)?(100*v).toLocaleString('fr-FR',{maximumFractionDigits:2})+' %':'Indisponible';
  const labels={historical:'FCF historique · 5 ans',implied:'Croissance implicite',personal:'Croissance du scénario'};
  function reference(ctx,sec) {
    const manual=window.MPConvictionUI?.reference(sec);
    if (manual) {
      const price=Number(manual.raw);
      return {price:manual.raw.trim()&&price>0&&Number.isFinite(price)?price:null,currency:manual.currency,at:manual.updatedAt,source:'Saisie personnelle'};
    }
    const a=ctx.scenarios[ctx.scenario],q=ctx.quote;
    return q && q.symbol===sec.symbol&&MPV.quoteUsable(q,a.currency)?{price:q.price,currency:q.currency,at:q.at,source:'Twelve Data'}:null;
  }
  function capture(ctx) {
    const sec=C.instrument(ctx.row),f=C.financialSnapshot(sec,ctx.row,ctx.detail);
    return C.valuationSnapshot(sec,ctx.scenarios,ctx.scenario,reference(ctx,sec),ctx.threshold,f,Date.now(),ctx.quote);
  }
  function paint() {
    const box=document.getElementById('reverse-dcf');
    if (!box || !active) return;
    const ctx=active, sec=C.instrument(ctx.row),snap=capture(ctx),a=ctx.scenarios[ctx.scenario],ref=reference(ctx,sec);
    const personal=a.growth, implied=snap.reverseGrowth;
    const values={historical:snap.historicalGrowth,implied,personal};
    const max=Math.max(.01,...Object.values(values).filter(MP.finite).map(Math.abs));
    const input=box.querySelector('[name=reference]');
    const manual=window.MPConvictionUI?.reference(sec);
    if(document.activeElement!==input)input.value=manual?.raw??'';
    input.placeholder=ref?.source==='Twelve Data'?String(ref.price):'Saisir un cours';
    $('reverse-scenario').textContent='DCF inversé · '+C.scenarioLabels[ctx.scenario]+' · '+(a.confirmed?'personnel confirmé':'indicatif');
    $('reverse-unit').textContent=a.currency;
    $('reverse-reference').textContent=ref?.price>0?ref.price.toLocaleString('fr-FR',{maximumFractionDigits:4})+' '+ref.currency+' · '+ref.source+' · '+seenDate(ref.at):'Cours de référence indisponible. Tu peux saisir ton propre cours.';
    $('reverse-live').hidden=!manual;
    $('reverse-live').textContent=ctx.quote?.symbol===sec.symbol&&MPV.quoteUsable(ctx.quote,a.currency)?'Utiliser le cours Twelve Data':'Effacer le cours manuel';
    $('reverse-growth').textContent=percent(implied);
    $('reverse-message').textContent=!MP.finite(implied)?snap.reverseReason:
      !MP.finite(personal)?'La croissance implicite reproduit ce cours avec les paramètres du scénario.':
      Math.abs(implied-personal)<1e-6?'Le cours de référence correspond à la croissance de ce scénario.':
      'Pour retrouver ce cours, le modèle exige une croissance '+(implied>personal?'supérieure':'inférieure')+' à celle du scénario.';
    for(const [key,v] of Object.entries(values)) {
      const b=box.querySelector('[data-series="'+key+'"]');
      b.setAttribute('aria-pressed',String(selected===key));
      b.querySelector('b').textContent=percent(v);
      const bar=b.querySelector('i');bar.style.width=(MP.finite(v)?Math.abs(v)/max*50:0)+'%';
      bar.style.left=(MP.finite(v)&&v<0?50-Math.abs(v)/max*50:50)+'%';
    }
    const details={historical:snap.historicalGrowth===null?'Historique comparable indisponible. La comparaison exige le même FCF après investissements corporels et le même exercice.':'CAGR sur cinq ans du FCF après investissements corporels. Exercice clos le '+snap.scenarios[snap.scenario].sourcePeriod+'.',
      implied:'Croissance annuelle constante qui ramène la valeur actualisée au cours choisi sur '+(a.years??'—')+' ans.',
      personal:a.confirmed?'Croissance du scénario personnel confirmé.':'Hypothèse de scénario indicative ou en brouillon.'};
    $('reverse-legend').textContent=details[selected];
    $('reverse-attach').disabled=writing===C.securityKey(sec);
  }
  function render(ctx) {
    active=ctx;
    const box=$('reverse-dcf');if(!box)return;
    if(!box.querySelector('#reverse-growth')) {
      selected='implied';
      box.innerHTML='<h3>Les attentes intégrées dans le cours</h3><small id="reverse-scenario"></small><strong id="reverse-growth" class="reverse-number"></strong><p id="reverse-message"></p><label>Cours de référence par action (<span id="reverse-unit"></span>)<input name="reference" type="number" step="any" min="0" inputmode="decimal"></label><small id="reverse-reference"></small><button type="button" class="text-button" id="reverse-live">Utiliser le cours Twelve Data</button><div class="reverse-chart" role="group" aria-label="Comparaison des croissances">'+Object.entries(labels).map(([k,v])=>'<button data-series="'+k+'"><span>'+v+'</span><b></b><span class="reverse-track" aria-hidden="true"><i></i></span></button>').join('')+'</div><small id="reverse-legend"></small><button class="secondary wide" id="reverse-attach">Rattacher la valorisation à ma thèse</button><details><summary>Comment lire ce calcul</summary><p>Le flux initial, la durée, le taux et les actions viennent du scénario ci-dessus. La dette nette intervient une fois en FCFF. Le calcul cherche la croissance qui reproduit ton cours. Il dépend des hypothèses retenues.</p></details><p role="status" id="reverse-error"></p>';
      box.querySelector('[name=reference]').oninput=e=>setReference(e.target.value);
      $('reverse-live').onclick=()=>setReference(null);
      box.querySelector('.reverse-chart').onclick=e=>{const key=e.target.closest('[data-series]')?.dataset.series;if(key){selected=key;paint();}};
      $('reverse-attach').onclick=()=>window.MPConvictionUI.fromCompany(active,true);
    }
    paint();
  }
  async function setReference(raw) {
    const token=++generation,ctx=active,sec=C.instrument(ctx.row);
    writing=C.securityKey(sec);
    $('reverse-attach').disabled=true;
    try {
      await window.MPConvictionUI.setReference(sec,raw,ctx.scenarios[ctx.scenario].currency);
      if(token===generation){writing=null;if(active?.row.symbol===sec.symbol&&$('reverse-error')){$('reverse-error').textContent='';paint();}}
    } catch { if(token===generation&&$('reverse-error'))$('reverse-error').textContent='Impossible de conserver ce cours. Réessaie avant de le rattacher.'; }
  }
  window.MPReverseView={render,capture};
})();
