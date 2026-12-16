import { createClient } from '@supabase/supabase-js';
import { runtime } from '../server/runtime.js';
import { triggerRestore } from './db-wake.js';

export function runWithEnv(env, fn) {
  const url = env?.NEXT_PUBLIC_SUPABASE_URL;
  const key = env?.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key)
    return Promise.reject(Object.assign(new Error('Configuration Supabase incomplète.'), { http: 500 }));
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (input, options) => {
        const res = await fetch(input, options);
        if (!res.ok && res.status >= 500) triggerRestore();
        return res;
      },
    },
  });
  return runtime.run({ env, client }, fn);
}

const supabase = new Proxy(
  {},
  {
    get(_target, prop) {
      const client = runtime.getStore()?.client;
      if (!client) throw Object.assign(new Error('Configuration Supabase incomplète.'), { http: 500 });
      const value = client[prop];
      return typeof value === 'function' ? value.bind(client) : value;
    },
  },
);

export default supabase;
