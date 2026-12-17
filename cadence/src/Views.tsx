import { useState } from 'react';
import {
  ArrowUpRight,
  CalendarDays,
  ChevronRight,
  ListChecks,
  Mail,
  Pencil,
  Phone,
  Plus,
  Search,
  UsersRound,
} from 'lucide-react';
import type { Controls, Plan } from './model';
import {
  dayName,
  daysOf,
  displayDate,
  isoAt,
  newId,
  plural,
  providerOf,
  range,
  sortTime,
  trackOf,
  updateList,
} from './model';
import { Avatar, Empty, IconButton } from './ui';
import { Directory, ProviderAlerts } from './ProviderDetails';
import { Pill, Tabs } from './ManagementUI';
import { incidentName, money, normalize, totals, when } from './management';
import { dayMeta } from './offline';

export function Providers(props: Controls & { showSchedule: (id: string) => void; preview?: boolean }) {
  const { plan, open, showSchedule, preview = false } = props;
  const [directory, show] = useState(0);
  const [query, search] = useState('');
  const pack = preview ? null : dayMeta(plan.id);
  const providers = plan.providers.filter(
    (p) =>
      normalize(`${p.name} ${p.role} ${p.contact || ''} ${p.phone} ${p.email}`).includes(normalize(query)) ||
      (!!query.trim() &&
        /^[\d +.-]+$/.test(query) &&
        p.phone.replace(/\D/g, '').includes(query.replace(/\D/g, ''))),
  );
  return (
    <section className="secondary manage providers-screen">
      <div className="section-title">
        <h2>
          Prestataires <small>{plan.providers.length}</small>
        </h2>
        <button className="btn ml-auto" onClick={() => open({ kind: 'site' })}>
          Accès et contacts
        </button>
        <button
          className="btn primary"
          onClick={() =>
            open({
              kind: 'provider',
              value: { id: newId(), name: '', email: '', phone: '', avatar: '', role: '' },
            })
          }
        >
          <Plus size={18} />
          Ajouter<span className="hidden sm:inline">un prestataire</span>
        </button>
      </div>
      <div className="m-head vendor-toolbar">
        <Tabs names={['Prestataires', 'Annuaire du jour J']} active={directory} select={show} />
        <div className="search-wrap">
          <Search size={16} />
          <input
            type="search"
            placeholder="Nom, catégorie ou téléphone"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </div>
      </div>
      {!directory && <ProviderAlerts {...props} />}
      {!!directory && (
        <p className="form-note mb-4">
          {pack &&
          !pack.pending &&
          pack.sections.includes('Annuaire') &&
          Number(pack.version.split(':')[0]) === plan.revision
            ? `Consignes synchronisées sur cet appareil le ${when(pack.synced)}.`
            : 'Avant le départ, préparez ou actualisez le pack hors-ligne pour disposer des dernières consignes.'}
        </p>
      )}
      {!providers.length ? (
        <Empty icon={<UsersRound />}>
          {query
            ? 'Aucun prestataire trouvé.'
            : 'Ajoutez vos prestataires pour les affecter aux moments du planning.'}
        </Empty>
      ) : directory ? (
        <Directory {...props} providers={providers} />
      ) : (
        <div className="people-grid">
          {providers.map((p) => {
            const items = plan.moments.filter((m) => m.provider === p.id);
            const total = totals(plan.book.lines.filter((l) => l.provider === p.id));
            const payment = () => open({ kind: 'provider', value: p, section: 1 });
            return (
              <article className="person-card" key={p.id}>
                <div className="flex items-center gap-3">
                  <button className="vendor-link" onClick={() => open({ kind: 'provider', value: p })}>
                    <Avatar person={p} size={76} />
                    <span className="min-w-0">
                      <b>{p.name}</b>
                      <small>{p.role}</small>
                      <Pill ok={p.status === 'Confirmé'}>{p.status || 'À contacter'}</Pill>
                    </span>
                  </button>
                  <IconButton
                    className="ml-auto"
                    label={`Modifier ${p.name}`}
                    onClick={() => open({ kind: 'provider', value: p })}
                  >
                    <Pencil size={16} />
                  </IconButton>
                </div>
                <button className="vendor-op" onClick={() => open({ kind: 'provider', value: p, section: 2 })}>
                  <span>Jour J{p.arrival ? ' · ' + p.arrival : ''}</span>
                  <b>{incidentName(p)}</b>
                  <ChevronRight size={14} />
                </button>
                <div className="contacts">
                  {p.email && (
                    <a href={'mailto:' + p.email}>
                      <Mail />
                      {p.email}
                    </a>
                  )}
                  {p.phone && (
                    <a href={'tel:' + p.phone}>
                      <Phone />
                      {p.phone}
                    </a>
                  )}
                  {!p.email && !p.phone && (
                    <button onClick={() => open({ kind: 'provider', value: p })}>
                      <Plus />
                      Ajouter des coordonnées
                    </button>
                  )}
                </div>
                <div className="person-bottom">
                  <button className="inline-action" disabled={!items.length} onClick={() => showSchedule(p.id)}>
                    <CalendarDays size={16} />
                    {plural(items.length, 'moment')}
                    {!!items.length && <ArrowUpRight size={14} />}
                  </button>
                  <div className="provider-payment">
                    <span className="provider-amount">
                      <b>{money(total.engaged, plan.book.currency)}</b>
                      {total.due > 0 && <small>Reste {money(total.due, plan.book.currency)}</small>}
                    </span>
                    <button
                      className={total.due ? 'btn primary' : total.engaged ? 'btn settled' : 'btn'}
                      onClick={payment}
                    >
                      {total.due ? 'Échéances' : total.engaged ? 'Réglé' : 'Budget'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
export function Tasks({ plan, open, commit, saving }: Controls) {
  const [hide, setHide] = useState(false);
  const done = plan.tasks.filter((t) => t.done).length;
  const rows = plan.tasks.filter((t) => !t.done || !hide).sort((a, b) => a.day - b.day);
  return (
    <section className="secondary">
      <div className="section-title">
        <h2>
          Tâches{' '}
          <small>
            {done}/{plan.tasks.length}
          </small>
        </h2>
        <button
          className="btn primary"
          onClick={() =>
            open({ kind: 'task', value: { name: '', id: newId(), done: false, day: 0, provider: '' } })
          }
        >
          <Plus size={18} />
          Ajouter une tâche
        </button>
      </div>
      <div className="panel">
        <div className="panel-heading">
          <div className="task-progress">
            <b>{plan.tasks.length ? Math.round((100 * done) / plan.tasks.length) : 0} %</b>
            <div>
              <i style={{ width: (plan.tasks.length ? (100 * done) / plan.tasks.length : 0) + '%' }} />
            </div>
          </div>
          <label className="check-label">
            <input type="checkbox" checked={hide} onChange={(e) => setHide(e.target.checked)} />
            Masquer les tâches terminées
          </label>
        </div>
        {!rows.length && (
          <Empty icon={<ListChecks />}>
            {hide ? 'Tout est à jour !' : 'Ajoutez votre première tâche pour préparer cet événement.'}
          </Empty>
        )}
        {rows.map((t) => {
          const person = providerOf(plan, t.provider);
          return (
            <div className={'task-row' + (t.done ? ' completed' : '')} key={t.id}>
              <input
                type="checkbox"
                disabled={saving}
                checked={t.done}
                aria-label={t.name}
                onChange={(e) =>
                  void commit(
                    { ...plan, tasks: updateList(plan.tasks, { ...t, done: e.target.checked }) },
                    t.done ? 'Tâche à faire' : 'Tâche terminée',
                  )
                }
              />
              <button onClick={() => open({ kind: 'task', value: t })}>
                <b>
                  {t.name}
                  {t.priority && <Pill warn>Prioritaire</Pill>}
                </b>
                <span>
                  {person && (
                    <>
                      <Avatar person={person} />
                      {person.name}
                    </>
                  )}
                </span>
                <span>
                  <CalendarDays size={15} />
                  {displayDate(isoAt(plan.date, t.day), 'short')}
                </span>
                <ChevronRight size={17} />
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
export function Printable({ plan }: { plan: Plan }) {
  const days = daysOf(plan);
  return (
    <section className="printout">
      <h1>{plan.title}</h1>
      <p>
        {displayDate(plan.date)} · {plan.venue} · {plural(plan.guests, 'invité')}
      </p>
      {days.map((d) => (
        <div key={d}>
          <h2>
            {dayName(d)} — {displayDate(isoAt(plan.date, d))}
          </h2>
          {plan.moments
            .filter((m) => m.day === d)
            .sort(sortTime)
            .map((m) => (
              <div className="print-row" key={m.id}>
                <strong>
                  {range(m)} {m.end >= 1440 && '(+1)'}
                </strong>
                <span>
                  <b>{m.name}</b>
                  <br />
                  {trackOf(plan, m.track).name}
                </span>
                <span>{m.place || plan.venue}</span>
                <span>{providerOf(plan, m.provider)?.name}</span>
              </div>
            ))}
        </div>
      ))}
    </section>
  );
}
