// DOM layer: HUD, launch screen, banners, toasts, hints and screen switching.

import { formatDistance, formatInt, kmh } from './config.js';
import { missionText, missionValue } from './missions.js';
import { nextMedal, medalText, affordableCount } from './economy.js';
import { createPanels } from './panels.js';
import { logoHTML } from './logo.js';
import { nextStop, toGo, stopHeight } from './stops.js';
import { upgradeIcon } from './three/icons3d.js';

const $ = (id) => document.getElementById(id);
const SCREENS = ['ready', 'results', 'barn', 'records', 'pause', 'moonwin', 'daily', 'built'];

export function createUI(handlers) {
  const el = {
    hud: $('hud'), alt: $('hud-alt'), speed: $('hud-speed'), dist: $('hud-dist'), coins: $('hud-coins'),
    coinPill: document.querySelector('.coin-pill'), fuel: $('fuel'), fuelFill: $('fuel-fill'), skip: $('btn-skip'),
    moonFill: $('moon-fill'), moonBest: $('moon-best'), moonPig: $('moon-pig'), moonCap: $('moon-cap'), stopName: $('stop-name'),
    needle: $('needle'), tap: $('tap-text'), hint: $('hint'),
    controls: $('controls'), combo: $('combo'), comboX: $('combo-x'),
    coach: $('coach'), coachTitle: $('coach-title'), coachSub: $('coach-sub'),
    banner: $('banner'), bannerTitle: $('banner-title'), bannerKicker: $('banner-kicker'), toasts: $('toasts'),
    readyBest: $('ready-best'), readyCoins: $('ready-coins'), readyMedal: $('ready-medal'), missions: $('missions'),
    barnBadge: $('barn-badge'), barnBadge2: $('barn-badge2'), golden: $('btn-golden'), goldenOn: $('golden-on'),
    adShade: $('ad-shade'), boot: $('boot'),
  };
  const MAX_FLYING = 14;
  const MAX_TOASTS = 2;
  let flying = 0;
  let bannerTimer = null;
  let bannerUntil = 0;
  let sixTimer = null;
  let lastCoins = -1;
  let lastHud = '';
  let lastStop = '';

  const on = (id, fn) => $(id).addEventListener('click', (e) => {
    e.stopPropagation();
    fn(e);
  });
  on('btn-pause', handlers.onPause);
  on('btn-sound', handlers.onSound);
  on('btn-skip', handlers.onSkip);
  on('btn-barn', handlers.onBarn);
  on('btn-records', handlers.onRecords);
  on('btn-golden', handlers.onGolden);
  on('btn-resume', handlers.onResume);
  on('btn-quit', handlers.onQuit);
  on('btn-moon-ok', handlers.onMoonOk);
  on('btn-daily', handlers.onDaily);
  on('btn-built', handlers.onBuilt);
  on('btn-launch', handlers.onLaunch);
  // Side quests stay folded on the launch screen until asked for.
  on('btn-quests', () => $('ready').classList.toggle('quests-open'));
  on('btn-barn-yeet', handlers.onYeet);
  on('btn-records-yeet', handlers.onYeet);
  // Buttons must not leak pointer events to the canvas (that would launch or steer).
  document.querySelectorAll('button').forEach((b) => b.addEventListener('pointerdown', (e) => e.stopPropagation()));

  const panels = createPanels(handlers);
  $('game-logo').innerHTML = logoHTML();

  function show(name) {
    for (const s of SCREENS) $(s).classList.toggle('hidden', s !== name);
    document.body.classList.toggle('paused-ui', name === 'pause');
  }

  return {
    panels,
    show,
    hideAll() { show(null); },
    booted() { el.boot.classList.add('hidden'); },
    hud(visible) { el.hud.classList.toggle('hidden', !visible); },
    // In-flight controls legend: one button, one line. The pause screen repeats it.
    // `legend`: show the on-screen legend (only for the first flights).
    controls(visible, { touch = false, legend: showLegend = true } = {}) {
      if (visible) document.body.classList.toggle('touch-ui', touch);
      el.controls.classList.toggle('hidden', !visible || !showLegend);
      el.controls.classList.add('compact');
      if (visible) {
        const legend = touch
          ? '<span><b>HOLD</b> = fly up · <b>LET GO</b> = glide</span>'
          : '<span><b>HOLD</b> (click or any key) = fly up · <b>LET GO</b> = glide · <kbd>P</kbd> = pause</span>';
        el.controls.innerHTML = legend;
        $('pause-controls').innerHTML = legend;
      }
      if (!visible) this.combo(1);
    },
    // A coin sprite that flies from a screen point into the HUD coin counter.
    flyCoin(x, y, delay = 0) {
      if (flying >= MAX_FLYING || !Number.isFinite(x) || !Number.isFinite(y)) return;
      const to = el.coinPill.getBoundingClientRect();
      if (!to.width) return;
      flying += 1;
      const c = document.createElement('div');
      c.className = 'fly-coin';
      c.style.left = `${x}px`;
      c.style.top = `${y}px`;
      document.body.appendChild(c);
      setTimeout(() => {
        c.style.transform = `translate(${to.left + 16 - x}px, ${to.top + to.height / 2 - y}px) scale(0.6)`;
        c.style.opacity = '0.4';
      }, 20 + delay);
      setTimeout(() => {
        c.remove();
        flying -= 1;
        el.coinPill.classList.remove('bump');
        void el.coinPill.offsetWidth;
        el.coinPill.classList.add('bump');
      }, 520 + delay);
    },
    goalChip(text, k, done = false) {
      $('goal-chip-text').textContent = text;
      $('goal-chip-fill').style.width = `${Math.round(Math.min(1, Math.max(0, k)) * 100)}%`;
      const chip = $('goal-chip');
      if (done) {
        chip.classList.remove('done');
        void chip.offsetWidth;
        chip.classList.add('done');
      }
    },
    combo(mult) {
      const on = mult > 1;
      el.combo.classList.toggle('hidden', !on);
      if (on && el.comboX.textContent !== `x${mult}`) {
        el.comboX.textContent = `x${mult}`;
        el.combo.classList.remove('pop');
        void el.combo.offsetWidth;
        el.combo.classList.add('pop');
      }
    },
    // Big slow-motion instruction; coach(null) hides it.
    coach(title, sub = '', { release = false } = {}) {
      el.coach.classList.toggle('hidden', !title);
      document.body.classList.toggle('coaching', Boolean(title));
      if (!title) return;
      el.banner.classList.remove('show');
      el.coachTitle.textContent = title;
      el.coachSub.textContent = sub;
      el.coach.classList.toggle('release', release);
    },
    setMuted(m) { document.body.classList.toggle('muted', m); },
    adShade(onOff) { el.adShade.classList.toggle('hidden', !onOff); },

    updateHud(h) {
      const key = `${Math.floor(h.alt)}|${kmh(h.speed)}|${Math.floor(h.dist)}|${h.coins}|${Math.round((h.fuel / (h.fuelMax || 1)) * 100)}|${Math.round((h.flap / (h.flapMax || 1)) * 50)}|${h.canSkip}`;
      if (key === lastHud) return;
      lastHud = key;
      el.alt.textContent = formatDistance(Math.max(0, h.alt));
      el.speed.textContent = `${kmh(h.speed)} km/h`;
      el.dist.textContent = formatDistance(h.dist);
      if (h.coins !== lastCoins) {
        el.coins.textContent = formatInt(h.coins);
        if (lastCoins >= 0 && h.coins > lastCoins) {
          el.coinPill.classList.remove('bump');
          void el.coinPill.offsetWidth;
          el.coinPill.classList.add('bump');
        }
        lastCoins = h.coins;
      }
      // One POWER bar: rocket fuel first, then wing flaps (holding burns both).
      const max = (h.fuelMax || 0) + (h.flapMax || 0);
      el.fuel.classList.toggle('hidden', !max);
      if (max) {
        const k = ((h.fuel || 0) + (h.flap || 0)) / max;
        el.fuelFill.style.width = `${k * 100}%`;
        el.fuel.classList.toggle('low', k > 0 && k < 0.2);
      }
      el.skip.classList.toggle('hidden', !h.canSkip);
      // The bar on the right climbs to the next stop, not all the way to the Moon.
      const stop = nextStop(h.maxAlt);
      const p = (a) => `${Math.min(1, Math.max(0, (a - stop.from) / (stop.at - stop.from))) * 100}%`;
      el.moonFill.style.height = p(h.alt);
      el.moonPig.style.bottom = p(h.alt);
      el.moonBest.style.bottom = p(h.best);
      el.moonBest.classList.toggle('hidden', h.best <= stop.from || h.best >= stop.at);
      if (stop.name !== lastStop) {
        lastStop = stop.name;
        el.stopName.innerHTML = `${stop.name}<b>${stopHeight(stop.at)}</b>`;
        el.moonCap.style.background = stop.color;
      }
    },
    resetHud() {
      lastCoins = -1;
      lastHud = '';
    },

    needle(v) { el.needle.style.left = `${v * 100}%`; },
    tapText(text) { el.tap.textContent = text; },

    ready(save, { golden, goldenOffer }) {
      el.readyBest.textContent = formatDistance(save.best.alt);
      el.readyCoins.textContent = formatInt(save.coins);
      const m = nextMedal(save.medals, 'alt');
      const stop = nextStop(save.best.alt);
      const fresh = save.best.alt < 1;
      $('mg-fill').style.width = `${stop.k * 100}%`;
      $('mg-pig').style.left = `${stop.k * 100}%`;
      $('mg-end').style.background = stop.color;
      $('mg-label').textContent = save.moon ? 'MOON PIG!' : fresh ? 'FLY TO THE MOON!' : `${stop.name.toUpperCase()}: ${toGo(stop.left)} to go`;
      $('mg-text').textContent = save.moon
        ? 'You made it to the Moon! Now beat your records.'
        : fresh ? `First stop: ${stop.name}, ${stopHeight(stop.at)} up` : `Your best: ${formatDistance(save.best.alt)}. Next stop on the way to the Moon!`;
      el.readyMedal.textContent = save.moon
        ? 'You reached the Moon! Go for records and medals.'
        : m ? `Next medal: ${m.name} (${medalText(m)}) +${formatInt(m.reward)}` : '';
      $('ready').classList.remove('quests-open');
      const qb = $('quests-badge');
      qb.textContent = String(save.missions.active.length);
      qb.classList.toggle('hidden', !save.missions.active.length);
      el.missions.innerHTML = '<h4>SIDE QUESTS</h4>' + save.missions.active.map((mi) => `
        <div class="mission"><div class="m-text">${missionText(mi)}</div><div class="m-reward"><span class="coin-icon"></span>${formatInt(mi.reward)}</div></div>`).join('');
      this.badge(affordableCount(save));
      el.golden.classList.toggle('hidden', !goldenOffer || golden);
      el.goldenOn.classList.toggle('hidden', !golden);
      // First visit: strip the menu down to the pig, the goal and one big "tap".
      $('ready').classList.toggle('first', save.flights < 2);
      $('refit').classList.add('hidden');
      show('ready');
    },
    // The first upgrades, as pictures that pop in one by one (refitShown).
    refit(lines) {
      $('refit-chips').innerHTML = lines.map((l) => `<span class="chip"><canvas width="96" height="96"></canvas>${l.name}</span>`).join('');
      $('refit-chips').querySelectorAll('canvas').forEach((c, i) => upgradeIcon(c, lines[i].id, lines[i].level));
      $('refit').classList.remove('hidden');
    },
    refitShown(n) { [...$('refit-chips').children].forEach((c, i) => c.classList.toggle('on', i < n)); },
    readyVisible() { return !$('ready').classList.contains('hidden'); },
    readyIdle(on) { $('ready').classList.toggle('idle', on); },
    badge(n) {
      for (const b of [el.barnBadge, el.barnBadge2]) {
        b.textContent = String(n);
        b.classList.toggle('hidden', n <= 0);
      }
    },

    banner(title, kicker = '', ms = 1400) {
      el.bannerTitle.textContent = title;
      el.bannerKicker.textContent = kicker;
      el.banner.classList.remove('show');
      void el.banner.offsetWidth;
      el.banner.classList.add('show');
      clearTimeout(bannerTimer);
      bannerUntil = performance.now() + ms;
      bannerTimer = setTimeout(() => el.banner.classList.remove('show'), ms);
    },
    // Big "6 7" callout with the two-hands weighing gesture.
    // Waits for any banner to finish so callouts never stack; hides the hint meanwhile.
    sixSeven(what) {
      if (document.body.classList.contains('coaching')) return; // one message at a time
      const wait = Math.max(0, bannerUntil - performance.now());
      const el6 = document.getElementById('six-seven');
      clearTimeout(sixTimer);
      sixTimer = setTimeout(() => {
        el6.querySelector('.what').textContent = what;
        el6.classList.remove('show');
        void el6.offsetWidth;
        el6.classList.add('show');
        document.body.classList.add('six-on');
        sixTimer = setTimeout(() => { el6.classList.remove('show'); document.body.classList.remove('six-on'); }, 1900);
      }, wait);
    },
    // Daily chest modal: 7 cells, today's chest highlighted.
    daily(st) {
      const row = $('daily-row');
      row.innerHTML = Array.from({ length: 7 }, (_, i) => {
        const d = i + 1;
        const cls = d < st.day ? 'done' : d === st.day ? 'today' : '';
        return `<div class="d ${cls}"><span class="chest">${d < st.day ? '✅' : d === 7 ? '👑' : '🎁'}</span>Day<b>${d}</b></div>`;
      }).join('');
      $('daily-sub').textContent = st.day > 1 ? `${st.day} days in a row! Keep the streak going.` : 'Come back every day. Bigger chest each day in a row!';
      $('daily-amt').textContent = `+${formatInt(st.reward)} coins`;
      show('daily');
    },
    // Welcome back: what the farmer built overnight (with today's chest, if any).
    built(prize, chest) {
      const pic = $('built-pic');
      if (prize.kind === 'launcher') upgradeIcon(pic, 'launcher', prize.level);
      else upgradeIcon(pic, 'bank', 1);
      $('built-name').textContent = prize.name;
      $('built-chest').textContent = chest ? `+ ${formatInt(chest.reward)} coins from today's chest` : '';
      show('built');
    },
    // Clears everything that floats: the landing belongs to Pip and the coins.
    quiet() {
      el.banner.classList.remove('show');
      el.toasts.textContent = '';
    },
    toast(html) {
      while (el.toasts.children.length >= MAX_TOASTS) el.toasts.firstChild.remove();
      const t = document.createElement('div');
      t.className = 'toast';
      t.innerHTML = html;
      el.toasts.appendChild(t);
      setTimeout(() => t.remove(), 2700);
    },
    hint(text) {
      el.hint.classList.toggle('hidden', !text);
      if (text) el.hint.textContent = text;
    },
    missionProgress(active, summary) {
      return active.map((m) => ({ m, v: missionValue(m, summary) }));
    },
  };
}
