"use strict";
/* Starlight Letters: the whole letter lives in the part of the link after "#".
   Browsers never send that part to the web server. */

const OCCASIONS = {
  just: ["Just because", "I made you something"],
  birthday: ["Birthday", "Happy birthday"],
  anniversary: ["Anniversary", "Happy anniversary"],
  valentine: ["Valentine's Day", "Happy Valentine's Day"],
  miss: ["I miss you", "I miss you"],
  thanks: ["Thank you", "Thank you for being you"]
};
const THEMES = { rose: "Rose", midnight: "Midnight", gold: "Gold" };
const FLOWERS = { roses: "Red roses", tulips: "Tulips", blossom: "Cherry blossoms", none: "No flowers" };
const LIMIT = { to: 24, from: 40, letter: 3000, note: 140, notes: 5, bytes: 60000 };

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
    notes: (Array.isArray(d.notes) ? d.notes : []).slice(0, LIMIT.notes).map(n => text(n, LIMIT.note)).filter(Boolean)
  };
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
for (const [k, label] of Object.entries(THEMES)) {
  const b = document.createElement("button");
  b.type = "button"; b.textContent = label; b.dataset.t = k;
  b.onclick = () => { setTheme(k); changed(); };
  $("themes").append(b);
}
for (let i = 1; i <= LIMIT.notes; i++) {
  const n = document.createElement("input");
  n.maxLength = LIMIT.note; n.setAttribute("aria-label", "Note " + i);
  if (i === 1) n.placeholder = "Your laugh. That's the whole note.";
  $("notes").append(n);
}
const draft = () => clean({
  to: $("to").value, from: $("from").value, letter: $("letter").value,
  occasion: $("occasion").value, theme, flowers: $("flowers").value, cards: $("cards").checked, notes: [...$("notes").children].map(n => n.value)
});
function changed() { unsaved = true; $("done").hidden = true; }
$("form").addEventListener("input", changed);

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
$("preview").onclick = () => { if (ready()) { read(draft()); $("back").hidden = false; } };
$("back").onclick = () => { Letter.stop(); show("write"); };
addEventListener("beforeunload", e => { if (unsaved && $("letter").value.trim()) e.preventDefault(); });

/* ---------- which page to show ---------- */
function show(id) { for (const m of ["write", "read", "broken"]) $(m).hidden = m !== id; scrollTo(0, 0); }
function read(d) { setTheme(d.theme); show("read"); $("back").hidden = true; Letter.open(d, OCCASIONS[d.occasion][1]); }
$("reply").onclick = $("fresh").onclick = () => { if (location.hash) location.hash = ""; else { Letter.stop(); show("write"); } };
async function route() {
  const code = location.hash.slice(1);
  Letter.stop();
  if (!code) return show("write");
  try { read(await decode(code)); } catch (e) { console.warn("Letter not opened:", e.message); show("broken"); }
}
addEventListener("hashchange", route);
setTheme("rose");
route();
