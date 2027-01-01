// From flight 1 straight into flight 2: the first upgrades go on by themselves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SAVE, update } from '../js/save.js';
import { FIRST_LINES } from '../js/economy.js';
import { refitPlan, refitAt, REFIT_LOCK_S, REFIT_DONE_S } from '../js/refit.js';

const after = (flights, coins, upgrades = {}) => update(DEFAULT_SAVE, { flights, coins, upgrades: { ...DEFAULT_SAVE.upgrades, ...upgrades } });

test('after flight 1 the first three upgrades are bought without a question', () => {
  const save = after(1, 150);
  const p = refitPlan(save);
  assert.deepEqual(p.lines.map((l) => l.id).sort(), [...FIRST_LINES].sort());
  assert.equal(p.coins, save.coins - p.spent);
  assert.equal(save.coins, 150, 'the save is not changed');
});

test('only once: not before flight 1, not later, not with gear already on', () => {
  assert.equal(refitPlan(after(0, 700)), null);
  assert.equal(refitPlan(after(2, 700)), null);
  for (const id of FIRST_LINES) assert.equal(refitPlan(after(1, 700, { [id]: 1 })), null, id);
  const p = refitPlan(after(1, 700));
  assert.equal(refitPlan(after(1, p.coins, p.upgrades)), null, 'a reload does not buy again');
});

test('a flight that earned nothing falls back to the results card', () => {
  assert.equal(refitPlan(after(1, 0)), null);
});

test('the gear goes on piece by piece, and all of it is on at the end', () => {
  const save = after(1, 300);
  const p = refitPlan(save);
  const at = (t) => refitAt(save.upgrades, p, t);
  assert.deepEqual(at(0), { shown: 0, tiers: save.upgrades });
  let last = 0;
  for (let t = 0; t <= REFIT_DONE_S; t += 0.05) {
    const { shown, tiers } = at(t);
    assert.ok(shown >= last && shown - last <= 1, `one at a time at ${t}`);
    p.lines.forEach((l, i) => assert.equal(tiers[l.id], i < shown ? l.level : save.upgrades[l.id] || 0));
    last = shown;
  }
  assert.deepEqual(at(REFIT_DONE_S), { shown: p.lines.length, tiers: p.upgrades });
  assert.deepEqual(at(999), at(REFIT_DONE_S));
});

test('a player never waits: launching works almost at once, everything is on within 1.5 s', () => {
  assert.ok(REFIT_LOCK_S > 0.3 && REFIT_LOCK_S <= 0.7);
  assert.ok(REFIT_DONE_S <= 1.5);
});
