// Uređivanje praznina u rečenici: "Where is the @$s$tation@?"
//   @...@  = reč koja se ne čuje (pištanje) i koju korisnik pogađa
//   $...$  = unutar praznine, slova koja se ipak vide u rešenju

const EDGE = /^([^\p{L}\p{N}@$]*)(.*?)([^\p{L}\p{N}@$]*)$/u;

/** Deli rečenicu na reči; razmaci unutar @...@ ne dele reč. */
function splitWords(sentence) {
  const out = [];
  let cur = "", inGap = false;
  for (const ch of sentence || "") {
    if (ch === "@") inGap = !inGap;
    if (ch === " " && !inGap) { if (cur) out.push(cur); cur = ""; continue; }
    cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}

/**
 * Rečenica → [{ pre, letters: [...], post, gap, shown: Set<indeks slova> }]
 * letters su znakovi reči bez oznaka; shown važi samo za praznine.
 */
export function parseGaps(sentence) {
  return splitWords(sentence).map(tok => {
    const [, pre, inner, post] = tok.match(EDGE) || [, "", tok, ""];
    const gap = inner.length > 1 && inner.startsWith("@") && inner.endsWith("@");
    const body = gap ? inner.slice(1, -1) : inner.replace(/[@$]/g, "");
    const letters = [], shown = new Set();
    let visible = false;
    for (const ch of body) {
      if (gap && ch === "$") { visible = !visible; continue; }
      if (visible) shown.add(letters.length);
      letters.push(ch);
    }
    return { pre, letters, post, gap, shown };
  });
}

/** Da li se reč može sakriti (ima bar jedno slovo ili cifru). */
export const canGap = w => w.letters.some(ch => /[\p{L}\p{N}]/u.test(ch));

export function serializeGaps(words) {
  return words.map(w => {
    if (!w.gap) return w.pre + w.letters.join("") + w.post;
    let s = "", visible = false;
    w.letters.forEach((ch, i) => {
      const want = w.shown.has(i) && ch !== " ";
      if (want !== visible && ch !== " ") { s += "$"; visible = want; }
      s += ch;
    });
    if (visible) s += "$";
    return `${w.pre}@${s}@${w.post}`;
  }).join(" ");
}

/** Kako će rešenje izgledati u vežbi: sakrivena slova kao • */
export function maskPreview(words) {
  return words.map(w => w.pre + (w.gap
    ? w.letters.map((ch, i) => (w.shown.has(i) || ch === " " ? ch : "•")).join("")
    : w.letters.join("")) + w.post).join(" ");
}
