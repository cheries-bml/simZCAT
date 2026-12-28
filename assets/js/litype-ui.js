// Litype page ("Listen and Typing"): the list of topics (cards, filter by level, search, pages) and the sections of a topic.
// The practice itself is in litype-practice.js.
import { el, mount } from "./util.js";
import { icon } from "./icons.js";
import { loadLitype } from "./catalog.js";
import { openFilterWindow } from "./filters.js";
import { renderPagination } from "./pagination.js";
import { renderPractice } from "./litype-practice.js";
import { loadProgress } from "./litype-store.js";
import { sounds } from "./sound.js";
import { alertModal } from "./modal.js";
import * as E from "./test-engine.js";
import * as L from "./litype-engine.js";

// Kept while the page stays open.
const filters = Object.fromEntries(L.LITYPE_FACETS.map(({ key }) => [key, new Set()]));
let query = "";
let page = 1;

const heading = () => [el("h1", { textContent: "Listen and Typing" }), el("p", { className: "lede", textContent: "Listen to a sentence and type what you hear." })];
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function renderLitype(ctx) {
  const root = el("div", { className: "litype-root" });
  showList(root, ctx);
  return [root];
}

// ================= List of topics =================
async function showList(root, ctx) {
  sounds.stop();
  mount(root, heading(), el("p", { className: "muted", textContent: "Loading…" }));
  let topics;
  try {
    topics = await loadLitype(ctx.config);
  } catch (err) {
    mount(root, heading(), el("p", { className: "muted", textContent: "The list could not be loaded." }));
    console.error(err);
    alertModal("Could not load the list", "Please try again later.");
    return;
  }
  if (!topics.length) {
    mount(root, heading(), el("p", { className: "panel", textContent: "Nothing to practise yet." }));
    return;
  }

  const user = ctx.session.username;
  const progress = loadProgress(user);
  const pageSize = ctx.config.litypePerPage;
  const gridSlot = el("div");
  const chipsSlot = el("div", { className: "active-chips" });
  const badge = el("span", { className: "filter-badge" });
  const countEl = el("span", { className: "muted toolbar-count" });
  const clearFilters = () => L.LITYPE_FACETS.forEach(({ key }) => filters[key].clear());
  const matching = () => topics.filter((t) => L.matchesLitypeQuery(t, query));

  // Using the search box clears every filter, like on the Test page.
  const searchInput = el("input", {
    type: "search", className: "search-input", placeholder: "Search topics", "aria-label": "Search topics", value: query,
    oninput: (e) => { query = e.target.value; clearFilters(); page = 1; update(); },
  });
  const filterBtn = el("button", {
    type: "button", className: "btn btn-ghost",
    onclick: async () => { await openFilterWindow(matching(), filters, L.LITYPE_FACETS, "topics"); page = 1; update(); filterBtn.focus(); },
  }, icon("filter", { size: 18 }), "Filter", badge);
  const clearBtn = el("button", {
    type: "button", className: "link-btn", textContent: "Clear",
    onclick: () => { clearFilters(); query = ""; searchInput.value = ""; page = 1; update(); },
  });

  function update(focusSelector) {
    const active = L.LITYPE_FACETS.reduce((n, { key }) => n + filters[key].size, 0);
    const list = E.applyFilters(matching(), filters, L.LITYPE_FACETS);
    const pg = E.paginate(list, page, pageSize);
    page = pg.page;
    badge.textContent = String(active);
    badge.hidden = !active;
    clearBtn.hidden = !(active || query.trim());
    countEl.textContent = `${list.length} of ${topics.length} topics`;
    mount(chipsSlot, L.LITYPE_FACETS.flatMap(({ key, label, format }) => [...filters[key]].map((value) => {
      const text = (format ?? E.facetLabel)(value);
      return el("button", {
        type: "button", className: "chip-btn active-chip", "aria-label": `Remove ${label} filter: ${text}`,
        onclick: () => { filters[key].delete(value); page = 1; update(); },
      }, text, icon("close", { size: 14 }));
    })));
    mount(gridSlot,
      list.length
        ? el("div", { className: "cards" }, ...pg.items.map((t) => topicCard(t, progress, () => showTopic(root, ctx, t))))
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

function topicCard(t, progress, onOpen) {
  const done = t.sections.reduce((n, s) => n + L.doneCount(progress, t, s), 0);
  return el("button", { className: "card litype-card", type: "button", onclick: onOpen },
    el("span", { className: "card-tags" },
      t.level ? el("span", { className: `level-pill lv-${t.level}`, textContent: E.facetLabel(t.level) }) : null,
      t.verified ? el("span", { className: "badge badge-soft", textContent: "Verified" }) : null),
    el("span", { className: "card-title", textContent: t.topic }),
    t.description ? el("span", { className: "card-desc", textContent: t.description }) : null,
    el("span", { className: "iread-stats" },
      el("span", {}, icon("keyboard", { size: 15 }), `${plural(t.sections.length, "section")} · ${plural(t.sentenceCount, "sentence")}`),
      done ? el("span", {}, icon("check-circle", { size: 15 }), `${done} of ${t.sentenceCount} done`) : null));
}

// ================= A topic: its sections =================
function showTopic(root, ctx, topic) {
  sounds.stop();
  const progress = loadProgress(ctx.session.username);
  const start = (section, mode = "all") => renderPractice(root, ctx, topic, section, {
    mode,
    onBack: () => showTopic(root, ctx, topic),
    onAgain: () => start(section, "all"),
    onContinue: () => start(section, "skipped"),
  });
  mount(root,
    el("button", { className: "link-btn", type: "button", textContent: "← All topics", onclick: () => showList(root, ctx) }),
    el("div", { className: "iread-head" },
      el("div", { className: "card-tags" },
        topic.level ? el("span", { className: `level-pill lv-${topic.level}`, textContent: E.facetLabel(topic.level) }) : null,
        topic.verified ? el("span", { className: "badge badge-soft", textContent: "Verified" }) : null),
      el("h1", { textContent: topic.topic }),
      el("p", { className: "lede", textContent: [topic.description, topic.author].filter(Boolean).join(" · ") })),
    topic.info ? el("p", { className: "muted", textContent: topic.info }) : null,
    el("section", { className: "panel" },
      el("h2", {}, icon("keyboard", { size: 20 }), "Sections"),
      el("div", { className: "lt-sections" }, ...topic.sections.map((section) => {
        const total = section.items.length, done = L.doneCount(progress, topic, section);
        const skipped = L.skippedItems(progress, topic, section).length;
        return el("div", { className: "lt-section" },
          el("span", { className: "lt-section-main" },
            el("strong", { textContent: section.title }),
            el("span", { className: "muted", textContent: `${plural(total, "sentence")} · ${done} done${skipped ? ` · ${skipped} skipped` : ""}` }),
            el("span", { className: "lt-bar", "aria-hidden": "true" }, el("span", { style: `width:${(done / total) * 100}%` }))),
          el("span", { className: "lt-section-actions" },
            // Continue: only the sentences that were skipped. Start / Practise again: every sentence, from the first.
            el("button", {
              type: "button", className: "btn btn-ghost js-continue", disabled: !skipped,
              title: skipped ? `Practise the ${plural(skipped, "sentence")} you skipped` : "No sentences were skipped",
              onclick: () => start(section, "skipped"),
            }, skipped ? `Continue (${skipped})` : "Continue"),
            el("button", { type: "button", className: "btn js-start", onclick: () => start(section, "all") }, done || skipped ? "Practise again" : "Start")));
      }))));
  window.scrollTo({ top: 0 });
}
