// Narrated lesson: turns a position in time into "what should be on screen".
import * as THREE from "three";
import { buildCues, cueIndex } from "/loopjs-explained/lessons/shared/timeline.js";

const LAYERS = 28;
const esc = (s) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);

const CODE = {
  outer: [
    "while not done:",
    "    scores = model(tokens)",
    "    best = argmax(scores)",
    "    tokens.append(best)",
  ],
  inner: [
    "def model(tokens):",
    "    x = start = to_array(tokens[-1])",
    "",
    "    for lap in [1, 2]:",
    "        if lap == 2: x = mix(start, x)",
    "        for layer in layers:  # 28",
    "            x = layer(x, cache)",
    "",
    "    return scores_for(x)  # 40,960",
  ],
};

const CAMERAS = {
  core: [[0, 3.4, 8.5], [0, 0.9, 0]],
  wide: [[0, 8, 17], [0, 0.2, 0]],
  above: [[0, 11, 13.5], [0, -1.4, 0]],
  late: [[8.5, 5.5, 14], [3, -0.5, 0.8]],
  lap2: [[4, 8.5, 18], [1.4, 0.4, 0]],
  front: [[0, 5, 16], [0, 0.6, 0]],
};

const INVOICES = [
  ["INV-01", "us-east", "paid", 420], ["INV-02", "us-east", "pending", 180], ["INV-03", "eu-central", "paid", 310],
  ["INV-04", "us-east", "paid", 275], ["INV-05", "us-west", "refunded", 95],
];

export class Lesson {
  constructor(script, data, timeline, recorded = {}) {
    this.data = data;
    this.T = timeline;
    this.cues = buildCues(script, recorded);
    const last = this.cues.at(-1);
    this.duration = last.start + last.seconds;
    this.text = data.tokens.slice(data.promptTokens).map((t) => t.text);
  }

  indexAt(time) { return cueIndex(this.cues, time); }

  /** Everything the scene needs for one moment. */
  at(time) {
    const index = this.indexAt(time), cue = this.cues[index];
    const elapsed = Math.max(0, time - cue.start), u = Math.min(1, elapsed / (cue.seconds * 0.88));
    const show = new Set(cue.show ?? []);
    return {
      cue, index, u, show, elapsed,
      t: this.tokenTime(cue.at, u),
      plates: cue.reveal === "plates" ? u * LAYERS : show.has("plates") ? LAYERS : 0,
    };
  }

  tokenTime(at, u) {
    if (!at) return 0;
    const { read, lap1, blend, lap2 } = this.T;
    const [a, b, span] = { read: [0, read, 1], lap1: [read, lap1, LAYERS], blend: [lap1, blend, 1], lap2: [blend, lap2, LAYERS], emit: [lap2, 1, 1] }[at[0]];
    return a + (b - a) * ((at[1] + (at[2] - at[1]) * u) / span);
  }

  /** Camera glides from the previous line's view during the first two seconds. */
  camera({ cue, index, elapsed }, scale, still, pos, target) {
    const last = (i) => { for (; i >= 0; i--) if (this.cues[i].camera) return CAMERAS[this.cues[i].camera]; return CAMERAS.core; };
    const to = last(index), from = index && !cue.card ? last(index - 1) : to;
    const k = still ? 1 : THREE.MathUtils.smoothstep(elapsed, 0, 2);
    pos.fromArray(from[0]).lerp(new THREE.Vector3(...to[0]), k);
    target.fromArray(from[1]).lerp(new THREE.Vector3(...to[1]), k);
    pos.sub(target).multiplyScalar(scale).add(target);
  }

  codeHtml(cue) {
    if (!cue.code) return "";
    return CODE[cue.code].map((l, i) => `<span class="${cue.highlight?.includes(i) ? "on" : ""}">${esc(l) || " "}</span>`).join("");
  }

  /** Flat 2D cards for ideas that do not need 3D. `step` limits redraws. */
  card({ cue, u }) {
    if (!cue.card) return { step: "", html: "" };
    const upTo = cue.tokens ? Math.floor(cue.tokens[0] + (cue.tokens[1] - cue.tokens[0]) * Math.min(1, u / (cue.typedBy ?? 1))) : 0;
    const make = { table: () => this.askCard(), answer: () => this.answerCard(), typing: () => this.typingCard(upTo, cue),
      chips: () => this.chipsCard(""), "chips-next": () => this.chipsCard('<span class="chip next">?</span>'), function: () => this.functionCard() };
    return { step: `${cue.id}:${upTo}`, html: make[cue.card]() };
  }

  table(answer) {
    const rows = INVOICES.map(([id, region, status, amount]) => {
      const hit = region === "us-east" && status === "paid";
      return `<tr class="${answer ? (hit ? "hit" : "miss") : ""}"><td>${id}</td><td>${region}</td><td>${status}</td><td>$${amount}</td></tr>`;
    }).join("");
    return `<table><thead><tr><th>ID</th><th>Region</th><th>Status</th><th>Amount</th></tr></thead><tbody>${rows}</tbody></table>`;
  }
  askCard() { return `<p class="ask">“Add up the <b>paid</b> invoices for <b>us-east</b>.”</p>${this.table(false)}`; }
  answerCard() { return `${this.table(true)}<p class="sum">2 invoices, $695</p>`; }

  typingCard(upTo, cue) {
    const from = 23; // first token of JavaScript in this reply
    const old = this.text.slice(from, Math.min(upTo, cue.tokens[0])).join(""), fresh = this.text.slice(cue.tokens[0], upTo).join("");
    return `<pre>${esc(old)}<mark>${esc(fresh)}</mark><i></i></pre>`;
  }
  chipsCard(extra) {
    const list = this.text.slice(28, 40).map((t) => `<span class="chip">${esc(t)}</span>`).join("");
    return `<div class="chips">${list}${extra}</div>`;
  }
  functionCard() {
    const rows = this.data.loops[1][40].slice(0, 3).map(([id, p]) =>
      `<div class="score"><code>${esc(this.data.vocab[String(id)].trim())}</code><i style="--p:${p * 100}%"></i></div>`).join("");
    return `<div class="fn"><div><small>tokens in</small><code>…[data-testid="invoices-grid"]</code></div><b>model( )</b><div><small>scores out</small>${rows}<small>and 40,957 more</small></div></div>`;
  }
}
