// Help for the first flights: a launch that is never weak, surprise TNT under
// the landing spot and a TNT crate on balloons that floats right into Pip's
// way. Pure, so the simulations and tests play them exactly like the game.

import { scaleAt } from './config.js';

const STARTER_POWER = 0.9;
const CRATE_LOOK = 1; // seconds between seeing the crate and hitting it
const CRATE_R = 1.7;

// Flight 1 is short on purpose (one blast, no bounces): the first upgrade
// comes within half a minute. The crate of flight 2 throws Pip into the
// clouds, so a new player sees where the game goes.
const PLAN = Object.freeze([
  { blasts: 1, bounces: 0, crate: { at: 2.2, vx: 28, vy: 27, coins: 25 } },
  { blasts: 1, crate: { at: 2.4, vx: 55, vy: 125, coins: 50, slick: 3.4, mega: true } },
  { blasts: 1, crate: { at: 3, vx: 50, vy: 85, coins: 40, slick: 2 } },
  { blasts: 1, crate: { at: 4, vx: 50, vy: 85, coins: 40, slick: 2 } },
  { blasts: 1 },
]);

export function starterFor(flights) {
  const p = PLAN[flights] || {};
  return {
    minPower: flights < 2 ? STARTER_POWER : 0,
    crate: p.crate || null,
    flight: { starterBlasts: p.blasts || 0, maxBounces: p.bounces ?? null },
  };
}

// Call once per frame. Shows the crate ahead of Pip and keeps it on his way:
// whatever the player does, he meets it CRATE_LOOK seconds later.
export function updateCrate(f, world, crate, dt) {
  if (!crate || f.done || f.grounded || f.crateState === 'gone') return null;
  if (!f.crateState) {
    if (f.t < crate.at || f.tnts > 0) return null;
    f.crateState = { left: CRATE_LOOK, o: { id: 'starter:crate', type: 'crate', x: 0, y: 0, r: CRATE_R, ...crate } };
    world.spawn(f.crateState.o);
  }
  const { o } = f.crateState;
  if (f.taken.has(o.id)) {
    f.crateState = 'gone';
    return null;
  }
  f.crateState.left = Math.max(0, f.crateState.left - dt);
  const t = f.crateState.left;
  o.x = f.x + f.vx * t;
  o.y = Math.max(f.y + f.vy * t - 4.9 * t * t, world.terrain.height(o.x) + 2.5);
  return o;
}

// Coins along the arc Pip flies after the blast.
const RAIN = 14;
export function coinRain(f, world) {
  for (let k = 0; k < RAIN; k++) {
    const t = 0.25 + k * 0.17;
    const x = f.x + f.vx * t * 0.97;
    const y = f.y + f.vy * t * 0.97 - 4.9 * t * t;
    const s = scaleAt(y);
    if (y > world.terrain.height(x) + 1.5) world.spawn({ id: `rain:${k}`, type: 'coin', x, y, r: 0.7 * s, value: 2, star: false });
  }
}
