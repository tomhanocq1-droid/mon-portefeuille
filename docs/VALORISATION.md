# Valorisation V4 : conventions, sources et limites

## Données et couverture

Les six critères historiques, leurs seuils et leurs conventions décrits dans [CALCULS.md](CALCULS.md) restent inchangés. La V4 étend les fichiers SEC à dix exercices lorsqu’ils existent, sans interpolation. L’index accepte les formats 1 et 2 pendant la collecte progressive. Les comptes sont annuels, en USD, **jamais présentés comme TTM**. Des trous, concepts personnalisés, sociétés IFRS et périodes manquantes restent indisponibles.

Les concepts supplémentaires US-GAAP sont NetIncomeLoss, EarningsPerShareDiluted (USD/shares), DepreciationDepletionAndAmortization, StockholdersEquity, CommonStockSharesOutstanding (instantané de clôture), PreferredStockValue et MinorityInterest. Tous gardent période, unité, concept, date de dépôt et accession. EBITDA approché = résultat opérationnel + amortissements totaux disponibles ; aucun amortissement incorporel absent n’est assimilé à zéro. ROE = résultat net / capitaux propres de clôture positifs. Les marges utilisent le chiffre d’affaires positif de la même période.

La présentation générale emploie SEC submissions : industrie SIC et pays du siège, lorsqu’ils sont publiés. Le secteur et la description restent absents si la source ne les fournit pas. Le calendrier Finnhub existant fournit les dates connues ; aucune confirmation ou heure exacte n’est inventée.

Sources vérifiées le 2 décembre 2026 :

- [SEC : API Company Facts et Submissions](https://www.sec.gov/search-filings/edgar-application-programming-interfaces). Pas de clé, pas de CORS : prétraitement côté GitHub Actions.
- [Twelve Data Basic](https://twelvedata.com/pricing) : cours et historiques accessibles selon le marché et la clé ; 8 crédits/minute et 800/jour. Profils et comptes fondamentaux exclus de l’offre Basic : aucun appel à ces endpoints payants.
- [Historique Twelve Data](https://twelvedata.com/docs/market-data/time-series) et [ajustement des cours](https://support.twelvedata.com/en/articles/5179064-are-the-prices-adjusted).
- [Damodaran, flux vers l’entreprise et vers les actionnaires](https://pages.stern.nyu.edu/~adamodar/pdfiles/eqnotes/earnings.pdf), pour la distinction FCFF/FCFE.

## Ratios au cours courant

Le cours est le dernier prix reçu de `/quote`, avec timestamp fournisseur, devise et symbole Nasdaq vérifiés. Il peut correspondre à la clôture de la dernière séance. Un cours de plus de 96 h, daté anormalement dans le futur ou dans une autre devise ne valide aucun ratio courant ni le septième critère. Les derniers comptes de plus de 550 jours ne servent plus aux multiples automatiques. Toutes les valeurs conservent leur date ; cela ne transforme pas des comptes annuels en TTM.

- Capitalisation **estimée** = cours × actions ordinaires en circulation à la clôture. Les actions moyennes de base du critère de dilution ne les remplacent jamais. Cette estimation n’intègre pas des opérations sur capital postérieures non encore documentées.
- EV **approchée** = capitalisation + dette financière − trésorerie + valeur comptable des préférentielles + intérêts minoritaires comptables. La vraie EV de marché peut différer. Sans ces composants explicitement disponibles, EV et multiples EV restent indisponibles. L’absence de préférentielles/minoritaires dans Company Facts n’est pas assimilée à zéro.
- PER annuel = cours / BPA dilué annuel positif.
- EV/EBITDA et EV/FCF : numérateur EV positif et dénominateur annuel positif.
- Price/FCF = capitalisation / FCF annuel positif.
- FCF Yield = FCF annuel / capitalisation positive ; un FCF négatif peut produire un rendement négatif, sans valider le DCF.
- PER historique = moyenne arithmétique de **cinq PER aux clôtures fiscales**, pas moyenne quotidienne et pas PER TTM. À chaque clôture : dernier cours non ajusté au plus sept jours auparavant / BPA annuel dilué. Les cinq exercices doivent être consécutifs, positifs et comparables. Un split connu, une autre devise ou un cours manquant empêche le calcul. Les BPA peuvent refléter les retraitements des dépôts ultérieurs : ce n’est pas un backtest point-in-time.

Les ADR, les noms indiquant une classe d’actions et les émetteurs à plusieurs tickers dans SEC submissions ne reçoivent pas de ratios automatiques par action : le nombre d’actions consolidé ne permet pas de valoriser automatiquement une classe ou un ADR. Un split détecté suspend également ces calculs. Le DCF manuel reste possible après vérification personnelle du périmètre et des unités.

## DCF en fin d’année

Pour un flux initial F, une croissance explicite g, N années (5 à 10), un taux r et une croissance terminale g∞ :

```
F(t) = F × (1 + g)^t
VA(t) = F(t) / (1 + r)^t
VT(N) = F(N) × (1 + g∞) / (r − g∞)
VA terminale = VT(N) / (1 + r)^N
Valeur actualisée = somme VA(t) + VA terminale
```

- **FCFF saisi** : flux avant intérêts, après impôt théorique sur le résultat opérationnel et réinvestissements (EBIT × (1−t) + D&A − capex − variation du BFR). Taux = WACC. La valeur actualisée est une valeur d’entreprise ; equity = valeur actualisée − dette nette. Une dette nette négative ajoute de la trésorerie une seule fois. L’utilisateur doit intégrer dans son ajustement net les autres créances prioritaires pertinentes (préférentielles et minoritaires) et le périmètre des actifs non opérationnels. Les données actuelles ne permettent pas d’automatiser de façon fiable ce FCFF : le champ reste à saisir.
- **FCFE saisi** : flux après intérêts, impôts, réinvestissements et emprunt net (CFO − capex + dette émise − dette remboursée, à périmètre cohérent). Taux = coût des fonds propres. Equity = valeur actualisée. Aucune dette n’est déduite et aucune trésorerie n’est ajoutée une seconde fois.
- **FCFE approché** : alternative explicite, CFO − achats d’immobilisations corporelles, sous hypothèse d’emprunt net nul et hors acquisitions. Même traitement que FCFE, au coût des fonds propres. Il s’agit d’une simplification à vérifier personnellement, jamais d’un FCFF renommé. En cas d’acquisitions ou d’autres réinvestissements significatifs, utiliser un flux manuel ajusté.

Valeur par action = equity / actions en circulation strictement positives, à périmètre cohérent avec le flux. Les actions restent constantes sur la projection : toute dilution prévisionnelle est à intégrer dans le nombre d’actions choisi. Il n’existe pas de modèle automatique de dilution future.

Le moteur bloque flux initial nul/négatif, nombre d’actions nul/manquant, dette FCFF manquante, durée non entière hors 5–10, r≤0, g≤−100 %, g>100 %, g∞≤−100 %, g∞≥r et résultats numériques non finis. Un retournement à partir d’un FCF négatif demande un flux normalisé saisi et justifié ; aucune conversion automatique en positif. Une equity négative reste visible mais rend le critère non évaluable.

## Scénarios, score et filtre

Trois scénarios sont indépendamment modifiables. Les hypothèses proposées (pessimiste 2 %/12 %/1 %, central 5 %/10 %/2 %, optimiste 8 %/9 %/2,5 % pour g/r/g∞, durée 5 ans) sont **illustratives**, sans prétention de prévision. Elles ne valident aucun critère par défaut.

```
Potentiel = (valeur par action − cours) / cours
Marge de sécurité = (valeur par action − cours) / valeur par action
Critère 7 = marge de sécurité ≥ seuil personnel (20 % par défaut)
```

Il faut un DCF central valide à valeur positive, un cours récent dans la même devise et des hypothèses explicitement vérifiées par l’utilisateur depuis moins de 90 jours. Modifier un champ enlève la confirmation. Le score de qualité sur 6 indique toujours combien de critères sont évaluables. Le score global n’est affiché que si **les sept critères sont évaluables**. Gris signifie « indisponible », jamais « échec » ou « validé ».

« Qualité + décote » exige au moins cinq critères de qualité validés, les six évaluables et le critère de valorisation validé. Les classements sur marge de sécurité, rendement FCF et potentiel portent sur les entreprises déjà consultées et leurs données locales valides ; les inconnues sont placées après les valeurs connues. Aucune cotation massive de l’univers Nasdaq n’est lancée.

La jauge illustre cours/valeur intrinsèque avec zones <80 %, 80–120 %, >120 %. Son découpage reste indicatif ; seul le seuil personnel pilote le critère 7. La sensibilité croise cinq taux r (±1 et ±2 points) et cinq g∞ (±0,5 et ±1 point), sans calculer les cellules incohérentes.

## Appels, cache, confidentialité

Tous les appels Twelve Data du portefeuille et de l’analyse passent par la même file : un départ au moins toutes les neuf secondes, verrou navigateur entre onglets lorsque disponible, budget local conservateur de 750/jour UTC, pause après 429. Ce compteur ne connaît pas les appels faits par d’autres applications avec la même clé ; les refus du fournisseur sont gérés sans répétition automatique.

À l’ouverture d’une fiche : au plus une cotation par titre (cache 15 minutes). Les courbes et le PER historique sont demandés uniquement au clic. Historique journalier ajusté des splits : 1 500 points ; historique PER non ajusté : 3 000 points ; maximum disponible : 5 000 points mensuels ; séance : 78 points de cinq minutes, filtrés à la dernière date reçue. Les périodes n’apparaissent qu’après réception de points. « Maximum » décrit le maximum renvoyé par cette source, pas une promesse de couverture depuis l’IPO. Aucun graphique ne remplit artificiellement les données absentes.

Les historiques sont en cache 24 h, l’intraday 15 min ; la taille du cache est bornée. Aucun cours Twelve Data, clé ou hypothèse personnelle n’est publié dans les fichiers SEC ou sur GitHub.

Stockages : `mp-v1` inchangé (opérations, clés, favoris, portefeuille), `mp-analysis-v4` (hypothèses et seuil), `mp-market-v4` (cache cours), `mp-fundamentals-v4` (petit cache public des comptes), `mp-td-budget-v4` (compteur sans clé). En cas de quota de stockage, les hypothèses précédentes sont conservées et l’erreur est affichée. Un export DCF distinct facilite la sauvegarde personnelle. Le service worker V4 contient la nouvelle interface mais exclut toujours les appels contenant des clés.
