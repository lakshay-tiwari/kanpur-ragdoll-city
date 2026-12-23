// What each vehicle sounds like. An engine is a row of small explosions, so that is what is drawn here: every stroke rings the exhaust and the metal around it.
// fire: strokes a second when idling. max: how many times faster at full revs. pat: how strong each cylinder is (uneven ones give the wobble of an old engine).
// ring: [pitch, seconds it rings, strength]. hiss: rush of air per stroke [pitch, seconds, strength]. gears: km/h where the next gear comes in; none = no gears.
export const SOUND = {
  bike: { fire: 11, max: 5.4, pat: [1], ring: [[95, .03, 1], [340, .013, 1.1], [760, .007, .6]], hiss: [1500, .009, .5], gears: [16, 31, 48, 68], vol: 1 }, // one cylinder: dug-dug-dug
  scoot: { fire: 15, max: 4.6, pat: [1, .92], ring: [[170, .014, .8], [520, .007, 1]], hiss: [1000, .012, .4], whine: [31, .05], belt: 1, vol: .8 }, // soft hum, no gears
  auto: { fire: 21, max: 3.9, pat: [1, .7, .95, .62], ring: [[210, .009, .8], [880, .006, 1], [1720, .003, .6]], hiss: [2600, .005, .7], gears: [13, 25, 38], vol: .95 }, // two strokes: sharp phat-phat-phat
  erick: { motor: [[1, 1], [2, .35], [3, .2], [7, .16], [14, .07]], fire: 95, max: 7.5, vol: .7 }, // electric: only a rising whine, silent when it stands
  hatch: { fire: 28, max: 5, pat: [1, .9, .97, .88], ring: [[130, .016, 1], [450, .006, 1.1]], hiss: [1200, .007, .25], gears: [22, 42, 64, 90], vol: .8 },
  sedan: { fire: 26, max: 4.8, pat: [1, .95, .98, .94], ring: [[105, .02, 1], [360, .008, 1]], hiss: [900, .007, .16], gears: [25, 47, 70, 98], vol: .75 },
  suv: { fire: 26, max: 4, pat: [1, .82, .94, .78], ring: [[88, .022, 1], [400, .008, 1], [2100, .0025, 1.1]], hiss: [2300, .003, .5], gears: [20, 39, 60, 88], vol: .9 }, // diesel: ticks
  taxi: { fire: 22, max: 3.8, pat: [1, .6, .9, .5], ring: [[115, .02, 1], [560, .009, 1.1], [1450, .004, .9]], hiss: [1800, .005, .55], gears: [18, 34, 54], vol: .95 }, // old diesel: clatters
  bus: { fire: 25, max: 3.6, pat: [1, .8, .92, .76, .95, .7], ring: [[58, .045, .9], [190, .02, 1], [480, .011, 1.5]], hiss: [1300, .012, .5], gears: [12, 25, 42, 62], vol: 1.15 },
  truck: { fire: 21, max: 3.5, pat: [1, .7, .88, .66, .93, .6], ring: [[48, .05, .9], [135, .026, 1], [330, .013, 1.3], [1250, .004, 1.3]], hiss: [1000, .016, .6], whine: [43, .06], gears: [9, 19, 33, 52], vol: 1.2 },
};
SOUND.rbus = SOUND.bus;
export const RATE = 22050;
const kept = {}, ends = type => [1.3, +(SOUND[type].max * .72).toFixed(2)];
// the slow and the fast drawing of an engine; done while the city loads, so that a phone does not stutter later
export const loops = type => kept[type] ||= ends(type).map(up => ({ up, wave: draw(type, up) }));
// one second or so of engine that joins up with its own beginning; `up` = how far above idling it is drawn
function draw(type, up) {
  const S = SOUND[type]; let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1, F = S.fire * up;
  if (S.motor) { const n = Math.round(RATE * Math.round(F) / F), o = new Float32Array(n), w = 2 * Math.PI * Math.round(F) / n; for (let i = 0; i < n; i++) { let v = 0; for (const [m, a] of S.motor) v += a * Math.sin(w * m * i + m); o[i] = v * (1 + .16 * Math.sin(2 * Math.PI * 9 * i / n)); } return level(o); }
  const c = S.pat.length, turns = Math.max(2, Math.round(.8 * F / c)), n = Math.round(turns * c / F * RATE), o = new Float32Array(n), add = (at, v) => { o[at % n] += v; };
  for (let k = 0; k < turns * c; k++) { const at = Math.round((k + rnd() * .025) * n / (turns * c) + n), a = S.pat[k % c] * (1 + rnd() * .09);
    for (const [f, d, g] of S.ring) { const w = 2 * Math.PI * f * (1 + rnd() * .012) / RATE, q = Math.exp(-1 / (d * RATE)), m = Math.min(n, d * RATE * 5 | 0); let e = a * g; for (let i = 0; i < m; i++, e *= q) add(at + i, e * Math.sin(w * i)); }
    const [f, d, g] = S.hiss, m = d * RATE * 4 | 0, q = Math.exp(-1 / (d * RATE)), b = Math.min(1, 2 * Math.PI * f / RATE); let e = a * g * 2, y = 0; for (let i = 0; i < m; i++, e *= q) { y += b * (rnd() - y); add(at + i, y * e); } }
  if (S.whine) { const m = Math.round(S.whine[0] * turns * c); let p = 0; for (const v of o) p = Math.max(p, Math.abs(v)); for (let i = 0; i < n; i++) o[i] += p * S.whine[1] * Math.sin(2 * Math.PI * m * i / n); }
  let y = 0; const b = 2 * Math.PI * 260 / RATE; for (let i = n - 2000; i < n; i++) y += b * (o[i] - y); for (let i = 0; i < n; i++) { y += b * (o[i] - y); o[i] -= .72 * y; } // less of the deepest part, which phone speakers cannot play
  return level(o);
}
function level(o) { let e = 0, p = 0; for (const v of o) e += v * v; const k = .2 / Math.sqrt(e / o.length); for (let i = 0; i < o.length; i++) { o[i] = Math.tanh(o[i] * k * 1.2) / 1.2; p = Math.max(p, Math.abs(o[i])); } return o; }
// how fast the engine turns, as a multiple of idling. `now` keeps the gear, so that it does not jump to and fro at the limit
export function revs(type, kmh, gas, now) {
  const S = SOUND[type]; if (S.motor) return .35 + kmh / 60 * S.max + gas * .15; if (S.belt) return 1 + (S.max - 1) * Math.min(1, (kmh / 9) * .5 * (kmh < 9 ? 1 : 0) + (kmh >= 9 ? .5 + (kmh - 9) / 110 : 0) + gas * .12);
  const G = S.gears; let g = now.gear || 0; while (g < G.length && kmh > G[g]) g++; while (g > 0 && kmh < G[g - 1] - 5) g--; now.gear = g; const a = g ? G[g - 1] : 0, b = G[g] ?? G[g - 1] * 1.5, low = g ? .42 : .04; return 1 + (S.max - 1) * Math.min(1, low + (.86 - low) * Math.max(0, (kmh - a) / (b - a)) + gas * .13);
}
