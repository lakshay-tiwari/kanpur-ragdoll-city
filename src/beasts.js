// Cows, goats and street dogs: they doze, graze, wander and get out of the way in their own time
import RAPIER from '@dimforge/rapier3d-compat';
import { RNG, Pool, clamp, damp, angDiff } from './util.js';
import { blocks, city, X0, X1, Z1, WX, WZ } from './city.js';
import { groundAt } from './peds.js';
import { GR, grp } from './people.js';
import { thing, beastMat } from './things.js';
const r = RNG(404), Q = { x: .7071, y: 0, z: 0, w: .7071 };
const KIND = {
  cow: { cyc: 1.45, swing: .3, v: .55, run: 1.5, turn: .9, R: .75, hx: .46, hz: 1.05, drop: .56, neck: 1.0, head: -.15, lieH: [-.5, .8, -1.75], lieF: [0, -1.5, 2.85], far: 24, rad: 1.7, home: 16, size: [.96, 1.08], lie: .42, coat: () => (r.chance(.3) ? 2 : 0) + r.range(.86, 1.06), dist: 160 },
  goat: { cyc: .78, swing: .32, v: .6, run: 3.2, turn: 2.6, R: .4, hx: .24, hz: .6, drop: .33, neck: 1.25, head: -.2, lieH: [-.95, 1.5, -2.2], lieF: [.6, -2.1, 2.7], far: 13, rad: .9, home: 6, size: [.78, .98], lie: .35, coat: () => r.pick([1, .92, .6, .42]) * r.range(.94, 1.06), dist: 85 },
  dog: { cyc: .74, swing: .34, v: .85, run: 4.1, turn: 3.4, R: .35, hx: .22, hz: .55, drop: 0, neck: 1.1, head: -.3, side: -.28, roll: 1.5, mid: .42, flat: .12, lieH: [-.12, .3, -.3], lieF: [-.2, -.12, .3], far: 13, rad: .9, home: 22, size: [.72, .86], lie: .5, coat: () => r.pick([1, 1.12, .85, .55]) * r.range(.94, 1.06), dist: 85 },
};
export class Beasts {
  constructor(G) {
    this.G = G; this.list = []; this.pools = {}; for (const k in KIND) { const K = KIND[k], [mat, depth] = beastMat(k, K), g = thing(k); this.pools[k] = new Pool(G.scene, [{ geo: g[0], mat, depth, far: K.far }, { geo: g[1], mat, depth }], 24, { radius: K.rad, cy: .6, maxDist: K.dist }); }
    for (const [x, z, y] of [[-9, 27, .8], [22, -37, 1.6], [-60, 8, .3], [70, -90, 2], [8, 62, 4], [-110, 60, 1], [120, 30, 3], [-134, -150, 2.4], [-226, -30, 1.2], [-403, -150, .4], [-330, -180, 2], [-470, -37, 4.4], [60, 110, 5]]) this.add('cow', x, z, y);
    // dogs sleep on the footpath by the kerb, goats keep together
    const side = (b, k, u, i) => [k === 0 ? b.x0 + (b.x1 - b.x0) * u : k === 2 ? b.x0 + (b.x1 - b.x0) * u : k === 1 ? b.x1 - i : b.x0 + i, k === 0 ? b.z0 + i : k === 2 ? b.z1 - i : b.z0 + (b.z1 - b.z0) * u]; const spot = (b, n = 30) => { for (let t = 0; t < n; t++) { const p = side(b, r.int(0, 3), r.range(.12, .88), r.range(.6, 1.9)); if (this.clear(p[0], p[1], .7)) return p; } return null; };
    for (const p of [[-18.5, 25], [-6, 38]]) if (this.clear(...p, .5)) this.add('dog', ...p, r() * 6); blocks.forEach((b, i) => { if (b.type === 'mall' || i % 2) return; const p = spot(b); if (p) this.add('dog', p[0], p[1], r() * 6); });
    for (const b of [blocks.find(b => b.type === 'park'), ...blocks.filter(b => b.type === 'res').filter((b, i) => i % 3 === 1)]) { const p = b.type === 'park' ? [b.x0 + 9, b.z1 - 9] : spot(b); if (p) for (let i = 0; i < 3; i++) { const x = p[0] + r.range(-1.6, 1.6), z = p[1] + r.range(-1.6, 1.6); if (this.clear(x, z, .5)) this.add('goat', x, z, r() * 6); } }
    G.cows = this.list.filter(c => c.kind === 'cow');
  }
  add(kind, x, z, y) {
    const K = KIND[kind], s = r.range(...K.size), it = this.pools[kind].add(x, groundAt(x, z), z, y, s, [K.coat(), 0, 0]); it.spin = r() * 6; const c = { kind, K, s, it, p: { x, y: it.p.y, z }, y, t: r() * 9, st: 'stand', lie: 0, head: 0, amp: 0, v: 0, go: 0, road: 0, hx: x, hz: z, hw: K.hx, hl: K.hz * .7 }; if (r.chance(K.lie) && this.off(x, z)) { c.st = 'lie'; c.lie = 1; c.t = r.range(25, 90); }
    if (kind === 'cow') { const W = this.G.world, b = c.b = W.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, it.p.y - .5 * c.lie, z).setRotation(it.q)), g = grp(GR.WORLD, 0xffff); W.createCollider(RAPIER.ColliderDesc.capsule(.55, .36).setRotation(Q).setTranslation(0, .95, .05).setCollisionGroups(g), b); W.createCollider(RAPIER.ColliderDesc.cuboid(.22, .4, .7).setTranslation(0, .4, 0).setCollisionGroups(g), b); W.createCollider(RAPIER.ColliderDesc.cuboid(.15, .55, .26).setTranslation(0, .85, 1.14).setCollisionGroups(g), b); }
    this.place(c); it.col[2] = c.lie; this.list.push(c); return c;
  }
  // cows and goats tuck their legs under, dogs flop over on one side
  place(c) { const K = c.K, q = c.it.q, p = c.it.p, sy = Math.sin(c.y / 2), cy = Math.cos(c.y / 2); if (!K.roll || !c.lie) { q.x = q.z = 0; q.y = sy; q.w = cy; p.x = c.p.x; p.y = c.p.y; p.z = c.p.z; return; } const t = c.lie * c.lie * (3 - 2 * c.lie), a = K.roll * t, s = Math.sin(a / 2), k = Math.cos(a / 2), h = K.mid * c.s, dx = h * Math.sin(a); q.x = sy * s; q.y = sy * k; q.z = cy * s; q.w = cy * k; p.x = c.p.x + Math.cos(c.y) * dx; p.z = c.p.z - Math.sin(c.y) * dx; p.y = c.p.y + h * (1 - t) + K.flat * c.s * t - h * Math.cos(a); }
  off(x, z) { return blocks.some(b => x > b.x0 + .3 && x < b.x1 - .3 && z > b.z0 + .3 && z < b.z1 - .3); }
  // nothing solid within R metres
  clear(x, z, R) {
    if (x < WX + 2 || x > X1 - 2 || z < WZ + 2 || z > Z1 - 2 || groundAt(x, z) < -.01 || x < X0 && z > -26) return false; for (const c of city.colliders) { if (c.y - c.hy > 1.1 || c.y + c.hy < .25 || Math.abs(x - c.x) > c.hx + c.hz + R || Math.abs(z - c.z) > c.hx + c.hz + R) continue; const s = Math.sin(c.ry), k = Math.cos(c.ry), dx = x - c.x, dz = z - c.z; if (Math.abs(dx * k - dz * s) < c.hx + R && Math.abs(dx * s + dz * k) < c.hz + R) return false; }
    for (const [a, b, q] of city.cylinders) if ((x - a) ** 2 + (z - b) ** 2 < (q + R) ** 2) return false; for (const o of this.G.props.list) if (o.d[3] > 8 && Math.abs(o.it.p.x - x) < 3 && Math.abs(o.it.p.z - z) < 3) { const q = Math.max(o.d[0], o.d[2]) * .85 + R; if ((o.it.p.x - x) ** 2 + (o.it.p.z - z) ** 2 < q * q) return false; } return true;
  }
  path(c, x, z) { const d = Math.hypot(x - c.p.x, z - c.p.z), n = Math.ceil(d); for (let i = 1; i <= n; i++) if (!this.clear(c.p.x + (x - c.p.x) * i / n, c.p.z + (z - c.p.z) * i / n, c.K.R)) return false; return true; }
  walk(c, away, far = 12) { const K = c.K; for (let t = 0; t < 14; t++) { const a = away ? Math.atan2(c.p.x - away.x, c.p.z - away.z) + r.range(-.4, .4) * (1 + t * .35) : r() * 6.283, d = away ? r.range(far * .6, far) : r.range(2, K.home), x = away ? c.p.x + Math.sin(a) * d : c.hx + Math.sin(a) * d, z = away ? c.p.z + Math.cos(a) * d : c.hz + Math.cos(a) * d; if ((c.kind === 'cow' || away || this.off(x, z)) && this.path(c, x, z)) { c.tx = x; c.tz = z; return true; } } return false; }
  scare(p, R) { for (const c of this.list) { const d = Math.hypot(c.p.x - p.x, c.p.z - p.z); if (d > (c.kind === 'cow' ? R * .5 : R)) continue; if (this.walk(c, p, c.kind === 'cow' ? 7 : 15)) { c.st = 'flee'; c.t = r.range(4, 7); c.boss = null; } else if (c.st === 'lie') { c.st = 'stand'; c.t = 4; } } }
  next(c) { const u = r(), l = c.K.lie; c.boss = null; if (u < l && this.off(c.p.x, c.p.z)) { c.st = 'lie'; c.t = r.range(30, 110); } else if (u < l + .26 && this.walk(c)) { c.st = 'walk'; c.t = 40; } else if (u < l + .4 && c.kind !== 'dog') { c.st = 'graze'; c.t = r.range(8, 25); } else { c.st = 'stand'; c.t = r.range(5, 16); } }
  update(dt) {
    const G = this.G, P = G.player, f = G.focus; for (const c of this.list) {
      const K = c.K, D = Math.hypot(c.p.x - f.x, c.p.z - f.z); if (D > 190) continue; c.t -= dt; const dog = c.kind === 'dog', small = c.kind !== 'cow';
      // cars asked for room: walk to the nearest footpath
      if (c.road > 0) { c.road -= dt; if (c.st !== 'aside') { const b = blocks.reduce((a, q) => { const d = w => Math.hypot(Math.max(w.x0 + 1.4 - c.p.x, 0, c.p.x - w.x1 + 1.4), Math.max(w.z0 + 1.4 - c.p.z, 0, c.p.z - w.z1 + 1.4)); return d(q) < d(a) ? q : a; }); c.tx = clamp(c.p.x, b.x0 + 1.4, b.x1 - 1.4); c.tz = clamp(c.p.z, b.z0 + 1.4, b.z1 - 1.4); c.st = 'aside'; c.t = 12; } }
      if (small) { if (!P.car && D < .75 && c.st !== 'flee') { const a = Math.atan2(c.p.x - f.x, c.p.z - f.z); if (this.clear(c.p.x + Math.sin(a) * .5, c.p.z + Math.cos(a) * .5, K.R)) { c.p.x += Math.sin(a) * dt * 1.6; c.p.z += Math.cos(a) * dt * 1.6; } if (c.st === 'lie') { c.st = 'stand'; c.t = 3; } }
        if ((c.car = (c.car || 0) - dt) < 0) { c.car = .25; if (D < 90) for (const v of G.traffic.list) { const s = v.vel.lengthSq(); if (s < 5) continue; const dx = c.p.x - v.pos.x, dz = c.p.z - v.pos.z, a = (dx * v.vel.x + dz * v.vel.z) / Math.sqrt(s); if (a > -1 && a < 9 && Math.abs(dx * v.vel.z - dz * v.vel.x) / Math.sqrt(s) < v.T.hx + .5) { const q = { x: v.pos.x + v.vel.x * .3, z: v.pos.z + v.vel.z * .3 }; if (this.walk(c, q, 7)) { c.st = 'flee'; c.t = 2.5; } break; } }
          // a curious dog tags along for a while
          if (dog && !P.car && !c.boss && (c.st === 'stand' || c.st === 'walk') && D > 2 && D < 6 && r.chance(.02)) { c.boss = P; c.st = 'follow'; c.t = r.range(12, 26); } } }
      if (c.t <= 0) this.next(c); let want = 0, tx = c.tx, tz = c.tz; if (c.st === 'follow') { if (P.car || D > 16) c.t = 0; tx = f.x; tz = f.z; if (D > 2.1) want = clamp((D - 1.6) * 1.5, .8, K.run); } else if (c.st === 'walk' || c.st === 'aside') want = c.st === 'aside' ? K.v * 1.7 : K.v; else if (c.st === 'flee') want = K.run;
      if (want && c.st !== 'follow' && Math.hypot(tx - c.p.x, tz - c.p.z) < .45) { want = 0; c.t = Math.min(c.t, .4); if (c.st === 'aside') c.road = 0; }
      const e = want ? angDiff(c.y, Math.atan2(tx - c.p.x, tz - c.p.z)) : 0, lie = c.st === 'lie' ? 1 : 0; if (c.lie !== lie) { c.lie = clamp(c.lie + Math.sign(lie - c.lie) * dt * (small ? 1.5 : .75), 0, 1); if (Math.abs(c.lie - lie) < .004) c.lie = lie; } if (c.lie > .06) want = 0; else if (want) { c.y += clamp(e, -K.turn * (want > 1.5 ? 1.6 : 1) * dt, K.turn * (want > 1.5 ? 1.6 : 1) * dt); want *= Math.max(.15, Math.cos(e)); }
      c.v = damp(c.v, want, small ? 6 : 3, dt); if (c.v > .03) { const nx = c.p.x + Math.sin(c.y) * c.v * dt, nz = c.p.z + Math.cos(c.y) * c.v * dt; if ((c.ck = (c.ck || 0) - 1) < 0) { c.ck = 12; const ax = c.p.x + Math.sin(c.y) * (K.hz + .35) * c.s, az = c.p.z + Math.cos(c.y) * (K.hz + .35) * c.s, by = (q, R) => (q.x - ax) ** 2 + (q.z - az) ** 2 < R * R; c.ok = !(!P.car && by(P.h.pos, .8)) && (c.st === 'flee' || !G.peds.list.some(q => by(q.h.pos, .6))) && (c.st === 'aside' || this.clear(c.p.x + Math.sin(c.y) * .45, c.p.z + Math.cos(c.y) * .45, K.R * .8)); } if (c.ok) { c.p.x = nx; c.p.z = nz; } else { c.v = 0; if (c.st !== 'follow') c.t = Math.min(c.t, .3); } }
      const gy = groundAt(c.p.x, c.p.z); c.p.y = damp(c.p.y, gy, 9, dt); c.amp = damp(c.amp, c.v < .05 ? 0 : clamp(c.v / K.v, .5, 1) + (c.v > K.v * 2 ? .6 : 0), 7, dt); c.head = damp(c.head, c.st === 'graze' ? 1 : 0, 1.6, dt); const it = c.it; it.spin += c.v * dt / (K.cyc * c.s * (c.v > K.v * 2 ? 1.9 : 1)) * 6.283; it.col[1] = c.amp + 4 * Math.floor(clamp(c.head, 0, 1) * 255); it.col[2] = c.lie; this.place(c);
      if (c.b && (c.v > .01 || c.lie !== c.ll || Math.abs(c.p.y - gy) > .002)) { c.ll = c.lie; c.b.setNextKinematicTranslation({ x: c.p.x, y: c.p.y - .5 * c.lie, z: c.p.z }); c.b.setNextKinematicRotation(it.q); } }
  }
  draw(fr, cam, s) { for (const k in this.pools) this.pools[k].update(fr, cam, false, s); for (const c of this.list) if ((c.p.x - cam.x) ** 2 + (c.p.z - cam.z) ** 2 < 1600) this.G.blobs.add(c.p.x, c.p.y + .014, c.p.z, c.y, (c.K.hx + (c.K.roll ? .22 * c.lie : 0) + .12) * c.s, (c.K.hz + (c.lie > .5 ? .12 : 0)) * c.s, .5 + .3 * c.lie); }
}
