import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { hashToken } from '../server/site.js';

const raw = 'a'.repeat(43);
const otherRaw = 'c'.repeat(43);
const digest = hashToken(raw);
const otherDigest = hashToken(otherRaw);
const key = '11111111-1111-4111-8111-111111111111';
const otherKey = '22222222-2222-4222-8222-222222222222';
const eventId = 'evt-public-1';
const otherId = 'evt-public-2';
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const sections = [
  ['cover', true],
  ['story', true],
  ['program', true],
  ['places', true],
  ['rsvp', true],
  ['practical', false],
  ['stay', false],
  ['gallery', true],
  ['team', true],
  ['music', true],
  ['links', false],
].map(([id, visible]) => ({ id, visible }));

function site(passToken, siteKey) {
  return {
    key: siteKey,
    access: 'link',
    sections,
    story: 'Une journée au jardin.',
    practical: 'CODE SECRET PRIVE',
    stay: 'Hôtel privé',
    links: [],
    pot: '',
    cover: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    gallery: ['bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'],
    passes: [
      {
        guestId: 'g1',
        token: passToken,
        expiresAt: '2099-01-01T00:00:00.000Z',
        revokedAt: '',
      },
    ],
    coverPublished: false,
    titleFont: 'serif',
    tone: 'paper',
  };
}

function providers(passToken, siteKey) {
  return {
    items: [
      { id: 'photo', name: 'Atelier', role: 'Photo', directory: true, phone: '0600000000', email: 'secret@example.test' },
      { id: 'hidden', name: 'Privé', role: 'Contrat', directory: false, phone: '0611111111', email: 'hide@example.test' },
    ],
    book: {
      address: '12 rue des Tilleuls',
      routes: 'Train',
      parking: 'Cour',
      phone: '0699999999',
      site: site(passToken, siteKey),
    },
  };
}

const moments = [
  { name: 'Cérémonie', day: 0, start: 960, end: 1020, place: 'Jardin', public: true, notes: 'budget caché', cost: 2500 },
  { name: 'Brief interne', day: 0, start: 800, end: 840, place: 'Régie', public: false, notes: 'privé' },
];

const people = [
  { id: 'g1', first: 'Léa', last: 'Martin', status: 'pending', email: 'lea@example.test', phone: '0602' },
  { id: 'g2', first: 'Léa', last: 'Martin', status: 'pending', email: 'autre@example.test', phone: '0603' },
];

function json(value) {
  if (value == null || typeof value !== 'string') return value;
  return JSON.parse(value);
}

test('migration 0005 holds on an isolated database and never opens private tables', async () => {
  const db = await PGlite.create({ dataDir: 'memory://', extensions: { pgcrypto } });
  try {
    await db.exec(`
      create schema if not exists auth;
      create table auth.users (id uuid primary key);
      create schema if not exists storage;
      create table storage.buckets (
        id text primary key,
        name text,
        public boolean,
        file_size_limit bigint,
        allowed_mime_types text[]
      );
      create role anon nologin nobypassrls;
      create role authenticated nologin nobypassrls;
      create role authenticator nologin noinherit nobypassrls;
      create role service_role nologin bypassrls;
    `);
    for (const name of [
      '0001_schema.sql',
      '0002_auth_rls.sql',
      '0003_quotas.sql',
      '0004_expense_defaults_v1.sql',
      'proposed/0005_public_site.sql',
    ]) {
      try {
        await db.exec(readFileSync(new URL(`../migrations/${name}`, import.meta.url), 'utf8'));
      } catch (error) {
        throw new Error(`${name}: ${error.message}`);
      }
    }

    const role = await db.query(`
      select rolcanlogin, rolinherit, rolbypassrls, rolsuper,
             pg_has_role('authenticator', 'cadence_public', 'member') as member
      from pg_roles where rolname = 'cadence_public'
    `);
    assert.deepEqual(role.rows[0], {
      rolcanlogin: false,
      rolinherit: false,
      rolbypassrls: false,
      rolsuper: false,
      member: true,
    });

    const functions = await db.query(`
      select proname, prosecdef, proconfig::text as config, pg_get_userbyid(proowner) as owner
      from pg_proc
      where proname in ('cadence_public_site', 'cadence_public_rsvp', 'consume_quota')
      order by proname
    `);
    assert.equal(functions.rows.length, 3);
    for (const row of functions.rows) {
      assert.equal(row.prosecdef, true, row.proname);
      assert.notEqual(row.owner, 'cadence_public', row.proname);
      assert.match(row.config, /search_path=/);
      assert.doesNotMatch(row.config, /public/);
    }

    await db.exec('create role cadence_stranger nologin');
    const privileges = await db.query(`
      select
        has_function_privilege('cadence_public', 'public.cadence_public_site(text,text)', 'execute') as site,
        has_function_privilege('cadence_public', 'public.cadence_public_rsvp(text,text,text)', 'execute') as rsvp,
        has_function_privilege('cadence_public', 'public.consume_quota(text,timestamptz,integer)', 'execute') as quota,
        has_function_privilege('cadence_stranger', 'public.cadence_public_site(text,text)', 'execute') as stranger,
        has_function_privilege('cadence_stranger', 'public.consume_quota(text,timestamptz,integer)', 'execute') as stranger_quota,
        has_function_privilege('service_role', 'public.consume_quota(text,timestamptz,integer)', 'execute') as service_quota,
        has_function_privilege('anon', 'public.cadence_public_rsvp(text,text,text)', 'execute') as anon,
        has_table_privilege('cadence_public', 'public.events', 'select') as events,
        has_table_privilege('cadence_public', 'public.event_seating', 'select') as seating,
        has_table_privilege('cadence_public', 'public.event_public_covers', 'select') as covers,
        has_table_privilege('cadence_public', 'public.request_limits', 'select') as limits,
        has_schema_privilege('cadence_public', 'storage', 'usage') as storage,
        has_schema_privilege('cadence_public', 'extensions', 'usage') as extensions
    `);
    assert.deepEqual(privileges.rows[0], {
      site: true,
      rsvp: true,
      quota: true,
      stranger: false,
      stranger_quota: false,
      service_quota: true,
      anon: false,
      events: false,
      seating: false,
      covers: false,
      limits: false,
      storage: false,
      extensions: false,
    });
    const coverPolicy = await db.query(`
      select c.relrowsecurity as rls, count(p.polname)::int as policies
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      left join pg_policy p on p.polrelid = c.oid
      where n.nspname = 'public' and c.relname = 'event_public_covers'
      group by c.relrowsecurity
    `);
    assert.deepEqual(coverPolicy.rows[0], { rls: true, policies: 0 });
    const bucket = await db.query(`select public from storage.buckets where id = 'cadence-files'`);
    assert.equal(bucket.rows[0].public, false);
    const cryptoSchema = await db.query(`
      select n.nspname
      from pg_extension e
      join pg_namespace n on n.oid = e.extnamespace
      where e.extname = 'pgcrypto'
    `);
    assert.equal(cryptoSchema.rows[0].nspname, 'extensions');
    const vector = await db.query(
      `select encode(extensions.digest(convert_to($1, 'UTF8'), 'sha256'), 'hex') as digest`,
      [raw],
    );
    assert.equal(vector.rows[0].digest, digest);

    async function asRole(name, fn) {
      await db.exec(`set role ${name}`);
      try {
        return await fn();
      } finally {
        await db.exec('reset role');
      }
    }
    async function denied(name, sql, params = []) {
      await asRole(name, () =>
        assert.rejects(
          () => db.query(sql, params),
          (error) => {
            assert.match(`${error.code || ''} ${error.message || error}`, /42501|permission denied/i);
            return true;
          },
        ),
      );
    }
    await denied('cadence_public', 'select * from public.events');
    await denied('cadence_public', 'select * from public.event_seating');
    await denied('cadence_public', 'select * from public.event_public_covers');
    await denied('cadence_public', 'select * from storage.buckets');

    await db.query(
      `insert into public.events
        (id, workspace, format_id, title, venue, date, budget, guests, tracks, moments, providers, tasks)
       values ($1, 'workspace1', 'mariage', 'Camille et Adrien', 'Orangerie', '2027-06-20', 48000, 120, '[]'::jsonb, $2::jsonb, $3::jsonb, '[{"name":"secret-task"}]'::jsonb)`,
      [eventId, JSON.stringify(moments), JSON.stringify(providers(digest, key))],
    );
    await db.query(
      `insert into public.events
        (id, workspace, format_id, title, venue, date, budget, guests, tracks, moments, providers, tasks)
       values ($1, 'workspace1', 'mariage', 'Autre', 'Ailleurs', '2027-07-01', 10, 2, '[]'::jsonb, '[]'::jsonb, $2::jsonb, '[]'::jsonb)`,
      [otherId, JSON.stringify(providers(otherDigest, otherKey))],
    );
    await db.query(`insert into public.event_seating (event_id, people, tables, journal, revision) values ($1, $2::jsonb, '[]'::jsonb, '[]'::jsonb, 1)`, [
      eventId,
      JSON.stringify(people),
    ]);
    await db.query(`insert into public.event_seating (event_id, people, tables, journal, revision) values ($1, $2::jsonb, '[]'::jsonb, '[]'::jsonb, 1)`, [
      otherId,
      JSON.stringify([{ id: 'g1', first: 'Noé', last: 'Bernard', status: 'pending', email: 'noe@example.test', phone: '0604' }]),
    ]);
    await db.query(`insert into public.event_playlists (event_id, songs) values ($1, $2::jsonb)`, [
      eventId,
      JSON.stringify([{ title: 'Aube', artist: 'Duo', author: 'secret-author', url: 'https://hidden.example/song' }]),
    ]);

    const closed = json(
      (
        await asRole('cadence_public', () =>
          db.query(`select public.cadence_public_site($1, $2) as view`, [key, null]),
        )
      ).rows[0].view,
    );
    assert.equal(closed.rsvp, false);
    assert.equal(closed.greeting, '');
    assert.equal(closed.cover.image, '');
    assert.equal(closed.cover.fallback, '/images/mariage.webp');
    assert.deepEqual(closed.program.map((moment) => moment.name), ['Cérémonie']);
    assert.deepEqual(closed.team, [{ name: 'Atelier', role: 'Photo' }]);
    assert.deepEqual(closed.music, [{ title: 'Aube', artist: 'Duo' }]);
    assert.deepEqual(closed.gallery, []);
    assert.equal(closed.places.address, '12 rue des Tilleuls');
    assert.equal(closed.practical, '');
    const encoded = JSON.stringify(closed);
    for (const forbidden of [
      raw,
      digest,
      '48000',
      '0600000000',
      '0611111111',
      '0699999999',
      '0602',
      'secret@example.test',
      'hide@example.test',
      'lea@example.test',
      'Brief interne',
      'budget caché',
      'CODE SECRET PRIVE',
      'secret-task',
      'secret-author',
      'Privé',
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    ]) assert.equal(encoded.includes(forbidden), false, forbidden);

    const greeted = json(
      (
        await asRole('cadence_public', () =>
          db.query(`select public.cadence_public_site($1, $2) as view`, [key, raw]),
        )
      ).rows[0].view,
    );
    assert.equal(greeted.rsvp, true);
    assert.equal(greeted.greeting, 'Léa');
    const hashed = json(
      (
        await asRole('cadence_public', () =>
          db.query(`select public.cadence_public_site($1, $2) as view`, [key, digest]),
        )
      ).rows[0].view,
    );
    assert.equal(hashed.rsvp, false);

    await db.query(
      `update public.events set providers = jsonb_set(providers, '{book,site,passes,0,expiresAt}', '"2000-01-01T00:00:00.000Z"') where id = $1`,
      [eventId],
    );
    const expired = await asRole('cadence_public', () =>
      db.query(`select public.cadence_public_rsvp($1, $2, 'confirmed') as result`, [key, raw]),
    );
    assert.equal(expired.rows[0].result, null);
    await db.query(
      `update public.events set providers = jsonb_set(providers, '{book,site,passes,0,expiresAt}', '"2099-01-01T00:00:00.000Z"') where id = $1`,
      [eventId],
    );
    await db.query(
      `update public.events set providers = jsonb_set(providers, '{book,site,passes,0,revokedAt}', '"2026-05-01T00:00:00.000Z"') where id = $1`,
      [eventId],
    );
    const revoked = await asRole('cadence_public', () =>
      db.query(`select public.cadence_public_rsvp($1, $2, 'confirmed') as result`, [key, raw]),
    );
    assert.equal(revoked.rows[0].result, null);
    await db.query(
      `update public.events set providers = jsonb_set(providers, '{book,site,passes,0,revokedAt}', '""') where id = $1`,
      [eventId],
    );

    const accepted = json(
      (
        await asRole('cadence_public', () =>
          db.query(`select public.cadence_public_rsvp($1, $2, 'confirmed') as result`, [key, raw]),
        )
      ).rows[0].result,
    );
    assert.equal(accepted.ok, true);
    const seating = await db.query(`select people, journal, revision from public.event_seating where event_id = $1`, [eventId]);
    const storedPeople = json(seating.rows[0].people);
    const journal = json(seating.rows[0].journal);
    assert.equal(seating.rows[0].revision, 2);
    assert.deepEqual(
      storedPeople.map((guest) => guest.id),
      ['g1', 'g2'],
    );
    assert.equal(storedPeople[0].status, 'confirmed');
    assert.equal(storedPeople[1].status, 'pending');
    assert.equal(storedPeople[0].email, 'lea@example.test');
    assert.match(journal[0].message, /Léa Martin : Accepté/);
    assert.equal(JSON.stringify(journal).includes(raw), false);
    assert.equal(JSON.stringify(journal).includes(digest), false);
    const replay = json(
      (
        await asRole('cadence_public', () =>
          db.query(`select public.cadence_public_rsvp($1, $2, 'confirmed') as result`, [key, raw]),
        )
      ).rows[0].result,
    );
    assert.equal(replay.ok, true);
    const unchanged = await db.query(`select revision from public.event_seating where event_id = $1`, [eventId]);
    assert.equal(unchanged.rows[0].revision, 2);
    const crossed = await asRole('cadence_public', () =>
      db.query(`select public.cadence_public_rsvp($1, $2, 'declined') as result`, [otherKey, raw]),
    );
    assert.equal(crossed.rows[0].result, null);
    const otherPeople = json((await db.query(`select people from public.event_seating where event_id = $1`, [otherId])).rows[0].people);
    assert.equal(otherPeople[0].status, 'pending');
    const stale = await db.query(
      `update public.event_seating set journal = journal where event_id = $1 and revision = 1`,
      [eventId],
    );
    assert.equal(stale.affectedRows, 0);

    const windowStart = '2026-12-17T18:00:00Z';
    const firstQuota = await asRole('cadence_public', () =>
      db.query(`select public.consume_quota($1, $2::timestamptz, $3) as hits`, ['site-read:event-1', windowStart, 2]),
    );
    const secondQuota = await asRole('cadence_public', () =>
      db.query(`select public.consume_quota($1, $2::timestamptz, $3) as hits`, ['site-read:event-1', windowStart, 2]),
    );
    assert.equal(Number(firstQuota.rows[0].hits), 1);
    assert.equal(Number(secondQuota.rows[0].hits), 2);
    await asRole('cadence_public', () =>
      assert.rejects(
        () => db.query(`select public.consume_quota($1, $2::timestamptz, $3)`, ['site-read:event-1', windowStart, 2]),
        (error) => {
          assert.match(`${error.code || ''} ${error.message || error}`, /P0001|quota/i);
          return true;
        },
      ),
    );
    const hits = await db.query(`select hits from public.request_limits where bucket = 'site-read:event-1'`);
    assert.equal(hits.rows[0].hits, 2);
    await denied('cadence_public', 'select hits from public.request_limits');

    await db.query(
      `insert into public.event_public_covers (event_id, mime, bytes) values ($1, 'image/png', decode($2, 'base64'))`,
      [eventId, png],
    );
    const published = json(
      (
        await asRole('cadence_public', () => db.query(`select public.cadence_public_site($1, null) as view`, [key]))
      ).rows[0].view,
    );
    assert.match(published.cover.image, /^data:image\/png;base64,/);
    assert.equal(published.cover.fallback, '/images/mariage.webp');
    const readable = await asRole('service_role', () =>
      db.query(`select mime from public.event_public_covers where event_id = $1`, [eventId]),
    );
    assert.equal(readable.rows[0].mime, 'image/png');
    await denied('cadence_public', 'select mime from public.event_public_covers');
    await db.query(`delete from public.event_public_covers where event_id = $1`, [eventId]);
    const withdrawn = json(
      (
        await asRole('cadence_public', () => db.query(`select public.cadence_public_site($1, null) as view`, [key]))
      ).rows[0].view,
    );
    assert.equal(withdrawn.cover.image, '');
    assert.equal(withdrawn.cover.fallback, '/images/mariage.webp');
    assert.deepEqual(withdrawn.gallery, []);
  } finally {
    await db.close();
  }
});
