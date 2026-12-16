# Migrations Cadence

Deux fichiers, dans l’ordre, sur un projet Supabase **neuf et réservé à Cadence** :

1. [`0001_schema.sql`](0001_schema.sql) — tables, contraintes, bucket privé `cadence-files`, catalogue des 12 types d’événements.
2. [`0002_auth_rls.sql`](0002_auth_rls.sql) — profil lié à `auth.users`, RLS sans aucune autorisation publique, table de quota encore inactive.

L’API actuelle passe par la clé service, qui ignore le RLS. Tant que ce n’est pas changé, le RLS protège seulement l’API auto-générée de Supabase. Il ne faut pas donner la clé anonyme au navigateur pour lire les tables.

## Catalogue récupéré

`event_formats` a été lu le 16 décembre 2026 par `GET /api/formats` sur le déploiement existant, sans écrire et sans lire d’événement. Les 12 types sont : mariage, anniversaire, réception privée, baptême, séminaire, soirée d’entreprise, concert, festival, inauguration, vernissage, événement sportif, sur mesure. Les couvertures pointent vers les images déjà présentes dans `public/images/`.

Empreinte SHA-256 de [`seeds/event_formats.json`](seeds/event_formats.json) :

`923e23bc98562706f1f61b162fddbdb20037cf36e84f5ae41628cc634988ed7d`

## Blocage : expense_defaults

Ces lignes ne sont ni dans Git, ni derrière une route de lecture. Elles n’ont pas été remplacées. Sans elles, un moment qui a un coût ne peut pas recevoir de catégorie budgétaire.

À exécuter en lecture seule sur le projet **actuel**, puis à coller dans le projet neuf :

```sql
select id, name, pattern, position
from public.expense_defaults
order by position;
```

Ne pas inventer les motifs `pattern` : ce sont eux qui classent automatiquement les dépenses.

## Comptes et plusieurs appareils

`0002` prépare `profiles` et `events.owner_id`. L’application utilise encore le jeton de navigateur `cadence.espace`. L’inscription, la connexion, la récupération de mot de passe et la reprise d’un espace sur un autre appareil ne sont pas branchées : elles ne peuvent pas être vérifiées sans le projet neuf.

Les colonnes `share_expires_at`, `expires_at`, `revoked_at`, `guest_expires_at` et `dj_expires_at` sont prêtes. L’API ne les applique pas encore. La révocation actuelle reste la suppression du lien. `request_limits` n’est écrite par aucune route : il n’y a donc pas de limite active.

## Suppression

`0001` efface en cascade la salle, les anciens invités, les accès et la playlist quand l’événement disparaît. L’API retire aussi ces lignes, puis tous les fichiers du bucket, par pages de 1 000. Ce chemin n’a pas été exécuté contre une base.

## Sauvegardes

`db-wake.js` ne sauvegarde rien. Il tente seulement de réveiller un projet en pause.

À activer dans le projet neuf, avant toute donnée réelle :

- sauvegardes quotidiennes Supabase, ou la restauration à un instant donné si l’offre le permet ;
- un essai de restauration vers un second projet, pas vers la seule copie ;
- un export séparé de `event_formats` et `expense_defaults` avant cet essai.

Restaurer : Dashboard Supabase → Database → Backups → Restore, puis vérifier que les variables Vercel pointent encore vers le même projet. Les fichiers du bucket `cadence-files` ne sont pas tous couverts par une sauvegarde de base : activer aussi la sauvegarde Storage proposée par Supabase, sinon un export du bucket doit être conservé à part.

## Accès encore nécessaires

Supabase, projet neuf :

- URL du projet et clé service, posées seulement dans l’environnement serveur ;
- éditeur SQL pour les deux migrations ;
- lecture SQL du projet actuel, limitée à `expense_defaults` ;
- fournisseur d’e-mail d’Auth, quand la connexion sera branchée.

Vercel, sans publier cette branche :

- dépôt `mattmezstitchlab/cadence-` ;
- répertoire racine `cadence` ;
- variables ci-dessus sur un environnement de prévisualisation, pas sur le domaine public, tant que les essais de la phase 3 ne sont pas faits.
