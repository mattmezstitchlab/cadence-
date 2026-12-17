import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent, MouseEvent, ReactNode } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Plus,
  Pencil,
  TriangleAlert,
} from 'lucide-react';
import type { Controls, Moment, Track } from './model';
import { blankMoment, clamp, duration, providerOf, range, sortTime, time, updateList } from './model';
import { linkedPeople } from './faces';
import { Avatar, FaceStack, IconButton, PublicMomentButton, SymbolIcon } from './ui';
import { useMusic } from './music';

type GridProps = Controls & {
  tracks: Track[];
  moments: Moment[];
  day: number;
  zoom: number;
  center: number;
  cursor: number;
  seek: (n: number) => void;
  following: boolean;
  conflictIds: Set<string>;
  addTrack: () => void;
  focusId: string;
  children: (overview: ReactNode) => ReactNode;
};
type Drag = {
  item: Moment;
  x: number;
  y: number;
  scroll: number;
  mode: 'move' | 'start' | 'end';
  preview?: Moment;
  started: number;
  scrolling?: boolean;
  pageY: number;
};
function pack(moments: Moment[]) {
  const tails: number[] = [];
  const cards = moments.sort(sortTime).map((item) => {
    let level = tails.findIndex((until) => until <= item.start);
    if (level < 0) level = tails.length;
    tails[level] = item.end;
    return { item, level };
  });
  return { cards, height: Math.max(1, tails.length) };
}
export default function Timeline(props: GridProps) {
  const {
    plan,
    day,
    moments,
    tracks,
    cursor,
    zoom,
    seek,
    commit,
    saving,
    readOnly,
    open,
    addTrack,
    center,
    following,
    conflictIds,
    focusId,
  } = props;
  const viewport = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [preview, setPreview] = useState<Moment | null>(null);
  const [hint, setHint] = useState<{ track: string; at: number; row: number } | null>(null);
  const [folded, setFolded] = useState<string[]>([]);
  const [tooltip, setTooltip] = useState<{ item: Moment; x: number; y: number; above: boolean } | null>(null);
  const [size, setSize] = useState(0);
  const [offset, setOffset] = useState(0);
  const handleOffset = useRef(0);
  const pan = useRef({ x: 0, scroll: 0, moved: false });
  const scrollTime = useRef(0);
  const prevScale = useRef(0);
  const label = size < 560 ? clamp(Math.round(size * 0.44), 140, 210) : clamp(Math.round(size * 0.22), 228, 342);
  const available = Math.max(150, size - label);
  const end = Math.max(24, ...moments.map((m) => Math.ceil(m.end / 60)));
  const small = available < 320;
  // Always leave complete hour labels on screen at the default scale.
  const slots = small ? 8 : clamp(Math.floor(available / 62), 8, 12);
  const hour = Math.max(available / end, ((available / slots) * zoom) / 100);
  const tickStep = Math.ceil((small ? 37 : 51) / hour);
  const unit = hour / 60;
  const pixels = useCallback((mins: number) => mins * unit, [unit]);
  const xToTime = (el: HTMLElement, x: number) => (x - el.getBoundingClientRect().left) / unit;
  const earliest = moments.length ? Math.min(...moments.map((m) => m.start)) : 480;
  const start = Math.floor(earliest / 60) * 60;
  const lastCenter = useRef(center);
  const initial = useRef(true);
  const focused = useRef('');
  const playingId = following ? moments.filter((m) => m.start <= cursor && cursor < m.end).at(-1)?.id : '';
  const snapTime = (n: number) => clamp(Math.round(n / 15) * 15, 0, end * 60 - 15);
  const elapsed = (a: number, b: number) => clamp(Math.round(((cursor - a) * 100) / (b - a)), 0, 100);
  function showTooltip(el: HTMLElement, item: Moment) {
    if (drag.current) return;
    const rect = el.getBoundingClientRect();
    const above = rect.bottom + 118 > window.innerHeight;
    setTooltip({
      item,
      x: clamp(rect.left + rect.width / 2, 144, window.innerWidth - 144),
      y: above ? rect.top - 10 : rect.bottom + 10,
      above,
    });
  }
  useLayoutEffect(() => {
    const el = viewport.current!;
    const measure = () => setSize(el.clientWidth);
    const dismiss = () => setTooltip(null);
    measure();
    const watcher = new ResizeObserver(measure);
    watcher.observe(el);
    window.addEventListener('scroll', dismiss, true);
    return () => {
      watcher.disconnect();
      window.removeEventListener('scroll', dismiss, true);
    };
  }, []);
  useLayoutEffect(() => {
    if (!size || !viewport.current) return;
    const wrap = viewport.current;
    if (initial.current || lastCenter.current !== center) {
      initial.current = false;
      lastCenter.current = center;
      wrap.scrollLeft = pixels(start);
    } else if (prevScale.current !== unit && prevScale.current) {
      wrap.scrollLeft = pixels(scrollTime.current);
    }
    prevScale.current = unit;
    scrollTime.current = wrap.scrollLeft / unit;
    setOffset(wrap.scrollLeft);
  }, [size, zoom, center, start, pixels, unit]);
  useLayoutEffect(() => {
    const el = viewport.current;
    if (!el || !size || !following) return;
    const x = pixels(cursor) - el.scrollLeft;
    if (x > available - 24 || x < 20) el.scrollLeft = pixels(cursor) - available * 0.27;
  }, [following, cursor, size, pixels, available]);
  useLayoutEffect(() => {
    const el = viewport.current;
    const id = playingId || (!following && focusId);
    if (!el || !id) return;
    const row = el.querySelector<HTMLElement>(`[data-moment="${CSS.escape(id)}"]`);
    if (!row) return;
    const box = el.getBoundingClientRect();
    const { top, bottom } = row.getBoundingClientRect();
    const visibleBottom = Math.min(box.bottom, window.innerHeight - (following ? 120 : 12));
    if (top < box.top + 70 || bottom > visibleBottom) {
      el.scrollTop += top - box.top - Math.max(86, (visibleBottom - box.top) / 2);
    }
  }, [playingId, focusId, following]);
  useLayoutEffect(() => {
    if (!focusId || !size || !viewport.current || focused.current === focusId) return;
    const item = moments.find((m) => m.id === focusId);
    const el = viewport.current;
    if (item) focused.current = focusId;
    if (item && (pixels(item.start) < el.scrollLeft || pixels(item.end) > el.scrollLeft + available))
      el.scrollLeft = pixels(item.start) - Math.min(100, available * 0.15);
  }, [focusId, size, moments, available, pixels]);
  function startDrag(e: PointerEvent, item: Moment) {
    if (e.button !== 0 || readOnly || saving || !viewport.current) return;
    e.preventDefault();
    e.stopPropagation();
    setHint(null);
    setTooltip(null);
    const edge = (e.target as HTMLElement).dataset.edge;
    drag.current = {
      item,
      x: e.clientX,
      y: e.clientY,
      mode: edge === 'start' ? 'start' : edge === 'end' ? 'end' : 'move',
      scroll: viewport.current.scrollLeft,
      started: e.timeStamp,
      pageY: window.scrollY,
    };
    viewport.current.setPointerCapture(e.pointerId);
  }
  function moveDrag(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    const el = viewport.current;
    if (!d || !el || (!d.preview && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5)) return;
    if (e.pointerType === 'touch' && !d.preview && (d.scrolling || e.timeStamp - d.started < 260)) {
      d.scrolling = true;
      el.scrollLeft = d.scroll + d.x - e.clientX;
      window.scrollTo(window.scrollX, d.pageY + d.y - e.clientY);
      return;
    }
    const box = el.getBoundingClientRect();
    if (e.clientX < box.left + label + 18) el.scrollLeft -= 10;
    if (e.clientX > box.right - 20) el.scrollLeft += 10;
    const delta = Math.round((e.clientX - d.x + el.scrollLeft - d.scroll) / unit / 15) * 15;
    const item = { ...d.item };
    if (d.mode === 'start')
      item.start = clamp(item.start + delta, Math.max(0, item.end - 1440), Math.min(1439, item.end - 15));
    if (d.mode === 'end')
      item.end = clamp(item.end + delta, item.start + 15, Math.min(item.start + 1440, end * 60));
    if (d.mode === 'move') {
      const len = item.end - item.start;
      item.start = clamp(item.start + delta, 0, 1425);
      item.end = item.start + len;
      for (const row of el.querySelectorAll<HTMLElement>('[data-lane]')) {
        const r = row.getBoundingClientRect();
        if (e.clientY >= r.top && e.clientY < r.bottom) {
          item.track = row.dataset.lane!;
          break;
        }
      }
    }
    d.preview = item;
    setPreview(item);
  }
  function endDrag(e: PointerEvent<HTMLDivElement>, cancel = false) {
    const d = drag.current;
    if (!d) return;
    if (viewport.current?.hasPointerCapture(e.pointerId)) viewport.current.releasePointerCapture(e.pointerId);
    drag.current = null;
    setPreview(null);
    if (cancel || d.scrolling) return;
    if (!d.preview) open({ kind: 'moment', value: d.item });
    else if (
      d.item.start !== d.preview.start ||
      d.item.end !== d.preview.end ||
      d.item.track !== d.preview.track
    ) {
      void commit(
        { ...plan, moments: updateList(plan.moments, d.preview) },
        d.mode === 'move' ? 'Moment déplacé' : 'Durée modifiée',
      );
    }
  }
  function hintAt(e: MouseEvent<HTMLButtonElement>, track: string, rows: number) {
    if (readOnly || drag.current || e.buttons) return;
    const at = snapTime(xToTime(e.currentTarget, e.clientX));
    const rect = e.currentTarget.getBoundingClientRect();
    const row = Math.floor(((e.clientY - rect.top) * rows) / rect.height);
    if (!hint || hint.track !== track || hint.at !== at || hint.row !== row) setHint({ track, at, row });
  }
  function scrub(e: PointerEvent<HTMLDivElement>) {
    seek(clamp(Math.round(xToTime(e.currentTarget, e.clientX) / 5) * 5, 0, end * 60 - 1));
  }
  function panStart(e: PointerEvent<HTMLButtonElement>) {
    pan.current = { x: e.clientX, scroll: viewport.current?.scrollLeft || 0, moved: false };
    if (e.pointerType === 'mouse' && e.button === 0) e.currentTarget.setPointerCapture(e.pointerId);
  }
  function panMove(e: PointerEvent<HTMLButtonElement>) {
    if (!viewport.current || e.pointerType !== 'mouse' || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const dx = pan.current.x - e.clientX;
    if (Math.abs(dx) > 4 || pan.current.moved) {
      pan.current.moved = true;
      setHint(null);
      viewport.current.scrollLeft = pan.current.scroll + dx;
    }
  }
  function place(e: MouseEvent<HTMLButtonElement>, track: string) {
    if (readOnly || pan.current.moved) return;
    const at = snapTime(xToTime(e.currentTarget, e.clientX));
    setHint(null);
    open({ kind: 'moment', value: blankMoment(track, day + Math.floor(at / 1440), at % 1440) });
  }
  const placed = preview ? updateList(moments, preview) : moments;
  const music = useMusic();
  const soundtrack = pack(placed.filter((m) => music?.byMoment.has(m.id)));
  const hours = Array.from({ length: end }, (_, i) => i);
  const allFolded = tracks.every((t) => folded.includes(t.id));
  const timelineWidth = hour * end;
  const cursorX = pixels(cursor);
  const visible = cursorX >= offset - 1 && cursorX <= offset + available + 1;
  const markerX = clamp(cursorX, offset + 26, offset + available - 26);
  function percentagePosition(from: number, to: number): CSSProperties | undefined {
    const x = pixels(to) - offset;
    if (x < 0 || x > available) return { display: 'none' };
    const room = small ? 37 : 48;
    const crossesCursor = cursor > to && pixels(cursor - to) < room;
    if ((crossesCursor || x + room > available) && pixels(from) - offset > room) {
      return { left: 'auto', right: 'calc(100% + 6px)' };
    }
  }
  const windowFraction = available / timelineWidth;
  const leftFraction = clamp(offset / timelineWidth, 0, 1 - windowFraction);
  function moveView(e: PointerEvent<HTMLDivElement>, start: boolean) {
    if (!viewport.current) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    if (start) {
      e.currentTarget.setPointerCapture(e.pointerId);
      handleOffset.current =
        x >= leftFraction && x <= leftFraction + windowFraction ? x - leftFraction : windowFraction / 2;
    }
    if (e.currentTarget.hasPointerCapture(e.pointerId))
      viewport.current.scrollLeft = (x - handleOffset.current) * timelineWidth;
  }
  const moveBy = (direction: number) =>
    viewport.current?.scrollBy({ left: direction * Math.min(hour * 3, available * 0.75), behavior: 'smooth' });
  const overview = (
    <div className="overview">
      <IconButton label="Voir les heures précédentes" disabled={offset <= 1} onClick={() => moveBy(-1)}>
        <ChevronLeft size={16} />
      </IconButton>
      <div
        className="minimap"
        role="slider"
        aria-label="Naviguer dans la journée"
        title="Faites glisser la fenêtre pour parcourir la journée"
        tabIndex={0}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(leftFraction * 100)}
        aria-valuetext={time(offset / unit)}
        onPointerDown={(e) => moveView(e, true)}
        onPointerMove={(e) => moveView(e, false)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault();
            moveBy(e.key === 'ArrowLeft' ? -1 : 1);
          }
        }}
      >
        <div className="mini-lanes">
          {tracks.map((t) => (
            <div key={t.id} className={'tone-' + t.color}>
              {moments
                .filter((m) => m.track === t.id)
                .map((m) => (
                  <i
                    key={m.id}
                    style={{
                      left: (100 * m.start) / (end * 60) + '%',
                      width: (100 * (m.end - m.start)) / (end * 60) + '%',
                    }}
                  />
                ))}
            </div>
          ))}
        </div>
        <div
          className="mini-window"
          style={{ left: leftFraction * 100 + '%', width: windowFraction * 100 + '%' }}
        />
      </div>
      <IconButton
        label="Voir les heures suivantes"
        disabled={offset + available >= timelineWidth - 1}
        onClick={() => moveBy(1)}
      >
        <ChevronRight size={16} />
      </IconButton>
    </div>
  );
  return (
    <>
      <div
        className={'timeline-window' + (preview ? ' dragging' : '')}
        ref={viewport}
        onScroll={(e) => {
          scrollTime.current = e.currentTarget.scrollLeft / unit;
          setOffset(e.currentTarget.scrollLeft);
        }}
        onPointerMove={moveDrag}
        onPointerUp={(e) => endDrag(e)}
        onPointerCancel={(e) => endDrag(e, true)}
      >
        <div
          className="timeline"
          style={
            { width: label + timelineWidth, '--label': label + 'px', '--hour': hour + 'px' } as CSSProperties
          }
        >
          <div className="time-header">
            <div className="tracks-title fixed-lane">
              <button
                className="fold-all"
                title={allFolded ? 'Déplier toutes les pistes' : 'Replier toutes les pistes'}
                onClick={() => setFolded(allFolded ? [] : tracks.map((t) => t.id))}
              >
                {allFolded ? <ChevronsUpDown size={16} /> : <ChevronsDownUp size={16} />} Pistes
              </button>
              {!readOnly && (
                <IconButton label="Ajouter une piste" onClick={addTrack}>
                  <Plus size={18} />
                </IconButton>
              )}
            </div>
            <div
              className="time-axis"
              role="slider"
              aria-label="Curseur de lecture"
              aria-valuemin={0}
              aria-valuemax={end * 60 - 1}
              aria-valuenow={Math.floor(cursor)}
              aria-valuetext={time(cursor)}
              tabIndex={0}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                scrub(e);
              }}
              onPointerMove={(e) => {
                if (e.currentTarget.hasPointerCapture(e.pointerId)) scrub(e);
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                  e.preventDefault();
                  seek(clamp(cursor + (e.key === 'ArrowLeft' ? -15 : 15), 0, end * 60 - 1));
                }
              }}
            >
              {hours
                .filter((h) => h % 6 === 0)
                .map((h) => {
                  const x = Math.max(h * hour, offset);
                  const width = Math.min((h + 6) * hour, offset + available, timelineWidth) - x;
                  return (
                    width > 0 && (
                      <span className="day-period" key={h} style={{ left: x, width }}>
                        {width > (small ? 72 : 90) &&
                          (h % 24 === 0
                            ? 'Nuit'
                            : h % 24 === 6
                              ? 'Matin'
                              : h % 24 === 12
                                ? 'Après-midi'
                                : 'Soirée')}
                      </span>
                    )
                  );
                })}
              {hours.map((h) => {
                const left = hour * h;
                const center = left + (small ? 21 : 27);
                if (
                  (h - start / 60) % tickStep ||
                  left < offset - 1 ||
                  center + 18 > offset + available ||
                  (visible && Math.abs(markerX - center) < (small ? 42 : 47))
                )
                  return null;
                return (
                  <span key={h} className="tick" style={{ left }}>
                    {time(h * 60)}
                    {h >= 24 && <sup>+1</sup>}
                  </span>
                );
              })}
              {visible && (
                <span className="playhead" style={{ left: markerX }}>
                  {time(cursor)}
                </span>
              )}
            </div>
          </div>
          <div className="grid-rules" aria-hidden="true">
            {hours.map((h) => (
              <span key={h} style={{ left: hour * h }} />
            ))}
          </div>
          {music && soundtrack.cards.length > 0 && (
            <div className="track-row soundtrack" style={{ height: 38 * soundtrack.height + 14 }}>
              <button className="fixed-lane" onClick={() => music.open({ page: 'playlist' })}>
                <span className="waveform" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                </span>
                Musiques{' '}
                <small>
                  {soundtrack.cards.reduce(
                    (count, { item }) => count + (music.byMoment.get(item.id)?.length ?? 0),
                    0,
                  )}
                </small>
                <ChevronRight size={15} />
              </button>
              <div className="cue-area">
                {soundtrack.cards.map(({ item, level }) => {
                  const songs = music.byMoment.get(item.id)!;
                  const span = pixels(item.end - item.start);
                  const label = `${item.name} · ${range(item)} : ${songs.map((s) => `${s.title} — ${s.artist}`).join(', ')}`;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={'music-cue' + (item.start <= cursor && cursor < item.end ? ' playing' : '')}
                      style={{
                        left: pixels(item.start) + 2,
                        width: Math.max(14, span - 4),
                        top: 10 + level * 38,
                      }}
                      aria-label={label}
                      title={label}
                      onClick={() => music.open({ page: 'playlist', momentId: item.id })}
                    >
                      {span < 50 && (songs[0].title.length > 7 || span < 35) ? (
                        <small>{songs.length}</small>
                      ) : (
                        <>
                          <span className={span < 50 ? 'short-cue' : undefined}>
                            {songs[0].title}
                            {span > 188 && <em> · {songs[0].artist}</em>}
                          </span>
                          {songs.length > 1 && span > 95 && <small>+{songs.length - 1}</small>}
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {tracks.map((track) => {
            const { height, cards } = pack(placed.filter((m) => m.track === track.id));
            const expanded = cards.length > 0 && !folded.includes(track.id);
            const rows = expanded ? cards.length + 1 : height;
            const from = cards[0]?.item.start ?? 0;
            const to = Math.max(0, ...cards.map(({ item }) => item.end));
            const activeIndex = cards.findIndex(({ item }) => item.start <= cursor && cursor < item.end);
            const current = activeIndex !== -1;
            return (
              <div
                className={`track-row tone-${track.color}${expanded ? ' detailed' : ''}${current ? ' current' : ''}`}
                data-lane={track.id}
                key={track.id}
                style={{ height: `calc(var(--row) * ${rows})`, '--active-row': activeIndex + 1 } as CSSProperties}
              >
                <div className="lane-names fixed-lane">
                  <div className="lane-title">
                    <button
                      type="button"
                      className="fold-track"
                      disabled={!cards.length}
                      aria-expanded={expanded}
                      aria-label={`${expanded ? 'Replier' : 'Déplier'} ${track.name}`}
                      onClick={() =>
                        setFolded(expanded ? [...folded, track.id] : folded.filter((id) => id !== track.id))
                      }
                    >
                      {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                    </button>
                    <button
                      disabled={readOnly}
                      className="track-label"
                      title={readOnly ? track.name : `Modifier la piste ${track.name}`}
                      onClick={() => open({ kind: 'track', value: track })}
                    >
                      <span className="truncate">{track.name}</span>
                      <small>{cards.length}</small>
                      {!readOnly && <Pencil className="label-pencil" size={14} />}
                    </button>
                  </div>
                  {expanded &&
                    cards.map(({ item }) => {
                      const person = providerOf(plan, item.provider);
                      return (
                        <div
                          key={item.id}
                          className={
                            'moment-name' + (item.start <= cursor && cursor < item.end ? ' current' : '')
                          }
                        >
                          <FaceStack
                            people={linkedPeople(plan.providers, item.provider)}
                            eventId={plan.id}
                            readOnly={readOnly}
                            onOpen={(provider) => open({ kind: 'provider', value: provider })}
                            onAssign={() => open({ kind: 'moment', value: item })}
                          />
                          <button
                            type="button"
                            className="moment-title"
                            title={`${item.name} · ${range(item)}${person ? ' · ' + person.name : ''}`}
                            onClick={() => open({ kind: 'moment', value: item })}
                          >
                            <span>{item.name}</span>
                          </button>
                          {!readOnly && (
                            <PublicMomentButton plan={plan} moment={item} commit={commit} saving={saving} />
                          )}
                        </div>
                      );
                    })}
                </div>
                <div className="track-space">
                  <button
                    type="button"
                    tabIndex={-1}
                    className={'free-space' + (readOnly ? ' pan-only' : '')}
                    aria-hidden={readOnly}
                    aria-label={
                      readOnly ? 'Parcourir le planning' : 'Ajouter un moment sur la piste ' + track.name
                    }
                    onPointerDown={panStart}
                    onPointerMove={panMove}
                    onMouseMove={(e) => hintAt(e, track.id, rows)}
                    onMouseLeave={() => setHint(null)}
                    onClick={(e) => place(e, track.id)}
                  >
                    {hint?.track === track.id && !preview && (
                      <span
                        className="new-hint"
                        style={{ left: pixels(hint.at), top: `calc(var(--row) * ${hint.row + 0.5})` }}
                      >
                        <Plus size={12} />
                        {time(hint.at)}
                      </span>
                    )}
                  </button>
                  {expanded && (
                    <div
                      className="group-progress"
                      aria-hidden="true"
                      style={{ left: pixels(from), width: pixels(to - from) }}
                    >
                      <i style={{ width: `${elapsed(from, to)}%` }} />
                      <span style={percentagePosition(from, to)}>{elapsed(from, to)}%</span>
                    </div>
                  )}
                  {cards.map(({ item, level }, index) => {
                    const person = providerOf(plan, item.provider);
                    const span = Math.max(16, pixels(item.end - item.start) - (expanded ? 0 : 5));
                    const warn = conflictIds.has(item.id);
                    const hasFace = !expanded && person && span > Math.max(136, item.name.length * 6.6 + 68);
                    const title = item.name + ' · ' + range(item) + (person ? ' · ' + person.name : '');
                    const live = cursor >= item.start && cursor < item.end;
                    const percent = elapsed(item.start, item.end);
                    return (
                      <button
                        key={item.id}
                        data-moment={item.id}
                        className={
                          'moment' +
                          (expanded ? ' gantt-bar' : '') +
                          (expanded && item.end - item.start <= 30 ? ' milestone' : '') +
                          (preview?.id === item.id ? ' moving' : '') +
                          (readOnly ? ' readonly' : '') +
                          (span < 55
                            ? ' tiny'
                            : span < 95
                              ? ' compact short'
                              : span < 122
                                ? ' compact'
                                : span < 141
                                  ? ' snug'
                                  : '') +
                          (live ? ' performing' : '')
                        }
                        style={{
                          left: pixels(item.start) + (expanded ? 0 : 2),
                          width: span,
                          top: `calc(var(--row) * ${expanded ? index + 1.5 : level + 0.5})`,
                        }}
                        onPointerEnter={(e) => {
                          if (e.pointerType === 'mouse') showTooltip(e.currentTarget, item);
                        }}
                        onPointerLeave={() => setTooltip(null)}
                        onFocus={(e) => {
                          if (e.currentTarget.matches(':focus-visible')) showTooltip(e.currentTarget, item);
                        }}
                        onBlur={() => setTooltip(null)}
                        onPointerDown={(e) => startDrag(e, item)}
                        onClick={(e) => {
                          setTooltip(null);
                          if (e.detail === 0 || readOnly || saving) open({ kind: 'moment', value: item });
                        }}
                        aria-label={title}
                      >
                        {!readOnly && <i data-edge="start" className="resize left-edge" />}
                        {expanded ? (
                          <>
                            <i className="bar-fill" style={{ width: `${percent}%` }} />
                            <span className="bar-percentage" style={percentagePosition(item.start, item.end)}>
                              {item.end - item.start <= 30 ? time(item.start) : `${percent}%`}
                            </span>
                          </>
                        ) : span < 55 ? (
                          !warn && <SymbolIcon name={track.icon} size={Math.min(17, span - 4)} />
                        ) : (
                          <span className="moment-copy">
                            <strong className={span < 129 && item.name.length > 13 ? 'wrap-title' : undefined}>
                              {item.name}
                            </strong>
                            <span>{span < 85 ? time(item.start) : range(item)}</span>
                          </span>
                        )}
                        {warn ? (
                          <TriangleAlert className="warn-icon" size={16} />
                        ) : (
                          hasFace && <Avatar person={person} size={34} eventId={plan.id} />
                        )}
                        {!readOnly && <i data-edge="end" className="resize right-edge" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
          <span className="cursor-line" style={{ left: label + pixels(cursor) }} />
          {preview && <div className="drag-hint">{range(preview)}</div>}
        </div>
      </div>
      {tooltip && !preview && (
        <div
          className={'moment-tip' + (tooltip.above ? ' above' : '')}
          role="tooltip"
          style={{ left: tooltip.x, top: tooltip.y }}
        >
          <strong>
            <i />
            {tooltip.item.name}
          </strong>
          <span>
            {time(tooltip.item.start)} → {time(tooltip.item.end)} ·{' '}
            {duration(tooltip.item.end - tooltip.item.start)}
          </span>
          <div>
            <span>{elapsed(tooltip.item.start, tooltip.item.end)}% écoulés</span>
            <b>{providerOf(plan, tooltip.item.provider)?.name || tooltip.item.place}</b>
          </div>
        </div>
      )}
      {props.children(overview)}
    </>
  );
}
