import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { defaultSite, projectSite, resolvePhase, sanitizeSite } from '../server/site.js';

const key = '11111111-1111-4111-8111-111111111111';
const parisNoon = Date.parse('2026-12-17T11:00:00Z');

function event(site, extra = {}) {
  return {
    title: 'Camille et Adrien',
    date: '2026-12-17',
    venue: 'Orangerie',
    budget: 48000,
    format_id: 'mariage',
    moments: [
      { name: 'Cérémonie', day: 0, start: 14 * 60, end: 15 * 60, place: 'Jardin', public: true, notes: 'budget caché', cost: 2500 },
      { name: 'Brief interne', day: 0, start: 11 * 60, end: 12 * 60, place: 'Régie', notes: 'privé', public: false },
      { name: 'Dîner', day: 0, start: 20 * 60, end: 22 * 60, place: 'Salle', public: true },
    ],
    providers: [
      { name: 'Atelier', role: 'Photo', directory: true, phone: '0600000000', email: 'secret@example.test' },
    ],
    people: [{ id: 'g2', first: 'Noah', last: 'Bernard', phone: '0611111111', table: 't-secret' }],
    tables: [
      { id: 't1', name: 'Orangerie' },
      { id: 't-secret', name: 'Table privée' },
    ],
    book: {
      address: '12 rue des Tilleuls',
      routes: 'Train',
      parking: 'Cour',
      site,
    },
    ...extra,
  };
}

test('a legacy mini-site keeps its invitation and gains the three temporalities', () => {
  const legacy = {
    key: null,
    access: 'private',
    sections: [{ id: 'story', visible: true }],
    story: 'Une journée au jardin.',
    practical: '',
    stay: '',
    links: [],
    pot: '',
    cover: '',
    gallery: [],
    titleFont: 'serif',
    tone: 'paper',
  };
  const clean = sanitizeSite(legacy);
  assert.equal(clean.story, 'Une journée au jardin.');
  assert.equal(clean.live, 'auto');
  assert.equal(clean.timezone, 'Europe/Paris');
  assert.equal(clean.phases.day.some((section) => section.id === 'clock'), true);
  assert.equal(clean.phases.after.find((section) => section.id === 'guestbook').visible, false);
  assert.equal(sanitizeSite({ ...defaultSite('mariage'), videos: [{ label: 'Film', url: 'http://example.test' }] }), null);
  assert.equal(
    sanitizeSite({
      ...defaultSite('mariage'),
      phases: { ...defaultSite('mariage').phases, after: defaultSite('mariage').phases.after.map((section) => ({ ...section, visible: true })) },
    }).phases.after.find((section) => section.id === 'guestbook').visible,
    false,
  );
});

test('the public phase follows the event date and timezone, unless the organiser overrides it', () => {
  assert.equal(resolvePhase('2026-12-17', 'Europe/Paris', 'auto', parisNoon), 'day');
  assert.equal(resolvePhase('2026-12-18', 'Europe/Paris', 'auto', parisNoon), 'before');
  assert.equal(resolvePhase('2026-12-16', 'Europe/Paris', 'auto', parisNoon), 'after');
  assert.equal(resolvePhase('2026-12-18', 'Pacific/Tahiti', 'auto', Date.parse('2026-12-18T08:00:00Z')), 'before');
  assert.equal(resolvePhase('2026-12-18', 'Europe/Paris', 'auto', Date.parse('2026-12-18T08:00:00Z')), 'day');
  assert.equal(resolvePhase('2026-12-18', 'Europe/Paris', 'after', parisNoon), 'after');
});

test('Jour J reuses the public planning and never exposes the seating plan', () => {
  const site = {
    ...defaultSite('mariage'),
    access: 'link',
    key,
    live: 'day',
    flash: 'La cérémonie avance de dix minutes.',
    useful: 'Les calèches partent à 18 h.',
  };
  const view = projectSite(
    event(site),
    {
      now: parisNoon,
      guest: { table: 'Orangerie', places: 2, email: 'lea@example.test', phone: '0602' },
      songs: [{ title: 'Aube', artist: 'Duo', url: 'https://secret.example' }],
    },
    false,
  );
  assert.equal(view.phase, 'day');
  assert.equal(view.current, null);
  assert.equal(view.next.name, 'Cérémonie');
  assert.equal(view.program.some((moment) => moment.name === 'Brief interne'), false);
  assert.deepEqual(view.seat, { table: 'Orangerie', places: 2 });
  assert.equal(view.flash, 'La cérémonie avance de dix minutes.');
  assert.deepEqual(view.music, [{ title: 'Aube', artist: 'Duo' }]);
  assert.equal(view.rsvp, false);
  const encoded = JSON.stringify(view);
  for (const forbidden of ['48000', '0600000000', 'secret@example.test', '0602', 'lea@example.test', 'Table privée', 'Noah', 'budget caché', '2500', 'guestbook']) {
    assert.equal(encoded.includes(forbidden), false, forbidden);
  }
  const anonymous = projectSite(event(site), { now: parisNoon }, false);
  assert.equal(anonymous.seat, null);
  const preview = projectSite(event({ ...site, live: 'auto', access: 'private', key: null }), { phase: 'after', now: parisNoon }, true);
  assert.equal(preview.phase, 'after');
  const forced = projectSite(event({ ...site, live: 'auto' }), { phase: 'after', now: parisNoon }, false);
  assert.equal(forced.phase, 'day');
});

test('Après publishes only connected copy, photos and links', () => {
  const site = {
    ...defaultSite('mariage'),
    access: 'link',
    key,
    live: 'after',
    thanks: 'Merci d’avoir été là.',
    memories: 'Le jardin, le soir.',
    videos: [{ label: 'Film', url: 'https://example.test/film' }],
    gallery: [],
  };
  const view = projectSite(event(site), { now: parisNoon, songs: [{ title: 'Aube', artist: 'Duo' }] }, false);
  assert.equal(view.phase, 'after');
  assert.equal(view.sections.includes('guestbook'), false);
  assert.equal(view.thanks, 'Merci d’avoir été là.');
  assert.deepEqual(view.gallery, []);
  assert.deepEqual(view.videos, [{ label: 'Film', url: 'https://example.test/film' }]);
  assert.equal(view.music[0].title, 'Aube');
  assert.equal(JSON.stringify(view).includes('livre'), false);
});

test('the proposed public SQL stays unapplied and does not widen access', () => {
  const sql = readFileSync(new URL('../migrations/proposed/0006_live_phases.sql', import.meta.url), 'utf8');
  assert.match(sql, /NE PAS APPLIQUER/);
  assert.match(sql, /cadence_public_site/);
  assert.match(sql, /guestbook/);
  assert.doesNotMatch(sql, /grant\s+execute[\s\S]*\banon\b/i);
  assert.doesNotMatch(sql, /service_role/);
});
