// Renders tools/cover-final.html to the three store covers with headless Edge.
// Usage: node tools/cover-final.mjs [out folder=covers/v3] [query, e.g. yaw=-0.5]
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const OUT = process.argv[2] || 'covers/v3';
const QUERY = process.argv[3] ? `&${process.argv[3]}` : '';
const EDGE = process.env.BROWSER_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const SIZES = [['landscape', 1920, 1080], ['portrait', 800, 1200], ['square', 800, 800]];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const WAIT_MS = 60_000;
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
const edge = spawn(EDGE, ['--headless=new', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--hide-scrollbars', `--remote-debugging-port=${port}`,
  `--user-data-dir=${mkdtempSync(join(tmpdir(), 'wpf-cover-'))}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
try {
  let page;
  for (let i = 0; i < 120 && !page; i++) {
    await sleep(250);
    try { page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page'); } catch { /* not up yet */ }
  }
  if (!page) throw new Error('the browser did not start');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; });
  let id = 0;
  const waiting = new Map();
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id) { waiting.get(d.id)?.(d); waiting.delete(d.id); }
    if (d.method === 'Runtime.exceptionThrown') console.error(d.params.exceptionDetails.exception?.description);
  };
  const send = (method, params = {}) => new Promise((r) => { id += 1; waiting.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  await send('Page.enable');
  await send('Runtime.enable');
  mkdirSync(join(ROOT, OUT), { recursive: true });
  for (const [name, w, h] of SIZES) {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/tools/cover-final.html?w=${w}&h=${h}${QUERY}` });
    const end = Date.now() + WAIT_MS;
    for (;;) {
      const r = await send('Runtime.evaluate', { expression: 'document.title' });
      if (r.result?.result?.value === 'ready') break;
      if (Date.now() > end) throw new Error(`${name} was not ready in time`);
      await sleep(200);
    }
    await sleep(300);
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    const file = join(OUT, `cover-${name}-${w}x${h}.png`);
    writeFileSync(join(ROOT, file), Buffer.from(shot.result.data, 'base64'));
    console.log(file);
  }
} finally {
  edge.kill();
  server.close();
}
process.exit(0);
