"""Sculpting kit: a shape is a distance field, a function P[N,3] -> metres (negative inside).
Fields melt into each other, become ONE skin, are cut exactly along colour borders ("inks")
and carry the field's own normals plus baked contact shade. Axes are the game's: +x forward,
+y up, +z towards the camera. Needs Blender's Python (numpy, openvdb, bmesh)."""
import base64
import json
import math

import bmesh
import bpy
import numpy as np
import openvdb

EPS = .004


def A(*v): return np.array(v, np.float32)
def norm(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


# ---------------------------------------------------------------- fields
def rot(rx=0, ry=0, rz=0):
    cx, sx, cy, sy, cz, sz = math.cos(rx), math.sin(rx), math.cos(ry), math.sin(ry), math.cos(rz), math.sin(rz)
    return (np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]]) @ np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
            @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])).astype(np.float32)


def local(P, c, r):
    q = P - A(*c)
    return q if r is None else q @ rot(*r)


def ell(c, s, r=None):
    s = A(*s)

    def f(P):
        q = local(P, c, r)
        k0 = np.linalg.norm(q / s, axis=1)
        k1 = np.linalg.norm(q / (s * s), axis=1)
        return k0 * (k0 - 1) / np.maximum(k1, 1e-6)
    return f


def ball(c, r): return lambda P: np.linalg.norm(P - A(*c), axis=1) - r


def brick(c, half, round_=.02, r=None):
    h = A(*half) - round_

    def f(P):
        q = np.abs(local(P, c, r)) - h
        return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - round_
    return f


def tin(c, R, half, round_=.01, r=None, axis=1):
    """Cylinder with rounded edges along `axis`."""
    o = [i for i in range(3) if i != axis]

    def f(P):
        q = local(P, c, r)
        a = np.stack([np.hypot(q[:, o[0]], q[:, o[1]]) - R + round_, np.abs(q[:, axis]) - half + round_], 1)
        return np.linalg.norm(np.maximum(a, 0), axis=1) + np.minimum(a.max(1), 0) - round_
    return f


def curve(rows, sub):
    """Catmull-Rom through points."""
    out, n = [], len(rows)
    for i in range(n - 1):
        a, b, c, d = rows[max(0, i - 1)], rows[i], rows[i + 1], rows[min(n - 1, i + 2)]
        for k in range(sub):
            t = k / sub
            out.append(tuple(.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t ** 3)
                             for p, q, r, s in zip(a, b, c, d)))
    return out + [tuple(rows[-1])]


def limb(pts, radii, flat=None, sub=6):
    """Round tapering shape along points; flat = (direction, factor < 1) squeezes it."""
    pts = np.array(pts, np.float32)
    S = None
    if flat is not None:
        n = norm(A(*flat[0]))
        S = np.eye(3, dtype=np.float32) + np.outer(n, n) * (1 / flat[1] - 1)
        c0 = pts.mean(0)
        pts = (pts - c0) @ S + c0
    line = np.array(curve([tuple(p) for p in pts], sub) if len(pts) > 2 else pts, np.float32)
    a, b = line[:-1], line[1:]
    L = np.linalg.norm(b - a, axis=1)
    at = np.concatenate([[0], np.cumsum(L)])
    T = (b - a) / L[:, None]
    xs = np.linspace(0, 1, len(radii))

    def f(P):
        q = P if S is None else (P - c0) @ S + c0
        best = np.full(len(q), 1e9, np.float32)
        t = np.zeros(len(q), np.float32)
        for i in range(len(a)):
            d = q - a[i]
            h = np.clip(d @ T[i] / L[i], 0, 1)
            e = d - h[:, None] * (b[i] - a[i])
            dd = np.einsum('ij,ij->i', e, e)
            w = dd < best
            best[w] = dd[w]
            t[w] = (at[i] + h[w] * L[i]) / at[-1]
        return (np.sqrt(best) - np.interp(t, xs, radii)) * (1 if S is None else flat[1])
    return f


def melt2(a, b, k):
    if k <= 0:
        return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * .25


def melt(k, *fs):
    def f(P):
        d = fs[0](P)
        for g in fs[1:]:
            d = melt2(d, g(P), k)
        return d
    return f


def cut(a, b, k=0): return lambda P: -melt2(-a(P), b(P), k)
def grow(f, r): return lambda P: f(P) - r
def sym(f):
    """The same shape on both sides (z and -z)."""
    def g(P):
        Q = P.copy()
        Q[:, 2] = np.abs(Q[:, 2])
        return f(Q)
    return g


def grad(f, P, e=EPS):
    P = np.asarray(P, np.float32)
    return np.stack([f(P + A(*o)) - f(P - A(*o)) for o in ((e, 0, 0), (0, e, 0), (0, 0, e))], 1) / (2 * e)


def settle(f, P, steps=2):
    for _ in range(steps):
        g = grad(f, P)
        P = P - g * (f(P) / np.maximum((g * g).sum(1), .2))[:, None]
    return P


# ---------------------------------------------------------------- skin
PARTS = {}


def co(bm): return np.array([v.co for v in bm.verts], np.float32)


def split_at(bm, f, border, index):
    """Cuts the mesh where `border` changes sign and inks the negative side."""
    bm.verts.ensure_lookup_table()
    bm.verts.index_update()
    g = border(co(bm))
    new = []
    for e in list(bm.edges):
        a, b = e.verts
        ga, gb = g[a.index], g[b.index]
        if ga * gb < 0 and .06 < ga / (ga - gb) < .94:
            new.append((e, a, ga / (ga - gb)))
    fresh = [bmesh.utils.edge_split(e, a, float(t))[1] for e, a, t in new]
    if fresh:
        for v, q in zip(fresh, settle(f, np.array([v.co for v in fresh], np.float32), 1)):
            v.co = q
        bmesh.ops.connect_verts(bm, verts=fresh)
    bmesh.ops.triangulate(bm, faces=[q for q in bm.faces if len(q.verts) > 3])
    faces = list(bm.faces)
    side = border(np.array([q.calc_center_median() for q in faces], np.float32))
    for q, s in zip(faces, side):
        if s < 0:
            q.material_index = index


def skin(name, f, lo, hi, h, tris, ink, inks=(), shade_with=None, pivot=(0, 0, 0)):
    """The field as one mesh of about `tris` triangles, stored as PARTS[name].
    inks: (name, border field) painted one after the other where border < 0.
    shade_with: field used for the contact shade (default: the shape itself)."""
    lo, n = A(*lo), np.ceil((A(*hi) - A(*lo)) / h).astype(int)
    I = np.stack(np.meshgrid(*[np.arange(k) for k in n], indexing='ij'), -1).reshape(-1, 3)
    D = np.concatenate([f((I[k:k + 300000] * h + lo).astype(np.float32)) for k in range(0, len(I), 300000)])
    grid = openvdb.FloatGrid(h * 4)
    grid.copyFromArray(D.reshape(n).astype(np.float32))
    grid.transform = openvdb.createLinearTransform(h)
    pts, tri, quad = grid.convertToPolygons(0.0, 0.0)
    pts = settle(f, pts + lo, 1)
    me = bpy.data.meshes.new(name)
    me.from_pydata(pts.tolist(), [], tri.tolist() + quad.tolist())
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    me.calc_loop_triangles()
    have = len(me.loop_triangles)
    if have > tris:
        md = ob.modifiers.new('d', 'DECIMATE')
        md.ratio = tris / have
        md.use_collapse_triangulate = True
        dg = bpy.context.evaluated_depsgraph_get()
        dg.update()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), depsgraph=dg)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    for v, p in zip(bm.verts, settle(f, co(bm), 2)):
        v.co = p
    names = [ink]
    for k, border in inks:
        if k not in names:
            names.append(k)
        split_at(bm, f, border, names.index(k))
    store(name, bm, f, names, shade_with or f, pivot)
    bm.free()
    bpy.data.objects.remove(ob)


def store(name, bm, f, names, shade, pivot):
    P = co(bm)
    N = norm(grad(f, P))
    # Contact shade: how much closer the surface stays than open air would be.
    ao = np.ones(len(P))
    for d, w in ((.08, .35), (.2, .35), (.42, .3)):
        ao -= w * np.clip(1 - shade(P + N * d) / d, 0, 1)
    bm.verts.index_update()
    bm.normal_update()
    faces = [([v.index for v in q.verts], q.material_index, np.array(q.normal)) for q in bm.faces if q.calc_area() > 1e-8]
    flip = sum(float(n @ N[i[0]]) for i, _, n in faces) < 0
    key, rows, idx = {}, [], []
    for i, m, _ in faces:
        for v in (reversed(i) if flip else i):
            k = (v, m)
            if k not in key:
                key[k] = len(rows)
                rows.append(k)
            idx.append(key[k])
    v = np.array([r[0] for r in rows])
    PARTS[name] = dict(pos=P[v] - A(*pivot), nrm=N[v], ao=np.clip(ao[v], 0, 1), ink=np.array([r[1] for r in rows]), idx=np.array(idx), inks=names, pivot=list(pivot))
    print(f'  {name}: {len(idx) // 3} tris, {len(rows)} verts, {names}')


def export(path, note):
    """Writes PARTS as a JS module: 16-bit positions, 8-bit normals, inks and shade."""
    out, blob = {}, b''
    for name, p in PARTS.items():
        size = float(np.abs(p['pos']).max()) or 1.0
        chunks = [np.round(p['pos'] / size * 32767).astype('<i2').tobytes(), p['idx'].astype('<u2').tobytes(),
                  np.round(p['nrm'] * 127).astype('i1').tobytes(), p['ink'].astype('u1').tobytes(), np.round(p['ao'] * 255).astype('u1').tobytes()]
        out[name] = dict(at=len(blob), verts=len(p['ink']), index=len(p['idx']), size=round(size, 5), inks=p['inks'], pivot=[round(float(x), 4) for x in p['pivot']])
        blob += b''.join(chunks)
        blob += b'\0' * (-len(blob) % 4)
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(f'// Generated by {note}. Do not edit by hand.\n')
        f.write(f'export const PARTS = {json.dumps(out)};\n')
        f.write(f"export const DATA = '{base64.b64encode(blob).decode()}';\n")
    print(f'{path}: {len(blob) / 1024:.0f} KB raw, {sum(p["index"] for p in out.values()) // 3} tris')
