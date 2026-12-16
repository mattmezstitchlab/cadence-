# Migrations et accès à préparer

Déjà appliquées sur le projet neuf. Ne pas les relancer :

1. [`0001_schema.sql`](0001_schema.sql)
2. [`0002_auth_rls.sql`](0002_auth_rls.sql)
3. [`0003_quotas.sql`](0003_quotas.sql)

Seul script encore en attente, et seulement si `expense_defaults` est vide : [`0004_expense_defaults_v1.sql`](0004_expense_defaults_v1.sql).

L’API utilise la clé service, qui ignore le RLS. Cette clé reste un secret Cloudflare. Elle ne va ni dans Git, ni dans le navigateur.

## Catalogue

Les 12 types d’événements déjà récupérés sont dans [`seeds/event_formats.json`](seeds/event_formats.json). Ne pas les remplacer.

## expense_defaults

Les trois premières migrations sont déjà appliquées. Ne pas les relancer. La base d’origine est inaccessible : ne plus la chercher.

Le référentiel officiel est la version nouvelle [`0004_expense_defaults_v1.sql`](0004_expense_defaults_v1.sql). Ce n’est pas un export. Il ne contient aucun tarif. Vingt catégories communes couvrent les douze types d’événements. Le moteur inchangé prend la première correspondance, puis la catégorie `Autres dépenses` si rien ne correspond.

À coller une seule fois dans le SQL du projet neuf, tant que la table est vide. Le script refuse de s’exécuter si des lignes existent déjà.

## Recette d’isolation

Le service role ignore le RLS. L’isolation se vérifie donc dans les handlers, pas seulement dans les politiques.

```bash
cp .dev.vars.example .dev.vars
# Compléter les deux clés localement. Ne pas les commiter.
npm run recette
```

La recette crée deux comptes fictifs, passe par le handler réel des événements, vérifie qu’un compte ne lit, ne modifie ni ne supprime l’événement de l’autre, puis efface ces comptes. Sans les clés, elle s’arrête et ne touche à rien. Elle ne relance aucune migration.

## Liens, comptes, sauvegardes

- Propriétaire : `events.owner_id`, identique sur tous les appareils du compte.
- Partage, équipe, invité et DJ : expiration à 90 jours. La suppression ou la désactivation révoque le lien.
- `0003` active le quota. Sans cette fonction, les liens publics répondent `503` au lieu de rester ouverts.
- Activer les sauvegardes quotidiennes de la base et du bucket `cadence-files`, puis en essayer la restauration sur une copie.

## Supabase — à faire dans le tableau de bord

- Créer le projet neuf.
- Exécuter les trois SQL.
- Exporter `expense_defaults` depuis le projet d’origine.
- Authentication → URL configuration : `http://127.0.0.1:8787` pour le local, et seulement l’adresse privée de préproduction ensuite. Flux PKCE. Les redirections utilisées sont `/` et `/?compte`.
- Authentication → Providers : e-mail, avec confirmation si elle doit être exigée.
- Ne pas copier la clé service dans une variable `NEXT_PUBLIC_` ou `VITE_`.

## Cloudflare — à faire dans le tableau de bord

- Créer un Worker nommé `cadence`, sans le déployer depuis cette branche tant que la préproduction n’est pas décidée.
- Réglages déjà dans `wrangler.jsonc` : `nodejs_compat`, assets `./dist`, `/api/*` traité par le Worker, pas de sous-domaine `workers.dev`, pas d’URL de preview publique.
- Secrets, jamais dans Git :

```bash
wrangler secret put SUPABASE_SERVICE_ROLE_KEY
```

- Variables publiques du Worker, pas secrètes : `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- Laisser `FULLSTACK_PROJECT_REF` et `FULLSTACK_RESTORE_API_URL` vides tant qu’aucun réveil de base n’est voulu.
- Pour une préproduction privée : Cloudflare Access devant le Worker, ou seulement `wrangler dev` en local. Ne pas attacher le domaine public.

## Local

```bash
cp .dev.vars.example .dev.vars
npm run dev:worker
```

`.dev.vars` est ignoré par Git.
