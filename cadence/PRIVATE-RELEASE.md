# CADENCE — recette privée de convergence

18 décembre 2026 : autorisation du propriétaire pour le déploiement privé sur le Worker `cadence` existant, couvert par Cloudflare Access. Le Worker `cadence-public` et les autres sites AIME restent inchangés.

Les migrations additives `0006_studio_spaces.sql` et `0007_content_library.sql` ont été appliquées au projet Supabase CADENCE. Vérification réelle : RLS activée, aucune politique directe, pas de lecture par anon/authenticated, accès SELECT/INSERT/UPDATE réservé au service serveur, pas de DELETE pour service_role. Les tables événementielles ne sont pas modifiées.

La configuration par défaut reste fermée et les URL de preview restent désactivées. Cloudflare Builds utilise `npm run build`, puis `npx wrangler versions upload --config wrangler.private.jsonc --keep-vars`, depuis `cadence/`. Ce dernier charge une version, sans déploiement automatique. Le déploiement doit être validé explicitement dans le tableau de bord et l'Access existant doit rester actif. Vérifier la connexion, les espaces et les deux nouveaux endpoints après le déploiement; aucune publication publique ou transaction n'est autorisée par cette recette.
