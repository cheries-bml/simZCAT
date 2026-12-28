// SoundManager: a small reusable sound player built on the browser's Audio API (HTMLAudioElement),
// with the Web Speech API (window.speechSynthesis) as a fallback that reads a text aloud.
// One shared instance plays one thing at a time, caches the audio it has loaded, and tells anyone who listens
// what is happening (idle / loading / playing / paused / ended / error), so any button or bar can follow it.
//
// Starting a sound without losing its first moments:
//  1. preload(): the file is fetched as soon as its question is shown (and the next question's file one step ahead).
//  2. play() waits until the browser says the whole sound can be played through before it starts.
//  3. Audio outputs that were idle (Bluetooth, HDMI, laptop power saving) swallow the first moments of a sound while they
//     wake up. play() / speak() first wake the output with an inaudible signal and give it `leadInMs` to get ready; the
//     signal is kept going for a few seconds afterwards, so a sound that follows soon after starts straight away.
//
// Reading a text aloud: playSource({ path, text }) plays the file; if there is no file, it cannot be played or it fails to
// load, the text is read aloud by the browser's voice instead.

// File type -> MIME type, used to ask the browser whether it can play the format before trying.
const MIME = {
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "audio/ogg", oga: "audio/ogg", opus: "audio/ogg; codecs=opus",
  m4a: "audio/mp4", aac: "audio/aac", flac: "audio/flac",
};

import { speechChunks } from "./test-engine.js";
import { resolveVoice, normalizeVoiceSlot } from "./voices.js";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const KEEP_AWAKE_MS = 10000;    // how long the output is held after a sound stops
const READY_TIMEOUT_MS = 15000; // never wait for the buffer forever
const CACHE_LIMIT = 24;

export class SoundManager {
  #cache = new Map();   // absolute url -> HTMLAudioElement
  #audio = null;        // the audio element that is current (file mode)
  #url = null;          // identifies what is current: the file's url, or "speech:<lang>:<text>"
  #mode = "file";       // "file" | "speech"
  #state = "idle";      // "idle" | "loading" | "playing" | "paused" | "ended" | "error"
  #reason = "";         // for "error": "unsupported" | "load" | "blocked" | "nospeech" | "speech"
  #listeners = new Set();
  #token = 0;           // bumped by play / pause / stop, so something still getting ready knows it was overtaken
  #bad = new Set();     // files that failed to load: next time the text is read aloud at once
  #quiet = false;       // a text can take over if the file fails, so do not show the failure
  #speech = null;       // { chunks, index, done, total, progress }
  #ctx = null;          // keep-alive: an AudioContext with an inaudible signal holds the output open
  #keep = null;
  #keepTimer = 0;
  leadInMs = 300;       // pause before a sound starts when the output may be asleep (0 = none)
  speech = { lang: "en-US", rate: 1, voice: null }; // defaults for reading text aloud (voice: one of the six voice slots, see voices.js)

  /** File extension of a path or URL, lowercase, without query or hash. */
  static extension(path) { return (String(path).split(/[?#]/)[0].split(".").pop() || "").toLowerCase(); }

  /** Paths such as "./qsound/a/q1.mp3" are relative to the page (dashboard.html), which works on GitHub Pages project sites. */
  static resolve(path) { return new URL(path, document.baseURI).href; }

  /** Can this browser play the file's format? Unknown extensions are tried anyway. */
  static canPlay(path) {
    const mime = MIME[SoundManager.extension(path)];
    if (!mime) return true;
    try { return new Audio().canPlayType(mime) !== ""; } catch { return false; }
  }

  /** Can this browser read text aloud? */
  static speechSupported() {
    return typeof window !== "undefined" && "speechSynthesis" in window && typeof window.SpeechSynthesisUtterance === "function";
  }

  static speechKey(text, lang) { return `speech:${lang}:${text}`; }

  /** What identifies a reading: the language, the voice and the text (or the voice and text of every part). */
  static speechKeyOf(src, defaultLang) {
    const lang = src.lang || defaultLang;
    const body = src.parts?.length ? src.parts.map((p) => `${p.voice || ""}=${p.text}`).join("|") : `${src.voice || ""}=${src.text}`;
    return `speech:${lang}:${body}`;
  }

  /** The voice and pitch for a voice slot ("female1" ...); without a slot, the usual voice for the language. */
  static voiceFor(lang, slot) {
    try {
      if (normalizeVoiceSlot(slot)) return resolveVoice(window.speechSynthesis.getVoices() || [], slot, lang);
    } catch { /* fall through to the usual voice */ }
    return { voice: SoundManager.pickVoice(lang), pitch: 1 };
  }

  /** Loads the browser's voice list ahead of time (many browsers fill it in late). */
  static warmSpeech() {
    try { if (SoundManager.speechSupported()) window.speechSynthesis.getVoices(); } catch { /* ignore */ }
  }

  /** A voice for the language, preferring one that runs on this device (online voices tend to cut off long texts). */
  static pickVoice(lang) {
    try {
      const voices = window.speechSynthesis.getVoices() || [];
      const want = String(lang).toLowerCase();
      const prefer = (list) => list.find((v) => v.localService) ?? list[0];
      return prefer(voices.filter((v) => v.lang?.toLowerCase() === want)) ?? prefer(voices.filter((v) => v.lang?.toLowerCase().startsWith(want.split("-")[0])));
    } catch { return undefined; }
  }

  configure({ leadInMs, speech } = {}) {
    if (Number.isFinite(leadInMs)) this.leadInMs = Math.min(Math.max(leadInMs, 0), 3000);
    if (speech && typeof speech === "object") {
      if (typeof speech.lang === "string" && speech.lang) this.speech.lang = speech.lang;
      if (Number.isFinite(speech.rate)) this.speech.rate = Math.min(Math.max(speech.rate, 0.5), 2);
      if ("voice" in speech) this.speech.voice = normalizeVoiceSlot(speech.voice);
    }
  }

  get info() {
    const a = this.#audio;
    const speaking = this.#mode === "speech";
    return {
      url: this.#url, state: this.#state, reason: this.#reason, mode: this.#mode,
      currentTime: speaking ? 0 : a?.currentTime ?? 0,
      duration: speaking ? 0 : Number.isFinite(a?.duration) ? a.duration : 0,
      progress: speaking ? (this.#state === "ended" ? 1 : this.#speech?.progress ?? 0) : undefined,
    };
  }

  /** fn(info) is called on every change. Returns a function that stops listening. */
  on(fn) {
    this.#listeners.add(fn);
    return () => this.#listeners.delete(fn);
  }

  #emit(info = this.info) {
    for (const fn of [...this.#listeners]) {
      try { fn(info); } catch (err) { console.error(err); }
    }
  }

  #set(state, reason = "") {
    this.#state = state;
    this.#reason = reason;
    if (state === "playing") clearTimeout(this.#keepTimer);
    else if (state !== "loading") this.#releaseSoon();
    this.#emit();
  }

  #create(url) {
    const audio = new Audio();
    audio.preload = "auto";
    const current = () => this.#audio === audio;
    audio.addEventListener("waiting", () => { if (current() && this.#state === "playing") this.#set("loading"); });
    audio.addEventListener("playing", () => { if (current()) this.#set("playing"); });
    audio.addEventListener("pause", () => { if (current() && !audio.ended && this.#state === "playing") this.#set("paused"); });
    audio.addEventListener("ended", () => { if (current()) this.#set("ended"); });
    audio.addEventListener("error", () => {
      this.#bad.add(url);
      if (current() && !this.#quiet) this.#set("error", "load");
    });
    for (const evt of ["timeupdate", "loadedmetadata", "durationchange"]) audio.addEventListener(evt, () => { if (current()) this.#emit(); });
    audio.src = url;
    audio.load();
    return audio;
  }

  #remember(url, audio) {
    this.#cache.set(url, audio);
    for (const key of this.#cache.keys()) { // keep the cache small: forget the oldest sound that is not in use
      if (this.#cache.size <= CACHE_LIMIT) break;
      if (key !== this.#url) this.#cache.delete(key);
    }
  }

  /** Starts fetching a sound ahead of time, so it is ready when the Listen button is pressed. */
  preload(path) {
    if (!path || !SoundManager.canPlay(path)) return;
    const url = SoundManager.resolve(path);
    if (!this.#cache.has(url)) this.#remember(url, this.#create(url));
  }

  /** Resolves when the browser can play the whole sound without stopping (or after a timeout, or on error). */
  #ready(audio) {
    if (audio.readyState >= 4) return Promise.resolve(); // HAVE_ENOUGH_DATA
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        audio.removeEventListener("canplaythrough", done);
        audio.removeEventListener("error", done);
        resolve();
      };
      const timer = setTimeout(done, READY_TIMEOUT_MS);
      audio.addEventListener("canplaythrough", done);
      audio.addEventListener("error", done);
    });
  }

  /** Wakes the audio output: a signal far below hearing level, so the device never goes back to sleep mid-test. */
  async #warmUp() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      this.#ctx ??= new Ctx();
      if (this.#ctx.state === "suspended") await Promise.race([this.#ctx.resume(), sleep(1000)]);
      if (!this.#keep) {
        const osc = this.#ctx.createOscillator();
        const gain = this.#ctx.createGain();
        gain.gain.value = 0.0001; // inaudible, but not digital silence (some devices sleep on silence)
        osc.connect(gain).connect(this.#ctx.destination);
        osc.start();
        this.#keep = osc;
      }
      clearTimeout(this.#keepTimer);
    } catch { /* the sound still plays without it */ }
  }

  #releaseSoon() {
    clearTimeout(this.#keepTimer);
    if (!this.#keep) return;
    this.#keepTimer = setTimeout(() => {
      try { this.#keep?.stop(); } catch { /* already stopped */ }
      this.#keep = null;
    }, KEEP_AWAKE_MS);
  }

  #halt() {
    if (this.#mode === "speech") {
      try { window.speechSynthesis?.cancel(); } catch { /* ignore */ }
      return;
    }
    if (!this.#audio) return;
    this.#audio.pause();
    try { this.#audio.currentTime = 0; } catch { /* not seekable yet */ }
  }

  /** Stops whatever is current when something else is about to start, and tells its player. */
  #replace(nextKey) {
    if (this.#url && this.#url !== nextKey) {
      const old = this.#url;
      this.#halt();
      this.#emit({ url: old, state: "idle", reason: "", mode: this.#mode, currentTime: 0, duration: 0 });
    }
  }

  /**
   * Starts (or restarts) a sound file. Resolves true when playback started. Must be called from a click or key press.
   * quiet: a text will be read instead if this fails, so the failure is not shown as an error.
   */
  async play(path, { quiet = false } = {}) {
    const url = SoundManager.resolve(path);
    const token = ++this.#token;
    this.#replace(url);
    if (this.#mode === "speech") this.#halt();
    this.#url = url;
    this.#mode = "file";
    this.#quiet = quiet;
    if (!SoundManager.canPlay(path)) {
      this.#audio = null;
      if (!quiet) this.#set("error", "unsupported");
      return false;
    }
    let audio = this.#cache.get(url);
    if (audio?.error) { this.#cache.delete(url); audio = null; } // a failed load is tried again from scratch
    if (!audio) { audio = this.#create(url); this.#remember(url, audio); }
    this.#audio = audio;
    if (audio.ended || this.#state === "ended") audio.currentTime = 0;
    this.#set("loading");

    const outputWasAwake = !!this.#keep;
    await this.#warmUp();
    await Promise.all([this.#ready(audio), outputWasAwake || !this.leadInMs ? null : sleep(this.leadInMs)]);
    if (token !== this.#token) return false; // stopped, paused or replaced while getting ready
    if (audio.error) {
      this.#bad.add(url);
      if (!quiet) this.#set("error", "load");
      return false;
    }
    try {
      await audio.play();
      return true;
    } catch (err) {
      if (err?.name === "AbortError") return false; // another play() or pause() took over
      this.#bad.add(url);
      if (!quiet) {
        console.error(err);
        this.#set("error", err?.name === "NotAllowedError" ? "blocked" : "load");
      }
      return false;
    }
  }

  /**
   * Reads a text aloud with the browser's voice (Web Speech API). Resumes if it was paused.
   * voice: one of the six voice slots. parts: [{ text, voice, lang? }] reads several texts one after the other, each in its voice
   * (a dialogue); text is then only what identifies the reading.
   */
  async speak(text, { lang, rate, voice, parts } = {}) {
    lang ||= this.speech.lang;
    rate ||= this.speech.rate;
    const key = SoundManager.speechKeyOf({ text, lang, voice, parts }, this.speech.lang);
    if (this.#url === key && this.#state === "paused" && SoundManager.speechSupported()) {
      window.speechSynthesis.resume();
      this.#set("playing");
      return true;
    }
    const token = ++this.#token;
    this.#replace(key);
    if (this.#mode === "speech") this.#halt(); // restart
    this.#url = key;
    this.#mode = "speech";
    this.#audio = null;
    this.#quiet = false;
    if (!SoundManager.speechSupported()) {
      this.#set("error", "nospeech");
      return false;
    }
    this.#set("loading");
    const outputWasAwake = !!this.#keep;
    await this.#warmUp();
    if (!outputWasAwake && this.leadInMs) await sleep(this.leadInMs);
    if (token !== this.#token) return false;
    const pieces = parts?.length ? parts : [{ text, voice }];
    const chunks = pieces.flatMap((p) => speechChunks(p.text).map((c) => ({ text: c, voice: p.voice ?? voice ?? this.speech.voice, lang: p.lang })));
    this.#speech = { chunks, index: 0, done: 0, total: chunks.reduce((n, c) => n + c.text.length + 1, 0) || 1, progress: 0 };
    this.#say(token, lang, rate);
    return true;
  }

  /** Speaks the next piece of the text. Long texts are spoken piece by piece, because browsers cut off long utterances. */
  #say(token, lang, rate) {
    const sp = this.#speech;
    if (!sp || token !== this.#token) return;
    const chunk = sp.chunks[sp.index];
    const utterance = new window.SpeechSynthesisUtterance(chunk.text);
    utterance.lang = chunk.lang || lang;
    utterance.rate = rate;
    const { voice, pitch } = SoundManager.voiceFor(utterance.lang, chunk.voice);
    if (voice) utterance.voice = voice;
    if (pitch !== 1) utterance.pitch = pitch;
    utterance.onstart = () => { if (token === this.#token && this.#state !== "playing") this.#set("playing"); };
    utterance.onboundary = (e) => {
      if (token !== this.#token) return;
      sp.progress = Math.min(1, (sp.done + (e.charIndex || 0)) / sp.total);
      this.#emit();
    };
    utterance.onend = () => {
      if (token !== this.#token) return;
      sp.done += chunk.text.length + 1;
      sp.index += 1;
      sp.progress = Math.min(1, sp.done / sp.total);
      if (sp.index < sp.chunks.length) this.#say(token, lang, rate);
      else this.#set("ended");
    };
    utterance.onerror = (e) => {
      if (token !== this.#token || e?.error === "canceled" || e?.error === "interrupted") return;
      this.#set("error", "speech");
    };
    window.speechSynthesis.speak(utterance);
  }

  /**
   * src: { path?, text?, voice?, parts?, lang?, rate? }. Plays the file; when there is none, or it cannot be used, reads the text
   * aloud (in the voice slot `voice`, or each of `parts` in its own voice).
   * Resolves true when something started.
   */
  async playSource(src) {
    const text = (src.text || src.parts?.length) && SoundManager.speechSupported() ? src.text || " " : "";
    const speechKey = text ? SoundManager.speechKeyOf(src, this.speech.lang) : null;
    if (speechKey && this.#url === speechKey) return this.speak(text, src); // resume / replay the reading
    const fileUsable = src.path && SoundManager.canPlay(src.path) && !this.#bad.has(SoundManager.resolve(src.path));
    if (fileUsable) {
      const ok = await this.play(src.path, { quiet: !!text });
      if (ok || !text) return ok;
      // the file did not work out: read the passage instead
    } else if (!text) {
      return src.path ? this.play(src.path) : false; // nothing to fall back on: show the error
    }
    return this.speak(text, src);
  }

  /** Pauses what is playing, or cancels one that is still getting ready. */
  pause() {
    if (this.#state === "playing") {
      if (this.#mode === "speech") {
        try { window.speechSynthesis.pause(); } catch { /* ignore */ }
      } else if (this.#audio) {
        this.#token++;
        this.#audio.pause();
      }
      this.#set("paused");
    } else if (this.#state === "loading") {
      this.#token++;
      this.#set("idle");
    }
  }

  /** Stops and rewinds. */
  stop() {
    this.#token++;
    if (this.#state === "idle" && !this.#audio && this.#mode === "file") return;
    this.#halt();
    this.#set("idle");
  }

  /** Plays the sound file, or pauses it if it is the one playing. */
  toggle(path) {
    return this.toggleSource({ path });
  }

  /** Like playSource, but pauses when this source is the one playing. */
  toggleSource(src) {
    const keys = [src.path && SoundManager.resolve(src.path), (src.text || src.parts?.length) && SoundManager.speechKeyOf(src, this.speech.lang)];
    if (keys.includes(this.#url) && this.#state === "playing") { this.pause(); return Promise.resolve(false); }
    return this.playSource(src);
  }

  destroy() {
    this.stop();
    clearTimeout(this.#keepTimer);
    try { this.#keep?.stop(); this.#ctx?.close(); } catch { /* ignore */ }
    this.#keep = this.#ctx = null;
    this.#cache.clear();
    this.#listeners.clear();
    this.#audio = null;
    this.#url = null;
  }
}

/** The shared instance used by the app. */
export const sounds = new SoundManager();
