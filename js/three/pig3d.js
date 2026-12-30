// Pip the pig: a skin modelled in Blender with a rig of small parts (eyes, ears,
// legs, tail, gear). Unit size: body radius about 1, facing +x. Skins repaint
// the body; upgrade tiers swap the gear, rebuilt only when the tiers change.

import { THREE, Builder, G, mat, toon } from './kit.js';
import { paintedPart, toyMaterial } from './sculpted.js';
import { wingMesh, rocketGroup, helmetMesh, mirrored } from './gear3d.js';

// Turned towards the camera, so the face is in view during the flight.
const TURN = -0.62;
const EYE = { x: 1.12, y: 0.62, z: 0.34, r: 0.31 };
const SPOTS = [[-0.5, 0.75, 0.45, 0.42], [0.25, 0.75, -0.6, 0.4], [-0.95, -0.1, 0.55, 0.36], [-0.1, 0.05, 0.95, 0.3], [0.45, 0.95, 0.35, 0.26], [-0.7, 0.2, -0.75, 0.4]];
const LEGS = [[0.48, 0.42], [0.48, -0.42], [-0.62, 0.44], [-0.62, -0.44]];
const DARK = '#4a1f33';

const clear = (g) => { while (g.children.length) g.remove(g.children[0]); };
const cap = (deg) => new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, (deg * Math.PI) / 180).rotateZ(-Math.PI / 2);

// lid: 0 open .. 1 shut; brow: tilt (+ angry, - worried); wide: eye size;
// iris: pupil size; scream: open mouth.
const FACES = {
  happy: { lid: 0.12, brow: -0.1, wide: 1, iris: 1, scream: false },
  normal: { lid: 0.16, brow: 0, wide: 1, iris: 1, scream: false },
  determined: { lid: 0.2, brow: 0.45, wide: 1.06, iris: 0.85, scream: true },
  scared: { lid: 0, brow: -0.45, wide: 1.2, iris: 0.6, scream: true },
  dizzy: { lid: 0.22, brow: -0.3, wide: 1.1, iris: 0.75, scream: true },
  splat: { lid: 0.94, brow: 0.3, wide: 1, iris: 1, scream: true },
};

export function createPig() {
  const root = new THREE.Group();
  const bodyG = new THREE.Group();
  const turn = new THREE.Group();
  root.add(bodyG);
  bodyG.add(turn);
  turn.rotation.y = TURN;

  let skinKey = null;
  let gearKey = null;
  let gear = { wings: [], rocket: null, helmet: null };
  let skinMat = null;

  const mesh = (parent, geom = undefined, material = undefined) => {
    const m = new THREE.Mesh(geom, material);
    m.castShadow = true;
    parent.add(m);
    return m;
  };
  const skinned = {
    bodyCalm: mesh(turn), bodyScream: mesh(turn), tongue: mesh(turn), teeth: mesh(turn),
  };
  const ears = [1, -1].map((s) => {
    const p = new THREE.Group();
    p.position.set(0.42, 0.86, 0.38 * s);
    turn.add(p);
    return { p, s, m: mesh(p) };
  });
  const legs = LEGS.map(([x, z], i) => {
    const p = new THREE.Group();
    p.position.set(x, -0.62, z);
    turn.add(p);
    return { p, i, m: mesh(p) };
  });
  const tail = new THREE.Group();
  tail.position.set(-1.2, 0.2, 0);
  turn.add(tail);
  const tailMesh = mesh(tail);

  // Eyes: ball, brown iris, pupil, highlights, and a lid in skin colour.
  const white = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.25 });
  const iris = new THREE.MeshStandardMaterial({ color: '#8a4b1f', roughness: 0.3 });
  const pupil = new THREE.MeshBasicMaterial({ color: '#1c0e14' });
  const shine = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const lidMat = toyMaterial({ rim: 0.2 });
  lidMat.vertexColors = false;
  const browMat = toon(DARK);
  const eyes = [1, -1].map((s) => {
    const p = new THREE.Group();
    p.position.set(EYE.x, EYE.y, EYE.z * s);
    p.rotation.y = -0.3 * s;
    turn.add(p);
    const ball = mesh(p, G.sphere(24, 16), white);
    ball.castShadow = false;
    const gaze = new THREE.Group();
    p.add(gaze);
    const add = (geom, material, k) => {
      const m = new THREE.Mesh(geom, material);
      m.scale.setScalar(k);
      gaze.add(m);
      return m;
    };
    const ring = add(cap(31), iris, 1.012);
    const dot = add(cap(19), pupil, 1.026);
    const hl = add(G.sphere(8, 6), shine, 0.11);
    hl.position.set(0.94, 0.28, 0.16);
    const lid = mesh(p, new THREE.SphereGeometry(1.07, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), lidMat);
    lid.castShadow = false;
    const brow = mesh(turn, new THREE.CapsuleGeometry(0.045, 0.24, 4, 8).rotateX(Math.PI / 2), browMat);
    return { p, s, ball, gaze, ring, dot, hl, lid, brow };
  });

  const extras = new THREE.Group();
  turn.add(extras);

  function paint(m, name, palette, spots, flip = false) {
    if (m.geometry) m.geometry.dispose();
    const g = paintedPart(name, palette, spots);
    m.geometry = flip ? mirrored(g) : g;
    m.material = skinMat;
  }

  function applySkin(skin) {
    if (skin.id === skinKey) return;
    skinKey = skin.id;
    if (skinMat) skinMat.dispose();
    skinMat = toyMaterial(skin.glow
      ? { rim: 0.6, roughness: 0.3, emissive: '#ff9d00', emissiveIntensity: 0.22 }
      : skin.antenna ? { roughness: 0.35 } : {});
    const palette = {
      body: skin.body, snout: skin.snout, ear: skin.ear, ink: DARK, mouth: '#7d1238', tongue: '#ff6f91', teeth: '#fffdf4',
      hoof: skin.glow ? '#b97a12' : '#5a3527',
    };
    const spots = skin.spots ? { color: skin.spots, balls: SPOTS } : null;
    for (const [name, m] of Object.entries(skinned)) paint(m, name, palette, spots);
    for (const e of ears) paint(e.m, 'ear', palette, null, e.s < 0);
    for (const l of legs) paint(l.m, 'leg', palette);
    paint(tailMesh, 'tail', palette);
    lidMat.color.set(skin.body);
    iris.color.set(skin.eye || '#8a4b1f');
    iris.emissive.set(skin.eye || '#000000');
    applyExtras(skin);
  }

  function applyExtras(skin) {
    clear(extras);
    const b = new Builder();
    const smooth = { flat: false };
    if (skin.tusks) for (const s of [1, -1]) b.add(G.cone(12), '#fff8e7', mat(1.42, -0.02, 0.42 * s, 0.25 * s, 0, 0.25, [0.075, 0.34, 0.075]), smooth);
    if (skin.mohawk) for (let i = 0; i < 6; i++) b.add(G.cone(8), skin.mohawk, mat(0.85 - i * 0.3, 1.1 - Math.abs(i - 1.2) * 0.075, 0, 0, 0, 0.45, [0.16, 0.42, 0.09]), smooth);
    if (skin.antenna) {
      b.add(G.cyl(0.03, 0.03, 8), '#495057', mat(0.62, 1.22, 0, 0, 0, 0, [1, 0.5, 1]), smooth);
      b.add(G.sphere(12, 8), '#ff4d6d', mat(0.62, 1.5, 0, 0, 0, 0, 0.12), smooth);
      for (const s of [1, -1]) for (const [x, y] of [[-0.55, 0.3], [-0.55, -0.2], [0.05, 0.3], [0.05, -0.2]]) b.add(G.sphere(8, 6), '#7b8a99', mat(x, y, 0.84 * s, 0, 0, 0, 0.06), smooth);
    }
    if (skin.horn) {
      b.add(G.cone(14), '#ffd6f5', mat(0.98, 1.24, 0, 0, 0, -0.5, [0.12, 0.7, 0.12]), smooth);
      for (let k = 0; k < 3; k++) b.add(G.torus(0.25, Math.PI * 2, 14), '#ffd54a', mat(0.9 + k * 0.09, 1.06 + k * 0.165, 0, Math.PI / 2, 0, 0, 0.12 - k * 0.028).multiply(mat(0, 0, 0, 0, -0.5)), smooth);
    }
    if (!b.empty) extras.add(b.mesh());
    if (skin.bubble) {
      const bubble = new THREE.Mesh(G.sphere(28, 18), new THREE.MeshStandardMaterial({ color: '#cfeeff', transparent: true, opacity: 0.22, roughness: 0.1, depthWrite: false }));
      bubble.position.set(0.85, 0.42, 0);
      bubble.scale.setScalar(1.18);
      extras.add(bubble);
      const collar = new THREE.Mesh(G.torus(0.12, Math.PI * 2, 32), toon('#f8f9fa'));
      collar.position.set(0.02, 0.02, 0);
      collar.rotation.y = Math.PI / 2;
      collar.scale.setScalar(0.95);
      extras.add(collar);
    }
    extras.traverse((o) => { o.castShadow = o.isMesh && !o.material.transparent; });
  }

  function applyGear(tiers) {
    const w = tiers.wings || 0;
    const r = tiers.rocket || 0;
    const h = tiers.helmet || 0;
    const key = `${w}|${r}|${h}`;
    if (key === gearKey) return;
    gearKey = key;
    for (const g of [...gear.wings, gear.rocket, gear.helmet]) if (g) turn.remove(g);
    const wings = [1, -1].map((s) => {
      const pivot = new THREE.Group();
      pivot.position.set(-0.22, 0.42, 0.62 * s);
      pivot.userData.sign = s;
      const m = wingMesh(w, s);
      m.castShadow = true;
      pivot.add(m);
      return pivot;
    });
    gear = { wings, rocket: rocketGroup(r), helmet: helmetMesh(h) };
    for (const g of [...wings, gear.rocket, gear.helmet]) if (g) turn.add(g);
  }

  function setFace(name, t) {
    const f = FACES[name] || FACES.normal;
    skinned.bodyCalm.visible = !f.scream;
    for (const k of ['bodyScream', 'tongue', 'teeth']) skinned[k].visible = f.scream;
    // Blinks every few seconds while the eyes are open.
    const blink = f.lid < 0.5 && t % 3.7 < 0.13 ? 1 : f.lid;
    for (const e of eyes) {
      const r = EYE.r * f.wide;
      e.p.scale.setScalar(r);
      e.lid.rotation.z = 1.25 - blink * 1.75;
      e.ring.scale.setScalar(1.012);
      e.dot.scale.set(1.026, 1.026 * f.iris, 1.026 * f.iris);
      if (name === 'dizzy') e.gaze.rotation.set(0, Math.cos(t * 10 * e.s) * 0.4, Math.sin(t * 10 * e.s) * 0.4);
      else e.gaze.rotation.set(0, 0.12 * e.s, 0);
      e.brow.position.set(EYE.x + 0.09, EYE.y + r * 0.98 - Math.max(0, f.brow) * 0.14, (EYE.z + 0.02) * e.s);
      e.brow.rotation.set(f.brow * e.s, 0, 0);
    }
    if (skinned.tongue.visible) skinned.tongue.rotation.set(Math.sin(t * 17) * 0.06, 0, Math.sin(t * 13) * 0.05);
  }

  // ---------- crash: the gear flies off, Pip tumbles and sits up dizzy ----------
  const pieces = [];
  let pieceScene = null;
  let tumble = null;
  const tmpV = new THREE.Vector3();
  const FEATHERS = 10;

  function throwPiece(scene, geometry, material, from, size, power) {
    const m = new THREE.Mesh(geometry, material);
    from.matrixWorld.decompose(m.position, m.quaternion, m.scale);
    m.castShadow = true;
    const sp = (5 + Math.random() * 7) * power * Math.sqrt(size);
    const a = Math.random() * Math.PI * 2;
    m.userData.v = new THREE.Vector3(Math.cos(a) * sp, (6 + Math.random() * 7) * Math.sqrt(size), Math.sin(a) * sp * 0.6);
    m.userData.w = new THREE.Vector3((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
    m.userData.r = 0.2 * size;
    scene.add(m);
    pieces.push(m);
    return m;
  }

  function shatter(scene, power = 1) {
    if (tumble) return;
    pieceScene = scene;
    root.updateMatrixWorld(true);
    const size = root.scale.x;
    for (const g of [...gear.wings, gear.rocket, gear.helmet]) {
      if (!g) continue;
      g.traverse((o) => {
        if (o.isMesh && o.geometry && o.material.blending !== THREE.AdditiveBlending) throwPiece(scene, o.geometry, o.material, o, size, power);
      });
      g.visible = false;
    }
    const down = new THREE.SphereGeometry(1, 8, 5);
    for (let i = 0; i < FEATHERS; i++) {
      const m = throwPiece(scene, down, eyes[0].ball.material, turn, size, power);
      m.scale.set(0.05, 0.02, 0.16).multiplyScalar(size);
      m.userData.float = true;
    }
    tumble = { y: 0, v: 7 * power, rot: 0, t: 0 };
  }

  function updatePieces(dt, floorAt) {
    if (tumble) {
      tumble.t += dt;
      tumble.v -= 26 * dt;
      tumble.y += tumble.v * dt;
      if (tumble.y < 0) {
        tumble.y = 0;
        tumble.v = Math.abs(tumble.v) > 2 ? Math.abs(tumble.v) * 0.45 : 0;
      }
      // One forward roll, ending upright whatever the angle of the crash was.
      const k = Math.min(1, tumble.t / 0.75);
      const ease = 1 - (1 - k) ** 3;
      bodyG.position.set(0, tumble.y / root.scale.y, 0).applyAxisAngle(tmpV.set(0, 0, 1), -root.rotation.z);
      bodyG.rotation.z = -root.rotation.z * ease - Math.PI * 2 * ease;
    }
    for (const m of pieces) {
      const u = m.userData;
      u.v.y -= (u.float ? 7 : 28) * dt;
      if (u.float) u.v.multiplyScalar(1 - 1.6 * dt);
      m.position.addScaledVector(u.v, dt);
      const floor = floorAt(m.position.x, m.position.z) + u.r;
      if (m.position.y < floor) {
        m.position.y = floor;
        u.v.y = Math.abs(u.v.y) * 0.38;
        u.v.x *= 0.62;
        u.v.z *= 0.62;
        u.w.multiplyScalar(0.6);
      }
      m.rotation.x += u.w.x * dt;
      m.rotation.y += u.w.y * dt;
      m.rotation.z += u.w.z * dt;
    }
  }

  function reassemble() {
    for (const m of pieces) pieceScene.remove(m);
    pieces.length = 0;
    tumble = null;
    bodyG.position.set(0, 0, 0);
    bodyG.rotation.z = 0;
    for (const g of [...gear.wings, gear.rocket, gear.helmet]) if (g) g.visible = true;
  }

  return {
    root,
    shatter,
    updatePieces,
    reassemble,
    get shattered() { return tumble !== null; },
    // opts: { skin, tiers, face, boosting, t, squash, flap }
    update({ skin, tiers, face = 'happy', boosting = false, flapping = false, t = 0, squash = 0, flap = 1 }) {
      applySkin(skin);
      applyGear(tiers || {});
      setFace(tumble ? 'dizzy' : face, t);
      const sq = Math.max(-0.45, Math.min(0.45, squash));
      bodyG.scale.set(1 + sq * 0.6, 1 - sq * 0.6, 1 + sq * 0.3);
      for (const { p, s } of ears) p.rotation.set(s * (0.15 + Math.sin(t * 9 + s) * 0.12 * flap), 0, -0.1 + Math.sin(t * 9 + s) * 0.22 * flap);
      for (const { p, i } of legs) p.rotation.z = (i < 2 ? 0.35 : -0.5) * flap + Math.sin(t * (boosting || flapping ? 16 : 5) + i * 1.7) * (0.12 + 0.18 * flap);
      tail.rotation.set(Math.sin(t * 6) * 0.35, 0, Math.sin(t * 8) * 0.18);
      for (const p of gear.wings) {
        const s = p.userData.sign;
        const beat = Math.sin(t * (flapping ? 26 : boosting ? 18 : 8)) * (flapping ? 0.7 : 0.22) * flap;
        p.rotation.set(-s * (0.42 + beat), s * -0.12, 0);
      }
      const flame = gear.rocket && gear.rocket.userData.flame;
      if (flame) {
        flame.visible = boosting && !tumble;
        if (boosting) {
          const k = 0.85 + Math.random() * 0.35;
          flame.scale.set(k, 1 + Math.random() * 0.15, 1 + Math.random() * 0.15);
        }
      }
    },
  };
}
