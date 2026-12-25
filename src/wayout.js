// No dead ends. A bomb can throw the player over a house into a yard with walls all round. This finds out whether a street can be reached on foot from
// a spot, half a metre at a time and the way the player moves: up a step, over what one can jump, down any drop.
import RAPIER from '@dimforge/rapier3d-compat';
import { roadAt } from './net.js'; import { GR, grp } from './people.js';
const S = .5, JUMP = 1.05, FIELD = 6000, UPRIGHT = { x: 0, y: 0, z: 0, w: 1 }, DOWN = { x: 0, y: -1, z: 0 }, SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]], SPREAD = [[0, 0], [.17, 0], [-.17, 0], [0, .17], [0, -.17]], WALLS = grp(0xffff, GR.WORLD); export const CARS = grp(0xffff, GR.WORLD | GR.CAR);
// on a street or on a bridge, but not below one; whoever falls into the water is pulled out onto a street
const saved = (x, y, z) => { if (y < -1.9) return true; const r = roadAt(x, z); return !!r && r.out < .2 && y > -.6 && y < 1; };
export class WayOut {
  constructor(world) { this.world = world; this.body = new RAPIER.Capsule(.475, .35); /* the player with the distance walking keeps to a wall: a gap between two houses that is a hand too narrow is no way out */ this.slim = new RAPIER.Capsule(.5, .31); this.due = 0; this.job = null; this.jam = 0; this.from = [1e9, 0]; }
  // the height of what is below, or null
  floor(x, y, z, g = WALLS) { const h = this.world.castRay(new RAPIER.Ray({ x, y, z }, DOWN), 80, true, undefined, g); return h ? y - h.timeOfImpact : null; }
  // room for somebody to stand?
  fits(x, y, z, g = WALLS) { return !this.world.intersectionWithShape({ x, y: y + .86, z }, UPRIGHT, this.body, undefined, g); }
  room(x, y, z) { return !this.world.intersectionWithShape({ x, y: y + .87, z }, UPRIGHT, this.slim, undefined, WALLS); }
  // from where one stands onto the next half metre of ground: anywhere on it will do, so that narrow passages count, but there has to be room in between as well
  step(x, y, z, X, Z, g) { for (const [a, b] of SPREAD) { const u = X + a, v = Z + b, f = this.floor(u, y + JUMP, v, g); if (f === null || f > y + JUMP - .01) continue; const t = Math.max(f, y); if (this.fits(u, f, v, g) && (f > y - .3 || this.fits(u, y, v, g)) && this.fits((x + u) / 2, t, (z + v) / 2, g) && (t < y + .42 || this.fits(x, t, z, g))) return [u, f, v]; } return null; }
  // the free spot nearest to this one, at most a metre away: for whoever gets up leaning against a wall
  beside(x, y, z, g = WALLS) { if (this.fits(x, y, z, g)) return [x, z]; for (let r = .15; r < 1; r += .15) for (let a = 0; a < 6.2; a += .524) { const X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; if (this.fits(X, y, Z, g) && (r < .4 || this.floor(X, y + .6, Z, g) > y - .6)) return [X, Z]; } return null; }
  // nothing solid on the straight line between two spots, at the height of the chest
  clear(x, y, z, X, Z, g = WALLS) { const dx = X - x, dz = Z - z, l = Math.hypot(dx, dz); return l < .01 || !this.world.castRay(new RAPIER.Ray({ x, y: y + .9, z }, { x: dx / l, y: 0, z: dz / l }), l, true, undefined, g); }
  // the search itself; it pauses now and then, so that the work can be spread over several pictures. Ends with true or false
  *look(x, y, z, g = WALLS) {
    const seen = new Set([0]), L = [], y0 = this.floor(x, y + .6, z, g) ?? y;
    const at = this.beside(x, y0, z, g); if (!at) return false; /* inside a wall */ [x, z] = at; L.push([0, 0, x, y0, z]);
    for (let n = 0; n < L.length; n++) {
      if (n > FIELD) return true; /* as big as a field: nobody is trapped there */ const [i, j, X, h, Z] = L[n]; if (saved(X, h, Z)) return true; if (n % 120 === 119) yield;
      for (const [a, b] of SIDES) { const k = (i + a) * 8192 + j + b, q = seen.has(k) ? null : this.step(X, h, Z, x + (i + a) * S, z + (j + b) * S, g); if (q) { seen.add(k); L.push([i + a, j + b, ...q]); } }
    } return false;
  }
  // the same at once
  open(x, y, z, g) { const l = this.look(x, y, z, g); for (;;) { const r = l.next(); if (r.done) return r.value; } }
  // while playing: looks after every fall, flight and ride, and when the legs push without getting anywhere. Gives true once if there is no way out
  watch(dt, P, push) {
    const h = P.h; if (P.car || h.rag || P.jack) { this.job = null; this.due = .7; this.jam = 0; return false; }
    if (push) { if (Math.hypot(h.pos.x - this.from[0], h.pos.z - this.from[1]) > 1.6) { this.from = [h.pos.x, h.pos.z]; this.jam = 0; } else if ((this.jam += dt) > 4) { this.jam = -8; this.job = this.look(h.pos.x, h.pos.y, h.pos.z, CARS); } }
    if (this.due > 0 && (this.due -= dt) <= 0) this.job = this.look(h.pos.x, h.pos.y, h.pos.z); if (!this.job) return false; const r = this.job.next(); if (!r.done) return false; this.job = null; return !r.value;
  }
}
