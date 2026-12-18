/* =========================================================
   Chill zone: escena grande, reproductores, sonidos ambiente,
   respiración y temporizador. No crea reproductores nuevos:
   maneja los de Spotify y SoundCloud que ya viven en la app,
   así la música no se corta al cambiar de sección.
   ========================================================= */
const CH_SCENES = [["ola", "Ola", "webp"], ["orilla", "Orilla", "webp"], ["aurora", "Aurora", "webp"], ["remolino", "Remolino", "png"], ["espuma", "Explosión", "png"], ["brillo", "Brillo", "png"]];
const CH_SOUNDS = [
  ["olas", "Olas", "M2 9c2.5-2.5 4.5-2.5 7 0s4.5 2.5 7 0 4-2 6-.5M2 15c2.5-2.5 4.5-2.5 7 0s4.5 2.5 7 0 4-2 6-.5"],
  ["lluvia", "Lluvia", "M7 14a4 4 0 0 1-.5-8 5.5 5.5 0 0 1 10.6 1.2A3.5 3.5 0 0 1 17 14zM8 17l-1 3M12.5 17l-1 3M17 17l-1 3"],
  ["viento", "Viento", "M3 8h10a2.5 2.5 0 1 0-2.5-2.5M3 12h15a3 3 0 1 1-3 3M3 16h6"],
  ["fogata", "Fogata", "M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3.500 2-4.500 0 1.500 1 2.500 2 2.500 0-3-1-5 1-8zM4 21h16"],
  ["grillos", "Noche", "M20 14.500A8 8 0 0 1 9.500 4 8 8 0 1 0 20 14.500zM17 4v3M15.500 5.500h3"],
  ["marron", "Ruido marrón", "M3 10v4M7 6v12M11 3v18M15 7v10M19 10v4"],
];
const CH_TABS = [["musica", "Música"], ["ambiente", "Ambiente"], ["respirar", "Respirar"], ["foco", "Timer"]];
let chTab = "musica";
const CH_BREATH = { caja: ["Caja 4·4·4·4", [["Inhalá", 4, 1], ["Sostené", 4, 1], ["Exhalá", 4, .55], ["Sostené", 4, .55]]], calma: ["Calma 5·5", [["Inhalá", 5, 1], ["Exhalá", 5, .55]]], dormir: ["Dormir 4·7·8", [["Inhalá", 4, 1], ["Sostené", 7, 1], ["Exhalá", 8, .55]]] };
const chLs = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
const chSave = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
let chScene = chLs("manuhq-chscene", "ola");
const chMix = chLs("manuhq-chmix", {});           // volumen guardado de cada sonido
const chOn = {};                                  // sonidos que están sonando ahora
let chAc = null, chSp = { p: 0, d: 0 }, chSc = { p: 0, d: 0 };
let chBr = { mode: "caja", run: false, i: 0, t: null };
let chTm = { end: 0, left: 0, total: 0 };

/* ---------- Sonidos: se generan en el navegador, sin archivos ---------- */
function chNoise(kind) {
  const sr = chAc.sampleRate, n = sr * 8, buf = chAc.createBuffer(1, n, sr), d = buf.getChannelData(0);
  let last = 0;
  if (kind === "crickets") {
    for (let i = 0; i < n; i++) { const t = i / sr, chirp = (t % 0.9) < 0.36 && (t % 0.06) < 0.03 ? 1 : 0, far = ((t + .45) % 1.3) < 0.3 && (t % 0.05) < 0.025 ? .4 : 0; d[i] = Math.sin(2 * Math.PI * 4300 * t) * chirp * .25 + Math.sin(2 * Math.PI * 3700 * t) * far * .2; }
    return buf;
  }
  for (let i = 0; i < n; i++) {
    const w = Math.random() * 2 - 1;
    if (kind === "white") d[i] = w * .5;
    else { last = (last + .02 * w) / 1.02; d[i] = last * 3.2; }
  }
  if (kind === "fire") {
    for (let i = 0; i < n; i++) d[i] *= .45;
    for (let k = 0; k < 110; k++) { const at = Math.floor(Math.random() * (n - 900)), len = 60 + Math.random() * 700, a = .15 + Math.random() * .65; for (let j = 0; j < len; j++) d[at + j] += (Math.random() * 2 - 1) * a * Math.exp(-j / (len / 5)); }
  }
  const f = Math.floor(sr / 2);                 // funde el final con el principio para que el loop no haga "clic"
  for (let i = 0; i < f; i++) { const x = i / f; d[n - f + i] = d[n - f + i] * (1 - x) + d[i] * x; }
  const out = chAc.createBuffer(1, n - f, sr); out.getChannelData(0).set(d.subarray(f));
  return out;
}
function chStart(id) {
  chAc = chAc || new (window.AudioContext || window.webkitAudioContext)();
  chAc.resume();
  const src = chAc.createBufferSource(), gain = chAc.createGain(), extra = [];
  const filt = (type, f, q) => { const n = chAc.createBiquadFilter(); n.type = type; n.frequency.value = f; if (q) n.Q.value = q; return n; };
  const lfo = (rate, depth, target) => { const o = chAc.createOscillator(), g = chAc.createGain(); o.frequency.value = rate; g.gain.value = depth; o.connect(g).connect(target); o.start(); extra.push(o); };
  src.buffer = chNoise({ lluvia: "white", grillos: "crickets", fogata: "fire" }[id] || "brown"); src.loop = true;
  let node = src;
  const through = (x) => { node.connect(x); node = x; };
  if (id === "olas") { through(filt("lowpass", 700)); const sw = chAc.createGain(); sw.gain.value = .55; lfo(.11, .45, sw.gain); through(sw); }
  if (id === "lluvia") { through(filt("highpass", 700)); through(filt("lowpass", 6500)); }
  if (id === "viento") { const b = filt("bandpass", 420, .9); lfo(.07, 220, b.frequency); through(b); }
  if (id === "marron") through(filt("lowpass", 900));
  node.connect(gain).connect(chAc.destination); src.start();
  chOn[id] = { src, gain, extra };
}
const CH_MAX = { olas: .9, lluvia: .35, viento: 1.4, fogata: .9, grillos: .5, marron: .8 };
function chSet(id, v) {
  v = Math.max(0, Math.min(100, v));
  if (v > 0) { chMix[id] = v; if (!chOn[id]) chStart(id); chOn[id].gain.gain.setTargetAtTime((v / 100) * CH_MAX[id], chAc.currentTime, .15); }
  else if (chOn[id]) { const n = chOn[id]; delete chOn[id]; n.gain.gain.setTargetAtTime(0, chAc.currentTime, .1); setTimeout(() => { n.src.stop(); n.extra.forEach((o) => o.stop()); }, 600); }
  chSave("manuhq-chmix", chMix);
  const t = document.querySelector(`.ch-snd[data-snd="${id}"]`); if (!t) return;
  t.classList.toggle("on", !!chOn[id]);
  t.querySelector("input").value = chOn[id] ? v : chMix[id] || 50;
  t.querySelector("button").setAttribute("aria-pressed", !!chOn[id]);
}

/* ---------- Temporizador y respiración ---------- */
const chFmt = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
function chBell() {
  chAc = chAc || new (window.AudioContext || window.webkitAudioContext)(); chAc.resume();
  [528, 660, 792].forEach((f, i) => { const o = chAc.createOscillator(), g = chAc.createGain(), at = chAc.currentTime + i * .35; o.frequency.value = f; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(.18, at + .05); g.gain.exponentialRampToValueAtTime(.001, at + 2.2); o.connect(g).connect(chAc.destination); o.start(at); o.stop(at + 2.3); });
}
const chLeft = () => (chTm.end ? Math.max(0, Math.round((chTm.end - Date.now()) / 1000)) : chTm.left);
function chTick() {
  const now = new Date(), set = (id, t) => { const e = document.getElementById(id); if (e && e.textContent !== t) e.textContent = t; };
  set("ch-clock", now.toLocaleTimeString("es-UY", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }));
  if (chTm.end && chLeft() <= 0) { chTm = { end: 0, left: 0, total: 0 }; chBell(); toast("Se terminó el tiempo ✨"); }
  set("ch-tm", chFmt(chLeft()));
  const bar = document.getElementById("ch-tm-bar"); if (bar) bar.style.width = chTm.total ? (1 - chLeft() / chTm.total) * 100 + "%" : "0%";
}
setInterval(chTick, 1000);
function chBreathStep() {
  const [name, sec, size] = CH_BREATH[chBr.mode][1][chBr.i];
  const ball = document.getElementById("ch-ball"), txt = document.getElementById("ch-br-txt");
  if (ball) { ball.style.transitionDuration = sec + "s"; ball.style.transform = `scale(${size})`; }
  if (txt) txt.textContent = name;
  chBr.t = setTimeout(() => { chBr.i = (chBr.i + 1) % CH_BREATH[chBr.mode][1].length; chBreathStep(); }, sec * 1000);
}
function chBreathStop() { clearTimeout(chBr.t); chBr.run = false; chBr.i = 0; }

/* ---------- Vista ---------- */
const chBg = (u) => (u ? `style="background-image:url('${esc(u).replace(/&#39;/g, "%27")}')"` : "");
const chIco = { prev: "M6 5h2.5v14H6zM19 5.5v13L9.5 12z", play: "M8 5.5v13l11-6.5z", pause: "M7 5h3.5v14H7zM13.5 5H17v14h-3.5z", next: "M15.5 5H18v14h-2.5zM5 5.5v13l9.5-6.5z" };
function chPlayer(k) {
  const name = k === "sp" ? "Spotify" : "SoundCloud";
  const btn = (act, ico, label, cls = "") => `<button type="button" class="ch-btn ${cls}" data-act="chill-${act}" data-k="${k}" aria-label="${label}" title="${label}"><svg viewBox="0 0 24 24"><path d="${ico}"/></svg></button>`;
  return `<div class="card c-6 ch-player ch-${k}" id="ch-${k}">
    <div class="ch-art">${k === "sp" ? "♫" : "☁"}</div>
    <div class="ch-info">
      <div class="ch-top"><span class="ch-src">${name}</span><button class="ch-list" type="button" data-act="chill-list" data-k="${k}">Mi lista ↗</button></div>
      <b class="ch-title">—</b><span class="ch-sub"></span>
      <div class="ch-seek"><span class="mono ch-pos">0:00</span><input type="range" min="0" max="1000" value="0" data-chill="seek" data-k="${k}" aria-label="Avanzar en ${name}" /><span class="mono ch-dur">0:00</span></div>
      <div class="ch-ctl">${btn("prev", chIco.prev, "Anterior")}${btn("toggle", chIco.play, "Reproducir", "main")}${btn("next", chIco.next, "Siguiente")}
      ${k === "sc" ? `<input class="ch-vol" type="range" min="0" max="100" value="${scVol()}" data-chill="vol" aria-label="Volumen de SoundCloud" title="Volumen" />` : ""}</div>
    </div>
  </div>`;
}
function chTiles() {
  const tile = (k, x, cur, playing) => `<button type="button" class="ch-tile ${cur ? "on" : ""}" data-act="chill-pick" data-k="${k}" data-id="${x.id}">
    <span class="ch-cover" ${chBg(x.img)}>${x.img ? "" : "♪"}${cur && playing ? `<span class="eq on" aria-hidden="true"><i></i><i></i><i></i></span>` : ""}</span><b>${esc(k === "sc" ? scTitle(x) : x.name || "Spotify")}</b><small>${k === "sp" ? "Spotify" : "SoundCloud"}${x.folder ? " · " + esc(x.folder) : ""}</small></button>`;
  return S.music.map((x) => tile("sp", x, x.uri === nowM.uri, isPlaying)).join("") + S.sc.map((x) => tile("sc", x, x.url === scNow?.url, scPlaying)).join("")
    || `<p class="empty">Todavía no guardaste música. Abrí "Mi lista" en un reproductor y pegá links.</p>`;
}
function chSync() {
  const root = document.getElementById("chill-root"); if (!root) return;
  [["sp", spNow(), chSp], ["sc", scState(), chSc]].forEach(([k, o, pos]) => {
    const c = document.getElementById("ch-" + k); if (!c) return;
    const set = (s, t) => { const e = c.querySelector(s); if (e.textContent !== t) e.textContent = t; };
    set(".ch-title", o.title); set(".ch-sub", o.sub);
    const art = c.querySelector(".ch-art"), img = k === "sc" ? (o.img || "").replace("-large.", "-t500x500.") : o.img;
    if (art.dataset.img !== img) { art.dataset.img = img; art.style.backgroundImage = img ? `url("${img.replace(/"/g, "%22")}")` : ""; art.classList.toggle("has", !!img); }
    art.classList.toggle("has", !!img);
    c.classList.toggle("playing", !!o.on);
    const b = c.querySelector(".ch-btn.main"); b.querySelector("path").setAttribute("d", o.on ? chIco.pause : chIco.play); b.setAttribute("aria-label", o.on ? "Pausar" : "Reproducir");
    chPos(k, pos);
  });
  const g = document.getElementById("ch-tiles"), html = chTiles();
  if (g && g._k !== html) { g._k = html; g.innerHTML = html; }
}
function chPos(k, pos) {
  const c = document.getElementById("ch-" + k); if (!c) return;
  const r = c.querySelector("[data-chill=seek]");
  if (document.activeElement !== r) r.value = pos.d ? Math.round((pos.p / pos.d) * 1000) : 0;
  r.style.setProperty("--fill", r.value / 10 + "%");
  r.disabled = !pos.d;
  c.querySelector(".ch-pos").textContent = scTime(pos.p || 0); c.querySelector(".ch-dur").textContent = scTime(pos.d || 0);
}
function chillView() {
  const sc = CH_SCENES.find((x) => x[0] === chScene) || CH_SCENES[0], h = new Date().getHours();
  const hi = h < 6 ? "Noche tranquila" : h < 12 ? "Buen día, sin apuro" : h < 20 ? "Tarde para bajar un cambio" : "Buenas noches";
  setTimeout(() => { chSync(); chTick(); if (chBr.run) { clearTimeout(chBr.t); chBreathStep(); } S.music.forEach(enrich); S.sc.forEach(enrichSc); });
  const panel = (id, html) => `<section class="ch-panel" data-panel="${id}" ${chTab === id ? "" : "hidden"}>${html}</section>`;
  return `<div id="chill-root">
    <div class="ch-hero" id="ch-hero" style="background-image:linear-gradient(180deg,rgba(0,0,0,.28),rgba(0,0,0,0) 40%,rgba(0,0,0,.78)),url('fondos/${sc[0]}.${sc[2]}')">
      <div class="ch-hero-top"><h1>Chill zone</h1>
        <div class="ch-hero-tools"><div class="ch-scenes">${CH_SCENES.map(([k, n, e]) => `<button type="button" class="ch-scene ${k === sc[0] ? "on" : ""}" data-act="chill-scene" data-k="${k}" style="background-image:url('fondos/${k}.${e}')" aria-label="Escena ${n}" title="${n}"></button>`).join("")}</div>
        <button type="button" class="ch-full" data-act="chill-full" aria-label="Pantalla completa" title="Pantalla completa">⛶</button></div></div>
      <div class="ch-hero-mid"><span class="ch-clock" id="ch-clock">--:--</span><p>${hi}.</p></div>
    </div>
    <div class="ch-menu" role="tablist">${CH_TABS.map(([k, n]) => `<button type="button" role="tab" aria-selected="${chTab === k}" class="${chTab === k ? "on" : ""}" data-act="chill-tab" data-k="${k}">${n}</button>`).join("")}</div>
    ${panel("musica", `<div class="bento">${chPlayer("sp")}${chPlayer("sc")}</div>
      <div class="card ch-lib"><div class="card-head"><h2>Mi música</h2><span class="sub">Tocá una portada</span></div><div class="ch-tiles" id="ch-tiles"></div></div>`)}
    ${panel("ambiente", `<div class="card"><div class="card-head"><h2>Sonidos ambiente</h2><button class="btn btn-sm btn-ghost" type="button" data-act="chill-mute">Silenciar todo</button></div>
      <p class="small muted ch-note">Mezclalos entre sí y con la música. Siguen sonando si cambiás de sección.</p>
      <div class="ch-sounds">${CH_SOUNDS.map(([k, n, ic]) => `<div class="ch-snd ${chOn[k] ? "on" : ""}" data-snd="${k}"><button type="button" data-act="chill-snd" data-k="${k}" aria-pressed="${!!chOn[k]}"><span class="ch-snd-ic"><svg viewBox="0 0 24 24"><path d="${ic}"/></svg></span><b>${n}</b></button><input type="range" min="0" max="100" value="${chMix[k] || 50}" data-chill="snd" data-k="${k}" aria-label="Volumen de ${n}" /></div>`).join("")}</div></div>`)}
    ${panel("respirar", `<div class="card ch-center"><div class="ch-ring"><div class="ch-ball" id="ch-ball"></div><span id="ch-br-txt">${chBr.run ? "" : "Cuando quieras"}</span></div>
      <div class="ch-opts">${Object.entries(CH_BREATH).map(([k, [n]]) => `<button type="button" class="chip ${chBr.mode === k ? "on" : ""}" data-act="chill-br-mode" data-k="${k}">${n}</button>`).join("")}</div>
      <button type="button" class="btn btn-primary ch-big" data-act="chill-br">${chBr.run ? "Parar" : "Empezar"}</button></div>`)}
    ${panel("foco", `<div class="card ch-center"><div class="ch-tm" id="ch-tm">${chFmt(chLeft())}</div>
      <div class="progress"><div id="ch-tm-bar"></div></div>
      <div class="ch-opts">${[5, 10, 25, 45, 60].map((m) => `<button type="button" class="chip ${chTm.total === m * 60 ? "on" : ""}" data-act="chill-tm" data-m="${m}">${m} min</button>`).join("")}</div>
      <div class="ch-tm-ctl"><button type="button" class="btn btn-primary ch-big" data-act="chill-tm-pause" ${chTm.total ? "" : "disabled"}>${chTm.total && !chTm.end ? "Seguir" : "Pausar"}</button><button type="button" class="btn ch-big" data-act="chill-tm-reset" ${chTm.total ? "" : "disabled"}>Cancelar</button></div></div>`)}
  </div>`;
}
function chillAct(a, el) {
  const k = el.dataset.k;
  switch (a) {
    case "chill-tab": chTab = k; render(); break;
    case "chill-toggle": $(k === "sp" ? "#mini-play" : "#scmini-play").click(); break;
    case "chill-prev": case "chill-next": (k === "sp" ? spStep : scStep)(a === "chill-next" ? 1 : -1); break;
    case "chill-list": k === "sp" ? openMusic() : openSc(); break;
    case "chill-pick": { const x = (k === "sp" ? S.music : S.sc).find((m) => m.id === el.dataset.id); if (x) k === "sp" ? playUri(x.uri) : scPlayUrl(x.url); chSync(); break; }
    case "chill-scene": chScene = k; chSave("manuhq-chscene", k); render(); break;
    case "chill-full": document.fullscreenElement ? document.exitFullscreen() : $("#ch-hero").requestFullscreen?.().catch(() => toast("No se pudo abrir en pantalla completa")); break;
    case "chill-snd": chSet(k, chOn[k] ? 0 : chMix[k] || 50); break;
    case "chill-mute": Object.keys(chOn).forEach((id) => chSet(id, 0)); break;
    case "chill-br": if (chBr.run) { chBreathStop(); render(); } else { chBr.run = true; chBr.i = 0; render(); } break;
    case "chill-br-mode": chBreathStop(); chBr.mode = k; render(); break;
    case "chill-tm": { const s = +el.dataset.m * 60; chTm = { end: Date.now() + s * 1000, left: s, total: s }; chAc?.resume(); render(); break; }
    case "chill-tm-pause": if (chTm.end) chTm = { ...chTm, left: chLeft(), end: 0 }; else if (chTm.total) chTm.end = Date.now() + chTm.left * 1000; render(); break;
    case "chill-tm-reset": chTm = { end: 0, left: 0, total: 0 }; render(); break;
  }
}
document.addEventListener("input", (e) => {
  const k = e.target.dataset?.chill; if (!k) return;
  if (k === "snd") chSet(e.target.dataset.k, +e.target.value);
  if (k === "vol") { const s = $("#sc-vol"); s.value = e.target.value; s.dispatchEvent(new Event("input")); }
  if (k === "seek") e.target.style.setProperty("--fill", e.target.value / 10 + "%");
});
document.addEventListener("change", (e) => {
  if (e.target.dataset?.chill !== "seek") return;
  const k = e.target.dataset.k, f = e.target.value / 1000;
  if (k === "sp" && embedCtl && chSp.d) embedCtl.seek(Math.floor((chSp.d * f) / 1000));
  if (k === "sc" && scw && chSc.d) scw.seekTo(chSc.d * f);
  e.target.blur();
});
