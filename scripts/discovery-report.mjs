// Public facts only. Never copy a provider payload, portfolio or user profile into a report.
import M from '../core.js';
import D from '../discovery.js';
const pct=n=>(100*n).toLocaleString('fr-FR',{maximumFractionDigits:1})+' %';
const positive=n=>M.finite(n)&&n>0;
const fields=['revenue','netIncome','ebit','fcf','margin','operatingMargin','netMargin','roce','netDebt','eps','outstanding','ebitda','preferredEquity','noncontrolling'];
const compact=a=>({end:a.end,start:a.start,...Object.fromEntries(fields.map(k=>[k,M.finite(a[k])?a[k]:null]))});
const descriptions={
  Quality:'Le ROCE, les marges et la dette passent les seuils historiques. Les bénéfices et le FCF sont positifs sur trois exercices.',
  Growth:'Les ventes et le FCF progressent de plus de 10 % par an sur cinq ans. Les ventes et le bénéfice ont aussi augmenté au dernier exercice.',
  Turnaround:'La marge opérationnelle et le FCF se redressent deux années de suite. Le bénéfice progresse et la dette nette recule.',
  Value:'Le cours satisfait les trois conditions de valorisation et la dette reste sous le seuil retenu.'
};
export function buildReport({row,detail:d,rank},at){
  const [a,b]=d.annual, [sales,fcf,roce,debt,dilution,margin]=row.values;
  const {category,score,breakdown}=rank.choice;
  const strengths=[],risks=[],review=[];
  if(rank.checks[0])strengths.push('Ventes en croissance de '+pct(sales)+' par an sur cinq ans.');
  if(rank.checks[1])strengths.push('FCF en progression de '+pct(fcf)+' par an sur cinq ans.');
  if(rank.checks[2])strengths.push('ROCE moyen de '+pct(roce)+' sur cinq exercices.');
  if(rank.checks[5])strengths.push('Marge de FCF moyenne de '+pct(margin)+' sur cinq exercices.');
  if(a.operatingMargin>b.operatingMargin&&[a.operatingMargin,b.operatingMargin].every(M.finite))strengths.push('Marge opérationnelle en hausse de '+pct(a.operatingMargin-b.operatingMargin).replace(' %',' points')+'.');
  if(positive(a.fcf)&&positive(b.fcf)&&a.fcf>b.fcf)strengths.push('Le FCF annuel progresse de '+pct(a.fcf/b.fcf-1)+'.');
  if(positive(a.netIncome)&&positive(b.netIncome)&&a.netIncome>b.netIncome)strengths.push('Hausse du bénéfice annuel de '+pct(a.netIncome/b.netIncome-1)+'.');
  if(rank.checks[3])strengths.push('Dette nette inférieure à trois années de FCF.');
  if(!M.finite(debt))risks.push('La dette nette rapportée au FCF reste indéterminée.');
  else if(debt>=3)risks.push('La dette nette atteint au moins trois années de FCF.');
  else if(M.finite(b.netDebt)&&M.finite(a.netDebt)&&a.netDebt>b.netDebt)risks.push('La dette nette a augmenté au dernier exercice.');
  if(positive(dilution))risks.push('Le nombre moyen d’actions a progressé de '+pct(dilution)+' en cinq ans.');
  if(a.fcf<b.fcf&&positive(b.fcf))risks.push('Le FCF recule au dernier exercice.');
  if(M.finite(a.margin)&&M.finite(b.margin)&&a.margin<b.margin)risks.push('La marge de FCF recule sur un an.');
  if(M.finite(a.netIncome)&&a.netIncome<=0)risks.push('Le résultat net annuel reste négatif ou nul.');
  if(at-Date.parse(a.end)>365*86400000)risks.push('La dernière clôture annuelle date de plus d’un an. Vérifier les publications intermédiaires.');
  if(rank.checks[6]===null)risks.push('Le prix payé reste à évaluer. Aucun cours ni DCF personnel confirmé dans ce rapport public.');
  risks.push('La valeur simulée varie avec la croissance du FCF et le taux d’actualisation.');
  if(category==='Growth')review.push('Réexaminer le dossier si la croissance annualisée des ventes ou du FCF tombe à 10 % ou moins.');
  if(category==='Turnaround')review.push('Vérifier si la marge opérationnelle ou le FCF cessent de progresser.');
  if(category==='Quality')review.push('Vérifier si le ROCE moyen tombe à 15 % ou moins.');
  review.push('Revoir la capacité de financement si le FCF devient négatif ou nul ou si la dette nette atteint trois années de FCF.');
  const adobe=row.cik===796343&&a.end==='2025-11-28'&&a.inputs?.revenue?.accession==='0000796343-26-000003';
  // Filing-specific editorial notes. Never apply a note to another issuer, statement or concept.
  const pcty=row.cik===1591698&&a.end==='2026-06-30'&&a.inputs?.revenue?.accession==='0001591698-26-000069'&&
    a.inputs.revenue.tag==='RevenueFromContractWithCustomerExcludingAssessedTax'&&a.revenue===1651362000&&a.fcf===497100000;
  const notes=pcty?{scope:'Les ventes excluent les intérêts sur les fonds des clients. Le FCF déduit les investissements corporels. Les 69,3 M$ de dépenses de logiciels internes immobilisées restent à déduire pour une analyse élargie.'}:{};
  const business=adobe?'Adobe développe des logiciels de création, de gestion de documents et de personnalisation des expériences numériques.':pcty?'Paylocity propose aux entreprises des logiciels en ligne de paie, de ressources humaines, de finance et de gestion informatique.':null;
  const sources=new Map();
  for(const period of d.annual.slice(0,6))for(const item of Object.values(period?.inputs||{})){
    if(/^\d{10}-\d{2}-\d{6}$/.test(item?.accession)&&M.validDate(item.filed)&&['10-K','10-K/A','20-F','20-F/A','40-F','40-F/A'].includes(item.form))sources.set(item.accession,{accession:item.accession,filed:item.filed,form:item.form});
  }
  return {symbol:row.symbol,name:(d.issuerName||row.name.split(' - ')[0]).slice(0,120),cik:row.cik,exchange:'XNAS',
    business,...notes,industry:d.profile?.industry||null,sector:d.profile?.sector||null,currency:'USD',periodEnd:a.end,collectedAt:d.updatedAt,method:D.method,
    category,score,reason:descriptions[category],families:rank.families.map(x=>x.category),factors:rank.factors,breakdown,weights:D.weights[category],
    checks:rank.checks,numbers:row.values,reference:null,annual:d.annual.slice(0,3).map(compact),scenarios:D.scenarios(d,at),
    strengths:strengths.slice(0,3),risks:risks.slice(0,3),review,sources:[...sources.values()].sort((x,y)=>y.filed.localeCompare(x.filed))};
}
