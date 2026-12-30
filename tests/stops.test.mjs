import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextStop, toGo, stopHeight } from '../js/stops.js';
import { MOON_ALT } from '../js/config.js';

test('the next stop is always the next layer, then the Moon', () => {
  assert.equal(nextStop(0).name, 'Blue Sky');
  assert.equal(nextStop(99.9).name, 'Blue Sky');
  assert.equal(nextStop(100).name, 'Cloud Kingdom');
  const s = nextStop(320);
  assert.equal(s.left, 180);
  assert.ok(Math.abs(s.k - 0.55) < 1e-9);
  assert.equal(nextStop(7000).name, 'The Moon');
  assert.equal(nextStop(MOON_ALT).k, 1);
  assert.equal(nextStop(MOON_ALT).left, 0);
  assert.equal(nextStop(NaN).name, 'Blue Sky');
});

test('distances read well and never say 0 m before the stop', () => {
  assert.equal(toGo(0.2), '1 m');
  assert.equal(toGo(180), '180 m');
  assert.equal(toGo(1500), '1.50 km');
  assert.equal(stopHeight(3500), '3.5 km');
  assert.equal(stopHeight(500), '500 m');
});
