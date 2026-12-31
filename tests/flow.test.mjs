// First-session flow: the first upgrade offer, the launch camera, the modelled
// characters and the play stats.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULT_SAVE, update } from '../js/save.js';
import { autoBuyPlan, nextPlan, FIRST_LINES } from '../js/economy.js';
import { createCamera, snapToReady, updateCamera } from '../js/camera.js';
import { HILL } from '../js/config.js';
import { PARTS, DATA } from '../js/three/characters.data.js';
import { createStats, isLocal } from '../js/stats.js';

test('after flight 1 the offer is one launcher, one pair of wings and one rocket', () => {
  const p = nextPlan(update(DEFAULT_SAVE, { flights: 1, coins: 700 }));
  assert.deepEqual(p.lines.map((l) => l.id).sort(), [...FIRST_LINES].sort());
  assert.ok(p.lines.every((l) => l.level === 1));
  assert.equal(p.coins, 700 - p.spent);
});

test('the worst first flight (150 coins) still pays for the whole first offer', () => {
  assert.equal(nextPlan(update(DEFAULT_SAVE, { flights: 1, coins: 150 })).lines.length, FIRST_LINES.length);
});

test('early offers: one step per line, never everything at once, with a new launcher', () => {
  for (const flights of [2, 3, 5]) {
    const save = update(DEFAULT_SAVE, { flights, coins: 5000 });
    const p = nextPlan(save);
    assert.equal(p.lines.length, 5);
    assert.ok(p.lines.every((l) => l.level === 1));
    assert.ok(p.lines.some((l) => l.id === 'launcher') && p.lines.some((l) => l.id === 'rocket'));
    assert.ok(p.spent <= save.coins);
  }
  // Too little for one thing never blocks a cheaper one.
  assert.ok(nextPlan(update(DEFAULT_SAVE, { flights: 3, coins: 26 })).lines.length > 0);
});

test('later offers spend on every line, and the plan never changes the save', () => {
  const save = update(DEFAULT_SAVE, { flights: 20, coins: 700 });
  const p = nextPlan(save);
  assert.deepEqual(p, autoBuyPlan(save));
  assert.ok(p.lines.length > FIRST_LINES.length);
  assert.equal(save.coins, 700);
  assert.equal(save.upgrades.launcher, DEFAULT_SAVE.upgrades.launcher);
});

test('launch camera: no drift after the snap, at every window shape and launcher', () => {
  for (const [w, h] of [[1000, 517], [740, 360], [390, 780], [800, 450]]) {
    for (const tier of [0, 7]) {
      const cam = createCamera();
      snapToReady(cam, w, h, tier);
      const before = { ...cam };
      updateCamera(cam, w, h, 1 / 60, { mode: 'ready', pig: null, groundAt: () => 0, tier });
      for (const k of ['x', 'y', 'span']) assert.ok(Math.abs(cam[k] - before[k]) < 1e-9, `${k} at ${w}x${h}`);
      assert.ok(cam.y > HILL);
    }
  }
});

test('characters: every modelled part is complete', () => {
  const bytes = Buffer.from(DATA, 'base64');
  for (const [name, p] of Object.entries(PARTS)) {
    const end = p.at + p.verts * 6 + p.index * 2 + p.verts * 5;
    assert.ok(end <= bytes.length, `${name} fits`);
    assert.equal(p.index % 3, 0, `${name} is made of triangles`);
    assert.equal(p.at % 2, 0, `${name} is aligned`);
    for (let i = 0; i < p.index; i++) {
      assert.ok(bytes.readUInt16LE(p.at + p.verts * 6 + i * 2) < p.verts, `${name} index ${i}`);
    }
    for (let i = 0; i < p.verts; i++) assert.ok(bytes[p.at + p.verts * 9 + p.index * 2 + i] < p.inks.length, `${name} ink ${i}`);
  }
});

// A browser just big enough for the stats module; restored afterwards.
function withBrowser(fn) {
  const old = { fetch: globalThis.fetch, window: globalThis.window, localStorage: globalThis.localStorage };
  const sent = [];
  const mem = new Map();
  const define = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  define('fetch', (url, o) => { sent.push({ url, ...JSON.parse(o.body) }); return Promise.resolve(); });
  define('window', { addEventListener() {} });
  define('localStorage', { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) });
  try { fn(sent, mem); } finally { for (const k of Object.keys(old)) define(k, old[k]); }
}

test('stats are off without a database: nothing stored, nothing sent', () => withBrowser((sent, mem) => {
  const s = createStats({ db: '' });
  s.start({});
  s.track('fly', 1);
  s.tick(600);
  s.error('x');
  s.end();
  assert.equal(sent.length, 0);
  assert.equal(mem.size, 0);
}));

// The fields the published rules allow for this game (its own "pigs" section).
const FIELDS = Object.keys(JSON.parse(readFileSync(new URL('../stats/database.rules.json', import.meta.url), 'utf8')).rules.pigs.e.$day.$id).filter((k) => !/^[.$]/.test(k));

test('only our own computer counts as a test', () => {
  for (const h of ['localhost', '127.0.0.1', '[::1]', '']) assert.ok(isLocal(h), h);
  for (const h of ['games.crazygames.com', 'localhost.evil.com', 'jaorabun.itch.io']) assert.ok(!isLocal(h), h);
});

test('stats records fit the database rules', () => withBrowser((sent) => {
  const s = createStats({ db: 'https://example.test', mobile: true, lang: 'en-GB', platform: 'gamedistribution', test: true });
  s.start({ goal: 2, returning: false });
  for (const e of ['fly', 'goal', 'learn', 'buy', 'result']) s.track(e, 'x'.repeat(200));
  for (let t = 0; t < 61; t += 1) s.tick(1);
  s.error('boom');
  s.end();
  assert.deepEqual(sent.map((r) => r.t), ['load', 'open', 'fly', 'goal', 'learn', 'buy', 'result', ...(sent.some((r) => r.t === 'fps') ? ['fps'] : []), 'm', 'err', 'end']);
  assert.deepEqual([sent[0].d, sent[0].l, sent[0].p, sent[0].k], ['m', 'en-GB', 'gamedist', 1]);
  for (const r of sent) {
    assert.ok(Object.keys(r).every((k) => k === 'url' || FIELDS.includes(k)), `unknown field in ${r.t}`);
    assert.equal(r.z, 1);
    assert.ok(r.t.length <= 8 && r.u.length <= 12 && r.s.length <= 12, r.t);
    assert.ok(r.v === undefined || typeof r.v === 'number' || r.v.length <= 120, r.t);
  }
}));
