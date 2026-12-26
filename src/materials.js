import { breathe } from './boot.js';
import * as THREE from 'three';
import { buildArrays, loadScans, noiseTex, signAtlas, foliage } from './textures.js';
import { boardAtlas } from './boards.js';
import { vehicleSheet } from './vehicles.js';
import { PLATE_DV } from './vehtex.js';
// Two shadow maps for one sun: light 0 is baked once for the whole city, light 1 is redrawn near the player.
{
  const s = THREE.ShaderChunk.lights_fragment_begin, i = s.indexOf('#if ( NUM_DIR_LIGHTS > 0 )'), a = s.indexOf('#pragma unroll_loop_start', i), e = s.indexOf('#pragma unroll_loop_end', a) + '#pragma unroll_loop_end'.length;
  THREE.ShaderChunk.lights_fragment_begin = s.slice(0, a) + `
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
    directionalLight = directionalLights[ 0 ]; getDirectionalLightInfo( directionalLight, directLight );
    #ifndef SHMIN
    #define SHMIN 0.0
    #define PLAINSUN
    #endif
    if ( receiveShadow && dot( geometryNormal, directLight.direction ) > SHMIN ) {
      directionalLightShadow = directionalLightShadows[ 0 ];
      float shd = 1.0; vec3 sc = vDirectionalShadowCoord[ 0 ].xyz; vec2 q; bool old = all( greaterThan( sc, vec3( .002 ) ) ) && all( lessThan( sc, vec3( .998 ) ) );
      #define SUNLIT( MAP ) if ( uLite > .5 ) shd = texture( MAP, sc ); else shd = .2 * ( texture( MAP, sc ) + texture( MAP, vec3( sc.xy + q * vec2( 1.1, .4 ), sc.z ) ) + texture( MAP, vec3( sc.xy + q * vec2( -.4, 1.1 ), sc.z ) ) + texture( MAP, vec3( sc.xy + q * vec2( -1.1, -.4 ), sc.z ) ) + texture( MAP, vec3( sc.xy + q * vec2( .4, -1.1 ), sc.z ) ) );
      if ( old ) { sc.z += directionalLightShadow.shadowBias; q = 1.0 / directionalLightShadow.shadowMapSize; SUNLIT( directionalShadowMap[ 0 ] ) }
      #if NUM_DIR_LIGHT_SHADOWS > 2
      else { sc = vDirectionalShadowCoord[ 2 ].xyz; sc.z += directionalLightShadow.shadowBias; if ( all( greaterThan( sc, vec3( 0.0 ) ) ) && all( lessThan( sc, vec3( 1.0 ) ) ) ) { q = 1.0 / directionalLightShadows[ 2 ].shadowMapSize; SUNLIT( directionalShadowMap[ 2 ] ) } }
      #endif
      vec3 dc = vDirectionalShadowCoord[ 1 ].xyz;
      if ( shd > 0.0 && all( greaterThan( dc, vec3( 0.0 ) ) ) && all( lessThan( dc, vec3( 1.0 ) ) ) ) { vec2 px = 0.7 / directionalLightShadows[ 1 ].shadowMapSize; float zz = dc.z + directionalLightShadows[ 1 ].shadowBias;
        if ( uLite > .5 ) shd *= texture( directionalShadowMap[ 1 ], vec3( dc.xy, zz ) ); else shd *= 0.5 * ( texture( directionalShadowMap[ 1 ], vec3( dc.xy + px, zz ) ) + texture( directionalShadowMap[ 1 ], vec3( dc.xy - px, zz ) ) ); }
      directLight.color *= shd;
    }
    #if defined( PLAINSUN ) && defined( STANDARD )
      if ( uLite > .5 && material.roughness > .5 ) reflectedLight.directDiffuse += saturate( dot( geometryNormal, directLight.direction ) ) * directLight.color * BRDF_Lambert( material.diffuseContribution ); else
    #endif
    RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  #else
  ` + s.slice(a, e) + '\n  #endif\n' + s.slice(e);
}
THREE.ShaderChunk.lights_pars_begin = 'uniform float uLite;\n' + THREE.ShaderChunk.lights_pars_begin;
{ const s = THREE.ShaderChunk.lights_fragment_end, a = 'RE_IndirectSpecular('; if (!s.includes(a)) throw new Error('lights_fragment_end changed'); THREE.ShaderChunk.lights_fragment_end = s.replace(a, '\n#ifdef STANDARD\n if ( uLite > .5 && material.roughness > .5 ) reflectedLight.indirectSpecular += radiance * .04; else\n#endif\n ' + a); }
export const U = { uLite: { value: 0 }, uSteer: { value: new THREE.Vector4(0, 0, 0, 0) }, /* the player's vehicle: x, z, angle of its front wheels, how far they sit from the middle */ uSusp: { value: new THREE.Vector4() }, uSuspZ: { value: 0 }, /* how far its four springs are out (front left, right, rear left, right) and where they are */ uDoorI: { value: new THREE.Vector4() }, uDoorA: { value: new THREE.Vector3() }, uDoorP: { value: Array.from({ length: 6 }, () => new THREE.Vector3(0, 0, 1)) }, /* the vehicle whose door is open: x, z, side, depth; angle and hinge; outline */ uPass: { value: 0 }, /* metres the player's vehicle covers from one picture to the next */ uTime: { value: 0 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uFogCol: { value: new THREE.Color() }, uFogSun: { value: new THREE.Color() }, uFogD: { value: .0022 }, uAO: { value: null }, uWorld: { value: new THREE.Vector4(0, 0, 1, 1) }, uNight: { value: 0 }, uNoise: { value: null }, uGA: { value: null }, uGB: { value: null }, uGrid: { value: new THREE.Vector4(0, 0, 1, 1) }, uSk0: { value: new THREE.Vector3() }, uSkX: { value: new THREE.Vector3() }, uSkY: { value: new THREE.Vector3() }, uSkZ: { value: new THREE.Vector3() }, uRes: { value: new THREE.Vector2(1, 1) }, uAlb: { value: null }, uNrm: { value: null } };
const PARS = `varying vec3 vWPos; uniform float uTime; uniform float uNight;`;
const FPARS = `uniform vec3 uSunDir, uFogCol, uFogSun; uniform float uFogD; uniform vec2 uRes; uniform sampler2D uAO, uNoise; uniform highp sampler3D uGA, uGB; uniform vec4 uWorld, uGrid; uniform vec3 uSk0, uSkX, uSkY, uSkZ; float gGlow = 0.0, gSkin = 0.0, gLeaf = 0.0, gDull = 0.0; vec3 gEmit = vec3( 0.0 );`;
// skin lets a little light bleed past the shadow edge, tinted red
const SKINL = THREE.ShaderChunk.lights_physical_pars_fragment.replace('float dotNL = saturate( dot( geometryNormal, directLight.direction ) );', 'float rawNL = dot( geometryNormal, directLight.direction ); float dotNL = saturate( rawNL );').replace('vec3 irradiance = dotNL * directLight.color;', 'float wrapNL = saturate( ( rawNL + .28 ) / 1.28 ); vec3 irradiance = mix( vec3( dotNL ), mix( vec3( dotNL ), vec3( wrapNL * wrapNL ), vec3( .85, .45, .3 ) ), gSkin ) * directLight.color;').replace('reflectedLight.directSpecular += irradiance *', 'reflectedLight.directSpecular += dotNL * directLight.color *');
// leaves let sunlight through, so a tree glows when the sun is behind it
const LEAFL = THREE.ShaderChunk.lights_physical_pars_fragment.replace('float dotNL = saturate( dot( geometryNormal, directLight.direction ) );', 'float rawNL = dot( geometryNormal, directLight.direction ); float dotNL = saturate( rawNL );').replace('vec3 irradiance = dotNL * directLight.color;', 'vec3 irradiance = ( vec3( dotNL ) + gLeaf * vec3( .7, .85, .2 ) * saturate( .3 - rawNL * .7 ) ) * directLight.color;').replace('reflectedLight.directSpecular += irradiance *', 'reflectedLight.directSpecular += .5 * dotNL * directLight.color *');
// Ambient light: open sky seen from here + light bouncing around the street. Reflections fade to the street where the sky is blocked.
const AMBIENT = `#if defined( RE_IndirectDiffuse )
  vec3 wN = normalize( ( vec4( geometryNormal, 0.0 ) * viewMatrix ).xyz ), gq = vWPos + wN * .8; gq = vec3( ( gq.x - uGrid.x ) * uGrid.z, ( gq.z - uGrid.y ) * uGrid.w, log( max( gq.y, 0.0 ) * .625 + 1.0 ) * .3125 ); vec4 gA = texture( uGA, gq ); vec3 gB = texture( uGB, gq ).rgb; float gV = clamp( gA.r + dot( gA.gba - .5, wN ), 0.0, 1.0 ); vec3 gS = max( vec3( 0.0 ), uSk0 + uSkX * wN.x + uSkY * wN.y + uSkZ * wN.z );
  vec3 gI = gV * gS + mix( ( 1.0 - gV ) * 1.3, .62 + .38 * wN.y, uNight * uNight ) * gB; irradiance += PI * gI;
  #if defined( RE_IndirectSpecular )
    if ( material.roughness < .66 ) { vec3 wR = ( vec4( reflect( -geometryViewDir, geometryNormal ), 0.0 ) * viewMatrix ).xyz; vec3 gR; if ( uLite > .5 ) gR = max( vec3( 0.0 ), uSk0 + uSkX * wR.x + uSkY * wR.y + uSkZ * wR.z ); else gR = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness ); radiance += mix( gB, gR, smoothstep( .1, .8, gA.r + 1.5 * dot( gA.gba - .5, wR ) ) ); } else radiance += gI * ( 1.0 - gDull );
  #endif
#endif`;
// Film-like response (AgX by Troy Sobotka) with a little extra contrast and colour
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `vec3 CustomToneMapping( vec3 color ) {
  const mat3 I = mat3( vec3( 0.856627153315983, 0.137318972929847, 0.11189821299995 ), vec3( 0.0951212405381588, 0.761241990602591, 0.0767994186031903 ), vec3( 0.0482516061458583, 0.101439036467562, 0.811302368396859 ) ), O = mat3( vec3( 1.1271005818144368, -0.1413297634984383, -0.14132976349843826 ), vec3( -0.11060664309660323, 1.157823702216272, -0.11060664309660294 ), vec3( -0.016493938717834573, -0.016493938717834257, 1.2519364065950405 ) );
  color = I * ( LINEAR_SRGB_TO_LINEAR_REC2020 * ( color * toneMappingExposure ) ); color = clamp( ( log2( max( color, 1e-10 ) ) + 12.47393 ) / 16.5, 0.0, 1.0 ); color = agxDefaultContrastApprox( color );
  color = pow( color, vec3( 1.14, 1.15, 1.18 ) ) * vec3( 1.02, 1.01, 1.0 ); float l = dot( color, vec3( .2126, .7152, .0722 ) ); color = l + ( color - l ) * 1.28;
  color = O * color; color = pow( max( vec3( 0.0 ), color ), vec3( 2.2 ) ); return clamp( LINEAR_REC2020_TO_LINEAR_SRGB * color, 0.0, 1.0 ); }`);
export const VIGN = 'gl_FragColor.rgb *= 1.0 - .2 * smoothstep( .3, 1.05, length( ( gl_FragCoord.xy / uRes - .5 ) * vec2( 1.25, 1.05 ) ) * 1.4 );';
export function patch(m, o = {}) {
  m.fog = false; m.defines = { ...(m.defines || {}) }; m.customProgramCacheKey = () => o.key || 'p';
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, o.uniforms || {});
    let v = sh.vertexShader, f = sh.fragmentShader; if (o.unbatch) v = '#undef USE_BATCHING\n' + v; if (o.skin) f = '#define SHMIN -0.3\n' + f.replace('#include <lights_physical_pars_fragment>', SKINL); if (o.leaf) f = '#define SHMIN -2.0\n' + f.replace('#include <lights_physical_pars_fragment>', LEAFL);
    v = v.replace('#include <common>', `#include <common>\n${PARS}\n${o.vpars || ''}`);
    if (o.vnormal) v = v.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${o.vnormal}`);
    v = v.replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.vert || ''}`);
    v = v.replace('#include <project_vertex>', `#include <project_vertex>\n vec4 wp0 = vec4( transformed, 1.0 );\n#ifdef USE_INSTANCING\n wp0 = instanceMatrix * wp0;\n#endif\n vWPos = ( modelMatrix * wp0 ).xyz;`);
    f = f.replace('#include <common>', `#include <common>\n${PARS}\n${FPARS}\n${o.fpars || ''}`);
    if (o.color) f = f.replace('#include <map_fragment>', o.color.includes('KEEPMAP') ? `#include <map_fragment>\n${o.color}` : o.color);
    if (o.normal) f = f.replace('#include <normal_fragment_maps>', o.normal);
    if (o.rough) f = f.replace('#include <roughnessmap_fragment>', o.rough);
    if (o.metal) f = f.replace('#include <metalnessmap_fragment>', o.metal);
    f = f.replace('#include <lights_fragment_maps>', AMBIENT); f = f.replace('#include <aomap_fragment>', `${o.ao || ''}\n totalEmissiveRadiance += gEmit;`);
    f = f.replace('#include <opaque_fragment>', `outgoingLight += gEmit;\n#include <opaque_fragment>\n { vec3 ray = vWPos - cameraPosition; float d = length( ray ); ray /= d; float hf = exp( -max( vWPos.y, 0.0 ) * .012 ); float fa = 1.0 - exp( -d * uFogD * mix( .45, 1.0, hf ) ); vec3 fc = mix( uFogCol, uFogSun, pow( max( dot( ray, uSunDir ), 0.0 ), 6.0 ) );
#if defined( RE_IndirectDiffuse )
 fc *= mix( .12, 1.0, smoothstep( 0.0, .3, gA.r ) );
#endif
 gl_FragColor.rgb = mix( gl_FragColor.rgb, fc, fa ); ${VIGN} }`);
    v = v.replace('attribute vec4 rm;', 'attribute vec4 rmq;\n#define rm ( rmq * 32.0 )\n'); sh.vertexShader = v; sh.fragmentShader = f;
  };
  return m;
}
const VC = { vpars: 'attribute vec4 rm; attribute vec3 iCol; varying vec4 vRM; varying vec3 vICol; varying vec3 vObj; varying vec3 vON;', vert: 'vRM = rm; vICol = iCol; vObj = position; vON = normal;', fpars: 'precision highp sampler2DArray; uniform sampler2DArray uAlb, uNrm; uniform float uPass; varying vec4 vRM; varying vec3 vICol; varying vec3 vObj; varying vec3 vON;',
  rough: 'float roughnessFactor = clamp( vRM.x + ( dirt - .5 ) * .25 + dr, .05, 1.0 );', metal: 'float metalnessFactor = vRM.y * dm; gEmit = vColor.rgb * vRM.w * ( .08 + uNight * 2.6 );' };
// Kerb stones painted in turns (pa .25: two metres long, .5: one metre). When a vehicle passes a good part of a stone between two pictures, they would flash instead of gliding by.
// The eye and a camera see one mixed colour then, so the two colours move towards it
const KERBS = 'float turns = pk - kind * 2.0; if ( turns > .2 && turns < .7 ) base = mix( base, vec3( .345, .235, .024 ), .94 * smoothstep( .22, .6, uPass * ( turns > .4 ? 1.0 : .5 ) ) );';
// Plain coloured parts get real surface: photo grain picked by material, dust on top, stains below
const vcCol = veh => `float pk = vRM.z + .02, kind = floor( pk * .5 ), paint = step( 1.0, pk - kind * 2.0 ); vec3 an = abs( vON ), g3x = dFdx( vObj ), g3y = dFdy( vObj ); float ax = an.y > .7 ? 1.0 : an.x > an.z ? 0.0 : 2.0;
  vec2 dq = ax == 1.0 ? vObj.xz : ax == 0.0 ? vObj.zy : vObj.xy, dqx = ax == 1.0 ? g3x.xz : ax == 0.0 ? g3x.zy : g3x.xy, dqy = ax == 1.0 ? g3y.xz : ax == 0.0 ? g3y.zy : g3y.xy; vec3 base = mix( vColor.rgb, vColor.rgb * vICol, paint ), dn = vec3( 0.0, 0.0, 1.0 ); ${veh ? '' : KERBS} float dr = 0.0, dm = 1.0, vd = length( vWPos - cameraPosition ), dk = kind > .5 ? 1.0 - ( uLite > .5 ? smoothstep( 5.0, 11.0, vd ) : smoothstep( 20.0, 45.0, vd ) ) : 0.0; vec4 nzv = texture2D( uNoise, ( an.y > .7 ? vObj.xz : vec2( vObj.x + vObj.z, vObj.y ) ) * .31 ); float dirt = nzv.r;
  if ( dk > 0.0 ) { if ( kind < 5.5 || kind > 7.5 && kind < 8.5 ) { float lay = 23.0, sc = .5; if ( kind > 7.5 ) { lay = 24.0; sc = .15625; } else if ( kind > 4.5 ) { lay = 22.0; sc = .55; } else if ( kind > 1.5 ) { lay = 21.0; sc = .75; if ( ( kind < 2.5 && ax > .5 ) || ( kind > 3.5 && ax < .5 ) ) { dq = dq.yx; dqx = dqx.yx; dqy = dqy.yx; } }
      vec4 da = textureGrad( uAlb, vec3( dq * sc, lay ), dqx * sc, dqy * sc ), db = textureGrad( uNrm, vec3( dq * sc, lay ), dqx * sc, dqy * sc ); float wd = lay == 21.0 ? 1.0 : 0.0; base *= mix( vec3( 1.0 ), da.rgb * 4.63, dk * ( 1.0 - wd * .35 ) ); dn = vec3( ( db.rg * 2.0 - 1.0 ) * dk * ( 1.2 - wd * .8 ), 1.0 ); dr = ( db.b - .72 ) * .5 * dk; if ( wd > .5 ) { float pq = dq.x / .19, pw = fwidth( pq ) + .035, pd = abs( fract( pq ) - .5 ) * 2.0; base *= mix( 1.0, mix( .8 + .4 * fract( sin( floor( pq ) * 91.7 ) * 437.5 ), .3, smoothstep( 1.0 - pw * 2.0, 1.0, pd ) ), dk ); } }
    else if ( kind < 6.5 ) { ${veh ? '' : 'float ru = smoothstep( .56, .8, dirt * .55 + texture2D( uNoise, dq * 2.3 ).g * .5 ) * dk; base = mix( base, vec3( .15, .062, .028 ), ru * .7 ); dr = ru * .45; dm = 1.0 - ru * .85;'} } else { float wv = texture2D( uNoise, dq * vec2( .9, .12 ) ).r; base *= mix( 1.0, .72 + .56 * wv, dk ); } }
  float up = smoothstep( .5, .95, vON.y ); if ( kind > .5 && kind < 1.5 ) { float st = texture2D( uNoise, vec2( ( vObj.x + vObj.z ) * .8, vObj.y * .055 ) ).g; base *= 1.0 - .34 * smoothstep( .5, .85, st ) * ( 1.0 - up ); }
  ${veh ? 'float mud = smoothstep( .95, .12, vObj.y + ( dirt - .5 ) * .7 ); base = mix( base * ( .92 + .16 * dirt ), vec3( .2, .155, .11 ), clamp( mud * .55 + up * smoothstep( .4, .85, dirt ) * .16, 0.0, .8 ) ); dr += mud * .45; dm *= 1.0 - mud * .7;' : 'base *= kind > .5 ? .72 + .54 * dirt : .86 + .26 * dirt; base = mix( base, vec3( .27, .21, .15 ), up * smoothstep( .3, .85, nzv.g * .5 + dirt * .5 ) * ( kind > .5 ? .5 : .22 ) * ( 1.0 - vRM.w ) );'}
  diffuseColor.rgb = base;`;
const vcNrm = `#include <normal_fragment_maps>
  if ( dk > 0.0 && ( kind < 5.5 || kind > 7.5 && kind < 8.5 ) ) { vec3 e0 = dFdx( -vViewPosition ), e1 = dFdy( -vViewPosition ), c1 = cross( e1, normal ), c0 = cross( normal, e0 ), dT = c1 * dqx.x + c0 * dqy.x, dB = c1 * dqx.y + c0 * dqy.y; float dt = max( dot( dT, dT ), dot( dB, dB ) ); if ( dt > 0.0 ) normal = normalize( normal + ( dT * dn.x + dB * dn.y ) * inversesqrt( dt ) ); }`;
// Vehicles: painted sheet for detail, body colour per vehicle, wheels turned by distance driven, road dirt
const VEH = { vpars: 'uniform vec4 uSteer, uSusp, uDoorI; uniform vec3 uDoorA; uniform float uSuspZ; varying float vDoor; attribute vec4 rm; attribute vec4 iCol; attribute vec2 wh; varying vec4 vRM; varying vec3 vICol; varying vec3 vObj; varying vec3 vON; varying vec2 vUV; varying float vMud;',
  vnormal: 'float wa = wh.x > 0.0 ? iCol.w / wh.x : 0.0; mat2 wm = mat2( cos( wa ), sin( wa ), -sin( wa ), cos( wa ) ); if ( wh.x > 0.0 ) objectNormal.yz = wm * objectNormal.yz;\n float sa = 0.0;\n#ifdef USE_INSTANCING\n if ( wh.x > 0.0 && wh.y > 0.0 && distance( instanceMatrix[ 3 ].xz, uSteer.xy ) < .7 ) sa = uSteer.z;\n#endif\n mat2 sm = mat2( cos( sa ), -sin( sa ), sin( sa ), cos( sa ) ); if ( sa != 0.0 ) objectNormal.xz = sm * objectNormal.xz;\n#ifdef DOOR\n { float s = sin( uDoorA.x ) * uDoorI.z, c = cos( uDoorA.x ); objectNormal.xz = vec2( objectNormal.x * c - objectNormal.z * s, objectNormal.x * s + objectNormal.z * c ); }\n#endif',
  vert: `vRM = rm; vICol = iCol.rgb; vUV = uv; if ( rm.z > 16.0 ) vUV.y += floor( fract( iCol.r * 973.1 + iCol.g * 311.7 ) * 8.0 ) * ${PLATE_DV.toFixed(7)}; if ( wh.x > 0.0 ) transformed.yz = wh + wm * ( transformed.yz - wh ); if ( sa != 0.0 ) { vec2 sp = vec2( abs( position.x ) < .2 ? 0.0 : sign( position.x ) * uSteer.w, wh.y ); transformed.xz = sp + sm * ( transformed.xz - sp ); } vObj = transformed; vON = objectNormal; vMud = rm.z > 17.5 ? 0.0 : wh.x > 0.0 ? .06 : 1.0; vDoor = 0.0;
#ifdef USE_INSTANCING
 if ( wh.x > 0.0 && uSuspZ > 0.0 && distance( instanceMatrix[ 3 ].xz, uSteer.xy ) < .7 ) { float k = clamp( ( wh.y + uSuspZ ) / ( 2.0 * uSuspZ ), 0.0, 1.0 ), l = mix( uSusp.z, uSusp.x, k ), r = mix( uSusp.w, uSusp.y, k ); transformed.y += abs( position.x ) < .25 ? ( l + r ) * .5 : position.x > 0.0 ? l : r; }
 if ( uDoorI.z != 0.0 && iCol.w > -9e4 && distance( instanceMatrix[ 3 ].xz, uDoorI.xy ) < .3 ) vDoor = uDoorI.z;
#endif
#ifdef DOOR
 { float s = sin( uDoorA.x ), c = cos( uDoorA.x ); vec2 d = vec2( transformed.x * uDoorI.z - uDoorA.z, transformed.z - uDoorA.y ); d = vec2( d.x * c - d.y * s, d.x * s + d.y * c ); transformed.x = ( d.x + uDoorA.z ) * uDoorI.z; transformed.z = d.y + uDoorA.y; }
#endif`,
  fpars: 'uniform vec4 uDoorI; uniform vec3 uDoorP[ 6 ]; varying float vDoor; uniform sampler2D uVehC, uVehM; varying vec4 vRM; varying vec3 vICol; varying vec3 vObj; varying vec3 vON; varying vec2 vUV; varying float vMud;',
  color: `bool ajar = abs( vDoor ) > .5; if ( ajar ) { bool panel = vObj.x * vDoor > uDoorI.w + ( vObj.y < .8 ? .16 : 0.0 ); for ( int i = 0; i < 6; i ++ ) if ( dot( uDoorP[ i ], vec3( vObj.z, vObj.y, 1.0 ) ) < 0.0 ) panel = false;
#ifdef DOOR
 if ( ! panel ) discard; }
 else discard;
#else
 if ( panel ) discard; }
#endif
 vec4 tx = texture2D( uVehC, vUV ), tm = texture2D( uVehM, vUV ); float pk = vRM.z + .02, kind = floor( pk * .5 ), paint = step( 1.0, pk - kind * 2.0 ), body = tm.b, isM = step( tm.g, .5 ), lr = mix( tm.r, vRM.x, body ), lm = mix( min( 1.0, tm.g * 2.22 ) * isM, vRM.y, body ), glow = smoothstep( .56, 1.0, tm.g ) * ( 1.0 - body );
    vec3 base = tx.rgb * mix( vec3( 1.0 ), mix( vColor.rgb, vColor.rgb * vICol, paint ), body ); vec3 an = abs( vON ); vec4 nzv = texture2D( uNoise, ( an.y > .7 ? vObj.xz : vec2( vObj.x + vObj.z, vObj.y ) ) * .31 ); float dirt = nzv.r, grub = .55 + fract( vICol.r * 431.7 + vICol.b * 97.3 ) * .75, dr = 0.0, dm = 1.0;
    if ( kind > 6.5 && kind < 7.5 ) base *= .62 + .76 * texture2D( uNoise, ( an.y > .5 ? vObj.xz : vObj.zy ) * vec2( .9, .16 ) ).r;
    float up = smoothstep( .5, .95, vON.y ), mud = smoothstep( .8, .1, vObj.y + ( dirt - .5 ) * .6 ) * grub * vMud; base = mix( base * ( .92 + .16 * dirt ), vec3( .2, .155, .11 ), clamp( mud * .42 + up * smoothstep( .35, .85, dirt ) * .2 * grub * step( .1, vMud ), 0.0, .8 ) ); dr = mud * .45 + up * .1 * dirt; dm = 1.0 - mud * .7; if ( ajar && ! gl_FrontFacing ) { base = lr < .13 && body < .5 ? vec3( .3, .34, .37 ) : vec3( .055, .052, .05 ); lr = .85; lm = 0.0; glow = 0.0; } diffuseColor.rgb = base;`,
  rough: 'float roughnessFactor = clamp( lr + ( dirt - .5 ) * .16 + dr, .04, 1.0 );', metal: 'float metalnessFactor = lm * dm; gEmit = tx.rgb * glow * ( .03 + uNight * 2.4 ) + vColor.rgb * vRM.w * ( .08 + uNight * 2.6 );' };
export let M = {};
// the big wall and street textures are painted later, while the graphics driver prepares the shaders
export function* paintWalls(size) { const a = yield* buildArrays(size); U.uAlb.value = a.alb; U.uNrm.value = a.nrm; }
export async function initMaterials() {
  await loadScans(); await breathe(); const leafs = await foliage(); await breathe(); U.uNoise.value = noiseTex(); const sign = signAtlas(), card = leafs.map; const std = o => new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, vertexColors: true, ...o });
  M.vc = patch(std(), { key: 'vc', ...VC, color: vcCol(false), normal: vcNrm }); M.vc.onBeforeCompile = fixColor(M.vc.onBeforeCompile);
  await breathe(); const vs = vehicleSheet(); await breathe(); M.veh = patch(std({ side: THREE.DoubleSide }), { key: 'veh', ...VEH, uniforms: { uVehC: { value: vs.col }, uVehM: { value: vs.mat } } }); M.veh.onBeforeCompile = fixColor(M.veh.onBeforeCompile); M.veh.userData.sheet = vs; M.door = patch(std({ side: THREE.DoubleSide, defines: { DOOR: 1 } }), { key: 'door', ...VEH, uniforms: { uVehC: { value: vs.col }, uVehM: { value: vs.mat } } }); M.door.onBeforeCompile = fixColor(M.door.onBeforeCompile);
  M.arr = patch(std(), { key: 'arr', vpars: 'attribute float layer; attribute vec4 rm; varying vec2 vU; varying float vLay; varying vec3 vWN; varying float vGl;', vert: 'vU = uv; vLay = layer; vWN = normal; vGl = rm.w;',
    fpars: `precision highp sampler2DArray; uniform sampler2DArray uAlb, uNrm; varying vec2 vU; varying float vLay; varying vec3 vWN; varying float vGl; float h21( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * .1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }`,
    color: `float lay = floor( vLay + .5 ); vec4 ta = texture( uAlb, vec3( vU, lay ) ); vec4 tb = texture( uNrm, vec3( vU, lay ) ); float glass = ta.a; bool ground = vWN.y > .9;
      vec3 nz = texture2D( uNoise, vWPos.xz * .021 + vWPos.y * .017 ).rgg; vec3 alb = ta.rgb * ( lay > 23.5 && lay < 24.5 ? 4.63 : 1.0 ) * mix( vec3( 1.0 ), vColor.rgb, ( ground || lay == 9.0 || lay >= 14.0 ) ? 1.0 : tb.a );
      float cell = h21( floor( vU * 2.0 ) + 3.0 ); if ( glass > .5 && lay < 11.0 ) { alb *= .5 + cell; float lit = step( .52, fract( cell * 7.31 ) ); gEmit = lit * uNight * mix( vec3( 1.0, .62, .28 ), vec3( .75, .9, 1.0 ), step( .72, fract( cell * 13.7 ) ) ) * ( .1 + .22 * fract( cell * 5.7 ) ) * ( .55 + .9 * fract( vU.y * 2.0 ) ) * glass; }
      if ( lay > 10.5 && lay < 12.5 ) gEmit = ta.rgb * ( .06 + uNight * .42 );
      if ( ground && vWPos.y < .5 ) { float du = texture2D( uAO, ( vWPos.xz - uWorld.xy ) * uWorld.zw ).g; float k = smoothstep( .35, .8, du * 1.15 + nz.x * .62 - .32 + ( nz.y - .5 ) * .18 ); vec3 dc = texture( uAlb, vec3( vU * .9, 17.0 ) ).rgb * .86; if ( lay != 18.0 ) alb = mix( alb, dc, k * .8 ); else { gDull = .85; alb = mix( alb, dc * vec3( .8, .82, .55 ), smoothstep( .5, .8, nz.x * .7 + nz.y * .4 ) * .5 ); } alb *= .82 + nz.x * .36; }
      else if ( !ground ) alb *= mix( .66, 1.0, smoothstep( .0, 1.6 + nz.x * 2.0, vWPos.y ) ) * mix( .86 + nz.x * .26, .96 + nz.x * .06, lay > 24.5 && lay < 25.5 ? 1.0 : 0.0 );
      diffuseColor.rgb = alb;`,
    normal: `if ( uLite < .5 ) { vec2 nxy = tb.rg * 2.0 - 1.0; vec3 wn = normalize( vWN ); vec3 T = ground ? vec3( 1.0, 0.0, 0.0 ) : normalize( cross( vec3( 0.0, 1.0, 0.0 ), wn ) + vec3( 1e-5, 0.0, 0.0 ) ); vec3 Bt = ground ? vec3( 0.0, 0.0, -1.0 ) : vec3( 0.0, 1.0, 0.0 ); normal = normalize( ( viewMatrix * vec4( normalize( wn * sqrt( max( .05, 1.0 - dot( nxy, nxy ) ) ) + T * nxy.x + Bt * nxy.y ), 0.0 ) ).xyz ); }`,
    rough: 'float roughnessFactor = clamp( max( tb.b, gDull ), .05, 1.0 );', metal: 'float metalnessFactor = glass * .35;' }); M.arr.onBeforeCompile = fixColor(M.arr.onBeforeCompile);
  M.sign = patch(std({ map: sign, roughness: .55 }), { key: 'sign', color: '/*KEEPMAP*/ gEmit = sampledDiffuseColor.rgb * uNight * .36;' });
  const lettering = boards => { const m = patch(std({ map: boards, alphaTest: .4, alphaToCoverage: true, roughness: .55 }), { key: 'board', vpars: 'attribute vec4 rm; varying float vGw;', vert: 'vGw = rm.w;', fpars: 'varying float vGw;', color: '/*KEEPMAP*/ diffuseColor.rgb *= vColor.rgb; gEmit = diffuseColor.rgb * vGw * ( .08 + uNight * 2.6 );' }); m.onBeforeCompile = fixColor(m.onBeforeCompile); return [m, new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: boards, alphaTest: .4 })]; };
  [M.board, M.boardDepth] = lettering(boardAtlas()); [M.board2, M.board2Depth] = lettering(boardAtlas(1)); // the second sheet stays empty until Lucknow is needed
  const wind = 'vec3 ip = vec3( 0.0 );\n#ifdef USE_INSTANCING\n ip = instanceMatrix[ 3 ].xyz;\n#endif\n float ph = uTime * 1.5 + ip.x * .4 + ip.z * .3 + position.y * .5; transformed.xz += rm.w * vec2( sin( ph ) + .4 * sin( ph * 2.7 + position.x * 3.0 ), cos( ph * .8 + position.z ) ) * .07;';
  const cardCol = '/*KEEPMAP*/ diffuseColor.rgb *= mix( vec3( 1.0 ), vICol, vPaint );';
  M.leaf = patch(std({ map: card, alphaTest: .42, alphaToCoverage: true, side: THREE.DoubleSide, roughness: .72 }), { key: 'leaf', leaf: true, uniforms: { uLeafN: { value: leafs.nrm } }, vpars: 'attribute vec4 rm; attribute vec3 iCol; varying vec3 vICol; varying float vPaint;', vert: 'vICol = iCol; vPaint = rm.z - 2.0 * floor( rm.z * .5 );' + wind, fpars: 'uniform sampler2D uLeafN; varying vec3 vICol; varying float vPaint;', color: cardCol + ' if ( vMapUv.y < .5 ) { gLeaf = 1.0; diffuseColor.a *= smoothstep( 1.0, 3.2, length( vWPos - cameraPosition ) ); }' /* leaves right before the camera thin out, or every tree at the roadside would darken one side of the screen for a moment */,
    normal: `if ( gLeaf > .5 ) { vec2 ln = texture2D( uLeafN, vec2( vMapUv.x, vMapUv.y * 2.0 ) ).rg * 2.0 - 1.0; vec3 e0 = dFdx( -vViewPosition ), e1 = dFdy( -vViewPosition ), Nf = normalize( cross( e0, e1 ) ); vec2 u0 = dFdx( vMapUv ), u1 = dFdy( vMapUv ); vec3 c1 = cross( e1, Nf ), c0 = cross( Nf, e0 ), lT = c1 * u0.x + c0 * u1.x, lB = c1 * u0.y + c0 * u1.y; float ls = inversesqrt( max( max( dot( lT, lT ), dot( lB, lB ) ), 1e-12 ) ); vec3 Nl = normalize( Nf * sqrt( max( .05, 1.0 - dot( ln, ln ) ) ) + ( lT * ln.x - lB * ln.y ) * ls ); vec3 cN = normalize( vNormal ); Nl -= cN * min( 0.0, dot( Nl, cN ) ); normal = normalize( cN + Nl * .9 ); } else normal = normalize( vNormal ) * faceDirection;` });
  /* road paint and the soft shadows are laid on the road before any vehicle is drawn (order 1, then 2, vehicles 3), so neither covers the bottom of a tyre */ M.mark = patch(std({ blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: .8 }), { key: 'mark', color: 'float wn1 = texture2D( uNoise, vWPos.xz * .23 ).r; float wn2 = texture2D( uNoise, vWPos.zx * .9 ).g; diffuseColor.a *= smoothstep( .3, .62, wn1 * .7 + wn2 * .45 ) * .8;' });
  M.leafDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: card, alphaTest: .42, side: THREE.DoubleSide });
  M.water = patch(new THREE.MeshStandardMaterial({ color: '#4d5d4c', roughness: .13, metalness: .1 }), { key: 'water', fpars: 'vec2 wv( vec2 p ) { return texture2D( uNoise, p ).rg - .5; }', normal: 'vec2 wq = vWPos.xz * .035; vec2 wd = wv( wq + uTime * vec2( .008, .003 ) ) + wv( wq * 3.1 - uTime * vec2( .011, -.006 ) ) * .7; float wf = 1.0 / ( 1.0 + length( vWPos - cameraPosition ) * .012 ); normal = normalize( ( viewMatrix * vec4( normalize( vec3( wd.x * .34 * wf, 1.0, wd.y * .34 * wf ) ), 0.0 ) ).xyz );' });
  M.basic = new THREE.MeshBasicMaterial({ vertexColors: true });
  return M;
}
// vertexColors already multiplies vColor in <color_fragment>; our own colour code handles it instead.
function fixColor(f) { return sh => { f(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', ''); }; }
