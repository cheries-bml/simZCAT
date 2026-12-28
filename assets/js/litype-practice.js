// The practice page: listen to a sentence, type it, press Enter to check, see which words are wrong, go to the next one.
//   Ctrl (pressed and released on its own)  play / replay the sentence
//   Enter                                   check the answer; after a correct answer: next sentence
//   Esc                                     clear what was typed
//   Alt+A  show the answer     Alt+S  skip the sentence (asks first)     Alt+T  show / hide the translation
import { el, mount } from "./util.js";
import { icon } from "./icons.js";
import { createSoundPlayer } from "./sound-ui.js";
import { sounds } from "./sound.js";
import { confirmModal } from "./modal.js";
import { openWaitModal } from "./waiting.js";
import { createViewToggles, topbarToggle } from "./view-toggles.js";
import * as L from "./litype-engine.js";
import { loadOptions, saveOptions, loadProgress, markDone, markSkipped } from "./litype-store.js";

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** mode "all": every sentence of the section from the first; mode "skipped": only the sentences that were skipped. */
export function renderPractice(root, ctx, topic, section, { mode = "all", onBack, onAgain, onContinue }) {
  sounds.stop();
  const user = ctx.session.username;
  const items = mode === "skipped" ? L.skippedItems(loadProgress(user), topic, section) : section.items;
  const waitMax = ctx.config.waitingTime?.max ?? L.MAX_WAIT_SECONDS;
  let opts = loadOptions();
  let index = 0;
  const results = items.map(() => ({ attempts: 0, correct: false, firstTry: false, revealed: false, skipped: false }));
  let state = "typing"; // "typing" | "wrong" | "correct" | "revealed" | "done"
  let showTranslation = false;
  let busy = false;     // a window (waiting, confirmation) is open
  let input = null, feedback = null, bar = null, translationBtn = null, translationSlot = null;

  const stage = el("div");
  const item = () => items[index];
  const source = () => ({ path: item().sound, text: item().text, voice: item().voice }); // no sound file, or a broken one: the browser reads it
  const finished = () => state === "correct" || state === "revealed" || state === "done";

  function play() {
    sounds.stop(); // pressing again starts the sentence from the beginning
    sounds.playSource(source());
  }

  // ----- one sentence -----
  function drawItem() {
    state = "typing";
    const it = item();
    sounds.stop();
    if (items[index + 1]?.sound) sounds.preload(items[index + 1].sound);

    input = el("textarea", {
      className: "lt-input", rows: 2, placeholder: "Type what you hear…", "aria-label": "Type what you hear",
      autocomplete: "off", spellcheck: false, lang: "en",
    });
    input.setAttribute("autocapitalize", "off");
    input.setAttribute("autocorrect", "off");
    feedback = el("div", { className: "lt-feedback-slot", "aria-live": "polite" });
    bar = el("span", {});
    translationSlot = el("p", { className: "lt-translation", lang: "id" });
    translationBtn = it.translation
      ? el("button", { type: "button", className: "chip-btn js-translation", title: "Show or hide the translation (Alt+T)", "aria-pressed": String(showTranslation), onclick: toggleTranslation }, icon("book", { size: 15 }), "Translation")
      : null;
    drawTranslation();

    mount(stage, el("section", { className: "panel lt-card" },
      el("div", { className: "lt-progress" },
        el("span", { className: "muted", textContent: `${mode === "skipped" ? "Skipped sentence" : "Sentence"} ${index + 1} of ${items.length}` }),
        el("span", { className: "lt-bar", "aria-hidden": "true" }, bar)),
      createSoundPlayer(source()),
      input,
      el("div", { className: "lt-actions" },
        el("button", { type: "button", className: "btn js-check", title: "Check (Enter)", onclick: () => check() }, icon("tick", { size: 18 }), "Check"),
        el("button", { type: "button", className: "btn btn-ghost js-reveal", title: "Show the answer (Alt+A)", onclick: reveal, textContent: "Show answer" }),
        el("button", { type: "button", className: "btn btn-ghost js-skip", title: "Skip this sentence (Alt+S)", onclick: skip }, "Skip", icon("skip", { size: 18 })),
        translationBtn),
      translationSlot,
      feedback));
    paintBar();
    input.focus();
    if (opts.autoPlay) setTimeout(play, 0);
  }

  function drawTranslation() {
    translationSlot.textContent = showTranslation && item().translation ? item().translation : "";
    translationSlot.hidden = !translationSlot.textContent;
    translationBtn?.setAttribute("aria-pressed", String(showTranslation));
  }
  function toggleTranslation() {
    if (state === "done" || !item().translation) return;
    showTranslation = !showTranslation;
    drawTranslation();
  }

  function paintBar() { bar.style.width = `${((index + (state === "correct" || state === "revealed" ? 1 : 0)) / items.length) * 100}%`; }

  // ----- checking -----
  function check({ count = true } = {}) {
    if (finished()) return;
    const it = item(), r = results[index];
    if (!input.value.trim()) { mount(feedback, el("p", { className: "lt-hint", textContent: "Type what you hear first." })); return; }
    if (count) r.attempts++;
    if (L.isCorrect(it, input.value, opts)) {
      state = "correct";
      r.correct = true;
      r.firstTry = r.attempts <= 1 && !r.revealed;
      markDone(user, topic.path, section.key, it.key);
      // input.readOnly = true;
      showEnd("correct");
    } else {
      state = "wrong";
      showWrong(L.diffAnswer(it, input.value, opts));
    }
    paintBar();
  }

  const gapNode = (g) => {
    const node = el("span", { className: "lt-gap", role: "img", "aria-label": `${plural(g.count, "word")} missing here`, title: `${plural(g.count, "word")} missing here`, textContent: " " });
    node.style.minWidth = `${Math.max(3, Math.min(g.length, 20))}ch`;
    return node;
  };

  function showWrong(diff) {
    const gapAt = new Map(diff.gaps.map((g) => [g.at, g]));
    const parts = [];
    diff.tokens.forEach((t, i) => {
      if (gapAt.has(i)) parts.push(gapNode(gapAt.get(i)), " ");
      parts.push(el("span", { className: `lt-word ${t.status}`, textContent: t.text }), " ");
    });
    if (gapAt.has(diff.tokens.length)) parts.push(gapNode(gapAt.get(diff.tokens.length)));
    const summary = diff.spacing
      ? "Every word is right, but check the spaces."
      : [diff.wrong ? `${plural(diff.wrong, "word")} wrong` : "", diff.missing ? `${plural(diff.missing, "word")} missing` : ""].filter(Boolean).join(" · ");
    mount(feedback, el("div", { className: "lt-feedback wrong", role: "status" },
      el("p", { className: "lt-fb-title" }, icon("warn", { size: 20 }), el("strong", { textContent: "Not quite" }), el("span", { className: "muted", textContent: summary })),
      el("p", { className: "lt-typed" }, ...parts),
      el("p", { className: "lt-hint" }, "Listen again, fix the red words and press ", el("kbd", { textContent: "Enter" }), ".")));
  }

  // The panel after a correct answer, or after Show answer: the sentence, its translation and the Next button.
  function showEnd(kind) {
    const it = item(), last = index === items.length - 1;
    const nextBtn = el("button", { type: "button", className: "btn js-next", onclick: next }, last ? "Finish" : "Next", icon("chevron", { size: 18 }));
    mount(feedback, el("div", { className: `lt-feedback ${kind}`, role: "status" },
      kind === "correct"
        ? el("div", { className: "lt-success" }, icon("check-circle", { size: 30 }), el("strong", { textContent: "You are correct" }))
        : el("div", { className: "lt-success reveal" }, icon("book", { size: 26 }), el("strong", { textContent: "The sentence" })),
      el("p", { className: "lt-sentence", textContent: it.text }),
      it.translation ? el("p", { className: "lt-translation", lang: "id", textContent: it.translation }) : null,
      el("div", { className: "lt-actions" }, nextBtn, el("span", { className: "muted" }, "or press ", el("kbd", { textContent: "Enter" })))));
    nextBtn.focus();
  }

  function reveal() {
    if (finished() || busy) return;
    state = "revealed";
    results[index].revealed = true;
    // input.readOnly = true;
    showEnd("reveal");
    paintBar();
  }

  /** Skipping asks first, so that a click or a key press by accident does not lose the sentence. */
  async function skip() {
    if (finished() || busy) return;
    busy = true;
    const ok = await confirmModal("Skip this sentence?", "You can come back to the sentences you skipped with Continue.", { confirmLabel: "Skip" });
    busy = false;
    if (!root.isConnected) return;
    if (!ok) { input.focus(); return; }
    results[index].skipped = true;
    markSkipped(user, topic.path, section.key, item().key);
    await advance();
  }

  // The next sentence: after the pause (the waiting window), if the options ask for one.
  function next() { advance(); }
  async function advance() {
    if (busy || state === "done") return;
    if (results[index].revealed && !results[index].correct) markSkipped(user, topic.path, section.key, item().key); // gave up
    if (index >= items.length - 1) { showDone(); return; } // no next sentence, so nothing to wait for
    const seconds = Math.min(opts.waitSeconds || 0, waitMax);
    if (seconds > 0) {
      busy = true;
      await openWaitModal(seconds, ctx, "Next sentence in");
      busy = false;
      if (!root.isConnected || state === "done") return;
    }
    index++;
    drawItem();
  }

  // ----- the end of the section -----
  function showDone() {
    state = "done";
    sounds.stop();
    const correct = results.filter((r) => r.correct).length;
    const left = L.skippedItems(loadProgress(user), topic, section).length;
    const stat = (value, label) => el("div", {}, el("strong", { textContent: String(value) }), el("span", { className: "muted", textContent: label }));
    mount(stage, el("section", { className: "panel lt-card lt-done" },
      el("div", { className: "lt-success" }, icon("check-circle", { size: 34 }), el("h2", { textContent: mode === "skipped" ? "Skipped sentences done" : "Section complete" })),
      el("p", { className: "lede", textContent: `${section.title} · ${topic.topic}` }),
      el("div", { className: "lt-stats" },
        stat(`${correct} / ${items.length}`, "typed correctly"),
        stat(results.filter((r) => r.firstTry).length, "right the first time"),
        stat(results.reduce((n, r) => n + r.attempts, 0), "checks"),
        stat(results.filter((r) => r.revealed).length, "answers shown"),
        stat(results.filter((r) => r.skipped).length, "skipped")),
      el("div", { className: "lt-actions" },
        left ? el("button", { type: "button", className: "btn js-continue-skipped", onclick: () => { leave(); onContinue(); } }, `Practise the ${plural(left, "skipped sentence")}`) : null,
        el("button", { type: "button", className: left ? "btn btn-ghost" : "btn", onclick: () => { leave(); onAgain(); } }, "Practise again"),
        el("button", { type: "button", className: "btn btn-ghost", onclick: () => { leave(); onBack(); } }, "Back to the topic"))));
  }

  // ----- options -----
  const save = (patch) => { opts = { ...opts, ...patch }; saveOptions(opts); };
  const checkbox = (key, label, hint) => el("label", { className: "lt-option" },
    el("input", {
      type: "checkbox", checked: opts[key], dataset: { option: key },
      onchange: (e) => { save({ [key]: e.target.checked }); if (state === "wrong") check({ count: false }); }, // show the result with the new setting
    }),
    el("span", {}, el("strong", { textContent: label }), el("small", { className: "muted", textContent: hint })));
  const radio = (value, label) => el("label", { className: "lt-radio" },
    el("input", { type: "radio", name: "lt-sound", value, checked: (value === "auto") === opts.autoPlay, onchange: () => save({ autoPlay: value === "auto" }) }), label);
  const optionsPanel = el("fieldset", { className: "lt-options" }, el("legend", { textContent: "Options" }),
    checkbox("caseSensitive", "Case sensitive", "Capital letters must match. Off: capitals do not matter."),
    checkbox("extraSpaces", "Ignore extra spaces", "Spaces at the ends and repeated spaces do not matter."),
    checkbox("ignoreSpecial", "Ignore special characters", 'Marks such as , . ? ! " \' - are not compared.'),
    el("div", { className: "lt-option lt-sound", role: "radiogroup", "aria-label": "Sound" },
      el("span", {}, el("strong", { textContent: "Sound" }), el("small", { className: "muted", textContent: "Auto play starts each sentence by itself; with manual play, press the play button or Ctrl." }),
        el("span", { className: "lt-radios" }, radio("auto", "Auto play"), radio("manual", "Manual play")))),
    el("label", { className: "lt-option lt-wait" },
      el("input", {
        type: "number", min: 0, max: waitMax, step: 1, placeholder: "0", value: opts.waitSeconds || "", dataset: { option: "waitSeconds" }, "aria-label": "Pause after Next (seconds)",
        oninput: (e) => save({ waitSeconds: Math.min(Math.max(Math.floor(Number(e.target.value)) || 0, 0), waitMax) }),
      }),
      el("span", {}, el("strong", { textContent: "Pause after Next (seconds)" }), el("small", { className: "muted", textContent: "A short waiting window before the next sentence. Empty or 0: go straight on." }))));

  // ----- more room: hide the top menu, the title and the options -----
  const head = el("div", { className: "iread-head" },
    el("div", { className: "card-tags" }, topic.level ? el("span", { className: `level-pill lv-${topic.level}`, textContent: topic.level[0].toUpperCase() + topic.level.slice(1) }) : null),
    el("h1", { textContent: section.title }));
  const views = createViewToggles({
    page: "litype",
    toggles: [
      topbarToggle,
      { id: "head", label: "Title", title: "the title", apply: (visible) => { head.hidden = !visible; } },
      { id: "options", label: "Options", title: "the options", apply: (visible) => { optionsPanel.hidden = !visible; } },
    ],
  });

  // ----- keyboard -----
  let ctrlAlone = false;
  function leave() { window.removeEventListener("keydown", onKeyDown); window.removeEventListener("keyup", onKeyUp); views.dispose(); }
  function onKeyDown(e) {
    if (!root.isConnected) { window.removeEventListener("keydown", onKeyDown); window.removeEventListener("keyup", onKeyUp); return; } // the page was left
    if (document.querySelector("dialog[open]")) return; // a window is open: its own buttons and keys
    if (e.key === "Control") { if (!e.repeat) ctrlAlone = true; return; }
    ctrlAlone = false; // another key while Ctrl is held (Ctrl+C, Ctrl+V ...) is not a tap on Ctrl
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      const action = { KeyA: reveal, KeyS: skip, KeyT: toggleTranslation }[e.code];
      if (action && state !== "done") { e.preventDefault(); if (!e.repeat) action(); }
      return;
    }
    if (e.key === "Enter") {
      const t = e.target;
      if (t !== input && t !== document.body && !t.classList?.contains("js-next")) return; // buttons and checkboxes keep their own Enter
      e.preventDefault();
      if (e.repeat || state === "done") return;
      if (state === "correct" || state === "revealed") next(); else check();
    } else if (e.key === "Escape" && (state === "typing" || state === "wrong")) {
      input.value = "";
      mount(feedback);
      state = "typing";
      input.focus();
    }
  }
  function onKeyUp(e) {
    if (e.key === "Control" && ctrlAlone) {
      ctrlAlone = false;
      if (root.isConnected && state !== "done" && !document.querySelector("dialog[open]")) play();
    }
  }
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);

  const key = (k, text) => el("span", {}, el("kbd", { textContent: k }), ` ${text}`);
  mount(root,
    el("div", { className: "view-row" },
      // el("button", { className: "link-btn", type: "button", textContent: `← ${topic.topic}`, onclick: () => { leave(); onBack(); } }),
      el("button", { className: "link-btn", type: "button", textContent: `← Back`, onclick: () => { leave(); onBack(); } }),
      views.node),
    head,
    stage,
    optionsPanel,
    el("p", { className: "lt-shortcuts muted" }, icon("keyboard", { size: 16 }),
      key("Ctrl", "play / replay"), " · ", key("Enter", "check, then next"), " · ", key("Esc", "clear"), " · ",
      key("Alt+A", "show answer"), " · ", key("Alt+S", "skip"), " · ", key("Alt+T", "translation")));
  if (items.length) drawItem(); else mount(stage, el("p", { className: "panel", textContent: "No skipped sentences." }));
  window.scrollTo({ top: 0 });
}
