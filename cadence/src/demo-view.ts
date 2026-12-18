import { defaultSite, projectSite } from '../server/site.js';
import { isGuestMoment } from './four-views.js';
import type { Room } from './management';
import type { Plan } from './model';

export function participantView(plan: Plan, room: Room, phase: 'before' | 'day' | 'after' = 'before') {
  const site = {
    ...defaultSite('mariage'),
    access: 'link' as const,
    story: 'Le fil de la journée, tel qu’il est partagé avec les personnes invitées.',
    practical: 'Une tenue de saison. Seuls les horaires autorisés sont affichés.',
    flash: 'L’accueil se fait par la grille du jardin.',
    useful: 'Un point d’eau est prévu à l’arrivée.',
    thanks: 'Merci d’avoir été là.',
    memories: 'Les photos autorisées pourront être déposées ici.',
  };
  const guest = room.people[0];
  const table = room.tables.find((item) => item.id === guest?.table);
  return projectSite(
    {
      title: plan.title,
      date: plan.date,
      venue: plan.venue,
      moments: plan.moments.map((moment) => ({ ...moment, public: isGuestMoment(moment.name) })),
      providers: plan.providers.map((provider) => ({ ...provider, directory: false })),
      book: {
        ...plan.book,
        site,
        address: 'Allée des Ormes',
        routes: 'Gare, puis la navette indiquée par l’organisateur.',
        parking: 'Parking du verger.',
      },
    },
    {
      phase,
      formatName: 'Mariage',
      guest: table ? { table: table.name, places: 1 } : null,
      songs: [{ title: 'La Javanaise', artist: 'Serge Gainsbourg' }],
    },
    true,
  );
}
