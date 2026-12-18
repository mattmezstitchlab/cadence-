import { createHash, randomUUID } from 'node:crypto';
import { Buffer } from 'node:buffer';
import supabase from '../api/db-client.js';
import { account } from './identity.js';
import { accessLive } from './links.js';
import { charge } from './quota.js';
import { sanitizeSite } from './site.js';
import { normalizeTemplate } from './model-templates.js';

export const idOK = (s) => typeof s === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(s);
export const text = (s, max = 240) => typeof s === 'string' && s.length <= max;
export const uid = (s) => typeof s === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(s);
export const sha = (s) => createHash('sha256').update(s).digest('hex');
export const requireThat = (condition, message, status = 400) => {
  if (!condition) throw Object.assign(new Error(message), { http: status });
};
export function apiError(res, e) {
  if (!e.http) console.error('API error:', e);
  return res
    .status(e.http || 500)
    .json({ error: e.http ? e.message : 'Action impossible. Réessayez dans un instant.' });
}
export function list(items, max = 1500) {
  return (
    Array.isArray(items) &&
    items.length <= max &&
    items.every((v) => v && idOK(v.id)) &&
    new Set(items.map((i) => i.id)).size === items.length
  );
}
export const stamp = () => new Date().toISOString();
export const plusDays = (date, n) =>
  new Date(Date.parse(date + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
export const logEntry = (entity, kind, message, author = 'Organisateur') => ({
  id: randomUUID(),
  at: stamp(),
  author,
  entity,
  kind,
  message,
});
export const operations = ['Non confirmé', 'Confirmé', 'Arrivé', 'En cours', 'Terminé', 'Problème'];
const money = (x) => Number.isFinite(x) && x >= 0 && x <= 1e9;
const date = (x) => text(x, 10) && /^\d{4}-\d{2}-\d{2}$/.test(x) && Number.isFinite(Date.parse(x));
export const amount = (l) => l.final ?? l.quoted ?? l.estimate ?? 0;
export const paid = (l) =>
  Math.round(l.payments.reduce((a, p) => a + (p.state === 'Payé' ? p.amount : 0), 0) * 100) / 100;
export const committed = (l) =>
  l.stage === 'Annulé' ? paid(l) : l.stage === 'Réservé' || paid(l) > 0 ? amount(l) : 0;
export const packProviders = (p) => ({ items: p.providers, book: p.book });
// Legacy events stored just the roster. Keep the roster and its procurement book in one revisioned JSONB value.
export function unpack(row) {
  if (Array.isArray(row.providers)) return row;
  return { ...row, providers: row.providers.items, book: row.providers.book };
}
let defaults;
async function categories() {
  if (defaults?.length) return defaults;
  const { data, error } = await supabase.from('expense_defaults').select('id,name,pattern').order('position');
  if (error) throw error;
  if (data.length) defaults = data;
  return data;
}
function fromMoment(m, plan, templates) {
  const name = m.name + ' ' + (plan.providers.find((p) => p.id === m.provider)?.role || '');
  const match = (value) => templates.find((t) => t.pattern && new RegExp(t.pattern, 'i').test(value));
  const c = match(m.name) || match(name);
  const category = plan.book.categories.find((t) => t.id === c?.id)?.id || plan.book.categories.at(-1).id;
  return {
    id: 'm_' + m.id,
    name: m.name,
    category,
    provider: m.provider,
    momentId: m.id,
    estimate: m.cost,
    quoted: null,
    final: m.cost,
    stage: 'Réservé',
    owner: '',
    notes: '',
    date: plusDays(plan.date, m.day),
    quotes: [],
    docs: [],
    payments: m.paid
      ? [
          {
            id: 'paid_' + m.id,
            kind: 'Solde',
            amount: m.cost,
            due: '',
            actual: '',
            method: '',
            state: 'Payé',
            reference: 'Règlement enregistré dans le planning',
          },
        ]
      : [],
  };
}
export async function hydrate(row) {
  const plan = unpack(row);
  if (plan.book) return plan;
  const templates = await categories();
  const book = {
    currency: 'EUR',
    categories: templates.map(({ id, name }) => ({ id, name, cap: null })),
    lines: [],
    journal: [],
    contacts: [],
    routes: '',
    parking: '',
    address: '',
    docs: [],
    assignments: [],
    waiting: [],
  };
  const demo = plan.workspace === 'example' || plan.id?.length === 64;
  const providers = plan.providers.map((p) => ({
    ...p,
    status: p.status || (demo ? 'Confirmé' : 'À contacter'),
    operation: p.operation || (demo ? 'Confirmé' : 'Non confirmé'),
    directory: p.directory ?? demo,
  }));
  const value = { ...plan, book, providers };
  book.lines = plan.moments.filter((m) => m.cost > 0).map((m) => fromMoment(m, value, templates));
  if (demo && providers.some((p) => p.signature)) {
    const coordinator = providers.find((p) => p.role === 'Coordination');
    if (coordinator)
      book.contacts.push({
        id: coordinator.id,
        name: coordinator.name,
        phone: coordinator.phone,
        role: coordinator.role,
        shared: true,
      });
    for (const line of book.lines) {
      const p = providers.find((p) => p.id === line.provider);
      line.owner = p?.owner || '';
      if (line.payments.length && p?.signature) {
        line.payments[0].due = p.signature;
        line.payments[0].actual = p.signature;
      }
      if (!line.payments.length)
        line.payments.push({
          id: 'due_' + line.momentId,
          amount: line.final,
          kind: 'Solde',
          state: 'Prévu',
          due: line.date,
          actual: '',
          reference: '',
          method: '',
        });
    }
  }
  return value;
}
const docList = (docs) =>
  list(docs, 100) &&
  docs.every(
    (d) =>
      uid(d.id) &&
      text(d.name, 180) &&
      text(d.type, 60) &&
      text(d.kind, 50) &&
      Number.isInteger(d.size) &&
      d.size > 0 &&
      d.size <= 3000000 &&
      typeof d.essential === 'boolean',
  );
const diffs = (prev, current, fields) =>
  Object.entries(fields).flatMap(([prop, label]) =>
    prev[prop] !== current[prop] ? [`${label} : ${prev[prop] ?? '—'} → ${current[prop] ?? '—'}`] : [],
  );
function journalChanges(prev, plan) {
  const book = plan.book;
  const prior = prev.book;
  const journal = [...prior.journal];
  const recorded = new Set(journal.map((l) => l.id));
  for (const n of book.journal || []) {
    if (
      !recorded.has(n.id) &&
      uid(n.id) &&
      ['Note', 'Appel', 'Décision', 'Incident'].includes(n.kind) &&
      text(n.message, 2500) &&
      idOK(n.entity)
    ) {
      journal.push({ ...logEntry(n.entity, n.kind, n.message), id: n.id });
      recorded.add(n.id);
    }
  }
  const add = (id, kind, message) => journal.push(logEntry(id, kind, message));
  const docs = (id, oldDocs = [], newDocs = []) => {
    for (const d of newDocs)
      if (!oldDocs.some((o) => o.id === d.id)) add(id, 'Document', `${d.kind} ajouté : ${d.name}`);
    for (const d of oldDocs) if (!newDocs.some((o) => o.id === d.id)) add(id, 'Document', `Retrait : ${d.name}`);
  };
  if (prev.budget !== plan.budget || prior.currency !== book.currency)
    add('budget', 'Budget', `${prev.budget} ${prior.currency} → ${plan.budget} ${book.currency}`);
  for (const p of plan.providers) {
    const old = prev.providers.find((o) => o.id === p.id);
    if (!old) add(p.id, 'Création', p.name);
    else {
      const changes = diffs(old, p, {
        name: 'Nom',
        status: 'Statut',
        operation: 'Jour J',
        owner: 'Suivi',
        signature: 'Signature',
        expiry: 'Validité',
        tax: 'Taxes',
        cancelled: 'Annulation',
        arrival: 'Arrivée',
        departure: 'Départ',
      });
      if (changes.length) add(p.id, 'Modification', changes.join(' · '));
    }
    docs(p.id, old?.docs, p.docs);
  }
  for (const line of book.lines) {
    const old = prior.lines.find((o) => o.id === line.id);
    if (!old) add(line.id, 'Création', `${line.name} · ${amount(line)} ${book.currency}`);
    else {
      const changes = diffs(old, line, {
        name: 'Nom',
        estimate: 'Estimation',
        quoted: 'Devis',
        final: 'Final',
        stage: 'Statut',
        owner: 'Responsable',
        date: 'Date',
        provider: 'Prestataire',
        category: 'Catégorie',
        notes: 'Notes',
      });
      if (changes.length) add(line.id, 'Dépense', changes.join(' · '));
    }
    for (const [key, label] of [
      ['payments', 'Paiement'],
      ['quotes', 'Devis'],
    ]) {
      for (const p of line[key]) {
        const prevItem = old?.[key].find((x) => x.id === p.id);
        const changes = prevItem
          ? diffs(prevItem, p, {
              amount: 'Montant',
              state: 'Statut',
              name: 'Offre',
              due: 'Échéance',
              actual: 'Règlement',
              method: 'Moyen',
              reference: 'Référence',
              valid: 'Validité',
              terms: 'Conditions',
              included: 'Inclus',
              excluded: 'Exclus',
              accepted: 'Accepté',
            })
          : [];
        if (!prevItem || changes.length)
          add(
            line.id,
            label,
            `${p.name || p.kind} · ${prevItem ? changes.join(' · ') : `${p.amount} ${book.currency} · ${p.state || 'Ajouté'}`}`,
          );
      }
      for (const p of old?.[key] || [])
        if (!line[key].some((x) => x.id === p.id))
          add(line.id, label, `Suppression : ${p.name || p.kind} · ${p.amount} ${book.currency}`);
    }
    docs(line.id, old?.docs, line.docs);
  }
  for (const l of prior.lines)
    if (!book.lines.some((n) => n.id === l.id))
      add('budget', 'Dépense', `Suppression : ${l.name} · ${amount(l)} ${prior.currency}`);
  docs('day', prior.docs, book.docs);
  return journal;
}
function missingCoverTable(error) {
  const message = `${error?.message || ''} ${error?.details || ''}`;
  return error?.code === '42P01' || error?.code === 'PGRST205' || message.includes('event_public_covers');
}
export async function syncPublicCover(eventId, site) {
  if (!site) return;
  if (site.coverPublished !== true) {
    const removed = await supabase.from('event_public_covers').delete().eq('event_id', eventId);
    if (removed.error && !missingCoverTable(removed.error)) throw removed.error;
    return;
  }
  requireThat(uid(site.cover), 'Choisissez une photo avant de la publier.');
  const file = await supabase.storage.from('cadence-files').download(`${eventId}/${site.cover}`);
  if (file.error || !file.data) throw Object.assign(new Error('Photo de couverture introuvable.'), { http: 400 });
  const bytes = Buffer.from(await file.data.arrayBuffer());
  requireThat(bytes.length > 0 && bytes.length <= 1500000, 'Photo de couverture trop volumineuse.');
  const mime =
    bytes.length >= 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
      ? 'image/png'
      : bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
        ? 'image/jpeg'
        : bytes.length >= 12 &&
            bytes.subarray(0, 4).toString('ascii') === 'RIFF' &&
            bytes.subarray(8, 12).toString('ascii') === 'WEBP'
          ? 'image/webp'
          : '';
  requireThat(mime, 'La couverture publiée doit être une image JPEG, PNG ou WebP.');
  const saved = await supabase.from('event_public_covers').upsert({
    event_id: eventId,
    mime,
    bytes: `\\x${bytes.toString('hex')}`,
    published_at: new Date().toISOString(),
  });
  if (saved.error) {
    if (missingCoverTable(saved.error))
      throw Object.assign(new Error('La publication de la couverture n’est pas encore disponible.'), { http: 503 });
    throw saved.error;
  }
}
export async function prepareUpdate(previous, plan, book) {
  const prev = await hydrate(previous);
  const b = book || prev.book;
  requireThat(
    b &&
      /^[A-Z]{3}$/.test(b.currency) &&
      list(b.categories, 100) &&
      b.categories.length > 0 &&
      b.categories.every((c) => text(c.name, 70) && c.name.trim() && (c.cap === null || money(c.cap))) &&
      list(b.lines, 2000) &&
      list(b.contacts, 100) &&
      list(b.assignments, 5000) &&
      docList(b.docs) &&
      Array.isArray(b.journal),
    'Vérifiez les catégories et les montants du budget.',
  );
  if (b.site !== undefined) {
    const site = sanitizeSite(b.site);
    requireThat(site && (!site.template || normalizeTemplate(site.template,plan.format_id)), 'Vérifiez le mini-site.');
    b.site = site;
  }
  for (const p of plan.providers) {
    requireThat(
      docList(p.docs || []) &&
        (!p.operation || operations.includes(p.operation)) &&
        Object.entries(p).every(([key, v]) => key === 'docs' || typeof v === 'boolean' || text(v, 3000)),
      'Vérifiez les informations du prestataire.',
    );
  }
  for (const m of plan.moments) requireThat(text(m.instructions || '', 2000), 'Consigne trop longue.');
  requireThat(
    b.contacts.every((c) => text(c.name) && c.name.trim() && text(c.phone, 60) && text(c.role, 100)) &&
      b.assignments.every((a) => text(a.name)) &&
      [b.address, b.routes, b.parking].every((s) => text(s, 3000)),
    'Coordonnées invalides.',
  );
  const used = new Set();
  for (const l of b.lines) {
    requireThat(
      text(l.name, 140) &&
        l.name.trim() &&
        b.categories.some((c) => c.id === l.category) &&
        [l.estimate, l.quoted, l.final].every((n) => n === null || money(n)) &&
        text(l.owner, 140) &&
        text(l.notes, 3000) &&
        (!l.date || date(l.date)) &&
        list(l.payments, 250) &&
        list(l.quotes, 100) &&
        docList(l.docs) &&
        ['À estimer', 'Devis demandé', 'Devis reçu', 'Réservé', 'Annulé'].includes(l.stage),
      'Ligne budgétaire incorrecte.',
    );
    requireThat(
      l.quotes.every(
        (q) =>
          text(q.name) &&
          q.name.trim() &&
          money(q.amount) &&
          (!q.valid || date(q.valid)) &&
          [q.included, q.excluded, q.terms].every((v) => text(v, 1800)),
      ) && l.quotes.filter((q) => q.accepted).length <= 1,
      'Vérifiez les devis.',
    );
    requireThat(
      l.payments.every(
        (p) =>
          money(p.amount) &&
          p.amount > 0 &&
          ['Prévu', 'À payer', 'Payé', 'En retard', 'Annulé'].includes(p.state) &&
          (!p.due || date(p.due)) &&
          (!p.actual || date(p.actual)) &&
          text(p.reference, 500) &&
          text(p.method, 80) &&
          text(p.kind, 80),
      ),
      'Vérifiez les échéances.',
    );
    const m = plan.moments.find((m) => m.id === l.momentId);
    if (l.provider && !plan.providers.some((p) => p.id === l.provider)) l.provider = '';
    if (l.momentId && !m) {
      l.momentId = '';
      continue;
    }
    if (!m) continue;
    requireThat(!used.has(m.id), 'Ce moment est déjà lié à une dépense.');
    used.add(m.id);
    const before = prev.moments.find((o) => o.id === m.id);
    if (before && before.provider !== m.provider) l.provider = m.provider;
    if (before && before.name !== m.name && l.name === before.name) l.name = m.name;
    if (before && l.date === plusDays(prev.date, before.day)) l.date = plusDays(plan.date, m.day);
    m.provider = l.provider;
    m.cost = committed(l);
    m.paid = m.cost > 0 && paid(l) >= m.cost;
  }
  for (const m of plan.moments) {
    if (used.has(m.id)) continue;
    if (prev.book.lines.some((l) => l.momentId === m.id)) {
      m.cost = 0;
      m.paid = false;
      continue;
    }
    if (m.cost > 0) b.lines.push(fromMoment(m, { ...plan, book: b }, await categories()));
  }
  b.waiting = prev.book.waiting;
  b.journal = journalChanges(prev, { ...plan, book: b });
  return { ...plan, providers: packProviders({ ...plan, book: b }) };
}
export async function authorize(req, eventId, ownerOnly = false) {
  const key = req.query.equipe;
  let role = { role: 'admin', name: 'Organisateur', finance: true, place: true, needs: true, target: '' };
  let q = supabase.from('events').select('*');
  if (key !== undefined) {
    requireThat(!ownerOnly && uid(key), 'Accès refusé.', 403);
    await charge(req, 'equipe', key);
    const access = await supabase.from('event_access').select('*').eq('id', key).maybeSingle();
    if (access.error) throw access.error;
    requireThat(access.data && accessLive(access.data), 'Accès révoqué. Contactez les organisateurs.', 403);
    role = access.data;
    eventId = role.event_id;
  } else {
    const user = await account(req);
    requireThat(idOK(eventId), 'Accès non autorisé.', 401);
    q = q.eq('workspace', user.id).eq('owner_id', user.id);
  }
  const { data, error } = await q.eq('id', eventId).maybeSingle();
  if (error) throw error;
  requireThat(data, 'Accès à cet événement indisponible.', 403);
  return { role, event: await hydrate(data) };
}
export function essentialDocs(event, role) {
  if (!['admin', 'coordinator'].includes(role.role)) return [];
  return [...event.book.docs, ...event.providers.flatMap((p) => p.docs || [])].filter(
    (d) => d.essential && ['Plan', 'Consignes', 'Autre'].includes(d.kind),
  );
}
