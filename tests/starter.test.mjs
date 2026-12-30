// The first flights, played with one button like a real player does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STEP, LAYERS } from '../js/config.js';
import { createWorld } from '../js/world.js';
import { createFlight, stepFlight, fallWarp } from '../js/physics.js';
import { freshness } from '../js/collide.js';
import { computeStats } from '../js/upgrades.js';
import { DEFAULT_SAVE } from '../js/save.js';
import { starterFor, updateCrate, coinRain } from '../js/starter.js';
import { playFlight, STYLES } from '../tools/session-sim.mjs';
import { mulberry32 } from '../js/rng.js';

const PLAYERS = [1, 2, 3, 4, 5, 6, 7];
const middle = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

function sessions(style, flights) {
  return PLAYERS.map((p) => {
    const rng = mulberry32(p * 77);
    const out = [];
    let save = DEFAULT_SAVE;
    for (let i = 0; i < flights; i++) {
      const r = playFlight(save, style, rng);
      save = r.save;
      out.push(r);
    }
    return out;
  });
}

test('flight 1: a blast within ten seconds, over within half a minute, pays the first upgrades', () => {
  for (const style of Object.keys(STYLES)) {
    for (const [first] of sessions(style, 1)) {
      assert.ok(first.blast !== null && first.blast < 10, `${style}: blast at ${first.blast}`);
      assert.ok(first.time < 30, `${style}: ${first.time} s`);
      assert.equal(first.bought, 3, `${style}: ${first.coins} coins`);
    }
  }
});

test('flight 2 goes far higher than flight 1, up to the clouds', () => {
  const runs = sessions('taps', 2);
  for (const [a, b] of runs) assert.ok(b.alt > a.alt * 2.5, `${a.alt} then ${b.alt}`);
  assert.ok(middle(runs.map((r) => r[1].alt)) >= 480);
});

test('Jet Lane comes within nine flights, and flights do not drag on', () => {
  const runs = sessions('good', 9);
  const jet = middle(runs.map((r) => { const k = r.findIndex((x) => x.alt >= LAYERS[3].from); return k < 0 ? 99 : k + 1; }));
  assert.ok(jet <= 9, `flight ${jet}`);
  assert.ok(middle(runs.flat().map((r) => r.time)) < 75);
});

test('the crate finds Pip whatever he does, blows once and leaves coins on his way', () => {
  for (const pitch of [-1, 0, 1]) {
    const start = starterFor(0);
    const world = createWorld(11);
    const f = createFlight(computeStats({ launcher: 2 }), { power: 1, ...start.flight });
    let blasts = 0;
    for (let i = 0; i < 120 * 20 && !f.done; i++) {
      updateCrate(f, world, start.crate, STEP);
      stepFlight(f, { pitch, boost: false, flap: pitch > 0 }, STEP, world);
      for (const e of f.events) if (e.crate) { blasts += 1; coinRain(f, world); }
      f.events.length = 0;
    }
    assert.equal(blasts, 1, `pitch ${pitch}`);
    assert.equal(f.starterBlasts, 0, 'no second surprise after the crate');
    assert.ok([...f.taken].some((id) => String(id).startsWith('rain:')), 'coin rain was collected');
  }
});

test('later flights get no help', () => {
  assert.deepEqual(starterFor(20), { minPower: 0, crate: null, flight: { starterBlasts: 0, maxBounces: null } });
  assert.equal(updateCrate({}, null, null, 1), null);
});

test('pickups help less late in a flight, and falling from high up plays faster', () => {
  assert.equal(freshness(0), 1);
  assert.ok(freshness(30) < freshness(20));
  assert.ok(freshness(500) > 0);
  const f = { vy: -5, fuel: 0, y: 2000 };
  assert.ok(fallWarp(f) > 3 && fallWarp({ ...f, y: 90000 }) <= 6);
  for (const still of [{ vy: 5 }, { fuel: 1 }, { y: 100 }, { grounded: true }]) assert.equal(fallWarp({ ...f, ...still }), 1);
});

test('holding without power does not fly loops forever', () => {
  const world = createWorld(7);
  const f = createFlight(computeStats({ launcher: 4, wings: 3 }), { power: 1 });
  for (let i = 0; i < 120 * 120 && !f.done; i++) {
    stepFlight(f, { pitch: 1, boost: true, flap: true }, STEP, world);
    f.events.length = 0;
  }
  assert.ok(f.done && f.t < 75, `${f.t} s`);
});
