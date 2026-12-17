import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { hashToken } from '../server/site.js';

const raw = 'a'.repeat(43);
const concurrentRaw = 'b'.repeat(43);
const otherRaw = 'c'.repeat(43);
const digest = hashToken(raw);
const concurrentDigest = hashToken(concurrentRaw);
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
      {
        guestId: 'g2',
        token: concurrentDigest,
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

const baseMigrations = ['0001_schema.sql', '0002_auth_rls.sql', '0003_quotas.sql', '0004_expense_defaults_v1.sql'];
const publicMigration = readFileSync(new URL('../migrations/proposed/0005_public_site.sql', import.meta.url), 'utf8');

async function baseDatabase({ existingPublicRole = false } = {}) {
  const db = await PGlite.create({ dataDir: 'memory://', extensions: { pgcrypto } });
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
    create table storage.objects (id text primary key, bucket_id text, name text);
    create role anon nologin nobypassrls;
    create role authenticated nologin nobypassrls;
    create role authenticator nologin noinherit nobypassrls;
    create role service_role nologin bypassrls;
  `);
  for (const name of baseMigrations) {
    try {
      await db.exec(readFileSync(new URL(`../migrations/${name}`, import.meta.url), 'utf8'));
    } catch (error) {
      await db.close();
      throw new Error(`${name}: ${error.message}`);
    }
  }
  if (existingPublicRole)
    await db.exec("create role cadence_public login password 'discard-me-only' inherit superuser createdb createrole replication bypassrls");
  return db;
}

test('migration 0005 holds on an isolated database and never opens private tables', async () => {
  const db = await baseDatabase({ existingPublicRole: true });
  try {
    await db.exec('grant cadence_public to authenticator');
    try {
      await db.exec(publicMigration);
    } catch (error) {
      throw new Error(`proposed/0005_public_site.sql: ${error.message}`);
    }

    const role = await db.query(`
      select rolcanlogin, rolinherit, rolbypassrls, rolsuper, rolcreatedb, rolcreaterole, rolreplication,
             rolconfig, (select rolpassword is null from pg_authid where rolname = 'cadence_public') as password_cleared,
             pg_has_role('authenticator', 'cadence_public', 'member') as authenticator_member,
             has_database_privilege('cadence_public', current_database(), 'CONNECT') as database_connect,
             has_database_privilege('cadence_public', current_database(), 'CREATE') as database_create,
             has_database_privilege('cadence_public', current_database(), 'TEMPORARY') as database_temp,
             (select count(*)::int from pg_db_role_setting where setrole = 'cadence_public'::regrole) as database_settings,
             (select count(*)::int from pg_auth_members where member = 'cadence_public'::regrole or roleid = 'cadence_public'::regrole) as memberships
      from pg_roles where rolname = 'cadence_public'
    `);
    assert.deepEqual(role.rows[0], {
      rolcanlogin: true,
      rolinherit: false,
      rolbypassrls: false,
      rolsuper: false,
      rolcreatedb: false,
      rolcreaterole: false,
      rolreplication: false,
      rolconfig: null,
      password_cleared: true,
      authenticator_member: false,
      database_connect: true,
      database_create: false,
      database_temp: false,
      database_settings: 0,
      memberships: 0,
    });

    const functions = await db.query(`
      select proname, prosecdef, proconfig::text as config, pg_get_userbyid(proowner) as owner
      from pg_proc
      where proname in ('cadence_public_site', 'cadence_public_rsvp', 'cadence_public_consume_quota', 'consume_quota')
      order by proname
    `);
    assert.equal(functions.rows.length, 4);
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
        has_function_privilege('cadence_public', 'public.cadence_public_consume_quota(text,text,inet)', 'execute') as public_quota,
        has_function_privilege('cadence_public', 'public.consume_quota(text,timestamptz,integer)', 'execute') as legacy_quota,
        has_function_privilege('cadence_stranger', 'public.cadence_public_site(text,text)', 'execute') as stranger,
        has_function_privilege('cadence_stranger', 'public.cadence_public_consume_quota(text,text,inet)', 'execute') as stranger_public_quota,
        has_function_privilege('service_role', 'public.consume_quota(text,timestamptz,integer)', 'execute') as service_quota,
        has_function_privilege('service_role', 'public.cadence_public_consume_quota(text,text,inet)', 'execute') as service_public_quota,
        has_function_privilege('anon', 'public.cadence_public_rsvp(text,text,text)', 'execute') as anon,
        has_function_privilege('anon', 'public.cadence_public_consume_quota(text,text,inet)', 'execute') as anon_public_quota,
        has_function_privilege('anon', 'public.consume_quota(text,timestamptz,integer)', 'execute') as anon_quota,
        has_function_privilege('authenticated', 'public.cadence_public_site(text,text)', 'execute') as authenticated,
        has_function_privilege('authenticated', 'public.cadence_public_consume_quota(text,text,inet)', 'execute') as authenticated_public_quota,
        has_function_privilege('authenticated', 'public.consume_quota(text,timestamptz,integer)', 'execute') as authenticated_quota,
        has_function_privilege('cadence_public', 'public.handle_new_user()', 'execute') as unapproved_function,
        has_table_privilege('cadence_public', 'public.events', 'select') as events,
        has_table_privilege('cadence_public', 'public.event_seating', 'select') as seating,
        has_table_privilege('cadence_public', 'public.event_public_covers', 'select') as covers,
        has_table_privilege('cadence_public', 'public.request_limits', 'select') as limits,
        has_table_privilege('cadence_public', 'storage.buckets', 'select') as storage_table,
        has_table_privilege('cadence_public', 'storage.objects', 'select') as storage_objects,
        has_schema_privilege('cadence_public', 'public', 'usage') as public_usage,
        has_schema_privilege('cadence_public', 'public', 'create') as public_create,
        has_schema_privilege('cadence_public', 'storage', 'usage') as storage,
        has_schema_privilege('cadence_public', 'extensions', 'usage') as extensions
    `);
    assert.deepEqual(privileges.rows[0], {
      site: true,
      rsvp: true,
      public_quota: true,
      legacy_quota: false,
      stranger: false,
      stranger_public_quota: false,
      service_quota: true,
      service_public_quota: false,
      anon: false,
      anon_public_quota: false,
      anon_quota: false,
      authenticated: false,
      authenticated_public_quota: false,
      authenticated_quota: false,
      unapproved_function: false,
      events: false,
      seating: false,
      covers: false,
      limits: false,
      storage_table: false,
      storage_objects: false,
      public_usage: true,
      public_create: false,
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
    await denied('cadence_public', 'select * from public.event_guests');
    await denied('cadence_public', 'select * from public.event_access');
    await denied('cadence_public', 'select * from public.event_playlists');
    await denied('cadence_public', 'select * from public.profiles');
    await denied('cadence_public', 'select * from public.event_public_covers');
    await denied('cadence_public', 'select * from public.request_limits');
    await denied('cadence_public', 'select * from storage.buckets');
    await denied('cadence_public', 'select * from storage.objects');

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

    for (const invalidAnswer of [null, 'maybe']) {
      const rejected = await asRole('cadence_public', () =>
        db.query('select public.cadence_public_rsvp($1, $2, $3::text) as result', [key, raw, invalidAnswer]),
      );
      assert.equal(rejected.rows[0].result, null);
    }
    const untouched = await db.query(`select people, journal, revision from public.event_seating where event_id = $1`, [eventId]);
    assert.equal(untouched.rows[0].revision, 1);
    assert.deepEqual(json(untouched.rows[0].journal), []);

    const otherView = json(
      (
        await asRole('cadence_public', () =>
          db.query(`select public.cadence_public_site($1, $2) as view`, [otherKey, otherRaw]),
        )
      ).rows[0].view,
    );
    assert.equal(otherView.title, 'Autre');
    assert.equal(otherView.rsvp, true);
    assert.equal(otherView.greeting, 'Noé');
    assert.equal(JSON.stringify(otherView).includes('Camille et Adrien'), false);
    assert.equal(JSON.stringify(otherView).includes('noe@example.test'), false);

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
      `update public.events set providers = providers #- '{book,site,passes,0,expiresAt}' where id = $1`,
      [eventId],
    );
    const missingExpiry = await asRole('cadence_public', () =>
      db.query(`select public.cadence_public_rsvp($1, $2, 'confirmed') as result`, [key, raw]),
    );
    assert.equal(missingExpiry.rows[0].result, null);
    const missingExpiryView = json(
      (await asRole('cadence_public', () => db.query(`select public.cadence_public_site($1, $2) as view`, [key, raw]))).rows[0].view,
    );
    assert.equal(missingExpiryView.rsvp, false);
    await db.query(
      `update public.events set providers = jsonb_set(providers, '{book,site,passes,0,expiresAt}', '"not-a-timestamp"') where id = $1`,
      [eventId],
    );
    const malformedExpiry = await asRole('cadence_public', () =>
      db.query(`select public.cadence_public_rsvp($1, $2, 'confirmed') as result`, [key, raw]),
    );
    assert.equal(malformedExpiry.rows[0].result, null);
    await db.query(
      `update public.events set providers = jsonb_set(providers, '{book,site,passes,0,expiresAt}', '"infinity"') where id = $1`,
      [eventId],
    );
    const infiniteExpiry = await asRole('cadence_public', () =>
      db.query(`select public.cadence_public_rsvp($1, $2, 'confirmed') as result`, [key, raw]),
    );
    assert.equal(infiniteExpiry.rows[0].result, null);
    const infiniteExpiryView = json(
      (await asRole('cadence_public', () => db.query(`select public.cadence_public_site($1, $2) as view`, [key, raw]))).rows[0].view,
    );
    assert.equal(infiniteExpiryView.rsvp, false);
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

    const submissions = [
      { token: raw, answer: 'confirmed' },
      { token: concurrentRaw, answer: 'declined' },
    ];
    // Submit both RSVP calls together. A real overlapping PostgreSQL execution may
    // return one 40001 loser; the public Worker maps it to 409 for a safe retry.
    const contenders = await asRole('cadence_public', () =>
      Promise.allSettled(
        submissions.map(({ token, answer }) =>
          db.query(`select public.cadence_public_rsvp($1, $2, $3) as result`, [key, token, answer]),
        ),
      ),
    );
    const conflicts = [];
    for (let index = 0; index < contenders.length; index++) {
      const outcome = contenders[index];
      if (outcome.status === 'fulfilled') {
        assert.equal(json(outcome.value.rows[0].result).ok, true);
      } else {
        assert.match(`${outcome.reason.code || ''} ${outcome.reason.message || outcome.reason}`, /40001|conflict/i);
        conflicts.push(submissions[index]);
      }
    }
    assert.ok(contenders.some((outcome) => outcome.status === 'fulfilled'));
    for (const { token, answer } of conflicts) {
      const retried = await asRole('cadence_public', () =>
        db.query(`select public.cadence_public_rsvp($1, $2, $3) as result`, [key, token, answer]),
      );
      assert.equal(json(retried.rows[0].result).ok, true);
    }

    const seating = await db.query(`select people, journal, revision from public.event_seating where event_id = $1`, [eventId]);
    const storedPeople = json(seating.rows[0].people);
    const journal = json(seating.rows[0].journal);
    assert.equal(seating.rows[0].revision, 3);
    assert.deepEqual(
      storedPeople.map((guest) => guest.id),
      ['g1', 'g2'],
    );
    assert.equal(storedPeople[0].status, 'confirmed');
    assert.equal(storedPeople[1].status, 'declined');
    assert.equal(storedPeople[0].email, 'lea@example.test');
    assert.equal(storedPeople[1].email, 'autre@example.test');
    assert.equal(journal.length, 2);
    assert.ok(journal.some((entry) => /Léa Martin : Accepté/.test(entry.message)));
    assert.ok(journal.some((entry) => /Léa Martin : Refusé/.test(entry.message)));
    assert.equal(JSON.stringify(journal).includes(raw), false);
    assert.equal(JSON.stringify(journal).includes(digest), false);
    assert.equal(JSON.stringify(journal).includes(concurrentRaw), false);
    assert.equal(JSON.stringify(journal).includes(concurrentDigest), false);
    const replay = json(
      (
        await asRole('cadence_public', () =>
          db.query(`select public.cadence_public_rsvp($1, $2, 'confirmed') as result`, [key, raw]),
        )
      ).rows[0].result,
    );
    assert.equal(replay.ok, true);
    const unchanged = await db.query(`select revision from public.event_seating where event_id = $1`, [eventId]);
    assert.equal(unchanged.rows[0].revision, 3);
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

    const quotaArgs = await db.query(`
      select pg_get_function_identity_arguments(
        'public.cadence_public_consume_quota(text,text,inet)'::regprocedure
      ) as args
    `);
    assert.equal(quotaArgs.rows[0].args, 'scope_key text, site_key text, client_address inet');
    const readBucket = `site-read:${key}:${'203.0.113.10'}`;
    for (let hit = 1; hit <= 60; hit++) {
      const result = await asRole('cadence_public', () =>
        db.query(
          'select public.cadence_public_consume_quota($1, $2, $3::inet) as hits',
          ['site-read', key, '203.0.113.10'],
        ),
      );
      assert.equal(Number(result.rows[0].hits), hit);
    }
    await asRole('cadence_public', () =>
      assert.rejects(
        () => db.query('select public.cadence_public_consume_quota($1, $2, $3::inet)', ['site-read', key, '203.0.113.10']),
        (error) => {
          assert.equal(error.code, 'P0001');
          return true;
        },
      ),
    );
    const readHits = await db.query('select hits from public.request_limits where bucket = $1', [readBucket]);
    assert.equal(readHits.rows[0].hits, 60);

    for (let hit = 1; hit <= 8; hit++) {
      const result = await asRole('cadence_public', () =>
        db.query(
          'select public.cadence_public_consume_quota($1, $2, $3::inet) as hits',
          ['site-write', key, '203.0.113.11'],
        ),
      );
      assert.equal(Number(result.rows[0].hits), hit);
    }
    await asRole('cadence_public', () =>
      assert.rejects(
        () => db.query('select public.cadence_public_consume_quota($1, $2, $3::inet)', ['site-write', key, '203.0.113.11']),
        (error) => {
          assert.equal(error.code, 'P0001');
          return true;
        },
      ),
    );
    for (const params of [
      ['admin', key, '203.0.113.12'],
      ['site-read', 'not-a-uuid', '203.0.113.12'],
      ['site-read', key, '203.0.113.0/24'],
    ]) {
      await asRole('cadence_public', () =>
        assert.rejects(
          () => db.query('select public.cadence_public_consume_quota($1, $2, $3::inet)', params),
          (error) => {
            assert.equal(error.code, 'P0001');
            return true;
          },
        ),
      );
    }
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

test('migration 0005 fails closed on an unexpected role-membership path', async () => {
  const db = await baseDatabase();
  try {
    await db.exec('create role cadence_public login; grant anon to cadence_public');
    await assert.rejects(() => db.exec(publicMigration), /cadence_public must not have role memberships/);
  } finally {
    await db.close();
  }
});

test('migration 0005 detects table privileges inherited from PUBLIC', async () => {
  const db = await baseDatabase();
  try {
    await db.exec('grant select on public.events to public');
    await assert.rejects(() => db.exec(publicMigration), /unexpected effective table privileges/);
  } finally {
    await db.close();
  }
});

test('migration 0005 detects PUBLIC EXECUTE on an existing SECURITY DEFINER function', async () => {
  const db = await baseDatabase();
  try {
    await db.exec('grant execute on function public.handle_new_user() to public');
    await assert.rejects(() => db.exec(publicMigration), /unapproved public function/);
  } finally {
    await db.close();
  }
});

test('migration 0005 revokes inherited PUBLIC quota execution but keeps service_role', async () => {
  const db = await baseDatabase();
  try {
    await db.exec('grant execute on function public.consume_quota(text, timestamptz, integer) to public');
    await db.exec(publicMigration);
    const privileges = await db.query(`
      select has_function_privilege('anon', 'public.consume_quota(text,timestamptz,integer)', 'execute') as anon,
             has_function_privilege('authenticated', 'public.consume_quota(text,timestamptz,integer)', 'execute') as authenticated,
             has_function_privilege('service_role', 'public.consume_quota(text,timestamptz,integer)', 'execute') as service_role,
             has_function_privilege('cadence_public', 'public.consume_quota(text,timestamptz,integer)', 'execute') as cadence_public
    `);
    assert.deepEqual(privileges.rows[0], {
      anon: false,
      authenticated: false,
      service_role: true,
      cadence_public: false,
    });
  } finally {
    await db.close();
  }
});
