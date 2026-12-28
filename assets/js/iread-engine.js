// Interactive reading ("Iread"): reading passages and dialogues with audio, vocabulary, grammar and questions.
// Pure functions (no DOM), so they can be tested on their own.
import { facetLabel, soundFile } from "./test-engine.js";
import { normalizeVoiceSlot, assignVoices } from "./voices.js";

export const TYPE_LABELS = { reading: "Reading", dialogue: "Dialogue" };

// The groups of the Filter window on the Iread page.
export const IREAD_FACETS = [
  { key: "type", label: "Type", format: (v) => TYPE_LABELS[v] ?? facetLabel(v) },
  { key: "level", label: "Level" },
  { key: "course", label: "Course" },
  { key: "collection", label: "Collection", format: (v) => v },
];

// ----- reading the data files -----
// The files are written by hand, so they are read leniently: stray spaces around keys and text are ignored,
// a few alternative key names are accepted, and a single object may stand where a list is expected.
export const trimDeep = (v) =>
  Array.isArray(v) ? v.map(trimDeep)
    : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k.trim(), trimDeep(x)]))
      : typeof v === "string" ? v.trim() : v;
export const asArray = (v) => (Array.isArray(v) ? v : v == null || v === "" ? [] : [v]);
const firstOf = (o, ...keys) => keys.map((k) => o[k]).find((v) => v != null && v !== "");
const hasWords = (s) => typeof s === "string" && /[\p{L}\p{N}]/u.test(s); // "." alone is not an explanation

function normalizeItem(it, index, data, path, where) {
  const lines = asArray(it.dialogue).filter((l) => l && typeof l === "object")
    .map((l) => ({ speaker: String(l.speaker ?? ""), text: String(l.text ?? "") })).filter((l) => l.text);
  // The Indonesian version of the dialogue: the same list of { speaker, text }; a line without a speaker takes the speaker of the English line.
  const linesId = asArray(firstOf(it, "dialogue_id", "dialogueId")).map((l, i) => (typeof l === "string" ? { speaker: lines[i]?.speaker ?? "", text: l } : l))
    .filter((l) => l && typeof l === "object")
    .map((l, i) => ({ speaker: String(l.speaker ?? lines[i]?.speaker ?? ""), text: String(l.text ?? "") })).filter((l) => l.text);
  const type = /^(dialog|convers)/i.test(String(it.type ?? "")) || ((lines.length || linesId.length) && !it.passage) ? "dialogue" : "reading";
  const speakers = asArray(it.speakers).filter((s) => s && typeof s === "object")
    .map((s) => ({ id: String(s.id ?? s.name ?? ""), name: String(s.name ?? s.id ?? ""), role: String(s.role ?? ""), color: String(s.color ?? "").toLowerCase(), voice: s.voice }));
  for (const l of [...lines, ...linesId]) if (l.speaker && !speakers.some((s) => s.id === l.speaker)) speakers.push({ id: l.speaker, name: l.speaker, role: "", color: "" });
  // Voices for the browser's speech: a speaker's own "voice" (male1 ... female3), or one that is given in turn.
  const voiceOf = assignVoices(speakers);
  speakers.forEach((s) => { s.voice = voiceOf[s.id]; });
  const voice = normalizeVoiceSlot(it.voice ?? data.voice); // for a reading: null = the usual voice

  const audioRaw = firstOf(it, "audio", "sound");
  const audioPath = audioRaw
    ? (/^https?:/i.test(audioRaw) ? audioRaw : soundFile({ meta: { soundpath: data.soundpath } }, { data: { sound: audioRaw } }) ?? audioRaw)
    : null;

  const passage = typeof it.passage === "string" ? it.passage : asArray(it.passage).join("\n\n");
  const passageIdRaw = firstOf(it, "passage_id", "passageId");
  const passageId = typeof passageIdRaw === "string" ? passageIdRaw : asArray(passageIdRaw).join("\n\n");
  const vocab = asArray(firstOf(it, "vocab", "vocabulary", "words")).filter((v) => v && v.word)
    .map((v) => ({ word: String(v.word), pos: String(v.pos ?? ""), meaning: String(v.meaning ?? ""), examples: asArray(v.examples ?? v.example).map(String) }));
  const grammar = asArray(it.grammar).filter((g) => g && typeof g === "object")
    .map((g) => ({ title: String(g.title ?? ""), formula: String(g.formula ?? ""), explanation: hasWords(g.explanation) ? String(g.explanation) : "", examples: asArray(g.examples ?? g.example).map(String) }));
  const questions = asArray(firstOf(it, "question", "questions", "practice")).filter((q) => q && typeof q === "object")
    .map((q, i) => ({ id: q.id ?? i + 1, question: String(q.question ?? ""), answer: String(q.answer ?? q.answerIndex ?? "") })).filter((q) => q.question);
  const notes = asArray(it.notes).join("\n");

  const id = it.id ?? index + 1;
  const title = String(it.title ?? `Item ${id}`);
  const collection = String(data.title ?? path.split("/").pop());
  const level = String(it.level ?? "").toLowerCase();
  const ttsText = (type === "dialogue" ? lines.map((l) => l.text).join(" ") : passage).replace(/\s+/g, " ").trim();
  // A dialogue read aloud: every line in the voice of its speaker.
  const speechParts = type === "dialogue" ? lines.map((l) => ({ text: l.text, voice: voiceOf[l.speaker] })) : null;
  return {
    uid: `${path}#${id}`, id, index, path, type, title, level, course: where.course, topic: where.topic,
    collection, description: String(data.description ?? ""), author: String(data.author ?? ""),
    audioPath, voice, speechParts, passage, lines, passageId, linesId, hasId: type === "dialogue" ? linesId.length > 0 : passageId.trim() !== "", speakers, vocab, grammar, questions, notes, ttsText,
    search: [title, collection, data.description, data.author, TYPE_LABELS[type], level, where.course, where.topic,
      ...vocab.flatMap((v) => [v.word, v.meaning]), ...grammar.map((g) => g.title), passage, ...lines.map((l) => l.text), passageId, ...linesId.map((l) => l.text)].join(" ").toLowerCase(),
  };
}

/**
 * One data file (iread/<course>/[<topic>/]<file>.json) as a list of items, or null when it is not an Iread file.
 * course and topic come from the folders, like level / course / topic do for tests.
 */
export function normalizeCollection(raw, path, { base = "iread" } = {}) {
  const data = trimDeep(raw);
  if (!data || !Array.isArray(data.items)) return null;
  if (data.config?.active === false) return [];
  const rel = path.startsWith(`${base}/`) ? path.slice(base.length + 1) : path;
  const dirs = rel.split("/").slice(0, -1).map((d) => d.toLowerCase());
  const where = { course: dirs[0] || "", topic: dirs.slice(1).join("/") };
  return data.items.filter((it) => it && typeof it === "object").map((it, i) => normalizeItem(it, i, data, path, where));
}

export function matchesIreadQuery(item, query) {
  const words = String(query).trim().toLowerCase().split(/\s+/).filter(Boolean);
  return words.every((w) => item.search.includes(w));
}

// ----- vocabulary highlighting -----
/** The spellings of a word that should be recognised in the text (plurals, -ed, -ing, -ies). */
export function vocabForms(word) {
  const w = String(word).toLowerCase().trim();
  const forms = new Set([w, `${w}s`, `${w}es`, `${w}ed`, `${w}ing`]);
  if (w.endsWith("e")) { forms.add(`${w}d`); forms.add(`${w.slice(0, -1)}ing`); }
  if (w.endsWith("y")) { forms.add(`${w.slice(0, -1)}ies`); forms.add(`${w.slice(0, -1)}ied`); }
  return [...forms];
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** One pattern for all the vocabulary of an item (null when there is none). */
export function vocabMatcher(vocab) {
  const lookup = new Map();
  vocab.forEach((v, i) => vocabForms(v.word).forEach((f) => { if (!lookup.has(f)) lookup.set(f, i); }));
  if (!lookup.size) return null;
  const alternatives = [...lookup.keys()].sort((a, b) => b.length - a.length).map(escapeRe).join("|");
  return { re: new RegExp(`(?<![\\p{L}\\p{N}])(?:${alternatives})(?![\\p{L}\\p{N}])`, "giu"), lookup };
}

/** Splits a text into pieces: { text } or { text, vocab: index of the vocabulary entry }. */
export function highlightSegments(text, matcher) {
  if (!matcher) return [{ text }];
  const out = [];
  let last = 0;
  for (const m of String(text).matchAll(matcher.re)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    out.push({ text: m[0], vocab: matcher.lookup.get(m[0].toLowerCase()) });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

/** Speaker colours the CSS knows; anything else uses the accent colour. */
export const SPEAKER_COLORS = ["violet", "green", "orange", "blue", "red", "teal", "pink", "yellow", "gray"];
export const speakerColor = (c) => (SPEAKER_COLORS.includes(String(c).toLowerCase()) ? String(c).toLowerCase() : "accent");
