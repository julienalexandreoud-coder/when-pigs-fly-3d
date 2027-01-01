// From flight 1 straight into flight 2. A results card after the very first
// flight read as "the end": five of the first seventeen players left on it, most
// within seconds. So the first three upgrades are bought by themselves and go on
// piece by piece while Pip already sits on the slingshot again. The card comes
// after flight 2, when there is something to choose. Pure logic.

import { FIRST_LINES, nextPlan } from './economy.js';

export const REFIT_LOCK_S = 0.6; // the last click of flight 1 must not launch flight 2
const FIRST_AT = 0.35;
const GAP = 0.4;
export const REFIT_DONE_S = FIRST_AT + GAP * (FIRST_LINES.length - 1);

// What to buy and put on now, or null: only after flight 1, only once.
export function refitPlan(save) {
  if (save.flights !== 1 || FIRST_LINES.some((id) => save.upgrades[id])) return null;
  const plan = nextPlan(save);
  return plan.buys.length ? plan : null;
}

// What Pip wears `t` seconds in: { shown: pieces on so far, tiers }.
export function refitAt(before, plan, t) {
  const shown = Math.min(plan.lines.length, Math.max(0, Math.floor((t - FIRST_AT) / GAP + 1e-6) + 1));
  const on = Object.fromEntries(plan.lines.slice(0, shown).map((l) => [l.id, l.level]));
  return { shown, tiers: { ...before, ...on } };
}
