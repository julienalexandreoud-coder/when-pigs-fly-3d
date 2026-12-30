// Characters modelled in Blender (tools/blender/characters.py), unpacked from
// one data module. Every vertex knows its "ink" (which paint it gets) and how
// shaded its spot is, so one model takes any skin without new files.

import { THREE } from './kit.js';
import { PARTS, DATA } from './characters.data.js';

let bytes = null;
function buffer() {
  if (!bytes) bytes = Uint8Array.from(atob(DATA), (c) => c.charCodeAt(0)).buffer;
  return bytes;
}

const cache = new Map();
// Geometry of a modelled part (shared: never dispose it).
export function partGeometry(name) {
  const hit = cache.get(name);
  if (hit) return hit;
  const p = PARTS[name];
  if (!p) throw new Error(`unknown modelled part "${name}"`);
  const buf = buffer();
  let at = p.at;
  const take = (Type, n) => {
    const a = new Type(buf, at, n);
    at += n * Type.BYTES_PER_ELEMENT;
    return a;
  };
  const pos = Float32Array.from(take(Int16Array, p.verts * 3), (v) => (v / 32767) * p.size);
  const idx = take(Uint16Array, p.index);
  const nrm = take(Int8Array, p.verts * 3);
  const ink = take(Uint8Array, p.verts);
  const ao = take(Uint8Array, p.verts);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3, true));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  g.userData = { shared: true, ink, ao, inks: p.inks };
  cache.set(name, g);
  return g;
}

const SHADE = new THREE.Color('#a04a68');
const tmp = new THREE.Color();
// A copy of a part in the given colours. palette: { ink name: css colour }.
// spots: { color, balls: [[x, y, z, r], ...] } paints patches on the "body" ink.
export function paintedPart(name, palette, spots = null) {
  const base = partGeometry(name);
  const { ink, ao, inks } = base.userData;
  const paints = inks.map((k) => new THREE.Color(palette[k] || '#ff00ff'));
  const spotColor = spots && new THREE.Color(spots.color);
  const bodyInk = inks.indexOf('body');
  const pos = base.attributes.position;
  const col = new Float32Array(ink.length * 3);
  for (let i = 0; i < ink.length; i++) {
    tmp.copy(paints[ink[i]]);
    if (spotColor && ink[i] === bodyInk) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      if (spots.balls.some(([a, b, c, r]) => Math.hypot(x - a, y - b, z - c) < r)) tmp.copy(spotColor);
    }
    // Shaded creases go darker and warmer, never grey.
    const dark = (1 - ao[i] / 255) * 0.7;
    tmp.setRGB(tmp.r * (1 - dark + dark * SHADE.r), tmp.g * (1 - dark + dark * SHADE.g), tmp.b * (1 - dark + dark * SHADE.b));
    tmp.toArray(col, i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', pos);
  g.setAttribute('normal', base.attributes.normal);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(base.index);
  g.boundingSphere = base.boundingSphere;
  return g;
}

// Soft toy-like surface with a light edge against the sky (no black outline).
export function toyMaterial({ rim = 0.42, roughness = 0.62, metalness = 0, emissive = null, emissiveIntensity = 0 } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness });
  if (emissive) {
    m.emissive = new THREE.Color(emissive);
    m.emissiveIntensity = emissiveIntensity;
  }
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      float rimEdge = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 2.6);
      outgoingLight += diffuseColor.rgb * diffuseColor.rgb * 0.2; // warm fill, keeps the shade side clean
      outgoingLight += (diffuseColor.rgb * 0.5 + 0.5) * rimEdge * ${rim.toFixed(2)} * (0.45 + 0.55 * clamp(normal.y + 0.35, 0.0, 1.0));
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `toy${rim}`;
  return m;
}
