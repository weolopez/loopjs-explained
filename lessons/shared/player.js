// Lesson player: builds the page around a scene and runs voice, captions and controls.
// A scene is { draw(view), resize(w, h), thumbnail() }. draw must depend only on `view`,
// so that scrubbing, tests and video rendering all show the same frame for the same time.
import { buildCues, cueIndex } from "/loopjs-explained/lessons/shared/timeline.js";
import { Voice } from "/loopjs-explained/lessons/shared/voice.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);

const SHELL = `
<canvas id="scene"></canvas>
<header><h1 id="chapter"></h1></header>
<div id="card" hidden></div>
<div id="sources" hidden></div><a id="cite" target="_blank" rel="noopener" hidden></a>
<aside id="side"><pre id="pseudo" aria-label="Simplified code for this step"></pre></aside>
<div id="start"><button type="button">Start lesson</button><p>With sound. Captions are available.</p></div>
<div id="cc"><p></p></div>
<footer><div id="controls">
  <button id="prev" type="button">Back</button><button id="play" type="button">Play</button><button id="next" type="button">Next</button>
  <input id="scrub" type="range" min="0" max="1000" value="0" aria-label="Position" />
  <button id="voice-toggle" type="button" aria-pressed="true" title="Voice (M)">Voice on</button>
  <button id="cc-toggle" type="button" aria-pressed="true" title="Captions (C)">CC on</button>
  <label>Speed <select id="rate"><option>0.75</option><option selected>1</option><option>1.25</option><option>1.5</option></select></label>
</div></footer>`;

export async function startLesson({ base, createScene }) {
  document.body.dataset.mode = "lesson";
  document.body.classList.toggle("video", new URLSearchParams(location.search).has("video"));
  document.body.insertAdjacentHTML("afterbegin", SHELL);
  const json = async (name, fallback) => {
    const r = await fetch(base + name);
    if (r.ok) return r.json();
    if (fallback) return fallback;
    throw new Error(`Missing ${base}${name}`);
  };
  const [script, data, recorded] = await Promise.all([json("lesson.json"), json("data.json"), json("voice/manifest.json", { lines: {} })]);
  document.title = script.title;
  const cues = buildCues(script, recorded.lines), lastCue = cues.at(-1);
  const lesson = { cues, duration: lastCue.start + lastCue.seconds, indexAt: (t) => cueIndex(cues, t) };
  const voice = new Voice(lesson, `${base}voice/`);
  const scene = await createScene({ canvas: $("scene"), card: $("card"), data, script });
  const state = { time: 0, playing: false, rate: 1, frozen: false };

  // Research links: a line with `cite` names its paper on screen, a line with `sources` lists them all.
  const refs = script.references ?? {}, bare = (url) => url.replace(/^https:\/\/(www\.)?/, "");
  $("sources").innerHTML = `<h2>Research</h2>${Object.entries(refs).map(([id, r]) => `<a href="${esc(r.url)}" target="_blank" rel="noopener"><img src="${base}qr/${id}.svg" alt="QR code for ${esc(r.title)}"><span><b>${esc(r.title)}</b><small>${esc(r.authors)}, ${r.year}</small><u>${esc(bare(r.url))}</u></span></a>`).join("")}`;
  let shown = -1;
  function draw() {
    const index = lesson.indexAt(state.time), cue = cues[index], elapsed = Math.max(0, state.time - cue.start);
    // u reaches 1 a little before the line ends, so the picture lands before the voice moves on.
    scene.draw({ cue, index, elapsed, u: Math.min(1, elapsed / (cue.seconds * 0.88)), time: state.time });
    $("scrub").value = Math.round((state.time / lesson.duration) * 1000);
    if (index === shown) return;
    shown = index;
    $("chapter").textContent = cue.chapter;
    $("cc").firstElementChild.textContent = cue.text;
    const ref = refs[cue.cite];
    $("cite").hidden = !ref;
    if (ref) { $("cite").href = ref.url; $("cite").innerHTML = `<b>${esc(ref.short)}</b> ${esc(ref.authors)}, ${ref.year}<u>${esc(bare(ref.url))}</u>`; }
    $("sources").hidden = !cue.sources;
    $("side").classList.toggle("empty", !cue.code);
    $("pseudo").innerHTML = cue.code ? script.codeBlocks[cue.code].map((l, i) => `<span class="${cue.highlight?.includes(i) ? "on" : ""}">${esc(l) || " "}</span>`).join("") : "";
  }
  function resize() {
    document.body.style.setProperty("--foot", `${document.querySelector("footer").offsetHeight}px`);
    scene.resize(innerWidth, innerHeight, document.querySelector("footer").offsetHeight);
  }
  function setPlaying(on) {
    state.playing = on;
    if (on) $("start").hidden = true; else voice.stop();
    $("play").textContent = on ? "Pause" : "Play";
  }
  function togglePlay() {
    if (!state.playing && state.time >= lesson.duration) state.time = 0;
    setPlaying(!state.playing);
  }
  function seekLine(i) { state.time = cues[Math.max(0, Math.min(cues.length - 1, i))].start; voice.stop(); }
  function step(n) {
    const i = lesson.indexAt(state.time);
    seekLine(n < 0 && state.time - cues[i].start > 1.5 ? i : i + n);
  }
  const toggle = (id, label, on) => { $(id).setAttribute("aria-pressed", String(on)); $(id).textContent = `${label} ${on ? "on" : "off"}`; };
  function setVoice(on) { voice.on = on; if (!on) voice.stop(); toggle("voice-toggle", "Voice", on); }
  function setCaptions(on) {
    $("cc").classList.toggle("off", !on); toggle("cc-toggle", "CC", on);
    try { localStorage.setItem("viz-captions", on ? "on" : "off"); } catch {}
  }
  const flipCaptions = () => setCaptions($("cc").classList.contains("off"));
  voice.blocked = () => { setPlaying(false); $("start").hidden = false; };
  $("start").querySelector("button").onclick = () => setPlaying(true);
  $("play").onclick = togglePlay;
  $("prev").onclick = () => step(-1);
  $("next").onclick = () => step(1);
  $("rate").onchange = (e) => (state.rate = Number(e.target.value));
  $("voice-toggle").onclick = () => setVoice(!voice.on);
  $("cc-toggle").onclick = flipCaptions;
  $("scrub").oninput = (e) => { setPlaying(false); $("start").hidden = true; state.time = (e.target.value / 1000) * lesson.duration; };
  addEventListener("keydown", (e) => {
    if (e.target.closest("input, select, button") || e.metaKey || e.ctrlKey) return;
    if (e.key === " ") { e.preventDefault(); togglePlay(); }
    if (e.key === "ArrowRight") step(1);
    if (e.key === "ArrowLeft") step(-1);
    if (e.key === "m") setVoice(!voice.on);
    if (e.key === "c") flipCaptions();
  });
  addEventListener("resize", resize);
  let saved = "on";
  try { saved = localStorage.getItem("viz-captions") ?? "on"; } catch {}
  setCaptions(saved !== "off");
  resize();

  let last = performance.now();
  requestAnimationFrame(function frame(now) {
    if (state.frozen) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (state.playing) {
      state.time = voice.advance(state.time, dt, state.rate);
      if (state.time >= lesson.duration) { state.time = lesson.duration; setPlaying(false); }
    }
    draw();
    requestAnimationFrame(frame);
  });
  // The contract used by web/render_video.mjs and web/test_lesson.mjs.
  window.__viz = { state, lesson, voice, data, setPlaying, seekLine, renderAt(t) { state.time = t; draw(); }, thumbnail() { state.frozen = true; scene.thumbnail(); } };
}
