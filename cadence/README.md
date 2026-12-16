# Cadence

Application de planning et de coordination. L’hébergement retenu est Cloudflare Workers, avec les assets Vite. Cette branche n’est pas une mise en production.

## Runtime

- `worker/index.js` répond en JSON sur `/api/*` avant le repli de l’application.
- Les fonctions existantes restent derrière un adaptateur. Les moteurs de planning, d’invités, de budget et de jour J ne sont pas réécrits.
- `nodejs_compat` fournit `crypto`, `Buffer` et le stockage asynchrone utilisés par les API.
- La clé service n’est lue que dans le Worker. `/api/auth-config` ne renvoie que l’URL publique et la clé anonyme, et refuse de les renvoyer si elles sont égales à la clé service.

## Auth

L’espace organisateur exige une session Supabase : inscription, connexion, récupération, puis les mêmes événements sur chaque appareil via `owner_id`. Les liens `partage`, `equipe`, `musique`, `dj` et le pack hors-ligne ne demandent pas de compte. Un ancien jeton `cadence.espace` peut être rattaché une fois, seulement s’il n’a pas déjà de propriétaire.

Les liens partagés expirent au bout de 90 jours. Les désactiver ou supprimer l’accès les révoque. Chaque adresse est limitée à 60 demandes par lien et par heure après application de `migrations/0003_quotas.sql`.

## Hors-ligne

Le service worker ne met en cache ni `/api/` ni les données privées. Le pack du jour J reste chiffré dans l’appareil. Cloudflare sert les assets hachés ; le repli HTML ne s’applique pas aux API parce que le Worker passe devant `/api/*`. Ce comportement a été exécuté dans workerd, pas seulement supposé.

## Préproduction réservée

`https://cadence.omnibar.workers.dev` est le nom réservé. `workers_dev` et les URL de preview restent fermés : l’adresse ne sert rien tant qu’un déploiement privé n’est pas décidé. Pas de D1, R2 ni KV.

## Catalogue budgétaire

`expense_defaults` est vide sur `https://suscgxireorcihpppiiy.supabase.co`. Le projet d’origine n’a pas pu être identifié : sa référence n’est pas dans Git. La prendre dans Vercel, sur le déploiement `cadence-evenements-crh0.arcada.app`, variable `NEXT_PUBLIC_SUPABASE_URL`, puis lancer `npm run export:expenses` en lecture seule. Ne pas inventer les motifs et ne pas lire un autre produit du compte.

## Recette

`npm run recette` vise uniquement le projet neuf. Elle vérifie que la clé anon ne lit aucune des 9 tables et que le handler, qui utilise la clé service, ne mélange pas deux comptes. Elle exige `.dev.vars` et ne s’exécute pas sans ces valeurs. Aucune migration n’est relancée. Aucun déploiement.

## Vérifier

```bash
npm run check
npm run test:worker
npm run lint
npm run build
npm run preprod:check
```

`npm run test:worker` exécute les handlers dans workerd : documents, accès, révisions, quotas, repli SPA et script hors-ligne. `npm run dev:worker` sert une préproduction locale sur `127.0.0.1:8787` après copie de `.dev.vars.example` vers `.dev.vars`. Ne pas lancer `wrangler deploy`.

## Ce qui demande une action manuelle

Voir [`migrations/README.md`](migrations/README.md).
