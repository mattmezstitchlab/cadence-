# Migrations et accès à préparer

Appliquer, dans l’ordre, sur un projet Supabase **neuf et réservé à Cadence** :

1. [`0001_schema.sql`](0001_schema.sql)
2. [`0002_auth_rls.sql`](0002_auth_rls.sql)
3. [`0003_quotas.sql`](0003_quotas.sql)

L’API utilise la clé service, qui ignore le RLS. Cette clé reste un secret Cloudflare. Elle ne va ni dans Git, ni dans le navigateur.

## Catalogue

Les 12 types d’événements déjà récupérés sont dans [`seeds/event_formats.json`](seeds/event_formats.json). Ne pas les remplacer.

## expense_defaults

Toujours absent du dépôt et d’une route de lecture. Ne pas inventer les motifs.

Sur le projet **d’origine**, en lecture seule :

```sql
select jsonb_agg(
  jsonb_build_object('id', id, 'name', name, 'pattern', pattern, 'position', position)
  order by position
)
from public.expense_defaults;
```

Le même texte est dans [`../scripts/export-expense-defaults.sql`](../scripts/export-expense-defaults.sql). Enregistrer le JSON, puis :

```bash
node scripts/import-expense-defaults.mjs export.json
```

La commande n’écrit rien en base. Elle affiche l’`INSERT` à coller dans le projet neuf. Un export vide est refusé.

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
