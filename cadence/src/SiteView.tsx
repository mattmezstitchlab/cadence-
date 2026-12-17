import { Fragment, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import './site.css';

export type SiteViewData = {
  title: string;
  date: string;
  format: string;
  tone: 'ink' | 'paper';
  titleFont: 'serif' | 'sans';
  sections: string[];
  cover: { image: string; fallback: string; venue: string } | null;
  story: string;
  program: { name: string; day: number; start: string; end: string; place: string }[];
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
};

const labels: Record<string, string> = {
  story: 'Présentation',
  program: 'Programme',
  places: 'Lieux et itinéraires',
  practical: 'Informations pratiques',
  stay: 'Hébergements et transports',
  gallery: 'Galerie',
  team: 'Équipe et prestataires',
  music: 'Suggestions musicales',
  links: 'Liens utiles',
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
  return (
    <article className={`public-site tone-${view.tone} font-${view.titleFont}`}>
      {view.sections.map((id) => {
        const sections: Record<string, ReactNode> = {
        cover: (<>{view.sections.includes('cover') && view.cover && (
        <header className={`site-cover ${view.cover.image || view.cover.fallback ? "has-image" : ""}`}>
          {(view.cover.image || view.cover.fallback) && (
            <img src={view.cover.image || view.cover.fallback} alt="" />
          )}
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
      )}</>),
        story: (<>{view.sections.includes('story') && view.story && (
        <section>
          <h2>{labels.story}</h2>
          <p>{view.story}</p>
        </section>
      )}</>),
        program: (<>{view.sections.includes('program') && view.program.length > 0 && (
        <section>
          <h2>{labels.program}</h2>
          <div className="site-program">
          {[...view.program].sort((a,b) => a.day - b.day || a.start.localeCompare(b.start)).map((moment) => (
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
        </section>
      )}</>),
        places: (<>{view.sections.includes('places') && view.places && Object.values(view.places).some(Boolean) && (
        <section>
          <h2>{labels.places}</h2>
          {view.places.venue && <p>{view.places.venue}</p>}
          {view.places.address && <p>{view.places.address}</p>}
          {view.places.routes && <p>{view.places.routes}</p>}
          {view.places.parking && <p>{view.places.parking}</p>}
        </section>
      )}</>),
        practical: (<>{view.sections.includes('practical') && view.practical && (
        <section>
          <h2>{labels.practical}</h2>
          <p>{view.practical}</p>
        </section>
      )}</>),
        stay: (<>{view.sections.includes('stay') && view.stay && (
        <section>
          <h2>{labels.stay}</h2>
          <p>{view.stay}</p>
        </section>
      )}</>),
        gallery: (<>{view.sections.includes('gallery') && view.gallery.length > 0 && (
        <section>
          <h2>{labels.gallery}</h2>
          <div className="site-gallery">
            {view.gallery.map((src) => (
              <img key={src.slice(0, 48)} src={src} alt="" />
            ))}
          </div>
        </section>
      )}</>),
        team: (<>{view.sections.includes('team') && view.team.length > 0 && (
        <section>
          <h2>{labels.team}</h2>
          {view.team.map((person) => (
            <p key={person.name}>
              <b>{person.name}</b>
              {person.role ? <span>{person.role}</span> : null}
            </p>
          ))}
        </section>
      )}</>),
        music: (<>{view.sections.includes('music') && view.music.length > 0 && (
        <section>
          <h2>{labels.music}</h2>
          {view.music.map((song) => (
            <p key={`${song.title}-${song.artist}`}>
              {song.title} · {song.artist}
            </p>
          ))}
        </section>
      )}</>),
        links: (<>{view.sections.includes('links') && (view.links.length > 0 || view.pot) && (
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
      )}</>),
        rsvp: (<>{view.rsvp && (reply || preview) && (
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
      )}</>),
        };
        return <Fragment key={id}>{sections[id]}</Fragment>;
      })}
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
