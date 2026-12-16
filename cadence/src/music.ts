import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { errText, isoAt, musicAccess, request, time } from './model';
import type { Moment, Plan } from './model';

export type Song = {
  id: string;
  title: string;
  artist: string;
  url: string;
  momentId: string;
  author: string;
  pending: boolean;
};
export type Cue = Pick<Moment, 'id' | 'name' | 'day' | 'start' | 'end'>;
export type Program = Pick<Plan, 'title' | 'date'> & { moments: Cue[] };
export type MusicPage = 'playlist' | 'pending' | 'share';
export type MusicView = { page: MusicPage; momentId?: string; add?: boolean };
type MusicData = { songs: Song[]; guestKey?: string; djKey?: string; event?: Program };
export type MusicTools = {
  pending: number;
  visible: boolean;
  byMoment: Map<string, Song[]>;
  open: (view: MusicView) => void;
};
export const MusicContext = createContext<MusicTools | null>(null);
export const useMusic = () => useContext(MusicContext);
export function usePlaylist(eventId?: string) {
  const [data, setData] = useState<MusicData>();
  const [error, setError] = useState('');
  const [syncError, setSyncError] = useState('');
  const [saving, setSaving] = useState(false);
  const counter = useRef(0);
  const lock = useRef(false);
  const path = musicAccess ? 'music?' + musicAccess : 'music';
  const query = musicAccess ? path : `music?eventId=${encodeURIComponent(eventId || '')}`;
  const reload = useCallback(async () => {
    const sequence = ++counter.current;
    try {
      const next = await request<MusicData>(query);
      if (counter.current !== sequence) return;
      setData(next);
      setSyncError('');
    } catch (e) {
      if (counter.current === sequence) {
        setSyncError(errText(e));
        if (musicAccess) setData(undefined);
      }
    }
  }, [query]);
  useEffect(() => {
    if (!eventId && !musicAccess) return;
    const refresh = () => {
      if (!lock.current && !document.hidden) void reload();
    };
    const initial = window.setTimeout(reload, 0);
    const timer = window.setInterval(refresh, 20000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [reload, eventId]);
  async function mutate(method: 'POST' | 'PUT' | 'DELETE', body: object) {
    if (lock.current) return false;
    lock.current = true;
    setSaving(true);
    setError('');
    try {
      await request(path, method, { eventId, ...body });
      await reload();
      return true;
    } catch (e) {
      setError(errText(e));
      return false;
    } finally {
      setSaving(false);
      lock.current = false;
    }
  }
  return { data, error, syncError, saving, reload, mutate, clear: () => setError('') };
}
export type PlaylistState = ReturnType<typeof usePlaylist>;
export function ordered(moments: Cue[]) {
  return [...moments].sort((a, b) => a.day - b.day || a.start - b.start || a.end - b.end);
}
export function groupSongs(songs: Song[], moments: Cue[]) {
  const groups = new Map<string, Song[]>();
  for (const moment of ordered(moments)) groups.set(moment.id, []);
  groups.set('', []);
  for (const song of songs) (groups.get(song.momentId) ?? groups.get('')!).push(song);
  for (const [key, group] of groups) if (!group.length) groups.delete(key);
  return groups;
}
export function exportPlaylist(plan: Program, selection: Map<string, Song[]>) {
  const cell = (value: string) => `"${(/^[=+@\-\t\r]/.test(value) ? "'" : '') + value.replace(/"/g, '""')}"`;
  const lines = ['Date;Début;Fin;Moment;Ordre;Titre;Artiste;Lien'];
  selection.forEach((songs, key) => {
    const m = plan.moments.find((item) => item.id === key);
    songs.forEach((song, i) =>
      lines.push(
        [
          m ? isoAt(plan.date, m.day) : '',
          m ? time(m.start) : '',
          m ? time(m.end) + (m.end >= 1440 ? ' (+1)' : '') : '',
          m?.name || 'Au choix du DJ',
          String(i + 1),
          song.title,
          song.artist,
          song.url,
        ]
          .map(cell)
          .join(';'),
      ),
    );
  });
  const url = URL.createObjectURL(new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `Playlist DJ - ${plan.title}.csv`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
