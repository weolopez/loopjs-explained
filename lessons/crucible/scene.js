// Scene for "We hid the answers from our AI". Scores, replies and results come from data.json.
import { createKit, createScores, C, INK, esc, ramp, clamp01, lerp } from "/loopjs-explained/lessons/shared/kit.js";

const NAMES = { original: "everything on", control: "everything on, again", one_turn: "one turn", feedback_none: "all feedback hidden", error_text_hidden: "error text hidden", page_in_prompt: "page added to the request" };

export function createScene({ canvas, card, data }) {
  const kit = createKit({ canvas, card }, ["loop", "tasks", "scores", "strong"]), { groups, makeText, makeBox, look, setCard } = kit;
  const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));

  /* The loop: model, harness, page. Code goes right on the upper track, the result comes back on the lower one. */
  const g = groups.loop, model = makeBox(g), gate = makeBox(g), page = makeBox(g), tracks = many(2, () => makeBox(g)), packet = makeBox(g), blindfold = makeBox(g), packetText = makeText(g), names = many(4, () => makeText(g));
  const lines = many(4, () => makeBox(g)), extras = many(2, () => ({ box: makeBox(g), text: makeText(g) }));
  function drawLoop(cue, u) {
    const X = 6.6, turns = cue.oneTurn ? 1 : 2, t = clamp01(u * 1.02) * turns, p = t >= turns ? 1 : t % 1, going = p < 0.5, k = ramp(going ? p / 0.5 : (p - 0.5) / 0.5, 0.1, 0.9);
    const y = going ? 1.5 : -1.5, x = going ? lerp(-X + 1.6, X - 1.6, k) : lerp(X - 1.6, cue.oneTurn ? 1.5 : -X + 1.6, k), hidden = cue.blind && !going && x < 0.2;
    model(-X, 0, 2.9, 4.6, { color: C.teal, d: 1.6 });
    page(X, 0, 2.9, 4.6, { color: C.plate, d: 1.6 });
    many(4, (i) => lines[i](X, 1.4 - i * 0.85, i % 2 ? 1.4 : 1.9, 0.28, { color: C.teal, opacity: 0.55, d: 0.2, z: 1 }));
    gate(0, 0, 0.7, 6, { color: cue.harness ? C.gold : C.plain, opacity: cue.harness ? 0.95 : 0.75, d: 1.2, z: -0.6 });
    tracks.forEach((b, i) => b(0, i ? -1.5 : 1.5, 2 * X - 2.9, 0.07, { color: C.plain, d: 0.1, z: -0.2 }));
    const stopped = cue.oneTurn && !going;
    packet(x, y, 3, 1.15, { color: going ? C.gold : hidden ? C.dim : stopped ? C.orange : C.teal, d: 0.7, z: 0.7 });
    packetText(going ? "code" : hidden ? "done" : "result", x, y, 0.72, { color: hidden ? INK.muted : INK.dark, z: 1.3 });
    blindfold(-X, 0.7, 3.2, 1, { color: C.bg, d: 0.5, z: 1.1, opacity: cue.blind ? ramp(u, 0.05, 0.2) : 0 });
    const labelY = cue.code ? -3 : 3.1;
    names[0](cue.names ? "LoopJS" : "the model", -X, labelY, 0.75, { z: 1 });
    names[1]("the page", X, labelY, 0.75, { z: 1 });
    names[2](cue.names ? "Crucible" : cue.harness ? "the harness" : "", 0, 3.75, 0.8, { color: INK.gold, z: 1 });
    names[3](cue.oneTurn ? (u > 0.55 ? "stop: only one turn" : "") : "", 0, -3.7, 0.75, { color: INK.orange, z: 1 });
    ["the page", "the saved data"].forEach((s, i) => {
      const on = cue.extra ? ramp(u, 0.35 + i * 0.2, 0.5 + i * 0.2) : 0, yy = -3.4 - i * 1.15;
      extras[i].box(-X + 1.3, yy, 5.4 * on, 0.95, { color: C.orange, opacity: on, d: 0.5 });
      extras[i].text(on > 0.6 ? `+ ${s}` : "", -X + 1.3, yy, 0.58, { color: INK.dark, z: 0.8 });
    });
    look(cue.code ? 0.8 : 0, cue.extra ? -0.9 : cue.code ? 0.3 : -0.4, cue.extra ? 25.5 : cue.code ? 26.5 : 24, 1.5, 1.6);
    if (cue.close) { names.forEach((t) => t("", 0, 0, 1)); look(-X + 0.6, 0, 15, 1.6, 1); }
  }

  /* Thirty tasks. */
  const tiles = many(30, () => makeBox(groups.tasks)), taskText = many(3, () => makeText(groups.tasks));
  function drawTasks(cue, u) {
    tiles.forEach((b, i) => {
      const c = i % 10, r = Math.floor(i / 10), t = data.tasks[i], kind = /invoices/.test(t) ? 0 : /skills-kv|kv_sum/.test(t) ? 1 : /patch|coder/.test(t) ? 2 : 3, on = ramp(u, 0.05 + i * 0.01, 0.12 + i * 0.01);
      b((c - 4.5) * 1.5, (1 - r) * 1.5 + 0.9, 1.15 * on, 1.15 * on, { color: [C.teal, C.gold, C.orange, C.plate][kind], d: 0.6 });
    });
    ["add up invoices", "sum up a list", "fix a bug"].forEach((s, i) => taskText[i](s, (i - 1) * 6.6, -2.6, 0.68, { color: [INK.teal, INK.gold, INK.orange][i], opacity: ramp(u, 0.35 + i * 0.13, 0.45 + i * 0.13) }));
    look(0, -0.4, 23, 1.6, 1.6);
  }

  const scores = createScores(kit, groups.scores);
  const drawScores = (cue, u) => scores(cue.rows.map((r) => ({ name: r === "control" && cue.rows[0] === "control" ? NAMES.original : NAMES[r], pass: data.runs[r].pass })), u, cue);

  /* The published result for a stronger model. */
  const bars = many(2, () => ({ box: makeBox(groups.strong), name: makeText(groups.strong), value: makeText(groups.strong) }));
  function drawStrong(cue, u) {
    [["no check after an edit", 15, C.plate], ["code checked after every edit", 18, C.teal]].forEach(([name, v, color], i) => {
      const y = 1.8 - i * 3, on = ramp(u, 0.3 + i * 0.25, 0.5 + i * 0.25), w = v * 0.62 * on;
      bars[i].name(name, -7.6, y + 1.05, 0.7, { left: true });
      bars[i].box(-7.6 + w / 2, y, w, 0.95, { color });
      bars[i].value(`${v}%`, -7.6 + w + 0.4, y, 0.85, { left: true, opacity: on, color: INK.gold });
    });
    look(-0.6, -0.4, 24, 1.2, 1.2);
  }

  /* Flat cards with the model's own words. */
  const pick = (reply, start) => esc(reply.split("\n").find((l) => l.startsWith(start)) ?? "");
  const said = data.blind.hidden[2].match(/(\d+) paid invoices totaling (\$\d+)/), { count, total } = data.blind.expected, on = (ok) => (ok ? "" : "later");
  function inventedCard(cue, u) {
    const two = cue.part === 2, code = pick(data.blind.hidden[1], "const paid").replace("=> r", "=>\n  r").replace(" &amp;&amp; ", "\n  &amp;&amp; ");
    setCard("wide", `<p class="big">The code it wrote, blindfolded</p><pre class="code large">${code}</pre><p class="slip ${on(two || u > 0.72)}">What the code saved<br><b class="good">${count} invoice, $${total}</b></p><p class="slip ${on(two && u > 0.5)}">What the model reported<br><b class="bad">${said[1]} invoices, ${said[2]}</b></p>`);
  }
  const placeCard = (cue, u) => setCard("", `<p class="slip ${on(u > 0.35)}">Where the report belongs<br><b class="good">report:critical</b></p><p class="slip ${on(u > 0.72)}">Where the blindfolded model put it<br><b class="bad">kv_report</b></p>`);
  function stuckCard(cue, u) {
    const row = (i, at) => `<div class="${on(u > at)}"><p class="big" style="margin-bottom:6px">Try ${i + 1}</p><pre class="code large" style="margin-bottom:8px">${pick(data.stuck.replies[i], "const src")}</pre><p class="verdict bad ${on(u > at + 0.13)}" style="margin:0 0 26px">Error: Skill not found: patch:draft</p></div>`;
    setCard("wide", `<p class="big ${on(u > 0.08)}">${data.runs.control.tasksWithError} tasks hit an error. <b class="bad ${on(u > 0.26)}">Rescued: ${data.runs.control.rescued}</b></p>` + row(0, 0.42) + row(1, 0.78));
  }

  return kit.lesson(
    { loop: ["loop", drawLoop], tasks: ["tasks", drawTasks], scores: ["scores", drawScores], strong: ["strong", drawStrong], invented: [null, inventedCard], place: [null, placeCard], stuck: [null, stuckCard] },
    { cue: { visual: "loop", blind: true, close: true }, u: 0.42, shift: -330, html: "We hid<br>the answers<br><span>from our AI</span>" },
  );
}
