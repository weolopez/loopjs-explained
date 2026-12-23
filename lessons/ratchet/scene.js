// Scene for "Our AI improved itself. Nothing changed." Scores, log entries, notes and counts come from data.json.
import { createKit, createScores, C, INK, esc, ramp, clamp01, lerp } from "/loopjs-explained/lessons/shared/kit.js";

export function createScene({ canvas, card, data }) {
  const kit = createKit({ canvas, card }, ["gear", "scores", "standin", "drift", "same", "drawer"]), { THREE, groups, makeText, makeBox, look, setCard } = kit;
  const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));

  /* A ratchet wheel: slanted teeth, and a catch that drops behind each one. */
  const N = 12, R = 3.1, TOOTH = 0.75, STEP = (Math.PI * 2) / N, outline = new THREE.Shape();
  for (let i = 0; i < N; i++) { // turning clockwise is easy: each tooth rises slowly, then drops
    const a = -i * STEP, at = (r, x) => [Math.cos(x) * r, Math.sin(x) * r];
    if (!i) outline.moveTo(...at(R, a));
    outline.lineTo(...at(R + TOOTH, a));
    outline.lineTo(...at(R, a - STEP));
  }
  const hole = new THREE.Path(); hole.absarc(0, 0, 0.7, 0, Math.PI * 2, true); outline.holes.push(hole);
  const wheel = new THREE.Mesh(new THREE.ExtrudeGeometry(outline, { depth: 0.9, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.06, bevelSegments: 2 }), new THREE.MeshStandardMaterial({ color: C.teal, roughness: 0.4, metalness: 0.15 }));
  const spot = new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 14), new THREE.MeshStandardMaterial({ color: C.gold })), catchArm = new THREE.Group(), arm = new THREE.Mesh(new THREE.BoxGeometry(3, 0.42, 0.9), new THREE.MeshStandardMaterial({ color: C.gold, roughness: 0.4 }));
  spot.position.set(0, 2.2, 1); wheel.add(spot);
  arm.position.set(-1.5, 0, 0.45); catchArm.add(arm); catchArm.position.set(R + 2.75, 2.15, 0);
  groups.gear.add(wheel, catchArm);
  const gearText = many(2, () => makeText(groups.gear));
  function drawGear(cue, u) {
    const t = clamp01(u / 0.9) * cue.turns, whole = Math.min(cue.turns, Math.floor(t)), part = t - whole;
    let turned = whole + (whole < cue.turns ? ramp(part, 0.25, 0.85) : 0), lift = whole < cue.turns ? Math.sin(Math.PI * clamp01((part - 0.25) / 0.6)) : 0;
    if (cue.slip) { const push = ramp(u, 0.1, 0.4) * (1 - ramp(u, 0.6, 0.75)); turned = 0.55 * push; lift = 0.6 * push; }
    wheel.rotation.z = -turned * STEP;
    wheel.material.color.set(cue.slip && u > 0.55 ? C.orange : C.teal);
    catchArm.rotation.z = 0.32 - 0.2 * lift;
    gearText[0](cue.slip ? (u > 0.6 ? "not kept" : "") : whole ? `kept: ${whole}` : "", 6.3, -1.7, 0.95, { color: cue.slip ? INK.orange : INK.gold, z: 1.5 });
    look(2, -0.9, cue.code ? 27 : 25, 3.4, 1.8);
  }

  const NAMES = { control: "with the notes", notes_blank: "notes erased", notes_in_prompt: "notes inside the request", all_4bit: "old version of the model", unfused: "new version of the model" }, board = createScores(kit, groups.scores);
  const drawScores = (cue, u) => board(cue.rows.map((r) => ({ name: NAMES[r], pass: data.runs[r].pass })), u, cue);

  /* The test, with a script in the model's seat. */
  const s = groups.standin, seat = many(3, () => makeBox(s)), script = makeBox(s), real = new THREE.Mesh(new THREE.IcosahedronGeometry(1.5, 1), new THREE.MeshStandardMaterial({ color: C.teal, flatShading: true, roughness: 0.4 })), standText = many(4, () => makeText(s)), scriptLines = many(3, () => makeBox(s));
  s.add(real);
  function drawStandin(cue, u) {
    const inTest = cue.code ? 1 : ramp(u, 0.5, 0.75);
    seat[0](-2.9, -2.2, 6.4, 0.4, { color: C.plate, d: 3 }); seat[1](-5.9, 0, 0.4, 4.1, { color: C.plate, d: 3 }); seat[2](0.1, 0, 0.4, 4.1, { color: C.plate, d: 3 });
    script(-2.9, lerp(4.5, -0.6, inTest), 2.5, 2.7, { color: C.gold, d: 0.5, opacity: inTest });
    scriptLines.forEach((b, i) => b(-2.9 - (i % 2) * 0.25, lerp(4.5, -0.6, inTest) + 0.7 - i * 0.65, 1.7 - (i % 2) * 0.5, 0.2, { color: C.bg, d: 0.1, z: 0.35, opacity: inTest }));
    real.position.set(5, 0, 0); real.rotation.set(0.4, 0.5 + u * 0.8, 0);
    standText[0]("the test", -2.9, 3, 0.8, { color: INK.muted });
    standText[1](inTest > 0.8 ? "a script" : "", -2.9, -3.1, 0.75, { color: INK.gold, z: 1.6 });
    standText[2]("the real model", 5, cue.code ? -3.1 : 3, 0.8, { color: INK.teal });
    standText[3]("not in the test", 5, -3.1, 0.7, { color: INK.orange, opacity: cue.code ? 0 : inTest });
    look(0.4, -0.6, 23, 1.8, 1.6);
  }

  /* A sketch of the trap the paper describes. No numbers, because these are not data. */
  const cols = many(8, () => [makeBox(groups.drift), makeBox(groups.drift)]), driftText = many(3, () => makeText(groups.drift));
  function drawDrift(cue, u) {
    cols.forEach(([a, b], i) => {
      const on = ramp(u, 0.12 + i * 0.08, 0.2 + i * 0.08), x = (i - 3.5) * 1.85, own = 4.2 * on, job = (3.6 - i * 0.38) * on;
      a(x - 0.38, -2.2 + own / 2, 0.66, own, { color: C.teal }); b(x + 0.38, -2.2 + job / 2, 0.66, job, { color: C.orange });
    });
    driftText[0]("its own tests", -3.4, 3, 0.75, { color: INK.teal }); driftText[1]("the real job", 3.4, 3, 0.75, { color: INK.orange });
    driftText[2]("a sketch, not data", 0, -3.1, 0.55, { color: INK.muted });
    look(0, -0.5, 23, 1.4, 1.4);
  }

  /* Thirty pairs of runs, with and without notes. */
  const pairs = many(30, () => [makeBox(groups.same), makeBox(groups.same)]), sameText = many(2, () => makeText(groups.same)), odd = data.tasks.indexOf(data.differs[0]);
  function drawSame(cue, u) {
    pairs.forEach(([a, b], i) => {
      const x = ((i % 10) - 4.5) * 1.6, y = (1 - Math.floor(i / 10)) * 1.7 + 0.8, on = ramp(u, 0.1 + i * 0.013, 0.2 + i * 0.013), other = i === odd, away = lerp(0.75, other ? 0.42 : 0.2, on);
      a(x - away, y, 0.36, 1.05, { color: other ? C.orange : C.teal }); b(x + away, y, 0.36, 1.05, { color: other ? C.orange : C.teal });
    });
    sameText[0](`${data.runs.notes_blank.sameAsControl} of 30: word for word the same`, 0, -2.6, 0.78, { color: INK.teal, opacity: ramp(u, 0.45, 0.55) });
    look(0, -0.3, 23.5, 1.4, 1.4);
  }

  /* The drawer: one sheet per task that had a note. Opened ones rise. */
  const sheets = many(24, () => ({ page: makeBox(groups.drawer), lines: many(2, () => makeBox(groups.drawer)) })), front = makeBox(groups.drawer), handle = makeBox(groups.drawer), drawerText = many(2, () => makeText(groups.drawer));
  function drawDrawer(cue, u) {
    const lift = cue.settled ? 1 : ramp(u, 0.75, 0.92);
    sheets.forEach(({ page, lines }, k) => {
      const open = data.opened.includes(data.guides[k]), x = (k - 11.5) * 0.66, y = -0.9 + (open ? 2.7 * lift : 0);
      page(x, y, 0.5, 2.5, { color: open && lift > 0.1 ? C.gold : C.plate, d: 0.5, z: 0 });
      lines.forEach((l, i) => l(x, y + 0.8 - i * 0.35, 0.3, 0.08, { color: C.bg, d: 0.05, z: 0.3 }));
    });
    front(0, -1.7, 17, 2.6, { color: C.plain, d: 0.5, z: 1.1 }); handle(0, -1.6, 2.4, 0.3, { color: C.gold, d: 0.5, z: 1.6 });
    drawerText[0](`${data.guides.length} tasks had a note`, -3.9, 4.1, 0.75, { color: INK.muted, opacity: cue.settled ? 0 : ramp(u, 0.5, 0.6) });
    drawerText[1](`${data.opened.length} opened`, 4.8, 4.1, 0.85, { color: INK.gold, opacity: lift });
    look(0, 0.2, 24, 1.2, 3);
  }

  /* Flat cards. */
  const on = (ok) => (ok ? "" : "later"), note = data.note.split("\n").filter((l) => /^\d\./.test(l));
  const short = ["Find the rows of the invoice table.", "Read cells with <b>row.cells[i]</b>, never row.cellAt().", "Remove the $ sign, then save the count and the total."];
  function noteCard(cue, u) {
    if (note.length !== short.length || !note[1].includes("row.cellAt()")) throw new Error("the note changed");
    const lines = short.map((t, i) => `<p class="slip ${on(cue.hand ? u > 0.45 : u > 0.45 + i * 0.13)}">${i + 1}. ${t}</p>`).join("");
    setCard("", cue.hand ? `<p class="big">The request</p><p class="slip" style="border-color:var(--lap2)">Add up the paid invoices for one region.</p>${lines}` : `<p class="big">Notes for invoice jobs</p>${lines}`);
  }
  const JOBS = { "invoices-triage": "Add up invoices", "skills-kv-filter": "Summarize a task list", "patch-to-skill": "Fix a small bug" };
  function logCard(cue, u) {
    const rows = data.ledger.slice(0, 3).map((e, i) => `<tr><td>${esc(JOBS[e.usecase_id])}</td><td class="good ${on(cue.live || u > 0.3 + i * 0.13)}">better</td><td class="good ${on(cue.live || u > 0.75)}">kept</td>${cue.live ? `<td class="bad ${on(u > 0.72)}">${data.liveAfterNotes[i] ? "passed" : "failed"}</td>` : ""}</tr>`);
    setCard("wide", `<table><tr><th>Job</th><th>Score in the log</th><th>Notes</th>${cue.live ? "<th>Real model</th>" : ""}</tr>${rows.join("")}</table>`);
  }
  const needsCard = (cue, u) => setCard("", ["The real model in the test", "Tasks that nobody tuned it on", "A run without the change"].map((t, i) => `<p class="slip ${on(u > [0.22, 0.45, 0.66][i])}">${i + 1}. ${t}</p>`).join(""));

  return kit.lesson(
    { gear: ["gear", drawGear], scores: ["scores", drawScores], standin: ["standin", drawStandin], drift: ["drift", drawDrift], same: ["same", drawSame], drawer: ["drawer", drawDrawer], note: [null, noteCard], log: [null, logCard], needs: [null, needsCard] },
    { cue: { visual: "gear", turns: 3 }, u: 0.05, shift: -400, html: "Our AI<br>got better.<br><span>Or did it?</span>" },
  );
}
