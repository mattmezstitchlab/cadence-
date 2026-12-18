import { useState } from 'react';
import type { Plan } from './model';
import { isoAt, range } from './model';
import { crossEventConflicts } from './agenda-conflicts.js';

export function Agenda({ plans, visit }: { plans: Plan[]; visit: (id: string, day: number) => void }) {
  const [query, setQuery] = useState('');
  const allRows = plans.flatMap(plan => plan.moments.length
    ? plan.moments.map(moment => ({ key: plan.id + ':' + moment.id, plan, day: moment.day, date: isoAt(plan.date, moment.day), start: moment.start, end: moment.end, name: moment.name, time: range(moment) }))
    : [{ key: plan.id, plan, day: 0, date: plan.date, start: 0, end: 0, name: plan.title, time: 'Horaire à préciser' }])
  const conflicts = crossEventConflicts(allRows.map(row => ({...row, eventId: row.plan.id})));
  const rows = allRows.filter(row => (row.name + ' ' + row.plan.title + ' ' + row.plan.venue).toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a,b) => a.date.localeCompare(b.date) || a.start - b.start);
  return <section className="panel" style={{padding:16}}>
    <h2>Mon agenda</h2>
    <p className="form-note">Les moments de mes événements. Cette vue ne confirme aucune disponibilité.</p>
    {!!conflicts.size && <p role="status">{conflicts.size} moments se chevauchent entre événements. Vérifiez les horaires et les personnes concernées.</p>}
    <label>Rechercher <input type="search" value={query} onChange={event => setQuery(event.target.value)} /></label>
    {!rows.length && <p>Aucun moment à afficher.</p>}
    <div style={{display:'grid',gap:8,marginTop:16}}>
      {rows.map(row => <button key={row.key} type="button" className="btn" style={{height:'auto',whiteSpace:'normal',justifyContent:'flex-start',textAlign:'left',padding:12}} onClick={() => visit(row.plan.id,row.day)}>
        <span><b>{row.date} · {row.time}</b><br />{row.name}{conflicts.has(row.key) && ' · Chevauchement à vérifier'}<br /><small>{row.plan.title} · {row.plan.venue}</small></span>
      </button>)}
    </div>
  </section>;
}
