import type { Book, Line, VendorInfo } from './management';
import { currentToken } from './session';
export type Track = { id: string; name: string; color: string; icon: string };
export type Provider = VendorInfo & {
  id: string;
  name: string;
  role: string;
  avatar: string;
  email: string;
  phone: string;
  paymentUrl?: string;
};
export type Task = { id: string; name: string; day: number; done: boolean; provider: string; priority?: boolean };
export type Preset = { name: string; track: string; day: number; start: number; end: number; include?: boolean };
export type Moment = Preset & {
  id: string;
  provider: string;
  cost: number;
  paid: boolean;
  notes: string;
  instructions?: string;
  place: string;
  public?: boolean;
};
export type Format = {
  id: string;
  name: string;
  icon: string;
  cover: string;
  position: number;
  tracks: Track[];
  library: Preset[];
};
export type Plan = {
  id: string;
  format_id: string;
  title: string;
  date: string;
  venue: string;
  guests: number;
  budget: number;
  book: Book;
  tracks: Track[];
  providers: Provider[];
  moments: Moment[];
  tasks: Task[];
  share_key: string | null;
  revision: number;
};
export type Tab = 'contenus' | 'studio' | 'modeles' | 'bureau' | 'agenda' | 'planning' | 'prestataires' | 'invites' | 'budget' | 'taches' | 'site' | 'communication';
export type Modal =
  | { kind: 'moment'; value: Moment; library?: boolean }
  | { kind: 'track'; value: Track }
  | { kind: 'provider'; value: Provider; section?: number }
  | { kind: 'expense'; value: Line; section?: number }
  | { kind: 'access' | 'site' }
  | { kind: 'task'; value: Task }
  | { kind: 'event'; action: 'create' | 'duplicate' | 'edit' }
  | { kind: 'budget' | 'help' | 'share' | 'conflicts' | 'delete' };
export type Commit = (
  plan: Plan,
  message: string,
  mode?: 'normal' | 'undo' | 'redo' | 'share',
  share?: boolean,
) => Promise<boolean>;
export type Controls = {
  plan: Plan;
  open: (modal: Modal) => void;
  commit: Commit;
  saving: boolean;
  readOnly: boolean;
};
export const newId = () => crypto.randomUUID();
export function getLocal(key: string) {
  try {
    return localStorage.getItem('cadence.' + key);
  } catch {
    return null;
  }
}
export function setLocal(key: string, value: string) {
  try {
    localStorage.setItem('cadence.' + key, value);
  } catch {
    /* The current tab still has access. */
  }
}
const params = new URLSearchParams(window.location.search);
export const teamKey = params.get('equipe') || '';
export const dayKey = params.get('jour') || '';
export const dayUrl = (id: string) => `?jour=${encodeURIComponent(id)}`;
export const accessParam = teamKey
  ? `equipe=${encodeURIComponent(teamKey)}`
  : `eventId=${encodeURIComponent(dayKey)}`;
export const linkKey = params.get('partage') || '';
export const siteKey = params.get('site') || '';
export const musicAccess = params.has('musique')
  ? `invite=${encodeURIComponent(params.get('musique') || '')}`
  : params.has('dj')
    ? `dj=${encodeURIComponent(params.get('dj') || '')}`
    : '';
export class RequestError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}
export async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const access = linkKey || musicAccess || teamKey ? null : await currentToken();
  if (!access && !linkKey && !musicAccess && !teamKey)
    throw new RequestError('Connectez-vous pour ouvrir votre espace.', 401);
  const res = await fetch('/api/' + path, {
    method,
    signal: path.startsWith('day?') && AbortSignal.timeout ? AbortSignal.timeout(15000) : undefined,
    headers: {
      'Content-Type': 'application/json',
      ...(access ? { Authorization: `Bearer ${access}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json)
    throw new RequestError(json?.error || 'Impossible de joindre le service de planification.', res.status);
  return json;
}
export const errText = (e: unknown) =>
  e instanceof RequestError ? e.message : 'Connexion interrompue. Vérifiez votre connexion et réessayez.';
const pad = (n: number) => String(n).padStart(2, '0');
export function time(m: number) {
  const min = ((Math.floor(m) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
}
export const minutes = (s: string) => +s.split(':')[0] * 60 + +s.split(':')[1];
export const range = (m: Pick<Preset, 'start' | 'end'>) => `${time(m.start)} – ${time(m.end)}`;
export const duration = (m: number) =>
  `${m >= 60 ? `${Math.floor(m / 60)} h` : ''}${m % 60 ? `${m >= 60 ? ' ' : ''}${m % 60}${m >= 60 ? '' : ' min'}` : ''}`;
export const dayName = (n: number) =>
  n === 0 ? 'Jour J' : n === -1 ? 'La veille' : n === 1 ? 'Le lendemain' : `J${n > 0 ? '+' : '−'}${Math.abs(n)}`;
export const isoAt = (date: string, n = 0) =>
  new Date(Date.parse(date + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
export const dayDiff = (start: string, end: string) =>
  Math.round((Date.parse(end) - Date.parse(start)) / 86400000);
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
export const displayDate = (date: string, style: 'full' | 'medium' | 'short' = 'full') => {
  const label = new Intl.DateTimeFormat('fr-FR', {
    ...(style !== 'short' ? { weekday: style === 'full' ? 'long' : 'short' } : {}),
    day: 'numeric',
    month: style === 'full' ? 'long' : 'short',
    ...(style !== 'medium' ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  }).format(new Date(date + 'T12:00:00Z'));
  return label.charAt(0).toUpperCase() + label.slice(1);
};
export const sortTime = (a: Moment, b: Moment) => a.day - b.day || a.start - b.start || a.end - b.end;
export const daysOf = (plan: Plan) => Array.from(new Set(plan.moments.map((m) => m.day))).sort((a, b) => a - b);
export const euro = (n: number) =>
  n.toLocaleString('fr-FR', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  });
export const sum = (ms: Moment[]) => Math.round(ms.reduce((acc, m) => acc + m.cost, 0) * 100) / 100;
export const plural = (n: number, label: string) => `${n} ${label}${n > 1 ? 's' : ''}`;
export function blankMoment(track: string, day: number, start = 600): Moment {
  return {
    id: newId(),
    name: '',
    track,
    day,
    start,
    end: start + 60,
    provider: '',
    cost: 0,
    paid: false,
    notes: '',
    place: '',
    public: false,
  };
}
export function draftPlan(format: Format, prefill: boolean) {
  return {
    id: '',
    revision: 0,
    book: {
      currency: 'EUR',
      categories: [],
      lines: [],
      assignments: [],
      journal: [],
      contacts: [],
      address: '',
      routes: '',
      parking: '',
      docs: [],
      waiting: [],
    },
    title: '',
    date: '',
    venue: '',
    guests: 0,
    budget: 0,
    format_id: format.id,
    tracks: format.tracks,
    providers: [],
    tasks: [],
    share_key: null,
    moments: prefill
      ? format.library
          .filter((p) => p.include)
          .map((p) => ({ ...blankMoment(p.track, p.day), name: p.name, start: p.start, end: p.end }))
      : [],
  } as Plan;
}
export const updateList = <T extends { id: string }>(items: T[], next: T) =>
  items.some((i) => i.id === next.id) ? items.map((i) => (i.id === next.id ? next : i)) : [...items, next];
export function overlaps(m: Moment, other: Moment) {
  const delta = (other.day - m.day) * 1440;
  return (
    m.id !== other.id &&
    !!m.provider &&
    m.provider === other.provider &&
    m.start < other.end + delta &&
    m.end > other.start + delta
  );
}
export const conflictsOf = (plan: Plan) =>
  plan.moments.filter((m) => plan.moments.some((other) => overlaps(m, other))).sort(sortTime);
export function shifted(m: Moment, delta: number): Moment {
  const start = m.start + delta;
  const offset = Math.floor(start / 1440);
  return { ...m, day: m.day + offset, start: start - offset * 1440, end: m.end + delta - offset * 1440 };
}
export const trackOf = (plan: Plan, id: string) => plan.tracks.find((t) => t.id === id) || plan.tracks[0];
export const providerOf = (plan: Plan, id: string) => plan.providers.find((t) => t.id === id);
export function paymentLink(value?: string) {
  if (!value || !/^https:\/\//i.test(value.trim())) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
}
export const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();
export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
export function downloadSchedule(plan: Plan) {
  const esc = (s: string) =>
    s
      .replace(/\\/g, '\\\\')
      .replace(/\n/g, '\\n')
      .replace(/([,;])/g, '\\$1');
  const stamp = new Date()
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d+Z$/, 'Z');
  const contents = plan.moments
    .slice()
    .sort(sortTime)
    .map((m) => {
      const dt = (n: number) =>
        isoAt(plan.date, m.day + Math.floor(n / 1440)).replace(/-/g, '') + 'T' + time(n).replace(':', '') + '00';
      return `BEGIN:VEVENT\r\nUID:${m.id}-${plan.id}@cadence\r\nDTSTAMP:${stamp}\r\nDTSTART:${dt(m.start)}\r\nDTEND:${dt(m.end)}\r\nSUMMARY:${esc(m.name)}\r\nLOCATION:${esc(m.place || plan.venue)}\r\nDESCRIPTION:${esc(plan.title + ' · ' + trackOf(plan, m.track).name)}\r\nEND:VEVENT`;
    })
    .join('\r\n');
  const file = new Blob(
    [`BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Cadence//Planning//FR\r\n${contents}\r\nEND:VCALENDAR\r\n`],
    { type: 'text/calendar;charset=utf-8' },
  );
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = `Planning - ${plan.title}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
