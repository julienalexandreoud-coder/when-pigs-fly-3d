// Shop pictures: the real 3D models photographed with the game's own renderer,
// so the shop shows exactly what will be on Pip in the next flight.

import { THREE, Builder, G, mat } from './kit.js';
import { createPig } from './pig3d.js';
import { launcherFor } from './farm3d.js';
import { skinById } from '../upgrades.js';

const SIZE = 192;
const smooth = { flat: false };
let studio = null;
const shots = new Map();

function magnetModel() {
  const b = new Builder();
  b.add(G.torus(0.3, Math.PI, 28), '#e63946', mat(0, 0.15, 0, 0, 0, 0, [1, 1, 1]), smooth);
  for (const s of [1, -1]) {
    b.add(G.cyl(0.3, 0.3, 20), '#e63946', mat(s, -0.2, 0, 0, 0, 0, [1, 0.7, 1]), smooth);
    b.add(G.cyl(0.31, 0.31, 20), '#eef1f4', mat(s, -0.75, 0, 0, 0, 0, [1, 0.45, 1]), smooth);
  }
  for (const [x, y] of [[-0.35, -1.25], [0.4, -1.4], [0, -0.75]]) b.add(G.cyl(0.28, 0.28, 20), '#ffd23f', mat(x, y, 0.2, 1.2, 0, 0.4, [1, 0.12, 1]), smooth);
  return b.mesh();
}

function tankModel() {
  const b = new Builder();
  b.add(G.cyl(0.8, 0.8, 28), '#e63946', mat(0, 0, 0, 0, 0, 0, [1, 1.9, 1]), smooth);
  b.add(G.sphere(24, 12), '#e63946', mat(0, 0.95, 0, 0, 0, 0, [0.8, 0.35, 0.8]), smooth);
  b.add(G.sphere(24, 12), '#b52a36', mat(0, -0.95, 0, 0, 0, 0, [0.8, 0.3, 0.8]), smooth);
  for (const y of [0.55, -0.55]) b.add(G.cyl(0.83, 0.83, 28), '#ffd166', mat(0, y, 0, 0, 0, 0, [1, 0.16, 1]), smooth);
  b.add(G.cyl(0.22, 0.26, 16), '#495057', mat(0, 1.38, 0, 0, 0, 0, [1, 0.3, 1]), smooth);
  return b.mesh();
}

function bankModel() {
  const b = new Builder();
  b.add(G.cyl(0.55, 0.55, 28), '#ffd23f', mat(0, 0, 0, Math.PI / 2, 0, 0.1, [1, 0.16, 1]), smooth);
  b.add(G.cyl(0.4, 0.4, 28), '#ffe98a', mat(0, 0, 0, Math.PI / 2, 0, 0.1, [1, 0.2, 1]), smooth);
  return b.mesh();
}

export function initIcons(gl) {
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#f2f8ff', '#b9a7a0', 2));
  const sun = new THREE.DirectionalLight('#fff3dc', 2.3);
  sun.position.set(0.35, 0.85, 0.6);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(20, 1, 0.1, 100);
  const target = new THREE.WebGLRenderTarget(SIZE, SIZE, { samples: 4 });
  studio = { gl, scene, camera, target, pig: null };
}

function pig(update, { x = 0, y = 0, k = 1, yaw = 0, roll = 0.12 } = {}) {
  if (!studio.pig) studio.pig = createPig();
  const p = studio.pig;
  p.root.position.set(x, y, 0);
  p.root.scale.setScalar(k);
  p.root.rotation.set(0, yaw, roll);
  p.update({ skin: skinById('pink'), tiers: {}, face: 'happy', t: 0.6, flap: 0.5, ...update });
  return p.root;
}

function launcher(level) {
  const g = new THREE.Group();
  const l = launcherFor(level);
  l.userData.animate(0.5, 0);
  g.add(l);
  const big = level >= 3;
  g.position.set(big ? 2 : -0.4, big ? -1.9 : -2.2, 0);
  const holder = new THREE.Group();
  holder.add(g);
  holder.rotation.y = -0.5;
  holder.scale.setScalar(big ? 0.5 : 0.62);
  return holder;
}

// What stands in front of the camera for each kind of picture.
const SCENES = {
  launcher: (lv) => [launcher(lv)],
  wings: (lv) => [pig({ tiers: { wings: lv } }, { x: 0.35, k: 0.82, yaw: 0.25 })],
  rocket: (lv) => [pig({ tiers: { rocket: lv }, face: 'determined', boosting: true }, { x: 0.2, y: -0.15, k: 0.95, yaw: 0.15 })],
  helmet: (lv) => [pig({ tiers: { helmet: lv } }, { x: -0.45, y: -0.25, k: 1.15 })],
  belly: () => [pig({ squash: 0.35, face: 'happy' }, { k: 1.05, roll: 0 })],
  tank: () => { const m = tankModel(); m.rotation.set(0.25, 0, -0.18); return [m]; },
  magnet: () => { const m = magnetModel(); m.position.y = 0.25; m.rotation.set(0.1, 0.45, -0.15); return [m]; },
  bank: () => { const c = bankModel(); c.position.set(0.2, 1.3, 0.3); return [pig({ skin: skinById('golden') }, { y: -0.35, k: 0.92 }), c]; },
};

const toSrgb = Uint8ClampedArray.from({ length: 256 }, (_, i) => {
  const v = i / 255;
  return Math.round((v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055) * 255);
});

function photograph(key, objects) {
  const hit = shots.get(key);
  if (hit) return hit;
  const { gl, scene, camera, target } = studio;
  const added = objects();
  camera.position.set(0, 0.35, 11.5);
  camera.lookAt(0, 0, 0);
  const color = gl.getClearColor(new THREE.Color());
  const alpha = gl.getClearAlpha();
  const px = new Uint8Array(SIZE * SIZE * 4);
  try {
    scene.add(...added);
    gl.setRenderTarget(target);
    gl.setClearColor('#e9f7ff', 1);
    gl.clear();
    gl.render(scene, camera);
    gl.readRenderTargetPixels(target, 0, 0, SIZE, SIZE, px);
  } finally {
    // The game draws with the same renderer: always hand it back as it was.
    gl.setRenderTarget(null);
    gl.setClearColor(color, alpha);
    scene.remove(...added);
  }
  const cv = document.createElement('canvas');
  cv.width = SIZE;
  cv.height = SIZE;
  const img = new ImageData(SIZE, SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const from = ((SIZE - 1 - y) * SIZE + x) * 4;
      const to = (y * SIZE + x) * 4;
      for (let c = 0; c < 3; c++) img.data[to + c] = toSrgb[px[from + c]];
      img.data[to + 3] = 255;
    }
  }
  cv.getContext('2d').putImageData(img, 0, 0);
  shots.set(key, cv);
  return cv;
}

function paste(canvas, shot) {
  const g = canvas.getContext('2d');
  const s = Math.max(canvas.width, canvas.height);
  g.imageSmoothingQuality = 'high';
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.drawImage(shot, (canvas.width - s) / 2, (canvas.height - s) / 2, s, s);
}

// New pictures are taken one at a time with a pause between them: the first
// one of each kind compiles shaders, which takes a slow phone a moment. The
// card is on screen and its buttons work meanwhile.
const PAUSE_MS = 40;
let queue = [];
let timer = 0;

function takeNext() {
  timer = 0;
  // Tiles of a screen that was redrawn or closed since need no picture.
  queue = queue.filter((job) => job.canvas.isConnected);
  const [job, ...rest] = queue;
  if (!job) return;
  queue = rest;
  // A missing picture must never break the shop: the tile just stays plain.
  try {
    paste(job.canvas, photograph(job.key, job.objects));
  } catch (err) {
    console.warn(`[icons] ${job.key} failed`, err);
  }
  if (queue.length) timer = setTimeout(takeNext, PAUSE_MS);
}

function show(canvas, key, objects) {
  if (!studio) return;
  const hit = shots.get(key);
  if (hit) {
    paste(canvas, hit);
    return;
  }
  queue = [...queue, { canvas, key, objects }];
  if (!timer) timer = setTimeout(takeNext, PAUSE_MS);
}

// Draws the picture of an upgrade at `level` (the level it would become).
export function upgradeIcon(canvas, id, level) {
  const make = SCENES[id];
  if (make) show(canvas, make.length ? `${id}|${level}` : id, () => make(level));
}

export function skinIcon(canvas, skin, tiers) {
  show(canvas, `skin|${skin.id}|${tiers.wings || 0}`, () => [pig({ skin, tiers: { wings: tiers.wings } }, { x: 0.25, k: 0.9, yaw: 0.05 })]);
}
