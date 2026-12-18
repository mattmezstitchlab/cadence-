import { useEffect, useState } from 'react';
import { ArrowUpRight, Plus } from 'lucide-react';
import { studioModel, type StudioTemplate } from '../server/studio-document.js';
import { errText, request } from './model';
import './studio-site.css';

type Summary={id:string;template:StudioTemplate;title:string;revision:number;updated_at:string};
export default function StudioSpaces({open,create,query=''}:{open:(id:string)=>void;create:()=>void;query?:string}){
 const [rows,setRows]=useState<Summary[]|null>(null);
 const [error,setError]=useState('');
 const [attempt,setAttempt]=useState(0);
 useEffect(()=>{let live=true;request<Summary[]>('studio').then(v=>{if(live)setRows(v);}).catch(e=>{if(live)setError(errText(e));});return()=>{live=false;};},[attempt]);
 if(error)return <div className="panel studio-notice"><p role="alert">{error}</p><button className="btn" onClick={()=>{setError('');setRows(null);setAttempt(n=>n+1);}}>Réessayer</button></div>;
 if(!rows)return <p role="status">Chargement des sites…</p>;
 const visible=rows.filter(s=>(s.title+' '+(studioModel(s.template.id)?.name||'')).toLowerCase().includes(query.trim().toLowerCase()));
 return <div className="office-grid">
  {visible.map(s=><article className="panel studio-space-card" key={s.id}><img src={studioModel(s.template.id)?.cover} alt="" loading="lazy"/><div><h2>{s.title}</h2><p>{studioModel(s.template.id)?.name} · Secret</p><button className="btn" onClick={()=>open(s.id)}>Ouvrir le Studio <ArrowUpRight size={16}/></button></div></article>)}
  {!rows.length&&<div className="panel office-empty"><h2>Créer votre site</h2><p>Une composition et les contenus de votre carte, à personnaliser dans le Studio.</p><button className="btn primary" onClick={create}><Plus size={16}/>Choisir un modèle</button></div>}
  {!!rows.length&&!visible.length&&<p>Aucun site ne correspond à la recherche.</p>}
 </div>;
}

