// The waiting window: a countdown that closes by itself (used between questions on the Test page and between sentences in Litype).
import { el } from "./util.js";
import { openModal } from "./modal.js";

/** Resolves when the countdown is over. label: the words before the seconds, for example "Next question in". */
export function openWaitModal(seconds, ctx, label = "Next question in") {
  const left = el("strong", { textContent: String(seconds) });
  const bar = el("span", { className: "wait-bar" });
  bar.style.setProperty("--dur", `${seconds}s`);
  let remaining = seconds;
  const timer = setInterval(() => { remaining -= 1; left.textContent = String(Math.max(remaining, 0)); }, 1000);
  const body = el("div", { className: "wait" },
    el("div", { className: "wait-spinner", "aria-hidden": "true" }),
    el("p", { className: "wait-text", role: "status" }, `${label} `, left, " s"),
    el("div", { className: "wait-track" }, bar));
  return openModal({ title: "Please wait", body, persistent: true, autoCloseMs: seconds * 1000 }).finally(() => clearInterval(timer));
}

function backUp_openWaitModal(seconds, ctx) {
  const randidx = Math.floor(Math.random() * ctx.config.waitMessage.length);
  const waitMessage = ctx.config.waitMessage[randidx]
  const left = el("strong", { textContent: String(seconds) });
  const bar = el("span", { className: "wait-bar" });
  bar.style.setProperty("--dur", `${seconds}s`);
  let remaining = seconds;
  const timer = setInterval(() => { remaining -= 1; left.textContent = String(Math.max(remaining, 0)); }, 1000);
  const gifFile = Math.floor(Math.random() * 11) + 1;
  const body = el("div", { className: "wait" },
    el("img", { className: "wait-gif-image", src: `./assets/img/gif/${gifFile}.gif` }),
    // el("div", { className: "wait-spinner", "aria-hidden": "true" }),
    el("p", { className: "wait-message"}, waitMessage),
    el("p", { className: "wait-text", role: "status" }, "Next question in ", left, " s"),
    el("div", { className: "wait-track" }, bar));
  return openModal({ title: "Please wait", body, persistent: true, wide: "waiting", autoCloseMs: seconds * 1000 }).finally(() => clearInterval(timer));
}
