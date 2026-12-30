// Pip's gear: wings, rockets and helmets for every upgrade tier.
// Unit size: Pip's body is about one unit in radius and faces +x.

import { THREE, Builder, G, mat, glow, vertexToon } from './kit.js';
import { paintedPart, toyMaterial } from './sculpted.js';

const ROCKETS = [
  null,
  { L: 1.15, r: 0.25, body: '#6ad17d', nose: '#e63946', band: '#ffffff', fins: null },
  { L: 1.35, r: 0.24, body: '#e63946', nose: '#ffd166', band: '#ffd166', fins: '#ffd166' },
  { L: 1.5, r: 0.3, body: '#f8f9fa', nose: '#e63946', band: '#3a86ff', fins: '#e63946' },
  { L: 1.5, r: 0.36, body: '#adb5bd', nose: '#495057', band: '#343a40', fins: null, jet: true },
  { L: 2.0, r: 0.38, body: '#f8f9fa', nose: '#343a40', band: '#e63946', fins: '#343a40' },
  { L: 2.1, r: 0.4, body: '#7b2cbf', nose: '#e0aaff', band: '#c77dff', fins: '#3c096c', warp: true },
];
const STRAP = '#7a4a2b';

const smooth = { flat: false };

// A flat slab with rounded edges cut from an outline of [x, z] points.
function plate(points, thick = 0.07) {
  const s = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, z)));
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.03, bevelSegments: 2, curveSegments: 10 });
  g.translate(0, 0, -thick / 2);
  g.rotateX(Math.PI / 2);
  return g;
}

const rod = (b, color, from, to, r) => {
  const a = new THREE.Vector3(...from);
  const c = new THREE.Vector3(...to);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), c.clone().sub(a).normalize());
  b.add(G.cyl(1, 1, 8), color, new THREE.Matrix4().compose(a.clone().add(c).multiplyScalar(0.5), q, new THREE.Vector3(r, a.distanceTo(c), r)), smooth);
};

// Wings are built for the +z side; the other side is mirrored.
const WINGS = {
  1(b) { // umbrella halves
    const dome = new THREE.SphereGeometry(1, 16, 5, 0, Math.PI * 2, 0, Math.PI * 0.44);
    const a = new THREE.Color('#ff4d6d');
    const c = new THREE.Color('#fff4f6');
    b.addPainted(dome, (x, y, z) => (Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 8) % 2 ? a : c), mat(0, -0.12, 1.15, 0.12, 0, 0, [0.82, 0.42, 0.98]));
    b.add(G.sphere(8, 6), '#ffd166', mat(0, 0.32, 1.1, 0, 0, 0, 0.08), smooth);
    rod(b, '#7a4a2b', [0, 0.3, 1.1], [0, -0.1, 0.1], 0.035);
  },
  2(b) { // kite
    b.add(plate([[0.75, 0.85], [0, 0.15], [-0.95, 0.85], [0, 1.95]]), '#ffb703');
    b.add(plate([[0.45, 0.85], [0, 0.45], [0, 1.45]], 0.1), '#e63946');
    b.add(plate([[-0.6, 0.85], [0, 0.45], [0, 1.45]], 0.1), '#ff7a1a');
    rod(b, '#7a4a2b', [0.8, 0.06, 0.85], [-1, 0.06, 0.85], 0.03);
    rod(b, '#7a4a2b', [0, 0.06, 0.05], [0, 0.06, 2], 0.03);
    b.add(G.sphere(8, 6), '#3a86ff', mat(-1.12, 0.02, 0.85, 0, 0, 0, [0.12, 0.08, 0.16]), smooth);
  },
  3(b) { // hang glider
    b.add(plate([[0.65, 0.05], [-0.75, 2.5], [-0.62, 1.7], [-0.85, 1.25], [-0.72, 0.75], [-0.95, 0.05]]), '#3a86ff');
    b.add(plate([[0.24, 0.72], [-0.3, 1.68], [-0.56, 1.68], [-0.62, 1.35], [-0.12, 0.72]], 0.1), '#bde0fe');
    rod(b, '#f8f9fa', [0.7, 0.03, 0.05], [-0.8, 0.03, 2.55], 0.05);
  },
  4(b) { // biplane
    const p = [[0.36, 0.1], [0.36, 1.95], [0.2, 2.15], [-0.25, 2.15], [-0.42, 1.95], [-0.42, 0.1]];
    b.add(plate(p), '#ffd166', mat(0.1, 0.42, 0));
    b.add(plate(p), '#ffd166', mat(-0.05, -0.22, 0));
    b.add(plate([[0.37, 1.45], [0.37, 1.72], [-0.43, 1.72], [-0.43, 1.45]], 0.09), '#e76f51', mat(0.1, 0.42, 0));
    b.add(plate([[0.37, 1.45], [0.37, 1.72], [-0.43, 1.72], [-0.43, 1.45]], 0.09), '#e76f51', mat(-0.05, -0.22, 0));
    for (const z of [0.75, 1.75]) {
      rod(b, '#7a4a2b', [0.25, 0.42, z], [0.12, -0.22, z], 0.035);
      rod(b, '#7a4a2b', [-0.15, 0.42, z], [-0.28, -0.22, z], 0.035);
    }
  },
  5(b) { // carbon
    b.add(plate([[0.42, 0.05], [-0.55, 2.4], [-0.95, 2.5], [-0.75, 1.2], [-0.62, 0.05]]), '#343a40');
    b.add(plate([[0.3, 0.35], [-0.5, 2.3], [-0.62, 2.34], [0.12, 0.35]], 0.1), '#e63946');
    b.add(plate([[0, 0], [-0.42, 0], [-0.5, 0.42], [-0.3, 0.42]], 0.05), '#e63946', mat(-0.5, 0.02, 2.44, -Math.PI / 2, 0, 0));
  },
  6(b) { // jet
    b.add(plate([[0.55, 0.05], [-0.7, 2.55], [-1.15, 2.6], [-0.95, 1.3], [-0.8, 0.05]]), '#e9edf2');
    b.add(plate([[-0.55, 2.12], [-0.7, 2.56], [-1.16, 2.61], [-1.07, 2.12]], 0.1), '#e63946');
    b.add(G.cyl(0.21, 0.17, 16), '#6c757d', mat(-0.12, -0.22, 1.05, 0, 0, -Math.PI / 2, [1, 0.95, 1]), smooth);
    b.add(G.cyl(0.23, 0.23, 16), '#e63946', mat(0.32, -0.22, 1.05, 0, 0, -Math.PI / 2, [1, 0.12, 1]), smooth);
    b.add(G.cyl(0.13, 0.13, 12), '#ffb703', mat(-0.6, -0.22, 1.05, 0, 0, -Math.PI / 2, [1, 0.06, 1]));
  },
};

const MIRROR = new THREE.Matrix4().makeScale(1, 1, -1);
// Mirrors a geometry to the other side and turns its faces the right way out.
export function mirrored(geom) {
  const g = geom.clone().applyMatrix4(MIRROR);
  if (g.index) {
    const a = g.index.array.slice();
    for (let i = 0; i < a.length; i += 3) [a[i + 1], a[i + 2]] = [a[i + 2], a[i + 1]];
    g.setIndex(new THREE.BufferAttribute(a, 1));
  } else {
    for (const at of Object.values(g.attributes)) {
      for (let i = 0; i < at.count; i += 3) {
        for (let k = 0; k < at.itemSize; k++) {
          const t = at.array[(i + 1) * at.itemSize + k];
          at.array[(i + 1) * at.itemSize + k] = at.array[(i + 2) * at.itemSize + k];
          at.array[(i + 2) * at.itemSize + k] = t;
        }
      }
    }
  }
  return g;
}

let featherMat = null;
export function wingMesh(tier, sign) {
  if (tier <= 0) {
    if (!featherMat) featherMat = toyMaterial({ rim: 0.25, roughness: 0.8 });
    const g = paintedPart('feather', { feather: '#ffffff', feather2: '#e3efff' });
    const m = new THREE.Mesh(sign > 0 ? g : mirrored(g), featherMat);
    m.scale.setScalar(0.92);
    return m;
  }
  const b = new Builder();
  WINGS[Math.min(tier, 6)](b);
  const g = b.build();
  return new THREE.Mesh(sign > 0 ? g : mirrored(g), vertexToon());
}

export function rocketGroup(tier) {
  const r = ROCKETS[tier];
  const grp = new THREE.Group();
  if (!r) return grp;
  const b = new Builder();
  const along = (x, len, back, front, color) => b.add(G.cyl(front, back, 20), color, mat(x, 0, 0, 0, 0, -Math.PI / 2, [1, len, 1]), smooth);
  along(0, r.L, r.r, r.r, r.body);
  b.add(G.sphere(18, 12), r.nose, mat(r.L / 2, 0, 0, 0, 0, 0, [r.r * 1.7, r.r, r.r]), smooth);
  along(r.L * 0.22, 0.09, r.r * 1.05, r.r * 1.05, r.band);
  along(-r.L * 0.28, 0.09, r.r * 1.05, r.r * 1.05, r.band);
  along(-r.L / 2 - 0.08, 0.2, r.r * 1.02, r.r * 0.72, '#495057');
  if (r.jet) along(r.L / 2 + 0.02, 0.14, r.r * 1.12, r.r * 1.12, '#212529');
  if (r.fins) {
    const fin = plate([[0.3, 0], [-0.22, 0.42], [-0.34, 0.42], [-0.22, 0]], 0.04);
    for (let i = 0; i < 3; i++) b.add(fin, r.fins, mat(-r.L / 2 + 0.2, 0, 0, (i / 3) * Math.PI * 2 - Math.PI / 2).multiply(mat(0, 0, r.r * 0.9)));
  }
  if (r.warp) for (let k = 0; k < 3; k++) along(-r.L * 0.12 + k * 0.2, 0.05, r.r * 1.08, r.r * 1.08, '#e0aaff');
  const body = new THREE.Mesh(b.build(), vertexToon());
  if (r.warp) {
    body.material = vertexToon().clone();
    body.material.emissive = new THREE.Color('#5a189a');
    body.material.emissiveIntensity = 0.4;
  }
  body.castShadow = true;
  grp.add(body);
  // Leather harness around the belly, like on the cover.
  const straps = new Builder();
  for (const [x, y, k] of [[0.28, 0.02, 0.92], [-0.3, -0.02, 0.86]]) straps.add(G.torus(0.05, Math.PI * 2, 32), STRAP, mat(x, y - 0.9 - r.r * 0.6, 0, 0, Math.PI / 2, 0, [k, k, 1.6]), smooth);
  grp.add(new THREE.Mesh(straps.build(), vertexToon()));
  // Flame: two nested additive cones behind the nozzle.
  const flame = new THREE.Group();
  const cone = (color, a, w, len, x) => {
    const m = new THREE.Mesh(G.cone(14), glow(color, a, true));
    m.rotation.z = Math.PI / 2;
    m.scale.set(r.r * w, len, r.r * w);
    m.position.x = x;
    flame.add(m);
  };
  cone(r.warp ? '#c77dff' : '#ff7b00', 0.85, 1.15, 1.7, -0.85);
  cone(r.warp ? '#ffffff' : '#ffe45c', 1, 0.65, 1.05, -0.55);
  flame.position.x = -r.L / 2 - 0.12;
  flame.visible = false;
  grp.add(flame);
  grp.userData.flame = flame;
  grp.position.set(-0.3, 0.9 + r.r * 0.6, 0);
  return grp;
}

const cap = (deg) => new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, (deg * Math.PI) / 180);
export function helmetMesh(tier) {
  if (!tier) return null;
  const b = new Builder();
  const at = (s, tilt = 0.42) => mat(0.5, 0.36, 0, 0, 0, tilt, s);
  if (tier === 1) { // flying cap with goggles
    b.add(cap(78), '#8d5a35', at([0.93, 0.86, 0.88]), smooth);
    for (const s of [1, -1]) {
      b.add(G.torus(0.22, Math.PI * 2, 20), '#d9a441', mat(1.02, 1.0, 0.21 * s, 0, Math.PI / 2 - 0.25 * s, 0, [0.17, 0.15, 0.17]).multiply(mat(0, 0, 0, 0.5)), smooth);
      b.add(G.sphere(12, 8), '#8fdcff', mat(1.0, 0.99, 0.21 * s, 0, 0, 0.7, [0.05, 0.14, 0.14]), smooth);
    }
  } else if (tier === 2) { // racing helmet
    b.add(cap(84), '#e63946', at([0.97, 0.9, 0.92]), smooth);
    b.add(G.torus(0.09, Math.PI, 20), '#ffffff', at(1).multiply(mat(0, 0, 0, 0, 0, 0, [0.95, 0.88, 1.6])), smooth);
    b.add(G.torus(0.07, Math.PI * 2, 28), '#7d1620', at(1).multiply(mat(0, 0.1, 0, Math.PI / 2, 0, 0, [0.95, 0.9, 0.9])), smooth);
  } else if (tier === 3) { // bullet
    b.add(cap(84), '#dee2e6', at([0.97, 0.94, 0.92]), smooth);
    b.add(G.cone(20), '#dee2e6', at(1).multiply(mat(0, 1.05, 0, 0, 0, 0, [0.38, 0.6, 0.38])), smooth);
    b.add(G.torus(0.07, Math.PI * 2, 28), '#3a86ff', at(1).multiply(mat(0, 0.1, 0, Math.PI / 2, 0, 0, [0.95, 0.9, 0.9])), smooth);
  } else { // nose cone over the snout
    b.add(G.cone(24), '#f8f9fa', mat(2.02, 0.16, 0, 0, 0, -Math.PI / 2 - 0.06, [0.44, 0.95, 0.44]), smooth);
    b.add(G.cyl(0.46, 0.46, 24), '#e63946', mat(1.56, 0.19, 0, 0, 0, -Math.PI / 2 - 0.06, [1, 0.16, 1]), smooth);
    b.add(G.sphere(10, 8), '#e63946', mat(2.48, 0.13, 0, 0, 0, 0, 0.09), smooth);
  }
  return b.mesh();
}
