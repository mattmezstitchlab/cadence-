import { writeFileSync } from 'node:fs';
import { assertOriginal } from './targets.mjs';

const columns = 'id,name,pattern,position';

export async function readExpenseDefaults(url, key) {
  assertOriginal(url);
  if (!key) throw new Error('Clé de lecture manquante. Ne pas l’écrire dans Git.');
  const endpoint = new URL('/rest/v1/expense_defaults', url);
  endpoint.searchParams.set('select', columns);
  endpoint.searchParams.set('order', 'position.asc');
  const response = await fetch(endpoint, {
    method: 'GET',
    headers: { apikey: key, authorization: `Bearer ${key}`, accept: 'application/json' },
  });
  if (!response.ok) {
    throw new Error(`Lecture refusée (${response.status}). Aucune ligne inventée.`);
  }
  const rows = await response.json();
  if (!Array.isArray(rows)) throw new Error('Réponse illisible. Aucune ligne inventée.');
  return rows;
}

const direct = process.argv[1] && import.meta.url.endsWith(process.argv[1].replaceAll('\\', '/'));
if (direct || process.argv[1]?.endsWith('export-expense-defaults.mjs')) {
  const url = process.env.ORIGINAL_SUPABASE_URL || '';
  const key = process.env.ORIGINAL_SUPABASE_KEY || '';
  if (!url) {
    console.error(
      'Projet d’origine introuvable. Il n’est ni dans Git, ni dans le bundle public. Lire NEXT_PUBLIC_SUPABASE_URL dans le projet Vercel de cadence-evenements-crh0.arcada.app, puis relancer avec ORIGINAL_SUPABASE_URL et ORIGINAL_SUPABASE_KEY. Lecture seule. Ne pas viser suscgxireorcihpppiiy.',
    );
    process.exit(2);
  }
  try {
    const rows = await readExpenseDefaults(url, key);
    const out = process.argv[2];
    const json = JSON.stringify(rows, null, 2) + '\n';
    if (out) writeFileSync(out, json);
    else process.stdout.write(json);
    console.error(`${rows.length} catégorie(s) lue(s). Aucune écriture.`);
    if (!rows.length) process.exit(3);
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Export impossible.');
    process.exit(1);
  }
}
