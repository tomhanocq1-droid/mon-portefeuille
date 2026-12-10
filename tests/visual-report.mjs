import {access,readdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const dir=resolve(process.argv[2]||'test-results/comparaison');
const entries=[["accueil","Accueil"],["courbe","Évolution du portefeuille"],["explorer","Explorer"],["fiche","Aperçu de l’entreprise"],["etats","États financiers"],["criteres","Critères"],["valorisation","Valorisation"],["resultats","Résultats"],["favoris","Favoris"],["calendrier","Calendrier"],["operations","Opérations"],["reglages","Réglages"],["filtres","Filtres avancés"],["accueil-sombre","Accueil en mode sombre"],["explorer-sombre","Explorer en mode sombre"]];
const files=new Set(await readdir(dir));
const cards=[];
for(const [id,title] of entries){
  const before='avant-'+id+'-webkit.png',after='apres-'+id+'-webkit.png';
  await access(resolve(dir,after));
  const figure=(name,label)=>'<figure><figcaption>'+label+'</figcaption><a href="'+name+'"><img src="'+name+'" alt="'+title+' · '+label+'" width="402" height="874" loading="lazy"></a></figure>';
  cards.push('<section id="'+id+'"><h2>'+title+'</h2><div>'+ (files.has(before)?figure(before,'Avant · V4.1'):'')+figure(after,'Après · V5.0')+'</div></section>');
}
const gallery='<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Mon Portefeuille · Avant et après</title><style>*{box-sizing:border-box}body{max-width:920px;margin:auto;padding:20px;background:#f5f6f8;color:#111827;font:16px/1.45 system-ui}h1{letter-spacing:-.055em;font-size:clamp(28px,6vw,48px)}h2{font-size:22px;letter-spacing:-.04em}p,figcaption{color:#52647a}nav{display:flex;flex-wrap:wrap;gap:8px}nav a{background:white;border:1px solid #e5e7eb;border-radius:8px;padding:7px 10px;color:#1e50be;text-decoration:none}section{margin:32px 0;scroll-margin-top:12px}section>div{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}figure{margin:0}figcaption{font-size:13px;margin:6px 0}img{width:100%;height:auto;border-radius:12px;border:1px solid #e5e7eb;background:white}</style><main><h1>Mon Portefeuille</h1><p>Avant et après la V5.0 · WebKit, format iPhone 17 Pro. Les positions et les dates personnelles sont fictives. Les états financiers de Microsoft proviennent de la SEC. Touche une capture pour la voir en pleine résolution.</p><nav aria-label="Écrans">'+entries.map(([id,title])=>'<a href="#'+id+'">'+title+'</a>').join('')+'</nav>'+cards.join('')+'</main></html>';
await writeFile(resolve(dir,'index.html'),gallery);
console.log('Galerie complète : '+entries.length+' vues.');

