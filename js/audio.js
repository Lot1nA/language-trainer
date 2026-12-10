import { stripMarkers } from "./format.js";

const synth = window.speechSynthesis;
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

export const ttsSupported = !!synth && typeof SpeechSynthesisUtterance !== "undefined";
export const sttSupported = !!SR;

// ---------- Glasovi ----------
let voicesCache = [];
function refreshVoices() { if (ttsSupported) voicesCache = synth.getVoices(); }
if (ttsSupported) {
  refreshVoices();
  synth.addEventListener?.("voiceschanged", refreshVoices);
}

export function voicesFor(code) {
  refreshVoices();
  const prefix = code.slice(0, 2).toLowerCase();
  return voicesCache.filter(v => v.lang.replace("_", "-").toLowerCase().startsWith(prefix));
}

function pickVoice(code, preferredName) {
  const list = voicesFor(code);
  if (!list.length) return null;
  if (preferredName) {
    const v = list.find(v => v.name === preferredName);
    if (v) return v;
  }
  const exact = list.filter(v => v.lang.replace("_", "-").toLowerCase() === code.toLowerCase());
  const pool = exact.length ? exact : list;
  const score = v => (/natural|neural|premium|enhanced/i.test(v.name) ? 3 : 0) + (/google/i.test(v.name) ? 2 : 0) + (v.localService ? 0 : 1);
  return [...pool].sort((a, b) => score(b) - score(a))[0];
}

// ---------- Pištanje za praznine ----------
let ctx = null;
function audioCtx() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!ctx) ctx = new AC();
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}
// iOS zahteva da se zvuk "otključa" u okviru korisnikovog dodira.
export function unlockAudio() { audioCtx(); }

function beep(ms, token) {
  return new Promise(resolve => {
    const c = audioCtx();
    if (!c || token.cancelled) return setTimeout(resolve, token.cancelled ? 0 : ms);
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = "sine";
    osc.frequency.value = 660;
    const t = c.currentTime;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.12, t + 0.02);
    gain.gain.setValueAtTime(0.12, t + ms / 1000 - 0.03);
    gain.gain.linearRampToValueAtTime(0, t + ms / 1000);
    osc.connect(gain).connect(c.destination);
    osc.start(t);
    osc.stop(t + ms / 1000);
    const done = () => { clearInterval(poll); resolve(); };
    osc.onended = done;
    const poll = setInterval(() => { if (token.cancelled) { try { osc.stop(); } catch {} done(); } }, 50);
  });
}

function speakPart(text, code, rate, voiceName, token) {
  return new Promise(resolve => {
    if (token.cancelled || !text) return resolve();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = code;
    u.rate = rate;
    const v = pickVoice(code, voiceName);
    if (v) u.voice = v;
    let finished = false;
    const finish = () => { if (!finished) { finished = true; clearTimeout(guard); resolve(); } };
    u.onend = finish;
    u.onerror = finish;
    // Neki browseri nikad ne pošalju onend – zaštita od zaglavljivanja.
    const guard = setTimeout(finish, 2500 + (text.length * 160) / rate);
    token.onCancel = finish;
    synth.speak(u);
  });
}

let current = null;
export function stopAudio() {
  if (current) { current.cancelled = true; current.onCancel?.(); current = null; }
  if (ttsSupported) synth.cancel();
}

// Izgovara rečenicu; delovi u @...@ se zamenjuju pištanjem.
export async function playSentence(display, code, { rate = 1, voiceName = "" } = {}) {
  stopAudio();
  const token = { cancelled: false };
  current = token;
  unlockAudio();
  const parts = (display || "").split("@");
  for (let i = 0; i < parts.length && !token.cancelled; i++) {
    if (i % 2 === 0) {
      const clean = stripMarkers(parts[i]);
      if (/[\p{L}\p{N}]/u.test(clean)) {
        if (!ttsSupported) continue;
        await speakPart(clean, code, rate, voiceName, token);
      }
    } else {
      const letters = stripMarkers(parts[i]).length;
      await beep(Math.min(1600, Math.max(450, letters * 110)) / Math.max(0.6, rate), token);
    }
  }
  if (current === token) current = null;
  return !token.cancelled;
}

// ---------- Prepoznavanje govora ----------
let activeRec = null;
export function stopListening() {
  if (activeRec) { try { activeRec.abort(); } catch {} activeRec = null; }
}

// Vraća Promise<{ alternatives: string[] } | { error: string }>
export function listen(code) {
  stopAudio();
  stopListening();
  return new Promise(resolve => {
    if (!SR) return resolve({ error: "unsupported" });
    const rec = new SR();
    activeRec = rec;
    rec.lang = code;
    rec.interimResults = false;
    rec.continuous = false;
    rec.maxAlternatives = 5;
    let done = false;
    const finish = r => { if (!done) { done = true; if (activeRec === rec) activeRec = null; resolve(r); } };
    rec.onresult = e => {
      const res = e.results[0];
      const alts = [];
      for (let i = 0; i < res.length; i++) alts.push(res[i].transcript);
      finish({ alternatives: alts });
    };
    rec.onerror = e => finish({ error: e.error || "error" });
    rec.onend = () => finish({ error: "no-speech" });
    try { rec.start(); } catch (e) { finish({ error: "start-failed" }); }
  });
}
