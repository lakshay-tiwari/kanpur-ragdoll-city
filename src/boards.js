// Lettering and name boards of the landmarks, all drawn here. Boards may be cut-out letters: everything transparent is left away.
import * as THREE from 'three';
import { RNG } from './util.js'; import { TOUCH } from './touch.js';
const HI = '"Noto Sans Devanagari","Mukta","Nirmala UI","Kohinoor Devanagari",sans-serif', EN = '"Liberation Sans","Arial","Helvetica Neue",Helvetica,sans-serif', NAR = '"Liberation Sans Narrow","Arial Narrow","Roboto Condensed",Arial,sans-serif', SER = 'Georgia,"Liberation Serif","Times New Roman",serif', BLK = '"Arial Black","Liberation Sans",Arial,sans-serif', UR = '"Noto Nastaliq Urdu","Noto Naskh Arabic","Segoe UI","Geeza Pro",serif';
const S = 2048, SH = 3072, FINE = TOUCH ? .5 : 1, PAD = 4, q = RNG(15);
// one line of text, made smaller until it fits
function T(k, s, x, y, w, px, c, o = {}) { k.textAlign = o.a || 'center'; k.textBaseline = 'middle'; k.fillStyle = c; do { k.font = `${o.i ? 'italic ' : ''}${o.b || 700} ${px}px ${o.f || HI}`; px -= 1; } while (k.measureText(s).width > w && px > 7); if (o.st) { k.strokeStyle = o.st[0]; k.lineWidth = o.st[1]; k.lineJoin = 'round'; k.strokeText(s, x, y); } k.fillText(s, x, y); return k; }
const bg = (k, w, h, c, line, lw = 4) => { k.fillStyle = c; k.fillRect(0, 0, w, h); if (line) { k.strokeStyle = line; k.lineWidth = lw; k.strokeRect(lw, lw, w - 2 * lw, h - 2 * lw); } };
const worn = (k, w, h, n = 6) => { for (let i = 0; i < n; i++) { k.fillStyle = `rgba(60,45,30,${q.range(.04, .12)})`; k.fillRect(q() * w, 0, q.range(2, 10), q.range(.15, 1) * h); } };
const LIST = {};
export const add = o => Object.assign(LIST, o);
let SPOT = null;
// places on the sheet: tallest first, in rows
function pack() { SPOT = {}; let x = 0, y = 0, row = 0; for (const [id, [w, h]] of Object.entries(LIST).sort((a, b) => b[1][1] - a[1][1])) { if (x + w + PAD > S) { x = 0; y += row; row = 0; } if (y + h + PAD > SH) throw new Error('Board sheet is full at ' + id); SPOT[id] = [x + PAD / 2, y + PAD / 2, w, h]; x += w + PAD; row = Math.max(row, h + PAD); } SPOT.used = (y + row) / SH; }
export function boardUV(id) { if (!SPOT) pack(); const s = SPOT[id]; if (!s) throw new Error('No such board: ' + id); return [(s[0] + .5) / S, 1 - (s[1] + s[3] - .5) / SH, (s[2] - 1) / S, (s[3] - 1) / SH]; }
export const boardShape = id => LIST[id][0] / LIST[id][1];
export function boardAtlas() {
  if (!SPOT) pack(); const c = document.createElement('canvas'); c.width = S * FINE; c.height = SH * FINE; const k = c.getContext('2d'); k.scale(FINE, FINE);
  for (const id in LIST) { const [x, y, w, h] = SPOT[id]; k.save(); k.beginPath(); k.rect(x - 1, y - 1, w + 2, h + 2); k.clip(); k.translate(x, y); LIST[id][2](k, w, h); k.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.sheet = SPOT.used; return t;
}
// a board standing in frame F with its lower left corner at x, y, z. o: tint, glow at night, deep = thickness of cut-out letters, side = colour of their sides
export function board(c, F, x, y, z, w, h, id, o = {}) { const uv = boardUV(id), t = c.t, put = (d, col, gl) => { t.mat(col, o.rough ?? .5, 0, 0, gl).quad(F.p(x, y, z + d), F.v(w, 0, 0), [0, h, o.lean ? 0 : 0], uv); }; if (o.deep) { const n = Math.max(2, Math.ceil(o.deep / .05)), s = o.side || [.35, .35, .35]; for (let i = 0; i < n; i++) put(o.deep * i / n, s, 0); } put(o.deep || 0, o.tint || [1, 1, 1], o.glow ?? .12); if (o.back) { const [u, v, a, b] = uv; t.mat(o.tint || [1, 1, 1], .5, 0, 0, o.glow ?? .12).quad(F.p(x + w, y, z - .01), F.v(-w, 0, 0), [0, h, 0], uv); } }
add({ test: [512, 128, (k, w, h) => { bg(k, w, h, '#fff', '#111'); T(k, 'KANPUR', w / 2, h / 2, w - 40, 70, '#111'); }] });
export { T, bg, worn, HI, EN, NAR, SER, BLK, UR };
