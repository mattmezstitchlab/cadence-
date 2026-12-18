import { eventModel, normalizeTemplate } from './model-templates.js';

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

export const daySectionIds = ['clock', 'now', 'program', 'flash', 'seat', 'places', 'music', 'useful'];
export const afterSectionIds = ['thanks', 'memories', 'album', 'videos', 'playlist', 'guestbook'];

export const timeZones = [
  ['Europe/Paris', 'Paris'],
  ['Europe/Brussels', 'Bruxelles'],
  ['Europe/Zurich', 'Zurich'],
  ['Europe/London', 'Londres'],
  ['Europe/Lisbon', 'Lisbonne'],
  ['Europe/Madrid', 'Madrid'],
  ['America/Martinique', 'Martinique'],
  ['America/Guadeloupe', 'Guadeloupe'],
  ['America/Cayenne', 'Cayenne'],
  ['America/Montreal', 'Montréal'],
  ['Pacific/Tahiti', 'Tahiti'],
  ['Indian/Reunion', 'La Réunion'],
  ['Pacific/Noumea', 'Nouméa'],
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
export const hashOK = (value) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const text = (value, max) => typeof value === 'string' && value.length <= max;
const stamp = (value) => typeof value === 'string' && value.length <= 40 && Number.isFinite(Date.parse(value));
export const READ_LIMIT = 60;
export const WRITE_LIMIT = 8;
export const PASS_DAYS = 90;
export const timeZoneOK = (value) => timeZones.some(([zone]) => zone === value);

function sha256(value) {
  function rotate(x, n) {
    return (x >>> n) | (x << (32 - n));
  }
  const k = [];
  const iv = [];
  const composite = {};
  for (let candidate = 2, count = 0; count < 64; candidate++) {
    if (composite[candidate]) continue;
    for (let i = 0; i < 313; i += candidate) composite[i] = candidate;
    iv[count] = (Math.pow(candidate, 0.5) * 4294967296) | 0;
    k[count] = (Math.pow(candidate, 1 / 3) * 4294967296) | 0;
    count++;
  }
  let ascii = value + '\x80';
  while (ascii.length % 64 !== 56) ascii += '\x00';
  const words = [];
  for (let i = 0; i < ascii.length; i++) {
    const code = ascii.charCodeAt(i);
    words[i >> 2] = (words[i >> 2] || 0) | (code << ((3 - (i % 4)) * 8));
  }
  words.push((value.length * 8 / 4294967296) | 0);
  words.push(value.length * 8);
  const hash = iv.slice();
  for (let offset = 0; offset < words.length; offset += 16) {
    const w = words.slice(offset, offset + 16);
    const start = hash.slice();
    for (let i = 0; i < 64; i++) {
      let next = w[i];
      if (i >= 16) {
        const w15 = w[i - 15];
        const w2 = w[i - 2];
        next =
          (w[i - 16] +
            (rotate(w15, 7) ^ rotate(w15, 18) ^ (w15 >>> 3)) +
            w[i - 7] +
            (rotate(w2, 17) ^ rotate(w2, 19) ^ (w2 >>> 10))) |
          0;
      }
      w[i] = next;
      const e = hash[4];
      const a = hash[0];
      const temp1 =
        (hash[7] +
          (rotate(e, 6) ^ rotate(e, 11) ^ rotate(e, 25)) +
          ((e & hash[5]) ^ (~e & hash[6])) +
          k[i] +
          next) |
        0;
      const temp2 = (rotate(a, 2) ^ rotate(a, 13) ^ rotate(a, 22)) + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
      hash.pop();
      hash.unshift((temp1 + temp2) | 0);
      hash[4] = (hash[4] + temp1) | 0;
    }
    for (let i = 0; i < 8; i++) hash[i] = (hash[i] + start[i]) | 0;
  }
  let result = '';
  for (let i = 0; i < 8; i++) {
    for (let shift = 3; shift >= 0; shift--) {
      const byte = (hash[i] >> (shift * 8)) & 255;
      result += byte.toString(16).padStart(2, '0');
    }
  }
  return result;
}

export function hashToken(token) {
  return tokenOK(token) ? sha256(token) : '';
}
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
  const quietMusic = hidden.has('music');
  return {
    key: null,
    access: 'private',
    sections: sectionIds.map((id) => ({ id, visible: !hidden.has(id) })),
    phases: {
      day: daySectionIds.map((id) => ({ id, visible: !(id === 'music' && quietMusic) })),
      after: afterSectionIds.map((id) => ({
        id,
        visible: id !== 'guestbook' && !(id === 'playlist' && quietMusic),
      })),
    },
    live: 'auto',
    timezone: 'Europe/Paris',
    story: '',
    practical: '',
    stay: '',
    links: [],
    pot: '',
    cover: '',
    gallery: [],
    passes: [],
    coverPublished: false,
    titleFont: 'serif',
    tone: 'paper',
    flash: '',
    useful: '',
    thanks: '',
    memories: '',
    videos: [],
  };
}

function readSections(raw, ids, fallback) {
  if (raw === undefined) return fallback;
  if (!Array.isArray(raw)) return null;
  const seen = new Set();
  const sections = [];
  for (const row of raw) {
    if (!row || !ids.includes(row.id) || seen.has(row.id) || typeof row.visible !== 'boolean') return null;
    seen.add(row.id);
    sections.push({ id: row.id, visible: row.id === 'guestbook' ? false : row.visible });
  }
  for (const id of ids) if (!seen.has(id)) sections.push({ id, visible: false });
  return sections;
}

function readVideos(raw) {
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || raw.length > 6) return null;
  const videos = [];
  for (const item of raw) {
    if (!item || !text(item.label, 80) || !item.label.trim() || !https(item.url)) return null;
    videos.push({ label: item.label.trim(), url: item.url });
  }
  return videos;
}

export function sanitizeSite(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  if (!['private', 'link'].includes(input.access)) return null;
  if (!(input.key === null || uid(input.key))) return null;
  const template = input.template === undefined ? undefined : normalizeTemplate(input.template);
  if (input.template !== undefined && !template) return null;
  const live = input.live === undefined ? 'auto' : input.live;
  if (!['auto', 'before', 'day', 'after'].includes(live)) return null;
  const timezone = input.timezone === undefined ? 'Europe/Paris' : input.timezone;
  if (!timeZoneOK(timezone)) return null;
  if (!Array.isArray(input.sections)) return null;
  const seen = new Set();
  const sections = [];
  for (const row of input.sections) {
    if (!row || !sectionIds.includes(row.id) || seen.has(row.id) || typeof row.visible !== 'boolean') return null;
    seen.add(row.id);
    sections.push({ id: row.id, visible: row.visible });
  }
  for (const id of sectionIds) if (!seen.has(id)) sections.push({ id, visible: false });
  const dayFallback = daySectionIds.map((id) => ({ id, visible: id !== 'guestbook' }));
  const afterFallback = afterSectionIds.map((id) => ({ id, visible: id !== 'guestbook' }));
  const day = readSections(input.phases?.day, daySectionIds, dayFallback);
  const after = readSections(input.phases?.after, afterSectionIds, afterFallback);
  if (!day || !after) return null;
  if (!text(input.story, 2000) || !text(input.practical, 2000) || !text(input.stay, 2000)) return null;
  const flash = input.flash === undefined ? '' : input.flash;
  const useful = input.useful === undefined ? '' : input.useful;
  const thanks = input.thanks === undefined ? '' : input.thanks;
  const memories = input.memories === undefined ? '' : input.memories;
  if (!text(flash, 2000) || !text(useful, 2000) || !text(thanks, 2000) || !text(memories, 2000)) return null;
  const videos = readVideos(input.videos);
  if (!videos) return null;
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
    if (!pass || !identifier(pass.guestId) || !hashOK(pass.token) || !stamp(pass.expiresAt)) return null;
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
    ...(template ? {template} : {}),
    key: input.key,
    access: input.access,
    sections,
    phases: { day, after },
    live,
    timezone,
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
    coverPublished: input.coverPublished === true,
    flash: flash.trim(),
    useful: useful.trim(),
    thanks: thanks.trim(),
    memories: memories.trim(),
    videos,
  };
}

const clock = (minutes) => {
  const value = ((Math.floor(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
};

const toMinutes = (value) => {
  const [hour, minute] = String(value).split(':').map(Number);
  return hour * 60 + minute;
};

export function calendarDay(now, timezone) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timeZoneOK(timezone) ? timezone : 'Europe/Paris',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function resolvePhase(date, timezone, live, now = Date.now()) {
  if (live === 'before' || live === 'day' || live === 'after') return live;
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return 'before';
  const today = calendarDay(now, timezone);
  if (today < date) return 'before';
  if (today > date) return 'after';
  return 'day';
}

const visibleIds = (sections) => sections.filter((section) => section.visible).map((section) => section.id);

export function projectSite(event, assets = {}, preview = false) {
  const site = sanitizeSite(event?.book?.site);
  if (!site) return null;
  if (!preview && (site.access !== 'link' || !site.key)) return null;
  const now = Number.isFinite(assets.now) ? assets.now : Date.now();
  const phase =
    preview && ['before', 'day', 'after'].includes(assets.phase)
      ? assets.phase
      : resolvePhase(event.date, site.timezone, site.live, now);
  const sections = phase === 'before' ? site.sections : site.phases[phase];
  const open = new Set(visibleIds(sections));
  const images = assets.images || {};
  const coverImage = site.cover && images[site.cover] ? images[site.cover] : '';
  // Model artwork is a private preview until explicitly imported and published
  // through the existing document/cover circuit (including the separate public Worker).
  const previewCover = preview && site.template ? eventModel(site.template.id)?.cover : '';
  const fallbackCover = previewCover || assets.cover || '';
  const program = [...(event.moments || [])]
    .filter((moment) => moment && moment.name && moment.public === true)
    .sort((a, b) => a.day - b.day || a.start - b.start)
    .map((moment) => ({
      name: moment.name,
      day: moment.day,
      start: clock(moment.start),
      end: clock(moment.end),
      place: moment.place || '',
    }));
  const running = program.filter((moment) => moment.day === 0);
  const minuteLabel = new Intl.DateTimeFormat('en-GB', {
    timeZone: site.timezone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(now);
  const minuteNow = toMinutes(minuteLabel);
  const current = running.find((moment) => toMinutes(moment.start) <= minuteNow && minuteNow < toMinutes(moment.end)) || null;
  const next = running.find((moment) => toMinutes(moment.start) > minuteNow) || null;
  const guest =
    assets.guest &&
    typeof assets.guest.table === 'string' &&
    Number.isInteger(assets.guest.places) &&
    assets.guest.places >= 0 &&
    assets.guest.places <= 20
      ? { table: assets.guest.table.slice(0, 80), places: assets.guest.places }
      : null;
  const songs = (assets.songs || [])
    .filter((song) => song?.title && song?.artist)
    .map((song) => ({ title: song.title, artist: song.artist }));
  const view = {
    title: event.title,
    date: event.date,
    format: assets.formatName || '',
    tone: site.tone,
    titleFont: site.titleFont,
    phase,
    timezone: site.timezone,
    sections: visibleIds(sections),
    cover: open.has('cover')
      ? { image: coverImage, fallback: coverImage ? '' : fallbackCover, venue: event.venue || '' }
      : null,
    banner: phase === 'before' ? '' : coverImage || fallbackCover,
    story: open.has('story') ? site.story : '',
    program: open.has('program') || open.has('now') ? program : [],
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
    gallery: open.has('gallery') || open.has('album') ? site.gallery.filter((id) => images[id]).map((id) => images[id]) : [],
    team: open.has('team')
      ? (event.providers || [])
          .filter((provider) => provider?.directory && provider.name)
          .map((provider) => ({ name: provider.name, role: provider.role || '' }))
      : [],
    music: open.has('music') || open.has('playlist') ? songs : [],
    links: open.has('links') ? site.links : [],
    pot: open.has('links') ? site.pot : '',
    rsvp: open.has('rsvp'),
    flash: open.has('flash') ? site.flash : '',
    useful: open.has('useful') ? site.useful : '',
    seat: open.has('seat') ? guest : null,
    thanks: open.has('thanks') ? site.thanks : '',
    memories: open.has('memories') ? site.memories : '',
    videos: open.has('videos') ? site.videos : [],
    current: open.has('now') ? current : null,
    next: open.has('now') ? next : null,
  };
  return view;
}

export function matchPass(passes, token, people, now = Date.now()) {
  const digest = hashToken(token);
  if (!digest) return { ok: false, reason: 'invalid' };
  const pass = (passes || []).find((item) => item.token === digest);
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
