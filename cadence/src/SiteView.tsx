import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Pencil } from 'lucide-react';
import './site.css';

export type SiteMoment = { name: string; day: number; start: string; end: string; place: string };

export type SiteViewData = {
  title: string;
  date: string;
  format: string;
  tone: 'ink' | 'paper';
  titleFont: 'serif' | 'sans';
  sections: string[];
  cover: { image: string; fallback: string; venue: string } | null;
  story: string;
  program: SiteMoment[];
  places: { venue: string; address: string; routes: string; parking: string } | null;
  practical: string;
  stay: string;
  gallery: string[];
  team: { name: string; role: string }[];
  music: { title: string; artist: string }[];
  links: { label: string; url: string }[];
  pot: string;
  rsvp: boolean;
  greeting?: string;
  phase?: 'before' | 'day' | 'after';
  timezone?: string;
  banner?: string;
  flash?: string;
  useful?: string;
  seat?: { table: string; places: number } | null;
  thanks?: string;
  memories?: string;
  videos?: { label: string; url: string }[];
};

const labels: Record<string, string> = {
  story: 'Présentation',
  program: 'Programme',
  places: 'Lieux et itinéraires',
  practical: 'Informations pratiques',
  stay: 'Hébergements et transports',
  gallery: 'Galerie',
  team: 'Équipe et prestataires',
  music: 'Musique',
  links: 'Liens utiles',
  flash: 'Dernière minute',
  useful: 'Informations utiles',
  thanks: 'Remerciements',
  memories: 'Souvenirs',
  album: 'Album',
  videos: 'Vidéos',
  playlist: 'Playlist',
  seat: 'Ma table',
};

function dayLabel(day: number) {
  if (day === 0) return 'Jour J';
  if (day === -1) return 'La veille';
  if (day === 1) return 'Le lendemain';
  return day > 0 ? `J+${day}` : `J${day}`;
}

function countdown(date: string) {
  const target = Date.parse(`${date}T00:00:00`);
  if (!Number.isFinite(target)) return '';
  const now = new Date();
  const days = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
  if (days > 1) return `Dans ${days} jours`;
  if (days === 1) return 'Demain';
  if (days === 0) return 'Aujourd’hui';
  return 'L’événement a eu lieu';
}

function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

function zonedClock(now: Date, timezone: string) {
  return new Intl.DateTimeFormat('fr-FR', {
    timeZone: timezone || 'Europe/Paris',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).format(now);
}

function zonedMinutes(now: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone || 'Europe/Paris',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const hour = Number(parts.find((part) => part.type === 'hour')?.value || 0);
  const minute = Number(parts.find((part) => part.type === 'minute')?.value || 0);
  return hour * 60 + minute;
}

function asMinutes(value: string) {
  const [hour, minute] = value.split(':').map(Number);
  return hour * 60 + minute;
}

function programList(moments: SiteMoment[]) {
  return (
    <div className="site-program">
      {[...moments]
        .sort((a, b) => a.day - b.day || a.start.localeCompare(b.start))
        .map((moment) => (
          <p className="site-program-moment" key={`${moment.day}-${moment.start}-${moment.name}`}>
            <b>
              {dayLabel(moment.day)} · {moment.start}–{moment.end}
            </b>
            <span>
              {moment.name}
              {moment.place ? ` · ${moment.place}` : ''}
            </span>
          </p>
        ))}
    </div>
  );
}

function placesBlock(places: NonNullable<SiteViewData['places']>) {
  return (
    <>
      {places.venue && <p>{places.venue}</p>}
      {places.address && <p>{places.address}</p>}
      {places.routes && <p>{places.routes}</p>}
      {places.parking && <p>{places.parking}</p>}
    </>
  );
}

function musicList(songs: SiteViewData['music']) {
  return songs.map((song) => (
    <p key={`${song.title}-${song.artist}`}>
      {song.title} · {song.artist}
    </p>
  ));
}

function EditableSection({id,children,onEdit}:{id:string;children:ReactNode;onEdit?:(id:string)=>void}){
 if(!onEdit||!children)return <>{children}</>;
 return <div className="site-editable-section"><button type="button" className="site-edit-section" aria-label={'Modifier '+(labels[id]||id)} onClick={()=>onEdit(id)} title={'Modifier '+(labels[id]||id)}><Pencil size={15}/></button>{children}</div>;
}

function DayView({ view,onEdit }: { view: SiteViewData;onEdit?:(id:string)=>void }) {
  const now = useNow();
  const timezone = view.timezone || 'Europe/Paris';
  const minute = zonedMinutes(now, timezone);
  const running = view.program.filter((moment) => moment.day === 0);
  const current = running.find((moment) => asMinutes(moment.start) <= minute && minute < asMinutes(moment.end)) || null;
  const next = running.find((moment) => asMinutes(moment.start) > minute) || null;
  const blocks: Record<string, ReactNode> = {
    clock: (
      <section className="site-clock-block">
        <p className="site-kicker">Heure locale</p>
        <p className="site-clock">{zonedClock(now, timezone)}</p>
      </section>
    ),
    now: (
      <section>
        <h2>En ce moment</h2>
        <div className="site-now">
          <article>
            <p className="site-kicker">Moment actuel</p>
            {current ? (
              <p>
                <b>
                  {current.start}–{current.end}
                </b>
                <span>
                  {current.name}
                  {current.place ? ` · ${current.place}` : ''}
                </span>
              </p>
            ) : (
              <p>Aucun moment en cours.</p>
            )}
          </article>
          <article>
            <p className="site-kicker">Prochain moment</p>
            {next ? (
              <p>
                <b>
                  {next.start}–{next.end}
                </b>
                <span>
                  {next.name}
                  {next.place ? ` · ${next.place}` : ''}
                </span>
              </p>
            ) : (
              <p>Aucun moment ensuite.</p>
            )}
          </article>
        </div>
      </section>
    ),
    program: view.program.length > 0 ? (
      <section>
        <h2>{labels.program}</h2>
        {programList(view.program)}
      </section>
    ) : null,
    flash: view.flash ? (
      <section>
        <h2>{labels.flash}</h2>
        <p>{view.flash}</p>
      </section>
    ) : null,
    seat: (
      <section>
        <h2>{labels.seat}</h2>
        {view.seat ? (
          view.seat.table ? (
            <p>
              <b>{view.seat.table}</b>
              {view.seat.places > 0 ? (
                <span>{view.seat.places > 1 ? `${view.seat.places} places` : '1 place'}</span>
              ) : null}
            </p>
          ) : (
            <p>Votre place n’est pas encore indiquée.</p>
          )
        ) : (
          <p>Votre table apparaît avec votre lien personnel.</p>
        )}
      </section>
    ),
    places: view.places && Object.values(view.places).some(Boolean) ? (
      <section>
        <h2>{labels.places}</h2>
        {placesBlock(view.places)}
      </section>
    ) : null,
    music: view.music.length > 0 ? (
      <section>
        <h2>{labels.music}</h2>
        {musicList(view.music)}
      </section>
    ) : null,
    useful: view.useful ? (
      <section>
        <h2>{labels.useful}</h2>
        <p>{view.useful}</p>
      </section>
    ) : null,
  };
  return (
    <>
      <header className={`site-live-head ${view.banner ? 'has-image' : ''}`}>
        {view.banner && <img src={view.banner} alt="" />}
        <div>
          {view.format && <p>{view.format}</p>}
          <h1>{view.title}</h1>
        </div>
      </header>
      {view.sections.map((id) => (
        <EditableSection key={id} id={id} onEdit={onEdit}>{blocks[id] || null}</EditableSection>
      ))}
    </>
  );
}

function AfterView({ view,onEdit }: { view: SiteViewData;onEdit?:(id:string)=>void }) {
  const blocks: Record<string, ReactNode> = {
    thanks: view.thanks ? (
      <section>
        <h2>{labels.thanks}</h2>
        <p>{view.thanks}</p>
      </section>
    ) : null,
    memories: view.memories ? (
      <section>
        <h2>{labels.memories}</h2>
        <p>{view.memories}</p>
      </section>
    ) : null,
    album: view.gallery.length > 0 ? (
      <section>
        <h2>{labels.album}</h2>
        <div className="site-gallery">
          {view.gallery.map((src) => (
            <img key={src.slice(0, 48)} src={src} alt="" />
          ))}
        </div>
      </section>
    ) : null,
    videos: view.videos && view.videos.length > 0 ? (
      <section>
        <h2>{labels.videos}</h2>
        {view.videos.map((video) => (
          <p key={video.url}>
            <a href={video.url}>{video.label}</a>
          </p>
        ))}
      </section>
    ) : null,
    playlist: view.music.length > 0 ? (
      <section>
        <h2>{labels.playlist}</h2>
        {musicList(view.music)}
      </section>
    ) : null,
  };
  return (
    <>
      <header className={`site-live-head ${view.banner ? 'has-image' : ''}`}>
        {view.banner && <img src={view.banner} alt="" />}
        <div>
          {view.format && <p>{view.format}</p>}
          <h1>{view.title}</h1>
          <p>Après</p>
        </div>
      </header>
      {view.sections.map((id) => (
        <EditableSection key={id} id={id} onEdit={onEdit}>{blocks[id] || null}</EditableSection>
      ))}
    </>
  );
}

export function SiteCanvas({
  view,
  reply,
  preview = false,
  onEditSection,
}: {
  view: SiteViewData;
  reply?: (status: 'confirmed' | 'declined') => Promise<void>;
  preview?: boolean;
  onEditSection?:(id:string)=>void;
}) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const date = view.date
    ? new Date(`${view.date}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
    : '';
  const phase = view.phase === 'day' || view.phase === 'after' ? view.phase : 'before';
  async function send(status: 'confirmed' | 'declined') {
    if (busy) return;
    if (preview || !reply) {
      setMessage('Aperçu uniquement : aucune réponse RSVP n’est envoyée ni enregistrée.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      await reply(status);
      setMessage('Votre réponse est enregistrée dans la liste des invités.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Réponse impossible.');
    } finally {
      setBusy(false);
    }
  }
  const before: Record<string, ReactNode> = {
    cover: (
      <>
        {view.sections.includes('cover') && view.cover && (
          <header className={`site-cover ${view.cover.image || view.cover.fallback ? 'has-image' : ''}`}>
            {(view.cover.image || view.cover.fallback) && <img src={view.cover.image || view.cover.fallback} alt="" />}
            <div className="site-cover-copy">
              {view.format && <p>{view.format}</p>}
              <h1>{view.title}</h1>
              <p>
                {date}
                {view.cover.venue ? ` · ${view.cover.venue}` : ''}
              </p>
              <p className="site-count">{countdown(view.date)}</p>
            </div>
          </header>
        )}
      </>
    ),
    story: (
      <>
        {view.sections.includes('story') && view.story && (
          <section>
            <h2>{labels.story}</h2>
            <p>{view.story}</p>
          </section>
        )}
      </>
    ),
    program: (
      <>
        {view.sections.includes('program') && view.program.length > 0 && (
          <section>
            <h2>{labels.program}</h2>
            {programList(view.program)}
          </section>
        )}
      </>
    ),
    places: (
      <>
        {view.sections.includes('places') && view.places && Object.values(view.places).some(Boolean) && (
          <section>
            <h2>{labels.places}</h2>
            {placesBlock(view.places)}
          </section>
        )}
      </>
    ),
    practical: (
      <>
        {view.sections.includes('practical') && view.practical && (
          <section>
            <h2>{labels.practical}</h2>
            <p>{view.practical}</p>
          </section>
        )}
      </>
    ),
    stay: (
      <>
        {view.sections.includes('stay') && view.stay && (
          <section>
            <h2>{labels.stay}</h2>
            <p>{view.stay}</p>
          </section>
        )}
      </>
    ),
    gallery: (
      <>
        {view.sections.includes('gallery') && view.gallery.length > 0 && (
          <section>
            <h2>{labels.gallery}</h2>
            <div className="site-gallery">
              {view.gallery.map((src) => (
                <img key={src.slice(0, 48)} src={src} alt="" />
              ))}
            </div>
          </section>
        )}
      </>
    ),
    team: (
      <>
        {view.sections.includes('team') && view.team.length > 0 && (
          <section>
            <h2>{labels.team}</h2>
            {view.team.map((person) => (
              <p key={person.name}>
                <b>{person.name}</b>
                {person.role ? <span>{person.role}</span> : null}
              </p>
            ))}
          </section>
        )}
      </>
    ),
    music: (
      <>
        {view.sections.includes('music') && view.music.length > 0 && (
          <section>
            <h2>Suggestions musicales</h2>
            {musicList(view.music)}
          </section>
        )}
      </>
    ),
    links: (
      <>
        {view.sections.includes('links') && (view.links.length > 0 || view.pot) && (
          <section>
            <h2>{labels.links}</h2>
            {view.links.map((link) => (
              <p key={link.url}>
                <a href={link.url}>{link.label}</a>
              </p>
            ))}
            {view.pot && (
              <p>
                <a href={view.pot}>Cagnotte</a>
              </p>
            )}
          </section>
        )}
      </>
    ),
    rsvp: (
      <>
        {view.rsvp && (reply || preview) && (
          <section>
            <h2>Confirmation de présence</h2>
            {view.greeting && <p>Bonjour {view.greeting}</p>}
            <form
              onSubmit={(event) => {
                event.preventDefault();
              }}
            >
              <div className="site-rsvp">
                <button type="button" className="btn primary" disabled={busy} onClick={() => void send('confirmed')}>
                  Je serai présent
                </button>
                <button type="button" className="btn" disabled={busy} onClick={() => void send('declined')}>
                  Je ne pourrai pas venir
                </button>
              </div>
              {message && <p role="status">{message}</p>}
            </form>
          </section>
        )}
      </>
    ),
  };
  return (
    <article className={`public-site tone-${view.tone} font-${view.titleFont} phase-${phase}`}>
      {phase === 'day' ? (
        <DayView view={view} onEdit={preview?onEditSection:undefined}/>
      ) : phase === 'after' ? (
        <AfterView view={view} onEdit={preview?onEditSection:undefined}/>
      ) : (
        view.sections.map((id) => <EditableSection key={id} id={id} onEdit={preview?onEditSection:undefined}>{before[id]}</EditableSection>)
      )}
    </article>
  );
}

export function PublicSite() {
  const params = new URLSearchParams(window.location.search);
  const key = params.get('site') || '';
  const invite = params.get('invite') || '';
  const [view, setView] = useState<SiteViewData | null>();
  const [problem, setProblem] = useState('');
  useEffect(() => {
    let live = true;
    const query = new URLSearchParams({ key });
    if (invite) query.set('invite', invite);
    fetch(`/api/site?${query}`)
      .then(async (response) => {
        const body = await response.json().catch(() => null);
        if (!response.ok) throw new Error(body?.error || 'Mini-site introuvable.');
        if (live) setView(body);
      })
      .catch((error: unknown) => {
        if (!live) return;
        setProblem(error instanceof Error ? error.message : 'Mini-site introuvable.');
        setView(null);
      });
    return () => {
      live = false;
    };
  }, [key, invite]);
  async function reply(status: 'confirmed' | 'declined') {
    const response = await fetch('/api/site', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key, invite, status }),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok || !body?.ok) throw new Error(body?.error || 'Réponse impossible.');
  }
  if (problem) return <p className="public-site-status" role="alert">{problem}</p>;
  if (!view) return <p className="public-site-status">Chargement du mini-site…</p>;
  return <SiteCanvas view={view} reply={invite ? reply : undefined} />;
}
