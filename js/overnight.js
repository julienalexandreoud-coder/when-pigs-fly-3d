// The overnight build: after a couple of flights the farmer starts on the next
// launcher and has it ready the next day. Pure logic; days are local
// "YYYY-MM-DD" strings (js/daily.js). Nothing is ever lost by staying away: a
// finished build waits. buildPrize decides both what the screens promise and
// what the player gets: the launcher one level above the current one, or the
// better one the last results card named (save.build.level). A level above the
// last launcher stands for the crate of coins.

import { upgradeById, maxLevel } from './upgrades.js';

export const BUILD_FROM = 2; // flights before the farmer starts
// With every launcher built he makes a crate of coins instead.
export const BUILD_COINS = 3000;

const launcher = upgradeById('launcher');
export const PROMISE_MAX = maxLevel(launcher) + 1;

export function buildPrize(save) {
  const level = Math.max((save.upgrades.launcher || 0) + 1, save.build.level);
  if (level > maxLevel(launcher)) return { kind: 'coins', coins: BUILD_COINS, name: `${BUILD_COINS.toLocaleString('en-US')} coins` };
  return { kind: 'launcher', level, name: launcher.levels[level].name };
}

// { started, ready, prize }
export function buildStatus(save, today) {
  const since = save.build.since;
  return { started: since !== '', ready: since !== '' && today > since, prize: buildPrize(save) };
}

// The new save.build when work starts today, or null if nothing changes. A start
// day in the future (the clock was wrong once) begins again today and keeps
// what was promised.
export function startBuild(save, today) {
  const { since } = save.build;
  if (since === '' ? save.flights < BUILD_FROM : since <= today) return null;
  return { since: today, level: save.build.level };
}

// What the results card promises, or null before the farmer starts. The card
// also offers upgrades (`upgrades` = the levels after buying them), so the
// promise is the launcher after those, and it is kept even if they are not bought.
export function promiseBuild(save, today, upgrades = save.upgrades) {
  const build = startBuild(save, today) || (save.build.since ? save.build : null);
  if (!build) return null;
  const level = Math.min(PROMISE_MAX, Math.max(build.level, (upgrades.launcher || 0) + 1));
  return { since: build.since, level };
}

// { ok, prize, patch }: `patch` for the save. The next build starts right away.
export function collectBuild(save, today) {
  const st = buildStatus(save, today);
  if (!st.ready) return { ok: false, prize: st.prize, patch: {} };
  const gain = st.prize.kind === 'coins'
    ? { coins: save.coins + st.prize.coins }
    : { upgrades: { ...save.upgrades, launcher: st.prize.level } };
  return { ok: true, prize: st.prize, patch: { ...gain, build: { since: today, level: 0 } } };
}
