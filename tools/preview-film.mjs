// Preview videos for the store, filmed picture by picture from the real game,
// so a busy computer cannot make them stumble. Shots are data below; the
// first half second is the cover (portal rule).
// Usage: node tools/preview-film.mjs landscape|portrait [out.mp4]
// Needs ffmpeg: FFMPEG_PATH, or C:/Microsaas/_tools/ffmpeg.exe.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const EDGE = process.env.BROWSER_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const FFMPEG = process.env.FFMPEG_PATH || 'C:/Microsaas/_tools/ffmpeg.exe';
const FPS = 30;
const COVER_S = 0.5;
const FORMATS = {
  landscape: { w: 1920, h: 1080, cover: 'cover-landscape-1920x1080.png' },
  portrait: { w: 1080, h: 1620, cover: 'cover-portrait-800x1200.png' },
};
const name = process.argv[2] || 'landscape';
const F = FORMATS[name];
if (!F) throw new Error('landscape or portrait');
const OUT = process.argv[3] || `videos/v3/preview-${name}.mp4`;

// save: patch for the save; tiers: gear; skip: seconds played off the record;
// place: put Pip somewhere (the way there is the player's); hold: when the
// button is down, as [from, to] in seconds; zoom: how much closer than in play.
const GEAR = {
  start: { launcher: 0, wings: 0, rocket: 0, tank: 0, helmet: 0, belly: 0, magnet: 1 },
  second: { launcher: 1, wings: 1, rocket: 1, tank: 0, helmet: 0, belly: 0, magnet: 1 },
  space: { launcher: 7, wings: 6, rocket: 6, tank: 6, helmet: 4, belly: 4, magnet: 3 },
};
const SHOTS = [
  { id: 'mega blast', flights: 1, tiers: GEAR.second, ready: 0.4, seconds: 5.5, hold: [[0.6, 9]], zoom: 1.95 },
  { id: 'cannon', flights: 6, tiers: { ...GEAR.second, launcher: 3, wings: 2, rocket: 2 }, ready: 0.5, seconds: 3, hold: [[0.4, 9]], zoom: 1.95 },
  { id: 'space', flights: 16, tiers: GEAR.space, place: { x: 9000, y: 7600, vx: 130, vy: 130 }, skip: 1.8, seconds: 1.9, hold: [[0, 9]], zoom: 1.95 },
  { id: 'moon', flights: 18, tiers: GEAR.space, place: { x: 9000, y: 9880, vx: 90, vy: 100 }, skip: 0, seconds: 4.8, hold: [[0, 9]], zoom: 1.5 },
];

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const server = createServer(async (req, res) => {
  const file = normalize(join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
  try {
    if (!file.startsWith(ROOT + sep)) throw new Error('outside');
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = 9400 + Math.floor(Math.random() * 400);
const edge = spawn(EDGE, ['--headless=new', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', `--remote-debugging-port=${port}`,
  `--user-data-dir=${mkdtempSync(join(tmpdir(), 'wpf-film-'))}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });

// Runs in the page: the game's own clock is stopped, every picture is one step.
const inPage = (w, h, cover) => `(async () => {
  window.requestAnimationFrame = () => 0;
  let seed = 7;
  Math.random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const out = document.createElement('canvas');
  out.width = ${w}; out.height = ${h};
  const g = out.getContext('2d');
  g.imageSmoothingQuality = 'high';
  const cover = new Image();
  cover.src = '/covers/v3/${cover}';
  await cover.decode();
  const key = (down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code: 'KeyD', key: 'd', bubbles: true }));
  let held = false;
  let shot = null;
  let t = 0;
  let launched = false;
  let at = null;
  const picture = () => out.toDataURL('image/jpeg', 0.95).split(',')[1];
  function hold(time) {
    const want = shot.hold.some(([a, b]) => time >= a && time < b);
    if (want !== held) { key(want); held = want; }
  }
  function step() {
    for (let i = 0; i < 2; i++) wpf.frame(1 / 60);
  }
  function compose() {
    const S = wpf.state;
    const gl = document.getElementById('game');
    const fx = document.getElementById('fx-overlay');
    const f = S.flight;
    const flying = f && S.mode !== 'ready' && S.mode !== 'moon';
    const zoom = flying ? shot.zoom : 1.12;
    // Where Pip is, as a share of the picture; he stays a little above the middle.
    const px = flying ? 0.5 + ((f.x - S.cam.x) * S.cam.z) / innerWidth : 0.5;
    const py = flying ? 0.5 - ((f.y - S.cam.y) * S.cam.z) / innerHeight : 0.5;
    const s = 1 / zoom;
    const want = [px + (flying ? 0.1 * s : 0) - s / 2, py + (flying ? 0.06 * s : 0) - s / 2].map((v) => Math.max(0, Math.min(1 - s, v)));
    at = at ? at.map((v, i) => v + (want[i] - v) * 0.25) : want;
    for (const c of [gl, fx]) g.drawImage(c, at[0] * c.width, at[1] * c.height, s * c.width, s * c.height, 0, 0, ${w}, ${h});
  }
  window.film = {
    cover() { g.drawImage(cover, 0, 0, ${w}, ${h}); return picture(); },
    begin(next) {
      shot = next; t = 0; launched = false; at = null;
      if (held) { key(false); held = false; }
      wpf.set({ flights: shot.flights, tips: ['launch', 'hold', 'boost', 'skip'], daily: wpf.save.daily, best: { ...wpf.save.best, alt: 0 } });
      wpf.tiers(shot.tiers);
      for (const id of ['daily', 'built']) document.getElementById(id)?.classList.add('hidden');
      if (shot.place) {
        wpf.launch(); launched = true;
        const f = wpf.state.flight;
        Object.assign(f, shot.place, { fuel: f.fuelMax });
        // The camera and the sky need a moment to arrive.
        for (let i = 0; i < 40; i++) { Object.assign(f, shot.place, { fuel: f.fuelMax }); wpf.frame(1 / 60); }
        hold(0);
        for (let k = 0; k < shot.skip * 60; k++) wpf.frame(1 / 60);
      } else for (let i = 0; i < 90; i++) wpf.frame(1 / 60);
      return JSON.stringify({ mode: wpf.state.mode });
    },
    next() {
      if (!launched && t >= shot.ready) {
        wpf.state.meterT = 0.93; // near the green
        wpf.launch(); launched = true;
      }
      if (launched) hold(t - (shot.ready || 0));
      step();
      t += 1 / ${FPS};
      compose();
      return picture();
    },
    where() { const f = wpf.state.flight; return f ? wpf.state.mode + ' ' + Math.round(f.y) + ' m' : wpf.state.mode; },
  };
  return 'ok';
})()`;

try {
  let page;
  for (let i = 0; i < 120 && !page; i++) {
    await sleep(250);
    try { page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((x) => x.type === 'page'); } catch { /* not up yet */ }
  }
  if (!page) throw new Error('the browser did not start');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; });
  let id = 0;
  const waiting = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { waiting.get(d.id)?.(d); waiting.delete(d.id); } };
  const send = (method, params = {}) => new Promise((r) => { id += 1; waiting.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  const run = async (expression) => {
    const { result } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  };
  await send('Page.enable');
  // Double pixels: the shots are cut closer than in play and stay sharp.
  await send('Emulation.setDeviceMetricsOverride', { width: F.w, height: F.h, deviceScaleFactor: 2, mobile: false });
  await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/index.html?debug&sandbox&nopause` });
  for (let i = 0; !(await run('Boolean(window.wpf)').catch(() => false)); i++) { if (i > 150) throw new Error('the game did not load'); await sleep(200); }
  await sleep(800);
  await run(inPage(F.w, F.h, F.cover));

  const ff = spawn(FFMPEG, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'medium',
    '-b:v', '4000k', '-maxrate', '6500k', '-bufsize', '8000k', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-movflags', '+faststart', join(ROOT, OUT)], { stdio: ['pipe', 'inherit', 'inherit'] });
  const write = async (data) => { if (!ff.stdin.write(Buffer.from(data, 'base64'))) await once(ff.stdin, 'drain'); };
  const cover = await run('film.cover()');
  for (let i = 0; i < COVER_S * FPS; i++) await write(cover);
  for (const shot of SHOTS) {
    await run(`film.begin(${JSON.stringify(shot)})`);
    for (let i = 0; i < shot.seconds * FPS; i++) await write(await run('film.next()'));
    console.log(`${shot.id}: ends ${await run('film.where()')}`);
  }
  ff.stdin.end();
  const [code] = await once(ff, 'close');
  if (code) throw new Error(`ffmpeg ended with ${code}`);
  console.log(OUT);
} finally {
  edge.kill();
  server.close();
}
process.exit(0);
