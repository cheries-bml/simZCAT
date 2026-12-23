// Reusable tabs (the WAI-ARIA tabs pattern): arrow keys, Home and End move between the tabs.
//
//   const tabs = createTabs({
//     label: "Lesson",                     // names the group for screen readers
//     selected: "vocab",                   // the tab to open first (default: the first one)
//     tabs: [
//       { id: "vocab", label: "Vocabulary", icon: "file", render: () => node, persist: true },
//       cond ? { id: "notes", label: "Notes", render: () => node } : null,   // null / false tabs are left out
//     ],
//     onSelect: (id) => {},
//   });
//   mount(parent, tabs.node);  tabs.select("notes");  tabs.selected;  tabs.refresh();
//
// render() returns a node, a list of nodes or null. persist: true builds the content once and keeps it (so what the user
// did in the panel is still there when they come back); otherwise the content is built again every time the tab opens.
import { el, mount } from "./util.js";
import { icon } from "./icons.js";

let counter = 0;

export function createTabs({ tabs, selected, label = "Tabs", className = "", onSelect } = {}) {
  const list = (tabs ?? []).filter(Boolean);
  const base = `ui-tabs-${++counter}`;
  const cache = new Map();
  let current = list.some((t) => t.id === selected) ? selected : list[0]?.id;
  const tablist = el("div", { className: "ui-tablist", role: "tablist", "aria-label": label });
  const panel = el("div", { className: "ui-tabpanel", role: "tabpanel", id: `${base}-panel` });
  const node = el("div", { className: `ui-tabs ${className}`.trim() }, tablist, panel);

  function drawTabs() {
    mount(tablist, list.map((t) => el("button", {
      type: "button", role: "tab", id: `${base}-${t.id}`, className: "ui-tab", dataset: { tab: t.id },
      "aria-selected": String(t.id === current), "aria-controls": `${base}-panel`, tabindex: t.id === current ? "0" : "-1",
      onclick: () => select(t.id),
      onkeydown: (e) => {
        const i = list.findIndex((x) => x.id === t.id);
        const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: list.length - 1 }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        select(list[(to + list.length) % list.length].id, { focus: true });
      },
    }, t.icon ? icon(t.icon, { size: 17 }) : null, t.label)));
  }

  function drawPanel() {
    const tab = list.find((t) => t.id === current);
    if (!tab) { mount(panel); return; }
    panel.setAttribute("aria-labelledby", `${base}-${tab.id}`);
    let content = tab.persist ? cache.get(tab.id) : undefined;
    if (content === undefined) {
      content = tab.render?.() ?? [];
      if (tab.persist) cache.set(tab.id, content);
    }
    mount(panel, content);
  }

  function select(id, { focus = false } = {}) {
    if (!list.some((t) => t.id === id)) return;
    current = id;
    drawTabs();
    drawPanel();
    if (focus) tablist.querySelector('[aria-selected="true"]')?.focus();
    onSelect?.(id);
  }

  /** Builds the open tab again (also a persistent one). */
  function refresh() {
    cache.delete(current);
    drawPanel();
  }

  drawTabs();
  drawPanel();
  return { node, select, refresh, get selected() { return current; }, get ids() { return list.map((t) => t.id); } };
}
