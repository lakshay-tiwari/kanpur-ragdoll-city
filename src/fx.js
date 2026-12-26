import * as THREE from 'three';
import { U } from './materials.js'; import { fbm } from './util.js';
// Fire, smoke, dust and water. Each puff is a lit, billowing card that cools from flame to smoke and then dissolves; cards are drawn far to near.
const N = 900, PUFF = 0, GLOW = 1, STREAK = 2, DROP = 3, R = Math.random, rr = (a, b) => a + (b - a) * R();
const BASE = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 1, s0: .3, s1: 1, c: [.5, .5, .5], a: .5, g: 0, k: 1, heat: 0, cool: .4, kind: PUFF, wait: 0, floor: -99, spin: 0 };
// four cauliflower shapes with their surface direction, so the sun can light one side
function puffs() {
  const S = 128, A = S * 2, d = new Uint8Array(A * A * 4), f1 = fbm(S, 6, 6, 4, 21), f2 = fbm(S, 16, 16, 3, 22), H = new Float32Array(S * S);
  for (let v = 0; v < 4; v++) { const B = []; for (let i = 0; i < 30; i++) { const a = R() * 6.283, k = Math.sqrt(R()) * .28; B.push([.5 + Math.cos(a) * k, .5 + Math.sin(a) * k, rr(.075, .17), .2 * (1 - k / .28)]); }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = x / S, w = y / S, i = y * S + x; let h = 0; for (const b of B) { const q = b[2] * b[2] - (u - b[0]) ** 2 - (w - b[1]) ** 2; if (q > 0) h = Math.max(h, b[3] + Math.sqrt(q)); } const e = Math.hypot(u - .5, w - .5); H[i] = Math.max(0, h + (f1[(i + v * 4099) % (S * S)] - .5) * .16 * Math.min(1, h * 9)) * (1 - Math.min(1, Math.max(0, (e - .36) / .13))); }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x, g = (a, b) => H[Math.min(S - 1, Math.max(0, b)) * S + Math.min(S - 1, Math.max(0, a))], nx = (g(x - 2, y) - g(x + 2, y)) * 22, ny = (g(x, y - 2) - g(x, y + 2)) * 22, l = Math.hypot(nx, ny, 1.1), o = ((y + (v >> 1) * S) * A + x + (v & 1) * S) * 4; d[o] = (nx / l * .5 + .5) * 255; d[o + 1] = (ny / l * .5 + .5) * 255; d[o + 2] = Math.min(1, H[i] * 3.6) * 255; d[o + 3] = f2[i] * 255; } }
  const t = new THREE.DataTexture(d, A, A); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
export class FX {
  constructor(scene) {
    this.P = Array.from({ length: N }, () => ({ life: 0 })); this.i = 0; this.jets = []; this.marks = []; this.L = [];
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); this.at = ['iP', 'iC', 'iK', 'iV'].map(k => { const b = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); return b; }); g.instanceCount = 0; this.g = g;
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uPuff: { value: puffs() }, uSunC: { value: new THREE.Color(4, 4, 4) }, uEx: { value: 1.3 }, uGA: U.uGA, uGB: U.uGB, uGrid: U.uGrid, uSk0: U.uSk0, uNight: U.uNight, uSunDir: U.uSunDir, uFogCol: U.uFogCol, uFogD: U.uFogD },
      vertexShader: `precision highp sampler3D; attribute vec4 iP, iC, iK, iV; varying vec2 vQ, vR; varying vec4 vC; varying vec4 vK; varying vec3 vA, vS, vD; varying float vY, vF, vN; uniform sampler3D uGA, uGB; uniform vec4 uGrid; uniform vec3 uSk0, uSunC, uSunDir; uniform float uNight, uFogD;
        void main() { vQ = position.xy + .5; vC = iC; vK = iK; vec4 m = viewMatrix * vec4( iP.xyz, 1.0 ); vec2 q = position.xy; vR = vec2( cos( iK.x ), sin( iK.x ) );
          if ( iK.w > 7.5 ) { /* sparks, and drops of spit */ vec3 v = ( viewMatrix * vec4( iV.xyz, 0.0 ) ).xyz; float l = length( v.xy ) + 1e-4; vec2 d = v.xy / l; m.xy += d * q.x * ( iP.w + l * ( iK.w > 11.5 ? .013 : .04 ) ) + vec2( -d.y, d.x ) * q.y * iP.w; } else { m.xy += mat2( vR.x, vR.y, -vR.y, vR.x ) * q * iP.w; m.z += iP.w * .2; }
          gl_Position = projectionMatrix * m; vN = smoothstep( .5, 1.5, -m.z / clamp( iP.w, .4, 2.0 ) ); /* a puff right before the camera fades, or it would flash over half the screen */ vY = iP.y - iV.w + ( vec4( m.xyz - ( viewMatrix * vec4( iP.xyz, 1.0 ) ).xyz, 0.0 ) * viewMatrix ).y;
          vec3 gq = vec3( ( iP.x - uGrid.x ) * uGrid.z, ( iP.z - uGrid.y ) * uGrid.w, log( max( iP.y, 0.0 ) * .625 + 1.0 ) * .3125 ); float gV = texture( uGA, gq ).r; vA = gV * uSk0 + mix( ( 1.0 - gV ) * 1.3, .62, uNight * uNight ) * texture( uGB, gq ).rgb; vS = uSunC * .318 * smoothstep( .3, .75, gV ); vD = ( viewMatrix * vec4( uSunDir, 0.0 ) ).xyz; vF = 1.0 - exp( m.z * uFogD ); }`,
      fragmentShader: `varying vec2 vQ, vR; varying vec4 vC; varying vec4 vK; varying vec3 vA, vS, vD; varying float vY, vF, vN; uniform sampler2D uPuff; uniform vec3 uFogCol; uniform float uEx;
        void main() { vec3 c; float a = 0.0, k = 1.0;
          if ( vK.w > 11.5 ) { vec2 q = vQ * 2.0 - 1.0; a = smoothstep( 1.0, .55, dot( q, q ) ) * vC.a; if ( a < .01 ) discard; k = a; float hi = smoothstep( .5, .0, length( q - vec2( .1, .45 ) ) ); c = vC.rgb * ( vS * ( .55 + .35 * q.y ) + vA ) + ( vS * .16 + vA * .05 ) * hi; c = mix( c, uFogCol, vF ); }
          else if ( vK.w > 7.5 ) { vec2 q = abs( vQ * 2.0 - 1.0 ); float s = max( 0.0, 1.0 - q.y * q.y ) * max( 0.0, 1.0 - q.x ); c = vC.rgb * s * vC.a * 16.0 / uEx; }
          else if ( vK.w > 3.5 ) { float s = max( 0.0, 1.0 - length( vQ - .5 ) * 2.0 ); c = vC.rgb * s * s * s * vC.a * smoothstep( 0.0, 2.6, vY ) / uEx; }
          else { float vr = floor( vK.w + .5 ); vec4 t = texture2D( uPuff, ( clamp( vQ, .01, .99 ) + vec2( mod( vr, 2.0 ), floor( vr * .5 ) ) ) * .5 ); float d = t.b + ( t.a - .5 ) * .5 * t.b, er = vK.z * vK.z * .8; a = smoothstep( er, er + .42, d ) * vC.a * smoothstep( 0.0, .45, vY ) * vN; if ( a < .004 ) discard; k = a;
            vec2 nn = mat2( vR.x, vR.y, -vR.y, vR.x ) * ( t.rg * 2.0 - 1.0 ); vec3 n = vec3( nn, sqrt( max( .05, 1.0 - dot( nn, nn ) ) ) ); float l = clamp( dot( n, vD ) * .62 + .38, 0.0, 1.0 ); c = vC.rgb * ( vS * l * 1.25 + vA * ( .8 + .3 * n.y ) );
            float h = clamp( vK.y * 1.55 - ( 1.0 - d ) * .75 - ( 1.0 - t.a ) * .35, 0.0, 1.0 ); c = mix( c, c * .2, h ) + ( vec3( 1.0, .27, .035 ) * 7.0 * pow( h, 1.7 ) + vec3( 1.0, .62, .22 ) * 9.0 * pow( h, 5.0 ) ) / uEx; c = mix( c, uFogCol, vF ); }
          gl_FragColor = vec4( c, 1.0 );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor = vec4( gl_FragColor.rgb * k, a ); }` });
    const m = new THREE.Mesh(g, this.mat); m.frustumCulled = false; m.renderOrder = 9; scene.add(m); this.mesh = m; }
  put(o) { const p = Object.assign(this.P[this.i = (this.i + 1) % N], BASE, o); p.max = p.life; p.r = R() * 6.283; p.spin = o.spin ?? rr(-.5, .5); p.v = R() * 4 | 0; return p; }
  dust(p, n = 6) { for (let i = 0; i < n; i++) { const a = R() * 6.283, v = rr(.3, 2); this.put({ x: p.x, y: p.y, z: p.z, vx: Math.cos(a) * v, vy: rr(.2, 1.3), vz: Math.sin(a) * v, life: rr(.7, 1.4), s0: .3, s1: rr(1, 1.7), c: [.48, .39, .28], a: .4, k: 1.8 }); } }
  spark(p, n = 8) { for (let i = 0; i < n; i++) { const a = R() * 6.283, v = rr(1, 7); this.put({ x: p.x, y: p.y, z: p.z, vx: Math.cos(a) * v, vy: rr(1, 6), vz: Math.sin(a) * v, life: rr(.2, .5), s0: .035, s1: .015, c: [1, .5, .14], a: 1, g: 9.8, k: .3, kind: STREAK }); } }
  tyre(p) { this.put({ x: p.x, y: p.y, z: p.z, vx: rr(-.5, .5), vy: rr(.3, .9), vz: rr(-.5, .5), life: rr(.6, 1.2), s0: .3, s1: rr(1.2, 2), c: [.72, .7, .67], a: .34, k: 1.4 }); }
  smoke(p, d = .1) { this.put({ x: p.x, y: p.y, z: p.z, vx: rr(-.3, .3), vy: rr(1.4, 2.4), vz: rr(-.3, .3), life: rr(1.8, 3), s0: .35, s1: rr(1.7, 2.7), c: [d, d * .96, d * .92], a: .55, g: -.2, k: .5 }); }
  fire(p) { this.put({ x: p.x + rr(-.4, .4), y: p.y, z: p.z + rr(-.4, .4), vy: rr(1.6, 3), life: rr(.5, .95), s0: rr(.5, .8), s1: rr(.8, 1.2), c: [.05, .045, .04], a: .9, k: .6, heat: 1, cool: .85 }); }
  boom(p, s = 1) {
    const at = y => ({ x: p.x, y: p.y + y, z: p.z }); this.put({ ...at(.6), life: .11, s0: 6 * s, s1: 9 * s, c: [1, .8, .5], a: 8, kind: GLOW }); this.put({ ...at(.5), life: .6, s0: 15 * s, s1: 11 * s, c: [1, .42, .13], a: .75, kind: GLOW });
    for (let i = 0; i < 15; i++) { const a = R() * 6.283, u = R(), v = rr(3.5, 9) * s; this.put({ x: p.x + Math.cos(a) * .3, y: p.y + .3, z: p.z + Math.sin(a) * .3, vx: Math.cos(a) * v * (1 - u * .5), vy: (u * 8 + .8) * s, vz: Math.sin(a) * v * (1 - u * .5), life: rr(1.4, 2.6), s0: rr(.7, 1.2) * s, s1: rr(2.4, 3.8) * s, c: [.1, .085, .072], a: .95, g: -1, k: 3.3, heat: rr(.85, 1.15), cool: rr(.2, .42) }); }
    for (let i = 0; i < 9; i++) this.put({ x: p.x + rr(-.8, .8) * s, y: p.y + rr(.6, 2) * s, z: p.z + rr(-.8, .8) * s, vx: rr(-.5, .5), vy: rr(1.6, 3.6), vz: rr(-.5, .5), life: rr(2.8, 4.6), s0: 1.5 * s, s1: rr(3.6, 5.4) * s, c: [.17, .152, .138], a: .62, g: -.2, k: .8, wait: rr(.12, .5) });
    for (let i = 0; i < 15; i++) { const a = (i + R()) / 15 * 6.283, v = rr(6, 12) * s; this.put({ x: p.x, y: Math.max(.3, p.y - .2), z: p.z, vx: Math.cos(a) * v, vy: rr(.2, 1.1), vz: Math.sin(a) * v, life: rr(1, 2), s0: .5, s1: rr(1.7, 3) * s, c: [.48, .39, .28], a: .5, k: 3 }); }
    for (let i = 0; i < 28; i++) { const a = R() * 6.283, v = rr(4, 16); this.put({ x: p.x, y: p.y + .4, z: p.z, vx: Math.cos(a) * v, vy: rr(2, 12), vz: Math.sin(a) * v, life: rr(.35, 1), s0: .055, s1: .02, c: [1, .5, .14], a: 1.2, g: 9.8, k: .4, kind: STREAK }); }
    for (let i = 0; i < 16; i++) { const a = R() * 6.283, v = rr(3, 10); this.put({ x: p.x, y: p.y + .4, z: p.z, vx: Math.cos(a) * v, vy: rr(4, 12), vz: Math.sin(a) * v, life: rr(.9, 1.7), s0: rr(.07, .17), s1: .07, c: [.07, .055, .042], a: 1, g: 13, k: .2, spin: rr(-9, 9), floor: 0 }); }
    if (p.y < 2.4 && p.y > -.5) { this.marks.push({ x: p.x, z: p.z, r: 1.9 * s, a: R() * 3, t: 30 }); if (this.marks.length > 12) this.marks.shift(); }
  }
  splash(p, s = 1) { const w = [.62, .68, .68], n = 26 * s; for (let i = 0; i < n; i++) { const a = R() * 6.283, v = rr(.3, 3.2); this.put({ x: p.x, y: p.y + .1, z: p.z, vx: Math.cos(a) * v, vy: rr(1.5, 8), vz: Math.sin(a) * v, life: rr(.6, 1.2), s0: rr(.12, .3), s1: rr(.4, .9), c: w, a: .6, g: 9.8, k: .3, floor: p.y - .3 }); } for (let i = 0; i < 8 * s; i++) { const a = R() * 6.283; this.put({ x: p.x, y: p.y + .1, z: p.z, vx: Math.cos(a) * 2, vy: rr(.4, 1.8), vz: Math.sin(a) * 2, life: rr(.8, 1.3), s0: .6, s1: rr(1.6, 2.6), c: w, a: .3, k: 1.6, floor: p.y - .3 }); } }
  jet(p, t) { this.jets.push({ p: { ...p }, t }); }
  update(dt) {
    for (let k = this.jets.length - 1; k >= 0; k--) { const j = this.jets[k]; j.t -= dt; if (j.t <= 0) { this.jets.splice(k, 1); continue; } for (let q = 0; q < 3; q++) this.put({ x: j.p.x, y: j.p.y, z: j.p.z, vx: rr(-1, 1), vy: rr(9, 12), vz: rr(-1, 1), life: rr(1.3, 1.8), s0: .16, s1: rr(.6, 1.1), c: [.66, .72, .74], a: .45, g: 9.8, k: .15 }); }
    for (let k = this.marks.length - 1; k >= 0; k--) if ((this.marks[k].t -= dt) <= 0) this.marks.splice(k, 1);
    for (const p of this.P) { if (p.life <= 0) continue; if (p.wait > 0) { p.wait -= dt; continue; } p.life -= dt; const k = Math.max(0, 1 - p.k * dt); p.vx *= k; p.vz *= k; p.vy = p.vy * k - p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r += p.spin * dt; if (p.y < p.floor + .05 && p.vy < 0 && p.floor > -9) { p.y = p.floor + .05; p.vy *= -.25; p.vx *= .5; p.vz *= .5; p.spin *= .4; } }
  }
  draw(cam, ex) {
    const e = cam.matrixWorldInverse.elements, L = this.L; L.length = 0; for (const p of this.P) if (p.life > 0 && p.wait <= 0) { p.d = e[2] * p.x + e[6] * p.y + e[10] * p.z; L.push(p); } L.sort((a, b) => a.d - b.d); const [A, C, K, V] = this.at.map(a => a.array); let i = 0;
    for (const p of L) { const t = 1 - p.life / p.max, u = 1 - (1 - t) * (1 - t); A[i] = p.x; A[i + 1] = p.y; A[i + 2] = p.z; A[i + 3] = p.s0 + (p.s1 - p.s0) * u; C[i] = p.c[0]; C[i + 1] = p.c[1]; C[i + 2] = p.c[2]; C[i + 3] = p.a * Math.min(1, t * 14 + .3) * (p.kind === PUFF ? Math.min(1, (1 - t) * 3.5) : p.kind === DROP ? 1 : 1 - t); K[i] = p.r; K[i + 1] = p.heat * Math.max(0, 1 - t / p.cool); K[i + 2] = t; K[i + 3] = p.kind * 4 + p.v * (p.kind === PUFF ? 1 : 0); V[i] = p.vx; V[i + 1] = p.vy; V[i + 2] = p.vz; V[i + 3] = p.floor > -9 ? p.floor - .4 : p.y > -.3 ? -.05 : -9; i += 4; }
    this.g.instanceCount = L.length; this.mesh.visible = L.length > 0; this.mat.uniforms.uEx.value = ex; if (L.length) for (const a of this.at) { a.clearUpdateRanges(); a.addUpdateRange(0, i); a.needsUpdate = true; }
  }
}
