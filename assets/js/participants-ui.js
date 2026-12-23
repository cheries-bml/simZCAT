// Participants: a host enters other people's answers during a test and sees a leaderboard.
import { el, mount, richText } from "./util.js";
import { icon } from "./icons.js";
import { openModal, confirmModal } from "./modal.js";
import { createTabs } from "./tabs.js";
import * as E from "./test-engine.js";
import { listParticipants, addParticipant, removeParticipant, clearParticipants } from "./participants.js";

const avatar = (p) => el("span", { className: "pt-avatar", "aria-hidden": "true", textContent: p.icon });
const nameCell = (p) => el("span", { className: "pt-who" }, avatar(p), el("span", { className: "pt-name" }, el("strong", { textContent: p.name }), p.description ? el("small", { textContent: p.description }) : null));
const list = (numbers) => (numbers.length ? numbers.join(", ") : "–");

/** The leaderboard table: rank, correct / wrong / unanswered, score and which question numbers were wrong. */
export function leaderboardNode(test, participants, answers) {
  if (!participants.length) return el("p", { className: "muted", textContent: "No participants yet." });
  const rows = E.leaderboard(test, participants, answers);
  const medal = (r) => (r.correct > 0 && r.rank <= 3 ? ["🥇", "🥈", "🥉"][r.rank - 1] : String(r.rank));
  const th = (text) => el("th", { scope: "col", textContent: text });
  return el("div", { className: "pt-board-wrap" },
    el("table", { className: "pt-board" },
      el("caption", { className: "sr-only", textContent: "Participants leaderboard" }),
      el("thead", {}, el("tr", {}, th("#"), th("Participant"), th("Correct"), th("Wrong"), th("Unanswered"), th("Score"), th("Wrong question no."), th("Unanswered no."))),
      el("tbody", {}, ...rows.map((r) => el("tr", { dataset: { rank: String(r.rank) } },
        el("td", { className: "pt-rank", textContent: medal(r) }),
        el("th", { scope: "row" }, nameCell(r.participant)),
        el("td", { className: "ok", textContent: String(r.correct) }),
        el("td", { className: "bad", textContent: String(r.incorrect) }),
        el("td", { textContent: String(r.unanswered) }),
        el("td", { className: "pt-score", textContent: `${r.percent}%` }),
        el("td", { className: "pt-nums", textContent: list(r.wrong) }),
        el("td", { className: "pt-nums", textContent: list(r.missed) }))))));
}

/** One line per participant for a question in the review: who answered what, and whether it was right. */
export function participantAnswersNode(q, index, participants, answers) {
  if (!participants.length) return null;
  return el("div", { className: "pt-answers" }, ...participants.map((p) => {
    const a = answers?.[p.id]?.[index], status = E.grade(q, a);
    return el("span", { className: `pt-chip ${status}` },
      el("span", { className: "pt-avatar", "aria-hidden": "true", textContent: p.icon }),
      el("strong", { textContent: `${p.name}: ` }), E.userAnswerText(q, a),
      el("span", { className: "mark", "aria-label": status, textContent: { correct: " ✓", incorrect: " ✗", unanswered: "" }[status] }));
  }));
}

/**
 * The Participants dialog with its three tabs: Set answer (for the question on screen), Add new, Leaderboard.
 * answers = { participantId: { questionIndex: answer } } is changed in place. Resolves when the dialog is closed.
 */
export function openParticipants({ user, test, index, answers }) {
  const q = test.questions[index], n = test.questions.length;
  let pending = null; // a message for the Add new tab, shown after it is built again
  let tabs = null;

  // ----- Set answer: the answer of every participant to the question on screen -----
  function answerPanel() {
    const roster = listParticipants(user);
    if (!roster.length) {
      return [el("p", { className: "muted", textContent: "No participants yet." }),
        el("button", { type: "button", className: "btn", textContent: "Add a participant", onclick: () => tabs.select("add", { focus: true }) })];
    }
    const multi = q.type !== "correction" && E.correctKeys(q).length > 1;
    const summary = el("span", { className: "muted pt-summary" });
    const countAnswered = () => roster.filter((p) => E.isAnswered(q, answers[p.id]?.[index])).length;
    const updateSummary = () => { summary.textContent = `${countAnswered()} of ${roster.length} answered`; };

    const get = (p) => answers[p.id]?.[index];
    const put = (p, value) => { (answers[p.id] ??= {})[index] = value; updateSummary(); };

    function row(p) {
      const node = el("div", { className: "pt-row", dataset: { pid: p.id } });
      const redraw = (focus) => { const fresh = row(p); node.replaceWith(fresh); (focus ? fresh.querySelector(focus) : null)?.focus(); };
      const done = E.isAnswered(q, get(p));
      const mark = el("span", { className: `pt-status${done ? " done" : ""}`, "aria-label": done ? "Answered" : "Not answered" }, done ? icon("tick", { size: 16 }) : null);

      let controls;
      if (q.type === "correction") {
        const a = get(p), segs = (q.multiErrorSegments || []).filter((s) => s.clickable);
        controls = el("div", { className: "pt-correction" },
          el("div", { className: "pt-segs", role: "group", "aria-label": `Marked parts for ${p.name}` },
            ...segs.map((s) => el("button", {
              type: "button", className: "chip-btn", textContent: s.text, "aria-pressed": String(!!a?.fixes && s.id in a.fixes), dataset: { seg: s.id },
              onclick: () => { put(p, E.toggleSegment(q, get(p), s.id)); redraw(`input[data-seg="${CSS.escape(s.id)}"]`); },
            })),
            el("button", { type: "button", className: "chip-btn", textContent: "No error", "aria-pressed": String(!!a?.noError), onclick: () => { put(p, E.toggleNoError(get(p))); redraw('[aria-pressed="true"]'); } })),
          ...segs.filter((s) => a?.fixes && s.id in a.fixes).map((s) => el("label", { className: "pt-fix" },
            el("span", { textContent: `Replace “${s.text}” with:` }),
            el("input", { type: "text", value: a.fixes[s.id], autocomplete: "off", dataset: { seg: s.id }, "aria-label": `${p.name}: replace ${s.text}`, oninput: (e) => put(p, E.setFix(get(p), s.id, e.target.value)) }))));
      } else {
        const chosen = new Set(get(p)?.selected ?? []);
        controls = el("div", { className: "pt-opts", role: "group", "aria-label": `Answer for ${p.name}` },
          ...E.optionList(q).map((o) => el("button", {
            type: "button", className: "pt-opt", textContent: o.key, "aria-pressed": String(chosen.has(o.key)), dataset: { key: o.key }, title: E.questionTitle({ type: "x", data: { question: o.text } }),
            onclick: () => { put(p, E.toggleOption(q, get(p), o.key)); redraw(`[data-key="${o.key}"]`); },
          })));
      }
      node.append(nameCell(p), controls, mark);
      return node;
    }

    updateSummary();
    return [
      el("div", { className: "pt-qhead" }, el("strong", { textContent: `Question ${index + 1} of ${n}` }), summary),
      el("p", { className: "pt-question", textContent: E.questionTitle(q) }),
      q.type === "correction" ? null : el("ul", { className: "pt-legend" }, ...E.optionList(q).map((o) => el("li", {}, el("strong", { textContent: `${o.key}. ` }), richText(o.text, "span")))),
      multi ? el("p", { className: "multi-note", textContent: `Select ${E.correctKeys(q).length} answers for each participant.` }) : null,
      el("div", { className: "pt-rows" }, ...roster.map(row)),
    ];
  }

  // ----- Add new: icon, name and description of a new participant, and the current list -----
  /** Builds the tab again with a message on top, and puts the cursor in the Name box. */
  function again(message, bad = false) {
    pending = { message, bad };
    tabs.refresh();
    tabs.node.querySelector("input[aria-label='Name']")?.focus();
  }

  function addPanel() {
    const { message = "", bad = false } = pending ?? {};
    pending = null;
    const roster = listParticipants(user);
    let chosen = E.PARTICIPANT_ICONS.find((ic) => !roster.some((p) => p.icon === ic)) ?? E.PARTICIPANT_ICONS[0];
    const msg = el("p", { className: `pt-msg${bad ? " bad" : ""}`, role: "status", textContent: message });
    const name = el("input", { type: "text", maxlength: 30, placeholder: "Name", autocomplete: "off", "aria-label": "Name", onkeydown: (e) => { if (e.key === "Enter") submit(); } });
    const desc = el("input", { type: "text", maxlength: 80, placeholder: "Description (optional)", autocomplete: "off", "aria-label": "Description", onkeydown: (e) => { if (e.key === "Enter") submit(); } });
    const icons = el("div", { className: "pt-icons", role: "radiogroup", "aria-label": "Icon" });
    const paintIcons = () => mount(icons, E.PARTICIPANT_ICONS.map((ic, i) => el("button", {
      type: "button", role: "radio", className: "pt-icon", textContent: ic, "aria-label": `Icon ${i + 1}`, "aria-checked": String(ic === chosen),
      onclick: () => { chosen = ic; paintIcons(); },
    })));
    paintIcons();

    function submit() {
      const text = name.value.replace(/\s+/g, " ").trim();
      if (!text) { msg.className = "pt-msg bad"; msg.textContent = "Enter a name."; name.focus(); return; }
      if (roster.some((p) => p.name.toLowerCase() === text.toLowerCase())) { msg.className = "pt-msg bad"; msg.textContent = "A participant with this name already exists."; name.focus(); return; }
      const added = addParticipant(user, { icon: chosen, name: text, description: desc.value });
      if (!added) { msg.className = "pt-msg bad"; msg.textContent = `The list is full (${E.MAX_PARTICIPANTS} participants).`; return; }
      again(`Added ${added.name}.`);
    }

    const rows = roster.map((p) => el("li", { className: "pt-item" }, nameCell(p),
      el("button", {
        type: "button", className: "btn btn-ghost btn-sm", textContent: "Remove", "aria-label": `Remove ${p.name}`,
        onclick: async () => {
          if (!(await confirmModal("Remove this participant?", `${p.name} and their answers in this test will be removed.`, { confirmLabel: "Remove", danger: true }))) return;
          removeParticipant(user, p.id);
          delete answers[p.id];
          again(`Removed ${p.name}.`);
        },
      })));
    return [
      el("div", { className: "pt-form" },
        el("div", { className: "pt-field" }, el("span", { className: "pt-label", textContent: "Icon" }), icons),
        el("label", { className: "pt-field" }, el("span", { className: "pt-label", textContent: "Name" }), name),
        el("label", { className: "pt-field" }, el("span", { className: "pt-label", textContent: "Description" }), desc),
        el("div", { className: "pt-form-foot" }, el("button", { type: "button", className: "btn", textContent: "Add participant", onclick: submit }), msg)),
      el("div", { className: "pt-listhead" },
        el("h3", { textContent: `Participants (${roster.length})` }),
        roster.length > 1 ? el("button", {
          type: "button", className: "link-btn", textContent: "Remove all",
          onclick: async () => {
            if (!(await confirmModal("Remove all participants?", "The list and everyone's answers in this test will be removed.", { confirmLabel: "Remove all", danger: true }))) return;
            clearParticipants(user);
            for (const key of Object.keys(answers)) delete answers[key];
            again("Removed everyone.");
          },
        }) : null),
      roster.length ? el("ul", { className: "pt-list" }, ...rows) : el("p", { className: "muted", textContent: "No participants yet." }),
    ];
  }

  // ----- Leaderboard -----
  const boardPanel = () => [
    leaderboardNode(test, listParticipants(user), answers),
    el("p", { className: "muted pt-note", textContent: "Every question of the test counts; a question without an answer is not correct." }),
  ];

  tabs = createTabs({
    label: "Participants",
    className: "pt",
    selected: listParticipants(user).length ? "answer" : "add", // nobody to enter answers for yet: start with Add new
    tabs: [
      { id: "answer", label: "Set answer", icon: "pencil", render: answerPanel },
      { id: "add", label: "Add new", icon: "person-add", render: addPanel },
      { id: "board", label: "Leaderboard", icon: "trophy", render: boardPanel },
    ],
  });
  return openModal({ title: "Participants", body: tabs.node, wide: "xl", className: "modal-participants", actions: [{ label: "Close", primary: true }] });
}
