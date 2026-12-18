import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { projectRoles } from '../src/four-views.js';

const preview = readFileSync(new URL('../src/preview-data.ts', import.meta.url), 'utf8');
const moments = [...preview.matchAll(/"name": "([^"]+)"[\s\S]*?"track": "([^"]+)"[\s\S]*?"day": (-?\d+)[\s\S]*?"start": (\d+)[\s\S]*?"end": (\d+)/g)].map((match) => ({
  name: match[1],
  track: match[2],
  day: Number(match[3]),
  start: Number(match[4]),
  end: Number(match[5]),
}));

test('the same ceremony is visible to each role and hidden where it does not belong', () => {
  const views = projectRoles(moments);
  assert.equal(views.ceremony?.start, 900);
  assert.equal(views.organizer.some((moment) => moment.name === 'Cérémonie religieuse'), true);
  assert.equal(views.guest.some((moment) => moment.name === 'Cérémonie religieuse'), true);
  assert.equal(views.guest.some((moment) => moment.name === 'Installation DJ'), false);
  assert.equal(views.provider.some((moment) => moment.coverage === 'Couverture photo' && moment.start === 900), true);
  assert.equal(views.provider.some((moment) => moment.track === 'repas'), false);
  assert.equal(views.team[0].assignee, 'lea');
  assert.equal(views.team.some((mission) => mission.assignee !== 'lea'), false);
});
