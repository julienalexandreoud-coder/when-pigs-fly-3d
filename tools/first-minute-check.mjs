// Plays the first two flights of a new player in the real game (headless Edge, real
// clicks or touches) and checks the way from flight 1 into flight 2.
// Usage: node tools/first-minute-check.mjs [outDir]   (about 40 s, four window shapes side by side)
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const OUT = process.argv[2] || join(tmpdir(), 'wpf-first-minute');
const PORT = 8790 + Math.floor(Math.random() * 90);
const EDGE = process.env.EDGE || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const SHAPES = [
  { name: 'desktop', w: 1000, h: 560, touch: false },
  { name: 'phone', w: 390, h: 780, touch: true },
  { name: 'phone-wide', w: 780, h: 360, touch: true },
  { name: 'phone-small', w: 360, h: 560, touch: true },
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(OUT, { recursive: true });

async function open({ w, h, touch }, k) {
  const port = PORT + 1000 + k;
  const edge = spawn(EDGE, [
    '--headless=new', `--remote-debugging-port=${port}`, `--window-size=${w},${h}`, '--hide-scrollbars', '--mute-audio',
    '--use-angle=d3d11', '--enable-webgl', '--ignore-gpu-blocklist', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'wpf-fm-'))}`, 'about:blank',
  ], { stdio: 'ignore' });
  let page = null;
  for (let i = 0; i < 60 && !page; i++) {
    try { page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page'); } catch { /* not up yet */ }
    if (!page) await sleep(250);
  }
  if (!page) { edge.kill(); throw new Error('Edge did not start'); }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  const waiting = new Map();
  const errors = [];
  let id = 0;
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value || a.description).join(' '));
    if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); }
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    id += 1;
    waiting.set(id, (m) => (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result)));
    ws.send(JSON.stringify({ id, method, params }));
  });
  const js = async (code) => {
    const r = await send('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const press = (x, y) => (touch ? send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    : send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 }));
  const release = (x, y) => (touch ? send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    : send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 }));
  const shot = async (file) => writeFileSync(join(OUT, file), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: touch });
  if (touch) await send('Emulation.setTouchEmulationEnabled', { enabled: true });
  return { send, js, press, release, shot, errors, close() { ws.close(); edge.kill(); } };
}

const VISIBLE = (id) => `!document.getElementById('${id}').classList.contains('hidden')`;
// Every part of the launch screen that is shown must be inside the window, and the gear must not lie on another part.
const LAYOUT = `(() => {
  const box = (id) => { const r = document.getElementById(id).getBoundingClientRect(); return { id, l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width }; };
  const list = ['game-logo', 'moon-goal', 'refit', 'btn-launch', 'meter'].map(box).filter((b) => b.w > 0);
  const bad = list.filter((b) => b.l < -1 || b.t < -1 || b.r > innerWidth + 1 || b.b > innerHeight + 1).map((b) => b.id + ' outside');
  const g = list.find((b) => b.id === 'refit');
  for (const b of list) if (g && b !== g && b.l < g.r && g.l < b.r && b.t < g.b && g.t < b.b) bad.push('refit on ' + b.id);
  return bad;
})()`;

async function play(shape, k) {
  const p = await open(shape, k);
  const problems = [];
  const check = (ok, text) => { if (!ok) problems.push(text); };
  const until = async (code, seconds, what) => {
    for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(60)) if (await p.js(code)) return true;
    problems.push(`never: ${what}`);
    return false;
  };
  const centre = (id) => p.js(`(() => { const r = document.getElementById('${id}').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
  const click = async (id) => { const [x, y] = await centre(id); await p.press(x, y); await p.release(x, y); };
  const [x, y] = [shape.w / 2, shape.h / 2];
  try {
    await p.send('Page.navigate', { url: `http://localhost:${PORT}/?debug&sandbox&nopause` });
    await until(`!!window.wpf && ${VISIBLE('ready')}`, 20, 'launch screen');
    check(!(await p.js(VISIBLE('refit'))), 'new gear shown before the first flight');
    await click('btn-launch');
    await until(`wpf.state.mode === 'flying'`, 3, 'flight 1');
    // Hold until the landing and beyond: a held finger must not start flight 2.
    await sleep(1800);
    await p.press(x, y);
    await until(`wpf.state.mode === 'landed'`, 40, 'landing 1');
    const landed = Date.now();
    // Clicks on Pip and on the button in the very first frame of the launch screen: the last clicks of
    // flight 1, not a launch. Done inside the page, so a busy computer cannot make them late.
    await p.js(`window.early = null; (function watch() {
      if (wpf.state.mode === 'landed') return void requestAnimationFrame(watch);
      const lock = wpf.state.launchLock;
      document.getElementById('game').dispatchEvent(new PointerEvent('pointerdown', { pointerId: 99, bubbles: true }));
      document.getElementById('game').dispatchEvent(new PointerEvent('pointerup', { pointerId: 99, bubbles: true }));
      document.getElementById('btn-launch').click();
      window.early = { lock, mode: wpf.state.mode };
    })(); 0`);
    await until(`wpf.state.mode !== 'landed'`, 5, 'end of the landing');
    const mode = await p.js('wpf.state.mode');
    const waited = (Date.now() - landed) / 1000;
    check(mode === 'ready', `after flight 1 the game is in "${mode}", not on the launch screen`);
    check(!(await p.js(VISIBLE('results'))), 'results card shown after flight 1');
    await p.release(x, y);
    await until('!!window.early', 2, 'the early clicks');
    const early = await p.js('window.early');
    check(early && early.lock > 0 && early.mode === 'ready', `early clicks: ${JSON.stringify(early)}`);
    await p.shot(`${shape.name}-1-start.png`);
    await sleep(1700);
    check((await p.js('wpf.state.mode')) === 'ready', 'flight 2 started by itself');
    check(await p.js(VISIBLE('refit')), 'the new gear is not shown');
    const bad = await p.js(LAYOUT);
    check(!bad.length, bad.join(', '));
    await p.shot(`${shape.name}-2-gear.png`);
    const gear = await p.js('JSON.stringify(wpf.save.upgrades)');
    for (const id of ['launcher', 'wings', 'rocket']) check(JSON.parse(gear)[id] === 1, `${id} not bought`);
    await click('btn-launch');
    await until(`wpf.state.mode === 'flying'`, 2, 'flight 2');
    await sleep(600);
    await p.shot(`${shape.name}-3-flight2.png`);
    // Skip ahead: the rest of flight 2 is the same code as ever.
    await p.js(`for (let i = 0; i < 60 * 120 && wpf.state.mode === 'flying'; i++) wpf.step(1 / 60); 0`);
    await until(VISIBLE('results'), 6, 'results card after flight 2');
    check((await p.js('wpf.save.flights')) === 2, 'flight count is not 2');
    await sleep(900);
    await p.shot(`${shape.name}-4-card2.png`);
    await click('btn-again');
    await until(`wpf.state.mode === 'ready'`, 2, 'launch screen 3');
    check(!(await p.js(VISIBLE('refit'))), 'new gear still shown before flight 3');
    for (const e of p.errors) problems.push(`error: ${e}`);
    return { name: shape.name, waited, problems };
  } finally {
    p.close();
  }
}

const server = spawn(process.execPath, [new URL('./serve.mjs', import.meta.url).pathname.replace(/^\/(\w:)/, '$1'), String(PORT)], { stdio: 'ignore' });
try {
  await sleep(500);
  const all = await Promise.all(SHAPES.map(play));
  for (const r of all) console.log(`${r.problems.length ? 'FAIL' : 'ok  '} ${r.name.padEnd(11)} landing to launch screen ${r.waited.toFixed(1)} s${r.problems.map((t) => `\n     - ${t}`).join('')}`);
  console.log(`pictures: ${OUT}`);
  if (all.some((r) => r.problems.length)) process.exitCode = 1;
} finally {
  server.kill();
}
