// Iread page: interactive reading passages and dialogues. A list (cards, search, filter, pages) and a lesson view
// with audio, the text with clickable vocabulary, grammar points, questions and teacher notes.
import { el, mount, richText } from "./util.js";
import { icon } from "./icons.js";
import { can } from "./auth.js";
import { loadIread } from "./catalog.js";
import { openFilterWindow } from "./filters.js";
import { renderPagination } from "./pagination.js";
import { createSoundPlayer } from "./sound-ui.js";
import { sounds, SoundManager } from "./sound.js";
import { alertModal } from "./modal.js";
import * as E from "./test-engine.js";
import * as I from "./iread-engine.js";

// Kept while the page stays open.
const filters = Object.fromEntries(I.IREAD_FACETS.map(({ key }) => [key, new Set()]));
let query = "";
let page = 1;

// The top menu is hidden while a test runs, to leave more room.
const setTesting = (on) => document.body.classList.toggle("testing", on);

const heading = () => [el("h1", { textContent: "Interactive reading" }), el("p", { className: "lede", textContent: "Passages and dialogues to listen to, read and talk about." })];
const typeIcon = (type) => (type === "dialogue" ? "chat" : "book");

export function renderIread(ctx) {
  const root = el("div", { className: "iread-root" });
  showList(root, ctx);
  return [root];
}

// ================= List =================
async function showList(root, ctx) {
  sounds.stop();
  setTesting(false);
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
        ? el("div", { className: "cards" }, ...pg.items.map((it) => itemCard(it, () => showItem(root, ctx, it))))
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
      it.vocab.length ? stat("file", `${it.vocab.length} words`) : null,
      it.grammar.length ? stat("test", `${it.grammar.length} grammar`) : null,
      it.questions.length ? stat("chat", `${it.questions.length} questions`) : null));
}

// ================= Lesson =================
function showItem(root, ctx, item) {
  sounds.stop();
  setTesting(true);
  const speechOk = SoundManager.speechSupported();
  const canNotes = can(ctx.session, ctx.roles, "iread.notes") && item.notes.trim() !== "";
  const matcher = I.vocabMatcher(item.vocab);
  const dialogue = item.type === "dialogue";
  let selected = item.vocab.length ? 0 : -1; // the vocabulary entry shown in the lookup box
  let textHidden = false;                    // listening practice: hide the text
  const masked = new Set();                  // role-play: speakers whose lines are hidden
  const revealed = new Set();                // hidden lines the user clicked to show

  const textSlot = el("div", { className: dialogue ? "dialogue" : "passage-text" });
  const lookupSlot = el("div", { className: "lookup" });
  const chipsSlot = el("div", { className: "vocab-chips" });

  const ttsButton = (text, label) => (speechOk
    // ? el("button", { type: "button", className: "icon-btn icon-btn-sm line-tts", title: "Read aloud", "aria-label": label, onclick: () => sounds.toggleSource({ text }) }, icon("volume", { size: 16 }))
    ? el("button", { type: "button", className: "icon-btn icon-btn-sm line-tts", "aria-label": label, onclick: () => sounds.toggleSource({ text }) }, icon("volume", { size: 16 }))
    : null);

  // The text with the vocabulary words as buttons.
  const withVocab = (text) => I.highlightSegments(text, matcher).map((seg) => (seg.vocab === undefined
    ? seg.text
    : el("button", {
        type: "button", className: `vocab-word${seg.vocab === selected ? " is-selected" : ""}`, dataset: { vocab: String(seg.vocab) },
        title: item.vocab[seg.vocab].meaning, onclick: () => select(seg.vocab),
      }, seg.text)));

  const speakerOf = (id) => item.speakers.find((s) => s.id === id) ?? { id, name: id || "?", role: "", color: "" };

  function lineNode(line, i) {
    const spk = speakerOf(line.speaker);
    const side = item.speakers.indexOf(spk) % 2 ? "right" : "left";
    const hidden = masked.has(spk.id) && !revealed.has(i);
    const show = () => { revealed.add(i); drawText(); };
    return el("div", { className: `line spk-${I.speakerColor(spk.color)} ${side}${hidden ? " masked" : ""}` },
      el("span", { className: "avatar", "aria-hidden": "true", textContent: spk.name.replace(/^(ms|mr|mrs|dr)\.?\s+/i, "").charAt(0).toUpperCase() }),
      el("div", { className: "bubble", ...(hidden ? { role: "button", tabindex: "0", title: "Click to show this line", onclick: show, onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); show(); } } } : {}) },
        // el("span", { className: "who" }, el("strong", { textContent: spk.name }), spk.role ? ` · ${spk.role}` : ""),
        el("p", { className: "said" }, ...withVocab(line.text))),
      hidden ? null : ttsButton(line.text, `Read ${spk.name}'s line aloud`));
  }

  function drawText() {
    if (textHidden) {
      mount(textSlot, el("div", { className: "text-hidden" }, icon("eye-off", { size: 28 }), el("p", { textContent: "The text is hidden. Listen first, then press Show text." })));
    } else if (dialogue) {
      mount(textSlot, item.lines.map(lineNode));
    } else {
      mount(textSlot, item.passage.split(/\n\s*\n/).filter((p) => p.trim()).map((par) =>
        el("div", { className: "iread-p" }, el("p", {}, ...withVocab(par)), ttsButton(par.replace(/\s+/g, " "), "Read this paragraph aloud"))));
    }
  }

  function drawVocab() {
    const v = item.vocab[selected];
    mount(lookupSlot, v
      ? [
          el("div", { className: "lookup-head" },
            el("strong", { className: "lookup-word", textContent: v.word }),
            v.pos ? el("span", { className: "badge badge-soft", textContent: v.pos }) : null,
            ttsButton(v.word, `Hear the word ${v.word}`)),
          v.meaning ? el("p", { className: "lookup-meaning", textContent: v.meaning }) : null,
          v.examples.length ? el("ul", { className: "lookup-examples" }, ...v.examples.map((x) => richText(x, "li"))) : null,
        ]
      : null);
    mount(chipsSlot, item.vocab.map((w, i) => el("button", {
      type: "button", className: "chip-btn vocab-chip", "aria-pressed": String(i === selected), onclick: () => select(i),
    }, w.word)));
    textSlot.querySelectorAll(".vocab-word").forEach((b) => b.classList.toggle("is-selected", Number(b.dataset.vocab) === selected));
  }

  function select(i) { selected = i; drawVocab(); }

  // ----- controls above the text -----
  const hideBtn = el("button", { type: "button", className: "chip-btn", onclick: () => { textHidden = !textHidden; paintHide(); drawText(); } });
  function paintHide() {
    hideBtn.setAttribute("aria-pressed", String(textHidden));
    mount(hideBtn, icon(textHidden ? "eye" : "eye-off", { size: 15 }), textHidden ? "Show text" : "Hide text");
  }
  const roleplay = dialogue && item.speakers.length > 1
    ? el("div", { className: "roleplay" },
        el("span", { className: "muted", textContent: "Role-play: hide the lines of" }),
        ...item.speakers.map((s) => el("button", {
          type: "button", className: "chip-btn", "aria-pressed": "false", dataset: { speaker: s.id },
          onclick: (e) => {
            if (masked.has(s.id)) masked.delete(s.id); else masked.add(s.id);
            revealed.clear();
            e.currentTarget.setAttribute("aria-pressed", String(masked.has(s.id)));
            drawText();
          },
        }, s.name)))
    : null;
  const player = item.audioPath || item.ttsText ? createSoundPlayer({ path: item.audioPath, text: item.ttsText }) : null;

  // ----- questions: answers stay hidden until asked for -----
  const answerToggles = [];
  const questionList = item.questions.length
    ? el("ol", { className: "questions" }, ...item.questions.map((q) => {
        const ans = el("p", { className: "answer", hidden: true }, el("strong", { textContent: "Answer: " }), q.answer);
        const btn = el("button", { type: "button", className: "chip-btn", "aria-pressed": "false" });
        const set = (on) => { ans.hidden = !on; btn.setAttribute("aria-pressed", String(on)); btn.textContent = on ? "Hide answer" : "Show answer"; };
        set(false);
        btn.onclick = () => set(ans.hidden);
        if (q.answer) answerToggles.push(set);
        return el("li", {}, el("p", { className: "q", textContent: q.question }), q.answer ? btn : null, q.answer ? ans : null);
      }))
    : null;
  let allShown = false;
  const allBtn = el("button", { type: "button", className: "link-btn", textContent: "Show all answers", onclick: () => { allShown = !allShown; answerToggles.forEach((set) => set(allShown)); allBtn.textContent = allShown ? "Hide all answers" : "Show all answers"; } });

  mount(root,
    // el("button", { className: "link-btn", type: "button", textContent: "← Back", onclick: () => showList(root, ctx) }),
    el("div", { className: "iread-head" },
      el("div", { className: "card-tags" },
        el("span", { className: `type-pill type-${item.type}` }, icon(typeIcon(item.type), { size: 14 }), I.TYPE_LABELS[item.type]),
          item.level ? el("span", { className: `level-pill lv-${item.level}`, textContent: E.facetLabel(item.level) }) : null,
          el("button", { className: "link-btn", type: "button", textContent: "← Back", onclick: () => showList(root, ctx) })
      ),
      el("h1", { textContent: item.title }),
      el("p", { className: "lede", textContent: [item.collection, item.author].filter(Boolean).join(" · ") })),
    el("section", { className: "panel iread-listen" }, player, hideBtn, roleplay),
    el("div", { className: "iread-layout" },
      el("section", { className: "panel iread-main" }, el("h2", {}, icon(typeIcon(item.type), { size: 20 }), dialogue ? "Dialogue" : "Passage"), textSlot),
      item.vocab.length
        ? el("aside", { className: "panel iread-side" }, el("h2", {}, icon("file", { size: 20 }), `Vocabulary (${item.vocab.length})`), lookupSlot, chipsSlot)
        : null),
    item.grammar.length
      ? el("section", { className: "panel" }, el("h2", {}, icon("test", { size: 20 }), "Grammar and sentence patterns"),
          el("div", { className: "grammar-grid" }, ...item.grammar.map((g) => el("article", { className: "grammar-card" },
            g.title ? el("h3", { textContent: g.title }) : null,
            g.formula ? el("code", { className: "formula", textContent: g.formula }) : null,
            g.explanation ? richText(g.explanation, "p", "grammar-explain") : null,
            g.examples.length ? el("ul", {}, ...g.examples.map((x) => richText(x, "li"))) : null))))
      : null,
    questionList
      ? el("section", { className: "panel" }, el("div", { className: "section-head" }, el("h2", {}, icon("chat", { size: 20 }), "Questions"), answerToggles.length ? allBtn : null), questionList)
      : null,
    canNotes ? el("details", { className: "panel notes" }, el("summary", { textContent: "Teacher notes" }), richText(item.notes, "div", "notes-body")) : null);
  paintHide();
  drawText();
  drawVocab();
  window.scrollTo({ top: 0 });
}
