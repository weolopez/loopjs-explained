// Building blocks for lesson scenes. New scenes should start from createKit instead of copying an older scene.
// Used by squeeze, crucible, ratchet and runtime. Card styles are in cards.css.
import * as THREE from "three";

export const C = { bg: 0x0b191b, orange: 0xff9166, teal: 0x74e3c9, gold: 0xe6c677, plain: 0x2f5357, plate: 0x3d6a6c, dim: 0x1b3235 };
export const INK = { text: "#eef4ee", muted: "#a3b9b6", dark: "#0b191b", gold: "#e6c677", teal: "#74e3c9", orange: "#ff9166" };
export const esc = (s) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
export const ramp = (x, a, b) => THREE.MathUtils.smoothstep(x, a, b);
export const clamp01 = (x) => THREE.MathUtils.clamp(x, 0, 1);
export const lerp = THREE.MathUtils.lerp;

/** groupNames: one THREE.Group per 3D visual, shown only while that visual is drawn. */
export function createKit({ canvas, card }, groupNames) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200), target = new THREE.Vector3();
  scene.background = new THREE.Color(C.bg);
  const sun = new THREE.DirectionalLight(0xfff0dc, 2);
  sun.position.set(4, 9, 10);
  scene.add(new THREE.HemisphereLight(0xdff5ee, 0x24302c, 2.4), sun);
  const groups = Object.fromEntries(groupNames.map((k) => { const g = new THREE.Group(); scene.add(g); return [k, g]; }));

  const textures = new Map(), cube = new THREE.BoxGeometry(1, 1, 1);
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
  /** Returns put(text, x, y, height, { color, opacity, left, z }). Text always faces the camera. */
  function makeText(parent) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }));
    s.visible = false;
    parent.add(s);
    return (text, x, y, height, { color = INK.text, opacity = 1, left = false, z = 0.5 } = {}) => {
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
  /** Returns put(x, y, w, h, { color, opacity, d, z }) for a box centred on x, y. */
  function makeBox(parent, extra = {}) {
    const m = new THREE.Mesh(cube, new THREE.MeshStandardMaterial({ roughness: 0.5, transparent: true, ...extra }));
    m.visible = false;
    parent.add(m);
    return (x, y, w, h, { color = C.plain, opacity = 1, d = 0.7, z = 0 } = {}) => {
      m.visible = opacity > 0.01 && w > 0.005 && h > 0.005;
      m.position.set(x, y, z);
      m.scale.set(w, h, d);
      m.material.color.set(color);
      m.material.opacity = opacity;
    };
  }
  /** Look straight at x, y. dx and dy move only the camera, which shows some depth. */
  function look(x, y, distance, dx = 0, dy = 0) { camera.position.set(x + dx, y + dy, distance); target.set(x, y, 0); }

  let shownHtml = null, zoom = 1, size = [1, 1, 0], lastOffset = "";
  function setCard(kind, html) {
    if (html === shownHtml) return;
    shownHtml = html;
    card.hidden = !html;
    card.className = kind;
    card.innerHTML = html;
  }
  function offset(panel) { // keep the subject clear of the code panel and the footer
    const [w, h, foot] = size, side = panel && w > 760 ? 130 : 0, down = w > 760 ? foot / 2 + (panel ? (foot ? 0 : -30) : foot ? 25 : -10) : -20, id = [w, h, foot, side, down].join();
    if (id === lastOffset) return;
    lastOffset = id;
    camera.aspect = w / h;
    camera.setViewOffset(w, h, side, down, w, h);
  }

  /** visuals: { name: [groupName or null for a flat card, (cue, u) => void] }. thumb: { cue, u, html, shift }. */
  function lesson(visuals, thumb) {
    visuals = { ...visuals, blank: [null, () => setCard("", "")] };
    function draw({ cue, u }) {
      const [group, fn] = visuals[cue.visual];
      for (const [k, g] of Object.entries(groups)) g.visible = k === group;
      if (group) setCard("", "");
      fn(cue, u);
      camera.position.sub(target).multiplyScalar(zoom).add(target);
      camera.lookAt(target);
      offset(Boolean(cue.code));
      renderer.render(scene, camera);
    }
    return {
      draw,
      resize(w, h, foot) { size = [w, h, foot]; renderer.setSize(w, h, false); zoom = Math.max(1, 1.5 / (w / h)); },
      thumbnail() {
        draw({ cue: thumb.cue, u: thumb.u ?? 1 });
        camera.setViewOffset(size[0], size[1], thumb.shift ?? -300, 0, size[0], size[1]);
        renderer.render(scene, camera);
        for (const s of ["#side", "header", "#cite"]) document.querySelector(s).style.display = "none";
        document.body.insertAdjacentHTML("beforeend", `<div class="thumb" style="right:auto;left:60px">${thumb.html}</div>`);
      },
    };
  }
  return { THREE, scene, camera, target, groups, makeText, makeBox, look, setCard, lesson };
}

/** Scores on the sealed 30-task test. One row per run, one tile per task, always in the same column, so changes line up.
 * put(rows, u, { settled, note }): rows = [{ name, pass: [0 or 1] }]. The last row fills in unless settled. */
export function createScores(kit, group) {
  const MAX = 6, W = 0.5, rowsOut = Array.from({ length: MAX }, () => ({ name: kit.makeText(group), count: kit.makeText(group), tiles: Array.from({ length: 30 }, () => kit.makeBox(group)) }));
  return (rows, u, { settled = false } = {}) => {
    const n = rows.length, gap = n === 1 ? 0 : Math.min(2.5, 8.6 / n), first = ((n - 1) * gap) / 2 + 0.1;
    rowsOut.forEach((r, k) => {
      const row = rows[k], y = first - k * gap, last = k === n - 1 && !settled;
      r.name(row?.name ?? "", -8.6, y + 0.72, 0.62, { left: true, color: last || n === 1 ? INK.text : INK.muted });
      r.count(row ? `${row.pass.reduce((a, b) => a + b, 0)} of 30` : "", 7, y, 0.72, { left: true, color: last || n === 1 ? INK.gold : INK.muted, opacity: last ? ramp(u, 0.62, 0.72) : 1 });
      r.tiles.forEach((t, i) => {
        const on = row ? (last ? ramp(u, 0.12 + i * 0.016, 0.18 + i * 0.016) : 1) : 0, ok = row?.pass[i], before = rows[0].pass[i], changed = k > 0 && row && ok !== before;
        t(-8.35 + i * W, y, 0.42 * on, (ok ? 0.8 : 0.5) * on, { color: ok ? C.teal : changed ? C.orange : C.plain, d: ok ? 0.9 : 0.3 });
      });
    });
    kit.look(0.7, n > 3 ? 0.15 : -0.4, n > 3 ? 28 : 25, 1.2, 1.4);
  };
}

/** The invoice task most LoopJS lessons use. found: highlight the rows that count. */
const INVOICES = [["INV-01", "us-east", "paid", 420], ["INV-02", "us-east", "pending", 180], ["INV-03", "eu-central", "paid", 310], ["INV-04", "us-east", "paid", 275], ["INV-05", "us-west", "refunded", 95]];
export function invoiceTask(found) {
  const wanted = (r) => r[1] === "us-east" && r[2] === "paid", rows = INVOICES.filter(wanted);
  return `<p class="ask">Add up the <b>paid</b> invoices for <b>us-east</b>.</p><table><tr><th>ID</th><th>Region</th><th>Status</th><th>Amount</th></tr>${INVOICES.map((r) => `<tr class="${found ? (wanted(r) ? "hit" : "miss") : ""}"><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td><td>$${r[3]}</td></tr>`).join("")}</table><p class="sum ${found ? "" : "later"}">${rows.length} invoices, $${rows.reduce((s, r) => s + r[3], 0)}</p>`;
}
