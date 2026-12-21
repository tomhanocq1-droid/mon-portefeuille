/* 10-Q exact durations only. Compare like periods, never mix year-to-date with a single quarter. */
import M from '../core.js';
const days=(b,a)=>(Date.parse(b)-Date.parse(a))/86400000;
const tags={
  sales:['RevenueFromContractWithCustomerExcludingAssessedTax','RevenueFromContractWithCustomerIncludingAssessedTax','Revenues','SalesRevenueNet'],
  income:['NetIncomeLoss'],operating:['OperatingIncomeLoss'],cash:['NetCashProvidedByUsedInOperatingActivities'],capex:['PaymentsToAcquirePropertyPlantAndEquipment']
};
export function interim(payload,now=new Date()){
  const data=payload?.facts?.['us-gaap'],limit=now.toISOString().slice(0,10);
  if(!data)return null;
  const facts=Object.fromEntries(Object.entries(tags).map(([field,concepts])=>[field,concepts.flatMap((tag,order)=>
    (data[tag]?.units?.USD||[]).filter(f=>['10-Q','10-Q/A'].includes(f.form)&&Number.isFinite(f.val)&&
      f.start&&f.end&&f.filed&&f.end<=f.filed&&f.filed<=limit&&days(f.end,f.start)>=76&&days(f.end,f.start)<=290)
      .map(f=>({...f,order}))).sort((a,b)=>b.end.localeCompare(a.end)||b.filed.localeCompare(a.filed)||a.order-b.order)]));
  const recent=facts.sales.find(f=>days(f.end,f.start)<=100);
  if(!recent||days(limit,recent.end)>550)return null;
  const previous=facts.sales.find(f=>days(f.end,f.start)<=100&&days(recent.end,f.end)>=345&&days(recent.end,f.end)<=385&&Math.abs(days(recent.end,recent.start)-days(f.end,f.start))<=7);
  function number(field,p){
    const same=facts[field].filter(f=>f.start===p.start&&f.end===p.end),first=same[0];
    return !first||same.some(x=>x.order===first.order&&x.filed===first.filed&&x.val!==first.val)?null:first.val;
  }
  function calculate(p){
    if(!p)return null;
    const sales=number('sales',p),income=number('income',p),op=number('operating',p);
    const cash=number('cash',p),capex=number('capex',p);
    return {start:p.start,end:p.end,sales,income,margin:sales>0&&Number.isFinite(op)?op/sales:null,
      fcf:Number.isFinite(cash)&&Number.isFinite(capex)&&capex>=0?cash-capex:null};
  }
  const current=calculate(recent),prior=calculate(previous);
  if(!(current.sales>0))return null;
  return publicQuarter({end:recent.end,filed:recent.filed,current,prior},limit);
}
// Rebuild all visible fields from validated SEC facts, including the comparison text.
export function publicQuarter(q,limit){
  if(!M.validDate(q?.end)||!M.validDate(q.filed)||q.end>q.filed||q.filed>limit)return null;
  const period=p=>{
    if(!M.validDate(p?.start)||!M.validDate(p.end)||days(p.end,p.start)<76||days(p.end,p.start)>100)return null;
    const value=k=>Number.isFinite(p[k])?p[k]:null;
    return {start:p.start,end:p.end,sales:value('sales'),income:value('income'),margin:value('margin'),fcf:value('fcf')};
  };
  const current=period(q.current);
  if(!current||current.end!==q.end||!(current.sales>0))return null;
  let prior=period(q.prior);
  if(prior&&(days(q.end,prior.end)<345||days(q.end,prior.end)>385||
      Math.abs(days(current.end,current.start)-days(prior.end,prior.start))>7))prior=null;
  const fmt=n=>n.toLocaleString('fr-FR',{maximumFractionDigits:1,signDisplay:'exceptZero'});
  const lines=[];
  if(prior){
    for(const [k,name] of [['sales','CA'],['income','Résultat net'],['fcf','FCF']]){
      if(prior[k]>0&&Number.isFinite(current[k]))lines.push(name+' '+fmt(100*(current[k]/prior[k]-1))+' %');
    }
    if([current.margin,prior.margin].every(Number.isFinite))lines.push('Marge opérationnelle '+fmt(100*(current.margin-prior.margin))+' pts');
  }
  return {end:q.end,filed:q.filed,current,prior,summary:lines.length?'Sur un an · '+lines.join(' · '):'Comparaison annuelle indisponible.'};
}
