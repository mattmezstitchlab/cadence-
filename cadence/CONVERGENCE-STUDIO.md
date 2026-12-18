# CADENCE — convergence Studio / identité

## Étape livrée sur la branche de convergence

- Le bureau authentifié est désormais **Mes espaces**, accessible sans premier événement. Les événements existants sont les espaces réels, pas des copies.
- Une carte de présentation de compte (nom, activité, ville, présentation) peut être renseignée, importée depuis un export POINT ZÉRO public v1/v2 ou exportée au format public v2. Le premier import v2 conserve l'identifiant portable valide; les modifications ultérieures conservent l'identifiant de la carte existante. Il ne prouve ni l'identité civile ni la propriété d'un document : aucune autorisation n'en dépend.
- Le stockage de ce petit profil est la métadonnée modifiable du compte Supabase existant, non une nouvelle base ou une session partagée avec AIME ONE. Aucun contact, média, secret, champ privé ou droit provenant du fichier n'est importé. Aucun export ni publication automatique.
- La carte alimente explicitement le brouillon de présentation dans le Studio événementiel existant. L'organisateur confirme le remplacement, puis enregistre avec le circuit existant. Le titre/date, les invités, le budget, les documents et le site public ne sont pas modifiés automatiquement.
- Le registre de capacités lie les identifiants de fonctionnalités d'AIME ONE (schedule, agenda, attendees, providers, budget, tasks) aux écrans CADENCE existants; le Studio est le même mini-site, pas un deuxième éditeur. Les parcours participants et prestataires ne donnent aucun accès au bureau de l'organisateur.

## Sources de convergence consultées

AIME ONE, branche preview-carte-ensemble :
- `point-zero/src/bridge/exchange.ts` : format d'échange et catégories de carte;
- `src/studio.ts` : contrat de projet, brouillon/publication, store éditeur;
- `lib/instruments.js` : identifiants et pilotes natifs;
- `tests/convergence.mjs` : projections, modèles, capacités et confidentialité.

## Suite

1. Extraire/importer le modèle de document, ses sections et les pilotes d'instruments d'ONE en conservant leurs identifiants et leur provenance, au lieu de créer un second modèle de site.
2. Relier espace, document et collections à un propriétaire côté serveur, avec révisions, ACL et projection publique distincte; migrer seulement après recette isolée. Les événements actifs conservent leur API actuelle.
3. Brancher les 141 modèles d'ONE et leurs aperçus sur le même moteur de publication et le même registre; proposer un choix par intention (site, activité, événement, boutique), pas une application par usage.
4. Activer les capacités non événementielles après validation du modèle de données et de la publication. La boutique, le portfolio universel et les sites indépendants ne sont pas encore absorbés.

Aucun changement de production ni migration de base de données dans cette étape.

## Continue 14 — bibliothèque intégrée

Le registre public d'AIME ONE est figé au commit `933bf8e03fb2a66ebe689c0e7d5b978e64925593`, fichier `docs/MODELES-UNIVERS.json`. La projection `server/one-catalogue.js` conserve 141 identifiants, versions, auteurs, licences, 28 univers, 10 occasions, rubriques, pages, suggestions et références d'instruments, sans contenu de clients ni code importé. Les 141 couvertures cover-* documentées comme illustrations de démonstration ont été contrôlées par SHA-256 avant conversion WebP; leurs empreintes dérivées sont vérifiées par les tests. Les images numériques aux droits non établis ne sont pas importées. Les obligations AIME-Demo restent à examiner avant diffusion commerciale.

- Mes espaces → Découvrir les modèles : filtre par intention, univers et recherche accent-insensible; activité de la carte utilisée uniquement pour ordonner les correspondances; nom et activité dans les aperçus privés.
- 43 invitations et 2 formats éditoriaux événementiels sont adaptables aux 12 formats existants. Les occasions non présentes dans le moteur utilisent le format Réception privée, annoncé avant confirmation; l'occasion d'origine est conservée.
- Une création compatible utilise l'API événementielle existante, persiste son identifiant/version/occasion de modèle et initialise les rubriques compatibles dans le mini-site privé, avec texte de carte uniquement sur choix explicite. Aucun contenu de démonstration importé. Le visuel modèle reste un aperçu privé jusqu'à import et publication dans le circuit existant des documents; le Worker public séparé reste inchangé.
- Les autres 96 modèles sont consultables (aperçus, pages, rubriques et contrats), mais aucun faux site indépendant n'est créé. Le moteur universel de documents, les collections privées et la publication non événementielle constituent le prochain chantier.
- Les nouveaux comptes n'appellent plus l'initialisation automatique d'exemples. Aucun événement existant n'est supprimé.

Cette étape ne déploie ni production ni migration SQL.

## 15 — Studio des sites (tranche privée)

Le catalogue 141 modèles est désormais raccordé à deux adaptations du même espace de travail : les 45 compositions événementielles conservent le Studio événementiel existant; les 96 autres (17 formats et 79 métiers) construisent un document de site privé. L'adaptation reprend les concepts réels de ONE, commit `933bf8e03fb2a66ebe689c0e7d5b978e64925593`, notamment `src/components/editor/editing.ts`, `src/components/editor/Canvas.tsx` et `src/components/Collections.tsx`. Le moteur complet ONE, ses dépendances et son stockage autonome ne sont pas importés.

- Pages, sections, ordre, visibilité et collection de référence du catalogue préservés. Une collection est une source unique **dans le site**; plusieurs rubriques et pages peuvent la représenter en liste ou en mosaïque. Aucun exemple de client, tarif, contenu ou événement.
- AI + ME : composition manuelle / identité et contenus. Pas d'agent IA actif. Aperçu privé et édition utilisent les mêmes données. Le nom, l'activité, la ville et la présentation ne sont repris que sur choix explicite. Ce sont des valeurs initiales éditables, pas une synchronisation permanente. Les couvertures restent des aperçus (droits AIME-Demo à confirmer).
- Les moteurs spécialisés (carte, cadran, découverte, agenda, réservation, boutique, paiement, médias réels, publication, éditeur multi-univers complet et collections transversales) restent à intégrer; leurs rubriques peuvent représenter une collection générique. Il n'existe pas de fausse transaction ou de lien public.
- `/api/studio` utilise le JWT et vérifie le propriétaire pour chaque lecture et écriture. Une révision optimiste empêche l'écrasement concurrent. Pas d'accès par invitation ou sur le Worker public. Migration proposée `migrations/proposed/0006_studio_spaces.sql`, non appliquée : activation du stockage uniquement après validation dans la préproduction isolée, sans toucher à la production ou aux événements.
- Limites volontaires : 12 pages, 72 rubriques, 40 entrées par collection, 150 ko JSON UTF-8 par site. Pas de suppression du site ni de publication dans cette tranche. Les compositions sources existantes peuvent comporter jusqu'à 8 pages; elles sont préservées.

## 16 — Bibliothèque transversale et accès aux moteurs événementiels

- Une bibliothèque privée par compte, accessible depuis « Mes espaces → Mes contenus ». Les onze collections du Studio ont chacune des fiches textuelles (titre et description), créables, modifiables et archivables. Les fichiers, médias réels, tarifs et transactions ne sont pas ajoutés par cette étape.
- Chaque site peut lier explicitement des fiches de la bibliothèque par leur UUID stable et catégorie. Les données locales du site demeurent inchangées; aucun transfert ni déduplication automatique. Liste et mosaïque utilisent la même projection `collectionView`. Modifier une fiche met à jour tous les aperçus liés à leur réouverture (ou actualisation de la collection); ni synchronisation temps réel ni publication. Archiver masque la fiche dans les aperçus sans détruire les liens; détacher ne supprime pas la fiche.
- Les liens résident dans `draft.sharedCollections` (maximum 40 par catégorie et 80 au total); le serveur les valide par propriétaire et catégorie. Les fiches sont stockées une seule fois dans `cadence_content_library` et résolues à la lecture. Les brouillons anciens qui n'ont aucun lien continuent à fonctionner sans la nouvelle table.
- `draft.linkedEventId` peut référencer un événement existant du même compte, vérifié côté serveur. Les sept raccourcis ouvrent les moteurs CADENCE existants; aucune donnée événementielle n'est importée, dupliquée ou publiée et aucun nouveau droit n'est accordé. Un événement supprimé est signalé comme indisponible et peut être détaché. La création des sites et des événements reste distincte.
- `/api/contents` est organisateur seulement, vérifie le JWT et le propriétaire sur toutes les opérations. Révision compare-and-swap; aucun DELETE; RLS deny-all et grants minimaux. Migration `proposed/0007_content_library.sql` indépendante de la publication, créée dans la convention du dépôt (CLI Supabase indisponible). Appliquer 0006 puis 0007 exclusivement sur une préproduction dédiée après validation.
- Le 18 décembre 2026, lecture seule de l'inventaire Supabase : projet CADENCE existant, historique limité aux migrations initiales et aux dépenses, aucune branche de développement. Aucun changement de la base réelle ni création de branche potentiellement facturable. Les migrations initiales, 0006 et 0007 sont testées ensemble sur PostgreSQL isolé en mémoire (PGlite), avec deux comptes, les handlers réels et une adaptation SQL paramétrée; la recette Worker teste aussi les endpoints HTTP. La recette de navigateur authentifié sur une vraie préproduction reste nécessaire.

## 17 — Registre unique des espaces et création par intention

- Les événements et les sites secrets sont affichés dans le même index, avec des clés distinctes `event:<id>` et `studio:<id>`. Le sélecteur supérieur et les cartes ouvrent l'enregistrement original dans son moteur natif. Aucun doublon, aucune nouvelle table, aucune modification des événements.
- L'index Studio reste une projection privée JWT du propriétaire : titre, modèle, type, couverture locale et référence à l'événement déjà lié. Cette référence ne donne aucun droit et un événement absent n'est pas résolu. Une panne de l'index Studio ne masque pas les événements.
- Les intentions événement/site/activité/boutique sont reconnues par la galerie et conservées lors de la connexion via une liste de destinations autorisées. Les boutiques sont des compositions de site secrètes, pas des boutiques transactionnelles.
- Depuis la carte, le bouton « Découvrir les modèles avec ma carte » utilise les vrais champs du compte. La création annonce explicitement la reprise de la carte dans le brouillon et peut être effectuée sans celle-ci. Le Studio des sites peut reprendre les trois champs de présentation à nouveau après aperçu et confirmation; l'enregistrement reste manuel. Les rubriques, collections, liens et données d'événement ne changent pas.
- La capsule présente les outils événementiels uniquement dans un contexte événementiel actif. Les autres espaces n'ouvrent plus accidentellement le premier événement du compte.
