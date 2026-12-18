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
