// The police. Whoever hits people, takes vehicles or breaks things gets stars, and every star brings more cars, faster ones and better plans: first they follow, then they
// cut off the way, at last they close the street. Out of their sight the stars go out one after the other. Whoever is caught pays a fine and starts again in another street.
import RAPIER from '@dimforge/rapier3d-compat';
import { net, along, roadAt, tilesNear, tile, wetAt, groundAt, route, placeAt } from './net.js'; import { Racer, way } from './racers.js'; import { Human, GR, grp } from './people.js'; import { Jack } from './jack.js'; import { clamp, angDiff, lin } from './util.js'; import { audio } from './audio.js';
const $ = s => document.querySelector(s), PI = Math.PI, flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), nap = ms => new Promise(r => setTimeout(r, ms)), any = a => a[Math.random() * a.length | 0], put = (e, s) => { if (e.textContent !== s) e.textContent = s; };
// how much the city minds, by the words the screen shows for it. HANDS: done by the player for certain; the rest may be somebody else's fault
const HANDS = { 'Muh pe thooka!': 4, 'Police pe thooka!': 16, 'Thappad!': 7, 'Kantaap!': 11, 'Pakad liya': 7, 'Uncle phenk diya': 9, 'Side ho jao!': 10, 'Gaadi chheen li!': 25 }, REST = { 'Dhamaka!': 7, 'Ek se do': 3, 'Sawaari gir gayi': 6, 'Gaadi thuki': 6, 'Gaadi udd gayi!': 32, 'Thela palat gaya': 9, 'Gumti palat gayi': 9, 'Mattha gir gaya': 9, 'Chai gir gayi': 9, 'Handpump toota': 8, 'Cylinder phata!': 14, 'Peti toot gayi': 2, 'Matka phoota': 2, 'Kursi gayi!': 4 };
// by number of stars: points needed, cars sent, their speed (m/s), how much faster than the player they push from behind
const NEED = [0, 7, 45, 105, 200, 330], CARS = [0, 1, 2, 3, 4, 5], FAST = [9, 13, 15, 17.5, 20, 22], PUSH = [0, .6, 1.6, 3, 4.5, 6], HIDE = n => 8 + 2 * n /* seconds out of sight until a star goes out */, WHITE = '#ecece6', ROOM = [2, 3, 4, 5] /* cars at most, by level of graphics */;
const FINE = [0, 100, 300, 600, 1000, 1500], hop = Jack.prototype.hop, EYE = grp(0xffff, GR.WORLD), SOLID = grp(0xffff, GR.WORLD | GR.CAR), CTRL = 'Control room';
export class Police {
  constructor(G) { this.G = G; this.units = []; this.cops = []; this.blocks = []; this.lamps = []; this.busy = false; this.reset(); }
  reset() { this.heat = this.stars = this.top = this.hid = this.hold = this.eye = this.wail = this.t = 0; this.next = 2.5; this.shut = 6; this.seen = this.here = this.sure = false; this.last = this.boom = this.head = null; this.since = -99; this.quiet = this.hurt = 0; }
  // how many stars there can be: in the story only where a mission wants the police
  get cap() { const S = this.G.story; return S.on ? S.run && S.wanted || 0 : 5; }
  get speed() { const P = this.G.player, v = P.car ? P.car.vel : P.h.vel; return Math.hypot(v.x, v.z); }

  // ---- what the player did
  crime(why, at) {
    let k = HANDS[why]; if (!k) { k = REST[why]; if (!k || !this.mine(at)) return; } if (at) { const slow = why === 'Side ho jao!' && this.speed < 4.4; if (this.cops.some(c => c.h.pos === at)) { /* an officer; one who only gets pushed aside does not mind */ if (slow || this.G.time < this.hurt) return; this.hurt = this.G.time + 1.5; k = Math.max(16, k * 1.6); } else if (slow) k = 3; else if (this.units.some(u => u.v.pos === at)) k = 45; } this.add(k);
  }
  // was that the player? Not when a police car stands nearer to it, and not when it is too far away, unless the player's bomb was there just before
  mine(o) { if (!o) return true; const P = this.G.player, d = flat(o, P.pos), b = this.boom; if (b && this.G.time - b.t < 5 && flat(o, b) < 17) return true; return d < (P.car ? 9 : 5.5) && !this.units.some(u => u.v.pos !== o && flat(u.v.pos, o) < Math.min(7, d)); }
  // something goes off: before anybody is hit, note whose doing it is
  bang(p, src) { const own = src === 'bomb'; if (own || this.mine(p)) this.boom = { x: p.x, z: p.z, t: this.G.time }; if (own) this.add(11); for (const u of this.units) if (flat(u.v.pos, p) < 7) u.v.stun = 1.8; }
  // into a vehicle: taking one that stands there is theft as well, but only once
  took(v, was) { const own = v.mine; v.mine = true; if (own || was === 'ai') return; this.add(v.cop ? 40 : 12); }
  add(k) {
    const cap = this.cap; if (!cap || this.busy || !this.G.live) return; const P = this.G.player.pos, was = this.stars; this.heat = Math.min(this.heat + k, cap < 5 ? NEED[cap + 1] - 1 : 420); let n = 0; while (n < cap && this.heat >= NEED[n + 1]) n++; this.stars = Math.max(was, n); if (!this.stars) return;
    this.last = { x: P.x, z: P.z }; this.hid = 0; this.since = this.G.time; this.next -= was ? .4 : 0; /* somebody rings the control room: they know the place again, and help comes sooner */ if (this.stars > was) this.up(was);
  }
  up(was) {
    const G = this.G, n = this.stars, a = placeAt(this.last.x, this.last.z)?.n || 'the old city'; let first = false; if (!was) { this.t = 0; this.here = false; this.next = 2.5; this.beat(); if (!this.told) { this.told = first = true; G.hud.hint('The police are after you! Get out of their sight and stay hidden until the stars go out', 9); } } this.top = Math.max(this.top, n); audio.siren(.7, this.high = !this.high);
    if (!first) this.radio(CTRL, [, `Trouble in ${a}. One car is on its way.`, `Still trouble in ${a}. Second car, cut them off!`, `This is getting serious. Send the fast cars to ${a}!`, `Close the streets around ${a}!`, `Every car we have to ${a}. Now!`][n], true);
  }
  // a line over the radio, not too often
  radio(who, s, now) { if (this.G.story.on || !now && this.G.time < this.quiet) return; this.quiet = this.G.time + 14; this.G.story.say(who, s); }
  // constables who walk the street anyway and saw it
  beat() { for (const p of this.G.peds.list) if (p.h.kind === 'police' && !p.keep && !p.run && (p.state === 'walk' || p.state === 'stay') && flat(p.h.pos, this.last) < 24) { this.join(p); if (this.cops.length > 1) break; } }
  join(p) { this.G.peds.leave(p); p.path = null; this.enlist(p, null); }

  // ---- cars
  hidden(x, z, r = 3) { return !this.G.inView(x, 1, z, r) || this.G.behind(x, z); }
  // sends one from a street some way off, where nobody looks. Gives nothing if there is no good spot right now; then the next picture tries again
  send() {
    const G = this.G, P = G.player.pos, sp = this.speed, n = this.stars, cut = n > 1 && this.units.length % 2 === 1, E = new Set(), at = this.sure || !this.last ? P : this.last, H = this.head, best = 82 + Math.min(18, sp) * 2.2; for (const [, i, j] of tilesNear(at.x, at.z, 170)) for (const e of tile(i, j).edges) if (e.k < 4 && e.len > 26) E.add(e); const L = [...E]; if (!L.length) return null; let b = null, m = -1e9;
    for (let t = 0; t < 22; t++) { const e = any(L), q = along(e, 8 + Math.random() * (e.len - 16), 0, {}), d = flat(q, P), D = flat(q, at) || 1; if (d < 62 + sp * 1.2 || D > 180 || wetAt(q.x, q.z) || G.traffic.list.some(v => flat(v.pos, q) < 11) || !this.hidden(q.x, q.z, 4)) continue; const a = H && sp > 4 ? ((q.x - at.x) * H.x + (q.z - at.z) * H.z) / D : 0, c = -Math.abs(D - best) * .014 + a * (cut ? 1.5 : 1) - this.units.filter(u => flat(u.v.pos, q) < 45).length * .5 + Math.random() * .5; if (c > m) { m = c; b = [q, e]; } } if (!b) return null;
    const w = way([b[0].x, b[0].z], [at.x, at.z]); if (!w || w.len < 40 || w.len > 460) return null; const type = n > 3 || n > 2 && Math.random() < .5 ? 'sedan' : 'suv', side = b[1].k < 2 ? -4 : -1.8, q = along(w, 1.5, side, {}), T = G.traffic; if (this.solid(q)) return null;
    const r = new Racer(G, type, w, 1.5, { side, col: WHITE, top: FAST[n], grip: 9 + n * .7, tough: .45 }), v = r.v, u = { r, v, men: 2, hops: [], t: 0, jam: 0, late: 0, near: 0, tired: 0, at: { x: q.x, z: q.z }, role: 'chase', cut, till: 0, off: this.units.length % 2 ? 1.5 : -1.7, born: G.time, from: flat(q, P) }; r.like = u.off; r.pushy = true; v.cop = true; this.light(v); this.units.push(u); return u;
  }
  light(v) { this.lamps.push([v, this.G.story.police(v)]); }
  // would a car stand in something here?
  solid(q, what = SOLID) { const yaw = q.yaw / 2; return !!this.G.world.intersectionWithShape({ x: q.x, y: 1.05, z: q.z }, { x: 0, y: Math.sin(yaw), z: 0, w: Math.cos(yaw) }, this.box ||= new RAPIER.Cuboid(1, .6, 2.4), undefined, what); }
  // no longer ours; what is left of it goes when nobody looks
  lose(u) { const i = this.units.indexOf(u); if (i >= 0) this.units.splice(i, 1); for (const [, p] of u.hops) if (!p.done) this.G.crowd.remove(p.h); u.hops = []; for (const c of this.cops) if (c.cop === u) { c.cop = null; c.home = false; } if (u.v.dead) return; if (u.v.state === 'story') this.park(u); u.v.keep = false; }
  scrap(u) { this.lose(u); if (!u.v.dead && u.v.state !== 'player') this.G.traffic.remove(u.v); }
  // standing with nobody at the wheel, it is a vehicle like any other: it can be pushed about, and taken
  park(u) { const v = u.v; if (u.parked) return; u.parked = true; this.G.traffic.free(v); v.state = 'wreck'; v.age = 0; }
  drive(u) { const v = u.v; if (!u.parked) return; u.parked = false; this.G.traffic.ai(v); v.state = 'story'; Object.assign(u.r, { f: 0, plan: 0, done: false, stuck: 0, back: 0 }); u.jam = 0; u.till = 0; }
  // the officers jump out, one on each side
  out(u) { const G = this.G, v = u.v, k = { v, G, hw: v.T.hx, sd: 1, world: Jack.prototype.world, yaw: Jack.prototype.yaw }; this.park(u); v.vel.set(0, 0, 0); v.body.setLinvel(v.vel, true); for (const s of [1, -1]) { if (!u.men) break; let to = s; const free = d => { const [x, , z] = k.world(d * (v.T.hx + .55), 0, .1); return G.way.fits(x, groundAt(x, z), z); }; if (!free(to)) to = -to; if (!free(to)) continue; const h = this.man(); if (!h) break; u.men--; const p = { h, o: to * .36, y: v.T.seat[1], z: to === s ? .1 : -.7, t: s > 0 ? 0 : -.22, to }; u.hops.push([k, p]); hop.call(k, p, 0); } G.sfx('door', v.pos, .8); }
  man() { const G = this.G; if (G.crowd.free.length < 4) { const q = G.peds.list.find(q => !q.keep && !q.h.rag && !q.h.seen); if (q) G.peds.drop(q); else if (!G.crowd.free.length) return null; } const h = new Human('police'); h.state = 'idle'; h.pose(.1); G.crowd.add(h); return h; }
  // thrown out of a car that blew up or fell over: on their feet again soon
  spill(u) { const G = this.G, v = u.v; for (let i = 0; i < u.men; i++) { const h = this.man(); if (!h) break; const s = i ? -1 : 1, x = v.pos.x + Math.cos(v.yaw) * s * 1.7, z = v.pos.z - Math.sin(v.yaw) * s * 1.7; h.pos.set(x, Math.max(groundAt(x, z), v.pos.y), z); h.yaw = v.yaw; h.pose(.1); h.ragdoll(G.world, { x: Math.cos(v.yaw) * s * 3, y: 3, z: -Math.sin(v.yaw) * s * 3 }, { ghost: 1 }); const p = G.peds.adopt(h); p.ghost = v; this.enlist(p, null); p.state = 'rag'; } u.men = 0; }

  // ---- officers on foot: people of the city like all others, who stagger, fall and get up; but then they come after the player again
  enlist(p, u) { Object.assign(p, { keep: true, state: p.h.rag ? 'rag' : 'run', road: true, curious: true, cop: u, home: false, plan: 0, via: null, jam: 0, spot: null, run: dt => this.march(p, dt) }); p.h.panic = false; p.h.act = null; this.cops.push(p); return p; }
  dismiss(p) { const i = this.cops.indexOf(p); if (i >= 0) this.cops.splice(i, 1); p.run = null; p.cop = null; p.keep = false; p.post = null; p.h.hold = false; if (p.state === 'run') { p.path = null; this.G.peds.locate(p); this.G.peds.go(p); } }
  gone(p) { const i = this.cops.indexOf(p); if (i >= 0) this.cops.splice(i, 1); p.run = null; this.G.peds.drop(p); }
  free(a, x, z) { const W = this.G.way, d = flat(a, { x, z }) || 1, nx = (z - a.z) / d * .28, nz = -(x - a.x) / d * .28; return W.clear(a.x + nx, a.y, a.z + nz, x + nx, z + nz) && W.clear(a.x - nx, a.y, a.z - nz, x - nx, z - nz); }
  // where to put the feet next: [x, z] in metres a second
  march(p, dt) {
    const G = this.G, h = p.h, P = G.player, c = P.car, me = h.pos, D = flat(me, P.pos); let x, z, v = 5.1 + .16 * this.stars, stop = .5; h.hold = false;
    if (p.home) { const q = p.cop.v, s = p.side0 ||= Math.cos(q.yaw) * (me.x - q.pos.x) - Math.sin(q.yaw) * (me.z - q.pos.z) > 0 ? 1 : -1, o = s * (q.T.hx + .55); x = q.pos.x + Math.cos(q.yaw) * o; z = q.pos.z - Math.sin(q.yaw) * o; v = 4.9; }
    else if (p.post && !(D < 26 && this.stars && (!c || this.speed < 4))) { x = p.post.x; z = p.post.z; v = 2; if (flat(me, p.post) < .6) { h.yaw = p.post.yaw; return [0, 0]; } }
    else if (this.sure || D < 5) { p.post = null; if (c) { const s = Math.sin(c.yaw), k = Math.cos(c.yaw), a = clamp((me.x - c.pos.x) * s + (me.z - c.pos.z) * k, -c.T.hz, c.T.hz * .5), o = ((me.x - c.pos.x) * k - (me.z - c.pos.z) * s > 0 ? 1 : -1) * (c.T.hx + .45); x = c.pos.x + s * a + k * o; z = c.pos.z + k * a - s * o; stop = .35; } else { x = P.pos.x; z = P.pos.z; stop = 1.05; } p.tour = 0; }
    else { /* lost: to where the player was last, then a look round there */ const L = this.last || me; if (!p.tour) { p.tour = 1; p.lx = L.x; p.lz = L.z; } if (p.tour && flat(me, { x: p.lx, z: p.lz }) < 1.6 || (p.bored = (p.bored || 0) + dt) > 6) { p.bored = 0; p.tour = 2; for (let i = 0; i < 8; i++) { const a = Math.random() * 6.3, d = 5 + Math.random() * 11, X = L.x + Math.cos(a) * d, Z = L.z + Math.sin(a) * d; if (!wetAt(X, Z) && G.peds.free(X, Z, .5) && this.free(me, X, Z)) { p.lx = X; p.lz = Z; break; } } } x = p.lx; z = p.lz; v = p.tour > 1 ? 2.4 : v; }
    const d = flat(me, { x, z }); if (d < stop) { if (p.home) p.in = true; if (this.seen || D < 5) { h.yaw += clamp(angDiff(h.yaw, Math.atan2(P.pos.x - me.x, P.pos.z - me.z)), -8 * dt, 8 * dt); h.hold = !p.home && D < 2.6; } return [0, 0]; } h.hold = !p.home && !p.post && !c && D < 2;
    // straight there, or round the houses by the street
    if (p.jam) { p.jam = 0; for (let i = 0; i < 9; i++) { const a = Math.random() * 6.3, X = me.x + Math.cos(a) * 2.6, Z = me.z + Math.sin(a) * 2.6; if (G.peds.free(X, Z, .45) && this.free(me, X, Z)) { p.via = [[X, Z]]; p.plan = 1.1; break; } } }
    else if ((p.plan -= dt) <= 0) { p.plan = .45 + Math.random() * .2; p.via = null; if (d > 2 && !this.free(me, x, z)) { const r = route(me.x, me.z, x, z); if (r && r.len < d * 4 + 40) { p.via = r.p; while (p.via.length > 1 && this.free(me, ...p.via[1])) p.via.shift(); } } }
    while (p.via?.length && Math.hypot(p.via[0][0] - me.x, p.via[0][1] - me.z) < 1.1) p.via.shift(); [p.tx, p.tz] = p.via?.length ? p.via[0] : [x, z]; const dx = p.tx - me.x, dz = p.tz - me.z, l = Math.hypot(dx, dz) || 1; if (!p.via?.length && l < 2.2) v = Math.min(v, 2 + l * 1.4); return [dx / l * v, dz / l * v];
  }

  // ---- what they plan
  // where the player gets to by keeping to the street: so many metres on, straight ahead at every crossing
  front(far) {
    const P = this.G.player, p = P.pos, v = P.car ? P.car.vel : P.h.vel, r = roadAt(p.x, p.z); if (!r || r.out > 4 || this.speed < 1.5) return null; let e = r.s.e, s = r.s.s + r.t * Math.hypot(r.s.b[0] - r.s.a[0], r.s.b[1] - r.s.a[1]); const a = along(e, s, 0, {}).yaw; let d = v.x * Math.sin(a) + v.z * Math.cos(a) > 0 ? 1 : -1;
    for (let n = 0; n < 10; n++) { const room = d > 0 ? e.len - s : s; if (far <= room) { s += d * far; const q = along(e, s, 0, {}); return { x: q.x, z: q.z, yaw: q.yaw + (d > 0 ? 0 : PI), e, s, d }; } far -= room; const N = net.nodes[d > 0 ? e.b : e.a], to = along(e, d > 0 ? e.len : 0, 0, {}).yaw + (d > 0 ? 0 : PI); let b = null, m = 9; for (const [f, k] of N.ways) { if (f === e) continue; const y = along(f, k > 0 ? Math.min(6, f.len / 2) : Math.max(f.len - 6, f.len / 2), 0, {}).yaw + (k > 0 ? 0 : PI), c = Math.abs(angDiff(to, y)) + (f.k > 3 ? .8 : f.k * .08); if (c < m) { m = c; b = [f, k]; } } if (!b) return null; [e, d] = b; s = d > 0 ? 0 : e.len; } return null;
  }
  // a place on the player's way where this car can be first
  ahead(u) { const sp = Math.max(6, this.speed), v = u.v.pos; for (const far of [55, 95, 140, 185]) { const F = this.front(far); if (!F) return null; const w = way([v.x, v.z], [F.x, F.z]); if (w && w.len / (u.r.top || 12) < far / sp + 1.2 && w.len > 4) return F; } return null; }
  climb(u, dt) { for (const [k, q] of u.hops) { hop.call(k, q, dt); if (q.done) this.enlist(q.ped, u); } u.hops = u.hops.filter(([, q]) => !q.done); }
  think(u, dt) {
    const G = this.G, { r, v } = u, P = G.player, p = P.pos, D = flat(v.pos, p), c = P.car, sp = this.speed, n = this.stars; this.climb(u, dt);
    if (v.dead || v.state === 'player') return this.lose(u); const q = v.it.q; if (v.boomed || v.pos.y < -1.6 || 1 - 2 * (q.x * q.x + q.z * q.z) < .3) { if (!u.parked && v.pos.y > -1.6) this.spill(u); this.lose(u); this.next = Math.max(this.next, 7 - n); return; }
    // once a second: does it get anywhere? One that is stuck or left behind is taken away as soon as nobody looks, and another comes
    if ((u.t += dt) > 1) { u.t = 0; const m = flat(v.pos, u.at); u.at = { x: v.pos.x, z: v.pos.z }; u.jam = !u.parked && r.top > 4 && m < 1 ? u.jam + 1 : 0; u.late = D > 105 && n && !u.parked && D > u.near + 1 ? u.late + 1 : 0; u.near = D; if ((u.jam > 3 || D > 215 || u.late > 3 && D > 120 || u.role === 'home' && D > 60) && this.hidden(v.pos.x, v.pos.z)) { this.next = Math.min(this.next, .5); return this.scrap(u); } if (u.jam === 5) { v.ghost = 2.6; G.traffic.solid(v, false); } if (u.jam > 8 && n) this.out(u); }
    if (!n) { if (u.role !== 'home') { u.role = 'home'; v.siren = false; if (u.parked) return this.lose(u); r.prey = null; const L = net.nodes.filter(q => { const d = flat(q, v.pos); return d > 180 && d < 420 && flat(q, p) > 180; }), o = L.length && any(L), w = o && way([v.pos.x, v.pos.z], [o.x, o.z]); if (w) { r.w = w; r.s = 0; r.done = false; r.side = r.off = -1.8; } r.top = 9; } return; }
    v.siren = true;
    // on foot or standing still: the officers get out. Driving off again: they run back to their car
    const slow = c ? sp < 1.6 : true; u.slow = slow ? (u.slow || 0) + dt : 0; const mine = this.cops.filter(q => q.cop === u);
    if (!u.parked) { if (u.men && D < (c ? 11 : 17) && Math.abs(r.f) < 4.5 && u.slow > (c ? .9 : 0) && (this.seen || D < 8) || u.men && !c && r.done && D < 60 && Math.abs(r.f) < 1) this.out(u); }
    else { const far = c ? sp > 4 && D > 9 || D > 34 : D > 48; if (far !== !!u.call) { u.call = far; u.wait = 0; for (const q of mine) { q.home = far; q.side0 = 0; q.in = false; q.plan = 0; } } if (u.call) { u.wait += dt; for (const q of mine) if (q.home && q.in && q.state === 'run') { this.gone(q); u.men++; } const left = this.cops.some(q => q.cop === u) || u.hops.length; if (u.men && (!left || u.wait > 5)) { for (const q of this.cops) if (q.cop === u) { q.cop = null; q.home = false; } u.call = false; this.drive(u); G.sfx('door', v.pos, .8); } else if (!u.men && !left) this.lose(u); /* nobody left to drive it */ } return; }
    // who does what: some follow, some try to be there first, and whoever has nobody to follow looks round: first where the player was heading, then everywhere near
    if ((u.till -= dt) > 0) return; u.till = .8; const was = u.role; u.role = 'chase'; u.box = n > 2 && c && this.seen && sp > 4 && D < 24 && !this.units.some(q => q !== u && q.box);
    if (this.sure) { if (c && u.cut && sp > 5 && D > 30) { const F = this.ahead(u); if (F) { u.role = 'cut'; u.goal = F; } } }
    else if (this.last && (was === 'seek' || flat(v.pos, this.last) < 14)) { u.role = 'seek'; if (was !== 'seek' || flat(v.pos, u.goal) < 12 || ++u.tired > 14) { u.tired = 0; const L = this.last, H = this.head, R = 70 + this.hid * 7; let b = L, m = -1e9; for (const q of net.nodes) { const d = flat(q, L); if (d > R || d < 15) continue; const k = (H ? ((q.x - L.x) * H.x + (q.z - L.z) * H.z) / d : 0) + Math.random() * 1.3 - this.units.filter(o => o !== u && o.goal === q).length; if (k > m) { m = k; b = q; } } u.goal = b; } }
  }
  // every step, before the vehicles move
  pre(dt) {
    if (this.busy && !this.units.length) return; const P = this.G.player, c = P.car, p = P.pos, sp = this.speed, n = this.stars;
    for (const u of this.units) {
      const { r, v } = u; if (u.parked || r.gone) continue; if (this.busy) { r.top = 0; r.update(dt); continue; } if (!n) { r.update(dt); continue; } const x = v.pos.x - p.x, z = v.pos.z - p.z, D = Math.hypot(x, z); r.prey = c || null;
      // where nobody can see it, it makes up ground: through the traffic, faster in the bends
      if ((u.look = (u.look || 0) - dt) <= 0) { u.look = .2; r.free = D > 45 && this.hidden(v.pos.x, v.pos.z); if (r.free && !(v.ghost > 0)) this.G.traffic.solid(v, false); if (r.free) v.ghost = Math.max(v.ghost || 0, .45); r.grip = r.free ? 24 : 9.5 + n * .8; r.pull = r.free ? 9 : 6.6 + n * .4; } const top = FAST[n] + clamp((D - 20) * .2, 0, r.free ? 11 : 6);
      if (u.role === 'cut' && D > 26) { const d = flat(v.pos, u.goal); r.top = Math.min(top + 2, d < 26 ? 2 + d * .5 : 99); r.prey = null; r.chase(dt, u.goal, ZERO); }
      else if (u.role === 'seek') { r.top = 10 + n; r.prey = null; r.chase(dt, u.goal, ZERO); }
      else {
        const T = this.sure || D < 8 ? p : this.last || p, d = flat(v.pos, T); let aim = T, vel = T === p ? c ? c.vel : P.h.vel : ZERO;
        if (T !== p) r.top = Math.min(top, 5 + d * .4); else if (!c) r.top = Math.min(top, clamp((D - 7.5) * 1.1, 0, 15)); /* never over somebody on foot */
        else if (sp < 3) { r.top = D < 18 ? clamp((D - 7.4) * 1.5, 0, 12) : top; if (D < 6.4 && !(r.back > 0)) r.back = .5; /* room to back up and get away */ }
        else { const hx = c.vel.x / sp, hz = c.vel.z / sp, on = x * hx + z * hz /* metres ahead of the player */, same = Math.sin(v.yaw) * hx + Math.cos(v.yaw) * hz;
          if (on > 3 && same < .2 && D < 48) r.top = 4 + n; /* face to face: stands in the way instead of crashing into the player */
          else if (u.box && D < 24 && same > .5) { const k = u.off > 0 ? 1 : -1; aim = this.aim ||= {}; aim.x = p.x + hx * 11 - hz * k * (on > 4 ? .6 : 2.5); aim.z = p.z + hz * 11 + hx * k * (on > 4 ? .6 : 2.5); r.top = on > 7 ? Math.max(0, sp - 2 - n * .5) : Math.min(top + 3, sp + 4 + n * .5); } /* past the player, then brakes in front */
          else r.top = D < 22 ? Math.min(top, sp + PUSH[n] + Math.max(0, D - 7) * .9) : top; }
        r.chase(dt, aim, vel);
      }
      r.update(dt);
    }
  }
  // closes the street the player is driving on: cars across it, a barricade in front, and one gap to slip through
  close() {
    const G = this.G, T = G.traffic, p = G.player.pos, F = this.front(clamp(this.speed * 9, 105, 185)); if (!F || F.e.k > 3) return false; const e = F.e, lo = net.nodes[e.a].r + 14, hi = e.len - net.nodes[e.b].r - 14; if (hi < lo) return false; const s = clamp(F.s, lo, hi), m = along(e, s, 0, {}), d = flat(m, p); if (d < 85 || d > 240 || wetAt(m.x, m.z) || d < 165 && !this.hidden(m.x, m.z, 9) || this.blocks.some(b => flat(b, m) < 90)) return false;
    const h = e.w / 2 - .2, mid = e.k < 2 ? .95 : 0, B = { x: m.x, z: m.z, cars: [], men: [], goods: [], t: 0 }, S = { hx: .87, hz: 2.2 }, L = [], near = T.list.filter(v => flat(v.pos, m) < 12); if (near.some(v => v.mine || v.cop || v.state === 'player' || v.state === 'story')) return false; for (const [a, b] of mid ? [[-h, -mid], [mid, h]] : [[-h, h]]) { const W = b - a, lean = W < 7 ? .5 : 1.25, wide = 2 * (S.hz * Math.sin(lean) + S.hx * Math.cos(lean)), k = Math.max(1, Math.floor((W - 3.2) / wide)), left = Math.random() < .5; for (let i = 0; i < k; i++) { const o = left ? a + wide * (i + .5) : b - wide * (i + .5), q = along(e, s + (i % 2 ? .8 : -.8), o, {}); L.push([q.x, q.z, q.yaw + (Math.random() < .5 ? lean : -lean), i ? null : along(e, s - F.d * 6.5, o, {})]); } }
    for (const v of near) T.remove(v); /* nobody looks, or it is far away */ for (const [x, z, yaw, g] of L) { if (this.solid({ x, z, yaw }, EYE)) continue; const v = T.make('suv', x, z, yaw, 'wreck'); v.keep = true; v.tough = .45; v.cop = true; v.it.col = [...lin(WHITE)]; this.light(v); B.cars.push(v); if (g) B.goods.push(G.props.spawn('barricade', g.x, groundAt(g.x, g.z), g.z, g.yaw)); } if (!B.cars.length) return false;
    for (const u of [-1, 1]) { const q = along(e, s + F.d * 3.5, u * (e.w / 2 + .7), {}); if (!G.peds.free(q.x, q.z, .5)) continue; const H = this.man(); if (!H) break; H.pos.set(q.x, groundAt(q.x, q.z), q.z); H.gy = H.pos.y; const o = G.peds.adopt(H); H.yaw = F.yaw + PI; this.enlist(o, null); o.post = { x: q.x, z: q.z, yaw: F.yaw + PI }; H.pose(.1); B.men.push(o); }
    this.blocks.push(B); this.radio('Havaldar', 'Street is closed, sir! Let them come!'); return true;
  }
  open(B, now) { this.blocks.splice(this.blocks.indexOf(B), 1); for (const v of B.cars) if (!v.dead && v.state !== 'player') { if (now) this.G.traffic.remove(v); else { v.keep = false; v.siren = false; } } for (const o of B.goods) if (!o.dead) this.G.props.kill(o); for (const m of B.men) if (this.cops.includes(m) && m.post) this.gone(m); }

  // ---- does anybody see the player?
  watch() {
    const G = this.G, P = G.player, p = P.pos, y = p.y + (P.car ? 1.1 : P.h.rag ? .4 : 1.3), see = (q, far, yaw) => { const dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz); if (d > far) return false; if (d < 5) return true; if (d > 14 && dx * Math.sin(yaw) + dz * Math.cos(yaw) < -.3 * d) return false; /* nobody has eyes in the back of the head */ const dy = y - q.y - 1.6, L = Math.hypot(dx, dy, dz); return !G.world.castRay(new RAPIER.Ray({ x: q.x, y: q.y + 1.6, z: q.z }, { x: dx / L, y: dy / L, z: dz / L }), L - .6, true, undefined, EYE); }; let on = false;
    for (const u of this.units) if (!u.parked && !u.v.boomed && see(u.v.pos, P.car ? 75 : 55, u.v.yaw)) on = true; for (const c of this.cops) if (c.state === 'run' && see(c.h.pos, 42, c.h.yaw)) on = true;
    // a constable on the beat who notices the player joins in
    if (this.cops.length < 2 + this.stars * 2) for (const q of G.peds.list) if (q.h.kind === 'police' && !q.keep && !q.run && (q.state === 'walk' || q.state === 'stay') && see(q.h.pos, 24, q.h.yaw)) { this.join(q); on = true; break; } return on;
  }
  // the hand on the collar: an officer close by, or a vehicle that stands among police cars
  grab(dt) {
    const P = this.G.player, c = P.car, p = P.pos, sp = this.speed; let n = 0; for (const q of this.cops) if (q.state === 'run' && !q.home && Math.abs(q.h.pos.y - p.y) < 2.1 && flat(q.h.pos, p) < (c ? c.T.hz + 1 : 1.7)) n++; if (c) for (const u of this.units) if (!u.parked && flat(u.v.pos, p) < 9.5) n += .5;
    if (P.jack) return; const on = n > 0 && (!c || sp < 2.6); this.hold = clamp(this.hold + (on ? Math.min(1.5, n) * dt / (c ? 3.8 : sp > 4.5 ? 4.6 : 2.6) / (this.G.story.on ? 1.6 : 1) : -dt), 0, 1); if (this.hold >= 1) this.caught();
  }

  // ---- every step of the game, after everything has moved
  tick(dt) {
    const G = this.G, P = G.player, n = this.stars; for (let i = this.lamps.length - 1; i >= 0; i--) if (this.lamps[i][0].dead) { G.story.take(this.lamps[i][1]); this.lamps.splice(i, 1); } if (this.busy) { for (const u of this.units) if (!u.v.dead) this.climb(u, dt); return; } if (!n) { this.heat = Math.max(0, this.heat - .15 * dt); /* a small thing is forgotten after a while */ if (!this.units.length && !this.cops.length && !this.blocks.length) return; } if (n && G.story.on && !G.story.run) return this.reset(); /* the mission is over, and so is the chase */
    if (n) { this.t += dt; if ((this.eye -= dt) <= 0) { this.eye = .2; this.seen = this.watch(); } const p = P.pos; this.sure = this.seen || this.here && this.hid < 2.5; /* they still see which way it goes */ if (this.sure) { const c = P.car, v = c ? c.vel : P.h.vel, s = Math.hypot(v.x, v.z); this.last = { x: p.x, z: p.z }; if (s > 2) this.head = { x: v.x / s, z: v.z / s }; } if (this.seen) { this.hid = 0; this.here = true; } else { if (!this.here && (this.units.some(u => flat(u.v.pos, this.last) < 40) || G.time - this.since > 24)) this.here = true; /* they come at least once */ if (this.here && (this.hid += dt) >= HIDE(n)) this.down(); }
      if ((this.next -= dt) <= 0) this.next = this.units.length < Math.min(CARS[this.stars], ROOM[G.lv ?? 2]) ? this.send() ? 4.2 - this.stars * .5 : .12 : 1; if (this.stars > 3 && P.car && this.seen && this.speed > 7 && (this.shut -= dt) <= 0) this.shut = this.blocks.length < this.stars - 3 && this.close() ? 26 - this.stars * 2 : 1; }
    for (const u of [...this.units]) this.think(u, dt); this.ram(dt); if (this.stars && G.live) this.grab(dt); else this.hold = 0;
    for (const c of [...this.cops]) { const D = flat(c.h.pos, P.pos); if (!G.peds.list.includes(c)) { this.cops.splice(this.cops.indexOf(c), 1); continue; } if (!this.stars && !c.post) this.dismiss(c); else if (!c.cop && !c.post && D > 62 && this.hidden(c.h.pos.x, c.h.pos.z, 1)) this.gone(c); }
    for (const B of [...this.blocks]) { B.t += dt; const D = flat(B, P.pos); if ((D > 270 || B.t > 15 && D > 110 || B.t > 50 && D > 60 || !this.stars) && this.hidden(B.x, B.z, 9)) this.open(B, true); } this.sirens(dt);
  }
  // running into a police car on purpose counts, being run into does not
  ram(dt) { const c = this.G.player.car; if ((this.sore = (this.sore || 0) - dt) > 0 || !c) return; for (const u of this.units) { const v = u.v, dx = v.pos.x - c.pos.x, dz = v.pos.z - c.pos.z, d = Math.hypot(dx, dz) || 1; if (d > c.T.hz + v.T.hz + 1 || c.vel.distanceTo(c.lv) < 3) continue; const a = (c.lv.x * dx + c.lv.z * dz) / d, b = -(v.lv.x * dx + v.lv.z * dz) / d; if (a > 6 && a > b + 2) { this.sore = 3; this.add(12); return; } } }
  sirens(dt) {
    if ((this.wail -= dt) > 0) return; this.wail = .5; let m = 1e9; for (const u of this.units) if (u.v.siren && !u.parked) { const v = u.v, s = Math.sin(v.yaw), c = Math.cos(v.yaw); m = Math.min(m, flat(v.pos, this.G.focus)); for (const q of this.G.traffic.list) { if (q.state !== 'ai') continue; const x = q.pos.x - v.pos.x, z = q.pos.z - v.pos.z, f = x * s + z * c; if (f > -4 && f < 32 && Math.abs(x * c - z * s) < 6) q.aside = 1.4; } } /* everybody else makes room */ if (m < 130 && !this.G.halt) audio.siren(.8 / (1 + m * m / 900), this.high = !this.high);
  }
  // one star less, and the chase is over when the last one is gone
  down() {
    const G = this.G; this.hid = 0; this.stars--; this.heat = NEED[this.stars]; if (this.stars) return audio.tick(); const n = this.top; this.reset(); G.hud.shout('बच गए!'); audio.score(9); G.hud.add(120 * n * n, 'Police ko chakma!', G.player.pos); this.radio(CTRL, any(['We lost them. Back to the station, the tea is getting cold.', 'No sign of them. Everybody back to normal.', 'They are gone. We will get them next time.']), true);
  }
  // everything away at once
  clear() { for (const u of [...this.units]) this.scrap(u); for (const B of [...this.blocks]) this.open(B, true); for (const c of [...this.cops]) this.gone(c); for (const [, t] of this.lamps) this.G.story.take(t); this.lamps = []; this.reset(); this.paint(); }

  // ---- caught
  async caught() {
    const G = this.G, S = G.story, P = G.player, n = this.stars, t = this.t; if (this.busy) return; this.busy = true; const p = P.pos, at = { x: p.x, z: p.z }; this.hold = 1;
    try {
      if (S.on) { /* a mission goes on, but the time at the station is lost */ const c = $('#cover'), was = c.textContent; G.drag = .35; await nap(700); G.drag = 0; c.textContent = 'At the police station…'; c.classList.add('on'); S.hold = true; await nap(700); this.clear(); if (S.on && S.run) { const T = S.target || at; G.land(T.x, T.z, 48); /* not far from what is to be done next */ S.caught?.(n); } S.hold = false; c.classList.remove('on'); c.textContent = was; return; }
      G.live = false; S.hide(); G.cine = S.orbit(); audio.lose(); G.drag = .35; await nap(1300); G.drag = 0; const fine = Math.min(Math.round(G.hud.pts), FINE[n]), m = Math.floor(t / 60), wait = S.card({ bad: true, small: 'Arrested', title: 'Pakde gaye!', stars: 0, rows: [['Wanted level', '★'.repeat(n)], ['On the run', `${m}:${String(Math.floor(t % 60)).padStart(2, '0')}`], ['Fine', `${fine.toLocaleString('en-IN')} points`]], text: any(['Daroga Ji writes everything down, slowly, in three copies. Then he lets you go.', 'A night at the station, one cup of terrible tea, and you are free again.', 'The constable knows your chacha. You get away with a fine this time.']), acts: [['Walk out', 1]] });
      await wait; this.clear(); while (G.busy) await nap(30); const q = G.kerb(at.x, at.z, 170, 2); await G.travel(q.x, q.z); S.sweep(P.pos.x, P.pos.z, 14); if (S.busy || S.on) return; G.hud.pts = Math.max(0, G.hud.pts - fine); G.cine = null; G.halt = false; G.live = true; $('#hud').classList.add('on'); G.idleMouse = 9; G.lock(); const a = placeAt(P.pos.x, P.pos.z); G.hud.hint(`Free again${a ? `, in ${a.n}` : ''}. The fine was ${fine.toLocaleString('en-IN')} points`, 6);
    } finally { this.busy = false; this.hold = 0; }
  }

  // ---- on the screen: the stars, how long one has to stay hidden, the hand on the collar
  paint() {
    const e = $('#cops'), n = this.busy ? 0 : this.stars, hid = n && !this.seen && this.here, k = n ? `${n}${hid ? 'h' : ''}${this.hold > .02 ? 'a' : ''}` : ''; if (k !== this.was) { this.was = k; e.classList.toggle('on', !!n); e.classList.toggle('hid', !!hid); e.classList.toggle('held', this.hold > .02); $('#hud').classList.toggle('wanted', !!n); if (n) { const b = e.firstElementChild; b.innerHTML = '★'.repeat(n) + (n < 5 ? `<i>${'★'.repeat(5 - n)}</i>` : ''); b.setAttribute('aria-label', `Wanted: ${n} of 5 stars`); } }
    if (!n) return; const held = this.hold > .02; put(e.lastElementChild, held ? 'Arrest! Get away!' : hid ? 'Out of sight, stay hidden' : this.seen ? 'Police can see you' : 'Police on the way'); const w = `${Math.round((held ? this.hold : hid ? 1 - this.hid / HIDE(n) : 1) * 100)}%`, b = e.querySelector('em'); if (b.style.width !== w) b.style.width = w;
  }
  // for the round map
  spots() { const o = []; if (!this.units.length && !this.cops.length && !this.blocks.length) return o; const a = Math.floor(this.G.time * 3) % 2, on = this.stars > 0; if (on && !this.seen && this.here && this.last) o.push({ x: this.last.x, z: this.last.z, R: 35 + this.hid * 5 }); for (const B of this.blocks) o.push({ x: B.x, z: B.z, c: '#ff9d1e', s: 10 }); for (const c of this.cops) if (!c.post && on) o.push({ x: c.h.pos.x, z: c.h.pos.z, c: '#3a6bff', s: 7 }); if (on) for (const u of this.units) o.push({ x: u.v.pos.x, z: u.v.pos.z, c: a ? '#ff3b2e' : '#3a6bff', s: 12 }); return o; }
}
const ZERO = { x: 0, z: 0 };
