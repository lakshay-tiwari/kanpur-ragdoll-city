// The story "Kanpur ka Boss": which mission is on, what the player is asked to do, the screens in between, and what is kept for the next visit. The missions themselves are in missions.js.
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { saved } from './boot.js'; import { clamp, damp, lin, angDiff } from './util.js'; import { along, roadAt, groundAt } from './net.js'; import { audio } from './audio.js';
import { Human, GR, grp } from './people.js'; import { upright, goWide } from './touch.js'; import { Racer } from './racers.js'; import { MISSIONS, ENDING, rank } from './missions.js';
const $ = s => document.querySelector(s), PI = Math.PI, V = new THREE.Vector3(), W = new THREE.Vector3(), Mx = new THREE.Matrix4(), Q = new THREE.Quaternion(), S1 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), nap = ms => new Promise(r => setTimeout(r, ms));
const num = n => Math.round(n).toLocaleString('en-IN'), min = t => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, '0')}`, far = d => d < 950 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(1)} km`;
const put = (e, s) => { if (e.textContent !== s) e.textContent = s; }, starry = n => '★'.repeat(n) + (n < 3 ? `<i>${'★'.repeat(3 - n)}</i>` : '');
const mark = (town, hide, on) => { $('#town').hidden = !!hide; put($('#town span'), on ? 'City' : 'Start in'); for (const b of $('#town').querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.v === town); };
const GOLD = '#ffc22e', RED = '#ff4a2e';
export class Story {
  constructor(G) {
    this.G = G; this.on = this.hold = this.busy = this.free = this.ended = false; this.n = 0; this.r = []; this.miss = []; this.acts = []; this.empty();
    // what is kept: for every mission passed [stars, seconds, points]
    try { const k = JSON.parse(saved.get('kstory')); if (Array.isArray(k?.r)) for (const q of k.r.slice(0, MISSIONS.length)) { if (!Array.isArray(q) || !q.every(Number.isFinite) || q.length < 3) break; this.r.push([clamp(Math.round(q[0]), 1, 3), Math.max(0, q[1]), Math.max(0, q[2])]); } this.ended = !!k?.e && this.r.length === MISSIONS.length; } catch { /* nothing kept yet */ }
    $('#alt').onclick = () => this.acts[1]?.(); $('#list').onclick = () => this.acts[2]?.(); this.signs();
    addEventListener('keydown', e => { if (e.code === 'Enter' && !e.repeat && this.pick && !document.activeElement?.closest?.('#card')) this.pick(this.main); else if (this.closing && this.run && !e.repeat && (e.code === 'Enter' || e.code === 'Space' || e.code === 'Escape')) this.skip(); });
    addEventListener('pointerdown', () => { if (this.closing && this.run) this.skip(); });
  }
  empty() { this.racers = []; this.cars = []; this.people = []; this.things = []; this.goods = []; this.tips = []; this.foes = []; this.rules = []; this.aims = null; this.target = this.ride = this.run = this.wait = this.meter = this.left = null; this.time = this.wanted = 0; this.caught = null; this.text = this.tally = this.late = ''; this.up = this.away = this.closing = false; }
  get next() { return this.r.length; } get stars() { return this.r.reduce((n, q) => n + q[0], 0); } get P() { return this.G.player; } get touch() { return !!this.G.touch; }
  // how often this mission went wrong lately, four at most: each time it gets a little easier
  get ease() { return Math.min(4, this.miss[this.n] || 0); }
  keep() { saved.set('kstory', JSON.stringify({ r: this.r, e: +this.ended })); }

  // ---- the menu: what its three buttons say and do
  first() { this.acts[0]?.(); }
  menu() {
    const n = this.next, N = MISSIONS.length, all = n >= N, play = ['Keep going', () => this.G.play()], roam = ['Free play', () => this.G.play()], list = n ? ['Missions', () => this.missions()] : null, go = [n ? 'Continue story' : 'Start story', () => this.start(n)];
    const away = !this.on && this.G.town() === 'Lucknow'; /* the story plays in Kanpur, so there free play comes first */ mark(this.G.town(), this.on || this.G.police.stars > 0 || this.G.police.busy, this.G.started);
    const b = this.on ? [play, ['Restart mission', () => this.start(this.n, true)], ['Leave mission', () => this.leave()]] : this.free ? [play, ...all ? [list] : [go, list]] : all ? [roam, list] : away ? [roam, go, list] : [go, roam, list];
    ['#play', '#alt', '#list'].forEach((s, i) => { const q = b[i]; $(s).hidden = !q; this.acts[i] = q && q[1]; if (q) put($(s), q[0]); });
    put($('#tale'), this.on ? `Mission ${this.n + 1} of ${N}: ${MISSIONS[this.n].name}` : (away && !all ? `The story plays in Kanpur.${n ? ' ' : ''}` : '') + (all ? `Story finished. You are ${rank(this.stars)}, with ${this.stars} of ${N * 3} stars.` : n ? `Next is mission ${n + 1} of ${N}, ${MISSIONS[n].name}. You have ${this.stars} ${this.stars === 1 ? 'star' : 'stars'}.` : ''));
  }
  async missions() { const n = this.next, i = await this.card({ small: `${this.stars} of ${MISSIONS.length * 3} stars`, title: 'Missions', list: MISSIONS.map((m, i) => [m.name, i <= n, this.r[i]?.[0] || 0]), acts: [['Back', -1]] }); if (i >= 0) this.start(i); else this.back(); }
  back() { $('#menu').classList.remove('off'); this.menu(); }

  // ---- from one mission to the next
  async start(i, again) {
    const G = this.G, M = MISSIONS[i], hud = G.hud; if (!M || this.busy || upright()) return; this.busy = true; if (G.touch) goWide(); audio.start(); audio.mute(false);
    try {
      G.live = false; G.halt = true; this.hide(); $('#menu').classList.add('off'); while (G.busy) await nap(30); if (!this.on) this.was = hud.pts; const p = G.player.pos, near = again && G.started && G.env.name === M.time && Math.hypot(p.x - M.at[0], p.z - M.at[1]) < 70;
      G.started = this.on = true; this.free = false; this.n = i; this.clean(); G.traffic.share = M.cars ?? 1; if (near) { this.sweep(M.at[0], M.at[1], 60, true); G.land(...M.at); } else await G.travel(...M.at, M.time);
      hud.pts = hud.shown = hud.n = hud.t = 0; M.setup(this); G.halt = false; G.cine = this.orbit();
      if (!again && !await this.card({ small: `Mission ${i + 1} of ${MISSIONS.length}`, title: M.name, text: M.intro, rows: this.r[i] ? [['Best so far', starry(this.r[i][0]), 1]] : [], acts: [['Start', 1], ['Back', 0]] })) { this.busy = false; return this.leave(); }
      this.begin(M.run(this));
    } finally { this.busy = false; }
  }
  begin(run) { const G = this.G; G.cine = null; G.halt = false; G.live = true; this.time = 0; $('#hud').classList.add('on', 'story'); this.run = run; G.idleMouse = 9; G.lock(); this.paint(); if (upright()) G.act('KeyP'); /* the phone was turned while the place was built */ }
  hide() { const G = this.G; G.letGo(); for (const k in G.K) if (G.K[k] === true) G.K[k] = false; $('#hud').classList.remove('on'); this.hush(); if (document.pointerLockElement) document.exitPointerLock(); }
  async finish(win, o) {
    const G = this.G, i = this.n, M = MISSIONS[i], N = MISSIONS.length; this.run = null; this.busy = true; G.live = false; this.hide(); this.to(null); this.tips = []; for (const r of this.racers) { r.top = 0; r.prey = null; }
    if (!o.film) G.cine = this.orbit(); win ? audio.win() : audio.lose(); G.drag = .35; await nap(1200); G.drag = 0;
    this.miss[i] = win ? 0 : (this.miss[i] || 0) + 1; if (!win) { const a = await this.card({ bad: true, small: `Mission ${i + 1}: ${M.name}`, title: 'Mission failed', text: o.why, acts: [['Try again', 1], ['Leave', 0]] }); this.busy = false; return a ? this.start(i, true) : this.leave(); }
    const st = clamp(o.stars, 1, 3), p = Math.round(G.hud.pts), was = this.r[i]; this.r[i] = was ? [Math.max(was[0], st), Math.min(was[1], this.time), Math.max(was[2], p)] : [st, this.time, p]; this.keep();
    const last = i === N - 1, a = await this.card({ small: `Mission ${i + 1} of ${N} passed`, title: M.name, stars: st, rows: [['Time', min(this.time)], ...o.rows || [], ['Points', num(p)]], text: st < 3 && M.more ? `${o.text} ${M.more}` : o.text, acts: [[last ? 'See the ending' : 'Next mission', 2], ['Play again', 1], ['Leave', 0]] });
    this.busy = false; if (!a) return this.leave(); return a === 1 ? this.start(i, true) : last ? this.end() : this.start(i + 1);
  }
  // out of the story, back to the menu; the vehicle one had stays there
  async leave(then) { const G = this.G; G.live = false; G.halt = true; this.hide(); this.clean(true); G.safe(); this.on = false; $('#hud').classList.remove('story'); G.hud.pts = G.hud.shown = this.was || 0; if (!then) this.back(); await this.light(); then?.(); }
  async light() { const G = this.G; while (G.busy) await nap(30); if (G.env.name !== G.clock) await G.setTime(G.clock, true); }
  async end() {
    const G = this.G, E = ENDING; if (this.busy) return; this.busy = this.on = true; G.halt = true; $('#menu').classList.add('off'); this.clean(); G.traffic.share = 0; while (G.busy) await nap(30); await G.travel(...E.at, E.time); E.setup(this); this.busy = false; this.closing = true; this.film(true); G.halt = false; G.live = false; this.run = E.run(this);
  }
  skip() { if (this.time > 1.5) { this.time = 0; this.credits(); } }
  async credits() {
    const G = this.G, N = MISSIONS.length; this.run = null; this.closing = false; this.film(false, true); this.hush(); this.ended = true; this.keep(); audio.win(); const s = this.stars, t = this.r.reduce((n, q) => n + q[1], 0), p = this.r.reduce((n, q) => n + q[2], 0);
    const a = await this.card({ small: 'The end. Your rank:', title: rank(s), rows: [['Total time', min(t)], ['Score', num(p)], ['Stars', `${s} of ${N * 3}`]], text: s < N * 3 - 1 ? 'Play any mission again for more stars and a higher rank.' : 'From one bag and no money to the top of the city. Kanpur is yours.', acts: [['Free play', 1], ['Missions', 2]] });
    G.land(this.P.pos.x, this.P.pos.z); await this.leave(a === 1 ? () => G.play() : () => this.missions());
  }

  // ---- cards: the text on the left, the city goes on behind it. Gives back what was chosen.
  card(o) {
    const c = $('#card'), d = c.firstElementChild, q = s => d.querySelector(s); $('#menu').classList.add('off'); c.classList.toggle('bad', !!o.bad); put(q('small'), o.small || ''); put(q('h2'), o.title); put(q('h3'), o.sub || ''); put(q('p'), o.text || '');
    const st = q('.stars'); st.innerHTML = o.stars ? starry(o.stars) : ''; st.setAttribute('aria-label', o.stars ? `${o.stars} of 3 stars` : ''); const dl = q('dl'), ol = q('ol'), nav = q('nav'); dl.innerHTML = ol.innerHTML = nav.innerHTML = '';
    for (const [k, v, html] of o.rows || []) { const a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = k; html ? (b.innerHTML = v, b.className = 'stars') : b.textContent = v; dl.append(a, b); }
    return new Promise(ok => {
      const at = performance.now(), pick = this.pick = v => { if (performance.now() - at < 450) return; /* a tap that was still meant for the game */ this.pick = null; c.classList.remove('on'); ok(v); }, btn = (t, v) => { const b = document.createElement('button'); b.textContent = t; b.onclick = () => pick(v); return b; };
      (o.list || []).forEach(([name, open, stars], i) => { const li = document.createElement('li'), b = btn('', i); b.disabled = !open; const [x, y, z] = ['span', 'span', 'span'].map(t => document.createElement(t)); x.textContent = i + 1; y.textContent = name; z.className = 'stars'; if (stars) z.innerHTML = starry(stars); else z.textContent = open ? 'New' : ''; b.append(x, y, z); li.append(b); ol.append(li); });
      for (const [t, v] of o.acts) nav.append(btn(t, v)); this.main = o.acts[0][1]; c.scrollTop = 0; c.classList.add('on');
    });
  }

  // ---- everything a mission put into the city is taken away again
  clean(stay) {
    const G = this.G, T = G.traffic; G.police.clear(); G.cine = null; G.drag = 0; this.hold = false; this.film(false); this.hush(); this.to(null); G.calm(); this.P.h.act = null; this.music = 0; this.rocket = null; for (const r of this.racers) if (!r.v.dead) T.remove(r.v); for (const v of this.cars) if (!v.dead) { if (stay && !v.boomed) { v.keep = false; v.tough = 1; } else T.remove(v); }
    for (const p of this.people) if (p.keep) stay ? (p.keep = false, p.home = null, G.peds.go(p)) : G.peds.drop(p); for (const o of this.goods) if (!o.dead) G.props.kill(o); for (const t of [...this.things]) this.take(t); T.share = 1; this.empty();
  }

  // ---- setting the scene
  // a spot beside a way: s metres along it, out metres beyond the kerb (less than zero: on the street), sd -1 left, 1 right
  side(w, s, out = 0, sd = -1) { const m = along(w, s, 0, {}), r = roadAt(m.x, m.z); return along(w, s, sd * ((r && r.out < 2 ? r.s.h : 3.4) + out), {}); }
  sweep(x, z, r, all) { const T = this.G.traffic; for (const v of [...T.list]) if ((v.state === 'ai' || all && v.state === 'wreck') && !v.keep && Math.hypot(v.pos.x - x, v.pos.z - z) < r) T.remove(v); }
  car(type, q, col, tough = 1) { this.sweep(q.x, q.z, 9, true); const v = this.G.traffic.make(type, q.x, q.z, q.yaw, 'wreck'); v.keep = true; v.tough = tough; if (col) v.it.col = [...lin(col)]; this.cars.push(v); return v; }
  sit(v) { const P = this.P; P.enter(v); P.yaw = v.yaw + PI; P.pitch = .16; this.G.focus.copy(v.pos); }
  stand(q, at) { const P = this.P; P.place(q.x, groundAt(q.x, q.z), q.z); if (at) { P.h.yaw = Math.atan2(at.x - q.x, at.z - q.z); P.yaw = P.h.yaw + PI; } P.pitch = .16; this.G.focus.copy(P.h.pos); }
  racer(type, w, s, o) { const q = along(w, s, o.side ?? -2.6, {}); this.sweep(q.x, q.z, 9, true); const r = new Racer(this.G, type, w, s, o); this.racers.push(r); if (o.foe) this.foes.push(r); return r; }
  person(look, q, act, name) {
    const G = this.G, h = new Human(look), p = { h, name, keep: true, state: 'stay', t: 1e9, sp: 1.5, wait: 0, road: true, dir: 1, side: 1, s: 1, i: 1.2, curious: true, home: { x: q.x, z: q.z, yaw: q.yaw || 0, act } }; h.pos.set(q.x, groundAt(q.x, q.z), q.z); h.gy = h.pos.y; h.yaw = p.home.yaw; h.act = act || null; h.state = 'idle';
    G.crowd.add(h); G.peds.list.push(p); G.peds.locate(p); p.e = p.e || G.peds.round(90)[0]; h.pose(.1); this.people.push(p); return p;
  }
  face(p, q) { const y = Math.atan2(q.x - p.h.pos.x, q.z - p.h.pos.z); p.h.yaw = p.home.yaw = y; }
  act(p, a) { p.home.act = a; if (p.state === 'stay') p.h.act = a; }
  // somebody rides along in the back
  board(p, v) { const G = this.G, i = G.peds.list.indexOf(p), h = p.h; if (i >= 0) { G.peds.leave(p); G.peds.list.splice(i, 1); } if (h.rag) h.drop(G.world); p.in = v; h.pas = true; h.state = 'sit'; h.seat = v.T.pas[0]; h.vehicle = v; h.act = null; h.panic = false; h.blend = 0; v.riders.push(h); for (let q = 0; q < 12; q++) h.pose(.1); }
  // and gets out again, at the kerb
  alight(p, q) { const v = p.in, h = p.h; if (!v) return; const i = v.riders.indexOf(h); if (i < 0) return; v.riders.splice(i, 1); p.in = null; h.pas = false; h.vehicle = null; h.rootQ = null; h.reach = null; h.state = 'idle'; h.pos.set(q.x, groundAt(q.x, q.z), q.z); h.vel.set(0, 0, 0); h.yaw = p.home.yaw = q.yaw || 0; p.home.x = q.x; p.home.z = q.z; p.state = 'stay'; p.t = 1e9; this.G.peds.list.push(p); h.pose(.1); }
  prop(type, x, z, yaw = 0, o = {}) { const p = this.G.props.spawn(type, x, o.y ?? groundAt(x, z), z, yaw, o.vel, o.key); this.goods.push(p); return p; }
  add(o, move) { this.G.scene.add(o); const t = { o, move }; this.things.push(t); return t; }
  take(t) { const i = this.things.indexOf(t); if (i < 0) return; this.things.splice(i, 1); this.G.scene.remove(t.o); t.o.traverse(m => { m.geometry?.dispose(); if (m.material && !m.material.shared) { m.material.map?.dispose(); m.material.dispose(); } }); }
  // a painted cloth or board, to be read from both sides
  cloth(w, h, draw) { const c = document.createElement('canvas'), k = c.getContext('2d'); c.width = 512; c.height = Math.round(512 * h / w); draw(k, c.width, c.height); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.MeshBasicMaterial({ map: t, toneMapped: false }), g = new THREE.Group(), p = new THREE.PlaneGeometry(w, h); for (const y of [0, PI]) { const q = new THREE.Mesh(p, m); q.rotation.y = y; q.position.z = y ? -.012 : .012; g.add(q); } g.paint = m; return g; }

  // ---- what missions say to the player
  goal(s) { this.text = s; } tell(keys, thumbs, t = 7) { this.G.hud.hint(this.touch ? thumbs : keys, t); }
  clock(t, late) { this.left = t; this.late = late || ''; this.beep = 0; }
  rule(f) { this.rules.push(f); return () => { const i = this.rules.indexOf(f); if (i >= 0) this.rules.splice(i, 1); }; }
  // somebody speaks; gives back how many seconds it takes to read
  say(who, text, t = 1.5 + text.length * .052) { const e = $('#talk'); put(e.firstElementChild, who); put(e.lastElementChild, text); e.classList.add('on'); $('#hud').classList.add('talking'); this.hushed(); this.quiet = t; this.voice = this.people.find(p => p.name === who); if (this.voice) this.voice.h.talk = true; return t; }
  hushed() { if (this.voice) this.voice.h.talk = false; this.voice = null; }
  hush() { this.quiet = 0; $('#talk').classList.remove('on'); $('#hud').classList.remove('talking'); this.hushed(); }
  // where to go next: a light over the place, a sign on the screen and the way on the map. body: it moves; line: a fixed way there
  to(q, o = {}) { const m = this.G.hud?.city; this.target = q && { ...o, x: q.x, z: q.z, body: o.body || null }; if (!m) return; m.aim = q ? { x: q.x, z: q.z, n: o.name || 'Goal', fixed: true, line: o.line } : null; if (!q) m.way = null; m.follow(); }
  near(q, r) { const p = this.P.pos, x = q.x ?? q.pos.x, z = q.z ?? q.pos.z; return Math.hypot(p.x - x, p.z - z) < r; }
  // until the player gets there, and slowly enough if they are to stop
  *reach(q, o = {}) { this.to(q, { r: 5, ...o }); yield () => this.near(this.target, (o.r || 5) + 1) && (!o.stop || this.P.pos === this.P.h.pos || this.P.kmh < o.stop * 3.6) && !this.away; this.to(null); }
  // they need this vehicle: away from it, the goal is to get back in
  rides(v, name) { this.ride = v && { v, name }; this.away = false; }
  *getIn(v, text, name) { this.goal(text); this.to(v.pos, { body: v.pos, r: 0, name: name.replace(/^the (.)/, (_, c) => c.toUpperCase()) }); yield () => this.P.car === v || v.boomed || v.dead; this.to(null); this.rides(v, name); /* destroyed before one got in: the next step says so */ yield 0; }

  // ---- every step of the game
  pre(dt) { const P = this.P; for (const r of this.racers) { if (r.gone) continue; if (!r.go) { r.still(); continue; } if (r.prey) r.chase(dt, P.pos, P.car ? P.car.vel : P.h.vel); r.update(dt); } }
  tick(dt) {
    if (this.people.length) this.folk(); if (this.quiet > 0 && (this.quiet -= dt) <= 0) this.hush(); this.sirens(dt); if (this.music) this.drums(dt); this.rocket?.(dt); if (!this.run) return; if (this.closing) { this.time += dt; return this.go(dt); }
    const P = this.P, R = this.ride, T = this.target; if (T?.body) { T.x = T.body.x; T.z = T.body.z; const a = this.G.hud.city.aim; if (a) { a.x = T.x; a.z = T.z; } }
    if (!this.hold) { this.time += dt; if (this.left !== null) { this.left -= dt; if (this.left <= 5 && this.left > 0 && Math.ceil(this.left) !== this.beep) { this.beep = Math.ceil(this.left); audio.tick(); } if (this.left <= 0) { this.left = 0; if (this.late) return this.finish(false, { why: this.late }); } } }
    if (R) { if (R.v.boomed || R.v.dead) return this.finish(false, { why: `${R.name[0].toUpperCase() + R.name.slice(1)} is finished. So is the job.` }); if (R.v.pos.y < -1.7) return this.finish(false, { why: `${R.name[0].toUpperCase() + R.name.slice(1)} is taking a bath.` }); this.away = P.car !== R.v; if (this.away && !this.near(R.v.pos, 130)) return this.finish(false, { why: `You left ${R.name} behind.` }); }
    for (const f of [...this.rules]) { const why = f(dt); if (!this.run) return; if (why) return this.finish(false, { why }); } this.go(dt);
  }
  go(dt) { const w = this.wait; if (typeof w === 'number') { if ((this.wait -= dt) > 0) return; } else if (w && !w(dt)) return; const { done, value } = this.run.next(); if (!done) this.wait = value ?? null; else if (this.closing) this.credits(); else this.finish(true, value || {}); }
  // people of the story go back to their place after a fall
  folk() { for (const p of this.people) { const q = p.home; if (!p.keep || p.in || !q) continue; if (p.state === 'flee' || p.state === 'walk') { p.state = 'walk'; p.h.panic = false; p.path = null; p.tx = q.x; p.tz = q.z; p.pause = 1e9; p.wait = 0; p.road = true; p.off = true; } else if (p.off && p.state === 'stay') { p.off = false; p.h.act = q.act || null; p.h.yaw = q.yaw; } } }

  // a sutli bomb thrown roughly towards something the mission wants hit lands there and goes off at once
  assist(o, a) { if (!this.run || !this.aims) return; const p = o.it.p, way = Math.atan2(a.x, a.z); let b = null, m = .42; for (const q of this.aims()) { const dx = q.pos.x - p.x, dz = q.pos.z - p.z, d = Math.hypot(dx, dz), e = Math.abs(angDiff(way, Math.atan2(dx, dz))); if (d > 2.5 && d < 32 && e < m) { m = e; b = q; } } if (!b) return; const q = b.pos, v = b.vel || UP, u = b.vel ? 1 : 0, t = clamp(Math.hypot(q.x - p.x, q.z - p.z) / 17, .5, 1.7); o.body.setLinvel({ x: (q.x - p.x) / t + v.x * u, y: ((q.y || 0) + .5 - p.y) / t + 6.5 * t, z: (q.z - p.z) / t + v.z * u }, true); o.fuse = t + .08; }

  // ---- films: black bars, the camera on its own
  film(on, still) { $('#film').classList.toggle('on', on); this.hold = on; if (on) { this.G.letGo(); $('#hud').classList.remove('on'); } else if (!still) { this.G.cine = null; if (this.run && this.G.live) $('#hud').classList.add('on'); } }
  // from a to b in t seconds, looking at c (places as [x, y, z], or a function that gives one)
  shot(a, b, c, t = 6, fov = 46) { let s = 0; const at = q => typeof q === 'function' ? q() : q; this.G.cine = (cam, dt) => { s = Math.min(1, s + dt / t); const e = s * s * (3 - 2 * s), p = at(a), q = at(b), l = at(c); cam.position.set(p[0] + (q[0] - p[0]) * e, p[1] + (q[1] - p[1]) * e, p[2] + (q[2] - p[2]) * e); this.lens(cam, fov); cam.lookAt(l[0], l[1], l[2]); }; }
  lens(cam, fov) { if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); } }
  // slowly round the player, who stands right of the middle so that the card's text has its place
  orbit(r = 0, sp = .1) { const G = this.G, P = G.player; let a = P.yaw + .35, d = 0; const c = new THREE.Vector3(1e9, 0, 0); return (cam, dt) => {
    const v = P.car, R = r || (v ? 4.2 + v.T.hz * 1.6 : 4.4), t = P.pos; a += dt * sp; W.set(t.x, t.y + (v ? 1.1 : P.h.rag ? .6 : 1.25), t.z); c.distanceTo(W) > 6 ? c.copy(W) : c.lerp(W, 1 - Math.exp(-6 * dt)); V.set(Math.sin(a), .3, Math.cos(a)).normalize(); const hit = G.world.castRay(new RAPIER.Ray(c, V), R + .3, true, undefined, grp(0xffff, GR.WORLD | GR.CAM)), D = hit ? Math.max(1.2, hit.timeOfImpact - .3) : R; d = !d || D < d ? D : damp(d, D, 2, dt);
    cam.position.copy(c).addScaledVector(V, d); cam.position.y = Math.max(cam.position.y, groundAt(cam.position.x, cam.position.z) + .3); this.lens(cam, 52); const k = Math.min(.3, .16 * cam.aspect) * d; cam.lookAt(c.x - Math.cos(a) * k, c.y, c.z + Math.sin(a) * k); }; }

  // ---- signs in the city: a light where to go, arrows over people and things, police lights
  signs() {
    const c = document.createElement('canvas'); c.width = 2; c.height = 128; const k = c.getContext('2d'), g = k.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, '#fff0'); g.addColorStop(.55, '#ffffff30'); g.addColorStop(1, '#ffffffb0'); k.fillStyle = g; k.fillRect(0, 0, 2, 128); const t = new THREE.CanvasTexture(c), mat = o => new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, ...o }), S = this.G.scene;
    const tube = new THREE.CylinderGeometry(1, 1, 1, 48, 1, true); tube.translate(0, .5, 0); const ring = new THREE.RingGeometry(.86, 1, 48), wide = new THREE.RingGeometry(.985, 1, 96); ring.rotateX(-PI / 2); wide.rotateX(-PI / 2); this.rings = [ring, wide]; this.beam = new THREE.Mesh(tube, mat({ map: t })); this.ring = new THREE.Mesh(ring, mat({ opacity: .85, polygonOffset: true, polygonOffsetFactor: -4 })); const cone = new THREE.ConeGeometry(.3, .62, 4); cone.rotateX(PI); this.arrow = new THREE.InstancedMesh(cone, new THREE.MeshBasicMaterial({ toneMapped: false }), 24); this.arrow.setColorAt(0, new THREE.Color('#fff'));
    for (const m of [this.beam, this.ring, this.arrow]) { m.visible = false; m.frustumCulled = false; m.renderOrder = 8; S.add(m); } this.tint = new THREE.Color();
  }
  arrows(on) { let n = 0; const G = this.G, a = this.arrow; if (on) for (const t of this.tips) { const p = t.at.pos || t.at; if (n >= 24) break; const k = 1 + clamp((Math.hypot(p.x - G.camera.position.x, p.z - G.camera.position.z) - 18) / 40, 0, 1.6); Mx.compose(V.set(p.x, (p.y || 0) + (t.h ?? 2.3) + .3 * k + Math.sin(G.time * 4 + n) * .12, p.z), Q.setFromAxisAngle(UP, G.time * 1.6), S1.setScalar(k)); a.setMatrixAt(n, Mx); a.setColorAt(n++, this.tint.set(t.c || GOLD)); } a.count = n; a.visible = n > 0; if (n) { a.instanceMatrix.needsUpdate = true; a.instanceColor.needsUpdate = true; } }
  // red and blue on the roof, POLICE on the sides
  police(v) {
    const g = new THREE.Group(), box = (w, h, d, x, y, z, m) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); q.position.set(x, y, z); g.add(q); return q; }, flat = c => new THREE.MeshBasicMaterial({ color: c, toneMapped: false }), y = v.T.hy * 2 + .02, z = -.25, dark = flat('#17191c'), red = flat('#f00'), blue = flat('#00f'); box(1.16, .06, .3, 0, y, z, dark); box(.5, .13, .26, -.31, y + .09, z, red); box(.5, .13, .26, .31, y + .09, z, blue);
    if (!this.plate) { const c = document.createElement('canvas'); c.width = 512; c.height = 96; const k = c.getContext('2d'); k.fillStyle = '#1b3a86'; k.fillRect(0, 0, 512, 96); k.fillStyle = '#fff'; k.font = '900 74px "Noto Sans",sans-serif'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText('POLICE', 256, 52); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; this.plate = new THREE.MeshBasicMaterial({ map: t, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }); this.plate.shared = true; } const m = this.plate; for (const s of [-1, 1]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(1.7, .3), m); q.position.set(s * (v.T.hx + .025), .86, -.1); q.rotation.y = s * PI / 2; g.add(q); }
    let n = Math.random() * 3 | 0; v.siren = true; return this.add(g, () => { g.position.copy(v.it.p); g.quaternion.copy(v.it.q); g.visible = !v.dead; const a = Math.floor(this.G.time * 7) % 4 < 2, on = !v.boomed && v.siren; red.color.set(on && a ? '#ff2a1a' : '#4a0a08'); blue.color.set(on && !a ? '#3a6bff' : '#0a1450'); if (on && this.G.night && ++n % 3 === 0) { V.set(a ? -.4 : .4, y + .3, z).applyQuaternion(g.quaternion).add(g.position); const d = V.distanceTo(this.G.camera.position), s = clamp(d * .24, .8, 5.5); /* small and faint near the camera: it must never fill the picture with flashing light */ if (d > 4) this.G.fx.put({ x: V.x, y: V.y, z: V.z, life: .09, s0: s, s1: s, c: a ? [1, .1, .06] : [.12, .22, 1], a: .42 * clamp((d - 4) / 14, .15, 1), kind: 1, k: 0 }); } });
  }
  sirens(dt) { if ((this.wail = (this.wail || 0) - dt) > 0) return; this.wail = .5; let m = 1e9; for (const r of this.racers) if (r.v.siren && !r.gone) m = Math.min(m, Math.hypot(r.v.pos.x - this.G.focus.x, r.v.pos.z - this.G.focus.z)); if (m < 130 && !this.G.halt) audio.siren(.9 / (1 + m * m / 900), this.high = !this.high); }

  // a dhol, sixteen beats to the round
  drums(dt) { if ((this.beat = (this.beat || 0) - dt) > 0) return; this.beat += .155; const i = this.step = ((this.step || 0) + 1) % 16, k = 'D..nD.n.D.DnD.nn'[i]; if (k !== '.') audio.dhol(k === 'D', this.music); }

  // ---- every picture
  frame() {
    const G = this.G, T = this.target, on = this.on && !!this.run && !G.cine, zone = on && T && T.r > 0 && !this.away; for (const t of this.things) t.move?.(); this.arrows(on); this.beam.visible = this.ring.visible = !!zone;
    if (zone) { const y = groundAt(T.x, T.z), k = 1 + Math.sin(G.time * 3) * .03; this.beam.position.set(T.x, y, T.z); this.beam.scale.set(T.r, T.r > 10 ? .8 : 5.5, T.r); this.ring.geometry = this.rings[+(T.r > 10)]; this.ring.position.set(T.x, y + .06, T.z); this.ring.scale.set(T.r * k, 1, T.r * k); } if (this.on && G.live) this.paint(); else if (!this.on || G.cine) $('#pin').classList.remove('on');
  }
  paint() {
    const g = $('#goal'), R = this.ride, off = this.away && R; put(g.firstElementChild, `${this.n + 1}. ${MISSIONS[this.n].name}`); put(g.children[1], off ? `Get back in ${R.name}` : this.text); const t = this.left !== null ? min(Math.ceil(this.left)) : this.up ? min(this.time) : '', e = $('#gtime'); put(e, t); e.classList.toggle('low', this.left !== null && this.left < 10); put($('#gcount'), this.tally);
    const b = $('#gbar'), m = this.meter; b.classList.toggle('on', !!m); if (m) { put(b.firstElementChild, m[0]); const w = `${Math.round(clamp(m[1], 0, 1) * 100)}%`, i = b.querySelector('em'); if (i.style.width !== w) i.style.width = w; const c = m[2] ? '#ff5a3c' : ''; if (i.style.background !== c) i.style.background = c; } const T = off ? { x: R.v.pos.x, z: R.v.pos.z, y: 1.4 } : this.target; this.pin(T);
  }
  // the sign on the screen: over the place itself, or at the edge on the side to turn to
  pin(T) {
    const e = $('#pin'), G = this.G; if (!T || this.hold || T.r > 10 && this.near(T, T.r)) { e.classList.remove('on'); return; } const c = G.camera, W0 = $('#stage').clientWidth, H = $('#stage').clientHeight; c.updateMatrixWorld(); V.set(T.x, (T.body?.y ?? groundAt(T.x, T.z)) + (T.y ?? (T.r > 0 ? 2.6 : 2.9)), T.z).applyMatrix4(c.matrixWorldInverse); const f = Math.tan(c.fov * PI / 360), d = -V.z; let x = V.x / f / c.aspect, y = V.y / f; const back = d < .4; if (back) { x = x >= 0 ? 9 : -9; y = -.1; } else { x /= d; y /= d; }
    const mx = 1 - 76 / W0, out = Math.abs(x) > mx || back; x = clamp(x, -mx, mx); y = clamp(y, -.42, .56); e.classList.add('on'); e.classList.toggle('foe', !!T.foe); e.style.transform = `translate(${((x * .5 + .5) * W0).toFixed(1)}px,${((.5 - y * .5) * H).toFixed(1)}px)`; e.firstElementChild.style.transform = out ? `rotate(${x > 0 ? 90 : -90}deg)` : 'rotate(180deg)'; put(e.lastElementChild, far(Math.hypot(T.x - this.P.pos.x, T.z - this.P.pos.z)));
  }
  // for the round map: [who, where]
  spots() { if (!this.on || !this.run) return []; const o = []; for (const t of this.tips) { const p = t.at.pos || t.at; o.push({ x: p.x, z: p.z, c: t.c || GOLD, s: 11 }); } for (const r of this.foes) if (!r.gone) o.push({ x: r.v.pos.x, z: r.v.pos.z, c: RED }); const T = this.away ? this.ride.v.pos : this.target; if (T) o.push({ x: T.x, z: T.z, c: T.foe ? RED : GOLD }); return o; }
}
export { num, min };
