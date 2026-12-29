// The look of the world: Poly Haven's scanned materials, lit and coloured like the paintings.
//
// glTF carries no procedural materials and no Freestyle ink, only material names
// (M_Plaster_Sandstone, M_Rock, …). Each name gets a shader here, built from:
//
//   surface     a Poly Haven CC0 material (3d/tools/fetch_polyhaven.py, world_textures.py):
//               diffuse, and a second texture holding the normal's x, y and the roughness.
//               Walls and rocks take it from three sides in world space (no UVs needed); the
//               ground from above, at two scales and blended with a second material, so no
//               tile repeats visibly; the scanned boulder through its own UVs
//   colour      the photograph's detail, the paintings' palette: the diffuse is divided by its
//               own average and laid over a colour measured from the illustrations (cream
//               sandstone, ochre sand, mauve-grey ranges), with its own hue mostly taken out.
//               This is what keeps it from looking like a game: no moss green, no orange cast
//   light       the normal map bends the surface under a warm key and a cool sky-shade in two
//               soft bands, the way the character is cel-shaded, so relief reads as drawn
//               light and shade. Roughness gives a small soft sheen (planks, iron), no more.
//               One static shadow map, a contact shade where the building meets the ground,
//               the lantern's pool
//   rock        rocky ground and the ranges are layered: strata lines and tone steps follow
//               height, drawn in the shader, anti-aliased, fading with distance
//   distance    haze that cools and pales with distance and warms toward the sun, so each
//               range sits behind the last
import * as THREE from "three";
import { media } from "../lib/media.js";

const NOISE = /* glsl */ `
float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x){
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++){ s += a * vnoise(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
`;

const VERT = /* glsl */ `
uniform float uTime;
varying vec3 vW;
varying vec3 vN;
varying vec4 vC;
varying vec2 vUv;
void main(){
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
    m = modelMatrix * instanceMatrix;
  #endif
  vec4 w = m * vec4(position, 1.0);
  vUv = uv;
  #ifdef WIND
    // plants lean with a slow gust and shiver on top of it; the base stays planted
    float h = max(position.y, 0.0) * length(m[1].xyz);
    float gust = sin(uTime * 0.7 + w.x * 0.05 + w.z * 0.04) * 0.6 + sin(uTime * 2.3 + w.x * 0.9 + w.z * 0.7) * 0.4;
    w.x += gust * h * h * WIND;
    w.z += gust * h * h * WIND * 0.6;
  #endif
  vW = w.xyz;
  vec3 s = vec3(dot(m[0].xyz, m[0].xyz), dot(m[1].xyz, m[1].xyz), dot(m[2].xyz, m[2].xyz));
  vN = normalize(mat3(m) * (normal / s));
  #ifdef USE_COLOR
    vC = vec4(color.rgb, 1.0);
  #else
    vC = vec4(0.0);
  #endif
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const FRAG = /* glsl */ `
precision highp float;
uniform vec3 uKey, uSunDir, uSunCol, uSkyCol, uBounceCol, uHaze, uHazeFar, uHazeSun, uLantern, uA, uB, uC, uMean, uMean2, uBed, uPath;
uniform float uHazeDist, uScale, uLanternI, uTime, uGroundY, uShadowTexel, uChroma, uBump, uSpec, uTile, uTile2, uSoft, uSoft2, uLens;
uniform vec2 uShadowR;
uniform vec3 uFill;
uniform sampler2D uShadow, uShadow2, tD, tN, tD2, tN2;
uniform mat4 uShadowM, uShadowM2;
uniform float uShadowTexel2;
varying vec3 vW;
varying vec3 vN;
varying vec4 vC;
varying vec2 vUv;
${NOISE}
float luma(vec3 c){ return dot(c, vec3(0.3, 0.55, 0.15)); }
// Dust in the air: a first veil that gathers within a few hundred metres and lies thickest near
// the ground, then a slow deepening all the way to the far ranges.
float fogAt(float dist, float y){
  float low = mix(1.5, 0.55, smoothstep(0.0, 420.0, y));
  return 1.0 - exp(-(dist / uHazeDist + 0.3 * low * (1.0 - exp(-dist / 320.0))));
}
// Soft sunlight: sixteen taps on a fixed spiral about 40 cm across on the ground, whatever the
// map's size (a penumbra the width of a hand's span; no per-pixel jitter, which reads as dirt).
float shadowIn(sampler2D map, vec4 sc, float texel, float rTexels, float ndl){
  float bias = 0.0016 + 0.005 * (1.0 - ndl);
  float s = 0.0;
  for (int i = 0; i < 16; i++){
    float a = float(i) * 2.39996;
    vec2 o = vec2(cos(a), sin(a)) * sqrt((float(i) + 0.5) / 16.0) * texel * rTexels;
    s += texture2D(map, sc.xy + o).r + bias < sc.z ? 0.0 : 1.0;
  }
  return smoothstep(0.0, 1.0, s / 16.0);
}
float shadowAt(vec3 w, float ndl){
  vec4 sc = uShadowM * vec4(w, 1.0);
  if (sc.x > 0.01 && sc.x < 0.99 && sc.y > 0.01 && sc.y < 0.99 && sc.z < 1.0) return shadowIn(uShadow, sc, uShadowTexel, uShadowR.x, ndl);
  sc = uShadowM2 * vec4(w, 1.0);
  if (sc.x > 0.01 && sc.x < 0.99 && sc.y > 0.01 && sc.y < 0.99 && sc.z < 1.0) {
    float edge = min(min(sc.x, 1.0 - sc.x), min(sc.y, 1.0 - sc.y));
    return mix(1.0, shadowIn(uShadow2, sc, uShadowTexel2, uShadowR.y, ndl), smoothstep(0.01, 0.08, edge));
  }
  return 1.0;
}
// the photograph's detail on the paintings' colour: diffuse over its own average, hue mostly out
// It thins with distance: far things are painted in fewer, flatter strokes.
vec3 detail(vec3 d, vec3 mean, float dist){
  vec3 rel = d / mean;
  rel = mix(vec3(luma(rel)), rel, uChroma);
  return mix(vec3(1.0), rel, mix(0.85, 0.45, smoothstep(40.0, 260.0, dist)));
}
void main(){
  #ifdef FOLIAGE
    // dry grass and scrub on cards; the cut edge is smooth (alpha to coverage where multisampled)
    vec4 t = texture2D(tD, vUv);
    float a = t.a;
    #ifdef A2C
      a = clamp((a - 0.42) / max(fwidth(a), 0.0001) + 0.5, 0.0, 1.0);   // one pixel of soft edge at any distance
      if (a < 0.01) discard;
    #else
      if (a < 0.5) discard;
      a = 1.0;
    #endif
    // the same light as the ground it grows from: the key where the sun reaches it (plants are
    // half translucent, so never the full band), the same shade and fill where it does not
    float fl = shadowAt(vW, 0.6);
    vec3 tint = mix(vec3(luma(t.rgb)), t.rgb, 0.62) * vec3(0.96, 0.9, 0.78);
    vec3 fshade = mix(uBounceCol, uSkyCol, 0.75) + vec3(0.2, 0.175, 0.14) * 0.6;
    vec3 fcol = tint * mix(fshade, uSunCol, 0.62 * fl) * (0.85 + 0.15 * vUv.y);
    vec3 fV = vW - cameraPosition;
    float fd = length(fV);
    float ff = fogAt(fd, vW.y);
    fcol = mix(fcol, mix(uHaze, uHazeFar, smoothstep(0.3, 0.9, ff)), ff);
    gl_FragColor = vec4(fcol, a);
    return;
  #endif
  vec3 N = normalize(vN);
  #ifdef FACET
    // rocks are cut in planes: light the face, not the rounded normal
    vec3 fn = normalize(cross(dFdx(vW), dFdy(vW)));
    N = normalize(mix(N, fn, FACET));
  #endif
  if (!gl_FrontFacing) N = -N;
  vec3 V = vW - cameraPosition;
  float dist = length(V);
  // how far it LOOKS: the opening shot is through a long lens, which brings ground 200 m off as
  // close as 60 m through the approach's. Detail, relief and drawn lines follow that, not metres.
  float look = dist * uLens;
  float lines = 0.0;    // ink drawn by the surface itself (strata), 0…1
  float rough = 0.85;
  vec3 base;
  vec3 Nd = N;          // the normal with the material's relief
  #if defined(GROUND)
    // sand and rock, each seen at two scales (the second turned), mixed by the terrain's mask
    // through the rock's own brightness so stones break the sand rather than fade into it
    vec2 p = vW.xz;
    vec2 q = mat2(0.819, -0.574, 0.574, 0.819) * p;
    float farMix = 0.25 + 0.6 * smoothstep(14.0, 90.0, look);
    vec3 sD = mix(texture2D(tD, p / uTile, uSoft2).rgb, texture2D(tD, q / (uTile * 6.1), uSoft2).rgb, farMix);
    vec3 rD = mix(texture2D(tD2, p / uTile2, uSoft2).rgb, texture2D(tD2, q / (uTile2 * 5.3), uSoft2).rgb, farMix);
    vec3 sN = texture2D(tN, p / uTile).rgb, rN = texture2D(tN2, p / uTile2).rgb;
    float slope = 1.0 - N.y;
    float rocky = clamp(max(smoothstep(0.28, 0.78, vC.b), smoothstep(0.24, 0.44, slope)) - vC.g * 1.5, 0.0, 1.0);
    float rw = clamp(rocky * 1.2 + (luma(rD / uMean2) - 1.0) * 0.55 * rocky * (1.0 - rocky) * 4.0, 0.0, 1.0);
    float big = fbm(vW * 0.012);
    vec3 sandCol = mix(uA, uB, smoothstep(0.3, 0.7, big));
    // the riverbed: pale, with a darker damp margin so it reads from far off
    float bedM = smoothstep(0.35, 0.7, vC.r);
    sandCol = mix(sandCol, uBed, bedM);
    // wind ripples on open sand: long low ridges across the wind, near the lens only
    float rip = sin(dot(p, vec2(0.83, 0.56)) * 5.2 + fbm(vW * 0.21) * 7.0);
    sandCol *= 1.0 - 0.1 * smoothstep(0.3, 0.42, vC.r) * (1.0 - smoothstep(0.42, 0.6, vC.r));
    sandCol = mix(sandCol, uPath, min(1.0, vC.g * 1.2));       // the trodden path
    // rocky ground is layered: beds of stone, each its own tone, a drawn line where one ends
    float bed = vW.y * 0.9 + fbm(vW * 0.09) * 2.6;
    float tone = hash(vec3(floor(bed), 3.0, 7.0));
    vec3 rockCol = mix(uC, uC * 1.16 + 0.02, mix(0.5, tone, 1.0 - smoothstep(40.0, 150.0, look)));
    base = mix(sandCol * detail(sD, uMean, look), rockCol * detail(rD, uMean2, look), rw);
    float aa = fwidth(bed);
    lines = (1.0 - smoothstep(aa * 0.8, aa * 2.2 + 0.03, abs(fract(bed + 0.5) - 0.5))) * rw * (1.0 - smoothstep(35.0, 130.0, look)) * 0.6;
    vec2 tn = mix(sN.xy, rN.xy, rw) * 2.0 - 1.0;
    float nearF = 1.0 - smoothstep(40.0, 200.0, look);
    Nd = normalize(N + uBump * nearF * vec3(tn.x, 0.0, -tn.y) + vec3(0.83, 0.0, 0.56) * rip * 0.06 * (1.0 - rw) * (1.0 - smoothstep(12.0, 70.0, look)));
    rough = mix(sN.b, rN.b, rw);
  #elif defined(MOUNTAIN)
    // ranges: the mesh is sculpted (ridges, spurs, valleys, cliff bands). Steep faces are bare
    // darker rock, gentle ones carry pale dust; valleys (the exported cavity) lie in shade.
    vec2 p = vW.xz;
    vec3 rD = mix(texture2D(tD, p / 310.0).rgb, texture2D(tD, p.yx / 1300.0).rgb, 0.5);
    float steep = smoothstep(0.25, 0.62, 1.0 - N.y);
    base = mix(uB, uA, steep) * detail(rD, uMean, 90.0);
    base *= mix(0.7, 1.08, smoothstep(0.2, 0.75, vC.r));
    vec2 tn = texture2D(tN, p / 310.0).rg * 2.0 - 1.0;
    Nd = normalize(N + uBump * vec3(tn.x, 0.0, -tn.y));
  #elif defined(FLAT)
    base = uA * (0.92 + 0.16 * vnoise(vW * uScale));
  #else
    vec3 d; vec3 nr;
    #if defined(UVMAP)
      // the scanned boulder: its own UVs; the tangent frame comes from screen-space derivatives
      d = texture2D(tD, vUv, uSoft).rgb; nr = texture2D(tN, vUv).rgb;
      vec2 tn = nr.xy * 2.0 - 1.0;
      vec3 dp1 = dFdx(vW), dp2 = dFdy(vW); vec2 du1 = dFdx(vUv), du2 = dFdy(vUv);
      vec3 dp2p = cross(dp2, N), dp1p = cross(N, dp1);
      vec3 T = dp2p * du1.x + dp1p * du2.x, B = dp2p * du1.y + dp1p * du2.y;
      float inv = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-12));
      Nd = normalize(N + uBump * (T * inv * tn.x + B * inv * tn.y));
    #elif defined(PLANAR)
      // the door: planks run up it, mapped flat across its face
      vec2 u = vec2(vW.x, vW.y) / uTile;
      d = texture2D(tD, u, uSoft).rgb; nr = texture2D(tN, u).rgb;
      vec2 tn = nr.xy * 2.0 - 1.0;
      Nd = normalize(N + uBump * (cross(vec3(0.0, 1.0, 0.0), N) * tn.x + vec3(0.0, 1.0, 0.0) * tn.y));
    #else
      // from three sides, weighted by which way the surface faces
      vec3 w = pow(abs(N), vec3(4.0)); w /= (w.x + w.y + w.z);
      vec2 ux = vW.zy / uTile, uy = vW.xz / uTile, uz = vW.xy / uTile;
      d = texture2D(tD, ux, uSoft).rgb * w.x + texture2D(tD, uy, uSoft).rgb * w.y + texture2D(tD, uz, uSoft).rgb * w.z;
      vec3 nx = texture2D(tN, ux).rgb, ny = texture2D(tN, uy).rgb, nz = texture2D(tN, uz).rgb;
      nr = nx * w.x + ny * w.y + nz * w.z;
      vec2 tx = nx.xy * 2.0 - 1.0, ty = ny.xy * 2.0 - 1.0, tz = nz.xy * 2.0 - 1.0;
      Nd = normalize(N + uBump * (vec3(0.0, tx.y, tx.x) * w.x + vec3(ty.x, 0.0, ty.y) * w.y + vec3(tz.x, tz.y, 0.0) * w.z));
    #endif
    rough = nr.b;
    // the palette: two close tones in large soft patches, with darker weathering
    float patchy = fbm(vW * uScale);
    float stain = fbm(vW * uScale * 0.31 + 11.0);
    base = mix(uA, uB, smoothstep(0.42, 0.58, patchy));
    base = mix(base, uC, smoothstep(0.55, 0.8, stain) * 0.35);
    #ifdef FACET
      base *= 0.92 + 0.16 * hash(floor(N * 2.6 + 0.5) + 3.0);   // a boulder's faces differ a little, as cut stone does
    #endif
    #ifdef STRATA
      // thin bedding within each slab, weathered darker in the joints
      float sb = vW.y * 11.0 + fbm(vW * 0.5) * 1.2;
      float saa = fwidth(sb);
      float joint = 1.0 - smoothstep(saa, saa * 2.0 + 0.06, abs(fract(sb) - 0.5));
      base *= (0.94 + 0.12 * hash(vec3(floor(sb), 2.0, 9.0))) * (1.0 - 0.14 * joint * (1.0 - smoothstep(18.0, 70.0, dist)) * smoothstep(0.3, 0.7, 1.0 - abs(N.y)));
    #endif
    base *= detail(d, uMean, look);
  #endif
  #ifdef GLOW
    float flick = 0.9 + 0.1 * sin(uTime * 7.0) * sin(uTime * 2.3);
    gl_FragColor = vec4(uA * 2.2 * flick, 1.0);
    return;
  #endif
  float ndl = dot(Nd, uKey);
  // two soft bands, like the character's cel shading: shade → half-tone → light
  float lit = 0.6 * smoothstep(-0.12, 0.14, ndl) + 0.4 * smoothstep(0.36, 0.62, ndl);
  #ifndef NOSHADOW
    lit *= shadowAt(vW, clamp(dot(N, uKey), 0.0, 1.0));
  #endif
  // shade is the sky's cool from above and the sand's warm bounce from below
  // and a low fill from the side the key does not reach (light off the dust and the far ground),
  // so stone in shade still shows its courses and mouldings
  vec3 shade = mix(uBounceCol, uSkyCol, 0.5 + 0.5 * Nd.y) + vec3(0.2, 0.175, 0.14) * (0.35 + 0.65 * max(dot(Nd, uFill), 0.0));
  #ifdef CONTACT
    // where the building meets the ground it is darker: the corner the sky cannot see into
    float up = vW.y - uGroundY;
    shade *= 0.8 + 0.2 * smoothstep(-0.2, 1.3, up);
    lit *= 0.9 + 0.1 * smoothstep(-0.2, 0.7, up);
  #endif
  vec3 col = base * mix(shade, uSunCol, lit);
  // a small soft sheen where the material is smooth (roughness map): planks, iron, worn stone
  vec3 Hh = normalize(uKey - V / dist);
  col += uSunCol * pow(max(dot(Nd, Hh), 0.0), mix(42.0, 5.0, rough)) * (1.0 - rough) * uSpec * lit;
  col = mix(col, vec3(0.16, 0.105, 0.07), lines * 0.5);
  // the lantern: a small warm pool on whatever is near it
  vec3 L = uLantern - vW;
  float d2 = dot(L, L);
  col += base * vec3(1.0, 0.8, 0.56) * uLanternI * 0.3 * (0.35 + 0.65 * max(dot(N, normalize(L)), 0.0)) / (1.0 + d2 * 0.55);
  // distance: near haze is warm dust, far haze the blue-grey of the furthest range; both warm
  // toward the sun. Each range is a step paler than the one before it.
  float f = fogAt(dist, vW.y);
  vec3 hz = mix(uHaze, uHazeFar, smoothstep(0.3, 0.9, f));
  hz = mix(hz, uHazeSun, pow(max(dot(V / dist, uSunDir), 0.0), 3.0) * 0.75);
  col = mix(col, hz, f);
  gl_FragColor = vec4(col, 1.0);
}
`;

const c = (r, g, b) => new THREE.Color(r, g, b);
// average diffuse colour of each Poly Haven surface (public/media/3d/tex/surfaces.json)
const MEAN = {
  sandstone: c(0.5373, 0.4078, 0.2431),
  terrain: c(0.4039, 0.3137, 0.1804),
  sand: c(0.5725, 0.4353, 0.298),
  planks: c(0.3137, 0.2627, 0.2314),
  metal: c(0.3294, 0.2863, 0.2431),
  boulder: c(0.4431, 0.3608, 0.2902),
};
// set: the Poly Haven surface. tile: metres one copy covers. chroma: how much of the photograph's
// own hue is kept (0 = none). bump: strength of the normal map. spec: strength of the sheen.
const KINDS = {
  M_Plaster_Sandstone: { A: c(0.74, 0.65, 0.5), B: c(0.8, 0.71, 0.55), C: c(0.56, 0.47, 0.35), scale: 0.4, set: "sandstone", tile: 2.3, chroma: 0.25, bump: 1.0, spec: 0.05, defines: { CONTACT: 1 } },
  M_Dome_Weathered: { A: c(0.7, 0.63, 0.5), B: c(0.77, 0.7, 0.56), C: c(0.52, 0.45, 0.36), scale: 0.4, set: "sandstone", tile: 3.1, chroma: 0.18, bump: 0.5, spec: 0.05 },
  M_Stone_Dressed: { A: c(0.77, 0.68, 0.53), B: c(0.82, 0.74, 0.58), C: c(0.58, 0.49, 0.37), scale: 1.1, set: "sandstone", tile: 1.5, chroma: 0.25, bump: 1.1, spec: 0.06, defines: { CONTACT: 1 } },
  M_Stone_Rough: { A: c(0.6, 0.51, 0.39), B: c(0.66, 0.57, 0.44), C: c(0.43, 0.36, 0.28), scale: 1.0, set: "boulder", tile: 2.0, chroma: 0.2, bump: 1.0, spec: 0.04, defines: { CONTACT: 1 } },
  M_Wood_Door: { A: c(0.33, 0.23, 0.15), B: c(0.4, 0.29, 0.19), C: c(0.3, 0.26, 0.22), scale: 1.2, set: "planks", tile: 3.0, chroma: 0.45, bump: 1.3, spec: 0.12, defines: { PLANAR: 1 } },
  M_Iron: { A: c(0.17, 0.155, 0.145), B: c(0.2, 0.18, 0.165), C: c(0.26, 0.18, 0.13), scale: 6, set: "metal", tile: 0.7, chroma: 0.6, bump: 0.9, spec: 0.45 },
  M_Brass_Telescope: { A: c(0.5, 0.39, 0.19), B: c(0.56, 0.44, 0.22), C: c(0.36, 0.29, 0.18), scale: 4, set: "metal", tile: 0.9, chroma: 0.2, bump: 0.5, spec: 0.5 },
  M_Window_Dark: { A: c(0.1, 0.095, 0.095), defines: { FLAT: 1 }, scale: 3 },
  M_Dome_Interior: { A: c(0.07, 0.06, 0.055), defines: { FLAT: 1 }, scale: 3 },
  M_Lantern_Glow: { A: c(1.0, 0.74, 0.4), defines: { GLOW: 1 } },
  M_Rock: { A: c(0.6, 0.51, 0.37), B: c(0.66, 0.56, 0.41), C: c(0.47, 0.39, 0.29), scale: 0.8, set: "boulder", tile: 2.4, chroma: 0.25, bump: 1.1, spec: 0.04, defines: { FACET: "0.55" } },
  M_BoulderScan: { A: c(0.6, 0.51, 0.37), B: c(0.66, 0.56, 0.41), C: c(0.47, 0.39, 0.29), scale: 0.8, set: "boulder", flip: false, chroma: 0.3, bump: 1.25, spec: 0.04, defines: { UVMAP: 1 } },
  // layered sandstone outcrops: the wall's stone, rougher and darker, its beds drawn
  M_Strata: { A: c(0.62, 0.52, 0.38), B: c(0.69, 0.59, 0.44), C: c(0.45, 0.37, 0.27), scale: 0.5, set: "sandstone", tile: 3.4, chroma: 0.3, bump: 1.3, spec: 0.04, defines: { FACET: "0.9", STRATA: 1 } },
  M_Ground: { A: c(0.67, 0.56, 0.39), B: c(0.74, 0.62, 0.44), C: c(0.57, 0.48, 0.35), bed: c(0.82, 0.74, 0.57), path: c(0.75, 0.65, 0.49), set: "sand", set2: "terrain", tile: 3.4, tile2: 6.0, chroma: 0.1, bump: 0.9, soft: 0.1, spec: 0.03, defines: { GROUND: 1 }, vertexColors: true },
  M_Mountains: { A: c(0.44, 0.37, 0.3), B: c(0.62, 0.54, 0.41), set: "terrain", chroma: 0.05, bump: 0.6, spec: 0, defines: { MOUNTAIN: 1, NOSHADOW: 1 }, vertexColors: true },
  M_DryGrass: { A: c(0.72, 0.58, 0.3), defines: { FLAT: 1, WIND: "0.07", NOSHADOW: 1 }, scale: 6, side: THREE.DoubleSide },
  M_Twig: { A: c(0.3, 0.23, 0.17), defines: { FLAT: 1, WIND: "0.035" }, scale: 9 },
  M_ShrubLeaf: { A: c(0.4, 0.42, 0.24), defines: { FLAT: 1, WIND: "0.035" }, scale: 5 },
};

/** Uniforms every surface shares: one object, so a change (time, lantern, shadow) reaches all. */
export function sharedUniforms(meta) {
  const sun = new THREE.Vector3(...meta.sun).normalize();
  return {
    uTime: { value: 0 },
    // The key comes from the sun's side of the sky (the right of every exterior shot), lifted and
    // swung a little toward the lens so the door's face is in its half-light, not in shade:
    // shadows fall to the left, away from the disc, in the opening and at the door alike.
    uKey: { value: new THREE.Vector3(0.8, 0.46, 0.38).normalize() },
    uSunDir: { value: sun },
    // Sunlight that has come through dust: soft gold, never white or orange. Shade is charcoal
    // brown: what the dusty sky and the ground give back is dim and warm-grey, not blue.
    uSunCol: { value: c(1.12, 0.99, 0.76) },
    uSkyCol: { value: c(0.47, 0.44, 0.4) },
    uBounceCol: { value: c(0.43, 0.37, 0.29) },
    uFill: { value: new THREE.Vector3(-0.62, 0.28, -0.4).normalize() },
    uLens: { value: 1 },
    uShadowR: { value: new THREE.Vector2(8, 3) },
    uHaze: { value: c(0.63, 0.56, 0.42) }, // dust near the lens: ochre
    uHazeFar: { value: c(0.6, 0.56, 0.47) }, // the far air: paler, greyer gold
    uHazeSun: { value: c(0.88, 0.76, 0.5) },
    uHazeDist: { value: 3600 },
    uLantern: { value: new THREE.Vector3(...meta.lantern) },
    uLanternI: { value: 0.9 },
    uGroundY: { value: meta.plateau },
    uShadow: { value: null },
    uShadowM: { value: new THREE.Matrix4() },
    uShadowTexel: { value: 1 / 2048 },
    uShadow2: { value: null },
    uShadowM2: { value: new THREE.Matrix4() },
    uShadowTexel2: { value: 1 / 2048 },
    uSoft: { value: 0.0 }, // mip bias (none: sharp at every distance; softness is the grade's job)
  };
}

/** `res` is "2k" (the wide film) or "1k" (phones). */
export function makeMaterials(shared, res = "2k", manager) {
  const cache = new Map();
  const textures = new Map();
  const loader = new THREE.TextureLoader(manager);
  let aniso = 4;
  const tex = (file, { flip = true, clampEdge = false } = {}) => {
    const key = `${file}:${flip}`;
    if (!textures.has(key)) {
      const t = loader.load(media.world3d(`tex/${file}.webp`));
      t.colorSpace = THREE.NoColorSpace; // display colours, like everything here
      t.wrapS = t.wrapT = clampEdge ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
      t.flipY = flip;
      t.anisotropy = aniso;
      textures.set(key, t);
    }
    return textures.get(key);
  };
  const neutral = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
  neutral.needsUpdate = true;
  const build = (key, k, extra = {}) =>
    new THREE.ShaderMaterial({
      name: key,
      vertexShader: VERT,
      fragmentShader: FRAG,
      defines: { ...(k.defines ?? {}), ...(extra.defines ?? {}) },
      uniforms: {
        ...shared,
        uA: { value: k.A ?? c(1, 1, 1) },
        uB: { value: k.B ?? k.A ?? c(1, 1, 1) },
        uC: { value: k.C ?? k.A ?? c(1, 1, 1) },
        uScale: { value: k.scale ?? 1 },
        tD: { value: extra.map ?? (k.set ? tex(`${k.set}_d_${res}`, { flip: k.flip ?? true }) : neutral) },
        tN: { value: k.set ? tex(`${k.set}_n_${res}`, { flip: k.flip ?? true }) : neutral },
        tD2: { value: k.set2 ? tex(`${k.set2}_d_${res}`) : neutral },
        tN2: { value: k.set2 ? tex(`${k.set2}_n_${res}`) : neutral },
        uMean: { value: MEAN[k.set] ?? c(0.5, 0.5, 0.5) },
        uMean2: { value: MEAN[k.set2] ?? c(0.5, 0.5, 0.5) },
        uTile: { value: k.tile ?? 1 },
        uTile2: { value: k.tile2 ?? 1 },
        uChroma: { value: k.chroma ?? 0 },
        uBump: { value: k.bump ?? 0 },
        uSpec: { value: k.spec ?? 0 },
        uSoft2: { value: k.soft ?? 0.6 },
        uBed: { value: k.bed ?? c(0.9, 0.8, 0.64) },
        uPath: { value: k.path ?? c(0.8, 0.7, 0.54) },
      },
      vertexColors: !!k.vertexColors,
      side: k.side ?? THREE.FrontSide,
      ...(extra.props ?? {}),
    });
  return {
    get(name) {
      const key = name.replace(/\.\d+$/, "");
      if (!cache.has(key)) cache.set(key, build(key, KINDS[key] ?? KINDS.M_Stone_Rough));
      return cache.get(key);
    },
    /** Dry grass and scrub on cards. With multisampling the cut edge is alpha-to-coverage (smooth). */
    foliage(a2c) {
      const key = `foliage:${a2c}`;
      if (!cache.has(key)) {
        const map = tex(res === "1k" ? "foliage_1k" : "foliage", { clampEdge: true });
        cache.set(key, build("Foliage", {}, { map, defines: { FOLIAGE: 1, WIND: "0.045", ...(a2c ? { A2C: 1 } : {}) }, props: { side: THREE.DoubleSide, alphaToCoverage: !!a2c } }));
      }
      return cache.get(key);
    },
    setAnisotropy(n) {
      aniso = n;
      for (const t of textures.values()) {
        if (t.anisotropy === n) continue;
        t.anisotropy = n;
        if (t.image) t.needsUpdate = true; // (one still loading takes the new value when it arrives)
      }
    },
    sky: () => tex("sky", { clampEdge: false }),
    /** A texture of public/media/3d/tex by file name, shared with whatever else uses it. */
    raw: (file) => tex(file),
    /** For tests and tools: every texture asked for, and whether its picture has arrived. */
    list: () => [...textures.entries()].map(([name, t]) => ({ name, loaded: !!t.image, width: t.image?.width ?? 0, version: t.version })),
    dispose() {
      for (const m of cache.values()) m.dispose();
      for (const t of textures.values()) t.dispose();
      neutral.dispose();
      cache.clear();
      textures.clear();
    },
  };
}

// ── sky: the desert painting's own sky. Its large gradient is rebuilt here (blue-grey above a
// warm horizon, glowing toward the 3D sun) and the painting's clouds and brush grain are laid
// over it, wrapped round the horizon in mirrored copies and drifting. ──
export function makeSky(shared, skyTex) {
  skyTex.wrapS = THREE.MirroredRepeatWrapping;
  skyTex.wrapT = THREE.MirroredRepeatWrapping;
  return new THREE.ShaderMaterial({
    name: "Sky",
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    uniforms: { uTime: shared.uTime, uSunDir: shared.uSunDir, tSky: { value: skyTex } },
    vertexShader: /* glsl */ `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime; uniform vec3 uSunDir; uniform sampler2D tSky; varying vec3 vD;
      void main(){
        vec3 d = normalize(vD);
        float e = asin(clamp(d.y, -1.0, 1.0));                 // elevation
        float h = clamp(d.y, 0.0, 1.0);
        // a sky full of dust: dark warm grey overhead, ochre lower down, pale gold at the horizon
        vec3 zen = vec3(0.44, 0.41, 0.33), mid = vec3(0.56, 0.5, 0.37), hor = vec3(0.74, 0.65, 0.46);
        vec3 col = mix(hor, mid, smoothstep(0.0, 0.07, h));
        col = mix(col, zen, smoothstep(0.05, 0.75, h));
        float s = max(dot(d, uSunDir), 0.0);
        // the sun's light spread wide by the dust it shines through
        col = mix(col, vec3(0.9, 0.78, 0.5), (pow(s, 5.0) * 0.3 + pow(s, 40.0) * 0.35) * (1.0 - smoothstep(0.0, 0.6, h) * 0.5));
        float az = atan(d.x, -d.z) - atan(uSunDir.x, -uSunDir.z);
        // (the texture is four times as wide as it is high: 0.36 rad of sky up it, 1.44 along it,
        // so nothing is stretched; above that it carries on in mirrored copies)
        vec2 uv = vec2(az / 1.44 + 0.37 + uTime * 0.0016, max(e, 0.0) / 0.36);
        vec3 paint = pow(clamp(texture2D(tSky, uv).rgb * 2.0, 0.7, 1.6), vec3(1.1));
        paint = mix(vec3(dot(paint, vec3(0.3, 0.55, 0.15))), paint, 0.45);      // the clouds' shape, not their blue
        col *= mix(vec3(1.0), paint, smoothstep(-0.01, 0.02, d.y));
        // the disc itself: soft-edged and dim, a coin behind the haze rather than a lamp
        float disc = smoothstep(0.99975, 0.99992, dot(d, uSunDir));
        col = mix(col, vec3(0.97, 0.87, 0.62), disc * 0.8);
        if (d.y < 0.0) col = mix(vec3(0.66, 0.57, 0.4), hor, 0.5);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

// ── the plate: contact shade and ink from the scene's depth, paper, then on to anti-aliasing ──
export function makePost() {
  return new THREE.ShaderMaterial({
    name: "Plate",
    depthTest: false,
    depthWrite: false,
    defines: {},
    uniforms: {
      tColor: { value: null },
      tDepth: { value: null },
      uRes: { value: new THREE.Vector2(1, 1) },
      uNear: { value: 0.2 },
      uFar: { value: 12000 },
      uInk: { value: 1 },
      uInkPx: { value: 1.25 },
      uAO: { value: 1 },
      uGrade: { value: 1 },
      uProj: { value: 1000 }, // pixels per metre at one metre: scales the contact shade's reach with depth
      uFade: { value: 1 },
      // where the last frame's painting does not cover the stage (the Pocket Cut's notebook), the
      // rest settles to the stage's own ground, so the frame ends as exactly what replaces it
      uPlate: { value: new THREE.Vector4(0, 0, 1, 1) },
      uPlateMix: { value: 0 },
      uGroundA: { value: c(0x19 / 255, 0x1c / 255, 0x15 / 255) }, // pocket.css: the Origins frame's own ground
      uGroundB: { value: c(0x2a / 255, 0x1c / 255, 0x11 / 255) },
    },
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D tColor, tDepth; uniform vec2 uRes; uniform float uNear, uFar, uInk, uInkPx, uFade, uPlateMix, uAO, uProj, uGrade; uniform vec4 uPlate; uniform vec3 uGroundA, uGroundB;
      varying vec2 vUv;
      float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h2(i), h2(i + vec2(1,0)), f.x), mix(h2(i + vec2(0,1)), h2(i + vec2(1,1)), f.x), f.y); }
      float lin(vec2 uv){ float z = texture2D(tDepth, uv).r * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
      void main(){
        // a hand-held pen: the line wanders by about a pixel, slowly along its length
        vec2 wob = (vec2(n2(vUv * uRes / 46.0), n2(vUv * uRes / 46.0 + 31.7)) - 0.5) * 2.0 / uRes;
        vec2 uv = vUv + wob;
        float d = lin(uv);
        // ink: where depth steps (a silhouette) or bends (a crease), measured on two rings of
        // eight so the line has a soft edge of its own rather than a staircase
        float edge = 0.0;
        for (int k = 0; k < 2; k++){
          vec2 px = uInkPx * (k == 0 ? 0.75 : 1.45) / uRes;
          float l = lin(uv - vec2(px.x, 0.0)), r = lin(uv + vec2(px.x, 0.0)), u = lin(uv + vec2(0.0, px.y)), b = lin(uv - vec2(0.0, px.y));
          float dl = lin(uv + vec2(-px.x, px.y) * 0.707), dr = lin(uv + px * 0.707), ul = lin(uv - px * 0.707), ur = lin(uv + vec2(px.x, -px.y) * 0.707);
          // A line belongs where depth BREAKS, not where it merely changes fast: on ground seen at
          // a grazing angle depth runs away steadily, and a test on its change alone hatches every
          // distant slope like a wireframe. Across a true edge the two opposite neighbours disagree
          // (one jumps, one does not); on any plane, however steep, they cancel.
          float bend = max(abs(l + r - 2.0 * d), max(abs(u + b - 2.0 * d), max(abs(dl + ur - 2.0 * d), abs(dr + ul - 2.0 * d)))) / d;
          float silhouette = smoothstep(0.02, 0.07, bend);
          float crease = smoothstep(0.0035, 0.011, bend) * 0.75 * (1.0 - smoothstep(45.0, 160.0, d));   // near the lens only
          edge += 0.5 * max(silhouette, crease);
        }
        edge *= 1.0 - smoothstep(120.0, 1100.0, d) * 0.88;     // far ranges get a whisper of contour
        edge *= step(d, uFar * 0.9);
        vec3 col = texture2D(tColor, vUv).rgb;
        #ifdef SSAO
          // contact shade: a point lying deeper than the middle of its opposite neighbours is in
          // a crease or under something. Measured across a third of a metre and across a metre.
          float dc = lin(vUv);
          float occ = 0.0;
          float spin = h2(vUv * uRes) * 0.7854;
          for (int i = 0; i < 8; i++){
            float a = float(i) * 0.7854 + spin;
            float rad = (i < 4 ? 0.3 : 0.95);
            vec2 o = vec2(cos(a), sin(a)) * rad * uProj / dc / uRes;
            o = clamp(o, -0.06, 0.06);
            float d1 = lin(vUv + o), d2 = lin(vUv - o);
            float hollow = dc - 0.5 * (d1 + d2);
            float fair = 1.0 / (1.0 + abs(d1 - d2) / (rad * 1.5));    // not across a silhouette
            occ += clamp(hollow / (rad * 0.3), 0.0, 1.0) * fair;
          }
          // (near field only: far off, the depth buffer's own steps are larger than any crease, and
          // shading them draws contour lines across every distant slope)
          float ao = 1.0 - uAO * clamp(occ / 8.0 * 2.0, 0.0, 0.55) * (1.0 - smoothstep(55.0, 150.0, dc));
          col *= mix(vec3(0.56, 0.5, 0.45), vec3(1.0), ao);           // charcoal brown, not black
        #endif
        col = mix(col, vec3(0.11, 0.075, 0.05), edge * 0.6 * uInk);
        // the grade (outdoors only; the study's painting is left exactly as painted): a filmic
        // shoulder and toe for contrast, colour pulled a little toward grey, shadows toward
        // charcoal brown and lights toward dusty gold, and the frame's edges let fall
        vec3 g = col;
        g = mix(g, g * g * (3.0 - 2.0 * g), 0.34);
        g = g * 0.97 + 0.018;                         // blacks stay open: detail in shade survives
        float gl = dot(g, vec3(0.3, 0.55, 0.15));
        g = mix(vec3(gl), g, 0.92);
        g *= mix(vec3(1.0, 0.97, 0.92), vec3(1.02, 1.0, 0.95), smoothstep(0.1, 0.75, gl));
        vec2 vv = (vUv - 0.5) * vec2(1.05, 1.0);
        g *= 1.0 - 0.22 * smoothstep(0.45, 1.05, length(vv) * 1.3);
        col = mix(col, g, uGrade);
        // paper: soft wash, fine tooth, short dry-brush drags
        float wash = n2(vUv * uRes / 220.0) * 0.5 + n2(vUv * uRes / 60.0) * 0.5;
        float tooth = n2(vUv * uRes / 2.2);
        float drag = n2(vec2(vUv.x * uRes.x / 34.0 + vUv.y * 9.0, vUv.y * uRes.y / 5.0));
        col *= 1.0 + (wash - 0.5) * 0.06 + (tooth - 0.5) * 0.045 + (drag - 0.5) * 0.04;
        float out_ = 1.0 - step(uPlate.x, vUv.x) * step(vUv.x, uPlate.z) * step(uPlate.y, vUv.y) * step(vUv.y, uPlate.w);
        col = mix(col, mix(uGroundA, uGroundB, smoothstep(0.24, 0.7, 1.0 - vUv.y)), out_ * uPlateMix);
        gl_FragColor = vec4(col * uFade, 1.0);
      }`,
  });
}

// ── anti-aliasing of the finished plate (FXAA, after Lottes): the ink and the card edges are
// made after multisampling, so they are smoothed here, along each edge's own direction ──
export function makeFxaa() {
  return new THREE.ShaderMaterial({
    name: "FXAA",
    depthTest: false,
    depthWrite: false,
    uniforms: { tColor: { value: null }, uRes: { value: new THREE.Vector2(1, 1) } },
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D tColor; uniform vec2 uRes; varying vec2 vUv;
      float luma(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
      void main(){
        vec2 px = 1.0 / uRes;
        vec3 cM = texture2D(tColor, vUv).rgb;
        float lM = luma(cM);
        float lN = luma(texture2D(tColor, vUv + vec2(0.0, px.y)).rgb), lS = luma(texture2D(tColor, vUv - vec2(0.0, px.y)).rgb);
        float lE = luma(texture2D(tColor, vUv + vec2(px.x, 0.0)).rgb), lW = luma(texture2D(tColor, vUv - vec2(px.x, 0.0)).rgb);
        float lMin = min(lM, min(min(lN, lS), min(lE, lW))), lMax = max(lM, max(max(lN, lS), max(lE, lW)));
        float range = lMax - lMin;
        if (range < max(0.03, lMax * 0.1)) { gl_FragColor = vec4(cM, 1.0); return; }
        float lNW = luma(texture2D(tColor, vUv + vec2(-px.x, px.y)).rgb), lNE = luma(texture2D(tColor, vUv + px).rgb);
        float lSW = luma(texture2D(tColor, vUv - px).rgb), lSE = luma(texture2D(tColor, vUv + vec2(px.x, -px.y)).rgb);
        float eH = abs(lNW + lSW - 2.0 * lW) + 2.0 * abs(lN + lS - 2.0 * lM) + abs(lNE + lSE - 2.0 * lE);
        float eV = abs(lNW + lNE - 2.0 * lN) + 2.0 * abs(lW + lE - 2.0 * lM) + abs(lSW + lSE - 2.0 * lS);
        bool horz = eV >= eH;                    // the edge runs horizontally: blend across it, vertically
        float l1 = horz ? lS : lW, l2 = horz ? lN : lE;
        float g1 = l1 - lM, g2 = l2 - lM;
        bool steep1 = abs(g1) >= abs(g2);
        float grad = 0.25 * max(abs(g1), abs(g2));
        float stepLen = horz ? px.y : px.x;
        float lAvg;
        if (steep1) { stepLen = -stepLen; lAvg = 0.5 * (l1 + lM); } else lAvg = 0.5 * (l2 + lM);
        vec2 uv = vUv;
        if (horz) uv.y += stepLen * 0.5; else uv.x += stepLen * 0.5;
        vec2 off = horz ? vec2(px.x, 0.0) : vec2(0.0, px.y);
        vec2 uv1 = uv - off, uv2 = uv + off;
        float e1 = 0.0, e2 = 0.0; bool r1 = false, r2 = false;
        for (int i = 0; i < 8; i++){
          if (!r1) e1 = luma(texture2D(tColor, uv1).rgb) - lAvg;
          if (!r2) e2 = luma(texture2D(tColor, uv2).rgb) - lAvg;
          r1 = abs(e1) >= grad; r2 = abs(e2) >= grad;
          if (r1 && r2) break;
          float q = i < 2 ? 1.0 : (i < 5 ? 2.0 : 4.0);
          if (!r1) uv1 -= off * q;
          if (!r2) uv2 += off * q;
        }
        float dA = horz ? vUv.x - uv1.x : vUv.y - uv1.y, dB = horz ? uv2.x - vUv.x : uv2.y - vUv.y;
        float span = dA + dB;
        bool ok = (((dA < dB) ? e1 : e2) < 0.0) != (lM < lAvg);
        float pxOff = ok ? (0.5 - min(dA, dB) / span) : 0.0;
        // a little sub-pixel softening for single-pixel specks
        float lAll = (2.0 * (lN + lS + lE + lW) + lNW + lNE + lSW + lSE) / 12.0;
        float sub = smoothstep(0.0, 1.0, clamp(abs(lAll - lM) / range, 0.0, 1.0));
        pxOff = max(pxOff, sub * sub * 0.55);
        vec2 f = vUv;
        if (horz) f.y += pxOff * stepLen; else f.x += pxOff * stepLen;
        gl_FragColor = vec4(texture2D(tColor, f).rgb, 1.0);
      }`,
  });
}

// ── dust in the air: motes drifting on the wind in a box that travels with the lens. Each is a
// soft round point, brighter looking toward the sun (dust scatters light forward). ──
export function makeDust(shared) {
  return new THREE.ShaderMaterial({
    name: "Dust",
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    uniforms: { uTime: shared.uTime, uSunDir: shared.uSunDir, uBox: { value: new THREE.Vector3(70, 26, 70) }, uPx: { value: 1 }, uAmount: { value: 1 } },
    vertexShader: /* glsl */ `
      uniform float uTime, uPx; uniform vec3 uBox; attribute float aSeed; varying float vA; varying vec3 vDir;
      void main(){
        // drift with the wind, a slow rise and fall of its own, wrapped so the box follows the lens
        vec3 p = position + vec3(1.6, 0.0, 0.7) * uTime * (0.6 + aSeed) + vec3(0.0, sin(uTime * 0.5 + aSeed * 40.0) * 0.6, 0.0);
        p = mod(p - cameraPosition + uBox * 0.5, uBox) - uBox * 0.5 + cameraPosition;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        float d = -mv.z;
        vDir = normalize(p - cameraPosition);
        vA = smoothstep(0.6, 3.0, d) * (1.0 - smoothstep(22.0, 34.0, d));
        gl_PointSize = clamp(uPx * (0.035 + 0.05 * aSeed) / max(d, 0.1), 1.0, 9.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      precision highp float; uniform vec3 uSunDir; uniform float uAmount; varying float vA; varying vec3 vDir;
      void main(){
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float a = (1.0 - smoothstep(0.2, 1.0, r)) * vA * uAmount;
        float toward = pow(max(dot(vDir, uSunDir), 0.0), 3.0);
        gl_FragColor = vec4(mix(vec3(0.78, 0.68, 0.48), vec3(1.0, 0.9, 0.64), toward), a * (0.16 + 0.4 * toward));
      }`,
  });
}
