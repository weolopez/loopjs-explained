// Scene for "We tested a new AI paper on a tiny model". Words, scores and outcomes come from data.json.
import * as THREE from "three";

const C = { bg: 0x0b191b, lap1: 0xff9166, lap2: 0x74e3c9, boost: 0xe6c677, plain: 0x2f5357, plate: 0x3d6a6c, dim: 0x1b3235, text: "#eef4ee", muted: "#a3b9b6", dark: "#0b191b", gold: "#e6c677", teal: "#74e3c9", orange: "#ff9166" };
const esc = (s) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
const ramp = (x, a, b) => THREE.MathUtils.smoothstep(x, a, b), clamp01 = (x) => THREE.MathUtils.clamp(x, 0, 1);

export function createScene({ canvas, card, data }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(C.bg);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200), target = new THREE.Vector3();
  scene.add(new THREE.HemisphereLight(0xdff5ee, 0x24302c, 2.4));
  const sun = new THREE.DirectionalLight(0xfff0dc, 2);
  sun.position.set(4, 9, 10);
  scene.add(sun);
  const groups = Object.fromEntries(["duel", "laps", "loops", "words", "gate"].map((k) => { const g = new THREE.Group(); scene.add(g); return [k, g]; }));

  /* ---------- building blocks ---------- */
  const textures = new Map();
  function texture(text, color) {
    const id = color + text;
    if (!textures.has(id)) {
      const c = document.createElement("canvas"), g = c.getContext("2d"), font = '600 66px ui-monospace, "SF Mono", Menlo, Consolas, monospace';
      g.font = font;
      c.width = Math.ceil(g.measureText(text).width) + 12; c.height = 96;
      g.font = font; g.textBaseline = "middle"; g.fillStyle = color; g.fillText(text, 6, 50);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      textures.set(id, { t, aspect: c.width / c.height });
    }
    return textures.get(id);
  }
  function makeText(parent) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }));
    parent.add(s);
    return (text, x, y, height, { color = C.text, opacity = 1, left = false, z = 0.5 } = {}) => {
      s.visible = opacity > 0.01 && text !== "";
      if (!s.visible) return;
      const { t, aspect } = texture(text, color);
      if (s.material.map !== t) { s.material.map = t; s.material.needsUpdate = true; }
      s.material.opacity = opacity;
      s.center.set(left ? 0 : 0.5, 0.5);
      s.scale.set(height * aspect, height, 1);
      s.position.set(x, y, z);
    };
  }
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const mesh = (parent, color, extra = {}) => { const m = new THREE.Mesh(cube, new THREE.MeshStandardMaterial({ color, roughness: 0.5, transparent: true, ...extra })); parent.add(m); return m; };
  const widthOf = (s) => s.trim().length * 0.31 + 0.5;
  function makeBlock(parent) {
    const box = mesh(parent, C.plain), text = makeText(parent);
    return (s, x, y, { color = C.plain, ink = C.text, opacity = 1 } = {}) => {
      box.visible = opacity > 0.01;
      box.position.set(x, y, 0);
      box.scale.set(widthOf(s), 1, 0.7);
      box.material.color.set(color);
      box.material.opacity = opacity;
      text(s.trim(), x, y, 0.76, { color: ink, opacity });
    };
  }
  function look(x, y, distance, dx = 0, dy = 0) { camera.position.set(x + dx, y + dy, distance); target.set(x, y, 0); }

  /* ---------- the score bars of two competing words ---------- */
  const [plainRun, gentle, strong] = data.runs, STRENGTH = gentle.alpha;
  const UNIT = 13 / 36, X0 = -5.2;
  const lanes = [0, 1].map((i) => ({
    y: 2.3 - i * 4.4, name: makeText(groups.duel), one: mesh(groups.duel, C.lap1), two: mesh(groups.duel, C.lap2), boost: mesh(groups.duel, C.boost), climb: mesh(groups.duel, C.boost, { opacity: 0.6, depthWrite: false }),
    v1: makeText(groups.duel), v2: makeText(groups.duel), note: makeText(groups.duel), win: makeText(groups.duel),
  }));
  const duelTitle = makeText(groups.duel);
  function span(m, from, to, y, h = 0.9, z = 0) {
    m.visible = to - from > 0.02;
    m.scale.set(Math.max(0.01, to - from), h, 0.6);
    m.position.set((from + to) / 2, y, z);
  }
  function drawDuel(cue, u) {
    const stage = cue.from + (cue.to - cue.from) * ramp(u, 0.12, 0.8), options = gentle.steps[cue.at].options;
    const words = [" table", " grid"].map((t) => options.find((o) => o.text === t));
    const [a, b, c] = [clamp01(stage), clamp01(stage - 1), clamp01(stage - 2)], climb = cue.climb ? ramp(u, 0.35, 0.7) : 0;
    const score = (w) => w.l2 + STRENGTH * (w.l2 - w.l1), best = Math.max(...words.map(c > 0.98 ? score : b > 0.98 ? (w) => w.l2 : (w) => w.l1));
    duelTitle('"Inspect the ..."', X0, 4.7, 0.8, { left: true, color: C.muted });
    lanes.forEach((l, i) => {
      const w = words[i], x1 = X0 + w.l1 * UNIT * a, x2 = X0 + w.l2 * UNIT * b, x3 = x2 + STRENGTH * (w.l2 - w.l1) * UNIT * c;
      const wins = (c > 0.98 ? score(w) : b > 0.98 ? w.l2 : w.l1) === best && (c > 0.98 || (b > 0.98 && c === 0) || (a > 0.98 && b === 0));
      l.name(w.text.trim(), X0 - 2.2, l.y, 1.05, { color: wins ? C.teal : C.text });
      span(l.one, X0, x1, l.y + 0.55);
      span(l.two, X0, x2, l.y - 0.55);
      span(l.boost, x2, x3, l.y - 0.55);
      // The climb is the part of lap two's bar beyond lap one's.
      span(l.climb, X0 + w.l1 * UNIT, X0 + w.l2 * UNIT, l.y - 0.55, 1.02, 0.08);
      l.climb.material.opacity = 0.75 * climb;
      if (climb < 0.02) l.climb.visible = false;
      l.v1(`lap 1: ${w.l1.toFixed(1)}`, X0 + 0.25, l.y + 0.55, 0.62, { left: true, color: C.dark, opacity: ramp(a, 0.4, 0.8) });
      l.v2(`lap 2: ${w.l2.toFixed(1)}`, X0 + 0.25, l.y - 0.55, 0.62, { left: true, color: C.dark, opacity: ramp(b, 0.4, 0.8) });
      const gain = w.l2 - w.l1;
      l.note(c > 0.5 ? `${score(w).toFixed(1)}` : `+${gain.toFixed(1)}`, (c > 0.5 ? x3 : X0 + w.l2 * UNIT) + 0.3, l.y - 0.55, 0.72, { left: true, color: C.gold, opacity: Math.max(climb, ramp(c, 0.6, 0.9)) });
      l.win("wins", X0 - 2.2, l.y - 1, 0.6, { color: C.teal, opacity: wins ? 1 : 0 });
    });
    look(0, 0.6, cue.code ? 28 : 25, 2.2, 1.6);
  }

  /* ---------- choosing a word ---------- */
  const row = Array.from({ length: 44 }, () => makeBlock(groups.words)), wordText = Array.from({ length: 4 }, () => makeText(groups.words));
  const hideRow = (from) => { for (let i = from; i < row.length; i++) row[i]("", 0, 0, { opacity: 0 }); };
  function drawChoose(cue, u) {
    const words = gentle.steps[5].options.map((o) => o.text), n = Math.floor(u * 9);
    ["Inspect", "the"].forEach((w, i) => row[i](w, i ? 0 : -2.25, 0));
    const w = words[n % words.length];
    row[2](w, 0.86 + widthOf(w) / 2, 0, { color: C.boost, ink: C.dark });
    words.forEach((x, i) => row[3 + i](x, 0.86 + widthOf(x) / 2, -1.7 - i * 1.3, { opacity: i === n % words.length ? 0.9 : 0.35 }));
    hideRow(3 + words.length);
    wordText.forEach((t) => t("", 0, 0, 1));
    look(0, -1.9, 20.5, 1.8, 1.8);
  }
  /** The gentle run beside the plain run, as rows of tokens. */
  function drawWords(cue, u) {
    const from = 2, end = gentle.steps.length, start = cue.begin ?? from, stop = cue.until ?? end;
    const shown = start + (stop - start) * (cue.begin ? ramp(u, 0, 0.72) : clamp01(u / 0.85));
    const at = (n) => clamp01(shown - n);
    let k = 0, x = -8.2, y = 2.6;
    for (let i = from; i < 10; i++) { // the plain sentence, for comparison
      const t = plainRun.steps[i].pick, w = widthOf(t);
      row[k++](t, x + w / 2, y, { opacity: 0.55 });
      x += w + 0.14;
    }
    x = -8.2; y = -0.6;
    for (let i = from; i < end; i++) {
      const s = gentle.steps[i], last = i === end - 1, t = last ? "END" : s.pick, w = widthOf(t);
      if (x + w > 8.8) { x = -8.2; y -= 1.35; }
      const o = at(i);
      if (s.changed) row[k++](s.own, x + widthOf(s.own) / 2, y + 1.15 + 0.25 * o, { color: C.lap1, ink: C.dark, opacity: 0.85 * ramp(o, 0, 0.3) * (cue.begin ? 0.5 : 1) });
      row[k++](t, x + w / 2, y, { color: last ? C.lap1 : s.changed ? C.boost : C.plain, ink: last || s.changed ? C.dark : C.text, opacity: ramp(o, 0.1, 0.8) });
      x += w + 0.14;
    }
    hideRow(k);
    wordText[0]("no trick", -8.2, 3.6, 0.6, { left: true, color: C.muted });
    wordText[1]("gentle trick", -8.2, 1.55, 0.6, { left: true, color: C.gold });
    wordText[2]("No code was written.", 0.3, -3.45, 0.85, { color: C.orange, opacity: cue.begin ? ramp(u, 0.8, 0.95) : 0 });
    wordText[3]("", 0, 0, 1);
    look(0.3, -0.3, 23.5, 1.2, 0.8);
  }

  /* ---------- two laps through the layers ---------- */
  const R = 4.6, plates = Array.from({ length: 28 }, (_, i) => {
    const a = Math.PI / 2 + ((i + 0.5) / 28) * Math.PI * 2, m = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 1.5, 6, 16), new THREE.MeshStandardMaterial({ color: C.plate, transparent: true, depthWrite: false }));
    m.position.set(Math.cos(a) * R, 0, Math.sin(a) * R);
    m.rotation.y = -a;
    m.scale.z = 0.16;
    groups.laps.add(m);
    return m;
  });
  const ringCurve = (r, y) => new THREE.CatmullRomCurve3(Array.from({ length: 65 }, (_, i) => { const a = Math.PI / 2 + (i / 64) * Math.PI * 2; return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r); }));
  const trails = [[C.lap1, -0.35], [C.lap2, 0.35]].map(([color, y]) => {
    const g = new THREE.TubeGeometry(ringCurve(R, y), 224, 0.09, 8), m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35 }));
    groups.laps.add(m);
    return { g, m, y };
  });
  const marble = new THREE.Mesh(new THREE.SphereGeometry(0.42, 32, 16), new THREE.MeshStandardMaterial({ color: C.boost, roughness: 0.4 }));
  groups.laps.add(marble);
  const lapText = [0, 1].map(() => makeText(groups.laps));
  function drawLaps(cue, u) {
    const second = cue.id === "laps-2", p = second ? 2 : Math.min(2, u * 2.1), k = Math.min(1, Math.floor(p)), f = clamp01(p - k), a = Math.PI / 2 + f * Math.PI * 2;
    marble.position.set(Math.cos(a) * R, trails[k].y, Math.sin(a) * R);
    trails.forEach((t, i) => t.g.setDrawRange(0, Math.floor(224 * clamp01(p - i)) * 8 * 6));
    plates.forEach((m, i) => {
      const near = second ? 0 : Math.max(0, 1 - Math.abs(f * 28 - i - 0.5) / 1.6);
      m.material.opacity = 0.28 + 0.5 * near;
      m.material.color.set(C.plate).lerp(new THREE.Color(k ? C.lap2 : C.lap1), near);
    });
    const only = second ? ramp(u, 0.65, 0.85) : 0;
    lapText[0](second ? "lap 1: an opinion" : "lap 1", 0, -3.5, 0.72, { color: C.orange, opacity: ramp(p, 0.1, 0.3) * (1 - 0.7 * only) });
    lapText[1](second ? "lap 2: another opinion" : "lap 2", 0, 2.4, 0.72, { color: C.teal, opacity: ramp(p, 1.05, 1.25) });
    camera.position.set(0, cue.code ? 7.4 : 6.5, cue.code ? 21.6 : 19);
    target.set(0, cue.code ? -0.5 : 0, 0);
  }

  /* ---------- how many laps other models make ---------- */
  const stacks = [[2, -6, "ours"], [4, 0, "Ouro"], [32, 6, "Huginn"]].map(([n, x, name]) => ({
    n, x, name, count: makeText(groups.loops), label: makeText(groups.loops),
    rings: Array.from({ length: n }, (_, i) => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.07, 10, 64), new THREE.MeshStandardMaterial({ color: i ? C.lap2 : C.lap1, transparent: true }));
      m.rotation.x = Math.PI / 2;
      m.position.set(x, -2.4 + i * 0.19, 0);
      groups.loops.add(m);
      return m;
    }),
  }));
  function drawLoops(cue, u) {
    stacks.forEach((s) => {
      const shown = ramp(u, 0.12, 0.6) * s.n;
      s.rings.forEach((m, i) => { m.material.opacity = clamp01(shown - i + 0.001); m.visible = m.material.opacity > 0.01; });
      s.count(`${s.n} laps`, s.x, -3.5, 0.85, { color: s.n === 2 ? C.gold : C.text });
      s.label(s.name, s.x, -4.5, 0.62, { color: C.muted });
    });
    look(0, -0.4, 25, 0, 4);
  }

  /* ---------- the paper's filter ---------- */
  const gateWords = gentle.steps[5].options.map((o, i) => ({ o, x: -3.6 + i * 3.6, bar: mesh(groups.gate, C.lap2), name: makeText(groups.gate), value: makeText(groups.gate), mark: makeText(groups.gate) }));
  const line = mesh(groups.gate, C.boost, { emissive: C.boost, emissiveIntensity: 0.4 }), lineText = makeText(groups.gate), gateTitle = makeText(groups.gate);
  function drawGate(cue, u) {
    const checked = Boolean(cue.code), grow = checked ? 1 : ramp(u, 0.05, 0.3), cut = checked ? 1 : ramp(u, 0.45, 0.65), H = 7, best = Math.max(...gateWords.map((g) => g.o.p2)), y0 = -3;
    gateWords.forEach(({ o, x, bar, name, value, mark }) => {
      const h = Math.max(0.03, o.p2 * H * grow), out = !o.allowed && cut > 0.5;
      bar.scale.set(1.7, h, 0.8);
      bar.position.set(x, y0 + h / 2, 0);
      bar.material.color.set(out ? C.plain : C.lap2);
      name(o.text.trim(), x, y0 - 0.6, 0.85, { color: out ? C.muted : C.text });
      value(`${(o.p2 * 100).toFixed(o.p2 < 0.1 ? 1 : 0)}%`, x, y0 + Math.max(h, 0.1 * best * H * cut) + 0.55, 0.7, { color: C.muted, opacity: grow });
      mark(o.allowed ? "allowed" : "ignored", x, y0 - 1.5, 0.6, { color: o.allowed ? C.teal : C.orange, opacity: ramp(cut, 0.6, 1) });
    });
    line.visible = cut > 0.01;
    line.scale.set(11.5 * cut, 0.06, 1);
    line.position.set(0, y0 + 0.1 * best * H, 0.1);
    lineText("cut-off", -7, y0 + 0.1 * best * H, 0.6, { color: C.gold, opacity: cut });
    gateTitle("how likely lap 2 finds each word", 0, 3.5, 0.6, { color: C.muted });
    look(0, -0.7, checked ? 27.5 : 25, 1.5, 1.2);
  }

  /* ---------- flat cards ---------- */
  let cardHtml = null;
  function setCard(kind, html) {
    if (html === cardHtml) return;
    cardHtml = html;
    card.hidden = !html;
    card.className = kind;
    card.innerHTML = html;
  }
  const INVOICES = [["INV-01", "us-east", "paid", 420], ["INV-02", "us-east", "pending", 180], ["INV-03", "eu-central", "paid", 310], ["INV-04", "us-east", "paid", 275], ["INV-05", "us-west", "refunded", 95]];
  function taskCard(cue, u) {
    const on = u > 0.5, wanted = (r) => r[1] === "us-east" && r[2] === "paid", rows = INVOICES.filter(wanted);
    setCard("", `<p class="ask">Add up the <b>paid</b> invoices for <b>us-east</b>.</p><table><tr><th>ID</th><th>Region</th><th>Status</th><th>Amount</th></tr>${INVOICES.map((r) => `<tr class="${on ? (wanted(r) ? "hit" : "miss") : ""}"><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td><td>$${r[3]}</td></tr>`).join("")}</table><p class="sum ${on ? "" : "later"}">${rows.length} invoices, $${rows.reduce((s, r) => s + r[3], 0)}</p>`);
  }
  const typed = (run, n) => run.steps.slice(0, n).map((s) => (s.changed ? `${s.pick.startsWith(" ") ? " " : ""}<span class="swap">${esc(s.pick.trimStart())}</span>` : esc(s.pick.replace("<|im_end|>", "")))).join("");
  function replyCard(cue, u) {
    const run = data.runs[cue.run], n = Math.ceil(run.steps.length * ramp(u, 0, 0.62)), done = u > 0.68, o = run.outcome;
    const verdict = o.kind === "error" ? `<span class="bad">Crashed: ${esc(o.error.message)}</span>` : `<span class="good">count: ${o.value.count}</span> &nbsp; <span class="bad ${u > 0.82 ? "" : "later"}">total: NaN (not a number)</span>`;
    setCard("wide", `<p class="big">${cue.run ? "Strong trick" : "No trick"}</p><pre class="code">${typed(run, n)}</pre><p class="verdict ${done ? "" : "later"}">${verdict}</p>`);
  }
  function madeupCard(cue, u) {
    const step = u > 0.4;
    setCard("wide", `<p class="big">What the page has</p><pre class="code">&lt;tr <mark>data-region</mark>="us-east" <mark>data-status</mark>="paid"&gt; ... $420 ... &lt;/tr&gt;</pre><p class="big" style="margin-top:34px">What the model used</p><pre class="code">r.dataset.<mark>region</mark>   r.dataset.<mark>status</mark>   r.dataset.<span class="${step ? "swap bad" : ""}">amount</span></pre><p class="verdict ${step ? "" : "later"}"><span class="bad">There is no data-amount on the page.</span></p>`);
  }
  function bugCard(cue, u) {
    const bad = u > 0.45, fix = u > 0.75;
    setCard("", `<p class="big">What the model wrote in an earlier run</p><pre class="code" style="font-size:30px">row.<span class="${bad ? "swap bad" : ""}">cellAt</span>(2)</pre><p class="verdict ${bad ? "" : "later"}"><span class="bad">JavaScript has no cellAt function.</span></p><p class="verdict ${fix ? "" : "later"}"><span class="good">Goal: fewer made-up names, with no new training.</span></p>`);
  }
  function boardCard(cue, u) {
    const cols = [["No trick", 0, 5], ["Gentle", 1, 6], ["Strong", 2, 7]], say = (i) => ({ error: "code crashed", "no code": "wrote no code", "cut off": "hit the length limit" })[data.runs[i].outcome.kind];
    const strongSays = ["right count, wrong total", "ran, but lost the item names"], n = cue.id === "learn-1" ? Math.floor(clamp01(u / 0.5) * 3.99) : 3;
    setCard("wide", `<p class="big">Our whole test</p><table><tr><th>First try</th><th>Add up invoices</th><th>Summarize a task list</th></tr>${cols.map(([name, a, b], i) => `<tr class="${n > i ? "" : "later"}"><td>${name}</td><td class="bad">${i === 2 ? strongSays[0] : say(a)}</td><td class="bad">${i === 2 ? strongSays[1] : say(b)}</td></tr>`).join("")}</table>`);
  }

  const DRAW = { choose: ["words", drawChoose], duel: ["duel", drawDuel], laps: ["laps", drawLaps], loops: ["loops", drawLoops], gate: ["gate", drawGate], words: ["words", drawWords], bug: [null, bugCard], task: [null, taskCard], reply: [null, replyCard], madeup: [null, madeupCard], board: [null, boardCard], blank: [null, () => setCard("", "")] };
  let zoom = 1, size = [1, 1, 0], lastOffset = "";
  function draw({ cue, u }) {
    const [group, fn] = DRAW[cue.visual];
    for (const [k, g] of Object.entries(groups)) g.visible = k === group;
    if (group) setCard("", "");
    fn(cue, u);
    camera.position.sub(target).multiplyScalar(zoom).add(target);
    camera.lookAt(target);
    offset(Boolean(cue.code));
    renderer.render(scene, camera);
  }
  function offset(panel) {
    const [w, h, foot] = size, side = panel && w > 760 ? 130 : 0, down = w > 760 ? foot / 2 + (panel ? (foot ? 0 : -30) : foot ? 25 : -10) : -20, id = [w, h, foot, side, down].join();
    if (id === lastOffset) return;
    lastOffset = id;
    camera.aspect = w / h;
    camera.setViewOffset(w, h, side, down, w, h);
  }
  return {
    draw,
    resize(w, h, foot) { size = [w, h, foot]; renderer.setSize(w, h, false); zoom = Math.max(1, 1.5 / (w / h)); },
    thumbnail() {
      draw({ cue: { visual: "laps", id: "" }, u: 1 });
      lapText.forEach((t) => t("", 0, 0, 1));
      camera.setViewOffset(size[0], size[1], -300, 0, ...size.slice(0, 2));
      renderer.render(scene, camera);
      for (const s of ["#side", "header", "#cite"]) document.querySelector(s).style.display = "none";
      document.body.insertAdjacentHTML("beforeend", `<div class="thumb" style="right:auto;left:60px">We tested<br>a new<br><span>AI paper</span></div>`);
    },
  };
}
