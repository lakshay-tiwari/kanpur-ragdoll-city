// Lucknow, the second city. It comes in while one already plays in Kanpur, a little at a time, so that starting the game takes no longer than before.
import { grab } from './boot.js'; import { addMap, landmarks, net } from './net.js'; import { mark as stations, trains } from './areas.js'; import { stream } from './stream.js'; import { M } from './materials.js';
const nap = ms => new Promise(r => setTimeout(r, ms)); let map = null, whole = null, hurry = false;
// goes through a long piece of work in small bites, bigger ones when somebody is waiting for it
async function bites(work) { for (;;) { const t = performance.now(); let q; do q = work.next(); while (!q.done && performance.now() - t < (hurry ? 24 : 2.5)); if (q.done) return q.value; await nap(hurry ? 0 : 24); } }
// the map itself, its landmarks and its lettering
const lay = () => map ||= (async () => { const m = await grab(`${import.meta.env.BASE_URL}map/lucknow.json`, 'json'); await bites(M.board2.map.paint()); const n = net.nodes.length, l = net.lines.metro?.length || 0, land = await bites(addMap(m)); stations(); landmarks(); return { n, l, land }; })().catch(e => { map = null; throw e; });
export const first = () => { hurry = true; return lay().finally(() => { hurry = false; }); }; // for a game that starts in Lucknow: before the streets are built
// for a game that already runs: also its trains and traffic lights, and the squares at the seam are built again
export function bring(G, now) { if (net.two && !whole) return Promise.resolve(); hurry ||= !!now; return whole ||= (async () => { const { n, l, land } = await lay(); await nap(0); G.traffic.signals(n); G.trains.push(trains(G.scene, l)); stream.redo(land); G.hud.city.cities(); })().catch(e => { whole = null; throw e; }); }
