# Mon Portefeuille V5.0

## Navigation

Les quatre onglets sont Accueil, Explorer, Favoris et Calendrier. La roue dentée de l’accueil ouvre les réglages. « Ajouter une opération » mène au formulaire et à l’import DEGIRO. « Historique » ouvre directement les écritures. Touche une position pour modifier son symbole, sa devise ou son cours manuel en euros. Le retour depuis une fiche ramène à sa liste et conserve la recherche.

## Système visuel

| Composant | Convention |
| --- | --- |
| Surfaces | Fond clair `#F5F6F8`, cartes blanches, séparateurs `#E5E7EB`, rayon principal de 22 px. |
| Texte | Police du système, chiffres tabulaires, encre `#111827`. Un bleu ou un vert foncé accompagne les petits caractères pour conserver leur lisibilité. |
| Action | Accent `#2563EB`. Icônes de trait locales. Chaque bouton à icône seule possède un nom accessible. |
| États financiers | Coche verte, croix rouge ou tiret gris. Les statuts et les messages donnent également leur signification en texte. |
| Mesures | Espacement en multiples de 4 px, cible de 44 px lorsque la largeur le permet, champs à 16 px. Les tableaux défilent à l’intérieur de leur carte. |
| Mouvement | Transition de 180 ms. La préférence système de réduction des animations les désactive. Une action sur l’étoile peut déclencher une brève vibration si le navigateur et l’appareil la prennent en charge. |
| Apparence | Clair par défaut. Sombre et Automatique sont disponibles dans Réglages. Le choix reste local dans `mp-appearance-v5`. |
| Écrans | Les cartes de portefeuille, les listes, les filtres et les graphiques utilisent les variables de `app.css`. Les composants d’analyse de `analysis.css` partagent ces couleurs. |

## Lecture financière

- La valeur d’accueil porte sur les titres en euros, hors liquidités. Une valeur partielle précise sa couverture. Le capital en positions inclut les frais d’achat attribués aux titres encore détenus. Le pourcentage de gain représente le résultat rapporté aux achats cumulés, frais inclus.
- Les cotations unitaires en euros de l’accueil n’incluent pas les clôtures précédentes comparables pour toutes les positions et leurs devises. La variation journalière du portefeuille peut donc rester indisponible. Une fiche ou un favori affiche la variation de séance lorsque la cotation du titre la fournit.
- La courbe relie les instantanés locaux. Pour enregistrer une nouvelle mesure, chaque position ouverte doit avoir reçu un cours en euros durant la collecte en cours. La collecte peut reprendre après fermeture et s’étaler sur plusieurs actualisations, dans une fenêtre maximale de six heures. L’horodatage correspond à la réception de la dernière cotation nécessaire. Une cotation manquante, un quota ou une saisie manuelle isolée ne crée aucun point. La liquidation complète enregistre une valeur de titres nulle et conserve le résultat réalisé et les dividendes nets.
- Une mesure unique apparaît sous forme de point. Le toucher et les flèches du clavier déplacent le curseur. Les graduations correspondent à la période affichée. Les achats et les ventes font aussi varier la valeur des titres.
- Explorer affiche 50 sociétés à la fois. Les filtres portant sur un ratio exigent une valeur connue. Le secteur n’est proposé que lorsqu’il est fourni. Le classement par décote et le score global utilisent le scénario personnel enregistré. Les fiches affichent distinctement les simulations. Une société en attente de collecte reste identifiable comme telle.
- Les favoris réutilisent `watch` dans `mp-v1`. Leur consultation utilise les comptes, cotations et dates déjà disponibles, sans rafale de requêtes. En l’absence de date, aucune prochaine publication n’est déduite des années passées.

Les six seuils de qualité et le calcul DCF sont décrits dans [les conventions financières](CALCULS.md). La jauge représente le rapport cours / valeur centrale, de 0 à 200 %, avec des limites à 80 % et 120 %. Le texte donne le rapport réel même au-delà de l’échelle. Le critère de valorisation compare la marge de sécurité au seuil personnel enregistré.

## Conservation des données

Les transactions, les clés, les favoris, les instantanés, les paramètres DCF et les caches conservent leurs clés de stockage. Le code de présentation n’exige aucune migration des données personnelles. Le bouton d’export JSON garde les clés API sur l’appareil. Les opérations sont également exportables en CSV. Les hypothèses DCF disposent de leur propre export.

## Vérification visuelle

Les tests navigateur couvrent les deux moteurs Chromium et WebKit. Les captures comparatives utilisent des contextes de navigation isolés à 402 × 874 points, avec un facteur d’échelle de 3. Les mêmes positions de démonstration sont utilisées pour les deux versions. Les fondamentaux de la fiche Microsoft proviennent du jeu public SEC. Le marquage « DÉMONSTRATION » appartient aux captures comparatives. Aucun profil navigateur personnel n’intervient.

Les fichiers `avant-*` et `apres-*` figurent dans l’archive de la vérification GitHub Actions. L’ancienne vue Favoris correspond au filtre de l’ancien screener. Le panneau de filtres avancés et le thème sombre sont propres à la V5. L’émulation couvre le moteur et la taille d’affichage. La restitution vocale VoiceOver, le clavier natif et la Dynamic Island nécessitent un appareil physique pour une validation matérielle.

