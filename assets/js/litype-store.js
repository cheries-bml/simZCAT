// What Litype remembers in this browser: the options, and for each user which sentences were typed correctly.
import { normalizeOptions, addDone, addSkipped } from "./litype-engine.js";

const OPTIONS = "app.litype.options";
const PROGRESS = "app.litype.progress";

const read = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable or full */ } };

export const loadOptions = () => normalizeOptions(read(OPTIONS));
export const saveOptions = (o) => write(OPTIONS, normalizeOptions(o));

export function loadProgress(user) {
  const all = read(PROGRESS);
  return all && typeof all === "object" && all[user] && typeof all[user] === "object" ? all[user] : {};
}

function mark(change, user, topicPath, sectionKey, itemKey) {
  const all = read(PROGRESS);
  const mine = all && typeof all === "object" ? all : {};
  mine[user] = change(mine[user], topicPath, sectionKey, itemKey);
  write(PROGRESS, mine);
}

export const markDone = (user, topicPath, sectionKey, itemKey) => mark(addDone, user, topicPath, sectionKey, itemKey);
export const markSkipped = (user, topicPath, sectionKey, itemKey) => mark(addSkipped, user, topicPath, sectionKey, itemKey);
