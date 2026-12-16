import assert from 'node:assert/strict';
import test from 'node:test';
import { readExpenseDefaults } from '../scripts/export-expense-defaults.mjs';
import { assertNew, assertOriginal } from '../scripts/targets.mjs';

test('the original export cannot target the new project and only reads', async () => {
  assert.throws(() => assertOriginal('https://suscgxireorcihpppiiy.supabase.co'), /neuf/);
  assert.throws(() => assertOriginal('http://ancien.supabase.co'), /refusée/i);
  let method = '';
  const previous = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    method = options.method;
    assert.equal(options.body, undefined);
    assert.equal(new URL(url).pathname, '/rest/v1/expense_defaults');
    return new Response(JSON.stringify([{ id: 'lieu', name: 'Lieu', pattern: 'lieu', position: 1 }]), { status: 200 });
  };
  try {
    const rows = await readExpenseDefaults('https://projet-origine.supabase.co', 'cle-de-test');
    assert.equal(method, 'GET');
    assert.equal(rows[0].id, 'lieu');
  } finally {
    globalThis.fetch = previous;
  }
});

test('the integration recipe refuses every project except the new one', () => {
  assert.equal(assertNew('https://suscgxireorcihpppiiy.supabase.co'), 'suscgxireorcihpppiiy');
  assert.throws(() => assertNew('https://projet-origine.supabase.co'), /neuf/);
  assert.throws(() => assertNew('https://exemple.com'), /refusée/i);
});
