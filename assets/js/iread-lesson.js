// The Iread lesson page: the audio, then tabs for the English text, the Indonesian text, vocabulary, grammar,
// questions and (for teachers) notes. Built on the reusable tabs component (tabs.js).
import { el, mount, richText } from "./util.js";
import { icon } from "./icons.js";
import { can } from "./auth.js";
import { createTabs } from "./tabs.js";
import { openViewer } from "./viewer.js";
import { createViewToggles, topbarToggle } from "./view-toggles.js";
import { createSoundPlayer } from "./sound-ui.js";
import { sounds, SoundManager } from "./sound.js";
import * as E from "./test-engine.js";
import * as I from "./iread-engine.js";

export const typeIcon = (type) => (type === "dialogue" ? "chat" : "book");

export function renderLesson(root, ctx, item, { onBack }) {
  sounds.stop();
  const speechOk = SoundManager.speechSupported();
  const idLang = ctx.config.speech?.langId || "id-ID"; // the voice for the Indonesian text
  const dialogue = item.type === "dialogue";
  const noun = dialogue ? "Dialogue" : "Passage";
  const matcher = I.vocabMatcher(item.vocab);
  const wordVoice = item.voice ?? item.speakers[0]?.voice; // the voice that says a vocabulary word

  // What the tabs share: the chosen vocabulary word, hidden text, role-play.
  let selected = -1;                // index of the vocabulary entry chosen in the text or in the list
  let textHidden = false;           // listening practice: hide the text (both languages)
  const masked = new Set();         // role-play: speakers whose lines are hidden
  const revealed = new Set();       // hidden lines the user clicked to show
  const textViews = [];             // the text tabs that have been opened, to redraw them together
  const selectionHooks = [];        // parts that show the chosen word
  let tabs = null;
  let englishSlot = null;

  const speakerOf = (id) => item.speakers.find((s) => s.id === id) ?? { id, name: id || "?", role: "", color: "" };
  // voice: one of the six voice slots (male1 ... female3); without one, the usual voice
  const ttsButton = (text, label, lang, voice) => (speechOk
    ? el("button", { type: "button", className: "icon-btn icon-btn-sm line-tts", title: "Read aloud", "aria-label": label, onclick: () => sounds.toggleSource({ text, ...(lang ? { lang } : {}), ...(voice ? { voice } : {}) }) }, icon("volume", { size: 16 }))
    : null);

  function select(i) {
    selected = i;
    selectionHooks.forEach((fn) => fn());
  }

  // ----- the text, in English or Indonesian -----
  // viewer: the copy shown in the full screen window (no Fs button, no link to the Vocabulary tab). Returns { nodes, dispose }.
  function textPanel(lang, { viewer = false } = {}) {
    const english = lang === "en";
    const lines = english ? item.lines : item.linesId;
    const passage = english ? item.passage : item.passageId;
    const voice = english ? undefined : idLang;
    const slot = el("div", { className: dialogue ? "dialogue" : "passage-text", lang });
    const lookup = english ? el("div", { className: "lookup lookup-bar" }) : null;
    // const hideBtn = el("button", { type: "button", className: "chip-btn js-hide-text", onclick: () => { textHidden = !textHidden; textViews.forEach((v) => v.draw()); } });
    const hideBtn = null;
    const roleBtns = dialogue && item.speakers.length > 1
      ? item.speakers.map((s) => el("button", {
          type: "button", className: "chip-btn", dataset: { speaker: s.id }, "aria-pressed": "false",
          onclick: () => { if (masked.has(s.id)) masked.delete(s.id); else masked.add(s.id); revealed.clear(); textViews.forEach((v) => v.draw()); },
        }, s.name))
      : [];

    // The text with the vocabulary words as buttons (English only: the vocabulary is English).
    const withVocab = (text) => (english ? I.highlightSegments(text, matcher) : [{ text }]).map((seg) => (seg.vocab === undefined
      ? seg.text
      : el("button", {
          type: "button", className: `vocab-word${seg.vocab === selected ? " is-selected" : ""}`, dataset: { vocab: String(seg.vocab) },
          title: item.vocab[seg.vocab].meaning, onclick: () => select(seg.vocab === selected ? -1 : seg.vocab),
        }, seg.text)));

    function lineNode(line, i) {
      const spk = speakerOf(line.speaker);
      const side = item.speakers.indexOf(spk) % 2 ? "right" : "left";
      const hidden = masked.has(spk.id) && !revealed.has(i);
      const show = () => { revealed.add(i); textViews.forEach((v) => v.draw()); };
      return el("div", { className: `line spk-${I.speakerColor(spk.color)} ${side}${hidden ? " masked" : ""}` },
        el("span", { className: "avatar", "aria-hidden": "true", textContent: spk.name.replace(/^(ms|mr|mrs|dr|bu|pak)\.?\s+/i, "").charAt(0).toUpperCase() }),
        el("div", { className: "bubble", ...(hidden ? { role: "button", tabindex: "0", title: "Click to show this line", onclick: show, onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); show(); } } } : {}) },
          el("span", { className: "who" }, el("strong", { textContent: spk.name }), spk.role ? ` · ${spk.role}` : ""),
          el("p", { className: "said" }, ...withVocab(line.text))),
        hidden ? null : ttsButton(line.text, `Read ${spk.name}'s line aloud`, voice, spk.voice));
    }

    function draw() {
      mount(hideBtn, icon(textHidden ? "eye" : "eye-off", { size: 15 }), textHidden ? "Show text" : "Hide text");
      // hideBtn.setAttribute("aria-pressed", String(textHidden));
      if (hideBtn) { hideBtn.setAttribute("aria-pressed", String(textHidden)); }
      roleBtns.forEach((b) => b.setAttribute("aria-pressed", String(masked.has(b.dataset.speaker))));
      // add opening section to the dialog or passage
      slot.addChild(el("div", { className: "opening-text" },
        el("div", { textContent: "Are you ready?" }),
        el("div", { textContent: "3" }),
        el("div", { textContent: "2" }),
        el("div", { textContent: "1" })
      ));
      if (textHidden) {
        mount(slot, el("div", { className: "text-hidden" }, icon("eye-off", { size: 28 }), el("p", { textContent: "The text is hidden. Listen first, then press Show text." })));
      } else if (dialogue) {
        mount(slot, lines.map(lineNode));
      } else {
        mount(slot, passage.split(/\n\s*\n/).filter((p) => p.trim()).map((par) =>
          el("div", { className: "iread-p" }, el("p", {}, ...withVocab(par)), ttsButton(par.replace(/\s+/g, " "), "Read this paragraph aloud", voice, item.voice))));
      }
      // add closing section to the dialog or passage
      slot.addChid(el("div", { className: "closing-text" },
        el("div", { textContent: "Congrats.." }),
        el("div", { textContent: "You did it" }),
        el("div", { textContent: "Good job 😁" })
      ));
    }
    const view = { draw };
    textViews.push(view);
    let hook = null;

    if (english) {
      if (!viewer) englishSlot = slot;
      const drawLookup = () => {
        const v = item.vocab[selected];
        mount(lookup, v ? [
          el("div", { className: "lookup-head" },
            el("strong", { className: "lookup-word", textContent: v.word }),
            v.pos ? el("span", { className: "badge badge-soft", textContent: v.pos }) : null,
            ttsButton(v.word, `Hear the word ${v.word}`, undefined, wordVoice)),
          v.meaning ? el("p", { className: "lookup-meaning", textContent: v.meaning }) : null,
          v.examples.length ? el("ul", { className: "lookup-examples" }, ...v.examples.map((x) => richText(x, "li"))) : null,
          el("div", { className: "lookup-foot" },
            viewer ? null : el("button", { type: "button", className: "link-btn", textContent: "Open in Vocabulary", onclick: () => tabs.select("vocab", { focus: true }) }),
            el("button", { type: "button", className: "link-btn", textContent: "Close", onclick: () => select(-1) })),
        ] : null);
      };
      hook = () => {
        slot.querySelectorAll(".vocab-word").forEach((b) => b.classList.toggle("is-selected", Number(b.dataset.vocab) === selected));
        drawLookup();
      };
      selectionHooks.push(hook);
      drawLookup();
    }
    draw();

    const fsBtn = viewer ? null : el("button", {
      type: "button", className: "chip-btn js-fs", title: "Full screen view", "aria-label": "Full screen view",
      onclick: () => showFullScreen(lang, fsBtn),
    }, icon("fullscreen", { size: 16 }), "Fs");
    const roleRow = roleBtns.length ? [el("span", { className: "muted", textContent: "Role-play: hide the lines of" }), ...roleBtns] : [];
    // In the full screen window, Hide text is a control in its footer; the role-play buttons stay above the text.
    const tools = viewer
      ? (roleRow.length ? el("div", { className: "text-tools" }, ...roleRow) : null)
      : el("div", { className: "text-tools" }, hideBtn, ...roleRow, fsBtn);
    const dispose = () => { // the viewer closed: stop updating its copy
      textViews.splice(textViews.indexOf(view), 1);
      if (hook) selectionHooks.splice(selectionHooks.indexOf(hook), 1);
    };
    return { nodes: [tools, lookup, slot], footer: viewer ? [hideBtn] : [], dispose };
  }

  /** The Fs button: the same text in a window with text size and window size controls. */
  async function showFullScreen(lang, trigger) {
    await openViewer({
      title: `${noun} (${lang === "en" ? "eng" : "id"}) · ${item.title}`,
      render: () => { const panel = textPanel(lang, { viewer: true }); return { content: panel.nodes, tools: panel.footer, dispose: panel.dispose }; },
    });
    trigger?.focus();
  }

  // ----- vocabulary -----
  function vocabPanel() {
    const cards = item.vocab.map((v, i) => el("article", {
      className: "vocab-card", dataset: { vocab: String(i) },
      onclick: (e) => { if (!e.target.closest("button")) select(i === selected ? -1 : i); },
    },
      el("div", { className: "lookup-head" },
        el("strong", { className: "lookup-word", textContent: v.word }),
        v.pos ? el("span", { className: "badge badge-soft", textContent: v.pos }) : null,
        ttsButton(v.word, `Hear the word ${v.word}`, undefined, wordVoice)),
      v.meaning ? el("p", { className: "lookup-meaning", textContent: v.meaning }) : null,
      v.examples.length ? el("ul", { className: "lookup-examples" }, ...v.examples.map((x) => richText(x, "li"))) : null,
      tabs.ids.includes("en") ? el("button", {
        type: "button", className: "link-btn", textContent: "Show in the text",
        onclick: () => { select(i); tabs.select("en"); englishSlot?.querySelector(".vocab-word.is-selected")?.scrollIntoView({ block: "center" }); },
      }) : null));
    const mark = () => cards.forEach((c, i) => c.classList.toggle("is-selected", i === selected));
    selectionHooks.push(mark);
    mark(); // the tab is built when it is first opened, which may be after a word was chosen elsewhere
    return el("div", { className: "vocab-grid" }, ...cards);
  }

  // ----- grammar and sentence patterns -----
  const grammarPanel = () => el("div", { className: "grammar-grid" }, ...item.grammar.map((g) => el("article", { className: "grammar-card" },
    g.title ? el("h3", { textContent: g.title }) : null,
    g.formula ? el("code", { className: "formula", textContent: g.formula }) : null,
    g.explanation ? richText(g.explanation, "p", "grammar-explain") : null,
    g.examples.length ? el("ul", {}, ...g.examples.map((x) => richText(x, "li"))) : null)));

  // ----- questions: answers stay hidden until asked for -----
  function questionsPanel() {
    const toggles = [];
    const items = item.questions.map((q) => {
      const ans = el("p", { className: "answer", hidden: true }, el("strong", { textContent: "Answer: " }), q.answer);
      const btn = el("button", { type: "button", className: "chip-btn", "aria-pressed": "false" });
      const set = (on) => { ans.hidden = !on; btn.setAttribute("aria-pressed", String(on)); btn.textContent = on ? "Hide answer" : "Show answer"; };
      set(false);
      btn.onclick = () => set(ans.hidden);
      if (q.answer) toggles.push(set);
      return el("li", {}, el("p", { className: "q", textContent: q.question }), q.answer ? btn : null, q.answer ? ans : null);
    });
    let all = false;
    const allBtn = el("button", {
      type: "button", className: "link-btn", textContent: "Show all answers",
      onclick: () => { all = !all; toggles.forEach((set) => set(all)); allBtn.textContent = all ? "Hide all answers" : "Show all answers"; },
    });
    return [toggles.length ? el("div", { className: "tab-tools" }, allBtn) : null, el("ol", { className: "questions" }, ...items)];
  }

  // ----- the page -----
  // Without an audio file the text is read aloud: a dialogue with a voice for each speaker, a reading in its voice.
  const player = item.audioPath || item.ttsText
    ? createSoundPlayer({ path: item.audioPath, text: item.ttsText, ...(item.voice ? { voice: item.voice } : {}), ...(item.speechParts ? { parts: item.speechParts } : {}) })
    : null;
  const hasEnglish = dialogue ? item.lines.length > 0 : item.passage.trim() !== "";
  const canNotes = can(ctx.session, ctx.roles, "iread.notes") && item.notes.trim() !== "";
  tabs = createTabs({
    label: "Lesson sections",
    className: "iread-tabs",
    tabs: [
      hasEnglish ? { id: "en", label: `${noun} (eng)`, icon: typeIcon(item.type), persist: true, render: () => textPanel("en").nodes } : null,
      item.hasId ? { id: "id", label: `${noun} (id)`, icon: typeIcon(item.type), persist: true, render: () => textPanel("id").nodes } : null,
      item.vocab.length ? { id: "vocab", label: "Vocabulary", icon: "file", persist: true, render: vocabPanel } : null,
      item.grammar.length ? { id: "grammar", label: "Grammar and sentence patterns", icon: "test", persist: true, render: grammarPanel } : null,
      item.questions.length ? { id: "questions", label: "Questions", icon: "chat", persist: true, render: questionsPanel } : null,
      canNotes ? { id: "notes", label: "Teacher notes", icon: "pencil", persist: true, render: () => richText(item.notes, "div", "notes-body") } : null,
    ],
  });

  const head = el("div", { className: "iread-head" },
    el("div", { className: "card-tags" },
      el("span", { className: `type-pill type-${item.type}` }, icon(typeIcon(item.type), { size: 14 }), I.TYPE_LABELS[item.type]),
      item.level ? el("span", { className: `level-pill lv-${item.level}`, textContent: E.facetLabel(item.level) }) : null),
    el("h1", { textContent: item.title }),
    el("p", { className: "lede", textContent: [item.collection, item.author].filter(Boolean).join(" · ") }));
  const listen = player ? el("section", { className: "panel iread-listen" }, player) : null;

  // More room to read: hide the top menu, the title and the audio.
  const views = createViewToggles({
    page: "iread",
    toggles: [
      topbarToggle,
      { id: "head", label: "Title", title: "the title", apply: (visible) => { head.hidden = !visible; } },
      ...(listen ? [{ id: "audio", label: "Audio", title: "the audio player", apply: (visible) => { listen.hidden = !visible; } }] : []),
    ],
  });

  mount(root,
    el("div", { className: "view-row" },
      el("button", { className: "link-btn", type: "button", textContent: "← All items", onclick: () => { views.dispose(); onBack(); } }),
      views.node),
    head,
    listen,
    el("section", { className: "panel iread-tabpanel" }, tabs.node));
  window.scrollTo({ top: 0 });
}
