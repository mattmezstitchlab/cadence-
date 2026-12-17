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

export const uid = (value) => typeof value === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value);
const identifier = (value) => typeof value === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(value);
export const tokenOK = (value) => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);
const text = (value, max) => typeof value === 'string' && value.length <= max;
const stamp = (value) => typeof value === 'string' && value.length <= 40 && Number.isFinite(Date.parse(value));
export const READ_LIMIT = 60;
export const WRITE_LIMIT = 8;
export const PASS_DAYS = 90;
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
    passes: [],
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
  const rawPasses = input.passes === undefined ? [] : input.passes;
  if (!Array.isArray(rawPasses) || rawPasses.length > 500) return null;
  const passes = [];
  const tokens = new Set();
  const guests = new Set();
  for (const pass of rawPasses) {
    if (!pass || !identifier(pass.guestId) || !tokenOK(pass.token) || !stamp(pass.expiresAt)) return null;
    if (!(pass.revokedAt === null || stamp(pass.revokedAt))) return null;
    if (tokens.has(pass.token) || guests.has(pass.guestId)) return null;
    tokens.add(pass.token);
    guests.add(pass.guestId);
    passes.push({
      guestId: pass.guestId,
      token: pass.token,
      expiresAt: pass.expiresAt,
      revokedAt: pass.revokedAt,
    });
  }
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
    passes,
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
          .filter((moment) => moment && moment.name && moment.public === true)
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

export function matchPass(passes, token, people, now = Date.now()) {
  if (!tokenOK(token)) return { ok: false, reason: 'invalid' };
  const pass = (passes || []).find((item) => item.token === token);
  if (!pass) return { ok: false, reason: 'invalid' };
  if (pass.revokedAt) return { ok: false, reason: 'revoked' };
  if (!stamp(pass.expiresAt) || Date.parse(pass.expiresAt) <= now) return { ok: false, reason: 'expired' };
  const same = (people || []).filter((guest) => guest.id === pass.guestId);
  if (same.length !== 1) return { ok: false, reason: 'invalid' };
  return { ok: true, guest: same[0], pass };
}

export function decideRsvp(people, passes, token, status, now = Date.now()) {
  if (status !== 'confirmed' && status !== 'declined') return { ok: false, reason: 'invalid' };
  const found = matchPass(passes, token, people, now);
  if (!found.ok) return found;
  if (found.guest.status === status) return { ok: true, unchanged: true, guestId: found.guest.id };
  const reply = new Date(now).toISOString().slice(0, 10);
  return {
    ok: true,
    unchanged: false,
    guestId: found.guest.id,
    label: `${found.guest.first} ${found.guest.last}`.trim(),
    people: people.map((guest) => (guest.id === found.guest.id ? { ...guest, status, reply } : guest)),
  };
}

export function guardRevision(room, expected, people) {
  if (!room || room.revision !== expected) return { conflict: true };
  return { conflict: false, room: { ...room, people, revision: room.revision + 1 } };
}
