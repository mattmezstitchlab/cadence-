import { displayDate, isoAt, newId, today } from './model';
import type { Plan, Provider } from './model';
export type Doc = {
  id: string;
  name: string;
  size: number;
  type: string;
  kind: string;
  essential: boolean;
  base64?: string;
};
export type Audit = { id: string; at: string; author: string; entity: string; kind: string; message: string };
export type Category = { id: string; name: string; cap: number | null };
export type Quote = {
  id: string;
  name: string;
  amount: number;
  included: string;
  excluded: string;
  terms: string;
  valid: string;
  accepted: boolean;
};
export type Payment = {
  id: string;
  kind: string;
  amount: number;
  due: string;
  actual: string;
  method: string;
  state: string;
  reference: string;
};
export type Line = {
  id: string;
  momentId: string;
  name: string;
  category: string;
  provider: string;
  owner: string;
  estimate: number | null;
  quoted: number | null;
  final: number | null;
  stage: string;
  date: string;
  notes: string;
  payments: Payment[];
  quotes: Quote[];
  docs: Doc[];
};
export type Contact = { id: string; name: string; role: string; phone: string; shared: boolean };
export type SitePass = {
  guestId: string;
  token: string;
  expiresAt: string;
  revokedAt: string | null;
};
export type SitePhase = 'before' | 'day' | 'after';
export type SiteLive = 'auto' | SitePhase;
export type SiteSection = { id: string; visible: boolean };
export type SiteConfig = {
  template?: import('../server/model-templates.js').TemplateRef;
  key: string | null;
  access: 'private' | 'link';
  sections: SiteSection[];
  phases: { day: SiteSection[]; after: SiteSection[] };
  live: SiteLive;
  timezone: string;
  story: string;
  practical: string;
  stay: string;
  links: { label: string; url: string }[];
  pot: string;
  cover: string;
  gallery: string[];
  passes: SitePass[];
  coverPublished: boolean;
  titleFont: 'serif' | 'sans';
  tone: 'ink' | 'paper';
  flash: string;
  useful: string;
  thanks: string;
  memories: string;
  videos: { label: string; url: string }[];
};
export type Book = {
  currency: string;
  categories: Category[];
  lines: Line[];
  contacts: Contact[];
  routes: string;
  parking: string;
  address: string;
  docs: Doc[];
  journal: Audit[];
  assignments: { id: string; name: string }[];
  waiting: { id: string; name: string; at: string }[];
  site?: SiteConfig;
};
export type VendorInfo = Partial<
  Record<
    | 'contact'
    | 'address'
    | 'website'
    | 'social'
    | 'status'
    | 'owner'
    | 'notes'
    | 'instructions'
    | 'signature'
    | 'expiry'
    | 'cancelled'
    | 'terms'
    | 'tax'
    | 'arrival'
    | 'departure'
    | 'location'
    | 'onsite'
    | 'emergency'
    | 'gear'
    | 'needs'
    | 'deliverables'
    | 'deadline'
    | 'operation',
    string
  >
> & { docs?: Doc[]; directory?: boolean };
export type Table = {
  id: string;
  name: string;
  capacity: number;
  shape: 'round' | 'square' | 'rectangle';
  x: number;
  y: number;
};
export type Guest = {
  id: string;
  first: string;
  last: string;
  group: string;
  email: string;
  phone: string;
  status: 'pending' | 'declined' | 'confirmed';
  invitation: string;
  table: string;
  locked: boolean;
  meal: string;
  allergy: string;
  access: string;
  notes: string;
  extra: number;
  names: string;
  sent: string;
  reply: string;
};
export type Room = { people: Guest[]; tables: Table[]; revision: number; journal: Audit[] };
export type SaveRoom = (next: Room, undo?: boolean) => Promise<boolean>;
export type Access = {
  id: string;
  role: 'coordinator' | 'vendor' | 'table';
  name: string;
  target: string;
  finance: boolean;
  place: boolean;
  needs: boolean;
};
export const operational = ['Non confirmé', 'Confirmé', 'Arrivé', 'En cours', 'Terminé', 'Problème'];
export const contracts = [
  'À contacter',
  'Contacté',
  'Devis reçu',
  'Sélectionné',
  'Confirmé',
  'Terminé',
  'Annulé',
];
export const stages = ['À estimer', 'Devis demandé', 'Devis reçu', 'Réservé', 'Annulé'];
export const paymentStates = ['Prévu', 'À payer', 'Payé', 'En retard', 'Annulé'];
export const paymentKinds = ['Acompte', 'Intermédiaire', 'Solde', 'Autre'];
export const rsvp = { pending: 'En attente', confirmed: 'Accepté', declined: 'Refusé' };
export const nameOf = (g: Guest) => `${g.first} ${g.last}`.trim();
export const seats = (g: Pick<Guest, 'extra' | 'status'>) => (g.status === 'declined' ? 0 : 1 + g.extra);
export const normalize = (s: string) =>
  s.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ');
export const fmtDate = (s: string) => (s ? displayDate(s.slice(0, 10), 'short') : '—');
export const when = (s: string) =>
  s ? new Date(s).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '—';
export const round = (n: number) => Math.round(n * 100) / 100;
export const money = (amount: number | null, currency = 'EUR') =>
  amount === null
    ? '—'
    : amount.toLocaleString('fr-FR', {
        style: 'currency',
        currency,
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      });
export const amount = (line: Line) => line.final ?? line.quoted ?? line.estimate ?? 0;
export const paid = (line: Line) =>
  round(line.payments.reduce((s, p) => s + (p.state === 'Payé' ? p.amount : 0), 0));
export const engaged = (line: Line) =>
  line.stage === 'Annulé' ? paid(line) : line.stage === 'Réservé' || paid(line) > 0 ? amount(line) : 0;
export const due = (line: Line) => round(Math.max(0, engaged(line) - paid(line)));
export const stateOf = (l: Line) =>
  l.stage === 'Annulé' ? l.stage : paid(l) > 0 ? (due(l) ? 'Partiellement payé' : 'Payé') : l.stage;
export const openPayment = (p: Payment) => p.state !== 'Payé' && p.state !== 'Annulé';
export const paymentStatus = (p: Payment) =>
  openPayment(p) && p.due && p.due < today()
    ? 'En retard'
    : openPayment(p) && p.due === today()
      ? 'À payer'
      : p.state;
export const soon = (date: string, n = 30) => !!date && date <= isoAt(today(), n);
export const ticks = (l: Line) => (l.stage === 'Annulé' ? [] : l.payments.filter(openPayment));
export const lineTotal = (rows: Line[], fn: (v: Line) => number) => round(rows.reduce((a, b) => a + fn(b), 0));
export const totals = (rows: Line[]) => ({
  engaged: lineTotal(rows, engaged),
  paid: lineTotal(rows, paid),
  due: lineTotal(rows, due),
  estimate: lineTotal(rows, (l) => (l.stage === 'Annulé' ? 0 : l.estimate || 0)),
  actual: lineTotal(rows, (l) => (l.stage === 'Annulé' ? paid(l) : (l.final ?? engaged(l)))),
  open: rows.flatMap(ticks),
});
export const categoryName = (p: Plan, id: string) => p.book.categories.find((c) => c.id === id)?.name || '—';
export const newLine = (plan: Plan, provider = '', category = ''): Line => ({
  id: newId(),
  name: '',
  category: category || plan.book.categories[0].id,
  provider,
  notes: '',
  estimate: null,
  quoted: null,
  final: null,
  stage: 'À estimer',
  owner: '',
  payments: [],
  quotes: [],
  docs: [],
  date: '',
  momentId: '',
});
export const newGuest = (): Guest => ({
  id: newId(),
  first: '',
  last: '',
  email: '',
  phone: '',
  group: '',
  status: 'pending',
  table: '',
  locked: false,
  invitation: 'À inviter',
  meal: '',
  allergy: '',
  access: '',
  extra: 0,
  names: '',
  notes: '',
  sent: '',
  reply: '',
});
export const incidentName = (p: Provider) => p.operation || operational[0];
export function newTable(tables: Table[], name = ''): Table {
  // Use a free spot without moving any placements made by the organiser.
  const rows = Math.max(3, Math.ceil((tables.length + 1) / 3));
  const cells = Array.from({ length: rows * 3 }, (_, i) => ({
    x: 18 + 32 * (i % 3),
    y: 14 + (72 * Math.floor(i / 3)) / (rows - 1),
  }));
  const distance = (p: { x: number; y: number }) =>
    tables.reduce(
      (min, t) => Math.min(min, Math.hypot((p.x - t.x) / 32, ((p.y - t.y) * (rows - 1)) / 72)),
      Infinity,
    );
  const scores = cells.map(distance);
  const pos = cells[scores.indexOf(Math.max(...scores))];
  return { id: newId(), name, capacity: 10, shape: 'round', ...pos };
}
export function download(name: string, blob: Blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function csv(name: string, rows: (string | number | null)[][]) {
  const safe = (input: string | number | null) => {
    const s = String(input ?? '');
    return '"' + (typeof input === 'string' && /^[\s]*[=+@-]/.test(s) ? "'" : '') + s.replace(/"/g, '""') + '"';
  };
  download(
    name + '.csv',
    new Blob(['\ufeff' + rows.map((r) => r.map(safe).join(';')).join('\r\n')], {
      type: 'text/csv;charset=utf-8',
    }),
  );
}
export function readable(bytes: number) {
  return bytes < 1e6 ? Math.max(1, Math.ceil(bytes / 1024)) + ' Ko' : (bytes / 1e6).toFixed(1) + ' Mo';
}
export function openFile(doc: Doc, base64: string) {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  download(doc.name, new Blob([bytes], { type: doc.type }));
}
