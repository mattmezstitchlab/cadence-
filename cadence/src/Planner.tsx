import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock,
  GanttChart,
  List,
  MapPin,
  Maximize,
  Minimize,
  Minus,
  Music2,
  Pause,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  TriangleAlert,
  Undo2,
  X,
} from 'lucide-react';
import type { Controls, Moment } from './model';
import {
  blankMoment,
  clamp,
  conflictsOf,
  dayDiff,
  dayName,
  daysOf,
  displayDate,
  duration,
  isoAt,
  newId,
  plural,
  providerOf,
  range,
  sortTime,
  time,
  trackOf,
} from './model';
import { linkedPeople } from './faces';
import { Avatar, Empty, FaceStack, IconButton, Popover, PublicMomentButton, SavedState } from './ui';
import { useMusic } from './music';
import RetroTimeline, { DayTasks } from './RetroTimeline';
import Timeline from './Timeline';

type Props = Controls & {
  day: number;
  setDay: (n: number) => void;
  history: (redo: boolean) => void;
  canUndo: boolean;
  canRedo: boolean;
  focusId: string;
  providerFilter: string;
  setProviderFilter: (s: string) => void;
  blocked: boolean;
};
function ListView({ plan, open, moments, readOnly, commit, saving }: Pick<Controls, 'plan' | 'open' | 'readOnly' | 'commit' | 'saving'> & { moments: Moment[] }) {
  const music = useMusic();
  if (!moments.length) return <Empty icon={<Clock />}>Aucun moment à afficher pour cette journée.</Empty>;
  return (
    <div className="list-table">
      <div className="list-head">
        <span />
        <span className="list-main">
          <span>Horaire</span>
          <span>Moment</span>
          <span>Lieu</span>
          <span>Prestataire</span>
          <span />
        </span>
        <span />
      </div>
      {moments.map((m) => {
        const track = trackOf(plan, m.track);
        const person = providerOf(plan, m.provider);
        const songs = music?.byMoment.get(m.id);
        return (
          <div className="list-row" key={m.id}>
            <FaceStack
              people={linkedPeople(plan.providers, m.provider)}
              eventId={plan.id}
              readOnly={readOnly}
              onOpen={(provider) => open({ kind: 'provider', value: provider })}
              onAssign={() => open({ kind: 'moment', value: m })}
            />
            <button className="list-main" onClick={() => open({ kind: 'moment', value: m })}>
              <span>
                <b>
                  {range(m)}
                  {m.end >= 1440 ? ' (+1)' : ''}
                </b>
                <small>{duration(m.end - m.start)}</small>
              </span>
              <span>
                <b>{m.name}</b>
                <small>{track.name}</small>
                {songs && (
                  <small className="list-song">
                    {songs[0].title} · {songs[0].artist}
                    {songs.length > 1 && ` +${songs.length - 1}`}
                  </small>
                )}
              </span>
              <span className="list-place">
                <MapPin size={15} />
                {m.place || plan.venue || 'À définir'}
              </span>
              <span className="list-person">
                {person ? (
                  <>
                    <Avatar person={person} size={32} eventId={plan.id} />
                    {person.name}
                  </>
                ) : (
                  '—'
                )}
              </span>
              <ChevronRight size={16} />
            </button>
            {readOnly ? <span /> : <PublicMomentButton plan={plan} moment={m} commit={commit} saving={saving} />}
          </div>
        );
      })}
    </div>
  );
}
export default function Planner(props: Props) {
  const {
    plan,
    readOnly,
    saving,
    open,
    day,
    setDay,
    canUndo,
    canRedo,
    history,
    providerFilter,
    setProviderFilter,
  } = props;
  const music = useMusic();
  const blocked = props.blocked || music?.visible;
  const [overview, setOverview] = useState(day !== 0 && !providerFilter && !props.focusId);
  const retro = overview && day !== 0;
  const [list, setList] = useState(false);
  const [large, setLarge] = useState(false);
  const [zoom, setZoom] = useState(100);
  const [center, setCenter] = useState(0);
  const [filter, setFilter] = useState<string[]>([]);
  const [playerKey, setPlayerKey] = useState('');
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [marker, setMarker] = useState<{ key: string; position: number } | null>(null);
  const [follow, setFollow] = useState(false);
  const dates = Array.from(new Set([-1, 0, 1, day, ...daysOf(plan)])).sort((a, b) => a - b);
  const conflictIds = useMemo(
    () => new Set(readOnly ? [] : conflictsOf(plan).map((m) => m.id)),
    [plan, readOnly],
  );
  const valid = filter.filter((id) => plan.tracks.some((t) => t.id === id));
  const count = valid.length + (providerFilter ? 1 : 0);
  const tracks = plan.tracks.filter((t) => !valid.length || valid.includes(t.id));
  const moments = plan.moments
    .filter(
      (m) =>
        m.day === day &&
        (!providerFilter || m.provider === providerFilter) &&
        (!valid.length || valid.includes(m.track)),
    )
    .sort(sortTime);
  const first = moments[0]?.start ?? 480;
  const last = Math.max(0, ...moments.map((m) => m.end));
  const scope = `${day}:${valid.join()}:${providerFilter}`;
  const cursor = marker?.key === scope ? marker.position : day === 0 && first <= 810 && last > 810 ? 810 : first;
  const progress = last > first ? clamp(Math.round((100 * (cursor - first)) / (last - first)), 0, 100) : 0;
  const player = !!last && playerKey === scope;
  const playing = player && running && cursor < last && !blocked;
  function setCursor(position: number) {
    setMarker({ key: scope, position });
  }
  const active = moments.filter((m) => m.start <= cursor && m.end > cursor);
  const next = moments.find((m) => m.start > cursor);
  function resetFilters() {
    closePlayer();
    setFilter([]);
    setProviderFilter('');
  }
  function closePlayer() {
    setPlayerKey('');
    setRunning(false);
    setFollow(false);
  }
  function changeDay(n: number) {
    setOverview(false);
    closePlayer();
    setDay(n);
  }
  function changePhase(n: number) {
    resetFilters();
    setOverview(n !== 0);
    setDay(n);
  }
  function newMoment() {
    const track = tracks[0];
    const start = Math.min(1380, Math.max(600, ...moments.filter((m) => m.track === track.id).map((m) => m.end)));
    open({ kind: 'moment', value: { ...blankMoment(track.id, day, start), provider: providerFilter } });
  }
  function addTrack() {
    open({ kind: 'track', value: { id: newId(), name: '', icon: 'sparkles', color: 'violet' } });
  }
  function play() {
    if (!last || retro) return;
    if (cursor >= last || cursor < first || marker?.key !== scope) setCursor(first);
    setPlayerKey(scope);
    setRunning(!playing);
    setFollow(true);
    setList(false);
  }
  function jump(back: boolean) {
    const target = back
      ? (moments.filter((m) => m.start < cursor - 1).at(-1)?.start ?? first)
      : (next?.start ?? last);
    setCursor(target);
    setFollow(true);
  }
  useEffect(() => {
    if (!playing) return;
    const id = window.setTimeout(() => {
      const position = Math.min(last, cursor + speed);
      setMarker({ key: scope, position });
      if (position === last) setRunning(false);
    }, 90);
    return () => window.clearTimeout(id);
  }, [playing, cursor, speed, last, scope]);
  useEffect(() => {
    function keydown(e: KeyboardEvent) {
      if (
        blocked ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement ||
        document.querySelector('.popover')
      )
        return;
      if (e.key === 'Escape') {
        if (player) closePlayer();
        else setLarge(false);
      }
      if (e.ctrlKey || e.metaKey) {
        if (e.key.toLowerCase() === 'z' && !readOnly) {
          e.preventDefault();
          history(e.shiftKey);
        }
        return;
      }
      if (e.altKey) return;
      if (e.key === 'n' && !readOnly) newMoment();
      if (e.key === 'f') setLarge((l) => !l);
      if (retro) return;
      if (e.key === 'g') setList(false);
      if (e.key === 'l') {
        closePlayer();
        setList(true);
      }
      if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        play();
      }
    }
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  });
  useEffect(() => {
    if (!large) return;
    const old = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = old;
    };
  }, [large]);
  function footer(overview?: ReactNode) {
    return (
      <div className="grid-footer">
        {!readOnly && (
          <button className="inline-action add-track" onClick={addTrack}>
            <Plus size={16} />
            Ajouter une piste
          </button>
        )}
        <span className="totals">
          {plural(moments.length, 'moment')}
          <i />
          {plural(tracks.length, 'piste')}
        </span>
        {overview}
        {!readOnly && (
          <div className="ml-auto flex items-center">
            <SavedState saving={saving} />
            <span className="divider" />
            <IconButton
              label="Annuler la dernière modification"
              disabled={!canUndo || saving}
              onClick={() => history(false)}
            >
              <Undo2 size={17} />
            </IconButton>
            <IconButton label="Rétablir" disabled={!canRedo || saving} onClick={() => history(true)}>
              <Redo2 size={17} />
            </IconButton>
            <IconButton label="Aide" onClick={() => open({ kind: 'help' })}>
              <CircleHelp size={16} />
            </IconButton>
          </div>
        )}
      </div>
    );
  }
  return (
    <section className={'planner' + (large ? ' expanded' : '')} aria-label="Planning de l’événement">
      {large && (
        <div className="expanded-name">
          <button className="inline-action" onClick={() => setLarge(false)}>
            <ArrowLeft size={18} />
            {plan.title}
          </button>
          <span>{retro ? (day < 0 ? 'Avant' : 'Après') : displayDate(isoAt(plan.date, day))}</span>
        </div>
      )}
      <div className="toolbar">
        <div className="toolbar-left">
          <div className="phase-tabs" role="group" aria-label="Période du planning">
            <button aria-pressed={day < 0} onClick={() => changePhase(-1)}>
              Avant
            </button>
            <button aria-pressed={day === 0} onClick={() => changePhase(0)}>
              Jour J
            </button>
            <button aria-pressed={day > 0} onClick={() => changePhase(1)}>
              Après
            </button>
          </div>
          <div className="day-picker">
            <Popover
              label="Ouvrir le calendrier"
              className="icon-btn"
              panel="day-menu"
              trigger={<CalendarDays size={18} />}
            >
              {(close) => (
                <>
                  <div className="calendar-head">
                    <IconButton
                      label="Jour précédent"
                      onClick={() => {
                        changeDay(day - 1);
                        close();
                      }}
                    >
                      <ChevronLeft size={17} />
                    </IconButton>
                    <strong>{displayDate(isoAt(plan.date, day), 'short')}</strong>
                    <IconButton
                      label="Jour suivant"
                      onClick={() => {
                        changeDay(day + 1);
                        close();
                      }}
                    >
                      <ChevronRight size={17} />
                    </IconButton>
                  </div>
                  <div className="day-items">
                    {dates.map((n) => (
                      <button
                        key={n}
                        className={'menu-item' + (n === day ? ' selected' : '')}
                        onClick={() => {
                          changeDay(n);
                          close();
                        }}
                      >
                        <CalendarDays />
                        <span>
                          {dayName(n)}
                          <small>{displayDate(isoAt(plan.date, n), 'medium')}</small>
                        </span>
                        {n === day && <Check className="ml-auto" />}
                      </button>
                    ))}
                  </div>
                  <div className="menu-line" />
                  <label className="date-field">
                    Autre date
                    <input
                      type="date"
                      value={isoAt(plan.date, day)}
                      onChange={(e) => {
                        if (e.target.value) {
                          changeDay(dayDiff(plan.date, e.target.value));
                          close();
                        }
                      }}
                    />
                  </label>
                </>
              )}
            </Popover>
          </div>
          {!retro && (
            <>
              <span className="divider" />
              <div className="view-switch">
                <button
                  className={!list ? 'active' : ''}
                  title="Vue grille"
                  aria-pressed={!list}
                  onClick={() => setList(false)}
                >
                  <GanttChart size={18} />
                  <span>Grille</span>
                </button>
                <button
                  className={list ? 'active' : ''}
                  title="Vue liste"
                  aria-pressed={list}
                  onClick={() => {
                    closePlayer();
                    setList(true);
                  }}
                >
                  <List size={18} />
                  <span>Liste</span>
                </button>
              </div>
              <span className="divider" />
              <Popover
                label="Filtres"
                className={'inline-action filter-trigger' + (count ? ' accent' : '')}
                panel="filters"
                trigger={
                  <>
                    <SlidersHorizontal size={17} />
                    <span>Filtres</span>
                    {count > 0 && <b>{count}</b>}
                  </>
                }
              >
                {(close) => (
                  <>
                    <div className="flex items-center justify-between">
                      <div className="menu-label">Pistes à afficher</div>
                      <button className="reset-btn" onClick={resetFilters}>
                        Réinitialiser
                      </button>
                    </div>
                    <div className="track-options">
                      {plan.tracks.map((t) => (
                        <label key={t.id} className="menu-item">
                          <input
                            type="checkbox"
                            checked={valid.includes(t.id)}
                            onChange={(e) =>
                              setFilter(e.target.checked ? [...valid, t.id] : valid.filter((id) => id !== t.id))
                            }
                          />
                          <i className={'dot tone-' + t.color} />
                          {t.name}
                        </label>
                      ))}
                    </div>
                    <label className="date-field">
                      Prestataire
                      <select value={providerFilter} onChange={(e) => setProviderFilter(e.target.value)}>
                        <option value="">Tous les prestataires</option>
                        {plan.providers.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button className="btn primary filter-done" onClick={close}>
                      Afficher {plural(moments.length, 'moment')}
                    </button>
                  </>
                )}
              </Popover>
              {conflictIds.size > 0 && (
                <IconButton
                  label="Conflits d’horaires"
                  className="alert-btn"
                  onClick={() => open({ kind: 'conflicts' })}
                >
                  <TriangleAlert size={18} />
                </IconButton>
              )}
            </>
          )}
        </div>
        <div className="toolbar-right">
          {!retro && !list && (
            <div className="zoom">
              <IconButton label="Réduire le zoom" disabled={zoom <= 50} onClick={() => setZoom(zoom - 25)}>
                <Minus size={16} />
              </IconButton>
              <button
                title="Recadrer la grille"
                onClick={() => {
                  setZoom(100);
                  setCenter(center + 1);
                }}
              >
                {zoom}%
              </button>
              <IconButton label="Agrandir le zoom" disabled={zoom >= 250} onClick={() => setZoom(zoom + 25)}>
                <Plus size={16} />
              </IconButton>
            </div>
          )}
          <IconButton
            className="expand-btn"
            label={large ? 'Quitter le plein écran' : 'Plein écran'}
            onClick={() => setLarge(!large)}
          >
            {large ? <Minimize size={18} /> : <Maximize size={18} />}
          </IconButton>
          <span className="divider" />
          {music && (
            <button
              className="btn playlist-launch"
              aria-label="Playlist DJ"
              title={
                music.pending ? `Playlist DJ · ${plural(music.pending, 'proposition')} à valider` : 'Playlist DJ'
              }
              onClick={() => music.open({ page: 'playlist' })}
            >
              <Music2 size={17} />
              <span>Playlist DJ</span>
              {music.pending > 0 && (
                <b title={plural(music.pending, 'proposition') + ' à valider'}>{music.pending}</b>
              )}
            </button>
          )}
          {retro ? (
            !readOnly && (
              <button
                className="btn retro-add"
                onClick={() =>
                  open({
                    kind: 'task',
                    value: { id: newId(), name: '', day: day < 0 ? -30 : 7, done: false, provider: '' },
                  })
                }
              >
                <Plus size={17} />
                <span>
                  <span className="task-prefix">Ajouter une </span>tâche
                </span>
              </button>
            )
          ) : (
            <button
              className="btn play-btn"
              disabled={!moments.length}
              onClick={play}
              aria-label={playing ? 'Pause' : 'Lecture'}
            >
              {playing ? <Pause size={16} /> : <Play size={16} />}
              <span>{playing ? 'Pause' : 'Lecture'}</span>
            </button>
          )}
          {!readOnly && (
            <button className="btn primary new-moment" onClick={newMoment}>
              <Plus size={19} />
              <span>Ajouter un moment</span>
            </button>
          )}
        </div>
      </div>
      {retro && (
        <RetroTimeline
          {...props}
          before={day < 0}
          showDay={(d) => {
            setList(false);
            changeDay(d);
          }}
        />
      )}
      {!retro && (count > 0 || day !== 0) && (
        <div className="filter-row">
          <span>
            <CalendarDays size={15} />
            {displayDate(isoAt(plan.date, day))}
          </span>
          {providerFilter && (
            <button onClick={() => setProviderFilter('')}>
              {providerOf(plan, providerFilter)?.name}
              <X size={13} />
            </button>
          )}
          {valid.length > 0 && (
            <button onClick={() => setFilter([])}>
              {plural(valid.length, 'piste')}
              <X size={13} />
            </button>
          )}
          {day !== 0 && (
            <button onClick={() => changePhase(Math.sign(day))}>
              {day < 0 ? 'Retour au rétroplanning' : 'Retour au suivi après l’événement'}
            </button>
          )}
          {day !== 0 && (
            <button className="ml-auto" onClick={() => changeDay(0)}>
              Revenir au jour J
            </button>
          )}
        </div>
      )}
      {!retro && (
        <div className="schedule-box">
          {!list && moments.length > 0 && (
            <div className="schedule-summary">
              <div>
                <span>Progression de la journée</span>
                <div className="day-progress">
                  <strong>{progress}%</strong>
                  <div>
                    <i style={{ width: `${progress}%` }} />
                  </div>
                </div>
              </div>
              <div className="next-moment">
                <span>{next ? 'Prochain moment' : 'Fin de la journée'}</span>
                <strong>{next ? `${next.name} · ${time(next.start)}` : time(last)}</strong>
                <span>
                  {plural(moments.length, 'moment')} · {plural(tracks.length, 'piste')}
                  <span className="day-range">
                    {' '}
                    · {time(first)} – {time(last)}
                    {last >= 1440 ? ' (+1)' : ''}
                  </span>
                </span>
              </div>
            </div>
          )}
          {!readOnly && <DayTasks {...props} />}
          {list ? (
            <>
              <ListView {...props} moments={moments} />
              {footer()}
            </>
          ) : (
            <Timeline
              {...props}
              key={scope}
              tracks={tracks}
              moments={moments}
              zoom={zoom}
              center={center}
              cursor={cursor}
              seek={(n) => {
                setCursor(n);
                setFollow(playing);
              }}
              following={player && follow}
              addTrack={addTrack}
              conflictIds={conflictIds}
            >
              {footer}
            </Timeline>
          )}
        </div>
      )}
      {player && !retro && (
        <div className="player" aria-label="Lecture de la journée">
          <div className="player-context">
            <b>{time(cursor)}</b>
            <span>
              {active
                .map((m) => {
                  const song = music?.byMoment.get(m.id)?.[0];
                  return song ? `${m.name} · ${song.title}` : m.name;
                })
                .join(' · ') || (next ? `À suivre : ${next.name} à ${time(next.start)}` : 'Fin de la journée')}
            </span>
          </div>
          <input
            type="range"
            aria-label="Position de lecture"
            value={clamp(cursor, first, last)}
            min={first}
            max={last}
            onChange={(e) => {
              setCursor(+e.target.value);
              setFollow(true);
            }}
          />
          <div className="player-controls">
            <IconButton
              label="Revenir au début"
              onClick={() => {
                setCursor(first);
                setFollow(true);
              }}
            >
              <RotateCcw size={16} />
            </IconButton>
            <IconButton label="Moment précédent" onClick={() => jump(true)}>
              <SkipBack size={16} />
            </IconButton>
            <IconButton
              label={playing ? 'Suspendre la lecture' : 'Reprendre la lecture'}
              className="player-play"
              onClick={play}
            >
              {playing ? <Pause size={17} /> : <Play size={17} />}
            </IconButton>
            <IconButton label="Moment suivant" onClick={() => jump(false)}>
              <SkipForward size={16} />
            </IconButton>
            <button
              className="speed"
              title="Vitesse de lecture"
              onClick={() => setSpeed(speed === 4 ? 1 : speed * 2)}
            >
              {speed}×
            </button>
            <IconButton label="Fermer la lecture" onClick={closePlayer}>
              <X size={18} />
            </IconButton>
          </div>
        </div>
      )}
    </section>
  );
}
