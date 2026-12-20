# État initial du 20 décembre 2026

Référence de départ `68621f85e0f481e5afeb3ece1fbab5afec7fdb4c`, version 6.2.0. Contrôle de syntaxe des 52 fichiers JavaScript d’application, de traitement et de test, des références de navigation et des identifiants HTML. Les 198 tests de départ réussissent. Aucune dépendance d’exécution distante, aucune instruction d’effacement global du stockage. L’audit porte sur le dépôt public et les essais isolés. Il ne donne aucun accès au portefeuille de l’iPhone.

## Diagnostic avant développement

| Périmètre | Fonctionnement observé et conséquence |
| --- | --- |
| Interface | HTML, CSS, modules JavaScript, navigation via historique et événements. Les requêtes d’une fiche peuvent se finir après un retour. Conserver les protections par identifiant de vue et vérifier le CIK avant d’ouvrir un ancien titre. |
| Portefeuille | Opérations, cours, favoris, dates manuelles et historique en euros dans `mp-v1`. Une valorisation du portefeuille en euros ne constitue pas un cours Nasdaq en dollars. Le classement public ne doit pas importer ce module. |
| Analyse | `core.js` évalue les six ratios. `valuation.js` distingue flux d’entreprise et flux actionnaire, refuse une perpétuité supérieure ou égale à l’actualisation. Une hypothèse indicative ne valide jamais le septième critère. |
| Recherche | `research.js` normalise les états obsolètes et propose des filtres. Les fiches annuelles sont chargées à la demande. Le catalogue et le détail peuvent changer à des instants différents. Vérifier dates, version, symbole, CIK et valeurs avant notation. |
| Sources | Collecte incrémentale quotidienne jusqu’à 250 émetteurs, erreurs 403/429 bloquantes, fréquences espacées. Un passage quotidien sur le catalogue ne signifie pas que chaque dépôt a été retéléchargé. |
| Surveillance | Radar, thèses et stratégies sont locaux, avec versions, verrous, sauvegardes et journal de restauration. Le Radar dépend de l’ouverture de l’application. La recherche quotidienne nécessite un traitement serveur séparé. |
| Réseau | Clés contenues uniquement sur l’appareil. Cotations sérialisées, cache de 15 minutes, historique et budget partagé. Les dates Finnhub sans indicateur de confirmation restent inconnues. |
| PWA | Cache d’interface versionné et migration des données SEC. Un échec réseau doit conserver le dernier rapport valable et afficher sa date, y compris si un fichier récent est illisible. |
| Vérifications | Tests unitaires, parcours Chromium et WebKit, essais de récupération et captures. La validation sur appareil physique reste distincte. |

## Couverture réelle

Le catalogue produit à 05 h 51 UTC contient 3 394 lignes. 2 132 ont au moins un indicateur exploitable, 1 222 sont sans indicateur, 34 ont des comptes trop anciens et six n’ont pas de fichier. Sur les 2 132 premières, 20 disposent des six ratios, dont quatre valident au moins cinq critères. Aucun écart sur les six états entre le moteur historique et le modèle Quality Growth pour les lignes exploitables. Aucun écart entre les données du catalogue et les fichiers associés sur CIK, clôture, valeurs et date de collecte.

Risques principaux identifiés dans les dossiers incomplets et les différences de périmètre des actions. Les formules historiques sont conservées. Les cinq exercices moyens nécessitent cinq valeurs complètes. Les croissances sur cinq ans exigent six clôtures. Le FCF standard exige un investissement corporel identifié. Une dette absente ne vaut jamais zéro. Les hypothèses de la méthode FCFE approchée ne déduisent pas deux fois la dette.

## Droits et confidentialité

- La [SEC autorise la réutilisation des dépôts publics](https://www.sec.gov/about/webmaster-frequently-asked-questions). Les rapports publics se limitent aux faits comptables, identifiants, dates, calculs et textes produits par le moteur. Le [rapprochement de tickers](https://www.sec.gov/search-filings/edgar-search-assistance/accessing-edgar-data) n’est pas garanti exhaustif. Les contrôles d’identité restent nécessaires.
- Le [répertoire Nasdaq](https://www.nasdaqtrader.com/trader.aspx?id=symboldirdefs) est la source de périmètre de la collecte existante. Aucune licence générale de redistribution de prix, de calendrier, d’indice ou de répertoire brut n’a été établie. La recherche ne publie aucun de ces jeux. Le [Nasdaq-100](https://www.nasdaq.com/products/global-indexes/licensing-and-etps) ne doit pas être remplacé par un ETF.
- L’accès individuel [Twelve Data](https://support.twelvedata.com/en/articles/18932660-how-you-can-use-the-data) et la [licence personnelle Finnhub](https://api.finnhub.io/pricing) ne sont pas utilisés pour alimenter des rapports publics. À défaut d’autorisation de redistribution, ces données restent dans le navigateur. Les tâches publiques ne lisent pas les comptes, choix, clés ou analyses personnelles.
- Le [déclenchement programmé de GitHub](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) ne démarre que sur la branche par défaut et peut subir du retard. Prévoir un second passage sans doublon et une vérification automatique indépendante sur la branche de test.
