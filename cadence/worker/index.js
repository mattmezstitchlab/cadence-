import { runWithEnv } from '../api/db-client.js';
import access from '../api/access.js';
import day from '../api/day.js';
import documents from '../api/documents.js';
import events from '../api/events.js';
import formats from '../api/formats.js';
import guests from '../api/guests.js';
import music from '../api/music.js';
import site from '../api/site.js';
import studio from '../api/studio.js';
import contents from '../api/contents.js';
import { publicAuthConfig } from '../server/identity.js';
import { callHandler } from '../server/worker-adapter.js';

export const routes = {
  '/api/access': access,
  '/api/day': day,
  '/api/documents': documents,
  '/api/events': events,
  '/api/formats': formats,
  '/api/guests': guests,
  '/api/music': music,
  '/api/site': site,
  '/api/studio': studio,
  '/api/contents': contents,
};

const jsonHeaders = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
};

export function apiResponse(status, error) {
  return new Response(JSON.stringify({ error }), { status, headers: jsonHeaders });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/auth-config') {
      const config = publicAuthConfig(env);
      if (!config) return apiResponse(503, 'Authentification non configurée.');
      return new Response(JSON.stringify(config), { status: 200, headers: jsonHeaders });
    }
    if (url.pathname.startsWith('/api/')) {
      const handler = routes[url.pathname];
      if (!handler) return apiResponse(404, 'Introuvable.');
      try {
        return await runWithEnv(env, () => callHandler(handler, request));
      } catch (error) {
        return apiResponse(error.http || 500, error.http ? error.message : 'Action impossible. Réessayez dans un instant.');
      }
    }
    return env.ASSETS.fetch(request);
  },
};
