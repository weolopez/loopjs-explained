// Scene for "We compressed an AI until it broke". Weights, words, chances, sizes and results come from data.json.
import { createKit, C, INK, esc, ramp, clamp01, lerp, invoiceTask } from "/loopjs-explained/lessons/shared/kit.js";

export function createScene({ canvas, card, data }) {
  const kit = createKit({ canvas, card }, ["cloud", "sizes", "ruler", "chance", "parts"]), { THREE, groups, makeText, makeBox, look, setCard } = kit;
  const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  const { weights } = data.block, reach = Math.max(...weights.map(Math.abs));

  /* The model as a field of numbers, coloured by real weights. */
  const COLS = 46, ROWS = 26, field = new THREE.InstancedMesh(new THREE.BoxGeometry(0.34, 0.34, 0.34), new THREE.MeshStandardMaterial({ roughness: 0.5 }), COLS * ROWS), dot = new THREE.Object3D(), tint = new THREE.Color();
  field.frustumCulled = false;
  groups.cloud.add(field);
  const samples = many(7, () => makeText(groups.cloud));
  function drawCloud(cue, u) {
    for (let i = 0; i < COLS * ROWS; i++) {
      const c = i % COLS, r = Math.floor(i / COLS), w = weights[(i * 7 + r * 5) % 32] / reach, on = ramp(u * 1.5 - Math.hypot(c - COLS / 2, r - ROWS / 2) / 40, 0, 0.18);
      dot.position.set((c - COLS / 2) * 0.46, (r - ROWS / 2) * 0.46, w * 1.2 * on);
      dot.scale.setScalar(Math.max(0.001, on * (0.35 + 0.65 * Math.abs(w))));
      dot.updateMatrix();
      field.setMatrixAt(i, dot.matrix);
      field.setColorAt(i, tint.set(C.plate).lerp(new THREE.Color(w > 0 ? C.teal : C.orange), Math.abs(w)));
    }
    field.instanceMatrix.needsUpdate = field.instanceColor.needsUpdate = true;
    samples.forEach((t, i) => t(weights[i * 4 + 1].toFixed(4), [-6, 0, 6, -3, 3, -6, 6][i], [3, 3.6, 3, 0, 0, -3, -3][i], 0.95, { opacity: ramp(u, 0.35 + i * 0.05, 0.5 + i * 0.05), z: 2.2 }));
    look(0, 0, 22, 4 - 2 * u, -3);
  }

  /* Download sizes. */
  const GB = { full: data.bytes.full / 1e9, all4: data.bytes.all4 / 1e9, attn8: data.bytes.attn8 / 1e9 };
  const NAMES = { full: "full size", all4: "all 4-bit", attn8: "8-bit attention" };
  const bars = many(3, () => ({ box: makeBox(groups.sizes), name: makeText(groups.sizes), value: makeText(groups.sizes) })), target = makeBox(groups.sizes, { emissive: C.gold, emissiveIntensity: 0.4 }), targetText = makeText(groups.sizes);
  function drawSizes(cue, u) {
    const show = cue.show, k = 1.95, y0 = -2.6, gap = 5;
    bars.forEach((b, i) => {
      const id = show[i], x = (i - (show.length - 1) / 2) * gap, last = i === show.length - 1, g = !id ? 0 : last ? ramp(u, 0.08, 0.5) : 1;
      const h = id ? GB[id] * k * g : 0;
      b.box(x, y0 + h / 2, 2.6, h, { color: { full: C.plate, all4: C.gold, attn8: C.teal }[id], d: 2 });
      b.name(id ? NAMES[id] : "", x, y0 - 0.7, 0.7, { color: INK.muted, z: 1.2 });
      b.value(id ? `${GB[id].toFixed(id === "attn8" ? 2 : 1)} GB` : "", x, y0 + h + 0.7, 0.95, { opacity: g });
    });
    const goal = cue.goal ? ramp(u, 0.35, 0.65) : 0;
    target(0, y0 + k, 9 * goal, 0.08, { color: C.gold, d: 0.1, z: 1.4, opacity: goal });
    targetText("goal: about 1 GB", 2.1, y0 + k + 0.55, 0.62, { left: true, color: INK.gold, opacity: goal, z: 1.4 });
    look(0, -0.5, 24.5, 3, 2);
  }

  /* Thirty-two real numbers moving to the levels that a few bits can store. */
  const W = 15.5, LINE = 0, ticks = many(256, () => makeBox(groups.ruler)), beads = many(32, () => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 14), new THREE.MeshStandardMaterial({ roughness: 0.4 })); groups.ruler.add(m); return m; });
  const rulerText = many(4, () => makeText(groups.ruler)), tickText = many(16, () => makeText(groups.ruler));
  const low = Math.min(...weights), X = (v, bits) => ((v - low) / ((2 ** bits - 1) * data.block[bits].step) - 0.5) * W;
  function drawRuler(cue, u) {
    const bits = cue.bits, n = 2 ** bits, b = data.block[bits], x0 = (i) => (i / (n - 1) - 0.5) * W, showTicks = ramp(u, 0.05, 0.3), snap = cue.settled ? 1 : cue.stay ? 0 : ramp(u, 0.45, 0.8), sway = cue.sway ? ramp(u, 0.15, 0.35) * (1 - ramp(u, 0.6, 0.8)) : 0;
    ticks.forEach((t, i) => t(i < n ? x0(i) : 0, LINE - 0.55, bits === 4 ? 0.07 : 0.022, i < n ? (bits === 4 ? 1 : 0.8) : 0, { color: bits === 4 ? C.gold : C.teal, opacity: cue.settled ? 1 : showTicks, d: 0.07 }));
    tickText.forEach((t, i) => t(bits === 4 ? String(i) : "", x0(i), LINE - 1.5, 0.55, { color: INK.gold, opacity: cue.settled ? 1 : showTicks }));
    const seen = {};
    let error = 0;
    beads.forEach((m, i) => {
      const from = X(weights[i], bits), slot = b.levels[i] / (n - 1), to = (slot - 0.5) * W, key = b.levels[i], pile = (seen[key] = (seen[key] ?? -1) + 1);
      const start = LINE + 2.6 + (i % 4) * 0.52, end = LINE + 0.25 + pile * 0.44;
      m.position.set(lerp(from, to, ramp(snap, 0, 0.6) * (1 - sway)), lerp(start, end, ramp(snap, 0.3, 1)), 0);
      m.material.color.set(C.plate).lerp(new THREE.Color(bits === 4 ? C.gold : C.teal), 0.25 + 0.75 * snap);
      error += Math.abs(b.values[i] - weights[i]) / 32;
    });
    rulerText[0]("32 real numbers from the model", 0, LINE + 5, 0.6, { color: INK.muted });
    rulerText[1](`${bits} bits: ${n} levels`, 0, LINE - 2.7, 0.9, { color: bits === 4 ? INK.gold : INK.teal, opacity: cue.settled ? 1 : showTicks });
    rulerText[2](`average error: ${error.toFixed(5)}`, 0, LINE - 3.9, 0.68, { color: INK.text, opacity: cue.error ? ramp(u, cue.settled ? 0.1 : 0.75, cue.settled ? 0.3 : 0.9) : 0 });
    look(0, cue.code ? -0.5 : 0.1, cue.code ? 26.5 : 27.5, 1.2, 1.2);
  }

  /* How sure the model is about one choice, before and after. */
  const chanceRows = many(2, () => ({ title: makeText(groups.chance), items: many(2, () => ({ track: makeBox(groups.chance), box: makeBox(groups.chance), name: makeText(groups.chance), value: makeText(groups.chance) })) }));
  const chanceOf = (run, start) => data.runs[run].steps[data.runs[run].decision].top.find(([t]) => t === start)?.[1] ?? 0;
  function drawChance(cue, u) {
    [["full", "full size"], ["all4shifted", "4-bit"]].forEach(([run, title], r) => {
      const on = ramp(u, r ? 0.55 : 0.12, r ? 0.75 : 0.32), y = 2.6 - r * 4.7, row = chanceRows[r];
      row.title(title, -7.8, y + 1.25, 0.75, { left: true, color: r ? INK.gold : INK.muted });
      [[" t", "tbody"], ["'));\n", "stop here"]].forEach(([start, name], i) => {
        const p = chanceOf(run, start), it = row.items[i], yy = y - i * 1.25, w = 9;
        it.name(name, -7.8, yy, 0.78, { left: true, color: p > 0.5 ? (r ? INK.orange : INK.teal) : INK.muted });
        it.track(-2.2 + w / 2, yy, w, 0.7, { color: C.dim, d: 0.2, z: -0.3 });
        it.box(-2.2 + (w * p * on) / 2, yy, w * p * on, 0.8, { color: r ? C.orange : C.teal });
        it.value(p < 0.001 ? "about 0%" : `${(Math.floor(p * 1000) / 10).toFixed(1)}%`, 7.1, yy, 0.62, { left: true, opacity: on });
      });
    });
    look(0.8, 0.3, 24, 1.4, 1);
  }

  /* The 28 layers: attention is about a quarter of the numbers, the rest three quarters. */
  const slabs = many(28, () => [makeBox(groups.parts), makeBox(groups.parts)]), partText = many(5, () => makeText(groups.parts));
  function drawParts(cue, u) {
    const { attention, other } = data.numbers, share = attention / (attention + other), L = 11, H = 5.6, big = cue.eight, on = cue.settled ? 1 : ramp(u, 0.3, 0.75);
    slabs.forEach(([a, b], i) => {
      const y = -H / 2 + (i + 0.5) * (H / 28), lit = clamp01(on * 30 - i), w1 = L * share, grow = 0.75 * lit;
      const paint = (mine) => new THREE.Color(big ? C.gold : C.plate).lerp(new THREE.Color(C.teal), mine ? lit : 0);
      a(-L / 2 + w1 / 2, y, w1 - 0.12, 0.17, { color: paint(big === "attention"), d: 2 + (big === "attention" ? grow : 0) });
      b(-L / 2 + w1 + (L - w1) / 2, y, L - w1 - 0.12, 0.17, { color: paint(big === "other"), d: 2 + (big === "other" ? grow : 0) });
    });
    const x1 = -L / 2 + (L * share) / 2, x2 = L / 2 - (L * (1 - share)) / 2, bitsOf = (k) => (big === k && on > 0.4 ? "8 bits" : "4 bits");
    partText[0]("attention", x1, H / 2 + 1.5, 0.66, { z: 1.4 });
    partText[1]("the other layers", x2, H / 2 + 1.5, 0.66, { z: 1.4 });
    partText[2](big ? bitsOf("attention") : "", x1, H / 2 + 0.7, 0.66, { color: bitsOf("attention") === "8 bits" ? INK.teal : INK.gold, z: 1.4 });
    partText[3](big ? bitsOf("other") : "", x2, H / 2 + 0.7, 0.66, { color: bitsOf("other") === "8 bits" ? INK.teal : INK.gold, z: 1.4 });
    const extra = (data.numbers[big] ?? 0) * 0.5 / 1e9;
    partText[4](cue.cost ? `extra download: about ${extra.toFixed(2)} GB` : "", 0, -H / 2 - 1.1, 0.78, { opacity: ramp(u, 0.6, 0.8), z: 1.4 });
    look(0, -0.7, 24.5, 5, 3.4);
  }

  /* Flat cards. */
  const lineOf = (run) => data.runs[run].reply.split("\n").find((l) => l.startsWith("const rows"));
  function lineCard(cue, u) {
    const one = (run, name, shown) => {
      const l = esc(lineOf(run)).replace("Array.from(", "Array.from(\n  "), text = l.includes(" tbody tr") ? l.replace(" tbody tr", ` <span class="${shown ? "swap good" : ""}">tbody tr</span>`) : l.replace("]')", `]${shown ? '<span class="gap">missing</span>' : ""}')`);
      return `<p class="big">${name}</p><pre class="code large">${text}</pre>`;
    };
    setCard("wide", cue.runs.map((r, i) => `<div class="${i && u < 0.12 ? "later" : ""}">${one(r, { full: "Full size", all4shifted: "4-bit", attn8: "8-bit attention" }[r], i < cue.runs.length - 1 || u > 0.55)}</div>`).join(""));
  }
  function wrongCard(cue, u) {
    const show = (t, s) => `<p class="verdict ${u > t ? "" : "later"}">${s}</p>`;
    setCard("", `<p class="big">What the 4-bit model reported</p>${show(0.3, '<span class="bad">0 paid invoices, $0</span>')}<p class="big" style="margin-top:34px">The right answer</p>${show(0.68, '<span class="good">2 paid invoices, $695</span>')}`);
  }
  const TASKS = ["Add up invoices", "Summarize a task list", "Fix a small bug"];
  function boardCard(cue, u) {
    const names = { all4: "All 4-bit", all4shifted: "All 4-bit, rounded another way", attn8: "8-bit attention", later: "Same bits, later build" };
    const cells = cue.rows.length * 3, first = (cue.rows.length - 1) * 3, n = cue.rows.length === 1 || cue.all ? Math.floor(clamp01(u / 0.65) * (cells + 0.99)) : first + Math.floor(clamp01((u - 0.1) / 0.5) * 3.99);
    setCard("wide", `<table><tr><th>Version</th>${TASKS.map((t) => `<th>${t}</th>`).join("")}</tr>${cue.rows.map((r, i) => `<tr><td>${names[r]}</td>${data.results[r].map((x, j) => `<td class="${x.pass ? "good" : "bad"} ${i * 3 + j < n ? "" : "later"}">${x.pass ? "passed" : "failed"}</td>`).join("")}</tr>`).join("")}</table>`);
  }

  return kit.lesson(
    { cloud: ["cloud", drawCloud], sizes: ["sizes", drawSizes], ruler: ["ruler", drawRuler], chance: ["chance", drawChance], parts: ["parts", drawParts], line: [null, lineCard], wrong: [null, wrongCard], board: [null, boardCard], task: [null, (cue, u) => setCard("", invoiceTask(u > 0.5))] },
    { cue: { visual: "cloud" }, u: 0.34, html: "We squeezed<br>an AI until<br><span>it broke</span>" },
  );
}
