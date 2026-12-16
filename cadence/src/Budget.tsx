import { useState } from 'react';
import {
  ChevronRight,
  Download,
  History as ClockHistory,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { isoAt, newId, providerOf, today, updateList } from './model';
import type { Controls } from './model';
import type { EditorProps } from './Editors';
import {
  amount,
  categoryName,
  csv,
  due,
  engaged,
  fmtDate,
  lineTotal,
  money,
  newLine,
  normalize,
  paid,
  paymentKinds,
  paymentStates,
  paymentStatus,
  round,
  soon,
  stages,
  stateOf,
  ticks,
  totals,
} from './management';
import type { Category, Line, Payment, Quote } from './management';
import { Alerts, Amount, Choices, Drawer, Field, Files, History, Pill, Tabs } from './ManagementUI';
import type { Warning } from './ManagementUI';
import { Empty, IconButton } from './ui';

function newPayment(line: Line): Payment {
  const remaining = round(amount(line) - paid(line) - ticks(line).reduce((s, p) => s + p.amount, 0));
  return {
    id: newId(),
    kind: line.payments.length ? 'Solde' : 'Acompte',
    amount: Math.max(0, remaining),
    due: line.date || today(),
    actual: '',
    method: '',
    state: 'Prévu',
    reference: '',
  };
}
export function ExpenseForm(props: EditorProps & { item: Line; section?: number }) {
  const { plan, commit, close, item, error, saving } = props;
  const [line, set] = useState(item);
  const [tab, select] = useState(props.section || 0);
  const [busy, setBusy] = useState(false);
  const [quote, editQuote] = useState<Quote>();
  const [payment, editPay] = useState<Payment>();
  const [message, alert] = useState('');
  const currency = plan.book.currency;
  const cash = (n: number | null) => money(n, currency);
  const exists = plan.book.lines.some((l) => l.id === item.id);
  const patch = (p: Partial<Line>) => set({ ...line, ...p });
  const scheduled = round(ticks(line).reduce((s, p) => s + p.amount, 0));
  async function save(remove = false) {
    if (payment || quote) return;
    if (!remove) {
      if (!line.name.trim()) {
        select(0);
        alert('Nommez la dépense.');
        return;
      }
      if (line.stage === 'Réservé' && line.quoted === null && line.final === null && line.estimate === null) {
        select(0);
        alert('Indiquez le montant convenu.');
        return;
      }
      if (paid(line) > amount(line)) {
        alert('Le total payé dépasse le montant de la dépense. Vérifiez les paiements ou le montant final.');
        return;
      }
    }
    const lines = remove
      ? plan.book.lines.filter((l) => l.id !== line.id)
      : updateList(plan.book.lines, { ...line, name: line.name.trim() });
    if (
      await commit(
        { ...plan, book: { ...plan.book, lines } },
        remove ? 'Dépense supprimée' : exists ? 'Dépense mise à jour' : 'Dépense ajoutée',
      )
    )
      close();
  }
  function accept(q: Quote) {
    patch({
      quotes: line.quotes.map((x) => ({ ...x, accepted: q.id === x.id })),
      quoted: q.amount,
      stage: 'Réservé',
    });
  }
  function storeQuote() {
    if (!quote) return;
    patch({
      quotes: updateList(line.quotes, quote),
      quoted: quote.accepted ? quote.amount : (line.quoted ?? quote.amount),
      stage: ['À estimer', 'Devis demandé'].includes(line.stage) ? 'Devis reçu' : line.stage,
    });
    editQuote(undefined);
  }
  function storePayment() {
    if (!payment) return;
    const payments = updateList(line.payments, payment);
    patch({ payments, stage: payment.state === 'Payé' && line.stage !== 'Annulé' ? 'Réservé' : line.stage });
    editPay(undefined);
  }
  const history = plan.book.journal.filter((h) => h.entity === item.id);
  return (
    <>
      <Drawer
        title={exists ? item.name : 'Ajouter une dépense'}
        close={close}
        saving={saving || busy}
        error={error || message}
        save={() => void save()}
        remove={
          exists && !paid(line) && !item.payments.some((p) => p.state === 'Payé')
            ? () => void save(true)
            : undefined
        }
        primary={exists ? 'Enregistrer' : 'Ajouter'}
      >
        <Tabs names={['Détail', 'Devis', 'Paiements', 'Documents', 'Historique']} active={tab} select={select} />
        <div className="form-body">
          <div className="m-counters">
            <span>
              Engagé<b>{cash(engaged(line))}</b>
            </span>
            <span>
              Payé<b>{cash(paid(line))}</b>
            </span>
            <span>
              Reste à payer<b>{cash(due(line))}</b>
            </span>
          </div>
          {tab === 0 && (
            <>
              <Field label="Nom de la dépense" required value={line.name} onChange={(name) => patch({ name })} />
              <div className="form-cols">
                <Choices
                  label="Catégorie"
                  choices={plan.book.categories}
                  value={line.category}
                  onChange={(category) => patch({ category })}
                />
                <Choices
                  label="Prestataire"
                  choices={plan.providers}
                  empty="Non attribué"
                  value={line.provider}
                  onChange={(provider) => patch({ provider })}
                />
              </div>
              <div className="form-cols">
                <Choices
                  label="Statut du dossier"
                  choices={stages}
                  value={line.stage}
                  onChange={(stage) => patch({ stage })}
                />
                <Field label="Responsable du suivi" value={line.owner} onChange={(owner) => patch({ owner })} />
              </div>
              <div className="m-amounts">
                <Amount
                  label={`Estimé (${currency})`}
                  value={line.estimate}
                  onChange={(estimate) => patch({ estimate })}
                />
                <Amount
                  label="Devis"
                  value={line.quoted}
                  onChange={(quoted) =>
                    patch({
                      quoted,
                      quotes: line.quotes.map((q) => ({ ...q, accepted: q.accepted && q.amount === quoted })),
                    })
                  }
                />
                <Amount label="Final" value={line.final} onChange={(final) => patch({ final })} />
              </div>
              <p className="form-note">
                Le statut « Réservé » engage le montant final, à défaut celui du devis ou de l’estimation. Le
                statut payé est calculé à partir des règlements.
              </p>
              <div className="form-cols">
                <Field
                  label="Date de la dépense"
                  type="date"
                  value={line.date}
                  onChange={(date) => patch({ date })}
                />
                <Choices
                  label="Moment lié"
                  empty="Sans moment"
                  choices={plan.moments.filter(
                    (m) => m.id === item.momentId || !plan.book.lines.some((l) => l.momentId === m.id),
                  )}
                  value={line.momentId}
                  onChange={(momentId) => {
                    const m = plan.moments.find((v) => v.id === momentId);
                    patch({
                      momentId,
                      ...(m
                        ? {
                            name: line.name || m.name,
                            provider: m.provider || line.provider,
                            date: isoAt(plan.date, m.day),
                          }
                        : {}),
                    });
                  }}
                />
              </div>
              <Field
                label="Notes internes"
                type="area"
                value={line.notes}
                onChange={(notes) => patch({ notes })}
              />
            </>
          )}
          {tab === 1 && (
            <>
              <div className="m-head">
                <b>Comparer les devis</b>
                <button
                  type="button"
                  className="btn slim"
                  onClick={() =>
                    editQuote({
                      id: newId(),
                      name: '',
                      amount: 0,
                      included: '',
                      excluded: '',
                      terms: '',
                      valid: '',
                      accepted: false,
                    })
                  }
                >
                  <Plus size={16} />
                  Ajouter un devis
                </button>
              </div>
              {!line.quotes.length && (
                <p className="form-note">Ajoutez les offres reçues pour les comparer et en retenir une.</p>
              )}
              <div className="quote-grid">
                {line.quotes.map((q) => (
                  <section key={q.id} className={'m-card' + (q.accepted ? ' selected' : '')}>
                    <div className="m-head">
                      <b>{q.name}</b>
                      <IconButton label="Modifier le devis" onClick={() => editQuote(q)}>
                        <Pencil size={15} />
                      </IconButton>
                    </div>
                    <strong>{cash(q.amount)}</strong>
                    <dl>
                      <dt>Inclus</dt>
                      <dd>{q.included || '—'}</dd>
                      <dt>Exclusions</dt>
                      <dd>{q.excluded || '—'}</dd>
                      <dt>Conditions de paiement</dt>
                      <dd>{q.terms || '—'}</dd>
                      <dt>Valable jusqu’au</dt>
                      <dd>{fmtDate(q.valid)}</dd>
                    </dl>
                    <button
                      type="button"
                      className="btn slim"
                      disabled={q.accepted || (!!q.valid && q.valid < today())}
                      onClick={() => accept(q)}
                    >
                      {q.accepted
                        ? 'Devis accepté'
                        : q.valid && q.valid < today()
                          ? 'Offre expirée'
                          : 'Accepter ce devis'}
                    </button>
                  </section>
                ))}
              </div>
            </>
          )}
          {tab === 2 && (
            <>
              <div className="m-head">
                <b>Échéancier</b>
                <button className="btn slim" type="button" onClick={() => editPay(newPayment(line))}>
                  <Plus size={16} />
                  Ajouter un paiement
                </button>
              </div>
              {scheduled + paid(line) > amount(line) && (
                <p className="form-warning">Le cumul des échéances dépasse la dépense.</p>
              )}
              {[...line.payments]
                .sort((a, b) => a.due.localeCompare(b.due))
                .map((p) => (
                  <button key={p.id} className="m-ledger-row" type="button" onClick={() => editPay(p)}>
                    <span>
                      <b>
                        {p.kind} · {cash(p.amount)}
                      </b>
                      <small>
                        {p.actual ? 'Réglé le ' + fmtDate(p.actual) : 'Prévu le ' + fmtDate(p.due)}
                        {p.method && ' · ' + p.method}
                      </small>
                      {p.reference && <small>{p.reference}</small>}
                    </span>
                    <Pill ok={p.state === 'Payé'} warn={paymentStatus(p) === 'En retard'}>
                      {paymentStatus(p)}
                    </Pill>
                    <ChevronRight size={15} />
                  </button>
                ))}
              <p className="form-note">
                Suivi uniquement : aucun débit n’est déclenché. Validez les modifications avec «{' '}
                {exists ? 'Enregistrer' : 'Ajouter'} ».
              </p>
            </>
          )}
          {tab === 3 && (
            <Files plan={plan} files={line.docs} setFiles={(docs) => patch({ docs })} setBusy={setBusy} />
          )}
          {tab === 4 && <History entries={history} />}
        </div>
      </Drawer>
      {quote && (
        <Drawer
          title="Devis"
          close={() => editQuote(undefined)}
          save={storeQuote}
          primary="Appliquer"
          disabled={!quote.name.trim() || !quote.amount}
          remove={
            line.quotes.some((q) => q.id === quote.id)
              ? () => {
                  patch({
                    quotes: line.quotes.filter((q) => q.id !== quote.id),
                    ...(quote.accepted ? { quoted: null, stage: 'Devis reçu' } : {}),
                  });
                  editQuote(undefined);
                }
              : undefined
          }
        >
          <div className="form-body">
            <Field
              label="Offre ou prestataire"
              value={quote.name}
              onChange={(name) => editQuote({ ...quote, name })}
              required
            />
            <div className="form-cols">
              <Amount
                label={`Montant (${currency})`}
                required
                value={quote.amount || null}
                onChange={(amount) => editQuote({ ...quote, amount: amount || 0 })}
              />
              <Field
                label="Valable jusqu’au"
                type="date"
                value={quote.valid}
                onChange={(valid) => editQuote({ ...quote, valid })}
              />
            </div>
            <Field
              type="area"
              label="Prestations incluses"
              value={quote.included}
              onChange={(included) => editQuote({ ...quote, included })}
            />
            <Field
              type="area"
              label="Exclusions"
              value={quote.excluded}
              onChange={(excluded) => editQuote({ ...quote, excluded })}
            />
            <Field
              type="area"
              label="Conditions de paiement"
              value={quote.terms}
              onChange={(terms) => editQuote({ ...quote, terms })}
            />
          </div>
        </Drawer>
      )}
      {payment && (
        <Drawer
          title="Paiement et échéance"
          close={() => editPay(undefined)}
          save={storePayment}
          primary="Appliquer"
          disabled={!payment.amount || !payment.due || (payment.state === 'Payé' && !payment.actual)}
          remove={
            line.payments.some((p) => p.id === payment.id)
              ? () => {
                  patch({ payments: line.payments.filter((p) => p.id !== payment.id) });
                  editPay(undefined);
                }
              : undefined
          }
        >
          <div className="form-body">
            <div className="form-cols">
              <Choices
                label="Type"
                choices={paymentKinds}
                value={payment.kind}
                onChange={(kind) => editPay({ ...payment, kind })}
              />
              <Amount
                label={`Montant (${currency})`}
                value={payment.amount || null}
                required
                onChange={(amount) => editPay({ ...payment, amount: amount || 0 })}
              />
            </div>
            <div className="form-cols">
              <Field
                required
                type="date"
                label="Date prévue"
                value={payment.due}
                onChange={(due) => editPay({ ...payment, due })}
              />
              <Field
                disabled={payment.state !== 'Payé'}
                required={payment.state === 'Payé'}
                type="date"
                label="Date effective"
                value={payment.actual}
                onChange={(actual) => editPay({ ...payment, actual })}
              />
            </div>
            <div className="form-cols">
              <Choices
                label="Statut"
                choices={paymentStates}
                value={payment.state}
                onChange={(state) =>
                  editPay({ ...payment, state, actual: state === 'Payé' ? payment.actual || today() : '' })
                }
              />
              <Field
                label="Moyen de paiement"
                max={80}
                value={payment.method}
                onChange={(method) => editPay({ ...payment, method })}
              />
            </div>
            <Field
              type="area"
              label="Référence ou note"
              value={payment.reference}
              max={500}
              onChange={(reference) => editPay({ ...payment, reference })}
            />
            <p className="form-note">Cet enregistrement n’effectue aucun paiement.</p>
          </div>
        </Drawer>
      )}
    </>
  );
}
export function BudgetForm({ plan, close, error, commit, saving }: EditorProps) {
  const [budget, setBudget] = useState<number | null>(plan.budget);
  const [currency, choose] = useState(plan.book.currency);
  return (
    <Drawer
      title="Modifier le budget"
      close={close}
      error={error}
      saving={saving}
      disabled={budget === null}
      save={async () => {
        if (await commit({ ...plan, budget: budget || 0, book: { ...plan.book, currency } }, 'Budget modifié'))
          close();
      }}
    >
      <div className="form-body">
        <Amount label="Budget total prévu" value={budget} required onChange={setBudget} />
        <Choices
          label="Devise de l’événement"
          choices={Intl.supportedValuesOf('currency')}
          value={currency}
          onChange={choose}
        />
        <p className="form-note">La devise s’applique à tous les montants, sans conversion de taux de change.</p>
      </div>
    </Drawer>
  );
}
export function Budget(props: Controls) {
  const { plan, open, commit, saving } = props;
  const { categories, lines, currency } = plan.book;
  const [category, choose] = useState('');
  const [status, setStatus] = useState('');
  const [owner, setOwner] = useState('');
  const [from, start] = useState('');
  const [to, end] = useState('');
  const [query, search] = useState('');
  const [filters, show] = useState(false);
  const [group, edit] = useState<Category>();
  const [history, journal] = useState(false);
  const [upcoming, up] = useState(false);
  const [error, alert] = useState('');
  const cash = (v: number | null) => money(v, currency);
  const activeCategory = categories.find((c) => c.id === category);
  const rows = lines.filter((l) => {
    if (
      (category && l.category !== category) ||
      (status && stateOf(l) !== status) ||
      (owner && owner !== l.owner) ||
      (upcoming && !ticks(l).length)
    )
      return false;
    if (
      (from || to) &&
      ![l.date, ...l.payments.flatMap((p) => [p.actual, p.due])].some(
        (d) => d && (!from || d >= from) && (!to || d <= to),
      )
    )
      return false;
    return normalize(`${l.name} ${providerOf(plan, l.provider)?.name || ''}`).includes(normalize(query));
  });
  const total = totals(rows);
  const limit = activeCategory?.cap ?? plan.budget;
  const delta = round(limit - total.actual);
  const progress = limit ? Math.round((total.paid * 100) / limit) : 0;
  const late = total.open.filter((p) => paymentStatus(p) === 'En retard').length;
  const ratio = (n: number) => (limit ? Math.min(100, (n * 100) / limit) : n ? 100 : 0);
  function detail(l: Line, section = 0) {
    open({ kind: 'expense', value: l, section });
  }
  const alerts: Warning[] = [];
  const all = totals(lines);
  if (Math.max(all.engaged, all.actual, all.estimate) > plan.budget)
    alerts.push({ id: 'total', message: 'Dépassement du budget prévu', go: () => open({ kind: 'budget' }) });
  function reset() {
    choose('');
    setStatus('');
    setOwner('');
    start('');
    end('');
    search('');
    up(false);
  }
  for (const c of categories) {
    const sums = totals(lines.filter((l) => l.category === c.id));
    if (c.cap !== null && Math.max(sums.engaged, sums.actual, sums.estimate) > c.cap)
      alerts.push({
        id: c.id,
        message: `${c.name} · plafond dépassé`,
        go: () => {
          reset();
          choose(c.id);
        },
      });
  }
  for (const l of rows.filter((l) => l.stage !== 'Annulé')) {
    if (l.estimate === null)
      alerts.push({ id: l.id, message: `${l.name} · estimation manquante`, owner: l.owner, go: () => detail(l) });
    for (const q of l.quotes)
      if (!q.accepted && soon(q.valid, 14))
        alerts.push({
          id: q.id,
          owner: l.owner,
          message: `${q.name} · devis ${q.valid < today() ? 'expiré' : 'à confirmer'} le ${fmtDate(q.valid)}`,
          go: () => detail(l, 1),
        });
    for (const p of ticks(l))
      if (soon(p.due) || p.state === 'En retard')
        alerts.push({
          id: p.id,
          owner: l.owner,
          message: `${l.name} · ${cash(p.amount)} ${paymentStatus(p) === 'En retard' ? 'en retard' : 'à payer'} · ${fmtDate(p.due)}`,
          go: () => detail(l, 2),
        });
  }
  function exportRows() {
    csv('Budget - ' + plan.title, [
      [
        'Dépense',
        'Catégorie',
        'Prestataire',
        'Responsable',
        'Statut',
        'Devise',
        'Estimation',
        'Devis',
        'Final',
        'Engagé',
        'Payé',
        'Reste à payer',
        'Date',
        'Échéances',
      ],
      ...rows.map((l) => [
        l.name,
        categoryName(plan, l.category),
        providerOf(plan, l.provider)?.name || '',
        l.owner,
        stateOf(l),
        currency,
        l.estimate,
        l.quoted,
        l.final,
        engaged(l),
        paid(l),
        due(l),
        l.date,
        l.payments.map((p) => `${p.kind} ${p.amount} · ${paymentStatus(p)} · ${p.due} ${p.actual}`).join(' | '),
      ]),
      ['TOTAL', '', '', '', '', currency, total.estimate, '', total.actual, total.engaged, total.paid, total.due],
      ['Prévu', limit, 'Écart', delta, 'Échéances ouvertes', total.open.length, 'En retard', late],
    ]);
  }
  async function saveGroup(remove = false) {
    if (!group) return;
    const next = remove
      ? categories.filter((c) => c.id !== group.id)
      : updateList(categories, { ...group, name: group.name.trim() });
    if (next.some((c, i) => next.findIndex((o) => normalize(o.name) === normalize(c.name)) !== i)) {
      alert('Ce nom est déjà utilisé.');
      return;
    }
    if (await commit({ ...plan, book: { ...plan.book, categories: next } }, 'Catégories enregistrées')) {
      edit(undefined);
      if (remove) choose('');
    } else alert('Enregistrement impossible, réessayez.');
  }
  const filtered = !!(category || status || owner || from || to || query || upcoming);
  return (
    <section className="secondary manage budget-screen">
      <div className="section-title">
        <h2>Budget</h2>
        <div className="m-tools">
          <IconButton label="Historique du budget" onClick={() => journal(true)}>
            <ClockHistory size={18} />
          </IconButton>
          <button className="btn" onClick={exportRows}>
            <Download size={16} />
            Exporter CSV
          </button>
          <button className="btn primary" onClick={() => detail(newLine(plan, '', category))}>
            <Plus size={16} />
            Ajouter une dépense
          </button>
        </div>
      </div>
      <div className="panel finance-cards">
        <div className="m-metrics">
          <button
            onClick={() => (activeCategory?.cap != null ? edit(activeCategory) : open({ kind: 'budget' }))}
            title={activeCategory?.cap != null ? 'Modifier le plafond' : 'Modifier le budget et la devise'}
          >
            <span>
              {activeCategory?.cap != null ? 'Plafond de catégorie' : 'Budget prévu'} <Pencil size={14} />
            </span>
            <strong>{cash(limit)}</strong>
          </button>
          <div>
            <span>Engagé</span>
            <strong>{cash(total.engaged)}</strong>
          </div>
          <div>
            <span>Déjà payé</span>
            <strong>{cash(total.paid)}</strong>
          </div>
          <div>
            <span>Reste à payer</span>
            <strong>{cash(total.due)}</strong>
          </div>
          <div title="Budget prévu moins montants finaux ou, à défaut, engagés">
            <span>Écart au budget</span>
            <strong className={delta < 0 ? 'red' : ''}>{cash(delta)}</strong>
          </div>
          <button onClick={() => up(!upcoming)} aria-pressed={upcoming}>
            <span>Échéances à venir</span>
            <strong>
              {total.open.length - late} <small className={late ? 'red' : ''}>{late} en retard</small>
            </strong>
          </button>
        </div>
        <div className="m-consumption">
          <div>
            <i style={{ width: ratio(total.engaged) + '%' }} />
            <b style={{ width: ratio(total.paid) + '%' }} />
          </div>
          <span>
            {progress} % payé · {limit ? Math.round((total.engaged * 100) / limit) : 0} % engagé
          </span>
        </div>
      </div>
      <Alerts {...props} alerts={alerts} />
      <div className="budget-layout">
        <aside className="panel categories">
          <div className="m-head">
            <h3>Catégories</h3>
            <IconButton
              label="Ajouter une catégorie"
              onClick={() => {
                alert('');
                edit({ id: newId(), name: '', cap: null });
              }}
            >
              <Plus size={18} />
            </IconButton>
          </div>
          <button className="all-categories" aria-pressed={!category} onClick={() => choose('')}>
            Toutes les catégories
          </button>
          {categories.map((c) => {
            const n = lineTotal(
              lines.filter((l) => l.category === c.id),
              engaged,
            );
            return (
              <div className="cat" key={c.id} data-active={category === c.id}>
                <button onClick={() => choose(c.id)}>
                  <span>{c.name}</span>
                  <small className={c.cap !== null && n > c.cap ? 'red' : ''}>
                    {cash(n)}
                    {c.cap !== null ? ' / ' + cash(c.cap) : ''}
                  </small>
                </button>
                <IconButton
                  label={'Modifier ' + c.name}
                  onClick={() => {
                    alert('');
                    edit(c);
                  }}
                >
                  <Pencil size={14} />
                </IconButton>
              </div>
            );
          })}
        </aside>
        <section className="panel ledger">
          <div className="panel-heading">
            <h3>Dépenses · {rows.length}</h3>
            <div className="m-tools">
              <div className="search-wrap">
                <Search size={16} />
                <input
                  type="search"
                  placeholder="Dépense ou prestataire"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
              </div>
              <button className="btn slim" aria-pressed={filters} onClick={() => show(!filters)}>
                <SlidersHorizontal size={15} />
                Filtres
              </button>
            </div>
          </div>
          {filters && (
            <div className="form-body m-filters">
              <Choices label="Catégorie" choices={categories} value={category} onChange={choose} empty="Toutes" />
              <Choices
                label="Statut"
                choices={[...stages, 'Partiellement payé', 'Payé']}
                empty="Tous"
                value={status}
                onChange={setStatus}
              />
              <Choices
                label="Responsable"
                choices={Array.from(new Set(lines.map((l) => l.owner).filter(Boolean)))}
                value={owner}
                onChange={setOwner}
                empty="Tous"
              />
              <Field label="Du" type="date" value={from} onChange={start} />
              <Field label="Au" type="date" value={to} onChange={end} />
            </div>
          )}
          {filtered && (
            <div className="m-filter-summary">
              {activeCategory?.name || 'Sélection'} · {upcoming ? 'Échéances ouvertes' : 'Totaux filtrés'}
              <button onClick={reset}>Réinitialiser</button>
            </div>
          )}
          <div className="line-grid line-head">
            <span>Nom et catégorie</span>
            <span>Estimé</span>
            <span>Engagé</span>
            <span>Payé</span>
            <span>État</span>
          </div>
          {rows.map((l) => (
            <button key={l.id} className="line-grid" onClick={() => detail(l)}>
              <span>
                <b>{l.name}</b>
                <small>
                  {categoryName(plan, l.category)}
                  {l.provider ? ' · ' + providerOf(plan, l.provider)?.name : ''}
                </small>
              </span>
              <span data-label="Estimé">{cash(l.estimate)}</span>
              <span data-label="Engagé">{cash(engaged(l))}</span>
              <span data-label="Payé">{cash(paid(l))}</span>
              <Pill ok={stateOf(l) === 'Payé'} warn={ticks(l).some((p) => paymentStatus(p) === 'En retard')}>
                {stateOf(l)}
              </Pill>
            </button>
          ))}
          {!rows.length && <Empty>Aucune dépense dans cette sélection.</Empty>}
        </section>
      </div>
      {group && (
        <Drawer
          title="Catégorie budgétaire"
          saving={saving}
          error={error}
          close={() => edit(undefined)}
          save={() => void saveGroup()}
          disabled={!group.name.trim()}
          remove={
            categories.length > 1 &&
            categories.some((c) => c.id === group.id) &&
            !lines.some((l) => l.category === group.id)
              ? () => void saveGroup(true)
              : undefined
          }
        >
          <div className="form-body">
            <Field
              required
              label="Nom"
              max={70}
              value={group.name}
              onChange={(name) => edit({ ...group, name })}
            />
            <Amount
              label={`Plafond prévu (${currency})`}
              value={group.cap}
              onChange={(cap) => edit({ ...group, cap })}
            />
            <p className="form-note">
              Laissez le plafond vide pour ne pas appliquer de limite. Seules les catégories sans dépense peuvent
              être supprimées.
            </p>
          </div>
        </Drawer>
      )}
      {history && (
        <Drawer title="Historique du budget" close={() => journal(false)}>
          <div className="form-body">
            <History
              entries={plan.book.journal.filter(
                (h) => h.entity === 'budget' || lines.some((l) => l.id === h.entity),
              )}
            />
          </div>
        </Drawer>
      )}
    </section>
  );
}
