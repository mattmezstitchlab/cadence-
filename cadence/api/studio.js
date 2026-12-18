import supabase from './db-client.js';
import { account } from '../server/identity.js';
import { applyApiHeaders } from '../server/http.js';
import { createStudioDraft,normalizeStudioDraft,studioTemplate,studioModel } from '../server/studio-document.js';
import { randomUUID } from 'node:crypto';
import { resolveSharedContent } from '../server/shared-content.js';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fields='id,template,draft,revision,updated_at';
const failure=(res,status,error)=>res.status(status).json({error});
const result=(row)=>({id:row.id,template:row.template,draft:row.draft,revision:row.revision,updated_at:row.updated_at});
function check(error) { if(error)throw error; }
export default async function studio(req,res){
 applyApiHeaders(req,res);
 res.setHeader('Cache-Control','no-store');
 if(req.method==='OPTIONS')return res.status(204).end();
 try{
  const owner=await account(req);
  // Only authenticated account owners. No workspace IDs, role claims, shared links or anonymous projection.
  const table=()=>supabase.from('cadence_studio_spaces');
  if(req.method==='GET'){
   const id=req.query.id;
   if(id!==undefined){
    if(typeof id!=='string'||!uuid.test(id))return failure(res,400,'Espace non valide.');
    const {data,error}=await table().select(fields).eq('owner_id',owner.id).eq('id',id).maybeSingle();
    check(error);if(!data)return failure(res,404,'Espace introuvable.');
    const shared=await resolveSharedContent(supabase,owner.id,data.draft);
    return res.status(200).json({...result(data),sharedRecords:shared.records});
   }
   const {data,error}=await table().select('id,template,revision,updated_at,title:draft->>title,linked_event_id:draft->>linkedEventId').eq('owner_id',owner.id).order('updated_at',{ascending:false}).range(0,199);
   check(error);return res.status(200).json((data||[]).map(r=>{
    const model=studioModel(r.template?.id);
    const kind=model?.universe==='boutique'?'shop':model&&(model.group==='metiers'||['professionnel','artiste','association','entreprise','culture'].includes(model.universe))?'activity':'site';
    return {id:r.id,template:r.template,revision:r.revision,updated_at:r.updated_at,title:r.title||r.draft?.title||'',kind,modelName:model?.name||'',cover:model?.cover||'',linkedEventId:r.linked_event_id||r.draft?.linkedEventId||''};
   }));
  }
  if(req.method==='POST'){
   const template=studioTemplate(req.body?.template);
   if(!template||typeof req.body?.reuseIdentity!=='boolean')return failure(res,400,'Modèle de site non valide.');
   const draft=createStudioDraft(template,req.body.reuseIdentity?owner.user_metadata?.cadence_identity_v1:{});
   if(!normalizeStudioDraft(draft))return failure(res,400,'Composition non valide.');
   const row={id:randomUUID(),owner_id:owner.id,template,draft,revision:1,updated_at:new Date().toISOString()};
   const {data,error}=await table().insert(row).select(fields).single();check(error);
   return res.status(201).json(result(data));
  }
  if(req.method==='PUT'){
   const {id,revision,draft}=req.body||{};
   if(typeof id!=='string'||!uuid.test(id)||!Number.isSafeInteger(revision)||revision<1||revision>=2147483647)return failure(res,400,'Version non valide.');
   const clean=normalizeStudioDraft(draft);
   if(!clean)return failure(res,400,'Contenu non valide ou trop volumineux.');
   const before=await table().select('id,revision').eq('owner_id',owner.id).eq('id',id).maybeSingle();
   check(before.error);if(!before.data)return failure(res,404,'Espace introuvable.');
   if(before.data.revision!==revision)return failure(res,409,'Une autre fenêtre a enregistré cet espace. Rechargez avant de réessayer.');
   const shared=await resolveSharedContent(supabase,owner.id,clean);
   if(!shared.complete)return failure(res,400,'Un contenu lié est introuvable dans votre bibliothèque ou dans cette collection.');
   if(clean.linkedEventId){
    const event=await supabase.from('events').select('id').eq('owner_id',owner.id).eq('id',clean.linkedEventId).maybeSingle();
    check(event.error);if(!event.data)return failure(res,400,'Cet événement ne fait pas partie de votre compte.');
   }
   const saved=await table().update({draft:clean,revision:revision+1,updated_at:new Date().toISOString()}).eq('owner_id',owner.id).eq('id',id).eq('revision',revision).select(fields).maybeSingle();
   check(saved.error);return saved.data?res.status(200).json({...result(saved.data),sharedRecords:shared.records}):failure(res,409,'Une autre fenêtre a enregistré cet espace. Rechargez avant de réessayer.');
  }
  return failure(res,405,'Action non disponible.');
 }catch(error){
  if(error?.http)return failure(res,error.http,error.message);
  if(['42P01','PGRST205'].includes(error?.code))return failure(res,503,'Le stockage Studio doit être activé sur cette préproduction.');
  return failure(res,500,'Impossible de joindre le stockage Studio.');
 }
}
