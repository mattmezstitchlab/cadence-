export const sectionIds = [
  'cover',
  'story',
  'program',
  'places',
  'rsvp',
  'practical',
  'stay',
  'gallery',
  'team',
  'music',
  'links',
];

const hiddenByFormat = {
  mariage: [],
  anniversaire: ['stay'],
  prive: ['stay'],
  bapteme: ['music', 'links'],
  seminaire: ['stay', 'gallery', 'music'],
  entreprise: ['stay'],
  concert: ['rsvp', 'stay'],
  festival: ['rsvp'],
  inauguration: ['stay', 'music'],
  vernissage: ['rsvp', 'stay'],
  sport: ['stay', 'gallery', 'music'],
  libre: [],
};

const uid = (value) => typeof value === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value);
const text = (value, max) => typeof value === 'string' && value.length <= max;
const https = (value) => {
  if (!text(value, 300) || !/^https:\/\//i.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !!url.hostname && !url.username && !url.password;
  } catch {
    return false;
  }
};

export function defaultSite(formatId) {
  const hidden = new Set(hiddenByFormat[formatId] || hiddenByFormat.libre);
  return {
    key: null,
    access: 'private',
    sections: sectionIds.map((id) => ({ id, visible: !hidden.has(id) })),
    story: '',
    practical: '',
    stay: '',
    links: [],
    pot: '',
    cover: '',
    gallery: [],
    titleFont: 'serif',
    tone: 'paper',
  };
}

export function sanitizeSite(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  if (!['private', 'link'].includes(input.access)) return null;
  if (!(input.key === null || uid(input.key))) return null;
  if (!Array.isArray(input.sections)) return null;
  const seen = new Set();
  const sections = [];
  for (const row of input.sections) {
    if (!row || !sectionIds.includes(row.id) || seen.has(row.id) || typeof row.visible !== 'boolean') return null;
    seen.add(row.id);
    sections.push({ id: row.id, visible: row.visible });
  }
  for (const id of sectionIds) if (!seen.has(id)) sections.push({ id, visible: false });
  if (!text(input.story, 2000) || !text(input.practical, 2000) || !text(input.stay, 2000)) return null;
  if (!Array.isArray(input.links) || input.links.length > 6) return null;
  const links = [];
  for (const link of input.links) {
    if (!link || !text(link.label, 80) || !link.label.trim() || !https(link.url)) return null;
    links.push({ label: link.label.trim(), url: link.url });
  }
  if (!(input.pot === '' || https(input.pot))) return null;
  if (!(input.cover === '' || uid(input.cover))) return null;
  if (!Array.isArray(input.gallery) || input.gallery.length > 8 || !input.gallery.every(uid)) return null;
  if (new Set(input.gallery).size !== input.gallery.length) return null;
  if (!['serif', 'sans'].includes(input.titleFont) || !['ink', 'paper'].includes(input.tone)) return null;
  return {
    key: input.key,
    access: input.access,
    sections,
    story: input.story.trim(),
    practical: input.practical.trim(),
    stay: input.stay.trim(),
    links,
    pot: input.pot,
    cover: input.cover,
    gallery: [...input.gallery],
    titleFont: input.titleFont,
    tone: input.tone,
  };
}

const clock = (minutes) => {
  const value = ((Math.floor(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
};

const visibleIds = (site) => site.sections.filter((section) => section.visible).map((section) => section.id);

export function projectSite(event, assets = {}, preview = false) {
  const site = sanitizeSite(event?.book?.site);
  if (!site) return null;
  if (!preview && (site.access !== 'link' || !site.key)) return null;
  const open = new Set(visibleIds(site));
  const images = assets.images || {};
  const coverImage = site.cover && images[site.cover] ? images[site.cover] : '';
  const view = {
    title: event.title,
    date: event.date,
    format: assets.formatName || '',
    tone: site.tone,
    titleFont: site.titleFont,
    sections: visibleIds(site),
    cover: open.has('cover')
      ? { image: coverImage, fallback: coverImage ? '' : assets.cover || '', venue: event.venue || '' }
      : null,
    story: open.has('story') ? site.story : '',
    program: open.has('program')
      ? [...(event.moments || [])]
          .filter((moment) => moment && moment.name)
          .sort((a, b) => a.day - b.day || a.start - b.start)
          .map((moment) => ({
            name: moment.name,
            day: moment.day,
            start: clock(moment.start),
            end: clock(moment.end),
            place: moment.place || '',
          }))
      : [],
    places: open.has('places')
      ? {
          venue: event.venue || '',
          address: event.book?.address || '',
          routes: event.book?.routes || '',
          parking: event.book?.parking || '',
        }
      : null,
    practical: open.has('practical') ? site.practical : '',
    stay: open.has('stay') ? site.stay : '',
    gallery: open.has('gallery') ? site.gallery.filter((id) => images[id]).map((id) => images[id]) : [],
    team: open.has('team')
      ? (event.providers || [])
          .filter((provider) => provider?.directory && provider.name)
          .map((provider) => ({ name: provider.name, role: provider.role || '' }))
      : [],
    music: open.has('music')
      ? (assets.songs || [])
          .filter((song) => song?.title && song?.artist)
          .map((song) => ({ title: song.title, artist: song.artist }))
      : [],
    links: open.has('links') ? site.links : [],
    pot: open.has('links') ? site.pot : '',
    rsvp: open.has('rsvp'),
  };
  return view;
}

export function normalizeName(value) {
  return String(value || '')
    .trim()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function replyToGuest(people, name, status, id) {
  const clean = String(name || '').trim().replace(/\s+/g, ' ');
  if (!text(clean, 160) || !clean || !['confirmed', 'declined'].includes(status)) return { error: 'Nom ou réponse invalide.' };
  const key = normalizeName(clean);
  const matches = people.filter((guest) => normalizeName(`${guest.first} ${guest.last}`) === key);
  if (matches.length > 1) return { error: 'Plusieurs invités portent ce nom. L’organisateur doit les distinguer.' };
  const reply = new Date().toISOString().slice(0, 10);
  if (matches.length === 1) {
    const guest = matches[0];
    return {
      people: people.map((item) => (item.id === guest.id ? { ...item, status, reply } : item)),
      guestId: guest.id,
      label: `${guest.first} ${guest.last}`.trim(),
    };
  }
  const parts = clean.split(' ');
  const first = parts.shift();
  const last = parts.join(' ');
  const guest = {
    id,
    first,
    last,
    email: '',
    phone: '',
    group: '',
    status,
    table: '',
    locked: false,
    invitation: 'Réponse en ligne',
    meal: '',
    allergy: '',
    access: '',
    extra: 0,
    names: '',
    notes: '',
    sent: '',
    reply,
  };
  return { people: [...people, guest], guestId: id, label: clean };
}
