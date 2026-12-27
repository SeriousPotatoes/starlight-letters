"use strict";
/* Starlight Letters: the whole letter lives in the part of the link after "#".
   Browsers never send that part to the web server. */

/* label, greeting on the cover, and what the stars spell unless the sender picks something */
const OCCASIONS = {
  just: ["Just because", "I made you something", "I love you"],
  birthday: ["Birthday", "Happy birthday", "I love you"],
  anniversary: ["Anniversary", "Happy anniversary", "I love you"],
  valentine: ["Valentine's Day", "Happy Valentine's Day", "be mine"],
  miss: ["I miss you", "I miss you", "I miss you"],
  thanks: ["Thank you", "Thank you for being you", "thank you"]
};
const THEMES = { rose: "Rose", midnight: "Midnight", gold: "Gold" };
const FLOWERS = { roses: "Red roses", tulips: "Tulips", blossom: "Cherry blossoms", none: "No flowers" };
const SONG_NAMES = { clair: "Clair de Lune (Debussy)", gymno: "Gymnopédie No. 1 (Satie)", nocturne: "Nocturne Op. 9 No. 2 (Chopin)", none: "No music" };
const LIMIT = { to: 24, from: 40, letter: 3000, note: 140, notes: 5, words: 40, sign: 60, drawName: 20, drawNote: 120, points: 600, bytes: 60000 };

/* ---------- letter <-> link ---------- */
const toB64 = bytes => {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const fromB64 = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));

async function readAll(stream) {
  const reader = stream.getReader(), parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > LIMIT.bytes) { reader.cancel().catch(() => {}); throw new Error("too big"); }
    parts.push(value);
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}

async function encode(letter) {
  const bytes = new TextEncoder().encode(JSON.stringify(letter));
  try {
    return "z" + toB64(await readAll(new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw"))));
  } catch { return "p" + toB64(bytes); }          // older browsers: a longer, uncompressed link
}

async function decode(code) {
  const kind = code[0], bytes = fromB64(code.slice(1));
  if (kind !== "z" && kind !== "p") throw new Error("unknown format");
  const plain = kind === "z"
    ? await readAll(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw")))
    : bytes;
  return clean(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(plain)));
}

/* A link can be edited by anyone, so check everything in it. */
function clean(d) {
  const text = (v, max) => (typeof v === "string" ? v.slice(0, max).trim() : "");
  const letter = {
    to: text(d.to, LIMIT.to), from: text(d.from, LIMIT.from), letter: text(d.letter, LIMIT.letter),
    occasion: Object.hasOwn(OCCASIONS, d.occasion) ? d.occasion : "just",
    theme: Object.hasOwn(THEMES, d.theme) ? d.theme : "rose",
    flowers: Object.hasOwn(FLOWERS, d.flowers) ? d.flowers : "roses",
    cards: d.cards !== false,
    notes: (Array.isArray(d.notes) ? d.notes : []).slice(0, LIMIT.notes).map(n => text(n, LIMIT.note)).filter(Boolean),
    words: text(d.words, LIMIT.words), sign: text(d.sign, LIMIT.sign),
    song: Object.hasOwn(SONG_NAMES, d.song) ? d.song : "clair",
    draw: typeof d.draw === "string" && /^[A-Za-z0-9_.-]{1,1400}$/.test(d.draw) ? d.draw : "",
    drawName: text(d.drawName, LIMIT.drawName), drawNote: text(d.drawNote, LIMIT.drawNote),
    opens: typeof d.opens === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d.opens) ? d.opens : ""
  };
  /* leave out what wasn't used, so links stay short and older links read the same */
  if (!letter.draw) letter.drawName = letter.drawNote = "";
  if (letter.song === "clair") delete letter.song;
  for (const k of ["words", "sign", "opens", "draw", "drawName", "drawNote"]) if (!letter[k]) delete letter[k];
  if (!letter.to || !letter.letter) throw new Error("incomplete");
  return letter;
}

/* ---------- writing ---------- */
let theme = "rose", unsaved = false;
function setTheme(t) {
  theme = document.body.dataset.theme = t;
  for (const b of $("themes").children) b.setAttribute("aria-pressed", b.dataset.t === t);
}
for (const [k, [label]] of Object.entries(OCCASIONS)) $("occasion").add(new Option(label, k));
for (const [k, label] of Object.entries(FLOWERS)) $("flowers").add(new Option(label, k));
for (const [k, label] of Object.entries(SONG_NAMES)) $("song").add(new Option(label, k));
for (const [k, label] of Object.entries(THEMES)) {
  const b = document.createElement("button");
  b.type = "button"; b.textContent = label; b.dataset.t = k;
  b.onclick = () => { setTheme(k); changed(); paintPad(); };
  $("themes").append(b);
}
for (let i = 1; i <= LIMIT.notes; i++) {
  const n = document.createElement("input");
  n.maxLength = LIMIT.note; n.setAttribute("aria-label", "Note " + i);
  if (i === 1) n.placeholder = "Your laugh. That's the whole note.";
  $("notes").append(n);
}
/* ---------- the drawing pad: strokes on a 64 by 64 grid ---------- */
const pad = $("pad"), pen = pad.getContext("2d");
pad.width = pad.height = 640;
let strokes = [], drawing = null;
const padCount = () => strokes.reduce((a, s) => a + s.length, 0);
function paintPad() {
  const r = pad.width / 64; pen.clearRect(0, 0, pad.width, pad.height);
  pen.strokeStyle = pen.fillStyle = getComputedStyle(document.body).getPropertyValue("--pink").trim() || "#ffb6d5";
  pen.lineWidth = r * 1.6; pen.lineCap = pen.lineJoin = "round";
  for (const s of strokes) {
    if (s.length === 1) { pen.beginPath(); pen.arc((s[0][0] + .5) * r, (s[0][1] + .5) * r, r * .9, 0, 7); pen.fill(); continue; }
    pen.beginPath(); s.forEach(([x, y], i) => i ? pen.lineTo((x + .5) * r, (y + .5) * r) : pen.moveTo((x + .5) * r, (y + .5) * r)); pen.stroke();
  }
  $("padHint").hidden = strokes.length > 0;
  $("padNote").textContent = padCount() >= LIMIT.points ? "That's plenty of drawing for the stars." : "";
}
const gridAt = e => { const b = pad.getBoundingClientRect(); return [Math.max(0, Math.min(63, Math.floor((e.clientX - b.left) / b.width * 64))), Math.max(0, Math.min(63, Math.floor((e.clientY - b.top) / b.height * 64)))]; };
pad.addEventListener("pointerdown", e => { if (padCount() >= LIMIT.points) return; pad.setPointerCapture(e.pointerId); drawing = [gridAt(e)]; strokes.push(drawing); paintPad(); });
pad.addEventListener("pointermove", e => {
  if (!drawing || padCount() >= LIMIT.points) return;
  const p = gridAt(e), q = drawing[drawing.length - 1];
  if (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) >= 1) { drawing.push(p); paintPad(); }
});
for (const n of ["pointerup", "pointercancel"]) pad.addEventListener(n, () => { if (drawing) { drawing = null; changed(); } });
$("undo").onclick = () => { strokes.pop(); paintPad(); changed(); };

/* ready-made shapes for anyone who'd rather not draw: points on the same 64 by 64 grid */
const curve = (n, f) => { const out = []; for (let i = 0; i <= n; i++) { const [x, y] = f(i / n); const p = [Math.round(Math.max(0, Math.min(63, x))), Math.round(Math.max(0, Math.min(63, y)))], q = out[out.length - 1]; if (!q || q[0] !== p[0] || q[1] !== p[1]) out.push(p); } return out; };
const ring = (cx, cy, r, a0 = 0, a1 = Math.PI * 2, n = 60) => curve(n, t => { const a = a0 + (a1 - a0) * t; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
const PRESETS = {
  heart: ["a heart", () => [curve(80, t => { const a = t * Math.PI * 2; return [32 + 1.55 * 16 * Math.sin(a) ** 3, 30 - 1.55 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))]; })]],
  star: ["a star", () => [curve(10, t => { const k = Math.round(t * 10), a = -Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 11 : 27; return [32 + Math.cos(a) * r, 34 + Math.sin(a) * r]; }).concat([[32, 7]])]],
  moon: ["the moon", () => [ring(32, 32, 24, -1.1, -Math.PI * 2 + 1.1, 70).concat(ring(52, 32, 23.3, 1.97, Math.PI * 2 - 1.97, 60))]],
  flower: ["a flower", () => [...Array.from({ length: 5 }, (_, k) => { const a = -Math.PI / 2 + k * Math.PI * 2 / 5; return ring(32 + Math.cos(a) * 13, 26 + Math.sin(a) * 13, 8, 0, Math.PI * 2, 30); }), ring(32, 26, 5, 0, Math.PI * 2, 20), curve(20, t => [32, 39 + t * 22]), curve(16, t => [32 - t * 10, 52 - Math.sin(t * Math.PI) * 6 - t * 2])]],
  infinity: ["forever", () => [curve(90, t => { const a = t * Math.PI * 2, d = 1 + Math.sin(a) ** 2; return [32 + 26 * Math.cos(a) / d, 32 + 26 * Math.sin(a) * Math.cos(a) / d]; })]],
  smile: ["a smile", () => [ring(32, 32, 26, 0, Math.PI * 2, 80), [[23, 25]], [[41, 25]], ring(32, 34, 13, .35, Math.PI - .35, 30)]]
};
/* "Call it" follows the shape they pick, until they type a name of their own */
let autoName = "";
for (const [k, [label]] of Object.entries(PRESETS)) {
  const b = document.createElement("button"); b.type = "button"; b.textContent = label; b.className = "quiet";
  b.onclick = () => {
    strokes = PRESETS[k][1]();
    const name = $("drawName").value;
    if (!name.trim() || name === autoName) { $("drawName").value = autoName = label; }
    paintPad(); changed();
  };
  $("presets").append(b);
}
$("clearPad").onclick = () => { strokes = []; paintPad(); changed(); };

const fields = () => ({
  to: $("to").value, from: $("from").value, letter: $("letter").value, sign: $("sign").value, words: $("words").value, opens: $("opens").value,
  song: $("song").value, draw: Doodle.encode(strokes), drawName: $("drawName").value, drawNote: $("drawNote").value,
  occasion: $("occasion").value, theme, flowers: $("flowers").value, cards: $("cards").checked, notes: [...$("notes").children].map(n => n.value)
});
const draft = () => clean(fields());

/* the draft is kept in this browser only, so a refresh or a closed tab doesn't lose it */
const KEY = "starlight-draft";
let saveTimer = 0;
const store = { get() { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch { return null; } },
  set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch {} }, clear() { try { localStorage.removeItem(KEY); } catch {} } };
function restore() {
  const d = store.get(); if (!d || typeof d !== "object") return;
  for (const k of ["to", "from", "letter", "sign", "words", "opens", "drawName", "drawNote"]) if (typeof d[k] === "string") $(k).value = d[k];
  if (Object.values(PRESETS).some(([label]) => label === d.drawName)) autoName = d.drawName;
  if (Object.hasOwn(SONG_NAMES, d.song)) $("song").value = d.song;
  if (typeof d.draw === "string") { strokes = Doodle.decode(d.draw); paintPad(); }
  if (Object.hasOwn(OCCASIONS, d.occasion)) $("occasion").value = d.occasion;
  if (Object.hasOwn(FLOWERS, d.flowers)) $("flowers").value = d.flowers;
  if (Object.hasOwn(THEMES, d.theme)) setTheme(d.theme);
  if (typeof d.cards === "boolean") $("cards").checked = d.cards;
  if (Array.isArray(d.notes)) [...$("notes").children].forEach((n, i) => { if (typeof d.notes[i] === "string") n.value = d.notes[i]; });
  if (d.words || d.opens || d.draw || (d.notes || []).some(Boolean)) for (const det of $("form").querySelectorAll("details")) det.open = true;
}
function hints() {
  const n = $("letter").value.length;
  $("count").textContent = n > LIMIT.letter * .8 ? `${LIMIT.letter - n} characters left` : "";
  $("words").placeholder = OCCASIONS[$("occasion").value][2];
}
function changed() {
  unsaved = true; $("done").hidden = true; hints();
  clearTimeout(saveTimer); saveTimer = setTimeout(() => store.set(fields()), 400);
}
$("form").addEventListener("input", changed);
$("startOver").onclick = () => {
  if ($("letter").value.trim() && !confirm("Start over? This clears the letter you're writing.")) return;
  clearTimeout(saveTimer); $("form").reset(); setTheme("rose"); strokes = []; paintPad(); store.clear(); unsaved = false; $("done").hidden = true; hints(); $("to").focus();
};

function ready() {
  for (const id of ["to", "from", "letter"]) $(id).setCustomValidity($(id).value.trim() ? "" : "Please fill this in.");
  return $("form").reportValidity();
}
$("form").addEventListener("input", e => e.target.setCustomValidity?.(""));
$("form").onsubmit = async e => {
  e.preventDefault();
  if (!ready()) return;
  const url = location.href.split("#")[0] + "#" + await encode(draft());
  $("link").value = url;
  $("long").hidden = url.length < 2000;
  $("copied").textContent = "";
  $("share").hidden = !navigator.share;
  $("done").hidden = false;
  $("done").scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
};
$("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText($("link").value);
    $("copied").textContent = "Copied. Paste it in a message to them.";
    unsaved = false;
  } catch {
    $("link").select();
    $("copied").textContent = "Couldn't copy automatically. The link is selected, so copy it yourself.";
  }
};
$("share").onclick = () => navigator.share({ url: $("link").value }).then(() => { unsaved = false; }, () => {});
$("preview").onclick = () => { if (ready()) { read(draft(), true); $("back").hidden = false; } };
$("back").onclick = () => { Letter.stop(); show("write"); };

/* ---------- which page to show ---------- */
function show(id) { for (const m of ["write", "read", "broken"]) $(m).hidden = m !== id; scrollTo(0, 0); }
function read(d, preview = false) { setTheme(d.theme); show("read"); $("back").hidden = true; Letter.open(d, OCCASIONS[d.occasion][1], { words: d.words || OCCASIONS[d.occasion][2], preview }); }
$("reply").onclick = $("fresh").onclick = () => { if (location.hash) location.hash = ""; else { Letter.stop(); show("write"); } };
async function route() {
  const code = location.hash.slice(1);
  Letter.stop();
  if (!code) return show("write");
  try { read(await decode(code)); } catch (e) { console.warn("Letter not opened:", e.message); show("broken"); }
}
addEventListener("hashchange", route);
setTheme("rose");
restore(); hints();
route();
