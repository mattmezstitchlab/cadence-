import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode, CSSProperties } from 'react';
import { spaceLabels, type SpaceEntry } from './space-index';
import {
  Aperture,
  BadgeCheck,
  BriefcaseBusiness,
  Bus,
  CalendarDays,
  Camera,
  CakeSlice,
  Check,
  ChevronDown,
  Church,
  CircleHelp,
  Clapperboard,
  Clock3,
  CloudCheck,
  Crown,
  Flower2,
  Gift,
  GlassWater,
  Heart,
  Landmark,
  ListChecks,
  MapPin,
  Menu,
  Mic2,
  MoreHorizontal,
  Music2,
  Palette,
  PartyPopper,
  Pencil,
  Plus,
  Presentation,
  Printer,
  Share2,
  Sparkles,
  Tent,
  Trash2,
  Truck,
  UserRound,
  UserRoundCheck,
  UsersRound,
  Utensils,
  Wallet,
  Wine,
  X,
  Copy,
  CalendarPlus,
  Eye,
  EyeOff,
  Globe,
  HandHeart,
  Trophy,
  Headphones,
  Lamp,
  ClipboardList,
  Coffee,
  Disc3,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Commit, Controls, Format, Moment, Plan, Provider, Tab, Track } from './model';
import { dayDiff, displayDate, downloadSchedule, initials, plural, request, today } from './model';
import { cachedPhoto, claimPhoto, releasePhoto, rememberPhoto, watchPhotos } from './faces';

export function Logo() {
  return (
    <span className="wordmark">
      <svg width="36" height="36" viewBox="0 0 48 48" aria-hidden="true">
        <rect width="48" height="48" rx="12" fill="#111"/>
        <path d="M24 7C26 18 30 22 41 24 30 26 26 30 24 41 22 30 18 26 7 24 18 22 22 18 24 7Z" fill="white"/>
      </svg>
      CADENCE
    </span>
  );
}
export function Rings({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="8.4" cy="14.2" r="6.4" />
      <circle cx="15.7" cy="14.2" r="6.4" />
      <path d="M15.7 2.1v2m-4.2-.5 1.1 1.6m7.3-1.6-1.1 1.6" />
    </svg>
  );
}
const icons: Record<string, LucideIcon> = {
  sparkles: Sparkles,
  heart: Heart,
  camera: Camera,
  wine: Wine,
  food: Utensils,
  music: Music2,
  truck: Truck,
  flower: Flower2,
  guests: UsersRound,
  gift: Gift,
  cake: CakeSlice,
  party: PartyPopper,
  church: Church,
  bus: Bus,
  glass: GlassWater,
  mic: Mic2,
  stage: Presentation,
  art: Palette,
  tent: Tent,
  bag: BriefcaseBusiness,
  planning: CalendarDays,
  photo: Aperture,
  video: Clapperboard,
  trophy: Trophy,
  sound: Headphones,
  light: Lamp,
  coffee: Coffee,
  task: ClipboardList,
  award: Crown,
  monument: Landmark,
  hand: HandHeart,
  disc: Disc3,
  check: BadgeCheck,
};
const iconNames: Record<string, string> = {
  rings: 'Alliances',
  sparkles: 'Étoiles',
  heart: 'Cœur',
  camera: 'Appareil photo',
  wine: 'Verre à vin',
  food: 'Couverts',
  music: 'Note de musique',
  truck: 'Camion',
  flower: 'Fleur',
  guests: 'Invités',
  gift: 'Cadeau',
  cake: 'Gâteau',
  party: 'Confettis',
  church: 'Église',
  bus: 'Bus',
  glass: 'Verre d’eau',
  mic: 'Micro',
  stage: 'Présentation',
  art: 'Palette',
  tent: 'Tente',
  bag: 'Mallette',
  planning: 'Calendrier',
  photo: 'Objectif',
  video: 'Clap',
  trophy: 'Trophée',
  sound: 'Casque',
  light: 'Lampe',
  coffee: 'Café',
  task: 'Liste',
  award: 'Couronne',
  monument: 'Monument',
  hand: 'Main',
  disc: 'Disque',
  check: 'Validation',
  cheers: 'Coupe de champagne',
};
export function SymbolIcon({ name, size = 18 }: { name: string; size?: number }) {
  if (name === 'rings') return <Rings size={size} />;
  if (name === 'cheers')
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
        aria-hidden="true"
      >
        <g transform="rotate(20 8 12)">
          <path d="M4 3h6l.4 6a3.4 3.4 0 1 1-6.8 0L4 3Zm-.2 4h6.4M7 12.5v7M4.4 20h5.2" />
        </g>
        <g transform="translate(24 0) scale(-1 1) rotate(20 8 12)">
          <path d="M4 3h6l.4 6a3.4 3.4 0 1 1-6.8 0L4 3Zm-.2 4h6.4M7 12.5v7M4.4 20h5.2" />
        </g>
      </svg>
    );
  const Icon = icons[name] || Sparkles;
  return <Icon size={size} strokeWidth={1.85} />;
}
const colors: Record<string, string> = {
  peach: 'Abricot',
  violet: 'Lavande',
  blue: 'Bleu',
  mint: 'Menthe',
  pink: 'Rose',
  gold: 'Miel',
  teal: 'Turquoise',
  indigo: 'Indigo',
};
export function TrackStyle({
  color,
  icon,
  setColor,
  setIcon,
}: {
  color: string;
  icon: string;
  setColor: (s: string) => void;
  setIcon: (s: string) => void;
}) {
  return (
    <>
      <fieldset>
        <legend>Couleur</legend>
        <div className="swatches">
          {Object.entries(colors).map(([key, label]) => (
            <button
              aria-label={label}
              aria-pressed={key === color}
              type="button"
              title={label}
              key={key}
              className={'tone-' + key + (key === color ? ' chosen' : '')}
              onClick={() => setColor(key)}
            >
              {key === color && <Check size={17} />}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>Icône</legend>
        <div className={'icons-select tone-' + color}>
          {Object.entries(iconNames).map(([k, name]) => (
            <button
              key={k}
              type="button"
              aria-label={name}
              title={name}
              aria-pressed={icon === k}
              className={icon === k ? 'chosen' : ''}
              onClick={() => setIcon(k)}
            >
              <SymbolIcon name={k} />
            </button>
          ))}
        </div>
      </fieldset>
    </>
  );
}
export function TrackIcon({ track }: { track: Track }) {
  return (
    <span className={`track-icon tone-${track.color}`}>
      <SymbolIcon name={track.icon} size={19} />
    </span>
  );
}
function usePhoto(eventId: string | undefined, avatar: string) {
  const [, refresh] = useState(0);
  useEffect(() => watchPhotos(() => refresh((n) => n + 1)), []);
  useEffect(() => {
    if (!eventId || !claimPhoto(avatar)) return;
    request<{ base64: string }>(
      `documents?eventId=${encodeURIComponent(eventId)}&id=${encodeURIComponent(avatar)}`,
    )
      .then(({ base64 }) => rememberPhoto(avatar, base64))
      .catch(() => {})
      .finally(() => releasePhoto(avatar));
  }, [eventId, avatar]);
  return cachedPhoto(avatar);
}
export function Avatar({
  person,
  size = 40,
  eventId,
}: {
  person: Pick<Provider, 'name' | 'avatar'>;
  size?: number;
  eventId?: string;
}) {
  const src = usePhoto(eventId, person.avatar);
  return (
    <span className="avatar" style={{ '--size': size + 'px' } as CSSProperties} title={person.name}>
      {src ? <img src={src} alt="" draggable={false} /> : initials(person.name)}
    </span>
  );
}
export function FaceStack({
  people,
  eventId,
  size = 34,
  readOnly = false,
  onOpen,
  onAssign,
}: {
  people: Provider[];
  eventId?: string;
  size?: number;
  readOnly?: boolean;
  onOpen?: (person: Provider) => void;
  onAssign?: () => void;
}) {
  const shown = people.slice(0, 3);
  const extra = people.length - shown.length;
  if (!people.length) {
    if (readOnly || !onAssign) return null;
    return (
      <button
        type="button"
        className="face-add"
        aria-label="Affecter un intervenant"
        onClick={(event) => {
          event.stopPropagation();
          onAssign();
        }}
      >
        <Plus size={14} />
      </button>
    );
  }
  return (
    <span className="face-stack">
      {shown.map((person) =>
        onOpen ? (
          <button
            type="button"
            className="face-hit"
            key={person.id}
            aria-label={person.name}
            onClick={(event) => {
              event.stopPropagation();
              onOpen(person);
            }}
          >
            <Avatar person={person} size={size} eventId={eventId} />
          </button>
        ) : (
          <Avatar person={person} size={size} eventId={eventId} key={person.id} />
        ),
      )}
      {extra > 0 && <span className="avatar rest-count">+{extra}</span>}
    </span>
  );
}
export function IconButton({
  label,
  children,
  onClick,
  className = '',
  disabled = false,
}: {
  label: string;
  children: ReactNode;
  onClick: () => void;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className={'icon-btn ' + className}
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
export function Popover({
  trigger,
  label,
  className = '',
  panel = '',
  children,
  disabled = false,
}: {
  trigger: ReactNode;
  label: string;
  className?: string;
  panel?: string;
  children: (close: () => void) => ReactNode;
  disabled?: boolean;
}) {
  const [shown, setShown] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!shown) return;
    function hide(e: Event) {
      if (!ref.current?.contains(e.target as Node)) setShown(false);
    }
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') setShown(false);
    }
    document.addEventListener('pointerdown', hide);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', hide);
      document.removeEventListener('keydown', key);
    };
  }, [shown]);
  return (
    <div className="pop-anchor" ref={ref}>
      <button
        type="button"
        className={className}
        aria-label={label}
        title={label}
        aria-expanded={shown}
        onClick={() => setShown(!shown)}
        disabled={disabled}
      >
        {trigger}
      </button>
      {shown && <div className={'popover ' + panel}>{children(() => setShown(false))}</div>}
    </div>
  );
}
export function Dialog({
  title,
  description,
  children,
  close,
  wide = false,
  badge,
  error,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  close: () => void;
  wide?: boolean;
  badge?: ReactNode;
  error?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [outside, setOutside] = useState(false);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    const old = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      dialog.close();
      document.body.style.overflow = old;
    };
  }, []);
  return (
    <dialog
      className={'modal' + (wide ? ' wide' : '')}
      aria-labelledby={titleId}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onPointerDown={(e) => setOutside(e.target === e.currentTarget)}
      onClick={(e) => {
        if (outside && e.target === e.currentTarget) close();
      }}
    >
      <div className="dialog-head">
        <div className="flex min-w-0 items-center gap-3">
          {badge}
          <h2 id={titleId}>{title}</h2>
        </div>
        <IconButton label="Fermer" onClick={close}>
          <X size={20} />
        </IconButton>
      </div>
      {description && <p className="dialog-description">{description}</p>}
      {error && (
        <div role="alert" className="error-box mx-6">
          {error}
        </div>
      )}
      {children}
    </dialog>
  );
}
export function ConfirmDelete({
  label,
  remove,
  disabled,
}: {
  label: string;
  remove: () => void;
  disabled: boolean;
}) {
  const [confirm, setConfirm] = useState(false);
  return confirm ? (
    <button
      type="button"
      className="btn danger slim"
      disabled={disabled}
      onClick={remove}
      onBlur={() => setConfirm(false)}
    >
      Confirmer
    </button>
  ) : (
    <IconButton label={label} disabled={disabled} className="red" onClick={() => setConfirm(true)}>
      <Trash2 size={18} />
    </IconButton>
  );
}
export function Empty({ children, icon }: { children: ReactNode; icon?: ReactNode }) {
  return (
    <div className="empty-state">
      {icon || <CalendarDays />}
      {children}
    </div>
  );
}
export function PublicMomentButton({
  plan,
  moment,
  commit,
  saving = false,
}: {
  plan: Plan;
  moment: Moment;
  commit: Commit;
  saving?: boolean;
}) {
  const shown = moment.public === true;
  return (
    <button
      type="button"
      className={'public-eye' + (shown ? ' on' : '')}
      aria-pressed={shown}
      aria-label={shown ? `Retirer ${moment.name} du mini-site` : `Publier ${moment.name} sur le mini-site`}
      disabled={saving}
      onClick={(event) => {
        event.stopPropagation();
        void commit(
          {
            ...plan,
            moments: plan.moments.map((item) => (item.id === moment.id ? { ...item, public: !shown } : item)),
          },
          shown ? 'Moment retiré du mini-site' : 'Moment publié sur le mini-site',
        );
      }}
    >
      {shown ? <Eye size={16} /> : <EyeOff size={16} />}
    </button>
  );
}
export function Header({
  plans,
  active,
  formats,
  select,
  navigate,
  tab,
  open,
  readOnly,
  showCommunication = false,
  spaces,activeSpaceKey,openSpace,
}: {
  plans: Plan[];
  active?: Plan;
  formats: Format[];
  select: (id: string) => void;
  navigate: (tab: Tab) => void;
  tab: Tab;
  open: Controls['open'];
  readOnly: boolean;
  showCommunication?: boolean;
  spaces?:SpaceEntry[];activeSpaceKey?:string;openSpace?:(space:SpaceEntry)=>void;
}) {
  function nav(id: Tab, label: string, Icon: LucideIcon) {
    return (
      <button
        className={tab === id ? 'active' : ''}
        aria-current={tab === id ? 'page' : undefined}
        onClick={() => navigate(id)}
      >
        <Icon size={18} />
        {label}
      </button>
    );
  }
  function group(label: string, Icon: LucideIcon, items: [Tab, string, LucideIcon][]) {
    const current = items.find(([id]) => id === tab);
    return (
      <Popover label={label} className={current ? 'active' : ''} trigger={<><Icon size={18} />{label}<ChevronDown size={14} /></>}>
        {(close) => items.map(([id, name, ItemIcon]) => (
          <button key={id} type="button" className="menu-item" aria-current={tab === id ? 'page' : undefined} onClick={() => { navigate(id); close(); }}>
            <ItemIcon size={18} />{name}
          </button>
        ))}
      </Popover>
    );
  }
  return (
    <header className={spaces?"topbar simple-topbar":"topbar"}>
      <div className="page-limit topbar-inner">
        <div className="brand-part">
          <button className="home-link" aria-label={readOnly ? "Cadence, planning" : "Cadence, mes espaces"} onClick={() => navigate(readOnly ? 'planning' : 'bureau')}>
            <Logo />
          </button>
          {!readOnly && (
            <>
              <span className="divider" />
              <Popover
                label="Mes espaces"
                className="event-trigger inline-action"
                panel="event-menu"
                trigger={
                  <>
                    <span className="large-trigger">{spaces?.find(space=>space.key===activeSpaceKey)?.title||"Mes espaces"}</span>
                    <span className="small-trigger">
                      <Menu size={20} />
                    </span>
                    <ChevronDown className="large-trigger" size={16} />
                  </>
                }
              >
                {(close) => (
                  <>
                    <button className="menu-item" onClick={() => { navigate('bureau'); close(); }}><UserRound size={18}/>Mes espaces</button>
                    {!spaces&&<><button className="menu-item" onClick={() => { navigate('modeles'); close(); }}><Globe size={18}/>Découvrir les modèles</button>
                    <button className="menu-item" onClick={()=>{navigate('studio');close();}}><Globe size={18}/>Mes sites</button>
                    <button className="menu-item" onClick={()=>{navigate('contenus');close();}}><ClipboardList size={18}/>Mes contenus</button></>}
                    {!spaces&&<div className="menu-label">Mes espaces</div>}
                    <div className="event-choices">
                      {spaces&&openSpace?spaces.map(space=><button className="event-choice" key={space.key} onClick={()=>{openSpace(space);close();}}>
                          {space.cover?<img alt="" src={space.cover}/>:<Globe size={27}/>}
                          <span className="min-w-0 flex-1"><strong className="block truncate">{space.title}</strong><small>{spaceLabels[space.kind]}{space.engine==='studio'?' · Secret':space.date?' · '+displayDate(space.date,'short'):''}</small></span>
                          {activeSpaceKey===space.key&&<Check size={17} className="accent"/>}
                        </button>):plans.map((p) => (
                        <button
                          className="event-choice"
                          key={p.id}
                          onClick={() => {
                            select(p.id);
                            close();
                          }}
                        >
                          <img alt="" src={formats.find((f) => f.id === p.format_id)?.cover} />
                          <span className="min-w-0 flex-1">
                            <strong className="block truncate">{p.title}</strong>
                            <small>{displayDate(p.date, 'short')}</small>
                          </span>
                          {active?.id === p.id && <Check size={17} className="accent" />}
                        </button>
                      ))}
                    </div>
                    {!spaces&&<><div className="menu-line" />
                    <button
                      className="menu-item accent"
                      onClick={() => {
                        navigate('modeles');
                        close();
                      }}
                    >
                      <Plus />
                      Créer un espace
                    </button></>}
                  </>
                )}
              </Popover>
            </>
          )}
        </div>
        {active && !readOnly && !spaces && (
          <nav className="nav-tabs" aria-label="Sections">
            {nav('site', 'Studio', Globe)}
            {group('Organiser', CalendarDays, [
              ['bureau', 'Mon bureau', CalendarDays],
              ['agenda', 'Mon agenda', CalendarDays],
              ['planning', 'Planning', CalendarDays],
              ['taches', 'Tâches', ListChecks],
            ])}
            {group('Les personnes', UsersRound, [
              ['invites', 'Invités', UserRoundCheck],
              ['prestataires', 'Prestataires', UsersRound],
            ])}
            {nav('budget', 'Budget', Wallet)}
            {showCommunication && nav('communication', 'Communication', Printer)}
          </nav>
        )}
        <div className="header-actions">
          {!spaces&&<a className="btn subtle" href="/#accueil">
            Accueil
          </a>}
          {!readOnly && !spaces && (
            <IconButton label="Guide de la grille" className="help-button" onClick={() => open({ kind: 'help' })}>
              <CircleHelp size={20} />
            </IconButton>
          )}
          {!readOnly && !spaces && (
            <IconButton label="Compte" onClick={() => window.location.assign('/?compte')}>
              <UserRound size={20} />
            </IconButton>
          )}
          {active && !readOnly && !spaces && active.providers.length > 0 && (
            <>
              <span className="divider" />
              <button
                className="portrait-group"
                onClick={() => navigate('prestataires')}
                title="Voir les prestataires"
                aria-label="Voir les prestataires"
              >
                {active.providers.slice(0, 3).map((p) => (
                  <Avatar key={p.id} person={p} size={48} />
                ))}
                {active.providers.length > 3 && (
                  <span className="avatar rest-count">+{active.providers.length - 3}</span>
                )}
              </button>
            </>
          )}
          {active && !readOnly && !spaces && (
            <button className="btn share-btn" aria-label="Partager" onClick={() => open({ kind: 'share' })}>
              <Share2 size={16} />
              <span>Partager</span>
            </button>
          )}
          {spaces&&!readOnly&&<Popover label="Compte et options" className="icon-btn" panel="right" trigger={<MoreHorizontal size={22}/>}>{close=><>
            <button className="menu-item" onClick={()=>{close();window.location.assign('/?compte');}}><UserRound size={18}/>Compte</button>
            {active&&<button className="menu-item" onClick={()=>{close();open({kind:'share'});}}><Share2 size={18}/>Partager le planning</button>}
            <button className="menu-item" onClick={()=>{close();open({kind:'help'});}}><CircleHelp size={18}/>Guide de la grille</button>
            <a className="menu-item" href="/#accueil">Accueil</a>
          </>}</Popover>}
          {readOnly && (
            <>
              <span className="muted text-sm hidden sm:block">Planning partagé · Lecture seule</span>
              <button className="btn" onClick={() => window.print()}>
                <Printer size={17} />
                Imprimer
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
export function Banner({
  plan,
  format,
  open,
  readOnly,
  offline,
  compact=false,
}: Pick<Controls, 'plan' | 'open' | 'readOnly'> & { format: Format; offline?: ReactNode;compact?:boolean }) {
  const left = dayDiff(today(), plan.date);
  return (
    <section className={'banner cover-' + format.id+(compact?' compact-banner':'')} aria-labelledby="event-title">
      {!compact&&<img className="cover-img" alt="" src={format.cover} fetchPriority="high" />}
      <div className="banner-copy">
        {!compact&&<div className="banner-eyebrow">
          <SymbolIcon name={format.icon} size={19} />
          <span>{format.name}</span>
          {left >= 0 && (
            <>
              <i />
              {left ? `J-${left}` : 'Jour J'}
            </>
          )}
        </div>}
        <h1 id="event-title" className={plan.title.length > 25 ? 'long' : ''} title={plan.title}>
          {plan.title}
        </h1>
        <div className="event-meta">
          <span>
            <CalendarDays />
            {displayDate(plan.date)}
          </span>
          {plan.venue && (
            <>
              <i />
              <span title={plan.venue}>
                <MapPin />
                <b>{plan.venue}</b>
              </span>
            </>
          )}
          <i />
          <span>
            <UsersRound />
            {plural(plan.guests, 'invité')}
          </span>
        </div>
      </div>
      {!readOnly && (
        <div className="banner-actions">
          {offline}
          <Popover
            label="Options de l’événement"
            className="icon-btn glass"
            panel="right event-options"
            trigger={<MoreHorizontal size={21} />}
          >
            {(close) => (
              <>
                <button
                  className="menu-item"
                  onClick={() => {
                    close();
                    open({ kind: 'event', action: 'edit' });
                  }}
                >
                  <Pencil />
                  Modifier l’événement
                </button>
                <button
                  className="menu-item"
                  onClick={() => {
                    close();
                    open({ kind: 'event', action: 'duplicate' });
                  }}
                >
                  <Copy />
                  Dupliquer l’événement
                </button>
                <button
                  className="menu-item"
                  onClick={() => {
                    close();
                    open({ kind: 'site' });
                  }}
                >
                  <MapPin />
                  Accès et contacts du jour J
                </button>
                <button
                  className="menu-item"
                  onClick={() => {
                    close();
                    open({ kind: 'access' });
                  }}
                >
                  <UsersRound />
                  Accès de l’équipe
                </button>
                <div className="menu-line" />
                <button
                  className="menu-item"
                  onClick={() => {
                    close();
                    window.print();
                  }}
                >
                  <Printer />
                  Imprimer / PDF
                </button>
                <button
                  className="menu-item"
                  disabled={!plan.moments.length}
                  onClick={() => {
                    downloadSchedule(plan);
                    close();
                  }}
                >
                  <CalendarPlus />
                  Exporter l’agenda (.ics)
                </button>
                <div className="menu-line" />
                <button
                  className="menu-item red"
                  onClick={() => {
                    close();
                    open({ kind: 'delete' });
                  }}
                >
                  <Trash2 />
                  Supprimer l’événement
                </button>
              </>
            )}
          </Popover>
        </div>
      )}
    </section>
  );
}
export function SavedState({ saving }: { saving: boolean }) {
  return (
    <span className="saved-state">
      <CloudCheck size={16} />
      {saving ? 'Enregistrement…' : 'Enregistré'}
    </span>
  );
}
export function MiniTime({ text }: { text: string }) {
  return (
    <span className="mini-time">
      <Clock3 size={14} />
      {text}
    </span>
  );
}
