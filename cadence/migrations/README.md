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

## Mini-site public — proposition `proposed/0005_public_site.sql`

La migration `0005` reste **proposée et non appliquée au projet Supabase**. Le contrôle en lecture seule du 17 décembre 2026 ne la trouve pas dans l’historique. Les migrations `0001`–`0005` ont été exécutées uniquement dans PGlite et une instance PostgreSQL 17.12 jetable sur `127.0.0.1` pour les tests; aucune migration ni configuration Cloudflare/Supabase n’a été exécutée sur le projet réel.

Le Worker organisateur conserve son handler historique `api/site.js` et sa route `/api/site` pour compatibilité; cette API existante continue d’utiliser son client Supabase serveur. Le Worker public `cadence-public` possède une route `/api/site` distincte, sur son propre hostname, connectée directement à PostgreSQL par Hyperdrive et le rôle restreint `cadence_public`. Le mini-site public doit être servi depuis l’origine `NEXT_PUBLIC_CADENCE_PUBLIC_ORIGIN` : son appel relatif `/api/site` arrive alors au Worker public, sans proxy via l’organisateur ni clé privilégiée. L’éditeur, le design et les autres fonctionnalités ne changent pas.

### Architecture et privilèges

```text
Navigateur → Worker cadence-public → binding HYPERDRIVE → direct PostgreSQL Supabase
```

- Le Worker ouvre un client `pg` par requête, vérifie `current_user = cadence_public`, exécute uniquement les fonctions SQL prévues puis ferme le client.
- Hyperdrive vise le **direct endpoint Supabase** (`db.<project-ref>.supabase.co:5432`, base `postgres`, TLS). Ne pas placer Supavisor/pooler transactionnel entre Hyperdrive et PostgreSQL : Hyperdrive fait déjà le pooling. Le pooler Supabase transactionnel reste une autre option pour un Worker sans Hyperdrive, mais ce n’est pas l’architecture retenue.
- Aucun `supabase-js`, JWT, jeton HS256, clé API Supabase, `anon` ou `service_role` n’est utilisé par `cadence-public`. Les clés de signature ECC actives ne sont ni lues ni modifiées. Le Worker organisateur conserve son secret service-role côté serveur pour ses autres routes; il n’est pas transmis au Worker public.
- `cadence_public` est un rôle PostgreSQL **LOGIN**, `NOINHERIT`, `NOBYPASSRLS`, sans appartenance à un autre rôle et sans propriété d’objet. La migration efface aussi tout ancien mot de passe du rôle; aucun mot de passe n’est inscrit dans le SQL ou le dépôt et un nouveau doit être défini hors bande avant Hyperdrive. Si l’ancienne proposition PostgREST a été essayée dans une base de test, `0005` retire son éventuelle appartenance à `authenticator`, puis échoue si une autre appartenance demeure.
- Le rôle reçoit `CONNECT` sur la base et `USAGE` sur `public`, mais aucun droit direct sur les tables, vues ou séquences. Il peut seulement exécuter `cadence_public_site`, `cadence_public_rsvp` et `cadence_public_consume_quota`. Les deux premières fonctions `SECURITY DEFINER` restent propriété du rôle de migration. `cadence_public` n’obtient aucun accès au schéma `storage`, `extensions`, aux fichiers privés, ni à `service_role`.
- Le projet Supabase inspecté accorde actuellement `CONNECT` **et `TEMPORARY` à `PUBLIC`** dans la base `postgres`; `anon`, `authenticated` et `service_role` en héritent. La proposition retire `TEMPORARY` de `PUBLIC` pour toute la base dédiée, révoque les privilèges DB préexistants de `cadence_public`, puis lui accorde explicitement `CONNECT` seulement. C’est une modification globale d’ACL pour la base : vérifier les usages sur une préproduction et ne l’appliquer qu’avec approbation. Aucun privilège de base n’a été changé dans Supabase pendant cette passe.
- La migration ajoute un index unique sur les clés de mini-sites actifs (comparaison insensible à la casse). Contrôler et résoudre toute clé active dupliquée avant l’application; l’index fera échouer la migration plutôt que de choisir arbitrairement un événement.
- La fonction quota exposée n’accepte que le scope `site-read`/`site-write`, une UUID de mini-site (ou `invalid`) et une adresse IP hôte. PostgreSQL construit le bucket et l’heure UTC, et impose **60 lectures et 8 RSVP par adresse, mini-site et heure**. Le rôle ne peut pas fournir de fenêtre ou de limite arbitraire. L’ancien `consume_quota` à paramètres libres reste réservé au Worker organisateur via `service_role`.

### RSVP : révocation, expiration et concurrence

`cadence_public_rsvp` rejette explicitement une réponse nulle ou autre que `confirmed`/`declined`, ainsi qu’un jeton révoqué, expiré, sans `expiresAt` ou avec une date invalide/non finie (`infinity` est refusé). Elle verrouille la ligne `events` avec `FOR UPDATE` avant de relire l’invitation : une révocation/expiration mise à jour par le Worker organisateur et une réponse RSVP sont ainsi sérialisées sur la même ligne. L’écriture de la réponse, du journal et de la révision reste conditionnée à une mise à jour atomique de `event_seating`; un conflit SQLSTATE `40001` devient HTTP `409` réessayable. Une réponse identique rejouée ne duplique pas le journal.

`test/public-migration.test.mjs` applique la proposition dans une base PGlite éphémère et teste les ACL, les fonctions, les réponses nulles, l’absence d’expiration, les limites de quota, l’isolation entre deux événements et les refus de lecture directe des données privées. PGlite sérialise ses opérations et **ne prouve pas à lui seul** une course multi-connexion. Le test opt-in `test/public-postgres.integration.test.mjs` utilise trois connexions PostgreSQL distinctes, vérifie les RSVP simultanés et attend explicitement le verrou lors d’une révocation non validée. Pour le lancer, utiliser exclusivement une base PostgreSQL jetable sur la machine locale, déjà préparée avec le schéma proposé — jamais Supabase ni une base de production :

```bash
CADENCE_TEST_POSTGRES_URL='postgresql://postgres@127.0.0.1:5432/cadence_test' \
  node --test test/public-postgres.integration.test.mjs
```

Le test refuse les hôtes non locaux. Il a été exécuté avec succès cette passe contre un PostgreSQL 17.12 jetable sur `127.0.0.1`, après installation de la proposition dans cette seule instance; la base et ses données ont ensuite été supprimées. Le run normal de `npm run check` n’a pas cette variable et ignore donc le test opt-in.

### Configuration ultérieure — procédure documentaire, non exécutée

1. **Préparer une préproduction isolée.** Sauvegarder le projet, examiner ses ACL et résoudre les doublons de clés actifs. Pour les doublons, cette requête est en lecture seule :

   ```sql
   select lower(providers #>> '{book,site,key}') as site_key, count(*)
   from public.events
   where providers #>> '{book,site,access}' = 'link'
     and providers #>> '{book,site,key}' ~* '^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$'
   group by 1 having count(*) > 1;
   ```

   Vérifier aussi les usages de `TEMPORARY` au niveau de la base : la migration proposée le retire de `PUBLIC` pour tous les rôles.

2. **Appliquer `0005` seulement après approbation explicite**, d’abord sur la préproduction. Son rôle n’a aucun mot de passe fourni par le fichier SQL. Ne pas appliquer la migration au projet Supabase réel dans le cadre de cette PR; les seules exécutions de migration de cette passe ont été faites dans des bases de test locales jetables.

3. **Définir le mot de passe hors dépôt** depuis un poste d’administration sécurisé, après création du rôle. Se connecter au direct endpoint avec `psql` et employer la commande interactive afin que le mot de passe ne figure ni dans une commande SQL enregistrée ni dans le dépôt :

   ```text
   psql "host=db.<PROJECT_REF>.supabase.co port=5432 dbname=postgres user=postgres sslmode=require"
   \password cadence_public
   \q
   ```

   Le prompt `psql` demande le mot de passe administrateur si nécessaire, puis le nouveau mot de passe du rôle. Conserver cette valeur dans le gestionnaire de secrets prévu pour Hyperdrive; ne pas la coller dans le chat, un fichier `.env`, Wrangler ou Git.

4. **Créer une configuration Hyperdrive** dans Cloudflare Dashboard → Workers & Pages → Hyperdrive. Utiliser l’hôte direct `db.<PROJECT_REF>.supabase.co`, port `5432`, base `postgres`, utilisateur `cadence_public`, le mot de passe défini à l’étape précédente et TLS requis. Ne pas utiliser l’URL du pooler Supavisor. Commencer avec le pool d’origine minimal documenté (5 connexions), surveiller PostgreSQL et ne l’augmenter qu’en fonction du plan et du budget de connexions Supabase; la limite Hyperdrive est souple en cas d’incident réseau.

5. **Lier Hyperdrive uniquement à `cadence-public`.** Remplacer le texte sentinelle `REPLACE_WITH_HYPERDRIVE_CONFIG_ID` dans `wrangler.public.jsonc` par l’ID non secret renvoyé par Cloudflare. Le fichier ne contient volontairement ni chaîne de connexion ni mot de passe. Garder `workers_dev: false` et `preview_urls: false`; ne rattacher l’origine publique qu’après les tests de préproduction. Ne créer aucune variable `SUPABASE_*` ou clé `service_role` sur ce Worker.

6. **Développer localement seulement sur une base jetable.** Wrangler permet de fournir le branchement local par une variable d’environnement non suivie, sans modifier le fichier de configuration :

   ```bash
   export CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE='postgresql://cadence_public:<LOCAL_ONLY_PASSWORD>@127.0.0.1:5432/cadence_test'
   npx wrangler dev --local --config wrangler.public.jsonc --ip 127.0.0.1
   ```

   La valeur locale doit rester dans l’environnement privé de développement et ne jamais viser la base Supabase active. Après configuration, tester lecture, affichage public, quota, refus d’une réponse nulle, RSVP autorisé, RSVP révoqué/expiré, isolation multi-événement et refus d’accès direct aux tables privées.

7. **Audit avant toute ouverture publique.** Vérifier `rolcanlogin = true`, `rolinherit = false`, `rolbypassrls = false`, aucune appartenance/propriété, `CONNECT` vrai et `CREATE`/`TEMPORARY` faux pour `cadence_public`; confirmer ses trois seuls `EXECUTE`, aucun privilège de table/séquence, aucun accès au schéma `storage` et aucune exécution de `cadence_public_consume_quota` par `anon`, `authenticated` ou `service_role`. Vérifier également que le mini-site est servi sur l’origine du Worker séparé, que son `/api/site` reste sur le chemin Hyperdrive, et que la route organisateur historique `/api/site` demeure enregistrée sans être utilisée par l’origine publique.

**Retour arrière ultérieur :** désactiver la route/binding du Worker public et/ou exécuter `ALTER ROLE cadence_public NOLOGIN` sur le projet concerné. Cela laisse délibérément intacte l’API organisateur historique `/api/site`; sa désactivation relève d’une décision séparée. Ne pas rétablir l’ancien JWT, ne pas ajouter `authenticator`, et ne pas tourner les clés de signature JWT/ECC du projet. Aucune étape Cloudflare/Supabase ci-dessus n’a été exécutée.

## Local

```bash
cp .dev.vars.example .dev.vars
npm run dev:worker
```

`.dev.vars` est ignoré par Git.

## Studio des sites — proposition 0006

`proposed/0006_studio_spaces.sql` ajoute uniquement une table de brouillons privés, sans modifier les événements, les identités ou le Worker public. RLS deny-all; seuls les appels organisateur côté serveur ont accès (JWT vérifié et propriétaire/révision filtrés dans chaque requête). À essayer sur une copie de préproduction avant toute activation. Non appliquée au projet réel. Sans table, l'interface indique que le stockage doit être activé; aucune sauvegarde fictive.

## Bibliothèque commune — proposition 0007

`proposed/0007_content_library.sql` ajoute uniquement une table de fiches privées liées par UUID aux brouillons de sites; elle ne modifie ni événements ni données de publication. Elle est à activer après 0006 sur une préproduction isolée, pas sur le projet distant actuel. Archive réversible; droits service-role restreints (pas de DELETE), RLS deny-all; chaque requête serveur valide le propriétaire. Le test `shared-content.test.mjs` applique les migrations initiales, 0006 et 0007 sur une base PGlite isolée et vérifie la mutualisation, l'isolation, les révisions et le lien événementiel.
