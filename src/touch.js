// Phones and tablets: hold it sideways, left thumb moves, right thumb looks, buttons do the rest.
import { clamp } from './util.js';
const $ = s => document.querySelector(s), stage = $('#stage'), root = document.documentElement;
const force = new URLSearchParams(location.search).get('touch');
// true when a finger is the main way to use this device (a laptop that also has a touch screen starts in mouse mode)
export const TOUCH = force ? force !== '0' : navigator.maxTouchPoints > 0 && (matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|Mobile/.test(navigator.userAgent));

// ---- sideways. The game is always drawn wide. Upright phones first see "turn your phone";
// the button there asks the phone to turn the screen, and if it will not (iPhone, rotation lock) we turn the page ourselves.
let selfTurn = false, turned = false, listeners = [];
export const onTurn = f => listeners.push(f);
export const upright = () => TOUCH && innerHeight > innerWidth && !selfTurn;
export function orient() {
  const tall = TOUCH && innerHeight > innerWidth; turned = tall && selfTurn;
  stage.classList.toggle('turned', turned); stage.style.width = turned ? innerHeight + 'px' : ''; stage.style.height = turned ? innerWidth + 'px' : ''; stage.style.transform = turned ? `translateX(${innerWidth}px) rotate(90deg)` : '';
  $('#turn').classList.toggle('on', upright()); for (const f of listeners) f();
}
// a finger's place on the glass -> its place in the (perhaps turned) game
export const at = e => turned ? [e.clientY, innerWidth - e.clientX] : [e.clientX, e.clientY];
export async function goWide() {
  if (!TOUCH) return;
  try { if (!document.fullscreenElement && root.requestFullscreen) await root.requestFullscreen({ navigationUI: 'hide' }); } catch { /* not allowed here; the game also works in the page */ }
  try { await screen.orientation.lock('landscape'); } catch { /* iPhones do not offer this */ }
}
$('#turnbtn').onclick = async () => { await goWide(); await new Promise(r => setTimeout(r, 350)); if (innerHeight > innerWidth) selfTurn = true; orient(); };
addEventListener('resize', orient); orient();

// ---- thumbs
export function touchControls(G, { pause }) {
  const K = G.K, pad = $('#touch'), stick = $('#stick'), knob = $('#stick i'), R = 52, fingers = new Map(), held = new Map(), btn = Object.fromEntries([...pad.querySelectorAll('[data-a]')].map(b => [b.dataset.a, b]));
  const setTouch = on => { G.touch = on; root.classList.toggle('touch', on); }; setTouch(TOUCH);
  if (!TOUCH) addEventListener('pointerdown', e => { const on = e.pointerType === 'touch'; if (on !== G.touch) setTouch(on); }, true);
  const look = (dx, dy) => { const P = G.player; const k = P.car ? .6 : 1; P.yaw -= dx * .0062 * k; P.pitch = clamp(P.pitch + dy * .005 * k, -.5, 1.25); if (Math.abs(dx) + Math.abs(dy) > .6) G.idleMouse = 0; };
  const move = (dx, dy) => {
    const l = Math.hypot(dx, dy), k = l > R ? R / l : 1, m = Math.min(1, l / R); knob.style.transform = `translate(${dx * k}px,${dy * k}px)`;
    const on = m > .14; K.ax = on ? dx * k / R : 0; K.ay = on ? dy * k / R : 0; K.run = l > R * (K.run ? .82 : .96); stick.classList.toggle('run', K.run);
  };
  const rest = () => { K.ax = K.ay = 0; K.run = false; knob.style.transform = ''; stick.style.left = stick.style.top = ''; stick.classList.remove('on', 'run'); };
  // buttons that act once, and buttons that count for as long as they are held
  const ONCE = { punch: () => G.player.punch(), grab: () => G.player.grab(), bomb: () => G.act('KeyG'), ragdoll: () => G.act('KeyR'), use: () => G.act('KeyE'), horn: () => G.act('KeyH'), slow: () => { G.act('KeyQ'); btn.slow.classList.toggle('lit', G.slow()); } }, HOLD = { jump: 'jump', drift: 'jump', brake: 'brk', go: 'fwd', rev: 'back', left: 'left', right: 'right' }, PAIR = { go: 'rev', rev: 'go', left: 'right', right: 'left' };
  const press = (f, b) => { f.b = b; b.classList.add('down'); f.key = HOLD[b.dataset.a]; if (f.key) { held.set(f.key, (held.get(f.key) || 0) + 1); K[f.key] = true; } }, lift = f => { if (f.key) { const n = held.get(f.key) - 1; held.set(f.key, n); if (n <= 0) K[f.key] = false; } if (f.b) f.b.classList.remove('down'); f.key = null; };
  const release = id => {
    const f = fingers.get(id); if (!f) return; fingers.delete(id); if (f.kind === 'stick') rest();
    lift(f);
  };
  // these two cover the screen, so they wait for the finger to lift; otherwise that same tap would land on what they open
  btn.pause.onclick = () => { if (G.live) pause(); }; btn.map.onclick = () => { if (G.live) G.hud.toggleMap(true); };
  G.letGo = () => { for (const id of [...fingers.keys()]) release(id); held.clear(); rest(); };
  pad.addEventListener('pointerdown', e => {
    const b = e.target.closest('[data-a]'); if (b === btn.pause || b === btn.map) return; e.preventDefault(); if (!G.live) return; const [x, y] = at(e), f = { x, y, kind: 'look' };
    if (b) { // punching, jumping and throwing thumbs may slide on to look around; pedals must not swing the camera
      const a = b.dataset.a; press(f, b); if (PAIR[a]) f.kind = 'pair'; else if (HOLD[a]) { if (a !== 'jump') f.kind = 'button'; } else if (!['punch', 'bomb', 'grab'].includes(a)) f.kind = 'button';
    } else if (!G.player.car && x < stage.clientWidth * .42 && ![...fingers.values()].some(q => q.kind === 'stick')) { f.kind = 'stick'; stick.classList.add('on'); f.x = clamp(x, R + 14, stage.clientWidth); f.y = clamp(y, R + 14, stage.clientHeight - R - 14); stick.style.left = f.x + 'px'; stick.style.top = f.y + 'px'; }
    fingers.set(e.pointerId, f); try { pad.setPointerCapture(e.pointerId); } catch { /* the finger is already gone */ } if (f.kind === 'stick') move(x - f.x, y - f.y); if (b && ONCE[b.dataset.a]) ONCE[b.dataset.a]();
  });
  pad.addEventListener('pointermove', e => { const f = fingers.get(e.pointerId); if (!f || !G.live) return; const [x, y] = at(e); if (f.kind === 'stick') move(x - f.x, y - f.y); else if (f.kind === 'pair') { const o = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-a]'); if (o && o.dataset.a === PAIR[f.b.dataset.a]) { lift(f); press(f, o); } } else if (f.kind === 'look') { look(x - f.x, y - f.y); f.x = x; f.y = y; } });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(n, e => release(e.pointerId));
  for (const n of ['gesturestart', 'dblclick', 'selectstart']) document.addEventListener(n, e => { if (G.touch) e.preventDefault(); }); // no page zoom, no text selection
  document.addEventListener('visibilitychange', () => { if (document.hidden && G.live && G.touch) pause(); });
  onTurn(() => { if (upright() && G.live) pause(); });
  // show only the buttons that mean something right now
  let n = 0, was = ''; G.touchUI = () => {
    if (!G.touch || ++n % 6) return; const P = G.player, near = !P.car && !P.h.rag && P.near(), s = `${!!P.car}|${near ? near.type : ''}|${!!P.held}|${!!P.h.rag}`; if (s === was) return;
    if (was && !!P.car !== was.startsWith('true')) for (const [id, f] of [...fingers]) if (f.key || f.kind === 'stick') release(id); // a held pedal must not turn into a jump, nor the stick into steering
    was = s; pad.classList.toggle('car', !!P.car); btn.use.style.display = P.car || near ? '' : 'none'; btn.use.textContent = P.car ? 'Get out' : near ? ({ auto: 'Take auto', erick: 'Take e-rickshaw', bike: 'Take bike', bus: 'Take bus', rbus: 'Take bus', truck: 'Take truck', taxi: 'Take taxi' }[near.type] || 'Take car') : ''; btn.punch.textContent = P.held ? 'Throw' : 'Punch'; btn.grab.style.visibility = P.held ? 'hidden' : ''; btn.ragdoll.textContent = P.h.rag ? 'Get up' : 'Fall';
  };
}
