// One local event, four projections. No network, no database, no role grant.

const GUEST = new Set([
  'Mariage civil',
  'Cortège',
  'Cérémonie religieuse',
  'Cérémonie laïque',
  'Photographies de groupe',
  'Vin d’honneur',
  'Entrée en salle',
  'Dîner de mariage',
  'Discours des témoins',
  'Animations',
  'Pièce montée',
  'Ouverture de bal',
  'Soirée dansante',
]);

export function isGuestMoment(name) {
  return GUEST.has(name);
}

export function clock(minutes) {
  const min = ((Math.floor(Number(minutes) || 0) % 1440) + 1440) % 1440;
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
}

export function projectRoles(moments) {
  const list = (Array.isArray(moments) ? moments : []).filter((moment) => moment && moment.day === 0);
  const ceremony = list.find((moment) => moment.name === 'Cérémonie religieuse' && moment.start === 900) || null;
  const guest = list.filter((moment) => isGuestMoment(moment.name));
  const ownShots = list.filter((moment) => moment.track === 'photo' || moment.provider === 'photo');
  const provider = ceremony
    ? [...ownShots, { ...ceremony, coverage: 'Couverture photo' }]
    : ownShots;
  const team = ceremony
    ? [{
        id: 'mission-ceremonie',
        name: 'Tenir le déroulé de la cérémonie religieuse',
        start: ceremony.start,
        end: ceremony.end,
        assignee: 'lea',
      }]
    : [];
  return { organizer: list, guest, provider, team, ceremony };
}

export const demonstration = [
  { name: 'Photos des préparatifs', track: 'photo', day: 0, start: 570, end: 720, place: 'Domaine des Ormes' },
  { name: 'Installation DJ', track: 'musique', day: 0, start: 540, end: 660, place: 'Domaine des Ormes' },
  { name: 'Cérémonie religieuse', track: 'ceremonie', day: 0, start: 900, end: 990, place: 'Domaine des Ormes' },
  { name: 'Photographies de groupe', track: 'photo', day: 0, start: 1035, end: 1110, place: 'Domaine des Ormes' },
  { name: 'Vin d’honneur', track: 'repas', day: 0, start: 1035, end: 1155, place: 'Domaine des Ormes' },
  { name: 'Dîner de mariage', track: 'repas', day: 0, start: 1170, end: 1290, place: 'Domaine des Ormes' },
];
