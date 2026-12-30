// Plays the first flights the way a real player does: one button, the coaching
// slow motion, the starter help of js/starter.js, coin rushes and goal rewards.
// Usage: node tools/session-sim.mjs [flights=25] [players=12] [style] [--verbose]
// Without a style, all of them run side by side, two at a time.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { STEP, LAYERS } from '../js/config.js';
import { createWorld } from '../js/world.js';
import { createFlight, stepFlight, summarize, fallWarp } from '../js/physics.js';
import { DEFAULT_SAVE, recordFlight, statsOf, update, addCoins, markTip } from '../js/save.js';
import { nextPlan } from '../js/economy.js';
import { goalAt, goalValue, goalReward } from '../js/goals.js';
import { launchPower, launchZone } from '../js/launch.js';
import { updateRush } from '../js/rush.js';
import { createCoach } from '../js/coach.js';
import { starterFor, updateCrate, coinRain } from '../js/starter.js';
import { mulberry32 } from '../js/rng.js';

const FRAME = 1 / 60;
const BETWEEN = 9; // seconds on the results card and the launch screen
const END_PAUSE = 1.05;

// How the button is used. `hold`: never lets go, `taps`: on and off, `good`:
// holds while there is power, `idle`: never touches it.
export const STYLES = {
  hold: () => true,
  taps: (f) => f.t % 1.8 < 0.9,
  good: (f, m) => {
    const power = f.fuel + f.flap;
    if (power <= 0.05) m.rest = true;
    if (power > 0.9) m.rest = false;
    return !m.rest;
  },
  idle: () => false,
};

export function playFlight(save, style, rng) {
  const v = 0.35 + rng() * 0.65;
  const start = starterFor(save.flights);
  const f = createFlight(statsOf(save), {
    power: Math.max(launchPower(v), start.minPower), perfect: launchZone(v) === 'perfect', ...start.flight,
  });
  const world = createWorld((rng() * 2 ** 31) >>> 0);
  const coach = createCoach({ coach() {} });
  coach.start(save.tips, false);
  const memo = {};
  let real = 0;
  let blast = null;
  let goalCoins = 0;
  while (!f.done && real < 300) {
    const wants = STYLES[style](f, memo);
    const press = wants && f.t > 0.5 && !(coach.active && real < 2.4);
    const inp = { pitch: press ? 1 : 0, boost: press, flap: press };
    const c = coach.update(f, inp, press, FRAME);
    for (const tip of c.done) save = markTip(save, tip);
    let acc = FRAME * c.scale * fallWarp(f);
    while (acc > 0 && !f.done) {
      stepFlight(f, inp, Math.min(STEP, acc), world);
      acc -= STEP;
    }
    real += FRAME;
    for (const e of f.events) {
      if (e.type === 'tnt' && blast === null) blast = real;
      if (e.crate) coinRain(f, world);
    }
    f.events.length = 0;
    if (!coach.active) {
      updateRush(f, world, FRAME * c.scale, rng);
      updateCrate(f, world, start.crate, FRAME * c.scale);
    }
    for (let g = goalAt(save.goal); goalValue(g, f) >= g.v; g = goalAt(save.goal)) {
      goalCoins += goalReward(g);
      save = update(addCoins(save, goalReward(g)), { goal: save.goal + 1 });
    }
  }
  const s = summarize(f);
  const res = recordFlight(save, s);
  const plan = nextPlan(res.save);
  const next = update(res.save, { coins: plan.coins, upgrades: plan.upgrades });
  return { save: next, alt: s.maxAlt, dist: s.distance, time: real + END_PAUSE, blast, coins: res.save.coins - save.coins + goalCoins, bought: plan.lines.length, moon: s.moon };
}

const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

async function allStyles() {
  const run = promisify(execFile);
  const extra = process.argv.includes('--verbose') ? [] : ['--short'];
  const queue = Object.keys(STYLES);
  const out = {};
  const work = async () => {
    for (let style = queue.shift(); style; style = queue.shift()) {
      out[style] = (await run(process.execPath, [fileURLToPath(import.meta.url), process.argv[2] || '25', process.argv[3] || '12', style, ...extra])).stdout;
    }
  };
  await Promise.all([work(), work()]);
  for (const style of Object.keys(STYLES)) console.log(out[style].trimEnd());
}

function main() {
  if (!STYLES[process.argv[4]]) return allStyles();
  const flights = Number(process.argv[2] || 25);
  const players = Number(process.argv[3] || 12);
  for (const style of [process.argv[4]]) {
    const runs = [];
    for (let p = 0; p < players; p++) {
      const rng = mulberry32(1000 + p);
      let save = DEFAULT_SAVE;
      const run = [];
      for (let i = 0; i < flights; i++) {
        const r = playFlight(save, style, rng);
        save = r.save;
        run.push(r);
        if (r.moon) break;
      }
      runs.push(run);
    }
    console.log(`\n== ${style}`);
    if (!process.argv.includes('--short')) {
      for (let i = 0; i < flights; i++) {
        const row = runs.map((r) => r[i]).filter(Boolean);
        if (!row.length) break;
        const alts = row.map((r) => r.alt);
        const blasts = row.map((r) => r.blast).filter((b) => b !== null);
        console.log(`${String(i + 1).padStart(3)} alt ${median(alts).toFixed(0).padStart(6)} (${Math.min(...alts).toFixed(0)}-${Math.max(...alts).toFixed(0)})  time ${mean(row.map((r) => r.time)).toFixed(1).padStart(5)} s  blast ${blasts.length ? `${median(blasts).toFixed(1)} s` : '-'}  coins ${mean(row.map((r) => r.coins)).toFixed(0).padStart(6)}  bought ${mean(row.map((r) => r.bought)).toFixed(1)}`);
      }
    } else {
      for (const i of [0, 1, 2]) console.log(`${i + 1} alt ${median(runs.map((r) => r[i].alt)).toFixed(0)}  time ${runs.map((r) => r[i].time.toFixed(0)).join(' ')}  blast ${runs.map((r) => (r[i].blast === null ? '-' : r[i].blast.toFixed(1))).join(' ')}  coins ${Math.min(...runs.map((r) => r[i].coins))}-${Math.max(...runs.map((r) => r[i].coins))}`);
    }
    const first = LAYERS.slice(1).map((L) => {
      const at = runs.map((r) => { const k = r.findIndex((x) => x.alt >= L.from); return k < 0 ? 999 : k + 1; });
      const m = median(at);
      return `${L.id} ${m === 999 ? '-' : m}`;
    });
    const moon = median(runs.map((r) => { const k = r.findIndex((x) => x.moon); return k < 0 ? 999 : k + 1; }));
    console.log(`   first time in: ${first.join(', ')}, moon ${moon === 999 ? '-' : moon}; play time ${(mean(runs.map((r) => r.reduce((t, x) => t + x.time + BETWEEN, 0))) / 60).toFixed(1)} min`);
  }
}

if (process.argv[1] && process.argv[1].endsWith('session-sim.mjs')) main();
