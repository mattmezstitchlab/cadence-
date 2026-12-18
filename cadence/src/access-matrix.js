// Permission matrix for one event and several roles.
// Status values describe the current code, not a promise that a screen exists.
// test fixtures must stay labeled and must never be written to a production database.

export const ROLE_IDS = ['organizer', 'guest', 'provider', 'team'];

export const capabilities = [
  {
    id: 'planning',
    label: 'Planning',
    organizer: 'exists',
    guest: 'partial',
    provider: 'partial',
    team: 'partial',
    note: 'L’organisateur a le planning complet. Le mini-site ne projette que les moments publics. Le Jour J filtre les moments d’un prestataire sur sa fiche, et ceux du jour pour l’équipe.',
  },
  {
    id: 'invitation',
    label: 'Invitation personnelle',
    organizer: 'exists',
    guest: 'reusable',
    provider: 'absent',
    team: 'absent',
    note: 'Le mini-site (Avant, Jour J, Après) et les laissez-passer RSVP existent. Il n’y a pas encore d’interface personnelle unique regroupant table, repas et préférences.',
  },
  {
    id: 'rsvp',
    label: 'Confirmation de présence',
    organizer: 'exists',
    guest: 'exists',
    provider: 'absent',
    team: 'absent',
    note: 'decideRsvp et matchPass contrôlent le laissez-passer côté serveur.',
  },
  {
    id: 'program',
    label: 'Programme autorisé',
    organizer: 'exists',
    guest: 'exists',
    provider: 'partial',
    team: 'partial',
    note: 'projectSite ne publie que moment.public. Le lien ?partage= renvoie encore tous les moments, sans notes ni coûts : ce n’est pas une vue invité.',
  },
  {
    id: 'place',
    label: 'Lieu, accès, stationnement',
    organizer: 'exists',
    guest: 'exists',
    provider: 'partial',
    team: 'exists',
    note: 'Adresse, itinéraire et stationnement sont dans le mini-site si la section est ouverte, et dans le pack Jour J.',
  },
  {
    id: 'seat',
    label: 'Table et place',
    organizer: 'exists',
    guest: 'partial',
    provider: 'absent',
    team: 'partial',
    note: 'Le mini-site peut montrer la table du laissez-passer. Le rôle Jour J « table » ne voit que sa table. Pas d’écran « ma place » autonome.',
  },
  {
    id: 'meal',
    label: 'Repas et préférences',
    organizer: 'exists',
    guest: 'to-build',
    provider: 'partial',
    team: 'partial',
    note: 'Le Jour J n’ajoute meal, allergy et access que si le rôle a needs. L’invité ne consulte pas encore ses propres préférences.',
  },
  {
    id: 'pot',
    label: 'Cagnotte',
    organizer: 'exists',
    guest: 'partial',
    provider: 'absent',
    team: 'absent',
    note: 'Le lien de cagnotte n’apparaît sur le mini-site que si la section liens est ouverte. Pas de paiement dans CADENCE.',
  },
  {
    id: 'music',
    label: 'Suggestions musicales',
    organizer: 'exists',
    guest: 'exists',
    provider: 'partial',
    team: 'absent',
    note: 'Clés séparées invité et DJ, avec expiration. Le DJ ne reçoit pas les propositions en attente.',
  },
  {
    id: 'budget',
    label: 'Budget',
    organizer: 'exists',
    guest: 'denied',
    provider: 'denied',
    team: 'partial',
    note: 'Le lien de partage force budget et coûts à 0, et n’est pas une vue participant. Le Jour J d’un prestataire ne reçoit plus que ses propres lignes, via vendorLedger, et seulement si le drapeau finance est ouvert.',
  },
  {
    id: 'contracts',
    label: 'Contrats et documents',
    organizer: 'exists',
    guest: 'denied',
    provider: 'to-build',
    team: 'partial',
    note: 'essentialDocs ne renvoie des documents essentiels qu’aux rôles admin et coordinator. Un prestataire n’a pas encore son portefeuille de contrats.',
  },
  {
    id: 'payments',
    label: 'Paiements du prestataire',
    organizer: 'exists',
    guest: 'denied',
    provider: 'to-build',
    team: 'denied',
    note: 'Les dépenses existent pour l’organisateur. Aucune vue « mes paiements » limitée à une seule fiche prestataire.',
  },
  {
    id: 'provider-desk',
    label: 'Espace prestataire multi-événements',
    organizer: 'absent',
    guest: 'absent',
    provider: 'to-build',
    team: 'absent',
    note: 'Le Jour J connaît le rôle vendor pour un événement. Il n’y a pas de portefeuille de plusieurs événements relié à une carte Point Zéro.',
  },
  {
    id: 'missions',
    label: 'Missions de l’équipe',
    organizer: 'exists',
    guest: 'denied',
    provider: 'partial',
    team: 'partial',
    note: 'Les tâches d’un coordinateur restent groupées. Tout autre rôle ne reçoit que les missions dont assignee est exactement son identifiant. Sans attribution, la liste est vide.',
  },
  {
    id: 'contacts',
    label: 'Contacts autorisés',
    organizer: 'exists',
    guest: 'denied',
    provider: 'partial',
    team: 'exists',
    note: 'L’équipe reçoit tous les contacts. Les autres rôles Jour J ne reçoivent que les contacts marqués partagés.',
  },
  {
    id: 'offline',
    label: 'Hors connexion',
    organizer: 'exists',
    guest: 'to-build',
    provider: 'partial',
    team: 'exists',
    note: 'Le pack Jour J hors ligne existe pour l’accès équipe. Il n’est pas décliné selon une permission fine par témoin ou par invité.',
  },
  {
    id: 'identity',
    label: 'Une identité, plusieurs rôles',
    organizer: 'to-build',
    guest: 'to-build',
    provider: 'to-build',
    team: 'to-build',
    note: 'Chaque accès est un jeton séparé (compte, partage, équipe, mini-site, musique). Rien ne relie encore une même personne Point Zéro à plusieurs événements et plusieurs rôles.',
  },
];

export const surfaces = {
  organizer: {
    label: 'Organisateur',
    status: 'exists',
    reuse: ['Header', 'Planner', 'Providers', 'Guests', 'Seating', 'Budget', 'Tasks', 'Playlist', 'DayDesk', 'Minisite'],
  },
  guest: {
    label: 'Invité',
    status: 'partial',
    reuse: ['PublicSite', 'projectSite', 'matchPass', 'SharedMusic'],
  },
  provider: {
    label: 'Prestataire',
    status: 'partial',
    reuse: ['DayDesk vendor', 'directory filtré sur la fiche'],
  },
  team: {
    label: 'Équipe',
    status: 'partial',
    reuse: ['DayDesk', 'authorize', 'essentialDocs'],
  },
};

export function allowed(role, capabilityId) {
  const row = capabilities.find((item) => item.id === capabilityId);
  if (!row || !ROLE_IDS.includes(role)) return 'absent';
  return row[role];
}

export function canSee(role, capabilityId) {
  return !['denied', 'absent', 'to-build'].includes(allowed(role, capabilityId));
}

const FIXTURE_EVENT = {
  test: true,
  label: 'ESSAI — données fictives',
  title: 'ESSAI — Cérémonie fictive',
  date: '2026-06-21',
  venue: 'Lieu fictif',
  formatName: 'Mariage',
};

export function supportBrief(event = FIXTURE_EVENT) {
  if (!event || event.test !== true) {
    throw new Error('Un brief de supports ne part que d’un événement d’essai.');
  }
  return {
    source: 'cadence-event',
    transmitted: false,
    test: true,
    title: String(event.title || '').slice(0, 140),
    date: String(event.date || ''),
    venue: String(event.venue || '').slice(0, 140),
    format: String(event.formatName || '').slice(0, 80),
    note: 'Préparation locale. Aucune commande n’est envoyée, et seuls les champs qu’un organisateur choisit de partager pourront l’être.',
  };
}

export const fixtureEvent = FIXTURE_EVENT;
