// Voices for the browser's text to speech (pure functions, no DOM).
//
// The Web Speech API does not say whether a voice is a man's or a woman's, and every device has different voices. So data
// files ask for one of six voice slots - male1, male2, male3, female1, female2, female3 - and this module maps a slot to the
// best voice of the device: the gender is guessed from the voice's name, and the second and third voice of a gender are the
// next voices with that gender. When a device has too few voices, a voice is used again with a different pitch, so that the
// slots still sound different.
export const VOICE_SLOTS = ["male1", "male2", "male3", "female1", "female2", "female3"];

/** "Female2 " -> "female2"; anything that is not one of the six slots -> null. */
export function normalizeVoiceSlot(v) {
  const s = String(v ?? "").trim().toLowerCase();
  return VOICE_SLOTS.includes(s) ? s : null;
}

// First names that are common in the names of voices (Windows, macOS, Edge, Google, Android).
const FEMALE_NAMES = new Set(("zira hazel susan heera aria jenny emma michelle ana sonia libby natasha clara samantha karen victoria tessa fiona moira " +
  "allison ava kate serena veena nicky salli joanna kimberly kendra ivy amy emily catherine linda gadis damayanti nancy jane sara sarah lekha " +
  "ioana raquel monica paulina helena lucia elsa yelda zosia").split(" "));
const MALE_NAMES = new Set(("david mark george james richard ravi guy ryan davis christopher eric brian roger steffan alex daniel fred thomas tom oliver " +
  "rishi aaron arthur gordon matthew joey justin kevin russell nicolas evan nathan reed ardi andika jorge diego jacob liam conrad").split(" "));

/** "female", "male" or "unknown", guessed from the name (and the voice address, which on Android says male_1 or female_2). */
export function voiceGender(v) {
  const text = `${v?.name ?? ""} ${v?.voiceURI ?? ""}`.toLowerCase();
  if (/\bfemale\b|female_|\bwoman\b|\bgirl\b|\+f\d/.test(text)) return "female";
  if (/\bmale\b|[^a-z]male_|\bman\b|\bboy\b|\+m\d/.test(text)) return "male";
  const words = text.split(/[^a-z]+/).filter(Boolean);
  if (words.some((w) => FEMALE_NAMES.has(w))) return "female";
  if (words.some((w) => MALE_NAMES.has(w))) return "male";
  return "unknown";
}

const norm = (lang) => String(lang ?? "").toLowerCase().replace("_", "-");

/** The voices for a language, in a steady order: the exact region first, then voices on this device, then by name; one per name. */
function voicesFor(voices, lang) {
  const want = norm(lang), base = want.split("-")[0];
  const ranked = (voices ?? []).filter((v) => v?.name).map((v) => {
    const l = norm(v.lang);
    return { v, rank: l === want ? 0 : l.split("-")[0] === base ? 1 : 2 };
  });
  const same = ranked.filter((x) => x.rank <= 1);
  const use = same.length ? same : ranked; // no voice for the language: any voice is better than none
  use.sort((a, b) => a.rank - b.rank || (b.v.localService === true) - (a.v.localService === true) || a.v.name.localeCompare(b.v.name));
  const seen = new Set();
  return use.map((x) => x.v).filter((v) => !seen.has(v.name) && seen.add(v.name));
}

// When a voice has to be used again, the pitch tells the slots apart. A voice of the other gender is shifted towards its gender.
const CYCLE = { male: [1, 0.78, 1.22], female: [1, 1.25, 0.8] };
const OTHER_GENDER = { male: 0.7, female: 1.45 };
const clamp = (p) => Math.min(Math.max(p, 0.5), 2);

/**
 * The voice for a slot: { voice, pitch }, or null when the slot is not one of the six.
 * voice is null when the device has no voices at all (the engine's own voice is used, only the pitch differs).
 */
export function resolveVoice(voices, slot, lang = "en-US") {
  const s = normalizeVoiceSlot(slot);
  if (!s) return null;
  const gender = s.startsWith("female") ? "female" : "male";
  const n = Number(s.slice(-1)) - 1;
  const list = voicesFor(voices, lang);
  const of = (g) => list.filter((v) => voiceGender(v) === g);
  const candidates = [...of(gender), ...of("unknown")]; // a voice of unknown gender may stand in
  if (candidates.length) {
    return { voice: candidates[n % candidates.length], pitch: clamp(CYCLE[gender][Math.floor(n / candidates.length) % 3]) };
  }
  const other = of(gender === "female" ? "male" : "female");
  const voice = other.length ? other[n % other.length] : null;
  const cycle = Math.floor(n / Math.max(other.length, 1)) % 3;
  return { voice, pitch: clamp(OTHER_GENDER[gender] * CYCLE[gender][cycle]) };
}

/**
 * Gives every speaker of a dialogue a voice slot. A speaker that has one keeps it; the others get, in turn, a slot that is
 * not used yet (female1, male1, female2, male2 ...). speakers: [{ id, voice }]. Returns { speakerId: slot }.
 */
export function assignVoices(speakers) {
  const order = ["female1", "male1", "female2", "male2", "female3", "male3"];
  const taken = new Set(speakers.map((s) => normalizeVoiceSlot(s.voice)).filter(Boolean));
  const free = order.filter((slot) => !taken.has(slot));
  let next = 0;
  return Object.fromEntries(speakers.map((s) => [s.id, normalizeVoiceSlot(s.voice) ?? (free.length ? free[next++ % free.length] : order[next++ % order.length])]));
}
