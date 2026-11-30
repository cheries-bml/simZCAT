// SoundManager: a small reusable sound player built on the browser's Audio API (HTMLAudioElement).
// One shared instance plays one sound at a time, caches the audio it has loaded, and tells anyone who listens
// what is happening (idle / loading / playing / paused / ended / error), so any button or bar can follow it.
//
// Starting a sound without losing its first moments:
//  1. preload(): the file is fetched as soon as its question is shown (and the next question's file one step ahead).
//  2. play() waits until the browser says the whole sound can be played through before it starts.
//  3. Audio outputs that were idle (Bluetooth, HDMI, laptop power saving) swallow the first moments of a sound while they
//     wake up. play() first wakes the output with an inaudible signal and gives it `leadInMs` to get ready; the signal
//     is kept going for a few seconds afterwards, so a sound that follows soon after starts straight away.

// File type -> MIME type, used to ask the browser whether it can play the format before trying.
const MIME = {
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "audio/ogg", oga: "audio/ogg", opus: "audio/ogg; codecs=opus",
  m4a: "audio/mp4", aac: "audio/aac", flac: "audio/flac",
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const KEEP_AWAKE_MS = 10000;   // how long the output is held after a sound stops
const READY_TIMEOUT_MS = 15000; // never wait for the buffer forever
const CACHE_LIMIT = 24;

export class SoundManager {
  #cache = new Map();   // absolute url -> HTMLAudioElement
  #audio = null;        // the sound that is current
  #url = null;
  #state = "idle";      // "idle" | "loading" | "playing" | "paused" | "ended" | "error"
  #reason = "";         // for "error": "unsupported" | "load" | "blocked"
  #listeners = new Set();
  #token = 0;           // bumped by play / pause / stop, so a play() that is still getting ready knows it was overtaken
  #ctx = null;          // keep-alive: an AudioContext with an inaudible signal holds the output open
  #keep = null;
  #keepTimer = 0;
  leadInMs = 300;       // pause before a sound starts when the output may be asleep (0 = none)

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

  configure({ leadInMs } = {}) {
    if (Number.isFinite(leadInMs)) this.leadInMs = Math.min(Math.max(leadInMs, 0), 3000);
  }

  get info() {
    const a = this.#audio;
    return { url: this.#url, state: this.#state, reason: this.#reason, currentTime: a?.currentTime ?? 0, duration: Number.isFinite(a?.duration) ? a.duration : 0 };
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
    audio.addEventListener("error", () => { if (current()) this.#set("error", "load"); });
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
    if (!this.#audio) return;
    this.#audio.pause();
    try { this.#audio.currentTime = 0; } catch { /* not seekable yet */ }
  }

  /** Starts (or restarts) a sound. Resolves true when playback started. Must be called from a click or key press. */
  async play(path) {
    const url = SoundManager.resolve(path);
    const token = ++this.#token;
    if (this.#url && this.#url !== url) { // another sound was current: stop it and tell its player
      const old = this.#url;
      this.#halt();
      this.#emit({ url: old, state: "idle", reason: "", currentTime: 0, duration: 0 });
    }
    this.#url = url;
    if (!SoundManager.canPlay(path)) {
      this.#audio = null;
      this.#set("error", "unsupported");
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
    if (audio.error) { this.#set("error", "load"); return false; }
    try {
      await audio.play();
      return true;
    } catch (err) {
      if (err?.name !== "AbortError") { // AbortError = another play() or pause() took over
        console.error(err);
        this.#set("error", err?.name === "NotAllowedError" ? "blocked" : "load");
      }
      return false;
    }
  }

  /** Pauses a playing sound, or cancels one that is still getting ready. */
  pause() {
    if (this.#audio && this.#state === "playing") {
      this.#token++;
      this.#audio.pause();
      this.#set("paused");
    } else if (this.#state === "loading") {
      this.#token++;
      this.#set("idle");
    }
  }

  /** Stops and rewinds. */
  stop() {
    this.#token++;
    if (!this.#audio && this.#state === "idle") return;
    this.#halt();
    this.#set("idle");
  }

  /** Plays the sound, or pauses it if it is the one playing. */
  toggle(path) {
    if (this.#url === SoundManager.resolve(path) && this.#state === "playing") { this.pause(); return Promise.resolve(false); }
    return this.play(path);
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
