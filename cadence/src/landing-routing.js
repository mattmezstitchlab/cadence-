const GENERIC_EVENT = '1';
const WORKSPACE_TABS = new Set(['contenus', 'studio', 'modeles', 'bureau', 'agenda', 'planning', 'prestataires', 'invites', 'budget', 'taches', 'site', 'communication']);
const PREVIEW_FEATURES = new Set([
  'planning',
  'prestataires',
  'invites',
  'seating',
  'budget',
  'tasks',
  'playlist',
  'day',
  'site',
  'offline',
]);

export function isPreviewFeature(value) {
  return typeof value === 'string' && PREVIEW_FEATURES.has(value);
}

export function isRootLanding(pathname, search, hash) {
  if (pathname !== '/' && pathname !== '/index.html') return false;
  const params = new URLSearchParams(search);
  if (params.has('compte') || params.has('creation') || isPreviewFeature(params.get('vitrine'))) return false;
  if (params.get('equipe') || params.get('jour') || params.get('partage')) return false;
  if (params.get('espace') === 'participant' || params.get('espace') === 'prestataire' || params.get('espace') === 'equipe') return false;
  if (params.has('musique') || params.has('dj')) return false;
  const route = hash.replace(/^#\/?/, '');
  return !WORKSPACE_TABS.has(route) && !/^studio\/[0-9a-f-]{36}$/i.test(route);
}

function eventIntent(value) {
  return typeof value === 'string' && value.trim() ? value.trim() : GENERIC_EVENT;
}

export function eventStartHref(connected, formatId) {
  const intent = eventIntent(formatId);
  if (connected) return `/?creation=${encodeURIComponent(intent)}`;

  const params = new URLSearchParams();
  params.set('compte', '');
  params.set('intent', 'inscription');
  params.set('event', intent);
  return `/?${params.toString()}`;
}

export function accountHref(formatId, destination) {
  const params = new URLSearchParams();
  params.set('compte', '');
  if (formatId) params.set('event', eventIntent(formatId));
  else if (destination === 'modeles') params.set('destination', 'modeles');
  return `/?${params.toString()}`;
}

export function postAuthHref(formatId, destination) {
  return formatId ? `/?creation=${encodeURIComponent(eventIntent(formatId))}` : destination === 'modeles' ? '/#modeles' : '/#bureau';
}

export function validEventIntent(value, formatIds) {
  if (value === GENERIC_EVENT) return GENERIC_EVENT;
  return typeof value === 'string' && formatIds.includes(value) ? value : undefined;
}
