// The map: streets, blocks, river bank and barrage. x grows to the east, z to the south (the Ganga is at the top), one unit is a metre.
import { smooth } from './util.js';
// Old town: five by five blocks between six streets each way
const CW = [70, 84, 64, 84, 70], RW = [10, 8, 14, 8, 10, 10], CD = [64, 56, 60, 56, 64], RD = [12, 8, 18, 8, 10, 10];
const TYPES = [['res', 'stadium', '', 'market', 'res'], ['res', 'mill', 'hotel', 'mall', 'market'], ['market', 'market', 'chowk', 'market', 'maidan'], ['res', 'market', 'market', 'res', 'res'], ['res', 'busstand', 'station', 'market', 'res']];
export const roadsX = [], roadsZ = [], blocks = [], cols = [], rows = [], FP = 2.6; // FP: width of a footpath; cols and rows: where the old blocks begin and end
{
  const line = (W, R, out) => { let t = -(W.reduce((a, b) => a + b) + R.reduce((a, b) => a + b)) / 2; const at = []; R.forEach((w, i) => { out.push({ c: t + w / 2, w }); t += w; if (i < W.length) { at.push(t); t += W[i]; } }); return at; }, x0 = line(CW, RW, roadsX), z0 = line(CD, RD, roadsZ); roadsZ[2].main = true; x0.forEach((x, i) => cols.push([x, x + CW[i]])); z0.forEach((z, j) => rows.push([z, z + CD[j]]));
  TYPES.forEach((row, j) => row.forEach((type, i) => type && blocks.push({ i, j, x0: x0[i], x1: x0[i] + CW[i], z0: z0[j], z1: z0[j] + CD[j], type }))); blocks.find(b => b.type === 'stadium').x1 = x0[2] + CW[2]; // Green Park takes two blocks
}
export const X0 = roadsX[0].c - RW[0] / 2, X1 = roadsX[5].c + RW[5] / 2, Z0 = roadsZ[0].c - RD[0] / 2, Z1 = roadsZ[5].c + RD[5] / 2; // edges of the old town
// New land west of it: along the main road to IIT, and up the river to Blue World
export const WX = -566, WZ = -400, WATER_Y = -2.6, BR = { x: roadsX[0].c, hw: 6.9, z0: -184, z1: -590, up: 48, H: 3.6, end: -548 }; // BR: the barrage; its deck climbs for `up` metres at each end
for (const [c, w] of [[-305, 10], [-400, 12], [-561, 10]]) roadsX.push({ c, w }); for (const [c, w] of [[-262, 10], [-572, 10]]) roadsZ.push({ c, w });
for (const [type, x0, x1, z0, z1] of [['park', -300, -216, -99, -43], ['barrage', -300, -216, -171, -107], ['temple', -394, -310, -99, -43], ['hbtu', -394, -310, -171, -107], ['iit', -556, -406, -171, -43], ['iskcon', -556, -406, -257, -183], ['blueworld', -556, -406, -377, -267]]) blocks.push({ i: 9, j: blocks.length, x0, x1, z0, z1, type, west: true });
// where each street really runs, from .. to
const run = (R, a, b) => { R.a = a; R.b = b; }; roadsX.slice(0, 6).forEach(R => run(R, Z0, Z1)); roadsZ.slice(0, 6).forEach(R => run(R, X0, X1));
run(roadsX[2], roadsZ[1].c, Z1); run(roadsX[0], roadsZ[7].c, Z1); run(roadsX[6], roadsZ[0].c, roadsZ[2].c); run(roadsX[7], roadsZ[6].c, roadsZ[2].c); run(roadsX[8], roadsZ[6].c, roadsZ[2].c);
run(roadsZ[0], WX, X1); run(roadsZ[1], roadsX[7].c, X1); run(roadsZ[2], WX, X1); run(roadsZ[6], WX, roadsX[7].c); run(roadsZ[7], roadsX[0].c, roadsX[0].c);
// Crossings and the stretches of street between them. link(i, j, d): the next crossing in direction d (0 east, 1 south, 2 west, 3 north), if the street goes there
const meet = (i, j) => { const X = roadsX[i], Z = roadsZ[j]; return Z.c > X.a - 7 && Z.c < X.b + 7 && X.c > Z.a - 7 && X.c < Z.b + 7; }, NEXT = new Map(); export const nodes = [], spans = []; // spans: [road, from, to, runs north-south?]
{
  const walk = (R, vert, list) => { list.sort((a, b) => a[2] - b[2]); list.forEach((n, k) => { if (!k) return; const p = list[k - 1]; NEXT.set([p[0], p[1], vert ? 1 : 0].join(), [n[0], n[1]]); NEXT.set([n[0], n[1], vert ? 3 : 2].join(), [p[0], p[1]]); const o = q => (vert ? roadsZ[q[1]] : roadsX[q[0]]).w / 2; spans.push([R, p[2] + o(p), n[2] - o(n), vert]); }); };
  roadsX.forEach((R, i) => walk(R, true, roadsZ.map((q, j) => [i, j, q.c]).filter(([, j]) => meet(i, j)))); roadsZ.forEach((R, j) => walk(R, false, roadsX.map((q, i) => [i, j, q.c]).filter(([i]) => meet(i, j)))); roadsX.forEach((_, i) => roadsZ.forEach((_, j) => meet(i, j) && nodes.push([i, j])));
}
export const link = (i, j, d) => NEXT.get([i, j, d].join()) || null, ways = (i, j) => [0, 1, 2, 3].filter(d => link(i, j, d)).length;
// West bank of the river, from the barrage round to the north-west. Land is on the left of this line
export const BANK = [[-219, -190], [-345, -190], [-372, -198], [-386, -216], [-387, -290], [-398, -340], [-425, -390], [-480, -415], [-620, -430], [-1000, -450]];
const seg = (v, k, n) => { let i = 0; while (i < BANK.length - 2 && BANK[i + 1][k] > v) i++; const a = BANK[i], b = BANK[i + 1], t = b[k] === a[k] ? 0 : Math.min(1, Math.max(0, (v - a[k]) / (b[k] - a[k]))); return a[n] + (b[n] - a[n]) * t; };
export const bankX = z => seg(z, 1, 0), bankZ = x => seg(x, 0, 1);
const off = (x, z) => { let m = 1e9; for (let i = 1; i < BANK.length; i++) { const [ax, az] = BANK[i - 1], dx = BANK[i][0] - ax, dz = BANK[i][1] - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); m = Math.min(m, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return m; };
export const SLOPE = { w: 8, drop: 3.6 };
export const deck = z => z > BR.z0 || z < BR.end ? 0 : BR.H * smooth(0, BR.up, Math.min(BR.z0 - z, z - BR.end)); // height of the barrage road
export const onBarrage = (x, z) => Math.abs(x - BR.x) < BR.hw && z < BR.z0 && z > BR.z1;
// Height of what one stands on, without looking at props: footpaths .15, streets 0, ghat steps and river bank down into the water
export function groundAt(x, z) {
  if (z < Z0) { if (onBarrage(x, z)) return deck(z) + (z > BR.end && Math.abs(x - BR.x) > 5 ? .18 : 0); if (z < BR.end && z > BR.z1 - 16 && Math.abs(x - BR.x) < 34) return 0; if (x > BR.x) { const s = Z0 - 7 - z; return s < 0 ? .15 : Math.max(-4, .15 - .28 * Math.ceil(s / .95)); } if (z < bankZ(x)) return Math.max(-4, -SLOPE.drop / SLOPE.w * off(x, z)); }
  for (const b of blocks) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return .15; return 0;
}
// nearest dry spot for someone who fell into the river
export function ashore(x, z) { if (x > BR.x) return [Math.min(200, Math.max(-196, x)), Z0 - 2.5]; let m = 1e9, p = null; for (let i = 1; i < BANK.length; i++) { const [ax, az] = BANK[i - 1], dx = BANK[i][0] - ax, dz = BANK[i][1] - az, L = Math.hypot(dx, dz), t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (L * L))), X = ax + dx * t, Z = az + dz * t, d = Math.hypot(x - X, z - Z); if (d < m) { m = d; p = [X + dz / L * 3, Z - dx / L * 3]; } } return p; }
