# Recherche quotidienne · méthode recherche-1.0

## Utilisation

Le premier écran propose un dossier à étudier ou motive l’absence de sélection. Ouvrir le rapport pour voir les critères, les sources et les hypothèses, puis ouvrir la fiche pour poursuivre l’analyse. Les réglages donnent accès au portefeuille, aux opérations, aux imports, à Explorer et aux convictions. Le raccourci local `#portefeuille` ouvre directement les outils historiques. Les quatre destinations principales restent accessibles en revenant à Découverte.

Le programme ne donne aucun ordre. Sa note est un indicateur d’intérêt documentaire. Elle ne mesure ni une probabilité ni un rendement futur. Les textes résultent de règles vérifiables. Aucune API de génération de texte n’intervient.

## Collecte et première sélection

Le [traitement SEC](../scripts/build-sec-data.mjs) met à jour le périmètre Nasdaq et les comptes annuels. Jusqu’à 30 dossiers suivis depuis au moins 20 heures sont prioritaires dans le budget existant de 250 titres, les plus anciens d’abord. Les comptes arrivent par roulement. En cas de refus des sources, les dernières données valides sont conservées.

Le [lecteur](../scripts/discovery-ledger.mjs) refuse un catalogue vieux de plus de 40 heures, un univers de moins de 1 000 lignes, des titres en double ou une rupture majeure de couverture. Les compteurs ont des sens différents.

1. **Catalogue** rassemble les symboles du répertoire après exclusion des instruments non retenus par le traitement existant.
2. **Examinées** compte les lignes de méthode SEC 3 en USD, avec un CIK, un statut exploitable, une collecte de moins de 35 jours et une clôture d’au plus 550 jours. Les dates, le symbole, l’identité et les six valeurs doivent correspondre entre catalogue et détail.
3. **Présélection** impose quatre critères historiques évaluables sur six, des actions de clôture comparables et positives, une clôture de moins de 461 jours, trois exercices consécutifs, un CA, un résultat opérationnel et un FCF positifs ainsi qu’au moins un profil admissible.
4. **Admissibles** applique un seuil de 65/100 avant exclusion des émetteurs déjà choisis depuis moins de 30 jours. En l’absence de candidat, la journée sans sélection est conservée. Le meilleur score prime, puis le nombre de critères évaluables, la clôture la plus récente et enfin l’ordre alphabétique du symbole.

## Profils et score

Chaque ligne totalise 100 points. Dans chaque composante, le poids est multiplié par le nombre de conditions vraies divisé par le nombre de conditions prévues. Les données absentes ne rapportent rien. Le détail indique combien de conditions ont pu être évaluées. Seule la somme finale est arrondie au dixième pour le classement. Les sept critères de la V6.2 restent séparés de cette note.

| Profil | Qualité | Croissance | Valorisation | Dynamique | Maîtrise des risques | Fiabilité |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Quality | 32 | 14 | 12 | 12 | 16 | 14 |
| Value | 17 | 8 | 35 | 10 | 18 | 12 |
| Growth | 18 | 31 | 12 | 17 | 10 | 12 |
| Turnaround | 10 | 10 | 10 | 39 | 19 | 12 |

- **Qualité** vérifie ROCE moyen > 15 %, marge FCF moyenne > 10 %, FCF positif trois ans et bénéfice positif trois ans.
- **Croissance** vérifie CA et FCF annualisés à cinq ans > 10 % chacun, puis hausse annuelle du CA et du bénéfice net.
- **Valorisation** vérifie le septième critère personnel, un PER positif < 15 et un rendement du FCF > 5 %.
- **Dynamique** vérifie deux hausses successives de la marge opérationnelle et du FCF, puis une hausse sur un an du bénéfice et de la marge de FCF.
- **Maîtrise des risques** vérifie dette nette / FCF < 3, absence de dilution à cinq ans, marge opérationnelle positive et baisse de la dette nette sur un an.
- **Fiabilité** accorde un point de contrôle pour chacun des éléments suivants. Six ratios disponibles, au moins cinq disponibles, clôture de moins de 401 jours, actions comparables et trois exercices consécutifs. La complétude est donc graduelle.

Quality exige les quatre validations de qualité et le seuil d’endettement. Growth exige les quatre validations de croissance, une marge opérationnelle positive et une dette sous le seuil. Si la dette est inconnue, ROCE et marge de FCF doivent tous deux franchir leurs seuils. Turnaround exige deux hausses successives de la marge opérationnelle et du FCF, une hausse du bénéfice et une diminution de la dette nette. Value exige les trois conditions de valorisation, une dette sous le seuil, des bénéfices et une marge opérationnelle positifs.

Le meilleur profil admissible est retenu. Un avantage concurrentiel, des prévisions, des catalyseurs ou un consensus ne se déduisent pas automatiquement de ces ratios. La description d’Adobe est une synthèse de la [présentation officielle de l’activité dans le 10-K](https://www.sec.gov/Archives/edgar/data/796343/000079634326000003/adbe-20251128.htm). Pour [Paylocity au 30 juin 2026](https://www.sec.gov/Archives/edgar/data/1591698/000159169826000069/pcty-20260630.htm), le chiffre des ventes contractuelles exclut les intérêts sur les fonds des clients. Le FCF historique de 497,100 M$ correspond à 533,252 M$ de flux opérationnels moins 36,152 M$ d’investissements corporels. Les 69,302 M$ versés pour des logiciels internes immobilisés seraient à déduire en plus pour une analyse élargie. La description et les précisions comptables sont liées à l’identifiant du dépôt. Elles n’interviennent pas dans le classement. Les autres descriptions restent absentes lorsqu’elles ne sont pas documentées.

## Prix, modèles et autorisations

Les [six ratios](CALCULS.md) et le [DCF](VALORISATION.md) réutilisent les moteurs existants. La septième vérification exige une marge de sécurité au moins égale au seuil personnel sur un scénario central confirmé dans les 90 jours avec cours comparable datant de quatre jours au maximum. Le rapport public ne dispose ni du scénario personnel ni d’un flux de prix redistribuable. Son septième résultat reste indisponible et le poids de valorisation non acquis. Le profil Value est donc réservé aux données personnelles vérifiables sur l’appareil. Il ne peut pas remporter la sélection publique dans cette configuration.

Les trois scénarios sont des hypothèses sur cinq ans à partir du FCF annuel approché pour l’actionnaire, sans retrait supplémentaire de la dette. Croissance du flux, taux d’actualisation et croissance terminale valent respectivement 2 %, 12 %, 1 % en pessimiste, 5 %, 10 %, 2 % au centre et 8 %, 9 %, 2,5 % en optimiste. La valeur terminale est le dernier flux multiplié par un plus la croissance terminale, divisé par la différence entre actualisation et croissance terminale. Les flux et la valeur terminale sont actualisés puis divisés par les actions en circulation. Les hypothèses ne changent jamais automatiquement les DCF enregistrés.

## Exploitation et conservation

- [GitHub Actions](../.github/workflows/discovery.yml) effectue un essai indépendant sur la branche de développement. Sur la branche principale, la première tentative est à 7 h 55, la reprise à 8 h 32, heure de Paris. Les heures se règlent dans les deux lignes cron avec le fuseau [Europe/Paris](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#onschedule). GitHub peut retarder une tâche. Un lancement manuel reste sans écriture sauf option explicite sur main.
- Chaque date produit une archive publique dans `data/discovery/AAAA-MM-JJ.json`. Création exclusive, refus d’écraser une journée, contrôle de cohérence et index mis à jour en dernier. Les changements de méthode exigent une nouvelle version. Une ouverture hors connexion conserve le dernier dossier valide et les archives déjà lues, dans la limite du cache de l’appareil. Une seconde copie de l’index public est conservée dans IndexedDB, base mp-research-public-v7. À la réouverture, le plus récent des deux index valides est privilégié. Cette copie ne contient ni clé ni transaction.
- **Surveillance** compare les observations identifiées par place, ticker et CIK. Un nouvel exercice déclenche une comparaison des critères connus, une variation de marge d’au moins trois points, de FCF d’au moins 20 % ou de DCF indicatif d’au moins 15 % à base comparable. Les 10-Q comparent deux trimestres autonomes à un an d’intervalle. Les flux cumulés ne sont jamais présentés comme des flux trimestriels. Les estimations annuelles restent inchangées en attente des comptes annuels.
- Les cours et la relecture personnelle de Value nécessitent les données locales. La consultation du rapport limite les lectures aux cours de la sélection et d’un dossier antérieur par passage, avec priorité aux échéances. Le budget partagé, le cache et le blocage sur quota s’appliquent. Un écart de 7 % au cours initial est signalé, tout comme un cours dépassant de plus de 20 % le DCF central indicatif pour les dossiers suivis validant au moins cinq critères.
- **Historique** calcule les variations de prix USD hors frais et dividendes à 7, 30, 90 et 365 jours civils. Une référence doit être disponible le jour de la sélection et horodatée au plus tard à la publication. Le cours de fin doit avoir été observé à l’échéance exacte. Aucun report sur une autre séance. Les points sont immuables et locaux dans `mp-research-marks-v7`. Les reports, week-ends, absences de cours ou fractionnements connus peuvent laisser des trous. Les statistiques distinguent toutes les sélections, les échéances et les paires mesurées. Aucun remplacement du Nasdaq-100. Les performances sont théoriques, sans rendement total ni comparaison indicielle tant qu’une source autorisée manque.

## Suite

Les notifications iOS demandent une PWA installée, une action volontaire, un abonnement Push et un service d’envoi avec clés privées hors du dépôt. [Conditions WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/). Aucun abonnement ni infrastructure supplémentaire activés. Les événements datés et les archives constituent la source d’un futur envoi dédoublonné. Un enrichisseur de texte facultatif pourrait consommer les faits publics après classement sans modifier ni score ni archives.

Le [diagnostic des sources et du stockage](AUDIT-V7.md) précise les droits et limites. En cas de retour à la V6.2, rétablir les modules de l’interface et le cache versionné du dernier déploiement, sans effacer les répertoires de rapports ni les stockages locaux. Conserver les actualisations SEC survenues entre-temps.
