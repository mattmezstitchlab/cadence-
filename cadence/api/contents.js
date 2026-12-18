import supabase from './db-client.js';
import { account } from '../server/identity.js';
import { applyApiHeaders } from '../server/http.js';
import { contentFields,contentId,isContentSource,normalizeContent,projectContent } from '../server/shared-content.js';
import { randomUUID } from 'node:crypto';

const failure=(res,status,error)=>res.status(status).json({error});
function check(error){if(error)throw error;}
export default async function contents(req,res){
 applyApiHeaders(req,res);res.setHeader('Cache-Control','no-store');
 if(req.method==='OPTIONS')return res.status(204).end();
 try{
  const owner=await account(req);
  const table=()=>supabase.from('cadence_content_library');
  if(req.method==='GET'){
   const source=req.query.source;
   const offset=req.query.offset===undefined?0:Number(req.query.offset);
   if(!isContentSource(source)||!Number.isSafeInteger(offset)||offset<0||offset>100000)return failure(res,400,'Collection non valide.');
   const {data,error}=await table().select(contentFields).eq('owner_id',owner.id).eq('source',source).order('updated_at',{ascending:false}).order('id',{ascending:true}).range(offset,offset+50);
   check(error);const rows=data||[];
   return res.status(200).json({items:rows.slice(0,50).map(projectContent),hasMore:rows.length>50});
  }
  if(req.method==='POST'){
   const values=normalizeContent(req.body);
   if(!values||values.archived)return failure(res,400,'Contenu non valide.');
   const {data,error}=await table().insert({id:randomUUID(),owner_id:owner.id,...values,revision:1,updated_at:new Date().toISOString()}).select(contentFields).single();
   check(error);return res.status(201).json(projectContent(data));
  }
  if(req.method==='PUT'){
   const {id,revision}=req.body||{};const values=normalizeContent(req.body);
   if(typeof id!=='string'||!contentId.test(id)||!Number.isSafeInteger(revision)||revision<1||revision>=2147483647||!values)return failure(res,400,'Contenu ou version non valide.');
   const {data:before,error}=await table().select('id,source,revision').eq('owner_id',owner.id).eq('id',id.toLowerCase()).maybeSingle();
   check(error);if(!before)return failure(res,404,'Contenu introuvable.');
   if(before.source!==values.source)return failure(res,400,'La collection d’origine ne peut pas être changée.');
   if(before.revision!==revision)return failure(res,409,'Ce contenu a été modifié ailleurs. Actualisez la bibliothèque.');
   const {data:after,error:saveError}=await table().update({title:values.title,body:values.body,archived:values.archived,revision:revision+1,updated_at:new Date().toISOString()}).eq('owner_id',owner.id).eq('id',id.toLowerCase()).eq('revision',revision).select(contentFields).maybeSingle();
   check(saveError);return after?res.status(200).json(projectContent(after)):failure(res,409,'Ce contenu a été modifié ailleurs. Actualisez la bibliothèque.');
  }
  return failure(res,405,'Action non disponible.');
 }catch(error){
  if(error?.http)return failure(res,error.http,error.message);
  if(['42P01','PGRST205'].includes(error?.code))return failure(res,503,'La bibliothèque commune doit être activée sur cette préproduction.');
  return failure(res,500,'Impossible de joindre la bibliothèque.');
 }
}
