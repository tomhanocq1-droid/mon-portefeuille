# Radar personnel · V6.1

## Essayer le Radar sur iPhone

1. Dans **Explorer**, ajoute une entreprise aux favoris ou crée une thèse. Pour tester une cible, renseigne le prix personnel dans la partie Valorisation de la thèse.
2. Ouvre **Radar**. Déplie **Mes références** pour voir les cours et exercices déjà enregistrés. Une première observation sert de point de départ. Le calendrier peut déjà afficher des publications à venir.
3. Pour obtenir un nouveau cours, ouvre la fiche entreprise et utilise **Actualiser le cours**. Pour chercher des résultats à venir, ouvre le mois concerné dans **Calendrier**. Sur le Radar, la flèche d’actualisation relit le catalogue SEC et les données locales.
4. Appuie sur un compteur pour filtrer les cartes. **À étudier** et **À revoir** comptent les sociétés avec un changement non lu dans les 30 derniers jours. **Résultats** regroupe celles avec une date connue dans les 30 prochains jours, aujourd’hui compris.
5. Les changements d’une même entreprise sont regroupés. **Détails et source** précise les dates, le seuil et la provenance. **Marquer lu** enlève l’événement des non-lus. **Masquer** le déplace dans **Masqués**, où **Réafficher** le rend visible. **Historique** permet de revoir les observations plus anciennes.
6. **Réexaminer ma thèse** ouvre le brouillon de la thèse de l’émetteur. Seul l’enregistrement ajoute une révision. Le Radar n’envoie aucun ordre et ne change aucun statut d’investissement.

## Entreprises et données

Les positions ouvertes, les favoris Nasdaq, les thèses actives et les scénarios personnels confirmés sont prioritaires. Avec Quality Growth, le catalogue fournit aussi une sélection à 5/6 et 6/6 avec six indicateurs disponibles. Depuis la [V6.2](STRATEGIES-V6.2.md), les autres stratégies suivent les entrées et sorties de leur sélection sur deux relevés complets de la même version. Une entreprise déjà retenue est comparée lorsqu’elle sort de ce groupe. La consultation d’une fiche déclenche une vérification. La première observation d’une nouvelle société ne permet pas de reconstituer des franchissements antérieurs.

Le rapprochement repose sur la place XNAS, le symbole et l’identifiant CIK de la SEC. Un symbole absent du catalogue ou sans CIK exploitable ne produit pas de comparaison automatique. Les relevés d’émetteurs différents restent séparés. En cas de disparition ou de changement du CIK, la dernière référence personnelle est conservée et la comparaison est suspendue. La rubrique Mes références le signale. Les thèses clôturées et archivées conservent leurs révisions et ne déclenchent plus de surveillance personnelle. Une position toujours détenue ou une entreprise en favori reste suivie.

L’application vérifie les observations au démarrage, au retour au premier plan, lors de la réception d’un catalogue et lors des mises à jour de la fiche, du portefeuille, du calendrier et des convictions. La date de vérification est locale. Une relecture à l’identique conserve la date de la référence, et un échec réseau ne signale pas de nouveau catalogue. Le cours et les comptes possèdent leurs propres dates, consultables dans les références et les détails de l’événement.

## Règles de comparaison

La V6.1 reprend les [six critères financiers](CALCULS.md), les [hypothèses personnelles](CONVICTIONS-V6.md) et les [conventions du DCF](VALORISATION.md). Les seuils de variation ci-dessous sont des conventions d’affichage de cette version, indépendantes du score.

| Observation | Détection |
| --- | --- |
| Prix cible | Cours précédent supérieur ou égal à la cible, puis cours strictement inférieur à la même cible dans la devise de la thèse |
| Marge de sécurité | Passage dans un sens ou dans l’autre de la limite personnelle, égalité comprise du côté suffisant. La marge vaut (valeur par action − cours) / valeur par action |
| Écart important | Valeur absolue de la marge franchissant 30 %. Une valeur négative indique un cours supérieur à l’estimation du modèle |
| Critère financier | Bascule de validé à non validé, ou l’inverse, avec deux valeurs disponibles |
| Qualité | Variation du total sur six avec les six critères évaluables des deux côtés |
| Endettement | Hausse d’au moins 1 du multiple dette nette / FCF. Une baisse du FCF peut aussi l’expliquer |
| Croissance et marges | Recul d’au moins 3 points du taux annualisé du CA ou du FCF sur cinq ans ou de la marge moyenne de FCF. Le même seuil vaut pour les marges opérationnelle et de FCF annuelles quand les deux détails sont disponibles |
| Hypothèse personnelle | Passage d’une hypothèse financière respectée à non respectée, à version de thèse identique. Une condition de réexamen suit le chemin inverse. Les vérifications qualitatives restent manuelles |
| Fraîcheur | Franchissement de 550 jours depuis la clôture pour la thèse ou de 90 jours depuis la confirmation du DCF central |
| Publications | Prochaine date connue par société, avec la distinction entre saisie personnelle et Finnhub. Une date sans confirmation reste identifiée comme telle. Les nouveaux comptes annuels invitent à revoir la thèse associée |

Deux exercices annuels sont comparés si leurs clôtures sont espacées de 345 à 385 jours et que la méthode, la devise et la base des actions restent compatibles. Un changement de méthode ou une rupture d’exercice crée une nouvelle référence. Une correction du même exercice est identifiée séparément. La disparition d’un chiffre ne crée jamais de perte de critère. Un montant absent ne vaut pas zéro. Un détail annuel peut arriver après le catalogue sans effacer le dernier détail utile.

La valorisation utilise le dernier scénario central personnel enregistré ou, à défaut, celui rattaché à la thèse. La marge exige un modèle confirmé depuis 90 jours au plus, une valeur par action positive et des cotations comparables. La marge visée de la thèse est prioritaire sur le réglage général. Changer les hypothèses, le seuil ou la devise ne vaut pas franchissement par le cours.

Le Radar relit les cotations Nasdaq validées par la fiche, âgées de quatre jours au plus lors de leur collecte et avec cinq minutes de tolérance d’horloge. Un franchissement est observé entre les deux cours datés. L’heure de détection correspond au relevé, sans prétendre connaître l’heure exacte du franchissement. Les cours manuels et montants du portefeuille convertis en euros restent exclus des franchissements. Une actualisation du portefeuille seule peut donc laisser le Radar inchangé. Le Radar ne demande aucun cours supplémentaire à Twelve Data et ne parcourt pas le marché par requêtes individuelles. Il réutilise le calendrier disponible. Les quotas, le cache et le budget de 0 € restent inchangés.

## Historique et confidentialité

Le document privé `mp-radar-v61` possède un schéma de version 1. Il sépare les dernières observations datées des événements. Sa taille dépend des sociétés suivies et de l’historique effectivement créé. Les comptes publics et les cotations restent dans les caches existants. Une sauvegarde JSON est personnelle et doit rester privée.

- Une référence associe le titre à sa dernière clôture, aux dates de la source et de détection, aux indicateurs comparables, au dernier détail utile, au cours, à la valorisation, à la publication connue et à la version de thèse.
- Un `RadarEvent` possède un identifiant unique, une clé de déduplication, une société, une catégorie, une priorité, des valeurs et dates d’origine et d’arrivée, un seuil, une explication, une source, une stratégie ou une version de thèse, un état et les dates de création et de modification. Le classement favorise les positions, les hypothèses importantes, les seuils personnels, les titres suivis puis la sélection Quality Growth.
- La clé réunit le titre, le type, l’indicateur ou la règle et le repère pertinent, comme l’exercice, la date de publication ou l’heure du cours. Une nouvelle lecture du même relevé conserve les identifiants et les états, y compris les éléments masqués.
- La sauvegarde V6.1 utilise le format 2 de `convictionBackup`. Elle inclut les références et l’historique, sans clés API. Le format 1 de la V6.0 et les sauvegardes de portefeuille précédentes restent acceptés et préservent le Radar local. La restauration est validée avant écriture. Le journal de reprise de la V6 intègre la nouvelle clé et reste compatible avec les anciens journaux.
- Le stockage local peut se remplir. Une erreur laisse la dernière version lisible et signale la suspension du suivi. L’historique n’est pas purgé automatiquement. Si le volume devient important, une migration vers IndexedDB devra conserver les identifiants, vérifier le nombre d’événements et permettre un retour à la copie initiale.

## Notifications et évolution possible

La V6.1 compare les données quand l’application est ouverte. Elle ne demande aucune autorisation de notification. Une évolution Web Push sur iPhone nécessiterait l’ajout de la PWA à l’écran d’accueil et un consentement déclenché par une action de l’utilisateur. [Conditions de Web Push sur iOS décrites par WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)

Un envoi pendant la fermeture nécessiterait un service d’envoi, la protection des abonnements et la gestion du désabonnement. L’option à étudier serait un avis générique sur la disponibilité de nouveaux comptes publics, avec comparaison personnelle sur l’appareil à la réouverture. [Fonctionnement de la Push API](https://developer.mozilla.org/en-US/docs/Web/API/Push_API) Aucun serveur privé, abonnement, envoi de stratégie ou de transaction à GitHub Actions n’est activé.

## Vérifications

Les tests unitaires sont dans `tests/radar.test.mjs`. Les parcours tactiles Chromium et WebKit sont dans `tests/radar-browser.mjs`. Ils utilisent des émetteurs fictifs, des réponses isolées et deux profils de navigateur. Les captures iPhone de l’archive de vérification commencent par `radar-`. Les tests de transition PWA contrôlent le cache et la conservation de `mp-v1`.
