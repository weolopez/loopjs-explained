// Scene for "How AI writes faster by guessing ahead". All words, guesses and counts come from data.json.
import * as THREE from "three";

const C = { bg: 0x0b191b, model: 0xe6c677, right: 0x74e3c9, wrong: 0xff9166, plain: 0x2f5357, plate: 0x3d6a6c, text: "#eef4ee", dark: "#0b191b" };
const esc = (s) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
const label = (s) => (s.trim() === "" ? (s.includes("\n") ? "↵" : "space") : s.trim().replace(/\n/g, "↵"));
const ramp = (x, a, b) => THREE.MathUtils.smoothstep(x, a, b);
const CHAR = 0.31, PAD = 0.5, GAP = 0.16;
const widthOf = (s) => label(s).length * CHAR + PAD;

export function createScene({ canvas, card, data }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(C.bg);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
  scene.add(new THREE.HemisphereLight(0xdff5ee, 0x24302c, 2.4));
  const sun = new THREE.DirectionalLight(0xfff0dc, 2);
  sun.position.set(4, 9, 10);
  scene.add(sun);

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
  const cube = new THREE.BoxGeometry(1, 1, 1), plane = new THREE.PlaneGeometry(1, 1);
  function makeBlock(parent) {
    const group = new THREE.Group();
    const box = new THREE.Mesh(cube, new THREE.MeshStandardMaterial({ roughness: 0.55, transparent: true }));
    const face = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
    face.position.z = 0.36;
    group.add(box, face);
    parent.add(group);
    return { group, box, face };
  }
  function setBlock(b, { text, x, y = 0, z = 0, color, ink = C.text, opacity = 1, lift = 1 }) {
    b.group.visible = opacity > 0.01;
    b.group.position.set(x, y, z);
    b.group.scale.setScalar(lift);
    b.box.scale.set(widthOf(text), 1, 0.7);
    b.box.material.color.set(color);
    b.box.material.opacity = opacity;
    const { t, aspect } = texture(label(text), ink);
    if (b.face.material.map !== t) { b.face.material.map = t; b.face.material.needsUpdate = true; }
    b.face.scale.set(0.76 * aspect, 0.76, 1);
    b.face.material.opacity = Math.min(1, opacity * 1.6);
  }
  function makeText(parent) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }));
    parent.add(s);
    return (text, x, y, height, color = C.text, opacity = 1, left = false) => {
      const { t, aspect } = texture(text, color);
      if (s.material.map !== t) { s.material.map = t; s.material.needsUpdate = true; }
      s.material.opacity = opacity;
      s.center.set(left ? 0 : 0.5, 0.5);
      s.scale.set(height * aspect, height, 1);
      s.position.set(x, y, 0.5);
    };
  }
  const groups = Object.fromEntries(["tokens", "stack", "race", "bars"].map((k) => { const g = new THREE.Group(); scene.add(g); return [k, g]; }));

  /* ---------- the reply as a row of blocks ---------- */
  const left = [];
  data.reply.reduce((x, t) => { left.push(x); return x + widthOf(t) + GAP; }, 0);
  const mid = (i) => left[i] + widthOf(data.reply[i]) / 2;
  const right = (i) => left[i] + widthOf(data.reply[i]);
  const row = data.reply.map(() => makeBlock(groups.tokens));
  const ghosts = Array.from({ length: 4 }, () => makeBlock(groups.tokens));
  const frame = new THREE.LineSegments(new THREE.EdgesGeometry(cube), new THREE.LineBasicMaterial({ color: C.model, transparent: true }));
  const glow = new THREE.Mesh(cube, new THREE.MeshBasicMaterial({ color: C.model, transparent: true, depthWrite: false }));
  groups.tokens.add(frame, glow);
  const frameText = makeText(groups.tokens);
  function setFrame(x0, x1, opacity, text) {
    for (const [m, o] of [[frame, 1], [glow, 0.13]]) {
      m.visible = opacity > 0.01;
      m.position.set((x0 + x1) / 2, 0, 0);
      m.scale.set(x1 - x0 + 0.36, 1.7, 1.2);
      m.material.opacity = opacity * o;
    }
    frameText(text, (x0 + x1) / 2, 1.4, 0.62, "#e6c677", opacity);
  }
  const counter = (pass, tokens) => setCard("top", `<span><b>${pass}</b>${pass === 1 ? "pass" : "passes"}</span><span><b>${tokens}</b>tokens written</span>`);

  function drawOne(cue, u) {
    const pos = cue.tokens[0] + (cue.tokens[1] - cue.tokens[0]) * u, k = Math.min(cue.tokens[1] - 1, Math.floor(pos)), f = u >= 1 ? 1 : pos - k;
    row.forEach((b, i) => {
      const here = i === k, on = i < k || (here && f > 0.45);
      b.group.visible = false;
      if (on) setBlock(b, { text: data.reply[i], x: mid(i), color: here ? C.model : C.plain, ink: here ? C.dark : C.text, opacity: here ? ramp(f, 0.45, 0.6) : 1 });
    });
    ghosts.forEach((g) => (g.group.visible = false));
    setFrame(left[k], right(k), Math.sin(Math.PI * Math.min(1, f)) , "1 pass");
    counter(f > 0.45 ? k + 1 : k, f > 0.45 ? k + 1 : k);
    look(THREE.MathUtils.lerp(right(Math.max(0, k - 1)), right(k), ramp(f, 0, 1)) - 4, 20);
  }

  function drawGuess(cue, u) {
    const n = data.passes.findIndex((p) => p.at === cue.at), p = data.passes[n];
    const f = cue.span[0] + (cue.span[1] - cue.span[0]) * u;
    const shown = ramp(f, 0.02, 0.24), scan = ramp(f, 0.3, 0.36) * (1 - ramp(f, 0.62, 0.7)), decided = ramp(f, 0.66, 0.78), extra = ramp(f, 0.8, 0.92);
    row.forEach((b, i) => {
      b.group.visible = false;
      if (i < p.at) setBlock(b, { text: data.reply[i], x: mid(i), color: C.plain });
      // The token the model adds itself: after the right guesses, or in place of the first wrong one.
      if (i === p.at + p.ok) setBlock(b, { text: data.reply[i], x: mid(i), y: (1 - extra) * 1.6, color: C.model, ink: C.dark, opacity: extra });
    });
    let x = left[p.at], end = x;
    ghosts.forEach((g, i) => {
      g.group.visible = false;
      if (i >= p.guess.length) return;
      const text = p.guess[i], w = widthOf(text), ok = i < p.ok, appear = THREE.MathUtils.clamp(shown * p.guess.length - i, 0, 1);
      const color = new THREE.Color(C.plate).lerp(new THREE.Color(C.model), scan * 0.45).lerp(new THREE.Color(ok ? C.right : C.wrong), decided);
      const fall = ok ? 0 : ramp(f, 0.76, 0.9);
      setBlock(g, { text, x: x + w / 2, y: -3.2 * fall, color, ink: decided > 0.5 ? C.dark : C.text, opacity: appear * (ok ? 0.45 + 0.55 * decided : (0.45 + 0.4 * decided) * (1 - fall)) });
      x += w + GAP;
      end = x - GAP;
    });
    setFrame(left[p.at], end, scan, "1 pass");
    // passes[0] is the second pass: the first one reads the request and writes token 0.
    const settled = f > 0.85;
    counter(n + 1 + (f > 0.3 ? 1 : 0), settled ? p.at + p.wrote : p.at);
    // Frame the last two written tokens, every guess, and the token that follows them.
    const from = left[p.at - 2], to = Math.max(end, right(p.at + p.ok));
    look((from + to) / 2, Math.max(17, (to - from) * 1.24));
  }

  /* ---------- the model as a stack of layers ---------- */
  const plates = Array.from({ length: 28 }, (_, i) => {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.9, 3, 6, 20), new THREE.MeshStandardMaterial({ color: C.plate, transparent: true, opacity: 0.3, depthWrite: false }));
    m.rotation.x = Math.PI / 2;
    m.scale.x = 0.12;
    m.position.x = -6.5 + i * 0.48;
    groups.stack.add(m);
    return m;
  });
  const riders = Array.from({ length: 5 }, () => {
    const m = new THREE.Mesh(cube, new THREE.MeshStandardMaterial({ color: C.model, roughness: 0.5 }));
    m.scale.set(0.8, 0.62, 0.62);
    groups.stack.add(m);
    return m;
  });
  function drawStack(cue, u) {
    // Two trips through the layers while the line is spoken.
    const trip = Math.min(0.9999, u) * 2 % 1, x = -9 + trip * 18;
    riders.forEach((m, i) => {
      m.visible = i < cue.blocks;
      m.position.set(x, 0, cue.blocks === 1 ? 0 : (i - 2) * 0.82);
      m.material.color.set(i === 0 ? C.model : C.right);
    });
    plates.forEach((m) => {
      const near = Math.max(0, 1 - Math.abs(m.position.x - x) / 0.7);
      m.material.opacity = 0.24 + 0.5 * near;
      m.material.color.set(C.plate).lerp(new THREE.Color(C.model), near * 0.8);
    });
    setCard("top", `<span><b>${cue.blocks}</b>${cue.blocks === 1 ? "token" : "tokens"}</span><span><b>1</b>pass</span>`);
    camera.position.set(6, 6.5, 20);
    target.set(0, 0, 0);
  }

  /* ---------- race and bars ---------- */
  const total = data.reply.length, CELL = 0.19;
  const byGuess = data.reply.map((_, i) => data.passes.some((p) => i >= p.at && i < p.at + p.ok));
  const written = [0, 1];
  data.passes.forEach((p) => written.push(p.at + p.wrote));
  const cells = [0, 1].map((lane) => data.reply.map((_, i) => {
    const m = new THREE.Mesh(cube, new THREE.MeshStandardMaterial({ roughness: 0.5 }));
    m.scale.set(CELL * 0.8, 1, 0.5);
    m.position.set((i - total / 2) * CELL, lane ? -1.6 : 1.4, 0);
    groups.race.add(m);
    return m;
  }));
  const raceText = Array.from({ length: 6 }, () => makeText(groups.race));
  function drawRace(cue, u) {
    const n = Math.min(total, Math.floor(u * 1.08 * total));
    const have = [n, written[Math.min(n, written.length - 1)]], x0 = (-total / 2) * CELL, x1 = -x0;
    cells.forEach((lane, l) => lane.forEach((m, i) => m.material.color.set(i >= have[l] ? 0x1b3235 : l && byGuess[i] ? C.right : C.model)));
    raceText[0]("One token at a time", x0, 2.4, 0.7, C.text, 1, true);
    raceText[1]("With guessing", x0, -0.6, 0.7, C.text, 1, true);
    raceText[2](`${n} passes`, x1 - 1.6, 2.4, 0.7, "#e6c677");
    raceText[3](`${Math.min(n, written.length - 1)} passes`, x1 - 1.6, -0.6, 0.7, "#74e3c9");
    raceText[4]("written by the model", x0, -3, 0.5, "#e6c677", 1, true);
    raceText[5]("guessed, then confirmed", x0 + 7, -3, 0.5, "#74e3c9", 1, true);
    camera.position.set(0, 0.6, 27);
    target.set(0, -0.2, 0);
  }
  const bars = [C.model, C.right].map((color) => { const m = new THREE.Mesh(cube, new THREE.MeshStandardMaterial({ color, roughness: 0.5 })); groups.bars.add(m); return m; });
  const barText = Array.from({ length: 4 }, () => makeText(groups.bars));
  function drawBars(cue, u) {
    const last = data.stuck.turns.at(-1);
    const [tokens, passes] = cue.bars === "all" ? [data.allTurns.tokens, data.allTurns.passes] : [last.tokens, last.passes];
    const grow = ramp(u, 0, 0.45), x0 = -8.5;
    [tokens, passes].forEach((v, i) => {
      const w = Math.max(0.01, (v / tokens) * 17 * grow), y = i ? -1.7 : 1.3;
      bars[i].scale.set(w, 1.1, 0.6);
      bars[i].position.set(x0 + w / 2, y, 0);
      barText[i * 2](i ? "Passes with guessing" : "Tokens written", x0, y + 1.05, 0.7, C.text, 1, true);
      barText[i * 2 + 1](Math.round(v * grow).toLocaleString("en-US"), x0 + 0.35, y, 0.85, C.dark, grow > 0.15 ? 1 : 0, true);
    });
    camera.position.set(0, 0.6, 27);
    target.set(0, 0, 0);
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
  function searchCard(cue, u) {
    const p = data.passes.find((x) => x.at === 25), tail = data.reply.slice(23, 25).join(""), next = p.guess.join("");
    const found = cue.found && u > 0.45, nextOn = cue.found && u > 0.75;
    const phrase = data.phrase, i = phrase.indexOf(tail + next);
    const marked = `${esc(phrase.slice(0, i))}${found ? `<mark>${esc(tail)}</mark>` : esc(tail)}${nextOn ? `<mark class="next">${esc(next)}</mark>` : esc(next)}${esc(phrase.slice(i + (tail + next).length))}`;
    setCard("beside", `<dl><dt>The last few tokens</dt><dd><mark>${esc(tail)}</mark></dd><dt>The request</dt><dd>${esc(data.request)}</dd><dt>Common phrases</dt><dd>${data.otherPhrases.map(esc).join("<br>")}<br>${marked}</dd></dl>`);
  }
  function repeatCard() {
    const [a, b] = data.stuck.code;
    let n = 0;
    while (n < a.length && a[n] === b[n]) n++;
    const cut = (s) => `<span class="same">${esc(s.slice(0, Math.min(n, 300)))}</span>…`;
    setCard("", `<p>The first ${n} characters are identical.</p><div class="pair"><div><p>Third try</p><pre>${cut(a)}</pre></div><div><p>Fourth try</p><pre>${cut(b)}</pre></div></div>`);
  }

  /* ---------- camera ---------- */
  const target = new THREE.Vector3();
  let zoom = 1;
  function look(x, distance) {
    camera.position.set(x + 2.5, 3.4, distance);
    target.set(x, -0.3, 0);
  }

  const DRAW = { one: ["tokens", drawOne], guess: ["tokens", drawGuess], stack: ["stack", drawStack], race: ["race", drawRace], bars: ["bars", drawBars], search: [null, searchCard], repeat: [null, repeatCard] };
  function draw({ cue, u }) {
    const [group, fn] = DRAW[cue.visual];
    for (const [k, g] of Object.entries(groups)) g.visible = k === group;
    if (cue.visual === "race" || cue.visual === "bars") setCard("", "");
    fn(cue, u);
    camera.position.sub(target).multiplyScalar(zoom).add(target);
    camera.lookAt(target);
    offset(Boolean(cue.code) && group !== "tokens", group === "tokens" || group === "stack");
    renderer.render(scene, camera);
  }
  let size = [1, 1, 0], lastOffset = "";
  function offset(panel, low) {
    const [w, h, foot] = size, side = panel && w > 760 ? 190 : 0, up = w > 760 ? foot / 2 + (low ? -25 : 30) : -20, id = [w, h, foot, side, up].join();
    if (id === lastOffset) return;
    lastOffset = id;
    camera.aspect = w / h;
    camera.setViewOffset(w, h, side, up, w, h);
  }
  return {
    draw,
    resize(w, h, foot) { size = [w, h, foot]; renderer.setSize(w, h, false); zoom = Math.max(1, 1.5 / (w / h)); },
    thumbnail() {
      draw({ cue: { visual: "guess", at: 25, span: [1, 1] }, u: 1 });
      card.hidden = true;
      canvas.style.transform = "translateY(110px)";
      for (const s of ["#side", "header"]) document.querySelector(s).style.display = "none";
      document.body.insertAdjacentHTML("beforeend", `<div class="thumb" style="right:auto;left:64px;top:35%">AI guesses first,<br><span>checks later</span></div>`);
    },
  };
}
