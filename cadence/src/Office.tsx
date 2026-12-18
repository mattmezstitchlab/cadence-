import { useState } from 'react';
import type { Plan, Tab } from './model';
import { displayDate } from './model';
import { CalendarDays, UsersRound, Briefcase } from 'lucide-react';

export function Office({ plans, navigate, visit }: { plans: Plan[]; navigate: (tab: Tab) => void; visit: (id: string, tab: Tab) => void }) {
  const [section, setSection] = useState<'relations' | 'activity'>('activity');
  const [query, setQuery] = useState('');
  const match = (value: string) => value.toLowerCase().includes(query.trim().toLowerCase());
  return <section className="panel" style={{padding:16}}>
    <h1>Mon bureau</h1>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(120px,1fr))',gap:8}}>
      <button className="btn" onClick={() => navigate('agenda')}><CalendarDays size={18}/>Mon temps</button>
      <button className="btn" aria-pressed={section==='relations'} onClick={() => setSection('relations')}><UsersRound size={18}/>Mes relations</button>
      <button className="btn" aria-pressed={section==='activity'} onClick={() => setSection('activity')}><Briefcase size={18}/>Mon activité</button>
    </div>
    <label>Rechercher <input type="search" value={query} onChange={e => setQuery(e.target.value)}/></label>
    <div style={{display:'grid',gap:12,marginTop:16}}>
      {section==='activity' ? plans.filter(p=>match(p.title+' '+p.venue)).map(p=>
        <article key={p.id} className="panel" style={{padding:12}}>
          <h3>{p.title}</h3><p>{displayDate(p.date,'short')} · {p.venue}</p>
          <div style={{display:'flex',flexWrap:'wrap',gap:8}}>
            {([['site','Mon événement'],['planning','Planning'],['budget','Budget'],['taches','Tâches']] as const).map(([tab,label])=><button key={tab} className="btn" onClick={()=>visit(p.id,tab)}>{label}</button>)}
          </div>
        </article>) : plans.flatMap(p=>p.providers.filter(v=>match(v.name+' '+v.role)).map(v=>
        <button key={p.id+':'+v.id} className="btn" style={{height:'auto',whiteSpace:'normal',textAlign:'left',justifyContent:'flex-start',padding:12}} onClick={()=>visit(p.id,'prestataires')}>
          <span><strong>{v.name}</strong> · {v.role}<br/><small>{p.title}</small></span>
        </button>))}
    </div>
  </section>;
}
