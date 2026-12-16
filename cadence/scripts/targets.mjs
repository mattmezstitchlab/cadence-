export const NEW_REF = 'suscgxireorcihpppiiy';

export function projectRef(url) {
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' || !parsed.hostname.endsWith('.supabase.co')) {
    throw new Error('URL Supabase refusée.');
  }
  return parsed.hostname.slice(0, -'.supabase.co'.length);
}

export function assertOriginal(url) {
  const ref = projectRef(url);
  if (ref === NEW_REF) throw new Error('Refus : le projet neuf ne contient pas le catalogue d’origine.');
  return ref;
}

export function assertNew(url) {
  const ref = projectRef(url);
  if (ref !== NEW_REF) throw new Error('Refus : la recette ne vise que le projet neuf.');
  return ref;
}
