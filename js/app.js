import { parseLesson, splitLesson, joinLesson, lessonInfo, lessonLangs, splitLangs, langShort, LANGS, MIXED, shuffle, normalizeText, langCode } from "./format.js";
import { checkTyping, checkSpeech, esc } from "./check.js";
import { playSentence, stopAudio, listen, stopListening, sttSupported, ttsSupported, voicesFor, unlockAudio } from "./audio.js";
import * as store from "./store.js";
import { BUILTIN } from "./builtin.js";
import { generateLesson, availableCount, addGap } from "./generator.js";
import { GEN_LANGS, TOPICS, LEVELS } from "./bank.js";
import * as review from "./review.js";
import { aiEnabled, aiGenerate, aiLangsOf, AI_LANGS, AI_MAX_LANGS, AI_LEVELS, AI_TOPIC_IDEAS } from "./ai.js";
import { parseGaps, serializeGaps, maskPreview, canGap } from "./gaps.js";

// ====================================================================
// Pomoćne funkcije
// ====================================================================
const $ = (s, r = document) => r.querySelector(s);
const view = $("#view");
let settings = store.getSettings();

const ICONS = {
  volume: '<path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/>',
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  lang: '<path d="m5 8 6 6M4 14l6-6 2-3M2 5h12M7 2h1M22 22l-5-10-5 10M14 18h6"/>',
  left: '<path d="M15 18l-6-6 6-6"/>',
  right: '<path d="M9 18l6-6-6-6"/>',
  back: '<path d="M19 12H5M12 19l-7-7 7-7"/>',
  sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
  more: '<circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/><circle cx="5" cy="12" r="1.2"/>',
  trash: '<path d="M3 6h18M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  sparkles: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  refresh: '<path d="M23 4v6h-6"/><path d="M20.5 15a9 9 0 1 1-2.1-9.4L23 10"/>',
  play: '<path d="M7 4v16l13-8z"/>',
  skip: '<path d="M5 4l10 8-10 8zM19 5v14"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  book: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
};
const icon = (n, cls = "") => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;

let toastTimer;
function toast(msg, kind = "") {
  const el = $("#toast");
  el.textContent = msg;
  el.className = `show ${kind}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.className = ""), 2800);
}

function go(hash, replace = false) {
  if (location.hash === hash) return route();
  if (replace) { history.replaceState(null, "", hash); route(); }
  else location.hash = hash;
}

function plural(n, one, few, many) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}
const sentencesLabel = n => `${n} ${plural(n, "rečenica", "rečenice", "rečenica")}`;

function applyTheme() {
  if (settings.theme === "auto") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = settings.theme;
}
applyTheme();

function updateSettings(patch) {
  settings = { ...settings, ...patch };
  store.saveSettings(settings);
  applyTheme();
}

// ---------- Dijalozi ----------
// Ne oslanjamo se na "close" događaj (neki browseri ga ne šalju pouzdano) –
// svaki dijalog ima svoj callback koji se poziva tačno jednom.
const dlg = $("#dlg");
let dlgCallback = null;
function openDialog(html, onDone) {
  if (dlg.open) closeDialog(null);
  dlg.innerHTML = html;
  dlgCallback = onDone || null;
  dlg.onclick = e => {
    if (e.target === dlg) return closeDialog(null); // klik na pozadinu
    const btn = e.target.closest("[data-dlg]");
    if (btn) { e.preventDefault(); closeDialog(btn.dataset.dlg || null); }
  };
  dlg.oncancel = e => { e.preventDefault(); closeDialog(null); }; // taster Esc
  dlg.onsubmit = e => e.preventDefault();
  dlg.showModal();
}
function closeDialog(value) {
  const cb = dlgCallback;
  dlgCallback = null;
  if (dlg.open) dlg.close();
  cb?.(value);
}

function confirmDialog({ title, text, ok = "U redu", danger = false }) {
  return new Promise(resolve => {
    openDialog(`
      <div class="dlg-body">
        <h2 id="dlgTitle">${esc(title)}</h2>
        ${text ? `<p class="muted">${esc(text)}</p>` : ""}
        <div class="dlg-actions">
          <button type="button" class="btn btn-ghost" data-dlg="cancel">Otkaži</button>
          <button type="button" class="btn ${danger ? "btn-danger" : "btn-primary"}" data-dlg="ok">${esc(ok)}</button>
        </div>
      </div>`, v => resolve(v === "ok"));
  });
}

function actionSheet(title, actions) {
  return new Promise(resolve => {
    openDialog(`
      <div class="dlg-body sheet">
        <h2 id="dlgTitle">${esc(title)}</h2>
        <div class="sheet-list">
          ${actions.map(a => `<button type="button" class="sheet-item ${a.danger ? "danger" : ""}" data-dlg="${a.act}">${icon(a.icon)}<span>${esc(a.label)}</span></button>`).join("")}
        </div>
        <button type="button" class="btn btn-ghost btn-block" data-dlg="">Zatvori</button>
      </div>`, v => resolve(v));
  });
}

function errorsDialog(title, errors) {
  openDialog(`
    <div class="dlg-body">
      <h2 id="dlgTitle">${esc(title)}</h2>
      <ul class="error-list">${errors.map(e => `<li>${esc(e)}</li>`).join("")}</ul>
      <div class="dlg-actions"><button type="button" class="btn btn-primary" data-dlg="ok">U redu</button></div>
    </div>`);
}

// ====================================================================
// Lekcije – izvor podataka
// ====================================================================
function allLessons() {
  return [
    ...store.getLessons().map(l => ({ ...l, builtin: false })),
    ...BUILTIN.map(l => ({ ...l, builtin: true })),
  ];
}
function findLesson(id) { return allLessons().find(l => l.id === id) || null; }

function downloadText(filename, text) {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
const fileSafe = s => s.replace(/[\\/:*?"<>|]+/g, "_").trim() || "lekcija";

// ---------- Deljenje lekcije linkom ----------
function b64url(bytes) {
  let s = "";
  bytes.forEach(b => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function unb64url(str) {
  const s = atob(str.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, c => c.charCodeAt(0));
}
async function streamBytes(bytes, transform) {
  const stream = new Blob([bytes]).stream().pipeThrough(transform);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
async function encodeShare(name, content) {
  const raw = new TextEncoder().encode(JSON.stringify({ n: name, c: content }));
  if ("CompressionStream" in window) {
    try { return "z" + b64url(await streamBytes(raw, new CompressionStream("deflate-raw"))); } catch {}
  }
  return "p" + b64url(raw);
}
async function decodeShare(code) {
  const bytes = unb64url(code.slice(1));
  const raw = code[0] === "z" ? await streamBytes(bytes, new DecompressionStream("deflate-raw")) : bytes;
  const obj = JSON.parse(new TextDecoder().decode(raw));
  return { name: String(obj.n || "Podeljena lekcija"), content: String(obj.c || "") };
}

async function shareLesson(lesson) {
  const code = await encodeShare(lesson.name, lesson.content);
  const url = `${location.origin}${location.pathname}#/l/${code}`;
  if (navigator.share && matchMedia("(pointer: coarse)").matches) {
    try { await navigator.share({ title: lesson.name, text: `Vežbaj lekciju „${lesson.name}“`, url }); return; }
    catch (e) { if (e.name === "AbortError") return; }
  }
  try { await navigator.clipboard.writeText(url); toast("Link je kopiran – pošalji ga nekome!", "ok"); }
  catch { prompt("Kopiraj link:", url); }
}

// ====================================================================
// Ruter
// ====================================================================
const routes = [
  [/^#?\/?$/, "lessons", renderLessons],
  [/^#\/generator$/, "generator", renderGenerator],
  [/^#\/istorija$/, "history", renderHistory],
  [/^#\/uredi\/(.+)$/, "editor", renderEditor],
  [/^#\/vezba$/, "player", renderPlayer],
  [/^#\/rezultat$/, "results", renderResults],
  [/^#\/l\/(.+)$/, "shared", renderShared],
];

function route() {
  stopAudio();
  stopListening();
  if (dlg.open) closeDialog(null);
  const hash = location.hash || "#/";
  const match = routes.find(([re]) => re.test(hash)) || routes[0];
  const [re, name, fn] = match;
  document.body.dataset.view = name;
  document.querySelectorAll("[data-nav]").forEach(a => {
    const active = a.dataset.nav === name;
    a.classList.toggle("active", active);
    if (active) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  });
  window.scrollTo(0, 0);
  fn(...(hash.match(re) || []).slice(1));
}
window.addEventListener("hashchange", route);
const currentRoute = () => document.body.dataset.view;

// Centralno rukovanje klikovima preko data-act atributa.
const actions = {};
document.addEventListener("click", e => {
  const el = e.target.closest("[data-act]");
  if (!el || el.disabled || dlg.contains(el)) return;
  const fn = actions[el.dataset.act];
  if (fn) { e.preventDefault(); fn(el, e); }
});

// ====================================================================
// Ekran: Lekcije
// ====================================================================
let langFilter = "all";

function lessonCard(l) {
  const info = lessonInfo(l.content);
  return `
    <article class="lesson-card">
      <div class="lc-lang ${info.langs.length > 1 ? "multi" : ""}" aria-hidden="true">${esc(info.langs.length > 2 ? `${info.langs.length} jez.` : info.langs.map(langShort).join("+"))}</div>
      <div class="lc-body">
        <h3 class="lc-title">${esc(l.name)}</h3>
        <p class="lc-meta">${esc(info.source)} → ${esc(info.target)} · ${sentencesLabel(info.count)}</p>
      </div>
      <div class="lc-actions">
        <button class="btn btn-primary btn-sm" data-act="start" data-id="${esc(l.id)}">${icon("play")}<span>Vežbaj</span></button>
        <button class="icon-btn" data-act="lessonMenu" data-id="${esc(l.id)}" aria-label="Još opcija za ${esc(l.name)}">${icon("more")}</button>
      </div>
    </article>`;
}

function renderLessons() {
  const lessons = allLessons();
  const langs = [...new Set(lessons.flatMap(l => lessonInfo(l.content).langs))];
  if (langFilter !== "all" && !langs.includes(langFilter)) langFilter = "all";
  const visible = lessons.filter(l => langFilter === "all" || lessonInfo(l.content).langs.includes(langFilter));
  const mine = visible.filter(l => !l.builtin);
  const builtin = visible.filter(l => l.builtin);
  const resume = session && !session.finished ? session : null;
  const rv = review.reviewStats();

  view.innerHTML = `
    <div class="page">
      ${reviewCard(rv)}
      ${resume ? `
        <button class="resume-card" data-act="resume">
          <span>${icon("play")}</span>
          <span><b>Nastavi vežbu</b><small>${esc(resume.title)} · ${solvedCount()} / ${resume.items.length}</small></span>
          ${icon("right")}
        </button>` : ""}

      <section class="hero">
        <div>
          <h1>Uči jezik slušanjem, govorom i pisanjem</h1>
          <p class="muted">Poslušaj rečenicu, izgovori je i ukucaj. Nemaš lekciju? Generiši je za par sekundi.</p>
        </div>
        <div class="hero-actions">
          <a class="btn btn-primary" href="#/generator">${icon("sparkles")}<span>Generiši lekciju</span></a>
          <button class="btn btn-ghost" data-act="newLesson">${icon("plus")}<span>Nova lekcija</span></button>
          <button class="btn btn-ghost" data-act="import">${icon("upload")}<span>Uvezi .txt</span></button>
        </div>
      </section>

      ${langs.length > 1 ? `
        <div class="chips" role="group" aria-label="Filter po jeziku">
          <button class="chip ${langFilter === "all" ? "on" : ""}" data-act="langFilter" data-lang="all">Svi jezici</button>
          ${langs.map(lg => `<button class="chip ${langFilter === lg ? "on" : ""}" data-act="langFilter" data-lang="${esc(lg)}">${esc(lg)}</button>`).join("")}
        </div>` : ""}

      <section>
        <h2 class="section-title">Moje lekcije</h2>
        ${mine.length
          ? `<div class="lesson-grid">${mine.map(lessonCard).join("")}</div>`
          : `<div class="empty">${langFilter === "all"
              ? "Još nemaš svojih lekcija. Generiši ih, napravi novu ili otvori link koji ti je neko poslao."
              : "Nema tvojih lekcija za ovaj jezik."}</div>`}
      </section>

      ${builtin.length ? `
        <section>
          <h2 class="section-title">Ugrađene lekcije</h2>
          <div class="lesson-grid">${builtin.map(lessonCard).join("")}</div>
        </section>` : ""}
    </div>`;
}

actions.langFilter = el => { langFilter = el.dataset.lang; renderLessons(); };
actions.resume = () => go("#/vezba");

function reviewCard(rv) {
  if (rv.due) {
    return `
      <section class="review-card due">
        <div class="rc-head">
          <span class="rc-icon">${icon("refresh")}</span>
          <div><b>Za ponavljanje danas: ${rv.due} ${plural(rv.due, "rečenica", "rečenice", "rečenica")}</b>
          <small>Rečenice u kojima si grešio. Svaka tačna vraća se sve ređe, dok je ne savladaš.</small></div>
        </div>
        <div class="rc-actions">
          ${rv.byLang.map(l => `<button class="btn btn-primary" data-act="startReview" data-lang="${esc(l.source)}">${icon("play")}<span>${esc(l.source)} · ${Math.min(l.count, review.SESSION_LIMIT)}</span></button>`).join("")}
        </div>
      </section>`;
  }
  if (rv.total) {
    return `
      <section class="review-card">
        <div class="rc-head">
          <span class="rc-icon">${icon("check")}</span>
          <div><b>Ponavljanje je završeno za danas</b>
          <small>Sledeće: ${review.whenLabel(rv.nextDue)} (${rv.nextCount} ${plural(rv.nextCount, "rečenica", "rečenice", "rečenica")}) · u ponavljanju ukupno ${rv.total}${rv.mastered ? ` · savladano ${rv.mastered}` : ""}</small></div>
        </div>
      </section>`;
  }
  return "";
}

actions.startReview = el => {
  const lesson = review.buildReviewLesson(el.dataset.lang);
  if (!lesson) return toast("Nema rečenica za ponavljanje.");
  startSession({ title: lesson.title, content: lesson.content, isReview: true });
};
actions.newLesson = () => { editorDraft = null; go("#/uredi/novo"); };
actions.import = () => $("#fileInput").click();

$("#fileInput").addEventListener("change", e => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const content = String(reader.result).replace(/^﻿/, "");
    const parsed = parseLesson(content);
    if (parsed.errors.length) return errorsDialog("Fajl ima greške", parsed.errors);
    const name = file.name.replace(/\.txt$/i, "").replace(/_/g, " ");
    store.saveLesson({ name, content });
    toast(`Lekcija „${name}“ je uvezena.`, "ok");
    if (document.body.dataset.view === "lessons") renderLessons(); else go("#/");
  };
  reader.readAsText(file, "utf-8");
});

actions.start = el => {
  const l = findLesson(el.dataset.id);
  if (l) startSession({ title: l.name, content: l.content, lessonId: l.id });
};

actions.lessonMenu = async el => {
  const l = findLesson(el.dataset.id);
  if (!l) return;
  const items = l.builtin
    ? [
        { act: "copy", label: "Kopiraj u moje i izmeni", icon: "copy" },
        { act: "share", label: "Podeli link", icon: "share" },
        { act: "export", label: "Preuzmi kao .txt", icon: "download" },
      ]
    : [
        { act: "edit", label: "Izmeni", icon: "edit" },
        { act: "share", label: "Podeli link", icon: "share" },
        { act: "export", label: "Preuzmi kao .txt", icon: "download" },
        { act: "copy", label: "Napravi kopiju", icon: "copy" },
        { act: "delete", label: "Obriši", icon: "trash", danger: true },
      ];
  const act = await actionSheet(l.name, items);
  if (act === "edit") go(`#/uredi/${encodeURIComponent(l.id)}`);
  if (act === "share") shareLesson(l);
  if (act === "export") downloadText(`${fileSafe(l.name)}.txt`, l.content);
  if (act === "copy") {
    const id = store.saveLesson({ name: `${l.name} (kopija)`, content: l.content });
    go(`#/uredi/${encodeURIComponent(id)}`);
  }
  if (act === "delete") {
    const ok = await confirmDialog({ title: "Obrisati lekciju?", text: `„${l.name}“ će biti trajno obrisana sa ovog uređaja.`, ok: "Obriši", danger: true });
    if (ok) { store.deleteLesson(l.id); toast("Lekcija je obrisana."); renderLessons(); }
  }
};

// ====================================================================
// Ekran: Generator
// ====================================================================
let genOpts = {
  lang: "en", topics: Object.keys(TOPICS), level: "A1", easier: false, count: 10,
  gaps: true, choice: true, qa: true, random: true,
  source: "bank", aiLang: "Engleski", aiLevel: "B1", aiTopic: "",
  ...(settings.gen || {}),
};
let genResult = null;
let genBusy = false;
let genError = "";

function renderGenerator() {
  if (!aiEnabled()) genOpts.source = "bank";
  if (genOpts.source === "ai") return renderAiGenerator();
  if (!LEVELS[genOpts.level]) genOpts.level = "A1";
  genOpts.levels = selectedLevels();
  const avail = Math.max(5, availableCount(genOpts.topics, genOpts.levels));
  const allTopics = genOpts.topics.length === Object.keys(TOPICS).length;
  view.innerHTML = `
    <div class="page narrow">
      <h1 class="page-title">${icon("sparkles")} Generiši lekciju</h1>
      ${sourceSwitch()}
      <p class="muted">Izaberi jezik i teme, a aplikacija sastavlja vežbu od proverenih rečenica sa prevodom na srpski. Svaki put dobijaš drugačiji raspored, praznine i ponuđene odgovore.</p>

      <div class="panel form">
        <fieldset>
          <legend>Jezici koje učiš</legend>
          <div class="chips langs">
            ${GEN_LANGS.map(l => {
              const k = genLangs().indexOf(l.key);
              return `<button type="button" class="chip ${k >= 0 ? "on" : ""}" data-act="genLang" data-lang="${l.key}" aria-pressed="${k >= 0}">${k >= 0 && genLangs().length > 1 ? `<span class="ord">${k + 1}</span>` : ""}${esc(l.name)}</button>`;
            }).join("")}
          </div>
          <p class="hint muted">${genLangs().length > 1 ? "Iste rečenice dobijaš na svim izabranim jezicima – pre vežbe biraš na kom vežbaš (ili mešano)." : "Možeš izabrati i više jezika – dobićeš iste rečenice na svakom."}</p>
        </fieldset>

        <fieldset>
          <legend>Nivo težine</legend>
          <div class="chips levels">
            ${Object.entries(LEVELS).map(([k, v]) => {
              const on = genOpts.level === k;
              const [code, label] = v.split(" – ");
              return `<button type="button" class="chip level ${on ? "on" : ""}" data-act="genLevel" data-level="${k}" aria-pressed="${on}"><b>${code}</b><span>${esc(label)}</span></button>`;
            }).join("")}
          </div>
          <p class="hint muted">${esc(LEVEL_HINT[genOpts.level])}</p>
          ${genOpts.level !== "A1" ? `<label class="switch"><input type="checkbox" data-gen="easier" ${genOpts.easier ? "checked" : ""}/><span></span>Ubaci i rečenice sa lakših nivoa (ponavljanje)</label>` : ""}
        </fieldset>

        <fieldset>
          <legend>Teme</legend>
          <div class="chips">
            <button type="button" class="chip ${allTopics ? "on" : ""}" data-act="genTopic" data-topic="*" aria-pressed="${allTopics}">Sve teme</button>
            ${Object.entries(TOPICS).map(([k, v]) => {
              const on = !allTopics && genOpts.topics.includes(k);
              return `<button type="button" class="chip ${on ? "on" : ""}" data-act="genTopic" data-topic="${k}" aria-pressed="${on}">${esc(v)}</button>`;
            }).join("")}
          </div>
        </fieldset>

        <fieldset>
          <legend>Broj rečenica: <output id="countOut">${Math.min(genOpts.count, avail)}</output></legend>
          <input type="range" id="genCount" min="3" max="${Math.max(3, Math.min(20, avail))}" step="1" value="${Math.min(genOpts.count, avail)}" aria-label="Broj rečenica" />
        </fieldset>

        <fieldset>
          <legend>Vrste vežbi</legend>
          <label class="switch"><input type="checkbox" data-gen="gaps" ${genOpts.gaps ? "checked" : ""}/><span></span>Praznine – jedna reč se čuje kao pištanje, pogađaš je iz prevoda</label>
          <label class="switch"><input type="checkbox" data-gen="choice" ${genOpts.choice ? "checked" : ""}/><span></span>Izbor tačnog prevoda</label>
          <label class="switch"><input type="checkbox" data-gen="qa" ${genOpts.qa ? "checked" : ""}/><span></span>Pitanja sa ponuđenim odgovorima</label>
          <label class="switch"><input type="checkbox" data-gen="random" ${genOpts.random ? "checked" : ""}/><span></span>Nasumičan redosled</label>
        </fieldset>

        <button class="btn btn-primary btn-lg btn-block" data-act="generate">${icon("sparkles")}<span>Generiši</span></button>
      </div>

      <div id="genPreview"></div>
    </div>`;

  const range = $("#genCount");
  range.addEventListener("input", () => {
    genOpts.count = +range.value;
    $("#countOut").textContent = range.value;
    saveGenOpts();
  });
  view.querySelectorAll("[data-gen]").forEach(cb => cb.addEventListener("change", () => {
    genOpts[cb.dataset.gen] = cb.checked;
    saveGenOpts();
    if (cb.dataset.gen === "easier") { genResult = null; renderGenerator(); }
  }));
  if (genResult) renderGenPreview();
}

function saveGenOpts() { updateSettings({ gen: genOpts }); }

function sourceSwitch() {
  if (!aiEnabled()) return "";
  const ai = genOpts.source === "ai";
  return `
    <div class="segmented" role="group" aria-label="Izvor rečenica">
      <button type="button" class="${ai ? "" : "on"}" data-act="genSource" data-source="bank" aria-pressed="${!ai}">${icon("book")}<span>Banka rečenica</span></button>
      <button type="button" class="${ai ? "on" : ""}" data-act="genSource" data-source="ai" aria-pressed="${ai}">${icon("sparkles")}<span>AI (Gemini)</span></button>
    </div>`;
}
actions.genSource = el => {
  genOpts.source = el.dataset.source;
  genResult = null; genError = "";
  saveGenOpts();
  renderGenerator();
};

function renderAiGenerator() {
  if (!AI_LEVELS[genOpts.aiLevel]) genOpts.aiLevel = "B1";
  if (!AI_LANGS.includes(genOpts.aiLang)) genOpts.aiLang = "Engleski";
  const count = Math.min(Math.max(genOpts.count, 3), 15);
  view.innerHTML = `
    <div class="page narrow">
      <h1 class="page-title">${icon("sparkles")} Generiši lekciju</h1>
      ${sourceSwitch()}
      <p class="muted">AI piše potpuno nove rečenice na temu koju zadaš – bilo koju. Generisanje traje nekoliko sekundi.</p>

      <div class="panel form">
        <fieldset>
          <legend>Jezici koje učiš</legend>
          <div class="chips langs">
            ${AI_LANGS.map(l => {
              const sel = aiLangsOf({ langs: genOpts.aiLangs, lang: genOpts.aiLang }), k = sel.indexOf(l);
              return `<button type="button" class="chip ${k >= 0 ? "on" : ""}" data-act="aiLang" data-lang="${esc(l)}" aria-pressed="${k >= 0}">${k >= 0 && sel.length > 1 ? `<span class="ord">${k + 1}</span>` : ""}${esc(l)}</button>`;
            }).join("")}
          </div>
          <p class="hint muted">Možeš izabrati do ${AI_MAX_LANGS} jezika – AI piše iste rečenice na svakom, a pre vežbe biraš jezik ili mešano.</p>
        </fieldset>

        <fieldset>
          <legend>Nivo težine</legend>
          <div class="chips levels six">
            ${Object.entries(AI_LEVELS).map(([k, v]) => {
              const on = genOpts.aiLevel === k;
              const [code, label] = v.split(" – ");
              return `<button type="button" class="chip level ${on ? "on" : ""}" data-act="aiLevel" data-level="${k}" aria-pressed="${on}"><b>${code}</b><span>${esc(label)}</span></button>`;
            }).join("")}
          </div>
        </fieldset>

        <fieldset>
          <legend>Tema</legend>
          <input type="text" id="aiTopic" maxlength="100" placeholder="npr. Kod lekara, Razgovor za posao…" value="${esc(genOpts.aiTopic || "")}" autocomplete="off" />
          <div class="chips ideas">
            ${AI_TOPIC_IDEAS.map(t => `<button type="button" class="chip" data-act="aiIdea" data-topic="${esc(t)}">${esc(t)}</button>`).join("")}
          </div>
          <p class="hint muted">Prazno = mešovite svakodnevne situacije.</p>
        </fieldset>

        <fieldset>
          <legend>Broj rečenica: <output id="countOut">${count}</output></legend>
          <input type="range" id="genCount" min="3" max="15" step="1" value="${count}" aria-label="Broj rečenica" />
        </fieldset>

        <fieldset>
          <legend>Vrste vežbi</legend>
          <label class="switch"><input type="checkbox" data-gen="gaps" ${genOpts.gaps ? "checked" : ""}/><span></span>Praznine – jedna reč se čuje kao pištanje, pogađaš je iz prevoda</label>
          <label class="switch"><input type="checkbox" data-gen="choice" ${genOpts.choice ? "checked" : ""}/><span></span>Izbor tačnog prevoda</label>
          <label class="switch"><input type="checkbox" data-gen="qa" ${genOpts.qa ? "checked" : ""}/><span></span>Pitanja sa ponuđenim odgovorima</label>
          <label class="switch"><input type="checkbox" data-gen="random" ${genOpts.random ? "checked" : ""}/><span></span>Nasumičan redosled</label>
        </fieldset>

        <button class="btn btn-primary btn-lg btn-block" data-act="generate" ${genBusy ? "disabled" : ""}>${genBusy ? `<span class="spinner" aria-hidden="true"></span><span>AI piše rečenice…</span>` : `${icon("sparkles")}<span>Generiši sa AI</span>`}</button>
        <p class="hint muted ai-note">Rečenice piše Google Gemini (besplatna verzija): tema koju upišeš šalje se Google-u i može se koristiti za unapređenje njihovih modela. AI ponekad pogreši u prevodu – ako nešto ne zvuči dobro, lekciju možeš da izmeniš.</p>
      </div>

      <div id="genPreview">${genError ? `
        <div class="notice ai-error">${esc(genError)}
          <div class="btn-row"><button class="btn btn-ghost btn-sm" data-act="generate">${icon("refresh")}<span>Probaj ponovo</span></button>
          <button class="btn btn-ghost btn-sm" data-act="genSource" data-source="bank">${icon("book")}<span>Koristi banku rečenica</span></button></div>
        </div>` : ""}</div>
    </div>`;

  const range = $("#genCount");
  range.addEventListener("input", () => { genOpts.count = +range.value; $("#countOut").textContent = range.value; saveGenOpts(); });
  $("#aiTopic").addEventListener("input", e => { genOpts.aiTopic = e.target.value; saveGenOpts(); });
  view.querySelectorAll("[data-gen]").forEach(cb => cb.addEventListener("change", () => { genOpts[cb.dataset.gen] = cb.checked; saveGenOpts(); }));
  if (genResult) renderGenPreview();
}
actions.aiLang = el => {
  const l = el.dataset.lang, cur = aiLangsOf({ langs: genOpts.aiLangs, lang: genOpts.aiLang });
  if (cur.includes(l)) {
    if (cur.length === 1) return toast("Izaberi bar jedan jezik.");
    genOpts.aiLangs = cur.filter(x => x !== l);
  } else {
    if (cur.length >= AI_MAX_LANGS) return toast(`AI može najviše ${AI_MAX_LANGS} jezika odjednom.`);
    genOpts.aiLangs = [...cur, l];
  }
  genOpts.aiLang = genOpts.aiLangs[0];
  genResult = null; saveGenOpts(); renderGenerator();
};
actions.aiLevel = el => { genOpts.aiLevel = el.dataset.level; genResult = null; saveGenOpts(); renderGenerator(); };
actions.aiIdea = el => { genOpts.aiTopic = el.dataset.topic; saveGenOpts(); const inp = $("#aiTopic"); if (inp) inp.value = el.dataset.topic; };

function aiOpts() {
  return {
    lang: genOpts.aiLang, langs: aiLangsOf({ langs: genOpts.aiLangs, lang: genOpts.aiLang }), level: genOpts.aiLevel, topic: genOpts.aiTopic || "",
    count: Math.min(Math.max(genOpts.count, 3), 15),
    gaps: genOpts.gaps, choice: genOpts.choice, qa: genOpts.qa, random: genOpts.random,
  };
}
async function runAiGenerate() {
  if (genBusy) return null;
  genBusy = true; genError = ""; genResult = null;
  if (currentRoute() === "generator") renderGenerator();
  try {
    return await aiGenerate(aiOpts());
  } catch (e) {
    genError = e.message || "AI generisanje nije uspelo.";
    return null;
  } finally {
    genBusy = false;
  }
}

function genLangs() {
  const valid = (genOpts.langs || []).filter(k => GEN_LANGS.some(l => l.key === k));
  return valid.length ? valid : [genOpts.lang || "en"];
}
actions.genLang = el => {
  const k = el.dataset.lang, cur = genLangs();
  if (cur.includes(k)) {
    if (cur.length === 1) return toast("Izaberi bar jedan jezik.");
    genOpts.langs = cur.filter(x => x !== k);
  } else genOpts.langs = [...cur, k];
  genOpts.lang = genOpts.langs[0];
  genResult = null; saveGenOpts(); renderGenerator();
};
const LEVEL_HINT = {
  A1: "Kratke, jednostavne rečenice: pozdravi, brojevi, osnovne potrebe.",
  A2: "Svakodnevne situacije: kupovina, putovanje, opisivanje navika.",
  B1: "Prošlo vreme, planovi i uslovi („ako…“), duže rečenice. Ponekad i dve praznine.",
  B2: "Složene rečenice, kondicional („da sam znao…“), mišljenja. Često dve praznine.",
};
actions.genLevel = el => {
  genOpts.level = el.dataset.level;
  genResult = null;
  saveGenOpts();
  renderGenerator();
};
function selectedLevels() {
  const all = Object.keys(LEVELS);
  const idx = Math.max(0, all.indexOf(genOpts.level));
  return genOpts.easier ? all.slice(0, idx + 1) : [all[idx]];
}
actions.genTopic = el => {
  const t = el.dataset.topic;
  const all = Object.keys(TOPICS);
  const isAll = genOpts.topics.length === all.length;
  if (t === "*") genOpts.topics = all;
  else if (isAll) genOpts.topics = [t];
  else if (genOpts.topics.includes(t)) genOpts.topics = genOpts.topics.filter(x => x !== t);
  else genOpts.topics = [...genOpts.topics, t];
  if (!genOpts.topics.length) genOpts.topics = all;
  saveGenOpts();
  renderGenerator();
};
actions.generate = async () => {
  if (genOpts.source === "ai" && aiEnabled()) {
    const r = await runAiGenerate();
    genResult = r;
    if (currentRoute() !== "generator") return;
    renderGenerator();
    $("#genPreview")?.scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }
  genResult = generateLesson({ ...genOpts, langs: genLangs() });
  renderGenPreview();
  $("#genPreview").scrollIntoView({ behavior: "smooth", block: "start" });
};

const KIND_LABEL = { dictation: "Diktat", choice: "Izbor prevoda", qa: "Pitanje" };

// Opcije po rečenici (kolone 3–7 u formatu lekcije)
const ROW_FLAGS = [
  { key: "listen", label: "Slušanje" },
  { key: "speak", label: "Govor" },
  { key: "check", label: "Kucanje" },
  { key: "answer", label: "Rešenje" },
  { key: "translation", label: "Prevod" },
];
let genShowOrig = false;

/** Rastavi sadržaj generisane lekcije na redove koje korisnik može da podešava. */
function genRowsFrom(r) {
  genGapOpen = -1;
  const [header, ...lines] = r.content.split("\n").filter(l => l.trim());
  const levelOf = tr => r.items.find(it => it.translation === tr)?.level || "";
  const rows = lines.map(line => {
    const prefix = line[0] === "$" || line[0] === "*" ? line[0] : "";
    const parts = (prefix ? line.slice(1) : line).split("#");
    if (parts.length < 7) parts.splice(2, 0, "Y", "Y", "Y", "Y", "Y");
    return {
      prefix, parts, on: true,
      kind: prefix === "*" ? "qa" : prefix === "$" ? "choice" : "dictation",
      level: levelOf(parts[1]),
    };
  });
  return { header, rows, langs: splitLangs(header.split("#")[0]) };
}

// ---------- Uređivač praznina ----------
let genGapOpen = -1;

function gapEditor(x, k, langs) {
  const variants = x.parts[0].split("|");
  return `
    <div class="gap-editor">
      <p class="ge-help">Dodirni reč da je <b>sakriješ</b> (u audiu se čuje pištanje). Kod sakrivene reči dodirni slova koja želiš da se <b>vide</b> u rešenju.</p>
      ${variants.map((sentence, v) => {
        const words = parseGaps(sentence);
        const gaps = words.map((w, i) => ({ w, i })).filter(o => o.w.gap);
        return `
        <div class="ge-variant">
          ${variants.length > 1 ? `<div class="ge-lang">${esc(langs[v] || "")}</div>` : ""}
          <div class="ge-words">
            ${words.map((w, i) => canGap(w)
              ? `<button type="button" class="ge-word ${w.gap ? "on" : ""}" data-act="gapWord" data-k="${k}" data-v="${v}" data-w="${i}" aria-pressed="${w.gap}">${esc(w.pre)}<span>${esc(w.letters.join(""))}</span>${esc(w.post)}</button>`
              : `<span class="ge-plain">${esc(w.pre + w.letters.join("") + w.post)}</span>`).join("")}
          </div>
          ${gaps.map(({ w, i }) => `
            <div class="ge-gap">
              <div class="ge-gap-hint">Sakriveno: <b>${esc(w.letters.join(""))}</b> · ${w.shown.size ? `vidi se ${w.shown.size} ${plural(w.shown.size, "slovo", "slova", "slova")} (plavo)` : "sva slova sakrivena"}</div>
              <div class="ge-letters" role="group" aria-label="Slova reči ${esc(w.letters.join(""))}">
                ${w.letters.map((ch, c) => ch === " "
                  ? `<span class="ge-space"></span>`
                  : `<button type="button" class="ge-letter ${w.shown.has(c) ? "on" : ""}" data-act="gapLetter" data-k="${k}" data-v="${v}" data-w="${i}" data-c="${c}" aria-pressed="${w.shown.has(c)}" title="${w.shown.has(c) ? "Sakrij slovo" : "Prikaži slovo"}">${esc(ch)}</button>`).join("")}
              </div>
              <div class="ge-tools">
                <button type="button" class="link-btn" data-act="gapFirst" data-k="${k}" data-v="${v}" data-w="${i}">Prvo slovo</button>
                <button type="button" class="link-btn" data-act="gapLast" data-k="${k}" data-v="${v}" data-w="${i}">Poslednje slovo</button>
                ${w.shown.size ? `<button type="button" class="link-btn" data-act="gapHideAll" data-k="${k}" data-v="${v}" data-w="${i}">Sakrij sva</button>` : ""}
              </div>
            </div>`).join("")}
          <div class="ge-preview"><small>Rešenje u vežbi</small><span>${esc(maskPreview(words))}</span></div>
        </div>`;
      }).join("")}
      <div class="ge-actions">
        <button type="button" class="btn btn-ghost btn-sm" data-act="gapAuto" data-k="${k}">${icon("sparkles")}<span>Predloži</span></button>
        ${x.parts[0].includes("@") ? `<button type="button" class="btn btn-ghost btn-sm" data-act="gapClear" data-k="${k}">${icon("x")}<span>Bez praznina</span></button>` : ""}
        <button type="button" class="btn btn-primary btn-sm" data-act="gapOpen" data-k="${k}">${icon("check")}<span>Gotovo</span></button>
      </div>
    </div>`;
}

/** Izmeni jednu reč u jednoj jezičkoj verziji rečenice. */
function editGap(el, fn) {
  const x = genResult.rows.rows[+el.dataset.k];
  const variants = x.parts[0].split("|");
  const v = +el.dataset.v;
  const words = parseGaps(variants[v]);
  fn(words[+el.dataset.w], words);
  variants[v] = serializeGaps(words);
  x.parts[0] = variants.join("|");
  rerenderGenPreview();
}
function rerenderGenPreview() {
  const y = window.scrollY; renderGenPreview(); window.scrollTo(0, y);
}
actions.gapOpen = el => {
  const k = +el.dataset.k;
  genGapOpen = genGapOpen === k ? -1 : k;
  rerenderGenPreview();
};
actions.gapWord = el => editGap(el, w => { w.gap = !w.gap; w.shown = new Set(); });
actions.gapLetter = el => editGap(el, w => {
  const c = +el.dataset.c;
  if (w.shown.has(c)) w.shown.delete(c); else w.shown.add(c);
  if (w.letters.every((ch, i) => ch === " " || w.shown.has(i))) toast("Sva slova se vide – reč više nije praznina za pogađanje.");
});
const firstLetter = w => w.letters.findIndex(ch => /[\p{L}\p{N}]/u.test(ch));
const lastLetter = w => w.letters.length - 1 - [...w.letters].reverse().findIndex(ch => /[\p{L}\p{N}]/u.test(ch));
actions.gapFirst = el => editGap(el, w => { const c = firstLetter(w); if (w.shown.has(c)) w.shown.delete(c); else w.shown.add(c); });
actions.gapLast = el => editGap(el, w => { const c = lastLetter(w); if (w.shown.has(c)) w.shown.delete(c); else w.shown.add(c); });
actions.gapHideAll = el => editGap(el, w => { w.shown = new Set(); });
actions.gapClear = el => {
  const x = genResult.rows.rows[+el.dataset.k];
  x.parts[0] = x.parts[0].split("|").map(s => serializeGaps(parseGaps(s).map(w => ({ ...w, gap: false })))).join("|");
  rerenderGenPreview();
};
actions.gapAuto = el => {
  const x = genResult.rows.rows[+el.dataset.k];
  const langs = genResult.rows.langs;
  x.parts[0] = x.parts[0].split("|").map((s, v) => {
    const plain = serializeGaps(parseGaps(s).map(w => ({ ...w, gap: false })));
    return addGap(plain, langCode(langs[v] || langs[0] || "").slice(0, 2));
  }).join("|");
  rerenderGenPreview();
};
function genRowsContent(g) {
  return `${g.header}\n${g.rows.filter(x => x.on).map(x => x.prefix + x.parts.join("#")).join("\n")}\n`;
}

function renderGenPreview() {
  const r = genResult;
  if (!r.rows) r.rows = genRowsFrom(r);
  const g = r.rows;
  const active = g.rows.filter(x => x.on).length;
  $("#genPreview").innerHTML = `
    <section class="panel">
      <div class="panel-head">
        <h2>${esc(r.name)}</h2>
        <span class="muted">${sentencesLabel(active)}</span>
      </div>
      <p class="muted">Za svaku rečenicu izaberi šta želiš da vežbaš – isključene opcije se neće pojaviti, a rečenicu možeš i potpuno izbaciti.</p>
      <label class="switch pv-orig"><input type="checkbox" id="genShowOrig" ${genShowOrig ? "checked" : ""}/><span></span>Prikaži rečenice na stranom jeziku</label>
      <ol class="preview-list">
        ${g.rows.map((x, k) => {
          const orig = x.parts[0].replace(/@/g, "").split("|").join("  /  ");
          return `
          <li class="${x.on ? "" : "pv-off"}">
            <div class="pv-top">
              <span class="badges"><span class="badge badge-${x.kind}">${KIND_LABEL[x.kind]}</span>${x.level ? `<span class="badge badge-level">${x.level}</span>` : ""}</span>
              <button class="btn btn-ghost btn-sm pv-toggle" data-act="genRowOn" data-k="${k}" aria-pressed="${x.on}">${x.on ? "Izbaci" : "Vrati"}</button>
            </div>
            <span class="pv-text">${esc(x.parts[1])}</span>
            ${genShowOrig ? `<span class="pv-orig-text">${esc(orig)}</span>` : ""}
            <span class="pv-tr muted">${x.kind === "qa" ? "pitanje sa ponuđenim odgovorima" : x.kind === "choice" ? "izbor prevoda" : x.parts[0].includes("@") ? "sa prazninom" : "cela rečenica"}</span>
            ${x.on ? `<div class="pv-flags" role="group" aria-label="Opcije za ovu rečenicu">
              ${ROW_FLAGS.map((f, j) => {
                const on = (x.parts[2 + j] || "Y").toUpperCase() === "Y";
                return `<button class="flag-chip ${on ? "on" : ""}" data-act="genFlag" data-k="${k}" data-j="${j}" aria-pressed="${on}">${esc(f.label)}</button>`;
              }).join("")}
              <button class="flag-chip gap-open ${genGapOpen === k ? "on" : ""}" data-act="gapOpen" data-k="${k}" aria-expanded="${genGapOpen === k}">${icon("edit")}<span>Praznine${x.parts[0].includes("@") ? ` (${(x.parts[0].split("|")[0].match(/@[^@]*@/g) || []).length})` : ""}</span></button>
            </div>
            ${genGapOpen === k ? gapEditor(x, k, g.langs) : ""}` : ""}
          </li>`;
        }).join("")}
      </ol>
      <div class="btn-row">
        <button class="btn btn-primary" data-act="genPractice">${icon("play")}<span>Vežbaj</span></button>
        <button class="btn btn-ghost" data-act="genSave">${icon("download")}<span>Sačuvaj u moje</span></button>
        <button class="btn btn-ghost" data-act="genEdit">${icon("edit")}<span>Izmeni</span></button>
        <button class="btn btn-ghost" data-act="generate">${icon("refresh")}<span>Ponovo</span></button>
      </div>
    </section>`;
  $("#genShowOrig").addEventListener("change", e => {
    genShowOrig = e.target.checked;
    const y = window.scrollY; renderGenPreview(); window.scrollTo(0, y);
  });
}

/** Sadržaj sa primenjenim izborima korisnika; null ako su sve rečenice izbačene. */
function genContent() {
  if (!genResult.rows) return genResult.content;
  if (!genResult.rows.rows.some(x => x.on)) { toast("Uključi bar jednu rečenicu.", "bad"); return null; }
  return genRowsContent(genResult.rows);
}
actions.genFlag = el => {
  const x = genResult.rows.rows[+el.dataset.k], p = 2 + +el.dataset.j;
  x.parts[p] = (x.parts[p] || "Y").toUpperCase() === "Y" ? "N" : "Y";
  const y = window.scrollY; renderGenPreview(); window.scrollTo(0, y);
};
actions.genRowOn = el => {
  const x = genResult.rows.rows[+el.dataset.k];
  x.on = !x.on;
  const y = window.scrollY; renderGenPreview(); window.scrollTo(0, y);
};
actions.genPractice = () => {
  const content = genContent();
  if (content) startSession({ title: genResult.name, content, gen: { ...genOpts } });
};
actions.genSave = () => {
  const content = genContent();
  if (!content) return;
  store.saveLesson({ name: genResult.name, content });
  toast("Lekcija je sačuvana u „Moje lekcije“.", "ok");
};
actions.genEdit = () => {
  const content = genContent();
  if (!content) return;
  editorDraft = { id: null, name: genResult.name, content };
  go("#/uredi/nacrt");
};

// ====================================================================
// Ekran: Editor lekcije
// ====================================================================
let editorDraft = null;

function renderEditor(param) {
  const key = decodeURIComponent(param);
  let draft;
  if (key === "nacrt" && editorDraft) draft = editorDraft;
  else if (key === "novo") draft = { id: null, name: "", content: "Engleski#Srpski#0\n" };
  else {
    const l = store.getLesson(key);
    if (!l) { toast("Lekcija nije pronađena."); return go("#/", true); }
    draft = { id: l.id, name: l.name, content: l.content };
  }
  const parts = splitLesson(draft.content);
  edLangs = splitLangs(parts.source);
  if (!edLangs.length) edLangs = ["Engleski"];

  view.innerHTML = `
    <div class="page narrow">
      <h1 class="page-title">${icon("edit")} ${draft.id ? "Izmena lekcije" : "Nova lekcija"}</h1>

      <div class="panel form">
        <label class="field"><span>Naziv lekcije</span>
          <input type="text" id="edName" value="${esc(draft.name)}" placeholder="npr. Engleski – putovanje" maxlength="80" />
        </label>
        <fieldset>
          <legend>Jezici koji se uče</legend>
          <div class="chips langs" id="edLangs"></div>
          <small class="muted">Možeš izabrati više jezika – svaka rečenica onda ima verziju na svakom od njih, a pre vežbe biraš jezik.</small>
        </fieldset>
        <div class="field-row">
          <label class="field"><span>Jezik prevoda</span>
            <input type="text" id="edTarget" value="${esc(parts.target)}" />
          </label>
        </div>
        <label class="switch"><input type="checkbox" id="edRandom" ${parts.random ? "checked" : ""}/><span></span>Nasumičan redosled rečenica</label>
      </div>

      <details class="panel add-box" ${parts.body ? "" : "open"}>
        <summary>${icon("plus")} Dodaj rečenicu (bez pisanja formata)</summary>
        <div class="form">
          <label class="field"><span>Vrsta</span>
            <select id="adKind">
              <option value="dictation">Diktat – sluša se i kuca</option>
              <option value="choice">Izbor tačnog prevoda</option>
              <option value="qa">Pitanje sa ponuđenim odgovorima</option>
            </select>
          </label>
          <div class="field"><span>Rečenica na jeziku koji se uči</span>
            <div class="input-with-btn">
              <div id="adSentenceBox" class="grow"></div>
              <button type="button" class="btn btn-ghost btn-sm" data-act="markGap" title="Označi izabranu reč kao prazninu">@ Praznina</button>
            </div>
            <small class="muted">Označi reč i klikni „Praznina“ – u audiu će se čuti pištanje umesto nje.</small>
          </div>
          <label class="field"><span>Prevod</span><input type="text" id="adTranslation" placeholder="npr. Gde je železnička stanica?" autocomplete="off" /></label>
          <div id="adExtra"></div>
          <button type="button" class="btn btn-primary" data-act="addSentence">${icon("plus")}<span>Dodaj u lekciju</span></button>
        </div>
      </details>

      <div class="panel form">
        <label class="field"><span>Rečenice (jedna po redu)</span>
          <textarea id="edBody" rows="10" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="Hello world.#Zdravo svete.">${esc(parts.body)}</textarea>
        </label>
        <div id="edStatus" class="ed-status" aria-live="polite"></div>
        <details class="help">
          <summary>Pomoć za format</summary>
          <ul>
            <li><code>Rečenica#Prevod</code> – diktat (slušaš, izgovaraš i kucaš).</li>
            <li><code>$Rečenica#Prevod#Pogrešan prevod 1#Pogrešan prevod 2</code> – biraš tačan prevod.</li>
            <li><code>*Pitanje#Prevod#Tačan odgovor#Pogrešan 1#Pogrešan 2</code> – biraš odgovor na pitanje.</li>
            <li><code>@reč@</code> – praznina; <code>@$k$alibracija@</code> otkriva prvo slovo u rešenju.</li>
            <li>Više jezika: verzije rečenice odvoji sa <code>|</code>, istim redom kao jezici. Npr. <code>Good night!|Gute Nacht!#Laku noć!</code>. Isto važi za odgovore na pitanja; pogrešni prevodi su zajednički.</li>
            <li>Opciono, posle prevoda možeš dodati 5 kontrola Y/N: Slušaj, Govori, Kucanje, Rešenje, Prevod. Npr. <code>Hello.#Zdravo.#Y#N#Y#Y#Y</code> isključuje govor.</li>
          </ul>
        </details>
      </div>

      <div class="btn-row sticky-actions">
        <button class="btn btn-primary" data-act="saveLesson" data-id="${esc(draft.id || "")}">${icon("check")}<span>Sačuvaj</span></button>
        <button class="btn btn-ghost" data-act="tryLesson">${icon("play")}<span>Probaj</span></button>
        <a class="btn btn-ghost" href="#/">Otkaži</a>
      </div>
    </div>`;

  const validate = () => {
    const res = parseLesson(editorContent());
    const st = $("#edStatus");
    if (!$("#edBody").value.trim()) { st.className = "ed-status"; st.textContent = "Dodaj bar jednu rečenicu."; return res; }
    if (res.errors.length) {
      st.className = "ed-status bad";
      st.innerHTML = `<b>Greške:</b><ul>${res.errors.map(e => `<li>${esc(e.replace(/^Red (\d+)/, (_, n) => `Red ${n - 1}`))}</li>`).join("")}</ul>`;
    } else {
      st.className = "ed-status ok";
      st.textContent = `✓ Ispravno – ${sentencesLabel(res.items.length)}.`;
    }
    return res;
  };
  let t;
  ["edBody", "edTarget", "edRandom"].forEach(id =>
    $("#" + id).addEventListener("input", () => { clearTimeout(t); t = setTimeout(validate, 250); }));
  $("#adKind").addEventListener("change", renderAddExtra);
  edValidate = validate;
  renderEdLangs();
  validate();
}

let edLangs = ["Engleski"];
let edValidate = () => {};
let lastSentenceInput = null;

function renderEdLangs() {
  const names = [...LANGS.map(l => l.name).filter(n => n !== "Srpski"), ...edLangs.filter(n => !LANGS.some(l => l.name === n))];
  $("#edLangs").innerHTML = names.map(n => {
    const k = edLangs.indexOf(n);
    return `<button type="button" class="chip ${k >= 0 ? "on" : ""}" data-act="edLang" data-lang="${esc(n)}" aria-pressed="${k >= 0}">${k >= 0 && edLangs.length > 1 ? `<span class="ord">${k + 1}</span>` : ""}${esc(n)}</button>`;
  }).join("");
  renderAddSentence();
  renderAddExtra();
}
actions.edLang = el => {
  const n = el.dataset.lang;
  if (edLangs.includes(n)) {
    if (edLangs.length === 1) return toast("Lekcija mora imati bar jedan jezik.");
    edLangs = edLangs.filter(x => x !== n);
  } else edLangs = [...edLangs, n];
  renderEdLangs();
  edValidate();
};

/** Polje za tekst na jeziku koji se uči – jedno po jeziku kad ih ima više. */
function mlField(id, placeholder = "") {
  if (edLangs.length === 1) return `<input type="text" id="${id}" placeholder="${esc(placeholder)}" autocomplete="off" autocapitalize="sentences" />`;
  return `<div class="ml-inputs">${edLangs.map((n, k) => `
    <label class="ml-row"><span class="lang-badge" title="${esc(n)}">${esc(langShort(n))}</span>
      <input type="text" id="${id}-${k}" data-ml="${id}" aria-label="${esc(n)}" autocomplete="off" autocapitalize="sentences" /></label>`).join("")}</div>`;
}
function mlValue(id) {
  if (edLangs.length === 1) return normalizeText($("#" + id)?.value || "");
  const v = edLangs.map((_, k) => normalizeText($(`#${id}-${k}`)?.value || ""));
  while (v.length && !v[v.length - 1]) v.pop();
  return v.join("|");
}
function mlClear(id) {
  document.querySelectorAll(`#${id}, [data-ml="${id}"]`).forEach(el => (el.value = ""));
}
function renderAddSentence() {
  $("#adSentenceBox").innerHTML = mlField("adSentence", "npr. Where is the train station?");
  lastSentenceInput = null;
  $("#adSentenceBox").addEventListener("focusin", e => { if (e.target.matches("input")) lastSentenceInput = e.target; });
}

function renderAddExtra() {
  const kind = $("#adKind").value;
  $("#adExtra").innerHTML = kind === "choice" ? `
      <div class="field-row">
        <label class="field"><span>Pogrešan prevod 1</span><input type="text" id="adW1" autocomplete="off" /></label>
        <label class="field"><span>Pogrešan prevod 2</span><input type="text" id="adW2" autocomplete="off" /></label>
      </div>`
    : kind === "qa" ? `
      <div class="field"><span>Tačan odgovor (na jeziku koji se uči)</span>${mlField("adA")}</div>
      <div class="field"><span>Pogrešan odgovor 1</span>${mlField("adW1")}</div>
      <div class="field"><span>Pogrešan odgovor 2</span>${mlField("adW2")}</div>` : "";
}

function editorContent() {
  return joinLesson({
    source: edLangs.join("|"),
    target: $("#edTarget").value.trim() || "Srpski",
    random: $("#edRandom").checked,
    body: $("#edBody").value,
  });
}

actions.markGap = () => {
  const inp = lastSentenceInput || $("#adSentence") || $("#adSentence-0");
  let { selectionStart: s, selectionEnd: e, value: v } = inp;
  if (s === e) {
    // Bez selekcije: uzmi reč na kojoj je kursor.
    while (s > 0 && /[\p{L}'-]/u.test(v[s - 1])) s--;
    while (e < v.length && /[\p{L}'-]/u.test(v[e])) e++;
  }
  if (s === e) return toast("Prvo označi reč u rečenici.");
  inp.value = v.slice(0, s) + "@" + v.slice(s, e) + "@" + v.slice(e);
  inp.focus();
};

actions.addSentence = () => {
  const val = id => normalizeText($(id)?.value || "");
  const kind = $("#adKind").value;
  const qa = kind === "qa";
  const s = mlValue("adSentence"), tr = val("#adTranslation");
  const ans = id => (qa ? mlValue(id) : val("#" + id));
  const fields = [s, tr, ans("adA"), ans("adW1"), ans("adW2")];
  if (fields.some(f => f.includes("#"))) return toast("Znak # nije dozvoljen u tekstu.", "bad");
  if (!s || !tr) return toast("Unesi rečenicu i prevod.", "bad");
  let line = `${s}#${tr}`;
  if (kind === "choice") {
    const w = [ans("adW1"), ans("adW2")].filter(Boolean);
    if (!w.length) return toast("Unesi bar jedan pogrešan prevod.", "bad");
    line = `$${line}#${w.join("#")}`;
  }
  if (kind === "qa") {
    const a = ans("adA"), w = [ans("adW1"), ans("adW2")].filter(Boolean);
    if (!a || !w.length) return toast("Unesi tačan i bar jedan pogrešan odgovor.", "bad");
    line = `*${line}#${a}#${w.join("#")}`;
  }
  const body = $("#edBody");
  body.value = (body.value.trim() ? body.value.replace(/\s+$/, "") + "\n" : "") + line;
  body.dispatchEvent(new Event("input"));
  ["adSentence", "adTranslation", "adA", "adW1", "adW2"].forEach(mlClear);
  ($("#adSentence") || $("#adSentence-0")).focus();
  toast("Rečenica je dodata.", "ok");
};

actions.saveLesson = el => {
  const name = $("#edName").value.trim();
  const content = editorContent();
  if (!name) { $("#edName").focus(); return toast("Unesi naziv lekcije.", "bad"); }
  const res = parseLesson(content);
  if (res.errors.length) return errorsDialog("Lekcija ima greške", res.errors);
  try {
    store.saveLesson({ id: el.dataset.id || null, name, content });
    editorDraft = null;
    toast("Lekcija je sačuvana.", "ok");
    go("#/");
  } catch (e) { toast(e.message, "bad"); }
};

actions.tryLesson = () => {
  const content = editorContent();
  const res = parseLesson(content);
  if (res.errors.length) return errorsDialog("Lekcija ima greške", res.errors);
  editorDraft = { id: $("[data-act=saveLesson]").dataset.id || null, name: $("#edName").value, content };
  history.replaceState(null, "", "#/uredi/nacrt"); // dugme "nazad" vraća u editor sa izmenama
  startSession({ title: $("#edName").value.trim() || "Probna lekcija", content });
};

// ====================================================================
// Ekran: Podeljena lekcija (#/l/...)
// ====================================================================
async function renderShared(code) {
  view.innerHTML = `<div class="page narrow"><div class="panel">Učitavam lekciju…</div></div>`;
  let data;
  try { data = await decodeShare(code); } catch { data = null; }
  const parsed = data && parseLesson(data.content);
  if (!data || parsed.errors.length) {
    view.innerHTML = `<div class="page narrow"><div class="panel">
      <h1>Link nije ispravan</h1>
      <p class="muted">Lekcija iz ovog linka ne može da se učita. Proveri da li je link kopiran ceo.</p>
      <a class="btn btn-primary" href="#/">Na početnu</a></div></div>`;
    return;
  }
  sharedData = data;
  view.innerHTML = `
    <div class="page narrow">
      <div class="panel shared">
        <p class="eyebrow">Neko je podelio lekciju sa tobom</p>
        <h1>${esc(data.name)}</h1>
        <p class="muted">${esc(parsed.meta.source)} → ${esc(parsed.meta.target)} · ${sentencesLabel(parsed.items.length)}</p>
        <div class="btn-row">
          <button class="btn btn-primary btn-lg" data-act="sharedStart">${icon("play")}<span>Vežbaj odmah</span></button>
          <button class="btn btn-ghost btn-lg" data-act="sharedSave">${icon("download")}<span>Sačuvaj u moje</span></button>
        </div>
      </div>
    </div>`;
}
let sharedData = null;
actions.sharedStart = () => startSession({ title: sharedData.name, content: sharedData.content });
actions.sharedSave = () => {
  store.saveLesson({ name: sharedData.name, content: sharedData.content });
  toast("Lekcija je sačuvana u „Moje lekcije“.", "ok");
  go("#/", true);
};

// ====================================================================
// Vežba
// ====================================================================
let session = null;

function newItemState() {
  return {
    listened: false, typed: "",
    typing: null, typingSolved: false, typingWrong: 0,
    speech: null, speechSolved: false, speechSkipped: false, speechWrong: 0, listening: false,
    choiceWrongIdx: [], choiceSolved: false, choiceWrong: 0,
    showAnswer: false, showTranslation: false,
  };
}

/** Lekcija sa više jezika: pitaj na kom jeziku se vežba. */
function pickLanguage(langs) {
  const last = settings.lastLang;
  return new Promise(resolve => {
    openDialog(`
      <div class="dlg-body sheet">
        <h2 id="dlgTitle">Na kom jeziku vežbaš?</h2>
        <p class="muted">Ova lekcija ima ${langs.length} jezika.</p>
        <div class="sheet-list">
          ${langs.map(l => `<button type="button" class="sheet-item ${l === last ? "on" : ""}" data-dlg="${esc(l)}"><span class="lang-badge">${esc(langShort(l))}</span><span>${esc(l)}</span></button>`).join("")}
          <button type="button" class="sheet-item ${last === MIXED ? "on" : ""}" data-dlg="${MIXED}">${icon("lang")}<span>Mešano – svaka rečenica na drugom jeziku</span></button>
        </div>
        <button type="button" class="btn btn-ghost btn-block" data-dlg="">Otkaži</button>
      </div>`, v => resolve(v || null));
  });
}

async function startSession({ title, content, lessonId = null, gen = null, isReview = false, lang }) {
  const langs = lessonLangs(content);
  if (langs.length > 1 && lang === undefined) {
    lang = await pickLanguage(langs);
    if (!lang) return;
    updateSettings({ lastLang: lang });
  }
  const parsed = parseLesson(content, lang);
  if (parsed.errors.length) return errorsDialog("Lekcija ima greške", parsed.errors);
  const items = parsed.meta.random ? shuffle(parsed.items) : parsed.items;
  session = {
    title, content, lessonId, gen, isReview, lang, meta: parsed.meta, items,
    st: items.map(newItemState), index: 0,
    started: Date.now(), finished: false, saved: false,
  };
  unlockAudio();
  go("#/vezba");
}

function needs(i) {
  const it = session.items[i];
  return {
    typing: it.allow.check,
    speech: it.allow.speak && sttSupported && settings.requireSpeech,
    choice: it.kind !== "dictation",
  };
}
function isSolved(i) {
  const n = needs(i), s = session.st[i], it = session.items[i];
  if (!n.typing && !n.speech && !n.choice) return s.listened || !it.allow.listen || !ttsSupported;
  return (!n.typing || s.typingSolved) && (!n.speech || s.speechSolved) && (!n.choice || s.choiceSolved);
}
function hasErrors(i) {
  const s = session.st[i];
  return s.typingWrong + s.speechWrong + s.choiceWrong > 0;
}
/** Rečenica nije urađena čisto: ima grešaka ili je ostala nerešena. */
function missed(i) { return hasErrors(i) || !isSolved(i); }
function solvedCount() { return session ? session.items.filter((_, i) => isSolved(i)).length : 0; }
function choicesEnabled(i) {
  const s = session.st[i], it = session.items[i];
  return s.listened || s.showAnswer || !it.allow.listen || !ttsSupported;
}

function renderPlayer() {
  if (!session) return go("#/", true);
  view.innerHTML = `
    <div class="player">
      <div class="player-top">
        <button class="icon-btn" data-act="exitPlayer" aria-label="Nazad na lekcije" title="Nazad">${icon("back")}</button>
        <div class="pt-title">
          <b>${esc(session.title)}</b>
          <span class="muted" id="ptProgress"></span>
        </div>
        <button class="icon-btn" data-act="settings" aria-label="Podešavanja" title="Podešavanja">${icon("sliders")}</button>
        <button class="btn btn-ghost btn-sm" data-act="finishEarly" title="Završi vežbu i vidi rezultat">${icon("check")}<span>Završi</span></button>
      </div>
      <div class="progress" aria-hidden="true"><div class="progress-bar" id="progressBar"></div></div>
      <div class="dots" id="dots" role="tablist" aria-label="Rečenice"></div>
      ${!sttSupported && session.items.some(it => it.allow.speak) ? `
        <p class="notice">Ovaj browser ne podržava prepoznavanje govora, pa se vežba izgovora preskače. Za govor koristi Chrome ili Edge (ili Safari na iPhone-u).</p>` : ""}
      <article class="card" id="card" aria-live="polite"></article>
      <div class="player-nav">
        <button class="btn btn-ghost" data-act="prev" id="btnPrev">${icon("left")}<span>Prethodna</span></button>
        <button class="btn btn-primary" data-act="next" id="btnNext"><span>Sledeća</span>${icon("right")}</button>
      </div>
      <p class="kbd-hint">Prečice: <kbd>Enter</kbd> proveri / dalje · <kbd>Alt</kbd>+<kbd>1</kbd> slušaj · <kbd>Alt</kbd>+<kbd>2</kbd> izgovori · <kbd>Alt</kbd>+<kbd>3</kbd> rešenje · <kbd>Alt</kbd>+<kbd>4</kbd> prevod · <kbd>Alt</kbd>+<kbd>←</kbd>/<kbd>→</kbd> rečenice</p>
    </div>`;
  renderCard();
}

const RATES = [0.6, 0.8, 1, 1.2];

function renderCard({ autoplay = false } = {}) {
  const i = session.index, it = session.items[i], s = session.st[i];
  const n = needs(i);
  const instructions = {
    dictation: it.hasGap
      ? "Poslušaj rečenicu i ukucaj je. Pištanje zamenjuje reč koja nedostaje – pogodi je pomoću prevoda."
      : "Poslušaj rečenicu, izgovori je i ukucaj.",
    choice: "Poslušaj rečenicu i izaberi tačan prevod.",
    qa: "Poslušaj pitanje i izaberi odgovarajući odgovor.",
  };
  const micBtn = it.allow.speak ? `
    <button class="btn btn-mic" data-act="speak" id="btnMic" ${sttSupported ? "" : "disabled title=\"Browser ne podržava prepoznavanje govora\""}>
      ${icon("mic")}<span>Izgovori</span>
    </button>` : "";

  $("#card").innerHTML = `
    <div class="card-head">
      <span class="badge badge-${it.kind}">${KIND_LABEL[it.kind]}</span>
      ${session.meta.multi ? `<span class="badge badge-lang" title="${esc(it.lang)}">${esc(it.lang)}</span>` : ""}
      <span class="muted">${i + 1} / ${session.items.length}</span>
      <span class="spacer"></span>
      <div class="tasks" id="tasks"></div>
    </div>
    <p class="instruction">${instructions[it.kind]}</p>

    <div class="listen-row">
      <button class="btn btn-listen" data-act="listen" id="btnListen" ${it.allow.listen && ttsSupported ? "" : "disabled"}>
        ${icon("volume")}<span>Slušaj</span>
      </button>
      <div class="seg" role="group" aria-label="Brzina govora">
        ${RATES.map(r => `<button type="button" data-act="rate" data-rate="${r}" class="${r === settings.rate ? "on" : ""}" aria-pressed="${r === settings.rate}">${r}×</button>`).join("")}
      </div>
    </div>

    <div class="hint-row">
      <button class="chip-btn" data-act="toggleAnswer" ${it.allow.answer ? "" : "disabled"}>${icon("eye")}<span>Rešenje</span></button>
      <button class="chip-btn" data-act="toggleTranslation" ${it.allow.translation ? "" : "disabled"}>${icon("lang")}<span>Prevod</span></button>
    </div>
    <div id="hints"></div>
    <div id="choices"></div>

    ${n.typing ? `
      <div class="type-box">
        <label class="sr-only" for="inp">Ukucaj rečenicu</label>
        <textarea id="inp" rows="1" lang="${esc(it.code || session.meta.code)}" autocomplete="off" autocorrect="off" autocapitalize="sentences" spellcheck="false" enterkeyhint="done" placeholder="Ukucaj šta čuješ…">${esc(s.typed)}</textarea>
        <div class="type-actions">
          ${micBtn}
          <button class="btn btn-check" data-act="check" id="btnCheck">${icon("check")}<span>Proveri</span></button>
        </div>
      </div>` : micBtn ? `<div class="type-actions solo">${micBtn}</div>` : ""}

    <div id="feedback"></div>`;

  const inp = $("#inp");
  if (inp) {
    autoGrow(inp);
    inp.addEventListener("input", () => {
      s.typed = inp.value;
      if (s.typing && s.typing.status !== "ok") { s.typing = null; renderFeedback(); }
      autoGrow(inp);
    });
    inp.addEventListener("keydown", e => {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        if (isSolved(session.index)) actions.next(); else actions.check();
      }
    });
  }
  refreshPlayer();
  if (autoplay && settings.autoPlay !== false && it.allow.listen && ttsSupported) actions.listen();
  else if (inp && !s.typingSolved && matchMedia("(pointer: fine)").matches) inp.focus({ preventScroll: true });
}

function autoGrow(el) { el.style.height = "auto"; el.style.height = el.scrollHeight + 2 + "px"; }

function refreshPlayer() {
  if (!session || document.body.dataset.view !== "player") return;
  const i = session.index, s = session.st[i], it = session.items[i], n = needs(i);
  const solved = isSolved(i);
  const done = solvedCount(), total = session.items.length;

  $("#ptProgress").textContent = `${done} / ${total} rešeno`;
  $("#progressBar").style.width = `${(done / total) * 100}%`;
  $("#card").classList.toggle("solved", solved);

  // tačkice
  $("#dots").innerHTML = session.items.map((_, k) => {
    const cls = [k === i ? "current" : "", isSolved(k) ? (hasErrors(k) ? "done err" : "done") : hasErrors(k) ? "err" : ""].join(" ");
    return `<button class="dot ${cls}" data-act="jump" data-i="${k}" role="tab" aria-selected="${k === i}" aria-label="Rečenica ${k + 1}${isSolved(k) ? ", rešena" : ""}"></button>`;
  }).join("");

  // zadaci
  const task = (label, ok, wrong, ic) =>
    `<span class="task ${ok ? "ok" : wrong ? "bad" : ""}" title="${label}">${icon(ok ? "check" : ic)}<span>${label}</span></span>`;
  $("#tasks").innerHTML = [
    n.choice ? task("Izbor", s.choiceSolved, s.choiceWrong, "list") : "",
    n.speech ? task(s.speechSkipped ? "Govor (presk.)" : "Govor", s.speechSolved, s.speechWrong, "mic") : "",
    n.typing ? task("Kucanje", s.typingSolved, s.typingWrong, "edit") : "",
  ].join("");

  // pomoć
  $("#hints").innerHTML = [
    s.showAnswer ? `<div class="hint-box no-copy"><small>Rešenje</small>${esc(it.mask)}</div>` : "",
    s.showTranslation ? `<div class="hint-box no-copy"><small>Prevod (${esc(session.meta.target)})</small>${esc(it.translation)}</div>` : "",
  ].join("");
  document.querySelector('[data-act="toggleAnswer"]')?.setAttribute("aria-pressed", s.showAnswer);
  document.querySelector('[data-act="toggleTranslation"]')?.setAttribute("aria-pressed", s.showTranslation);

  // ponuđeni odgovori
  if (it.kind !== "dictation") {
    const enabled = choicesEnabled(i);
    $("#choices").innerHTML = `
      <div class="choice-area">
        <div class="choice-title">${it.kind === "choice" ? "Izaberi tačan prevod:" : "Izaberi tačan odgovor:"}
          ${enabled ? "" : `<small class="muted">(prvo poslušaj)</small>`}</div>
        <div class="choice-grid">
          ${it.choices.map((c, k) => {
            const correct = s.choiceSolved && c === it.correct;
            const wrong = s.choiceWrongIdx.includes(k);
            const dis = !enabled || s.choiceSolved || wrong;
            return `<button type="button" class="choice ${correct ? "correct" : ""} ${wrong ? "wrong" : ""}" data-act="choose" data-k="${k}" ${dis ? "disabled" : ""}>
              <kbd class="choice-key">${k + 1}</kbd><span>${esc(c)}</span>${correct ? icon("check") : wrong ? icon("x") : ""}</button>`;
          }).join("")}
        </div>
      </div>`;
  }

  // unos
  const inp = $("#inp");
  if (inp) {
    inp.readOnly = s.typingSolved;
    inp.classList.toggle("ok", s.typingSolved);
    inp.classList.toggle("bad", s.typing?.status === "wrong");
    $("#btnCheck").disabled = s.typingSolved;
  }
  const mic = $("#btnMic");
  if (mic && sttSupported) {
    mic.classList.toggle("listening", s.listening);
    mic.querySelector("span").textContent = s.listening ? "Slušam…" : "Izgovori";
    mic.disabled = s.speechSolved && n.speech;
  }

  renderFeedback();

  // navigacija
  const allSolved = done === total;
  $("#btnPrev").disabled = i === 0;
  const next = $("#btnNext");
  next.querySelector("span").textContent = allSolved || i === total - 1 ? "Završi" : "Sledeća";
  next.classList.toggle("pulse", solved);
  next.classList.toggle("btn-primary", solved || allSolved);
  next.classList.toggle("btn-ghost", !(solved || allSolved));
}

function renderFeedback() {
  const i = session.index, s = session.st[i], it = session.items[i], n = needs(i);
  const parts = [];
  if (s.speech) {
    parts.push(s.speech.ok
      ? `<div class="fb fb-ok">${icon("check")}<div><b>Tačan izgovor!</b> Čuo sam:<div class="diff">${s.speech.html}</div></div></div>`
      : `<div class="fb fb-bad">${icon("mic")}<div><b>Čuo sam:</b><div class="diff">${s.speech.html || "<i>ništa</i>"}</div></div></div>`);
  }
  if (s.typing) {
    const t = s.typing;
    if (t.status === "ok") parts.push(`<div class="fb fb-ok">${icon("check")}<div><b>Tačno ukucano!</b></div></div>`);
    if (t.status === "punct") parts.push(`<div class="fb fb-warn">${icon("edit")}<div><b>Skoro – nedostaje znak na kraju rečenice:</b><div class="diff">${t.html}</div></div></div>`);
    if (t.status === "wrong") parts.push(`<div class="fb fb-bad">${icon("x")}<div><b>Ima grešaka (pokušaj ${s.typingWrong}):</b><div class="diff">${t.html}</div>
      <small class="legend"><span class="bad-char">a</span> pogrešno slovo · <span class="ins-mark"></span> nedostaje slovo · <span class="tok tok-missing">___</span> nedostaje reč · <span class="tok tok-extra">reč</span> višak</small></div></div>`);
  }
  if (n.speech && !s.speechSolved && sttSupported) {
    parts.push(`<button class="link-btn" data-act="skipSpeech">${icon("skip")} Ne mogu sada da pričam – preskoči govor</button>`);
  }
  if (isSolved(i)) {
    parts.push(`<div class="fb fb-done">
      <div class="done-text"><b>${esc(it.text)}</b><span>${esc(it.translation)}</span>
      ${it.kind === "qa" ? `<span class="muted">Odgovor: ${esc(it.correct)}</span>` : ""}</div>
    </div>`);
  }
  $("#feedback").innerHTML = parts.join("");
}

// ---------- Akcije u vežbi ----------
actions.listen = async () => {
  const i = session.index, it = session.items[i];
  if (!it.allow.listen) return;
  const btn = $("#btnListen");
  btn?.classList.add("playing");
  session.st[i].listened = true;
  refreshPlayer();
  const code = it.code || session.meta.code;
  const voiceName = settings.voices?.[code.slice(0, 2)] || "";
  await playSentence(it.display, code, { rate: settings.rate, voiceName });
  btn?.classList.remove("playing");
  if (session && session.index === i && isSolved(i) === false) {
    const inp = $("#inp");
    if (inp && !session.st[i].typingSolved && matchMedia("(pointer: fine)").matches) inp.focus({ preventScroll: true });
  }
  if (session?.index === i) refreshPlayer();
};

actions.rate = el => {
  updateSettings({ rate: +el.dataset.rate });
  document.querySelectorAll('[data-act="rate"]').forEach(b => {
    const on = +b.dataset.rate === settings.rate;
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", on);
  });
};

actions.toggleAnswer = () => {
  const s = session.st[session.index];
  s.showAnswer = !s.showAnswer;
  refreshPlayer();
};
actions.toggleTranslation = () => {
  const s = session.st[session.index];
  s.showTranslation = !s.showTranslation;
  refreshPlayer();
};

actions.check = () => {
  const i = session.index, s = session.st[i], it = session.items[i];
  const inp = $("#inp");
  if (!inp || s.typingSolved) return;
  const r = checkTyping(inp.value, it.display, { strict: settings.strictTyping });
  if (r.status === "empty") {
    inp.classList.remove("shake"); void inp.offsetWidth; inp.classList.add("shake");
    return toast("Prvo ukucaj rečenicu.");
  }
  inp.value = s.typed = r.normalized;
  autoGrow(inp);
  s.typing = r;
  if (r.status === "ok") s.typingSolved = true;
  if (r.status === "wrong") s.typingWrong++;
  afterAttempt(i);
};

actions.speak = async () => {
  const i = session.index, s = session.st[i];
  if (s.listening) { stopListening(); s.listening = false; return refreshPlayer(); }
  s.listening = true;
  refreshPlayer();
  const res = await listen(session.items[i].code || session.meta.code);
  if (!session || session.index !== i) return;
  s.listening = false;
  if (res.error) {
    const msg = {
      "not-allowed": "Mikrofon nije dozvoljen. Dozvoli ga u podešavanjima browsera.",
      "service-not-allowed": "Prepoznavanje govora nije dozvoljeno u ovom browseru.",
      "no-speech": "Nisam ništa čuo – pokušaj ponovo, malo glasnije.",
      "audio-capture": "Mikrofon nije pronađen.",
      network: "Prepoznavanje govora trenutno zahteva internet konekciju.",
      aborted: "",
    }[res.error] ?? "Prepoznavanje govora nije uspelo, pokušaj ponovo.";
    if (msg) toast(msg, "bad");
    return refreshPlayer();
  }
  const r = checkSpeech(res.alternatives, session.items[i].display);
  s.speech = r;
  if (r.ok) s.speechSolved = true; else s.speechWrong++;
  afterAttempt(i);
};

actions.skipSpeech = () => {
  const s = session.st[session.index];
  s.speechSolved = true;
  s.speechSkipped = true;
  afterAttempt(session.index);
};

actions.choose = el => {
  const i = session.index, s = session.st[i], it = session.items[i];
  const k = +el.dataset.k;
  if (!choicesEnabled(i) || s.choiceSolved) return;
  if (it.choices[k] === it.correct) s.choiceSolved = true;
  else { s.choiceWrong++; s.choiceWrongIdx.push(k); }
  afterAttempt(i);
};

function afterAttempt(i) {
  refreshPlayer();
  if (isSolved(i)) {
    if (solvedCount() === session.items.length) {
      toast("Sve rečenice su rešene! 🎉", "ok");
      $("#btnNext")?.focus({ preventScroll: true });
    } else if (settings.autoNext) {
      setTimeout(() => { if (session?.index === i && document.body.dataset.view === "player") actions.next(); }, 1400);
    }
    if (!matchMedia("(pointer: fine)").matches) $("#feedback")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
}

function goToIndex(k) {
  if (k < 0 || k >= session.items.length || k === session.index) return;
  stopAudio();
  stopListening();
  session.st[session.index].listening = false;
  session.index = k;
  renderCard({ autoplay: true });
  $("#card").scrollIntoView({ block: "nearest" });
}

actions.prev = () => goToIndex(session.index - 1);
actions.next = () => {
  const total = session.items.length;
  if (solvedCount() === total) return finishSession();
  if (session.index < total - 1) return goToIndex(session.index + 1);
  askFinish();
};
actions.finishEarly = () => {
  if (solvedCount() === session.items.length) return finishSession();
  askFinish();
};
/** Ostale su nerešene rečenice – pitaj da li da završi ili da se vrati na njih. */
async function askFinish() {
  const left = session.items.map((_, i) => i).filter(i => !isSolved(i));
  const n = left.length;
  const choice = await actionSheet(
    `${n} ${plural(n, "rečenica je ostala nerešena", "rečenice su ostale nerešene", "rečenica je ostalo nerešeno")}`,
    [
      { act: "finish", icon: "check", label: "Završi vežbu i vidi rezultat" },
      { act: "goto", icon: "right", label: `Vrati se na nerešenu (${left[0] + 1}. rečenica)` },
    ]);
  if (choice === "finish") finishSession();
  else if (choice === "goto") goToIndex(left[0]);
}
actions.jump = el => goToIndex(+el.dataset.i);
actions.exitPlayer = () => go("#/");

document.addEventListener("keydown", e => {
  if (document.body.dataset.view !== "player" || dlg.open || !session) return;
  const inField = e.target.matches("input, textarea, select");
  if (e.altKey && !e.ctrlKey && !e.metaKey) {
    const map = { "1": "listen", "2": "speak", "3": "toggleAnswer", "4": "toggleTranslation", ArrowLeft: "prev", ArrowRight: "next" };
    const key = e.code.startsWith("Digit") ? e.code.slice(5) : e.key;
    if (map[key]) {
      e.preventDefault();
      const it = session.items[session.index];
      if (key === "2" && !(it.allow.speak && sttSupported)) return;
      actions[map[key]]();
    }
    return;
  }
  if (!inField && !e.ctrlKey && !e.metaKey && /^[1-9]$/.test(e.key)) {
    const btn = document.querySelector(`[data-act="choose"][data-k="${+e.key - 1}"]`);
    if (btn && !btn.disabled) { e.preventDefault(); actions.choose(btn); }
  }
  if (!inField && e.key === "Enter" && isSolved(session.index) && !e.target.closest("button, a")) {
    e.preventDefault();
    actions.next();
  }
});

// ====================================================================
// Rezultat
// ====================================================================
function finishSession() {
  session.finished = true;
  if (!session.saved) {
    session.saved = true;
    const st = session.st;
    store.addHistory({
      at: new Date().toISOString(),
      title: session.title,
      source: session.meta.source,
      total: session.items.length,
      clean: session.items.filter((_, i) => !missed(i)).length,
      typingWrong: st.reduce((a, s) => a + s.typingWrong, 0),
      speechWrong: st.reduce((a, s) => a + s.speechWrong, 0),
      choiceWrong: st.reduce((a, s) => a + s.choiceWrong, 0),
      skipped: st.filter(s => s.speechSkipped).length,
      seconds: Math.round((Date.now() - session.started) / 1000),
    });
    session.reviewSummary = review.recordSession(session.meta, session.items.map((item, i) => ({
      item,
      outcome: hasErrors(i) ? "miss" : isSolved(i) ? "clean" : "skip",
    })));
  }
  go("#/rezultat");
}

function fmtDuration(sec) {
  const m = Math.floor(sec / 60), s = sec % 60;
  return m ? `${m} min ${s} s` : `${s} s`;
}

function renderResults() {
  if (!session || !session.finished) return go("#/", true);
  const total = session.items.length;
  const clean = session.items.filter((_, i) => !missed(i)).length;
  const pct = Math.round((clean / total) * 100);
  const msg = pct === 100 ? "Savršeno – bez ijedne greške!" : pct >= 80 ? "Odlično urađeno!" : pct >= 50 ? "Dobro je, samo nastavi!" : "Vežba čini majstora – probaj ponovo.";
  const withErrors = session.items.map((_, i) => i).filter(missed);
  const sec = Math.round((Date.now() - session.started) / 1000);

  view.innerHTML = `
    <div class="page narrow">
      <section class="panel result-hero">
        <div class="ring" style="--p:${pct}"><span>${pct}%</span></div>
        <div>
          <h1>${msg}</h1>
          <p class="muted">${esc(session.title)}</p>
          <p>${clean} od ${total} ${plural(total, "rečenice", "rečenice", "rečenica")} bez greške · ${fmtDuration(sec)}</p>
        </div>
      </section>

      ${reviewNotice(session.reviewSummary)}

      <div class="btn-row">
        ${withErrors.length ? `<button class="btn btn-primary" data-act="retryErrors">${icon("refresh")}<span>Ponovi promašene (${withErrors.length})</span></button>` : ""}
        <button class="btn ${withErrors.length ? "btn-ghost" : "btn-primary"}" data-act="retryAll">${icon("refresh")}<span>Ponovi celu</span></button>
        ${session.gen ? `<button class="btn btn-ghost" data-act="genAgain">${icon("sparkles")}<span>Nova generisana</span></button>` : ""}
        <a class="btn btn-ghost" href="#/">${icon("book")}<span>Lekcije</span></a>
      </div>

      <section class="panel">
        <h2>Pregled rečenica</h2>
        <ul class="result-list">
          ${session.items.map((it, i) => {
            const s = session.st[i];
            const tags = [
              s.typingWrong ? `<span class="tag bad">Kucanje: ${s.typingWrong}</span>` : "",
              s.speechWrong ? `<span class="tag bad">Govor: ${s.speechWrong}</span>` : "",
              s.choiceWrong ? `<span class="tag bad">Izbor: ${s.choiceWrong}</span>` : "",
              s.speechSkipped ? `<span class="tag">Govor preskočen</span>` : "",
              !isSolved(i) ? `<span class="tag bad">Nije urađeno</span>` : "",
            ].join("");
            return `<li class="${missed(i) ? "has-err" : ""}">
              <span class="rl-icon">${icon(missed(i) ? "x" : "check")}</span>
              <div><b>${esc(it.text)}</b><span class="muted">${esc(it.translation)}</span>${tags ? `<div class="tags">${tags}</div>` : ""}</div>
              <button class="icon-btn" data-act="sayResult" data-i="${i}" aria-label="Poslušaj">${icon("volume")}</button>
            </li>`;
          }).join("")}
        </ul>
      </section>
    </div>`;
}

function reviewNotice(sum) {
  if (!sum) return "";
  const parts = [];
  if (sum.added) parts.push(`<b>${sum.added}</b> ${plural(sum.added, "nova rečenica dodata je", "nove rečenice dodate su", "novih rečenica dodato je")} u ponavljanje – vraćaju se sutra`);
  if (sum.again) parts.push(`<b>${sum.again}</b> ${plural(sum.again, "rečenica se vraća", "rečenice se vraćaju", "rečenica se vraća")} na početak ponavljanja`);
  if (sum.promoted) parts.push(`<b>${sum.promoted}</b> ${plural(sum.promoted, "rečenica ide", "rečenice idu", "rečenica ide")} korak dalje – sledeći put kasnije`);
  if (sum.mastered) parts.push(`<b>${sum.mastered}</b> ${plural(sum.mastered, "rečenica je savladana", "rečenice su savladane", "rečenica je savladano")} 🎉`);
  if (!parts.length) return "";
  return `<div class="notice review-notice">${icon("refresh")}<div>${parts.join("<br>")}</div></div>`;
}

actions.sayResult = el => {
  const it = session.items[+el.dataset.i];
  const code = it.code || session.meta.code;
  playSentence(it.text, code, { rate: settings.rate, voiceName: settings.voices?.[code.slice(0, 2)] });
};
actions.retryAll = () => startSession({ title: session.title, content: session.content, lessonId: session.lessonId, gen: session.gen, lang: session.lang });
actions.retryErrors = () => {
  const keep = session.items.map((_, i) => i).filter(missed);
  const old = session;
  session = {
    ...old,
    items: keep.map(i => old.items[i]),
    st: keep.map(newItemState),
    index: 0, started: Date.now(), finished: false, saved: false,
    title: `${old.title} – greške`,
    reviewSummary: null,
  };
  go("#/vezba");
};
actions.genAgain = () => {
  genOpts = { ...genOpts, ...session.gen };
  if (genOpts.source === "ai" && aiEnabled()) {
    // AI traje nekoliko sekundi – pređi na generator i pokreni ga tamo (vidi se napredak).
    go("#/generator");
    setTimeout(() => actions.generate(), 0);
    return;
  }
  genResult = generateLesson({ ...genOpts, langs: genLangs() });
  startSession({ title: genResult.name, content: genResult.content, gen: { ...genOpts } });
};

// ====================================================================
// Istorija
// ====================================================================
function dayKey(d) { return new Date(d).toLocaleDateString("sv-SE"); }

function streak(history) {
  const days = new Set(history.map(h => dayKey(h.at)));
  let count = 0;
  const d = new Date();
  if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1);
  while (days.has(dayKey(d))) { count++; d.setDate(d.getDate() - 1); }
  return count;
}

function renderHistory() {
  const h = store.getHistory();
  const totalSentences = h.reduce((a, r) => a + (r.total || 0), 0);
  const totalClean = h.reduce((a, r) => a + (r.clean || 0), 0);
  const acc = totalSentences ? Math.round((totalClean / totalSentences) * 100) : 0;
  const rv = review.reviewStats();
  const fmt = iso => new Date(iso).toLocaleString("sr-Latn-RS", { day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" });

  view.innerHTML = `
    <div class="page narrow">
      <h1 class="page-title">${icon("book")} Istorija vežbanja</h1>
      <div class="stats">
        <div class="stat"><b>${h.length}</b><span>završenih vežbi</span></div>
        <div class="stat"><b>${totalSentences}</b><span>uvežbanih rečenica</span></div>
        <div class="stat"><b>${acc}%</b><span>bez greške</span></div>
        <div class="stat"><b>${streak(h)}</b><span>${plural(streak(h), "dan", "dana", "dana")} zaredom</span></div>
        <div class="stat"><b>${rv.total}</b><span>u ponavljanju${rv.due ? ` (${rv.due} danas)` : ""}</span></div>
        <div class="stat"><b>${rv.mastered}</b><span>savladanih rečenica</span></div>
      </div>
      ${h.length ? `
        <section class="panel">
          <ul class="history-list">
            ${h.slice(0, 60).map(r => `
              <li>
                <div class="hl-main"><b>${esc(r.title)}</b><span class="muted">${esc(r.source || "")} · ${fmt(r.at)}${r.seconds ? ` · ${fmtDuration(r.seconds)}` : ""}</span></div>
                <div class="hl-score ${r.clean === r.total ? "perfect" : ""}">${r.clean}/${r.total}</div>
              </li>`).join("")}
          </ul>
          <button class="btn btn-ghost btn-sm" data-act="clearHistory">${icon("trash")}<span>Obriši istoriju</span></button>
        </section>`
      : `<div class="empty">Ovde će se pojaviti tvoje završene vežbe. <a href="#/generator">Generiši prvu lekciju</a>.</div>`}
    </div>`;
}

actions.clearHistory = async () => {
  if (await confirmDialog({ title: "Obrisati istoriju?", text: "Sve zabeležene vežbe biće trajno obrisane sa ovog uređaja.", ok: "Obriši", danger: true })) {
    store.clearHistory();
    renderHistory();
  }
};

// ====================================================================
// Podešavanja
// ====================================================================
actions.settings = () => {
  const code = session && document.body.dataset.view === "player" ? (session.items[session.index]?.code || session.meta.code) : null;
  const voices = code ? voicesFor(code) : [];
  const langKey = code?.slice(0, 2);
  openDialog(`
    <form class="dlg-body settings">
      <h2 id="dlgTitle">Podešavanja</h2>
      <label class="switch"><input type="checkbox" name="requireSpeech" ${settings.requireSpeech ? "checked" : ""}/><span></span>
        <span>Vežbaj izgovor<small>Rečenica je rešena tek kad je i izgovoriš.${sttSupported ? "" : " (Ovaj browser ne podržava prepoznavanje govora.)"}</small></span></label>
      <label class="switch"><input type="checkbox" name="strictTyping" ${settings.strictTyping ? "checked" : ""}/><span></span>
        <span>Strogo kucanje<small>Proveravaju se velika slova i interpunkcija.</small></span></label>
      <label class="switch"><input type="checkbox" name="autoPlay" ${settings.autoPlay !== false ? "checked" : ""}/><span></span>
        <span>Automatski pusti sledeću rečenicu</span></label>
      <label class="switch"><input type="checkbox" name="autoNext" ${settings.autoNext ? "checked" : ""}/><span></span>
        <span>Automatski pređi na sledeću kad rešiš</span></label>
      <label class="field"><span>Tema</span>
        <select name="theme">
          <option value="auto" ${settings.theme === "auto" ? "selected" : ""}>Kao sistem</option>
          <option value="dark" ${settings.theme === "dark" ? "selected" : ""}>Tamna</option>
          <option value="light" ${settings.theme === "light" ? "selected" : ""}>Svetla</option>
        </select>
      </label>
      ${code ? `
        <label class="field"><span>Glas za ${esc(session.items[session.index]?.lang || session.meta.source)}</span>
          <select name="voice">
            <option value="">Automatski (najbolji dostupan)</option>
            ${voices.map(v => `<option value="${esc(v.name)}" ${settings.voices?.[langKey] === v.name ? "selected" : ""}>${esc(v.name)} (${esc(v.lang)})</option>`).join("")}
          </select>
          ${voices.length ? "" : `<small class="muted">Uređaj nema instaliran glas za ovaj jezik – izgovor može zvučati loše. Na telefonu dodaj glas u podešavanjima „Tekst u govor“.</small>`}
        </label>` : ""}
      <div class="dlg-actions"><button type="button" class="btn btn-primary" data-dlg="ok">Gotovo</button></div>
    </form>`);
  const form = dlg.querySelector("form");
  form.addEventListener("change", e => {
    const t = e.target;
    if (t.name === "voice") updateSettings({ voices: { ...settings.voices, [langKey]: t.value } });
    else updateSettings({ [t.name]: t.type === "checkbox" ? t.checked : t.value });
  });
  dlgCallback = () => { if (document.body.dataset.view === "player") refreshPlayer(); };
};

// ====================================================================
// Start
// ====================================================================
route();

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
