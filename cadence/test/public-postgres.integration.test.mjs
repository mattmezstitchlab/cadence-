import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import test from 'node:test';
import pg from 'pg';

const databaseUrl = process.env.CADENCE_TEST_POSTGRES_URL;

test('PostgreSQL serializes RSVP writes and invitation revocation on separate connections', {
  skip: !databaseUrl && 'Set CADENCE_TEST_POSTGRES_URL to a disposable local PostgreSQL database with the proposed schema installed.',
}, async () => {
  const parsed = new URL(databaseUrl);
  const hostname = parsed.hostname.replace(/^\[|\]$/g, '');
  assert.ok(['localhost', '127.0.0.1', '::1'].includes(hostname), 'refusing to run this test against a remote or Supabase database');

  const { Client } = pg;
  const runId = randomUUID();
  const eventId = `evt_public_${runId.replaceAll('-', '')}`;
  const workspace = `test_${runId.replaceAll('-', '')}`;
  const key = randomUUID();
  const tokens = ['a', 'b', 'c'].map((letter) => letter.repeat(43));
  const guests = [
    { id: 'g1', first: 'Camille', last: 'Martin', status: 'pending', email: 'one@example.test' },
    { id: 'g2', first: 'Noé', last: 'Bernard', status: 'pending', email: 'two@example.test' },
    { id: 'g3', first: 'Mina', last: 'Durand', status: 'pending', email: 'three@example.test' },
  ];
  const expiresAt = '2099-01-01T00:00:00.000Z';
  const providers = {
    items: [],
    book: {
      site: {
        key,
        access: 'link',
        sections: [{ id: 'rsvp', visible: true }],
        passes: guests.map((guest, index) => ({
          guestId: guest.id,
          token: createHash('sha256').update(tokens[index]).digest('hex'),
          expiresAt,
          revokedAt: '',
        })),
      },
    },
  };

  const admin = new Client({ connectionString: databaseUrl, application_name: 'cadence-test-rsvp-admin' });
  const one = new Client({ connectionString: databaseUrl, application_name: 'cadence-test-rsvp-one' });
  const two = new Client({ connectionString: databaseUrl, application_name: 'cadence-test-rsvp-two' });
  let adminConnected = false;
  let revocationTransactionOpen = false;
  let pendingRsvp = null;
  try {
    await admin.connect();
    adminConnected = true;
    await Promise.all([one.connect(), two.connect()]);
    await Promise.all([one.query('set role cadence_public'), two.query('set role cadence_public')]);
    await admin.query(
      `insert into public.events
        (id, workspace, format_id, title, venue, date, budget, guests, tracks, moments, providers, tasks)
       values ($1, $2, 'mariage', 'Test RSVP isolation', '', '2099-01-01', 0, 3,
         '[]'::jsonb, '[]'::jsonb, $3::jsonb, '[]'::jsonb)`,
      [eventId, workspace, JSON.stringify(providers)],
    );
    await admin.query(
      `insert into public.event_seating (event_id, people, tables, journal, revision)
       values ($1, $2::jsonb, '[]'::jsonb, '[]'::jsonb, 1)`,
      [eventId, JSON.stringify(guests)],
    );

    const submissions = [
      { client: one, token: tokens[0], answer: 'confirmed' },
      { client: two, token: tokens[1], answer: 'declined' },
    ];
    const contenders = await Promise.allSettled(submissions.map(({ client, token, answer }) =>
      client.query('select public.cadence_public_rsvp($1, $2, $3) as result', [key, token, answer]),
    ));
    for (let index = 0; index < contenders.length; index++) {
      const result = contenders[index];
      if (result.status === 'fulfilled') {
        assert.equal(result.value.rows[0].result?.ok, true);
      } else {
        assert.equal(result.reason.code, '40001');
        const { client, token, answer } = submissions[index];
        const retried = await client.query('select public.cadence_public_rsvp($1, $2, $3) as result', [key, token, answer]);
        assert.equal(retried.rows[0].result?.ok, true);
      }
    }

    const serialized = await admin.query(
      'select people, journal, revision from public.event_seating where event_id = $1',
      [eventId],
    );
    assert.equal(serialized.rows[0].revision, 3);
    assert.deepEqual(serialized.rows[0].people.map((guest) => guest.status), ['confirmed', 'declined', 'pending']);
    assert.equal(serialized.rows[0].journal.length, 2);

    await admin.query('begin');
    revocationTransactionOpen = true;
    await admin.query(
      `update public.events
       set providers = jsonb_set(providers, '{book,site,passes,2,revokedAt}', to_jsonb($2::text), true)
       where id = $1`,
      [eventId, new Date().toISOString()],
    );
    pendingRsvp = one.query(
      'select public.cadence_public_rsvp($1, $2, $3) as result',
      [key, tokens[2], 'confirmed'],
    );
    let observedLockWait = false;
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline) {
      const activity = await admin.query(
        `select wait_event_type
         from pg_stat_activity
         where application_name = 'cadence-test-rsvp-one'
           and pid <> pg_backend_pid()`,
      );
      if (activity.rows.some((row) => row.wait_event_type === 'Lock')) {
        observedLockWait = true;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 15));
    }
    assert.equal(observedLockWait, true, 'RSVP must wait for the uncommitted invitation revocation');
    await admin.query('commit');
    revocationTransactionOpen = false;
    const revokedResponse = await pendingRsvp;
    assert.equal(revokedResponse.rows[0].result, null);

    const afterRevocation = await admin.query(
      'select people, journal, revision from public.event_seating where event_id = $1',
      [eventId],
    );
    assert.equal(afterRevocation.rows[0].revision, 3);
    assert.equal(afterRevocation.rows[0].people[2].status, 'pending');
    assert.equal(afterRevocation.rows[0].journal.length, 2);
  } finally {
    if (adminConnected && revocationTransactionOpen) await admin.query('rollback').catch(() => {});
    if (pendingRsvp) await pendingRsvp.catch(() => {});
    if (adminConnected) await admin.query('delete from public.events where id = $1', [eventId]).catch(() => {});
    await Promise.all([admin.end().catch(() => {}), one.end().catch(() => {}), two.end().catch(() => {})]);
  }
});
