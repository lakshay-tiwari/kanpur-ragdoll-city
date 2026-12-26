import { SOUND, RATE, loops, revs } from './engines.js'; import { CARS, cars, carVoice, carRun } from './carsound.js';
let A, out, noiseBuf, wind, skid, mine = null; const mem = {}, mem2 = {}, others = new Map();
const HORN = {
  bike: [[465], [[0, .22]], 'square', 1500, .16], scoot: [[590], [[0, .11], [.17, .11]], 'square', 1900, .13], auto: [[330, 347], [[0, .13], [.19, .3]], 'sawtooth', 1100, .15],
  erick: [[880, 1108], [[0, .09], [.13, .09, .84], [.26, .09], [.39, .16, .84]], 'square', 2400, .08], hatch: [[415, 523], [[0, .3]], 'sawtooth', 1500, .11], sedan: [[370, 466], [[0, .34]], 'sawtooth', 1300, .11],
  suv: [[330, 415], [[0, .16], [.23, .34]], 'sawtooth', 1200, .13], taxi: [[262, 311], [[0, .2], [.28, .2]], 'square', 800, .14],
  bus: [[233, 294, 349], [[0, .2], [.24, .2, 1.26], [.48, .5]], 'sawtooth', 1100, .11], truck: [[185, 233, 277], [[0, .16], [.19, .16, 1.33], [.38, .16, 1.5], [.57, .55, 1.33]], 'sawtooth', 950, .13],
}; HORN.rbus = HORN.bus;
export const audio = {
  start(ctx) { if (A) { A.resume(); return; } A = ctx || new AudioContext(); out = A.createDynamicsCompressor(); const g = audio.master = A.createGain(); g.gain.value = .7; out.connect(g).connect(A.destination); noiseBuf = A.createBuffer(1, A.sampleRate * 2, A.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const loop = (f, q, v, t = 'lowpass') => { const s = A.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const b = A.createBiquadFilter(); b.type = t; b.frequency.value = f; b.Q.value = q; const k = A.createGain(); k.gain.value = v; s.connect(b).connect(k).connect(out); s.start(); return { b, k }; }; loop(210, .4, .11); loop(900, .8, .012, 'bandpass'); wind = loop(500, .5, 0, 'bandpass'); skid = [loop(980, 9, 0, 'bandpass'), loop(1460, 12, 0, 'bandpass')]; },
  mute(m) { if (A) audio.master.gain.setTargetAtTime(m ? 0 : .7, A.currentTime, .05); },
  // a running engine: two drawings of the same one, slow and fast, faded into each other, so that it never sounds like a sped-up tape
  voice(type, side) {
    if (!A) return null; if (CARS[type] && cars.ready) return carVoice(A, out, noiseBuf, type, side); const [a, b] = (mem2[type] ||= loops(type).map(({ up, wave }) => { const b = A.createBuffer(1, wave.length, RATE); b.getChannelData(0).set(wave); return { up, b }; })).map(({ up, b }) => { const s = A.createBufferSource(), k = A.createGain(); s.buffer = b; s.loop = true; k.gain.value = 0; s.connect(k); s.start(0, Math.random() * s.buffer.duration); return { s, k, up }; });
    const v = { type, now: {}, a, b, f: A.createBiquadFilter(), k: A.createGain() }; v.f.type = 'lowpass'; v.f.frequency.value = 900; v.k.gain.value = 0; v.a.k.connect(v.f); v.b.k.connect(v.f); v.f.connect(v.k); if (side && A.createStereoPanner) { v.p = A.createStereoPanner(); v.k.connect(v.p).connect(out); } else v.k.connect(out); return v;
  },
  run(v, kmh, gas, loud, pan = 0) { const t = A.currentTime; if (t - v.t < .05) return; /* twenty times a second is smooth enough */ if (v.real) return carRun(A, v, kmh, gas, loud, pan); v.t = t; const S = SOUND[v.type], r = revs(v.type, kmh, gas, v.now), x = Math.max(0, Math.min(1, (r - 1.7) / (S.max * .72 - 1.7))), c = S.motor ? .1 : .07; for (const q of [v.a, v.b]) q.s.playbackRate.setTargetAtTime(r / q.up, t, c); v.a.k.gain.setTargetAtTime(Math.cos(x * 1.5708), t, .05); v.b.k.gain.setTargetAtTime(Math.sin(x * 1.5708), t, .05); v.f.frequency.setTargetAtTime(1300 + gas * 2600 + x * 2200, t, .08); v.k.gain.setTargetAtTime(loud * S.vol * (S.motor ? Math.min(1, kmh / 7) : .62 + gas * .3 + x * .12), t, .07); if (v.p) v.p.pan.setTargetAtTime(pan, t, .1); },
  drop(v) { if (!v) return; const t = A.currentTime; v.k.gain.setTargetAtTime(0, t, .06); for (const q of v.q || [v.a, v.b]) q.s.stop(t + .4); v.road?.stop(t + .4); },
  // the vehicle you drive; no type = engine off
  engine(type, kmh = 0, gas = 0) { if (!A) return; if (mine && (mine.type !== type || !mine.real && CARS[type] && cars.ready)) { audio.drop(mine); mine = null; } if (!type) return; mine = mine || audio.voice(type); audio.run(mine, kmh, gas, .55); },
  // the few vehicles closest to you: [vehicle, type, km/h, loudness, left or right]
  passing(list) { if (!A) return; for (const [v, q] of others) if (!list.some(l => l[0] === v && l[1] === q.type)) { audio.drop(q); others.delete(v); } for (const [v, type, kmh, loud, pan] of list) { let q = others.get(v); if (!q) others.set(v, q = audio.voice(type, true)); audio.run(q, kmh, .25, loud, pan); } },
  wind(v) { if (A) wind.k.gain.setTargetAtTime(v, A.currentTime, .1); },
  skid(v) { if (A) for (const [i, s] of skid.entries()) { s.k.gain.setTargetAtTime(v * (i ? .3 : .5), A.currentTime, .06); s.b.frequency.setTargetAtTime((i ? 1460 : 980) * (.92 + v * .16), A.currentTime, .1); } },
  gate(k, ms) { const n = performance.now(); if (mem[k] > n) return false; mem[k] = n + ms; return true; },
  noise(f, q, v, dur, type = 'lowpass', f2) { if (!A || !(v >= .004)) return; const t = A.currentTime, s = A.createBufferSource(); s.buffer = noiseBuf; const b = A.createBiquadFilter(); b.type = type; b.frequency.setValueAtTime(f, t); if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + dur); b.Q.value = q; const k = A.createGain(); k.gain.setValueAtTime(v, t); k.gain.exponentialRampToValueAtTime(.0008, t + dur); s.connect(b).connect(k).connect(out); s.start(t, Math.random()); s.stop(t + dur); },
  tone(f, f2, v, dur, type = 'sine', at = 0, bp) { if (!A || !(v >= .004)) return; const t = A.currentTime + at, o = A.createOscillator(), k = A.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur); k.gain.setValueAtTime(.0008, t); k.gain.linearRampToValueAtTime(v, t + .015); k.gain.exponentialRampToValueAtTime(.0008, t + dur); if (bp) { const b = A.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = bp; b.Q.value = 2.5; o.connect(b); b.connect(k); } else o.connect(k); k.connect(out); o.start(t); o.stop(t + dur + .02); },
  thud(v) { if (audio.gate('thud', 45)) { audio.noise(420, .7, .5 * v, .16); audio.tone(110, 45, .5 * v, .15); } },
  crash(v) { if (audio.gate('crash', 90)) { audio.noise(2600, .6, .5 * v, .45, 'bandpass', 700); audio.tone(150, 40, .6 * v, .25, 'triangle'); audio.noise(5200, 2, .15 * v, .7, 'highpass'); } },
  pot(v) { if (audio.gate('pot', 40)) { audio.noise(3400, 3, .35 * v, .16, 'bandpass'); audio.tone(820, 420, .16 * v, .1, 'triangle'); } },
  boom(v) { audio.noise(900, .5, 1.1 * v, 1.5, 'lowpass', 60); audio.tone(95, 24, 1.1 * v, .9); },
  splash(v) { audio.noise(1500, .6, .5 * v, .9, 'bandpass', 500); },
  door(v) { if (audio.gate('door', 90)) { audio.noise(v > .8 ? 520 : 1500, 1.1, .5 * v, .09, 'bandpass'); audio.tone(v > .8 ? 135 : 210, v > .8 ? 58 : 150, .42 * v, .12, 'triangle'); audio.noise(3200, 3, .1 * v, .03, 'bandpass'); } },
  step(v) { audio.noise(340, .8, .34 * v, .11); },
  // paan: clearing the throat, spitting, and the wet slap where it lands
  hawk(v) { if (audio.gate('hawk', 200)) { audio.noise(620, 2.2, .26 * v, .13, 'bandpass', 1050); audio.noise(240, 3, .3 * v, .15, 'bandpass', 170); } },
  thoo(v) { if (audio.gate('thoo', 90)) { audio.noise(2900, .8, .42 * v, .07, 'bandpass', 1500); audio.noise(900, 1.1, .3 * v, .13, 'bandpass', 420); audio.tone(210, 130, .1 * v, .1, 'triangle'); } },
  splat(v) { if (audio.gate('splat', 50)) { audio.noise(1250, .9, .34 * v, .08, 'bandpass', 380); audio.noise(320, .8, .26 * v, .06); } },
  whoosh() { audio.noise(700, 1.2, .2, .22, 'bandpass', 1900); },
  // every kind has its own horn: [pitches, [start, length] of each blow, wave, brightness, strength]
  horn(v, type) { if (!audio.gate('horn', 160)) return; const [f, blow, wave, bp, g] = HORN[type] || HORN.hatch; for (const [at, len, up = 1] of blow) for (const q of f) audio.blow(q * up, v * g * .8, len, wave, at, bp); },
  blow(f, v, dur, wave, at, bright) { if (!A || !(v >= .004)) return; const t = A.currentTime + at, o = A.createOscillator(), b = A.createBiquadFilter(), k = A.createGain(); o.type = wave; o.frequency.setValueAtTime(f * .96, t); o.frequency.linearRampToValueAtTime(f, t + .03); b.type = 'peaking'; b.frequency.value = bright; b.Q.value = 1.2; b.gain.value = 9; k.gain.setValueAtTime(0, t); k.gain.linearRampToValueAtTime(v, t + .015); k.gain.setValueAtTime(v, t + dur - .03); k.gain.linearRampToValueAtTime(0, t + dur); o.connect(b).connect(k).connect(out); o.start(t); o.stop(t + dur + .02); },
  yell(v, fem) { if (!audio.gate('yell', 110)) return; const f = (fem ? 420 : 230) * (.85 + Math.random() * .4); audio.tone(f * 1.25, f * .7, v * .5, .45, 'sawtooth', 0, 900 + Math.random() * 400); },
  bell(v) { for (const [m, k] of [[1, 1], [2.01, .5], [2.9, .35], [4.1, .2]]) audio.tone(520 * m, 518 * m, v * .16 * k, 2.6 / m); },
  // a mission: passed (dhol and a rising tune), failed, a tick of the countdown, a police siren
  dhol(low, v, at = 0) { low ? audio.tone(128, 60, .55 * v, .24, 'sine', at) : audio.tone(430, 330, .2 * v, .08, 'triangle', at); },
  win() { for (const [t, low] of [[0, 1], [.16, 0], [.24, 0], [.32, 1], [.48, 0], [.64, 1], [.72, 0], [.8, 0], [.96, 1]]) audio.dhol(low, 1, t); [523, 659, 784, 1047, 1319].forEach((f, i) => audio.tone(f, f, .13, .5, 'triangle', .1 + i * .13)); },
  lose() { [392, 349, 311, 262].forEach((f, i) => audio.tone(f, f * .97, .14, .42, 'triangle', i * .2)); audio.tone(110, 55, .4, .6, 'sine', .62); },
  tick(last) { audio.tone(last ? 1175 : 784, last ? 1175 : 784, .13, last ? .5 : .13, 'triangle'); },
  siren(v, up) { audio.tone(up ? 640 : 1150, up ? 1150 : 640, .12 * v, .5, 'triangle', 0, 1100); },
  score(n) { audio.tone(660 + n * 55, 700 + n * 60, .1, .12, 'triangle'); audio.tone(990 + n * 80, 1000 + n * 80, .08, .16, 'triangle', .06); },
};
