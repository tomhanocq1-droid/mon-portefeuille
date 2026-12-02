# Validation V4

## Calculs et sources

83 tests unitaires couvrent le portefeuille existant, les six critères historiques, les ratios annuels et le DCF. Les exemples DCF de référence incluent une perpétuité de 100 actualisée à 10 % (valeur 1 000), une dette de 200 (equity 800), des actions de 10 (80 par action), une trésorerie nette et une dilution. Sont refusés les flux initiaux négatifs/nuls, données absentes, taux terminal supérieur ou égal au taux d’actualisation, horizons invalides, actions nulles et cours non comparables.

Le cas réel Microsoft FY2025 conserve la provenance du 10-K : CA 281 724 M USD, résultat opérationnel 128 528 M USD, FCF 71 611 M USD, résultat net 101 832 M USD, BPA dilué 13,64 USD, actions ordinaires de clôture 7 434 M. Les comptes ont été recoupés avec les [états officiels Microsoft](https://www.microsoft.com/en-us/investor/earnings/fy-2025-q4/income-statements). L’EBITDA n’est pas inventé lorsque le concept d’amortissements totaux retenu manque.

Un lot réel de 250 entreprises a été enrichi par SEC Company Facts et Submissions sur la branche V4. Le catalogue comporte 749 entreprises examinées sur 3 400 au 2 décembre 2026 ; 250 utilisent déjà le format enrichi. La couverture continue progressivement après fusion. Les données existantes de format 1 restent lisibles.

## Parcours Chromium et WebKit

Les suites `tests/browser.mjs` et `tests/v4-browser.mjs` sont exécutées sur les deux moteurs dans GitHub Actions. Elles vérifient notamment :

- conservation des opérations, trois clés, favoris et snapshots ; import DEGIRO et restauration ; données illisibles non écrasées ; PWA hors ligne ;
- cinq sous-onglets, six cartes de critères, quatorze indicateurs, interaction des graphiques ;
- scénarios DCF, invalidation immédiate d’un taux terminal incohérent, persistance des hypothèses et du seuil, filtres 7/7 et 6/7 ;
- absence de score global avant vérification des hypothèses, distinction saisie non enregistrée / hypothèses enregistrées ;
- un seul cours à l’ouverture, historique en cache, aucun appel aux endpoints de fondamentaux payants ;
- absence de débordement à 320, 393, 402, 440 et 1 024 pixels et retour accessible après défilement.

Les réponses Twelve Data et Finnhub des parcours automatisés sont interceptées avec des données synthétiques réservées aux tests. Aucune clé personnelle n’est utilisée dans la CI ; le droit d’accès effectif de la clé de l’utilisateur reste géré à l’exécution par les messages du fournisseur. Les captures `dcf-fixture-tests-*` représentent explicitement une entreprise synthétique de test ; elles ne sont jamais livrées comme cotations réelles.

## Captures et limites de l’émulation

Les captures de l’interface utilisent les véritables fichiers SEC et aucune clé de cotation. Les cours restent donc absents sur ces aperçus. Format portrait simulé : 402 × 874 pixels CSS, densité 3, soit 1 206 × 2 622 pixels, conforme à la [définition d’écran publiée pour l’iPhone 17 Pro](https://support.apple.com/en-us/125090). Chromium et WebKit s’exécutent sous Linux : ce contrôle ne remplace pas un essai sur un iPhone physique, notamment pour le clavier et les zones réservées à iOS.

## Conservation et confidentialité

La clé `mp-v1`, l’origine GitHub Pages et le code des transactions/graphique du portefeuille restent inchangés. Les hypothèses utilisent un stockage distinct. Aucune transaction, clé personnelle ou hypothèse de l’utilisateur n’est incluse dans le dépôt. Les changements publics se limitent au code, à la documentation, aux tests et aux faits SEC publics. La version de production est conservée jusqu’à validation de la pull request.
