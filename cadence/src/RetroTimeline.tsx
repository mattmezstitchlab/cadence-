import { CalendarDays, ChevronRight, Plus } from 'lucide-react';
import type { Controls, Moment, Task } from './model';
import {
  dayDiff,
  dayName,
  displayDate,
  isoAt,
  plural,
  providerOf,
  range,
  sortTime,
  today,
  updateList,
} from './model';
import { useMusic } from './music';
import { linkedPeople } from './faces';
import { Empty, FaceStack } from './ui';

export function DayTasks({ plan, day, saving, commit, open }: Controls & { day: number }) {
  const tasks = plan.tasks.filter((t) => t.day === day);
  if (!tasks.length) return null;
  return (
    <details className="day-tasks">
      <summary>
        Tâches du jour · {tasks.filter((t) => t.done).length}/{tasks.length}
      </summary>
      {tasks.map((task) => (
        <div className="flex items-center gap-3" key={task.id}>
          <input
            type="checkbox"
            checked={task.done}
            disabled={saving}
            aria-label={task.name}
            onChange={(e) =>
              void commit(
                { ...plan, tasks: updateList(plan.tasks, { ...task, done: e.target.checked }) },
                task.done ? 'Tâche à faire' : 'Tâche terminée',
              )
            }
          />
          <button
            className={task.done ? 'muted line-through' : ''}
            onClick={() => open({ kind: 'task', value: task })}
          >
            {task.name}
          </button>
        </div>
      ))}
    </details>
  );
}

export default function RetroTimeline({
  plan,
  open,
  commit,
  saving,
  readOnly,
  before,
  showDay,
}: Controls & { before: boolean; showDay: (d: number) => void }) {
  const music = useMusic();
  const inPhase = ({ day }: { day: number }) => (before ? day < 0 : day > 0);
  const tasks = plan.tasks.filter(inPhase).sort((a, b) => a.day - b.day);
  const moments = plan.moments.filter(inPhase).sort(sortTime);
  const days = Array.from(new Set([...tasks, ...moments].map((item) => item.day))).sort((a, b) => a - b);
  const done = tasks.filter((t) => t.done).length;
  const now = dayDiff(plan.date, today());
  const next = tasks.find((t) => !t.done);
  function entry(item: Task | Moment) {
    const person = providerOf(plan, item.provider);
    const task = 'done' in item;
    const songs = !task && music?.byMoment.get(item.id);
    return (
      <div
        className={'retro-entry' + (task && item.done ? ' done' : '')}
        key={(task ? 'task' : 'moment') + item.id}
      >
        {task && (
          <input
            type="checkbox"
            checked={item.done}
            disabled={saving}
            aria-label={item.name}
            onChange={(e) =>
              void commit(
                { ...plan, tasks: updateList(plan.tasks, { ...item, done: e.target.checked }) },
                item.done ? 'Tâche à faire' : 'Tâche terminée',
              )
            }
          />
        )}
        {!task && (
          <FaceStack
            people={linkedPeople(plan.providers, item.provider)}
            eventId={plan.id}
            readOnly={readOnly}
            onOpen={(provider) => open({ kind: 'provider', value: provider })}
            onAssign={() => open({ kind: 'moment', value: item })}
          />
        )}
        <button
          className="retro-detail"
          onClick={() => open(task ? { kind: 'task', value: item } : { kind: 'moment', value: item })}
        >
          {!task && <span className="retro-hour">{range(item)}</span>}
          <span className="retro-name">
            <b>{item.name}</b>
            {songs && (
              <small>
                {songs[0].title} · {songs[0].artist}
                {songs.length > 1 && ` +${songs.length - 1}`}
              </small>
            )}
          </span>
          {person && <span className="retro-person">{person.name}</span>}
          {task && (
            <span className={'retro-status' + (item.done ? ' complete' : item.day < now ? ' late' : '')}>
              {item.done ? 'Terminée' : item.day < now ? 'En retard' : 'À faire'}
            </span>
          )}
          <ChevronRight size={15} />
        </button>
      </div>
    );
  }
  return (
    <div className="schedule-box retro">
      <div className="schedule-summary">
        <div>
          <h2>{before ? 'Rétroplanning' : 'Après l’événement'}</h2>
          {tasks.length > 0 && (
            <div className="day-progress">
              <div>
                <i style={{ width: `${(100 * done) / tasks.length}%` }} />
              </div>
              <span>
                {done}/{plural(tasks.length, 'tâche')}
              </span>
            </div>
          )}
        </div>
        <div className="next-moment">
          <span>{next ? 'Prochaine échéance' : 'Calendrier'}</span>
          <strong>{next ? `${next.name} · ${dayName(next.day)}` : plural(days.length, 'jour')}</strong>
          <span>{plural(moments.length, 'moment')}</span>
        </div>
      </div>
      {!days.length ? (
        <Empty icon={<CalendarDays />}>Aucune étape prévue {before ? 'avant' : 'après'} le jour J.</Empty>
      ) : (
        days.map((d) => {
          const dayTasks = tasks.filter((t) => t.day === d);
          const dayMoments = moments.filter((m) => m.day === d);
          const complete = !!dayTasks.length && dayTasks.every((t) => t.done);
          return (
            <div key={d} className={'retro-day' + (complete ? ' complete' : '')}>
              <div className="retro-date">
                <strong>{dayName(d)}</strong>
                <span>{displayDate(isoAt(plan.date, d), 'short')}</span>
                {!!dayMoments.length && (
                  <button onClick={() => showDay(d)}>
                    Voir la journée <ChevronRight size={13} />
                  </button>
                )}
              </div>
              <div className="retro-entries">
                {dayTasks.map(entry)}
                {dayMoments.map(entry)}
              </div>
            </div>
          );
        })
      )}
      <div className="grid-footer">
        <button className="inline-action" onClick={() => showDay(0)}>
          {before ? 'Voir le jour J' : 'Revenir au jour J'} <ChevronRight size={15} />
        </button>
        {!readOnly && (
          <button className="inline-action ml-auto" onClick={() => showDay(before ? -1 : 1)}>
            <Plus size={15} />
            {before ? 'Planifier la veille' : 'Planifier le lendemain'}
          </button>
        )}
      </div>
    </div>
  );
}
