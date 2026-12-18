// The same public exchange as POINT ZÉRO. No sessions, permissions, contacts,
// media or arbitrary metadata are accepted. Identity is presentation, not authority.
export type IdentityFields = { name: string; activity: string; city: string; bio: string };
export type Identity = IdentityFields & { id: string; createdAt: string; updatedAt: string };
export const identityKey = 'cadence_identity_v1';
export const emptyIdentity: IdentityFields = { name: '', activity: '', city: '', bio: '' };
export const identityLimits = { name: 90, activity: 100, city: 80, bio: 300 } as const;
const fieldKeys = Object.keys(identityLimits) as (keyof IdentityFields)[];
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const object = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
const date = (v: unknown): v is string => typeof v === 'string' && Number.isFinite(Date.parse(v)) && new Date(v).toISOString() === v;
function cleanText(value: unknown, key: keyof IdentityFields): string {
  if (typeof value !== 'string' || value.length > identityLimits[key] ||
    Array.from(value).some(c => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)) return '';
  // Do not put credential-like strings into profile metadata / portable files.
  if (/(?:bearer\s+\S+|-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:sk-|gh[pou]_|github_pat_|AKIA|xox[bpa]-)[\w-]{12,}|\beyJ[\w-]+\.[\w-]+\.[\w-]+|(?:access[_-]?token|api[_-]?key|password|passwd|secret|mot de passe|jeton)\s*[:=]\s*\S+)/i.test(value)) return '';
  return value.trim();
}
export function normalizeIdentity(input: unknown): IdentityFields {
  const x = object(input) || {};
  const fields = { ...emptyIdentity };
  for (const key of fieldKeys) fields[key] = cleanText(Object.hasOwn(x,key) ? x[key] : '', key);
  return fields;
}
export function validateIdentity(input: IdentityFields): IdentityFields {
  const clean = normalizeIdentity(input);
  if (!clean.name) throw new Error('Choisissez un nom de carte valide.');
  for (const key of fieldKeys) if (input[key].trim() !== clean[key]) throw new Error('Un champ est trop long ou contient un texte non autorisé.');
  return clean;
}
export function storedIdentity(input: unknown): Identity | null {
  const x = object(input);
  if (!x || typeof x.id !== 'string' || !uuid.test(x.id) || !date(x.createdAt) || !date(x.updatedAt) || x.updatedAt < x.createdAt) return null;
  const fields = normalizeIdentity(x);
  if (!fields.name) return null;
  return { ...fields, id: x.id, createdAt: x.createdAt, updatedAt: x.updatedAt };
}
export function identityFromExchange(input: unknown): IdentityFields {
  const card = object(input);
  const fields = object(card?.fields);
  if (!card || card.schema !== 'aime.universal-card' || (card.version !== 1 && card.version !== 2) ||
      card.audience !== 'public' || !fields) throw new Error('Choisissez un export public .aime.json depuis POINT ZÉRO.');
  const result = { ...emptyIdentity };
  for (const key of fieldKeys) {
    const field = object(Object.hasOwn(fields,key) ? fields[key] : null);
    if (field && field.visibility === 'public') result[key] = cleanText(field.value, key);
  }
  if (!result.name) throw new Error('Le nom public de la carte est absent ou invalide.');
  return result;
}
export function importedIdentityId(input: unknown): string | undefined {
  const x = object(input);
  if (!x || x.schema !== 'aime.universal-card' || x.version !== 2 || x.audience !== 'public' || typeof x.cardId !== 'string' || !uuid.test(x.cardId)) return undefined;
  return x.cardId;
}
export function nextIdentity(fields: IdentityFields, prior: Identity | null, id: string, now: string): Identity {
  const value = { ...validateIdentity(fields), id: prior?.id || id, createdAt: prior?.createdAt || now, updatedAt: now };
  const clean = storedIdentity(value);
  if (!clean) throw new Error('Identifiant de carte invalide.');
  return clean;
}
export function identityPresentation(card: IdentityFields) {
  const fields = normalizeIdentity(card);
  return [[fields.name, fields.activity, fields.city].filter(Boolean).join(' · '), fields.bio].filter(Boolean).join('\n\n');
}
export function identityExchange(card: Identity) {
  const clean = storedIdentity(card);
  if (!clean) throw new Error('Carte invalide.');
  const fields = Object.fromEntries(fieldKeys.filter(key=>clean[key]).map(key=>[key,{value:clean[key], visibility:'public'}]));
  const sections = { identity: ['name','activity','city'].filter(key=>Object.hasOwn(fields,key)), ...(clean.bio ? {contents:['bio']} : {}) };
  return {schema:'aime.universal-card',version:2,cardId:clean.id,createdAt:clean.createdAt,updatedAt:clean.updatedAt,representation:'profile',audience:'public',fields,sections};
}
