/** A moment stores one provider id. Nothing else is linked to it. */
export function linkedPeople<T extends { id: string }>(people: T[], id: string): T[] {
  if (!id) return [];
  return people.filter((person) => person.id === id);
}

const photos = new Map<string, string>();
const waiting = new Set<string>();
const watchers = new Set<() => void>();
export const bundledPhoto = (avatar: string) => (/^portrait[1-7]$/.test(avatar) ? `/images/${avatar}.webp` : '');
const mime = (base64: string) =>
  base64.startsWith('iVBOR') ? 'image/png' : base64.startsWith('UklGR') ? 'image/webp' : 'image/jpeg';

export function rememberPhoto(id: string, base64: string) {
  if (!id || !base64) return;
  photos.set(id, `data:${mime(base64)};base64,${base64}`);
  watchers.forEach((notify) => notify());
}
export function cachedPhoto(avatar: string) {
  return bundledPhoto(avatar) || photos.get(avatar) || '';
}
export function watchPhotos(notify: () => void) {
  watchers.add(notify);
  return () => {
    watchers.delete(notify);
  };
}
export function claimPhoto(avatar: string) {
  if (!avatar || bundledPhoto(avatar) || photos.has(avatar) || waiting.has(avatar)) return false;
  if (!/^[0-9a-f-]{36}$/i.test(avatar)) return false;
  waiting.add(avatar);
  return true;
}
export function releasePhoto(avatar: string) {
  waiting.delete(avatar);
}
