import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { assertNew } from './targets.mjs';

const tables = [
  'event_formats',
  'expense_defaults',
  'events',
  'event_seating',
  'event_guests',
  'event_access',
  'event_playlists',
  'profiles',
  'request_limits',
];

function loadDevVars() {
  try {
    const text = readFileSync(new URL('../.dev.vars', import.meta.url), 'utf8');
    for (const line of text.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const cut = trimmed.indexOf('=');
      if (cut < 1) continue;
      const name = trimmed.slice(0, cut).trim();
      let value = trimmed.slice(cut + 1).trim();
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      if (!process.env[name]) process.env[name] = value;
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

function safe(value) {
  return String(value)
    .replace(/eyJ[\w.-]+/g, '[secret]')
    .replace(/Bearer\s+\S+/gi, 'Bearer [secret]')
    .slice(0, 180);
}

function plan(title) {
  return {
    format_id: 'mariage',
    title,
    venue: 'Lieu fictif',
    date: '2027-06-26',
    budget: 0,
    guests: 0,
    tracks: [{ id: 'prep', name: 'Préparatifs', icon: 'sparkles', color: 'peach' }],
    moments: [],
    providers: [],
    tasks: [],
  };
}

async function callOwned(handler, client, env, token, method, body) {
  const { callHandler } = await import('../server/worker-adapter.js');
  const { runtime } = await import('../server/runtime.js');
  const request = new Request('https://cadence.local/api/events', {
    method,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const response = await runtime.run({ env, client }, () => callHandler(handler, request));
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}

export async function runRecette({ url, anon, service }) {
  assertNew(url);
  const env = {
    NEXT_PUBLIC_SUPABASE_URL: url,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: anon,
    SUPABASE_SERVICE_ROLE_KEY: service,
  };
  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const anonClient = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const notes = [];
  const created = [];
  const users = [];
  try {
    const formats = await admin.from('event_formats').select('id');
    if (formats.error) throw new Error(`Catalogue illisible : ${safe(formats.error.message)}`);
    if (formats.data.length !== 12) throw new Error(`12 formats attendus, ${formats.data.length} lus.`);
    const defaults = await admin.from('expense_defaults').select('id');
    if (defaults.error) throw new Error(`expense_defaults illisible : ${safe(defaults.error.message)}`);
    notes.push(
      defaults.data.length
        ? `${defaults.data.length} catégories présentes.`
        : 'expense_defaults est vide. Les mises à jour de planning restent bloquées tant que l’export d’origine n’est pas collé.',
    );

    for (const table of tables) {
      const opened = await anonClient.from(table).select('*').limit(1);
      if (!opened.error) throw new Error(`La clé anon lit ${table}. L’accès direct doit rester bloqué.`);
    }

    const password = randomBytes(18).toString('base64url');
    const stamp = Date.now();
    const events = (await import('../api/events.js')).default;
    for (const name of ['a', 'b']) {
      const email = `cadence-recette-${name}-${stamp}@example.com`;
      const made = await admin.auth.admin.createUser({ email, password, email_confirm: true });
      if (made.error || !made.data.user) throw new Error(`Compte fictif refusé : ${safe(made.error?.message)}`);
      users.push(made.data.user.id);
      const signed = await anonClient.auth.signInWithPassword({ email, password });
      if (signed.error || !signed.data.session) throw new Error(`Connexion fictive refusée : ${safe(signed.error?.message)}`);
      const direct = await anonClient.from('events').select('id').limit(1);
      if (!direct.error) throw new Error('Un jeton authentifié lit events en direct.');
      const saved = await callOwned(events, admin, env, signed.data.session.access_token, 'POST', {
        event: plan(`Recette ${name} ${stamp}`),
      });
      if (saved.status !== 201 || !saved.body?.id) throw new Error(`Création ${name} : ${saved.status} ${safe(JSON.stringify(saved.body))}`);
      created.push({ name, id: saved.body.id, token: signed.data.session.access_token, revision: saved.body.revision });
    }

    const [first, second] = created;
    const seenByOther = await callOwned(events, admin, env, second.token, 'GET');
    if (seenByOther.status !== 200 || seenByOther.body.some((row) => row.id === first.id)) {
      throw new Error('Le second compte voit l’événement du premier.');
    }
    const seenByOwner = await callOwned(events, admin, env, first.token, 'GET');
    if (seenByOwner.status !== 200 || !seenByOwner.body.some((row) => row.id === first.id)) {
      throw new Error('Le propriétaire ne retrouve pas son événement.');
    }
    const bypass = await admin.from('events').select('id,owner_id').eq('id', first.id).maybeSingle();
    if (bypass.error || bypass.data?.owner_id !== users[0]) {
      throw new Error('Le contrôle service_role n’a pas retrouvé la ligne que l’API doit masquer.');
    }
    const stolen = await callOwned(events, admin, env, second.token, 'DELETE', { id: first.id, revision: first.revision });
    if (stolen.status !== 409) throw new Error(`Suppression croisée : ${stolen.status}, 409 attendu.`);
    const overwritten = await callOwned(events, admin, env, second.token, 'PUT', {
      id: first.id,
      revision: first.revision,
      event: plan('Recette volée'),
    });
    if (overwritten.status !== 409) throw new Error(`Écriture croisée : ${overwritten.status}, 409 attendu.`);
    const still = await admin.from('events').select('id').eq('id', first.id).maybeSingle();
    if (!still.data) throw new Error('La ligne a disparu après un accès refusé.');
    return notes;
  } finally {
    if (created.length) await admin.from('events').delete().in('id', created.map((row) => row.id));
    for (const id of users) await admin.auth.admin.deleteUser(id);
  }
}

if (process.argv[1]?.endsWith('recette.mjs')) {
  loadDevVars();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!url || !anon || !service) {
    console.error(
      'Recette non exécutée : placer NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY et SUPABASE_SERVICE_ROLE_KEY dans .dev.vars. Ne pas les coller dans Git ni dans le chat. Migrations non relancées.',
    );
    process.exit(2);
  }
  try {
    const notes = await runRecette({ url, anon, service });
    for (const note of notes) console.log(note);
    console.log('Isolation API vérifiée sur deux comptes fictifs, puis nettoyée.');
  } catch (error) {
    console.error(safe(error instanceof Error ? error.message : error));
    process.exit(1);
  }
}
