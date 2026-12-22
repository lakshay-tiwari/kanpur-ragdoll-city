// Loading: settings that may be blocked, downloads that try again, and short pauses so that slow phones stay alive
export const saved = { // private windows and pages opened inside other apps may refuse this; the game works without it
  get(k) { try { return localStorage[k]; } catch { return undefined; } }, set(k, v) { try { localStorage[k] = v; } catch { /* not kept */ } } };
export const progress = p => window.boot?.progress(p);
const wait = ms => new Promise(r => setTimeout(r, ms)); let last = performance.now(), asked = 0, here = 0;
// let the browser draw and answer; costs nothing when called again soon after
export async function breathe(p) { if (p) progress(p); if (performance.now() - last < 40) return; await wait(0); last = performance.now(); }
// a download that stands still for 25 seconds or fails is started again, up to four times in all
export async function grab(url, type) {
  asked++;
  for (let n = 0; ; n++) {
    const stop = new AbortController(); let t; const calm = () => { clearTimeout(t); t = setTimeout(() => stop.abort(), 25000); };
    try {
      calm(); const r = await fetch(url, { signal: stop.signal }); if (!r.ok) throw new Error(r.status); const parts = [], from = r.body.getReader(); for (;;) { const { done, value } = await from.read(); if (done) break; parts.push(value); calm(); }
      const b = new Blob(parts, { type: r.headers.get('content-type') || '' }), out = type === 'json' ? JSON.parse(await b.text()) : type === 'arrayBuffer' ? await b.arrayBuffer() : b; progress(40 * ++here / Math.max(asked, 55)); return out;
    } catch (e) { if (n >= 3) throw new Error(`Download failed: ${url.split('/').pop()} (${e.message})`); await wait(500 * 2 ** n); } finally { clearTimeout(t); }
  }
}
export async function picture(url) { const u = URL.createObjectURL(await grab(url)), i = new Image(); try { await new Promise((ok, no) => { i.onload = ok; i.onerror = () => no(new Error(`Download failed: ${url.split('/').pop()} (not a picture)`)); i.src = u; }); } finally { URL.revokeObjectURL(u); } return i; }
// Runs long work piece by piece. The work is a generator: it yields nothing after handing the graphics chip a piece (it gets back how long
// that took), 'cpu' when the processor had a piece, or a promise to wait for. A phone's browser stops a page whose graphics work takes too long at once.
export async function pieces(gl, work) {
  let r = work.next(); while (!r.done) {
    const t = performance.now(); if (r.value === 'cpu') await breathe(); else if (r.value) await r.value; else {
      const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); if (f) { do await wait(0); while (!gl.isContextLost() && gl.clientWaitSync(f, 0, 0) === gl.TIMEOUT_EXPIRED); gl.deleteSync(f); } last = performance.now();
    } r = work.next(performance.now() - t);
  }
}
