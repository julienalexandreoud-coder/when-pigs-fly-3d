import { test } from 'node:test';
import assert from 'node:assert/strict';
import { visits, nextDay, range, reportLines, twice } from '../tools/stats-report.mjs';

const T = Date.parse('2026-12-28T10:00:00Z');
const DAY = 86_400_000;
const rec = (u, s, t, x, more = {}) => ({ u, s, t, x, ts: T + x * 1000, ...more });
const head = { d: 'd', l: 'en', n: 0, k: 1, b: 'b1', p: 'crazygam' };

const played = [
  rec('a', 's1', 'load', 0, head),
  rec('a', 's1', 'open', 2, { ...head, v: 1.8 }),
  rec('a', 's1', 'fly', 5, { v: 1 }),
  rec('a', 's1', 'result', 26, { v: '1|118|20|landed' }),
  rec('a', 's1', 'fly', 30, { v: 2 }),
  rec('a', 's1', 'm', 62, { v: 1 }),
  rec('a', 's1', 'result', 70, { v: '2|540|38|landed' }),
  rec('a', 's1', 'end', 80, { v: 78 }),
];
const later = (list, days, s, k) => list.map((r) => ({ ...r, s, ts: r.ts + days * DAY, ...(r.k ? { k } : {}) }));
const lost = [rec('b', 's2', 'load', 0, { ...head, d: 'm' })];

test('records become visits, in any order', () => {
  const [v] = visits([...played].reverse());
  assert.equal(v.flights, 2);
  assert.equal(v.played, 78);
  assert.equal(v.loadTime, 1.8);
  assert.deepEqual(v.results.map((r) => r.alt), [118, 540]);
  assert.equal(v.left, 'on the card after flight 2');
});

test('where players left: loading, start screen, mid-flight', () => {
  assert.equal(visits(lost)[0].left, 'while loading');
  assert.match(visits(played.slice(0, 2))[0].left, /never launched/);
  assert.equal(visits(played.slice(0, 5))[0].left, 'in flight 2');
});

test('own tests, other builds, other portals and skipped devices stay out', () => {
  const own = played.map((r) => ({ ...r, z: 1 }));
  assert.equal(visits(own).length, 0);
  assert.equal(visits(own, { test: true }).length, 1);
  assert.equal(visits(played, { build: 'other' }).length, 0);
  assert.equal(visits(played, { platform: 'itch' }).length, 0);
  assert.equal(visits(played, { skip: ['a'] }).length, 0);
});

test('next day: calendar days, and only players whose next day is over', () => {
  const back = [...played, ...later(played, 1, 's3', 2)];
  assert.deepEqual(nextDay(visits(back), '2026-12-30'), { back: 1, of: 1 });
  assert.deepEqual(nextDay(visits(back), '2026-12-29'), { back: 0, of: 0 });
  assert.deepEqual(nextDay(visits([...played, ...later(played, 2, 's3', 2)]), '2026-12-31'), { back: 0, of: 1 });
});

test('ranges are wide for few players and the report survives odd input', () => {
  const [lo, hi] = range(5, 10);
  assert.ok(lo < 0.3 && hi > 0.7);
  assert.deepEqual(range(0, 0), [0, 0]);
  assert.match(reportLines([], '2026-12-30')[0], /No visits/);
  assert.equal(visits([null, {}, rec('c', 's9', 'fly', 1, { v: 1 })]).length, 0);
  const text = reportLines(visits([...played, ...lost]), '2026-12-31').join('\n');
  assert.match(text, /DESKTOP: 1 visits, 1 new/);
  assert.match(text, /1x while loading/);
});

test('a day that fails once is read again, one that fails twice is reported', async () => {
  let calls = 0;
  const flaky = async (day) => { calls += 1; if (calls === 1) throw new Error('login busy'); return [day]; };
  assert.deepEqual(await twice(flaky, 'd1', 0), ['d1']);
  assert.equal(calls, 2);
  await assert.rejects(twice(async () => { throw new Error('gone'); }, 'd1', 0), /gone/);
});
