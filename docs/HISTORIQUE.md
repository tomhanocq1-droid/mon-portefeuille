# Reconstitution de l’historique DEGIRO — faisabilité

Une reconstitution de la **valeur des titres** depuis les premiers achats est possible lorsque l’historique complet des opérations, les cours de clôture et les taux de change sont disponibles. La valorisation complète du compte et son rendement nécessitent aussi les liquidités, versements, retraits, dividendes, frais et opérations sur titres.

## Sources gratuites à tester par instrument

- L’intégration Twelve Data déjà présente peut demander des [séries historiques](https://twelvedata.com/docs/market-data/time-series). L’accès dépend de la place, du symbole et de l’offre de la clé : on doit vérifier chaque instrument, sans promettre une couverture gratuite de toutes les places DEGIRO. Prévoir des lots, une limite de requêtes et un cache sur l’appareil.
- Pour les changes, l’[API officielle BCE](https://data.ecb.europa.eu/help/api/data-examples) fournit les séries historiques de référence. Exemple : `EXR/D.USD.EUR.SP00.A` donne des dollars pour un euro ; une valeur en dollars doit donc être **divisée** par ce taux pour obtenir des euros. Ces taux de référence ne sont pas les taux de conversion facturés par DEGIRO.
- La SEC est une source d’états financiers, **pas** de cours de bourse historiques. Elle ne résout pas la couverture des cotations.

## Méthode proposée

1. Vérifier les dates, identifiants ISIN, places, devises, quantités, frais et opérations sur titres depuis le tout premier achat ; ne pas supposer que les seuls achats encore détenus suffisent.
2. Rejouer les transactions chronologiquement pour déterminer la quantité détenue à chaque clôture. Les ventes partielles et positions entièrement cédées restent dans cet historique.
3. Multiplier chaque quantité par le cours de clôture compatible avec les splits, puis convertir en EUR avec le taux du jour documenté. Des cours ajustés des dividendes ne doivent pas être combinés avec un ajout séparé de ces mêmes dividendes.
4. Pour les jours non cotés, on peut afficher le dernier cours réellement connu en conservant sa date ; il ne devient pas un nouveau cours observé. Un jour coté manquant crée un trou. Aucun remplissage linéaire et aucune conversion manquante remplacée par 1.
5. Calculer et afficher la couverture quotidienne. Une valorisation partielle ne devient jamais une valorisation totale.
6. Ajouter les liquidités uniquement si le relevé de compte permet de les reconstituer. Calculer ensuite un TWR neutralisant les flux externes, ou un TRI/XIRR explicitement nommé ; le pourcentage actuel des achats cumulés ne convient pas à cette comparaison.

## Données locales et intervention éventuelle

Les transactions DEGIRO et les calculs de patrimoine restent dans la PWA. GitHub Actions ne doit traiter que des cours et changes publics, jamais les quantités, montants ou dates de transaction propres à l’utilisateur.

Cette PR conserve les instantanés existants et n’ajoute aucun point historique artificiel. L’étape suivante pourra d’abord afficher un diagnostic de couverture des instruments et des opérations déjà présents, puis demander uniquement les exports réellement manquants. Sans ces données, une courbe historique complète serait trompeuse.
