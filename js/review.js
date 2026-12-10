// Ponavljanje grešaka (sistem "kutija", kao kartice za učenje).
// Rečenica u kojoj pogrešiš ulazi u ponavljanje i vraća se sutra.
// Svaki put kad je uradiš bez greške, sledeći povratak je kasnije (1, 3, 7, 16, 35 dana);
// posle poslednjeg koraka smatra se savladanom i izlazi iz ponavljanja.
// Greška je vraća na početak. Sve se čuva lokalno u browseru.

const KEY = "lt.review.v1";
const DAY = 86400000;
export const INTERVALS = [1, 3, 7, 16, 35];
export const SESSION_LIMIT = 20;

function load() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY));
    if (v && Array.isArray(v.items)) return { items: v.items, mastered: v.mastered || 0 };
  } catch { /* pokvaren zapis – počni iz početka */ }
  return { items: [], mastered: 0 };
}
function save(data) {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* nema mesta */ }
}

function startOfDay(t) {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}
function dueIn(days, now) { return startOfDay(now) + days * DAY; }
function keyOf(source, text) { return `${source}|${text}`.toLowerCase(); }

/**
 * Upisuje ishod završene vežbe.
 * results: [{ item, outcome: "miss" | "clean" | "skip" }]
 */
export function recordSession(meta, results, now = Date.now()) {
  const data = load();
  const byKey = new Map(data.items.map(it => [it.key, it]));
  const summary = { added: 0, again: 0, promoted: 0, mastered: 0 };

  for (const { item, outcome } of results) {
    if (!item.line) continue;
    const source = item.lang || meta.source;
    const key = keyOf(source, item.text);
    const existing = byKey.get(key);
    if (outcome === "miss") {
      if (existing) {
        Object.assign(existing, { box: 0, due: dueIn(1, now), lapses: (existing.lapses || 0) + 1, line: item.line });
        summary.again++;
      } else {
        const entry = {
          key, source, target: meta.target,
          line: item.line, text: item.text, translation: item.translation,
          box: 0, due: dueIn(1, now), added: now, lapses: 1,
        };
        data.items.push(entry);
        byKey.set(key, entry);
        summary.added++;
      }
    } else if (outcome === "clean" && existing && existing.due <= now) {
      // Napreduje samo rečenica koja je bila na redu (ne kad je slučajno uradiš ranije).
      existing.box++;
      if (existing.box >= INTERVALS.length) {
        data.items = data.items.filter(it => it !== existing);
        byKey.delete(key);
        data.mastered++;
        summary.mastered++;
      } else {
        existing.due = dueIn(INTERVALS[existing.box], now);
        summary.promoted++;
      }
    }
  }
  save(data);
  return summary;
}

export function reviewStats(now = Date.now()) {
  const { items, mastered } = load();
  const due = items.filter(it => it.due <= now);
  const upcoming = items.filter(it => it.due > now).sort((a, b) => a.due - b.due);
  const byLang = {};
  for (const it of due) {
    byLang[it.source] ??= { source: it.source, count: 0 };
    byLang[it.source].count++;
  }
  return {
    total: items.length,
    due: due.length,
    mastered,
    byLang: Object.values(byLang).sort((a, b) => b.count - a.count),
    nextDue: upcoming[0]?.due || null,
    nextCount: upcoming.length ? upcoming.filter(it => startOfDay(it.due) === startOfDay(upcoming[0].due)).length : 0,
  };
}

/** Lekcija sa rečenicama na redu za dati jezik (najstarije prve). */
export function buildReviewLesson(source, now = Date.now()) {
  const due = load().items
    .filter(it => it.source === source && it.due <= now)
    .sort((a, b) => a.due - b.due || b.lapses - a.lapses)
    .slice(0, SESSION_LIMIT);
  if (!due.length) return null;
  return {
    title: `Ponavljanje – ${source}`,
    content: `${source}#${due[0].target || "Srpski"}#1\n${due.map(it => it.line).join("\n")}\n`,
    count: due.length,
  };
}

/** "danas", "sutra", "za 3 dana" */
export function whenLabel(t, now = Date.now()) {
  const days = Math.round((startOfDay(t) - startOfDay(now)) / DAY);
  if (days <= 0) return "danas";
  if (days === 1) return "sutra";
  return `za ${days} dana`;
}

export function clearReview() { save({ items: [], mastered: 0 }); }
