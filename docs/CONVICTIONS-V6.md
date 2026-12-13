# Convictions et DCF inversé · V6.0

## Essayer la V6 sur iPhone

1. Dans **Explorer**, ouvre une entreprise et touche **Créer ma thèse**. Une phrase suffit pour commencer. Tu peux ensuite préciser l’horizon, le niveau de conviction, le statut, les risques et les conditions de réexamen.
2. Dans **Hypothèses**, choisis un indicateur et un seuil. Par exemple, pour suivre une croissance du FCF supérieure à 10 %, sélectionne le CAGR du FCF sur cinq ans, le signe `>` et saisis `10`. Enregistre la thèse.
3. Dans la fiche entreprise, ouvre **Valorisation → Les attentes intégrées dans le cours**. Utilise le cours disponible ou saisis un cours de référence dans la devise du scénario. Touche les barres pour lire le détail. **Rattacher la valorisation à ma thèse** ouvre un brouillon à enregistrer.
4. Dans **Convictions → Mes thèses**, ouvre la thèse pour voir les valeurs initiales et actuelles. **Réexaminer ma thèse** ajoute une révision. **Historique des révisions** permet de relire chaque version avec ses risques, ses objectifs, sa valorisation et ses changements. Les favoris restent accessibles dans **Convictions → Favoris**.

Les numéros de version suivent l’ordre d’enregistrement. Chaque nouvelle révision conserve l’identifiant de la précédente et l’heure indiquée par l’appareil. Après un changement d’appareil, un décalage d’horloge est signalé dans l’historique si la date recule. Les anciennes révisions dépourvues de ce lien restent lisibles dans leur ordre d’origine.

Un brouillon se conserve sur l’appareil au fil de la saisie. Si l’espace manque, le formulaire le signale et permet d’exporter la saisie avant de fermer.

## Comment lire le suivi

Une hypothèse financière combine un indicateur, sa période, un opérateur, un seuil et une importance. L’application peut tester une borne stricte, une borne inclusive, l’égalité ou un intervalle inclusif. Le champ accepte les pourcentages en unités usuelles. Le moteur conserve 10 % sous la forme `0.10`. La dette nette / FCF s’exprime en multiples.

| Indicateurs disponibles | Période observée |
| --- | --- |
| Croissance annualisée du chiffre d’affaires et du FCF | Cinq ans entre deux bornes positives, avec six exercices consécutifs |
| ROCE moyen, marge de FCF moyenne | Moyenne arithmétique des cinq exercices annuels |
| Dette nette / FCF, marge opérationnelle, marge de FCF, ROCE | Dernier exercice annuel disponible |
| Évolution du nombre d’actions | Variation cumulée sur cinq ans |
| Dilution annuelle | Variation des actions moyennes de base entre deux exercices consécutifs, si le périmètre des actions est comparable |
| Baisses consécutives du FCF | Zéro, une ou deux baisses à partir des trois derniers exercices consécutifs documentés |

Le FCF historique correspond au flux de trésorerie des opérations moins les investissements corporels retenus par le screener. Le ROCE suit la convention de clôture de l’application. Les six mesures du screener proviennent de son calcul existant. [Formules des six critères](CALCULS.md)

Le compteur « Hypothèses respectées » porte sur les hypothèses financières dont la valeur et l’exercice sont utilisables. Il affiche à part celles qui restent à vérifier. Au-delà de 550 jours depuis la clôture, la donnée est ancienne. Un exercice inconnu ou futur, un périmètre incompatible ou une valeur absente empêchent l’évaluation. Une hypothèse qualitative attend toujours une vérification personnelle. L’importance sert à décrire la priorité de l’utilisateur. Le compteur accorde le même poids à chaque hypothèse évaluable.

Les conditions de remise en question sont évaluées à part. Atteindre une condition fait apparaître un point à réexaminer. La thèse conserve son statut personnel jusqu’à une modification de l’utilisateur. La clôture de l’exercice, la date de mise à jour des données SEC et la date de sauvegarde sont trois repères distincts. La prochaine publication vient du calendrier disponible sur l’appareil. Si le symbole correspond désormais à un autre identifiant SEC, la comparaison et la prochaine publication sont suspendues. Les versions précédentes restent consultables. En cas d’échec de la consultation, le bouton d’actualisation permet de réessayer.

## Retrouver la croissance implicite

Le DCF inversé cherche la croissance annuelle constante `g` qui ramène la valeur par action au cours de référence. Il appelle le même moteur que le DCF classique à chaque essai. Les projections sont annuelles, de 5 à 10 ans, avec des flux actualisés en fin d’exercice.

- Le flux de l’année `t` vaut `F₀ × (1 + g)^t`.
- La valeur terminale à l’année `n` vaut `Fₙ × (1 + g∞) / (r − g∞)`. Le taux terminal doit rester strictement inférieur au taux d’actualisation.
- En **FCFF**, le moteur actualise les flux au coût moyen pondéré du capital. Il retranche la dette nette et les ajustements saisis une fois, puis divise par le nombre d’actions. Une trésorerie nette peut rendre l’ajustement négatif.
- En **FCFE**, le moteur actualise les flux au coût des fonds propres et divise directement la valeur obtenue par le nombre d’actions. Le **FCFE approché** conserve l’hypothèse explicite d’un emprunt net nul. [Méthodes du DCF classique](VALORISATION.md) · [Valorisation des capitaux propres et de l’entreprise, NYU Stern](https://pages.stern.nyu.edu/~adamodar/New_Home_Page/background/valintro.htm)

La recherche procède par dichotomie entre la borne numérique `−1 + Number.EPSILON` et `1`, soit une croissance supérieure à −100 % et au plus égale à +100 %. Avec un flux initial positif et des hypothèses admissibles, la valeur par action augmente avec la croissance. Le solveur vérifie que le cours est entre les valeurs aux bornes, puis effectue au plus 128 itérations. Il accepte un résultat si l’écart absolu entre le cours recalculé et la référence est au plus `cours × 10⁻⁸`. Un flux initial nul ou négatif, un cours non positif, une devise incompatible, un dépassement numérique ou une solution hors de cette plage donnent un motif d’indisponibilité.

**Exemple de contrôle fictif.** Un FCFE de 100 M€, 10 millions d’actions, une actualisation de 10 % et une croissance nulle pendant et après la projection donnent 100 € par action. À ce cours, le DCF inversé retrouve 0 %. Avec les mêmes flux avant financement, le même taux pris comme WACC et 30 M€ de dette nette, le cours correspondant en FCFF est 97 €. Les montants et nombres d’actions saisis en millions sont convertis en unités par le formulaire existant.

Le graphique présente l’historique comparable, la croissance implicite et l’hypothèse du scénario. Le CAGR historique s’affiche pour le FCFE approché sur le même FCF après investissements corporels, la même devise et le même exercice. Un scénario FCFF, un FCFE saisi à la main ou un FCF élargi requiert une autre base de comparaison. Le résultat exprime une conséquence des paramètres choisis. Le scénario peut être indicatif, en brouillon ou personnellement confirmé.

Un cours Twelve Data utilisé automatiquement doit correspondre au symbole, à la devise et aux règles de fraîcheur du DCF (au plus quatre jours, avec cinq minutes de tolérance d’horloge). Le cours manuel porte la date de saisie. La thèse distingue le cours de référence du dernier cours de marché connu et conserve la provenance des deux quand ils sont disponibles.

## Données locales et restauration

| Stockage | Contenu |
| --- | --- |
| `mp-v1` | Portefeuille existant, transactions, favoris, mesures de la courbe, événements personnels et clés locales |
| `mp-analysis-v4` | Seuil de valorisation, scénarios DCF et brouillons existants |
| `mp-convictions-v6` | Document privé de schéma 1 contenant thèses, révisions, brouillons et cours de référence personnels |
| `mp-restore-v6-pending` | Journal temporaire de restauration, supprimé à la fin de l’opération |
| Caches publics SEC, cours et calendrier | Données consultées et datées, gérées séparément des thèses |

L’ouverture d’une ancienne installation conserve les stockages existants. La première écriture d’une conviction crée le nouveau document. **Réglages → Exporter la sauvegarde JSON** réunit portefeuille, convictions et hypothèses DCF. Les clés API de l’appareil sont exclues de ce fichier. La sauvegarde contient les notes et les transactions personnelles en clair.

Une restauration V6 valide l’ensemble avant d’écrire. Le journal conserve les trois anciennes valeurs pour pouvoir les rétablir si une écriture échoue ou si l’application est interrompue. La restauration garde les clés déjà présentes sur l’appareil destinataire. Une sauvegarde de portefeuille antérieure à la V6 restaure le portefeuille et laisse en place les convictions et les hypothèses DCF de l’appareil. Un schéma inconnu ou une thèse endommagée déclenche un message de récupération.

Le stockage local convient à cette version personnelle. Une migration vers IndexedDB pourrait être mesurée sur de gros historiques de révisions. Elle nécessiterait un import vérifié en parallèle de l’original, une vérification des versions et de leurs identifiants, puis un basculement après validation.

## Modèle et dépendances

| Entité | Identité et contenu |
| --- | --- |
| Strategy / StrategyVersion | La V6.0 propose Quality Growth ou « Sans stratégie ». Le modèle conserve les six critères historiques et le seuil personnel de marge de sécurité. L’identifiant de version comprend la définition V1 et son seuil. Chaque révision en copie les critères et les dates. |
| InvestmentThesis | Identifiant stable de thèse, titre, place XNAS, ticker, CIK SEC si connu, dates et versions. Un changement de CIK nécessite de vérifier l’émetteur. |
| ThesisVersion | Identifiant et dates de la révision, texte, statut, horizon, conviction personnelle, stratégie, cibles, conditions et instantanés au moment de l’enregistrement. |
| ThesisCondition | Identifiant, dates, rôle d’hypothèse ou de condition de réexamen, type financier ou qualitatif, mesure et période, opérateur, seuil, importance, note et valeur initiale. |
| FinancialSnapshot | Identifiant, date de capture, émetteur, exercice, devise, mise à jour et méthode de la source, indicateurs connus. La dernière observation est actualisée séparément des révisions enregistrées. |
| ValuationSnapshot | Identifiant, date, émetteur, trois scénarios et hypothèses, scénario sélectionné, cours, devise, rendement exigé, valeur intrinsèque, croissance implicite et comparaison disponible. |

Les moteurs de calcul sont dans `valuation.js` et `convictions.js`. Le stockage et la reprise sont dans `conviction-store.js`. L’interface des thèses et celle du DCF inversé utilisent ces modules et le contexte de la fiche entreprise. Le catalogue et le cache des comptes sont réutilisés. Les détails annuels nécessaires aux thèses suivies se chargent en série. L’inversion et la consultation des versions enregistrées fonctionnent localement.

Les versions suivantes peuvent rattacher un **RadarEvent** à une thèse et à deux observations datées avec une clé de déduplication, une **Decision** à une version de stratégie et de thèse, puis un **WeeklyReview** à une semaine et aux identifiants des événements et décisions inclus. Ces entités relèvent respectivement des versions 6.1, 6.3 et 6.4. L’éditeur de stratégies relève de la 6.2. Les données nécessaires à leur futur historique devront être enregistrées à la date d’observation.

## Sources et limites d’exploitation

Les comptes proviennent des dépôts publics SEC EDGAR, prétraités dans le dépôt. La disponibilité dépend de la couverture comptable et des concepts publiés. Cette version compare les exercices annuels disponibles. [Documentation officielle des API EDGAR](https://www.sec.gov/search-filings/edgar-application-programming-interfaces)

Les cotations utilisent la clé personnelle Twelve Data et la file de requêtes existante. Les dates de publication utilisent le calendrier Finnhub accessible à l’utilisateur. La V6.0 fonctionne dans le budget existant de 0 € par mois. La réutilisation commerciale, la redistribution et la durée de conservation des données de marché dépendent des contrats du fournisseur et de la place concernée. Une diffusion à d’autres utilisateurs demanderait de vérifier ces droits et les licences correspondantes. [Conditions de Twelve Data](https://twelvedata.com/terms) · [Licences commerciales Finnhub](https://api.finnhub.io/pricing-startups-and-enterprise)

La synchronisation des observations a lieu lorsque la PWA est ouverte et reçoit les données. Le portefeuille, les notes, les stratégies et les cours manuels restent sur l’appareil. Les tests navigateur utilisent un émetteur fictif et des réponses de test isolées. Les résultats décrivent le processus de suivi de la thèse.
