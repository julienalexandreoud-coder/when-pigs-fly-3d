// Launch site: barn, silo, windmill, fences, the farmer, a sign and the
// launcher (which changes model with the Launcher upgrade tier).

import { THREE, Builder, G, mat, vertexToon } from './kit.js';
import { paintedPart, toyMaterial } from './sculpted.js';
import { mirrored } from './gear3d.js';
import { HILL, LAUNCH_ANGLE } from '../config.js';

const DIR = new THREE.Vector3(Math.cos(LAUNCH_ANGLE), Math.sin(LAUNCH_ANGLE), 0);
const SEAT = new THREE.Vector3(0, 3, 0);

function barn(b) {
  const x = -25;
  const z = -13;
  b.add(G.box(), '#d64045', mat(x, 4, z, 0, 0, 0, [11, 8, 9]));
  b.add(G.box(), '#d64045', mat(x, 8, z, Math.PI / 4, 0, 0, [11, 6.3, 6.3]));
  for (const s of [1, -1]) b.add(G.box(), '#6b2b2b', mat(x, 10.35, z + 2.35 * s, s * Math.PI / 4, 0, 0, [11.8, 0.35, 6.9]));
  b.add(G.box(), '#ffffff', mat(x + 5.55, 2.6, z, 0, 0, 0, [0.12, 5.2, 4.6]));
  b.add(G.box(), '#b8323a', mat(x + 5.6, 2.6, z, 0, 0, 0, [0.12, 4.6, 4]));
  b.add(G.box(), '#ffffff', mat(x + 5.66, 2.6, z, Math.atan2(4.6, 4), 0, 0, [0.1, 6, 0.3]));
  b.add(G.box(), '#ffffff', mat(x + 5.66, 2.6, z, -Math.atan2(4.6, 4), 0, 0, [0.1, 6, 0.3]));
  b.add(G.box(), '#ffffff', mat(x + 5.6, 7.4, z, 0, 0, 0, [0.12, 1.6, 1.6]));
  b.add(G.box(), '#3a2230', mat(x + 5.65, 7.4, z, 0, 0, 0, [0.12, 1.2, 1.2]));
  b.add(G.box(), '#ffffff', mat(x, 8.05, z, 0, 0, 0, [11.2, 0.25, 9.2]));
  // silo
  b.add(G.cyl(2.3, 2.3, 16), '#a9c4d6', mat(-36, 7, -17, 0, 0, 0, [1, 14, 1]));
  b.add(G.sphere(16, 8), '#e63946', mat(-36, 14, -17, 0, 0, 0, [2.4, 1.8, 2.4]));
  for (const y of [3, 7, 11]) b.add(G.cyl(2.36, 2.36, 16), '#7d9bb0', mat(-36, y, -17, 0, 0, 0, [1, 0.25, 1]));
  // hay bales and a cart near the barn
  for (const [hx, hz] of [[-17, -8], [-15.4, -9], [-16.4, -6.8]]) b.add(G.cyl(0.9, 0.9, 12), '#f2c14e', mat(hx, 0.9, hz, Math.PI / 2, 0.3, 0, [1, 1.6, 1]));
  // fences along the plateau
  for (let k = 0; k < 12; k++) b.add(G.box(), '#b07d4f', mat(-46 + k * 3, 0.7, -5.5, 0, 0, 0, [0.22, 1.4, 0.22]));
  for (const hy of [0.55, 1.05]) b.add(G.box(), '#c8925e', mat(-29.5, hy, -5.5, 0, 0, 0, [33, 0.16, 0.1]));
  // chickens
  for (const [cx, cz, r] of [[-12, -3, 0.2], [-10.5, -4, 1.8], [-19, -2.5, 3]]) {
    b.add(G.sphere(8, 6), '#ffffff', mat(cx, 0.45, cz, 0, r, 0, [0.45, 0.4, 0.35]));
    b.add(G.sphere(6, 4), '#ffffff', mat(cx + Math.cos(r) * 0.35, 0.8, cz - Math.sin(r) * 0.35, 0, 0, 0, 0.22));
    b.add(G.cone(4), '#e63946', mat(cx + Math.cos(r) * 0.35, 1.03, cz - Math.sin(r) * 0.35, 0, 0, 0, [0.08, 0.14, 0.08]));
    b.add(G.cone(4), '#ffb703', mat(cx + Math.cos(r) * 0.58, 0.8, cz - Math.sin(r) * 0.58, 0, -r, -Math.PI / 2, [0.06, 0.14, 0.06]));
  }
  // sign: posts and a board (text is a separate textured plane)
  b.add(G.box(), '#8d5a35', mat(-9.8, 1, 2, 0, 0, 0, [0.25, 2, 0.25]));
  b.add(G.box(), '#8d5a35', mat(-7.2, 1, 2, 0, 0, 0, [0.25, 2, 0.25]));
  b.add(G.box(), '#c8925e', mat(-8.5, 2.1, 2, 0, 0, 0, [3.6, 1.4, 0.18]));
}

// Painted board text: big line, small line.
function boardText(big, small, w, h, smallSize = 18) {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 100;
  const g = cv.getContext('2d');
  g.fillStyle = '#c8925e';
  g.fillRect(0, 0, 256, 100);
  g.fillStyle = '#3a2230';
  g.font = `900 ${big.length > 8 ? 32 : 38}px "Trebuchet MS", system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(big, 128, 42);
  g.font = `800 ${smallSize}px "Trebuchet MS", system-ui, sans-serif`;
  g.fillText(small, 128, 78);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }));
}

function signText() {
  const m = boardText('MOON ➜', '384,400 km', 3.4, 1.3);
  m.position.set(-8.5, 2.1, 2.1);
  return m;
}

// Beside the launcher; phones held upright see less to the side.
const SITE_AT = { wide: [5.6, HILL, -7], tall: [2.9, HILL, -9.5] };
const SITE = {
  cloth: '#3f8fd6', patch: '#ffd23f', rope: '#f3e2bd', pole: '#b9804c', board: '#d9a868',
};
// The farmer's overnight build: something big under a cloth inside a scaffold,
// with a sign that says when to come back (js/overnight.js). Modelled in
// Blender (tools/blender/props.py).
function buildingSite() {
  const grp = new THREE.Group();
  const cloth = toyMaterial({ rim: 0.3, roughness: 0.9 });
  for (const n of ['cloth', 'scaffold']) {
    const m = new THREE.Mesh(paintedPart(n, SITE), cloth);
    m.castShadow = true;
    m.receiveShadow = true;
    grp.add(m);
  }
  const text = boardText('READY', 'TOMORROW!', 2.7, 1.05, 32);
  text.position.set(0, 1.35, 2.72);
  const board = new THREE.Mesh(new THREE.CapsuleGeometry(0.62, 1.75, 6, 18), plain('#c8925e', 0.8));
  board.rotation.z = Math.PI / 2;
  board.scale.z = 0.1;
  board.position.set(0, 1.35, 2.63);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.5, 12), DARK_WOOD);
  post.position.set(0, 0.6, 2.55);
  grp.add(board, text, post);
  grp.rotation.y = -0.15;
  grp.scale.setScalar(0.85);
  return grp;
}

function windmill() {
  const grp = new THREE.Group();
  const b = new Builder();
  b.add(G.cyl(1.2, 2.2, 8), '#f1e3c8', mat(0, 6, 0, 0, 0, 0, [1, 12, 1]));
  b.add(G.cone(8), '#8d5a35', mat(0, 13.2, 0, 0, 0, 0, [1.7, 2.4, 1.7]));
  b.add(G.box(), '#8d5a35', mat(0, 1.2, 2.1, 0, 0, 0, [1.2, 2.2, 0.2]));
  grp.add(b.mesh());
  const blades = new Builder();
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2;
    blades.add(G.box(), '#ffffff', mat(Math.cos(a) * 3.3, Math.sin(a) * 3.3, 0, 0, 0, a, [5.6, 1.1, 0.1]));
    blades.add(G.box(), '#8d5a35', mat(Math.cos(a) * 3.3, Math.sin(a) * 3.3, -0.06, 0, 0, a, [5.8, 0.15, 0.1]));
  }
  blades.add(G.sphere(8, 6), '#8d5a35', mat(0, 0, 0, 0, 0, 0, 0.5));
  const rotor = blades.mesh();
  const hub = new THREE.Group();
  hub.position.set(0, 11.5, 1.9);
  hub.add(rotor);
  grp.add(hub);
  grp.position.set(-50, HILL, -30);
  grp.rotation.y = 0.5;
  grp.userData.rotor = hub;
  return grp;
}

const FARMER = {
  shirt: '#d8434a', denim: '#3565a8', boot: '#5b3622', brass: '#f4c04a', skin: '#f2bd8b', nose: '#e8936b',
  hair: '#f7f4ee', straw: '#f0c65a', band: '#c9343c',
};

// The farmer, modelled in Blender (tools/blender/characters.py).
function farmer() {
  const grp = new THREE.Group();
  const cloth = toyMaterial({ rim: 0.25, roughness: 0.85 });
  const part = (name, parent, flip = false) => {
    const g = paintedPart(name, FARMER);
    const m = new THREE.Mesh(flip ? mirroredX(g) : g, cloth);
    m.castShadow = true;
    parent.add(m);
    return m;
  };
  part('farmerBody', grp);
  const head = new THREE.Group();
  grp.add(head);
  for (const n of ['farmerHead', 'farmerHair', 'farmerHat']) part(n, head);
  const eyes = new Builder();
  for (const s of [1, -1]) {
    eyes.add(G.sphere(12, 8), '#ffffff', mat(0.17 * s, 2.42, 0.36, 0, 0, 0, [0.085, 0.1, 0.06]), { flat: false });
    eyes.add(G.sphere(10, 8), '#2a1a24', mat(0.165 * s, 2.41, 0.405, 0, 0, 0, [0.045, 0.06, 0.03]), { flat: false });
  }
  head.add(eyes.mesh({ shadow: false }));
  const arms = [1, -1].map((s) => {
    const pivot = new THREE.Group();
    pivot.position.set(0.46 * s, 1.72, 0);
    part('farmerArm', pivot, s < 0);
    grp.add(pivot);
    return pivot;
  });
  grp.userData.arms = arms;
  grp.userData.head = head;
  grp.position.set(-4.6, HILL, 2.8);
  grp.rotation.y = 0.5;
  return grp;
}

const MIRROR_X = new THREE.Matrix4().makeRotationY(Math.PI);
// Left and right arm: mirror on z, then half a turn, is a mirror on x.
const mirroredX = (g) => mirrored(g).applyMatrix4(MIRROR_X);

// ---------- launchers ----------
// Every launcher has its launch point at SEAT (local) and returns the pig seat
// for a pull amount 0..1 via userData.seat(pull, out).
// A branch with a fork wide enough for Pip to fly through, two rubber bands
// and a leather patch that sits behind him.
function forkBranch(s, half) {
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  const trunk = new THREE.CatmullRomCurve3([v(0, -0.2, 0), v(0.05, 0.5 * s, 0.03), v(0, 1.0 * s, 0)]);
  const arm = (z) => new THREE.CatmullRomCurve3([v(0, 0.85 * s, 0), v(0.02, 1.25 * s, 0.6 * half * z), v(0, 1.85 * s, half * z), v(-0.05, 2.95 * s, half * 1.04 * z)]);
  return [
    new THREE.TubeGeometry(trunk, 8, 0.36 * s, 12),
    ...[1, -1].map((z) => new THREE.TubeGeometry(arm(z), 18, 0.25 * s, 12)),
    ...[1, -1].map((z) => new THREE.SphereGeometry(0.27 * s, 12, 8).translate(-0.05, 2.95 * s, half * 1.04 * z)),
  ];
}

// Made once and shared: the launcher is rebuilt with every upgrade.
const plain = (color, roughness, side = THREE.FrontSide) => {
  const m = toyMaterial({ roughness });
  m.vertexColors = false;
  m.color.set(color);
  m.side = side;
  return m;
};
const WOOD = plain('#a8693c', 0.75);
const DARK_WOOD = plain('#8a5530', 0.75);
const RUBBER = plain('#e5383f', 0.45);
const LEATHER = plain('#6d4327', 0.7, THREE.DoubleSide);
const EARTH = new THREE.MeshStandardMaterial({ color: '#8a5f3f', roughness: 1 });
const STONE = new THREE.MeshStandardMaterial({ color: '#b9b4ad', roughness: 0.9 });

function slingshot(big) {
  const s = big ? 1.18 : 1;
  const HALF = 1.45 * s;
  const X = 0.7;
  const TOP = 2.62 * s;
  const grp = new THREE.Group();
  const add = (geometry, material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.receiveShadow = true;
    grp.add(m);
    return m;
  };
  for (const g of forkBranch(s, HALF)) add(g, big ? DARK_WOOD : WOOD, X, 0, 0);
  // wrapped rubber on both tips
  for (const z of [1, -1]) {
    for (let i = 0; i < 3; i++) {
      const ring = add(new THREE.TorusGeometry(0.27 * s, 0.075 * s, 8, 18), RUBBER, X - 0.03, TOP - 0.13 + i * 0.13, HALF * 1.03 * z);
      ring.rotation.x = Math.PI / 2;
    }
  }
  // a small heap of earth and stones holds the branch
  add(new THREE.SphereGeometry(1, 20, 10), EARTH, X, -0.12, 0).scale.set(1.25, 0.5, 1.25);
  [[1.0, 0.3], [0.55, 1.05], [-0.45, 0.95], [-0.95, 0.1], [0.75, -0.85], [-0.4, -1]].forEach(([x, z], i) => {
    const r = 0.24 + (i % 3) * 0.06;
    const rock = add(new THREE.IcosahedronGeometry(r, 2), STONE, X + x, r * 0.35, z);
    rock.scale.y = 0.72;
  });
  const bandGeo = new THREE.CylinderGeometry(0.085, 0.085, 1, 10).rotateX(Math.PI / 2);
  const bands = [1, -1].map(() => add(bandGeo, RUBBER));
  const pouch = add(new THREE.SphereGeometry(1.36, 20, 10, 0, Math.PI, Math.PI * 0.36, Math.PI * 0.28), LEATHER);
  const pouchTurn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), LAUNCH_ANGLE)
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2));
  pouch.quaternion.copy(pouchTurn);

  const tip = new THREE.Vector3(X, 2.7 * s, 0);
  const forward = new THREE.Vector3(0, 0, 1);
  grp.userData.seat = (pull, out) => out.copy(tip).addScaledVector(DIR, -(0.9 + pull * 1.8)).add(new THREE.Vector3(0, 0.15, 0));
  grp.userData.animate = (pull) => {
    const seat = grp.userData.seat(pull, new THREE.Vector3());
    pouch.position.copy(seat);
    [1, -1].forEach((z, i) => {
      const a = new THREE.Vector3(X, TOP, HALF * 1.03 * z);
      const end = seat.clone().addScaledVector(DIR, -0.5).setZ(1.25 * z);
      bands[i].position.copy(a).add(end).multiplyScalar(0.5);
      bands[i].scale.set(1, 1, a.distanceTo(end));
      bands[i].quaternion.setFromUnitVectors(forward, end.sub(a).normalize());
    });
  };
  return grp;
}

// Classic catapult: the arm cranks back (bucket low behind the frame) and
// swings forward to a stop, flinging the pig from the bucket.
function catapult() {
  const PIVOT = new THREE.Vector3(0, 1.4, 0);
  const ARM = 2.3;
  const CUP = 0.75;
  const b = new Builder();
  for (const z of [0.95, -0.95]) {
    b.add(G.box(), '#8d5a35', mat(-0.9, 0.35, z, 0, 0, 0, [3.6, 0.35, 0.3]));
    b.add(G.box(), '#6f4b2e', mat(0, 0.95, z, 0, 0, 0, [0.3, 1.3, 0.3]));
    b.add(G.box(), '#6f4b2e', mat(-0.55, 0.9, z, 0, 0, 0.75, [0.25, 1.5, 0.25]));
    b.add(G.cyl(0.45, 0.45, 10), '#5c3a21', mat(-2.2, 0.45, z * 1.12, Math.PI / 2, 0, 0, [1, 0.2, 1]));
    b.add(G.cyl(0.45, 0.45, 10), '#5c3a21', mat(0.6, 0.45, z * 1.12, Math.PI / 2, 0, 0, [1, 0.2, 1]));
    // front posts with the stop bar the arm slams into
    b.add(G.box(), '#6f4b2e', mat(-0.12, 1.6, z, 0, 0, 0, [0.25, 2.5, 0.25]));
  }
  b.add(G.cyl(0.14, 0.14, 8), '#e63946', mat(-0.12, 2.75, 0, Math.PI / 2, 0, 0, [1, 2.1, 1]));
  b.add(G.cyl(0.16, 0.16, 8), '#495057', mat(PIVOT.x, PIVOT.y, 0, Math.PI / 2, 0, 0, [1, 2.1, 1]));
  b.add(G.box(), '#a47148', mat(-2.4, 0.9, 0, 0, 0, 0, [0.9, 0.9, 1.2]));
  const grp = new THREE.Group();
  grp.add(b.mesh());
  const arm = new THREE.Group();
  arm.position.copy(PIVOT);
  const ab = new Builder();
  ab.add(G.box(), '#a47148', mat(ARM / 2, 0, 0, 0, 0, 0, [ARM + 0.3, 0.28, 0.32]));
  ab.add(G.cyl(0.62, 0.42, 10), '#6f4b2e', mat(ARM, -0.22, 0, Math.PI, 0, 0, [1, 0.35, 1]));
  ab.add(G.cyl(0.28, 0.28, 10), '#495057', mat(-0.3, 0, 0, 0, 0, Math.PI / 2, [1, 0.4, 1]));
  arm.add(ab.mesh());
  grp.add(arm);
  // Angle from +x: ~106 deg when released (up, leaning back onto the stop), ~200 deg cranked back.
  const armAngle = (pull) => 1.85 + pull * 1.65;
  grp.userData.seat = (pull, out) => {
    const a = armAngle(pull);
    return out.set(PIVOT.x + Math.cos(a) * ARM + Math.sin(a) * CUP, PIVOT.y + Math.sin(a) * ARM - Math.cos(a) * CUP, 0);
  };
  grp.userData.animate = (pull) => { arm.rotation.z = armAngle(pull); };
  return grp;
}

function cannon(style) {
  const colors = {
    hay: { barrel: '#c8925e', band: '#f2c14e', wheel: '#6f4b2e' },
    circus: { barrel: '#e63946', band: '#ffd23f', wheel: '#3a86ff' },
    steam: { barrel: '#d4a017', band: '#8d5a35', wheel: '#495057' },
  }[style];
  const grp = new THREE.Group();
  const base = new Builder();
  for (const z of [1.1, -1.1]) {
    base.add(G.cyl(1.2, 1.2, 14), colors.wheel, mat(-1.6, 1.2, z, Math.PI / 2, 0, 0, [1, 0.3, 1]));
    base.add(G.cyl(0.3, 0.3, 8), '#dee2e6', mat(-1.6, 1.2, z * 1.12, Math.PI / 2, 0, 0, [1, 0.35, 1]));
  }
  base.add(G.box(), colors.wheel, mat(-1.6, 1.2, 0, 0, 0, 0, [0.5, 0.5, 2.4]));
  if (style === 'steam') {
    base.add(G.cyl(0.6, 0.6, 12), '#8d5a35', mat(-3.2, 1.6, 0.8, 0, 0, 0, [1, 3.2, 1]));
    base.add(G.cyl(0.2, 0.3, 8), '#495057', mat(-3.2, 3.6, 0.8, 0, 0, 0, [1, 1.2, 1]));
  }
  grp.add(base.mesh());
  const barrel = new THREE.Group();
  const bb = new Builder();
  const L = 5;
  bb.add(G.cyl(0.95, 1.15, 18), colors.barrel, mat(0, -L / 2, 0, 0, 0, 0, [1, L, 1]));
  bb.add(G.cyl(1.2, 1.2, 18), colors.band, mat(0, -0.25, 0, 0, 0, 0, [1, 0.45, 1]));
  bb.add(G.cyl(1.25, 1.25, 18), colors.band, mat(0, -L + 0.3, 0, 0, 0, 0, [1, 0.5, 1]));
  bb.add(G.sphere(14, 8), colors.barrel, mat(0, -L, 0, 0, 0, 0, 1.15));
  if (style === 'circus') for (let k = 0; k < 3; k++) bb.add(G.cyl(1.06, 1.06, 18), '#ffffff', mat(0, -1.4 - k * 1.1, 0, 0, 0, 0, [1, 0.2, 1]));
  bb.add(G.cyl(0.8, 0.8, 18), '#212529', mat(0, 0.02, 0, 0, 0, 0, [1, 0.05, 1]));
  barrel.add(bb.mesh());
  barrel.rotation.z = LAUNCH_ANGLE - Math.PI / 2;
  grp.add(barrel);
  barrel.position.copy(SEAT).addScaledVector(DIR, -0.6);
  const home = barrel.position.clone();
  grp.userData.seat = (pull, out) => out.copy(SEAT).addScaledVector(DIR, -0.9 - pull * 0.5);
  grp.userData.animate = (pull) => { barrel.position.copy(home).addScaledVector(DIR, -pull * 0.5); };
  return grp;
}

function tractor() {
  const grp = new THREE.Group();
  const b = new Builder();
  b.add(G.box(), '#2b9348', mat(-3.2, 1.8, 0, 0, 0, 0, [3.4, 1.6, 2]));
  b.add(G.box(), '#2b9348', mat(-4.2, 3.1, 0, 0, 0, 0, [1.6, 1.4, 1.8]));
  b.add(G.box(), '#bde0fe', mat(-3.4, 3.1, 0, 0, 0, 0, [0.1, 1, 1.5]));
  b.add(G.cyl(0.15, 0.15, 6), '#495057', mat(-2.2, 3.2, 0.6, 0, 0, 0, [1, 1.6, 1]));
  for (const z of [1.2, -1.2]) {
    b.add(G.cyl(1.3, 1.3, 14), '#212529', mat(-4.2, 1.3, z, Math.PI / 2, 0, 0, [1, 0.7, 1]));
    b.add(G.cyl(0.7, 0.7, 14), '#212529', mat(-1.9, 0.7, z, Math.PI / 2, 0, 0, [1, 0.5, 1]));
    b.add(G.cyl(0.6, 0.6, 10), '#ffd23f', mat(-4.2, 1.3, z * 1.2, Math.PI / 2, 0, 0, [1, 0.1, 1]));
  }
  const rampLen = 6;
  const mid = SEAT.clone().addScaledVector(DIR, -rampLen / 2 - 0.4);
  b.add(G.box(), '#ffd23f', mat(mid.x, mid.y - 0.9, 0, 0, 0, LAUNCH_ANGLE, [rampLen, 0.25, 2.2]));
  for (const z of [1, -1]) b.add(G.box(), '#e63946', mat(mid.x, mid.y - 0.7, z * 1.05, 0, 0, LAUNCH_ANGLE, [rampLen, 0.4, 0.12]));
  b.add(G.box(), '#adb5bd', mat(mid.x + 1, (mid.y - 0.9) / 2, 0, 0, 0, 0, [0.3, mid.y - 0.9, 0.3]));
  grp.add(b.mesh());
  grp.userData.seat = (pull, out) => out.copy(SEAT).addScaledVector(DIR, -1 - pull * 3.2);
  grp.userData.animate = () => {};
  return grp;
}

function railgun() {
  const grp = new THREE.Group();
  const b = new Builder();
  const L = 7;
  const mid = SEAT.clone().addScaledVector(DIR, -L / 2 + 0.4);
  b.add(G.box(), '#495057', mat(mid.x - 0.4, mid.y / 2 - 0.4, 0, 0, 0, 0, [2.4, mid.y - 0.4, 1.8]));
  for (const z of [0.95, -0.95]) {
    b.add(G.box(), '#343a40', mat(mid.x, mid.y, z, 0, 0, LAUNCH_ANGLE, [L, 0.5, 0.35]));
    b.add(G.box(), '#212529', mat(mid.x, mid.y + 0.3, z, 0, 0, LAUNCH_ANGLE, [L * 0.95, 0.12, 0.4]));
  }
  for (let k = 0; k < 4; k++) {
    const p = SEAT.clone().addScaledVector(DIR, -1.2 - k * 1.6);
    b.add(G.torus(0.2, Math.PI * 2, 14), '#6c757d', mat(p.x, p.y, 0, 0, Math.PI / 2, LAUNCH_ANGLE - Math.PI / 2 + Math.PI / 2, [1.2, 1.2, 1.2]).multiply(mat(0, 0, 0, 0, 0, 0)));
  }
  grp.add(b.mesh());
  const glowStrip = new Builder();
  for (const z of [0.76, -0.76]) glowStrip.add(G.box(), '#39e1ff', mat(mid.x, mid.y + 0.02, z, 0, 0, LAUNCH_ANGLE, [L * 0.9, 0.18, 0.05]));
  const gm = new THREE.Mesh(glowStrip.build(), new THREE.MeshBasicMaterial({ vertexColors: true }));
  grp.add(gm);
  grp.userData.seat = (pull, out) => out.copy(SEAT).addScaledVector(DIR, -1 - pull * 4);
  grp.userData.animate = (pull, t) => { gm.material.color.setScalar(0.7 + Math.sin(t * 8) * 0.3 * (0.5 + pull)); };
  return grp;
}

export function launcherFor(tier) {
  if (tier <= 0) return slingshot(false);
  if (tier === 1) return slingshot(true);
  if (tier === 2) return catapult();
  if (tier === 3) return cannon('hay');
  if (tier === 4) return cannon('circus');
  if (tier === 5) return tractor();
  if (tier === 6) return cannon('steam');
  return railgun();
}

export function createFarm(scene) {
  const grp = new THREE.Group();
  grp.position.set(0, HILL, 0);
  const b = new Builder();
  barn(b);
  const statics = b.mesh();
  statics.receiveShadow = true;
  grp.add(statics);
  grp.add(signText());
  scene.add(grp);
  const mill = windmill();
  scene.add(mill);
  const man = farmer();
  scene.add(man);
  const site = buildingSite();
  scene.add(site);
  let launcher = null;
  let tierNow = -1;
  const seat = new THREE.Vector3();

  function setTier(tier) {
    if (tier === tierNow) return;
    tierNow = tier;
    if (launcher) {
      grp.remove(launcher);
      launcher.traverse((o) => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); });
    }
    launcher = launcherFor(tier);
    launcher.traverse((o) => { o.castShadow = true; });
    grp.add(launcher);
  }

  return {
    group: grp,
    // Returns the pig's seat position in world space for the pull amount.
    update({ tier, pull, t, cheer, visible, building, tall }) {
      grp.visible = visible;
      mill.visible = visible;
      man.visible = visible;
      site.visible = visible && Boolean(building);
      site.position.set(...SITE_AT[tall ? 'tall' : 'wide']);
      if (!visible) return seat;
      setTier(tier);
      launcher.userData.animate(pull, t);
      mill.userData.rotor.rotation.z = -t * 0.8;
      const arms = man.userData.arms;
      const up = cheer < 0 ? 1 : 0;
      arms[0].rotation.z = up ? 2.6 + Math.sin(t * 14) * 0.3 : 0.15 + Math.sin(t * 2) * 0.05;
      arms[1].rotation.z = up ? -2.6 - Math.sin(t * 14 + 1) * 0.3 : -0.15;
      man.userData.head.rotation.set(up ? -0.25 : Math.sin(t * 1.3) * 0.04, up ? 0.5 : 0.35 + Math.sin(t * 0.7) * 0.25, 0);
      man.position.y = HILL + (up ? Math.abs(Math.sin(t * 9)) * 0.35 : 0);
      launcher.userData.seat(pull, seat);
      return seat.clone().add(grp.position);
    },
  };
}

export { vertexToon };
