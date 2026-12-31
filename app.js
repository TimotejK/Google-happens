/* =====================================================================
   Gugl se zgodi: Slovenija 2026 — Tabletop Web Game Engine
   Lokalna igra za 2–8 igralcev na tablici na sredini mize
   ===================================================================== */

(function () {
  "use strict";

  const DATA = window.GAME_DATA;
  if (!DATA || !Array.isArray(DATA.cards) || DATA.cards.length !== 100) {
    console.error("Manjka window.GAME_DATA ali ni točno 100 kart.");
    return;
  }

  const DEFAULT_NAMES = ["Ana", "Luka", "Maja", "Žan", "Eva", "Matic", "Nina", "Rok"];
  const SEAT_COLORS = [
    "#3B82F6", // modra
    "#EF4444", // rdeča
    "#10B981", // smaragdna
    "#F59E0B", // jantarna
    "#A855F7", // vijolična
    "#EC4899", // rožnata
    "#14B8A6", // turkizna
    "#F97316", // oranžna
  ];

  const MAG_SVG =
    '<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg">' +
    '<circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="#64748B" stroke-width="2.2"/>' +
    '<line x1="12.7" y1="12.7" x2="17" y2="17" stroke="#64748B" stroke-width="2.4" stroke-linecap="round"/>' +
    "</svg>";

  const GOOGLE_DOTS_HTML =
    '<span class="gdots">' +
    '<i style="background:#4285F4"></i>' +
    '<i style="background:#EA4335"></i>' +
    '<i style="background:#FBBC05"></i>' +
    '<i style="background:#34A853"></i>' +
    "</span>";

  // ===== STATE =====
  const state = {
    phase: "SETUP", // SETUP | DEALING | IDLE_DRAW | GUESSING | STEALING | REVEALING | VICTORY
    playerCount: 4,
    playerNames: [...DEFAULT_NAMES],
    targetCards: 10,
    tabletopMode: true,
    soundEnabled: true,

    players: [],
    deck: [],
    discardPile: [],
    turnPlayerIdx: 0,
    actingPlayerIdx: 0,
    stealAttemptCount: 0,
    currentCard: null,
    lastAddedRank: null,
    manualHubSpin: 0,
    revealOutcome: null, // 'correct' | 'steal' | 'all_missed'

    inspectorPlayerIdx: null,
    inspectorRotation: 0,
    toastTimer: null,
    autoAdvanceTimer: null,
  };

  // ===== DOM =====
  const $ = (id) => document.getElementById(id);
  const elSetup = $("setup-screen");
  const elGame = $("game-screen");
  const elSeatsLayer = $("seats-layer");
  const elTurnBeam = $("turn-beam");
  const elHubRotator = $("hub-rotator");
  const elStatusDot = $("status-dot");
  const elStatusText = $("status-text");
  const elDrawPile = $("draw-pile");
  const elDeckCount = $("deck-count-badge");
  const elActiveStage = $("active-card-stage");
  const elActiveFlip = $("active-flip");
  const elActiveBack = $("active-card-back");
  const elActiveFront = $("active-card-front");
  const elHubFeedback = $("hub-feedback");
  const elBtnNext = $("btn-next-action");
  const elBtnZoomActing = $("btn-zoom-acting");
  const elToast = $("toast");

  const elInspectorModal = $("inspector-modal");
  const elInspectorDialog = $("inspector-dialog");
  const elInspectorDot = $("inspector-dot");
  const elInspectorTitle = $("inspector-title");
  const elInspectorSub = $("inspector-sub");
  const elInspectorClue = $("inspector-active-clue");
  const elInspectorClueTerm = $("inspector-clue-term");
  const elInspectorScroll = $("inspector-scroll");

  const elRulesModal = $("rules-modal");
  const elVictoryModal = $("victory-modal");
  const elVictoryWinner = $("victory-winner");
  const elVictoryStats = $("victory-stats");
  const elVictoryLB = $("victory-leaderboard");

  const elBtnTabletop = $("btn-toggle-tabletop");
  const elBtnSound = $("btn-toggle-sound");
  const elFxLayer = $("fx-layer");

  // ===== WEB AUDIO SFX =====
  let audioCtx = null;
  function getAudioCtx() {
    if (!state.soundEnabled) return null;
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone(freq, duration, type = "sine", vol = 0.08, delay = 0, freqEnd = null) {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== null) osc.frequency.exponentialRampToValueAtTime(freqEnd, now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  const sfx = {
    tick: () => playTone(620, 0.055, "triangle", 0.05),
    flip: () => {
      playTone(280, 0.11, "triangle", 0.06, 0, 520);
      playTone(460, 0.07, "sine", 0.04, 0.06, 700);
    },
    correct: () => {
      playTone(523.25, 0.16, "triangle", 0.09, 0);
      playTone(659.25, 0.16, "triangle", 0.09, 0.08);
      playTone(783.99, 0.28, "triangle", 0.1, 0.16);
    },
    steal: () => {
      playTone(587.33, 0.14, "triangle", 0.09, 0);
      playTone(739.99, 0.14, "triangle", 0.09, 0.07);
      playTone(880.0, 0.16, "triangle", 0.1, 0.14);
      playTone(1174.66, 0.3, "triangle", 0.1, 0.22);
    },
    wrong: () => {
      playTone(240, 0.18, "sawtooth", 0.045, 0, 175);
      playTone(185, 0.22, "sawtooth", 0.045, 0.11, 130);
    },
    victory: () => {
      [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5].forEach((f, i) => {
        playTone(f, i === 5 ? 0.55 : 0.16, "triangle", 0.1, i * 0.11);
      });
    },
  };

  // ===== CONFETTI =====
  const confettiCanvas = $("confetti-canvas");
  const cCtx = confettiCanvas.getContext("2d");
  let particles = [];
  let confettiRaf = null;

  function resizeConfetti() {
    confettiCanvas.width = window.innerWidth;
    confettiCanvas.height = window.innerHeight;
  }
  window.addEventListener("resize", () => {
    resizeConfetti();
    if (state.phase !== "SETUP") positionSeats();
  });
  resizeConfetti();

  function spawnConfetti(count = 60, originX = window.innerWidth / 2, originY = window.innerHeight / 2) {
    const palette = ["#FACC15", "#3B82F6", "#EF4444", "#22C55E", "#EC4899", "#A855F7", "#14B8A6"];
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 3 + Math.random() * 8.5;
      particles.push({
        x: originX,
        y: originY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 3.5,
        w: 6 + Math.random() * 6,
        h: 4 + Math.random() * 5,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.28,
        color: palette[i % palette.length],
        life: 1,
        decay: 0.011 + Math.random() * 0.011,
      });
    }
    if (!confettiRaf) tickConfetti();
  }

  function tickConfetti() {
    cCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
    particles = particles.filter((p) => p.life > 0);
    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.22;
      p.vx *= 0.985;
      p.rot += p.vr;
      p.life -= p.decay;
      cCtx.save();
      cCtx.globalAlpha = Math.max(0, p.life);
      cCtx.translate(p.x, p.y);
      cCtx.rotate(p.rot);
      cCtx.fillStyle = p.color;
      cCtx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      cCtx.restore();
    }
    if (particles.length > 0) {
      confettiRaf = requestAnimationFrame(tickConfetti);
    } else {
      confettiRaf = null;
      cCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
    }
  }

  // ===== UTILS =====
  function esc(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function termFontPx(term, isInspector = false) {
    const n = term.length;
    const base = isInspector ? 1 : 1.05;
    if (n <= 7) return 18 * base;
    if (n <= 11) return 15.5 * base;
    if (n <= 16) return 13.5 * base;
    if (n <= 21) return 12 * base;
    return 11 * base;
  }

  function popularityBarsHTML(vol, color) {
    const lo = Math.log10(18000);
    const hi = Math.log10(6120000);
    const norm = Math.max(0, Math.min(1, (Math.log10(Math.max(vol, 1)) - lo) / (hi - lo)));
    const active = Math.max(1, Math.min(5, Math.round(norm * 4) + 1));
    const heights = [5, 7, 9, 11, 13.5];
    return (
      '<div class="pbars">' +
      heights
        .map(
          (h, idx) =>
            `<span class="pbar" style="height:${h}px;background:${idx < active ? color : "#334155"}"></span>`
        )
        .join("") +
      "</div>"
    );
  }

  function showToast(msg, ms = 2200) {
    clearTimeout(state.toastTimer);
    elToast.textContent = msg;
    elToast.classList.remove("hidden");
    state.toastTimer = setTimeout(() => elToast.classList.add("hidden"), ms);
  }

  function clearAutoAdvance() {
    if (state.autoAdvanceTimer) {
      clearTimeout(state.autoAdvanceTimer);
      state.autoAdvanceTimer = null;
    }
  }

  // ===== SEAT GEOMETRY =====
  function getSeatAngles(n) {
    // V smeri urinega kazalca od spodnjega roba (0° = spodaj, 90° = levo, 180° = zgoraj, 270° = desno)
    if (n === 2) return [0, 180];
    if (n === 3) return [0, 128, 232];
    if (n === 4) return [0, 90, 180, 270];
    return Array.from({ length: n }, (_, i) => (i * 360) / n);
  }

  function getSeatSizeMetrics(n, vw, vh) {
    const compact = vw < 900 || vh < 620;
    if (n <= 4) {
      return {
        seatW: compact ? Math.min(255, vw * 0.42) : Math.min(340, vw * 0.34),
        mcW: compact ? 42 : 52,
        mcH: compact ? 58 : 70,
        dsW: compact ? 22 : 26,
      };
    }
    if (n <= 6) {
      return {
        seatW: compact ? Math.min(220, vw * 0.36) : Math.min(278, vw * 0.275),
        mcW: compact ? 38 : 44,
        mcH: compact ? 52 : 60,
        dsW: 22,
      };
    }
    return {
      seatW: compact ? Math.min(196, vw * 0.31) : Math.min(238, vw * 0.235),
      mcW: 36,
      mcH: 50,
      dsW: 20,
    };
  }

  function positionSeats() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const n = state.players.length;
    if (!n) return;

    const angles = getSeatAngles(n);
    const metrics = getSeatSizeMetrics(n, vw, vh);
    // Izračunaj elipso glede na dejansko širino/višino sedeža, da nobena karta nikoli ne sega čez rob zaslona
    const cx = vw / 2;
    const cy = vh / 2;
    const maxEdgePadX = state.tabletopMode
      ? Math.max(metrics.seatW * 0.34, 96)
      : metrics.seatW / 2 + 16;
    const maxEdgePadY = state.tabletopMode
      ? Math.max(metrics.seatW * 0.24, 78)
      : 78;
    const rx = Math.max(120, Math.min(vw / 2 - maxEdgePadX, vw * 0.42));
    const ry = Math.max(140, Math.min(vh / 2 - maxEdgePadY, vh * 0.405));

    state.players.forEach((p, idx) => {
      const deg = angles[idx];
      const rad = (deg * Math.PI) / 180;
      const rot = state.tabletopMode ? deg : 0;
      // Če je sedež v načinu mize zasukan za ±90°, potrebuje več vodoravnega prostora le do roba višine kartice
      const effectiveHalfW = state.tabletopMode && Math.abs(Math.sin(rad)) > 0.7
        ? (metrics.mcH + 46) / 2 + 16
        : metrics.seatW / 2 + 14;
      const safeRx = Math.max(120, Math.min(rx, vw / 2 - effectiveHalfW));
      const safeRy = Math.max(140, Math.min(ry, vh / 2 - 76));
      const x = cx - safeRx * Math.sin(rad);
      const y = cy + safeRy * Math.cos(rad);
      p.angleDeg = deg;

      const seatEl = elSeatsLayer.querySelector(`.seat[data-player="${idx}"]`);
      if (!seatEl) return;

      seatEl.style.left = `${x.toFixed(1)}px`;
      seatEl.style.top = `${y.toFixed(1)}px`;
      seatEl.style.setProperty("--seat-rot", `${rot}deg`);
      seatEl.style.setProperty("--seat-w", `${metrics.seatW}px`);
      seatEl.style.setProperty("--mc-w", `${metrics.mcW}px`);
      seatEl.style.setProperty("--mc-h", `${metrics.mcH}px`);
      seatEl.style.setProperty("--ds-w", `${metrics.dsW}px`);
    });

    updateTurnOrientation();
  }

  function updateTurnOrientation() {
    const acting = state.players[state.actingPlayerIdx];
    if (!acting) return;

    document.documentElement.style.setProperty("--turn-color", acting.color);

    // Žarek iz sredine vedno kaže proti aktivnemu igralcu
    elTurnBeam.style.transform = `rotate(${acting.angleDeg || 0}deg)`;

    const hubRot = (state.tabletopMode ? acting.angleDeg || 0 : 0) + state.manualHubSpin;
    elHubRotator.style.setProperty("--hub-rot", `${hubRot}deg`);
  }

  // ===== CARD HTML BUILDERS =====
  function buildCardBackHTML() {
    return (
      '<div class="deck-border">' +
      `<div class="deck-emblem">${DATA.backEmblemSvg}</div>` +
      '<div class="deck-title">GUGL SE<br/>ZGODI</div>' +
      '<div class="deck-pill">SLOVENIJA · 2026</div>' +
      "</div>"
    );
  }

  function buildFullCardHTML(card, unlocked = true, isInspector = false, revealAnim = false) {
    const cat = DATA.categories[card.category] || {
      color: "#3B82F6",
      bg: "#F8FAFC",
      pill_bg: "#DBEAFE",
      pill_text: "#1E40AF",
      short: card.category,
    };
    const fSize = termFontPx(card.term, isInspector);

    const footer = unlocked
      ? `<div class="fc-footer ${revealAnim ? "unlocked-anim" : ""}" style="border-top-color:${cat.color}">
           <div class="fc-rank-wrap">
             <span class="fc-rank">#${card.rank}</span>
             <span class="fc-rank-lbl">RANG 2026</span>
           </div>
           <div class="fc-vol-wrap">
             <div class="fc-vol">${esc(card.volumeLabel)}</div>
             ${popularityBarsHTML(card.volume, cat.color)}
           </div>
         </div>`
      : `<div class="fc-footer locked">
           <span class="fc-lock-icon">🔒</span>
           <div class="fc-lock-text">
             <strong>#???</strong>
             <span>Izberi mesto v svoji lestvici</span>
           </div>
         </div>`;

    return `
      <div class="full-card" style="--cat-color:${cat.color};--cat-bg:${cat.bg};--cat-pill-bg:${cat.pill_bg};--cat-pill-text:${cat.pill_text}">
        <div class="fc-head">
          <span class="fc-cat">${esc(cat.short)}</span>
          ${GOOGLE_DOTS_HTML}
        </div>
        <div class="fc-art">${card.svg}</div>
        <div class="fc-search">
          ${MAG_SVG}
          <span class="fc-term" style="font-size:${fSize}px">${esc(card.term)}</span>
        </div>
        <div class="fc-desc">${esc(card.desc)}</div>
        ${footer}
      </div>`;
  }

  // ===== SETUP SCREEN =====
  function renderSetupScreen() {
    $("setup-emblem").innerHTML = DATA.backEmblemSvg;
    $("deck-emblem").innerHTML = DATA.backEmblemSvg;
    elActiveBack.innerHTML = buildCardBackHTML();

    const pills = $("player-count-pills");
    pills.innerHTML = "";
    for (let c = 2; c <= 8; c++) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = String(c);
      if (c === state.playerCount) btn.classList.add("active");
      btn.addEventListener("click", () => {
        sfx.tick();
        state.playerCount = c;
        renderSetupScreen();
      });
      pills.appendChild(btn);
    }

    const inputs = $("player-inputs");
    inputs.innerHTML = "";
    for (let i = 0; i < state.playerCount; i++) {
      const row = document.createElement("div");
      row.className = "player-input-row";
      row.innerHTML =
        `<span class="player-swatch" style="background:${SEAT_COLORS[i]}"></span>` +
        `<input type="text" maxlength="16" value="${esc(state.playerNames[i] || DEFAULT_NAMES[i])}" placeholder="Igralec ${i + 1}" />`;
      const input = row.querySelector("input");
      input.addEventListener("input", (e) => {
        state.playerNames[i] = e.target.value;
      });
      inputs.appendChild(row);
    }

    $("target-cards-pills")
      .querySelectorAll("button")
      .forEach((btn) => {
        btn.classList.toggle("active", Number(btn.dataset.target) === state.targetCards);
      });
    $("opt-tabletop").checked = state.tabletopMode;
    $("opt-sound").checked = state.soundEnabled;
  }

  // ===== RENDER ARENA =====
  function renderSeats() {
    const canPlace = state.phase === "GUESSING" || state.phase === "STEALING";
    elSeatsLayer.innerHTML = "";

    state.players.forEach((p, idx) => {
      const isActing = idx === state.actingPlayerIdx && state.phase !== "VICTORY";
      const isSteal = isActing && state.phase === "STEALING";

      const seat = document.createElement("div");
      seat.className = "seat" + (isActing ? " is-acting" : "") + (isSteal ? " is-stealing" : "");
      seat.dataset.player = String(idx);
      seat.style.setProperty("--seat-color", p.color);

      let badgeHtml = "";
      if (state.phase === "IDLE_DRAW" && idx === state.turnPlayerIdx) {
        badgeHtml = `<span class="seat-badge-state">VLEČE</span>`;
      } else if (state.phase === "GUESSING" && isActing) {
        badgeHtml = `<span class="seat-badge-state">NA VRSTI</span>`;
      } else if (isSteal) {
        badgeHtml = `<span class="seat-badge-state steal">★ KRAJA</span>`;
      }

      const header = document.createElement("div");
      header.className = "seat-header";
      header.innerHTML = `
        <div class="seat-identity">
          <span class="seat-dot"></span>
          <span class="seat-name">${esc(p.name)}</span>
          ${badgeHtml}
        </div>
        <div class="seat-meta">
          <span class="seat-score">${p.cards.length}/${state.targetCards}</span>
          <button type="button" class="seat-zoom-btn" title="Povečaj lestvico">🔍</button>
        </div>`;
      header.addEventListener("click", () => openInspector(idx));

      const timeline = document.createElement("div");
      timeline.className = "seat-timeline" + (p.cards.length >= 5 ? " has-many" : "");

      const showSlots = canPlace && isActing;

      if (showSlots) {
        timeline.appendChild(createDropSlot(idx, 0));
      }

      p.cards.forEach((card, cIdx) => {
        const cat = DATA.categories[card.category] || { color: "#3B82F6", bg: "#F8FAFC" };
        const mc = document.createElement("div");
        mc.className = "mini-card" + (card.rank === state.lastAddedRank ? " is-new" : "");
        mc.style.setProperty("--cat-color", cat.color);
        mc.style.setProperty("--cat-bg", cat.bg);
        mc.innerHTML =
          `<div class="mini-art">${card.svg}</div>` +
          `<div class="mini-term">${esc(card.term)}</div>` +
          `<div class="mini-rank">#${card.rank}</div>`;
        mc.addEventListener("click", (e) => {
          e.stopPropagation();
          openInspector(idx);
        });
        timeline.appendChild(mc);

        if (showSlots) {
          timeline.appendChild(createDropSlot(idx, cIdx + 1));
        }
      });

      const scaleHint = document.createElement("div");
      scaleHint.className = "seat-scale-hint";
      scaleHint.innerHTML = "<span>← #1 več iskanj</span><span>#100 manj →</span>";

      seat.appendChild(header);
      seat.appendChild(timeline);
      seat.appendChild(scaleHint);
      elSeatsLayer.appendChild(seat);
    });

    positionSeats();
  }

  function createDropSlot(playerIdx, slotIndex) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "drop-slot";
    btn.textContent = "+";
    btn.title = "Postavi karto sem";
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      handlePlaceAt(slotIndex, btn);
    });
    return btn;
  }

  function updateHubUI() {
    elDeckCount.textContent = `${state.deck.length} kart`;
    const acting = state.players[state.actingPlayerIdx];
    const turnP = state.players[state.turnPlayerIdx];

    if (state.phase === "DEALING") {
      elStatusDot.style.background = "#FACC15";
      elStatusText.textContent = "Delim začetne karte ...";
      elDrawPile.classList.remove("hidden");
      elActiveStage.classList.add("hidden");
      return;
    }

    if (state.phase === "IDLE_DRAW") {
      elStatusDot.style.background = turnP ? turnP.color : "#FACC15";
      elStatusText.textContent = `${turnP.name} — tapni kupček!`;
      elDrawPile.classList.remove("hidden");
      elActiveStage.classList.add("hidden");
      elHubFeedback.classList.add("hidden");
      elBtnNext.classList.add("hidden");
      return;
    }

    elDrawPile.classList.add("hidden");
    elActiveStage.classList.remove("hidden");

    if (state.phase === "GUESSING") {
      elStatusDot.style.background = acting.color;
      elStatusText.textContent = `${acting.name}: kam paše?`;
      elHubFeedback.classList.add("hidden");
      elBtnNext.textContent = "Naprej (preskoči) →";
      elBtnNext.className = "btn-next pass-mode";
      elBtnNext.classList.remove("hidden");
      elBtnZoomActing.classList.remove("hidden");
    } else if (state.phase === "STEALING") {
      elStatusDot.style.background = "#FACC15";
      elStatusText.textContent = `★ Kraja: ${acting.name}`;
      elBtnNext.textContent = "Naprej (preskoči) →";
      elBtnNext.className = "btn-next pass-mode";
      elBtnNext.classList.remove("hidden");
      elBtnZoomActing.classList.remove("hidden");
    } else if (state.phase === "REVEALING") {
      elStatusDot.style.background = state.revealOutcome === "all_missed" ? "#EF4444" : "#22C55E";
      elStatusText.textContent =
        state.revealOutcome === "all_missed"
          ? `Pravi rang: #${state.currentCard.rank}`
          : `${acting.name} je uganil!`;
      elBtnNext.textContent = "Naprej →";
      elBtnNext.className = "btn-next";
      elBtnNext.classList.remove("hidden");
      elBtnZoomActing.classList.add("hidden");
    }
  }

  function updateCornerToggles() {
    elBtnTabletop.classList.toggle("hud-btn-active", state.tabletopMode);
    elBtnTabletop.innerHTML = state.tabletopMode ? "🧭<span>Miza</span>" : "🖥<span>Pokončno</span>";
    elBtnSound.classList.toggle("hud-btn-active", state.soundEnabled);
    elBtnSound.textContent = state.soundEnabled ? "🔊" : "🔇";
  }

  // ===== FLYING CARD FX =====
  function flyCard(fromEl, toEl, onDone) {
    if (!fromEl || !toEl) {
      if (onDone) onDone();
      return;
    }
    const r1 = fromEl.getBoundingClientRect();
    const r2 = toEl.getBoundingClientRect();
    const clone = document.createElement("div");
    clone.className = "flying-card";
    const startX = r1.left + r1.width / 2 - 30;
    const startY = r1.top + r1.height / 2 - 41;
    const dx = r2.left + r2.width / 2 - (r1.left + r1.width / 2);
    const dy = r2.top + r2.height / 2 - (r1.top + r1.height / 2);
    clone.style.left = `${startX}px`;
    clone.style.top = `${startY}px`;
    clone.style.transform = "translate(0px, 0px) scale(1)";
    elFxLayer.appendChild(clone);

    requestAnimationFrame(() => {
      clone.style.transform = `translate(${dx}px, ${dy}px) scale(0.75) rotate(${(Math.random() - 0.5) * 20}deg)`;
    });

    setTimeout(() => {
      clone.style.opacity = "0";
      setTimeout(() => {
        clone.remove();
        if (onDone) onDone();
      }, 180);
    }, 460);
  }

  // ===== GAME FLOW =====
  function startNewGame() {
    clearAutoAdvance();
    state.dealToken = (state.dealToken || 0) + 1;
    closeInspector();
    elRulesModal.classList.add("hidden");
    elVictoryModal.classList.add("hidden");

    state.players = Array.from({ length: state.playerCount }, (_, i) => ({
      id: i,
      name: (state.playerNames[i] || DEFAULT_NAMES[i]).trim() || `Igralec ${i + 1}`,
      color: SEAT_COLORS[i],
      cards: [],
      steals: 0,
      correct: 0,
      misses: 0,
      angleDeg: 0,
    }));

    state.deck = shuffle(DATA.cards);
    state.discardPile = [];
    state.turnPlayerIdx = 0;
    state.actingPlayerIdx = 0;
    state.stealAttemptCount = 0;
    state.currentCard = null;
    state.lastAddedRank = null;
    state.manualHubSpin = 0;
    state.phase = "DEALING";

    elSetup.classList.remove("active");
    elGame.classList.add("active");
    updateCornerToggles();
    renderSeats();
    updateHubUI();

    // Animirano deljenje po 3 začetne karte vsakemu igralcu (brez izgube kart v letu!)
    state.dealToken = (state.dealToken || 0) + 1;
    const myDealToken = state.dealToken;
    const dealQueue = [];
    for (let r = 0; r < 3; r++) {
      for (let i = 0; i < state.players.length; i++) {
        dealQueue.push(i);
      }
    }

    let launched = 0;
    let landed = 0;
    const totalToDeal = dealQueue.length;

    function finishDealingIfDone() {
      if (state.dealToken !== myDealToken) return;
      if (landed >= totalToDeal) {
        state.phase = "IDLE_DRAW";
        state.lastAddedRank = null;
        renderSeats();
        updateHubUI();
        showToast(`${state.players[0].name} začne — tapni kupček!`);
      }
    }

    function dealNext() {
      if (state.dealToken !== myDealToken) return;
      if (launched >= totalToDeal) return;

      const pIdx = dealQueue[launched++];
      const card = state.deck.pop();
      sfx.tick();
      elDeckCount.textContent = `${state.deck.length} kart`;
      const seatEl = elSeatsLayer.querySelector(`.seat[data-player="${pIdx}"]`);
      flyCard(elDrawPile, seatEl, () => {
        if (state.dealToken !== myDealToken) return;
        state.players[pIdx].cards.push(card);
        state.players[pIdx].cards.sort((a, b) => a.rank - b.rank);
        landed += 1;
        renderSeats();
        finishDealingIfDone();
      });
      setTimeout(dealNext, 120);
    }

    setTimeout(dealNext, 240);
  }

  function handleDrawCard() {
    if (state.phase !== "IDLE_DRAW") return;
    if (state.deck.length === 0) {
      if (state.discardPile.length === 0) {
        showToast("Vse karte so že uporabljene!");
        return;
      }
      state.deck = shuffle(state.discardPile);
      state.discardPile = [];
      showToast("Kupček je znova premešan!");
    }

    sfx.flip();
    state.currentCard = state.deck.pop();
    state.actingPlayerIdx = state.turnPlayerIdx;
    state.stealAttemptCount = 0;
    state.manualHubSpin = 0;
    state.revealOutcome = null;
    state.lastAddedRank = null;
    state.phase = "GUESSING";

    // Render mystery card with hidden footer (#???)
    elActiveFront.innerHTML = buildFullCardHTML(state.currentCard, false, false, false);
    elActiveFlip.classList.remove("flipped", "shake");

    renderSeats();
    updateHubUI();

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        elActiveFlip.classList.add("flipped");
      });
    });
  }

  function handlePlaceAt(slotIndex, clickedEl = null) {
    if (state.phase !== "GUESSING" && state.phase !== "STEALING") return;
    const card = state.currentCard;
    const p = state.players[state.actingPlayerIdx];
    if (!card || !p) return;

    const leftCard = slotIndex > 0 ? p.cards[slotIndex - 1] : null;
    const rightCard = slotIndex < p.cards.length ? p.cards[slotIndex] : null;
    const isCorrect =
      (!leftCard || leftCard.rank < card.rank) && (!rightCard || card.rank < rightCard.rank);

    closeInspector();

    if (isCorrect) {
      const wasSteal = state.stealAttemptCount > 0;
      p.correct += 1;
      if (wasSteal) p.steals += 1;
      state.phase = "REVEALING";
      state.revealOutcome = wasSteal ? "steal" : "correct";

      if (wasSteal) sfx.steal();
      else sfx.correct();

      // Razkrij celotno kartico z rangom in mesečnim volumnom
      elActiveFront.innerHTML = buildFullCardHTML(card, true, false, true);
      elHubFeedback.textContent = wasSteal
        ? `★ UKRADENO! ${p.name} dobi #${card.rank}!`
        : `✓ BRAVO! #${card.rank} (${card.volumeLabel})`;
      elHubFeedback.className = "hub-feedback " + (wasSteal ? "steal" : "ok");
      elHubFeedback.classList.remove("hidden");

      const hubRect = elActiveFlip.getBoundingClientRect();
      spawnConfetti(wasSteal ? 65 : 42, hubRect.left + hubRect.width / 2, hubRect.top + hubRect.height / 2);

      // Takoj umesti kartico v igralčevo lestvico? Po kratkem premoru za ogled razkritja!
      updateHubUI();
      renderSeats();

      clearAutoAdvance();
      state.autoAdvanceTimer = setTimeout(() => {
        finalizeCorrectCard(p, card, slotIndex);
      }, 2100);
    } else {
      sfx.wrong();
      p.misses += 1;
      if (clickedEl) {
        clickedEl.classList.add("wrong-flash");
      }
      elActiveFlip.classList.remove("shake");
      void elActiveFlip.offsetWidth;
      elActiveFlip.classList.add("shake");

      advanceAfterMiss(`Zgrešeno!`);
    }
  }

  function advanceAfterMiss(prefixMsg) {
    state.stealAttemptCount += 1;

    if (state.stealAttemptCount >= state.players.length) {
      // Nihče ni uganil -> zdaj končno razkrij rang
      state.phase = "REVEALING";
      state.revealOutcome = "all_missed";
      const card = state.currentCard;
      elActiveFront.innerHTML = buildFullCardHTML(card, true, false, true);
      elHubFeedback.textContent = `Nihče ni uganil! Pravi rang: #${card.rank}`;
      elHubFeedback.className = "hub-feedback miss";
      elHubFeedback.classList.remove("hidden");
      showToast(`Nihče ni uganil! #${card.rank} gre na odpad.`, 2600);
      renderSeats();
      updateHubUI();
      return;
    }

    // Karta ostane SKRITA (#???) in preide na naslednjega igralca v smeri urinega kazalca
    state.actingPlayerIdx = (state.actingPlayerIdx + 1) % state.players.length;
    state.phase = "STEALING";
    state.manualHubSpin = 0;

    const nextPlayer = state.players[state.actingPlayerIdx];
    elHubFeedback.textContent = `${prefixMsg} Naprej: ${nextPlayer.name}`;
    elHubFeedback.className = "hub-feedback miss";
    elHubFeedback.classList.remove("hidden");
    showToast(`★ Priložnost za krajo: ${nextPlayer.name}!`, 2200);

    renderSeats();
    updateHubUI();
  }

  function finalizeCorrectCard(winnerPlayer, card, slotIndex) {
    clearAutoAdvance();
    if (!state.currentCard || state.currentCard.rank !== card.rank) return;

    const seatEl = elSeatsLayer.querySelector(`.seat[data-player="${winnerPlayer.id}"]`);
    flyCard(elActiveFlip, seatEl, () => {
      winnerPlayer.cards.splice(slotIndex, 0, card);
      winnerPlayer.cards.sort((a, b) => a.rank - b.rank);
      state.lastAddedRank = card.rank;

      if (winnerPlayer.cards.length >= state.targetCards) {
        triggerVictory(winnerPlayer);
        return;
      }

      state.turnPlayerIdx = (state.turnPlayerIdx + 1) % state.players.length;
      state.actingPlayerIdx = state.turnPlayerIdx;
      state.currentCard = null;
      state.stealAttemptCount = 0;
      state.manualHubSpin = 0;
      state.phase = "IDLE_DRAW";
      renderSeats();
      updateHubUI();
    });
  }

  function handleNextButton() {
    if (state.phase === "GUESSING" || state.phase === "STEALING") {
      // Igralec preskoči / preda priložnost naslednjemu
      sfx.tick();
      const p = state.players[state.actingPlayerIdx];
      advanceAfterMiss(`${p.name} preskoči.`);
      return;
    }

    if (state.phase === "REVEALING") {
      clearAutoAdvance();
      if (state.revealOutcome === "all_missed") {
        state.discardPile.push(state.currentCard);
        state.turnPlayerIdx = (state.turnPlayerIdx + 1) % state.players.length;
        state.actingPlayerIdx = state.turnPlayerIdx;
        state.currentCard = null;
        state.stealAttemptCount = 0;
        state.manualHubSpin = 0;
        state.phase = "IDLE_DRAW";
        renderSeats();
        updateHubUI();
      } else {
        // Takoj zaključi pravilni odgovor in umesti karto
        const p = state.players[state.actingPlayerIdx];
        const card = state.currentCard;
        const idx = p.cards.findIndex((c) => c.rank > card.rank);
        const slotIndex = idx === -1 ? p.cards.length : idx;
        finalizeCorrectCard(p, card, slotIndex);
      }
    }
  }

  function triggerVictory(winner) {
    state.phase = "VICTORY";
    sfx.victory();
    renderSeats();

    elVictoryWinner.textContent = winner.name;
    elVictoryWinner.style.color = winner.color;
    elVictoryStats.textContent = `${winner.cards.length} kart · ${winner.steals} kraj · ${winner.correct} pravilnih`;

    const ranked = [...state.players].sort((a, b) => {
      if (b.cards.length !== a.cards.length) return b.cards.length - a.cards.length;
      return b.steals - a.steals;
    });

    elVictoryLB.innerHTML = ranked
      .map(
        (p, i) => `
        <div class="lb-row ${i === 0 ? "lb-first" : ""}">
          <div class="lb-left">
            <span class="lb-pos">${i === 0 ? "👑" : i + 1 + "."}</span>
            <span class="player-swatch" style="background:${p.color}"></span>
            <span>${esc(p.name)}</span>
          </div>
          <span class="lb-score">${p.cards.length}/${state.targetCards} kart</span>
        </div>`
      )
      .join("");

    elVictoryModal.classList.remove("hidden");

    // Praznični konfeti
    spawnConfetti(90, window.innerWidth * 0.25, window.innerHeight * 0.45);
    spawnConfetti(90, window.innerWidth * 0.75, window.innerHeight * 0.45);
    setTimeout(() => spawnConfetti(70, window.innerWidth * 0.5, window.innerHeight * 0.35), 450);
    setTimeout(() => spawnConfetti(60, window.innerWidth * 0.35, window.innerHeight * 0.5), 950);
  }

  // ===== TIMELINE INSPECTOR MODAL =====
  function openInspector(playerIdx) {
    const p = state.players[playerIdx];
    if (!p) return;
    sfx.tick();
    state.inspectorPlayerIdx = playerIdx;
    state.inspectorRotation = 0;
    elInspectorDialog.style.transform = "rotate(0deg)";

    elInspectorDot.style.background = p.color;
    elInspectorTitle.textContent = p.name;
    elInspectorSub.textContent = `${p.cards.length} / ${state.targetCards} kart · #1 (levo) → #100 (desno)`;

    const canPlaceHere =
      (state.phase === "GUESSING" || state.phase === "STEALING") &&
      playerIdx === state.actingPlayerIdx &&
      Boolean(state.currentCard);

    if (canPlaceHere) {
      elInspectorClue.classList.remove("hidden");
      elInspectorClueTerm.textContent = state.currentCard.term;
    } else {
      elInspectorClue.classList.add("hidden");
    }

    elInspectorScroll.innerHTML = "";

    const makeDropBtn = (slotIdx) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "inspector-drop-btn";
      b.textContent = "+ VSTAVI SEM";
      b.addEventListener("click", () => handlePlaceAt(slotIdx, b));
      return b;
    };

    if (canPlaceHere) elInspectorScroll.appendChild(makeDropBtn(0));

    p.cards.forEach((card, i) => {
      const wrap = document.createElement("div");
      wrap.className = "inspector-card-wrap";
      wrap.innerHTML = buildFullCardHTML(card, true, true, false);
      elInspectorScroll.appendChild(wrap);
      if (canPlaceHere) elInspectorScroll.appendChild(makeDropBtn(i + 1));
    });

    elInspectorModal.classList.remove("hidden");
  }

  function closeInspector() {
    elInspectorModal.classList.add("hidden");
    state.inspectorPlayerIdx = null;
  }

  // ===== EVENTS =====
  $("target-cards-pills").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-target]");
    if (!btn) return;
    sfx.tick();
    state.targetCards = Number(btn.dataset.target);
    $("target-cards-pills")
      .querySelectorAll("button")
      .forEach((b) => b.classList.toggle("active", b === btn));
  });

  $("opt-tabletop").addEventListener("change", (e) => {
    state.tabletopMode = e.target.checked;
  });
  $("opt-sound").addEventListener("change", (e) => {
    state.soundEnabled = e.target.checked;
  });

  $("btn-start-game").addEventListener("click", () => {
    sfx.flip();
    startNewGame();
  });

  $("btn-setup-rules").addEventListener("click", () => {
    sfx.tick();
    elRulesModal.classList.remove("hidden");
  });
  $("btn-open-rules").addEventListener("click", () => {
    sfx.tick();
    elRulesModal.classList.remove("hidden");
  });
  $("btn-close-rules").addEventListener("click", () => {
    elRulesModal.classList.add("hidden");
  });
  elRulesModal.addEventListener("click", (e) => {
    if (e.target === elRulesModal) elRulesModal.classList.add("hidden");
  });

  $("btn-new-game").addEventListener("click", () => {
    clearAutoAdvance();
    state.dealToken = (state.dealToken || 0) + 1;
    closeInspector();
    elGame.classList.remove("active");
    elSetup.classList.add("active");
    state.phase = "SETUP";
    renderSetupScreen();
  });

  elBtnTabletop.addEventListener("click", () => {
    sfx.tick();
    state.tabletopMode = !state.tabletopMode;
    state.manualHubSpin = 0;
    updateCornerToggles();
    positionSeats();
    showToast(state.tabletopMode ? "🧭 Način mize (obrnjeno k robu)" : "🖥 Pokončni pogled", 1600);
  });

  elBtnSound.addEventListener("click", () => {
    state.soundEnabled = !state.soundEnabled;
    updateCornerToggles();
    if (state.soundEnabled) sfx.tick();
  });

  elDrawPile.addEventListener("click", handleDrawCard);
  elBtnNext.addEventListener("click", handleNextButton);

  $("btn-spin-card").addEventListener("click", () => {
    sfx.tick();
    state.manualHubSpin = (state.manualHubSpin + 90) % 360;
    updateTurnOrientation();
  });

  elBtnZoomActing.addEventListener("click", () => {
    openInspector(state.actingPlayerIdx);
  });

  $("btn-close-inspector").addEventListener("click", closeInspector);
  elInspectorModal.addEventListener("click", (e) => {
    if (e.target === elInspectorModal) closeInspector();
  });
  $("btn-inspector-rotate").addEventListener("click", () => {
    sfx.tick();
    state.inspectorRotation = (state.inspectorRotation + 90) % 360;
    elInspectorDialog.style.transform = `rotate(${state.inspectorRotation}deg)`;
  });

  $("btn-play-again").addEventListener("click", () => {
    sfx.flip();
    startNewGame();
  });
  $("btn-back-setup").addEventListener("click", () => {
    elVictoryModal.classList.add("hidden");
    elGame.classList.remove("active");
    elSetup.classList.add("active");
    state.phase = "SETUP";
    renderSetupScreen();
  });

  // Boot
  renderSetupScreen();
})();
