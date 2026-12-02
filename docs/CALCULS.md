# Conventions financières — version SEC 1

Les chiffres proviennent des dépôts publics SEC EDGAR. Aucun cours, ratio ou événement manquant n’est remplacé par une valeur inventée. Le score est un outil de tri, pas une recommandation d’achat.

## Six critères

`N` est le dernier exercice annuel publié, sélectionné par sa date de clôture réelle. Les croissances sur cinq ans exigent six exercices consécutifs ; les moyennes exigent seulement les cinq derniers exercices consécutifs.

| Critère | Formule | Condition de validation |
| --- | --- | --- |
| Croissance du chiffre d’affaires | `(CA_N / CA_N−5)^(1/5) − 1` | Strictement supérieure à 10 % |
| Croissance du Free Cash Flow | `(FCF_N / FCF_N−5)^(1/5) − 1` | Strictement supérieure à 10 % |
| ROCE moyen | Moyenne arithmétique des cinq `résultat opérationnel / (actif total − passifs courants)` | Strictement supérieure à 15 % |
| Dette nette / FCF | `(dette financière courante + dette financière non courante − trésorerie et équivalents) / FCF_N` | Strictement inférieur à 3 |
| Évolution du nombre d’actions | `actions moyennes de base_N / actions moyennes de base_N−5 − 1` | Inférieure ou égale à 0 % |
| Marge moyenne de FCF | Moyenne arithmétique des cinq `FCF / CA` annuels | Strictement supérieure à 10 % |

### Précisions

- **FCF** : flux de trésorerie opérationnel moins paiements pour immobilisations corporelles. Les acquisitions de sociétés, immobilisations incorporelles, contrats de location et rémunérations en actions ne sont pas retraités. Le résultat ne correspond donc pas nécessairement au FCF ajusté communiqué par l’émetteur.
- **ROCE** : résultat opérationnel comme approximation homogène de l’EBIT ; capitaux employés **de clôture**, sans moyenne ouverture/clôture. Ce choix conserve la convention de l’application initiale. Un capital employé nul ou négatif rend le ratio indisponible.
- **Dette** : `DebtCurrent + LongTermDebtNoncurrent`, ou `ShortTermBorrowings + LongTermDebtCurrent + LongTermDebtNoncurrent` si toutes les composantes existent. Jamais de double comptage des emprunts courts. Les obligations locatives ne sont pas ajoutées séparément ; les périmètres dépendent des concepts publiés. Les placements à court terme ne sont pas déduits de la dette. Une composante absente produit N/D, même si la société pourrait ne pas avoir cette dette.
- Le ratio dette/FCF exige un FCF **strictement positif**. Une dette nette négative (trésorerie nette) peut valider le critère.
- Les deux bornes des CAGR doivent être strictement positives. Une valeur initiale négative ou nulle ne permet pas de calculer cette croissance composée. Les exercices intermédiaires ne sont pas interpolés.
- Les actions sont les **actions moyennes pondérées de base**, pas les actions diluées ni les actions en circulation à une date ponctuelle. En cas de fractionnement repéré dans les concepts standard, le critère est laissé indisponible tant que la série n’est pas validée à périmètre constant. Les fractionnements présents uniquement dans des balises personnalisées peuvent échapper à cette détection : contrôle des dépôts nécessaire en cas d’écart inhabituel.
- Chaque pourcentage moyen est la moyenne des ratios annuels, pas un ratio de sommes. Les seuils s’appliquent aux valeurs non arrondies ; l’interface arrondit uniquement leur affichage.

## Sélection des données SEC

Les API officielles `companyfacts` sont gratuites et sans clé, mais ne permettent pas le CORS depuis la PWA. Un traitement Node.js dans GitHub Actions produit des JSON publics. [Documentation SEC](https://www.sec.gov/search-filings/edgar-application-programming-interfaces).

La première version prend en charge les concepts standard **US-GAAP en USD** des formulaires annuels 10-K, 20-F et 40-F, avec leurs amendements. Les sociétés IFRS, les concepts personnalisés, les périodes de transition, les données segmentées et les devises incompatibles restent explicitement indisponibles. L’univers inclut ces entreprises, sans prétendre avoir calculé leurs six ratios.

Les flux annuels ont une durée entre 330 et 400 jours. Leurs dates de début et de fin doivent correspondre à l’exercice retenu ; les bilans sont pris exactement à sa clôture. Les exercices de 52/53 semaines sont acceptés, mais pas les trimestres étiquetés FY dans un rapport annuel. Pour un même concept et une même période, la valeur publiée la plus récemment est retenue. Des valeurs contradictoires dans un même dépôt sont écartées. Il ne s’agit pas d’un historique « tel que connu à l’époque » pour backtester une stratégie.

Chaque donnée retenue conserve le concept XBRL, l’unité, les bornes, la date de dépôt et l’accession SEC dans le fichier de l’entreprise. Les données de plus de 550 jours depuis la dernière clôture ne participent plus au classement courant.

Les banques, assureurs, REIT et ADR peuvent nécessiter des mesures sectorielles différentes. Les ratios sont au niveau de l’émetteur, y compris si plusieurs classes d’actions sont cotées. Un 6/6 reflète ces conventions et ne certifie pas la qualité d’un investissement.

## Score et disponibilité

- Un critère vrai vaut 1 ; un critère faux vaut 0.
- Une valeur absente reste `null`. L’interface montre le nombre de critères évaluables séparément.
- Le filtre « 5/6 et plus » inclut cinq critères vrais et un sixième inconnu ; cette limite est visible dans la fiche.
- Le filtre « 6/6 » exige six critères connus et vrais.
- Un titre non encore traité est « Analyse à venir », pas une société ayant échoué aux six critères.

## Calendrier

La date et les indications `bmo`, `amc`, `dmh` viennent de [Finnhub](https://finnhub.io/docs/api/earnings-calendar). Elles sont affichées comme avant ouverture, après clôture ou pendant la séance du marché US. Aucune heure précise ni conversion de fuseau n’est déduite d’une simple indication de séance.

Le modèle Finnhub utilisé ne fournit pas de confirmation de la date. L’interface affiche « Confirmation non fournie ». Les statuts confirmé/estimé concernent les dates personnelles explicitement renseignées, avec une source obligatoire pour la confirmation. Le compte à rebours est exprimé en **jours civils**, pas en heures avant une annonce dont l’heure exacte est inconnue.
