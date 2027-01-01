// Boot, state machine and main loop.
import { STEP, PIG_R, LAUNCH_ANGLE, scaleAt, formatInt } from './config.js';
import { createWorld } from './world.js';
import { SEG } from './terrain.js';
import { createFlight, stepFlight, canSkip, simulateToEnd, rebound, summarize, fallWarp } from './physics.js';
import { needleAt, meterPeriod, launchZone, launchPower } from './launch.js';
import { nextGoal, affordableCount, nextPlan } from './economy.js';
import { missionDone, missionText } from './missions.js';
import { skinById } from './upgrades.js';
import {
  DEFAULT_SAVE, createStorage, recordFlight, buyUpgrade, buySkin, addCoins, markTip, statsOf, update,
} from './save.js';
import { initSdk, Sdk } from './sdk.js';
import { dailyStatus, claimDaily, dayKey } from './daily.js';
import { createAudio } from './audio.js';
import { createRenderer } from './render3d.js';
import { createCamera, snapToReady, updateCamera } from './camera.js';
import { createFx } from './fx.js';
import { createInput, LAUNCH_KEYS } from './input.js';
import { createUI } from './ui.js';
import { createJuice } from './juice.js';
import { botInput } from './bot.js';
import { createCoach } from './coach.js';
import { updateRush } from './rush.js';
import { starterFor, updateCrate, coinRain } from './starter.js';
import { buildStatus, promiseBuild, startBuild, collectBuild } from './overnight.js';
import { goalAt, goalReward, goalValue, goalText } from './goals.js';
import { nudges } from './nudge.js';
import { refitPlan, refitAt, REFIT_LOCK_S } from './refit.js';
import { createStats, isLocal } from './stats.js';

const PARAMS = new URLSearchParams(location.search);
const DEBUG = PARAMS.has('debug');
// ?sandbox keeps the save in memory only (testing without touching real progress).
const SANDBOX = DEBUG && PARAMS.has('sandbox');
const CAUSES = {
  landed: 'Pip ran out of zoom.',
  mud: 'face-first in the mud. skill issue.',
  splash: 'Pip went for a swim. glub glub.',
  quit: 'you ended it early (valid)',
  moon: 'Pip actually made it to the Moon. history.',
};

const stats = createStats({
  enabled: !DEBUG, test: isLocal(location.hostname), mobile: matchMedia('(pointer: coarse)').matches, lang: navigator.language, platform: Sdk.platform,
});
const canvas = document.getElementById('game');
const renderer = createRenderer(canvas);
const audio = createAudio();
const fx = createFx();
let storage = createStorage({ getItem: () => null, setItem: () => {} });
let save = DEFAULT_SAVE;

const S = {
  mode: 'boot', t: 0, cam: createCamera(), world: createWorld(1), flight: null,
  meterT: 0, pull: 0, launchKick: 0, farmerCheer: 0, trampT: new Map(), trail: [], trailT: 0,
  squash: 0, golden: false, banked: null, result: null, doubled: false, backTo: 'ready',
  prevBest: 0, recordShown: false, shownMissions: new Set(), hintUntil: 0, hintKind: null,
  username: null, adBusy: false, autoplay: false, endTimer: 0, sixSeven: new Set(), modal: false,
  coachScale: 1, resultsAt: 0, upgraded: false, goalCoins: 0, crate: null, building: false,
  refit: null, launchLock: 0,
};

// New players get a big LAUNCH button; if nobody clicks for a few seconds it
// grows and shakes. It never launches by itself.
const IDLE_NUDGE_S = 3;
const END_PAUSE = 1.05; // long enough to see the tumble and the coins
const MAX_EXTRAS = 2;
// New players get help in the first flights (js/starter.js). Flight 1 goes straight on to flight 2 with new gear
// (js/refit.js); every later flight ends on the results card.
const SKIP_FROM = 3; // flights before "Skip" appears: the first ones are the show
const DAILY_FROM = 3; // flights before the daily chest is offered
const LEGEND_FLIGHTS = 3; // flights that show the controls line
// Distance milestones pay a little bonus the moment they are crossed.
const MILESTONES = [25, 50, 150, 250, 300, 400, 600, 900, 1250, 2500, 4000, 7500, 10000];
const milestoneBonus = (m) => Math.max(2, Math.round(m / 25));
const RESULTS_KEY_DELAY = 600;
// Each portal build decides whether ads run (js/sdk.js); ?debug&ads fakes them.
const fakeAds = () => DEBUG && PARAMS.has('ads');
const canAds = () => Sdk.adsEnabled || fakeAds();
const canRewarded = () => Sdk.rewardedEnabled || fakeAds();
const hasRocket = () => (save.upgrades.rocket || 0) > 0;

function persist(next) {
  save = next;
  storage.persist(save);
  ui.badge(affordableCount(save));
}

// ---------- ads ----------
// Resolves true when the ad finished (rewarded: grant the reward), false otherwise.
async function showAd(type) {
  if (S.adBusy) return false;
  S.adBusy = true;
  adButtonsBusy(true);
  const onStart = () => { audio.setAdMuted(true); ui.adShade(true); };
  const onEnd = () => { audio.setAdMuted(false); ui.adShade(false); };
  let ok;
  if (Sdk.adsEnabled) {
    ok = await Sdk.requestAd(type, { onStart, onEnd });
  } else if (DEBUG) {
    onStart();
    await new Promise((r) => setTimeout(r, 700));
    onEnd();
    ok = true;
  } else {
    ok = false;
  }
  S.adBusy = false;
  adButtonsBusy(false);
  if (!ok && type === 'rewarded') ui.toast('No ad available right now. Try again later.');
  return ok;
}

// Rewarded-ad buttons stay disabled while any ad is running.
function adButtonsBusy(busy) {
  for (const id of ['btn-double', 'btn-wind', 'btn-golden']) document.getElementById(id).disabled = busy;
}

// ---------- screens ----------
function newReady() {
  S.mode = 'ready';
  S.world = createWorld((Math.random() * 2 ** 31) >>> 0);
  S.flight = null;
  S.trail = [];
  S.meterT = Math.random();
  S.banked = null;
  S.result = null;
  S.refit = null;
  S.launchLock = 0;
  S.doubled = false;
  S.farmerCheer = 0;
  S.launchKick = 0;
  fx.reset();
  snapToReady(S.cam, renderer.view.W, renderer.view.H, save.upgrades.launcher || 0);
  ui.hud(false);
  ui.controls(false);
  coach.stop();
  S.coachScale = 1;
  S.cue = null;
  ui.hint(null);
  S.readyT = 0;
  S.idleShown = false;
  ui.readyIdle(false);
  if (S.upgraded) {
    S.upgraded = false;
    fx.burst(0, 30, 60, { colors: ['#ffd23f', '#ff7aa2', '#5fd36b', '#26c0ff'], speed: 15, life: 1.5, size: 9, kind: 'confetti', gravity: 9 });
  }
  ui.ready(save, { golden: S.golden, goldenOffer: canRewarded() && hasRocket() && save.flights >= 2 });
  ui.tapText(input.usedTouch ? 'Tap to YEET!' : 'Click or SPACE to YEET!');
  welcome();
  // The launch screen is playable (timing the power meter), so it counts as gameplay.
  Sdk.gameplayStart();
}

const chestToday = () => {
  const st = dailyStatus(save, dayKey());
  return save.flights >= DAILY_FROM && st.available ? st : null;
};

// What the day brings, on the launch screen: the farmer starts or finishes his
// overnight build, and there is one chest per day. Never two windows in a row.
function welcome() {
  if (S.adBusy) return;
  const today = dayKey();
  const build = startBuild(save, today);
  if (build) persist(update(save, { build }));
  const status = buildStatus(save, today);
  S.building = status.started;
  const chest = chestToday();
  if (status.ready) {
    S.modal = true;
    ui.built(status.prize, chest);
  } else if (chest) {
    S.modal = true;
    ui.daily(chest);
  }
}

// The finished build and today's chest, with one press.
function claimBuild() {
  const r = collectBuild(save, dayKey());
  S.modal = false;
  if (r.ok) {
    persist(update(save, r.patch));
    stats.track('built', r.prize.name);
    audio.medal();
    if (chestToday()) {
      const c = claimDaily(save, dayKey());
      if (c.ok) persist(update(addCoins(save, c.coins), { daily: c.daily }));
    }
    S.upgraded = true;
  }
  newReady();
}

function claimChest() {
  const r = claimDaily(save, dayKey());
  S.modal = false;
  if (r.ok) {
    persist(update(addCoins(save, r.coins), { daily: r.daily }));
    audio.medal();
    fx.burst(0, 30, 50, { colors: ['#ffd23f', '#ff7aa2', '#b8ff2e', '#26e0ff'], speed: 16, life: 1.4, size: 8, kind: 'confetti', gravity: 9 });
    ui.toast(`<b>+${formatInt(r.coins)}</b> coins from the Day ${r.day} chest!`);
  }
  ui.ready(save, { golden: S.golden, goldenOffer: canRewarded() && hasRocket() && save.flights >= 2 });
}

const canLaunch = () => S.mode === 'ready' && !S.adBusy && !S.modal && S.launchLock <= 0;

function launch() {
  S.refit = null;
  audio.unlock();
  audio.startMusic();
  const v = needleAt(S.meterT, meterPeriod(save.flights));
  const zone = launchZone(v);
  const gear = statsOf(save);
  const start = starterFor(save.flights);
  const power = Math.max(launchPower(v), start.minPower);
  S.flight = createFlight(gear, { power, perfect: zone === 'perfect', golden: S.golden, ...start.flight });
  S.crate = start.crate;
  S.golden = false;
  S.prevBest = save.best.alt;
  S.prevDist = save.best.dist;
  S.recordShown = false;
  S.shownMissions = new Set();
  S.sixSeven = new Set();
  S.goalCoins = 0;
  S.hintKind = null;
  S.launchKick = 1;
  S.farmerCheer = -1;
  S.mode = 'flying';
  input.clear();
  input.resetFlags();
  juice.reset();
  ui.hideAll();
  ui.resetHud();
  ui.hud(true);
  showFlightControls();
  coach.start(save.tips, input.usedTouch);
  const big = (gear.tiers.launcher || 0) >= 3;
  audio.launch(big);
  fx.shake(big ? 8 : 3);
  fx.burst(S.flight.x, S.flight.y, big ? 18 : 8, { colors: big ? ['#ffffff', '#dee2e6', '#ffd166'] : ['#ffffff'], speed: 10, life: 0.6, size: 7, kind: 'smoke', gravity: -2, dir: LAUNCH_ANGLE, spread: 1.2 });
  if (zone === 'perfect') {
    audio.perfect();
    audio.airhorn();
    fx.flash('255,255,255', 0.35);
    ui.banner('PERFECT LAUNCH!', 'extra speed', 1000);
  } else if (zone === 'weak' && save.flights > 0) {
    ui.banner('OK LAUNCH', 'green = faster', 900);
  }
  if (save.flights === 0) ui.banner('TO THE MOON!', '', 1100);
  stats.track('fly', save.flights + 1);
  if (!save.tips.includes('launch')) persist(markTip(save, 'launch'));
  Sdk.gameplayStart();
}

// New players who haven't clicked yet: after a few seconds the LAUNCH button
// grows and shakes and the text points at it (only on the minimal screen).
function nudgeIdle(realDt) {
  if (save.flights >= 2 || S.idleShown || S.adBusy || S.modal || !ui.readyVisible()) return;
  S.readyT += realDt;
  if (S.readyT < IDLE_NUDGE_S) return;
  S.idleShown = true;
  ui.readyIdle(true);
}

function showFlightControls() {
  ui.controls(true, { touch: input.usedTouch, legend: save.flights < LEGEND_FLIGHTS });
}

function setHint(kind, text, seconds) {
  S.hintKind = kind;
  S.hintUntil = S.flight.t + seconds;
  ui.hint(text);
  persist(markTip(save, kind));
}

function updateHints() {
  const f = S.flight;
  if (!S.hintKind) {
    if (coach.active) return;
    if (hasRocket() && !save.tips.includes('boost') && f.t > 0.3) {
      setHint('boost', '🚀 Your rocket fires while you HOLD!', 4);
    } else if (save.flights >= SKIP_FROM && !save.tips.includes('skip') && canSkip(f) && f.y > 60) {
      setHint('skip', 'Tap Skip ⏩ to land right away', 3);
    }
    return;
  }
  if (S.hintKind === 'shown') {
    if (f.t > S.hintUntil) S.hintKind = null;
    return;
  }
  const doneEarly = S.hintKind === 'boost' && input.boosted;
  if (doneEarly || f.t > S.hintUntil || f.done) {
    ui.hint(null);
    S.hintKind = 'shown';
    S.hintUntil = f.t + 1.5;
  }
}

// "6 7" meme moments: altitude crossing 67 / 670 / 6,700 m, or exactly 67 coins.
const SIX_SEVEN_ALTS = [67, 670, 6700];
function sixSevenChecks() {
  const f = S.flight;
  for (const a of SIX_SEVEN_ALTS) {
    if (!S.sixSeven.has(a) && f.maxAlt >= a && f.maxAlt < a * 1.6) {
      S.sixSeven.add(a);
      ui.sixSeven(`${a.toLocaleString('en-US')} M`);
      audio.sixSeven();
      return;
    }
  }
  if (!S.sixSeven.has('coins') && f.coins === 67) {
    S.sixSeven.add('coins');
    ui.sixSeven('67 COINS');
    audio.sixSeven();
  }
}

function flyCoins(x, y, n) {
  const [sx, sy] = renderer.toScreen(x, y);
  for (let i = 0; i < n; i++) ui.flyCoin(sx + (Math.random() - 0.5) * 30 * (n > 1), sy + (Math.random() - 0.5) * 30 * (n > 1), i * 45);
}

function milestoneCheck() {
  const f = S.flight;
  const m = MILESTONES[f.milestone];
  if (m === undefined || f.distance < m) return;
  f.milestone += 1;
  const bonus = milestoneBonus(m);
  f.coins += bonus;
  audio.star();
  flyCoins(f.x, f.y, Math.min(5, 1 + Math.floor(bonus / 4)));
}

// Goal ladder: always one short target on screen; hitting it celebrates,
// pays, and shows the next one immediately (several can fall in one flight).
function goalCheck() {
  const f = S.flight;
  const g = goalAt(save.goal);
  const v = goalValue(g, f);
  if (v < g.v) {
    ui.goalChip(goalText(g), v / g.v);
    return;
  }
  const reward = goalReward(g);
  persist(update(addCoins(save, reward), { goal: save.goal + 1 }));
  S.goalCoins += reward;
  stats.track('goal', save.goal);
  audio.medal();
  fx.flash('184,255,46', 0.25);
  fx.burst(f.x, f.y, 30, { colors: ['#b8ff2e', '#ffd23f', '#ff7aa2', '#26e0ff'], speed: 16, life: 1.1, size: 7, kind: 'confetti', gravity: 8, scale: scaleAt(f.y) });
  // Never stack on top of a coaching lesson: use floating text then.
  if (coach.active) fx.text(f.x, f.y + 5 * scaleAt(f.y), `GOAL COMPLETE! +${formatInt(reward)}`, { color: '#b8ff2e', size: 34, life: 1.4 });
  else ui.banner('GOAL COMPLETE!', `${goalText(g)} · +${formatInt(reward)} coins`, 1400);
  flyCoins(f.x, f.y, 6);
  const next = goalAt(save.goal);
  ui.goalChip(goalText(next), goalValue(next, f) / next.v, true);
}

function liveChecks() {
  const f = S.flight;
  milestoneCheck();
  goalCheck();
  sixSevenChecks();
  for (const m of save.missions.active) {
    if (!S.shownMissions.has(m.kind) && missionDone(m, f)) {
      S.shownMissions.add(m.kind);
      audio.mission();
      ui.toast(`Quest cleared: <b>${missionText(m)}</b> +${formatInt(m.reward)}`);
    }
  }
  if (!S.recordShown && S.prevBest >= 30 && f.maxAlt > S.prevBest) {
    S.recordShown = true;
    audio.record();
    ui.banner('NEW RECORD!', 'certified banger', 1500);
  }
}

function stepFlightFrame(dt) {
  const f = S.flight;
  const inp = S.autoplay ? botInput(f) : input.read();
  const c = coach.update(f, inp, !S.autoplay && input.holding, S.realDt);
  S.coachScale = c.scale;
  for (const tip of c.done) {
    persist(markTip(save, tip));
    stats.track('learn', tip);
  }
  let acc = dt * fallWarp(f);
  while (acc > 0 && !f.done) {
    const h = Math.min(STEP, acc);
    stepFlight(f, inp, h, S.world);
    acc -= h;
  }
  for (const e of f.events) {
    if (e.type === 'coin' || e.type === 'tnt') flyCoins(e.x, e.y, e.crate ? 10 : e.type === 'tnt' ? 5 : 1);
    if (e.crate) coinRain(f, S.world);
    if (e.type === 'gift' && e.coins) flyCoins(e.x, e.y, 5);
    const out = juice.handle(e, f, S);
    if (out && out.squash) S.squash = out.squash;
    if (out && out.trampoline) S.trampT.set(Math.floor(f.x / SEG), S.t);
  }
  f.events.length = 0;

  S.trailT += dt;
  if (S.trailT > 0.035 && !f.grounded) {
    S.trailT = 0;
    S.trail.push({ x: f.x, y: f.y });
    if (S.trail.length > 36) S.trail.shift();
  }
  if (f.boosting) {
    const k = scaleAt(f.y);
    const back = PIG_R * k * 1.9;
    fx.puff(f.x - Math.cos(f.angle) * back, f.y - Math.sin(f.angle) * back, Math.random() < 0.5 ? '#ffffff' : '#ffd6a5', 6 + k * 2, k);
  }
  if (f.flapping && Math.random() < 0.3) {
    const k = scaleAt(f.y);
    fx.burst(f.x - Math.cos(f.angle) * k, f.y + 0.4 * k, 1, { colors: ['#ffffff', '#ffe7ef'], speed: 5, life: 0.7, size: 5, kind: 'feather', gravity: 3, scale: k });
  }
  if (f.grounded && Math.abs(f.vx) > 3 && Math.random() < 0.4) {
    fx.burst(f.x, f.y - PIG_R, 1, { colors: ['#b08968', '#8ac926'], speed: 4, life: 0.4, size: 4, gravity: 6 });
  }
  audio.flight({ speed: Math.hypot(f.vx, f.vy), boosting: f.boosting, rocketTier: f.stats.tiers.rocket || 0, active: !f.grounded });
  audio.setAltitude(f.y);
  ui.updateHud({
    alt: f.y, maxAlt: f.maxAlt, speed: Math.hypot(f.vx, f.vy), dist: Math.max(0, f.x), coins: f.coins, fuel: f.fuel, fuelMax: f.fuelMax, flap: f.flap, flapMax: f.flapMax,
    best: Math.max(save.best.alt, S.prevBest), canSkip: save.flights >= SKIP_FROM && canSkip(f) && f.y > 60 && !S.autoplay,
  });
  if (!coach.active && !S.autoplay && updateRush(f, S.world, dt) === 'coins') {
    fx.text(f.x + f.vx * 1.2, f.y + 4 * scaleAt(f.y), 'COIN RUSH!', { color: '#ffd23f', size: 30 });
  }
  if (!coach.active && !S.autoplay) updateCrate(f, S.world, S.crate, dt);
  updateHints();
  liveChecks();
  if (f.done) flightOver();
}

function flightOver() {
  const f = S.flight;
  S.mode = 'landed';
  S.endTimer = f.moon ? 1.0 : END_PAUSE;
  S.cue = null;
  S.coachScale = 1;
  coach.stop();
  ui.controls(false);
  ui.hint(null);
  ui.quiet();
  audio.silence();
  Sdk.gameplayStop();
  const summary = summarize(f);
  const res = recordFlight(save, summary, { banked: S.banked });
  // Payout that contains "67" earns a +67 meme bonus.
  const sixSeven = String(res.payout.total).includes('67') ? 67 : 0;
  persist(sixSeven ? addCoins(res.save, sixSeven) : res.save);
  S.result = { ...res, summary, sixSeven, nudges: nudges(summary, save, { alt: S.prevBest, dist: S.prevDist }) };
  if (res.records.alt || res.medals.length || res.firstMoon) Sdk.happytime();
  if (!f.moon && f.cause !== 'quit') cashOut(f, res.payout.total + sixSeven);
  if (f.moon) {
    audio.moon();
    fx.flash('255,255,255', 0.9);
  }
}

// Big "+coins" pop over the wreck: the reward lands before the results card.
function cashOut(f, total) {
  const k = scaleAt(f.y);
  fx.text(f.x, f.y + 7 * k, `+${formatInt(total)} COINS`, { color: '#ffd23f', size: 50, life: 1.5, rise: 40 });
  fx.burst(f.x, f.y + 2 * k, 26, { colors: ['#ffe45c', '#ffcf1f', '#fff3b0'], speed: 15, life: 1, size: 7, kind: 'confetti', gravity: 10, dir: Math.PI / 2, spread: 2 });
  flyCoins(f.x, f.y, 8);
  setTimeout(() => audio.buy(), 150);
}

// "Upgrade & Yeet": the results card shows what the main button will buy.
function refreshPlan() {
  const plan = nextPlan(save);
  ui.panels.plan(plan);
  const goal = plan.buys.length ? null : nextGoal(save);
  ui.panels.goalBar(goal ? { name: goal.name, cost: goal.cost, have: save.coins } : null);
}

// Buys everything the plan lists; returns how many upgrades it bought.
function applyPlan() {
  const p = nextPlan(save);
  if (!p.buys.length) return 0;
  stats.track('buy', p.lines.map((l) => l.id).join(','));
  persist(update(save, { coins: p.coins, upgrades: p.upgrades }));
  audio.buy();
  audio.medal();
  fx.flash('184,255,46', 0.35);
  S.upgraded = true; // confetti over Pip on the launch screen
  return p.buys.length;
}

// What waits tomorrow, from the same functions that hand it out. It is on every
// results card, because the last card is the last thing a player sees.
function tomorrowLine() {
  const today = dayKey();
  const chest = dailyStatus(save, today);
  const coins = chest.available ? '' : `+${formatInt(chest.tomorrow)} coins`;
  const build = buildStatus(save, today); // ready: midnight passed while playing
  if (build.started) return [{ kind: 'medal', text: `🔨 Ready ${build.ready ? 'now' : 'tomorrow'}: ${build.prize.name}, free!${coins && ` ${coins}`}` }];
  return coins ? [{ kind: 'medal', text: `🎁 Tomorrow: Day ${chest.tomorrowDay} chest = ${coins}` }] : [];
}

function resultsView() {
  const { payout: pay, records, medals, missions, summary, earned } = S.result;
  const f = S.flight;
  const lines = pay.lines.map((l) => ({
    ...l,
    rec: save.flights > 1 && ((l.id === 'altitude' && records.alt) || (l.id === 'distance' && records.dist) || (l.id === 'speed' && records.speed)),
  }));
  if (S.goalCoins) lines.push({ label: 'Goals', detail: 'paid on the way', amount: S.goalCoins });
  if (pay.mult > 1) lines.push({ label: 'Piggy Bank', detail: `×${pay.mult.toFixed(2)}`, amount: pay.total - pay.subtotal });
  // At most MAX_EXTRAS labels, so the card fits small windows: rewards won
  // this flight or the best "one more flight" hook, and always what waits tomorrow.
  const rewards = [
    ...(S.banked !== null ? [{ kind: 'medal', text: `Second wind earned +${formatInt(earned)}` }] : []),
    ...(S.result.sixSeven ? [{ kind: 'mission', text: `🤲 6 7 bonus (payout had a 67) +67` }] : []),
    ...medals.map((m) => ({ kind: 'medal', text: `Medal: ${m.name} +${formatInt(m.reward)}` })),
    ...missions.map((m) => ({ kind: 'mission', text: `Quest cleared: ${missionText(m)} +${formatInt(m.reward)}` })),
  ];
  // "You can buy X right now" is what the UPGRADE NOW button already says.
  const planned = nextPlan(save).buys.length > 0;
  const hooks = S.result.nudges.filter((t) => !(planned && /right now/.test(t))).map((text) => ({ kind: 'nudge', text: `👉 ${text}` }));
  const tomorrow = tomorrowLine();
  const extras = [...[...rewards.slice(0, 1), ...hooks].slice(0, MAX_EXTRAS - tomorrow.length), ...tomorrow];
  let title = 'not bad fr';
  if (summary.moon) title = 'TO THE MOON!';
  else if (records.alt && S.prevBest >= 30) title = 'BIG W. NEW RECORD';
  else if (summary.cause === 'mud') title = 'MUD MOMENT';
  else if (summary.cause === 'splash') title = 'SPLOOSH';
  else if (summary.maxAlt >= 1000) title = 'HUGE AURA';
  else if (summary.time < 6) title = 'L + SPLAT 💀';
  // The "Next: ..." bar says the same as the Upgrade & Yeet chips; show one of them.
  const goal = planned ? null : nextGoal(save);
  return {
    title, cause: CAUSES[summary.cause] || '', lines: lines.filter((l) => l.amount > 0), total: pay.total + S.goalCoins, extras,
    goal: goal ? { name: goal.name, cost: goal.cost, have: save.coins } : null,
    canDouble: canRewarded() && pay.total > 0 && !S.doubled,
    canWind: canRewarded() && !summary.moon && !f.rebounded && summary.cause !== 'quit',
  };
}

// flight | metres high | seconds | how it ended
function trackResult() {
  const { summary } = S.result;
  stats.track('result', [save.flights, Math.round(summary.maxAlt), Math.round(summary.time), summary.cause].join('|'));
}

// After flight 1: no card. The first upgrades are bought (and saved) at once,
// then shown one by one on the launch screen.
function startRefit(plan) {
  const before = save.upgrades;
  stats.track('buy', plan.lines.map((l) => l.id).join(','));
  persist(update(save, { coins: plan.coins, upgrades: plan.upgrades }));
  newReady();
  S.refit = { plan, before, t: 0, shown: 0 };
  S.launchLock = REFIT_LOCK_S;
  ui.refit(plan.lines);
}

function stepRefit(dt) {
  const r = S.refit;
  const t = r.t + dt;
  const { shown } = refitAt(r.before, r.plan, t);
  S.refit = { ...r, t, shown };
  if (shown === r.shown) return;
  ui.refitShown(shown);
  audio.buy();
  S.squash = 0.6;
  fx.burst(0, 30, 22, { colors: ['#ffd23f', '#ff7aa2', '#5fd36b', '#26c0ff'], speed: 14, life: 1.1, size: 8, kind: 'confetti', gravity: 9 });
  if (shown < r.plan.lines.length) return;
  audio.medal();
  S.refit = null; // all on: from here Pip wears what the save says
}

function afterLanding() {
  const plan = refitPlan(save);
  if (!plan) {
    showResults();
    return;
  }
  trackResult();
  startRefit(plan);
}

function showResults() {
  S.mode = 'results';
  S.resultsAt = performance.now();
  ui.hud(false);
  ui.controls(false);
  const build = promiseBuild(save, dayKey(), nextPlan(save).upgrades);
  if (build) persist(update(save, { build }));
  ui.panels.results(resultsView(), { tick: (i) => audio.tick(i), done: () => audio.buy() });
  ui.panels.plan(nextPlan(save));
  ui.show('results');
  trackResult();
  ui.badge(affordableCount(save));
  const r = S.result;
  if (r.sixSeven) setTimeout(() => audio.sixSeven(), 700);
  if (r.medals.length) {
    audio.medal();
    fx.burst(S.flight.x, S.flight.y + 3, 50, { colors: ['#ffd23f', '#ff7aa2', '#80ed99', '#9bf6ff'], speed: 16, life: 1.6, size: 8, kind: 'confetti', gravity: 9, scale: scaleAt(S.flight.y) });
  }
}

// Shop and records carry their own "Yeet again": straight into a new flight
// from the results, or back to the launch screen when opened from there.
function setYeetLabels() {
  const text = S.mode === 'results' ? 'Yeet again' : 'Go yeet!';
  for (const id of ['btn-barn-yeet', 'btn-records-yeet']) document.getElementById(id).textContent = text;
}

// From the results, the main button first buys the planned upgrades.
async function yeetAgain(upgrade = false) {
  audio.click();
  if (upgrade && S.mode === 'results') applyPlan();
  if (canAds() && Sdk.shouldShowMidgame(save.flights)) {
    Sdk.markMidgame();
    await showAd('midgame');
  }
  newReady();
}

function openBarn(from) {
  S.backTo = from;
  setYeetLabels();
  Sdk.gameplayStop();
  ui.panels.barn(save);
  ui.show('barn');
}

function closeBarn() {
  if (S.backTo === 'results') {
    ui.show('results');
    refreshPlan();
    ui.badge(affordableCount(save));
  } else {
    ui.ready(save, { golden: S.golden, goldenOffer: canRewarded() && hasRocket() && save.flights >= 2 });
    Sdk.gameplayStart();
  }
}

// Losing the focus pauses the flight but is not reported to the portal: its
// rules ask for gameplayStop only on real breaks (menus, pause button, ads).
function pause({ focusLost = false } = {}) {
  if (S.mode !== 'flying') return;
  S.mode = 'paused';
  audio.silence();
  if (!focusLost) Sdk.gameplayStop();
  ui.show('pause');
}

function resume() {
  if (S.mode !== 'paused') return;
  S.mode = 'flying';
  input.clear();
  ui.hideAll();
  Sdk.gameplayStart();
}

// ---------- wiring ----------
const ui = createUI({
  onPause: () => pause(),
  onSound() {
    audio.unlock();
    const m = !audio.muted;
    audio.setMuted(m);
    ui.setMuted(m);
    persist(update(save, { muted: m }));
  },
  onSkip() {
    const f = S.flight;
    if (S.mode !== 'flying' || !canSkip(f)) return;
    audio.click();
    simulateToEnd(f, S.world);
    S.cam.x = f.x;
    S.cam.y = f.y + 10;
    S.trail = [];
    flightOver();
  },
  onBarn() { audio.click(); openBarn(S.mode === 'results' ? 'results' : 'ready'); },
  onRecords() {
    audio.click();
    S.backTo = 'ready';
    setYeetLabels();
    Sdk.gameplayStop();
    ui.panels.records(save, S.username);
    ui.show('records');
  },
  onCloseRecords() { audio.click(); closeBarn(); },
  onCloseBarn() { audio.click(); closeBarn(); },
  onYeet() {
    if (S.mode === 'results') yeetAgain();
    else { audio.click(); closeBarn(); }
  },
  onTab() { audio.click(); ui.panels.barn(save); },
  onBuyUpgrade(id) {
    const r = buyUpgrade(save, id);
    if (!r.ok) { audio.deny(); return; }
    audio.buy();
    persist(r.save);
    ui.panels.barn(save);
  },
  onBuySkin(id) {
    const r = buySkin(save, id);
    if (!r.ok) { audio.deny(); return; }
    audio.buy();
    persist(r.save);
    ui.panels.barn(save);
  },
  async onGolden() {
    if (!(await showAd('rewarded'))) return;
    S.golden = true;
    audio.buy();
    ui.ready(save, { golden: true, goldenOffer: true });
  },
  async onDouble() {
    if (S.doubled || !S.result) return;
    document.getElementById('btn-double').disabled = true;
    if (!(await showAd('rewarded'))) { document.getElementById('btn-double').disabled = false; return; }
    S.doubled = true;
    const bonus = S.result.payout.total;
    persist(addCoins(save, bonus));
    audio.buy();
    ui.toast(`<b>+${formatInt(bonus)}</b> coins. stonks.`);
    ui.panels.skipCount(bonus * 2 + S.goalCoins);
    refreshPlan();
    document.getElementById('btn-double').classList.add('hidden');
  },
  async onWind() {
    if (!S.result || S.flight.rebounded) return;
    document.getElementById('btn-wind').disabled = true;
    if (!(await showAd('rewarded'))) { document.getElementById('btn-wind').disabled = false; return; }
    S.banked = S.result.payout.total;
    rebound(S.flight, S.world);
    S.mode = 'flying';
    ui.hideAll();
    ui.hud(true);
    showFlightControls();
    Sdk.gameplayStart();
  },
  onAgain: () => yeetAgain(true),
  onLaunch() {
    if (!canLaunch()) return;
    audio.unlock();
    audio.startMusic();
    launch();
  },
  onResume: resume,
  onQuit() {
    if (S.mode !== 'paused') return;
    S.flight.done = true;
    S.flight.cause = 'quit';
    ui.hideAll();
    flightOver();
  },
  onMoonOk() { audio.click(); showResults(); },
  onDaily() { audio.click(); claimChest(); },
  onBuilt() { audio.click(); claimBuild(); },
});

const input = createInput(canvas, {
  onAction(kind, code) {
    audio.unlock();
    if (canLaunch()) {
      if (kind === 'key' && !LAUNCH_KEYS.has(code)) return;
      launch();
    } else if (S.mode === 'results' && kind === 'key' && (code === 'Space' || code === 'Enter')
      && performance.now() - S.resultsAt > RESULTS_KEY_DELAY && !document.getElementById('results').classList.contains('hidden')) {
      document.getElementById('btn-again').click();
    }
  },
  onPause() {
    if (S.mode === 'flying') pause();
    else if (S.mode === 'paused') resume();
  },
  isTyping: () => false,
});

const juice = createJuice({ fx, audio, ui });
const coach = createCoach(ui);

window.addEventListener('pointerdown', () => { audio.unlock(); audio.startMusic(); }, { once: true, capture: true });
window.addEventListener('keydown', () => { audio.unlock(); audio.startMusic(); }, { once: true, capture: true });

const AUTO_PAUSE = !(DEBUG && PARAMS.has('nopause'));
document.addEventListener('visibilitychange', () => {
  if (document.hidden && AUTO_PAUSE) pause({ focusLost: true });
  if (document.hidden) stats.end();
});
// ?debug&nopause keeps flights running when the window loses focus (automated screenshots).
if (AUTO_PAUSE) window.addEventListener('blur', () => pause({ focusLost: true }));
window.addEventListener('resize', () => renderer.resize());

// ---------- loop ----------
let last = performance.now();
function tick(realDt) {
  S.realDt = realDt;
  if (!document.hidden) stats.tick(realDt);
  const dt = realDt * fx.timeScale() * (S.mode === 'flying' ? S.coachScale : 1);
  if (S.mode !== 'paused') S.t += dt;
  S.squash *= Math.max(0, 1 - dt * 8);
  S.launchKick = Math.max(0, S.launchKick - dt * 3);
  if (S.farmerCheer < 0) S.farmerCheer = Math.min(0, S.farmerCheer + dt * 0.6);

  if (S.mode === 'ready') {
    if (!S.adBusy) S.meterT += realDt;
    const v = needleAt(S.meterT, meterPeriod(save.flights));
    ui.needle(v);
    S.pull = 0.2 + v * 0.8;
    S.launchLock = Math.max(0, S.launchLock - realDt);
    if (S.refit) stepRefit(realDt);
    nudgeIdle(realDt);
  } else if (S.mode === 'flying') {
    stepFlightFrame(dt);
  } else if (S.mode === 'landed') {
    S.endTimer -= dt;
    if (S.endTimer <= 0) {
      if (S.flight.moon) {
        S.mode = 'moon';
        ui.hud(false);
        ui.show('moonwin');
      } else {
        afterLanding();
      }
    }
  }
  if (S.mode !== 'paused') fx.update(dt);

  updateCamera(S.cam, renderer.view.W, renderer.view.H, dt, {
    mode: S.mode === 'ready' ? 'ready' : 'flight', pig: S.flight, groundAt: S.world.terrain.height, tier: save.upgrades.launcher || 0,
  });
}

function draw() {
  const f = S.flight;
  const tiers = S.refit ? refitAt(S.refit.before, S.refit.plan, S.refit.t).tiers : save.upgrades;
  renderer.frame({
    ...S, mode: S.mode === 'landed' || S.mode === 'results' ? 'flying' : S.mode,
    fx, skin: skinById(save.skin), tiers, hasRocket: hasRocket(), bestAlt: Math.max(save.best.alt, S.prevBest),
    face: f ? f.face : 'happy', boosting: f ? f.boosting : false, flapping: Boolean(f && f.flapping && S.mode === 'flying'),
  });
}

// The next frame is scheduled first and each frame is guarded: one bad frame
// must never freeze the game. If errors keep repeating, the flight is dropped
// and the player is put back on the launch screen (progress is saved).
const MAX_BAD_FRAMES = 30;
let badFrames = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  runFrame(dt);
}

function runFrame(dt) {
  try {
    tick(dt);
    draw();
    badFrames = 0;
  } catch (err) {
    badFrames += 1;
    if (badFrames === 1) {
      console.error('[loop] frame failed', err);
      stats.error(`loop: ${err.message}`);
    }
    if (badFrames >= MAX_BAD_FRAMES) recoverFromErrors();
  }
}

function recoverFromErrors() {
  badFrames = 0;
  try {
    ui.hideAll();
    newReady();
  } catch (err) {
    console.error('[loop] recovery failed, reloading', err);
    location.reload();
  }
}

// ---------- boot ----------
async function boot() {
  Sdk.onPortalAd({
    onStart() { pause(); audio.setAdMuted(true); },
    onEnd() { audio.setAdMuted(false); },
  });
  await initSdk();
  Sdk.loadingStart();
  try {
    await loadGame();
  } finally {
    Sdk.loadingStop();
  }
  ui.booted();
  newReady();
  stats.start({ goal: save.goal, returning: save.flights > 0 });
  // Left on the old card after flight 1: the gear is waiting on the next visit.
  const waiting = refitPlan(save);
  if (waiting) startRefit(waiting);
  if (DEBUG) exposeDebug();
  requestAnimationFrame(loop);
}

async function loadGame() {
  const mem = new Map();
  storage = createStorage(SANDBOX ? { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) } : Sdk.storageBackend());
  save = storage.load();
  audio.setMuted(save.muted);
  ui.setMuted(save.muted);
  Sdk.onSettings((settings) => {
    if (settings && typeof settings.muteAudio === 'boolean') audio.setMuted(settings.muteAudio || save.muted);
  });
  // Only shown on the records screen: never keep the player waiting for it.
  Sdk.username().then((name) => { S.username = name; }).catch(() => {});
}

function exposeDebug() {
  window.wpf = {
    get save() { return save; },
    get state() { return S; },
    coins(n) { persist(addCoins(save, n)); newReady(); },
    maxAll() {
      const ups = Object.fromEntries(Object.keys(save.upgrades).map((k) => [k, 99]));
      persist(update(save, { upgrades: ups, coins: save.coins + 100000 }));
      newReady();
    },
    reset() { persist(DEFAULT_SAVE); newReady(); },
    tiers(t) { persist(update(save, { upgrades: { ...save.upgrades, ...t } })); newReady(); },
    // Patch the save (e.g. { flights: 12, coins: 900 }) to preview later screens.
    set(patch) { persist(update(save, patch)); newReady(); return save; },
    autoplay(on = true) { S.autoplay = on; },
    // Advances the game by `seconds` at a fixed 60 fps, independent of rAF.
    step(seconds, fps = 60) {
      for (let i = 0; i < seconds * fps; i++) tick(1 / fps);
      draw();
      return S.mode;
    },
    launch,
    // One guarded frame, exactly like the real loop (tests error recovery).
    frame: (dt = 1 / 60) => { runFrame(dt); return S.mode; },
  };
}

boot().catch((err) => {
  console.error('[boot] failed', err);
  ui.booted();
  newReady();
  requestAnimationFrame(loop);
});
