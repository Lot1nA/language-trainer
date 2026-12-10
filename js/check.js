import { normalizeText, stripMarkers } from "./format.js";

export function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

const PUNCT_RE = /[.,!?;:…¿¡"«»()\[\]–—]/g;

function loose(s) {
  return normalizeText(s).toLowerCase().replace(PUNCT_RE, " ").replace(/-/g, " ").replace(/\s+/g, " ").trim();
}

export function speechKey(s) {
  return loose(s).replace(/'/g, " ").replace(/\s+/g, " ").trim();
}

// Najduži zajednički podniz – vraća parove indeksa [i, j].
function lcs(a, b, eq) {
  const n = a.length, m = b.length;
  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      dp[i][j] = eq(a[i], b[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const pairs = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (eq(a[i], b[j])) { pairs.push([i, j]); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
    else j++;
  }
  return pairs;
}

function charDiff(user, target) {
  const u = [...user], t = [...target];
  const pairs = lcs(u, t, (x, y) => x === y);
  // Potpuno druga reč: obeleži je celu umesto besmislenog poređenja slovo po slovo.
  if (pairs.length / Math.max(u.length, t.length) < 0.5) return `<span class="bad-char">${esc(user)}</span>`;
  let html = "", ui = 0, ti = 0;
  for (const [pi, pj] of [...pairs, [u.length, t.length]]) {
    const missing = pj - ti;
    let k = 0;
    for (; ui < pi; ui++, k++) html += `<span class="bad-char">${esc(u[ui])}</span>`;
    if (missing > k) html += `<span class="ins-mark" aria-label="nedostaje slovo"></span>`;
    if (pi < u.length) html += esc(u[pi]);
    ui = pi + 1; ti = pj + 1;
  }
  return html;
}

// Poredi reči; vraća HTML u kom su korisnikove greške obeležene, a da se ne otkriva tačan odgovor.
export function diffHtml(userText, targetText, eqWord = (a, b) => a === b) {
  const u = userText.split(" ").filter(Boolean);
  const t = targetText.split(" ").filter(Boolean);
  const pairs = lcs(u, t, eqWord);
  const out = [];
  let ui = 0, ti = 0;
  for (const [pi, pj] of [...pairs, [u.length, t.length]]) {
    const us = u.slice(ui, pi), ts = t.slice(ti, pj);
    const n = Math.max(us.length, ts.length);
    for (let k = 0; k < n; k++) {
      if (k < us.length && k < ts.length) out.push(`<span class="tok tok-bad">${charDiff(us[k], ts[k])}</span>`);
      else if (k < us.length) out.push(`<span class="tok tok-extra" title="Višak">${esc(us[k])}</span>`);
      else out.push(`<span class="tok tok-missing" title="Nedostaje reč">${"_".repeat(Math.min(ts[k].length, 8))}</span>`);
    }
    if (pi < u.length) out.push(`<span class="tok">${esc(u[pi])}</span>`);
    ui = pi + 1; ti = pj + 1;
  }
  return out.join(" ");
}

// Rezultat: { status: "ok" | "punct" | "wrong" | "empty", html, normalized }
export function checkTyping(typed, display, { strict = true } = {}) {
  const user = normalizeText(typed);
  const target = stripMarkers(display);
  if (!user) return { status: "empty", html: "", normalized: user };

  if (!strict) {
    if (loose(user) === loose(target)) return { status: "ok", html: "", normalized: user };
    const eq = (a, b) => loose(a) === loose(b);
    return { status: "wrong", html: diffHtml(user, target, eq), normalized: user };
  }

  if (user === target) return { status: "ok", html: "", normalized: user };

  const finalPunct = target.match(/[.!?…]$/);
  if (finalPunct && !/[.!?…;:,]$/.test(user) && user + finalPunct[0] === target) {
    return {
      status: "punct",
      html: `${esc(user)}<span class="missing-punct">${esc(finalPunct[0])}</span>`,
      normalized: user,
    };
  }
  return { status: "wrong", html: diffHtml(user, target), normalized: user };
}

// alternatives = niz transkripata koje je vratio prepoznavač govora
export function checkSpeech(alternatives, display) {
  const target = stripMarkers(display);
  const key = speechKey(target);
  const hit = alternatives.find(a => speechKey(a) === key);
  if (hit) {
    const raw = normalizeText(hit);
    return { ok: true, heard: raw, html: esc(raw), target };
  }
  const heard = normalizeText(alternatives[0] || "");
  const eq = (a, b) => speechKey(a) === speechKey(b);
  return { ok: false, heard, html: diffHtml(heard, target, eq) };
}
