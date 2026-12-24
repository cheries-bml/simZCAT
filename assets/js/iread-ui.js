// Iread page: interactive reading passages and dialogues. A list (cards, search, filter, pages) and a lesson view
// with audio, the text with clickable vocabulary, grammar points, questions and teacher notes.
import { el, mount } from "./util.js";
import { icon } from "./icons.js";
import { loadIread } from "./catalog.js";
import { openFilterWindow } from "./filters.js";
import { renderPagination } from "./pagination.js";
import { renderLesson, typeIcon } from "./iread-lesson.js";
import { sounds } from "./sound.js";
import { alertModal } from "./modal.js";
import * as E from "./test-engine.js";
import * as I from "./iread-engine.js";

// Kept while the page stays open.
const filters = Object.fromEntries(I.IREAD_FACETS.map(({ key }) => [key, new Set()]));
let query = "";
let page = 1;

// The top menu is hidden while a test runs, to leave more room.
const setTesting = (on) => document.body.classList.toggle("testing", on);

const heading = () => [el("h1", { textContent: "Interactive reading and dialogues" }), el("p", { className: "lede", textContent: "Passages and dialogues to listen to, read and talk about." })];

export function renderIread(ctx) {
  const root = el("div", { className: "iread-root" });
  showList(root, ctx);
  return [root];
}

// ================= List =================
async function showList(root, ctx) {
  setTesting(false);
  sounds.stop();
  mount(root, heading(), el("p", { className: "muted", textContent: "Loading…" }));
  let items;
  try {
    items = await loadIread(ctx.config);
  } catch (err) {
    mount(root, heading(), el("p", { className: "muted", textContent: "The list could not be loaded." }));
    console.error(err);
    alertModal("Could not load the list", "Please try again later.");
    return;
  }
  if (!items.length) {
    mount(root, heading(), el("p", { className: "panel", textContent: "Nothing to read yet." }));
    return;
  }

  const pageSize = ctx.config.ireadPerPage;
  const gridSlot = el("div");
  const chipsSlot = el("div", { className: "active-chips" });
  const badge = el("span", { className: "filter-badge" });
  const countEl = el("span", { className: "muted toolbar-count" });
  const clearFilters = () => I.IREAD_FACETS.forEach(({ key }) => filters[key].clear());
  const matching = () => items.filter((it) => I.matchesIreadQuery(it, query));

  // Using the search box clears every filter, like on the Test page.
  const searchInput = el("input", {
    type: "search", className: "search-input", placeholder: "Search readings and dialogues", "aria-label": "Search readings and dialogues", value: query,
    oninput: (e) => { query = e.target.value; clearFilters(); page = 1; update(); },
  });
  const filterBtn = el("button", {
    type: "button", className: "btn btn-ghost",
    onclick: async () => { await openFilterWindow(matching(), filters, I.IREAD_FACETS, "items"); page = 1; update(); filterBtn.focus(); },
  }, icon("filter", { size: 18 }), "Filter", badge);
  const clearBtn = el("button", {
    type: "button", className: "link-btn", textContent: "Clear",
    onclick: () => { clearFilters(); query = ""; searchInput.value = ""; page = 1; update(); },
  });

  function update(focusSelector) {
    const active = I.IREAD_FACETS.reduce((n, { key }) => n + filters[key].size, 0);
    const list = E.applyFilters(matching(), filters, I.IREAD_FACETS);
    const pg = E.paginate(list, page, pageSize);
    page = pg.page;
    badge.textContent = String(active);
    badge.hidden = !active;
    clearBtn.hidden = !(active || query.trim());
    countEl.textContent = `${list.length} of ${items.length} items`;
    mount(chipsSlot, I.IREAD_FACETS.flatMap(({ key, label, format }) => [...filters[key]].map((value) => {
      const text = (format ?? E.facetLabel)(value);
      return el("button", {
        type: "button", className: "chip-btn active-chip", "aria-label": `Remove ${label} filter: ${text}`,
        onclick: () => { filters[key].delete(value); page = 1; update(); },
      }, text, icon("close", { size: 14 }));
    })));
    mount(gridSlot,
      list.length
        ? el("div", { className: "cards" }, ...pg.items.map((it) => itemCard(it, () => renderLesson(root, ctx, it, { onBack: () => showList(root, ctx) }))))
        : el("p", { className: "panel", textContent: "Nothing matches." }),
      renderPagination({ ...pg, onPage: (n) => { page = n; update(`.page-btn[data-page="${n}"]`); window.scrollTo({ top: 0 }); } }));
    if (focusSelector) (root.querySelector(focusSelector) ?? root.querySelector(".page-btn.is-current"))?.focus();
  }

  mount(root, heading(),
    el("div", { className: "toolbar" },
      filterBtn,
      el("span", { className: "search-wrap" }, icon("search", { size: 18 }), searchInput),
      chipsSlot, countEl, clearBtn),
    gridSlot);
  update();
}

function itemCard(it, onOpen) {
  const stat = (name, text) => el("span", {}, icon(name, { size: 15 }), text);
  return el("button", { className: "card iread-card", type: "button", onclick: onOpen },
    el("span", { className: "card-tags" },
      el("span", { className: `type-pill type-${it.type}` }, icon(typeIcon(it.type), { size: 14 }), I.TYPE_LABELS[it.type]),
      it.level ? el("span", { className: `level-pill lv-${it.level}`, textContent: E.facetLabel(it.level) }) : null),
    el("span", { className: "card-title", textContent: it.title }),
    el("span", { className: "card-desc", textContent: it.collection }),
    el("span", { className: "iread-stats" },
      it.audioPath || it.ttsText ? stat("volume", "Audio") : null,
      it.hasId ? stat("book", "EN + ID") : null,
      it.vocab.length ? stat("file", `${it.vocab.length} words`) : null,
      it.grammar.length ? stat("test", `${it.grammar.length} grammar`) : null,
      it.questions.length ? stat("chat", `${it.questions.length} questions`) : null));
}
