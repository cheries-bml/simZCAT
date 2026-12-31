// A reusable "full screen" viewer: a modal that shows any content (a passage, a dialogue, a text) with
//  - the text size changed in steps (A-, A+, the percentage resets it; keys + - 0 do the same), and
//  - the window size chosen: small, medium, large, extra large or full screen.
//  - the text scrolled by itself, smoothly, at a speed from 0 to 50 pixels a second (Play, Reset and a slider).
// The choices are remembered in this browser. The content scales through the CSS variable --ts (see .viewer in styles.css).
import { el, mount } from "./util.js";
import { icon } from "./icons.js";
import { openModal } from "./modal.js";

export const VIEWER_SIZES = [
  { id: "small", label: "Small" },
  { id: "medium", label: "Medium" },
  { id: "large", label: "Large" },
  { id: "xlarge", label: "Extra large" },
  { id: "full", label: "Full screen" },
];
export const TEXT_SCALES = [0.8, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2, 2.5, 3];
const KEY = "app.viewer";
export const SCROLL_SPEED = { min: 0, max: 50, default: 10 }; // pixels a second
export const MAX_FRAME_MS = 100; // a pause longer than this (another tab was in front) is not made up for with a jump
const DEFAULTS = { size: "large", scale: 1, speed: SCROLL_SPEED.default };

/** The scroll speed as a whole number from 0 to 50; anything that is not a number gives the default. */
export function clampSpeed(v) {
  const n = Math.round(Number(v));
  return v === "" || v === null || !Number.isFinite(n) ? SCROLL_SPEED.default : Math.min(Math.max(n, SCROLL_SPEED.min), SCROLL_SPEED.max);
}

/**
 * One step of the automatic scrolling. pos is the position in pixels, kept as a decimal number (a browser may show only whole
 * pixels, so a slow speed would never move if the position were read back each time); speed is pixels a second; dtMs is the time
 * since the last step; max is how far the text can scroll. Returns { pos, done }: done when the end is reached.
 */
export function stepScroll({ pos, speed, dtMs, max }) {
  const dt = Math.min(Math.max(dtMs, 0), MAX_FRAME_MS);
  const limit = Math.max(max, 0);
  const next = Math.min(pos + (speed * dt) / 1000, limit);
  return { pos: next, done: limit > 0 && next >= limit };
}

const nearest = (scale) => TEXT_SCALES.reduce((best, s, i) => (Math.abs(s - scale) < Math.abs(TEXT_SCALES[best] - scale) ? i : best), 0);

/** The next bigger (dir 1) or smaller (dir -1) text size; it stops at the ends. */
export const stepScale = (scale, dir) => TEXT_SCALES[Math.min(Math.max(nearest(scale) + dir, 0), TEXT_SCALES.length - 1)];

/** Saved choices checked: an unknown size or a strange number falls back to the defaults. */
export function normalizePrefs(p) {
  const size = VIEWER_SIZES.some((s) => s.id === p?.size) ? p.size : DEFAULTS.size;
  const scale = Number.isFinite(p?.scale) && p.scale >= TEXT_SCALES[0] && p.scale <= TEXT_SCALES.at(-1) ? TEXT_SCALES[nearest(p.scale)] : DEFAULTS.scale;
  return { size, scale, speed: p?.speed === undefined ? SCROLL_SPEED.default : clampSpeed(p.speed) };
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
  const { content, dispose, tools } = render(); // tools: more controls for the footer (for example Hide text)
  let dlg = null;

  const view = el("div", { className: "viewer" });
  const smaller = el("button", { type: "button", className: "chip-btn viewer-step", "aria-label": "Decrease text size", textContent: "A−", onclick: () => changeScale(stepScale(prefs.scale, -1)) });
  const bigger = el("button", { type: "button", className: "chip-btn viewer-step", "aria-label": "Increase text size", textContent: "A+", onclick: () => changeScale(stepScale(prefs.scale, 1)) });
  const reset = el("button", { type: "button", className: "chip-btn viewer-reset", title: "Reset text size", onclick: () => changeScale(1) });
  const sizeButtons = VIEWER_SIZES.map((s) => el("button", {
    type: "button", className: "chip-btn", textContent: s.label, dataset: { size: s.id }, "aria-pressed": "false", onclick: () => changeSize(s.id),
  }));
  // add 'addRightSpaceBtn' to 'sizeButtons' array
    sizeButtons.push(
        el("button", {
            type: "button", className: "chip-btn", textContent: "+RSpace", dataset: { rspace: 3 }, onclick: () => {alert("hello")} //document.querySelector("div.viewer-content").classList.add("rspace")
      })
  )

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

  // ----- the text scrolls by itself -----
  // A step on every animation frame (requestAnimationFrame), by the time that has passed, so the speed is the same on a 60 Hz and a
  // 144 Hz screen and does not depend on how busy the page is. The position is kept as a decimal number; if the user scrolls by hand,
  // the scrolling goes on from where they left it.
  let playing = false, raf = 0, lastTs = 0, pos = 0, lastRead = 0;
  const scroller = () => dlg?.querySelector(".modal-body");
  const maxScroll = () => { const b = scroller(); return b ? b.scrollHeight - b.clientHeight : 0; };
  const playBtn = el("button", { type: "button", className: "chip-btn viewer-play", onclick: () => (playing ? stopScroll() : startScroll()) });
  const resetScrollBtn = el("button", { type: "button", className: "chip-btn viewer-scroll-reset", title: "Stop and go back to the top", onclick: resetScroll }, icon("replay", { size: 15 }), "Reset");
  const speedOut = el("output", { className: "viewer-speed-out" });
  const slider = el("input", {
    type: "range", className: "viewer-speed", min: SCROLL_SPEED.min, max: SCROLL_SPEED.max, step: 1, value: prefs.speed, "aria-label": "Scroll speed",
    oninput: (e) => { prefs.speed = clampSpeed(e.target.value); savePrefs(prefs); paintScroll(); },
  });

  function paintScroll() {
    mount(playBtn, icon(playing ? "pause" : "play", { size: 15 }), playing ? "Pause" : "Play");
    playBtn.setAttribute("aria-pressed", String(playing));
    const fits = maxScroll() <= 0;
    playBtn.disabled = !playing && fits;
    playBtn.title = playBtn.disabled ? "The text fits in the window: there is nothing to scroll" : playing ? "Pause the scrolling" : "Scroll the text automatically";
    slider.value = String(prefs.speed);
    slider.setAttribute("aria-valuetext", `${prefs.speed} pixels per second`);
    speedOut.textContent = `${prefs.speed} px/s`;
  }

  function frame(ts) {
    if (!playing) return;
    const body = scroller();
    if (!body) return;
    if (lastTs) {
      if (Math.abs(body.scrollTop - lastRead) > 1.5) pos = body.scrollTop; // the user scrolled by hand: go on from there
      const max = maxScroll();
      const step = stepScroll({ pos, speed: prefs.speed, dtMs: ts - lastTs, max });
      pos = step.pos;
      body.scrollTop = pos;
      lastRead = body.scrollTop;
      if (step.done || max <= 0) { stopScroll(); return; }
    } else {
      pos = lastRead = body.scrollTop;
    }
    lastTs = ts;
    raf = requestAnimationFrame(frame);
  }
  function startScroll() {
    const body = scroller();
    if (!body || maxScroll() <= 0) return;
    if (body.scrollTop >= maxScroll() - 1) body.scrollTop = 0; // at the end: from the top again
    playing = true;
    lastTs = 0;
    raf = requestAnimationFrame(frame);
    paintScroll();
  }
  function stopScroll() {
    playing = false;
    cancelAnimationFrame(raf);
    paintScroll();
  }
  function resetScroll() {
    stopScroll();
    const body = scroller();
    if (body) body.scrollTop = 0;
    pos = lastRead = 0;
  }

  // The controls are in the footer of the window, with the Close button: the text has the whole window above it.
  const controls = el("div", { className: "viewer-controls" },
    el("div", { className: "viewer-group viewer-textsize", role: "group", "aria-label": "Text size" }, el("span", { className: "viewer-label", textContent: "FtSize" }), smaller, reset, bigger),
    el("div", { className: "viewer-group viewer-window", role: "group", "aria-label": "Window size" }, el("span", { className: "viewer-label", textContent: "Window" }), ...sizeButtons),
    el("div", { className: "viewer-group viewer-scroll", role: "group", "aria-label": "Auto scroll" }, el("span", { className: "viewer-label", textContent: "Scroll" }), playBtn, resetScrollBtn, slider, speedOut),
    [tools].flat().filter(Boolean).length ? el("div", { className: "viewer-group viewer-tools" }, ...[tools].flat().filter(Boolean)) : null);
  view.append(el("div", { className: "viewer-content" }, ...[content].flat().filter(Boolean)));
  paint();

  const done = openModal({
    title, body: view, wide: true, className: "modal-viewer", foot: controls, actions: [{ label: "Close", primary: true }],
    onOpen: (d) => {
      dlg = d;
      paint();
      paintScroll();
      try { // Play is off while the whole text fits in the window; the window can change size (text size, window size)
        const watch = new ResizeObserver(() => paintScroll());
        watch.observe(d.querySelector(".modal-body"));
        watch.observe(view);
      } catch { /* an old browser: the button just stays as it was */ }
      d.addEventListener("keydown", (e) => { // + - 0 change the text size
        if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
        if (e.key === "+" || e.key === "=") { e.preventDefault(); changeScale(stepScale(prefs.scale, 1)); }
        else if (e.key === "-" || e.key === "_") { e.preventDefault(); changeScale(stepScale(prefs.scale, -1)); }
        else if (e.key === "0") { e.preventDefault(); changeScale(1); }
      });
    },
  });
  await done;
  stopScroll();
  dispose?.();
}
