import { Client } from 'pg';

export function publicConnectionString(env) {
  const value = typeof env?.HYPERDRIVE?.connectionString === 'string' ? env.HYPERDRIVE.connectionString.trim() : '';
  if (!value) return '';
  try {
    const url = new URL(value);
    if (!['postgres:', 'postgresql:'].includes(url.protocol)) return '';
    if (decodeURIComponent(url.username) !== 'cadence_public' || !url.hostname || !url.password) return '';
    return value;
  } catch {
    return '';
  }
}

export async function openPublic(env, ClientType = Client) {
  const connectionString = publicConnectionString(env);
  if (!connectionString) return null;

  const client = new ClientType({
    connectionString,
    application_name: 'cadence-public',
    connectionTimeoutMillis: 5000,
    query_timeout: 8000,
  });
  try {
    await client.connect();
    const identity = await client.query('select current_user as role');
    if (identity.rows[0]?.role !== 'cadence_public') {
      await client.end().catch(() => {});
      return null;
    }
    return client;
  } catch (error) {
    await client.end().catch(() => {});
    throw error;
  }
}
