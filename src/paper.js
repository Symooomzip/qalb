import * as THREE from "three";

// ECG paper in its true proportions: 25 mm for a second, 10 mm for a millivolt, a thick line every 5 mm.
export function makePaper(ecg) {
  const group = new THREE.Group(), N = ecg.microvolts.length, seconds = N / ecg.fs;
  const u = { shift: { value: 0 }, mm: { value: .08 }, pen: { value: 0 }, born: { value: -1e3 }, paper: { value: new THREE.Color("#f7c8cd") }, line: { value: new THREE.Color("#e98391") }, ink: { value: new THREE.Color("#4a0718") } };
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), new THREE.ShaderMaterial({ uniforms: u,
    vertexShader: `varying vec2 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.); vP = w.xy; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`varying vec2 vP; uniform float shift, mm; uniform vec3 paper, line;
      float rule(vec2 p, float half_) { vec2 w = fwidth(p), d = abs(fract(p + .5) - .5); vec2 k = 1. - smoothstep(vec2(half_), vec2(half_) + w * 1.3, d); return max(k.x, k.y); }
      void main() { vec2 p = vec2(vP.x + shift, vP.y) / mm;
        float thin = rule(p, .03) * .42, thick = rule(p / 5., .014) * .72;
        gl_FragColor = vec4(mix(paper, line, max(thin, thick)), 1.);
        #include <colorspace_fragment>
      }` }));
  group.add(sheet);

  // the line: a ribbon for the whole recording, shown only up to the pen
  const pos = new Float32Array((N + 1) * 6), dir = new Float32Array((N + 1) * 4), idx = [];
  const pt = (i) => [i / ecg.fs * 25, ecg.microvolts[((i % N) + N) % N] / 100];
  for (let i = 0; i <= N; i++) {
    const [x, y] = pt(i), [x0, y0] = pt(i - 1), [x1, y1] = pt(i + 1);
    let ax = y0 - y, ay = x - x0, bx = y - y1, by = x1 - x; const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by); ax /= la; ay /= la; bx /= lb; by /= lb;
    let mx = ax + bx, my = ay + by; const l = Math.hypot(mx, my) || 1; mx /= l; my /= l; const k = Math.min(1.8, 1 / Math.max(.2, mx * ax + my * ay));
    for (const s of [1, -1]) { const j = i * 2 + (s < 0); pos.set([x, y, 0], j * 3); dir.set([mx * k * s, my * k * s], j * 2); }
    if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("dir", new THREE.BufferAttribute(dir, 2)); g.setIndex(idx);
  const inkMat = new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide,
    vertexShader: `attribute vec2 dir; uniform float mm; varying float vX; void main() { vec4 w = modelMatrix * vec4(position, 1.); w.xy += dir * mm * .3; vX = w.x; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 ink; uniform float pen, born; varying float vX; void main() { if (vX > pen || vX < born) discard; gl_FragColor = vec4(ink, 1.); \n#include <colorspace_fragment>\n }` });
  const copies = [0, 1, 2].map(() => { const m = new THREE.Mesh(g, inkMat); m.frustumCulled = false; m.renderOrder = 1; group.add(m); return m; });

  const nib = new THREE.Group(); nib.renderOrder = 3;
  nib.add(new THREE.Mesh(new THREE.CircleGeometry(1.15, 32), new THREE.MeshBasicMaterial({ color: "#4a0718" })), new THREE.Mesh(new THREE.CircleGeometry(.72, 32), new THREE.MeshBasicMaterial({ color: "#fff04a" })));
  nib.children[1].position.z = .02; group.add(nib);

  const value = (t) => { const x = (((t * ecg.fs) % N) + N) % N, i = Math.floor(x), f = x - i; return (ecg.microvolts[i] * (1 - f) + ecg.microvolts[(i + 1) % N] * f) / 100; };
  return { group, uniforms: u, nib,
    // total: seconds since the start, never wrapped, so that the paper slides without a jump
    // drawn: seconds of line already on the paper
    update(total, drawn, { mm, pen, y }) {
      const t = total % seconds, sec = 25 * mm; u.mm.value = mm; u.pen.value = pen; u.born.value = pen - drawn * sec; u.shift.value = (total * sec) % (5 * mm * 200) - pen;
      copies.forEach((m, i) => { m.scale.setScalar(mm); m.position.set(pen - (t + i * seconds) * sec, y, .02); });
      nib.scale.setScalar(mm); nib.position.set(pen, y + value(t) * mm, .05);
    } };
}
