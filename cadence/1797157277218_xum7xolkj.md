# Spécifications produit — Budget, prestataires, mode hors-ligne et invités

## Objectif

Permettre aux mariés et à leurs proches autorisés de suivre les coûts, coordonner les prestataires, accéder aux informations essentielles sans réseau le jour J et gérer les réponses ainsi que le placement des invités.

## 1. Module Budget

### 1.1 Vue d’ensemble

Afficher en tête de module :

- Budget total prévu.
- Montant engagé par les devis et contrats acceptés.
- Montant déjà payé.
- Reste à payer.
- Écart entre budget prévu et dépenses réelles.
- Nombre de paiements à venir ou en retard.

Présenter ces valeurs sous forme de cartes synthétiques, accompagnées d’une barre de consommation du budget. Les montants sont consultables dans la devise choisie pour l’événement.

### 1.2 Catégories et lignes budgétaires

Créer des catégories modifiables, avec des propositions initiales : lieu, traiteur, boissons, tenues, photo et vidéo, musique, fleurs et décoration, transport, hébergement, papeterie, alliances, cérémonie et divers.

Chaque ligne budgétaire comprend :

- Nom de la dépense et catégorie.
- Prestataire associé, si applicable.
- Montant estimé, montant du devis et montant final.
- Statut : à estimer, devis demandé, devis reçu, réservé, partiellement payé, payé, annulé.
- Échéances et paiements liés.
- Responsable du suivi.
- Notes, pièces jointes et historique des modifications.

Autoriser plusieurs devis pour une même dépense. La comparaison doit présenter le montant, les prestations incluses, les exclusions, les conditions de paiement et la date de validité.

### 1.3 Paiements et échéances

Un paiement comprend le montant, la date prévue, la date effective, le moyen de paiement, le statut et une référence ou une note. Les statuts sont : prévu, à payer, payé, en retard, annulé.

Une dépense peut avoir plusieurs échéances : acompte, paiement intermédiaire et solde. Le système recalcule automatiquement le reste à payer et signale les échéances en retard. Il ne déclenche aucun paiement ; il sert au suivi et à la préparation.

### 1.4 Contrôles et alertes

- Alerter lorsqu’une catégorie ou le budget total dépasse le montant prévu.
- Signaler les dépenses sans estimation, les devis proches de leur date d’expiration et les échéances à venir.
- Distinguer clairement une estimation d’un engagement contractuel et d’un paiement effectué.
- Filtrer par catégorie, statut, responsable et période.
- Exporter le budget en CSV ou PDF.

### 1.5 Critères d’acceptation

- Une dépense liée à un prestataire apparaît dans les deux modules sans double saisie.
- La somme des paiements enregistrés correspond au montant payé affiché.
- Une modification de montant conserve la valeur précédente dans l’historique.
- Les totaux sont cohérents après filtrage et export.

## 2. Module Prestataires

### 2.1 Fiche prestataire

Champs essentiels :

- Nom commercial, catégorie et personne de contact.
- Téléphone, courriel et adresse.
- Site web et réseaux sociaux facultatifs.
- Statut : à contacter, contacté, devis reçu, sélectionné, confirmé, terminé, annulé.
- Responsable interne.
- Notes et consignes utiles le jour J.
- Contrat, devis, facture, assurance ou autres fichiers.

### 2.2 Contrat et suivi financier

Afficher dans la fiche : montant convenu, taxes si renseignées, échéances, paiements effectués et solde restant. Permettre de relier le prestataire à une ou plusieurs lignes budgétaires.

Enregistrer les dates de signature, d’expiration d’offre, d’annulation et les conditions de réservation. Les informations financières doivent rester visibles uniquement aux personnes autorisées par le rôle d’accès.

### 2.3 Coordination et jour J

Pour chaque prestataire, prévoir :

- Heure d’arrivée, heure de départ et durée prévue.
- Lieu précis et instructions d’accès ou de stationnement.
- Personne de contact sur place et numéro d’urgence.
- Matériel apporté, besoins électriques ou logistiques.
- Livrables attendus et heure limite, si pertinent.
- Moments du planning associés.
- Statut opérationnel : non confirmé, confirmé, arrivé, en cours, terminé, problème.

Une vue « Annuaire du jour J » regroupe les contacts, horaires, lieux et consignes essentielles, sans afficher les données sensibles non nécessaires.

### 2.4 Journal et communications

Conserver un journal chronologique des changements de statut, appels, décisions et documents ajoutés. Prévoir une zone de note interne séparée des consignes partagées avec le prestataire. Les envois de courriel ou de message sont des actions explicites de l’utilisateur.

### 2.5 Alertes

Alerter sur les contrats ou devis à confirmer, les paiements à venir, les informations manquantes avant le jour J et les prestataires sans contact d’urgence. Permettre d’assigner chaque alerte à un responsable.

### 2.6 Critères d’acceptation

- Une recherche par nom, catégorie ou téléphone retrouve immédiatement la fiche.
- Un prestataire confirmé peut être ajouté à l’annuaire du jour J.
- Le statut et les paiements restent consultables avec leur historique.
- Les consignes hors-ligne sont marquées comme synchronisées avant le départ.

## 3. Mode hors-ligne du jour J

### 3.1 Principe

L’application doit permettre la consultation et certaines modifications essentielles lorsque le réseau est absent ou instable. Avant l’événement, l’utilisateur télécharge une copie locale chiffrée des données autorisées. Les changements hors-ligne sont mis en file d’attente et synchronisés au retour du réseau.

### 3.2 Données disponibles hors-ligne

Inclure dans le pack événement :

- Planning du jour J avec heures, lieux, responsables et consignes.
- Contacts des mariés, du coordinateur, des témoins et des prestataires.
- Statut opérationnel et notes essentielles des prestataires.
- Liste des invités, réponses RSVP, besoins alimentaires ou d’accessibilité nécessaires à l’organisation.
- Plan des tables et affectations des invités.
- Adresses, itinéraires enregistrés, plans de site et informations de stationnement disponibles.
- Tâches prioritaires et documents marqués comme nécessaires le jour J.

Les données financières détaillées, pièces d’identité et informations non nécessaires ne sont pas incluses par défaut. L’organisateur peut choisir d’inclure certaines sections selon ses droits.

### 3.3 Actions autorisées sans réseau

- Consulter toutes les données téléchargées.
- Rechercher invités, prestataires et moments du planning.
- Modifier un statut opérationnel, par exemple « arrivé » ou « terminé ».
- Ajouter une note, cocher une tâche et signaler un incident.
- Modifier une affectation de table, si le rôle de l’utilisateur l’autorise.
- Ajouter un invité arrivé à une liste d’attente locale, sans confirmer automatiquement son placement.

Les actions hors-ligne ne peuvent pas envoyer de messages, confirmer un paiement, appeler une API externe ni garantir la disponibilité d’un service tiers.

### 3.4 Synchronisation et conflits

Chaque modification locale reçoit un identifiant, un horodatage, l’auteur et l’état « à synchroniser ». À la reconnexion, l’application envoie la file d’attente et affiche le résultat.

Règles de conflit :

- Les ajouts indépendants sont fusionnés.
- Pour une même affectation de table ou un même statut modifié par deux personnes, conserver les deux versions dans un écran de résolution.
- Ne jamais écraser silencieusement une modification.
- Les notes sont ajoutées au journal plutôt que remplacées.
- Présenter un résumé clair : synchronisé, conflit à résoudre, ou échec avec action de réessai.

### 3.5 Préparation et indicateurs

Dans l’écran d’événement, afficher « Préparer hors-ligne » avec la date de la dernière préparation, le volume estimé et les sections incluses. Indiquer clairement :

- Téléchargement terminé ou incomplet.
- Dernière synchronisation réussie.
- Nombre de modifications en attente.
- Espace requis et possibilité de relancer la préparation.

Rappeler de préparer le mode hors-ligne avant le jour J et de vérifier la disponibilité du pack en mode avion. Ne pas afficher « prêt » si des éléments essentiels n’ont pas été téléchargés.

### 3.6 Sécurité et durée de conservation

Stocker les données locales dans un espace chiffré et protégé par l’authentification de l’appareil. Permettre de supprimer le pack local à la demande et après une période configurable suivant l’événement. Limiter les données téléchargées aux rôles et sections nécessaires.

### 3.7 Critères d’acceptation hors-ligne

- L’utilisateur peut activer le mode avion et consulter le planning, l’annuaire, les invités et le plan de table.
- Les changements locaux restent présents après fermeture et réouverture de l’application.
- À la reconnexion, les changements sont synchronisés ou présentés pour résolution, sans perte silencieuse.
- L’utilisateur voit clairement les données qui ne sont pas encore à jour.
- Le mode hors-ligne fonctionne sur téléphone, avec une interface utilisable d’une main.

## 4. Gestion des invités

### 4.1 Liste des invités

Écran principal avec recherche, filtres et bouton « Ajouter un invité ». Afficher une ligne par personne avec nom, foyer/groupe, statut RSVP, nombre de places, table assignée et indicateurs de besoins particuliers.

Filtres recommandés : RSVP en attente, accepté, refusé, sans table, table assignée, restrictions alimentaires, besoins d’accessibilité et groupe. Permettre le tri par nom, statut, table et date de réponse.

### 4.2 Fiche invité

Champs : prénom et nom, foyer, coordonnées facultatives, statut d’invitation et RSVP, nombre d’accompagnants, noms des accompagnants, repas, allergies, besoins d’accessibilité, notes privées et table assignée.

Les informations sensibles doivent être visibles uniquement aux rôles qui en ont besoin. Distinguer clairement allergie d’une préférence alimentaire.

### 4.3 Import et actions groupées

Prendre en charge l’import CSV avec prévisualisation, correspondance des colonnes et détection des doublons. Permettre les actions groupées pour changer le statut, affecter à une table, exporter une liste de contrôle ou envoyer une invitation si l’intégration d’envoi est disponible.

Toute invitation ou relance doit être prévisualisée et déclenchée explicitement. L’application conserve la date d’envoi et la réponse reçue.

## 5. Gestion des tables et placement

### 5.1 Plan de salle

Vue graphique avec tables déplaçables sur une surface représentant la salle. Chaque table affiche son nom ou numéro, sa capacité, le nombre de places occupées et les indicateurs de contraintes. Proposer aussi une vue liste accessible et utilisable sur petit écran.

Actions : ajouter, renommer, déplacer ou supprimer une table ; définir sa forme et sa capacité ; affecter ou retirer un invité ; déplacer un invité d’une table à une autre.

### 5.2 Règles et contrôles

- Avertir si une table dépasse sa capacité.
- Lister les invités sans table et les tables avec places restantes.
- Signaler les invités avec besoins alimentaires ou d’accessibilité dans les vues autorisées.
- Permettre de verrouiller une affectation confirmée pour éviter un déplacement accidentel.
- Journaliser les changements de placement, y compris hors-ligne.

Ne pas imposer de règles sociales automatiques. Les suggestions de placement restent facultatives et expliquent les critères employés.

## 6. Structures d’écran proposées

### Écran A — Budget

```text
┌─────────────────────────────────────────────────────────────────┐
│ Budget                         [Exporter] [Ajouter une dépense] │
├─────────────────────────────────────────────────────────────────┤
│ Prévu          Engagé          Payé            Reste à payer     │
│ 32 000 €       28 400 €        12 600 €        15 800 €         │
│ [███████████████░░░░░] 39 % payé                               │
├─────────────────────────────────────────────────────────────────┤
│ Catégories                 Dépenses                             │
│ • Lieu                     Recherche [____] Filtres [▼]         │
│ • Traiteur                 Nom | Catégorie | Prévu | Payé | État │
│ • Photo & vidéo            Traiteur | Traiteur | ... | ...      │
│ • Musique                  ...                                  │
└─────────────────────────────────────────────────────────────────┘
```

Cliquer une ligne ouvre un panneau latéral avec estimation, devis, contrat, paiements, responsable, pièces jointes et historique.

### Écran B — Fiche prestataire

```text
┌─────────────────────────────────────────────────────────────────┐
│ Traiteur Lumière       Confirmé       [Modifier] [Ajouter note] │
│ Contact : Léa Martin | 06… | lea@…                              │
├─────────────────────────────────────────────────────────────────┤
│ Résumé       Contrat & paiements       Jour J       Historique   │
├─────────────────────────────────────────────────────────────────┤
│ Montant : 8 400 €    Payé : 2 800 €    Solde : 5 600 €          │
│ Prochaine échéance : 1 400 € — 15 mai                           │
│ Documents : [Contrat.pdf] [Devis.pdf]                            │
│ Jour J : arrivée 11:30 | Domaine, entrée livraison              │
│ Contact sur place : [nom / téléphone]                            │
│ Consignes : [zone de préparation, accès, besoins électriques]    │
└─────────────────────────────────────────────────────────────────┘
```

### Écran C — Invités

```text
┌──────────────────────────────────────────────────────────────────┐
│ Invités (120)           [Importer] [Exporter] [+ Ajouter]       │
├──────────────────────────────────────────────────────────────────┤
│ Rechercher un invité… [____________]                             │
│ [Tous] [En attente] [Acceptés] [Refusés] [Sans table] [Filtres] │
├──────────────────────────────────────────────────────────────────┤
│ □ Nom              Foyer       RSVP      Repas       Table      │
│ □ Alice Durand     Durand      Accepté   Végétarien  Table 3    │
│ □ Marc Durand      Durand      En attente —           Non placée│
│ □ …                                                            │
├──────────────────────────────────────────────────────────────────┤
│ 8 sans réponse | 12 sans table | 3 contraintes à vérifier       │
└──────────────────────────────────────────────────────────────────┘
```

Le panneau de détail permet de modifier les informations, le RSVP, les accompagnants et la table. Les indicateurs d’allergie restent visibles sans ouvrir toute la fiche, pour réduire les erreurs de service.

### Écran D — Plan de table

```text
┌──────────────────────────────────────────────────────────────────┐
│ Plan de table        [Plan] [Liste] [Vérifier] [Exporter]        │
├─────────────────────┬────────────────────────────────────────────┤
│ Invités sans table  │                 SALLE                      │
│ Recherche [______] │   ○ Table 1 (8/10)   □ Table 2 (6/8)       │
│ Alice Durand       │                                            │
│ Marc Durand        │          ○ Table 3 (10/10)                  │
│ Sam & Jo (2 places)│                                            │
│                    │   + Ajouter une table                      │
├─────────────────────┴────────────────────────────────────────────┤
│ Vérifications : 4 invités sans table | 1 table presque complète  │
└──────────────────────────────────────────────────────────────────┘
```

Sur mobile, remplacer le canevas par des cartes de table repliables. Le bouton « Affecter » ouvre la liste des tables avec le nombre de places restantes. Prévoir une action d’annulation immédiate après déplacement.

## 7. Rôles et droits recommandés

- **Administrateur de l’événement :** accès complet, gestion des invités, finances, prestataires et partage.
- **Coordinateur :** planning, contacts, statut des prestataires, notes opérationnelles et tables ; finances selon autorisation.
- **Responsable de table ou proche :** liste limitée aux invités et placements nécessaires à sa mission.
- **Prestataire invité :** accès limité à ses propres horaires, consignes et contacts, sans liste complète d’invités ni budget global.

Les permissions s’appliquent aussi aux données téléchargées hors-ligne et sont réévaluées à la prochaine synchronisation.

## 8. Ordre de réalisation recommandé

1. Fiches prestataires, budget prévu/engagé/payé et échéances.
2. Liste invités, RSVP, restrictions, import CSV et affectation aux tables en vue liste.
3. Pack hors-ligne en lecture seule, puis file de changements pour notes et statuts.
4. Plan de salle graphique, gestion des conflits et exports jour J.
5. Permissions détaillées, historique avancé et alertes personnalisables.
