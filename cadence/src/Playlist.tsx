import { useMemo, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Check,
  Copy,
  Download,
  LoaderCircle,
  Music2,
  Pencil,
  Plus,
  RefreshCw,
} from 'lucide-react';
import type { Plan } from './model';
import { dayName, displayDate, musicAccess, plural, time } from './model';
import { ConfirmDelete, Dialog, Empty, IconButton, Logo } from './ui';
import { exportPlaylist, groupSongs, MusicContext, ordered, usePlaylist } from './music';
import type { MusicPage, MusicView, PlaylistState, Program, Song } from './music';
import './playlist.css';

function blank(momentId = ''): Song {
  return { id: '', title: '', artist: '', url: '', author: '', momentId, pending: false };
}
export function MusicProvider({ plan, children }: { plan?: Plan; children: ReactNode }) {
  const state = usePlaylist(plan?.id);
  const [view, setView] = useState<MusicView | null>(null);
  const songs = useMemo(() => state.data?.songs.filter((s) => !s.pending) ?? [], [state.data]);
  const byMoment = useMemo(() => groupSongs(songs, plan?.moments ?? []), [songs, plan?.moments]);
  if (!plan) return children;
  const pending = (state.data?.songs.length ?? 0) - songs.length;
  const open = (next: MusicView) => {
    state.clear();
    setView(next);
    void state.reload();
  };
  return (
    <MusicContext.Provider value={{ pending, byMoment, visible: !!view, open }}>
      {children}
      {view && (
        <PlaylistDialog
          plan={plan}
          initial={view}
          state={state}
          close={() => {
            if (!state.saving) setView(null);
          }}
        />
      )}
    </MusicContext.Provider>
  );
}
function Status({ state }: { state: PlaylistState }) {
  if (state.syncError)
    return (
      <div className="music-error" role="alert">
        {state.syncError}
        <button className="btn" onClick={() => void state.reload()}>
          Réessayer
        </button>
      </div>
    );
  if (!state.data) return <Empty icon={<LoaderCircle className="spin" />}>Chargement de la playlist…</Empty>;
  return null;
}
function MomentOptions({ plan }: { plan: Program }) {
  return (
    <>
      <option value="">Au choix du DJ</option>
      {ordered(plan.moments).map((m) => (
        <option key={m.id} value={m.id}>
          {dayName(m.day)} · {time(m.start)} · {m.name}
        </option>
      ))}
    </>
  );
}
function SongForm({
  initial,
  plan,
  state,
  finish,
  cancel,
  guest = false,
}: {
  initial: Song;
  plan: Program;
  state: PlaylistState;
  finish: () => void;
  cancel?: () => void;
  guest?: boolean;
}) {
  const [song, setSong] = useState(initial);
  const invalidUrl = !!song.url.trim() && !/^https:\/\/[^\s/]+/i.test(song.url.trim());
  const disabled =
    state.saving || invalidUrl || !song.artist.trim() || !song.title.trim() || (guest && !song.author.trim());
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (disabled) return;
    if (await state.mutate(song.id ? 'PUT' : 'POST', { action: 'edit', id: song.id, song })) finish();
  }
  return (
    <form className="song-form" onSubmit={submit}>
      <div className="form-body">
        {guest && (
          <label>
            Votre prénom
            <input
              autoComplete="given-name"
              required
              maxLength={70}
              value={song.author}
              onChange={(e) => setSong({ ...song, author: e.target.value })}
            />
          </label>
        )}
        <div className="form-cols">
          <label>
            Titre du morceau
            <input
              required
              autoFocus={!guest}
              maxLength={140}
              value={song.title}
              onChange={(e) => setSong({ ...song, title: e.target.value })}
            />
          </label>
          <label>
            Artiste
            <input
              required
              maxLength={120}
              value={song.artist}
              onChange={(e) => setSong({ ...song, artist: e.target.value })}
            />
          </label>
        </div>
        <label>
          {guest ? 'Moment souhaité' : 'Moment du planning'}
          <select value={song.momentId} onChange={(e) => setSong({ ...song, momentId: e.target.value })}>
            <MomentOptions plan={plan} />
          </select>
        </label>
        <label>
          Lien d’écoute (facultatif)
          <input
            type="url"
            maxLength={1500}
            placeholder="https://"
            value={song.url}
            onChange={(e) => setSong({ ...song, url: e.target.value })}
          />
          {invalidUrl && <span className="red">Utilisez un lien HTTPS.</span>}
        </label>
        {guest && state.error && (
          <p className="error-box" role="alert">
            {state.error}
          </p>
        )}
      </div>
      <div className="dialog-actions">
        {cancel && (
          <button type="button" className="btn subtle" onClick={cancel} disabled={state.saving}>
            Annuler
          </button>
        )}
        <button className="btn primary" type="submit" disabled={disabled}>
          {state.saving && <LoaderCircle className="spin" size={16} />}
          {guest ? 'Envoyer ma proposition' : song.id ? 'Enregistrer' : 'Ajouter à la playlist'}
        </button>
      </div>
    </form>
  );
}
function ShareMusic({ audience, state }: { audience: 'dj' | 'guest'; state: PlaylistState }) {
  const [feedback, setFeedback] = useState('');
  const guest = audience === 'guest';
  const key = guest ? state.data?.guestKey : state.data?.djKey;
  const url = new URL(window.location.pathname, window.location.origin);
  if (key) url.searchParams.set(guest ? 'musique' : 'dj', key);
  const toggle = () => {
    setFeedback('');
    void state.mutate('PUT', { action: 'share', audience, enable: !key });
  };
  async function copy() {
    try {
      await navigator.clipboard.writeText(url.toString());
      setFeedback('Lien copié');
      setTimeout(() => setFeedback(''), 2000);
    } catch {
      setFeedback('Sélectionnez et copiez le lien ci-dessus.');
    }
  }
  return (
    <section className="music-link">
      <strong>{guest ? 'Invités · proposer un titre' : 'DJ · consulter la playlist'}</strong>
      <p className="form-note">
        {guest
          ? 'Les invités choisissent un moment et proposent un morceau. Vous validez chaque proposition.'
          : 'Le DJ retrouve les titres validés, classés par horaire, et peut exporter la liste en CSV.'}
      </p>
      {key ? (
        <>
          <div className="share-field">
            <input
              aria-label={guest ? 'Lien invités' : 'Lien DJ'}
              readOnly
              value={url.toString()}
              onClick={(e) => e.currentTarget.select()}
            />
            <button className="btn" onClick={copy}>
              <Copy size={15} />
              Copier
            </button>
          </div>
          {feedback && <small role="status">{feedback}</small>}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <a href={url.toString()} target="_blank" rel="noopener noreferrer" className="inline-action">
              Aperçu <ArrowUpRight size={15} />
            </a>
            <button className="red" disabled={state.saving} onClick={toggle}>
              Désactiver le lien
            </button>
          </div>
        </>
      ) : (
        <button className="btn" disabled={state.saving} onClick={toggle}>
          {guest ? 'Créer le lien invités' : 'Créer le lien DJ'}
        </button>
      )}
    </section>
  );
}
function MusicList({
  plan,
  groups,
  state,
  edit,
}: {
  plan: Program;
  groups: Map<string, Song[]>;
  state?: PlaylistState;
  edit?: (s: Song) => void;
}) {
  return (
    <div className="music-list">
      {Array.from(groups, ([key, group]) => {
        const moment = plan.moments.find((m) => m.id === key);
        return (
          <section key={key}>
            <h3>
              {moment ? (
                <>
                  <span>
                    {dayName(moment.day)} · {time(moment.start)}
                  </span>{' '}
                  {moment.name}
                </>
              ) : (
                'Au choix du DJ'
              )}
            </h3>
            {group.map((song, i) => (
              <div className="song-row" key={song.id}>
                <span className="song-number">{String(i + 1).padStart(2, '0')}</span>
                <div className="song-meta">
                  <strong>{song.title}</strong>
                  <span>{song.artist}</span>
                  {song.author && <small>Proposé par {song.author}</small>}
                  {song.url && (
                    <a href={song.url} target="_blank" rel="noopener noreferrer">
                      {new URL(song.url).hostname} <ArrowUpRight size={13} />
                    </a>
                  )}
                </div>
                {state && edit && (
                  <div className="song-controls">
                    {song.pending ? (
                      <button
                        className="btn accept-song"
                        disabled={state.saving}
                        onClick={() => void state.mutate('PUT', { action: 'accept', id: song.id })}
                      >
                        <Check size={14} />
                        Valider
                      </button>
                    ) : (
                      group.length > 1 && (
                        <>
                          <IconButton
                            label={'Monter ' + song.title}
                            disabled={state.saving || !i}
                            onClick={() =>
                              void state.mutate('PUT', { action: 'move', direction: -1, id: song.id })
                            }
                          >
                            <ArrowUp size={15} />
                          </IconButton>
                          <IconButton
                            label={'Descendre ' + song.title}
                            disabled={state.saving || i === group.length - 1}
                            onClick={() =>
                              void state.mutate('PUT', { action: 'move', direction: 1, id: song.id })
                            }
                          >
                            <ArrowDown size={15} />
                          </IconButton>
                        </>
                      )
                    )}
                    <IconButton
                      label={'Modifier ' + song.title}
                      disabled={state.saving}
                      onClick={() => edit({ ...song, momentId: key })}
                    >
                      <Pencil size={15} />
                    </IconButton>
                    <ConfirmDelete
                      label={(song.pending ? 'Refuser ' : 'Supprimer ') + song.title}
                      disabled={state.saving}
                      remove={() => void state.mutate('DELETE', { id: song.id })}
                    />
                  </div>
                )}
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}
function PlaylistDialog({
  plan,
  initial,
  state,
  close,
}: {
  plan: Plan;
  initial: MusicView;
  state: PlaylistState;
  close: () => void;
}) {
  const [page, setPage] = useState<MusicPage>(initial.page);
  const [filter, setFilter] = useState(initial.momentId || '*');
  const [draft, setDraft] = useState<Song | null>(() => (initial.add ? blank(initial.momentId) : null));
  const songs = state.data?.songs ?? [];
  const selection = songs.filter((s) => !s.pending);
  const requests = songs.filter((s) => s.pending);
  const groups = groupSongs(page === 'pending' ? requests : selection, plan.moments);
  if (filter !== '*') for (const key of groups.keys()) if (key !== filter) groups.delete(key);
  function tab(id: MusicPage, label: string, count?: number) {
    return (
      <button
        type="button"
        aria-pressed={page === id}
        disabled={state.saving}
        onClick={() => {
          setPage(id);
          setFilter('*');
          state.clear();
        }}
      >
        {label}
        {count !== undefined && <b>{count}</b>}
      </button>
    );
  }
  function stopEdit() {
    if (state.saving) return;
    if (initial.add) return close();
    state.clear();
    setDraft(null);
  }
  const title = draft ? (draft.id ? 'Modifier le titre' : 'Ajouter un titre') : 'Playlist DJ';
  return (
    <Dialog title={title} wide close={draft ? stopEdit : close} error={state.error}>
      <Status state={state} />
      {state.data &&
        (draft ? (
          <SongForm
            initial={draft}
            plan={plan}
            state={state}
            cancel={stopEdit}
            finish={() => {
              setFilter('*');
              stopEdit();
            }}
          />
        ) : (
          <>
            <div className="music-tabs">
              {tab('playlist', 'Sélection', selection.length)}
              {tab('pending', 'Propositions', requests.length)}
              {tab('share', 'Partager')}
            </div>
            {page === 'share' ? (
              <div className="music-links">
                <ShareMusic audience="guest" state={state} />
                <ShareMusic audience="dj" state={state} />
              </div>
            ) : (
              <>
                <div className="music-tools">
                  <select
                    aria-label="Filtrer par moment"
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                  >
                    <option value="*">Tous les moments</option>
                    <MomentOptions plan={plan} />
                  </select>
                  <IconButton
                    label="Actualiser la playlist"
                    disabled={state.saving}
                    onClick={() => {
                      state.clear();
                      void state.reload();
                    }}
                  >
                    <RefreshCw size={16} />
                  </IconButton>
                </div>
                {groups.size ? (
                  <MusicList plan={plan} groups={groups} state={state} edit={setDraft} />
                ) : (
                  <Empty icon={<Music2 />}>
                    {page === 'pending' ? 'Aucune proposition en attente.' : 'Aucun titre dans cette sélection.'}
                  </Empty>
                )}
                <div className="dialog-actions music-footer">
                  {page === 'pending' ? (
                    <button className="btn primary" onClick={() => setPage('share')}>
                      Inviter à proposer un titre
                    </button>
                  ) : (
                    <>
                      <button
                        className="btn subtle"
                        disabled={!selection.length}
                        onClick={() => exportPlaylist(plan, groupSongs(selection, plan.moments))}
                      >
                        <Download size={16} />
                        Exporter CSV
                      </button>
                      <button
                        className="btn primary"
                        disabled={state.saving}
                        onClick={() => {
                          state.clear();
                          setDraft(blank(filter === '*' ? '' : filter));
                        }}
                      >
                        <Plus size={17} />
                        Ajouter un titre
                      </button>
                    </>
                  )}
                </div>
              </>
            )}
          </>
        ))}
    </Dialog>
  );
}
export function SharedMusic() {
  const state = usePlaylist();
  const guest = musicAccess.startsWith('invite=');
  const [sent, setSent] = useState(false);
  const plan = state.data?.event;
  const groups = groupSongs(state.data?.songs ?? [], plan?.moments ?? []);
  return (
    <main className="shared-music">
      <Logo />
      <Status state={state} />
      {plan && (
        <>
          <div className="music-heading">
            <span>
              {plan.title} · {displayDate(plan.date, 'short')}
            </span>
            <h1>{guest ? 'Proposer un morceau' : 'Playlist DJ'}</h1>
          </div>
          {guest ? (
            <section className="panel">
              {sent ? (
                <Empty icon={<Check />}>
                  <strong>Merci pour votre proposition !</strong>
                  <p>Les organisateurs la vérifieront avant de la transmettre au DJ.</p>
                  <button className="btn" onClick={() => setSent(false)}>
                    Proposer un autre titre
                  </button>
                </Empty>
              ) : (
                <>
                  <p className="form-note">
                    Choisissez le moment où vous aimeriez entendre ce morceau. Les organisateurs valideront la
                    sélection.
                  </p>
                  <SongForm guest plan={plan} state={state} initial={blank()} finish={() => setSent(true)} />
                </>
              )}
            </section>
          ) : (
            <section className="panel">
              <div className="panel-heading">
                <b>{plural(state.data?.songs.length ?? 0, 'titre')}</b>
                <button
                  className="btn primary"
                  disabled={!groups.size}
                  onClick={() => exportPlaylist(plan, groups)}
                >
                  <Download size={16} />
                  Exporter CSV
                </button>
              </div>
              {groups.size ? (
                <MusicList plan={plan} groups={groups} />
              ) : (
                <Empty icon={<Music2 />}>Les morceaux validés apparaîtront ici.</Empty>
              )}
            </section>
          )}
        </>
      )}
    </main>
  );
}
