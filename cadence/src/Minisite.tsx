import { OneDock } from './OneDock';
import { useEffect, useRef, useState } from 'react';
import type { Format, Plan } from './model';
import { request } from './model';
import type { Guest, SiteConfig, SitePhase } from './management';
import type { Commit } from './model';
import { cachedPhoto, rememberPhoto, watchPhotos } from './faces';
import { useMusic } from './music';
import { PASS_DAYS, defaultSite, hashToken, projectSite, sanitizeSite, timeZones } from '../server/site.js';
import { SiteCanvas, type SiteViewData } from './SiteView';
import { PublicMomentButton } from './ui';
import { readAccountIdentity } from './identity-account';
import { identityPresentation } from './identity';
import { eventModel } from '../server/model-templates.js';

const publicSiteOrigin = (() => {
  const value = import.meta.env.NEXT_PUBLIC_CADENCE_PUBLIC_ORIGIN?.trim() || '';
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.origin : '';
  } catch {
    return '';
  }
})();

const names: Record<string, string> = {
  cover: 'Couverture',
  story: 'Présentation',
  program: 'Programme',
  places: 'Lieux et itinéraires',
  rsvp: 'Confirmation de présence',
  practical: 'Informations pratiques',
  stay: 'Hébergements et transports',
  gallery: 'Galerie',
  team: 'Équipe et prestataires',
  music: 'Suggestions musicales',
  links: 'Liens utiles',
  clock: 'Horloge',
  now: 'Moment en cours',
  flash: 'Dernière minute',
  seat: 'Ma table',
  useful: 'Informations utiles',
  thanks: 'Remerciements',
  memories: 'Souvenirs',
  album: 'Album photo',
  videos: 'Vidéos',
  playlist: 'Playlist',
  guestbook: 'Livre d’or',
};

async function readFile(file: File) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || !file.size || file.size > 1500000)
    throw new Error('Choisissez une image JPEG, PNG ou WebP de 1,5 Mo maximum.');
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.onerror = () => reject(new Error('Fichier illisible.'));
    reader.readAsDataURL(file);
  });
  return { base64, type: file.type, name: file.name };
}

export function Minisite({
  plan,
  format,
  commit,
  saving,
}: {
  plan: Plan;
  format: Format;
  commit: Commit;
  saving: boolean;
}) {
  const music = useMusic();
  const [site, setSite] = useState<SiteConfig>(
    () => (sanitizeSite(plan.book.site) || defaultSite(plan.format_id)) as SiteConfig,
  );
  const [docs, setDocs] = useState(plan.book.docs);
  const [mode, setMode] = useState<'edit' | 'preview' | 'share'>('edit');
  const previewDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = previewDialog.current;
    if (mode === 'preview' && dialog && !dialog.open) dialog.showModal();
  }, [mode]);
  const [tools, setTools] = useState<'none' | 'sections' | 'settings'>('none');
  const [advanced, setAdvanced] = useState(false);
  const [frame, setFrame] = useState<'desktop' | 'mobile'>('desktop');
  const [phase, setPhase] = useState<SitePhase>('before');
  const [selected, setSelected] = useState('cover');
  const [dragged, setDragged] = useState<string | null>(null);
  const [problem, setProblem] = useState('');
  const [cardText, setCardText] = useState('');
  const [cardBusy, setCardBusy] = useState(false);
  async function prepareCard() {
    setCardBusy(true);setProblem('');
    try {
      const {card} = await readAccountIdentity();
      if (!card) throw new Error('Créez d’abord votre carte dans Mes espaces.');
      setCardText(identityPresentation(card));
    } catch (e) {setProblem(e instanceof Error ? e.message : 'Carte indisponible.');}
    finally {setCardBusy(false);}
  }
  const [people, setPeople] = useState<Guest[]>([]);
  const [issued, setIssued] = useState<Record<string, string>>({});
  const [, refresh] = useState(0);
  useEffect(() => watchPhotos(() => refresh((value) => value + 1)), []);
  useEffect(() => {
    if (mode !== 'share') return;
    let live = true;
    request<{ people: Guest[] }>(`guests?eventId=${encodeURIComponent(plan.id)}`)
      .then((room) => {
        if (live) setPeople(room.people);
      })
      .catch(() => {
        if (live) setProblem('Liste des invités indisponible.');
      });
    return () => {
      live = false;
    };
  }, [mode, plan.id]);
  useEffect(() => {
    for (const id of [site.cover, ...site.gallery]) {
      if (!id || cachedPhoto(id)) continue;
      request<{ base64: string }>(`documents?eventId=${encodeURIComponent(plan.id)}&id=${encodeURIComponent(id)}`)
        .then((file) => rememberPhoto(id, file.base64))
        .catch(() => {});
    }
  }, [plan.id, site.cover, site.gallery]);
  const images: Record<string, string> = {};
  for (const id of [site.cover, ...site.gallery]) {
    const src = id ? cachedPhoto(id) : '';
    if (src) images[id] = src;
  }
  const songs = [...(music?.byMoment.values() || [])].flat();
  const rows = phase === 'before' ? site.sections : site.phases[phase];
  const view = projectSite(
    { ...plan, book: { ...plan.book, site, docs } },
    { formatName: format.name, cover: format.cover, songs, images, phase },
    true,
  ) as SiteViewData | null;
  function writeRows(next: SiteConfig['sections']) {
    setSite((current) =>
      phase === 'before'
        ? { ...current, sections: next }
        : { ...current, phases: { ...current.phases, [phase]: next } },
    );
  }
  function choosePhase(next: SitePhase) {
    const list = next === 'before' ? site.sections : site.phases[next];
    setPhase(next);
    if (!list.some((item) => item.id === selected)) setSelected(list[0]?.id || 'cover');
  }
  function move(index: number, direction: number) {
    const next = rows.slice();
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    const current = next[index];
    next[index] = next[target];
    next[target] = current;
    writeRows(next);
  }
  async function upload(file: File, assign: (id: string) => void) {
    setProblem('');
    try {
      const image = await readFile(file);
      const ref = await request<{ id: string; name: string; type: string; size: number }>('documents', 'POST', {
        eventId: plan.id,
        base64: image.base64,
        name: image.name,
        type: image.type,
      });
      rememberPhoto(ref.id, image.base64);
      setDocs((current) => [...current, { ...ref, kind: 'Autre', essential: false }]);
      assign(ref.id);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'Import impossible.');
    }
  }
  const selectedModel = site.template ? eventModel(site.template.id) : null;
  async function importModelCover() {
    if (!selectedModel) return;
    setCardBusy(true);setProblem('');
    try {
      const response=await fetch(selectedModel.cover);
      if(!response.ok) throw new Error('Couverture indisponible.');
      const blob=await response.blob();
      await upload(new File([blob],selectedModel.id+'.webp',{type:'image/webp'}),cover=>setSite(current=>({...current,cover,coverPublished:false})));
    } catch(e) {setProblem(e instanceof Error ? e.message : 'Couverture indisponible.');}
    finally {setCardBusy(false);}
  }
  async function save() {
    const clean = sanitizeSite(site) as SiteConfig | null;
    if (!clean) {
      setProblem('Vérifiez les textes et les liens HTTPS du mini-site.');
      return;
    }
    if (clean.coverPublished && !clean.cover) {
      setProblem('Choisissez une photo avant de la publier.');
      return;
    }
    setProblem('');
    const ok = await commit({ ...plan, book: { ...plan.book, site: clean, docs } }, 'Mini-site enregistré');
    if (!ok) setProblem('Enregistrement impossible.');
  }
  return (
    <section className="site-editor">
      <div className="site-modes" role="tablist" aria-label="Mini-site">
        {(
          [
            ['edit', 'Modifier'],
            ['preview', 'Aperçu'],
            ['share', 'Partager'],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={mode === id} onClick={() => setMode(id)}>
            {label}
          </button>
        ))}
        <button type="button" className="btn primary" disabled={saving} onClick={() => void save()}>
          Enregistrer
        </button>
      </div>
      {problem && <p role="alert">{problem}</p>}
      {mode === 'edit' && (
        <div className="site-phases" role="tablist" aria-label="Temporalité affichée">
          {(
            [
              ['before', 'Avant'],
              ['day', 'Jour J'],
              ['after', 'Après'],
            ] as const
          ).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={phase === id} onClick={() => choosePhase(id)}>
              {label}
            </button>
          ))}
          <span className="form-note">Aperçu indépendant de la date. L’identité et le lien invité restent communs.</span>
        </div>
      )}
      {mode === 'edit' && (
        <div className="site-studio site-tools-none">
          <div className="site-studio-canvas">
            <div className="site-modes"><button type="button" aria-pressed={frame === "desktop"} onClick={() => setFrame("desktop")}>Ordinateur</button><button type="button" aria-pressed={frame === "mobile"} onClick={() => setFrame("mobile")}>Mobile</button></div>
            <div className={`site-frame ${frame}`}>{view && <SiteCanvas view={view} preview />}</div>
          </div>
        </div>
      )}
      {mode === 'edit' && (
        <OneDock zone={tools==='sections'?'plus':tools==='settings'?(selected==='all'?'me':'ai'):null} onSelect={zone=>{
          if(!zone){setTools('none');return;}
          if(zone==='plus'){setTools('sections');return;}
          setSelected(zone==='me'?'all':selected==='all'?(rows[0]?.id||'story'):selected);setTools('settings');
        }} titles={{ai:'Modifier la rubrique',plus:'Rubriques',me:'Personnalisation'}}>
          {tools==='sections'?          <aside className="site-studio-sidebar" aria-label="Sections du mini-site">
          <h3>Sections</h3>
          <div className="site-sections">
            {rows.map((section, index) => (
              <div key={section.id} className={selected === section.id ? "site-section-active" : ""} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); if (!dragged || dragged === section.id) return; const next = rows.slice(); const from = next.findIndex(item => item.id === dragged); if (from < 0) return; const [item] = next.splice(from, 1); next.splice(index, 0, item); writeRows(next); setDragged(null); }}>
                <label>
                  <input
                    type="checkbox"
                    checked={section.visible}
                    disabled={section.id === 'guestbook'}
                    onChange={(event) =>
                      writeRows(
                        rows.map((item) =>
                          item.id === section.id ? { ...item, visible: section.id === 'guestbook' ? false : event.target.checked } : item,
                        ),
                      )
                    }
                  />
                  </label>
                <button type="button" className="site-section-name" aria-pressed={selected === section.id} draggable onDragStart={(event) => { event.dataTransfer.setData("text/plain", section.id); setDragged(section.id); }} onDragEnd={() => setDragged(null)} onClick={() => { setSelected(section.id); setTools("settings"); }}>{names[section.id]}</button>
                <button type="button" aria-label={`Monter ${names[section.id]}`} onClick={() => move(index, -1)}>
                  ↑
                </button>
                <button type="button" aria-label={`Descendre ${names[section.id]}`} onClick={() => move(index, 1)}>
                  ↓
                </button>
              </div>
            ))}
          </div>
          </aside> :           <div className="site-edit site-studio-settings">
          <h3>{names[selected] || "Personnalisation"}</h3>
          <div className="site-modes"><button type="button" className="btn" onClick={() => setSelected("all")}>Tous les paramètres</button><button type="button" className="btn" aria-pressed={advanced} onClick={() => setAdvanced(!advanced)}>Réglages avancés</button></div>
          {advanced && (
        <div className="site-live">
          <label>
            Affichage invité
            <select
              value={site.live}
              onChange={(event) => setSite({ ...site, live: event.target.value as SiteConfig['live'] })}
            >
              <option value="auto">Automatique, selon la date</option>
              <option value="before">Toujours Avant</option>
              <option value="day">Toujours Jour J</option>
              <option value="after">Toujours Après</option>
            </select>
          </label>
          <label>
            Fuseau horaire
            <select value={site.timezone} onChange={(event) => setSite({ ...site, timezone: event.target.value })}>
              {timeZones.map(([zone, label]) => (
                <option key={zone} value={zone}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
          <div className="site-context-fields">
          <div className="site-context-group" hidden={selected !== "program" && selected !== "all"}>
          <details className="site-studio-moments"><summary>Moments visibles dans le programme</summary>
          <div className="site-sections">
            {plan.moments.map((moment) => (
              <div key={moment.id}>
                <span>{moment.name}</span>
                <PublicMomentButton plan={plan} moment={moment} commit={commit} saving={saving} />
              </div>
            ))}
          </div>
          </details>
          </div>
          <div className="site-context-group" hidden={selected !== "story" && selected !== "all"}>
          <button className="btn" type="button" disabled={cardBusy} onClick={()=>void prepareCard()}>Reprendre ma carte</button>
          {cardText && <div className="panel" style={{padding:12}}>
            <p className="form-note">Ce texte sera copié dans la présentation du site. Vérifiez-le avant de l’enregistrer.</p>
            <p style={{whiteSpace:'pre-wrap'}}>{cardText}</p>
            <div className="site-modes"><button type="button" onClick={()=>{setSite(current=>({...current,story:cardText}));setCardText('');}}>Remplacer la présentation</button><button type="button" onClick={()=>setCardText('')}>Annuler</button></div>
          </div>}
          <label>
            Présentation
            <textarea value={site.story} maxLength={2000} onChange={(event) => setSite({ ...site, story: event.target.value })} />
          </label>
          </div>
          <div className="site-context-group" hidden={selected !== "practical" && selected !== "all"}>
          <label>
            Informations pratiques
            <textarea
              value={site.practical}
              maxLength={2000}
              onChange={(event) => setSite({ ...site, practical: event.target.value })}
            />
          </label>
          </div>
          <div className="site-context-group" hidden={selected !== "stay" && selected !== "all"}>
          <label>
            Hébergements et transports
            <textarea value={site.stay} maxLength={2000} onChange={(event) => setSite({ ...site, stay: event.target.value })} />
          </label>
          </div>
          <div className="site-context-group" hidden={selected !== "cover" && selected !== "all"}>
          <label>
            Typographie des titres
            <select
              value={site.titleFont}
              onChange={(event) => setSite({ ...site, titleFont: event.target.value as SiteConfig['titleFont'] })}
            >
              <option value="serif">Playfair Display</option>
              <option value="sans">Outfit</option>
            </select>
          </label>
          <label>
            Couleur
            <select value={site.tone} onChange={(event) => setSite({ ...site, tone: event.target.value as SiteConfig['tone'] })}>
              <option value="paper">Blanc</option>
              <option value="ink">Noir</option>
            </select>
          </label>
          {selectedModel && <div className="panel" style={{padding:12}}>
            <p><strong>{selectedModel.name}</strong></p>
            <p className="form-note">La couverture du modèle est visible dans l’aperçu privé. Pour l’utiliser sur le site partagé, importez-la puis cochez sa publication.</p>
            <button type="button" className="btn" disabled={cardBusy || saving} onClick={()=>void importModelCover()}>Utiliser la couverture du modèle</button>
          </div>}
          <label className="btn slim file-pick">
            Photo de couverture
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void upload(file, (cover) => setSite((current) => ({ ...current, cover })));
                event.target.value = '';
              }}
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={site.coverPublished === true}
              onChange={(event) => setSite({ ...site, coverPublished: event.target.checked })}
            />
            Publier cette photo sur le mini-site
          </label>
          </div>
          <div className="site-context-group" hidden={selected !== "gallery" && selected !== "album" && selected !== "all"}>
          <label className="btn slim file-pick">
            Ajouter à la galerie
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file)
                  void upload(file, (id) =>
                    setSite((current) => ({ ...current, gallery: [...current.gallery, id].slice(0, 8) })),
                  );
                event.target.value = '';
              }}
            />
          </label>
          </div>
          <div className="site-context-group" hidden={selected !== "links" && selected !== "all"}>
          <label>
            Cagnotte externe
            <input
              value={site.pot}
              placeholder="https://"
              onChange={(event) => setSite({ ...site, pot: event.target.value })}
            />
          </label>
          {site.links.map((link, index) => (
            <div className="site-link" key={`${link.url}-${index}`}>
              <input
                value={link.label}
                aria-label="Nom du lien"
                onChange={(event) =>
                  setSite({
                    ...site,
                    links: site.links.map((item, position) =>
                      position === index ? { ...item, label: event.target.value } : item,
                    ),
                  })
                }
              />
              <input
                value={link.url}
                aria-label="Adresse HTTPS"
                onChange={(event) =>
                  setSite({
                    ...site,
                    links: site.links.map((item, position) =>
                      position === index ? { ...item, url: event.target.value } : item,
                    ),
                  })
                }
              />
              <button
                type="button"
                onClick={() => setSite({ ...site, links: site.links.filter((_, position) => position !== index) })}
              >
                Retirer
              </button>
            </div>
          ))}
          {site.links.length < 6 && (
            <button type="button" className="btn" onClick={() => setSite({ ...site, links: [...site.links, { label: '', url: 'https://' }] })}>
              Lien utile
            </button>
          )}
          </div>
          <div className="site-context-group" hidden={selected !== "flash" && selected !== "all"}>
          <label>
            Dernière minute
            <textarea value={site.flash} maxLength={2000} onChange={(event) => setSite({ ...site, flash: event.target.value })} />
          </label>
          </div>
          <div className="site-context-group" hidden={selected !== "useful" && selected !== "all"}>
          <label>
            Informations utiles
            <textarea value={site.useful} maxLength={2000} onChange={(event) => setSite({ ...site, useful: event.target.value })} />
          </label>
          </div>
          <div className="site-context-group" hidden={selected !== "thanks" && selected !== "all"}>
          <label>
            Remerciements
            <textarea value={site.thanks} maxLength={2000} onChange={(event) => setSite({ ...site, thanks: event.target.value })} />
          </label>
          </div>
          <div className="site-context-group" hidden={selected !== "memories" && selected !== "all"}>
          <label>
            Souvenirs
            <textarea value={site.memories} maxLength={2000} onChange={(event) => setSite({ ...site, memories: event.target.value })} />
          </label>
          </div>
          <div className="site-context-group" hidden={selected !== "videos" && selected !== "all"}>
          {site.videos.map((link, index) => (
            <div className="site-link" key={`${link.url}-${index}`}>
              <input
                value={link.label}
                aria-label="Nom de la vidéo"
                onChange={(event) =>
                  setSite({
                    ...site,
                    videos: site.videos.map((item, position) =>
                      position === index ? { ...item, label: event.target.value } : item,
                    ),
                  })
                }
              />
              <input
                value={link.url}
                aria-label="Adresse HTTPS de la vidéo"
                onChange={(event) =>
                  setSite({
                    ...site,
                    videos: site.videos.map((item, position) =>
                      position === index ? { ...item, url: event.target.value } : item,
                    ),
                  })
                }
              />
              <button
                type="button"
                onClick={() => setSite({ ...site, videos: site.videos.filter((_, position) => position !== index) })}
              >
                Retirer
              </button>
            </div>
          ))}
          {site.videos.length < 6 && (
            <button type="button" className="btn" onClick={() => setSite({ ...site, videos: [...site.videos, { label: '', url: 'https://' }] })}>
              Lien vidéo
            </button>
          )}
          </div>
          <div className="site-context-group" hidden={phase === "before" || selected === "all" || selected !== rows[0]?.id}>
          <label>
            Typographie des titres
            <select
              value={site.titleFont}
              onChange={(event) => setSite({ ...site, titleFont: event.target.value as SiteConfig['titleFont'] })}
            >
              <option value="serif">Playfair Display</option>
              <option value="sans">Outfit</option>
            </select>
          </label>
          <label>
            Couleur
            <select value={site.tone} onChange={(event) => setSite({ ...site, tone: event.target.value as SiteConfig['tone'] })}>
              <option value="paper">Blanc</option>
              <option value="ink">Noir</option>
            </select>
          </label>
          </div>
          </div>
          {["places","team","music","rsvp","clock","now","program","seat","playlist"].includes(selected) && <p className="form-note">Cette section utilise les informations de l’événement. Modifiez-les dans les outils CADENCE correspondants.</p>}
          {selected === "guestbook" && <p className="form-note">Le livre d’or n’est pas relié. Aucun message n’est enregistré.</p>}
          {selected === "videos" && <p className="form-note">Seuls des liens HTTPS sont publiés. Aucune vidéo n’est hébergée ici.</p>}
          <p className="form-note">
            Le titre, la date, le lieu, le programme, les prestataires autorisés et les réponses proviennent de
            l’événement. Les montants, contrats et coordonnées privées ne sont pas publiés.
          </p>
          </div>}
        </OneDock>
      )}
      {mode === 'preview' && (
        <dialog ref={previewDialog} aria-label="Aperçu invité" onCancel={(event) => { event.preventDefault(); setMode('edit'); }} style={{ position: 'fixed', inset: 0, width: '100%', maxWidth: 'none', height: '100%', maxHeight: 'none', margin: 0, padding: 0, border: 0, background: '#f5f5f5', color: '#171717', overflow: 'auto' }}>
        <div className="site-preview">
          <div className="site-modes" style={{ position: 'sticky', top: 0, zIndex: 10, background: 'white', padding: 16, marginBottom: 16 }}>
            <button type="button" onClick={() => setMode('edit')}>← Retour à l’éditeur</button>
            <span>Aperçu {phase === 'day' ? 'Jour J' : phase === 'after' ? 'Après' : 'Avant'} · non publié</span>
            {(
              [
                ['before', 'Avant'],
                ['day', 'Jour J'],
                ['after', 'Après'],
              ] as const
            ).map(([id, label]) => (
              <button key={id} type="button" aria-pressed={phase === id} onClick={() => choosePhase(id)}>
                {label}
              </button>
            ))}
            <button type="button" aria-pressed={frame === 'desktop'} onClick={() => setFrame('desktop')}>
              Ordinateur
            </button>
            <button type="button" aria-pressed={frame === 'mobile'} onClick={() => setFrame('mobile')}>
              Mobile
            </button>
          </div>
          <div className={`site-frame ${frame}`}>
            {view ? <SiteCanvas view={view} preview /> : <p role="alert" className="public-site-status">Aperçu indisponible. Vérifiez les paramètres du mini-site.</p>}
          </div>
        </div>
        </dialog>
      )}
      {mode === 'share' && (
        <div className="site-share">
          <label>
            <input
              type="radio"
              name="site-access"
              checked={site.access === 'private'}
              onChange={() => setSite({ ...site, access: 'private' })}
            />
            Privé
          </label>
          <label>
            <input
              type="radio"
              name="site-access"
              checked={site.access === 'link'}
              onChange={() => setSite({ ...site, access: 'link', key: site.key || crypto.randomUUID() })}
            />
            Lien individuel
          </label>
          {site.access === 'link' && site.key && (
            publicSiteOrigin ? (
              <p>
                <input readOnly aria-label="Lien public du mini-site" value={`${publicSiteOrigin}/?site=${site.key}`} />
              </p>
            ) : (
              <p className="form-note" role="status">
                Publication non activée : l’hôte invité et son Worker ne sont pas configurés. Aucun lien public n’est
                affiché ni distribuable.
              </p>
            )
          )}
          <button type="button" className="btn" onClick={() => setSite({ ...site, access: 'private', key: null })}>
            Révoquer le lien
          </button>
          {people.map((guest) => {
            const pass = site.passes.find((item) => item.guestId === guest.id && !item.revokedAt && Date.parse(item.expiresAt) > Date.now());
            const label = `${guest.first} ${guest.last}`.trim();
            const secret = issued[guest.id];
            return (
              <div className="site-pass" key={guest.id}>
                <span>{label}</span>
                {pass && site.key && secret && publicSiteOrigin ? (
                  <input readOnly aria-label={`Lien de ${label}`} value={`${publicSiteOrigin}/?site=${site.key}&invite=${secret}`} />
                ) : pass && site.key ? (
                  <span>{publicSiteOrigin ? 'Lien actif' : 'Jeton conservé; aucun lien public n’est distribué.'}</span>
                ) : (
                  <span>Lien personnel inactif</span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const bytes = crypto.getRandomValues(new Uint8Array(32));
                    let raw = '';
                    for (const byte of bytes) raw += String.fromCharCode(byte);
                    const token = btoa(raw).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/g, '');
                    const digest = hashToken(token);
                    if (!digest) {
                      setProblem('Le lien personnel n’a pas pu être créé.');
                      return;
                    }
                    setIssued((current) => ({ ...current, [guest.id]: token }));
                    setSite({
                      ...site,
                      passes: [
                        ...site.passes.filter((item) => item.guestId !== guest.id),
                        {
                          guestId: guest.id,
                          token: digest,
                          expiresAt: new Date(Date.now() + PASS_DAYS * 86400000).toISOString(),
                          revokedAt: null,
                        },
                      ],
                    });
                  }}
                >
                  Nouveau lien
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIssued((current) => {
                      const next = { ...current };
                      delete next[guest.id];
                      return next;
                    });
                    setSite({
                      ...site,
                      passes: site.passes.map((item) =>
                        item.guestId === guest.id ? { ...item, revokedAt: new Date().toISOString() } : item,
                      ),
                    });
                  }}
                >
                  Révoquer
                </button>
              </div>
            );
          })}
          <p className="form-note">
            Le secret d’un lien n’est affiché qu’au moment de sa création et seule son empreinte est enregistrée. Décocher
            la publication retire la copie de couverture ; le dossier privé reste fermé. L’espace organisateur reste
            protégé par Cloudflare Access. {publicSiteOrigin
              ? `Hôte public configuré : ${publicSiteOrigin}. Vérifiez que le Worker invité et son API sont opérationnels avant distribution.`
              : 'Aucun hôte public n’est configuré : aucun lien invité n’est présenté comme actif.'}{' '}
            L’aperçu est visuel seulement ; une réponse RSVP est confirmée uniquement après succès de l’API publique.
          </p>
        </div>
      )}
    </section>
  );
}
