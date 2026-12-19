(() => {
  const $ = (id) => document.getElementById(id);

  const MASCOTS = [
    { l: 1, h: 5, n: "Nyx Cyber-Cat", c: "#ff4d94" },
    { l: 2, h: 10, n: "Vespera Fox", c: "#b84dff" },
    { l: 3, h: 16, n: "Sora Angelic", c: "#00e5ff" },
    { l: 4, h: 22, n: "Kira Starlight", c: "#ffd700" },
    { l: 5, h: 30, n: "Raven Eclipse", c: "#ff2a6d" },
    { l: 6, h: 40, n: "Aether Dragon", c: "#05ffa1" },
    { l: 7, h: 50, n: "Seraphina Luxe", c: "#ff94c2" },
    { l: 8, h: 65, n: "Nova Empress", c: "#ffffff" },
  ];

  const SKINS = [
    { id: "pink", n: "Sparkle Pink", bg: "linear-gradient(135deg,#ff4d94,#ffb3d9)" },
    { id: "money", n: "Pink $$$", bg: "linear-gradient(135deg,#ff2e88,#ff99c8)" },
    { id: "holo", n: "Holo Glitter", bg: "linear-gradient(135deg,#ff7eb3,#7cf6ff,#c47aff)" },
    { id: "draw", n: "Custom Drawn", bg: "repeating-linear-gradient(45deg,#ff4d94 0 8px,#ffd1e6 8px 16px)" },
  ];

  const RIVALS = [
    { n: "CyberVixen", pace: 1.18, skill: 0.72 },
    { n: "VelvetAce", pace: 1.05, skill: 0.8 },
    { n: "NeonKira", pace: 1.32, skill: 0.64 },
  ];

  const H = 25;
  const SZ = 185;
  const PERFECT = 7;
  const RACE_GOAL = 25;

  const SAVE_KEY = "sg_save_v1";
  const HISTORY_LIMIT = 12;
  const IDB_NAME = "stack-glitter";

  function readRaw(key) {
    try { return localStorage.getItem(key); }
    catch { return null; }
  }

  function writeRaw(key, value) {
    try { localStorage.setItem(key, value); return true; }
    catch { return false; }
  }

  function num(v) {
    const n = +v;
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  function defaultSave() {
    return {
      v: 1,
      best: 0,
      last: 0,
      runs: 0,
      perfects: 0,
      wins: 0,
      trainBest: 0,
      rhythmBest: 0,
      history: [],
      unlocked: [],
      skin: "pink",
      mute: false,
      updatedAt: 0,
    };
  }

  function cleanHistory(list) {
    if (!Array.isArray(list)) return [];
    return list.slice(0, HISTORY_LIMIT).map((row) => ({
      score: num(row && row.score),
      mode: row && row.mode === "race" ? "race" : "classic",
      won: !!(row && row.won),
      at: num(row && row.at) || Date.now(),
    }));
  }

  function normalize(raw) {
    const base = defaultSave();
    if (!raw || typeof raw !== "object") return base;
    const unlocked = Array.isArray(raw.unlocked)
      ? raw.unlocked.map((n) => +n).filter((n) => Number.isFinite(n))
      : [];
    return {
      v: 1,
      best: num(raw.best),
      last: num(raw.last),
      runs: num(raw.runs),
      perfects: num(raw.perfects),
      wins: num(raw.wins),
      trainBest: num(raw.trainBest),
      rhythmBest: num(raw.rhythmBest),
      history: cleanHistory(raw.history),
      unlocked,
      skin: typeof raw.skin === "string" && raw.skin ? raw.skin : "pink",
      mute: !!raw.mute,
      updatedAt: num(raw.updatedAt),
    };
  }

  function migrateLegacy() {
    const save = defaultSave();
    save.best = num(readRaw("sg_best"));
    save.runs = num(readRaw("sg_runs"));
    save.perfects = num(readRaw("sg_perf"));
    save.wins = num(readRaw("sg_wins"));
    save.skin = readRaw("sg_skin") || "pink";
    save.mute = readRaw("sg_mute") === "1";
    try { save.unlocked = JSON.parse(readRaw("sg_masc") || "[]"); }
    catch { save.unlocked = []; }
    if (!Array.isArray(save.unlocked)) save.unlocked = [];
    return normalize(save);
  }

  function loadLocal() {
    const raw = readRaw(SAVE_KEY);
    if (raw) {
      try { return normalize(JSON.parse(raw)); }
      catch { return migrateLegacy(); }
    }
    return migrateLegacy();
  }

  function idbOpen() {
    return new Promise((resolve) => {
      try {
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
          if (!req.result.objectStoreNames.contains("save")) req.result.createObjectStore("save");
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch { resolve(null); }
    });
  }

  function idbPut(value) {
    idbOpen().then((db) => {
      if (!db) return;
      try {
        const tx = db.transaction("save", "readwrite");
        tx.objectStore("save").put(value, "profile");
        tx.oncomplete = () => db.close();
        tx.onerror = () => db.close();
      } catch { db.close(); }
    });
  }

  function idbGet() {
    return idbOpen().then((db) => {
      if (!db) return null;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction("save", "readonly");
          const get = tx.objectStore("save").get("profile");
          get.onsuccess = () => { db.close(); resolve(get.result || null); };
          get.onerror = () => { db.close(); resolve(null); };
        } catch {
          db.close();
          resolve(null);
        }
      });
    });
  }

  let save = loadLocal();
  let saveWarned = false;

  function snapshot() {
    return {
      v: 1,
      best: save.best,
      last: save.last,
      runs: save.runs,
      perfects: save.perfects,
      wins: save.wins,
      trainBest: save.trainBest,
      rhythmBest: save.rhythmBest,
      history: save.history,
      unlocked: save.unlocked,
      skin: save.skin,
      mute: save.mute,
      updatedAt: save.updatedAt,
    };
  }

  function persist() {
    save.updatedAt = Date.now();
    const data = snapshot();
    const ok = writeRaw(SAVE_KEY, JSON.stringify(data));
    writeRaw("sg_best", String(save.best));
    writeRaw("sg_runs", String(save.runs));
    writeRaw("sg_perf", String(save.perfects));
    writeRaw("sg_wins", String(save.wins));
    writeRaw("sg_masc", JSON.stringify(save.unlocked));
    writeRaw("sg_skin", save.skin);
    writeRaw("sg_mute", save.mute ? "1" : "0");
    idbPut(data);
    if (!ok && !saveWarned) {
      saveWarned = true;
      showToast("Scores could not be saved on this device.");
    }
  }

  const store = {
    get best() { return save.best; },
    set best(v) { save.best = num(v); persist(); },
    get unlocked() { return save.unlocked.slice(); },
    set unlocked(v) { save.unlocked = Array.isArray(v) ? v.slice() : []; persist(); },
    get skin() { return save.skin || "pink"; },
    set skin(v) { save.skin = v; persist(); },
    get mute() { return !!save.mute; },
    set mute(v) { save.mute = !!v; persist(); },
    get runs() { return save.runs; },
    set runs(v) { save.runs = num(v); persist(); },
    get perfects() { return save.perfects; },
    set perfects(v) { save.perfects = num(v); persist(); },
    get wins() { return save.wins; },
    set wins(v) { save.wins = num(v); persist(); },
    get drawing() { return readRaw("sg_draw") || ""; },
    set drawing(v) { writeRaw("sg_draw", v); },
  };

  let best = store.best;
  let unlocked = store.unlocked;
  let skin = store.skin;
  let muted = store.mute;
  let mode = "classic";

  const gc = $("gc");
  const ctx = gc.getContext("2d");
  const sc = $("skin-c");
  const sctx = sc.getContext("2d");

  let viewW = innerWidth;
  let viewH = innerHeight;
  let stack = [];
  let debris = [];
  let sparks = [];
  let cur = null;
  let score = 0;
  let combo = 0;
  let run = false;
  let paused = false;
  let counting = false;
  let beatRun = false;
  let runMascots = [];
  let camY = 0;
  let tCamY = 0;
  let bots = [];
  let raf = 0;
  let lastTs = 0;
  let dropLock = 0;
  let judgeTimer = 0;
  let toastTimer = 0;
  let mascotTimer = 0;
  let audioCtx = null;

  const hue = (i) => (330 + i * 9) % 360;

  function beep(freq, dur, type = "triangle", gain = 0.05) {
    if (muted) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const t = audioCtx.currentTime;
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(audioCtx.destination);
      o.start(t);
      o.stop(t + dur);
    } catch {}
  }

  function goTab(t) {
    document.querySelectorAll(".tab").forEach((b) => b.classList.toggle("active", b.dataset.t === t));
    document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === t));
    if (t === "race") renderLanes();
  }

  function drawMascot(c, m, s) {
    c.clearRect(0, 0, s, s);
    const cx = s / 2, cy = s / 2 + 3, r = s * 0.32;
    const g = c.createRadialGradient(cx, cy, 3, cx, cy, s * 0.48);
    g.addColorStop(0, m.c);
    g.addColorStop(1, "transparent");
    c.fillStyle = g;
    c.beginPath();
    c.arc(cx, cy, s * 0.48, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#1b0b18";
    c.strokeStyle = m.c;
    c.lineWidth = 2.2;
    c.beginPath();
    c.moveTo(cx - r * 0.85, cy - r * 0.3);
    c.lineTo(cx - r * 0.95, cy - r * 1.15);
    c.lineTo(cx - r * 0.3, cy - r * 0.75);
    c.lineTo(cx + r * 0.3, cy - r * 0.75);
    c.lineTo(cx + r * 0.95, cy - r * 1.15);
    c.lineTo(cx + r * 0.85, cy - r * 0.3);
    c.lineTo(cx, cy + r * 0.95);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = m.c;
    c.beginPath();
    c.moveTo(cx - r * 0.6, cy - r * 0.15);
    c.lineTo(cx - r * 0.12, cy);
    c.lineTo(cx - r * 0.52, cy + r * 0.12);
    c.fill();
    c.beginPath();
    c.moveTo(cx + r * 0.6, cy - r * 0.15);
    c.lineTo(cx + r * 0.12, cy);
    c.lineTo(cx + r * 0.52, cy + r * 0.12);
    c.fill();
  }

  function renderLanes(progress = [0, 0, 0, 0]) {
    const names = ["You", ...RIVALS.map((b) => b.n)];
    $("lanes").innerHTML = names.map((n, i) => {
      const v = progress[i] || 0;
      return `<div>
        <div class="lane-head"><b>${n}</b><span>${Math.min(RACE_GOAL, v)}/${RACE_GOAL}</span></div>
        <div class="barbg"><div class="bar" style="width:${Math.min(100, v * 4)}%"></div></div>
      </div>`;
    }).join("");
  }

  function renderHistory() {
    const list = $("h-history");
    list.replaceChildren();
    if (!save.history.length) {
      const empty = document.createElement("li");
      empty.textContent = "No saved runs yet. Finish a stack and the score will stay here.";
      list.append(empty);
      return;
    }
    save.history.forEach((row) => {
      const item = document.createElement("li");
      const modeName = row.mode === "race" ? (row.won ? "Race win" : "Race") : "Classic";
      const when = document.createElement("span");
      when.textContent = " · " + new Date(row.at).toLocaleString();
      item.append(document.createTextNode(`${modeName} · ${row.score}`), when);
      list.append(item);
    });
  }

  function syncUI() {
    $("h-best").textContent = best;
    $("h-best-card").textContent = best;
    $("h-last").textContent = save.last;
    $("h-mc").textContent = `${unlocked.length}/${MASCOTS.length}`;
    $("h-runs").textContent = store.runs;
    $("h-perf").textContent = store.perfects;
    $("h-wins").textContent = store.wins;
    $("h-train").textContent = save.trainBest;
    $("h-rhythm").textContent = save.rhythmBest;
    $("tbest").textContent = `Best streak: ${save.trainBest}`;
    $("rbest").textContent = `Best combo: ${save.rhythmBest}`;
    renderHistory();
    $("mute-btn").textContent = muted ? "🔇" : "🔊";
    $("skin-list").innerHTML = SKINS.map((s) =>
      `<div class="skin ${skin === s.id ? "sel" : ""}" data-skin="${s.id}">
        <div class="swatch" style="background:${s.bg}"></div><b>${s.n}</b>
      </div>`
    ).join("");
    const g = $("mgal");
    g.innerHTML = "";
    MASCOTS.forEach((m) => {
      const d = document.createElement("div");
      d.className = "mcard " + (unlocked.includes(m.l) ? "" : "lock");
      const c = document.createElement("canvas");
      c.width = c.height = 70;
      drawMascot(c.getContext("2d"), m, 70);
      d.append(c);
      d.insertAdjacentHTML("beforeend", `<div><b>${m.n}</b><br><small style="color:var(--p2)">${unlocked.includes(m.l) ? "Unlocked" : m.h + " Blocks"}</small></div>`);
      g.append(d);
    });
    renderLanes();
  }

  function persistSkin() {
    try { store.drawing = sc.toDataURL("image/png"); } catch {}
  }

  function resetSkin() {
    const g = sctx.createLinearGradient(0, 0, 220, 220);
    g.addColorStop(0, "#ff4d94");
    g.addColorStop(1, "#ff99c8");
    sctx.fillStyle = g;
    sctx.fillRect(0, 0, 220, 220);
    stamp("*");
    persistSkin();
  }

  function stamp(t) {
    for (let i = 0; i < (t === "$" ? 6 : 24); i++) {
      const x = 15 + Math.random() * 185;
      const y = 25 + Math.random() * 180;
      if (t === "$") {
        sctx.fillStyle = "rgba(255,255,255,.85)";
        sctx.font = "900 24px sans-serif";
        sctx.fillText("$$$", x, y);
      } else {
        sctx.fillStyle = Math.random() > 0.4 ? "#fff" : "#fff099";
        sctx.beginPath();
        sctx.arc(x, y, 2.2, 0, Math.PI * 2);
        sctx.fill();
      }
    }
    persistSkin();
  }

  function canvasPoint(e) {
    const r = sc.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * sc.width,
      y: ((e.clientY - r.top) / r.height) * sc.height,
    };
  }

  let drawing = false;
  sc.addEventListener("pointerdown", (e) => {
    drawing = true;
    skin = "draw";
    store.skin = skin;
    syncUI();
    const p = canvasPoint(e);
    sctx.beginPath();
    sctx.moveTo(p.x, p.y);
    sc.setPointerCapture(e.pointerId);
  });
  sc.addEventListener("pointermove", (e) => {
    if (!drawing) return;
    const p = canvasPoint(e);
    sctx.lineWidth = +$("bsz").value;
    sctx.lineCap = "round";
    sctx.strokeStyle = $("bcol").value;
    sctx.lineTo(p.x, p.y);
    sctx.stroke();
  });
  const stopDraw = () => {
    if (!drawing) return;
    drawing = false;
    persistSkin();
  };
  sc.addEventListener("pointerup", stopDraw);
  sc.addEventListener("pointercancel", stopDraw);

  function loadSkinCanvas() {
    const saved = store.drawing;
    if (!saved) { resetSkin(); return; }
    const img = new Image();
    img.onload = () => { sctx.clearRect(0, 0, 220, 220); sctx.drawImage(img, 0, 0); };
    img.src = saved;
  }

  let tp = 0, td = 1, ts = 0;
  let tOn = false, tHit = 0;
  function trainerTick() {
    if ($("train").classList.contains("active")) {
      tp += td * 1.7;
      if (tp >= 86 || tp <= 0) td *= -1;
      $("tslide").style.left = tp + "%";
    }
    requestAnimationFrame(trainerTick);
  }
  function hitTrain() {
    const c = tp + 7;
    if (c >= 42 && c <= 58) {
      ts += 1;
      if (ts > save.trainBest) {
        save.trainBest = ts;
        persist();
        syncUI();
      }
      $("tfb").textContent = `LOCKED! Streak: ${ts}`;
      beep(720, 0.08);
    } else {
      ts = 0;
      $("tfb").textContent = "Missed! Streak: 0";
      beep(180, 0.1, "sawtooth", 0.04);
    }
  }
  setInterval(() => {
    if (!$("train").classList.contains("active")) return;
    tOn = true;
    $("tring").style.background = "rgba(255,77,148,.55)";
    setTimeout(() => {
      tOn = false;
      $("tring").style.background = "transparent";
    }, 280);
  }, 850);
  function hitTempo() {
    if (tOn) {
      tHit += 1;
      if (tHit > save.rhythmBest) {
        save.rhythmBest = tHit;
        persist();
        syncUI();
      }
      $("rfb").textContent = `On beat! Combo: ${tHit}`;
      beep(640, 0.07);
    } else {
      tHit = 0;
      $("rfb").textContent = "Off beat! Combo: 0";
      beep(160, 0.1, "sawtooth", 0.04);
    }
  }

  function resizeGame() {
    viewW = innerWidth;
    viewH = innerHeight;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    gc.width = Math.floor(viewW * dpr);
    gc.height = Math.floor(viewH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function spawn() {
    const p = stack[stack.length - 1];
    const ax = stack.length % 2 === 0 ? "x" : "z";
    const sp = 2.6 + Math.min(score * 0.14, 7.5);
    const span = 235;
    cur = {
      x: ax === "x" ? p.x - span : p.x,
      z: ax === "z" ? p.z - span : p.z,
      w: p.w, d: p.d, y: p.y + H, ax, dir: 1, sp, span,
      ox: p.x, oz: p.z, hue: hue(stack.length),
    };
  }

  function setJudge(text) {
    $("judge").textContent = text;
    judgeTimer = 0.8;
  }

  function burst(n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 1.5 + Math.random() * 4;
      sparks.push({
        x: viewW / 2,
        y: viewH * 0.48,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 1.5,
        l: 1,
      });
    }
  }

  function updateRaceHud() {
    const hud = $("race-hud");
    if (mode !== "race") { hud.classList.remove("show"); return; }
    hud.classList.add("show");
    const rows = [{ n: "You", p: score }, ...bots.map((b) => ({ n: b.n, p: Math.floor(b.p) }))];
    hud.innerHTML = rows.map((r) =>
      `<div class="lane-head"><b>${r.n}</b><span>${Math.min(RACE_GOAL, r.p)}/${RACE_GOAL}</span></div>
       <div class="barbg"><div class="bar" style="width:${Math.min(100, r.p * 4)}%"></div></div>`
    ).join("");
    renderLanes([score, ...bots.map((b) => Math.floor(b.p))]);
  }

  function showToast(msg) {
    $("toast").textContent = msg;
    $("toast").classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $("toast").classList.remove("show"), 2800);
  }

  function unlockMascot(m) {
    runMascots.push(m);
    const first = !unlocked.includes(m.l);
    if (first) {
      unlocked.push(m.l);
      store.unlocked = unlocked;
    }
    drawMascot($("bmc").getContext("2d"), m, 48);
    $("bmn").textContent = m.n;
    $("mban").classList.add("show");
    beep(880, 0.12);
    setTimeout(() => beep(1174, 0.16), 90);
    clearTimeout(mascotTimer);
    mascotTimer = setTimeout(() => $("mban").classList.remove("show"), 2600);
  }

  function drop() {
    if (!run || paused || counting || !cur || dropLock > 0) return;
    dropLock = 0.12;
    const p = stack[stack.length - 1];
    const isX = cur.ax === "x";
    const dl = isX ? cur.x - p.x : cur.z - p.z;
    const ad = Math.abs(dl);
    const sz = isX ? cur.w : cur.d;

    if (ad >= sz) {
      debris.push({ ...cur, vy: 0 });
      beep(110, 0.28, "sawtooth", 0.06);
      return over(false);
    }

    if (ad <= PERFECT) {
      cur.x = p.x;
      cur.z = p.z;
      combo += 1;
      store.perfects = store.perfects + 1;
      if (combo >= 4) {
        cur.w = Math.min(SZ, cur.w + 8);
        cur.d = Math.min(SZ, cur.d + 8);
      }
      burst(26);
      setJudge(combo > 1 ? `PERFECT x${combo}` : "PERFECT");
      $("combo").textContent = combo > 1 ? `Combo ${combo}` : "";
      beep(760 + combo * 30, 0.09);
    } else {
      combo = 0;
      $("combo").textContent = "";
      const ov = sz - ad;
      if (isX) {
        cur.w = ov;
        cur.x = dl > 0 ? p.x + ad / 2 : p.x - ad / 2;
        debris.push({
          x: dl > 0 ? cur.x + ov / 2 + ad / 2 : cur.x - ov / 2 - ad / 2,
          z: cur.z, w: ad, d: cur.d, y: cur.y, hue: cur.hue, vy: 0,
        });
      } else {
        cur.d = ov;
        cur.z = dl > 0 ? p.z + ad / 2 : p.z - ad / 2;
        debris.push({
          x: cur.x,
          z: dl > 0 ? cur.z + ov / 2 + ad / 2 : cur.z - ov / 2 - ad / 2,
          w: cur.w, d: ad, y: cur.y, hue: cur.hue, vy: 0,
        });
      }
      burst(10);
      setJudge(ad < 18 ? "GREAT" : "GOOD");
      beep(420, 0.07);
    }

    stack.push({ ...cur });
    score += 1;
    $("score").textContent = String(score);
    tCamY = score * H;

    if (score > best) {
      best = score;
      store.best = best;
      $("h-best").textContent = best;
      $("h-best-card").textContent = best;
      if (!beatRun && best > 1) {
        beatRun = true;
        showToast("You've beat your high score! Well done!");
        beep(980, 0.18);
      }
    }

    const m = MASCOTS.find((x) => x.h === score);
    if (m) unlockMascot(m);

    if (mode === "race") {
      updateRaceHud();
      if (score >= RACE_GOAL) return over(true);
    }
    spawn();
  }

  let runSaved = false;

  function saveRun(won, abandon = false) {
    if (runSaved) return;
    if (abandon && score <= 0) return;
    runSaved = true;
    save.runs += 1;
    save.last = score;
    if (score > save.best) save.best = score;
    if (score > best) best = score;
    if (mode === "race" && won) save.wins += 1;
    save.history.unshift({
      score,
      mode: mode === "race" ? "race" : "classic",
      won: !!won,
      at: Date.now(),
    });
    save.history = save.history.slice(0, HISTORY_LIMIT);
    persist();
  }

  function over(won) {
    run = false;
    paused = false;
    counting = false;
    cur = null;
    saveRun(won);
    syncUI();
    $("pause").classList.remove("active");
    $("count").classList.remove("active");
    $("otitle").textContent = mode === "race" ? (won ? "1ST PLACE!" : "RACE OVER") : "TOWER COMPLETE";
    $("fscore").textContent = String(score);
    $("fbest").textContent = String(best);
    $("fmasc").textContent = runMascots.length
      ? "Mascots collected: " + runMascots.map((m) => m.n).join(", ")
      : "Reach 5+ blocks to collect level mascots!";
    $("over").classList.add("active");
    $("hint").style.display = "none";
    if (won) { beep(523, 0.12); setTimeout(() => beep(659, 0.12), 100); setTimeout(() => beep(784, 0.2), 200); }
  }

  function goHome() {
    if ((run || paused) && !counting) saveRun(false, true);
    run = false;
    paused = false;
    counting = false;
    cancelAnimationFrame(raf);
    $("over").classList.remove("active");
    $("pause").classList.remove("active");
    $("count").classList.remove("active");
    $("arena").classList.remove("active");
    $("race-hud").classList.remove("show");
    $("toast").classList.remove("show");
    $("mban").classList.remove("show");
    syncUI();
  }

  function pauseGame() {
    if (!run || counting) return;
    paused = true;
    $("pause").classList.add("active");
  }

  function resumeGame() {
    if (!run) return;
    paused = false;
    lastTs = 0;
    $("pause").classList.remove("active");
  }

  function startCountdown() {
    counting = true;
    run = false;
    let n = 3;
    $("count-n").textContent = String(n);
    $("count").classList.add("active");
    beep(440, 0.08);
    const tick = () => {
      n -= 1;
      if (n <= 0) {
        $("count").classList.remove("active");
        counting = false;
        run = true;
        lastTs = 0;
        $("hint").style.display = "block";
        beep(880, 0.12);
        return;
      }
      $("count-n").textContent = String(n);
      beep(440, 0.08);
      setTimeout(tick, 700);
    };
    setTimeout(tick, 700);
  }

  function start(m = "classic") {
    mode = m;
    resizeGame();
    $("over").classList.remove("active");
    $("pause").classList.remove("active");
    $("help").classList.remove("active");
    $("arena").classList.add("active");
    $("toast").classList.remove("show");
    $("mban").classList.remove("show");
    $("combo").textContent = "";
    $("judge").textContent = "";
    $("hint").style.display = "none";
    stack = [{ x: 0, z: 0, w: SZ, d: SZ, y: 0, hue: hue(0) }];
    debris = [];
    sparks = [];
    score = combo = camY = tCamY = 0;
    runSaved = false;
    beatRun = false;
    runMascots = [];
    dropLock = 0;
    paused = false;
    $("score").textContent = "0";
    bots = m === "race"
      ? RIVALS.map((r) => ({ ...r, p: 0, wait: 0.4 + Math.random() * 0.5 }))
      : [];
    updateRaceHud();
    spawn();
    cancelAnimationFrame(raf);
    lastTs = 0;
    loop(0);
    startCountdown();
  }

  const viewScale = () => Math.min(1, Math.max(0.52, viewW / 760));

  const iso = (x, y, z) => {
    const s = viewScale();
    return {
      x: viewW / 2 + (x - z) * 0.866 * s,
      y: viewH * 0.66 - (y - camY) * s + (x + z) * 0.5 * s,
    };
  };

  function drawBlk(b) {
    const hw = b.w / 2, hd = b.d / 2, yt = b.y + H, yb = b.y;
    const p0 = iso(b.x - hw, yt, b.z - hd);
    const p1 = iso(b.x + hw, yt, b.z - hd);
    const p2 = iso(b.x + hw, yt, b.z + hd);
    const p3 = iso(b.x - hw, yt, b.z + hd);
    const b1 = iso(b.x + hw, yb, b.z - hd);
    const b2 = iso(b.x + hw, yb, b.z + hd);
    const b3 = iso(b.x - hw, yb, b.z + hd);

    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(p3.x, p3.y);
    ctx.closePath();

    if (skin === "draw") {
      const pat = ctx.createPattern(sc, "repeat");
      ctx.fillStyle = pat || `hsl(${b.hue},85%,65%)`;
      ctx.fill();
      ctx.fillStyle = `hsla(${b.hue},85%,65%,.35)`;
      ctx.fill();
    } else if (skin === "holo") {
      const g = ctx.createLinearGradient(p0.x, p0.y, p2.x, p2.y);
      g.addColorStop(0, `hsl(${b.hue},92%,74%)`);
      g.addColorStop(0.5, "#7cf6ff");
      g.addColorStop(1, "#c47aff");
      ctx.fillStyle = g;
      ctx.fill();
    } else {
      ctx.fillStyle = `hsl(${b.hue},92%,72%)`;
      ctx.fill();
    }

    if (skin === "money") {
      ctx.fillStyle = "rgba(255,255,255,.75)";
      ctx.font = "900 12px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("$$$", (p0.x + p2.x) / 2, (p0.y + p2.y) / 2 + 4);
    }

    ctx.fillStyle = `rgba(255,255,255,${0.4 + 0.5 * Math.sin(Date.now() * 0.006 + b.y)})`;
    ctx.beginPath();
    ctx.arc((p0.x + p2.x) / 2, (p0.y + p2.y) / 2, 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(b2.x, b2.y);
    ctx.lineTo(b1.x, b1.y);
    ctx.fillStyle = `hsl(${b.hue},85%,54%)`;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(p3.x, p3.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(b2.x, b2.y);
    ctx.lineTo(b3.x, b3.y);
    ctx.fillStyle = `hsl(${b.hue},82%,44%)`;
    ctx.fill();
  }

  function loop(ts) {
    const dt = lastTs ? Math.min(0.033, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;
    const step = dt * 60;

    if (!paused) camY += (tCamY - camY) * 0.12;
    if (dropLock > 0) dropLock -= dt;
    if (judgeTimer > 0) {
      judgeTimer -= dt;
      if (judgeTimer <= 0) $("judge").textContent = "";
    }

    const h1 = hue(score);
    const g = ctx.createLinearGradient(0, 0, 0, viewH);
    g.addColorStop(0, `hsl(${h1},68%,22%)`);
    g.addColorStop(1, `hsl(${(h1 + 42) % 360},72%,11%)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, viewW, viewH);

    stack.forEach(drawBlk);

    if (cur && (run || counting)) {
      if (run && !paused) {
        if (cur.ax === "x") {
          cur.x += cur.dir * cur.sp * step;
          if (cur.x > cur.ox + cur.span || cur.x < cur.ox - cur.span) cur.dir *= -1;
        } else {
          cur.z += cur.dir * cur.sp * step;
          if (cur.z > cur.oz + cur.span || cur.z < cur.oz - cur.span) cur.dir *= -1;
        }
      }
      drawBlk(cur);
    }

    if (!paused) {
      debris = debris.filter((d) => {
        d.vy += 0.55 * step;
        d.y -= d.vy * step;
        drawBlk(d);
        return d.y > camY - 450;
      });
      sparks = sparks.filter((s) => {
        s.x += s.vx * step;
        s.y += s.vy * step;
        s.l -= 0.03 * step;
        ctx.fillStyle = `rgba(255,255,255,${s.l})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
        return s.l > 0;
      });
    } else {
      debris.forEach(drawBlk);
    }

    if (mode === "race" && run && !paused) {
      bots.forEach((b) => {
        b.wait -= dt;
        if (b.wait <= 0 && b.p < RACE_GOAL) {
          const hit = Math.random() < b.skill;
          b.p += hit ? 1 : 0.35;
          b.wait = (0.42 + Math.random() * 0.38) / b.pace;
          if (!hit) b.wait += 0.18;
        }
      });
      updateRaceHud();
      if (bots.some((b) => b.p >= RACE_GOAL) && score < RACE_GOAL) over(false);
    }

    raf = requestAnimationFrame(loop);
  }

  const bg = $("bg");
  const bctx = bg.getContext("2d");
  function bgLoop() {
    bg.width = innerWidth;
    bg.height = innerHeight;
    bctx.clearRect(0, 0, bg.width, bg.height);
    for (let i = 0; i < 42; i++) {
      bctx.fillStyle = `rgba(255,182,217,${0.18 + 0.4 * Math.abs(Math.sin(Date.now() * 0.002 + i))})`;
      bctx.beginPath();
      bctx.arc((i * 211 + Date.now() * 0.012) % bg.width, (i * 157 + i * 13) % bg.height, 1.8, 0, Math.PI * 2);
      bctx.fill();
    }
    requestAnimationFrame(bgLoop);
  }

  document.querySelectorAll(".tab").forEach((b) => b.addEventListener("click", () => goTab(b.dataset.t)));
  document.querySelectorAll("[data-go]").forEach((b) => b.addEventListener("click", () => goTab(b.dataset.go)));
  $("skin-list").addEventListener("click", (e) => {
    const card = e.target.closest("[data-skin]");
    if (!card) return;
    skin = card.dataset.skin;
    store.skin = skin;
    syncUI();
  });
  $("play-classic").addEventListener("click", () => start("classic"));
  $("play-race").addEventListener("click", () => start("race"));
  $("again-btn").addEventListener("click", () => start(mode));
  $("home-btn").addEventListener("click", goHome);
  $("pause-home").addEventListener("click", goHome);
  $("quit-btn").addEventListener("click", goHome);
  $("pause-btn").addEventListener("click", pauseGame);
  $("resume-btn").addEventListener("click", resumeGame);
  $("how-btn").addEventListener("click", () => $("help").classList.add("active"));
  $("help-close").addEventListener("click", () => $("help").classList.remove("active"));
  $("train-drop").addEventListener("click", hitTrain);
  $("tring").addEventListener("click", hitTempo);
  $("stamp-money").addEventListener("click", () => { stamp("$"); skin = "draw"; store.skin = skin; syncUI(); });
  $("stamp-glitter").addEventListener("click", () => { stamp("*"); skin = "draw"; store.skin = skin; syncUI(); });
  $("reset-skin").addEventListener("click", resetSkin);
  $("mute-btn").addEventListener("click", () => {
    muted = !muted;
    store.mute = muted;
    syncUI();
  });

  gc.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    drop();
  });

  addEventListener("keydown", (e) => {
    if (e.code === "Space") {
      if ($("arena").classList.contains("active")) {
        e.preventDefault();
        if (paused) resumeGame();
        else drop();
      } else if ($("train").classList.contains("active")) {
        e.preventDefault();
        hitTrain();
      }
    }
    if (e.code === "Escape") {
      if ($("help").classList.contains("active")) $("help").classList.remove("active");
      else if (paused) resumeGame();
      else if (run) pauseGame();
    }
    if (e.code === "KeyP" && run) {
      if (paused) resumeGame();
      else pauseGame();
    }
  });

  addEventListener("resize", () => {
    if ($("arena").classList.contains("active")) resizeGame();
  });

  addEventListener("pagehide", () => {
    if ((run || paused) && !counting) saveRun(false, true);
  });

  idbGet().then((remote) => {
    const restored = remote ? normalize(remote) : null;
    const localStamp = save.updatedAt;
    const hasLocal = !!readRaw(SAVE_KEY);
    if (restored && (!hasLocal || restored.updatedAt > localStamp) && restored.updatedAt >= localStamp) {
      const keepDrawingSkin = save.skin;
      save = restored;
      if (!restored.skin) save.skin = keepDrawingSkin;
      best = save.best;
      unlocked = save.unlocked.slice();
      skin = save.skin;
      muted = save.mute;
      writeRaw(SAVE_KEY, JSON.stringify(snapshot()));
      syncUI();
    } else if (hasLocal || save.best || save.runs || save.history.length) {
      persist();
    } else if (restored) {
      idbPut(snapshot());
    }
  });

  loadSkinCanvas();
  trainerTick();
  bgLoop();
  syncUI();
})();
