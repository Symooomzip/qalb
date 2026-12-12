import * as THREE from "three";
import { T, rtl } from "./i18n.js";
import { loadHeart } from "./heart.js";
import { makePaper } from "./paper.js";
import { HEARTS, NAMES, person, percent } from "./words.js";
import { glyph } from "./strip.js";

const $ = (s) => document.querySelector(s), canvas = $("#stage"), now = $(".now"), calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const WALL = -1.9, STRAIGHT = new THREE.Vector3(1, 0, 0), ROUTES = { lbbb: new THREE.Vector3(0, 1, 0), rbbb: new THREE.Vector3(0, 0, 1) };
const FACE = { normal: -.1, afib: .12, lbbb: -.1, rbbb: -.1, mi: -.32 };                    // which way each heart faces first, to show what matters

export async function makeStage(ecgs) {
  const heart = await loadHeart(), u = heart.uniforms;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true }), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, .1, 100), turn = new THREE.Group();
  turn.add(heart.mesh, heart.shadow); scene.add(turn);
  const papers = {}; let name, ecg, paper, seconds, place, aim, total = 0, drawn = 1e3, speed = calm ? 0 : 1, yaw = -.1, pitch = .04, toYaw = yaw, toPitch = pitch, held = null, captionY = 0;
  const picker = $(".picker"); picker.innerHTML = NAMES.map((n) => `<a href="#hearts/${n}" data-heart="${n}">${glyph(ecgs[n])}<span>${HEARTS[n].short}</span></a>`).join("");

  function layout() {
    if ($("#hearts").hidden || !ecg) return;
    const w = innerWidth, h = innerHeight, tall = w / h < .9 || w <= 760;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(w, h, false); camera.aspect = w / h; camera.position.set(0, 0, 11); camera.updateProjectionMatrix();
    const half = (z) => Math.tan(THREE.MathUtils.degToRad(13)) * (11 - z), H = half(0), W = H * camera.aspect, HW = half(WALL), WW = HW * camera.aspect;
    const top = $("#hearts header").getBoundingClientRect().bottom + 8, foot = $("#hearts footer").getBoundingClientRect().top, bottom = foot - 44; captionY = foot - 40;
    const onPaper = (px) => (1 - px / h * 2) * HW, onHeart = (px) => (1 - px / h * 2) * H, up = Math.max(...ecg.microvolts) / 100, down = -Math.min(...ecg.microvolts) / 100;
    // the heart is 3.8 units high and 3.2 wide, its middle .3 above zero
    const zone = (onPaper(top) - onPaper(bottom)) * (tall ? h < 720 ? .25 : .32 : 1), mm = Math.min((tall ? WW * 2 / 62 : HW * 2 / 78), zone / (up + down + 2)), y = onPaper(bottom) + zone / 2 - mm * (up - down) / 2;
    if (tall) {
      const roof = onHeart(top), floor = onHeart(bottom) + zone / HW * H * .9, s = Math.min(W * 1.9 / 3.2, (roof - floor) / 3.8);
      turn.scale.setScalar(s); u.close.value = Math.min(1, s); turn.position.set(0, (roof + floor) / 2 - .3 * s, 0); aim = { mm, pen: WW * .78, y };
    } else {
      const s = Math.min(H * 2 * (1 - 90 / h) / 3.8, W / 3.4);
      turn.scale.setScalar(s); u.close.value = Math.min(1, s); turn.position.set((W * .97 - 1.75 * s - Math.max(0, W - 3.6) * .18) * (rtl ? -1 : 1), onHeart(58 + (h - 58) / 2) - .3 * s, 0); aim = { mm, pen: WW * (rtl ? .93 : .04), y };
    }
    if (!place || calm) place = { ...aim };
  }

  const buttons = [...document.querySelectorAll("[data-speed]")], setSpeed = (s) => { speed = s; buttons.forEach((b) => b.setAttribute("aria-pressed", +b.dataset.speed === s)); };
  buttons.forEach((b) => b.addEventListener("click", () => setSpeed(+b.dataset.speed))); setSpeed(speed);

  function show(n) {
    if (n === name) return;
    const first = !name, t = HEARTS[n]; name = n; ecg = ecgs[n]; seconds = ecg.microvolts.length / ecg.fs;
    $("#hearts .ar").textContent = t.ar; $("#hearts .full").textContent = t.full; $(".story").textContent = t.story;
    const best = ecg.ai.indexOf(Math.max(...ecg.ai));
    $(".who").innerHTML = T.who(person(ecg), ecg.lead, ecg.rate, HEARTS[NAMES[best]].short, percent(ecg.ai[best]));
    picker.querySelectorAll("a").forEach((a) => a.dataset.heart === n ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current"));
    if (paper) paper.group.visible = false;
    if (!papers[n]) { papers[n] = makePaper(ecg); papers[n].group.position.z = WALL; scene.add(papers[n].group); }
    paper = papers[n]; paper.group.visible = true;
    const fresh = !first && !calm && speed > 0; total = ecg.beats[2].q + (fresh ? -.45 : .06); drawn = fresh ? .2 : 1e3;       // a new heart starts on empty paper
    u.lasts.value.y = ecg.qrs; u.scarred.value = +(n === "mi"); u.fib.value = +(n === "afib"); u.route.value.copy(ROUTES[n] ?? STRAIGHT); toYaw = FACE[n]; toPitch = .04; layout();
  }

  canvas.addEventListener("pointerdown", (e) => { held = [e.clientX, e.clientY, toYaw, toPitch]; canvas.setPointerCapture(e.pointerId); canvas.classList.add("held"); });
  canvas.addEventListener("pointermove", (e) => { if (held) { toYaw = held[2] + (e.clientX - held[0]) * .009; toPitch = THREE.MathUtils.clamp(held[3] + (e.clientY - held[1]) * .006, -.7, .7); } });
  for (const n of ["pointerup", "pointercancel"]) canvas.addEventListener(n, () => { held = null; canvas.classList.remove("held"); });

  const tip = new THREE.Vector3(), since = (t, key) => { let best = 9; for (const b of ecg.beats) if (key in b) { const d = (t - b[key] + seconds) % seconds; if (d < best) best = d; } return best; };
  function draw() {
    const t = total % seconds, p = since(t, "p"), q = since(t, "q"); u.tP.value = p; u.tQ.value = q; u.time.value = total; u.glow.value = speed === 1 ? .11 : .028;
    turn.rotation.set(pitch, yaw, 0); paper.update(total, drawn, place); renderer.render(scene, camera);
    now.classList.toggle("on", speed < 1); if (speed === 1) return;
    const s = HEARTS[name].now(p, q); if (now.textContent !== s) now.textContent = s;
    paper.nib.getWorldPosition(tip).project(camera);
    now.style.transform = `translate(${Math.round(Math.min(innerWidth - now.offsetWidth - 12, Math.max(12, (tip.x + 1) / 2 * innerWidth - now.offsetWidth + 14)))}px, ${Math.round(captionY)}px)`;
  }
  let last = 0;
  function frame(ms) {
    const dt = Math.max(0, Math.min(.05, (ms - last) / 1000)), k = 1 - Math.exp(-dt * 12); last = ms; total += dt * speed; drawn += dt * speed;
    yaw += (toYaw - yaw) * k; pitch += (toPitch - pitch) * k; for (const i in aim) place[i] += (aim[i] - place[i]) * k; draw();
  }
  addEventListener("resize", layout);
  if (import.meta.env.DEV) window.qalb = { at(beat, s) { setSpeed(0); drawn = 1e3; total = ecg.beats[beat].q + s; }, look(y, p = 0) { toYaw = y; toPitch = p; }, info: renderer.info };
  return { show, start() { layout(); last = performance.now(); renderer.setAnimationLoop(frame); canvas.classList.add("ready"); }, stop() { renderer.setAnimationLoop(null); } };
}
