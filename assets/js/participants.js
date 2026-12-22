// The people a host (a user with the enable_participants special feature) enters answers for.
// Saved in this browser's localStorage, per user, so the list is there for the next test too.
import { normalizeParticipant, MAX_PARTICIPANTS } from "./test-engine.js";

const KEY = "app.participants";

function readAll() {
  try {
    const all = JSON.parse(localStorage.getItem(KEY));
    return all && typeof all === "object" && !Array.isArray(all) ? all : {};
  } catch { return {}; }
}

function save(user, list) {
  try {
    const all = readAll();
    all[user] = list;
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch { /* storage unavailable or full */ }
}

export const listParticipants = (user) =>
  (Array.isArray(readAll()[user]) ? readAll()[user] : []).map(normalizeParticipant).filter(Boolean);

/** Adds a participant; returns it, or null when the name is empty or the list is full. */
export function addParticipant(user, { icon, name, description }) {
  const list = listParticipants(user);
  if (list.length >= MAX_PARTICIPANTS) return null;
  const p = normalizeParticipant({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), icon, name, description });
  if (!p) return null;
  save(user, [...list, p]);
  return p;
}

export function removeParticipant(user, id) {
  save(user, listParticipants(user).filter((p) => p.id !== id));
}

export const clearParticipants = (user) => save(user, []);
