import { useEffect, useRef, useState } from 'react';
import { Download, Upload, CreditCard, Pencil, ArrowUpRight } from 'lucide-react';
import { identityFromExchange, importedIdentityId, identityExchange, identityLimits, emptyIdentity, type Identity, type IdentityFields } from './identity';
import { readAccountIdentity, saveAccountIdentity } from './identity-account';

export function IdentityCard({discover}:{discover:()=>void}) {
  const [owner,setOwner] = useState('');
  const [card,setCard] = useState<Identity|null>(null);
  const [fields,setFields] = useState<IdentityFields>(emptyIdentity);
  const [editing,setEditing] = useState(false);
  const [loading,setLoading] = useState(true);
  const [busy,setBusy] = useState(false);
  const [problem,setProblem] = useState('');
  const [notice,setNotice] = useState('');
  const [importId,setImportId] = useState<string>();
  const fileInput = useRef<HTMLInputElement>(null);
  useEffect(()=>{
    let live=true;
    readAccountIdentity().then(({owner,card})=>{
      if(!live) return;
      setOwner(owner); setCard(card); setFields(card || emptyIdentity); setEditing(false);
    }).catch((e:unknown)=>{if(live) setProblem(e instanceof Error ? e.message : 'Carte indisponible.');})
      .finally(()=>{if(live) setLoading(false);});
    return ()=>{live=false;};
  },[]);
  async function save() {
    setBusy(true);setProblem('');setNotice('');
    try {
      const result = await saveAccountIdentity(owner,fields,importId);
      setCard(result);setFields(result);setImportId(undefined);setEditing(false);setNotice('Carte enregistrée sur votre compte.');
    } catch (e) {setProblem(e instanceof Error ? e.message : 'Enregistrement impossible.');}
    finally {setBusy(false);}
  }
  async function importCard(file?: File) {
    if (!file) return;
    setProblem('');setNotice('');
    try {
      if (!file.size || file.size > 8*1024*1024) throw new Error('Choisissez un fichier .aime.json de 8 Mo maximum.');
      const input = JSON.parse(await file.text());
      setFields(identityFromExchange(input));setImportId(importedIdentityId(input));
      setEditing(true);setNotice('Vérifiez les quatre champs importés avant d’enregistrer.');
    } catch (e) {setProblem(e instanceof Error ? e.message : 'Fichier illisible.');}
  }
  function exportCard() {
    if (!card) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(identityExchange(card),null,2)],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='carte-cadence.aime.json';a.click();
    window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <section className="identity-panel" aria-label="Ma carte">
    <div className="identity-card">
      <CreditCard size={24} aria-hidden="true"/>
      <div>
        <p>Carte universelle</p>
        <h2>{card?.name || 'Votre identité'}</h2>
        {card?.activity && <p>{card.activity}{card.city ? ' · '+card.city : ''}</p>}
        {!card?.activity && card?.city && <p>{card.city}</p>}
        {card?.bio && <p className="identity-bio">{card.bio}</p>}
      </div>
    </div>
    <div className="identity-controls">
      {loading && <p role="status">Ouverture de votre carte…</p>}
      {!loading && owner && <>
        {editing ? <form onSubmit={e=>{e.preventDefault();void save();}}>
          <p className="form-note">Un profil de présentation, enregistré sur votre compte. Aucun site n’est publié automatiquement. N’ajoutez pas de données confidentielles.</p>
          <div className="identity-fields">
            {([['name','Nom'],['activity','Activité'],['city','Ville'],['bio','Présentation']] as const).map(([key,label])=><label key={key}>{label}
              {key==='bio' ? <textarea maxLength={identityLimits[key]} value={fields[key]} onChange={e=>setFields({...fields,[key]:e.target.value})} /> :
                <input required={key==='name'} maxLength={identityLimits[key]} value={fields[key]} onChange={e=>setFields({...fields,[key]:e.target.value})} />}
            </label>)}
          </div>
          <div className="identity-actions"><button className="btn primary" disabled={busy}>Enregistrer ma carte</button>
          <button className="btn" type="button" disabled={busy} onClick={()=>{setFields(card||emptyIdentity);setImportId(undefined);setEditing(false);setProblem('');setNotice('');}}>Annuler</button></div>
        </form> : <>
          <button className="btn primary identity-discover" onClick={card?discover:()=>setEditing(true)}>{card?'Créer avec ma carte':'Créer ma carte'}<ArrowUpRight size={17}/></button>
          {card&&<button className="btn subtle" onClick={()=>setEditing(true)}><Pencil size={16}/>Modifier ma carte</button>}
          <details className="identity-transfer"><summary>{card?'Importer / exporter':'Importer une carte'}</summary><div className="identity-actions">
            <input ref={fileInput} hidden type="file" accept=".json,application/json" onChange={e=>{void importCard(e.target.files?.[0]);e.target.value='';}} />
            <button className="btn" disabled={busy} onClick={()=>fileInput.current?.click()}><Upload size={16}/>Importer ma carte publique AIME</button>
            {card&&<button className="btn" onClick={exportCard}><Download size={16}/>Exporter la carte publique</button>}
          </div></details>
        </>}
      </>}
      {problem && <p role="alert" className="red">{problem}</p>}
      {notice && <p role="status">{notice}</p>}
    </div>
  </section>;
}
