// Language Trainer – posrednik za AI generisanje lekcija (Cloudflare Worker).
//
// Zašto postoji: sajt na GitHub Pages je javan, pa tajni Gemini ključ ne sme biti u njegovom kodu.
// Aplikacija šalje ovom Workeru samo jezik, nivo, temu i broj rečenica; Worker dodaje ključ,
// pita Gemini i vraća proverene rečenice. Ključ se čuva u Cloudflare podešavanjima (secret GEMINI_API_KEY).
//
// Podešavanja (Settings → Variables and Secrets):
//   GEMINI_API_KEY  (Secret, obavezno)  – ključ sa https://aistudio.google.com/api-keys
//   GEMINI_MODEL    (Text, opciono)     – podrazumevano gemini-3.5-flash-lite (rezervni: gemini-3.6-flash)
//   ALLOWED_ORIGINS (Text, opciono)     – sajtovi koji smeju da zovu Worker, odvojeni zarezom

const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const FALLBACK_MODEL = "gemini-3.6-flash";
const DEFAULT_ORIGINS = "https://lot1na.github.io,http://localhost:8765,http://127.0.0.1:8765";
const API = "https://generativelanguage.googleapis.com/v1beta/models";

const LANGUAGES = {
  "Engleski": "English", "Nemački": "German", "Italijanski": "Italian", "Francuski": "French",
  "Španski": "Spanish (Spain)", "Portugalski": "Portuguese (Portugal)", "Ruski": "Russian",
  "Holandski": "Dutch", "Turski": "Turkish", "Grčki": "Greek",
};
const LEVELS = {
  A1: "A1 (beginner: very short, simple present-tense sentences, everyday words)",
  A2: "A2 (elementary: short sentences, past and future, common situations)",
  B1: "B1 (intermediate: longer sentences, past tenses, simple conditionals, opinions)",
  B2: "B2 (upper intermediate: complex sentences, conditionals, subordinate clauses, abstract topics)",
  C1: "C1 (advanced: nuanced, idiomatic, formal and informal registers, complex grammar)",
  C2: "C2 (proficient: sophisticated, idiomatic, precise vocabulary, varied complex structures)",
};

// Grubo ograničenje po IP adresi (pamti se samo dok isti Worker radi – dovoljno protiv slučajnog
// preteranog klikanja; pravu granicu postavlja Gemini besplatna kvota).
const PER_IP_PER_HOUR = 30;
const hits = new Map();

function rateLimited(ip) {
  const now = Date.now(), hour = 3600_000;
  const list = (hits.get(ip) || []).filter(t => now - t < hour);
  if (list.length >= PER_IP_PER_HOUR) { hits.set(ip, list); return true; }
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return false;
}

function cors(origin, env) {
  const allowed = (env.ALLOWED_ORIGINS || DEFAULT_ORIGINS).split(",").map(s => s.trim());
  return {
    "Access-Control-Allow-Origin": allowed.includes(origin) ? origin : allowed[0],
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}

function json(data, status, headers) {
  return new Response(JSON.stringify(data), { status, headers: { ...headers, "Content-Type": "application/json; charset=utf-8" } });
}

// Znakovi # @ $ imaju posebno značenje u formatu lekcije – uklanjamo ih iz AI teksta.
function clean(s, max = 300) {
  return String(s ?? "").replace(/[#@$\r\n\t]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

const SCHEMA = {
  type: "OBJECT",
  properties: {
    sentences: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          text: { type: "STRING" },
          translation: { type: "STRING" },
          gap_word: { type: "STRING" },
          wrong_translations: { type: "ARRAY", items: { type: "STRING" } },
        },
        required: ["text", "translation", "gap_word", "wrong_translations"],
      },
    },
    questions: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          question: { type: "STRING" },
          question_translation: { type: "STRING" },
          answer: { type: "STRING" },
          wrong_answers: { type: "ARRAY", items: { type: "STRING" } },
        },
        required: ["question", "question_translation", "answer", "wrong_answers"],
      },
    },
  },
  required: ["sentences", "questions"],
};

function buildPrompt({ language, level, topic, sentences, questions }) {
  return `You write practice material for Serbian speakers learning ${language}.
Level: ${LEVELS[level]}.
Topic: ${topic || "everyday life (mixed situations)"}.

Return JSON only, matching the schema:
- "sentences": exactly ${sentences} natural, varied ${language} sentences about the topic, at the stated level. No numbering, no names of real people.
  - "translation": accurate, natural Serbian translation in Latin script (latinica) WITH all Serbian diacritics (č, ć, š, ž, đ – e.g. "Već", "preporučio", "Želeo"), not word-for-word.
  - "gap_word": one meaningful word copied exactly as it appears in "text" (a noun, verb or adjective worth practising; not an article, pronoun or name).
  - "wrong_translations": 2 complete Serbian SENTENCES (with diacritics) of similar length and style that are plausible but clearly mean something different. Never single words.
- "questions": exactly ${questions} short ${language} questions a person might ask about the topic.
  - "question_translation": Serbian translation (latinica, with č ć š ž đ).
  - "answer": a natural short ${language} answer.
  - "wrong_answers": 2 ${language} answers that are grammatical but do not fit the question.
Write ${language} with its correct spelling and all special letters (e.g. ä ö ü ß, é è à ç, ñ), never ASCII substitutes.
Do not use the characters #, @ or $ anywhere.`;
}

async function callGemini(env, prompt, withSchema, model) {
  const generationConfig = { responseMimeType: "application/json", temperature: 0.9 };
  if (withSchema) generationConfig.responseSchema = SCHEMA;
  const res = await fetch(`${API}/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
    body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig }),
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}

function extract(body) {
  const text = (body?.candidates?.[0]?.content?.parts || []).map(p => p.text || "").join("");
  if (!text) return null;
  try { return JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, "")); } catch { return null; }
}

function sanitize(data, wantSentences, wantQuestions) {
  const sentences = (Array.isArray(data?.sentences) ? data.sentences : [])
    .map(s => ({
      text: clean(s.text),
      translation: clean(s.translation),
      gap_word: clean(s.gap_word, 60),
      wrong_translations: (Array.isArray(s.wrong_translations) ? s.wrong_translations : []).map(w => clean(w)).filter(Boolean).slice(0, 3),
    }))
    .filter(s => s.text && s.translation)
    .slice(0, wantSentences);
  const questions = (Array.isArray(data?.questions) ? data.questions : [])
    .map(q => ({
      question: clean(q.question),
      question_translation: clean(q.question_translation),
      answer: clean(q.answer),
      wrong_answers: (Array.isArray(q.wrong_answers) ? q.wrong_answers : []).map(w => clean(w)).filter(Boolean).slice(0, 3),
    }))
    .filter(q => q.question && q.question_translation && q.answer && q.wrong_answers.length)
    .slice(0, wantQuestions);
  return { sentences, questions };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const headers = cors(origin, env);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (request.method !== "POST") return json({ ok: true, info: "Language Trainer AI" }, 200, headers);

    const allowed = (env.ALLOWED_ORIGINS || DEFAULT_ORIGINS).split(",").map(s => s.trim());
    if (!allowed.includes(origin)) return json({ error: "Pristup nije dozvoljen sa ovog sajta." }, 403, headers);
    if (!env.GEMINI_API_KEY) return json({ error: "AI nije podešen (nedostaje ključ)." }, 500, headers);

    const ip = request.headers.get("CF-Connecting-IP") || "?";
    if (rateLimited(ip)) return json({ error: "Previše zahteva – probaj ponovo za sat vremena." }, 429, headers);

    let input;
    try { input = await request.json(); } catch { return json({ error: "Neispravan zahtev." }, 400, headers); }
    const language = LANGUAGES[input.lang];
    const level = LEVELS[input.level] ? input.level : null;
    if (!language || !level) return json({ error: "Nepoznat jezik ili nivo." }, 400, headers);
    const count = Math.max(3, Math.min(15, Number(input.count) || 10));
    const questions = input.qa ? Math.max(1, Math.round(count * 0.25)) : 0;
    const sentences = count - questions;
    const topic = clean(input.topic, 100);

    const prompt = buildPrompt({ language, level, topic, sentences, questions });
    // Preopterećen ili potrošen model: kratko sačekaj, pa probaj rezervni model.
    const main = env.GEMINI_MODEL || DEFAULT_MODEL;
    const models = [main, main, FALLBACK_MODEL];
    let status = 0, body = {}, used = main;
    for (let i = 0; i < models.length; i++) {
      used = models[i];
      ({ status, body } = await callGemini(env, prompt, true, used));
      // Ako model ne prihvati šemu, probaj samo sa JSON režimom (prompt i dalje opisuje oblik).
      if (status === 400) ({ status, body } = await callGemini(env, prompt, false, used));
      if (![429, 500, 503].includes(status)) break;
      if (i === 0) await new Promise(r => setTimeout(r, 1500));
    }

    if (status === 429) return json({ error: "Besplatna AI kvota je trenutno potrošena. Probaj kasnije ili koristi banku rečenica." }, 429, headers);
    if (status === 503 || status === 500) return json({ error: "AI je trenutno preopterećen – probaj ponovo za minut ili koristi banku rečenica." }, 503, headers);
    if (status !== 200) return json({ error: `AI servis je vratio grešku (${status}).`, detail: clean(body?.error?.message, 200) }, 502, headers);

    const data = extract(body);
    const result = sanitize(data, sentences, questions);
    if (result.sentences.length < Math.min(3, sentences)) return json({ error: "AI nije vratio ispravne rečenice – probaj ponovo." }, 502, headers);
    return json({ ...result, model: used }, 200, headers);
  },
};
