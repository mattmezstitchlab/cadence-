export const LINK_DAYS = 90;
export const PUBLIC_LIMIT = 60;
export const QUOTA_WINDOW_MS = 60 * 60 * 1000;

export function expiresIn(days = LINK_DAYS, now = Date.now()) {
  return new Date(now + days * 86400000).toISOString();
}
export function future(iso, now = Date.now()) {
  return typeof iso === 'string' && Number.isFinite(Date.parse(iso)) && Date.parse(iso) > now;
}
export function shareOpen(row, now = Date.now()) {
  return Boolean(row?.share_key) && future(row.share_expires_at, now);
}
export function sharePatch(previous, enable, now = Date.now()) {
  if (!enable) return { share_key: null, share_expires_at: null };
  const live = shareOpen(previous, now);
  return {
    share_key: live ? previous.share_key : crypto.randomUUID(),
    share_expires_at: live ? previous.share_expires_at : expiresIn(LINK_DAYS, now),
  };
}
export function accessLive(row, now = Date.now()) {
  return Boolean(row) && !row.revoked_at && future(row.expires_at, now);
}
export function musicOpen(playlist, audience, now = Date.now()) {
  const key = audience === 'guest' ? playlist?.guest_key : playlist?.dj_key;
  const exp = audience === 'guest' ? playlist?.guest_expires_at : playlist?.dj_expires_at;
  return Boolean(key) && future(exp, now);
}
export function musicPatch(playlist, audience, enable, now = Date.now()) {
  const key = audience === 'guest' ? 'guest_key' : 'dj_key';
  const exp = audience === 'guest' ? 'guest_expires_at' : 'dj_expires_at';
  if (!enable) return { [key]: null, [exp]: null };
  const live = musicOpen(playlist, audience, now);
  return {
    [key]: live ? playlist[key] : crypto.randomUUID(),
    [exp]: live ? playlist[exp] : expiresIn(LINK_DAYS, now),
  };
}
export function quotaBucket(scope, id, address) {
  const ip = String(address || 'local')
    .split(',')[0]
    .trim()
    .slice(0, 64);
  return `${scope}:${id}:${ip || 'local'}`.slice(0, 200);
}
export function quotaWindow(now = Date.now(), windowMs = QUOTA_WINDOW_MS) {
  return new Date(Math.floor(now / windowMs) * windowMs).toISOString();
}
