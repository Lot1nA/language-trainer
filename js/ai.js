// AI generisanje lekcija (Google Gemini preko Cloudflare posrednika – vidi worker/worker.js).
// Aplikacija nikad ne vidi AI ključ; šalje samo jezik, nivo, temu i broj rečenica.
import { addGap } from "./generator.js";
import { langCode, shuffle } from "./format.js";

// Adresa posrednika (Cloudflare Worker). Prazno = AI isključen u aplikaciji.
const DEFAULT_ENDPOINT = "https://language-trainer-ai.lukalotina.workers.dev/";
// Za probu pre objavljivanja: localStorage.setItem("lt.aiEndpoint", "https://…workers.dev")
const AI_ENDPOINT = (() => { try { return localStorage.getItem("lt.aiEndpoint") || DEFAULT_ENDPOINT; } catch { return DEFAULT_ENDPOINT; } })();

export const aiEnabled = () => Boolean(AI_ENDPOINT);

export const AI_LANGS = ["Engleski", "Nemački", "Italijanski", "Francuski", "Španski", "Portugalski", "Ruski", "Holandski", "Turski", "Grčki"];
export const AI_LEVELS = {
  A1: "A1 – početni", A2: "A2 – osnovni", B1: "B1 – srednji",
  B2: "B2 – viši srednji", C1: "C1 – napredni", C2: "C2 – majstorski",
};
export const AI_TOPIC_IDEAS = ["Kod lekara", "Razgovor za posao", "Na aerodromu", "Iznajmljivanje stana", "Fudbal", "Kuvanje", "Rođendanska proslava", "Tehnologija"];

const EDGE_PUNCT = /^[¿¡"'(«]+|[.,!?;:"')»…]+$/g;

/** Obavija AI-predloženu reč u @...@; ako je nema u rečenici, bira sama. */
function gapWithWord(text, word, key) {
  const want = (word || "").replace(EDGE_PUNCT, "").toLocaleLowerCase();
  if (want) {
    const tokens = text.split(" ");
    const i = tokens.findIndex(t => t.replace(EDGE_PUNCT, "").toLocaleLowerCase() === want);
    if (i >= 0) {
      const core = tokens[i].replace(EDGE_PUNCT, "");
      if (core.length >= 2 && /^\p{L}[\p{L}'’-]*$/u.test(core)) {
        tokens[i] = tokens[i].replace(core, `@${core}@`);
        return tokens.join(" ");
      }
    }
  }
  return addGap(text, key);
}

/** Pretvara odgovor posrednika u lekciju istog formata kao banka rečenica. */
export function buildAiLesson(data, opts) {
  const key = langCode(opts.lang).slice(0, 2);
  const lines = [], items = [];
  const advanced = ["B2", "C1", "C2"].includes(opts.level);

  (data.sentences || []).forEach((s, idx) => {
    // Ponuđeni pogrešni prevodi moraju biti prave rečenice, inače je tačan odgovor očigledan.
    const minLen = s.translation.length * 0.4;
    const wrong = (s.wrong_translations || []).filter(w => w && w !== s.translation && w.length >= minLen && w.includes(" ")).slice(0, 2);
    const asChoice = opts.choice && wrong.length > 0 && (opts.gaps ? idx % 3 === 2 : idx % 2 === 1);
    let text = s.text;
    if (asChoice) {
      lines.push(`$${text}#${s.translation}#Y#Y#Y#Y#Y#${wrong.join("#")}`);
      items.push({ sentence: text, translation: s.translation, kind: "choice", level: opts.level });
      return;
    }
    if (opts.gaps && Math.random() < 0.85) {
      text = gapWithWord(text, s.gap_word, key);
      if (advanced && text.split(" ").length >= 9 && Math.random() < 0.6) text = addGap(text, key);
    }
    lines.push(`${text}#${s.translation}#Y#Y#Y#Y#Y`);
    items.push({ sentence: text, translation: s.translation, kind: "dictation", level: opts.level });
  });

  if (opts.qa) {
    (data.questions || []).forEach(q => {
      const wrong = (q.wrong_answers || []).filter(w => w && w !== q.answer).slice(0, 2);
      if (!wrong.length) return;
      lines.push(`*${q.question}#${q.question_translation}#Y#Y#Y#Y#Y#${q.answer}#${wrong.join("#")}`);
      items.push({ sentence: q.question, translation: q.question_translation, kind: "qa", answer: q.answer, level: opts.level });
    });
  }

  const date = new Date().toLocaleDateString("sr-Latn-RS", { day: "numeric", month: "numeric" });
  const topic = (opts.topic || "").trim() || "Svakodnevni život";
  return {
    name: `${opts.lang} ${opts.level} – ${topic} (AI, ${date})`,
    content: `${opts.lang}#Srpski#${opts.random !== false ? 1 : 0}\n${(opts.random !== false ? shuffle(lines) : lines).join("\n")}\n`,
    items,
    ai: true,
  };
}

/** Poziva posrednika. Baca Error sa porukom na srpskom kad nešto ne uspe. */
export async function aiGenerate(opts) {
  if (!aiEnabled()) throw new Error("AI generisanje još nije podešeno.");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 45000);
  let res;
  try {
    res = await fetch(AI_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lang: opts.lang, level: opts.level, topic: opts.topic || "", count: opts.count, qa: opts.qa }),
      signal: ctrl.signal,
    });
  } catch (e) {
    throw new Error(e.name === "AbortError" ? "AI se nije javio na vreme – probaj ponovo." : "Nema veze sa AI servisom. Proveri internet.");
  } finally {
    clearTimeout(timer);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `AI servis nije dostupan (${res.status}).`);
  const lesson = buildAiLesson(data, opts);
  if (lesson.items.length < 3) throw new Error("AI je vratio premalo rečenica – probaj ponovo.");
  return lesson;
}
