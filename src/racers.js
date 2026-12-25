// Story cars that drive themselves: the rivals on The Mall Road, the police, Dabbu Don. Each follows a way along the streets, looks for room between the others, and can be pushed about.
import { net, path, along, route, roadAt, groundAt, fenced } from './net.js'; import { clamp, damp, angDiff, lin } from './util.js';
// where (x, z) is along a way: [metres from its start, metres to the right of it, distance to it], looked for between s0 and s1
export function onWay(w, x, z, s0 = 0, s1 = w.len) {
  const { p, at } = w; let m = 1e12, S = s0, O = 0;
  for (let i = 1; i < p.length; i++) {
    const l = at[i] - at[i - 1]; if (at[i] < s0 || at[i - 1] > s1 || l < 1e-6) continue; const [ax, az] = p[i - 1], dx = (p[i][0] - ax) / l, dz = (p[i][1] - az) / l, t = clamp((x - ax) * dx + (z - az) * dz, 0, l), ex = x - ax - dx * t, ez = z - az - dz * t, d = ex * ex + ez * ez;
    if (d < m) { m = d; S = at[i - 1] + t; O = ez * dx - ex * dz; }
  }
  return [S, O, Math.sqrt(m)];
}
// the way by road through a list of places, its corners slightly rounded
export function way(...stops) {
  let p = []; for (let i = 1; i < stops.length; i++) { const r = route(...stops[i - 1], ...stops[i]); if (!r) return null; p.push(...r.p); } p = p.filter((q, i) => !i || Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) > .5); if (p.length < 2) return null;
  for (let k = 0; k < 2; k++) { const o = [p[0]]; for (let i = 1; i < p.length - 1; i++) { const [a, b, c] = [p[i - 1], p[i], p[i + 1]], la = Math.hypot(b[0] - a[0], b[1] - a[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]), u = Math.min(la * .33, 6 - k * 2.5) / la, w = Math.min(lc * .33, 6 - k * 2.5) / lc; o.push([b[0] + (a[0] - b[0]) * u, b[1] + (a[1] - b[1]) * u], [b[0] + (c[0] - b[0]) * w, b[1] + (c[1] - b[1]) * w]); } o.push(p[p.length - 1]); p = o; }
  return path(p);
}
const _a = {}, _b = {};
// are these two on different sides of this piece of street?
const over = ({ a, b }, p, q) => ((p.x - a[0]) * (b[1] - a[1]) - (p.z - a[1]) * (b[0] - a[0])) * ((q.x - a[0]) * (b[1] - a[1]) - (q.z - a[1]) * (b[0] - a[0])) < 0;
export class Racer {
  // w: its way, s: metres along it. o: top speed (m/s), side (metres to the right of the middle it likes; negative keeps left), col, tough (share of the damage it takes), grip
  constructor(G, type, w, s, o = {}) {
    const q = along(w, s, o.side ?? -2.6), v = this.v = G.traffic.make(type, q.x, q.z, q.yaw, 'story'); if (o.col) v.it.col = [...lin(o.col)]; G.traffic.ai(v); v.state = 'story'; v.keep = true; v.tough = o.tough ?? 1; v.body.setTranslation({ x: q.x, y: .01, z: q.z }, true); if (v.T.rider) G.traffic.riders(v);
    Object.assign(this, { G, w, s, side: o.side ?? -2.6, off: o.side ?? -2.6, top: o.top ?? 15, grip: o.grip ?? 9, name: o.name, f: 0, turn: 0, stuck: 0, back: 0, wait: 0, lim: 99, room: 4, hit: 0, done: false });
  }
  get pos() { return this.v.pos; }
  get gone() { return this.v.dead || this.v.boomed || this.v.state !== 'story'; }
  still() { const v = this.v; if (this.gone) return; v.body.setLinvel({ x: 0, y: 0, z: 0 }, true); v.body.setAngvel({ x: 0, y: 0, z: 0 }, true); v.sp = this.f = 0; }
  // what is ahead, as [metres ahead, metres to the right, its speed along the way, half width, half length]
  ahead(see) {
    const { G, v, w, s } = this, sn = Math.sin(v.yaw), cs = Math.cos(v.yaw), o = [], look = (x, z, vx, vz, hw, hl, yaw) => { const dx = x - v.pos.x, dz = z - v.pos.z; if (dx * dx + dz * dz > see * see || dx * sn + dz * cs < -2) return; const [q, l] = onWay(w, x, z, s - 4, s + see), a = along(w, q, 0, _b).yaw, c = yaw === undefined ? 1 : Math.abs(Math.cos(yaw - a)), k = yaw === undefined ? 0 : Math.abs(Math.sin(yaw - a)); o.push([q - s, l, vx * Math.sin(a) + vz * Math.cos(a), c * hw + k * hl, k * hw + c * hl]); };
    for (const q of G.traffic.list) if (q !== v && q !== this.prey) look(q.pos.x, q.pos.z, q.vel.x, q.vel.z, q.T.hx, q.T.hz, q.yaw); for (const c of G.beasts.list) look(c.p.x, c.p.z, 0, 0, 1, 1); for (const q of G.peds.list) if (!q.h.rag && q.road) look(q.h.pos.x, q.h.pos.z, 0, 0, .35, .35); return o;
  }
  // the best line for the next moment: near the side it likes, near the one it is on, and free
  choose() {
    const { v, w, s, f } = this, see = 9 + f * 2.1, q = along(w, Math.min(w.len, s + 5 + f * .5), 0, _a), r = roadAt(q.x, q.z); this.room = Math.max(1.6, (r && r.out < 0 ? r.s.h : 3.4) - v.T.hx - .35); const R = this.room, F = r && r.out < 0 && fenced(r.s.e) ? v.T.hx + 1.1 : 0, S = (Math.abs(this.off) > .5 ? this.off : this.side) > 0 ? 1 : -1, /* a fence in the middle: stay on this side of it */ like = F ? S * clamp(this.side * S, F, R) : clamp(this.side, -R, R), O = this.free ? [] : this.ahead(see); let best = 1e9, to = like;
    for (let u = -R; u <= R + .01; u += .6) { if (F && u * S < F) continue; let c = Math.abs(u - like) * .3 + Math.abs(u - this.off) * .55; for (const [d, l, vs, hw, hl] of O) { const need = hw + v.T.hx + .4, g = Math.abs(l - u); if (g > need + .7 || d < -hl - v.T.hz - .5) continue; const t = Math.max(0, d - hl - v.T.hz) / Math.max(.5, f - vs); if (t > 3) continue; c += (g < need ? 40 : 6 * (need + .7 - g)) / (.35 + t); } if (c < best) { best = c; to = u; } }
    this.to = to; this.lim = 99; if (best > 25) for (const [d, l, vs, hw, hl] of O) if (Math.abs(l - to) < hw + v.T.hx + .25 && d > 0) this.lim = Math.min(this.lim, Math.max(0, vs) + Math.sqrt(Math.max(0, 14 * (d - hl - v.T.hz - 1.5))));
  }
  update(dt) {
    const { v, w } = this, b = v.body; if (this.gone) return; const p = b.translation(), l = b.linvel(), sn = Math.sin(v.yaw), cs = Math.cos(v.yaw); let f = l.x * sn + l.z * cs, sd = l.x * cs - l.z * sn; [this.s, this.lat] = onWay(w, p.x, p.z, this.s - 10, this.s + 24); const s = this.s; if ((this.wait -= dt) <= 0) { this.wait = .09 + Math.random() * .03; this.choose(); } this.off += clamp((this.to ?? this.off) - this.off, -4.4 * dt, 4.4 * dt);
    // slower for bends, for whoever is in the way, and before the end of the way
    let lim = Math.min(this.top, this.pushy && v.ghost > 0 ? this.free ? 99 : 9 : this.lim); for (let d = 3; d < 7 + f * 1.9; d += 5) { const k = Math.abs(angDiff(along(w, s + d, 0, _a).yaw, along(w, s + d + 7, 0, _b).yaw)) / 7; if (k > .014) lim = Math.min(lim, Math.sqrt(this.grip / k + 13 * Math.max(0, d - 3))); }
    const ld = 4.4 + Math.max(0, f) * .42, a = along(w, Math.min(w.len, s + ld), this.off, _a), end = w.len - s < 1.5, err = end ? 0 : angDiff(v.yaw, Math.atan2(a.x - p.x, a.z - p.z)); if (end) { lim = 0; this.done = true; } if (Math.abs(err) > .9) lim = Math.min(lim, 5);
    // stuck: back off a little, then slip through whoever is in the way, as the city's own traffic does
    if (this.back > 0) { this.back -= dt; lim = -4; } else if (Math.abs(f) < .8 && (lim > 2 || this.pushy && this.top > 2)) { this.stuck += dt; if (this.stuck > 1.5) { this.stuck = 0; this.tries = (this.tries || 0) + 1; if (this.pushy && this.lim < 2) { v.ghost = 2; this.G.traffic.solid(v, false); } else if (this.tries % 2 || this.prey && (this.far ?? 0) < 24) this.back = 1.1; else { v.ghost = 2.6; this.G.traffic.solid(v, false); } } } else { this.stuck = Math.max(0, this.stuck - dt); if (f > 6) this.tries = 0; }
    if (v.ghost > 0 && (v.ghost -= dt) <= 0) { if (this.G.traffic.list.some(q => q !== v && Math.hypot(q.pos.x - p.x, q.pos.z - p.z) < 3.2)) v.ghost = .25; /* not while it is inside another */ else this.G.traffic.solid(v, true); } if (v.stun > 0) { v.stun -= dt; lim = 0; }
    f += clamp(lim - f, -12 * dt, (f < 0 ? 12 : (this.pull || 6.6) * clamp(1.3 - f / (this.top + 5), .15, 1)) * dt); sd *= Math.exp(-4.6 * dt); this.f = f; const most = Math.min(2.5, .25 + Math.abs(f) * .32); this.turn = damp(this.turn, clamp((this.back > 0 ? -err : err) * 3.4, -most, most), 10, dt); const g = Math.max(-4, groundAt(p.x, p.z));
    b.setLinvel({ x: sn * f + cs * sd, y: clamp((g + .01 - p.y) / dt * .2, -6, 6), z: cs * f - sn * sd }, true); b.setAngvel({ x: 0, y: this.turn, z: 0 }, true); v.sp = Math.max(0, f);
  }
  // after somebody: the way there is worked out afresh now and then; close by, straight at them
  chase(dt, who, vel) {
    if (this.gone) return; const p = this.v.pos, dx = who.x - p.x, dz = who.z - p.z, D = Math.hypot(dx, dz); this.far = D; if ((this.plan = (this.plan ?? 0) - dt) > 0) return; this.plan = D < 26 ? .22 : .7; const near = D < 20 && this.clear(who); let w = null;
    if (near) { const t = Math.min(1.2, D / 16), x = who.x + vel.x * t, z = who.z + vel.z * t, l = Math.hypot(x - p.x, z - p.z) || 1; w = path([[p.x, p.z], [x + (x - p.x) / l * 9, z + (z - p.z) / l * 9]]); } else w = way([p.x, p.z], [who.x, who.z]); if (w && w.len > 3) { this.done = false; this.w = w; this.s = near ? 0 : onWay(w, p.x, p.z, 0, 40)[0]; this.side = near ? 0 : this.like ?? -2; if (near) this.off = 0; }
  }
  // nothing but open street between here and there?
  clear(q) { const p = this.v.pos, n = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 3); for (let i = 1; i < n; i++) { const r = roadAt(p.x + (q.x - p.x) * i / n, p.z + (q.z - p.z) * i / n); if (!r || r.out > 1.4 || fenced(r.s.e) && over(r.s, p, q)) return false; } return true; }
}
export { net, path, along, route };
