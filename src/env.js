import { picture, progress } from './boot.js';
import * as THREE from 'three';
import { U, VIGN } from './materials.js'; import { WX, WZ, X0, Z0 } from './plan.js'; import { TOUCH } from './touch.js'; import { bakeLight, skyProbe, level } from './light.js';
// sun and haze are linear light values; the day and evening skies are photographs (Poly Haven, CC0) turned so their sun matches ours
export const TIMES = {
  day: { label: 'Afternoon', el: 48, az: 215, sun: [4.75, 4.4, 3.8], photo: 'day', su: .5953, sat: .82, tint: [1.04, 1, .95], haze: .8, hk: 7.5, fog: [.6, .6, .58], fsun: [1.05, .95, .78], fd: .0011, exp: 1.25, ref: .45, adapt: 9.5, night: 0, ground: [.2, .17, .14] },
  golden: { label: 'Golden hour', el: 19.2, az: 248, sun: [7, 4.35, 2.15], photo: 'golden', su: .6, sat: 1.25, tint: [.82, .8, .78], haze: .85, hk: 5, fog: [.62, .47, .35], fsun: [1.9, 1.12, .52], fd: .0026, exp: 1.1, ref: .5, adapt: 9, night: .22, ground: [.2, .14, .09] },
  night: { label: 'Night', el: 42, az: 150, sun: [.2, .27, .42], sat: 1, tint: [1, 1, 1], haze: 0, hk: 1, fog: [.03, .027, .034], fsun: [.04, .038, .05], fd: .0032, exp: 2.2, ref: .075, adapt: 2.4, amb: 2.1, night: 1, ground: [.02, .017, .014], top: [.006, .012, .032], mid: [.018, .026, .056], hor: [.06, .044, .044], cloud: .35 },
};
export async function loadSkies() { const o = {}; await Promise.all(['day', 'golden'].map(async n => { const t = o[n] = new THREE.Texture(await picture(`${import.meta.env.BASE_URL}sky/${n}.webp`)); t.needsUpdate = true; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; })); return o; }
const SKY = `uniform vec3 top, mid, hor, sunc, gnd, uSunDir, uFogCol, uFogSun, uTint; uniform float cloud, disc, stars, uTime, uPhoto, uRot, uSat, uHaze, uHk; uniform sampler2D uNoise, uSkyT; uniform vec2 uRes;
  vec3 skyCol( vec3 d ) { float h = max( d.y, 0.0 ), s = max( dot( d, uSunDir ), 0.0 ); vec3 c, fc = mix( uFogCol, uFogSun, pow( s, 6.0 ) );
    if ( uPhoto > .5 ) { c = texture2D( uSkyT, vec2( atan( d.z, d.x ) * .159154943 + uRot, asin( min( h, 1.0 ) ) * .636619772 ) ).rgb * 2.6; c = mix( vec3( dot( c, vec3( .2126, .7152, .0722 ) ) ), c, uSat ) * uTint; c += sunc * ( pow( s, 40.0 ) * .06 + pow( s, 700.0 ) * .5 ) * disc; }
    else { c = mix( hor, mid, smoothstep( 0.0, .2, h ) ); c = mix( c, top, smoothstep( .1, .75, h ) ); c += sunc * ( pow( s, 60.0 ) * .1 + pow( s, 900.0 ) * .4 );
      if ( d.y > .015 ) { vec2 p = d.xz / ( d.y + .16 ) * .11 + uTime * .0007; float n = texture2D( uNoise, p ).r * .62 + texture2D( uNoise, p * 2.7 + .3 ).r * .28 + texture2D( uNoise, p * 7.1 ).g * .1; float n2 = texture2D( uNoise, p + uSunDir.xz * .02 ).r; float k = smoothstep( .5, .78, n ) * cloud * smoothstep( .015, .2, d.y ); vec3 cc = mix( hor * .7, hor * .5 + sunc * .12, clamp( .55 + ( n - n2 ) * 3.0, 0.0, 1.0 ) ); c = mix( c, cc, k ); vec2 sp = floor( d.xz / ( d.y + .3 ) * 190.0 ); float st = fract( sin( dot( sp, vec2( 12.99, 78.23 ) ) ) * 43758.5 ); c += stars * step( .9975, st ) * ( 1.0 - k ) * .35 * smoothstep( .1, .4, d.y ); } }
    c = mix( c, fc, uHaze * exp( -h * uHk ) ); c = mix( c, fc, 1.0 - smoothstep( 0.0, .035, d.y ) ); c += sunc * smoothstep( .99978, .99994, s ) * disc * 14.0; return c; }`;
export function makeEnv(renderer, scene, skies, camera, meanwhile) {
  const V3 = () => ({ value: new THREE.Vector3() }), su = { top: V3(), mid: V3(), hor: V3(), sunc: V3(), gnd: V3(), uTint: V3(), cloud: { value: 0 }, disc: { value: 1 }, stars: { value: 0 }, uPhoto: { value: 1 }, uRot: { value: 0 }, uSat: { value: 1 }, uHaze: { value: 1 }, uHk: { value: 1 }, uSkyT: { value: skies.day }, uTime: U.uTime, uSunDir: U.uSunDir, uNoise: U.uNoise, uFogCol: U.uFogCol, uFogSun: U.uFogSun, uRes: U.uRes };
  const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: true, uniforms: su, vertexShader: `varying vec3 vD; void main() { vD = position;
    #ifdef EQUI
      gl_Position = vec4( position.xy, 0.0, 1.0 );
    #else
      vec4 p = projectionMatrix * mat4( mat3( modelViewMatrix ) ) * vec4( position, 1.0 ); gl_Position = p.xyww;
    #endif
    }`, fragmentShader: `varying vec3 vD; ${SKY} void main() {
    #ifdef EQUI
      vec2 q = gl_FragCoord.xy / vec2( 64.0, 32.0 ) * vec2( 6.2831853, 1.57079633 ); gl_FragColor = vec4( skyCol( vec3( cos( q.x ) * cos( q.y ), sin( q.y ), sin( q.x ) * cos( q.y ) ) ), 1.0 );
    #else
      vec3 d = normalize( vD ), c = skyCol( d ); if ( d.y < 0.0 ) c = mix( c, gnd, smoothstep( 0.0, -.12, d.y ) ); gl_FragColor = vec4( c, 1.0 );
      #ifdef TONE_MAPPING
        ${VIGN}
      #endif
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor.rgb += ( fract( sin( dot( gl_FragCoord.xy, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) - .5 ) / 255.0;
    #endif
    }` });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), mat); dome.layers.enable(6); dome.frustumCulled = false; dome.renderOrder = 5; scene.add(dome);
  const envScene = new THREE.Scene(), envDome = new THREE.Mesh(new THREE.SphereGeometry(50, 40, 24), mat); envScene.add(envDome); const pm = new THREE.PMREMGenerator(renderer);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const sun = new THREE.DirectionalLight(), near = new THREE.DirectionalLight('#fff', 0.0001); for (const [l, s, e] of [[sun, TOUCH ? 2048 : 4096, 290], [near, 1024, 38]]) { l.castShadow = true; l.shadow.mapSize.set(s, s); const c = l.shadow.camera; c.left = c.bottom = -e; c.right = c.top = e; c.near = 1; c.far = 900; scene.add(l, l.target); }
  sun.shadow.bias = TOUCH ? -.0017 : -.0011; sun.shadow.normalBias = TOUCH ? .5 : .3; sun.shadow.radius = 1.3; near.shadow.bias = -.0012; near.shadow.normalBias = .02; sun.shadow.autoUpdate = false; near.shadow.camera.far = 220;
  // the land in the west has a baked shadow map of its own, so the old town keeps its sharpness
  const far = new THREE.DirectionalLight('#fff', 0.0001), fc = far.shadow.camera; far.castShadow = true; far.shadow.autoUpdate = false; far.shadow.mapSize.setScalar(TOUCH ? 2048 : 4096); far.shadow.bias = sun.shadow.bias; far.shadow.normalBias = sun.shadow.normalBias; far.shadow.radius = 1.3; scene.add(far, far.target);
  for (const l of [sun, near, far]) l.layers.enable(6); // also light what is mirrored in still water
  const fit = d => { const m = new THREE.Vector3((WX + X0) / 2, 0, (WZ + Z0) / 2 + 85); far.target.position.copy(m); far.position.copy(m).addScaledVector(d, 420); right.crossVectors(Y, d).normalize(); up.crossVectors(d, right); let a = 0, b = 0; for (const x of [WX - 14, X0 + 6]) for (const y of [-3, 34]) for (const z of [WZ + 14, Z0 + 175]) { const q = new THREE.Vector3(x, y, z).sub(m); a = Math.max(a, Math.abs(q.dot(right))); b = Math.max(b, Math.abs(q.dot(up))); } fc.left = -a; fc.right = a; fc.bottom = -b; fc.top = b; fc.near = 1; fc.far = 900; fc.updateProjectionMatrix(); };
  let rt = null; const right = new THREE.Vector3(), up = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const env = { sun, near, far, name: 'day', dome, lite(on) { near.shadow.autoUpdate = !on; near.shadow.needsUpdate = true; }, exposure: 1, light: bakeLight, U,
    *set(name) { const t = TIMES[name]; env.name = name; const el = t.el * Math.PI / 180, az = t.az * Math.PI / 180, d = U.uSunDir.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize(); for (const [k, v] of [['top', t.top], ['mid', t.mid], ['hor', t.hor], ['sunc', t.sun], ['gnd', t.ground], ['uTint', t.tint]]) if (v) su[k].value.fromArray(v); su.cloud.value = t.cloud || 0; su.stars.value = name === 'night' ? 1 : 0; su.uPhoto.value = t.photo ? 1 : 0; if (t.photo) { su.uSkyT.value = skies[t.photo]; su.uRot.value = t.su - Math.atan2(d.z, d.x) / Math.PI / 2; } su.uSat.value = t.sat; su.uHaze.value = t.haze; su.uHk.value = t.hk; U.uFogCol.value.fromArray(t.fog); U.uFogSun.value.fromArray(t.fsun); U.uFogD.value = t.fd; U.uNight.value = t.night;
      sun.color.setRGB(...t.sun); sun.intensity = 1; sun.position.copy(d).multiplyScalar(420); sun.target.position.set(0, 0, 0); fit(d); env.exposure = renderer.toneMappingExposure = t.exp; env.ex = undefined; su.disc.value = 0; const old = rt, tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; rt = pm.fromScene(envScene, 0, .1, 100); if (!old) { scene.environment = rt.texture; renderer.toneMapping = tm; const made = renderer.compileAsync(scene, camera); renderer.getContext().flush(); renderer.toneMapping = THREE.NoToneMapping; yield* meanwhile(); progress(80); yield made; progress(88); } /* every shader is ready before play, so none stalls the game later */ env.sky = skyProbe(renderer, dome, scene); if (t.amb) for (const k of ['uSk0', 'uSkX', 'uSkY', 'uSkZ']) U[k].value.multiplyScalar(t.amb); yield* bakeLight(renderer, { sunE: sun.color }, name === 'night'); renderer.toneMapping = tm; scene.environment = rt.texture; scene.environmentIntensity = 1; if (old) old.dispose(); su.disc.value = name === 'night' ? .3 : 1; },
    bake(camera, pools) { const dyn = []; scene.traverse(o => { if (o.isMesh && o.castShadow && !o.userData.static) dyn.push(o); }); const st = []; for (const p of pools) { p.update(null, { x: 0, z: 0 }, true); for (const l of p.lods) { l.im.castShadow = true; st.push(l.im); } } const hide = dyn.filter(o => !st.includes(o)); hide.forEach(o => o.castShadow = false); scene.traverse(o => { if (o.userData.static) { o.castShadow = true; st.push(o); } }); sun.shadow.needsUpdate = far.shadow.needsUpdate = true; renderer.shadowMap.needsUpdate = true; renderer.render(scene, camera); st.forEach(o => o.castShadow = false); hide.forEach(o => o.castShadow = true); },
    adapt(p, dt) { const t = TIMES[env.name], want = env.exposure * Math.min(t.adapt, Math.max(.8, Math.pow(t.ref / Math.max(level(p.x, p.z), 1e-3), .72))); env.ex = env.ex === undefined || dt > .5 ? want : env.ex + (want - env.ex) * (1 - Math.exp(-1.8 * dt)); renderer.toneMappingExposure = env.ex; },
    follow(p) { const d = U.uSunDir.value; right.crossVectors(Y, d).normalize(); up.crossVectors(d, right); const px = 76 / 1024, a = Math.round(p.dot(right) / px) * px, b = Math.round(p.dot(up) / px) * px, c = p.dot(d); near.target.position.set(0, 0, 0).addScaledVector(right, a).addScaledVector(up, b).addScaledVector(d, c); near.position.copy(near.target.position).addScaledVector(d, 100); if (!near.shadow.autoUpdate) near.shadow.needsUpdate = env.odd = !env.odd; /* moving shadows redrawn every second picture */ } };
  return env;
}
