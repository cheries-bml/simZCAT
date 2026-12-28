// Listen and Typing (Litype): the user hears a sentence and types it. Pure functions (no DOM), so they can be tested on their own.
import { soundFile } from "./test-engine.js";
import { trimDeep, asArray } from "./iread-engine.js";
import { normalizeVoiceSlot } from "./voices.js";

// The groups of the Filter window on the Litype page.
export const LITYPE_FACETS = [{ key: "level", label: "Level" }];

// How an answer is compared with the sentence.
// waitSeconds: the pause (a waiting window) before the next sentence; 0 = none.
export const DEFAULT_OPTIONS = { caseSensitive: false, extraSpaces: true, ignoreSpecial: true, autoPlay: true, waitSeconds: 0 };
export const MAX_WAIT_SECONDS = 30;

/** Saved options checked: a yes / no option that is not true / false, or a number that is not a number, falls back to the default. */
export function normalizeOptions(o) {
  return Object.fromEntries(Object.entries(DEFAULT_OPTIONS).map(([k, d]) => {
    if (typeof d === "boolean") return [k, typeof o?.[k] === "boolean" ? o[k] : d];
    const n = Math.floor(Number(o?.[k]));
    return [k, Number.isFinite(n) ? Math.min(Math.max(n, 0), MAX_WAIT_SECONDS) : d];
  }));
}

// ----- reading the data files -----
const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);

/**
 * One file litype/<level>/<name>.json as a topic, or null when it is not a Litype file or is switched off (meta.config.active).
 * The level comes from the first folder. Every sentence accepts its text and everything listed in "corrects".
 */
export function normalizeCollection(raw, path, { base = "litype" } = {}) {
  const data = trimDeep(raw);
  if (!isObj(data)) return null;
  const meta = isObj(data.meta) ? data.meta : {};
  const rawSections = Array.isArray(data.sections) ? data.sections : Array.isArray(data.items) ? [{ id: 1, title: meta.topic ?? "", items: data.items }] : null;
  if (!rawSections || meta.config?.active === false) return null;

  const rel = path.startsWith(`${base}/`) ? path.slice(base.length + 1) : path;
  const level = (rel.split("/").slice(0, -1)[0] ?? "").toLowerCase();
  const topic = String(meta.topic ?? path.split("/").pop().replace(/\.json$/i, ""));

  const sections = rawSections.filter(isObj).map((s, si) => {
    const id = s.id ?? si + 1;
    const items = asArray(s.items).filter(isObj).map((it, ii) => {
      const text = String(it.text ?? "");
      // "sound": "file.mp3" (older files) or { "file": "file.mp3", "voice": "female1" }. No file, or a file that is missing:
      // the sentence is read aloud, in the voice (one of the six slots) when there is one.
      const s = isObj(it.sound) ? it.sound : { file: it.sound };
      const file = String(s.file ?? s.path ?? "").trim();
      const sound = file ? soundFile({ meta: { soundpath: meta.soundpath } }, { data: { sound: file } }) ?? file : null;
      const voice = normalizeVoiceSlot(s.voice ?? it.voice ?? meta.voice);
      const accepted = [...new Set([...asArray(it.corrects).map(String), text].filter((a) => a.trim() !== ""))];
      return { id: it.id ?? ii + 1, key: String(it.id ?? ii + 1), text, sound, voice, translation: String(it.translation ?? ""), accepted };
    }).filter((it) => it.text.trim() !== "");
    return { id, key: String(id), title: String(s.title ?? `Section ${si + 1}`), items };
  }).filter((s) => s.items.length);
  if (!sections.length) return null;

  const sentences = sections.reduce((n, s) => n + s.items.length, 0);
  return {
    uid: path, path, level, topic, description: String(meta.description ?? ""), info: String(meta.info ?? ""), author: String(meta.author ?? ""),
    verified: meta.verified === true, sections, sentenceCount: sentences,
    search: [topic, meta.description, meta.info, meta.author, level, ...sections.flatMap((s) => [s.title, ...s.items.flatMap((i) => [i.text, i.translation])])].join(" ").toLowerCase(),
  };
}

export function matchesLitypeQuery(topic, query) {
  const words = String(query).trim().toLowerCase().split(/\s+/).filter(Boolean);
  return words.every((w) => topic.search.includes(w));
}

// ----- comparing what was typed with the sentence -----
const SMART = { "\u2018": "'", "\u2019": "'", "\u201B": "'", "\u201C": '"', "\u201D": '"', "\u2013": "-", "\u2014": "-", "\u2026": "...", "\u00A0": " " };

/**
 * The text as it is compared. Typographic quotes and dashes always count as plain ones (phones type them).
 * ignoreSpecial: every character that is not a letter, a digit or a space is dropped ( , . ? ! " ' - and so on).
 * caseSensitive false: capital letters do not matter. extraSpaces: spaces at the ends and repeated spaces do not matter.
 */
export function normalizeText(text, o = DEFAULT_OPTIONS) {
  let t = String(text ?? "").normalize("NFC").replace(/[\u2018\u2019\u201B\u201C\u201D\u2013\u2014\u2026\u00A0]/g, (c) => SMART[c]);
  if (o.ignoreSpecial) t = t.replace(/[^\p{L}\p{N}\s]/gu, "");
  if (!o.caseSensitive) t = t.toLocaleLowerCase();
  if (o.extraSpaces) t = t.replace(/\s+/g, " ").trim();
  return t;
}

/** Is what was typed one of the accepted sentences? (An empty answer never is.) */
export function isCorrect(item, input, o = DEFAULT_OPTIONS) {
  const typed = normalizeText(input, o);
  return typed.trim() !== "" && item.accepted.some((a) => normalizeText(a, o) === typed);
}

const words = (s) => String(s).trim().split(/\s+/).filter(Boolean);

/** Longest common subsequence of two lists of words: the pairs [index in a, index in b]. */
function lcs(a, b) {
  const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const pairs = [];
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    if (a[i] === b[j]) { pairs.push([i, j]); i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) i++; else j++;
  }
  return pairs;
}

/**
 * Which words of the answer are wrong. The answer is lined up with the accepted sentence it is closest to (word by word).
 * Returns { tokens: [{ text, status: "ok" | "wrong" | "ignored" }], gaps: [{ at, count, length }], wrong, missing, spacing }:
 * a gap is where words are missing (before token number `at`); `length` is the number of letters missing, `spacing` is true
 * when every word is right but the spaces are not (only possible with "ignore extra spaces" off).
 */
export function diffAnswer(item, input, o = DEFAULT_OPTIONS) {
  const per = { ...o, extraSpaces: true }; // words are compared one by one, so spaces cannot differ
  const tokens = words(input).map((text) => ({ text, norm: normalizeText(text, per) }));
  const typed = tokens.map((t, index) => ({ index, norm: t.norm })).filter((t) => t.norm !== "");
  let best = null;
  for (const variant of item.accepted) {
    const original = words(variant).map((text) => ({ text, norm: normalizeText(text, per) })).filter((t) => t.norm !== "");
    const pairs = lcs(typed.map((t) => t.norm), original.map((t) => t.norm));
    const cost = typed.length - pairs.length + (original.length - pairs.length);
    if (!best || cost < best.cost) best = { cost, original, pairs };
  }
  const matched = new Set(best.pairs.map(([i]) => typed[i].index));
  const result = tokens.map((t, index) => ({ text: t.text, status: t.norm === "" ? "ignored" : matched.has(index) ? "ok" : "wrong" }));

  // Between two matching words, a wrong word that stands where a word is expected is a spelling mistake (no gap);
  // only the expected words with no wrong word to stand for them are missing.
  const gaps = [];
  const anchors = [[-1, -1], ...best.pairs, [typed.length, best.original.length]];
  for (let k = 0; k + 1 < anchors.length; k++) {
    const [pi, pj] = anchors[k], [ni, nj] = anchors[k + 1];
    const extra = ni - pi - 1, expected = nj - pj - 1;
    if (expected <= extra) continue;
    const missingWords = best.original.slice(pj + 1 + extra, nj);
    const lastShown = extra > 0 ? typed[pi + extra].index : pi >= 0 ? typed[pi].index : -1;
    gaps.push({ at: lastShown + 1, count: missingWords.length, length: missingWords.reduce((n, w) => n + w.text.length, 0) });
  }
  const wrong = result.filter((t) => t.status === "wrong").length;
  const missing = gaps.reduce((n, g) => n + g.count, 0);
  return { tokens: result, gaps, wrong, missing, spacing: wrong === 0 && missing === 0 && !isCorrect(item, input, o) };
}

// ----- progress: which sentences were typed correctly, and which were skipped -----
// progress = { [topicPath]: { [sectionKey]: { done: [itemKey, ...], skipped: [itemKey, ...] } } }
// (An older version saved just the list of done sentences for a section; that is still read.)
export function sectionProgress(progress, topicPath, sectionKey) {
  const s = progress?.[topicPath]?.[sectionKey];
  if (Array.isArray(s)) return { done: s.map(String), skipped: [] };
  const list = (v) => (Array.isArray(v) ? v.map(String) : []);
  const done = list(s?.done);
  return { done, skipped: list(s?.skipped).filter((k) => !done.includes(k)) };
}

function change(progress, topicPath, sectionKey, fn) {
  const next = structuredClone(progress ?? {});
  const now = sectionProgress(next, topicPath, sectionKey);
  (next[topicPath] ??= {})[sectionKey] = fn(now);
  return next;
}

/** Typed correctly (it is no longer skipped). */
export const addDone = (progress, topicPath, sectionKey, itemKey) =>
  change(progress, topicPath, sectionKey, (s) => ({ done: s.done.includes(itemKey) ? s.done : [...s.done, itemKey], skipped: s.skipped.filter((k) => k !== itemKey) }));

/** Skipped, or given up with Show answer (unless it was typed correctly before). */
export const addSkipped = (progress, topicPath, sectionKey, itemKey) =>
  change(progress, topicPath, sectionKey, (s) => ({ done: s.done, skipped: s.done.includes(itemKey) || s.skipped.includes(itemKey) ? s.skipped : [...s.skipped, itemKey] }));

export const doneKeys = (progress, topicPath, sectionKey) => sectionProgress(progress, topicPath, sectionKey).done;
export const skippedKeys = (progress, topicPath, sectionKey) => sectionProgress(progress, topicPath, sectionKey).skipped;
export const doneCount = (progress, topic, section) => section.items.filter((i) => doneKeys(progress, topic.path, section.key).includes(i.key)).length;
/** The sentences of a section that were skipped, in their order. */
export const skippedItems = (progress, topic, section) => section.items.filter((i) => skippedKeys(progress, topic.path, section.key).includes(i.key));
