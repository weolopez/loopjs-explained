// Scene for "Same AI, four times faster". Sizes, scores, speeds and step counts come from data.json.
import { createKit, createScores, C, INK, ramp, clamp01, lerp } from "/loopjs-explained/lessons/shared/kit.js";

export function createScene({ canvas, card, data }) {
  const kit = createKit({ canvas, card }, ["window", "sizes", "steps", "race", "scores", "guess", "cost"]), { THREE, groups, makeText, makeBox, look, setCard } = kit;
  const many = (n, f) => Array.from({ length: n }, (_, i) => f(i)), passed = (k) => data.runs[k].pass.reduce((a, b) => a + b, 0);

  /* A browser window with a model inside. */
  const w = groups.window, frame = many(3, () => makeBox(w)), dots = many(3, () => makeBox(w)), core = new THREE.InstancedMesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), new THREE.MeshStandardMaterial({ roughness: 0.4 }), 125), dummy = new THREE.Object3D(), winText = many(3, () => makeText(w)), tint = new THREE.Color();
  core.frustumCulled = false; w.add(core);
  function drawWindow(cue, u) {
    frame[0](0, 0, 12, 7.4, { color: C.dim, d: 0.4, z: -1.6 }); frame[1](0, 3.95, 12, 0.7, { color: C.plate, d: 0.5, z: -1.5 }); frame[2](0.7, 3.95, 8.6, 0.36, { color: C.bg, d: 0.2, z: -1.2 });
    dots.forEach((d, i) => d(-5.5 + i * 0.42, 3.95, 0.24, 0.24, { color: [C.orange, C.gold, C.teal][i], d: 0.2, z: -1.2 }));
    const a = 0.5 + u * 0.7, x0 = cue.goals ? -2.6 : 0;
    for (let i = 0; i < 125; i++) {
      const p = [i % 5, Math.floor(i / 5) % 5, Math.floor(i / 25)].map((v) => (v - 2) * 0.62), g = cue.goals ? 1 : ramp(u * 1.4 - i / 300, 0, 0.3);
      dummy.position.set(x0 + p[0] * Math.cos(a) - p[2] * Math.sin(a), p[1] - 0.1, p[0] * Math.sin(a) + p[2] * Math.cos(a) + 0.6);
      dummy.rotation.y = -a; dummy.scale.setScalar(Math.max(0.001, g)); dummy.updateMatrix(); core.setMatrixAt(i, dummy.matrix);
      core.setColorAt(i, tint.set(i % 7 === 0 ? C.gold : C.teal));
    }
    core.instanceMatrix.needsUpdate = core.instanceColor.needsUpdate = true;
    const on = (t) => (cue.ask ? 1 : ramp(u, t, t + 0.1));
    winText[0](cue.goals ? "small" : "", 0.6, 1.5, 1.05, { left: true, color: INK.gold, opacity: on(0.2) });
    winText[1](cue.goals ? "fast" : "", 0.6, 0, 1.05, { left: true, color: INK.teal, opacity: on(0.45) });
    winText[2](cue.goals ? (cue.ask ? "still right?" : "right?") : "", 0.6, -1.5, cue.ask ? 0.78 : 1.05, { left: true, color: INK.orange, opacity: on(0.75) });
    look(0, -0.1, 23, 2, 1.2);
  }

  /* Download size on the left of each column, tasks passed on top. */
  const COLS = { full: ["full size", "full", C.plate], all4: ["4 bits", "all_4bit", C.gold], attn8: ["4 and 8 bits", "unfused", C.teal] }, cols = many(3, () => ({ box: makeBox(groups.sizes), text: many(3, () => makeText(groups.sizes)) }));
  function drawSizes(cue, u) {
    cols.forEach((c, i) => {
      const id = cue.show[i], last = i === cue.show.length - 1 && !cue.settled, g = !id ? 0 : last ? ramp(u, 0.08, 0.4) : 1, x = (i - (cue.show.length - 1) / 2) * 5.8, y0 = -3, gb = id ? data.bytes[id] / 1e9 : 0, h = gb * 1.9 * g;
      const [name, run, color] = COLS[id] ?? ["", "full", C.plate], seen = last ? ramp(u, 0.7, 0.8) : 1;
      c.box(x, y0 + h / 2, 2.8, h, { color, d: 2, opacity: id === "full" && cue.settled ? 0.6 : 1 });
      c.text[0](name, x, y0 - 0.7, 0.68, { color: INK.muted, z: 1.2 });
      c.text[1](id ? `${gb.toFixed(id === "attn8" ? 2 : 1)} GB` : "", x, y0 + h + 0.6, 0.78, { opacity: g });
      c.text[2](id ? `passes ${passed(run)} of 30` : "", x, y0 + h + 1.6, 0.68, { color: INK.gold, opacity: seen });
    });
    look(0, -0.2, 26, 2.6, 1.8);
  }

  /* One dot per step: 14,425, then 1,644. */
  const { unfused: MANY, fused: FEW } = data.steps, PER = 170, field = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.06, 0.06), new THREE.MeshStandardMaterial({ roughness: 0.5 }), MANY), stepText = many(2, () => makeText(groups.steps));
  field.frustumCulled = false; groups.steps.add(field);
  const many2 = Math.ceil(MANY / PER), FEWPER = 60, few2 = Math.ceil(FEW / FEWPER);
  function drawSteps(cue, u) {
    const m = cue.merge ? ramp(u, 0.3, 0.72) : 0, wave = cue.merge ? -1 : ((u * 2.2) % 1) * MANY;
    for (let i = 0; i < MANY; i++) {
      const j = Math.floor((i / MANY) * FEW), ax = ((i % PER) - PER / 2) * 0.098, ay = (many2 / 2 - Math.floor(i / PER)) * 0.098, bx = ((j % FEWPER) - (FEWPER - 1) / 2) * 0.26, by = ((few2 - 1) / 2 - Math.floor(j / FEWPER)) * 0.26;
      const lead = Math.floor((j * MANY) / FEW), hidden = m > 0.98 && i - lead > 1, near = wave >= 0 && wave - i > 0 && wave - i < 500;
      dummy.position.set(lerp(ax, bx, m), lerp(ay, by, m) + 0.5, 0); dummy.rotation.y = 0;
      dummy.scale.setScalar(hidden ? 0.001 : lerp(near ? 1.7 : 1, 2.6, m)); dummy.updateMatrix(); field.setMatrixAt(i, dummy.matrix);
      field.setColorAt(i, tint.set(near ? C.gold : C.plate).lerp(new THREE.Color(C.teal), m));
    }
    field.instanceMatrix.needsUpdate = field.instanceColor.needsUpdate = true;
    stepText[0](`${MANY.toLocaleString("en-US")} steps`, 0, -4.7, 0.95, { color: INK.text, opacity: 1 - ramp(m, 0, 0.4) });
    stepText[1](`${FEW.toLocaleString("en-US")} steps`, 0, -4.7, 0.95, { color: INK.teal, opacity: ramp(m, 0.6, 1) });
    look(cue.code ? 1.4 : 0, cue.code ? -0.6 : -1, cue.code ? 34 : 30, 1, 1);
  }

  /* Two versions writing at their measured speeds, for the same time. */
  const LANES = { unfused_no_drafts: "old version", no_drafts: "new version", unfused: "old version, with guesses", control: "new version, with guesses" }, SECONDS = 5, lanes = many(2, () => ({ boxes: many(135, () => makeBox(groups.race)), name: makeText(groups.race), speed: makeText(groups.race) }));
  function drawRace(cue, u) {
    cue.lanes.forEach((id, k) => {
      const speed = data.median[id], y = 2.5 - k * 4.9, done = speed * SECONDS * clamp01((u - 0.08) / 0.85), color = k ? C.teal : C.plate, lane = lanes[k];
      lane.name(LANES[id], -8.4, y + 1.05, 0.68, { left: true, color: k ? INK.text : INK.muted });
      lane.speed(`${Math.round(speed)} tokens a second`, 8.4 - 6.6, y + 1.05, 0.68, { left: true, color: INK.gold, opacity: ramp(u, 0.35, 0.5) });
      lane.boxes.forEach((b, i) => b(-8.2 + (i % 45) * 0.375, y - Math.floor(i / 45) * 0.75, i < done ? 0.3 : 0, 0.55, { color, d: 0.4 }));
    });
    look(0, -0.4, 24.5, 1.2, 1.4);
  }

  const NAMES = { unfused_no_drafts: "old version", no_drafts: "new version" }, board = createScores(kit, groups.scores), drawScores = (cue, u) => board(cue.rows.map((r) => ({ name: NAMES[r], pass: data.runs[r].pass })), u, cue);

  /* Guessing: four suggestions, checked in one go. Illustration of the method. */
  const words = many(6, () => ({ box: makeBox(groups.guess), text: makeText(groups.guess) })), beam = makeBox(groups.guess), guessText = many(2, () => makeText(groups.guess));
  function drawGuess(cue, u) {
    const check = cue.settled ? 1 : ramp(u, 0.45, 0.7);
    ["const", "rows", "=", "Array", ".", "from"].forEach((t, i) => {
      const x = (i - 2.5) * 2.9, own = i < 2, on = own || cue.settled ? 1 : ramp(u, 0.12 + i * 0.05, 0.2 + i * 0.05), ok = !own && check > (i - 1) / 5;
      words[i].box(x, 0.4, 2.6, 1.25, { color: own ? C.plate : ok ? C.teal : C.gold, opacity: on, d: 0.5 }); words[i].text(t, x, 0.4, 0.66, { color: own ? INK.text : INK.dark, opacity: on, z: 0.8 });
    });
    beam(2.9, -0.75, 11.2 * check, 0.18, { color: C.teal, d: 0.4 });
    guessText[0]("already written", -5.8, 1.9, 0.6, { color: INK.muted }); guessText[1](check > 0.95 ? "checked in one go" : "guesses", 2.9, 1.9, 0.68, { color: check > 0.95 ? INK.teal : INK.gold, opacity: cue.settled ? 1 : ramp(u, 0.2, 0.3) });
    look(0, -0.6, 25, 1.4, 1.6);
  }

  /* Time for one run through the list, with and without guesses. */
  const costs = many(4, () => ({ box: makeBox(groups.cost), name: makeText(groups.cost), value: makeText(groups.cost) })), costText = many(2, () => makeText(groups.cost));
  function drawCost(cue, u) {
    [["unfused_no_drafts", 0.14], ["unfused", 0.28], ["no_drafts", 0.6], ["control", 0.76]].forEach(([id, at], i) => {
      const ms = data.msPerPass[id], y = 3.1 - i * 1.45 - (i > 1 ? 1.6 : 0), on = ramp(u, at, at + 0.12), len = ms * 0.05 * on;
      costs[i].name(i % 2 ? "with guesses" : "no guesses", -8.4, y, 0.62, { left: true, color: INK.muted }); costs[i].box(-3 + len / 2, y, len, 0.85, { color: i % 2 ? C.orange : C.teal });
      costs[i].value(`${ms} ms`, -3 + len + 0.35, y, 0.68, { left: true, opacity: on });
    });
    costText[0]("old version", -8.4, 4.4, 0.72, { left: true }); costText[1]("new version", -8.4, -0.1, 0.72, { left: true });
    look(0, -0.1, 27.5, 1, 1.2);
  }

  const m = data.median, rows = [["Merge the steps", `${Math.round(m.unfused_no_drafts)} to ${Math.round(m.no_drafts)} tokens a second`, `${passed("unfused_no_drafts")} to ${passed("no_drafts")}`], ["Fewer bits", "3.0 GB to 1.14 GB", `${passed("full")} to ${passed("unfused")}`], ["Guess ahead, now", `${Math.round(m.no_drafts)} to ${Math.round(m.control)} tokens a second`, `${passed("no_drafts")} to ${passed("control")}`]], good = [["good", "good"], ["good", "bad"], ["bad", ""]];
  const summaryCard = (cue, u) => setCard("wide", `<table><tr><th>Shortcut</th><th>What it changed</th><th>Tasks passed</th></tr>${rows.map((r, i) => `<tr class="${u > [0.08, 0.36, 0.6][i] ? "" : "later"}"><td>${r[0]}</td><td class="${good[i][0]}">${r[1]}</td><td class="${good[i][1]}">${r[2]}</td></tr>`).join("")}</table>`);

  return kit.lesson(
    { window: ["window", drawWindow], sizes: ["sizes", drawSizes], steps: ["steps", drawSteps], race: ["race", drawRace], scores: ["scores", drawScores], guess: ["guess", drawGuess], cost: ["cost", drawCost], summary: [null, summaryCard] },
    { cue: { visual: "steps", merge: true }, u: 1, shift: -470, html: "Same AI,<br><span>4x faster</span>" },
  );
}
