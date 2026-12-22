let A, out, noiseBuf, eng, wind; const mem = {};
export const audio = {
  start() { if (A) { A.resume(); return; } A = new AudioContext(); out = A.createDynamicsCompressor(); const g = audio.master = A.createGain(); g.gain.value = .7; out.connect(g).connect(A.destination); noiseBuf = A.createBuffer(1, A.sampleRate * 2, A.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const loop = (f, q, v, t = 'lowpass') => { const s = A.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const b = A.createBiquadFilter(); b.type = t; b.frequency.value = f; b.Q.value = q; const k = A.createGain(); k.gain.value = v; s.connect(b).connect(k).connect(out); s.start(); return { b, k }; }; loop(210, .4, .11); loop(900, .8, .012, 'bandpass'); wind = loop(500, .5, 0, 'bandpass');
    const o = A.createOscillator(), o2 = A.createOscillator(), f = A.createBiquadFilter(), k = A.createGain(); o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 300; k.gain.value = 0; o.connect(f); o2.connect(f); f.connect(k).connect(out); o.start(); o2.start(); eng = { o, o2, f, k }; },
  mute(m) { if (A) audio.master.gain.setTargetAtTime(m ? 0 : .7, A.currentTime, .05); },
  engine(on, rpm = 0, big = 1) { if (!A) return; const t = A.currentTime, f = (38 + rpm * 95) / big; eng.o.frequency.setTargetAtTime(f, t, .06); eng.o2.frequency.setTargetAtTime(f * .5, t, .06); eng.f.frequency.setTargetAtTime(220 + rpm * 900, t, .08); eng.k.gain.setTargetAtTime(on ? .07 + rpm * .07 : 0, t, .08); },
  wind(v) { if (A) wind.k.gain.setTargetAtTime(v, A.currentTime, .1); },
  gate(k, ms) { const n = performance.now(); if (mem[k] > n) return false; mem[k] = n + ms; return true; },
  noise(f, q, v, dur, type = 'lowpass', f2) { if (!A || !(v >= .004)) return; const t = A.currentTime, s = A.createBufferSource(); s.buffer = noiseBuf; const b = A.createBiquadFilter(); b.type = type; b.frequency.setValueAtTime(f, t); if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + dur); b.Q.value = q; const k = A.createGain(); k.gain.setValueAtTime(v, t); k.gain.exponentialRampToValueAtTime(.0008, t + dur); s.connect(b).connect(k).connect(out); s.start(t, Math.random()); s.stop(t + dur); },
  tone(f, f2, v, dur, type = 'sine', at = 0, bp) { if (!A || !(v >= .004)) return; const t = A.currentTime + at, o = A.createOscillator(), k = A.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur); k.gain.setValueAtTime(.0008, t); k.gain.linearRampToValueAtTime(v, t + .015); k.gain.exponentialRampToValueAtTime(.0008, t + dur); if (bp) { const b = A.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = bp; b.Q.value = 2.5; o.connect(b); b.connect(k); } else o.connect(k); k.connect(out); o.start(t); o.stop(t + dur + .02); },
  thud(v) { if (audio.gate('thud', 45)) { audio.noise(420, .7, .5 * v, .16); audio.tone(110, 45, .5 * v, .15); } },
  crash(v) { if (audio.gate('crash', 90)) { audio.noise(2600, .6, .5 * v, .45, 'bandpass', 700); audio.tone(150, 40, .6 * v, .25, 'triangle'); audio.noise(5200, 2, .15 * v, .7, 'highpass'); } },
  pot(v) { if (audio.gate('pot', 40)) { audio.noise(3400, 3, .35 * v, .16, 'bandpass'); audio.tone(820, 420, .16 * v, .1, 'triangle'); } },
  boom(v) { audio.noise(900, .5, 1.1 * v, 1.5, 'lowpass', 60); audio.tone(95, 24, 1.1 * v, .9); },
  splash(v) { audio.noise(1500, .6, .5 * v, .9, 'bandpass', 500); },
  whoosh() { audio.noise(700, 1.2, .2, .22, 'bandpass', 1900); },
  horn(v, k) { if (!audio.gate('horn', 160)) return; const f = [392, 440, 523, 311][k % 4], n = k % 3 === 0 ? 3 : k % 3; for (let i = 0; i <= n % 3; i++) { audio.tone(f, f, v * .12, .16, 'square', i * .2, 1200); audio.tone(f * 1.26, f * 1.26, v * .1, .16, 'sawtooth', i * .2, 1500); } },
  yell(v, fem) { if (!audio.gate('yell', 110)) return; const f = (fem ? 420 : 230) * (.85 + Math.random() * .4); audio.tone(f * 1.25, f * .7, v * .5, .45, 'sawtooth', 0, 900 + Math.random() * 400); },
  bell(v) { for (const [m, k] of [[1, 1], [2.01, .5], [2.9, .35], [4.1, .2]]) audio.tone(520 * m, 518 * m, v * .16 * k, 2.6 / m); },
  score(n) { audio.tone(660 + n * 55, 700 + n * 60, .1, .12, 'triangle'); audio.tone(990 + n * 80, 1000 + n * 80, .08, .16, 'triangle', .06); },
};
