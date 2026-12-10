import { GEN_LANGS, TOPICS, LEVELS, SENTENCES, QA, STOPWORDS, PROPER_NAMES } from "./bank.js";
import { shuffle } from "./format.js";

const EDGE_PUNCT = /^[¿¡"'(«]+|[.,!?;:"')»…]+$/g;

function langInfo(key) { return GEN_LANGS.find(l => l.key === key) || GEN_LANGS[0]; }

// Bira jednu "sadržajnu" reč i obavija je u @...@ (praznina koja se pišti u audiu).
export function addGap(sentence, key) {
  const tokens = sentence.split(" ");
  // Reči koje su već praznine (@...@) ne prolaze proveru ispod jer sadrže @.
  const stop = new Set(STOPWORDS[key] || []);
  const candidates = [];
  tokens.forEach((tok, i) => {
    const core = tok.replace(EDGE_PUNCT, "");
    if (core.length < 4 || !/^\p{L}+$/u.test(core)) return;
    const lower = core.toLocaleLowerCase();
    if (stop.has(lower) || PROPER_NAMES.includes(lower)) return;
    // Velika slova označavaju vlastito ime – osim u nemačkom (imenice) i na početku rečenice.
    if (key !== "de" && i > 0 && core[0] !== core[0].toLocaleLowerCase()) return;
    candidates.push({ i, core, weight: core.length + (i > 0 ? 2 : 0) });
  });
  if (!candidates.length) return sentence;
  // Duže reči imaju veću šansu da budu izabrane.
  const total = candidates.reduce((s, c) => s + c.weight, 0);
  let r = Math.random() * total;
  const pick = candidates.find(c => (r -= c.weight) < 0) || candidates[0];
  tokens[pick.i] = tokens[pick.i].replace(pick.core, `@${pick.core}@`);
  return tokens.join(" ");
}

function pickOthers(pool, exclude, n) {
  const uniq = [...new Set(pool.filter(x => x && !exclude.includes(x)))];
  return shuffle(uniq).slice(0, n);
}

const LEVEL_COL = 7, QA_LEVEL_COL = 12;

function matches(row, topicSet, levelSet, levelCol) {
  return topicSet.has(row[0]) && levelSet.has(row[levelCol]);
}

export function availableCount(topics, levels = Object.keys(LEVELS)) {
  const t = new Set(topics), l = new Set(levels);
  return SENTENCES.filter(s => matches(s, t, l, LEVEL_COL)).length;
}

/**
 * opts: { langs: ["en", "de"] (ili lang: "en"), topics: [...], levels: ["A1"], count: 10, gaps: true, choice: true, qa: true, random: true }
 * Sa više jezika svaka rečenica dobija verziju na svakom jeziku (razdvojene sa |).
 * Vraća { name, content, items: [{ sentence, translation, kind }] }
 */
export function generateLesson(opts) {
  const keys = (opts.langs?.length ? opts.langs : [opts.lang]).filter(Boolean);
  const Ls = (keys.length ? keys : ["en"]).map(langInfo);
  const topics = opts.topics?.length ? opts.topics : Object.keys(TOPICS);
  const topicSet = new Set(topics);
  const levels = opts.levels?.length ? opts.levels : Object.keys(LEVELS);
  const levelSet = new Set(levels);
  const count = Math.max(3, Math.min(30, opts.count || 10));

  const pool = shuffle(SENTENCES.filter(s => matches(s, topicSet, levelSet, LEVEL_COL)));
  // Ako izabrane teme na ovom nivou imaju premalo rečenica, dopuni iz drugih tema istog nivoa.
  const MIN = 5;
  if (pool.length < MIN) {
    const extra = shuffle(SENTENCES.filter(s => !topicSet.has(s[0]) && levelSet.has(s[LEVEL_COL])));
    pool.push(...extra.slice(0, MIN - pool.length));
  }
  const qaPool = opts.qa ? shuffle(QA.filter(q => matches(q, topicSet, levelSet, QA_LEVEL_COL))) : [];
  const qaCount = opts.qa ? Math.min(qaPool.length, Math.max(1, Math.round(count * 0.25))) : 0;
  const normal = pool.slice(0, Math.max(0, count - qaCount));

  // Pogrešni ponuđeni odgovori se biraju sa istog nivoa, da ne bi bili očigledni.
  const sameLevel = SENTENCES.filter(s => levelSet.has(s[LEVEL_COL]));
  const allSr = (sameLevel.length >= 6 ? sameLevel : SENTENCES).map(s => s[1]);
  const qaCol = L => 2 + (L.col - 2) * 2; // kolona pitanja u QA tabeli
  const sameLevelQa = QA.filter(q => levelSet.has(q[QA_LEVEL_COL]));
  const answerRows = sameLevelQa.length >= 3 ? sameLevelQa : QA;

  const lines = [];
  const items = [];

  normal.forEach((row, idx) => {
    const sr = row[1];
    const asChoice = opts.choice && (opts.gaps ? idx % 3 === 2 : idx % 2 === 1);
    const withGap = opts.gaps && !asChoice && Math.random() < 0.8;
    const advanced = row[LEVEL_COL] === "B1" || row[LEVEL_COL] === "B2";
    const second = Math.random() < (row[LEVEL_COL] === "B2" ? 0.8 : 0.4);
    const text = Ls.map(L => {
      let t = row[L.col];
      if (withGap) {
        t = addGap(t, L.key);
        // Na višim nivoima duže rečenice dobijaju i drugu prazninu.
        if (advanced && second && t.split(" ").length >= 9) t = addGap(t, L.key);
      }
      return t;
    }).join("|");
    if (asChoice) {
      const wrong = pickOthers(allSr, [sr], 2);
      lines.push(`$${text}#${sr}#Y#Y#Y#Y#Y#${wrong.join("#")}`);
      items.push({ sentence: text, translation: sr, kind: "choice", level: row[LEVEL_COL] });
    } else {
      lines.push(`${text}#${sr}#Y#Y#Y#Y#Y`);
      items.push({ sentence: text, translation: sr, kind: "dictation", level: row[LEVEL_COL] });
    }
  });

  qaPool.slice(0, qaCount).forEach(row => {
    const q = Ls.map(L => row[qaCol(L)]).join("|");
    const a = Ls.map(L => row[qaCol(L) + 1]).join("|");
    // Pogrešni odgovori se biraju kao redovi, da bi na svim jezicima značili isto.
    const first = qaCol(Ls[0]) + 1;
    const wrongRows = shuffle(answerRows.filter(r => r[first] !== row[first])).slice(0, 2);
    const wrong = wrongRows.map(r => Ls.map(L => r[qaCol(L) + 1]).join("|"));
    lines.push(`*${q}#${row[1]}#Y#Y#Y#Y#Y#${a}#${wrong.join("#")}`);
    items.push({ sentence: q, translation: row[1], kind: "qa", answer: a, level: row[QA_LEVEL_COL] });
  });

  const order = opts.random !== false ? 1 : 0;
  const topicNames = topics.length === Object.keys(TOPICS).length ? "Mešovito" : topics.map(t => TOPICS[t]).join(", ");
  const date = new Date().toLocaleDateString("sr-Latn-RS", { day: "numeric", month: "numeric" });
  const levelName = levels.length === Object.keys(LEVELS).length ? "" : ` ${levels.join("/")}`;
  const langName = Ls.length > 2 ? `${Ls.length} jezika` : Ls.map(L => L.name).join(" + ");
  return {
    name: `${langName}${levelName} – ${topicNames} (${date})`,
    content: `${Ls.map(L => L.name).join("|")}#Srpski#${order}\n${lines.join("\n")}\n`,
    items,
  };
}
