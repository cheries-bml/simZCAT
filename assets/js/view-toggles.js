// A row of small buttons that show or hide parts of a page (the top menu, a heading, a panel) to leave more room for the
// content. What is shown is remembered in this browser, for each page.
//
//   const views = createViewToggles({ page: "litype", toggles: [{ id: "head", label: "Title", apply: (visible) => { headEl.hidden = !visible; } }] });
//   mount(parent, views.node);   views.dispose();   // dispose shows everything again (call it when the page is left)
import { el, mount } from "./util.js";
import { icon } from "./icons.js";

const KEY = "app.view";

function load(page) {
  try {
    const p = JSON.parse(localStorage.getItem(KEY))?.[page];
    return p && typeof p === "object" ? p : {};
  } catch { return {}; }
}
function save(page, state) {
  try {
    const all = JSON.parse(localStorage.getItem(KEY));
    localStorage.setItem(KEY, JSON.stringify({ ...(all && typeof all === "object" ? all : {}), [page]: state }));
  } catch { /* storage unavailable */ }
}

/** The top menu: hidden with a class on <body> (see body.hide-topbar in styles.css). */
export const topbarToggle = { id: "topbar", label: "Menu", title: "the top menu", apply: (visible) => document.body.classList.toggle("hide-topbar", !visible) };

export function createViewToggles({ page, toggles, label = "View" }) {
  const stored = load(page);
  const state = Object.fromEntries(toggles.map((t) => [t.id, stored[t.id] !== false]));
  const buttons = toggles.map((t) => el("button", { type: "button", className: "chip-btn view-toggle", dataset: { view: t.id }, onclick: () => set(t.id, !state[t.id]) }));

  function paint() {
    toggles.forEach((t, i) => {
      const on = state[t.id];
      buttons[i].setAttribute("aria-pressed", String(on)); // pressed = shown
      buttons[i].title = `${on ? "Hide" : "Show"} ${t.title ?? t.label}`;
      mount(buttons[i], icon(on ? "eye" : "eye-off", { size: 15 }), t.label);
    });
  }
  function set(id, on) {
    state[id] = on;
    toggles.find((t) => t.id === id).apply(on);
    save(page, state);
    paint();
  }

  toggles.forEach((t) => t.apply(state[t.id]));
  paint();
  return {
    node: el("div", { className: "view-toggles", role: "group", "aria-label": label }, el("span", { className: "muted", textContent: label }), ...buttons),
    dispose: () => toggles.forEach((t) => t.apply(true)),
  };
}
