import { accessParam, dayKey, teamKey, request, RequestError, isoAt, today, setLocal, getLocal } from './model';
import type { Provider } from './model';
import type { Audit, Doc, Table, Guest, Contact } from './management';
export type DayGuest = Pick<
  Guest,
  'id' | 'extra' | 'names' | 'status' | 'group' | 'locked' | 'table' | 'meal' | 'allergy' | 'access'
> & { name: string };
export type DayData = {
  id: string;
  title: string;
  date: string;
  venue: string;
  version: string;
  role: string;
  author: string;
  place: boolean;
  needs: boolean;
  address: string;
  parking: string;
  routes: string;
  contacts: Contact[];
  providers: Provider[];
  guests: DayGuest[];
  tables: Table[];
  journal: Audit[];
  docs: Doc[];
  waiting: { id: string; name: string; at: string }[];
  tasks: { id: string; name: string; day: number; done: boolean; priority: boolean }[];
  moments: {
    id: string;
    name: string;
    start: number;
    end: number;
    provider: string;
    place: string;
    instructions: string;
    responsible: string;
  }[];
  finance: { budget: number; committed: number; paid: number; currency: string } | null;
  photos?: Record<string, string>;
};
export type Op = {
  id: string;
  at: string;
  type: 'status' | 'seat' | 'task' | 'note' | 'incident' | 'wait';
  target: string;
  label: string;
  from: boolean | string;
  value: boolean | string;
  author: string;
  state: 'À synchroniser' | 'Conflit';
  remote?: boolean | string | null;
  reason?: string;
  locked?: boolean;
};
export type Pack = { base: DayData; queue: Op[]; include: string[] };
export type Info = {
  revoked?: boolean;
  prepared: string;
  synced: string;
  size: number;
  pending: number;
  conflicts: number;
  until: string;
  sections: string[];
  version: string;
  days: number;
  device: boolean;
};
type Header = {
  id: string;
  security?: string;
  salt: Uint8Array<ArrayBuffer>;
  wrapping: CryptoKey;
  iv: Uint8Array<ArrayBuffer>;
  cipher: ArrayBuffer;
  info: Info;
  etag: string;
};
export type Unlock = { key: CryptoKey; header: Header };
const shellName = 'cadence-static-v1';
export const cachedLaunch = document.documentElement.dataset.cadenceOffline === 'true';
const bytes = (n: number) => crypto.getRandomValues(new Uint8Array(n));
const encode = (s: string) => new TextEncoder().encode(s);
const hex = (arr: ArrayBuffer) =>
  Array.from(new Uint8Array(arr), (n) => n.toString(16).padStart(2, '0')).join('');
const packId = async () => hex(await crypto.subtle.digest('SHA-256', encode(teamKey || dayKey)));
const stamp = () => new Date().toISOString();
const sectionNames: Record<string, string> = {
  providers: 'Annuaire',
  moments: 'Planning',
  guests: 'Invités et tables',
  tasks: 'Tâches',
  contacts: 'Contacts et accès',
  docs: 'Documents',
  finance: 'Totaux financiers',
};
export function sections(d: DayData) {
  return Object.entries(sectionNames).filter(([key]) => {
    if (key === 'finance') return !!d.finance;
    if (key === 'docs') return d.docs.length > 0;
    if (d.role === 'vendor') return ['contacts', 'providers', 'moments'].includes(key);
    if (d.role === 'table') return key === 'guests' || key === 'contacts';
    return true;
  });
}
export function fieldError(e: unknown) {
  return e instanceof RequestError
    ? e.message
    : e instanceof DOMException && e.name === 'QuotaExceededError'
      ? 'Stockage insuffisant sur cet appareil.'
      : e instanceof Error && e.name === 'Error'
        ? e.message
        : 'Accès impossible. Vérifiez le réseau et les autorisations du navigateur.';
}
export async function getDay() {
  return request<DayData>(`day?${accessParam}`);
}
export const deskBase = () => `?jour=${getLocal('lastDay') || getLocal('actif') || ''}`;
export const hasLocal = () => !!getLocal('lastDay');
export function dayMeta(id: string): Info | null {
  try {
    return JSON.parse(getLocal('pack.' + id) || 'null');
  } catch {
    return null;
  }
}
async function db() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const q = indexedDB.open('cadence-local', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('packs', { keyPath: 'id' });
    q.onsuccess = () => resolve(q.result);
    q.onerror = () => reject(q.error);
  });
}
async function readRecord(id: string) {
  const database = await db();
  try {
    return await new Promise<Header | undefined>((resolve, reject) => {
      const tx = database.transaction('packs', 'readonly');
      const req = tx.objectStore('packs').get(id);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    database.close();
  }
}
async function writeRecord(id: string, data: Header | null, expected?: string) {
  const database = await db();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction('packs', 'readwrite');
      const store = tx.objectStore('packs');
      const old = store.get(id);
      old.onsuccess = () => {
        if (expected !== undefined && (old.result?.etag || '') !== expected) {
          reject(
            new Error('Le pack a changé dans un autre onglet. Rouvrez-le pour reprendre la dernière version.'),
          );
          tx.abort();
          return;
        }
        if (data) store.put(data);
        else store.delete(id);
      };
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    database.close();
  }
  if (!teamKey && dayKey) {
    setLocal('pack.' + dayKey, JSON.stringify(data?.info || null));
    if (data) setLocal('lastDay', dayKey);
    else if (getLocal('lastDay') === dayKey) setLocal('lastDay', '');
  }
}
export async function deleteLocal(etag?: string) {
  await writeRecord(await packId(), null, etag);
}
export async function blockAccess(auth: Unlock) {
  if (!auth.header.info.pending) return deleteLocal(auth.header.etag);
  const current = auth.header;
  await writeRecord(
    current.id,
    { ...current, info: { ...current.info, revoked: true }, etag: crypto.randomUUID() },
    current.etag,
  );
}
export async function checkLocal() {
  const rec = await readRecord(await packId());
  if (!rec) return null;
  if (rec.info.until < today() && !rec.info.pending) {
    await deleteLocal(rec.etag);
    return null;
  }
  return rec;
}
export async function ensureShell() {
  if (!('serviceWorker' in navigator) || !window.caches || !window.crypto?.subtle)
    throw new Error(
      'Ce navigateur ne permet pas le stockage hors-ligne sécurisé. Ouvrez Cadence dans un onglet HTTPS.',
    );
  await navigator.serviceWorker.register('/cadence-worker.js', { scope: '/' });
  const registration = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 10000)),
  ]);
  if (!registration?.active)
    throw new Error('Activation du mode hors-ligne incomplète. Réessayez dans un onglet dédié.');
  const cache = await caches.open(shellName);
  const html = await fetch('/', { cache: 'no-store' });
  if (!html.ok) throw new Error('Téléchargement de l’application incomplet.');
  const parsed = new DOMParser().parseFromString(await html.text(), 'text/html');
  // A restored tab can report navigator.onLine=true even if only the service worker answered.
  parsed.documentElement.dataset.cadenceOffline = 'true';
  const urls = new Set<string>();
  for (const elem of parsed.querySelectorAll('script,link')) {
    const src = elem.getAttribute('src') || elem.getAttribute('href');
    if (!src || (!src.startsWith('/assets/') && src !== '/favicon.svg')) {
      elem.remove();
      continue;
    }
    urls.add(src);
  }
  if (!parsed.querySelector('script[type=module]') || !parsed.querySelector('link[rel=stylesheet]'))
    throw new Error('Fichiers d’application introuvables. Rechargez la page en ligne.');
  let size = 0;
  async function save(url: string) {
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok || response.headers.get('Content-Type')?.includes('text/html'))
      throw new Error('Téléchargement des ressources incomplet.');
    const buf = await response.clone().arrayBuffer();
    if (!buf.byteLength) throw new Error('Fichier vide.');
    size += buf.byteLength;
    if (url.split('?')[0].endsWith('.css'))
      for (const match of new TextDecoder().decode(buf).matchAll(/url\(["']?(\/assets\/[^)'" ]+)/g))
        urls.add(match[1]);
    await cache.put(url, response);
  }
  await Promise.all(Array.from(urls).map(save));
  await Promise.all([...urls].filter((u) => u.includes('.woff')).map(save));
  for (const u of urls)
    if (!(await cache.match(u)))
      throw new Error('Certaines ressources ne sont pas disponibles sur cet appareil.');
  await cache.put(
    '/',
    new Response('<!doctype html>' + parsed.documentElement.outerHTML, {
      headers: { 'Content-Type': 'text/html;charset=utf-8' },
    }),
  );
  if (!(await cache.match('/'))) throw new Error('Copie de l’application incomplète.');
  return size;
}
export async function supportsDevice() {
  try {
    return (
      window.top === window &&
      !!window.PublicKeyCredential &&
      (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())
    );
  } catch {
    return false;
  }
}
async function enroll() {
  const cred = (await navigator.credentials.create({
    publicKey: {
      rp: { name: 'Cadence' },
      user: { id: bytes(24), name: 'Pack jour J', displayName: 'Cadence · Jour J' },
      challenge: bytes(32),
      pubKeyCredParams: [
        { alg: -7, type: 'public-key' },
        { alg: -257, type: 'public-key' },
      ],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' },
      timeout: 60000,
    },
  })) as PublicKeyCredential | null;
  if (!cred) throw new Error('Validation de l’appareil requise.');
  return btoa(String.fromCharCode(...new Uint8Array(cred.rawId)));
}
async function verify(id: string) {
  const result = (await navigator.credentials.get({
    publicKey: {
      challenge: bytes(32),
      userVerification: 'required',
      allowCredentials: [{ type: 'public-key', id: Uint8Array.from(atob(id), (c) => c.charCodeAt(0)) }],
      timeout: 60000,
    },
  })) as PublicKeyCredential | null;
  if (!result || btoa(String.fromCharCode(...new Uint8Array(result.rawId))) !== id)
    throw new Error('Appareil non reconnu.');
}
async function derive(pin: string, salt: Uint8Array<ArrayBuffer>, device: CryptoKey) {
  const material = await crypto.subtle.importKey('raw', encode(pin), 'PBKDF2', false, ['deriveBits']);
  const hash = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' },
    material,
    256,
  );
  const scoped = await crypto.subtle.sign('HMAC', device, hash);
  return crypto.subtle.importKey('raw', scoped, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
async function decrypt(header: Header, key: CryptoKey): Promise<Pack> {
  const data = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: header.iv, additionalData: encode(header.id) },
    key,
    header.cipher,
  );
  return JSON.parse(new TextDecoder().decode(data));
}
export async function unlock(pin: string) {
  const header = await checkLocal();
  if (!header) throw new Error('Pack introuvable ou expiré.');
  if (header.info.revoked) throw new Error('Accès révoqué. Ce pack est verrouillé.');
  if (header.security) await verify(header.security);
  const key = await derive(pin, header.salt, header.wrapping);
  try {
    return { auth: { key, header }, pack: await decrypt(header, key) };
  } catch {
    throw new Error('Code incorrect ou copie illisible.');
  }
}
export async function persist(auth: Unlock, pack: Pack, synced = false) {
  const current = auth.header;
  const iv = bytes(12);
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: encode(current.id) },
    auth.key,
    encode(JSON.stringify(pack)),
  );
  const header = {
    ...current,
    etag: crypto.randomUUID(),
    iv,
    cipher,
    info: {
      ...current.info,
      version: pack.base.version,
      size: cipher.byteLength,
      pending: pack.queue.length,
      conflicts: pack.queue.filter((o) => o.state === 'Conflit').length,
      synced: synced ? stamp() : current.info.synced,
    },
  };
  await writeRecord(current.id, header, current.etag);
  auth.header = header;
  return header.info;
}
export async function limited(data: DayData, include: string[], old?: DayData): Promise<DayData> {
  const enabled = (key: string) => include.includes(key);
  const base = { ...data };
  if (!enabled('finance')) base.finance = null;
  if (!enabled('providers')) base.providers = [];
  if (!enabled('guests')) {
    base.guests = [];
    base.tables = [];
    base.waiting = [];
    base.place = false;
  }
  if (!enabled('moments')) base.moments = [];
  if (!enabled('tasks')) base.tasks = [];
  if (!enabled('contacts')) {
    base.contacts = [];
    base.address = '';
    base.routes = '';
    base.parking = '';
  }
  base.docs = [];
  if (enabled('docs'))
    for (const d of data.docs) {
      const prior = old?.docs.find((doc) => doc.id === d.id)?.base64;
      const content = prior || (await request<{ base64: string }>(`documents?${accessParam}&id=${d.id}`)).base64;
      if (!content || atob(content).length !== d.size) throw new Error('Document incomplet : ' + d.name);
      base.docs.push({ ...d, base64: content });
    }
  const photos: Record<string, string> = {};
  if (enabled('providers')) {
    for (const provider of base.providers) {
      if (!/^[0-9a-f-]{36}$/i.test(provider.avatar || '')) continue;
      try {
        const prior = old?.photos?.[provider.avatar];
        const content =
          prior || (await request<{ base64: string }>(`documents?${accessParam}&id=${provider.avatar}`)).base64;
        if (content) photos[provider.avatar] = content;
      } catch {
        /* The initials remain available offline. */
      }
    }
  }
  base.photos = photos;
  return base;
}
export async function prepare(pin: string, device: boolean, days: number, include: string[], etag = '') {
  const existing = await checkLocal();
  if ((existing?.etag || '') !== etag || existing?.info.pending)
    throw new Error('Une autre fenêtre a modifié le pack. Rouvrez-le avant de le remplacer.');
  const security = device ? await enroll() : undefined;
  await ensureShell();
  const data = await getDay();
  const until = isoAt(data.date, days);
  if (until < today())
    throw new Error('Cette date de suppression est passée. Augmentez la durée de conservation.');
  const pack = { base: await limited(data, include), queue: [], include };
  const salt = bytes(24);
  const wrapping = await crypto.subtle.generateKey({ name: 'HMAC', hash: 'SHA-256', length: 256 }, false, [
    'sign',
  ]);
  const key = await derive(pin, salt, wrapping);
  const header: Header = {
    id: await packId(),
    security,
    wrapping,
    salt,
    iv: bytes(12),
    cipher: new ArrayBuffer(0),
    etag,
    info: {
      version: data.version,
      days,
      device,
      prepared: stamp(),
      synced: stamp(),
      until,
      sections: include.map((key) => sectionNames[key]),
      size: 0,
      pending: 0,
      conflicts: 0,
    },
  };
  const auth = { key, header };
  await persist(auth, pack, true);
  const saved = await checkLocal();
  if (!saved) throw new Error('Impossible de vérifier le pack sur cet appareil.');
  await decrypt(saved, key);
  return { pack, auth };
}
export function applyQueue(pack: Pack) {
  const local = structuredClone(pack.base);
  for (const op of pack.queue) {
    if (op.type === 'seat') {
      const g = local.guests.find((g) => g.id === op.target);
      if (g) g.table = String(op.value);
    } else if (op.type === 'status') {
      const p = local.providers.find((p) => p.id === op.target);
      if (p) p.operation = String(op.value);
    } else if (op.type === 'task') {
      const t = local.tasks.find((t) => t.id === op.target);
      if (t) t.done = !!op.value;
    } else if (!local.journal.some((n) => n.id === op.id)) {
      if (op.type === 'wait') local.waiting.push({ id: op.id, name: String(op.value), at: op.at });
      local.journal.push({
        id: op.id,
        entity: op.target,
        kind: op.type === 'incident' ? 'Incident' : op.type === 'wait' ? 'Attente' : 'Note terrain',
        at: op.at,
        message: String(op.value),
        author: op.author,
      });
    }
  }
  return local;
}
export async function syncPack(pack: Pack, auth?: Unlock) {
  const remain: Op[] = [];
  for (const op of pack.queue) {
    if (op.state === 'Conflit' || remain.some((o) => o.type === op.type && o.target === op.target)) {
      remain.push(op);
      continue;
    }
    const result = await request<{
      ok?: boolean;
      conflict?: boolean;
      remote?: string | boolean | null;
      locked?: boolean;
      reason?: string;
    }>(`day?${accessParam}`, 'POST', { eventId: dayKey, op });
    if (result.conflict)
      remain.push({
        ...op,
        state: 'Conflit',
        remote: result.remote,
        reason: result.reason,
        locked: result.locked,
      });
  }
  const day = await getDay();
  const base = auth ? await limited(day, pack.include, pack.base) : day;
  const next = { ...pack, base, queue: remain };
  if (auth) await persist(auth, next, true);
  return next;
}
