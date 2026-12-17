/* Local observations only. No requests, storage, DOM or personal portfolio amounts. */
(function(root){
  'use strict';
  const node=typeof module==='object'&&module.exports;
  const M=node?require('./core.js'):root.MP;
  const C=node?require('./convictions.js'):root.MPConvictions;
  const V=node?require('./valuation.js'):root.MPV;
  const DAY=86400000, GAP=.30, WINDOW=30;
  const groups=['opportunity','review','calendar','info'];
  const scopes=['held','follow','strategy'];
  const names={
    selectionUp:'Entrée dans ta sélection',selectionDown:'Sortie de ta sélection',
    target:'Cours passé sous la cible',safetyUp:'Marge de sécurité atteinte',safetyDown:'Marge de sécurité insuffisante',
    gap:'Écart de valorisation important',criterionUp:'Critère désormais validé',criterionDown:'Critère perdu',
    scoreUp:'Score de qualité en hausse',scoreDown:'Score de qualité en baisse',debt:'Dette nette / FCF en hausse',
    margin:'Marge en recul',growth:'Croissance en ralentissement',assumption:'Hypothèse à réévaluer',
    trigger:'Condition de réexamen atteinte',stale:'Comptes anciens',dcf:'DCF à actualiser',
    earnings:'Résultats à venir',accounts:'Nouveaux comptes annuels',review:'Thèse à revoir après publication',
    correction:'Chiffres du même exercice révisés',basis:'Comparaison suspendue'
  };
  const qualityKeys=Object.keys(C.metrics).filter(k=>Number.isInteger(C.metrics[k][3]));
  const empty=()=>({schemaVersion:1,checkedAt:null,baselines:[],events:[]});
  const iso=M.validDate, number=M.finite;
  const stamp=t=>Number.isSafeInteger(t)&&t>0&&t<8640000000000000;
  const optional=check=>x=>x===null||check(x);
  const str=x=>typeof x==='string'&&x.length<=1000;
  const id=x=>str(x)&&/^[\w.-]{1,100}$/.test(x);
  const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
  const code=x=>typeof x==='string'&&/^[A-Z]{3}$/.test(x);
  const security=s=>obj(s)&&s.mic==='XNAS'&&str(s.name)&&/^[A-Z0-9][A-Z0-9.-]{0,29}$/.test(s.symbol)&&Number.isSafeInteger(s.cik)&&s.cik>0;
  const validNumber=optional(number), validTime=optional(stamp);
  function validFinancial(f){
    return f===null||obj(f)&&iso(f.periodEnd)&&stamp(f.sourceAt)&&code(f.currency)&&Number.isInteger(f.methodVersion)&&
      typeof f.hasDetail==='boolean'&&typeof f.split==='boolean'&&obj(f.values)&&Object.keys(C.metrics).every(k=>validNumber(f.values[k]));
  }
  function validBaseline(b){
    return obj(b)&&security(b.security)&&stamp(b.at)&&scopes.includes(b.scope)&&optional(id)(b.version)&&validFinancial(b.financial)&&validFinancial(b.detail)&&
      validTime(b.reviewedAt)&&typeof b.expired==='boolean'&&typeof b.stale==='boolean'&&
      (b.price===null||obj(b.price)&&stamp(b.price.at)&&code(b.price.currency)&&number(b.price.value)&&b.price.value>0&&
        validNumber(b.price.target)&&validNumber(b.price.safety)&&validNumber(b.price.intrinsic)&&validNumber(b.price.threshold)&&validTime(b.price.reviewedAt))&&
      (b.earnings===null||obj(b.earnings)&&iso(b.earnings.date)&&str(b.earnings.source)&&str(b.earnings.hour)&&str(b.earnings.status));
  }
  function validEvent(e){
    return obj(e)&&id(e.id)&&str(e.key)&&security(e.security)&&Object.hasOwn(names,e.type)&&groups.includes(e.group)&&
      ['new','read','hidden'].includes(e.state)&&scopes.includes(e.scope)&&number(e.priority)&&stamp(e.createdAt)&&stamp(e.updatedAt)&&e.updatedAt>=e.createdAt&&
      (e.strategyVersion===undefined||id(e.strategyVersion))&&optional(id)(e.thesisId)&&optional(id)(e.version)&&str(e.strategy)&&str(e.source)&&str(e.text)&&str(e.threshold)&&str(e.unit)&&
      [e.from,e.to].every(v=>v===null||number(v)||str(v))&&validNumber(e.quality)&&validTime(e.fromAt)&&validTime(e.toAt)&&
      optional(iso)(e.fromPeriod)&&optional(iso)(e.toPeriod);
  }
  function validate(doc){
    if(!obj(doc)||doc.schemaVersion!==1||!validSelection(doc.selection)||!validTime(doc.checkedAt)||!Array.isArray(doc.baselines)||!doc.baselines.every(validBaseline)||
       !Array.isArray(doc.events)||!doc.events.every(validEvent)||new Set(doc.events.map(e=>e.id)).size!==doc.events.length||
       new Set(doc.events.map(e=>e.key)).size!==doc.events.length||
       new Set(doc.baselines.map(b=>C.securityKey(b.security))).size!==doc.baselines.length)throw Error('Historique du Radar illisible ou version inconnue.');
    return doc;
  }
  const format=(v,unit='')=>number(v)?(unit==='%'?100*v:v).toLocaleString('fr-FR',{maximumFractionDigits:2})+(unit?' '+unit:''):v??'Indisponible';
  const oldAccounts=(f,t)=>!!f&&t-Date.parse(f.periodEnd)>550*DAY;
  const sameBasis=(a,b)=>a.currency===b.currency&&a.methodVersion===b.methodVersion;
  const consecutive=(a,b)=>{const days=M.dayDistance(b.periodEnd,a.periodEnd);return days>=345&&days<=385;};
  function accounts(input,prior,now){
    const f=input.financial;
    if(!f||!C.sameSecurity(input.security,f.security)||!iso(f.periodEnd)||Date.parse(f.periodEnd)>now||
       !stamp(f.sourceAt)||f.sourceAt>now+300000||!code(f.currency)||!Number.isInteger(f.methodVersion))return prior;
    if(prior&&(f.periodEnd<prior.periodEnd||f.sourceAt<prior.sourceAt))return prior;
    const values=Object.fromEntries(Object.keys(C.metrics).map(k=>[k,number(f.values[k])?f.values[k]:null]));
    const out={periodEnd:f.periodEnd,sourceAt:f.sourceAt,methodVersion:f.methodVersion,currency:f.currency,
      hasDetail:!!f.hasDetail,split:!!input.split,values};
    // The catalogue can arrive ahead of the detail file. Never erase a detail from the same observation.
    if(prior&&prior.periodEnd===f.periodEnd&&prior.sourceAt===f.sourceAt&&sameBasis(prior,f)&&prior.hasDetail&&!f.hasDetail){
      for(const k of Object.keys(values))if(!qualityKeys.includes(k))values[k]=prior.values[k];
      out.hasDetail=true;
    }
    return out;
  }
  function observe(input,prior,now){
    const {security:sec,scope,quote:q,version:v}=input;
    const financial=accounts(input,prior?.financial||null,now);
    const lastDetail=prior?.detail;
    const detail=financial?.hasDetail?financial:lastDetail&&financial&&sameBasis(lastDetail,financial)&&
      financial.split===lastDetail.split&&(lastDetail.periodEnd===financial.periodEnd||consecutive(lastDetail,financial))?lastDetail:null;
    const a=input.central, reviewedAt=a?.confirmed&&stamp(a.reviewedAt)&&a.reviewedAt<=now?a.reviewedAt:null;
    const expired=!!reviewedAt&&now-reviewedAt>90*DAY;
    let price=prior?.price||null;
    const target=v?.content.target, threshold=v?.content.safety??input.threshold;
    if(q?.symbol===sec.symbol&&stamp(q.at)&&code(q.currency)&&V.quoteUsable(q,q.currency,now)&&
        (!price||q.at>=price.at)&&!input.split){
      const assessment=V.assessment([],a,q,threshold,now);
      const valid=assessment.valuation!==null;
      price={value:q.price,at:q.at,currency:q.currency,target:v?.content.currency===q.currency&&target>0?target:null,
        threshold:valid?threshold:null,safety:valid?assessment.safety:null,intrinsic:valid?assessment.intrinsic:null,
        reviewedAt:valid?reviewedAt:null};
    }
    if(input.split)price=null;
    const observation={security:sec,scope,at:prior?.at??now,version:v?.id??null,financial,detail,price,reviewedAt,expired,
      stale:oldAccounts(financial,now),earnings:input.earnings||null};
    // Checking a cache entry does not change the acquisition time of an observation.
    if(prior&&JSON.stringify(observation)===JSON.stringify(prior))return prior;
    return {...observation,at:now};
  }
  function quality(b){
    const f=b?.financial;
    if(!f||b.stale)return null;
    const checks=M.checks({values:qualityKeys.map(k=>f.values[k])});
    return checks.includes(null)?null:checks.filter(Boolean).length;
  }
  function priceChanges(before,after,emit){
    const a=before.price,b=after.price;
    if(!a||!b||a.currency!==b.currency||b.at<=a.at||before.version!==after.version)return;
    const info={fromAt:a.at,toAt:b.at,fromPeriod:null,toPeriod:null,source:'Twelve Data · cours Nasdaq',stamp:b.at};
    if(b.target!==null&&a.target===b.target&&a.value>=b.target&&b.value<b.target){
      emit('target','opportunity',a.value,b.value,b.currency,'Cible personnelle · '+format(b.target,b.currency),
        'Le dernier cours est passé sous le prix fixé dans ta thèse.',info);
    }
    if(!number(a.safety)||!number(b.safety)||a.intrinsic!==b.intrinsic||a.reviewedAt!==b.reviewedAt||a.threshold!==b.threshold)return;
    const reached=x=>x.safety+1e-12>=x.threshold;
    const data={...info,source:'Twelve Data · DCF central personnel confirmé'};
    if(reached(a)!==reached(b))emit(reached(b)?'safetyUp':'safetyDown',reached(b)?'opportunity':'review',a.safety,b.safety,'%',
      'Marge recherchée · '+format(b.threshold,'%'),'Le cours a franchi ton seuil pour une valeur estimée à '+format(b.intrinsic,b.currency)+' par action.',data);
    if(Math.abs(a.safety)<GAP&&Math.abs(b.safety)>=GAP)emit('gap',b.safety>0?'opportunity':'review',a.safety,b.safety,'%',
      'Écart absolu ≥ 30 %','Le cours s’écarte de ta valeur estimée. Un écart positif représente une décote selon ton scénario.',data);
  }
  function financialChanges(before,after,version,emit){
    const a=before.financial,b=after.financial;
    if(!a||!b)return;
    if(!before.stale&&after.stale&&a.periodEnd===b.periodEnd&&version){
      emit('stale','review',Math.floor((before.at-Date.parse(a.periodEnd))/DAY),Math.floor((after.at-Date.parse(b.periodEnd))/DAY),'jours',
        'Plus de 550 jours','La clôture est trop ancienne pour évaluer ta conviction.',{stamp:b.periodEnd,fromAt:before.at,toAt:after.at});
    }
    if(after.stale)return;
    const next=b.periodEnd>a.periodEnd;
    if(next)emit(version?'review':'accounts',version?'review':'info',a.periodEnd,b.periodEnd,'date','Nouvel exercice',
      version?'Un nouvel exercice est disponible. Tu peux reprendre les hypothèses de ta thèse.':'De nouveaux comptes annuels sont disponibles.',{stamp:b.periodEnd});
    if(!sameBasis(a,b)||a.split!==b.split||(next&&!consecutive(a,b))){
      emit('basis','info',a.currency+' · méthode '+a.methodVersion,b.currency+' · méthode '+b.methodVersion,'','Périmètre comparable requis',
        'Méthode, devise, base des actions ou durée entre exercices différente. Une nouvelle référence est établie.',{stamp:b.sourceAt});
      return;
    }
    if(!next&&b.sourceAt>a.sourceAt){
      const changed=Object.keys(C.metrics).filter(k=>number(a.values[k])&&number(b.values[k])&&a.values[k]!==b.values[k]);
      if(changed.length){
        const k=changed[0];
        emit('correction','info',a.values[k],b.values[k],C.metrics[k][2],'Même exercice',
          changed.map(key=>C.metrics[key][0]).join(', ')+'. Chiffres révisés par la source. La référence a été mise à jour.',{stamp:b.sourceAt});
      }
    }
    if(next&&!before.stale){
      const previous=M.checks({values:qualityKeys.map(k=>a.values[k])}),current=M.checks({values:qualityKeys.map(k=>b.values[k])});
      const oldScore=quality(before),newScore=quality(after);
      if(oldScore!==null&&newScore!==null&&oldScore!==newScore){
        const up=newScore>oldScore;
        emit(up?'scoreUp':'scoreDown',up?'opportunity':'review',oldScore,newScore,'/6','Six critères évalués',
          'Le nombre de critères financiers respectés a changé entre deux exercices comparables.');
      }
      qualityKeys.forEach((k,i)=>{
        const x=a.values[k],y=b.values[k];
        if(!number(x)||!number(y)||b.split&&k==='sharesChange')return;
        const [label,limit,op]=M.rules[i],unit=C.metrics[k][2];
        if(previous[i]!==current[i])emit(current[i]?'criterionUp':'criterionDown',current[i]?'opportunity':'review',x,y,unit,
          label+' '+(op==='le'?'≤':C.ops[op])+' '+format(limit,unit),label+' · '+C.metrics[k][1]+'.',{metric:k});
        if(k==='leverage'&&y-x>=1-1e-12)emit('debt','review',x,y,unit,'Hausse ≥ 1 ×','Le ratio dette nette sur FCF a augmenté. Le FCF peut aussi expliquer cette hausse.',{metric:k});
        if(['revenueGrowth','fcfGrowth','marginAverage'].includes(k)&&x-y>=.03-1e-12)
          emit(k==='marginAverage'?'margin':'growth','review',x,y,unit,'Recul ≥ 3 points',label+' · '+C.metrics[k][1]+'.',{metric:k});
      });
    }
    // Financial detail can arrive after the catalogue. Keep its own prior observation.
    const d0=before.detail,d1=after.detail;
    if(d0&&d1&&d1.periodEnd===b.periodEnd&&consecutive(d0,d1)&&sameBasis(d0,d1)&&d0.split===d1.split&&!oldAccounts(d0,before.at)){
      for(const k of ['operatingMargin','fcfMargin']){
        const x=d0.values[k],y=d1.values[k];
        if(number(x)&&number(y)&&x-y>=.03-1e-12)emit('margin','review',x,y,'%','Recul ≥ 3 points',
          C.metrics[k][0]+' · exercice annuel.',{metric:k,fromPeriod:d0.periodEnd,fromAt:d0.sourceAt});
      }
    }
    if(!version||before.version!==after.version)return;
    for(const rule of version.content.rules){
      if(rule.kind!=='financial')continue;
      const k=rule.metric,detail=!qualityKeys.includes(k);
      const prev=detail?before.detail:a,cur=detail?after.detail:b;
      if(!prev||!cur||!consecutive(prev,cur)||!sameBasis(prev,cur)||cur.periodEnd!==b.periodEnd||prev.split!==cur.split||
         (cur.split&&['dilution','sharesChange'].includes(k)))continue;
      const old=C.evaluate(rule,prev,before.at),fresh=C.evaluate(rule,cur,after.at),trigger=rule.role==='trigger';
      if(trigger?old.state!=='unmet'||fresh.state!=='met':old.state!=='met'||fresh.state!=='unmet')continue;
      const [label,period,unit]=C.metrics[k];
      const goal=C.ops[rule.op]+' '+format(rule.threshold,unit)+(rule.op==='between'?' et '+format(rule.upper,unit):'');
      emit(trigger?'trigger':'assumption','review',old.value,fresh.value,unit,label+' '+goal,
        label+' · '+period+'. '+(trigger?'Ta condition de réexamen est remplie.':'Ta limite personnelle a été franchie.'),
        {metric:rule.id,important:rule.importance==='high',fromAt:prev.sourceAt,fromPeriod:prev.periodEnd,source:'SEC EDGAR · thèse personnelle'});
    }
  }
  function scan(doc,items,now=Date.now(),today=M.localISO(new Date(now))){
    validate(doc);
    const previous=new Map(doc.baselines.map(b=>[C.securityKey(b.security),b])),baselines=[],added=[];
    const known=new Set(doc.events.map(e=>e.key)),seen=new Set();
    for(const input of items){
      if(!security(input.security)||!scopes.includes(input.scope))continue;
      const sec=input.security,key=C.securityKey(sec),before=previous.get(key);
      if(seen.has(key))continue;
      seen.add(key);
      const curr=observe(input,before,now),f=curr.financial,old=before?.financial;
      baselines.push(curr);
      const v=input.version,scope=input.scope;
      function emit(type,group,from,to,unit,threshold,text,meta={}){
        const unique=[key,type,meta.metric||'',meta.stamp??f?.periodEnd].join('|');
        if(known.has(unique))return;
        known.add(unique);
        const price=['target','safetyUp','safetyDown','gap'].includes(type);
        const priority=(scope==='held'?500:meta.important?400:price?300:scope==='follow'?200:100)+
          (meta.important?50:price?40:['trigger','assumption'].includes(type)?35:group==='review'?25:group==='opportunity'?20:group==='calendar'?15:0);
        added.push({...C.stamp(now),key:unique,type,group,scope,priority,security:sec,thesisId:input.thesisId||null,version:v?.id||null,
          strategy:['scoreUp','scoreDown','criterionUp','criterionDown'].includes(type)?'Quality Growth':v?v.content.strategy?.name||'Thèse personnelle':'Quality Growth',quality:quality(curr),state:'new',
          from,to,unit,threshold,text,source:meta.source||'SEC EDGAR · comptes annuels',
          fromPeriod:old?.periodEnd||null,toPeriod:f?.periodEnd||null,fromAt:old?.sourceAt||null,toAt:f?.sourceAt||null,
          ...Object.fromEntries(['fromPeriod','toPeriod','fromAt','toAt'].filter(k=>Object.hasOwn(meta,k)).map(k=>[k,meta[k]]))});
      }
      if(before&&before!==curr){
        financialChanges(before,curr,v,emit);
        priceChanges(before,curr,emit);
        if(!before.expired&&curr.expired&&curr.reviewedAt===before.reviewedAt)
          emit('dcf','review',Math.floor((before.at-curr.reviewedAt)/DAY),Math.floor((now-curr.reviewedAt)/DAY),'jours',
            'Confirmation de plus de 90 jours','Revois le scénario central avant de tirer une conclusion sur la marge de sécurité.',
            {stamp:curr.reviewedAt,source:'DCF personnel confirmé',fromAt:before.at,toAt:now,fromPeriod:null,toPeriod:null});
      }
      const date=curr.earnings,days=M.dayDistance(date?.date,today);
      // A scheduled date is a current fact, never evidence of a past crossing.
      if(date&&days!==null&&days>=0&&days<=WINDOW){
        const status=date.status==='confirmed'?'Date confirmée par ta source':date.status==='estimated'?'Date estimée':'Confirmation non fournie';
        const hour={bmo:'avant ouverture US',amc:'après clôture US',dmh:'pendant la séance US'}[date.hour]||'horaire inconnu';
        emit('earnings','calendar',before?.earnings?.date===date.date?null:before?.earnings?.date||null,date.date,'date','Dans les 30 prochains jours',status+' · '+hour+'.',
          {stamp:date.date,source:date.source,fromPeriod:null,toPeriod:null,fromAt:before?.at||null,toAt:now});
      }
    }
    return validate({...doc,schemaVersion:1,checkedAt:now,baselines,events:[...added,...doc.events]});
  }
  // A compact catalogue reference avoids a full financial history for each Nasdaq listing.
  function validSelection(d){
    if(d==null)return true;
    return obj(d)&&id(d.versionId)&&str(d.name)&&Number.isInteger(d.possible)&&d.possible>0&&d.possible<=80&&
      obj(d.rows)&&Object.entries(d.rows).every(([key,v])=>/^XNAS:[A-Z0-9.-]{1,30}:[0-9]+$/.test(key)&&
        Array.isArray(v)&&v.length===8&&iso(v[0])&&stamp(v[1])&&Number.isInteger(v[2])&&code(v[3])&&
        validTime(v[4])&&validTime(v[5])&&Number.isInteger(v[6])&&v[6]>=0&&v[6]<=d.possible&&typeof v[7]==='boolean');
  }
  function updateSelection(doc,profile,observations,now=Date.now()){
    if(!profile)return doc.selection?{...doc,selection:null}:doc;
    const {name,versionId,possible}=profile,prior=doc.selection;
    const old=prior?.versionId===versionId&&prior.possible===possible?prior.rows:{};
    const rows={},events=[],keys=new Set(doc.events.map(e=>e.key));
    for(const o of observations){
      const {security:sec,scope,periodEnd,sourceAt,methodVersion,currency,quoteAt,reviewedAt,result}=o;
      if(!security(sec)||!iso(periodEnd)||!stamp(sourceAt)||sourceAt>now+300000||!code(currency)||
        !Number.isInteger(methodVersion)||result.missing||o.split||!validTime(quoteAt)||!validTime(reviewedAt))continue;
      const key=C.securityKey(sec),a=old[key];
      const b=[periodEnd,sourceAt,methodVersion,currency,quoteAt,reviewedAt,result.points,result.match];
      if(a&&(a[0]>periodEnd||a[1]>sourceAt||a[4]&&quoteAt&&a[4]>quoteAt)){rows[key]=a;continue;}
      rows[key]=b;
      if(!a||a[2]!==methodVersion||a[3]!==currency||a[5]!==reviewedAt||a[7]===result.match)continue;
      const nextPeriod=consecutive({periodEnd:a[0]},{periodEnd});
      const nextPrice=periodEnd===a[0]&&sourceAt===a[1]&&a[4]&&quoteAt>a[4];
      if(!nextPeriod&&!nextPrice)continue;
      const type=result.match?'selectionUp':'selectionDown';
      const unique=[key,type,versionId,periodEnd,quoteAt||''].join('|');
      if(keys.has(unique))continue;
      keys.add(unique);
      events.push({...C.stamp(now),key:unique,type,group:result.match?'opportunity':'review',scope,
        priority:scope==='held'?525:scope==='follow'?225:125,security:sec,thesisId:null,version:null,
        strategy:name,strategyVersion:versionId,quality:null,state:'new',from:a[6],to:result.points,unit:'pts',
        threshold:name+' · '+possible+' points possibles',
        text:result.match?'Les règles de sélection sont désormais remplies.':'La société ne remplit plus les règles de sélection.',
        source:quoteAt?'SEC EDGAR · Twelve Data'+(reviewedAt?' · DCF personnel':''):'SEC EDGAR · comptes annuels',
        fromPeriod:nextPeriod?a[0]:null,toPeriod:nextPeriod?periodEnd:null,
        fromAt:nextPeriod?a[1]:a[4],toAt:nextPeriod?sourceAt:quoteAt});
    }
    return validate({...doc,events:[...events,...doc.events],selection:{versionId,name,possible,rows}});
  }
  function mark(doc,id,state,at=Date.now()){
    return validate({...doc,events:doc.events.map(e=>e.id===id?{...e,state,updatedAt:Math.max(at,e.updatedAt)}:e)});
  }
  function recent(doc,today=M.localISO(),now=Date.now()){
    const upcoming=new Map(doc.baselines.map(b=>[C.securityKey(b.security),b.earnings?.date]));
    return doc.events.filter(e=>e.state!=='hidden'&&(e.type==='earnings'?
      e.to>=today&&upcoming.get(C.securityKey(e.security))===e.to:now-e.createdAt<=WINDOW*DAY))
      .sort((a,b)=>Number(b.state==='new')-Number(a.state==='new')||b.priority-a.priority||b.createdAt-a.createdAt);
  }
  const api={empty,validate,scan,updateSelection,mark,recent,format,names,quality};
  if(node)module.exports=api;else root.MPRadar=api;
})(globalThis);
