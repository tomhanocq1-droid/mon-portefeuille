# V4.1 — premier lot de fiabilité

## Corrections livrées

- **Accueil et cours** : progression visible, annulation immédiate, délais bornés, arrêt après quota 429, rotation des portefeuilles de plus de huit titres. Le total est recalculé après chaque cotation complète et conversion en euros. Un historique complet n'est ajouté qu'après réussite du cycle.
- **Navigation et cache** : les requêtes des fiches fermées sont annulées ; une réponse tardive ne remplace pas la fiche suivante. Les ressources PWA sont versionnées. Un cache public saturé ne rend plus une réponse SEC valide inutilisable. Une récupération non destructive est proposée si un module manque.
- **DCF** : champ vide distinct de zéro ; sensibilité indisponible si un taux manque ; validation indépendante de chacun des trois scénarios. Les brouillons restent locaux après changement d'onglet, fermeture et rechargement. Le retour à la version enregistrée concerne uniquement le scénario sélectionné. Une simulation indicative ne valide pas le septième critère. Le classement du screener reste fondé sur les scénarios enregistrés ; dans la fiche, le brouillon central est explicitement non confirmé.
- **Screener** : filtres 5/6 et 6/6 réservés aux six critères évaluables ; filtres distincts « À analyser » et « Incomplètes ». Progression calculée sur le catalogue réel, avec les sociétés sans correspondance SEC séparées. Recherche sans accents et calculs de valorisation limités aux lignes utiles. Les raisons d'indisponibilité peuvent revenir à la ligne.
- **Graphiques** : consultation du cache et actualisation réseau séparées ; indicateur financier sélectionné conservé lors des rendus ; années absentes acceptées sans bloquer la fiche.

## Données SEC et conventions conservées

Collecte officielle de cinq fichiers Companyfacts le 7 décembre 2026 via GitHub Actions : Microsoft, Adobe, Nvidia, Apple et Alphabet. Les fixtures de tests sont des extraits de ces données publiques, avec URL d'origine et empreinte du fichier. Aucun portefeuille personnel ni clé API n'est utilisé dans les tests.

`LongTermDebt` n'a pas le même périmètre chez tous les émetteurs. Le repli est donc limité aux émetteurs et clôtures dont les notes de dette ont été vérifiées, avec provenance dans chaque résultat :

| Société / clôture | Correction vérifiée | Résultat annuel en USD |
| --- | --- | --- |
| Microsoft / 30 juin 2026 | Dette totale publiée, sans addition d'une part courante déjà incluse | Dette 40,294 Md ; trésorerie 20,935 Md ; dette nette 19,359 Md |
| Microsoft / 30 juin 2026 | Amortissements corporels + incorporels lorsque les deux sont explicites | 34,3 + 4,7 = 39 Md ; EBITDA approché 194,237 Md |
| Adobe / 28 novembre 2025 | Dette non courante + dette courante explicitement publiée | 6,210 Md ; trésorerie 5,431 Md ; dette nette 0,779 Md |
| Nvidia / 25 janvier 2026 | FCF élargi : CFO moins investissements corporels et incorporels publiés | 102,718 − 6,042 = 96,676 Md |

Sources des périmètres : [Microsoft, rapport SEC 2026, note 10](https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/msft-20260630.htm), [Adobe, rapport SEC 2025](https://www.sec.gov/Archives/edgar/data/796343/000079634326000003/adbe-20251128.htm), [Nvidia Companyfacts](https://data.sec.gov/api/xbrl/companyfacts/CIK0001045810.json).

Le FCF strict des six critères reste **CFO − capex corporels**. Nvidia publie ici un agrégat plus large : il alimente un indicateur séparé, les ratios explicitement « élargis » et une simulation DCF indicative. Il ne remplace pas silencieusement le FCF strict dans le score de qualité. Les critères correspondants restent indisponibles lorsque le périmètre strict ne peut pas être isolé. Aucune absence n'est remplacée par zéro. La somme des amortissements n'est utilisée que si les deux composantes sont publiées ; un agrégat total disponible reste prioritaire pour éviter tout double comptage.

Les ratios utilisent des **exercices annuels, pas TTM**. EV et ses multiples restent indisponibles si les préférentielles ou intérêts minoritaires ne sont pas établis. Les classes d'actions, ADR, splits postérieurs aux comptes ou cours trop anciens empêchent les comparaisons automatiques non fiables. Les splits historiques continuent de bloquer un PER historique non comparable. Les conventions DCF FCFF/WACC et FCFE/coût des fonds propres restent celles de [VALORISATION.md](VALORISATION.md).

Le catalogue garde son schéma public version 2 pour les anciennes PWA ; le normaliseur et les nouvelles fiches passent en version 3. Les cinq sociétés vérifiées sont mises à jour immédiatement. La collecte gratuite existante poursuit progressivement le reste du Nasdaq (250 dossiers par exécution).

## Vérification et protection des données

- 117 tests unitaires : calculs, cas limites, réseau, cache et données SEC réelles. Les cours des tests de ratios sont des valeurs synthétiques annoncées, jamais présentées comme des cotations réelles.
- Parcours automatiques Chromium et WebKit au format mobile : import/export DEGIRO, conservation des transactions, clés, favoris et historiques, stockage illisible ou plein, calendrier, filtres, DCF, annulation réseau, quotas, graphiques et interaction tactile.
- Tests d'absence de débordement à 320, 393, 402, 440 et 1 024 pixels selon les parcours. Format principal : 402 × 874 pixels CSS.
- Transition ancienne PWA/nouvelle version testée trois fois par moteur, avec contrôle du contenu du cache et de `mp-v1` strictement inchangé.
- Captures des écrans sur données publiques ; captures des cotations et scénarios synthétiques séparées et nommées comme tests.

Les stockages `mp-v1`, `mp-analysis-v4` et les autres clés existantes sont conservés. Les brouillons ajoutent un champ facultatif aux hypothèses existantes ; les scénarios enregistrés restent en place. Aucune suppression des données de Safari n'est nécessaire pour installer la mise à jour.

L’exécution initiale du dernier lot a dépassé son délai pendant le téléchargement de dépendances depuis un miroir Ubuntu très lent. La CI utilise désormais [l’image officielle Playwright](https://playwright.dev/docs/docker), alignée sur la version du verrou npm et fixée par son empreinte, avec navigateurs et dépendances préinstallés. Tous les contrôles de l’application restent actifs.

## Limites et suite de l'audit

Ce lot corrige les défauts reproduits ; il ne constitue pas encore une revue exhaustive de chaque bouton, de chaque période de graphique et du clavier sur un iPhone physique. WebKit en émulation ne remplace pas cet essai matériel. Les quotas, refus et réponses Twelve Data sont testés avec des réponses simulées ; la disponibilité réelle de chaque marché dépend de l'accès gratuit de la clé de l'utilisateur, qui n'a pas été extraite de son appareil.

Les données SEC ne couvrent pas universellement IFRS, concepts propres aux émetteurs ou structures complexes. Les replis de dette vérifiés sont bornés aux clôtures documentées et doivent être revus lors des prochains rapports. L'analyse détaillée des autres émetteurs et des parcours secondaires se poursuit dans un lot ultérieur ; l'indisponibilité reste visible tant qu'elle n'est pas résolue.
