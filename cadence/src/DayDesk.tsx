import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  CloudOff,
  Download,
  LoaderCircle,
  LockKeyhole,
  RefreshCw,
  Search,
  WifiOff,
} from 'lucide-react';
import {
  accessParam,
  dayKey,
  dayName,
  dayUrl,
  displayDate,
  newId,
  plural,
  request,
  RequestError,
  teamKey,
  today,
} from './model';
import type { Plan, Provider } from './model';
import { linkedPeople, rememberPhoto } from './faces';
import { Empty, Dialog, FaceStack, Logo } from './ui';
import { Choices, Drawer, Field, History, Pill } from './ManagementUI';
import { money, openFile, operational, readable, rsvp, seats, when } from './management';
import { Needs } from './Seating';
import { Times } from './ProviderDetails';
import {
  applyQueue,
  blockAccess,
  cachedLaunch,
  checkLocal,
  dayMeta,
  deleteLocal,
  deskBase,
  fieldError,
  getDay,
  hasLocal,
  persist,
  prepare,
  sections,
  supportsDevice,
  syncPack,
  unlock,
} from './offline';
import type { DayData, Info, Op, Pack, Unlock } from './offline';
import { normalize } from './management';
import { range } from './model';

export function OfflineButton({ plan }: { plan: Plan }) {
  const info = dayMeta(plan.id);
  const usable = info && info.until >= today();
  const stale = usable && Number(info.version.split(':')[0]) !== plan.revision;
  return (
    <a
      className="btn offline-btn"
      aria-label="Préparer hors-ligne"
      title={
        usable
          ? `Dernière synchronisation : ${when(info.synced)} · ${readable(info.size)} · ${info.pending} en attente`
          : 'Préparer hors-ligne'
      }
      href={dayUrl(plan.id)}
    >
      {usable && !info.pending && !stale ? <Check size={16} /> : <CloudOff size={16} />}
      <span>
        {usable
          ? info.pending
            ? `${info.pending} en attente`
            : stale
              ? 'Actualiser le pack'
              : 'Pack hors-ligne'
          : 'Préparer hors-ligne'}
      </span>
    </a>
  );
}
export function OfflineLanding() {
  return (
    <main className="app-state">
      <Logo />
      <WifiOff size={24} />
      <h2>Vous êtes hors ligne</h2>
      {hasLocal() ? (
        <a className="btn primary" href={deskBase()}>
          Ouvrir le pack du jour J
        </a>
      ) : (
        <p>
          Préparez un pack sur cet appareil avec une connexion internet ou ouvrez votre lien d’équipe déjà
          préparé.
        </p>
      )}
      <button className="btn" onClick={() => location.reload()}>
        Réessayer
      </button>
    </main>
  );
}
const roles: Record<string, string> = {
  admin: 'Administrateur',
  vendor: 'Prestataire',
  coordinator: 'Coordination',
  table: 'Responsable de table',
};
const labels: Record<string, string> = {
  moments: 'Planning',
  providers: 'Annuaire',
  guests: 'Invités',
  tables: 'Tables',
  contacts: 'Accès',
  tasks: 'Tâches',
  docs: 'Documents',
  journal: 'Journal',
  finance: 'Budget',
};
function session(day: DayData): Pack {
  return { base: day, queue: [], include: sections(day).map(([id]) => id) };
}
function Preparation({
  data,
  info,
  expected,
  close,
  finish,
}: {
  data: DayData;
  info?: Info;
  expected?: string;
  close: () => void;
  finish: (pack: Pack, auth: Unlock) => void;
}) {
  const choices = sections(data);
  const [include, choose] = useState(choices.map(([id]) => id).filter((id) => id !== 'finance'));
  const [pin, setPin] = useState('');
  const [again, repeat] = useState('');
  const [days, setDays] = useState('30');
  const [device, setDevice] = useState(false);
  const [platform, available] = useState(false);
  const [busy, wait] = useState(false);
  const [error, alert] = useState('');
  const [space, setSpace] = useState<number>();
  useEffect(() => {
    void supportsDevice().then((on) => {
      available(on);
      setDevice(on);
    });
    void navigator.storage
      ?.estimate()
      .then((r) => setSpace((r.quota || 0) - (r.usage || 0)))
      .catch(() => {});
  }, []);
  const size =
    new Blob([JSON.stringify(data)]).size +
    Math.ceil(include.includes('docs') ? data.docs.reduce((n, d) => n + d.size, 0) * 1.35 : 0);
  async function download() {
    if (pin.length < 6 || pin !== again || busy) return;
    wait(true);
    alert('');
    try {
      const { pack, auth } = await prepare(pin, device, +days, include, expected);
      finish(pack, auth);
    } catch (e) {
      alert('Téléchargement incomplet. ' + fieldError(e));
    } finally {
      wait(false);
    }
  }
  return (
    <Drawer
      title="Préparer hors-ligne"
      error={error}
      close={close}
      saving={busy}
      save={download}
      primary={busy ? 'Téléchargement…' : 'Télécharger le pack'}
      disabled={!include.length || pin.length < 6 || pin !== again || !!info?.pending}
    >
      <div className="form-body">
        <p className="form-note">
          Sur l’appareil que vous utiliserez le jour J, téléchargez les sections nécessaires puis vérifiez-les en
          mode avion. Les notes privées, contrats et factures sont exclus.
        </p>
        <div className="pack-sections">
          {choices.map(([id, label]) => (
            <label className="check-label" key={id}>
              <input
                type="checkbox"
                checked={include.includes(id)}
                onChange={(e) => choose(e.target.checked ? [...include, id] : include.filter((v) => v !== id))}
              />
              {label}
            </label>
          ))}
        </div>
        <p className="form-note">
          Données estimées : {readable(size)} · prévoyez environ {readable(size + 1600000)} avec l’application.
          {space !== undefined && ` Espace disponible : ${readable(space)}.`}
        </p>
        <div className="form-cols">
          <Field label="Code local (6 caractères min.)" type="password" value={pin} onChange={setPin} required />
          <Field label="Confirmez le code" type="password" value={again} onChange={repeat} required />
        </div>
        {again && pin !== again && <p className="red">Les codes sont différents.</p>}
        {platform ? (
          <label className="check-label">
            <input type="checkbox" checked={device} onChange={(e) => setDevice(e.target.checked)} />
            Exiger aussi le déverrouillage de cet appareil
          </label>
        ) : (
          <p className="form-note">
            Authentification système indisponible dans ce navigateur. Le chiffrement utilise votre code et une clé
            locale non exportable.
          </p>
        )}
        <Choices
          label="Supprimer après l’événement"
          value={days}
          onChange={setDays}
          choices={['1', '7', '30', '90', '365'].map((id) => ({
            id,
            name: `${id} jour${id === '1' ? '' : 's'}`,
          }))}
        />
        <p className="form-note">
          Le code n’est jamais envoyé au serveur. Sans lui, le pack ne peut pas être récupéré. Suppression à la
          prochaine ouverture après échéance, sauf changements en attente.
        </p>
      </div>
    </Drawer>
  );
}
export default function DayDesk() {
  const [pack, setPack] = useState<Pack>();
  const [settingsData, setSettingsData] = useState<DayData>();
  const [etag, setEtag] = useState('');
  const [info, setInfo] = useState<Info>();
  const [pin, type] = useState('');
  const [busy, wait] = useState(true);
  const [error, alert] = useState('');
  const [result, report] = useState('');
  const [online, setOnline] = useState(navigator.onLine && !cachedLaunch);
  const [modal, show] = useState('');
  const [tab, select] = useState('');
  const [query, search] = useState('');
  const [draft, write] = useState('');
  const [target, setTarget] = useState('');
  const [attempt, retry] = useState(0);
  const auth = useRef<Unlock | undefined>(undefined);
  const lock = useRef(false);
  const reconnect = useRef(() => {});
  const data = useMemo(() => pack && applyQueue(pack), [pack]);
  const active = !!info && !!pack;
  useEffect(() => {
    const stored = data?.photos;
    if (!stored) return;
    for (const [id, base64] of Object.entries(stored)) rememberPhoto(id, base64);
  }, [data]);
  useEffect(() => {
    let valid = true;
    checkLocal()
      .catch(() => null)
      .then(async (local) => {
        if (!valid) return;
        if (local) {
          setInfo(local.info);
          return;
        }
        if (!navigator.onLine || (cachedLaunch && !attempt))
          throw new Error('Aucun pack préparé ici. Reconnectez-vous pour le télécharger.');
        const day = await getDay();
        if (!valid) return;
        setPack(session(day));
        if (dayKey && location.hash === '#preparer') show('prepare');
      })
      .catch((e) => {
        if (valid) alert(fieldError(e));
      })
      .finally(() => {
        if (valid) wait(false);
      });
    const on = () => {
      setOnline(true);
      reconnect.current();
    };
    const off = () => {
      setOnline(false);
      if (!auth.current) report('Le réseau est indisponible. Seul un pack téléchargé est modifiable hors ligne.');
    };
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      valid = false;
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, [attempt]);
  useEffect(() => {
    if (online) return;
    let checking = false;
    let live = true;
    async function probe() {
      if (!navigator.onLine || document.hidden || checking || lock.current) return;
      checking = true;
      try {
        const response = await fetch('/?connexion', {
          method: 'HEAD',
          cache: 'no-store',
          signal: AbortSignal.timeout(3000),
        });
        if (live && response.ok) {
          setOnline(true);
          if (!info && !pack && cachedLaunch) location.reload();
          else reconnect.current();
        }
      } catch {
        /* The local encrypted queue remains authoritative until connectivity returns. */
      } finally {
        checking = false;
      }
    }
    const timer = window.setInterval(probe, 4000);
    window.addEventListener('focus', probe);
    return () => {
      live = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', probe);
    };
  }, [online, info, pack]);
  function adopt(p: Pack) {
    setPack(p);
    if (auth.current) {
      setInfo(auth.current.header.info);
      setEtag(auth.current.header.etag);
    }
  }
  async function job(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    alert('');
    report('');
    try {
      await fn();
    } catch (e) {
      if (auth.current && (e instanceof TypeError || (e instanceof DOMException && e.name === 'TimeoutError'))) {
        setOnline(false);
        report('Réseau indisponible. Les changements sont conservés sur cet appareil.');
        return;
      }
      if (e instanceof RequestError && [403, 401].includes(e.status)) {
        if (auth.current) {
          const { info: previous } = auth.current.header;
          await blockAccess(auth.current).catch(() => {});
          setInfo(previous.pending ? { ...previous, revoked: true } : undefined);
        }
        auth.current = undefined;
        setPack(undefined);
        show('');
      }
      alert(fieldError(e));
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  async function synchronize(p: Pack) {
    if (!navigator.onLine) {
      setOnline(false);
      report('Hors ligne. Les modifications seront transmises dès le retour du réseau.');
      return;
    }
    const next = await syncPack(p, auth.current);
    setOnline(true);
    adopt(next);
    report(
      next.queue.length
        ? 'Conflits à résoudre avant de poursuivre.'
        : p.queue.length
          ? `${p.queue.length} modification(s) synchronisée(s).`
          : 'Synchronisation réussie.',
    );
  }
  useEffect(() => {
    reconnect.current = () => {
      if (pack) void job(() => synchronize(pack));
    };
  });
  const mutate = (type: Op['type'], target: string, label: string, from: Op['from'], value: Op['value']) =>
    void job(async () => {
      if (!pack || !data) return;
      if (!auth.current && !navigator.onLine) throw new Error('Préparez le pack en ligne avant de modifier.');
      const op: Op = {
        id: newId(),
        author: data.author,
        at: new Date().toISOString(),
        type,
        target,
        label,
        from,
        value,
        state: 'À synchroniser',
      };
      const next = { ...pack, queue: [...pack.queue, op] };
      if (auth.current) await persist(auth.current, next);
      adopt(next);
      show('');
      write('');
      setTarget('');
      if (online && navigator.onLine) await synchronize(next);
    });
  function resolve(op: Op, mine: boolean) {
    void job(async () => {
      if (!pack) return;
      const next = {
        ...pack,
        queue: mine
          ? pack.queue.map((o) =>
              o.id === op.id ? { ...op, from: op.remote ?? '', state: 'À synchroniser' as const } : o,
            )
          : pack.queue.filter((o) => o.id !== op.id),
      };
      if (auth.current) await persist(auth.current, next);
      adopt(next);
      if (online && navigator.onLine) await synchronize(next);
    });
  }
  const edit = data?.role === 'admin' || data?.role === 'coordinator';
  const tabs = pack?.include.flatMap((id) => (id === 'guests' ? ['guests', 'tables'] : [id])) || [];
  if (edit) tabs.push('journal');
  const current = tabs.includes(tab) ? tab : tabs[0];
  const match = (...args: (string | undefined)[]) => normalize(args.join(' ')).includes(normalize(query));
  const list = (id: string) =>
    !query.trim() ? current === id : ['moments', 'providers', 'guests'].includes(id) && tabs.includes(id);
  const disabled = busy || (!online && !active);
  const conflicts = pack?.queue.filter((o) => o.state === 'Conflit') || [];
  const named = (o: Op, v: unknown) =>
    o.type === 'seat'
      ? data?.tables.find((t) => t.id === v)?.name || (!v ? 'Sans table' : 'Table retirée')
      : typeof v === 'boolean'
        ? v
          ? 'Terminée'
          : 'À faire'
        : String(v ?? 'Indisponible');
  function begin(name: string) {
    write('');
    setTarget('');
    show(name);
  }
  function contact(p: Provider) {
    return (
      <article className="panel field-card" key={p.id}>
        <div className="m-head">
          <h3>{p.name}</h3>
          <Pill ok={p.operation === 'Arrivé'}>{p.role}</Pill>
        </div>
        <b>
          <Times p={p} />
        </b>
        <p>{p.location || p.address}</p>
        <p>
          {p.contact} {p.phone && <a href={'tel:' + p.phone}>{p.phone}</a>} {p.email}
        </p>
        {p.emergency && (
          <p>
            Urgence · <a href={'tel:' + p.emergency}>{p.emergency}</a>
          </p>
        )}
        {p.onsite && <p>Sur place : {p.onsite}</p>}
        {p.instructions && <p className="field-note">{p.instructions}</p>}
        {p.gear && <p>Matériel : {p.gear}</p>}
        {p.needs && <p>Besoins : {p.needs}</p>}
        {(p.deliverables || p.deadline) && (
          <p>
            Livraison : {p.deliverables} {p.deadline}
          </p>
        )}
        {edit && (
          <div className="m-head">
            <select
              aria-label={'Statut de ' + p.name}
              disabled={disabled}
              value={p.operation}
              onChange={(e) => mutate('status', p.id, p.name, p.operation || 'Non confirmé', e.target.value)}
            >
              {operational.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <button
              className="btn slim"
              disabled={disabled}
              onClick={() => {
                begin('note');
                setTarget(p.id);
              }}
            >
              Note
            </button>
          </div>
        )}
      </article>
    );
  }
  const people =
    data?.guests.filter((g) =>
      match(g.name, g.group, g.names, data.tables.find((t) => t.id === g.table)?.name),
    ) || [];
  const vendors =
    data?.providers.filter((p) => match(p.name, p.role, p.phone, p.contact, p.location, p.instructions)) || [];
  const moments = data?.moments.filter((m) => match(m.name, m.place, m.responsible, m.instructions)) || [];
  const tableList =
    data?.tables.map((t) => {
      const seated = data.guests.filter((g) => g.table === t.id && seats(g));
      const n = seated.reduce((a, g) => a + seats(g), 0);
      return { ...t, n, seated };
    }) || [];
  return (
    <div className="field-desk">
      <header>
        <div className="page-limit">
          <Logo />
          <span className={'connection' + (online ? '' : ' off')}>
            {online ? <Check size={15} /> : <WifiOff size={15} />}
            {online ? 'En ligne' : 'Hors ligne'}
          </span>
          {!teamKey && online && (
            <a href="/" className="btn slim">
              <ArrowLeft size={15} />
              Retour
            </a>
          )}
        </div>
      </header>
      <main>
        {error && (
          <div role="alert" className="error-box m-head">
            {error}
            <button
              className="btn slim"
              disabled={busy}
              onClick={() => {
                if (pack) void job(() => synchronize(pack));
                else {
                  wait(true);
                  alert('');
                  retry((n) => n + 1);
                }
              }}
            >
              Réessayer
            </button>
          </div>
        )}
        {result && (
          <p role="status" className="field-note">
            {result}
          </p>
        )}
        {!data && busy && (
          <div className="empty-state">
            <LoaderCircle className="spin" />
            Chargement…
          </div>
        )}
        {info && !active && (
          <section className="panel field-card locker">
            <LockKeyhole />
            <h1>Pack du jour J</h1>
            <p>
              Copie chiffrée du {when(info.prepared)} · {readable(info.size)}
            </p>
            <p>
              {info.pending} modification(s) à synchroniser · {info.conflicts} conflit(s)
            </p>
            {info.revoked ? (
              <p>
                Accès révoqué. La file des modifications reste chiffrée sur cet appareil et ne sera pas transmise.
              </p>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void job(async () => {
                    const local = await unlock(pin);
                    auth.current = local.auth;
                    type('');
                    adopt(local.pack);
                    if (online && navigator.onLine) await synchronize(local.pack);
                  });
                }}
              >
                <Field label="Code local" type="password" value={pin} onChange={type} />
                <button type="submit" disabled={busy || !pin} className="btn primary">
                  Déverrouiller{info.device ? ' avec cet appareil' : ''}
                </button>
              </form>
            )}
            <button className="inline-action red" onClick={() => show('delete')}>
              Supprimer le pack local
            </button>
          </section>
        )}
        {pack && data && (
          <>
            <div className="section-title">
              <div>
                <p className="form-note">
                  {roles[data.role]} · {data.author}
                </p>
                <h1>{data.title}</h1>
                <p>
                  {displayDate(data.date)} · {data.venue}
                </p>
              </div>
              <div className="m-tools">
                {active && (
                  <button className="btn slim" onClick={() => location.reload()} disabled={busy}>
                    <LockKeyhole size={16} />
                    Verrouiller
                  </button>
                )}
                <button
                  className="btn primary"
                  disabled={!online || busy || !!pack.queue.length}
                  onClick={() => {
                    if (!active) show('prepare');
                    else
                      void job(async () => {
                        setSettingsData(await getDay());
                        show('prepare');
                      });
                  }}
                >
                  <Download size={16} />
                  {active ? 'Mettre à jour le pack' : 'Préparer hors-ligne'}
                </button>
              </div>
            </div>
            <div className="panel field-card pack-status">
              <div className="m-head">
                <b>{active ? 'Téléchargement terminé' : 'Consultation en ligne'}</b>
                <button
                  className="btn slim"
                  disabled={busy || (!online && !active)}
                  onClick={() => void job(() => synchronize(pack))}
                >
                  <RefreshCw size={15} className={busy ? 'spin' : ''} />
                  {active ? 'Synchroniser' : 'Actualiser'}
                </button>
              </div>
              {active && info ? (
                <>
                  <p>
                    Préparé le {when(info.prepared)} · {readable(info.size)} · Suppression après le{' '}
                    {fmt(info.until)}
                  </p>
                  <p>{info.sections.join(' · ')}</p>
                  <p>
                    Dernière synchronisation réussie : {when(info.synced)}
                    {!online ? ' · Données potentiellement obsolètes' : ''}
                  </p>
                  <div className="m-head">
                    <Pill ok={!info.pending && online && !error} warn={!!info.pending || !online || !!error}>
                      {info.pending
                        ? `${info.pending} à synchroniser`
                        : error
                          ? 'Actualisation en échec'
                          : online
                            ? 'Synchronisé'
                            : 'Copie locale'}
                    </Pill>
                    <button className="inline-action red" onClick={() => show('delete')}>
                      Supprimer le pack
                    </button>
                  </div>
                </>
              ) : (
                <p>
                  Préparez votre copie avant le jour J. Vérifiez son ouverture en mode avion. Volume estimé :{' '}
                  {readable(new Blob([JSON.stringify(data)]).size + data.docs.reduce((n, d) => n + d.size, 0))}{' '}
                  hors application.
                </p>
              )}
              {!!pack.queue.length && (
                <details>
                  <summary>
                    {plural(pack.queue.length, 'modification')} {pack.queue.length > 1 ? 'locales' : 'locale'}{' '}
                    {active ? '' : '· non sauvegardées sur cet appareil'}
                  </summary>
                  {pack.queue.map((o) => (
                    <p key={o.id}>
                      {when(o.at)} · {o.author} · {o.label} : {named(o, o.value)} · {o.state}
                    </p>
                  ))}
                </details>
              )}
            </div>
            {conflicts.map((o) => (
              <section key={o.id} className="panel field-card conflict">
                <h3>Conflit · {o.label}</h3>
                <p>{o.reason}</p>
                <p>
                  Sur cet appareil : <b>{named(o, o.value)}</b>
                </p>
                <p>
                  En ligne : <b>{named(o, o.remote)}</b>
                </p>
                <div className="m-tools">
                  <button className="btn" disabled={!online || busy} onClick={() => resolve(o, false)}>
                    Garder la version en ligne
                  </button>
                  {!o.locked && (
                    <button className="btn primary" disabled={!online || busy} onClick={() => resolve(o, true)}>
                      Garder ma version
                    </button>
                  )}
                </div>
              </section>
            ))}
            <div className="desk-tools">
              <div className="search-wrap">
                <Search size={17} />
                <input
                  type="search"
                  placeholder="Rechercher un moment, un invité, un contact…"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
              </div>
              {edit && (
                <div className="m-tools">
                  <button disabled={disabled} className="btn" onClick={() => begin('note')}>
                    Ajouter une note
                  </button>
                  <button disabled={disabled} className="btn" onClick={() => begin('incident')}>
                    Incident
                  </button>
                </div>
              )}
            </div>
            <nav className="m-tabs">
              {tabs.map((k) => (
                <button
                  key={k}
                  aria-pressed={!query && k === current}
                  onClick={() => {
                    select(k);
                    search('');
                  }}
                >
                  {labels[k]}
                </button>
              ))}
            </nav>
            {query && !moments.length && !vendors.length && !people.length && <Empty>Aucun résultat.</Empty>}
            {list('moments') && (
              <section className="panel field-card">
                <h3>Planning · {moments.length}</h3>
                {moments.map((m) => (
                  <article className="field-row" key={m.id}>
                    <FaceStack people={linkedPeople(data.providers, m.provider)} eventId={data.id} readOnly />
                    <span>
                      {range(m)}
                      {m.end >= 1440 ? ' (+1)' : ''}
                    </span>
                    <div>
                      <b>{m.name}</b>
                      <p>
                        {m.place || data.venue} {m.responsible && ' · ' + m.responsible}
                      </p>
                      {m.instructions && <p>{m.instructions}</p>}
                    </div>
                  </article>
                ))}
              </section>
            )}
            {list('providers') && (
              <div className="directory-grid">
                {vendors.map(contact)}
                {!vendors.length && <Empty>Aucun contact dans cet annuaire.</Empty>}
              </div>
            )}
            {list('contacts') && (
              <section className="panel field-card">
                <h3>Accès et contacts</h3>
                <b>{data.address || data.venue || 'Lieu à préciser'}</b>
                {data.routes && <p>Itinéraire : {data.routes}</p>}
                {data.parking && <p>Parking : {data.parking}</p>}
                {data.contacts.map((c) => (
                  <div key={c.id} className="m-ledger-row">
                    <span>
                      {c.name}
                      <small>{c.role}</small>
                    </span>
                    <a href={'tel:' + c.phone}>{c.phone}</a>
                  </div>
                ))}
              </section>
            )}
            {list('tasks') && (
              <section className="panel field-card">
                <h3>Tâches prioritaires et à faire</h3>
                {[...data.tasks]
                  .sort((a, b) => Number(b.priority) - Number(a.priority) || a.day - b.day)
                  .map((t) => (
                    <label className="m-ledger-row" key={t.id}>
                      <input
                        type="checkbox"
                        disabled={disabled}
                        checked={t.done}
                        onChange={(e) => mutate('task', t.id, t.name, t.done, e.target.checked)}
                      />
                      <span className="flex-1">
                        {t.name}
                        <small>
                          {dayName(t.day)}
                          {t.priority ? ' · Prioritaire' : ''}
                        </small>
                      </span>
                    </label>
                  ))}
              </section>
            )}
            {list('guests') && (
              <section className="panel field-card">
                <div className="m-head">
                  <h3>{plural(people.length, 'invité')}</h3>
                  {edit && (
                    <button className="btn slim" disabled={disabled} onClick={() => begin('wait')}>
                      Ajouter en attente
                    </button>
                  )}
                </div>
                {data.waiting.map((w) => (
                  <p key={w.id} className="form-warning">
                    Arrivée en attente · {w.name}
                  </p>
                ))}
                {people.map((g) => (
                  <div className="desk-guest" key={g.id}>
                    <div>
                      <b>{g.name}</b>
                      <small>
                        {rsvp[g.status]} · {plural(seats(g), 'place')} {g.names}
                      </small>
                      {data.needs && <Needs guest={g} />}
                    </div>
                    {data.place && g.status !== 'declined' ? (
                      <select
                        aria-label={'Table de ' + g.name}
                        disabled={disabled || g.locked}
                        value={g.table}
                        onChange={(e) => mutate('seat', g.id, g.name, g.table, e.target.value)}
                      >
                        <option value="">Sans table</option>
                        {tableList.map((t) => (
                          <option key={t.id} value={t.id}>
                            {g.locked ? 'Verrouillé · ' : ''}
                            {t.name} · {t.n}/{t.capacity}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span>{data.tables.find((t) => t.id === g.table)?.name || '—'}</span>
                    )}
                  </div>
                ))}
              </section>
            )}
            {list('tables') && (
              <section className="panel field-card">
                <h3>Plan de table</h3>
                <div className="floor day-floor">
                  {tableList.map((t) => (
                    <div
                      className={'floor-table ' + t.shape + (t.n > t.capacity ? ' over' : '')}
                      key={t.id}
                      style={{ left: t.x + '%', top: t.y + '%' }}
                    >
                      <b>{t.name}</b>
                      <small>
                        {t.n}/{t.capacity}
                      </small>
                    </div>
                  ))}
                </div>
                {tableList.map((t) => (
                  <details key={t.id} className="desk-table">
                    <summary>
                      {t.name} · {t.n}/{t.capacity} {t.n > t.capacity ? '· Surcapacité' : ''}
                      <ChevronRight size={16} />
                    </summary>
                    {t.seated.map((g) => (
                      <p key={g.id}>
                        {g.name} · {seats(g)} {g.names}
                      </p>
                    ))}
                  </details>
                ))}
              </section>
            )}
            {list('journal') && (
              <section className="panel field-card">
                <h3>Journal du jour J</h3>
                <History entries={data.journal} />
              </section>
            )}
            {list('finance') && data.finance && (
              <section className="panel field-card">
                <h3>Budget · lecture seule</h3>
                <p>Prévu : {money(data.finance.budget, data.finance.currency)}</p>
                <p>Engagé : {money(data.finance.committed, data.finance.currency)}</p>
                <p>Réglé : {money(data.finance.paid, data.finance.currency)}</p>
              </section>
            )}
            {list('docs') && (
              <section className="panel field-card">
                <h3>Documents essentiels</h3>
                {data.docs.map((doc) => (
                  <button
                    className="m-ledger-row"
                    key={doc.id}
                    disabled={busy || (!doc.base64 && !online)}
                    onClick={() =>
                      void job(async () =>
                        openFile(
                          doc,
                          doc.base64 ||
                            (await request<{ base64: string }>(`documents?${accessParam}&id=${doc.id}`)).base64,
                        ),
                      )
                    }
                  >
                    {doc.name} · {readable(doc.size)}
                    <Download size={16} />
                  </button>
                ))}
              </section>
            )}
            {modal === 'prepare' && (
              <Preparation
                data={settingsData || data}
                info={info}
                expected={etag}
                close={() => show('')}
                finish={(p, a) => {
                  auth.current = a;
                  adopt(p);
                  setSettingsData(undefined);
                  select('');
                  show('');
                  report('Copie chiffrée et vérifiée. Testez maintenant le mode avion.');
                }}
              />
            )}
            {['wait', 'note', 'incident'].includes(modal) && (
              <Drawer
                title={
                  modal === 'wait'
                    ? 'Arrivée imprévue'
                    : modal === 'incident'
                      ? 'Signaler un incident'
                      : 'Ajouter une note'
                }
                saving={busy}
                disabled={!draft.trim()}
                close={() => show('')}
                error={error}
                save={() =>
                  mutate(
                    modal as Op['type'],
                    target,
                    modal === 'wait' ? 'Arrivée' : modal === 'incident' ? 'Incident' : 'Note',
                    '',
                    draft.trim(),
                  )
                }
              >
                <div className="form-body">
                  {modal === 'wait' ? (
                    <>
                      <p className="form-note">Aucun placement ni RSVP ne sera confirmé.</p>
                      <Field label="Nom de la personne" required value={draft} onChange={write} />
                    </>
                  ) : (
                    <>
                      <Choices
                        label="Prestataire concerné"
                        empty="Événement"
                        value={target}
                        onChange={setTarget}
                        choices={data.providers}
                      />
                      <Field type="area" label="Message" required value={draft} onChange={write} />
                    </>
                  )}
                </div>
              </Drawer>
            )}
          </>
        )}
        {modal === 'delete' && (
          <Dialog
            title="Supprimer le pack local ?"
            close={() => show('')}
            description={
              info?.pending
                ? `Attention : ${info.pending} modifications non transmises seront perdues. L’original en ligne ne sera pas supprimé.`
                : 'Seule la copie sur cet appareil sera supprimée.'
            }
          >
            <div className="dialog-actions">
              <button className="btn" onClick={() => show('')}>
                Annuler
              </button>
              <button
                disabled={busy}
                className="btn danger"
                onClick={() =>
                  void job(async () => {
                    await deleteLocal(auth.current?.header.etag);
                    auth.current = undefined;
                    setInfo(undefined);
                    setPack(undefined);
                    show('');
                    setSettingsData(undefined);
                    if (online && navigator.onLine) retry((n) => n + 1);
                    else report('Pack supprimé.');
                  })
                }
              >
                Supprimer définitivement
              </button>
            </div>
          </Dialog>
        )}
      </main>
    </div>
  );
}
function fmt(v: string) {
  return new Date(v + 'T12:00:00').toLocaleDateString('fr-FR');
}
