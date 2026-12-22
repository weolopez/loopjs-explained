import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { Lesson } from "/loopjs-explained/viz/lesson.js";
import { Voice } from "/loopjs-explained/lessons/shared/voice.js";

const $ = (id) => document.getElementById(id);
const COLORS = { bg: 0x0b191b, lap: [0xff9166, 0x74e3c9], memory: 0xe6c677, plate: 0x3d6a6c, text: "#eef4ee" };
const CSS_LAP = ["#ff9166", "#74e3c9"];
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

// One token's timeline, as fractions of its duration.
const T = { read: 0.1, lap1: 0.46, blend: 0.58, lap2: 0.93 };
const TOKEN_SECONDS = 16;
const START_TOKEN = 40; // the " t" of "tbody": the clearest example of an answer forming

const LAYERS = 28, R = 6, GAP = 0.5, LAP_Y = [0, 1.9], DISC_Y = -3.6, SEG = 280, RADIAL = 8;
const state = { data: null, token: START_TOKEN, t: 0, playing: false, speed: 1, xray: false, mode: "lesson", time: 0, rate: 1 };
let lesson = null, voice = null;

/* ---------- helpers ---------- */
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const phase = (t, a, b) => clamp01((t - a) / (b - a));
const show = (s) => (s === "" ? "(nothing)" : s.trim() === "" ? (s.includes("\n") ? "new line" : "space") : s.trim().replace(/\n/g, "↵"));
const pct = (p) => (p > 0.995 ? "≈100%" : p < 0.01 ? "<1%" : `${Math.round(p * 100)}%`);
const word = (id) => state.data.vocab[String(id)] ?? "?";
const esc = (s) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
const quote = (s) => `<b>${esc(show(s))}</b>`;

function ringPoint(lap, s, out = new THREE.Vector3()) {
  const a = Math.PI / 2 + GAP / 2 + (s / LAYERS) * (Math.PI * 2 - GAP);
  return out.set(Math.cos(a) * R, LAP_Y[lap], Math.sin(a) * R);
}

/* ---------- scene ---------- */
const renderer = new THREE.WebGLRenderer({ canvas: $("scene"), antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
scene.background = new THREE.Color(COLORS.bg);
scene.fog = new THREE.Fog(COLORS.bg, 16, 40);
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = !reducedMotion;
controls.minDistance = 7;
controls.maxDistance = 60;
scene.add(new THREE.HemisphereLight(0xdff5ee, 0x24302c, 2.2));
const key = new THREE.DirectionalLight(0xfff0dc, 2);
key.position.set(5, 10, 8);
scene.add(key);

// Layers: one set of plates, crossed by both laps.
const plates = Array.from({ length: LAYERS }, (_, l) => {
  const mesh = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.62, 1.9, 6, 20),
    new THREE.MeshStandardMaterial({ color: COLORS.plate, transparent: true, opacity: 0.2, roughness: 0.45, depthWrite: false }),
  );
  const p = ringPoint(0, l + 0.5);
  mesh.position.set(p.x, (LAP_Y[0] + LAP_Y[1]) / 2, p.z);
  mesh.rotation.y = -Math.atan2(p.z, p.x);
  mesh.scale.z = 0.16;
  scene.add(mesh);
  return mesh;
});

class LapCurve extends THREE.Curve {
  constructor(lap) { super(); this.lap = lap; }
  getPoint(u, target) { return ringPoint(this.lap, u * LAYERS, target); }
}
const trails = [0, 1].map((lap) => {
  const geo = new THREE.TubeGeometry(new LapCurve(lap), SEG, 0.085, RADIAL, false);
  geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3));
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true }));
  scene.add(mesh);
  return mesh;
});

// The join between laps: original input (from the center) + lap 1's result.
function streamMesh(points, color) {
  const mesh = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 80, 1, RADIAL, false),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 }),
  );
  mesh.userData.points = points;
  scene.add(mesh);
  return mesh;
}
const core = new THREE.Mesh(
  new THREE.SphereGeometry(0.55, 40, 24),
  new THREE.MeshStandardMaterial({ color: COLORS.memory, roughness: 0.5, emissive: COLORS.memory, emissiveIntensity: 0.25 }),
);
core.position.set(0, 0.95, 0);
scene.add(core);
const lapStart = [ringPoint(0, 0), ringPoint(1, 0)];
const lapEnd = ringPoint(0, LAYERS);
const inPath = [core.position.clone(), new THREE.Vector3(-0.6, 0.6, 3), lapStart[0].clone()];
const freshPath = [core.position.clone(), new THREE.Vector3(-0.5, 2.1, 3), lapStart[1].clone()];
const resultPath = [lapEnd.clone(), new THREE.Vector3(1.1, 0.9, R + 1), lapStart[1].clone()];
const inStream = streamMesh(inPath, COLORS.memory);
const freshStream = streamMesh(freshPath, COLORS.memory);
const resultStream = streamMesh(resultPath, COLORS.lap[0]);

function setStream(mesh, progress, radius) {
  mesh.visible = progress > 0.001;
  if (!mesh.visible) return;
  if (mesh.userData.radius !== radius) {
    mesh.geometry.dispose();
    mesh.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(mesh.userData.points), 80, radius, RADIAL, false);
    mesh.userData.radius = radius;
  }
  mesh.geometry.setDrawRange(0, Math.floor(progress * 80) * RADIAL * 6);
}

// Pulse
const glowTex = (() => {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d"), grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "#fff"); grad.addColorStop(0.25, "#ffffffaa"); grad.addColorStop(1, "#fff0");
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
})();
const pulse = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
scene.add(pulse);

// Memory: every earlier piece is a dot on a spiral disc that grows as the reply does.
const discPoint = (i) => {
  const r = 0.32 * Math.sqrt(i + 1), a = i * 2.39996;
  return new THREE.Vector3(Math.cos(a) * r, DISC_Y, Math.sin(a) * r);
};
let dots = null;
const linkGroup = new THREE.Group();
scene.add(linkGroup);

// Text sprites, cached by text and color.
const texCache = new Map();
function textTexture(text, color) {
  const id = `${color}|${text}`;
  if (texCache.has(id)) return texCache.get(id);
  const c = document.createElement("canvas"), g = c.getContext("2d");
  const font = '600 44px ui-monospace, "SF Mono", Menlo, Consolas, monospace';
  g.font = font;
  c.width = Math.ceil(g.measureText(text).width) + 28; c.height = 64;
  g.font = font; g.textBaseline = "middle"; g.lineJoin = "round";
  g.strokeStyle = "#0b191b"; g.lineWidth = 10; g.strokeText(text, 14, 33);
  g.fillStyle = color; g.fillText(text, 14, 33);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const entry = { tex, aspect: c.width / c.height };
  texCache.set(id, entry);
  return entry;
}
function makeLabel(parent = scene) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false }));
  s.renderOrder = 5;
  s.visible = false;
  parent.add(s);
  return s;
}
function setLabel(s, text, color, height, opacity) {
  const { tex, aspect } = textTexture(text, color);
  if (s.material.map !== tex) { s.material.map = tex; s.material.needsUpdate = true; }
  s.scale.set(height * aspect, height, 1);
  s.material.opacity = opacity;
  s.visible = opacity > 0.02;
}
const stopLabels = [0, 1].map((lap) => Array.from({ length: LAYERS }, (_, l) => {
  const s = makeLabel(), p = ringPoint(lap, l + 0.5);
  s.position.set(p.x * 1.2, p.y + (lap ? 0.75 : -0.75), p.z * 1.2);
  return s;
}));
const coreLabel = makeLabel();
coreLabel.position.set(0, 1.95, 0);
const answerLabel = makeLabel();

/* ---------- per-token setup ---------- */
const lensAt = (lap, l) => state.data.lens[lap * LAYERS + l][state.token];
const chosen = (lap) => state.data.loops[lap][state.token][0];
let links = [], settle = [0, 0];

function setupToken() {
  const d = state.data, k = state.token, contextLen = d.promptTokens + k;

  // First layer from which the leading word stays equal to the lap's answer.
  settle = [0, 1].map((lap) => {
    let s = LAYERS;
    for (let l = LAYERS - 1; l >= 0 && lensAt(lap, l)[0] === chosen(lap)[0]; l--) s = l;
    return Math.min(s, LAYERS - 1);
  });

  trails.forEach((mesh, lap) => {
    const col = mesh.geometry.attributes.color, dim = new THREE.Color(0x35565a), lit = new THREE.Color(COLORS.lap[lap]), c = new THREE.Color();
    for (let i = 0; i <= SEG; i++) {
      const x = (i / SEG) * LAYERS - 0.5, a = Math.max(0, Math.min(LAYERS - 1, Math.floor(x))), b = Math.min(LAYERS - 1, a + 1);
      const p = THREE.MathUtils.lerp(lensAt(lap, a)[1], lensAt(lap, b)[1], clamp01(x - a));
      c.lerpColors(dim, lit, 0.15 + 0.85 * p);
      for (let j = 0; j <= RADIAL; j++) col.setXYZ(i * (RADIAL + 1) + j, c.r, c.g, c.b);
    }
    col.needsUpdate = true;
  });

  dots.count = contextLen;
  linkGroup.traverse((o) => { o.geometry?.dispose?.(); if (o.isLine) o.material.dispose(); });
  linkGroup.clear();
  links = [0, 1].map((lap) => {
    const top = d.attention[lap][k].slice(0, 8), max = top[0][1];
    return top.map(([pos, weight], n) => {
      const from = discPoint(pos), to = lapStart[lap];
      const mid = from.clone().lerp(to, 0.5).add(new THREE.Vector3(0, 0.4, 1.4));
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(new THREE.QuadraticBezierCurve3(from, mid, to).getPoints(40)),
        new THREE.LineBasicMaterial({ color: COLORS.memory, transparent: true, depthWrite: false }),
      );
      linkGroup.add(line);
      const label = n < 4 ? makeLabel(linkGroup) : null;
      label?.position.copy(from).add(new THREE.Vector3(0, -0.4, 0));
      return { line, label, strength: weight / max, text: show(d.tokens[pos].text) };
    });
  });

  for (const b of $("code").children) {
    const i = Number(b.dataset.i);
    b.classList.toggle("now", i === k);
    b.classList.toggle("done", i < k);
    b.classList.toggle("future", i > k);
    if (i === k) {
      b.setAttribute("aria-current", "true");
      $("code").scrollTop = b.offsetTop - 24;
    } else b.removeAttribute("aria-current");
  }
  const differs = d.disagreements.includes(k);
  $("note").hidden = !differs;
  if (differs) $("note").textContent =
    `The browser run wrote “${show(d.tokens[contextLen].text)}” here, but this full-precision model picks “${show(word(chosen(1)[0]))}”. The replay continues with what the browser wrote.`;
}

/* ---------- draw one moment (pure function of state, so scrubbing works) ---------- */
let lastHud = "";
const ALL = new Set(["core", "plates", "dots", "links", "trails", "pulse", "guess", "answer", "history"]);
function draw(view = { show: ALL, plates: LAYERS }) {
  const on = (name) => view.show.has(name);
  const d = state.data, k = state.token, t = state.t;
  const read = phase(t, 0, T.read), lapP = [phase(t, T.read, T.lap1), phase(t, T.blend, T.lap2)];
  const blend = phase(t, T.lap1, T.blend), emit = phase(t, T.lap2, 1);
  const lap = t < T.blend ? 0 : 1, s = lapP[lap] * LAYERS, layer = Math.min(LAYERS - 1, Math.floor(s));
  const moving = lapP[lap] > 0 && lapP[lap] < 1;

  trails.forEach((m, i) => {
    m.geometry.setDrawRange(0, Math.floor(lapP[i] * SEG) * RADIAL * 6);
    m.visible = on("trails") && lapP[i] > 0;
  });
  plates.forEach((m, l) => {
    m.visible = l < view.plates;
    const near = moving ? Math.max(0, 1 - Math.abs(s - (l + 0.5))) : 0;
    m.material.opacity = 0.2 + 0.55 * near;
    m.material.color.setHex(COLORS.plate).lerp(new THREE.Color(COLORS.lap[lap]), near * 0.8);
  });

  // Stream thickness is proportional to measured strength.
  const e = d.blend.embed[k], h = d.blend.pass1[k], unit = 0.15 / e;
  setStream(inStream, on("trails") && t < T.blend ? read : 0, 0.15);
  setStream(freshStream, on("trails") ? blend : 0, 0.15);
  setStream(resultStream, on("trails") ? blend : 0, h * unit);
  core.visible = on("core");
  dots.visible = on("dots");
  pulse.visible = on("pulse");

  if (moving) ringPoint(lap, s, pulse.position);
  else if (blend > 0 && blend < 1) new THREE.CatmullRomCurve3(resultPath).getPoint(blend, pulse.position);
  else if (emit > 0) ringPoint(1, LAYERS, pulse.position);
  else new THREE.CatmullRomCurve3(inPath).getPoint(read, pulse.position);
  pulse.material.color.setHex(t < T.read ? COLORS.memory : COLORS.lap[lap]);
  pulse.scale.setScalar(1.5);

  for (const i of [0, 1]) stopLabels[i].forEach((sp, l) => {
    const [id, p] = lensAt(i, l);
    const reached = lapP[i] * LAYERS >= l + 0.25;
    const isNow = moving && i === lap && l === layer;
    const isNew = l === 0 || lensAt(i, l - 1)[0] !== id;
    // The lesson shows only the current guess, plus the late ones once they matter.
    const wanted = on("history") || (i === lap && on("guess") && (isNow || (on("late") && l >= 21)));
    if (!wanted || !reached || (!isNow && !isNew)) { sp.visible = false; return; }
    const right = id === chosen(i)[0];
    const fade = i === 0 && t >= T.blend ? 0.3 : 1;
    setLabel(sp, show(word(id)), right ? CSS_LAP[i] : COLORS.text, (isNow ? 0.72 : 0.42) * (on("history") ? 1 : 1.35), (isNow ? 1 : 0.3 + 0.6 * p) * fade);
  });

  // Memory links swell at the start of each lap.
  const swell = [t < T.read ? read : 1 - phase(t, T.read, T.read + 0.1), t < T.blend ? blend : 1 - phase(t, T.blend, T.blend + 0.1)];
  linkGroup.visible = on("links");
  links.forEach((set, i) => set.forEach(({ line, label, strength, text }) => {
    line.material.opacity = swell[i] * (0.15 + 0.85 * strength);
    line.visible = swell[i] > 0.01;
    if (label) setLabel(label, text, "#e6c677", 0.42, swell[i]);
  }));

  setLabel(coreLabel, show(d.tokens[d.promptTokens + k - 1].text), "#e6c677", 0.5, on("core") ? 1 : 0);
  setLabel(answerLabel, show(word(chosen(1)[0])), CSS_LAP[1], 0.6 + 0.9 * emit, on("answer") ? emit : 0);
  answerLabel.position.set(0, 3.4 + emit * 0.5, 0);

  hud({ t, lap, layer, moving, blend, emit });
}

/* ---------- text panels ---------- */
function hud({ t, lap, layer, moving, blend, emit }) {
  const stage = t < T.read ? "read" : moving ? "lap" : emit > 0 ? "emit" : t >= T.lap1 && t < T.blend ? "blend" : "lap";
  const id = [state.token, stage, lap, stage === "lap" ? layer : 0, state.xray, state.mode, state.data.meta.model].join();
  if (!inLesson()) $("scrub").value = Math.round(t * 1000);
  if (id === lastHud) return;
  lastHud = id;

  const d = state.data, k = state.token, input = d.tokens[d.promptTokens + k - 1].text;
  const [a1, a2] = [chosen(0), chosen(1)], answer = word(a2[0]);
  const [lensId, lensP] = lensAt(lap, layer);
  // If the next recorded piece finishes this word, say so.
  const joined = () => {
    const now = d.tokens[d.promptTokens + k], next = d.tokens[d.promptTokens + k + 1];
    return next && now.id === a2[0] && /[a-z]$/i.test(now.text) && /^[a-z]/.test(next.text) ? ` The next piece turns it into ${quote(now.text + next.text)}.` : "";
  };
  const lean = lensP < 0.3 ? "It has only a faint lean toward" : "For now it leans toward";
  let cap;
  if (stage === "read") cap = `The model writes in small pieces. It has just read ${quote(input)}. To choose the next piece, it looks back over ${d.promptTokens + k} earlier ones.`;
  else if (stage === "blend") cap = `Now it goes around again. It adds lap 1's result to a fresh copy of ${quote(input)}. Lap 1's share is ${(d.blend.pass1[k] / d.blend.embed[k]).toFixed(1)} times as strong.`;
  else if (stage === "emit") cap = a1[0] === a2[0]
    ? `Both laps settled on ${quote(answer)}, so that is what it picks.${joined()}`
    : `Lap 1 chose ${quote(word(a1[0]))}, but lap 2 changed the answer to ${quote(answer)}.`;
  else if (layer >= settle[lap]) cap = `Lap ${lap + 1}, layer ${layer + 1} of ${LAYERS}. The answer has settled: ${quote(word(chosen(lap)[0]))}.`;
  else cap = lap === 0
    ? `Lap 1, layer ${layer + 1} of ${LAYERS}. No answer yet. ${lean} ${quote(word(lensId))}.`
    : `Lap 2, layer ${layer + 1}. These are the same ${LAYERS} layers, used a second time. ${lean} ${quote(word(lensId))}.`;
  $("caption").innerHTML = cap;

  const final = stage === "emit" || stage === "blend";
  const rows = stage === "read" ? [] : final ? d.loops[stage === "blend" ? 0 : 1][k].slice(0, 4) : [[lensId, lensP]];
  if (!final && rows.length && lensId !== d.tokens[d.promptTokens + k].id) rows.push([d.tokens[d.promptTokens + k].id, lensAt(lap, layer)[2]]);
  $("side-title").textContent = stage === "read" ? "Waiting to start" : final ? `Top choices after lap ${stage === "blend" ? 1 : 2}` : "Leaning toward";
  const raw = (i) => d.vocab[String(i)] ?? d.tokens.find((x) => x.id === i)?.text ?? "?";
  const names = rows.map(([i]) => show(raw(i)));
  // Pieces that differ only by a leading space would otherwise look identical.
  const name = (i, n) => names[n] + (names.indexOf(names[n]) !== names.lastIndexOf(names[n]) && !/^\s/.test(raw(i)) ? " (no space)" : "");
  $("bars").innerHTML = rows.map(([i, p], n) =>
    `<div class="bar" style="--c:${CSS_LAP[stage === "blend" ? 0 : lap]}"><span>${esc(name(i, n))}</span><span>${pct(p)}</span><i style="--p:${(p * 100).toFixed(1)}%"></i></div>`).join("");

  $("xray").hidden = !state.xray;
  if (state.xray) {
    const past = d.promptTokens + k, shared = d.meta.sharedKv, slot = shared ? layer : lap * LAYERS + layer;
    const facts = [
      ["Token position", `${past - 1} → predicts ${past}`],
      ["Hidden state", "[1, 1, 2048]"],
      ["Layer output strength (RMS)", d.layerRms[lap * LAYERS + layer][k]],
      [`Cache slot${shared && lap ? " (read only, written in lap 1)" : ""}`, `present.${slot}.key/value [1, 8, ${past}, 128]`],
      ["Blend gate w", d.blend.gate],
      ["Blend strength: input / lap 1", `${d.blend.embed[k]} / ${d.blend.pass1[k]}`],
      ["Settles at layer (lap 1 / lap 2)", `${settle[0] + 1} / ${settle[1] + 1}`],
    ];
    if (d.fwem) facts.push(["FWEM effect on final state", `${(d.fwem.relativeChange[k] * 100).toFixed(2)}%`]);
    $("xray").innerHTML = facts.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join("");
  }
}

/* ---------- lesson ---------- */
const inLesson = () => state.mode === "lesson";
let lastLine = -1, lastCard = null;
const camPos = new THREE.Vector3();
function drawLesson() {
  const view = lesson.at(state.time), { cue, index } = view;
  if (state.token !== START_TOKEN) goTo(START_TOKEN);
  state.t = view.t;
  draw(view);
  lesson.camera(view, camScale, reducedMotion, camPos, controls.target);
  camera.position.copy(camPos);
  camera.lookAt(controls.target);

  $("scrub").value = Math.round((state.time / lesson.duration) * 1000);
  const card = lesson.card(view);
  if (card.step !== lastCard) {
    lastCard = card.step;
    $("card").hidden = !card.html;
    $("card").innerHTML = card.html;
  }
  if (index === lastLine) return;
  lastLine = index;
  $("chapter").textContent = cue.chapter;
  $("cc").firstElementChild.textContent = cue.text;
  $("pseudo").innerHTML = lesson.codeHtml(cue);
  $("guess-panel").hidden = !cue.bars;
  $("side").classList.toggle("empty", !cue.code && !cue.bars);
  $("card").classList.toggle("beside", Boolean(cue.code));
}
function seekLine(i) {
  state.time = lesson.cues[Math.max(0, Math.min(lesson.cues.length - 1, i))].start;
  voice.stop();
}
async function setMode(mode) {
  // The lesson's narration is written for v1's recording.
  if (mode === "lesson" && state.data.meta.model !== "v1") { $("model").value = "v1"; await loadModel("v1"); }
  state.mode = document.body.dataset.mode = mode;
  setPlaying(false);
  $("start").hidden = true;
  controls.enabled = mode === "explore";
  for (const b of $("modes").children) b.setAttribute("aria-pressed", String(b.dataset.mode === mode));
  lastLine = -1; lastCard = null; lastHud = "";
  if (mode === "explore") {
    $("chapter").textContent = "Inside LoopJS";
    $("side").classList.remove("empty");
    $("guess-panel").hidden = false;
    state.t = 0;
  }
  resize();
}
if (new URLSearchParams(location.search).has("video")) document.body.classList.add("video");
function setCaptions(on) {
  $("cc").classList.toggle("off", !on);
  $("cc-toggle").setAttribute("aria-pressed", String(on));
  $("cc-toggle").textContent = on ? "CC on" : "CC off";
  try { localStorage.setItem("viz-captions", on ? "on" : "off"); } catch {}
}
function setVoice(on) {
  voice.on = on;
  if (!on) voice.stop();
  $("voice-toggle").setAttribute("aria-pressed", String(on));
  $("voice-toggle").textContent = on ? "Voice on" : "Voice off";
}
const toggleCaptions = () => setCaptions($("cc").classList.contains("off"));
function togglePlay() {
  if (!state.playing && inLesson() && state.time >= lesson.duration) state.time = 0;
  setPlaying(!state.playing);
}
function step(n) {
  if (!inLesson()) return goTo(state.token + n);
  const i = lesson.indexAt(state.time);
  // Back restarts the current line first, like a media player.
  seekLine(n < 0 && state.time - lesson.cues[i].start > 1.5 ? i : i + n);
}

/* ---------- state changes ---------- */
function goTo(token, t = 0) {
  state.token = Math.min(state.data.generated - 1, Math.max(0, token));
  state.t = t;
  setupToken();
}
function setPlaying(on) {
  state.playing = on;
  if (on) $("start").hidden = true;
  else voice?.stop();
  $("play").textContent = on ? "Pause" : "Play";
}
async function loadModel(name) {
  const res = await fetch(`/loopjs-explained/viz/data/invoices-triage-${name}.json`);
  if (!res.ok) throw new Error(`No trace for ${name}. Run scripts/trace_viz.py first.`);
  const d = (state.data = await res.json());
  const total = d.tokens.length;
  if (dots) { scene.remove(dots); dots.geometry.dispose(); dots.material.dispose(); dots.dispose(); }
  dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 10, 8), new THREE.MeshStandardMaterial({ roughness: 0.6 }), total);
  const m = new THREE.Matrix4(), promptC = new THREE.Color(0x6f8f8c), replyC = new THREE.Color(COLORS.memory);
  for (let i = 0; i < total; i++) {
    dots.setMatrixAt(i, m.setPosition(discPoint(i)));
    dots.setColorAt(i, i < d.promptTokens ? promptC : replyC);
  }
  dots.frustumCulled = false;
  scene.add(dots);
  $("code").replaceChildren(...d.tokens.slice(d.promptTokens).flatMap((tk, i) => {
    const b = document.createElement("button");
    b.type = "button"; b.dataset.i = i; b.textContent = tk.text.replace(/\n+$/, "") || "↵";
    if (d.disagreements.includes(i)) b.classList.add("differs");
    // A trailing line break inside a button does not wrap the line, so place it after.
    return tk.text.endsWith("\n") ? [b, document.createTextNode("\n")] : [b];
  }));
  goTo(state.token, 0);
}

$("play").onclick = togglePlay;
$("prev").onclick = () => step(-1);
$("next").onclick = () => step(1);
$("rate").onchange = (e) => (state.rate = Number(e.target.value));
$("cc-toggle").onclick = toggleCaptions;
$("voice-toggle").onclick = () => setVoice(!voice.on);
$("start").querySelector("button").onclick = () => setPlaying(true);
$("modes").onclick = (e) => { const b = e.target.closest("button"); if (b) setMode(b.dataset.mode).catch(fail); };
$("scrub").oninput = (e) => { setPlaying(false); const x = e.target.value / 1000; if (inLesson()) { $("start").hidden = true; voice.stop(); state.time = x * lesson.duration; } else state.t = x; };
$("speed").onchange = (e) => (state.speed = Number(e.target.value));
$("model").onchange = (e) => loadModel(e.target.value).catch(fail);
$("xray-toggle").onchange = (e) => (state.xray = e.target.checked);
$("code").onclick = (e) => { const b = e.target.closest("button"); if (b) goTo(Number(b.dataset.i)); };
addEventListener("keydown", (e) => {
  if (e.target.closest("input, select, button, summary")) return;
  if (e.key === " ") { e.preventDefault(); togglePlay(); }
  if (e.key === "ArrowRight") step(1);
  if (e.key === "ArrowLeft") step(-1);
  if (e.key === "m" && inLesson() && !e.metaKey && !e.ctrlKey) setVoice(!voice.on);
  if (e.key === "c" && inLesson() && !e.metaKey && !e.ctrlKey) toggleCaptions();
});

let camScale = 1;
function resize() {
  const w = innerWidth, h = innerHeight, foot = document.querySelector("footer").offsetHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  const narrow = w <= 760;
  document.body.style.setProperty("--foot", `${foot}px`);
  // Center the ring in the free space: above the footer, and left of the side panel.
  // In the lesson, also leave room for the captions and the wider code panel.
  const side = narrow ? 0 : inLesson() ? 185 : 90, below = inLesson() ? (narrow ? -10 : foot / 2 + 40) : foot / 2 - (narrow ? 20 : 0);
  camera.setViewOffset(w, h, side, below, w, h);
  camScale = Math.max(1, 1.25 / (w / h));
  const dist = Math.max(19, 21 / (w / h));
  scene.fog.near = (inLesson() ? 19 * camScale : dist) - 3;
  scene.fog.far = scene.fog.near + 24;
  camera.position.set(0, dist * 0.42, dist * 0.9);
  controls.target.set(0, -0.2, 0);
  camera.updateProjectionMatrix();
}
addEventListener("resize", resize);
new ResizeObserver(() => document.body.style.setProperty("--foot", `${document.querySelector("footer").offsetHeight}px`)).observe(document.querySelector("footer"));

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (state.playing && inLesson()) {
    state.time = voice.advance(state.time, dt, state.rate);
    if (state.time >= lesson.duration) { state.time = lesson.duration; setPlaying(false); }
  } else if (state.playing) {
    state.t += (dt * state.speed) / TOKEN_SECONDS;
    if (state.t >= 1) {
      if (state.token < state.data.generated - 1) goTo(state.token + 1);
      else { state.t = 1; setPlaying(false); }
    }
  }
  if (inLesson()) drawLesson();
  else { draw(); controls.update(); }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
function fail(err) { $("caption").textContent = err.message; console.error(err); }

Promise.all([loadModel("v1"), fetch("/loopjs-explained/viz/lesson.json").then((r) => r.json()),
  // The lesson still works, silently, before any voice is recorded.
  fetch("/loopjs-explained/viz/voice/manifest.json").then((r) => (r.ok ? r.json() : { lines: {} })),
]).then(async ([, script, recorded]) => {
  lesson = new Lesson(script, state.data, T, recorded.lines);
  voice = new Voice(lesson, "/loopjs-explained/viz/voice/");
  voice.blocked = () => { setPlaying(false); $("start").hidden = false; };
  let saved = "on";
  try { saved = localStorage.getItem("viz-captions") ?? "on"; } catch {}
  setCaptions(saved !== "off");
  await setMode("lesson");
  $("start").hidden = false; // browsers only allow sound after a click
  window.__viz = { state, goTo, setPlaying, seekLine, lesson, voice, renderer,
    // Used by web/render_video.mjs to draw exact moments of the lesson.
    renderAt(time) { state.time = time; drawLesson(); renderer.render(scene, camera); },
    // The "tbody" moment with a large title.
    thumbnail() {
      const c = lesson.cues.find((x) => x.id === "lap1-4");
      this.renderAt(c.start + c.seconds * 0.86);
      $("side").style.display = document.querySelector("header").style.display = "none";
      $("scene").style.transform = "translateX(-160px)"; // clear space for the title
      document.body.insertAdjacentHTML("beforeend", `<div class="thumb">How AI writes<br><span>one word</span><br>of code</div>`);
    },
  };
  requestAnimationFrame(frame);
}).catch(fail);
