import * as THREE from 'three';
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
export function RNG(seed) {
  let s = seed >>> 0;
  const r = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.range = (a, b) => a + (b - a) * r(); r.int = (a, b) => Math.floor(r.range(a, b + 1)); r.pick = a => a[Math.floor(r() * a.length)]; r.chance = p => r() < p; r.seek = n => { s = (seed + Math.imul(n, 0x6D2B79F5)) >>> 0; return r; }; // seek: carry on as if n numbers had been drawn already
  return r;
}
// Tileable value-noise fbm, 0..1
export function fbm(size, fx, fy, oct, seed) {
  const out = new Float32Array(size * size); let amp = 1, tot = 0; const rnd = RNG(seed);
  for (let o = 0; o < oct; o++) {
    const gx = fx << o, gy = fy << o; if (gx > size || gy > size) break;
    const g = new Float32Array(gx * gy); for (let i = 0; i < g.length; i++) g[i] = rnd();
    for (let y = 0; y < size; y++) {
      const v = y / size * gy, y0 = v | 0, y1 = (y0 + 1) % gy; let ty = v - y0; ty = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < size; x++) {
        const u = x / size * gx, x0 = u | 0, x1 = (x0 + 1) % gx; let tx = u - x0; tx = tx * tx * (3 - 2 * tx);
        const a = g[y0 * gx + x0], b = g[y0 * gx + x1], c = g[y1 * gx + x0], d = g[y1 * gx + x1];
        out[y * size + x] += amp * (a + (b - a) * tx + (c - a + (a - b - c + d) * tx) * ty);
      }
    }
    tot += amp; amp *= .5;
  }
  let lo = 9, hi = -9; for (let i = 0; i < out.length; i++) { out[i] /= tot; if (out[i] < lo) lo = out[i]; if (out[i] > hi) hi = out[i]; }
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / (hi - lo);
  return out;
}
const _c = new THREE.Color(), colCache = new Map();
export function lin(hex) { let v = colCache.get(hex); if (!v) { _c.set(hex); v = [_c.r, _c.g, _c.b]; colCache.set(hex, v); } return v; }

// Vertex-coloured geometry builder. rm = roughness, metalness, paint mask, night glow
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _n3 = new THREE.Matrix3();
const G = {};
const prim = (k, f) => G[k] || (G[k] = f());
export function xf(x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) { return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz)); }
// 0 paint or plastic, 1 plaster and concrete, 2 wood (3 and 4 are the same with the grain along y and z), 5 bark, 6 bare metal, 7 cloth, 8 brickwork
const KIND = { paint: 0, wall: 1, wood: 2, bark: 5, metal: 6, cloth: 7, brick: 8, dark: 9 }, AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1);
function madeOf(c, r, me, pa, gl) { if (gl > 0) return 0; if (me > .15) return 6; const rg = c[0] / (c[1] + 1e-4), gb = c[1] / (c[2] + 1e-4); if (r > .55 && c[0] < .5 && rg > 1.3 && rg < 3.1 && gb > 1.25 && gb < 4) return 2; return r > .67 ? 1 : 0; }
// four 16-bit numbers per corner instead of floats, 0..top (the fourth is 1 when there are only three)
function short4(a, s, n, top) { const K = 65535 / top; for (let i = 0; i < a.length; i++) if (a[i] > top || a[i] < 0) { const f = new Float32Array(n * 4); for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) f[i * 4 + k] = (k < s ? a[i * s + k] : 1) / top; return new THREE.BufferAttribute(f, 4); }
  const o = new Uint16Array(n * 4); for (let i = 0, k = 0, j = 0; i < n; i++, k += s, j += 4) { o[j] = a[k] * K + .5; o[j + 1] = a[k + 1] * K + .5; o[j + 2] = a[k + 2] * K + .5; o[j + 3] = s < 4 ? 65535 : a[k + 3] * K + .5; } return new THREE.BufferAttribute(o, 4, true); }
// the graphics card has its own copy, so the page can let go of this one
function drop() { this.array = null; }
export function free(g) { for (const k in g.attributes) g.attributes[k].onUpload(drop); if (g.index) g.index.onUpload(drop); }
const THIN = 7; // a bar counts as this many times its width
export class Builder {
  constructor() { this.P = []; this.N = []; this.C = []; this.R = []; this.I = []; this.U = []; this.L = []; this.c = [1, 1, 1]; this.r = .8; this.me = 0; this.pa = 0; this.gl = 0; this.k = 0; this.base = null; }
  mat(hex, r = .8, me = 0, pa = 0, gl = 0) { this.c = Array.isArray(hex) ? hex : lin(hex); this.r = r; this.me = me; this.pa = pa; this.gl = gl; this.k = Array.isArray(hex) ? (gl > 0 ? 0 : me > .15 ? 6 : r > .67 ? 1 : 0) : madeOf(this.c, r, me, pa, gl); return this; }
  as(k) { this.k = KIND[k]; return this; }
  geo(g, m, ax) {
    const off = this.P.length / 3, p = g.attributes.position, n = g.attributes.normal; const M = this.base ? _m.multiplyMatrices(this.base, m) : _m.copy(m); _n3.getNormalMatrix(M);
    const flip = M.determinant() < 0; let kd = this.k; if (kd === 2) { _v.copy(ax || AY).transformDirection(M); const a = Math.abs(_v.x), b = Math.abs(_v.y), c = Math.abs(_v.z); kd = b > a && b > c ? 3 : a > c ? 2 : 4; } const pk = this.pa + kd * 2;
    for (let i = 0; i < p.count; i++) {
      _v.fromBufferAttribute(p, i).applyMatrix4(M); this.P.push(_v.x, _v.y, _v.z);
      _v.fromBufferAttribute(n, i).applyMatrix3(_n3).normalize(); this.N.push(_v.x, _v.y, _v.z);
      this.C.push(this.c[0], this.c[1], this.c[2]); this.R.push(this.r, this.me, pk, this.gl); if (this.tx) this.U.push(this.tx[0], this.tx[1]); if (this.Wh) this.Wh.push(this.wh[0], this.wh[1]);
    }
    const ix = g.index; const cnt = ix ? ix.count : p.count; if (this.Z) { if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox, e = M.elements, s = i => (b.max.getComponent(i) - b.min.getComponent(i)) * Math.hypot(e[i * 4], e[i * 4 + 1], e[i * 4 + 2]), d = [s(0), s(1), s(2)].sort((x, y) => y - x); b.getCenter(_v).applyMatrix4(M); const t = this.I.length / 3; this.Z.push(t, t + cnt / 3, Math.min(d[0], d[1] * THIN), _v.x, _v.z); }
    for (let i = 0; i < cnt; i += 3) { const a = ix ? ix.getX(i) : i, b = ix ? ix.getX(i + 1) : i + 1, c = ix ? ix.getX(i + 2) : i + 2; flip ? this.I.push(off + a, off + c, off + b) : this.I.push(off + a, off + b, off + c); }
    return this;
  }
  box(x, y, z, sx, sy, sz, ry = 0, rx = 0, rz = 0) { return this.geo(prim('box', () => new THREE.BoxGeometry(1, 1, 1)), xf(x, y, z, sx, sy, sz, rx, ry, rz), sx > sy && sx > sz ? AX : sz > sy ? AZ : AY); }
  cyl(x, y, z, r, h, seg = 8, rx = 0, ry = 0, rz = 0, top = 1) { return this.geo(prim('c' + seg + '_' + top, () => new THREE.CylinderGeometry(top, 1, 1, seg)), xf(x, y, z, r, h, r, rx, ry, rz)); }
  sph(x, y, z, sx, sy = sx, sz = sx, seg = 10) { return this.geo(prim('s' + seg, () => new THREE.SphereGeometry(1, seg, Math.max(4, seg * .7 | 0))), xf(x, y, z, sx, sy, sz)); }
  lathe(pts, x, y, z, seg = 12, s = 1) { return this.geo(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg), xf(x, y, z, s, s, s)); }
  bar(a, b, r, seg = 5) { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(); const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return this.geo(prim('c' + seg + '_1', () => new THREE.CylinderGeometry(1, 1, 1, seg)), new THREE.Matrix4().compose(new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), q, new THREE.Vector3(r, l, r))); }
  // Textured quad: origin o, edge vectors a (right) and b (up), uv origin/size, layer
  quad(o, a, b, uv, layer = 0, tint = this.c) {
    const off = this.P.length / 3; let nx = a[1] * b[2] - a[2] * b[1], ny = a[2] * b[0] - a[0] * b[2], nz = a[0] * b[1] - a[1] * b[0]; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    this.P.push(o[0], o[1], o[2], o[0] + a[0], o[1] + a[1], o[2] + a[2], o[0] + a[0] + b[0], o[1] + a[1] + b[1], o[2] + a[2] + b[2], o[0] + b[0], o[1] + b[1], o[2] + b[2]);
    for (let i = 0; i < 4; i++) { this.N.push(nx, ny, nz); this.C.push(tint[0], tint[1], tint[2]); this.R.push(this.r, this.me, this.pa, this.gl); this.L.push(layer); }
    const [u, v, w, h] = uv; this.U.push(u, v, u + w, v, u + w, v + h, u, v + h); this.I.push(off, off + 1, off + 2, off, off + 2, off + 3); return this;
  }
  // textured triangles: points [x, y, z], texture places [u, v], corners by number (counter-clockwise from outside)
  tris(P, T, I, layer, tint = this.c) { const o = this.P.length / 3, V = P.map(p => new THREE.Vector3(...p)), N = P.map(() => new THREE.Vector3()), a = new THREE.Vector3(), b = new THREE.Vector3(); for (let i = 0; i < I.length; i += 3) { a.subVectors(V[I[i + 1]], V[I[i]]); b.subVectors(V[I[i + 2]], V[I[i]]); a.cross(b); for (let k = 0; k < 3; k++) N[I[i + k]].add(a); } P.forEach((p, i) => { const n = N[i].normalize(); this.P.push(...p); this.N.push(n.x, n.y, n.z); this.C.push(...tint); this.R.push(this.r, this.me, this.pa, this.gl); this.L.push(layer); this.U.push(...T[i]); }); for (const i of I) this.I.push(o + i); return this; }
  clear() { this.P = []; this.N = []; this.C = []; this.R = []; this.I = []; this.U = []; this.L = []; if (this.Z) this.Z = []; } // something may still hold on to the builder
  get empty() { return this.P.length === 0; }
  build() {
    const g = new THREE.BufferGeometry(), f = (n, a, s) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), s)), n = this.P.length / 3;
    f('position', this.P, 3); const N = new Int8Array(n * 4); for (let i = 0, j = 0; i < n * 3; i += 3, j += 4) { N[j] = Math.round(this.N[i] * 127); N[j + 1] = Math.round(this.N[i + 1] * 127); N[j + 2] = Math.round(this.N[i + 2] * 127); }
    g.setAttribute('normal', this.fine ? new THREE.BufferAttribute(new Float32Array(this.N), 3) : new THREE.BufferAttribute(N, 4, true)); g.setAttribute('color', short4(this.C, 3, n, 1)); g.setAttribute('rmq', short4(this.R, 4, n, 32));
    if (this.U.length / 2 === this.P.length / 3) f('uv', this.U, 2); if (!this.tx && this.L.length === this.P.length / 3) f('layer', this.L, 1); if (this.Wh) f('wh', this.Wh, 2);
    g.setIndex(this.P.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.I), 1) : new THREE.BufferAttribute(new Uint16Array(this.I), 1)); g.computeBoundingSphere(); return g;
  }
}
// Smooth surface from f(u, v) -> [x, y, z]; two = visible from both sides
export function surf(nu, nv, f, two = false) {
  const P = [], I = [], key = new Map(), W = nu + 1; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(...f(i / nu, j / nv)); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * W + i, b = a + 1, c = a + W, d = c + 1; I.push(a, b, d, a, d, c); }
  const n = P.length / 3, id = new Uint32Array(n), N = new Float32Array(P.length); for (let i = 0; i < n; i++) { const k = [0, 1, 2].map(q => Math.round(P[i * 3 + q] * 5e3)).join(); if (!key.has(k)) key.set(k, i); id[i] = key.get(k); }
  for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3], ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const q of [I[t], I[t + 1], I[t + 2]]) { const o = id[q] * 3; N[o] += x; N[o + 1] += y; N[o + 2] += z; } }
  const p = [], m = []; for (let i = 0; i < n; i++) { const o = id[i] * 3, l = Math.hypot(N[o], N[o + 1], N[o + 2]) || 1; p.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); m.push(N[o] / l, N[o + 1] / l, N[o + 2] / l); } if (two) { for (let i = 0; i < n; i++) { p.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); m.push(-m[i * 3], -m[i * 3 + 1], -m[i * 3 + 2]); } const L = I.length; for (let t = 0; t < L; t += 3) I.push(I[t] + n, I[t + 2] + n, I[t + 1] + n); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(m, 3)); g.setIndex(I); return g;
}
// Flat-oval bar along a path. o.s = width direction, or o.n = thickness direction
export function sweep(pts, w, t, o = { s: [1, 0, 0] }, seg = 6) {
  const V = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], U = a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); }; const fr = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], T = U([b[0] - a[0], b[1] - a[1], b[2] - a[2]]); const N = o.n ? U(o.n) : U(V(T, o.s)), S = U(V(N, T)); return [p, S, U(V(T, S))]; });
  return surf(seg, pts.length - 1, (u, v) => { const [p, S, N] = fr[Math.round(v * (pts.length - 1))], a = -u * 6.28318, c = Math.cos(a) * w / 2, s = Math.sin(a) * t / 2; return [p[0] + S[0] * c + N[0] * s, p[1] + S[1] * c + N[1] * s, p[2] + S[2] * c + N[2] * s]; });
}
// Soft contact shadows under vehicles, animals and street objects, one draw for all of them
export class Blobs {
  constructor(scene, cap = 220) { const g = new THREE.PlaneGeometry(2, 2); g.rotateX(-Math.PI / 2); this.cap = cap; this.n = 0; this.m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, vertexShader: 'varying vec2 vP; varying vec2 vS; varying float vK; void main() { vS = vec2( length( instanceMatrix[ 0 ].xyz ), length( instanceMatrix[ 2 ].xyz ) ); vP = position.xz * vS; vec4 w = instanceMatrix * vec4( position, 1.0 ); float R = max( vS.x, vS.y ); vK = instanceMatrix[ 1 ].y * ( 1.0 - smoothstep( 12.0 + R * 14.0, 24.0 + R * 24.0, distance( w.xyz, cameraPosition ) ) ); gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: 'varying vec2 vP; varying vec2 vS; varying float vK; void main() { float R = min( .75, min( vS.x, vS.y ) * .92 ); vec2 q = abs( vP ) - ( vS - R ); float d = length( max( q, 0.0 ) ) + min( max( q.x, q.y ), 0.0 ); gl_FragColor = vec4( 0.0, 0.0, 0.0, vK * ( 1.0 - smoothstep( -.16 * R, R, d ) ) ); }' }), cap); this.m.frustumCulled = false; this.m.renderOrder = 2; this.m.count = 0; scene.add(this.m); }
  add(x, y, z, yaw, hx, hz, k = .78) { if (this.n >= this.cap) return; const B = this.m.instanceMatrix.array, o = this.n++ * 16, c = Math.cos(yaw), s = Math.sin(yaw); B.fill(0, o, o + 16); B[o] = c * hx; B[o + 2] = -s * hx; B[o + 5] = k; B[o + 8] = s * hz; B[o + 10] = c * hz; B[o + 12] = x; B[o + 13] = y; B[o + 14] = z; B[o + 15] = 1; }
  flush() { this.m.count = this.n; this.m.visible = this.n > 0; this.m.instanceMatrix.clearUpdateRanges(); this.m.instanceMatrix.addUpdateRange(0, this.n * 16); this.m.instanceMatrix.needsUpdate = true; this.n = 0; }
}
// Instanced pool with its own frustum / distance culling and LODs
const _sph = new THREE.Sphere();
export class Pool {
  constructor(scene, lods, cap, { radius = 1, cy = 0, maxDist = 400, cast = true, keep = 26, plain = false } = {}) { this.plain = plain;
    this.items = []; this.radius = radius; this.cy = cy; this.maxDist = maxDist; this.keep = keep;
    this.lods = lods.map(l => {
      const g = l.geo.clone(); const im = new THREE.InstancedMesh(g, l.mat, cap); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      const ic = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4).fill(1), 4); ic.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iCol', ic);
      im.frustumCulled = false; im.castShadow = cast; im.receiveShadow = true; im.count = 0; if (l.depth) im.customDepthMaterial = l.depth; scene.add(im);
      return { im, ic, far: l.far || 1e9 };
    });
  }
  add(x, y, z, ry = 0, s = 1, col = [1, 1, 1]) { const it = { p: { x, y, z }, q: { x: 0, y: Math.sin(ry / 2), z: 0, w: Math.cos(ry / 2) }, s, col, hidden: false }; this.items.push(it); return it; }
  remove(it) { const i = this.items.indexOf(it); if (i >= 0) this.items.splice(i, 1); }
  update(fr, cam, all = false, scale = 1) {
    for (const l of this.lods) l.n = 0; const md = this.maxDist * scale, md2 = md * md, k2 = this.keep * this.keep;
    for (const it of this.items) {
      if (it.hidden) continue; const dx = it.p.x - cam.x, dz = it.p.z - cam.z, d2 = dx * dx + dz * dz; let L = 0;
      if (!all) { if (d2 > md2) continue; if (d2 > k2) { _sph.center.set(it.p.x, it.p.y + this.cy * it.s, it.p.z); _sph.radius = this.radius * it.s; if (!fr.intersectsSphere(_sph)) continue; } while (L < this.lods.length - 1 && d2 > (this.lods[L].far * scale) ** 2) L++; }
      const l = this.lods[L], o = l.n * 16, a = l.im.instanceMatrix.array, q = it.q, s = it.s; if (o >= a.length) continue;
      const x2 = q.x + q.x, y2 = q.y + q.y, z2 = q.z + q.z, xx = q.x * x2, xy = q.x * y2, xz = q.x * z2, yy = q.y * y2, yz = q.y * z2, zz = q.z * z2, wx = q.w * x2, wy = q.w * y2, wz = q.w * z2;
      a[o] = (1 - yy - zz) * s; a[o + 1] = (xy + wz) * s; a[o + 2] = (xz - wy) * s; a[o + 3] = 0; a[o + 4] = (xy - wz) * s; a[o + 5] = (1 - xx - zz) * s; a[o + 6] = (yz + wx) * s; a[o + 7] = 0; a[o + 8] = (xz + wy) * s; a[o + 9] = (yz - wx) * s; a[o + 10] = (1 - xx - yy) * s; a[o + 11] = 0; a[o + 12] = it.p.x; a[o + 13] = it.p.y; a[o + 14] = it.p.z; a[o + 15] = 1;
      const c = l.ic.array, k = l.n * 4; if (!this.plain) { c[k] = it.col[0]; c[k + 1] = it.col[1]; c[k + 2] = it.col[2]; c[k + 3] = it.spin || 0; } l.n++;
    }
    for (const l of this.lods) { l.im.count = l.n; l.im.visible = l.n > 0; if (l.n) { l.im.instanceMatrix.clearUpdateRanges(); l.im.instanceMatrix.addUpdateRange(0, l.n * 16); l.im.instanceMatrix.needsUpdate = true; if (this.plain) continue; l.ic.clearUpdateRanges(); l.ic.addUpdateRange(0, l.n * 4); l.ic.needsUpdate = true; } }
  }
}
