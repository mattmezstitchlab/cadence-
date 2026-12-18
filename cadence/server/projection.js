// Role projections for one event. Fail closed: a missing target hides the row.
// These functions do not read a database and do not accept a share link as a participant grant.

const amount = (line) => line?.final ?? line?.quoted ?? line?.estimate ?? 0;
const paidOf = (line) =>
  Math.round(((line?.payments || []).reduce((sum, payment) => sum + (payment?.state === 'Payé' ? Number(payment.amount) || 0 : 0), 0)) * 100) / 100;
const committedOf = (line) => (line?.stage === 'Annulé' ? paidOf(line) : line?.stage === 'Réservé' || paidOf(line) > 0 ? amount(line) : 0);

export function vendorLedger(book, vendorId) {
  const own = typeof vendorId === 'string' && vendorId
    ? (book?.lines || []).filter((line) => line && line.provider === vendorId)
    : [];
  const lines = own.map((line) => ({
    id: String(line.id || ''),
    name: String(line.name || ''),
    stage: String(line.stage || ''),
    estimate: Number(line.estimate) || 0,
    quoted: line.quoted == null ? null : Number(line.quoted) || 0,
    final: line.final == null ? null : Number(line.final) || 0,
    payments: (line.payments || []).map((payment) => ({
      amount: Number(payment.amount) || 0,
      state: String(payment.state || ''),
      kind: String(payment.kind || ''),
    })),
  }));
  return {
    isolated: true,
    currency: String(book?.currency || 'EUR'),
    lines,
    committed: Math.round(own.reduce((sum, line) => sum + committedOf(line), 0) * 100) / 100,
    paid: Math.round(own.reduce((sum, line) => sum + paidOf(line), 0) * 100) / 100,
  };
}

export function visibleMissions(tasks, role) {
  const list = Array.isArray(tasks) ? tasks : [];
  if (role?.role === 'admin' || role?.role === 'coordinator') {
    return list.filter((task) => task && (task.priority || task.day === 0 || !task.done));
  }
  if (!role?.target) return [];
  return list.filter((task) => task && task.assignee === role.target);
}

export function participantQueryAllowed(params) {
  const has = (key) => (typeof params?.has === 'function' ? params.has(key) : params?.[key] != null && params?.[key] !== '');
  if (has('partage')) return false;
  return true;
}

const SUPPORTS = [
  'Mini-site personnalisé',
  'Faire-part',
  'Invitations',
  'Menus',
  'Plan de table imprimé',
  'Marque-places',
  'Panneaux de bienvenue',
  'Signalétique',
  'Autre support',
];

export function supportDraft(event, kinds) {
  const chosen = (Array.isArray(kinds) ? kinds : []).filter((kind) => SUPPORTS.includes(kind));
  return {
    transmitted: false,
    source: 'cadence-event',
    title: String(event?.title || '').slice(0, 140),
    date: String(event?.date || '').slice(0, 10),
    venue: String(event?.venue || '').slice(0, 140),
    kinds: chosen,
    guests: null,
    note: 'Aperçu avant confirmation. La liste des invités n’est pas incluse. Tant que la réception sécurisée n’est pas ouverte, rien n’est envoyé.',
  };
}

export const supportKinds = SUPPORTS;
