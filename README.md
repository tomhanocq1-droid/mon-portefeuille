# Mon Portefeuille · V7.0

**Découverte** présente le dernier rapport de recherche, sa date, la couverture du catalogue et les risques. Il peut aussi expliquer pourquoi aucun dossier n’a été retenu. **Surveillance** regroupe les sociétés déjà sélectionnées. **Historique** conserve les rapports par date et **Calendrier** présente les événements connus.

Pour revoir ton portefeuille, touche la roue dentée puis **Mon portefeuille**. Les opérations, les imports DEGIRO et les outils d’analyse restent accessibles. Les données privées restent sur ton appareil. Aucun achat ni ordre automatique.

[Comprendre la recherche, la notation et les limites](docs/RECHERCHE-V7.md) · [Audit initial et conditions des sources](docs/AUDIT-V7.md)

Pour vérifier la génération sans modifier les archives, exécuter `node scripts/discover.mjs --verify` avec un catalogue SEC à jour. Pour vérifier le parcours mobile avec Playwright installé, utiliser `node tests/discovery-browser.mjs` puis `BROWSER_ENGINE=webkit node tests/discovery-browser.mjs`.

## Espace personnel

Dans **Explorer**, touche **Stratégie active** pour choisir Quality Growth, Value ou Dividendes, adapter un modèle ou créer tes propres critères. La fiche de chaque société détaille la note. Les nouvelles thèses conservent les règles qui ont guidé ton analyse. [Utiliser les stratégies](docs/STRATEGIES-V6.2.md)

Dans **Radar**, retrouve les changements de tes hypothèses, les seuils de valorisation franchis et les publications connues. [Comprendre le Radar et ses limites](docs/RADAR-V6.1.md)

Dans **Explorer**, ouvre une entreprise et touche **Créer ma thèse** pour noter pourquoi tu la suis. L’espace **Convictions** réunit tes thèses et tes favoris. Chaque révision conserve les chiffres et les hypothèses que tu connaissais à cette date. Dans **Valorisation**, le DCF inversé indique la croissance des flux nécessaire pour retrouver le cours choisi.

L’accueil conserve le portefeuille et sa courbe en euros. Le calendrier affiche les prochaines publications connues.

[Utiliser les convictions et le DCF inversé](docs/CONVICTIONS-V6.md) · [Navigation et design de la V5](docs/INTERFACE-V5.md) · [Conventions de valorisation](docs/VALORISATION.md)

PWA personnelle en français, hébergée sur GitHub Pages. Aucun compte DEGIRO connecté, aucune donnée privée transmise au dépôt. L’application fonctionne sans dépendance JavaScript distante.

## Autres fonctionnalités

- Screener Nasdaq alimenté par les fichiers publics SEC, sans clé FMP.
- Tri par score, filtres 5/6 et 6/6, recherche, favoris et détails annuels.
- Calendrier mensuel Finnhub, filtres portefeuille/favoris/marché, compte à rebours et cache de six heures.
- Interface mobile et navigation à icônes SVG.
- Validation des opérations/restaurations et protection du stockage local.

## Données SEC

Le workflow **Données publiques SEC** traite jusqu’à 250 titres par collecte quotidienne. Lors de la publication d’une modification des scripts de collecte, un premier lot limité à 40 titres est traité sur la branche principale. Un premier parcours d’environ 3 400 titres prend environ deux semaines à ce rythme ; les données non calculables restent signalées. Il parcourt d’abord les titres non traités, puis les données les plus anciennes après sept jours. La liste provient de Nasdaq Trader ; ETF, instruments de test, warrants, droits, unités, préférentielles et obligations sont exclus. Un titre sans rapprochement SEC reste visible comme indisponible.

Le rythme est inférieur à deux requêtes par seconde ; les refus 403/429 arrêtent la collecte sans publier de résultat incomplet. Les fichiers contiennent seulement des données financières d’entreprises et leur provenance. L’archive globale SEC est aussi disponible, mais son téléchargement complet quotidien serait disproportionné pour cette application ; les requêtes Company Facts par lots sont retenues.

La SEC exige un User-Agent identifié. Le workflow utilise le secret optionnel `SEC_USER_AGENT`, ou le contact déjà présent dans l’historique Git du dépôt (hors adresses de robots). Cette adresse ne figure pas dans les JSON ni dans les journaux du script. Le secret permet de remplacer ce contact sans modifier le code. Aucune clé SEC n’est nécessaire.

Sur le domaine de production, la PWA charge ces JSON publics depuis la branche `main` via GitHub Raw : les mises à jour restent visibles même lorsque les commits automatiques ne déclenchent pas de build Pages. En local, elle lit `data/sec/`. Les données restent disponibles hors ligne après chargement via le service worker ; leur date est toujours visible.

Le dépôt doit rester **public** pour ce mode zéro abonnement : les workflows ne s’exécutent pas sur un dépôt privé. Les runners GitHub standards sont gratuits sur un dépôt public selon la [documentation GitHub](https://docs.github.com/en/billing/concepts/product-billing/github-actions). Aucun runner payant ni service tiers payant n’est utilisé. Les captures de diagnostic sont conservées 14 jours, les comparaisons avant/après 30 jours. Une sélection durable est intégrée à la documentation.

La collecte planifiée ne commence sur la branche principale qu’après fusion. GitHub peut retarder une tâche planifiée ou désactiver les tâches d’un dépôt public inactif ; le catalogue affiche sa date et signale un retard. Le workflow peut aussi être lancé manuellement depuis Actions.

## Développement et tests

Node.js 22 ou supérieur :

```sh
npm ci
npm test
npx playwright install chromium webkit
npm run test:browser
BROWSER_ENGINE=webkit npm run test:browser
node tests/convictions-browser.mjs
BROWSER_ENGINE=webkit node tests/convictions-browser.mjs
node tests/radar-browser.mjs
BROWSER_ENGINE=webkit node tests/radar-browser.mjs
node tests/strategy-browser.mjs
BROWSER_ENGINE=webkit node tests/strategy-browser.mjs
npm run preview
```

Les exemples synthétiques sont limités aux tests. Les captures comparatives portent la mention « DÉMONSTRATION » et utilisent le catalogue SEC public. Ne pas placer d’export DEGIRO, de sauvegarde personnelle ou de clé dans le dépôt.

## Documentation

- [Conventions de calcul](docs/CALCULS.md)
- [Audit, conservation des données et limites](docs/AUDIT.md)
- [Faisabilité de l’historique DEGIRO](docs/HISTORIQUE.md)

La mise à jour conserve l’origine de la PWA et `mp-v1`. Ne pas supprimer les données Safari ni réinstaller la PWA pour effectuer une mise à jour.
