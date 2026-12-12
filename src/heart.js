import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";

// The atlas heart is in metres. Here one unit is 5 cm, with the middle of the heart at zero.
const MIDDLE = new THREE.Vector3(.03, .452, -.058), SCALE = 20;
const at = (x, y, z) => new THREE.Vector3(x, y, z).sub(MIDDLE).multiplyScalar(SCALE);

// The long axis of the ventricles, from the valves to the tip.
const BASE = at(.018, .449, -.062), AXIS = new THREE.Vector3(.838, -.361, .408).normalize(), LONG = .09 * SCALE;
const ATRIA = at(0, .456, -.067);
// Where the electricity starts (approximate places, drawn from anatomy books, not measured on this patient).
const SINUS_NODE = at(-.027, .466, -.052);
const FIBRE_ENDS = [[at(.040, .436, -.055), 0], [at(.072, .441, -.063), .012], [at(.070, .423, -.052), .012], [at(.045, .420, -.022), .016]];

// A scar from a heart attack, in the front wall near the tip.
const SCAR = at(.062, .432, -.020);

const COLOURS = { LV: "#e2332d", RV: "#ea4a35", septum: "#e2332d", LA: "#f0745c", RA: "#ee6a58", aorta: "#f04e3a", pulmonary: "#3f63d4", cava: "#3456c4", pveins: "#f0745c", coronary: "#a80f2a", veins: "#2b48ad" };
const MUSCLE = { LA: 0, RA: 0, LV: 1, RV: 1, septum: 1 };           // which wave of electricity goes through it
const HATCH = { LV: 0, RV: 0, septum: 0, LA: 1, RA: 1, aorta: 2, pulmonary: 2, cava: 2, pveins: 2, coronary: 3, veins: 3 };

// One movement for every piece, depending only on the place, so the pieces never come apart.
const move = /* glsl */`
  uniform float tP, tQ, time, fib, scarred; uniform vec3 base, axis, atria, scar; uniform float longSide;
  float dead(vec3 p) { vec3 d = p - scar; return scarred * (1. - smoothstep(.36, .62, length(d) + .05 * sin(p.x * 17.) + .05 * sin(p.y * 13. + p.z * 9.))); }
  float squeeze(float t, float up, float hold, float down) { return smoothstep(0., up, t) * (1. - smoothstep(hold, down, t)); }
  vec3 beat(vec3 p, vec3 n, float late, float tube) {
    vec3 d = p - base; float s = dot(d, axis) / longSide; vec3 side = d - dot(d, axis) * axis;
    float low = smoothstep(-.3, .3, s);
    float v = squeeze(tQ - .035 - late, .2, .27, .5), a = squeeze(tP - .04, .1, .12, .26);
    vec3 q = p; float stuck = dead(p), top = (1. - smoothstep(-.35, .15, s)) * (1. - smoothstep(.7, 1.5, distance(p, atria)));
    q -= side * v * (.2 - stuck * .2) * low;                                                        // the walls come in
    q += axis * longSide * v * .135 * (1. - clamp(s, 0., 1.)) * smoothstep(-1.1, -.1, s);  // the valves go down, the tip stays
    vec3 w = cross(axis, side); q += w * v * .16 * (1. - stuck) * low * (clamp(s, 0., 1.) - .35);       // and it twists, like wringing a cloth
    q += (atria - p) * a * .11 * top;
    // fibrillation: the top never squeezes, it only trembles
    q += n * fib * top * .026 * (sin(p.x * 9. + time * 41.) * sin(p.y * 11. - time * 33.) + .6 * sin(p.z * 14. + time * 57.));
    q += n * tube * .022 * squeeze(tQ - .1, .14, .2, .55);                             // blood pushes the arteries open
    return q;
  }`;

export async function loadHeart() {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync("/heart.glb"); gltf.scene.updateMatrixWorld(true);
  const pieces = []; let verts = 0, idx = 0;
  gltf.scene.traverse((o) => { if (o.isMesh) { const name = (o.name.split("-")[0] || o.parent.name.split("-")[0]); pieces.push([o, name]); verts += o.geometry.attributes.position.count; idx += o.geometry.index.count; } });
  const pos = new Float32Array(verts * 3), nor = new Float32Array(verts * 3), col = new Float32Array(verts * 3), info = new Float32Array(verts * 4), index = new Uint32Array(idx);
  const p = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3(), c = new THREE.Color(); let v = 0, i = 0;
  const late = [0, 0], blocked = new Float32Array(verts * 2), slowest = [0, 0];
  for (const [o, name] of pieces) {
    const g = o.geometry, from = v; nm.getNormalMatrix(o.matrixWorld); c.set(COLOURS[name]);
    for (let k = 0; k < g.attributes.position.count; k++, v++) {
      p.fromBufferAttribute(g.attributes.position, k).applyMatrix4(o.matrixWorld).sub(MIDDLE).multiplyScalar(SCALE).toArray(pos, v * 3);
      n.fromBufferAttribute(g.attributes.normal, k).applyMatrix3(nm).normalize().toArray(nor, v * 3); c.toArray(col, v * 3);
      const kind = MUSCLE[name] ?? 2;
      const t = kind === 0 ? p.distanceTo(SINUS_NODE) : Math.min(...FIBRE_ENDS.map(([q, t0]) => t0 * 14 + p.distanceTo(q)));
      if (kind < 2) late[kind] = Math.max(late[kind], t);
      // the same wave when one of the two big cables is cut: left block starts from the right side only, and the other way round
      const right = p.distanceTo(FIBRE_ENDS[3][0]), left = Math.min(...FIBRE_ENDS.slice(0, 3).map(([q, t0]) => t0 * 14 + p.distanceTo(q)));
      if (kind === 1) { slowest[0] = Math.max(slowest[0], right); slowest[1] = Math.max(slowest[1], left); }
      blocked.set([right, left], v * 2); info.set([kind, t, HATCH[name], name === "aorta" || name === "pulmonary" ? 1 : 0], v * 4);
    }
    for (let k = 0; k < g.index.count; k++) index[i++] = g.index.getX(k) + from;
  }
  // arrival of the electricity, from 0 to 1 of its wave (P for the atria, QRS for the ventricles)
  for (let k = 0; k < verts; k++) info[k * 4 + 1] = Math.min(1.2, info[k * 4 + 1] / late[info[k * 4] === 0 ? 0 : 1]);
  for (let k = 0; k < verts; k++) for (const j of [0, 1]) blocked[k * 2 + j] = Math.min(1.2, blocked[k * 2 + j] / slowest[j]);
  const geo = new THREE.BufferGeometry(); geo.setAttribute("blocked", new THREE.BufferAttribute(blocked, 2));
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  geo.setAttribute("tint", new THREE.BufferAttribute(col, 3)); geo.setAttribute("info", new THREE.BufferAttribute(info, 4)); geo.setIndex(new THREE.BufferAttribute(index, 1));

  const uniforms = { tP: { value: 9 }, tQ: { value: 9 }, time: { value: 0 }, fib: { value: 0 }, scarred: { value: 0 }, close: { value: 1 }, scar: { value: SCAR }, route: { value: new THREE.Vector3(1, 0, 0) }, base: { value: BASE }, axis: { value: AXIS }, atria: { value: ATRIA }, longSide: { value: LONG }, lasts: { value: new THREE.Vector2(.09, .07) }, glow: { value: .12 },
    ink: { value: new THREE.Color("#4a0718") }, spark: { value: new THREE.Color("#fff04a") }, light: { value: new THREE.Vector3(-.55, .75, .65).normalize() } };
  const material = new THREE.ShaderMaterial({ uniforms, side: THREE.DoubleSide, vertexShader: /* glsl */`
      uniform vec2 lasts; uniform vec3 route; attribute vec2 blocked; attribute vec3 tint; attribute vec4 info; varying vec3 vRest, vN, vEye, vTint; varying vec4 vInfo; varying float vDead; ${move}
      void main() {
        vRest = position; vTint = tint; vInfo = info; if (info.x > .5) vInfo.y = dot(route, vec3(info.y, blocked)); vDead = dead(position) * step(.5, info.x) * step(info.x, 1.5); vN = normalize(mat3(modelMatrix) * normal);
        vec4 w = modelMatrix * vec4(beat(position, normal, vInfo.y * lasts.y * .8, info.w), 1.);
        vEye = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
      }`, fragmentShader: /* glsl */`
      uniform vec3 ink, spark, light, base, axis; uniform float tP, tQ, longSide, glow, fib, time; uniform vec2 lasts; varying float vDead;
      varying vec3 vRest, vN, vEye, vTint; varying vec4 vInfo;
      // ink lines: "dark" is the share of the surface they cover
      float lines(float x, float w, float dark) { float d = abs(fract(x) - .5) * 2.; return smoothstep(-w, w, dark - d) * (1. - smoothstep(.5, 1.2, w)) + dark * smoothstep(.5, 1.2, w); }
      void main() {
        vec3 n = normalize(vN), e = normalize(vEye);
        if (!gl_FrontFacing) { gl_FragColor = vec4(ink * .8, 1.); 
          #include <colorspace_fragment>
          return; }
        float lit = dot(n, light) * .5 + .5, edge = dot(n, e);
        float shade = 1. - smoothstep(.18, .86, lit); shade = max(shade, (1. - smoothstep(.12, .5, edge)) * .75);
        float dark = shade * .78, h = 0.;
        if (vInfo.z < .5) {                                   // ventricles: the spiral of the heart muscle
          vec3 d = vRest - base; float s = dot(d, axis); vec3 side = d - s * axis; float r = length(side);
          vec3 u = normalize(cross(axis, vec3(0., 1., 0.))), w = cross(axis, u);
          float a = atan(dot(side, w), dot(side, u)) / 6.2831853, x = a + s * .34;
          float fw = min(fwidth(x), fwidth(fract(a + .5) + s * .34));
          float level = clamp(log2(max(r, .02) / .9) + 5.6, 1., 7.), l0 = floor(level), k = smoothstep(.0, 1., level - l0), n0 = exp2(l0);
          // twice as many lines each time the heart gets twice as wide
          h = mix(lines(x * n0 * 2., fw * n0 * 4., dark), lines(x * n0 * 4., fw * n0 * 8., dark), k);
        } else if (vInfo.z < 1.5) { float x = dot(vRest, vec3(5., 13., 8.)); h = lines(x, fwidth(x) * 2., dark); }
        else if (vInfo.z < 2.5) { float x = dot(vRest, vec3(3., 17., 2.)); h = lines(x, fwidth(x) * 2., dark); }
        else h = step(.55, shade);
        vec3 c = mix(vTint, vTint * vec3(1.12, 1.25, 1.25) + .05, smoothstep(.72, .9, lit) * .6);
        c = mix(c, vec3(.36, .27, .42), smoothstep(.35, .6, vDead) * .9); if (vDead > .35) { float x = dot(vRest, vec3(15., -11., 9.)); h = max(h, lines(x, fwidth(x) * 2., .3 * smoothstep(.35, .5, vDead) + dark * .5)); }
        c = mix(c, ink, h);
        c = mix(c, ink, 1. - smoothstep(.16, .24, edge));
        if (vInfo.x < 1.5) {                                  // the wave of electricity
          float t = vInfo.x < .5 ? tP - vInfo.y * lasts.x : tQ - vInfo.y * lasts.y;
          float g = smoothstep(-.006, .002, t) * exp(-max(t, 0.) / glow) ;
          if (vInfo.x < .5 && fib > 0.) {                     // fibrillation: many small sparks, going everywhere
            vec3 k = vRest * 4.2; float m = sin(k.x + time * 9.) * sin(k.y * 1.3 - time * 7.) + sin(k.z * 1.7 + time * 11.) * sin(k.x * 2.1 - k.y + time * 5.);
            g = fib * smoothstep(.5, .75, m) * (1. - smoothstep(1., 1.3, m) * .6);
          }
          g *= 1. - smoothstep(.2, .6, vDead);
          c = mix(c, spark, clamp(g * 1.25, 0., 1.) * (1. - h * .45));
        }
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }` });
  const mesh = new THREE.Mesh(geo, material); mesh.frustumCulled = false;

  // A flat printed shadow: the same heart pressed onto the paper.
  const shadowUniforms = { ...uniforms, wall: { value: -1.9 }, shade: { value: new THREE.Color("#e58f9b") } };
  const shadow = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: shadowUniforms, transparent: true, depthWrite: false, blending: THREE.MultiplyBlending, premultipliedAlpha: true,
    stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
    vertexShader: /* glsl */`attribute vec4 info; attribute vec2 blocked; uniform vec3 light, route; uniform vec2 lasts; uniform float wall, close; ${move}
      void main() { float late = info.x > .5 ? dot(route, vec3(info.y, blocked)) : info.y; vec4 w = modelMatrix * vec4(beat(position, normal, late * lasts.y * .8, info.w), 1.); vec3 l = normalize(vec3(-.42, .5, 1.)); w.xy -= l.xy * (w.z - wall) / l.z * close; w.z = wall + .01; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 shade; void main() { gl_FragColor = vec4(shade, 1.); \n#include <colorspace_fragment>\n }` }));
  shadow.frustumCulled = false; shadow.renderOrder = 2;
  return { mesh, shadow, uniforms };
}
