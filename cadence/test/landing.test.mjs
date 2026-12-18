import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import {
  accountHref,
  eventStartHref,
  isPreviewFeature,
  isRootLanding,
  postAuthHref,
  validEventIntent,
} from '../src/landing-routing.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const formats = JSON.parse(read('../migrations/seeds/event_formats.json'));
const expenses = JSON.parse(read('../migrations/seeds/expense_defaults_v1.json'));
const landing = read('../src/Landing.tsx');
const catalogSource = read('../src/catalog.ts');
const catalogStart = catalogSource.indexOf('[');
const catalogEnd = catalogSource.lastIndexOf(']') + 1;
const catalog = JSON.parse(catalogSource.slice(catalogStart, catalogEnd));
const preview = read('../src/preview-data.ts');
const app = read('../src/App.tsx');
const account = read('../src/Account.tsx');
const editors = read('../src/Editors.tsx');
const headers = read('../public/_headers');
const previewCss = read('../src/landing.css');
const mariage = formats.find((format) => format.id === 'mariage');

test('the root is the landing unless a direct app, account, preview or share route is explicit', () => {
  assert.equal(isRootLanding('/', '', ''), true);
  assert.equal(isRootLanding('/', '', '#accueil'), true);
  assert.equal(isRootLanding('/', '', '#fonctions'), true);
  assert.equal(isRootLanding('/workspace', '', ''), false);
  assert.equal(isRootLanding('/', '?compte', ''), false);
  assert.equal(isRootLanding('/', '?creation=mariage', ''), false);

  for (const tab of ['bureau', 'agenda', 'planning', 'prestataires', 'invites', 'budget', 'taches', 'site', 'communication']) {
    assert.equal(isRootLanding('/', '', `#${tab}`), false, tab);
    assert.equal(isRootLanding('/', '', `#/${tab}`), false, `/${tab}`);
  }
  for (const query of ['?partage=token', '?equipe=token', '?jour=event', '?musique=token', '?dj=token']) {
    assert.equal(isRootLanding('/', query, ''), false, query);
  }

  const features = ['planning', 'prestataires', 'invites', 'seating', 'budget', 'tasks', 'playlist', 'day', 'site', 'offline'];
  assert.equal(features.every(isPreviewFeature), true);
  for (const feature of features) assert.equal(isRootLanding('/', `?vitrine=${feature}`, ''), false, feature);
  assert.equal(isRootLanding('/', '?espace=participant', ''), false);
  assert.equal(isRootLanding('/', '?espace=prestataire', ''), false);
  assert.equal(isRootLanding('/', '?vitrine=unknown', ''), true);
});

test('the landing keeps the twelve real event types and uses twelve distinct local photographs', () => {
  assert.equal(formats.length, 12);
  assert.equal(catalog.length, 12);
  const covers = catalog.map((format) => format.cover);
  assert.equal(new Set(covers).size, 12, 'every event format needs its own photograph');
  for (const format of formats) {
    const card = catalog.find((item) => item.id === format.id);
    assert.ok(card, format.id);
    assert.equal(card.name, format.name, format.id);
    assert.equal(existsSync(new URL('../public' + card.cover, import.meta.url)), true, card.cover);
  }
  for (const moment of preview.match(/"name": "([^"]+)"/g) || []) {
    const name = moment.slice(9, -1);
    if (expenses.some((row) => row.name === name)) continue;
    assert.equal(
      mariage.library.some((item) => item.name === name) || mariage.tracks.some((track) => track.name === name),
      true,
      name,
    );
  }
  assert.ok(landing.includes('Chaque événement a son rythme.'));
  assert.ok(landing.includes('Imaginer, organiser, coordonner et profiter de son événement.'));
  assert.ok(landing.includes('Les moments se vivent ensemble.'));
  assert.ok(landing.includes('Chaque talent compte.'));
  assert.ok(landing.includes('Chaque métier mérite son univers.'));
  assert.ok(landing.includes('Une identité. Tous les supports.'));
  assert.ok(landing.includes('Présenter mon activité'));
  assert.ok(landing.includes('Découvrir les modèles'));
  assert.ok(landing.includes('Découvrir nos créations'));
  assert.equal(landing.includes('Imaginez. Organisez. Coordonnez. Profitez.'), false);
  assert.ok(landing.includes("Tout s'accorde."));
  assert.ok(landing.includes('Hors connexion'));
  assert.ok(landing.includes('Ordinateur'));
  assert.ok(landing.includes('Mobile'));
  assert.ok(landing.includes('data-format-id={format.id}'));
  assert.ok(landing.includes('href={eventStartHref(connected, format.id)}'));
  assert.doesNotMatch(landing, /témoignage|clients satisfaits|par mois|à partir de \d/i);
  assert.equal(landing.includes('€'), false);
  assert.doesNotMatch(landing, /\/api\/(events|guests|music)/);
});

test('all twelve cards preserve their selected format across login and sign-up', () => {
  assert.equal(formats.length, 12);
  const ids = formats.map((format) => format.id);
  for (const format of formats) {
    const connected = new URL(eventStartHref(true, format.id), 'https://cadence.example');
    assert.equal(connected.searchParams.get('creation'), format.id);
    assert.equal(validEventIntent(connected.searchParams.get('creation'), ids), format.id);
    assert.equal(postAuthHref(format.id), `/?creation=${format.id}`);

    const signUp = new URL(eventStartHref(false, format.id), 'https://cadence.example');
    assert.equal(signUp.searchParams.has('compte'), true);
    assert.equal(signUp.searchParams.get('intent'), 'inscription');
    assert.equal(signUp.searchParams.get('event'), format.id);

    const signIn = new URL(accountHref(format.id), 'https://cadence.example');
    assert.equal(signIn.searchParams.has('compte'), true);
    assert.equal(signIn.searchParams.get('event'), format.id);
  }
  assert.equal(eventStartHref(true), '/?creation=1');
  assert.equal(postAuthHref(), '/#bureau');
  assert.equal(validEventIntent('not-a-format', ids), undefined);
  assert.equal(validEventIntent('1', ids), '1');
});

test('the showcase uses isolated local demo data and opening a format never creates an event', () => {
  const showcaseGuard = app.indexOf('if (isPreviewFeature(showcase))');
  const authGate = app.indexOf('return <Authenticated>');
  assert.ok(showcaseGuard >= 0 && authGate > showcaseGuard, 'preview route must run before authentication/data loading');
  assert.ok(landing.includes('<ShowcaseRoute key={current} feature={current as PreviewFeature} embedded phase={phase} onNavigate={(id) => setFeature(id)} />'));
  assert.ok(landing.includes('<ShowcaseRoute key={`m-${current}`} feature={current as PreviewFeature} embedded phase={phase} onNavigate={(id) => setFeature(id)} />'));
  assert.ok(landing.includes('<RoleDesk role={role} section={current} plan={plan} room={room} phase={phase} shape={shape} onShape={setShape} onSection={setFeature} />'));
  assert.equal(landing.includes('<iframe'), false, 'showcase screens render directly, without framing the production origin');
  assert.ok(previewCss.includes('container-name: showcase-preview'));
  assert.equal(headers.includes('X-Frame-Options: DENY'), true);
  assert.equal(headers.includes("frame-ancestors 'none'"), true);
  assert.ok(landing.includes('<Guests plan={plan} preview={room} />'));
  assert.ok(landing.includes('<Providers {...controls} showSchedule={() => {}} preview />'));
  const showcaseRoute = landing.slice(landing.indexOf('export function ShowcaseRoute'), landing.indexOf('function pendingCreationIntent'));
  assert.ok(showcaseRoute.includes('<div className="showcase-inert" inert>'));
  assert.ok(landing.includes("id: 'cadence-vitrine-demo'"));
  assert.equal(showcaseRoute.includes('fetch('), false);
  assert.equal(showcaseRoute.includes('request<'), false);
  assert.equal(showcaseRoute.includes('/api/'), false);
  assert.ok(app.includes("setModal({ kind: 'event', action: 'create' })"));
  assert.ok(app.includes('initialFormatId={initialFormatId}'));
  assert.ok(editors.includes('const suggestedFormat = formats.find'));
  assert.ok(editors.includes('useState(fresh && !suggestedFormat)'));
  assert.ok(account.includes('emailRedirectTo: `${location.origin}${workspaceReturn}`'));
  assert.ok(account.includes('window.location.assign(workspaceReturn)'));
  const landingFallback = account.indexOf('if (!session && !accountPage) return <Landing />;');
  const authError = account.indexOf('if (!session && problem)');
  assert.ok(landingFallback >= 0 && authError > landingFallback, 'an auth outage must not block the public landing');
  assert.equal(app.slice(showcaseGuard, app.indexOf('function clearCreationRequest')).includes('create('), false);
});
