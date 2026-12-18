const GENERIC_EVENT = '1';
const CREATION_INTENTS = new Set(['event','site','activity','shop']);
export function galleryRoute(intent='all') { return CREATION_INTENTS.has(intent)?'modeles/'+intent:'modeles'; }
export function galleryModelId(hash) { return /^#\/?modeles\/m\/([a-z0-9][a-z0-9_-]{0,89})$/.exec(hash)?.[1]||null; }
export function modelHref(connected,id){const route='modeles/m/'+id;if(!galleryModelId('#'+route))return galleryHref(connected);return connected?'/#'+route:accountHref(undefined,route)+'&intent=inscription';}
export function galleryIntent(hash) {
 const route=hash.replace(/^#\/?/,'');
 if(route==='modeles'||galleryModelId(hash))return 'all';
 const match=/^modeles\/([a-z]+)$/.exec(route);
 return match&&CREATION_INTENTS.has(match[1])?match[1]:null;
}
function galleryDestination(destination){return typeof destination==='string'&&galleryIntent('#'+destination)!==null?destination:null;}
export function galleryHref(connected,intent='all'){const route=galleryRoute(intent);return connected?'/#'+route:accountHref(undefined,route);}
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
  return galleryIntent(hash)===null && !WORKSPACE_TABS.has(route) && !/^studio\/[0-9a-f-]{36}$/i.test(route);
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
  else if (galleryDestination(destination)) params.set('destination', galleryDestination(destination));
  return `/?${params.toString()}`;
}

export function postAuthHref(formatId, destination) {
  return formatId ? `/?creation=${encodeURIComponent(eventIntent(formatId))}` : galleryDestination(destination) ? '/#'+galleryDestination(destination) : '/#bureau';
}

export function validEventIntent(value, formatIds) {
  if (value === GENERIC_EVENT) return GENERIC_EVENT;
  return typeof value === 'string' && formatIds.includes(value) ? value : undefined;
}
