# Cadence

Application de planning et de coordination pour les mariages et les autres types d’événements déjà présents dans le catalogue. Cette branche prépare l’exploitation. Elle n’est pas un déploiement public.

## Ce qui est fait

- Les scripts rrweb, Design Arena et le sélecteur d’éléments sont retirés. Aucun `postMessage` ne reste dans l’application.
- Les réponses HTTP portent des en-têtes restrictifs. Une origine étrangère ne reçoit pas le droit CORS.
- `npm audit` ne signale plus de vulnérabilité. `react-router-dom` et `framer-motion` n’étaient pas utilisés et ont été retirés.
- Le catalogue `event_formats` d’origine (12 types) est enregistré dans [`migrations/seeds/event_formats.json`](migrations/seeds/event_formats.json) et dans [`migrations/0001_schema.sql`](migrations/0001_schema.sql).
- Les photos servies par l’application restent dans `public/images/`.

## Ce qui reste bloqué

Voir [`migrations/README.md`](migrations/README.md). En résumé : pas encore de projet Supabase dédié, pas de copie de `expense_defaults`, pas de connexion par compte, pas de sauvegarde activée, pas de déploiement de cette branche.

## Variables

Les noms sont dans [`.env.example`](.env.example). Aucune valeur secrète ne va dans le dépôt. La clé `SUPABASE_SERVICE_ROLE_KEY` reste sur le serveur.

## Vérifier en local

```bash
npm run check
npm run lint
npm run build
```

Le répertoire racine Vercel du projet doit être `cadence`, pas la racine du dépôt. Ne pas réécrire `/api` vers `index.html` : les fonctions doivent répondre en JSON.
