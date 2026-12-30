import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildStatus, buildPrize, startBuild, promiseBuild, collectBuild, BUILD_FROM, BUILD_COINS, PROMISE_MAX } from '../js/overnight.js';
import { DEFAULT_SAVE, update, sanitize } from '../js/save.js';

const today = '2026-12-30';
const started = (patch = {}) => update(DEFAULT_SAVE, { flights: 4, build: { since: today }, ...patch });

test('the farmer starts after a few flights and only once', () => {
  assert.equal(startBuild(update(DEFAULT_SAVE, { flights: BUILD_FROM - 1 }), today), null);
  const build = startBuild(update(DEFAULT_SAVE, { flights: BUILD_FROM }), today);
  assert.deepEqual(build, { since: today, level: 0 });
  assert.equal(startBuild(started(), today), null);
  assert.equal(startBuild(started(), '2027-01-05'), null, 'a finished build is not started again');
});

test('not ready today, ready the next day, and still ready five days later', () => {
  assert.equal(buildStatus(started(), today).ready, false);
  assert.equal(collectBuild(started(), today).ok, false);
  for (const day of ['2026-12-31', '2027-01-04']) assert.equal(buildStatus(started(), day).ready, true, day);
});

test('what was promised is what you get, also after buying launchers in between', () => {
  const save = started({ upgrades: { ...DEFAULT_SAVE.upgrades, launcher: 3 } });
  const promised = buildStatus(save, today).prize;
  const got = collectBuild(save, '2026-12-31');
  assert.deepEqual(got.prize, promised);
  const next = update(save, got.patch);
  assert.equal(next.upgrades.launcher, 4);
  assert.equal(next.coins, save.coins);
  assert.equal(next.build.since, '2026-12-31', 'the next one starts right away');
  assert.equal(collectBuild(next, '2026-12-31').ok, false, 'one per day');
});

test('the results card promises the launcher after its own offer, and keeps it', () => {
  const save = started();
  const promise = promiseBuild(save, today, { ...save.upgrades, launcher: 2 });
  assert.equal(promise.level, 3);
  const left = update(save, { build: promise });
  assert.equal(buildPrize(left).level, 3, 'player left without buying');
  const bought = update(left, { upgrades: { ...save.upgrades, launcher: 5 } });
  assert.equal(buildPrize(bought).level, 6, 'player bought more');
  assert.equal(promiseBuild(update(DEFAULT_SAVE, { flights: 1 }), today), null);
  assert.equal(sanitize({ build: { since: today, level: 1e9 } }).build.level, PROMISE_MAX);
});

test('an offer with the last launcher promises coins, not that launcher, and pays them', () => {
  const save = started({ upgrades: { ...DEFAULT_SAVE.upgrades, launcher: 6 } });
  const left = update(save, { build: promiseBuild(save, today, { ...save.upgrades, launcher: 7 }) });
  assert.equal(buildPrize(left).kind, 'coins');
  const got = update(left, collectBuild(sanitize(left), '2026-12-31').patch);
  assert.equal(got.coins, left.coins + BUILD_COINS);
  assert.equal(got.upgrades.launcher, 6);
});

test('with every launcher built the farmer makes coins', () => {
  const save = started({ upgrades: { ...DEFAULT_SAVE.upgrades, launcher: 99 } });
  const got = update(save, collectBuild(save, '2026-12-31').patch);
  assert.equal(got.coins, save.coins + BUILD_COINS);
  assert.equal(got.upgrades.launcher, save.upgrades.launcher);
});

test('a clock set back gives nothing and heals; nonsense is cleaned', () => {
  assert.equal(buildStatus(started(), '2026-12-20').ready, false);
  assert.deepEqual(startBuild(started(), '2026-12-20'), { since: '2026-12-20', level: 0 });
  assert.equal(startBuild(started({ build: { since: today, level: 5 } }), '2026-12-20').level, 5, 'the promise stays');
  for (const bad of [null, 7, 'x', {}, { since: 5 }, { since: 'soon' }, { since: '2026-1-1' }]) {
    const s = sanitize({ flights: 9, build: bad });
    assert.equal(s.build.since, '');
    assert.equal(buildStatus(s, today).ready, false);
  }
});
