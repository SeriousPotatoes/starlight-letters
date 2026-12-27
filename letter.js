"use strict";
/* Starlight Letters: everything the person who opens the link sees.
   Text from a letter is only ever added with textContent, never as HTML. */
const $ = id => document.getElementById(id);
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* a drawing travels in the link as text: two characters per point on a 64 by 64 grid, "." between strokes */
const Doodle = (() => {
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  return {
    encode: strokes => strokes.filter(s => s.length).map(s => s.map(([x, y]) => A[x] + A[y]).join("")).join("."),
    decode: code => typeof code !== "string" ? [] : code.split(".").map(s => {
      const pts = [];
      for (let i = 0; i + 1 < s.length; i += 2) { const x = A.indexOf(s[i]), y = A.indexOf(s[i + 1]); if (x >= 0 && y >= 0) pts.push([x, y]); }
      return pts;
    }).filter(s => s.length)
  };
})();
const SONGS = { clair: "clair-de-lune.mp3", gymno: "gymnopedie.mp3", nocturne: "nocturne.mp3" };
/* who played each song; Clair de Lune is CC BY 3.0, so it must be credited wherever it plays */
const SONG_CREDITS = {
  clair: ["Clair de Lune, played by Laurens Goedhart", "https://commons.wikimedia.org/wiki/File:Clair_de_lune_(Claude_Debussy)_Suite_bergamasque.ogg", "CC BY 3.0", "https://creativecommons.org/licenses/by/3.0/", ", converted to MP3"],
  gymno: ["Gymnopédie No. 1, played by Robin Alciatore", "https://musopen.org", "public domain, via Musopen", "https://musopen.org", ""],
  nocturne: ["Nocturne Op. 9 No. 2, played by Frank Levy", "https://musopen.org", "public domain, via Musopen", "https://musopen.org", ""]
};

const Letter = (() => {
  const R = Math.random, TAU = Math.PI * 2;
  let letter = null, session = 0;

  /* a bunny, drawn once and reused everywhere */
  const bunnyOn = (x, c) => {
    x.fillStyle = c;
    for (const [a, b, rx, ry, t] of [[36, 44, 15, 12, 0], [23, 32, 10, 10, 0], [18, 15, 3.8, 10, -.25], [26, 14, 3.8, 10, .15], [51, 42, 4.5, 4.5, 0]]) {
      x.beginPath(); x.ellipse(a, b, rx, ry, t, 0, 7); x.fill();
    }
  };
  const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
  const sprite = (c, glow) => {
    const s = canvas(64, 64), x = s.getContext("2d");
    if (glow) { const g = x.createRadialGradient(32, 34, 2, 32, 34, 32); g.addColorStop(0, "rgba(255,255,255,.35)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }
    bunnyOn(x, c); return s;
  };

  /* ---------- the 3D sky ---------- */
  const heartAt = t => [16 * Math.sin(t) ** 3, 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)];
  const PALETTES = {
    rose: ["#ffb6d5", "#fff3fa", "#c3b2ff", "#ffe3a3", "#ff8fbf", "#ffd0e6"],
    midnight: ["#b9ccff", "#ffffff", "#8fa8ff", "#ffe3a3", "#d6c8ff", "#9fe0ff"],
    gold: ["#ffd49a", "#fff6ea", "#ffb35c", "#ffe3a3", "#ffc2a8", "#fff0c4"]
  };
  const hero = $("hero"), cv = $("space"), mem = $("mem");
  const sky = (() => {
    if (!window.THREE) return null;
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: false, alpha: true, powerPreference: "high-performance" }); } catch { return null; }
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, 1, .1, 600), group = new THREE.Group();
    const N = innerWidth < 700 ? 3600 : 7200;
    const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), speed = Float32Array.from({ length: N }, () => .018 + R() * .05);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const points = new THREE.Points(geo, new THREE.PointsMaterial({ size: N > 4000 ? .95 : 1.15, map: new THREE.CanvasTexture(sprite("#fff", true)), vertexColors: true, transparent: true, opacity: .72, depthWrite: false, blending: THREE.AdditiveBlending }));
    points.frustumCulled = false; group.add(points); scene.add(group);

    const onSphere = r => { const a = R() * TAU, b = Math.acos(2 * R() - 1); return [Math.sin(b) * Math.cos(a) * r, Math.cos(b) * r, Math.sin(b) * Math.sin(a) * r]; };
    const cloud = make => { const out = new Float32Array(N * 3); for (let i = 0; i < N; i++) out.set(make(i), i * 3); return out; };
    const dot = canvas(32, 32); { const x = dot.getContext("2d"), g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, "#fff"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 32, 32); }
    const far = new Float32Array(1400 * 3); for (let i = 0; i < 1400; i++) far.set(onSphere(180 + R() * 160), i * 3);
    const farGeo = new THREE.BufferGeometry(); farGeo.setAttribute("position", new THREE.BufferAttribute(far, 3));
    const dust = new THREE.Points(farGeo, new THREE.PointsMaterial({ size: 1.6, map: new THREE.CanvasTexture(dot), color: 0xfff3d1, transparent: true, depthWrite: false, opacity: .7 })); scene.add(dust);

    /* where every bunny goes for each shape */
    const wobble = () => (R() + R() + R() - 1.5) / 1.5;
    const T = {
      galaxy: cloud(i => {
        if (i % 12 === 0) { const p = onSphere(R() * 3.2); p[1] *= .7; return p; }
        const t = R() ** .7, a = (i % 3) * TAU / 3 + t * 5.2 + (R() - .5) * .7 * (1.1 - t * .6), r = t * 25 + 1.2;
        return [Math.cos(a) * r, wobble() * (1.7 * (1 - t) + .3), Math.sin(a) * r];
      }),
      heart: cloud(() => { const [x, y] = heartAt(R() * TAU), r = Math.sqrt(R()); return [x * r * .95, (y * r + 3) * .95, (R() - .5) * 7 * (1 - r * .55)]; })
    };
    const drawn = (w, h, draw, scale, depth) => {
      const x = canvas(w, h).getContext("2d", { willReadFrequently: true }); x.fillStyle = x.strokeStyle = "#fff"; draw(x);
      const d = x.getImageData(0, 0, w, h).data, P = [];
      for (let b = 0; b < h; b += 2) for (let a = 0; a < w; a += 2) if (d[(b * w + a) * 4 + 3] > 120) P.push([a, b]);
      if (P.length < 20) return T.heart;
      return cloud(() => { const p = P[R() * P.length | 0]; return [(p[0] - w / 2 + R() * 2) * scale, -(p[1] - h / 2 + R() * 2) * scale, (R() - .5) * depth]; });
    };
    T.bunny = drawn(300, 300, x => {
      x.translate(10, 20); x.scale(4.3, 4.3); bunnyOn(x, "#fff"); x.setTransform(1, 0, 0, 1, 0, 0);
      const crown = new Path2D("M78 128 L80 92 L96 112 L110 84 L124 112 L140 92 L142 128 Z");
      x.globalCompositeOperation = "destination-out"; x.lineWidth = 14; x.lineJoin = "round"; x.stroke(crown); x.fill(crown);
      x.globalCompositeOperation = "source-over"; x.fill(crown);
    }, .11, 5);
    /* the sender's drawing, centred and scaled to fill the sky */
    const sketch = strokes => {
      const all = strokes.flat(); if (!all.length) return T.heart;
      const xs = all.map(p => p[0]), ys = all.map(p => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0 || 1, h = Math.max(...ys) - y0 || 1;
      const S = 320, k = 250 / Math.max(w, h), ox = (S - w * k) / 2, oy = (S - h * k) / 2, at = ([x, y]) => [ox + (x - x0) * k, oy + (y - y0) * k];
      return drawn(S, S, x => {
        x.lineWidth = 13; x.lineCap = x.lineJoin = "round";
        for (const s of strokes) {
          if (s.length === 1) { const [a, b] = at(s[0]); x.beginPath(); x.arc(a, b, 8, 0, 7); x.fill(); continue; }
          x.beginPath(); s.forEach((p, i) => { const [a, b] = at(p); i ? x.lineTo(a, b) : x.moveTo(a, b); }); x.stroke();
        }
      }, .13, 4);
    };
    /* "I love you" keeps its second line; anything long is split in two near the middle */
    const lines = phrase => {
      if (/^i love you$/i.test(phrase)) return [["I love you", 170], ["with my whole heart", 130]];
      const ch = [...phrase];
      if (ch.length <= 14 || !ch.includes(" ")) return [[phrase, 190]];
      const mid = ch.length / 2, cut = ch.reduce((best, c, i) => c === " " && Math.abs(i - mid) < Math.abs(best - mid) ? i : best, -1);
      return [[ch.slice(0, cut).join(""), 170], [ch.slice(cut + 1).join(""), 170]];
    };
    const words = lines => {                       // each line is shrunk to fit, then drawn in bunnies
      const W = 1150, x0 = canvas(8, 8).getContext("2d"), font = s => `700 ${s}px Caveat, cursive`;
      const sized = lines.map(([t, max]) => { x0.font = font(max); return [t, Math.min(max, max * (W - 40) / Math.max(1, x0.measureText(t).width))]; });
      const wide = Math.max(...sized.map(([t, s]) => { x0.font = font(s); return x0.measureText(t).width; }), 420);
      const H = sized.reduce((a, [, s]) => a + s * 1.05, 0) + 60;
      return drawn(W, Math.ceil(H), x => { x.textAlign = "center"; x.textBaseline = "middle"; let y = 30; for (const [t, s] of sized) { x.font = font(s); y += s * .52; x.fillText(t, W / 2, y); y += s * .53; } }, 40 / wide, 2.4);
    };

    let shape = "scatter", opened = false, yaw = 0, pitch = .42, spin = 0, drag = null, touched = -1e9, dist = 60, cam = 170, running = false, active = false, visible = true, last = 0, stars = [];
    const flat = () => shape !== "galaxy" && shape !== "scatter";
    const resize = () => { const w = hero.clientWidth, h = hero.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); dist = Math.max(56, 25 / (.52 * camera.aspect)); };
    new ResizeObserver(resize).observe(hero);
    cv.addEventListener("pointerdown", e => { drag = [e.clientX, e.clientY]; spin = 0; });
    addEventListener("pointermove", e => {
      if (!drag) return;
      spin = -(e.clientX - drag[0]) * .006; yaw += spin; pitch = Math.max(-.7, Math.min(1.1, pitch + (e.clientY - drag[1]) * .004));
      drag = [e.clientX, e.clientY]; touched = performance.now();
    });
    for (const n of ["pointerup", "pointercancel"]) addEventListener(n, () => { drag = null; });

    const v = new THREE.Vector3();
    function frame(n) {
      const dt = Math.min((n - last) / 1000, .05), f = dt * 60, to = T[shape]; last = n;
      if (to) {
        for (let i = 0; i < N; i++) { const k = reduce ? 1 : Math.min(1, speed[i] * f); for (let j = i * 3; j < i * 3 + 3; j++) pos[j] += (to[j] - pos[j]) * k; }
        geo.attributes.position.needsUpdate = true;
      }
      if (flat()) {
        group.rotation.y += (Math.round(group.rotation.y / TAU) * TAU - group.rotation.y) * (reduce ? 1 : .04 * f);
        if (!drag && n - touched > 1800) { yaw += (Math.round(yaw / TAU) * TAU - yaw) * .03 * f; pitch -= pitch * (reduce ? 1 : .03 * f); }
      } else if (!reduce) group.rotation.y += dt * .06;
      if (!drag) { yaw += spin; spin *= .94; }
      group.scale.setScalar(shape === "heart" && !reduce ? 1 + .045 * Math.max(0, Math.sin(n / 1000 * 5.2)) ** 8 : 1);
      cam += ((opened ? dist : 170) - cam) * (reduce ? 1 : .025 * f);
      camera.position.set(Math.sin(yaw) * Math.cos(pitch) * cam, Math.sin(pitch) * cam, Math.cos(yaw) * Math.cos(pitch) * cam); camera.lookAt(0, -cam * .075, 0);
      renderer.render(scene, camera);
      const show = opened && shape === "galaxy";
      stars.forEach((b, k) => {
        b.classList.toggle("on", show); if (!show) return;
        const a = k * TAU / stars.length + .6, r = 9 + (k * 5) % 12;
        v.set(Math.cos(a) * r, k % 2 ? .6 : -.6, Math.sin(a) * r); group.localToWorld(v); v.project(camera);
        const x = Math.max(24, Math.min(hero.clientWidth - 24, (v.x + 1) / 2 * hero.clientWidth));
        b.style.transform = `translate(${x.toFixed(1)}px,${((1 - v.y) / 2 * hero.clientHeight).toFixed(1)}px)`;
      });
    }
    const loop = n => { if (!active || !visible) { running = false; return; } frame(n); requestAnimationFrame(loop); };
    const wake = () => { if (!running && active && visible) { running = true; last = performance.now(); requestAnimationFrame(loop); } };
    new IntersectionObserver(es => { visible = es[es.length - 1].isIntersecting; wake(); }).observe(hero);

    return {
      start(d, buttons, phrase) {
        const pal = PALETTES[d.theme].map(c => new THREE.Color(c));
        for (let i = 0; i < N; i++) { pos.set(onSphere(60 + R() * 90), i * 3); const c = pal[R() * pal.length | 0]; col.set([c.r, c.g, c.b], i * 3); }
        geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
        stars = buttons; shape = "scatter"; opened = false; yaw = spin = 0; pitch = .42; cam = 170; active = true;
        T.name = T.love = T.day = T.heart;
        const mine = session;
        const ready = Promise.race([document.fonts.load("700 150px Caveat"), new Promise(r => setTimeout(r, 2500))]).catch(() => {});
        if (d.draw) T.drawing = sketch(Doodle.decode(d.draw));
        ready.then(() => { if (mine !== session) return; T.name = words([[d.to, 260]]); T.love = words(lines(phrase)); T.day = words([["happy", 170], ["birthday", 170]]); });
        resize(); wake();
      },
      open() { opened = true; },
      shape(id) { shape = id; if (!flat() && pitch < .2) pitch = .42; },
      stop() { active = false; }
    };
  })();

  const SHAPES = [
    ["galaxy", "our galaxy", "Every light up here is a bunny. There are thousands, and I'd give you every one."],
    ["heart", "my heart", "This is roughly what you did to mine."],
    ["name", "you", "Written in the stars, where it belongs."],
    ["bunny", "a bunny", "The crown is yours, really."],
    ["love", "the truth", "I didn't need the stars to say it, but they wanted to."]
  ];
  let captionTimer = 0;
  function setShape(id, now) {
    const s = shapeList().find(x => x[0] === id), cap = $("cap");
    cap.style.opacity = 0; clearTimeout(captionTimer);
    captionTimer = setTimeout(() => { cap.textContent = s[2]; cap.style.opacity = 1; }, now ? 0 : 250);
    for (const b of $("shapes").children) b.setAttribute("aria-pressed", b.dataset.id === id);
    sky?.shape(id); $("pop").hidden = true;
  }
  const shapeList = () => {
    const list = letter.occasion === "birthday" ? [SHAPES[0], ["day", "today", "The stars wanted to say it too."], ...SHAPES.slice(1)] : [...SHAPES];
    if (letter.draw && sky) list.splice(list.findIndex(s => s[0] === "heart") + 1, 0, ["drawing", letter.drawName || "something I drew", letter.drawNote || "I drew this myself, just for you."]);
    return list;
  };

  /* notes hidden in the stars */
  const SPOTS = [[16, 24], [83, 28], [14, 52], [86, 54], [50, 18]];
  let noteFrom = null;
  const closeNote = () => { $("pop").hidden = true; noteFrom?.focus(); };
  $("popClose").addEventListener("click", closeNote);
  addEventListener("keydown", e => { if (e.key === "Escape" && !$("pop").hidden) closeNote(); });
  const noteButtons = notes => notes.map((text, i) => {
    const b = document.createElement("button");
    b.type = "button"; b.setAttribute("aria-label", `A star with a note, ${i + 1} of ${notes.length}`);
    if (!sky) { b.className = "on"; b.style.left = SPOTS[i][0] + "%"; b.style.top = SPOTS[i][1] + "%"; }
    b.addEventListener("click", () => { noteFrom = b; b.classList.add("seen"); $("popText").textContent = text; $("pop").hidden = false; $("popClose").focus(); });
    return b;
  });

  /* ---------- sounds: a small harp, made in code ---------- */
  let ac = null, tune = 0, playing = false;
  const strings = {};
  const audio = () => {
    if (ac === null) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { ac = false; } }
    if (ac && ac.state === "suspended") ac.resume().catch(() => {});
    return ac;
  };
  function pluck(note, at, vol) {
    if (!strings[note]) {
      const sr = ac.sampleRate, n = Math.max(2, Math.round(sr / (440 * 2 ** ((note - 69) / 12)))), len = Math.floor(sr * 2.2), b = ac.createBuffer(1, len, sr), d = b.getChannelData(0);
      let p = 0, top = 0;
      for (let i = 0; i < n; i++) d[i] = p = p * .55 + (R() * 2 - 1) * .45;
      for (let i = n; i < len; i++) d[i] = (d[i - n] + d[i - n + 1]) * .4985;
      for (let i = 0; i < len; i++) top = Math.max(top, Math.abs(d[i]));
      for (let i = 0; i < len; i++) d[i] = d[i] / (top || 1) * Math.min(1, (len - i) / (sr * .4));
      strings[note] = b;
    }
    const src = ac.createBufferSource(), soft = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = strings[note]; soft.type = "lowpass"; soft.frequency.value = 3200; g.gain.value = vol;
    src.connect(soft).connect(g).connect(ac.destination); src.start(at);
  }
  const chime = (notes, gap, vol) => { if (audio()) notes.forEach((n, i) => pluck(n, ac.currentTime + .02 + i * gap, vol * (1 - i / (notes.length * 1.6)))); };
  /* the song: Debussy's Clair de Lune on a real piano (a public-domain recording), faded in and out */
  const song = new Audio(); song.loop = true; song.preload = "none"; song.volume = 0;
  const fadeTo = (v, ms, done) => {
    clearInterval(tune); const from = song.volume, t0 = performance.now();
    tune = setInterval(() => { const k = Math.min(1, (performance.now() - t0) / ms); song.volume = from + (v - from) * k; if (k >= 1) { clearInterval(tune); done?.(); } }, 50);
  };
  function music(on) {
    if (on && !song.src) return;
    playing = on;
    $("music").textContent = on ? "pause our song" : "play our song"; $("music").setAttribute("aria-pressed", on);
    if (on) { song.play().then(() => fadeTo(.7, 3000), () => music(false)); }
    else fadeTo(0, 700, () => song.pause());
  }
  $("music").addEventListener("click", () => music(!playing));
  document.addEventListener("visibilitychange", () => { if (document.hidden && playing) music(false); });

  /* ---------- tarot: real cards, every one of them good ---------- */
  const CARDS = [
    ["cups02", "Two of Cups", "Partnership, mutual love", "Two people offering each other their hearts. That's us. I'd trade cups with you forever."],
    ["cups03", "Three of Cups", "Celebration, friendship, joy", "Raised glasses and a reason to celebrate. Here's to you, and every happy day still ahead."],
    ["cups09", "Nine of Cups", "The wish card", "Readers call this the wish card. Whatever you wish for, I want to help it come true."],
    ["cups10", "Ten of Cups", "Lasting happiness, a joyful home", "A rainbow over a happy home. Being with you feels like this card."],
    ["empress", "The Empress", "Beauty, warmth, abundance", "A crown of stars, and it still wouldn't be enough for you."],
    ["strength", "Strength", "Courage, compassion", "Calming a lion with nothing but gentleness. The bravest heart with the softest touch. That's you."],
    ["temperance", "Temperance", "Balance, patience, peace", "Two different things meeting in perfect balance. I think that's what we are."],
    ["wands04", "Four of Wands", "Celebration, homecoming", "Garlands and a happy homecoming. Coming back to you feels exactly like this."],
    ["wands06", "Six of Wands", "Victory, pride", "The victory card. You deserve every win, and I'll be the loudest one cheering."],
    ["pents10", "Ten of Pentacles", "Love that lasts", "A life rich in every way, with love that lasts. That's what I see with you."]
  ];
  const star = (cx, cy, a, b) => Array.from({ length: 8 }, (_, k) => { const t = k * Math.PI / 4 - Math.PI / 2, q = k % 2 ? b : a; return `${(cx + Math.cos(t) * q).toFixed(1)},${(cy + Math.sin(t) * q).toFixed(1)}`; }).join(" ");
  const BACK = `<svg viewBox="0 0 100 172" aria-hidden="true"><rect width="100" height="172" fill="#2b1550"/><rect x="5" y="5" width="90" height="162" rx="6" fill="#3b1f66" stroke="#e9c77a" stroke-width="1.4"/><g fill="#c3b2ff" opacity=".55">${Array.from({ length: 22 }, (_, k) => `<circle cx="${12 + (k * 37) % 78}" cy="${12 + (k * 53) % 148}" r="${k % 3 ? .8 : 1.3}"/>`).join("")}</g><circle cx="50" cy="86" r="26" fill="#ffe3a3"/><circle cx="61" cy="80" r="24" fill="#3b1f66"/><polygon points="${star(50, 28, 7, 2.6)}" fill="#ffe3a3"/><polygon points="${star(50, 144, 7, 2.6)}" fill="#ffe3a3"/></svg>`;
  const el = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
  const spread = $("spread"), big = $("big"), flip = $("flip"), stage = $("stage");
  $("bigBack").innerHTML = BACK;
  let lastCard = -1;
  function deal(line) {
    spread.innerHTML = [-14, -7, 0, 7, 14].map((r, i) => `<button class="tc" type="button" aria-label="Card ${i + 1}, face down" style="--r:${r}deg;--y:${Math.abs(r) * 1.1}px;--to:${(2 - i) * 58}%">${BACK}</button>`).join("");
    spread.hidden = false; big.hidden = $("again").hidden = true; flip.classList.remove("on");
    $("reading").replaceChildren(el("p", "intro hand", line));
    if (!reduce) { spread.classList.remove("shuf"); void spread.offsetWidth; spread.classList.add("shuf"); }
  }
  spread.addEventListener("click", e => {
    /* the fan moves under the finger, so any tap on it counts */
    let i; do i = R() * CARDS.length | 0; while (i === lastCard);
    lastCard = i;
    const [file, name, meaning, line] = CARDS[i], img = new Image(330, 568), glare = el("div", "glare", "");
    img.src = `cards/${file}.jpg`; img.alt = `${name}, a Rider–Waite tarot card`;
    $("bigFace").replaceChildren(img, glare);
    spread.hidden = true; big.hidden = false; flip.classList.remove("on"); void flip.offsetWidth;
    setTimeout(() => flip.classList.add("on"), reduce ? 0 : 250);
    $("reading").replaceChildren(el("p", "pos hand", "what I think of you"), el("h3", "", name), el("p", "kw", meaning), el("p", "msg hand", line));
    $("again").hidden = false;
  });
  stage.addEventListener("pointermove", e => {
    if (big.hidden || reduce) return;
    const r = big.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    big.style.setProperty("--ry", `${((x - .5) * 22).toFixed(1)}deg`); big.style.setProperty("--rx", `${((.5 - y) * 16).toFixed(1)}deg`); big.style.setProperty("--gx", `${(100 - x * 100).toFixed(0)}%`);
  });
  stage.addEventListener("pointerleave", () => { big.style.setProperty("--ry", "0deg"); big.style.setProperty("--rx", "0deg"); });
  $("again").addEventListener("click", () => deal("Okay, shuffled. Ask again. I'm sure it'll be completely different this time."));

  /* ---------- flowers, grown from points ---------- */
  const garden = (() => {
    let renderer, scene, camera, mesh, running = false, visible = false, drag = null, turn = 0, tilt = .12, last = 0;
    const lerp = (a, b, t) => a + (b - a) * t;
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    function grow(kind) {
      const P = [], C = [], c = new THREE.Color(), light = V(-.4, .75, .55).normalize();
      const dab = (p, a, b, t, shade) => { c.set(a).lerp(new THREE.Color(b), Math.max(0, Math.min(1, t))).multiplyScalar(shade * (.88 + R() * .24)); P.push(p.x, p.y, p.z); C.push(c.r, c.g, c.b); };
      /* a petal is a curved sheet: u goes across it, v from base to tip */
      function petal(at, facing, o) {
        const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), facing);
        const point = (u, v) => {
          const w = o.width * Math.sin(Math.PI * Math.min(1, .12 + v * .8)) ** .7, out = o.inner + o.flare * v ** o.curve, a = o.turn + u * w / Math.max(out, .12) * .5;
          return V(Math.cos(a) * out, o.height * v - (o.droop || 0) * v ** 3 - Math.abs(u) ** 2 * .05, Math.sin(a) * out);
        };
        for (let i = 0; i < o.dots; i++) {
          const u = R() * 2 - 1, v = Math.sqrt(R()), p = point(u, v), n = point(u + .05, v).sub(p).cross(point(u, v + .05).sub(p)).normalize().applyQuaternion(q);
          const edge = Math.max(Math.abs(u), v) > .93 ? 1.22 : 1;
          dab(p.applyQuaternion(q).add(at), o.from, o.to, v + (R() - .5) * .2, (.5 + .55 * Math.abs(n.dot(light))) * edge * (o.shade || 1));
        }
      }
      function stem(a, b, bend, thick, dots, from = "#2f5b35", to = "#7fae6b") {
        const curve = new THREE.QuadraticBezierCurve3(a, bend, b);
        for (let i = 0; i < dots; i++) { const p = curve.getPoint(R()), t = R() * TAU; p.x += Math.cos(t) * thick; p.z += Math.sin(t) * thick; dab(p, from, to, .5 + Math.cos(t - 2) * .5, .85); }
        return curve;
      }
      function leaf(at, dir, size) {
        const side = V(-dir.z, .15, dir.x).normalize();
        for (let i = 0; i < 520; i++) { const v = R(), u = (R() * 2 - 1) * Math.sin(Math.PI * v ** .8) * .3, p = at.clone().addScaledVector(dir, v * size).addScaledVector(side, u * size); p.y -= v * v * size * .35 - Math.abs(u) * size * .35; dab(p, "#264d2d", "#8dbb74", Math.abs(u) < .012 ? 1 : .35 + v * .3, .9); }
      }
      const tie = V(0, -3.1, 0), foot = () => V((R() - .5) * 1.1, -5.2, (R() - .5) * 1.1);
      const heads = [[0, 0], ...Array.from({ length: 5 }, (_, i) => [i * TAU / 5 + .3, 1.65]), ...(kind === "tulips" ? [] : Array.from({ length: 7 }, (_, i) => [i * TAU / 7, 2.75]))];
      if (kind === "blossom") {
        for (let b = 0; b < 7; b++) {
          const a = b * TAU / 7 + R() * .4, r = 1.1 + R() * 1.5, tip = V(Math.cos(a) * r * 1.25, 1.1 + R() * 1.3, Math.sin(a) * r * 1.25);
          const branch = stem(foot().multiplyScalar(.9), tip, V(Math.cos(a) * .3, -.4, Math.sin(a) * .3), .06, 1500, "#6b4636", "#b98a70");
          for (let k = 0; k < 15; k++) {
            const at = branch.getPoint(.45 + .55 * k / 14).add(V((R() - .5) * .75, (R() - .5) * .75, (R() - .5) * .75)), face = V(at.x * .4 + R() - .5, .5 + R() * .7, at.z * .4 + R() - .2).normalize();
            for (let n = 0; n < 5; n++) petal(at, face, { turn: n * TAU / 5, inner: .05, flare: .42, curve: .9, height: .13, width: .42, dots: 75, from: "#ff9cc0", to: "#fff1f6" });
            for (let n = 0; n < 14; n++) dab(at.clone().addScaledVector(face, .12 + R() * .08).add(V((R() - .5) * .14, (R() - .5) * .14, (R() - .5) * .14)), "#ffd76b", "#d8436f", R(), 1.1);
          }
        }
      } else heads.forEach(([a, r], h) => {
        const at = V(Math.cos(a) * r, 1.75 - r * r * .2 + (R() - .5) * .3, Math.sin(a) * r), face = V(at.x * .32, 1, at.z * .32).normalize();
        stem(foot(), at, tie.clone().setY(-1.6), .06, 700);
        if (kind === "tulips") {
          const [from, to] = [["#d8406f", "#ffc1d6"], ["#e8743a", "#ffe0a3"], ["#8d4fb8", "#e8c9ff"]][h % 3];
          for (let n = 0; n < 6; n++) petal(at, face, { turn: n * TAU / 6 + (n % 2) * .1, inner: .16, flare: .52 - (n % 2) * .08, curve: .42, height: 1.55, width: 1.05, dots: 700, from, to });
          for (let n = 0; n < 2; n++) { const t = R() * TAU; leaf(at.clone().multiplyScalar(.35).setY(-2.2), V(Math.cos(t) * .5, 1, Math.sin(t) * .5).normalize(), 2.6); }
        } else {
          for (let n = 0; n < 24; n++) { const t = n / 23; petal(at, face, { turn: n * 2.4, inner: .05 + t * .16, flare: lerp(.1, .86, t ** 1.2), curve: lerp(.5, .72, t), height: lerp(.95, .62, t), droop: t * .22, width: lerp(.55, 1.05, t), dots: Math.round(lerp(130, 330, t)), from: "#5a0618", to: n % 3 ? "#e0274f" : "#ff5a78", shade: lerp(.72, 1.05, t) }); }
          for (let n = 0; n < 5; n++) petal(at, face, { turn: n * TAU / 5, inner: .1, flare: .6, curve: 1, height: -.3, width: .3, dots: 60, from: "#264d2d", to: "#7fae6b" });
          if (h) for (let n = 0; n < 2; n++) { const t = a + (n ? .5 : -.5); leaf(at.clone().add(V(0, -.55, 0)), V(Math.cos(t), .1, Math.sin(t)).normalize(), 1.15); }
        }
      });
      /* ribbon */
      for (let i = 0; i < 2600; i++) { const t = R() * TAU, y = -3.1 + (R() - .5) * .5; dab(V(Math.cos(t) * .62, y, Math.sin(t) * .62), "#f2a5c0", "#fff0f5", .5 + Math.cos(t - 1) * .5, .95); }
      for (const s of [-1, 1]) for (let i = 0; i < 900; i++) { const t = R() * TAU, w = (R() - .5) * .26; dab(V(s * (.45 - Math.cos(t) * .45) , -3.05 + Math.sin(t) * .3 + s * 0, .66 + w), "#f2a5c0", "#fff0f5", R(), 1); dab(V(s * (.1 + R() * .12 + i / 900 * .45), -3.15 - i / 900 * 1.5, .66 + w * .6), "#e58fae", "#fff0f5", R(), .95); }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); return g;
    }
    const box = $("bouquet");
    function resize() { const w = box.clientWidth, h = box.clientHeight; if (!w || !renderer) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.position.z = Math.max(13.5, 9.5 / camera.aspect); camera.updateProjectionMatrix(); }
    const loop = n => {
      if (!visible || !mesh) { running = false; return; }
      if (!drag && !reduce) turn += Math.min((n - last) / 1000, .05) * .22;
      last = n; mesh.rotation.set(tilt, turn, 0); renderer.render(scene, camera); requestAnimationFrame(loop);
    };
    const wake = () => { if (!running && visible && mesh) { running = true; last = performance.now(); requestAnimationFrame(loop); } };
    box.addEventListener("pointerdown", e => { drag = [e.clientX, e.clientY]; });
    addEventListener("pointermove", e => { if (!drag) return; turn += (e.clientX - drag[0]) * .008; tilt = Math.max(-.2, Math.min(.9, tilt + (e.clientY - drag[1]) * .005)); drag = [e.clientX, e.clientY]; });
    for (const n of ["pointerup", "pointercancel"]) addEventListener(n, () => { drag = null; });
    new ResizeObserver(resize).observe(box);
    new IntersectionObserver(es => { visible = es[es.length - 1].isIntersecting; wake(); }).observe(box);
    return {
      show(kind) {
        if (!renderer) {
          renderer = new THREE.WebGLRenderer({ canvas: box, antialias: true, alpha: true }); renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
          scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(42, 1, .1, 60); camera.position.y = .2;
        }
        const s = canvas(32, 32), x = s.getContext("2d"); x.fillStyle = "#fff"; x.beginPath(); x.arc(16, 16, 15, 0, 7); x.fill();
        this.clear();
        mesh = new THREE.Points(grow(kind), new THREE.PointsMaterial({ size: .062, map: new THREE.CanvasTexture(s), vertexColors: true, alphaTest: .5 }));
        mesh.position.y = .9; scene.add(mesh); resize(); wake();
      },
      clear() { if (mesh) { scene.remove(mesh); mesh.geometry.dispose(); mesh.material.map.dispose(); mesh.material.dispose(); mesh = null; } }
    };
  })();
  const gift = $("gift");
  gift.addEventListener("click", () => {
    if (gift.classList.contains("open")) return;
    gift.classList.add("open"); chime([79, 84, 88, 91, 96], .09, .3);
    const mine = session;
    setTimeout(() => {
      if (mine !== session) return;
      gift.hidden = true; $("vase").hidden = false;
      try { garden.show(letter.flowers); } catch { $("vase").replaceChildren(el("p", "lead hand", "Your flowers are too shy for this screen, but I promise they're beautiful.")); }
    }, reduce ? 0 : 1000);
  });

  /* ---------- birthday cake ---------- */
  $("blow").addEventListener("click", () => {
    const out = $("cakeArt").classList.toggle("out");
    $("blow").textContent = out ? "light them again" : "make a wish, then blow";
    $("wish").textContent = out ? "wish received. it's already on its way." : "";
    if (out) rain(140);
  });

  /* ---------- the envelope, and vines that grow around the letter ---------- */
  const env = $("env"), paper = $("paper"), vines = $("vines");
  let grown = false;
  function openEnvelope() {
    if (env.classList.contains("open")) return;
    env.classList.add("open"); chime([72, 76, 79, 83, 84, 88, 91, 95, 96], .11, .28);
    const mine = session;
    setTimeout(() => {
      if (mine !== session) return;
      env.classList.add("gone");
      setTimeout(() => { if (mine !== session) return; env.hidden = true; paper.hidden = $("after").hidden = false; paper.focus({ preventScroll: true }); drawVines(!reduce); }, reduce ? 0 : 500);
    }, reduce ? 0 : 1700);
  }
  env.addEventListener("click", openEnvelope);
  env.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openEnvelope(); } });

  function drawVines(animate) {
    if (paper.hidden) return;
    const pad = innerWidth <= 600 ? 14 : 28, W = paper.clientWidth, H = paper.clientHeight;
    let seed = 7; const rr = () => (seed = seed * 16807 % 2147483647) / 2147483647, f = n => n.toFixed(1);
    vines.setAttribute("viewBox", `0 0 ${W + pad * 2} ${H + pad * 2}`);
    const x0 = pad - 3, y0 = x0, x1 = pad + W + 3, y1 = pad + H + 3, c = 22;
    const bloom = (x, y, s, col, core, d) => `<g transform="translate(${f(x)} ${f(y)})"><g class="fl" style="transition-delay:${d.toFixed(2)}s">${[0, 72, 144, 216, 288].map(a => `<ellipse cy="${f(-s * .55)}" rx="${f(s * .42)}" ry="${f(s * .6)}" fill="${col}" transform="rotate(${a})"/>`).join("")}<circle r="${f(s * .28)}" fill="${core}"/></g></g>`;
    let stems = "", leaves = "", flowers = "";
    [[[x0, y1 - 40], [x0, y0 + c], [x0 + c, y0], [x0 + W * .62, y0]], [[x1, y0 + 60], [x1, y1 - c], [x1 - c, y1], [x1 - W * .55, y1]]].forEach((route, side0) => {
      const pts = []; let total = 0, side = 1, nextLeaf = 10, nextFlower = side0 ? 90 : 60;
      for (let k = 0; k < 3; k++) {
        const [a, b] = [route[k], route[k + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / L, ty = (b[1] - a[1]) / L;
        for (let s = 0; s < L; s += 5) { const w = Math.sin((total + s) / 26) * 4.5; pts.push([a[0] + tx * s - ty * w, a[1] + ty * s + tx * w, total + s, tx, ty]); }
        total += L;
      }
      stems += `<path class="stem" d="M${pts.map(p => f(p[0]) + " " + f(p[1])).join(" L")}" style="stroke-dasharray:${total.toFixed(0)};stroke-dashoffset:${animate ? total.toFixed(0) : 0}"/>`;
      for (const [x, y, d, tx, ty] of pts) {
        const delay = d / total * 3 + .2;
        if (d >= nextLeaf) {
          side = -side;
          leaves += `<g transform="translate(${f(x)} ${f(y)}) rotate(${(Math.atan2(ty, tx) * 180 / Math.PI + side * (55 + rr() * 20)).toFixed(0)}) scale(${(.7 + rr() * .5).toFixed(2)})"><path class="lf" d="M0 0 C4 -6 12 -6 16 0 C12 6 4 6 0 0 Z" fill="${rr() < .5 ? "#6f9a62" : "#8bb47c"}" style="transition-delay:${delay.toFixed(2)}s"/></g>`;
          nextLeaf = d + 22 + rr() * 16;
        }
        if (d >= nextFlower) { const o = rr() < .5 ? 7 : -7; flowers += bloom(x - ty * o, y + tx * o, 8 + rr() * 5, ["#ffc2d9", "#fbe3ee", "#f590b4"][rr() * 3 | 0], rr() < .5 ? "#f6cdb0" : "#ffd27a", delay + .3); nextFlower = d + 95 + rr() * 70; }
      }
    });
    vines.innerHTML = stems + leaves + flowers;      // numbers and fixed colors only, no text from the letter
    vines.classList.toggle("grow", !animate); grown = true;
    if (animate) requestAnimationFrame(() => requestAnimationFrame(() => { vines.classList.add("grow"); vines.querySelectorAll(".stem").forEach(s => { s.style.strokeDashoffset = 0; }); }));
  }
  let paperWidth = 0;
  new ResizeObserver(() => { const w = paper.clientWidth; if (grown && w && paperWidth && w !== paperWidth) drawVines(false); paperWidth = w; }).observe(paper);

  /* ---------- falling bunnies and petals ---------- */
  const rc = $("rain"), rg = rc.getContext("2d"), COLORS = ["#fff3fa", "#ffb6d5", "#c3b2ff", "#ffe3a3", "#ffd0e6"].map(c => sprite(c));
  let falling = [], raf = 0, then = 0;
  const sizeRain = () => { const d = Math.min(devicePixelRatio || 1, 2); rc.width = innerWidth * d; rc.height = innerHeight * d; rg.setTransform(d, 0, 0, d, 0, 0); };
  addEventListener("resize", sizeRain);
  function fall(n) {
    const dt = Math.min((n - then) / 1000, .05); then = n; rg.clearRect(0, 0, innerWidth, innerHeight);
    falling = falling.filter(b => (b.life -= dt) > 0 && b.y < innerHeight + 40);
    for (const b of falling) { b.y += b.vy * dt; b.x += Math.sin(n / 500 + b.p) * 30 * dt; b.a += b.va * dt; rg.save(); rg.globalAlpha = Math.min(1, b.life); rg.translate(b.x, b.y); rg.rotate(b.a); rg.drawImage(b.c, -b.s / 2, -b.s / 2, b.s, b.s); rg.restore(); }
    raf = falling.length ? requestAnimationFrame(fall) : 0;
  }
  function rain(n) {
    if (reduce) return;
    sizeRain();
    for (let i = 0; i < n; i++) falling.push({ x: R() * innerWidth, y: -30 - R() * innerHeight * 1.1, vy: 70 + R() * 90, p: R() * 6, a: (R() - .5) * .6, va: (R() - .5) * .8, life: 14, s: 18 + R() * 22, c: COLORS[R() * 5 | 0] });
    if (!raf) { then = performance.now(); raf = requestAnimationFrame(fall); }
  }
  $("rainBtn").addEventListener("click", () => { rain(220); $("rainBtn").textContent = "I love you, " + letter.to; });
  if (!reduce) $("petals").innerHTML = Array.from({ length: innerWidth < 700 ? 7 : 12 }, () => `<i style="left:${(R() * 100).toFixed(1)}%;--s:${(9 + R() * 8).toFixed(1)}px;--d:${(16 + R() * 14).toFixed(1)}s;--w:${(-R() * 30).toFixed(1)}s;--x1:${((R() - .5) * 90).toFixed(0)}px;--x2:${((R() - .5) * 90).toFixed(0)}px"></i>`).join("");

  /* a soft little pluck whenever they tap something (the gift and envelope have their own tunes) */
  $("read").addEventListener("click", e => {
    const b = e.target.closest("button,[role=button]");
    if (!b || b.id === "gift" || b.id === "env" || b.id === "open" || b.disabled || !audio()) return;
    const n = [84, 86, 88, 91, 93][R() * 5 | 0]; pluck(n, ac.currentTime + .01, .26); if (R() < .5) pluck(n + 7, ac.currentTime + .07, .12);
  }, true);

  /* ---------- opening a letter ---------- */
  /* a letter can stay sealed until a day the sender picked; it is a surprise, not a lock */
  let waitTimer = 0;
  const today = () => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`; };
  const until = ymd => { const [y, m, d] = ymd.split("-").map(Number), ms = new Date(y, m - 1, d) - new Date(); return ms; };
  function sealed(d, preview) {
    clearInterval(waitTimer);
    const wait = $("wait"), btn = $("open");
    const tick = () => {
      const ms = d.opens && !preview ? until(d.opens) : 0;
      if (ms <= 0) { wait.hidden = true; btn.disabled = false; btn.textContent = "open it"; $("read").classList.remove("sealed"); clearInterval(waitTimer); return; }
      const days = Math.floor(ms / 864e5), hours = Math.floor(ms / 36e5) % 24, mins = Math.max(1, Math.floor(ms / 6e4) % 60);
      const [y, m, dd] = d.opens.split("-").map(Number), when = new Date(y, m - 1, dd).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
      wait.textContent = `this one opens on ${when}. ` + (days ? `${days} day${days === 1 ? "" : "s"} and ${hours} hour${hours === 1 ? "" : "s"} to go.` : hours ? `${hours} hour${hours === 1 ? "" : "s"} and ${mins} minute${mins === 1 ? "" : "s"} to go.` : `${mins} minute${mins === 1 ? "" : "s"} to go.`);
      wait.hidden = false; btn.disabled = true; btn.textContent = "not yet"; $("read").classList.add("sealed");
    };
    tick(); waitTimer = setInterval(tick, 30000);
  }
  $("open").addEventListener("click", () => {
    $("gate").classList.add("gone"); mem.inert = false; music(true); sky?.open();
    setShape(letter.occasion === "birthday" ? "day" : "galaxy", true);
    if (letter.occasion === "birthday") setTimeout(rain, 700, 120);
    const mine = session; setTimeout(() => { if (mine === session) $("gate").hidden = true; }, reduce ? 0 : 1300);
  });

  function stop() { session++; music(false); sky?.stop(); garden.clear(); falling = []; grown = false; clearTimeout(captionTimer); clearInterval(waitTimer); }
  function open(d, greeting, opts = {}) {
    stop(); letter = d; sealed(d, opts.preview);
    const file = SONGS[d.song || "clair"]; if (file) { if (!song.src.endsWith(file)) song.src = file; } else song.removeAttribute("src");
    $("music").hidden = !file;
    const credit = SONG_CREDITS[d.song || "clair"], sc = $("songCredit");
    sc.replaceChildren();
    if (credit && file) {
      const link = (text, href) => { const a = document.createElement("a"); a.textContent = text; a.href = href; a.rel = "noopener"; return a; };
      sc.append("Music: ", link(credit[0], credit[1]), " (", link(credit[2], credit[3]), ")" + credit[4] + ".");
    }
    const birthday = d.occasion === "birthday", from = d.from || "someone who loves you";
    $("gateText").textContent = `${greeting}, ${d.to}`;
    $("gate").hidden = false; $("gate").classList.remove("gone");
    $("for").textContent = "for " + d.to; $("cap").textContent = "";
    $("tip").textContent = (d.notes.length ? "every glowing star has a little note in it. " : "") + "there's more for you further down.";
    $("shapes").replaceChildren(...shapeList().map(([id, label]) => { const b = el("button", "", label); b.type = "button"; b.dataset.id = id; b.setAttribute("aria-pressed", "false"); b.addEventListener("click", () => setShape(id)); return b; }));
    $("shapes").hidden = !sky; cv.hidden = !sky;
    const stars = noteButtons(d.notes); mem.replaceChildren(...stars); mem.inert = true; $("pop").hidden = true;
    $("tarot").hidden = !d.cards; deal("Think of me, and pick the card that pulls at you.");
    $("garden").hidden = d.flowers === "none"; gift.classList.remove("open"); gift.hidden = false; $("vase").hidden = true;
    $("cake").hidden = !birthday; $("cakeT").textContent = "Happy birthday, " + d.to; $("cakeArt").classList.remove("out"); $("blow").textContent = "make a wish, then blow"; $("wish").textContent = "";
    env.classList.remove("open", "gone"); env.hidden = false; paper.hidden = $("after").hidden = true; vines.replaceChildren(); vines.classList.remove("grow");
    $("sheet").textContent = $("dear").textContent = `Dear ${d.to},`; $("body").textContent = d.letter; $("sig").textContent = d.sign ? `${d.sign.replace(/,$/, "")},\n${from}` : from;
    $("rainBtn").textContent = "one last thing"; $("foot").textContent = `made for ${d.to}, by ${from}`;
    sky?.start(d, stars, opts.words || "I love you"); scrollTo(0, 0);
  }
  return { open, stop };
})();
