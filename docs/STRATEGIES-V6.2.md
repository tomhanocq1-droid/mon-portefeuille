# Mes stratégies · V6.2

## Première utilisation sur iPhone

1. Dans **Explorer**, touche **Stratégie active**. La même liste est accessible dans **Réglages → Mes stratégies**.
2. Choisis **Activer** pour utiliser un modèle ou **Personnaliser** pour créer ta propre copie. **Créer une stratégie** permet de partir d’une première règle vide.
3. Choisis l’indicateur et une période disponible. Saisis par exemple **12,5** pour 12,5 %. Le changement d’indicateur ou de période efface ses seuils afin d’éviter de conserver une limite dans la mauvaise unité.
4. Ajoute, déplace ou retire des critères. **Enregistrer et activer** applique la nouvelle version. **Fermer** garde le travail en mémoire pendant la session. Enregistre avant de quitter l’application ou de la recharger.
5. Dans **Explorer**, sélectionne **Sélection**, **Tout validé**, **À compléter**, **Obligation manquée** ou **Par note**. La recherche, les favoris et les autres filtres restent utilisables. Ouvre la fiche et déplie le nom de la stratégie pour comprendre chaque résultat.

## Les trois points de départ

Ces modèles sont des exemples pédagogiques. Leurs seuils sont modifiables dans une copie personnelle.

| Modèle | Règles initiales |
| --- | --- |
| Quality Growth | Les [six critères financiers historiques](CALCULS.md) et la [marge de sécurité du DCF central personnel confirmé](VALORISATION.md). Le seuil suit les réglages, initialement 20 %. |
| Value | PER < 15, rendement du FCF > 5 %, marge de sécurité au moins égale au seuil des réglages, dette nette / FCF < 3, ROCE moyen sur cinq ans > 12 %. |
| Dividendes | Rendement ≥ 2,5 %, distribution ≤ 70 %, croissance annualisée à cinq ans > 0 %, couverture ≥ 1,25 fois, dette nette / FCF < 3. |

Les filtres historiques sur six et sur sept utilisent toujours Quality Growth. Une modification du seuil général s’applique aux modèles concernés. Les copies personnelles et les instantanés des thèses gardent leurs propres valeurs.

## Lire la note

- Un critère de poids normal vaut un point. Une importance haute vaut deux points. Le caractère obligatoire est indépendant du poids.
- Les points obtenus correspondent à la somme des poids des critères validés. Le dénominateur est la somme des poids de **tous** les critères. Une donnée absente ne rapporte aucun point et reste identifiée comme indisponible. Si rien n’est évaluable, la note est absente.
- Par exemple, avec deux règles normales et une importante, la validation de la seule règle importante donne deux points sur quatre. Les deux autres pourront être manquées ou indisponibles, ce que montre la fiche.
- **Sélection** exige tous les critères obligatoires, avec des valeurs connues. Si aucune règle n’est obligatoire, tous les critères doivent être validés. **Tout validé** exige aussi les facultatifs. Les bornes d’un intervalle sont incluses.
- Le classement par note porte sur la stratégie active. À égalité de points, le nombre de données connues puis le symbole départagent les titres. Deux versions différentes peuvent avoir des critères et des poids différents.

## Sources et données incomplètes

Les états financiers annuels proviennent de [SEC EDGAR Company Facts](https://www.sec.gov/search-filings/edgar-application-programming-interfaces). La publication des changements de collecte déclenche un premier lot de 40 titres. Les indicateurs complémentaires sont ensuite calculés dans la collecte publique quotidienne, par lots de 250 titres au maximum. Certaines données restent indisponibles avant leur collecte ou si les publications ne sont pas comparables. L’application utilise les cours déjà présents sur l’appareil. Ouvrir la fiche permet de charger les comptes et, avec la clé habituelle, le cours Nasdaq. La notation et le Radar n’interrogent aucun fournisseur de cotations en série.

- Les exercices doivent être récents et comparables. Le PER et le rendement du FCF utilisent le cours et le dernier exercice annuel, hors TTM. Les cours ont une durée de validité de quatre jours. Une simulation indicative ne suffit jamais à valider la marge de sécurité. Le DCF personnel doit avoir été confirmé dans les 90 jours.
- Le [rendement du dividende](https://syndication.finra.org/content/defining-value-investment) utilise le dividende déclaré par action du dernier exercice divisé par le dernier cours comparable. Le taux de distribution divise ce même montant par le BPA dilué strictement positif. La déclaration annuelle en dollars par action utilise le concept US GAAP `CommonStockDividendsPerShareDeclared`.
- La croissance annualisée est égale à (dividende final / dividende initial) élevé à la puissance 1/5, moins 1. Elle requiert six exercices consécutifs renseignés, une base positive et aucune rupture de la base par action. Les variantes sur un an comparent deux exercices consécutifs.
- La couverture divise le FCF standard par les sorties de trésorerie pour dividendes ordinaires, strictement positives, `PaymentsOfDividendsCommonStock`. Un agrégat susceptible d’inclure les actions préférentielles ne remplace pas ce chiffre. Les [concepts de déclaration et de paiement sont distincts](https://www.sec.gov/Archives/edgar/data/1577437/000155837025006618/asc-20250331x6k_htm.xml). Les montants manquants ne sont jamais assimilés à zéro.

## Historique et confidentialité

Chaque enregistrement personnel crée une version. **Historique** permet de consulter et de reprendre les règles d’une version antérieure. La nouvelle version est ajoutée à la suite. Les nouvelles thèses enregistrent une copie complète de la stratégie. Un réexamen préserve sa version sauf changement volontaire.

Le [Radar](RADAR-V6.1.md) compare les entrées et sorties de la sélection personnelle à partir de deux observations complètes, pour la même société, la même version et des données comparables. Le premier relevé établit une référence. Un nouveau seuil, une correction isolée, un cours relu à l’identique ou une donnée indisponible ne produisent pas de franchissement. Les alertes personnelles nécessitent l’ouverture de l’application.

Le schéma de stratégies en version 1 relie chaque stratégie (Strategy) à sa liste ordonnée de versions (StrategyVersion) par un identifiant stable. Le premier enregistrement fixe la date de création. Chaque version porte son identifiant, sa date, son nom et ses règles, avec unités et périodes. Les modèles sont intégrés à l’application. Leur copie dans une thèse est datée à la création de l’instantané. Le contrôle de version empêche une modification concurrente de remplacer une révision plus récente.

La stratégie active et les versions sont conservées sur l’appareil dans `mp-strategies-v62`. La sauvegarde inclut les stratégies, le Radar, les convictions, les hypothèses DCF et le portefeuille. Les clés API en sont exclues. Une ancienne sauvegarde dépourvue de stratégies laisse les stratégies existantes intactes. L’application conserve son adresse et la clé `mp-v1`. Garde tes sauvegardes dans un espace privé.
