// Sve se čuva lokalno u browseru (localStorage) – nema servera ni naloga.
const KEY = { lessons: "lt.lessons.v1", history: "lt.history.v1", settings: "lt.settings.v1" };

function read(key, fallback) {
  try {
    const v = JSON.parse(localStorage.getItem(key));
    return v ?? fallback;
  } catch { return fallback; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; }
  catch { return false; }
}

export const DEFAULT_SETTINGS = {
  rate: 1,
  requireSpeech: true,
  strictTyping: true,
  autoNext: false,
  theme: "auto",
  voices: {}, // jezik (2 slova) -> ime glasa
};

export function getSettings() {
  return { ...DEFAULT_SETTINGS, ...read(KEY.settings, {}) };
}
export function saveSettings(s) { write(KEY.settings, s); }

export function getLessons() {
  const list = read(KEY.lessons, []);
  return Array.isArray(list) ? list : [];
}
export function getLesson(id) { return getLessons().find(l => l.id === id) || null; }

export function saveLesson({ id, name, content }) {
  const list = getLessons();
  const now = Date.now();
  const existing = id && list.find(l => l.id === id);
  if (existing) {
    Object.assign(existing, { name, content, updated: now });
  } else {
    id = "u" + now.toString(36) + Math.random().toString(36).slice(2, 6);
    list.unshift({ id, name, content, created: now, updated: now });
  }
  if (!write(KEY.lessons, list)) throw new Error("Nema mesta za čuvanje u browseru.");
  return id;
}

export function deleteLesson(id) {
  write(KEY.lessons, getLessons().filter(l => l.id !== id));
}

export function getHistory() {
  const h = read(KEY.history, []);
  return Array.isArray(h) ? h : [];
}
export function addHistory(record) {
  const h = getHistory();
  h.unshift(record);
  write(KEY.history, h.slice(0, 300));
}
export function clearHistory() { write(KEY.history, []); }
