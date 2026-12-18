import { browserAuth } from './session';
import { identityKey, nextIdentity, storedIdentity, type IdentityFields } from './identity';

// The existing Supabase account holds a small, user-editable profile only.
// Never trust this metadata for access control or publish it automatically.
async function account() {
  const client = await browserAuth();
  const {data:sessionData, error:sessionError} = await client.auth.getSession();
  const token = sessionData.session?.access_token;
  if (sessionError || !token) throw new Error('Reconnectez-vous pour ouvrir votre carte.');
  const {data, error} = await client.auth.getUser(token);
  if (error || !data.user) throw new Error('Reconnectez-vous pour ouvrir votre carte.');
  return {owner: data.user.id, card: storedIdentity(data.user.user_metadata?.[identityKey]), token};
}
export async function readAccountIdentity() {
  const {owner,card} = await account();
  return {owner,card};
}
export async function saveAccountIdentity(owner: string, fields: IdentityFields, importedId?: string) {
  const current = await account();
  if (current.owner !== owner) throw new Error('Le compte a changé. Rechargez votre espace.');
  const card = nextIdentity(fields, current.card, importedId || crypto.randomUUID(), new Date().toISOString());
  // Bind the write to the verified token, even if another tab changes the session during the request.
  const configResponse = await fetch('/api/auth-config',{cache:'no-store'});
  const config = await configResponse.json() as {url?:string;anonKey?:string};
  if (!configResponse.ok || !config.url || !config.anonKey) throw new Error('Authentification indisponible.');
  const url = new URL(config.url);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost','127.0.0.1'].includes(url.hostname))) throw new Error('Configuration de connexion non valide.');
  const response = await fetch(new URL('/auth/v1/user',url), {
    method:'PUT',cache:'no-store',headers:{'Content-Type':'application/json',apikey:config.anonKey,Authorization:'Bearer '+current.token},
    body:JSON.stringify({data:{[identityKey]:card}}),
  });
  const result = await response.json().catch(()=>null);
  if (!response.ok || result?.id !== owner) throw new Error('Votre carte n’a pas été enregistrée. Réessayez.');
  const saved = storedIdentity(result.user_metadata?.[identityKey]);
  if (!saved) throw new Error('Impossible de confirmer l’enregistrement.');
  if ((await account()).owner !== owner) throw new Error('Le compte a changé. Rechargez votre espace.');
  return saved;
}
