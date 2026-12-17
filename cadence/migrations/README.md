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

## Mini-site public — migration proposée `proposed/0005_public_site.sql`

Cette migration reste **proposée et non appliquée**. Contrôle en lecture seule du projet Supabase connecté le 17 décembre 2026 : l’historique contient les migrations d’initialisation et de catégories, `0005` n’y figure pas et le rôle `cadence_public` n’existe pas. Aucun SQL de modification ni secret n’a été envoyé.

Avant toute application, le SQL durcit les attributs de `cadence_public` même s’il existe déjà : `NOLOGIN`, `NOINHERIT`, `NOSUPERUSER`, `NOCREATEDB`, `NOCREATEROLE`, `NOREPLICATION`, `NOBYPASSRLS` et remise à zéro de ses paramètres de rôle. Il échoue volontairement si le rôle est membre d’un autre rôle, possède des objets, a des privilèges par défaut inattendus, ou si un membre autre qu’`authenticator` peut l’incarner. `authenticator` est autorisé à faire `SET ROLE`, sans héritage ni `ADMIN OPTION`.

Les ACL directes du rôle sont retirées dans les schémas applicatifs. Une vérification d’effectivité (`has_*_privilege`) détecte aussi les accès hérités de `PUBLIC` ou de rôles membres : aucun droit de tables/séquences, aucun `CREATE` dans `public`, aucun `USAGE` sur les autres schémas, et aucun `EXECUTE` sur les fonctions publiques non approuvées. Seul `USAGE` sur `public` et `EXECUTE` sur `cadence_public_site`, `cadence_public_rsvp` et `consume_quota` sont conservés pour `cadence_public`. `consume_quota` est révoquée de `PUBLIC`, `anon` et `authenticated`; le droit existant de `service_role` est conservé. Un droit provenant de `PUBLIC` n’est pas révocable pour ce seul rôle : dans les autres cas, la migration s’arrête au lieu de le masquer.

**Propriété et exécution sont distinctes** : les fonctions `SECURITY DEFINER` restent propriété du rôle de migration et s’exécutent avec leur propriétaire; `cadence_public` reçoit uniquement `EXECUTE` sur les trois fonctions listées. Le `search_path` reste vide et les objets sont qualifiés. La couverture publique reste séparée du bucket privé `cadence-files`.

### Validation JWT requise avant activation

`server/public-db.js` vérifie localement la forme du JWT et le claim `role`, mais ne vérifie pas sa signature. `createClient(url, key)` utilise la valeur serveur `SUPABASE_PUBLIC_KEY` comme clé Supabase et bearer par défaut; elle n’est pas une clé `service_role`, `sb_secret_` ou `sb_publishable_`. La sécurité dépend donc de la validation par la Supabase API Gateway avant PostgREST.

Le modèle proposé suppose un JWT **HS256** signé par le secret JWT du projet, avec `role: cadence_public`, `iss: supabase` et un `exp` futur. Avant d’émettre un tel jeton dans un environnement protégé, confirmer que :

1. la clé de signature HS256 est encore active et acceptée par la Gateway (notamment si le projet a des signing keys asymétriques ou un `kid` actif);
2. la signature, l’expiration et les claims `iss`/`aud` éventuels sont validés par la Gateway, puis que `role=cadence_public` est accepté par PostgREST;
3. le JWT est accepté dans l’usage actuel de `createClient` comme API key/bearer et que PostgREST peut faire `SET ROLE cadence_public` via `authenticator`;
4. des appels de lecture, quota et RSVP réussissent sur une préproduction isolée, sans clé privilégiée dans le navigateur.

Le contrôle Auth en lecture seule du 17 décembre 2026 exposait `jwt_exp=3600`, mais pas l’algorithme ni les clés de signature actives. La compatibilité Gateway reste donc **non validée**. Ne pas générer de secret/JWT réel pour les tests locaux; ne jamais régénérer le secret JWT global comme procédure de retour arrière.

Le lien public est masqué tant que `NEXT_PUBLIC_CADENCE_PUBLIC_ORIGIN` est vide. Ne renseigner cette origine publique que lorsque `cadence-public`, son endpoint et sa route d’hôte sont opérationnels et vérifiés. La valeur est une origine publique, jamais un secret. L’aperçu d’éditeur reste visuel; le RSVP invité n’est confirmé qu’après succès de l’API. Le Worker invité reste autonome : `npm run build:public` génère ses assets dans `dist-public/`, référencés uniquement par `wrangler.public.jsonc`; cette commande ne déploie rien.

### Tests RSVP et retour arrière

`test/public-migration.test.mjs` vérifie l’isolation des clés et des invités entre événements, les jetons expirés/révoqués, les privilèges hérités de `PUBLIC`, les fonctions `SECURITY DEFINER`, les reprises RSVP concurrentes et le conflit de révision. Le Worker transforme SQLSTATE `40001` en réponse `409` réessayable.

PGlite n’ouvre qu’un backend de test; ses appels concurrents peuvent être sérialisés. Avant activation, compléter par un test de concurrence sur **deux connexions PostgreSQL isolées** : synchroniser deux réponses sur la même révision, vérifier qu’un seul UPDATE gagne, que l’autre reçoit `40001`/HTTP `409`, puis qu’un retry ne duplique ni l’invité ni l’entrée de journal. Ne pas utiliser la base réelle pour cette recette.

Coupure proposée : `REVOKE cadence_public FROM authenticator`, puis rotation de la seule valeur Worker `SUPABASE_PUBLIC_KEY` si un jeton de test/de service avait été émis. Ne pas régénérer le secret JWT global. Aucune étape de cette procédure n’a été exécutée.

## Local

```bash
cp .dev.vars.example .dev.vars
npm run dev:worker
```

`.dev.vars` est ignoré par Git.
