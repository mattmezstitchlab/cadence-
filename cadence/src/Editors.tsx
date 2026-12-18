import { useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookOpen,
  CalendarDays,
  Check,
  ChevronRight,
  Clock3,
  Copy,
  FileDown,
  Heart,
  Link2,
  Link2Off,
  LoaderCircle,
  MapPin,
  Music2,
  Plus,
  Printer,
  Search,
  TriangleAlert,
} from 'lucide-react';
import type { Controls, Format, Modal, Moment, Plan, Preset, Task, Track } from './model';
import { ExpenseForm, BudgetForm } from './Budget';
import { ProviderForm, SiteForm } from './ProviderDetails';
import { AccessForm } from './Access';
import { money, engaged, newLine, type SiteConfig } from './management';
import {
  conflictsOf,
  dayDiff,
  dayName,
  displayDate,
  downloadSchedule,
  draftPlan,
  duration,
  isoAt,
  minutes,
  newId,
  overlaps,
  plural,
  providerOf,
  range,
  shifted,
  time,
  trackOf,
  updateList,
} from './model';
import { Avatar, ConfirmDelete, Dialog, Empty, MiniTime, SymbolIcon, TrackIcon, TrackStyle } from './ui';
import { useMusic } from './music';
import type { TemplateSelection } from './OneGallery';
import { defaultSite } from '../server/site.js';
import { eventModel } from '../server/model-templates.js';

export type EditorProps = Controls & {
  modal: Modal;
  formats: Format[];
  reusableProviders?: { name: string; role: string; email: string; phone: string; website: string }[];
  initialFormatId?: string;
  templateSelection?: TemplateSelection;
  siteLinked?:boolean;
  close: () => void;
  create: (p: Plan) => Promise<boolean>;
  remove: () => Promise<boolean>;
  error: string;
  onMoment: (m: Moment) => void;
};
type Common = Pick<EditorProps, 'saving' | 'close' | 'error'>;
function Actions({
  saving,
  close,
  submit,
  children,
  disabled = false,
}: Common & { submit: string; children?: ReactNode; disabled?: boolean }) {
  return (
    <div className="dialog-actions">
      <div className="flex flex-1 items-center gap-1.5">{children}</div>
      <button type="button" className="btn subtle" disabled={saving} onClick={close}>
        Annuler
      </button>
      <button className="btn primary" type="submit" disabled={saving || disabled}>
        {saving && <LoaderCircle className="spin" size={16} />}
        {submit}
      </button>
    </div>
  );
}
function SelectPerson({ plan, value, onChange }: { plan: Plan; value: string; onChange: (s: string) => void }) {
  return (
    <label>
      Prestataire
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Non attribué</option>
        {plan.providers.map((p) => (
          <option value={p.id} key={p.id}>
            {p.name}
            {p.role ? ` · ${p.role}` : ''}
          </option>
        ))}
      </select>
    </label>
  );
}
function prevent(e: FormEvent) {
  e.preventDefault();
}
function MomentForm(props: EditorProps & { item: Moment; startInLibrary?: boolean }) {
  const { plan, item, formats, readOnly, commit, saving, close, error, onMoment, open } = props;
  const music = useMusic();
  const songs = music?.byMoment.get(item.id);
  const [name, setName] = useState(item.name);
  const [start, setStart] = useState(time(item.start));
  const [end, setEnd] = useState(time(item.end));
  const [track, setTrack] = useState(item.track);
  const [date, setDate] = useState(isoAt(plan.date, item.day));
  const [person, setPerson] = useState(item.provider);
  const [price, setPrice] = useState(item.cost ? String(item.cost) : '');
  const [paid, setPaid] = useState(item.paid);
  const [notes, setNotes] = useState(item.notes);
  const [instructions, setInstructions] = useState(item.instructions || '');
  const expense = plan.book?.lines.find((l) => l.momentId === item.id);
  const [place, setPlace] = useState(item.place);
  const [ripple, setRipple] = useState(false);
  const [library, setLibrary] = useState(!!props.startInLibrary);
  const [query, setQuery] = useState('');
  const exists = plan.moments.some((m) => m.id === item.id);
  const format = formats.find((f) => f.id === plan.format_id)!;
  const a = minutes(start);
  const b = minutes(end) + (minutes(end) < a ? 1440 : 0);
  const day = dayDiff(plan.date, date);
  const value = {
    ...item,
    name: name.trim(),
    day,
    start: a,
    end: b,
    track,
    provider: person,
    cost: Number(price),
    paid: !!Number(price) && paid,
    place: place.trim(),
    notes: notes.trim(),
    instructions: instructions.trim(),
  };
  const delta = b - item.end;
  const later =
    exists && day === item.day && delta
      ? plan.moments.filter((m) => m.day === item.day && m.start >= item.end && m.id !== item.id)
      : [];
  const withShift =
    ripple && later.length ? plan.moments.map((m) => (later.includes(m) ? shifted(m, delta) : m)) : plan.moments;
  const clash = withShift.find((m) => overlaps(value, m));
  const vendor = providerOf(plan, person);
  async function save(e: FormEvent) {
    prevent(e);
    if (!name.trim() || !start || !end || b <= a || !date) return;
    if (
      await commit(
        { ...plan, moments: updateList(withShift, value) },
        exists ? 'Moment modifié' : 'Moment ajouté',
      )
    ) {
      onMoment(value);
      close();
    }
  }
  async function removeMoment() {
    if (await commit({ ...plan, moments: plan.moments.filter((m) => m.id !== item.id) }, 'Moment supprimé'))
      close();
  }
  function choose(p: Preset) {
    setName(p.name);
    setTrack(trackOf(plan, p.track).id);
    setStart(time(p.start));
    setEnd(time(p.end));
    setLibrary(false);
  }
  const badge = <TrackIcon track={trackOf(plan, track)} />;
  if (readOnly)
    return (
      <Dialog title={item.name} close={close} badge={badge}>
        <div className="readonly-details">
          <p>
            <CalendarDays />
            {displayDate(date)}
          </p>
          <p>
            <Clock3 />
            {range(item)} · {duration(b - a)}
          </p>
          <p>
            <MapPin />
            {place || plan.venue || 'Lieu à définir'}
          </p>
          {vendor && (
            <p>
              <Avatar person={vendor} />
              {vendor.name}
            </p>
          )}
        </div>
      </Dialog>
    );
  if (library) {
    const options = format.library.filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()));
    return (
      <Dialog
        title="Bibliothèque de moments"
        close={close}
        description={'Suggestions pour votre événement · ' + format.name}
      >
        <div className="library-wrap">
          <div className="search-wrap">
            <Search size={17} />
            <input
              type="search"
              autoFocus
              placeholder="Rechercher un moment"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="library-list">
            {options.map((p, i) => (
              <button key={i} onClick={() => choose(p)}>
                <span className="flex-1 text-left">
                  {p.name}
                  <small>
                    {trackOf(plan, p.track).name} · {duration(p.end - p.start)}
                  </small>
                </span>
                <Plus size={17} />
              </button>
            ))}
            {!options.length && <Empty>Aucune suggestion correspondante.</Empty>}
          </div>
          <button className="inline-action accent" onClick={() => setLibrary(false)}>
            <ArrowLeft size={16} />
            Retour à la saisie
          </button>
        </div>
      </Dialog>
    );
  }
  return (
    <Dialog
      title={exists ? 'Modifier le moment' : 'Ajouter un moment'}
      badge={badge}
      close={close}
      error={error}
      wide
    >
      <form onSubmit={save}>
        <div className="form-body">
          <label>
            <span className="label-row">
              Nom du moment
              {!exists && !!format.library.length && (
                <button type="button" className="inline-action accent" onClick={() => setLibrary(true)}>
                  <BookOpen size={15} />
                  Bibliothèque
                </button>
              )}
            </span>
            <input
              required
              maxLength={110}
              autoFocus={!exists}
              value={name}
              placeholder="Ex. Accueil des invités"
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <div className="form-cols">
            <label>
              Piste
              <select value={track} onChange={(e) => setTrack(e.target.value)}>
                {plan.tracks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Date{date ? ' · ' + dayName(day) : ''}
              <input required type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
          </div>
          <div className="form-cols">
            <label>
              Début
              <input required type="time" value={start} onChange={(e) => setStart(e.target.value)} />
            </label>
            <label>
              Fin {b >= 1440 ? ' · lendemain' : ''}
              <input required type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
            </label>
          </div>
          {start && end && a === b && (
            <span className="form-warning">Choisissez une heure de fin différente du début.</span>
          )}
          {start && end && b > a && (
            <MiniTime text={'Durée : ' + duration(b - a) + (b >= 1440 ? ' · Fin le lendemain' : '')} />
          )}
          {!!later.length && Number.isFinite(delta) && (
            <label className="check-label smart">
              <input type="checkbox" checked={ripple} onChange={(e) => setRipple(e.target.checked)} />
              {delta > 0 ? 'Retarder' : 'Avancer'} la suite de {duration(Math.abs(delta))} (
              {plural(later.length, 'moment')})
            </label>
          )}
          <div className="form-cols">
            <label>
              Lieu
              <input
                value={place}
                maxLength={180}
                placeholder={plan.venue || 'Préciser le lieu'}
                onChange={(e) => setPlace(e.target.value)}
              />
            </label>
            <SelectPerson plan={plan} value={person} onChange={setPerson} />
          </div>
          {clash && (
            <p className="form-warning">
              <TriangleAlert size={16} />
              {vendor?.name} est aussi prévu sur « {clash.name} » ({range(clash)}).
            </p>
          )}
          {expense ? (
            <button
              className="moment-music"
              type="button"
              onClick={() => open({ kind: 'expense', value: expense })}
            >
              <span>Budget · {expense.name}</span>
              {money(engaged(expense), plan.book.currency)}
              <ChevronRight size={16} />
            </button>
          ) : (
            <div className="form-cols items-end">
              <label>
                Coût ({plan.book.currency})
                <input
                  type="number"
                  min="0"
                  max="1000000000"
                  step="0.01"
                  placeholder="0"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                />
              </label>
              <label className="check-label paid-check">
                <input
                  type="checkbox"
                  checked={paid && Number(price) > 0}
                  disabled={!Number(price)}
                  onChange={(e) => setPaid(e.target.checked)}
                />
                Montant réglé
              </label>
            </div>
          )}
          {exists && !expense && !item.cost && !item.paid && plan.book.categories.length > 0 && (
            <button type="button" className="moment-music" disabled={saving || name.trim() !== item.name || person !== item.provider || day !== item.day || a !== item.start || b !== item.end || Number(price) !== item.cost || paid !== item.paid || place.trim() !== item.place || track !== item.track || notes.trim() !== item.notes || instructions.trim() !== (item.instructions || '')}
              onClick={() => open({ kind: 'expense', value: {
                ...newLine(plan, item.provider), name: item.name, momentId: item.id,
                date: isoAt(plan.date, item.day), stage: 'À estimer',
              } })}>
              <span>Préparer un dossier de devis<small>À partir du moment enregistré, sans envoyer de demande.</small></span>
              <ChevronRight size={16} />
            </button>
          )}
          {exists && music && (
            <button
              type="button"
              className="moment-music"
              disabled={saving}
              onClick={() => music.open({ page: 'playlist', momentId: item.id, add: !songs })}
            >
              <Music2 size={17} />
              <span>
                {songs ? `Musique · ${plural(songs.length, 'titre')}` : 'Ajouter de la musique'}
                {songs && <small>{songs.map((s) => s.title).join(' · ')}</small>}
              </span>
              <ChevronRight size={16} />
            </button>
          )}
          <label>
            Consignes du jour J
            <textarea
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              rows={2}
              maxLength={2000}
              placeholder="Partagées avec la coordination et le prestataire concerné"
            />
          </label>
          <label>
            Notes privées
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Consignes, musique, contacts…"
              rows={2}
              maxLength={3000}
            />
          </label>
        </div>
        <Actions {...props} submit={exists ? 'Enregistrer' : 'Ajouter'} disabled={!name.trim() || a === b}>
          {exists && (
            <>
              <ConfirmDelete disabled={saving} label="Supprimer le moment" remove={removeMoment} />
              <button
                type="button"
                className="icon-btn"
                title="Dupliquer le moment"
                aria-label="Dupliquer le moment"
                onClick={() =>
                  open({
                    kind: 'moment',
                    value: { ...shifted(item, item.end - item.start), id: newId(), paid: false },
                  })
                }
              >
                <Copy size={17} />
              </button>
            </>
          )}
        </Actions>
      </form>
    </Dialog>
  );
}
function TrackForm(props: EditorProps & { item: Track }) {
  const { plan, item, saving, commit, close, error } = props;
  const [name, setName] = useState(item.name);
  const [color, setColor] = useState(item.color);
  const [icon, setIcon] = useState(item.icon);
  const original = plan.tracks.findIndex((t) => t.id === item.id);
  const exists = original !== -1;
  const [position, setPosition] = useState(exists ? original : plan.tracks.length);
  const [removing, setRemoving] = useState(false);
  const rest = plan.tracks.filter((t) => t.id !== item.id);
  const affected = plan.moments.filter((m) => m.track === item.id).length;
  const [target, setTarget] = useState(rest[0]?.id || '');
  const value = { ...item, name: name.trim(), color, icon };
  async function submit(e: FormEvent) {
    prevent(e);
    if (removing) {
      if (
        await commit(
          {
            ...plan,
            tracks: rest,
            moments: plan.moments.map((m) => (m.track === item.id ? { ...m, track: target } : m)),
          },
          'Piste supprimée',
        )
      )
        close();
      return;
    }
    rest.splice(position, 0, value);
    if (await commit({ ...plan, tracks: rest }, exists ? 'Piste modifiée' : 'Piste ajoutée')) close();
  }
  return (
    <Dialog
      title={removing ? 'Supprimer la piste' : exists ? 'Modifier la piste' : 'Ajouter une piste'}
      close={close}
      error={error}
      badge={<TrackIcon track={value} />}
    >
      <form onSubmit={submit}>
        <div className="form-body">
          {removing ? (
            <>
              {affected ? (
                <label>
                  Réaffecter les moments ({affected}) à la piste
                  <select value={target} onChange={(e) => setTarget(e.target.value)}>
                    {rest.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <p>Confirmer la suppression de la piste « {item.name} » ?</p>
              )}
            </>
          ) : (
            <>
              <label>
                Nom de la piste
                <input
                  required
                  autoFocus
                  value={name}
                  maxLength={42}
                  placeholder="Ex. Décoration"
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <TrackStyle color={color} icon={icon} setColor={setColor} setIcon={setIcon} />
              <div className="position-control">
                Position <b>{position + 1}</b>
                <button
                  className="icon-btn"
                  disabled={position === 0}
                  aria-label="Monter la piste"
                  type="button"
                  onClick={() => setPosition(position - 1)}
                >
                  <ArrowUp size={17} />
                </button>
                <button
                  className="icon-btn"
                  disabled={position === rest.length}
                  aria-label="Descendre la piste"
                  type="button"
                  onClick={() => setPosition(position + 1)}
                >
                  <ArrowDown size={17} />
                </button>
              </div>
            </>
          )}
        </div>
        <Actions
          {...props}
          submit={removing ? 'Supprimer' : exists ? 'Enregistrer' : 'Ajouter'}
          disabled={!name.trim() && !removing}
        >
          {exists && !removing && rest.length > 0 && (
            <button
              className="inline-action red"
              type="button"
              disabled={saving}
              onClick={() => setRemoving(true)}
            >
              Supprimer
            </button>
          )}
        </Actions>
      </form>
    </Dialog>
  );
}
function EventForm(props: EditorProps & { action: 'create' | 'duplicate' | 'edit' }) {
  const { close, create, commit, plan, action, error, formats, initialFormatId,templateSelection,siteLinked } = props;
  const fresh = action === 'create';
  const editing = action === 'edit';
  const suggestedFormat = formats.find((format) => format.id === initialFormatId);
  const [format, setFormat] = useState(fresh ? suggestedFormat || formats[0] : formats.find((f) => f.id === plan.format_id)!);
  const [stage, setStage] = useState(fresh && !suggestedFormat);
  const [title, setTitle] = useState(fresh ? '' : editing ? plan.title : plan.title + ' (copie)');
  const [date, setDate] = useState(fresh ? '' : plan.date);
  const [venue, setVenue] = useState(fresh ? '' : plan.venue);
  const [guests, setGuests] = useState(fresh ? '' : String(plan.guests));
  const [budget, setBudget] = useState(fresh ? '' : String(plan.budget));
  const [prefill, setPrefill] = useState(!templateSelection&&!siteLinked);
  const heading = editing ? 'Modifier l’événement' : fresh ? templateSelection?'Créer mon site':'Nouvel événement' : 'Dupliquer l’événement';
  async function submit(e: FormEvent) {
    prevent(e);
    const base = fresh
      ? draftPlan(format, prefill)
      : editing
        ? plan
        : {
            ...plan,
            share_key: null,
            providers: plan.providers.map((p) => ({
              ...p,
              paymentUrl: '',
              docs: [],
              operation: 'Non confirmé',
              signature: '',
              cancelled: '',
              expiry: '',
            })),
            tasks: plan.tasks.map((t) => ({ ...t, done: false })),
            moments: plan.moments.map((m) => ({ ...m, paid: false })),
          };
    const value = {
      ...base,
      ...(fresh&&templateSelection?{book:{...base.book,site:{...defaultSite(format.id),template:templateSelection.template,story:templateSelection.story} as SiteConfig}}:{}),
      title: title.trim(),
      date,
      venue: venue.trim(),
      guests: Number(guests),
      budget: Number(budget),
    };
    if (await (editing ? commit(value, 'Événement modifié') : create(value))) close();
  }
  if (stage)
    return (
      <Dialog title={heading} description="Quel événement souhaitez-vous organiser ?" close={close} wide>
        <div className="format-grid">
          {formats.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                setFormat(f);
                setStage(false);
              }}
            >
              <SymbolIcon name={f.icon} size={21} />
              {f.name}
              <ChevronRight size={16} />
            </button>
          ))}
        </div>
      </Dialog>
    );
  return (
    <Dialog title={heading} close={close} error={error}>
      <form onSubmit={submit}>
        <div className="form-body">
          <div className="format-intro">
            <SymbolIcon name={format.icon} />
            {format.name}
            {fresh && !templateSelection && (
              <button type="button" onClick={() => setStage(true)}>
                Changer
              </button>
            )}
          </div>
          {fresh&&templateSelection&&<p className="form-note">Modèle : {eventModel(templateSelection.template.id)?.name}. Le Studio s’ouvrira sur votre brouillon.</p>}
          <label>
            Nom de l’événement
            <input
              value={title}
              required
              autoFocus
              maxLength={100}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Nom de votre événement"
            />
          </label>
          <label>
            Date du jour J
            <input
              type="date"
              required
              value={date}
              min="1900-01-01"
              max="2200-12-31"
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <label>
            Lieu
            <input
              value={venue}
              maxLength={180}
              onChange={(e) => setVenue(e.target.value)}
              placeholder="Nom du lieu ou adresse"
            />
          </label>
          <div className="form-cols">
            <label>
              Invités
              <input
                type="number"
                min={0}
                max={1000000}
                placeholder="0"
                value={guests}
                onChange={(e) => setGuests(e.target.value)}
              />
            </label>
            <label>
              Budget ({editing ? plan.book.currency : 'EUR'})
              <input
                type="number"
                min={0}
                max={1000000000}
                step="0.01"
                placeholder="0"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
              />
            </label>
          </div>
          {fresh && format.library.some((p) => p.include) && (
            <label className="check-label smart">
              <input type="checkbox" checked={prefill} onChange={(e) => setPrefill(e.target.checked)} />
              Préremplir la grille avec les moments suggérés
            </label>
          )}
          {!fresh && !editing && (
            <p className="form-note">
              La copie conserve les horaires et les prestataires. Les tâches, les règlements, les liens de
              paiement et la liste des invités sont réinitialisés.
            </p>
          )}
        </div>
        <Actions {...props} disabled={!title.trim()} submit={editing ? 'Enregistrer' : 'Créer l’événement'} />
      </form>
    </Dialog>
  );
}
function TaskForm(props: EditorProps & { item: Task }) {
  const { plan, item, close, commit, saving, error } = props;
  const [value, setValue] = useState(item);
  const [date, setDate] = useState(isoAt(plan.date, value.day));
  const exists = plan.tasks.some((t) => t.id === item.id);
  async function submit(e: FormEvent) {
    prevent(e);
    if (
      await commit(
        {
          ...plan,
          tasks: updateList(plan.tasks, { ...value, name: value.name.trim(), day: dayDiff(plan.date, date) }),
        },
        exists ? 'Tâche modifiée' : 'Tâche ajoutée',
      )
    )
      close();
  }
  async function remove() {
    if (await commit({ ...plan, tasks: plan.tasks.filter((t) => t.id !== value.id) }, 'Tâche supprimée')) close();
  }
  return (
    <Dialog title={exists ? 'Modifier la tâche' : 'Ajouter une tâche'} close={close} error={error}>
      <form onSubmit={submit}>
        <div className="form-body">
          <label>
            Tâche
            <input
              autoFocus
              required
              value={value.name}
              maxLength={140}
              onChange={(e) => setValue({ ...value, name: e.target.value })}
            />
          </label>
          <label>
            Échéance{date && ` · ${dayName(dayDiff(plan.date, date))}`}
            <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <SelectPerson
            plan={plan}
            value={value.provider}
            onChange={(p) => setValue({ ...value, provider: p })}
          />
          <label className="check-label">
            <input
              type="checkbox"
              checked={!!value.priority}
              onChange={(e) => setValue({ ...value, priority: e.target.checked })}
            />
            Prioritaire le jour J
          </label>
          <label className="check-label">
            <input
              type="checkbox"
              checked={value.done}
              onChange={(e) => setValue({ ...value, done: e.target.checked })}
            />
            Terminée
          </label>
        </div>
        <Actions {...props} disabled={!value.name.trim()} submit={exists ? 'Enregistrer' : 'Ajouter'}>
          {exists && <ConfirmDelete label="Supprimer la tâche" disabled={saving} remove={remove} />}
        </Actions>
      </form>
    </Dialog>
  );
}
function Sharing(props: EditorProps) {
  const { plan, commit, saving, close, error } = props;
  const music = useMusic();
  const [copied, setCopied] = useState(false);
  const [fallback, setFallback] = useState(false);
  const url = new URL(window.location.pathname, window.location.origin);
  if (plan.share_key) url.searchParams.set('partage', plan.share_key);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url.toString());
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setFallback(true);
    }
  }
  return (
    <Dialog
      title="Partager le planning"
      description="Un lien en lecture seule, toujours à jour. Les budgets, notes privées, tâches et coordonnées restent confidentiels."
      close={close}
      error={error}
    >
      <div className="share-options">
        {plan.share_key ? (
          <>
            <div className="share-field">
              <input
                readOnly
                aria-label="Lien de partage"
                value={url.toString()}
                onClick={(e) => e.currentTarget.select()}
              />
              <button className="btn primary" onClick={copy}>
                {copied ? (
                  <>
                    <Check size={16} />
                    Copié
                  </>
                ) : (
                  <>
                    <Copy size={16} />
                    Copier
                  </>
                )}
              </button>
            </div>
            {fallback && (
              <p className="form-note">Sélectionnez le lien ci-dessus et copiez-le avec votre appareil.</p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <a className="inline-action accent" href={url.toString()} target="_blank" rel="noreferrer">
                Aperçu du lien
                <ChevronRight size={14} />
              </a>
              <button
                className="inline-action red"
                disabled={saving}
                onClick={() => {
                  setCopied(false);
                  void commit(plan, 'Partage désactivé', 'share', false);
                }}
              >
                <Link2Off size={15} />
                Désactiver le lien
              </button>
            </div>
          </>
        ) : (
          <button
            className="btn primary"
            disabled={saving}
            onClick={() => void commit(plan, 'Lien créé', 'share', true)}
          >
            {saving ? <LoaderCircle className="spin" size={17} /> : <Link2 size={17} />}Créer un lien de partage
          </button>
        )}
        <div className="menu-line" />
        <button className="menu-item" onClick={() => props.open({ kind: 'access' })}>
          Accès de l’équipe · Rôles et permissions
          <ChevronRight size={15} />
        </button>
        {music && (
          <button className="menu-item" onClick={() => music.open({ page: 'share' })}>
            <Music2 />
            Musique · Liens invités et DJ
          </button>
        )}
        <button className="menu-item" onClick={() => window.print()}>
          <Printer />
          Imprimer ou enregistrer en PDF
        </button>
        <button className="menu-item" disabled={!plan.moments.length} onClick={() => downloadSchedule(plan)}>
          <FileDown />
          Exporter vers un calendrier (.ics)
        </button>
      </div>
    </Dialog>
  );
}
export default function Editors(props: EditorProps) {
  const { modal, plan, close, open, remove, saving, error } = props;
  switch (modal.kind) {
    case 'moment':
      return <MomentForm {...props} key={modal.value.id} item={modal.value} startInLibrary={modal.library} />;
    case 'event':
      return <EventForm {...props} action={modal.action} />;
    case 'track':
      return <TrackForm {...props} item={modal.value} />;
    case 'provider':
      return <ProviderForm {...props} item={modal.value} section={modal.section} />;
    case 'expense':
      return <ExpenseForm {...props} item={modal.value} section={modal.section} />;
    case 'site':
      return <SiteForm {...props} />;
    case 'access':
      return <AccessForm plan={plan} close={close} />;
    case 'task':
      return <TaskForm {...props} item={modal.value} />;
    case 'budget':
      return <BudgetForm {...props} />;
    case 'share':
      return <Sharing {...props} />;
    case 'conflicts':
      return (
        <Dialog
          title="Conflits d’horaires"
          close={close}
          description="Ces prestataires sont affectés à plusieurs moments simultanés. Sélectionnez un moment pour corriger son horaire ou son attribution."
        >
          <div className="library-wrap library-list">
            {conflictsOf(plan).map((m) => (
              <button onClick={() => open({ kind: 'moment', value: m })} key={m.id}>
                <span className="flex-1 text-left">
                  {m.name}
                  <small>
                    {providerOf(plan, m.provider)?.name} · {dayName(m.day)} · {range(m)}
                  </small>
                </span>
                <ChevronRight size={16} />
              </button>
            ))}
          </div>
        </Dialog>
      );
    case 'delete':
      return (
        <Dialog
          title="Supprimer l’événement ?"
          close={close}
          error={error}
          description={`« ${plan.title} » sera supprimé avec ses moments, ses tâches et son budget. Cette action est définitive.`}
        >
          <div className="dialog-actions">
            <button className="btn" onClick={close}>
              Annuler
            </button>
            <button
              className="btn danger"
              disabled={saving}
              onClick={async () => {
                if (await remove()) close();
              }}
            >
              Supprimer
            </button>
          </div>
        </Dialog>
      );
    case 'help':
      return (
        <Dialog title="Guide de la grille" badge={<Heart className="accent" size={22} />} close={close}>
          <div className="guide">
            <h3>Composer la journée</h3>
            <p>
              Cliquez dans une case vide pour ajouter un moment. La bibliothèque propose des idées adaptées à
              votre événement. Cliquez sur une piste pour la renommer, changer sa couleur ou la déplacer.
            </p>
            <h3>Parcourir la grille</h3>
            <p>
              Avant et Après regroupent les tâches et les moments par date. Jour J ouvre le déroulé horaire.
              Utilisez le calendrier pour ouvrir une autre journée, puis faites glisser la grille pour parcourir
              les heures.
            </p>
            <h3>Préparer la playlist DJ</h3>
            <p>
              Associez les titres à un moment. Dans Playlist DJ → Partager, créez le lien de proposition pour les
              invités et le lien de lecture pour le DJ. Seuls les titres validés apparaissent dans sa liste.
            </p>
            <h3>Ajuster le déroulé</h3>
            <p>
              Glissez les moments entre les pistes ou étirez leurs bords par pas de 15 minutes. Sur mobile,
              maintenez le doigt avant de glisser. Ouvrez un moment pour saisir une heure précise et décaler la
              suite de la journée.
            </p>
            <h3>Simuler et partager</h3>
            <p>
              Déplacez le curseur en cliquant sur les heures. Lancez la lecture accélérée avec la barre d’espace.
              Partagez une vue sans les coûts, les notes ni les coordonnées.
            </p>
            <div className="shortcuts">
              <span>
                <kbd>N</kbd> Nouveau moment
              </span>
              <span>
                <kbd>F</kbd> Plein écran
              </span>
              <span>
                <kbd>G</kbd> Grille
              </span>
              <span>
                <kbd>L</kbd> Liste
              </span>
            </div>
            <p className="form-note">
              Cet espace est enregistré en ligne et lié à ce navigateur. Conservez les données du site pour
              retrouver votre accès en modification.
            </p>
          </div>
        </Dialog>
      );
  }
}
