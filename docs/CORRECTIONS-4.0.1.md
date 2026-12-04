# Correctif 4.0.1 — attentes réseau et PWA

## Défauts reproduits

- Une requête annulée n’était pas retirée de la file Twelve Data, même après fermeture de la fiche.
- L’attente du verrou partagé entre onglets n’avait pas de durée maximale.
- Après une réponse 429, les positions suivantes prolongeaient le cycle au lieu de rendre la main.
- Une date future dans le suivi des quotas pouvait provoquer une attente de plusieurs jours.
- Un cache SEC plein transformait une réponse réseau valide en erreur de chargement.

Les tests de régression correspondants ont d’abord été exécutés sur le code précédent : cinq échecs dans `request-runtime.test.mjs` et un échec dans `service-worker.test.mjs`. Ils réussissent après correction.

## Comportement corrigé

L’accueil affiche la position en cours et les attentes liées au quota. Le bouton permet d’arrêter le cycle. Chaque cours complet, converti en euros si nécessaire, est enregistré et affiché dès réception. Une annulation conserve les réponses déjà reçues et le portefeuille précédent. L’historique n’ajoute une mesure que lorsque le cycle complet réussit.

Le plafond de huit symboles par cycle est conservé. Les positions les moins récemment actualisées passent en premier au cycle suivant, pour que les dernières positions des grands portefeuilles soient également traitées. Le budget partagé reste limité à 750 appels quotidiens, espacés d’au moins neuf secondes. Les réponses 429 interrompent le cycle et empêchent un nouvel appel pendant une minute. Chaque attente complète est limitée à 90 secondes ; chaque réponse réseau à 20 secondes. Fermer une fiche annule ses demandes ; passer l’application en arrière-plan libère les demandes et verrous en cours.

Les fichiers JavaScript et CSS sont versionnés pour éviter de combiner un nouveau document avec des modules conservés par un ancien worker. L’installation recharge les ressources depuis le réseau. Une alerte de récupération apparaît si un module essentiel manque. Aucune récupération ne supprime `mp-v1`, les hypothèses, les clés ou les favoris. Un cache public plein n’empêche plus l’utilisation des données reçues.

## Vérification

Les suites existantes restent en place. Les nouveaux parcours testent un réseau suspendu, l’arrêt et la reprise, une conversion connue (2 × 70 USD × 0,9 + 80 EUR = 206 EUR), un catalogue de 4 000 entreprises, les fiches ouvertes puis fermées rapidement, le quota 429, neuf positions dépassant le plafond d’un cycle et le passage d’un ancien cache à la nouvelle PWA sous `/mon-portefeuille/`.

Toutes les données de portefeuille et les cotations des tests sont synthétiques, isolées et marquées comme telles ; aucune clé personnelle n’est utilisée. Les tests comparent les transactions et clés avant/après, ainsi que l’historique conservé. Les captures réelles de l’interface utilisent uniquement les fichiers SEC publics.

Chromium et WebKit sont exécutés en CI. L’émulation WebKit ne remplace pas un essai sur l’iPhone physique. Sans accès à l’état local de cet iPhone, elle vérifie les défauts reproduits et leur correction, sans attribuer avec certitude chaque symptôme signalé à une cause unique.
