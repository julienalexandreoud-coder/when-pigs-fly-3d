// Anonymous play stats for our own report (tools/stats-report.mjs).
// Every event is one small record in a Firebase Realtime Database: a
// random device id, a session id, what happened and when. No names, no
// account ids, nothing typed by the player. Sending never blocks the
// game and every failure is ignored.
//
// Records go to /e/<UTC day>/<push id>. The database rules
// (stats/database.rules.json) only let anyone create records of this
// shape; reading needs the project owner's login.

// Address of the Realtime Database; "pigs" is this game's own section in a
// shared project. Empty: nothing is stored, nothing is sent.
const DB = 'https://pattywagon-stats-default-rtdb.firebaseio.com/pigs';
export const BUILD = '2026-12-31a'; // max 12 chars: change on every upload
const ID_KEY = 'wpf-stats'; // unique per game
// Minutes of real play (tab visible, in the game) worth a record.
const MARKS = [1, 2, 3, 5, 7, 10, 15, 20, 30, 45, 60, 90, 120];
const MAX_ERRORS = 3;
const DAY_MS = 86_400_000;
// One frame rate sample, taken between these seconds of play.
const FPS_FROM = 10;
const FPS_TO = 15;

const rid = (n) => {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
};
const today = () => new Date().toISOString().slice(0, 10);

// Device identity: a random id, the first day seen and a session count.
// Stored in localStorage only; without it every visit looks new.
function device() {
  const fresh = { u: rid(10), first: Date.now(), n: 0 };
  let d = fresh;
  try {
    const raw = JSON.parse(localStorage.getItem(ID_KEY) || 'null');
    if (raw && typeof raw.u === 'string' && /^[a-z0-9]{10}$/.test(raw.u) && Number.isFinite(raw.first)) d = { u: raw.u, first: raw.first, n: Number(raw.n) || 0 };
  } catch { /* storage blocked */ }
  d = { ...d, n: d.n + 1 };
  try { localStorage.setItem(ID_KEY, JSON.stringify(d)); } catch { /* storage blocked */ }
  return d;
}

// Games opened from this computer or from a file are our own tests.
export const isLocal = (host) => /^(localhost|127\.0\.0\.1|\[::1\]|)$/.test(host);

// enabled: false for debug/demo/autoplay runs. test: records are marked so the
// report leaves them out. A `load` record goes out at once, so players who
// leave before the game has loaded are counted too.
export function createStats({ enabled = true, test = false, mobile = false, lang = '', platform = '', db = DB } = {}) {
  if (!enabled || !db) return { track() {}, start() {}, tick() {}, end() {}, error() {} };
  const dev = device();
  const s = rid(10);
  const t0 = performance.now();
  let played = 0;
  let mark = 0;
  let errors = 0;
  let lastLevel = 0;
  let fps = null; // { at, frames } while sampling
  let fpsDone = false;
  const who = {
    d: mobile ? 'm' : 'd', l: String(lang || '').slice(0, 8), n: Math.floor((Date.now() - dev.first) / DAY_MS),
    k: dev.n, b: BUILD, p: String(platform).slice(0, 8),
  };

  function send(t, v, extra = {}, keepalive = false) {
    const rec = { u: dev.u, s, t, x: Math.round((performance.now() - t0) / 1000), ts: { '.sv': 'timestamp' }, ...extra };
    if (v !== undefined && v !== null) rec.v = typeof v === 'number' ? v : String(v).slice(0, 120);
    if (lastLevel) rec.lv = lastLevel;
    if (test) rec.z = 1;
    try {
      fetch(`${db}/e/${today()}.json`, { method: 'POST', body: JSON.stringify(rec), keepalive }).catch(() => {});
    } catch { /* offline or blocked */ }
  }

  const error = (text) => {
    if (errors >= MAX_ERRORS) return;
    errors += 1;
    send('err', text);
  };
  window.addEventListener('error', (e) => error(`${e.message || 'error'} @${String(e.filename || '').split('/').pop()}:${e.lineno || 0}:${e.colno || 0}`));
  window.addEventListener('unhandledrejection', (e) => error(`promise: ${(e.reason && e.reason.message) || e.reason}`));

  function sampleFps() {
    if (fpsDone || played < FPS_FROM) return;
    if (!fps) { fps = { at: performance.now(), frames: 0 }; return; }
    fps = { ...fps, frames: fps.frames + 1 };
    if (played < FPS_TO) return;
    fpsDone = true;
    const seconds = (performance.now() - fps.at) / 1000;
    if (seconds > 0) send('fps', Math.round(fps.frames / seconds));
  }

  send('load', undefined, who);

  return {
    // For errors the game loop catches itself (window.onerror never sees them).
    error,
    // The game has loaded and can be played: device type, language, days
    // since this device first played, its session number, the save's level.
    start({ level, goal, returning }) {
      lastLevel = level || 0;
      send('open', Math.round(performance.now() / 100) / 10, { ...who, g: goal || 0, r: returning ? 1 : 0 });
    },
    track(t, v) {
      if (t === 'lvl' && typeof v === 'number') lastLevel = v;
      send(t, v);
    },
    // Real play time: called every frame while the game is on screen.
    tick(dt) {
      played += dt;
      sampleFps();
      while (mark < MARKS.length && played >= MARKS[mark] * 60) send('m', MARKS[mark++]);
    },
    // Tab hidden or closed: how long was really played.
    end() { send('end', Math.round(played), {}, true); },
  };
}
