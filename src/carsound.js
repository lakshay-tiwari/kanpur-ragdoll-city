// Cars sound like real cars: short loops cut from recordings of real engines (listed in CREDITS.md), each at one engine speed. They are faded into each other as the revs change.
import { grab, breathe } from './boot.js';
// on, off: loops for pulling and for rolling, from slow to fast. idle: engine speed when standing; calm, shift: where the gear is changed in easy and in hard driving (turns a minute).
// ratio: km/h for every 1000 turns in each gear. tone: [pitch, dB] that stands out. vol: loudness.
export const CARS = {
  hatch: { on: ['d25', 'u54', 'u72', 'u95', 'u125'], off: ['d25', 'w48', 'w66', 'w90', 'w120'], idle: 850, calm: 2300, shift: 3800, ratio: [7.2, 13.5, 20.5, 28, 36], tone: [900, 2], vol: 1.6 }, // small petrol car
  sedan: { on: ['c23', 'w48', 'w66', 'w90', 'w120'], idle: 710, calm: 1950, shift: 3200, ratio: [8.4, 16, 24, 33, 43], tone: [230, 4], vol: 1.5 }, // bigger petrol car: lower and smoother
  suv: { on: ['b28', 'b49', 'b67', 'b85'], idle: 780, calm: 1850, shift: 2850, ratio: [8, 15.5, 24, 34, 46], tone: [1500, 1], vol: 1.65 }, // modern diesel
  taxi: { on: ['v26', 't49', 't67', 't85'], idle: 680, calm: 1700, shift: 2500, ratio: [8.5, 17, 27, 40], tone: [620, 3], vol: 1.5 }, // old diesel
};
const kept = {}; export const cars = { ready: false };
const STEP = [], MOVE = [-1, -1, -1, -1, 2, 4, 6, 8]; for (let i = 0, s = 7; i < 89; i++) { STEP.push(s); s += Math.max(1, s * 205 >> 11); }
// the file holds 4 bits for each sample: how far the sound moves from the one before, in steps that grow and shrink with it
function unpack(b, h) { const o = new Float32Array(h.n); let p = h.p, x = h.i; for (let i = 0; i < h.n; i++) { const c = i & 1 ? b[i >> 1] >> 4 : b[i >> 1] & 15, s = STEP[x]; let v = s >> 3; if (c & 4) v += s; if (c & 2) v += s >> 1; if (c & 1) v += s >> 2; p = Math.max(-32768, Math.min(32767, c & 8 ? p - v : p + v)); x = Math.max(0, Math.min(88, x + MOVE[c & 7])); o[i] = p / 32767 * h.g; } return o; }
export async function loadCars(url) { const b = await grab(url, 'arrayBuffer'), n = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); for (const k in head) { const h = head[k]; kept[k] = { hz: h.hz, wave: unpack(new Uint8Array(b, 4 + n + h.at, (h.n + 1) >> 1), h) }; await breathe(); } cars.ready = true; }
const buffer = (A, k) => { const q = kept[k]; if (q.wave) { q.b = A.createBuffer(1, q.wave.length, 22050); q.b.getChannelData(0).set(q.wave); q.wave = null; } return q.b; };
const near = (a, b, dt, t) => a + (b - a) * (1 - Math.exp(-dt / t)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// what the driver does with the engine. s keeps: rpm, gear, load (0 = rolling, 1 = pulling with full power)
export function drive(C, s, kmh, gas, dt) {
  const R = C.ratio, at = g => kmh / R[g] * 1000; if (s.rpm === undefined) { s.g = 0; while (s.g < R.length - 1 && at(s.g) > C.calm) s.g++; s.rpm = Math.max(C.idle, at(s.g)); s.load = s.a = s.cut = 0; s.since = 9; s.v = kmh; }
  s.a = near(s.a, (kmh - s.v) / dt, dt, .22); s.v = kmh; s.since += dt; s.cut -= dt; const pull = clamp(s.a / 13, 0, 1);
  const want = s.cut > 0 ? 0 : gas >= 1 ? .5 + .5 * pull : gas > 0 ? (s.a < -5 ? 0 : .2 + .7 * pull) : 0; s.load = near(s.load, want, dt, want > s.load ? .1 : .16);
  if (s.since > .5) { const g = s.g; if (g < R.length - 1 && at(g) > C.calm + (C.shift - C.calm) * pull && at(g + 1) > C.idle * 1.4) { s.g++; s.cut = .2; s.since = 0; } else if (g && (at(g) < C.idle * 1.3 || (gas >= 1 && pull > .6 && at(g) < C.shift * .5 && at(g - 1) < C.shift * .82))) { s.g--; s.cut = .1; s.since = 0; } }
  const to = Math.max(C.idle, at(s.g), s.g ? 0 : C.idle + 1000 * s.load); s.rpm = near(s.rpm, to, dt, to > s.rpm ? .09 : .13); return s;
}
// how much of each loop is heard at an engine speed of f strokes a second
function share(names, f, w, k) { let i = 0; while (i < names.length - 1 && kept[names[i + 1]].hz <= f) i++; const a = kept[names[i]].hz, b = names[i + 1] && kept[names[i + 1]].hz, x = b && f > a ? Math.log(f / a) / Math.log(b / a) : 0; w[names[i]] = (w[names[i]] || 0) + (1 - x) ** .7 * k; if (x) w[names[i + 1]] = (w[names[i + 1]] || 0) + x ** .7 * k; }
// an engine: all its loops run together, stroke by stroke, and only the fitting ones are heard. side: a passing car, which needs fewer loops and comes from the left or right
export function carVoice(A, out, noise, type, side) {
  const C = CARS[type], far = (C.off || C.on).slice(0, 3), names = side ? far : [...new Set([...C.on, ...(C.off || [])])], t = A.currentTime + .01, v = { type, real: true, C, on: side ? far : C.on, off: side ? null : C.off, s: {}, t: 0, q: [], tune: side ? .95 + Math.random() * .1 : 1, r: Math.random() * 9 };
  v.f = A.createBiquadFilter(); v.f.type = 'lowpass'; v.f.frequency.value = 1500; v.f.Q.value = .4; v.e = A.createBiquadFilter(); v.e.type = 'peaking'; v.e.frequency.value = C.tone[0]; v.e.gain.value = C.tone[1]; v.e.Q.value = .8; v.m = A.createGain(); v.m.gain.value = 0; v.k = A.createGain(); v.e.connect(v.f).connect(v.m).connect(v.k);
  if (side && A.createStereoPanner) { v.p = A.createStereoPanner(); v.k.connect(v.p).connect(out); } else v.k.connect(out);
  for (const n of names) { const s = A.createBufferSource(), k = A.createGain(), hz = kept[n].hz; s.buffer = buffer(A, n); s.loop = true; s.playbackRate.value = C.idle / 30 / hz; k.gain.value = 0; s.connect(k).connect(v.e); s.start(t, Math.floor(Math.random() * s.buffer.duration * hz / 4) * 4 / hz); v.q.push({ s, k, n, hz }); } // tyres on the road: a rush that grows with the speed
  const s = A.createBufferSource(); s.buffer = noise; s.loop = true; v.b = A.createBiquadFilter(); v.b.type = 'bandpass'; v.b.frequency.value = 700; v.b.Q.value = .5; v.w = A.createGain(); v.w.gain.value = 0; s.connect(v.b).connect(v.w).connect(v.k); s.start(t, Math.random()); v.road = s; for (const q of [v.f.frequency, v.b.frequency]) if ('automationRate' in q) q.automationRate = 'k-rate'; /* a filter that is worked out less often: much less work for a phone */ return v;
}
export function carRun(A, v, kmh, gas, loud, pan) {
  const t = A.currentTime, dt = Math.min(.25, v.t ? t - v.t : .05); v.t = t; const { C, s } = v; drive(C, s, kmh, gas, dt); const f = s.rpm / 30 * v.tune * (1 + .007 * Math.sin(t * 1.9 + v.r) + .005 * Math.sin(t * 4.7 + v.r * 3)), x = clamp((s.rpm - C.idle) / (C.shift - C.idle), 0, 1), w = {}, l = clamp(s.load / .6, 0, 1);
  if (v.off) { share(v.on, f, w, l ** .7); share(v.off, f, w, (1 - l) ** .7); } else share(v.on, f, w, 1);
  for (const q of v.q) { q.s.playbackRate.setTargetAtTime(f / q.hz, t, .05); q.k.gain.setTargetAtTime(w[q.n] || 0, t, .05); }
  v.f.frequency.setTargetAtTime((1500 + s.load * 5000 + x * 1500) * (v.p ? .45 + Math.min(.55, loud * 3) : 1), t, .08); v.m.gain.setTargetAtTime(loud * C.vol * (.24 + s.load * .5 + x * .3), t, .06); v.w.gain.setTargetAtTime(loud * .27 * Math.min(1.3, kmh / 95) ** 1.6, t, .1); v.b.frequency.setTargetAtTime(600 + kmh * 4, t, .1); if (v.p) v.p.pan.setTargetAtTime(pan, t, .1);
}
