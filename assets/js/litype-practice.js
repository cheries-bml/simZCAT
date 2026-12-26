// The practice page: listen to a sentence, type it, press Enter to check, see which words are wrong, go to the next one.
//   Ctrl (pressed and released on its own)  play / replay the sentence
//   Enter                                   check the answer; after a correct answer: next sentence
//   Esc                                     clear what was typed
import { el, mount } from "./util.js";
import { icon } from "./icons.js";
import { createSoundPlayer } from "./sound-ui.js";
import { sounds } from "./sound.js";
import * as L from "./litype-engine.js";
import { loadOptions, saveOptions, loadProgress, markDone } from "./litype-store.js";

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function renderPractice(root, ctx, topic, section, { fromStart = false, onBack, onAgain }) {
  sounds.stop();
  const user = ctx.session.username;
  const items = section.items;
  let opts = loadOptions();
  const doneBefore = new Set(L.doneKeys(loadProgress(user), topic.path, section.key));
  let index = fromStart ? 0 : Math.max(0, items.findIndex((i) => !doneBefore.has(i.key))); // the first sentence not typed correctly yet
  const results = items.map(() => ({ attempts: 0, correct: false, firstTry: false, revealed: false, skipped: false }));
  let state = "typing"; // "typing" | "wrong" | "correct" | "revealed" | "done"
  let showTranslation = false;
  let input = null, feedback = null, bar = null;

  const stage = el("div");
  const item = () => items[index];
  const source = () => ({ path: item().sound, text: item().text }); // no sound file, or a broken one: the browser reads the sentence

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
    const translation = it.translation
      ? el("button", {
          type: "button", className: "chip-btn", "aria-pressed": String(showTranslation),
          onclick: (e) => { showTranslation = !showTranslation; e.currentTarget.setAttribute("aria-pressed", String(showTranslation)); drawTranslation(); },
        }, icon("book", { size: 15 }), "Translation")
      : null;
    const translationSlot = el("p", { className: "lt-translation", lang: "id" });
    function drawTranslation() { translationSlot.textContent = showTranslation && it.translation ? it.translation : ""; translationSlot.hidden = !translationSlot.textContent; }
    drawTranslation();

    mount(stage, el("section", { className: "panel lt-card" },
      el("div", { className: "lt-progress" },
        el("span", { className: "muted", textContent: `Sentence ${index + 1} of ${items.length}` }),
        el("span", { className: "lt-bar", "aria-hidden": "true" }, bar)),
      createSoundPlayer(source()),
      input,
      el("div", { className: "lt-actions" },
        el("button", { type: "button", className: "btn js-check", onclick: () => check() }, icon("tick", { size: 18 }), "Check"),
        el("button", { type: "button", className: "btn btn-ghost js-reveal", onclick: reveal, textContent: "Show answer" }),
        el("button", { type: "button", className: "btn btn-ghost js-skip", onclick: skip }, "Skip", icon("skip", { size: 18 })),
        translation),
      translationSlot,
      feedback));
    paintBar();
    input.focus();
    if (opts.autoPlay) setTimeout(play, 0);
  }

  function paintBar() { bar.style.width = `${((index + (state === "correct" || state === "revealed" ? 1 : 0)) / items.length) * 100}%`; }

  // ----- checking -----
  function check({ count = true } = {}) {
    if (state === "correct" || state === "revealed" || state === "done") return;
    const it = item(), r = results[index];
    if (!input.value.trim()) { showMessage("Type what you hear first.", "empty"); return; }
    if (count) r.attempts++;
    if (L.isCorrect(it, input.value, opts)) {
      state = "correct";
      r.correct = true;
      r.firstTry = r.attempts <= 1 && !r.revealed;
      markDone(user, topic.path, section.key, it.key);
      // input.readOnly = true;
      input.readOnly = input.readOnly ? false : true;
      showEnd("correct");
    } else {
      state = "wrong";
      showWrong(L.diffAnswer(it, input.value, opts));
    }
    paintBar();
  }

  function showMessage(text) {
    mount(feedback, el("p", { className: "lt-hint", textContent: text }));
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
    if (state === "correct" || state === "revealed" || state === "done") return;
    state = "revealed";
    results[index].revealed = true;
    // input.readOnly = true;
    input.readOnly = input.readOnly ? false : true;
    showEnd("reveal");
    paintBar();
  }

  function skip() {
    if (state === "correct" || state === "revealed" || state === "done") return;
    results[index].skipped = true;
    next();
  }

  function next() {
    if (state === "done") return;
    if (index < items.length - 1) { index++; drawItem(); } else showDone();
  }

  // ----- the end of the section -----
  function showDone() {
    state = "done";
    sounds.stop();
    const correct = results.filter((r) => r.correct).length;
    const stat = (value, label) => el("div", {}, el("strong", { textContent: String(value) }), el("span", { className: "muted", textContent: label }));
    mount(stage, el("section", { className: "panel lt-card lt-done" },
      el("div", { className: "lt-success" }, icon("check-circle", { size: 34 }), el("h2", { textContent: "Section complete" })),
      el("p", { className: "lede", textContent: `${section.title} · ${topic.topic}` }),
      el("div", { className: "lt-stats" },
        stat(`${correct} / ${items.length}`, "typed correctly"),
        stat(results.filter((r) => r.firstTry).length, "right the first time"),
        stat(results.reduce((n, r) => n + r.attempts, 0), "checks"),
        stat(results.filter((r) => r.revealed).length, "answers shown"),
        stat(results.filter((r) => r.skipped).length, "skipped")),
      el("div", { className: "lt-actions" },
        el("button", { type: "button", className: "btn", onclick: () => { cleanup(); onAgain(); } }, "Practise again"),
        el("button", { type: "button", className: "btn btn-ghost", onclick: () => { cleanup(); onBack(); } }, "Back to the topic"))));
  }

  // ----- options -----
  const OPTIONS = [
    ["caseSensitive", "Case sensitive", "Capital letters must match. Off: capitals do not matter."],
    ["extraSpaces", "Ignore extra spaces", "Spaces at the ends and repeated spaces do not matter."],
    ["ignoreSpecial", "Ignore special characters", 'Marks such as , . ? ! " \' - are not compared.'],
    ["autoPlay", "Play automatically", "Play each sentence when it appears."],
  ];
  const optionsPanel = el("fieldset", { className: "lt-options" }, el("legend", { textContent: "Options" }),
    ...OPTIONS.map(([key, label, hint]) => el("label", { className: "lt-option" },
      el("input", {
        type: "checkbox", checked: opts[key], dataset: { option: key },
        onchange: (e) => {
          opts = { ...opts, [key]: e.target.checked };
          saveOptions(opts);
          if (key !== "autoPlay" && state === "wrong") check({ count: false }); // show the result with the new settings
        },
      }),
      el("span", {}, el("strong", { textContent: label }), el("small", { className: "muted", textContent: hint })))));

  // ----- keyboard -----
  let ctrlAlone = false;
  const cleanup = () => { window.removeEventListener("keydown", onKeyDown); window.removeEventListener("keyup", onKeyUp); };
  function onKeyDown(e) {
    if (!root.isConnected) { cleanup(); return; } // the page was left
    if (e.key === "Control") { if (!e.repeat) ctrlAlone = true; return; }
    ctrlAlone = false; // another key while Ctrl is held (Ctrl+C, Ctrl+V ...) is not a tap on Ctrl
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
      if (root.isConnected && state !== "done") play();
    }
  }
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);

  mount(root,
    el("button", { className: "link-btn", type: "button", textContent: `← ${topic.topic}`, onclick: () => { cleanup(); onBack(); } }),
    el("div", { className: "iread-head" },
      el("div", { className: "card-tags" }, topic.level ? el("span", { className: `level-pill lv-${topic.level}`, textContent: topic.level[0].toUpperCase() + topic.level.slice(1) }) : null),
      el("h1", { textContent: section.title })),
    stage,
    optionsPanel,
    el("p", { className: "lt-shortcuts muted" }, icon("keyboard", { size: 16 }),
      el("span", {}, el("kbd", { textContent: "Ctrl" }), " play / replay"), " · ",
      el("span", {}, el("kbd", { textContent: "Enter" }), " check, then next"), " · ",
      el("span", {}, el("kbd", { textContent: "Esc" }), " clear")));
  drawItem();
  window.scrollTo({ top: 0 });
}
