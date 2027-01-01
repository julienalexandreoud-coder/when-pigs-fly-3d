// Play stats report: where players leave, how long they stay, who comes back.
// Reads the database with the login of the Firebase CLI (firebase login).
//
// Usage: node tools/stats-report.mjs [days=7] [--build=<tag>] [--platform=crazygam]
//        [--skip=<device id>,...] [--test]
//   --test  only our own plays from localhost
//   --skip  leave out more devices, e.g. your own phone (OUR_DEVICES is always left out)
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { LAYERS } from '../js/config.js';

const PROJECT = 'pattywagon-stats';
const PATH = '/pigs/e';
const DAY_MS = 86_400_000;
const AT_ONCE = 3; // days read side by side
const MINUTES = [1, 3, 5, 10, 20];
const FLIGHTS = [1, 2, 3, 5, 10, 20];
const TOP = 8;
const RETRY_MS = 1500; // side by side, the Firebase CLI sometimes trips over its own login
const OUR_DEVICES = ['wf0u4to4b0']; // portal preview in our own Chrome

const dayOf = (ts) => new Date(ts).toISOString().slice(0, 10);
const dayAfter = (day) => dayOf(Date.parse(day) + DAY_MS);
const sorted = (a) => [...a].sort((x, y) => x - y);
export const median = (a) => (a.length ? sorted(a)[Math.floor(a.length / 2)] : 0);
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

// 95 % range of a share (Wilson), so small numbers are not read as facts.
export function range(k, n) {
  if (!n) return [0, 0];
  const z = 1.96;
  const p = k / n;
  const mid = (p + (z * z) / (2 * n)) / (1 + (z * z) / n);
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / (1 + (z * z) / n);
  return [Math.max(0, mid - half), Math.min(1, mid + half)];
}

// Where a visit stopped, from its last record of the game itself.
function lastStep(events, loaded) {
  if (!loaded) return 'while loading';
  const e = events.filter((x) => ['fly', 'result', 'buy'].includes(x.t)).at(-1);
  if (!e) return 'on the start screen, never launched';
  if (e.t === 'fly') return `in flight ${e.v}`;
  if (e.t === 'result') return `on the card after flight ${parseInt(e.v, 10)}`;
  return 'on the launch screen after buying';
}

// The records of one session -> one visit.
function toVisit(events) {
  const list = [...events].sort((a, b) => a.ts - b.ts || a.x - b.x);
  const of = (t) => list.filter((e) => e.t === t);
  const head = of('load')[0] || of('open')[0];
  if (!head) return null;
  const open = of('open')[0];
  const results = of('result').map((e) => String(e.v).split('|')).map(([flight, alt, time, cause]) => ({ flight: Number(flight), alt: Number(alt), time: Number(time), cause }));
  return {
    device: head.u, mobile: head.d === 'm', visit: head.k, build: head.b, platform: head.p || '', day: dayOf(head.ts),
    loaded: !!open, loadTime: open && typeof open.v === 'number' ? open.v : null,
    flights: Math.max(0, ...of('fly').map((e) => Number(e.v) || 0)), launched: of('fly').length > 0, results,
    played: Math.max(0, ...of('end').map((e) => Number(e.v) || 0), ...of('m').map((e) => e.v * 60)),
    fps: of('fps')[0]?.v ?? null, built: of('built').length > 0, errors: of('err').map((e) => String(e.v)),
    left: lastStep(list, !!open),
  };
}

export function visits(records, { test = false, build = '', platform = '', skip = [] } = {}) {
  const bySession = new Map();
  for (const r of records) {
    if (!r || typeof r.s !== 'string' || !!r.z !== test) continue;
    if (!bySession.has(r.s)) bySession.set(r.s, []);
    bySession.get(r.s).push(r);
  }
  return [...bySession.values()].map(toVisit).filter((v) => v && (!build || v.build === build) && (!platform || v.platform === platform) && !skip.includes(v.device));
}

// New devices whose next day is over, and how many of them came back on it.
export function nextDay(all, today) {
  const fresh = all.filter((v) => v.visit === 1 && dayAfter(v.day) < today);
  const seen = new Set(all.map((v) => `${v.device} ${v.day}`));
  const back = fresh.filter((f) => seen.has(`${f.device} ${dayAfter(f.day)}`));
  return { back: back.length, of: fresh.length };
}

const count = (list) => [...list.reduce((m, x) => m.set(x, (m.get(x) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1]);
const share = (k, n) => {
  if (!n) return '-';
  const [lo, hi] = range(k, n);
  return `${Math.round((100 * k) / n)} % (${k} of ${n}, likely ${Math.round(lo * 100)}-${Math.round(hi * 100)} %)`;
};
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;

export function reportLines(all, today) {
  if (!all.length) return ['No visits in this period.'];
  const lines = [];
  for (const [name, group] of [['DESKTOP', all.filter((v) => !v.mobile)], ['MOBILE', all.filter((v) => v.mobile)]]) {
    if (!group.length) continue;
    const fresh = group.filter((v) => v.visit === 1);
    const n = fresh.length;
    const of = (f) => share(fresh.filter(f).length, n);
    const back = nextDay(group, today);
    const alts = (flight) => fresh.flatMap((v) => v.results.filter((r) => r.flight === flight).map((r) => r.alt));
    lines.push(
      `\n== ${name}: ${group.length} visits, ${n} new players`,
      `  time played       average ${clock(mean(group.map((v) => v.played)))}, median ${clock(median(group.map((v) => v.played)))}`,
      `  came back next day ${share(back.back, back.of)}`,
      '  New players:',
      `    game loaded     ${of((v) => v.loaded)}, after ${median(fresh.filter((v) => v.loadTime !== null).map((v) => v.loadTime))} s (median)`,
      `    launched        ${of((v) => v.launched)}`,
      ...MINUTES.map((m) => `    played ${String(m).padStart(2)} min   ${of((v) => v.played >= m * 60)}`),
      ...FLIGHTS.map((f) => `    flight ${String(f).padStart(2)}       ${of((v) => v.flights >= f)}${alts(f).length ? `, median ${median(alts(f))} m high` : ''}`),
      ...LAYERS.slice(1).map((L) => `    ${L.name.padEnd(15)} ${of((v) => v.results.some((r) => r.alt >= L.from))}`),
      '    left:',
      ...count(fresh.map((v) => v.left)).slice(0, TOP).map(([step, k]) => `      ${String(k).padStart(4)}x ${step}`),
      `  took the overnight launcher: ${group.filter((v) => v.built).length} visits`,
    );
    const fps = group.map((v) => v.fps).filter((x) => x !== null);
    if (fps.length) lines.push(`  frames per second median ${median(fps)}, under 25: ${share(fps.filter((x) => x < 25).length, fps.length)}`);
    const errors = count(group.flatMap((v) => v.errors));
    lines.push(`  errors in ${group.filter((v) => v.errors.length).length} visits`, ...errors.slice(0, TOP).map(([e, k]) => `      ${k}x ${e}`));
  }
  return lines;
}

async function readDay(day) {
  // `day` always comes from dayOf(), so the command line is safe.
  const { stdout } = await promisify(execFile)(`firebase database:get ${PATH}/${day} --project ${PROJECT}`, {
    shell: true, maxBuffer: 512 * 1024 * 1024, env: { ...process.env, MSYS_NO_PATHCONV: '1' },
  });
  return Object.values(JSON.parse(stdout.trim() || 'null') || {});
}

export async function twice(read, day, wait = RETRY_MS) {
  try { return await read(day); } catch {
    await new Promise((r) => setTimeout(r, wait));
    return read(day);
  }
}

async function main() {
  const args = process.argv.slice(2);
  const option = (name) => (args.find((a) => a.startsWith(`--${name}=`)) || '').slice(name.length + 3);
  const days = Math.max(1, Number(args.find((a) => /^\d+$/.test(a)) || 7));
  const now = Date.now();
  const list = Array.from({ length: days }, (_, i) => dayOf(now - (days - 1 - i) * DAY_MS));
  const perDay = [];
  const failed = [];
  const queue = [...list];
  const work = async () => {
    for (let day = queue.shift(); day; day = queue.shift()) {
      try { perDay.push(await twice(readDay, day)); } catch (err) { failed.push(`${day}: ${String(err.stderr || err.message).trim().split('\n').at(-1)}`); }
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  const all = visits(perDay.flat(), { test: args.includes('--test'), build: option('build'), platform: option('platform'), skip: [...OUR_DEVICES, ...option('skip').split(',').filter(Boolean)] });
  console.log(`Play stats ${list[0]} to ${list.at(-1)} (UTC days)${args.includes('--test') ? ', OUR OWN TESTS' : ''}`);
  console.log(`builds: ${count(all.map((v) => v.build)).map(([b, k]) => `${b} ${k}x`).join(', ') || '-'}   portals: ${count(all.map((v) => v.platform)).map(([p, k]) => `${p} ${k}x`).join(', ') || '-'}`);
  console.log(reportLines(all, dayOf(now)).join('\n'));
  if (failed.length) { console.error(`\nCOULD NOT READ:\n${failed.join('\n')}`); process.exitCode = 1; }
}

if (process.argv[1] && process.argv[1].endsWith('stats-report.mjs')) main();
