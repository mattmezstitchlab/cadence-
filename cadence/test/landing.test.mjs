import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const formats = JSON.parse(read('../migrations/seeds/event_formats.json'));
const expenses = JSON.parse(read('../migrations/seeds/expense_defaults_v1.json'));
const landing = read('../src/Landing.tsx');
const catalog = read('../src/catalog.ts');
const preview = read('../src/preview-data.ts');
const mariage = formats.find((format) => format.id === 'mariage');

test('the landing keeps the twelve real event types and invents no offer', () => {
  assert.equal(formats.length, 12);
  for (const format of formats) {
    assert.equal(catalog.includes(format.id), true, format.id);
    assert.equal(catalog.includes(format.name), true, format.name);
    assert.equal(catalog.includes(format.cover), true, format.cover);
  }
  for (const moment of preview.match(/"name": "([^"]+)"/g) || []) {
    const name = moment.slice(9, -1);
    if (expenses.some((row) => row.name === name)) continue;
    assert.equal(
      mariage.library.some((item) => item.name === name) || mariage.tracks.some((track) => track.name === name),
      true,
      name,
    );
  }
  assert.match(landing, /Chaque événement a son rythme\./);
  assert.match(landing, /Imaginez\. Organisez\. Coordonnez\. Profitez\./);
  assert.doesNotMatch(landing, /témoignage|clients satisfaits|par mois|à partir de \d/i);
  assert.equal(landing.includes('€'), false);
});
