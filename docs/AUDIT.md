# Audit et modifications

Audit des quatre fichiers du dépôt initial (`index.html`, `sw.js`, `manifest.json`, `icon.svg`), puis du code ajouté. Base : `dd77c4d7b5af0429330a1842f4bcc255202f07dc`. Aucune lecture des transactions ou des clés réelles de l’iPhone n’a été nécessaire.

## Problèmes corrigés

| Constat | Correction |
| --- | --- |
| Le screener appelle des endpoints FMP refusés par l’offre utilisée ; seulement 30 titres de départ. | Univers officiel Nasdaq, rapprochement CIK SEC, collecte par lots et fichiers publics ; aucun appel FMP. |
| En cas de JSON local illisible, l’ancien démarrage crée un état vide puis l’enregistre. | Écritures bloquées, valeur originale intacte et export de récupération. Copie locale avant la première évolution. |
| Validation de restauration insuffisante : montants négatifs, dates impossibles, doublons et ventes invalides. | Validation centrale utilisée par les calculs, la restauration et la saisie ; refus avant remplacement persistant. |
| Sauvegarde sans traitement du quota de stockage. | Message explicite et absence de message de réussite après échec ; pas d’effacement automatique. |
| Prix reçu après modification du portefeuille pouvant créer une mesure incohérente. | Contrôle des opérations, symboles, devises et clé pendant l’actualisation. |
| Messages bruts du fournisseur susceptibles de contenir une clé. | Messages réseau contrôlés et masquage des secrets bruts/encodés. Aucun diagnostic FMP inutile. |
| Calendrier en liste, sans conservation de la réponse et rechargements répétitifs. | Mois complet, sélection journalière, quatre filtres, cache local de six heures, anti-rebond et conservation des dernières dates en cas d’erreur. |
| Dates dépendant de l’UTC pour la saisie et le calendrier. | Dates civiles locales, calculs de jours indépendants du passage à l’heure d’été. |
| Protection contre l’injection limitée à l’échappement. | Échappement conservé, validation des symboles/imports et politique CSP sans script distant ni script inline. |
| Ancien cache PWA limité aux quatre fichiers initiaux. | Ensemble complet des ressources de l’application ; seules les données SEC publiques sont mises en cache. |
| Les commits GITHUB_TOKEN ne déclenchent pas une reconstruction GitHub Pages. | En production, lecture des fichiers publics sur `raw.githubusercontent.com` ; la mise à jour des données ne dépend pas d’un rebuild du site. |

## Conservation des données

Le nom de stockage `mp-v1`, les transactions, actifs, instantanés, favoris, dates personnelles, anciens résultats de recherche et les trois clés sont conservés. Le screener ne réécrit pas les anciens résultats FMP avec des résultats SEC ; ces derniers sont lus séparément depuis les fichiers publics.

`mp-v1-before-sec-v1` contient une copie originale **sur le même appareil**. La réinitialisation laisse les clés en place et crée aussi `mp-v1-before-reset`. Ces copies locales contiennent donc les clés, comme la sauvegarde originale du navigateur : elles ne sont jamais envoyées vers GitHub. L’export JSON normal exclut les trois clés. L’export de récupération d’un stockage illisible est une copie brute privée, qui peut les contenir.

Aucune modification de l’origine GitHub Pages, aucun accès au compte DEGIRO et aucune migration vers un serveur. Safari et une PWA installée peuvent avoir des stockages distincts selon le contexte iOS : la mise à jour vise le stockage déjà utilisé, sans demander de réinstallation ou d’effacement des données du site.

Les fichiers publics ont été contrôlés : aucune clé réelle, aucun export DEGIRO ni transaction personnelle ajouté. Les cas synthétiques existent uniquement dans `tests/` et dans des réponses interceptées par les tests.

## Calculs du portefeuille

Le coût des achats inclut les frais. Une vente retire le coût moyen pondéré correspondant à la quantité vendue. Le réalisé est le produit de cession moins les frais de vente et ce coût. Les dividendes saisis nets n’ajoutent que le montant moins les éventuels frais explicitement saisis. Une quantité vendue supérieure à la quantité détenue est rejetée.

Le résultat total affiché reste : gains latents + réalisés + dividendes. Le pourcentage existant est le résultat rapporté aux achats cumulés : **ce n’est ni un rendement annualisé, ni un TWR, ni un TRI**. Le libellé conserve cette distinction. Les liquidités ne sont pas valorisées dans le total des titres.

## Limites conservées et points à traiter séparément

- La clé Twelve Data reste stockée en clair dans le navigateur, comme auparavant. Une application statique ne peut pas protéger une clé contre un script exécuté sur son origine ; la CSP et l’absence de dépendances d’exécution réduisent cette exposition.
- Les cours/changes dépendent des instruments accessibles dans l’offre Twelve Data personnelle. Le plafond de huit symboles par cycle ne garantit pas la disponibilité de tous les titres d’un grand portefeuille. Les appels manquants empêchent l’enregistrement d’un instantané complet.
- L’API de prix utilisée ne fournit pas ici un horodatage de marché exploité par l’application. « Cours reçu » date la réception, pas la dernière transaction en bourse. Les cours manuels et anciens restent identifiables.
- L’import CSV couvre le format DEGIRO existant avec Valeur EUR et Total EUR ; il ne reconstitue pas les dividendes, versements, opérations sur titres ou liquidités absents de l’export. Des variantes d’exports peuvent nécessiter un adaptateur.
- Une position après un split ou une fusion nécessite un historique d’opérations sur titres cohérent. Aucun split de portefeuille n’est appliqué automatiquement.
- Les graphiques existants retracent des instantanés locaux. Ils ne deviennent pas un historique antérieur réel à la suite de cette PR. Voir `HISTORIQUE.md`.
- La détection XBRL est volontairement limitée aux concepts pris en charge. La couverture de l’univers ne signifie pas que chaque entreprise a six ratios calculables.
- Les tests du calendrier utilisent des réponses Finnhub interceptées. La clé réelle de l’utilisateur n’a pas été copiée ; la réponse réelle avec cette clé sera vérifiable dans l’application après validation.

## Validation

Les tests unitaires couvrent calcul du PRU, ventes, frais, doublons, dates invalides, six ratios, périodes annuelles/trimestrielles, retraitements, unités, données absentes, fractions d’actions et sélection de l’univers.

Les tests navigateur couvrent conservation des données/clés, filtres 5/6 et 6/6, favoris persistants, fiche des ratios, calendrier, compte à rebours, filtres, changement d’année, fréquence réseau et absence de débordement à 320/393/440/1024 px. Des captures sont générées avec les données SEC publiques réelles. Chromium et WebKit sont exécutés dans GitHub Actions sur Ubuntu 24.04 ; cela ne remplace pas un essai sur un iPhone physique. Le test hors ligne WebKit coupe le serveur HTTP, car son émulation `setOffline` présente un [problème connu avec les service workers](https://github.com/microsoft/playwright/issues/42775).

La branche est proposée en pull request. La production reste inchangée tant que la PR n’est pas fusionnée après validation.
