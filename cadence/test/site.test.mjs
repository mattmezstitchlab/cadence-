import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { decideRsvp, defaultSite, guardRevision, hashToken, projectSite, sanitizeSite, sectionIds } from '../server/site.js';

const formats = JSON.parse(readFileSync(new URL('../migrations/seeds/event_formats.json', import.meta.url), 'utf8'));
const secret = {
  id: 'evt',
  format_id: 'mariage',
  title: 'Camille et Adrien',
  date: '2027-06-20',
  venue: 'Orangerie',
  budget: 48000,
  guests: 120,
  moments: [
    {
      id: 'm1',
      name: 'Cérémonie',
      day: 0,
      start: 960,
      end: 1020,
      place: 'Jardin',
      notes: 'budget caché',
      cost: 2500,
      provider: 'photo',
      instructions: 'téléphone du traiteur',
      public: true,
    },
    {
      id: 'm2',
      name: 'Brief interne',
      day: 0,
      start: 800,
      end: 840,
      place: 'Régie',
      notes: 'privé',
      public: false,
    },
  ],
  providers: [
    { id: 'photo', name: 'Atelier', role: 'Photo', directory: true, phone: '0600000000', email: 'secret@example.test' },
    { id: 'hidden', name: 'Privé', role: 'Contrat', directory: false, phone: '0611111111', email: 'hide@example.test' },
  ],
  book: {
    address: '12 rue des Tilleuls',
    routes: 'Train jusqu’à la gare',
    parking: 'Cour intérieure',
    site: {
      ...defaultSite('mariage'),
      access: 'private',
      key: '11111111-1111-4111-8111-111111111111',
      story: 'Une journée au jardin.',
      practical: 'Tenue claire.',
      stay: 'Hôtel de la gare.',
      pot: 'https://example.test/cagnotte',
      links: [{ label: 'Plan', url: 'https://example.test/plan' }],
    },
  },
};

test('every event format keeps the same sections, with its own defaults', () => {
  assert.equal(formats.length, 12);
  for (const format of formats) {
    const site = defaultSite(format.id);
    assert.deepEqual(
      site.sections.map((section) => section.id),
      sectionIds,
    );
    assert.equal(sanitizeSite(site)?.access, 'private');
    assert.equal(site.key, null);
  }
  assert.equal(defaultSite('mariage').sections.find((section) => section.id === 'stay').visible, true);
  assert.equal(defaultSite('concert').sections.find((section) => section.id === 'rsvp').visible, false);
  assert.equal(defaultSite('sport').sections.find((section) => section.id === 'music').visible, false);
});

test('the public projection drops private, financial and personal fields', () => {
  assert.equal(projectSite(secret, {}, false), null);
  const published = structuredClone(secret);
  published.book.site.access = 'link';
  const view = projectSite(
    published,
    { formatName: 'Mariage', cover: '/images/mariage.webp', songs: [{ title: 'Aube', artist: 'Duo', author: 'secret', url: 'https://x' }] },
    false,
  );
  const encoded = JSON.stringify(view);
  for (const forbidden of ['48000', '0600000000', 'secret@example.test', '0611111111', 'hide@example.test', '2500', 'budget caché', 'téléphone du traiteur', 'Privé'])
    assert.equal(encoded.includes(forbidden), false, forbidden);
  assert.equal(view.title, 'Camille et Adrien');
  assert.equal(view.program.length, 1);
  assert.equal(view.program[0].name, 'Cérémonie');
  assert.equal(view.program[0].place, 'Jardin');
  assert.equal(view.team.length, 1);
  assert.equal(view.team[0].name, 'Atelier');
  assert.deepEqual(view.music, [{ title: 'Aube', artist: 'Duo' }]);
  assert.equal(view.places.address, '12 rue des Tilleuls');
  assert.equal(view.rsvp, true);
  const closed = structuredClone(published);
  closed.book.site.sections = closed.book.site.sections.map((section) =>
    section.id === 'places' || section.id === 'team' ? { ...section, visible: false } : section,
  );
  const quiet = projectSite(closed, { songs: [{ title: 'Aube', artist: 'Duo' }] }, false);
  assert.equal(quiet.places, null);
  assert.deepEqual(quiet.team, []);
});

test('an RSVP requires a guest token and never creates an unknown guest', () => {
  const token = 'a'.repeat(43);
  const digest = hashToken(token);
  assert.equal(digest, createHash('sha256').update(token).digest('hex'));
  assert.equal(hashToken('abc'), '');
  const people = [
    {
      id: 'g1',
      first: 'Léa',
      last: 'Martin',
      status: 'pending',
      email: 'lea@example.test',
      phone: '0602',
      table: 't1',
      locked: true,
      extra: 0,
    },
  ];
  const passes = [{ guestId: 'g1', token: digest, expiresAt: '2099-01-01T00:00:00.000Z', revokedAt: null }];
  const updated = decideRsvp(people, passes, token, 'confirmed', Date.parse('2026-01-01'));
  assert.equal(updated.people.length, 1);
  assert.equal(updated.people[0].status, 'confirmed');
  assert.equal(updated.people[0].email, 'lea@example.test');
  const replay = decideRsvp(updated.people, passes, token, 'confirmed', Date.parse('2026-01-01'));
  assert.equal(replay.unchanged, true);
  assert.equal(decideRsvp(people, passes, digest, 'declined').ok, false);
  assert.equal(decideRsvp(people, passes, 'b'.repeat(43), 'declined').ok, false);
  assert.equal(
    sanitizeSite({
      ...defaultSite('mariage'),
      passes: [{ guestId: 'g1', token, expiresAt: '2099-01-01T00:00:00.000Z', revokedAt: null }],
    }),
    null,
  );
  assert.equal(sanitizeSite({ ...defaultSite('mariage'), passes: [{ ...passes[0] }] })?.passes[0].token, digest);
  assert.equal(sanitizeSite({ ...defaultSite('mariage'), pot: 'http://example.test' }), null);
  assert.equal(sanitizeSite(defaultSite('mariage'))?.coverPublished, false);
  assert.equal(guardRevision({ revision: 2, people }, 1, people).conflict, true);
});

test('the editor stays inside the event and the public page is separate', () => {
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  const publicWorker = readFileSync(new URL('../worker/public.js', import.meta.url), 'utf8');
  const mainWorker = readFileSync(new URL('../worker/index.js', import.meta.url), 'utf8');
  const sql = readFileSync(new URL('../migrations/proposed/0005_public_site.sql', import.meta.url), 'utf8');
  const editor = readFileSync(new URL('../src/Minisite.tsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/site.css', import.meta.url), 'utf8');
  assert.match(app, /Landing, ShowcaseRoute/);
  assert.match(app, /isRootLanding/);
  assert.match(app, /isPreviewFeature\(showcase\).*ShowcaseRoute/);
  assert.match(app, /if \(siteKey\) return <PublicSite \/>/);
  assert.match(app, /tab === 'site'/);
  assert.match(editor, /NEXT_PUBLIC_CADENCE_PUBLIC_ORIGIN/);
  assert.match(editor, /aucun lien public n’est\s+affiché/i);
  assert.match(editor, /RSVP est confirmée uniquement après succès de l’API publique/);
  assert.match(readFileSync(new URL('../src/SiteView.tsx', import.meta.url), 'utf8'), /aucune réponse RSVP n’est envoyée ni enregistrée/);
  assert.match(editor, /Ordinateur/);
  assert.match(editor, /Mobile/);
  assert.match(css, /\.site-frame\.mobile/);
  assert.match(publicWorker, /cadence_public_site/);
  assert.match(publicWorker, /cadence_public_rsvp/);
  assert.match(sql, /event_public_covers/);
  assert.doesNotMatch(sql, /grant[^;]*cadence-files/i);
  assert.match(mainWorker, /['"]\/api\/site['"]:\s*site/);
  assert.match(editor, /hashToken/);
  assert.match(editor, /coverPublished/);
  assert.match(editor, /Avant/);
  assert.match(editor, /Jour J/);
  assert.match(editor, /Après/);
  assert.match(editor, /site-studio/);
  assert.match(css, /grid-template-columns:minmax\(210px, 250px\)/);
  assert.doesNotMatch(editor, /invite=\$\{pass\.token\}/);
});
