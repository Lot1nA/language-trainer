// Format lekcije (kompatibilan sa starim .txt fajlovima):
//   Prvi red:   JezikUčenja#JezikPrevoda#0|1      (1 = nasumičan redosled)
//   Diktat:     Rečenica#Prevod[#Y#Y#Y#Y#Y]
//   Izbor prevoda ($): $Rečenica#Prevod[#Y#Y#Y#Y#Y]#PogrešanPrevod1#PogrešanPrevod2
//   Pitanje (*):        *Pitanje#Prevod[#Y#Y#Y#Y#Y]#TačanOdgovor#Pogrešan1#Pogrešan2...
//   Kontrole Y/N redom: Slušaj, Govori, Kucanje, Rešenje, Prevod
//   Više jezika: Engleski|Nemački#Srpski#1, a u redovima verzije razdvojene sa |:
//     Where is it?|Wo ist es?#Gde je?   (odgovori na pitanja takođe; pogrešni prevodi su zajednički)
//   @reč@ = praznina (u audiu je pištanje). $ unutar praznine otkriva slova: @$k$alibracija@

export const LANGS = [
  { name: "Engleski", code: "en-GB", short: "EN" },
  { name: "Nemački", code: "de-DE", short: "DE" },
  { name: "Italijanski", code: "it-IT", short: "IT" },
  { name: "Francuski", code: "fr-FR", short: "FR" },
  { name: "Španski", code: "es-ES", short: "ES" },
  { name: "Portugalski", code: "pt-PT", short: "PT" },
  { name: "Ruski", code: "ru-RU", short: "RU" },
  { name: "Holandski", code: "nl-NL", short: "NL" },
  { name: "Turski", code: "tr-TR", short: "TR" },
  { name: "Grčki", code: "el-GR", short: "EL" },
  { name: "Srpski", code: "sr-RS", short: "SR" },
];

const ALIASES = {
  engleski: "en-GB", english: "en-GB",
  nemacki: "de-DE", german: "de-DE", deutsch: "de-DE",
  italijanski: "it-IT", italian: "it-IT", italiano: "it-IT",
  francuski: "fr-FR", french: "fr-FR", francais: "fr-FR",
  spanski: "es-ES", spanish: "es-ES", espanol: "es-ES",
  portugalski: "pt-PT", portuguese: "pt-PT",
  ruski: "ru-RU", russian: "ru-RU",
  holandski: "nl-NL", dutch: "nl-NL",
  turski: "tr-TR", turkish: "tr-TR",
  grcki: "el-GR", greek: "el-GR",
  srpski: "sr-RS", serbian: "sr-RS",
};

export function fold(s) {
  return (s || "").normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "dj").replace(/Đ/g, "Dj");
}

export function langCode(name) {
  const raw = (name || "").trim();
  if (/^[a-z]{2,3}(-[A-Za-z]{2})?$/.test(raw)) return raw;
  return ALIASES[fold(raw).toLowerCase()] || "en-GB";
}

export function langShort(name) {
  return langCode(name).slice(0, 2).toUpperCase();
}

export function normalizeText(text) {
  return (text || "")
    .replace(/[‘’ʼ`´]/g, "'")
    .replace(/[“”„]/g, '"')
    .replace(/ | /g, " ")
    .replace(/\s+/g, " ")
    .replace(/\s+([.,!?;:…])/g, "$1")
    .trim();
}

export function stripMarkers(text) {
  return normalizeText((text || "").replace(/[@$]/g, ""));
}

export function answerMask(text) {
  const masked = (text || "").replace(/@([^@]+)@/g, (_, inner) => {
    let out = "", visible = false;
    for (const ch of inner) {
      if (ch === "$") { visible = !visible; continue; }
      out += visible || ch === " " ? ch : "•";
    }
    return out;
  });
  return normalizeText(masked.replace(/\$/g, ""));
}

const FLAG_RE = /^[YN]$/i;

/** Jezici lekcije iz prvog reda: "Engleski|Nemački#Srpski#1" → ["Engleski", "Nemački"] */
export function splitLangs(source) {
  return (source || "").split(/[|,]/).map(normalizeText).filter(Boolean);
}
export function lessonLangs(content) {
  const first = (content || "").replace(/\r/g, "").split("\n").find(l => l.trim()) || "";
  return splitLangs(first.split("#")[0]);
}

export const MIXED = "*";

/**
 * choice: ime jezika koji se vežba, MIXED (svaka rečenica na nasumičnom jeziku) ili ništa (prvi jezik).
 * U lekciji sa više jezika rečenica (i odgovori na pitanja) imaju verzije razdvojene sa |,
 * istim redom kao jezici u prvom redu: "Where is it?|Wo ist es?#Gde je?"
 */
export function parseLesson(content, choice) {
  const errors = [];
  const lines = (content || "").replace(/\r/g, "").split("\n")
    .map((l, i) => ({ text: normalizeText(l), no: i + 1 }))
    .filter(l => l.text !== "");

  if (!lines.length) return { errors: ["Lekcija je prazna."], meta: null, items: [] };

  const header = lines[0].text.split("#").map(normalizeText);
  if (header.length < 2 || !header[0] || !header[1]) {
    errors.push(`Red ${lines[0].no}: prvi red mora biti npr. „Engleski#Srpski#0“.`);
  }
  const langs = splitLangs(header[0]);
  if (!langs.length) langs.push(header[0] || "");
  const multi = langs.length > 1;
  const mixed = multi && choice === MIXED;
  const fixed = mixed ? 0 : Math.max(0, langs.indexOf(choice));
  const meta = {
    langs, multi, mixed,
    source: mixed ? langs.join(" + ") : langs[fixed],
    target: header[1] || "Srpski",
    random: (header[2] || "0") === "1",
  };
  meta.code = langCode(langs[fixed]);

  // Verzija polja za jezik k (polje bez | važi za sve jezike).
  const variant = (field, k) => {
    if (!multi) return field;
    const v = field.split("|").map(normalizeText);
    return v.length === 1 ? v[0] : (v[k] || "");
  };

  const items = [];
  for (const { text, no } of lines.slice(1)) {
    const kind = text.startsWith("*") ? "qa" : text.startsWith("$") ? "choice" : "dictation";
    const raw = text.split("#").map(normalizeText);
    while (raw.length && raw[raw.length - 1] === "") raw.pop();
    if (kind !== "dictation") raw[0] = raw[0].slice(1).trim();

    const err = msg => errors.push(`Red ${no}: ${msg}`);
    // Koji jezici postoje u ovom redu
    const sentenceVariants = multi ? raw[0].split("|").map(normalizeText) : [raw[0]];
    // Rečenica bez | pripada samo prvom jeziku.
    const available = langs.map((_, k) => k).filter(k => sentenceVariants[k]);
    if (multi && sentenceVariants.length > langs.length) { err(`ima ${sentenceVariants.length} verzije rečenice, a lekcija ${langs.length} jezika.`); continue; }
    let k = mixed ? available[Math.floor(Math.random() * available.length)] : fixed;
    if (k === undefined) k = fixed;
    if (multi && raw[0] && !available.includes(k)) continue; // rečenica nema verziju na izabranom jeziku

    const parts = raw.map((p, j) => (j === 1 ? p : variant(p, k)));
    // Pogrešni prevodi su na jeziku prevoda – ne dele se po jezicima.
    const hasFlags = parts.length >= 7 && parts.slice(2, 7).every(p => FLAG_RE.test(p));
    if (kind === "choice") for (let j = hasFlags ? 7 : 2; j < parts.length; j++) parts[j] = raw[j];
    const flags = hasFlags ? parts.slice(2, 7).map(f => f.toUpperCase() === "Y") : [true, true, true, true, true];
    const rest = (hasFlags ? parts.slice(7) : parts.slice(2)).filter(Boolean);

    if (!parts[0]) { err("nedostaje rečenica."); continue; }
    if (!parts[1]) { err("nedostaje prevod (format: Rečenica#Prevod)."); continue; }
    if ((parts[0].match(/@/g) || []).length % 2) { err("znak @ mora biti u paru (@reč@)."); continue; }

    if (kind === "dictation" && rest.length) {
      err(parts.length >= 7
        ? "kolone 3–7 moraju biti Y ili N."
        : `očekivano 2 ili 7 kolona, pronađeno ${parts.length}. Za ponuđene odgovore red počinje sa $ ili *.`);
      continue;
    }
    if (kind === "choice" && rest.length < 1) { err("izbor prevoda ($) mora imati bar jedan pogrešan prevod na kraju."); continue; }
    if (kind === "qa" && rest.length < 2) { err("pitanje (*) mora imati tačan odgovor i bar jedan pogrešan na kraju."); continue; }

    let choices = [], correct = "";
    if (kind === "choice") { correct = parts[1]; choices = shuffle([parts[1], ...rest]); }
    if (kind === "qa") { correct = rest[0]; choices = shuffle([...rest]); }

    const prefix = kind === "qa" ? "*" : kind === "choice" ? "$" : "";
    items.push({
      kind,
      lang: langs[k],
      code: langCode(langs[k]),
      // red na jednom jeziku – za ponavljanje grešaka
      line: prefix + [parts[0], parts[1], ...(hasFlags ? parts.slice(2, 7) : []), ...rest].join("#"),
      display: parts[0],
      text: stripMarkers(parts[0]),
      mask: answerMask(parts[0]),
      hasGap: parts[0].includes("@"),
      translation: parts[1],
      allow: { listen: flags[0], speak: flags[1], check: flags[2], answer: flags[3], translation: flags[4] },
      choices,
      correct,
    });
  }

  if (!errors.length && !items.length) {
    errors.push(multi && !mixed ? `Nijedna rečenica nema verziju na jeziku: ${langs[fixed]}.` : "Lekcija nema nijednu rečenicu.");
  }
  return errors.length ? { errors, meta: null, items: [] } : { errors: [], meta, items };
}

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Razdvaja lekciju na header i telo (za editor).
export function splitLesson(content) {
  const lines = (content || "").replace(/\r/g, "").split("\n");
  const first = lines.findIndex(l => l.trim() !== "");
  if (first < 0) return { source: "Engleski", target: "Srpski", random: false, body: "" };
  const h = lines[first].split("#").map(s => s.trim());
  return {
    source: h[0] || "Engleski",
    target: h[1] || "Srpski",
    random: h[2] === "1",
    body: lines.slice(first + 1).join("\n").replace(/^\n+|\n+$/g, ""),
  };
}

export function joinLesson({ source, target, random, body }) {
  return `${source}#${target}#${random ? 1 : 0}\n${(body || "").trim()}\n`;
}

export function lessonInfo(content) {
  const lines = (content || "").split(/\r?\n/).filter(l => l.trim());
  const h = (lines[0] || "").split("#");
  const langs = splitLangs(h[0]);
  return {
    source: langs.length > 1 ? langs.join(" + ") : (h[0] || "?").trim(),
    langs: langs.length ? langs : [(h[0] || "?").trim()],
    target: (h[1] || "?").trim(),
    count: Math.max(0, lines.length - 1),
  };
}
