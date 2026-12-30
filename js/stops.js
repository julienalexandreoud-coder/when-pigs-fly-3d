// The way to the Moon in short legs: every sky layer is a stop. Screens show
// the next one ("Cloud Kingdom: 180 m to go"), never how far the Moon still is.

import { LAYERS, MOON_ALT, formatDistance } from './config.js';

const STOPS = Object.freeze([
  ...LAYERS.slice(1).map((L) => Object.freeze({ name: L.name, at: L.from, color: L.top })),
  Object.freeze({ name: 'The Moon', at: MOON_ALT, color: '' }),
]);

// { name, at, from, left, k (0..1 on this leg), color, moon } for a height in metres.
export function nextStop(alt) {
  const h = Number.isFinite(alt) ? Math.max(0, alt) : 0;
  const i = STOPS.findIndex((s) => h < s.at);
  const n = i < 0 ? STOPS.length - 1 : i;
  const s = STOPS[n];
  const from = n > 0 ? STOPS[n - 1].at : 0;
  const left = Math.max(0, s.at - h);
  return { ...s, from, left, k: Math.min(1, Math.max(0, (h - from) / (s.at - from))), moon: s.at === MOON_ALT };
}

// Rounded up, so "0 m to go" never shows before the stop is reached.
export const toGo = (left) => (left >= 1000 ? formatDistance(Math.ceil(left / 10) * 10) : `${Math.ceil(left)} m`);
export const stopHeight = (m) => (m >= 1000 ? `${m / 1000} km` : `${m} m`);
