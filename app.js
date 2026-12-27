"use strict";
/* Starlight Letters: the whole letter lives in the part of the link after "#".
   Browsers never send that part to the web server. */
const $ = id => document.getElementById(id);
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

const OCCASIONS = {
  just: ["Just because", "This is for you"],
  birthday: ["Birthday", "Happy birthday"],
  anniversary: ["Anniversary", "Happy anniversary"],
  valentine: ["Valentine's Day", "Happy Valentine's Day"],
  miss: ["I miss you", "I miss you"],
  thanks: ["Thank you", "Thank you for being you"]
};
const THEMES = { rose: "Rose", midnight: "Midnight", gold: "Gold" };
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
  occasion: $("occasion").value, theme, notes: [...$("notes").children].map(n => n.value)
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
$("preview").onclick = () => { if (ready()) { show("read"); openLetter(draft()); $("back").hidden = false; } };
$("back").onclick = () => { sky.stop(); show("write"); };
addEventListener("beforeunload", e => { if (unsaved && $("letter").value.trim()) e.preventDefault(); });

/* ---------- the sky ---------- */
const sky = (() => {
  const cv = $("sky"), x = cv.getContext("2d");
  const N = innerWidth < 700 ? 700 : 1300;
  const dots = Array.from({ length: N }, () => ({ x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, s: .5 + Math.random(), p: Math.random() * 6.283, v: .02 + Math.random() * .035, free: Math.random() < .22 }));
  let raf = 0, timer = 0, w = 0, h = 0, visible = true, glow = null, shapes = [], step = 0;

  const scatter = () => { const a = Math.random() * 6.283, r = .5 + Math.random() * 1.5; return [Math.cos(a) * r * 1.3, Math.sin(a) * r, Math.random() * 1.4 - .7]; };
  const heart = () => {
    const t = Math.random() * 6.283, k = Math.random() < .6 ? 1 : Math.sqrt(Math.random());
    return [16 * Math.sin(t) ** 3 / 21 * k, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 21 * k, (Math.random() - .5) * .22];
  };
  function word(text) {                          // points spread along the letters of a word
    const c = document.createElement("canvas"); c.width = 900; c.height = 260;
    const g = c.getContext("2d", { willReadFrequently: true }), font = s => `700 ${s}px Caveat, cursive`;
    g.font = font(200);
    g.font = font(Math.min(200, 200 * 840 / g.measureText(text).width));
    const half = Math.max(g.measureText(text).width / 2, 170);   // short names still fill the sky
    g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, 450, 130);
    const px = g.getImageData(0, 0, 900, 260).data, pts = [];
    for (let j = 0; j < 260; j += 3) for (let i = 0; i < 900; i += 3) if (px[(j * 900 + i) * 4 + 3] > 128) pts.push([(i - 450) / half, (j - 130) / half]);
    return () => { if (!pts.length) return heart(); const p = pts[Math.random() * pts.length | 0]; return [p[0] * .98, p[1] * .98, (Math.random() - .5) * .05]; };
  }
  function form(make) { for (const d of dots) [d.tx, d.ty, d.tz] = d.free ? scatter() : make(); }
  function size() {
    const r = cv.getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, 2);
    w = r.width; h = r.height; cv.width = w * k; cv.height = h * k; x.setTransform(k, 0, 0, k, 0, 0);
    if (reduce && w) draw(0);
  }
  function tint() {
    glow = document.createElement("canvas"); glow.width = glow.height = 32;
    const g = glow.getContext("2d"), r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    r.addColorStop(0, "#fff"); r.addColorStop(.25, getComputedStyle(document.body).getPropertyValue("--accent").trim()); r.addColorStop(1, "transparent");
    g.fillStyle = r; g.fillRect(0, 0, 32, 32);
  }
  function draw(t) {
    x.clearRect(0, 0, w, h); x.globalCompositeOperation = "lighter";
    const turn = reduce ? 0 : Math.sin(t / 4200) * .3, c = Math.cos(turn), s = Math.sin(turn), R = Math.min(w * .44, h * .34);
    for (const d of dots) {
      if (reduce) { d.x = d.tx; d.y = d.ty; d.z = d.tz; }
      else { d.x += (d.tx - d.x) * d.v; d.y += (d.ty - d.y) * d.v; d.z += (d.tz - d.z) * d.v; }
      const X = d.x * c + d.z * s, Z = d.z * c - d.x * s, k = 2.4 / (2.4 + Z), q = d.s * k * 5.5;
      x.globalAlpha = .55 + (reduce ? .3 : .4 * Math.sin(t / 600 + d.p));
      x.drawImage(glow, w / 2 + X * R * k - q, h * .42 + d.y * R * k - q, q * 2, q * 2);
    }
  }
  function loop(t) { draw(t); raf = visible ? requestAnimationFrame(loop) : 0; }
  function next() { form(shapes[step++ % shapes.length]); if (reduce) draw(0); }
  addEventListener("resize", size);
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible && !raf && timer && !reduce) raf = requestAnimationFrame(loop);
  }).observe(cv);

  return {
    async start(name) {
      this.stop(); tint();
      form(scatter); for (const d of dots) { d.x = d.tx; d.y = d.ty; d.z = d.tz; }
      size();
      await document.fonts.load("700 100px Caveat").catch(() => {});
      shapes = [heart, word(name)]; step = 0;
      if (reduce) next(); else raf = raf || requestAnimationFrame(loop);
    },
    play() { clearInterval(timer); next(); if (!reduce) timer = setInterval(next, 7000); },
    stop() { cancelAnimationFrame(raf); clearInterval(timer); raf = timer = 0; }
  };
})();

/* ---------- reading ---------- */
const SPOTS = [[16, 20], [83, 26], [12, 58], [88, 60], [50, 11]];
let opener = null;
function openLetter(d) {
  setTheme(d.theme);
  const from = d.from || "someone who loves you";
  $("gateText").textContent = "A letter for " + d.to;
  $("headline").textContent = OCCASIONS[d.occasion][1] + ", " + d.to;
  $("tip").textContent = d.notes.length ? "Tap the glowing stars, then scroll down." : "There's a letter for you below.";
  $("dear").textContent = "Dear " + d.to + ",";
  $("body").textContent = d.letter;
  $("sig").textContent = from;
  $("gate").classList.remove("gone");
  $("pop").hidden = $("paper").hidden = $("back").hidden = true;
  $("env").hidden = false;
  $("stars").replaceChildren(...d.notes.map((note, i) => {
    const b = document.createElement("button");
    b.type = "button"; b.setAttribute("aria-label", "A star with a note, " + (i + 1) + " of " + d.notes.length);
    b.style.left = SPOTS[i][0] + "%"; b.style.top = SPOTS[i][1] + "%";
    b.onclick = () => { opener = b; b.classList.add("seen"); $("popText").textContent = note; $("pop").hidden = false; $("popClose").focus(); };
    return b;
  }));
  $("stars").inert = true;
  scrollTo(0, 0);
  sky.start(d.to);
}
$("open").onclick = () => { $("gate").classList.add("gone"); $("stars").inert = false; sky.play(); };
const closeNote = () => { $("pop").hidden = true; opener?.focus(); };
$("popClose").onclick = closeNote;
addEventListener("keydown", e => { if (e.key === "Escape" && !$("pop").hidden) closeNote(); });
$("env").onclick = () => { $("env").hidden = true; $("paper").hidden = false; $("paper").focus({ preventScroll: true }); $("paper").scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }); };
$("reply").onclick = $("fresh").onclick = () => { if (location.hash) location.hash = ""; else { sky.stop(); show("write"); } };

/* ---------- which page to show ---------- */
function show(id) { for (const m of ["write", "read", "broken"]) $(m).hidden = m !== id; scrollTo(0, 0); }
async function route() {
  const code = location.hash.slice(1);
  sky.stop();
  if (!code) return show("write");
  try { const d = await decode(code); show("read"); openLetter(d); }
  catch { show("broken"); }
}
addEventListener("hashchange", route);
setTheme("rose");
route();
