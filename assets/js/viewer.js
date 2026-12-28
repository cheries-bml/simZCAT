// A reusable "full screen" viewer: a modal that shows any content (a passage, a dialogue, a text) with
//  - the text size changed in steps (A-, A+, the percentage resets it; keys + - 0 do the same), and
//  - the window size chosen: small, medium, large, extra large or full screen.
// The choices are remembered in this browser. The content scales through the CSS variable --ts (see .viewer in styles.css).
import { el } from "./util.js";
import { openModal } from "./modal.js";

export const VIEWER_SIZES = [
  { id: "small", label: "Small" },
  { id: "medium", label: "Medium" },
  { id: "large", label: "Large" },
  { id: "xlarge", label: "Extra large" },
  { id: "full", label: "Full screen" }
];
export const TEXT_SCALES = [0.8, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2, 2.5, 3];
const KEY = "app.viewer";
const DEFAULTS = { size: "large", scale: 1 };

const nearest = (scale) => TEXT_SCALES.reduce((best, s, i) => (Math.abs(s - scale) < Math.abs(TEXT_SCALES[best] - scale) ? i : best), 0);

/** The next bigger (dir 1) or smaller (dir -1) text size; it stops at the ends. */
export const stepScale = (scale, dir) => TEXT_SCALES[Math.min(Math.max(nearest(scale) + dir, 0), TEXT_SCALES.length - 1)];

/** Saved choices checked: an unknown size or a strange number falls back to the defaults. */
export function normalizePrefs(p) {
  const size = VIEWER_SIZES.some((s) => s.id === p?.size) ? p.size : DEFAULTS.size;
  const scale = Number.isFinite(p?.scale) && p.scale >= TEXT_SCALES[0] && p.scale <= TEXT_SCALES.at(-1) ? TEXT_SCALES[nearest(p.scale)] : DEFAULTS.scale;
  return { size, scale };
}

function loadPrefs() {
  try { return normalizePrefs(JSON.parse(localStorage.getItem(KEY))); } catch { return { ...DEFAULTS }; }
}
function savePrefs(prefs) {
  try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* storage unavailable */ }
}

/**
 * Opens the viewer. render() returns { content: Node | Node[], dispose?() }; dispose is called when the viewer closes.
 * Resolves when it is closed.
 */
export async function openViewer({ title, render }) {
  const prefs = loadPrefs();
  const { content, dispose } = render();
  let dlg = null;

  const view = el("div", { className: "viewer" });
  const smaller = el("button", { type: "button", className: "chip-btn viewer-step", "aria-label": "Decrease text size", textContent: "A−", onclick: () => changeScale(stepScale(prefs.scale, -1)) });
  const bigger = el("button", { type: "button", className: "chip-btn viewer-step", "aria-label": "Increase text size", textContent: "A+", onclick: () => changeScale(stepScale(prefs.scale, 1)) });
  const reset = el("button", { type: "button", className: "chip-btn viewer-reset", title: "Reset text size", onclick: () => changeScale(1) });
  const sizeButtons = VIEWER_SIZES.map((s) => el("button", {
    type: "button", className: "chip-btn", textContent: s.label, dataset: { size: s.id }, "aria-pressed": "false", onclick: () => changeSize(s.id),
  }));

  function paint() {
    view.style.setProperty("--ts", String(prefs.scale));
    reset.textContent = `${Math.round(prefs.scale * 100)}%`;
    smaller.disabled = prefs.scale <= TEXT_SCALES[0];
    bigger.disabled = prefs.scale >= TEXT_SCALES.at(-1);
    sizeButtons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.size === prefs.size)));
    if (dlg) dlg.dataset.size = prefs.size;
  }
  function changeScale(scale) {
    const active = document.activeElement;
    prefs.scale = scale;
    savePrefs(prefs);
    paint();
    if (active?.disabled) reset.focus(); // a button that was just switched off cannot keep the focus
  }
  function changeSize(size) { prefs.size = size; savePrefs(prefs); paint(); }
  view.append(
      el("div", { className: "viewer-bar" },
          el("div", { className: "viewer-label", textContent: "Text size" }), smaller, reset, bigger,
          // el("div", { className: "viewer-group", role: "group", "aria-label": "Text size" }, el("span", { className: "viewer-label", textContent: "Text size" }), smaller, reset, bigger),
          // el("div", { className: "viewer-group", role: "group", "aria-label": "Window size" }, el("span", { className: "viewer-label", textContent: "Window" }), ...sizeButtons)
      ),
      el("div", { className: "viewer-content" }, ...[content].flat().filter(Boolean))
  );
  paint();

  const done = openModal({
    title, body: view, wide: true, className: "modal-viewer", actions: [{ label: "Close", primary: true }],
    onOpen: (d) => {
      dlg = d;
      paint();
      d.addEventListener("keydown", (e) => { // + - 0 change the text size
        if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
        if (e.key === "+" || e.key === "=") { e.preventDefault(); changeScale(stepScale(prefs.scale, 1)); }
        else if (e.key === "-" || e.key === "_") { e.preventDefault(); changeScale(stepScale(prefs.scale, -1)); }
        else if (e.key === "0") { e.preventDefault(); changeScale(1); }
      });
    },
  });
  await done;
  dispose?.();
}
