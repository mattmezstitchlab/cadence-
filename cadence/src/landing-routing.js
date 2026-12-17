const GENERIC_EVENT = '1';
const PREVIEW_FEATURES = new Set([
  'planning',
  'prestataires',
  'invites',
  'seating',
  'budget',
  'tasks',
  'playlist',
  'day',
  'offline',
]);

export function isPreviewFeature(value) {
  return typeof value === 'string' && PREVIEW_FEATURES.has(value);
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

export function accountHref(formatId) {
  const params = new URLSearchParams();
  params.set('compte', '');
  if (formatId) params.set('event', eventIntent(formatId));
  return `/?${params.toString()}`;
}

export function postAuthHref(formatId) {
  return formatId ? `/?creation=${encodeURIComponent(eventIntent(formatId))}` : '/';
}

export function validEventIntent(value, formatIds) {
  if (value === GENERIC_EVENT) return GENERIC_EVENT;
  return typeof value === 'string' && formatIds.includes(value) ? value : undefined;
}
