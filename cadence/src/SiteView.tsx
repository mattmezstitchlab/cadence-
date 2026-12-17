import { Fragment, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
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

function DayView({ view, preview }: { view: SiteViewData; preview: boolean }) {
  const now = useNow();
  const timezone = view.timezone || 'Europe/Paris';
  const [simulation, setSimulation] = useState<number | null>(null);
  const localDate = new Intl.DateTimeFormat('sv-SE', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const offset = Math.round((Date.parse(localDate) - Date.parse(view.date)) / 86400000);
  const minute = preview && simulation !== null ? simulation : zonedMinutes(now, timezone);
  const absolute = preview && simulation !== null ? simulation : offset * 1440 + minute;
  const running = view.program.map(moment => {
    const start = moment.day * 1440 + asMinutes(moment.start);
    let end = moment.day * 1440 + asMinutes(moment.end);
    if (end < start) end += 1440;
    return { moment, start, end };
  }).filter(item => Number.isFinite(item.start) && item.end > item.start).sort((a,b) => a.start-b.start);
  const current = running.find(item => item.start <= absolute && absolute < item.end)?.moment || null;
  const next = running.find(item => item.start > absolute)?.moment || null;
  const point = (m: number, radius: number) => [160 + radius * Math.sin(m * Math.PI / 720), 160 - radius * Math.cos(m * Math.PI / 720)];
  const clock = preview && simulation !== null ? String(Math.floor(minute / 60)).padStart(2,'0') + ':' + String(minute % 60).padStart(2,'0') : zonedClock(now, timezone);
  const blocks: Record<string, ReactNode> = {
    clock: (
      <section className="site-clock-block">
        <p className="site-kicker">Heure locale</p>
        <svg viewBox="0 0 320 320" role="img" aria-label={clock + ' — ' + (current?.name || 'Aucun moment en cours')} style={{width:'100%',maxWidth:340,display:'block',margin:'0 auto'}}>
          <circle cx="160" cy="160" r="127" fill="none" stroke="currentColor" opacity=".15" />
          {Array.from({length:96}, (_,i) => {
            const [x1,y1] = point(i*15,119), [x2,y2] = point(i*15,i%4===0?108:115);
            return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="currentColor" opacity={i%4===0?.65:.2}/>;
          })}
          {running.map(({start,end},i) => {
            const base = (preview && simulation !== null ? 0 : offset)*1440;
            const from = Math.max(0,start-base), to = Math.min(1440,end-base);
            if (!(to>from)) return null;
            const [x,y]=point(from,136), [ex,ey]=point(Math.min(to,from+1439.99),136);
            return <path key={i} d={`M ${x} ${y} A 136 136 0 ${to-from>720?1:0} 1 ${ex} ${ey}`} fill="none" stroke={start<=absolute&&absolute<end?'#ad946c':'currentColor'} strokeWidth="8" opacity={start<=absolute&&absolute<end?1:.22}/>;
          })}
          {[0,6,12,18].map(h=>{const [x,y]=point(h*60,94);return <text key={h} x={x} y={y+4} textAnchor="middle" fontSize="11" fill="currentColor">{String(h).padStart(2,'0')}</text>})}
          <circle cx={point(minute,136)[0]} cy={point(minute,136)[1]} r="6" fill="#ad946c"/>
          <text x="160" y="139" textAnchor="middle" fontSize="10" letterSpacing="3" fill="currentColor">JOUR J</text>
          <text x="160" y="180" textAnchor="middle" fontSize={clock.length>5?34:43} fontFamily="Georgia" fill="currentColor">{clock}</text>
        </svg>
        {preview && <div style={{display:'grid',gap:8}}>
          <label>Simulation du Jour J <input aria-label="Heure simulée" type="range" min={0} max={1439} step={1} value={minute} onChange={event=>setSimulation(Number(event.target.value))} style={{width:'100%'}} /></label>
          <button type="button" className="btn" onClick={()=>setSimulation(simulation===null?720:null)}>{simulation===null?'Simuler la journée':'Revenir à l’heure réelle'}</button>
        </div>}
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
        <Fragment key={id}>{blocks[id] || null}</Fragment>
      ))}
    </>
  );
}

function AfterView({ view }: { view: SiteViewData }) {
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
        <Fragment key={id}>{blocks[id] || null}</Fragment>
      ))}
    </>
  );
}

export function SiteCanvas({
  view,
  reply,
  preview = false,
}: {
  view: SiteViewData;
  reply?: (status: 'confirmed' | 'declined') => Promise<void>;
  preview?: boolean;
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
        <DayView view={view} preview={preview} />
      ) : phase === 'after' ? (
        <AfterView view={view} />
      ) : (
        view.sections.map((id) => <Fragment key={id}>{before[id]}</Fragment>)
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
