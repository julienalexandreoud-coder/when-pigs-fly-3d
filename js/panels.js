// Results (with count-up), the Barn shop and the Records screen.

import { UPGRADES, SKINS, maxLevel, isLocked } from './upgrades.js';
import { MEDALS, medalText } from './economy.js';
import { missionText } from './missions.js';
import { formatDistance, formatInt, kmh } from './config.js';
import { upgradeIcon, skinIcon } from './three/icons3d.js';

const $ = (id) => document.getElementById(id);

// What each upgrade does, in words a new player gets at a glance.
const PLAIN = {
  launcher: 'Launch faster',
  wings: 'Glide farther',
  rocket: 'Climb harder while you hold',
  tank: 'Rocket lasts longer',
  helmet: 'Cut through the air',
  belly: 'Bounce more',
  magnet: 'Grab coins from farther',
  bank: 'More coins every flight',
};

// Pictures of the planned upgrades on the results card; the rest is a number.
const MAX_CHIPS = 4;

export function createPanels(handlers) {
  let countTimer = null;
  let barnTab = 'upgrades';

  $('btn-double').addEventListener('click', handlers.onDouble);
  $('btn-wind').addEventListener('click', handlers.onWind);
  $('btn-again').addEventListener('click', handlers.onAgain);
  $('btn-barn2').addEventListener('click', handlers.onBarn);
  $('btn-close-barn').addEventListener('click', handlers.onCloseBarn);
  $('btn-close-records').addEventListener('click', handlers.onCloseRecords);
  document.querySelectorAll('#barn .tab').forEach((tab) => tab.addEventListener('click', () => {
    barnTab = tab.dataset.tab;
    handlers.onTab();
  }));
  $('upgrade-list').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-buy]');
    if (btn) handlers.onBuyUpgrade(btn.dataset.buy);
  });
  $('skin-grid').addEventListener('click', (e) => {
    const card = e.target.closest('[data-skin]');
    if (card) handlers.onBuySkin(card.dataset.skin);
  });

  // ---------- results ----------
  function results(view, sfx) {
    clearInterval(countTimer);
    $('res-title').textContent = view.title;
    $('res-cause').textContent = view.cause;
    const list = $('res-lines');
    list.innerHTML = view.lines.map((l) => `
      <li><span>${l.label}${l.rec ? '<span class="rec">NEW BEST</span>' : ''}</span><span class="d">${l.detail}</span><span class="n">+0</span></li>`).join('');
    $('res-total').textContent = '0';
    $('res-extra').innerHTML = view.extras.map((x) => `<div class="pill ${x.kind}">${x.text}</div>`).join('');
    const goal = view.goal;
    $('res-goal').classList.toggle('hidden', !goal);
    if (goal) {
      $('goal-label').textContent = `Next: ${goal.name}`;
      $('goal-left').textContent = `${formatInt(Math.min(goal.have, goal.cost))} / ${formatInt(goal.cost)}`;
      $('goal-fill').style.width = '0%';
      setTimeout(() => { $('goal-fill').style.width = `${Math.min(100, (goal.have / goal.cost) * 100)}%`; }, 250);
    }
    $('btn-double').classList.toggle('hidden', !view.canDouble);
    $('btn-double').disabled = false;
    $('btn-wind').classList.toggle('hidden', !view.canWind);
    $('btn-wind').disabled = false;

    // Count-up: lines appear one by one, then the total ticks up.
    const items = [...list.children];
    let i = 0;
    let shown = 0;
    let running = 0;
    countTimer = setInterval(() => {
      if (i < items.length) {
        const li = items[i];
        li.classList.add('in');
        const amount = view.lines[i].amount;
        li.querySelector('.n').textContent = `+${formatInt(amount)}`;
        running += amount;
        sfx.tick(i);
        i += 1;
        return;
      }
      const target = view.total;
      shown = Math.min(target, shown + Math.max(1, Math.ceil(target / 12)));
      $('res-total').textContent = formatInt(shown);
      if (shown >= target) {
        clearInterval(countTimer);
        sfx.done();
      }
      void running;
    }, 55);
  }

  // "Upgrade & Yeet": the upgrades the main button will buy before the next
  // flight, one chip per line, and the button label to match.
  function plan(p) {
    const has = p.buys.length > 0;
    $('res-plan').classList.toggle('hidden', !has);
    $('plan-chips').innerHTML = has
      ? p.lines.slice(0, MAX_CHIPS).map((l) => `<span class="chip"><canvas width="96" height="96" data-icon="${l.id}" data-level="${l.level}"></canvas>${l.name}</span>`).join('')
        + (p.lines.length > MAX_CHIPS ? `<span class="chip more">+${p.lines.length - MAX_CHIPS} more</span>` : '')
      : '';
    $('plan-chips').querySelectorAll('canvas').forEach((c) => upgradeIcon(c, c.dataset.icon, Number(c.dataset.level)));
    $('plan-cost').textContent = has ? formatInt(p.spent) : '';
    $('btn-again').innerHTML = `${has ? 'Upgrade &amp; Yeet!' : 'Yeet again'}<small class="key">SPACE</small>`;
    $('btn-again').classList.toggle('upgrade', has);
  }

  function goalBar(goal) {
    $('res-goal').classList.toggle('hidden', !goal);
    if (!goal) return;
    $('goal-label').textContent = `Next: ${goal.name}`;
    $('goal-left').textContent = `${formatInt(Math.min(goal.have, goal.cost))} / ${formatInt(goal.cost)}`;
    $('goal-fill').style.width = `${Math.min(100, (goal.have / goal.cost) * 100)}%`;
  }

  function skipCount(total) {
    clearInterval(countTimer);
    document.querySelectorAll('#res-lines li').forEach((li) => li.classList.add('in'));
    $('res-total').textContent = formatInt(total);
  }

  // ---------- barn ----------
  function barn(save) {
    $('barn-coins').textContent = formatInt(save.coins);
    document.querySelectorAll('#barn .tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === barnTab));
    $('upgrade-list').classList.toggle('hidden', barnTab !== 'upgrades');
    $('skin-grid').classList.toggle('hidden', barnTab !== 'pigs');
    const tiers = save.upgrades;
    if (barnTab === 'upgrades') {
      // One tile per upgrade: picture, name, level, what it does in plain words, price.
      const list = $('upgrade-list');
      list.innerHTML = UPGRADES.map((u) => {
        const lv = tiers[u.id] || 0;
        const max = lv >= maxLevel(u);
        const locked = isLocked(tiers, u);
        const cost = max ? 0 : u.costs[lv];
        const can = !max && !locked && save.coins >= cost;
        const name = max ? u.levels[lv].name : u.levels[lv + 1].name;
        const hint = locked ? 'Buy a Rocket first' : PLAIN[u.id] || u.blurb;
        const pips = u.levels.slice(1).map((_, k) => `<i class="${k < lv ? 'on' : ''}"></i>`).join('');
        const btn = max
          ? '<button class="buy max" disabled>MAX</button>'
          : `<button class="buy ${can ? 'can' : ''}" data-buy="${u.id}" ${locked ? 'disabled' : ''}><span class="coin-icon"></span>${formatInt(cost)}</button>`;
        return `<div class="up-tile ${locked ? 'locked' : ''} ${can ? 'can' : ''}">
          <div class="t-top"><span class="t-line">${u.name}</span><span class="t-lv">Lv ${lv + 1}</span></div>
          <canvas width="128" height="128" data-icon="${u.id}" data-level="${max ? lv : lv + 1}"></canvas>
          <div class="t-name">${max ? name : `Next: ${name}`}</div>
          <div class="t-hint">${hint}</div>
          <div class="pips">${pips}</div>${btn}</div>`;
      }).join('');
      list.querySelectorAll('canvas').forEach((c) => upgradeIcon(c, c.dataset.icon, Number(c.dataset.level)));
    } else {
      const grid = $('skin-grid');
      grid.innerHTML = SKINS.map((s) => {
        const owned = save.owned.includes(s.id);
        const eq = save.skin === s.id;
        const label = eq ? 'Equipped' : owned ? 'Tap to wear' : s.cost === null ? 'Reach the Moon' : `<span class="coin-icon"></span>${formatInt(s.cost)}`;
        return `<button class="skin ${eq ? 'equipped' : ''} ${!owned && s.cost === null ? 'locked' : ''}" data-skin="${s.id}">
          <canvas width="192" height="160" data-s="${s.id}"></canvas>${s.name}<small>${label}</small></button>`;
      }).join('');
      grid.querySelectorAll('canvas').forEach((c) => skinIcon(c, SKINS.find((s) => s.id === c.dataset.s), tiers));
    }
  }

  // ---------- records ----------
  function records(save, username) {
    $('records-player').textContent = username ? `Pilot: ${username}` : '';
    const best = [
      ['Highest', formatDistance(save.best.alt)],
      ['Farthest', formatDistance(save.best.dist)],
      ['Fastest', `${kmh(save.best.speed)} km/h`],
      ['Flights', formatInt(save.flights)],
    ];
    $('best-grid').innerHTML = best.map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`).join('');
    $('medal-grid').innerHTML = MEDALS.map((m) => {
      const got = save.medals.includes(m.id);
      return `<div class="medal ${got ? 'got' : ''}"><i></i><div><b>${m.name}</b><small>${medalText(m)} · +${formatInt(m.reward)}</small></div></div>`;
    }).join('');
  }

  return { results, skipCount, plan, goalBar, barn, records, missionText };
}
