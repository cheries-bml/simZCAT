// The "Listen" player shown with a question: a button, a progress bar and the time. It follows the shared SoundManager.
import { el, mount } from "./util.js";
import { icon } from "./icons.js";
import { sounds, SoundManager } from "./sound.js";
import { fmtTime } from "./test-engine.js";

const LOOK = {
  idle: ["volume", "Listen"],
  loading: ["volume", "Loading…"],
  playing: ["pause", "Pause"],
  paused: ["play", "Resume"],
  ended: ["replay", "Listen again"],
  error: ["warn", "Try again"],
};
const MESSAGES = {
  unsupported: "Your browser cannot play this audio format.",
  load: "The sound could not be loaded.",
  blocked: "Your browser blocked the sound. Press Listen to try again.",
  nospeech: "Your browser cannot read text aloud.",
  speech: "Your browser could not read the text aloud.",
};

/**
 * source: { path?, text?, lang? } from E.listenSource, or just a path string.
 * path = the sound file (relative to the page, e.g. "./qsound/easy/q1.mp3"); text = read aloud when there is no usable file.
 */
export function createSoundPlayer(source, { preload = true } = {}) {
  const src = typeof source === "string" ? { path: source } : source;
  const fileUrl = src.path ? SoundManager.resolve(src.path) : null;
  const speechKey = src.text ? SoundManager.speechKey(src.text, src.lang || sounds.speech.lang) : null;
  const mine = (url) => !!url && (url === fileUrl || url === speechKey);
  if (preload) {
    if (src.path) sounds.preload(src.path);
    if (src.text) SoundManager.warmSpeech();
  }

  const bar = el("span", { className: "sound-bar" });
  // const time = el("span", { className: "sound-time" });
  const msg = el("span", { className: "sound-msg", role: "status" });
  const btn = el("button", { type: "button", className: "sound-btn", onclick: () => sounds.toggleSource(src) });
  const eq = el("span", { className: "sound-eq", "aria-hidden": "true" }, el("i"), el("i"), el("i"));
  const node = el("div", { className: "sound-player" },
    btn,
    // el("div", { className: "sound-meter" }, el("div", { className: "sound-track" }, bar), time, eq),
    el("div", { className: "sound-meter" }, el("div", { className: "sound-track" }, bar), eq),
    msg);

  function paint({ state, reason = "", mode = "file", currentTime = 0, duration = 0, progress }) {
    const [iconName, label] = LOOK[state];
    mount(btn, icon(iconName, { size: 20 }), label);
    btn.disabled = state === "loading" || (state === "error" && (reason === "unsupported" || reason === "nospeech"));
    const fraction = progress ?? (duration ? currentTime / duration : 0);
    bar.style.width = `${Math.min(100, Math.max(0, fraction * 100))}%`;
    // time.textContent = state === "idle" ? "" : mode === "speech" ? "Read aloud" : duration ? `${fmtTime(currentTime)} / ${fmtTime(duration)}` : "";
    // time.textContent = state === "idle" ? "" : mode === "" ? "" : duration ? `${fmtTime(currentTime)} / ${fmtTime(duration)}` : "";
    msg.textContent = state === "error" ? MESSAGES[reason] ?? MESSAGES.load : "";
    node.classList.toggle("is-playing", state === "playing");
    node.classList.toggle("is-error", state === "error");
  }

  const off = sounds.on((info) => {
    if (!node.isConnected) { off(); return; } // the question was replaced: stop following
    paint(mine(info.url) ? info : { state: "idle" });
  });

  const speechOk = !!src.text && SoundManager.speechSupported();
  if (src.path && !SoundManager.canPlay(src.path) && !speechOk) paint({ state: "error", reason: "unsupported" });
  else if (!src.path && !speechOk) paint({ state: "error", reason: "nospeech" });
  else paint({ state: "idle" });
  return node;
}
