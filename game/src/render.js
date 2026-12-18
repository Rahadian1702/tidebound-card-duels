// Rendering: DOM cards with big numerals and suit shapes, fanned hands,
// floating damage numbers and confetti. Pure view code — no game rules here.

import { CARDS, SUITS, RELICS } from "./cards.js";
import { TIDE_MAX, unleashReady } from "./effects.js";
import { intentMath, forecastLabel, enraged } from "./forecast.js";

const $ = (id) => document.getElementById(id);

export function cardElement(cardId, options = {}) {
  const card = CARDS[cardId];
  const suit = SUITS[card.suit];
  const el = document.createElement(options.static ? "div" : "button");
  el.className = `card suit-${card.suit}` + (options.className ? ` ${options.className}` : "");
  el.innerHTML = `
    <div class="band"><span class="suit-shape">${suit.shape}</span><span class="card-name">${card.name}</span></div>
    <div class="cost" title="Energy cost">${card.cost}</div>
    <div class="art" aria-hidden="true">${card.icon}</div>
    <div class="power">${card.power}</div>
    <div class="effect">${card.text}</div>
    ${options.keyHint ? `<div class="key-hint">${options.keyHint}</div>` : ""}`;
  el.setAttribute("aria-label", `${card.name}, ${suit.name} suit, cost ${card.cost}. ${card.text}`);
  return el;
}

function fanTransform(index, count, spread, lift) {
  const mid = (count - 1) / 2;
  const offset = index - mid;
  return `rotate(${(offset * spread).toFixed(1)}deg) translateY(${Math.abs(offset) * lift}px)`;
}

export function renderHands(state, onPlay) {
  // Brine's hand is FACE-UP: you can see the heal/wall he is holding and
  // plan around it. His strongest card is ringed — that is what he plays.
  const rivalHand = $("rival-hand");
  rivalHand.innerHTML = "";
  const strongest = state.rival.hand.reduce(
    (best, id, i) => (CARDS[id].power > (best < 0 ? -1 : CARDS[state.rival.hand[best]].power) ? i : best), -1);
  state.rival.hand.forEach((cardId, i) => {
    const el = cardElement(cardId, { static: true, className: "rival-mini" + (i === strongest ? " rival-next" : "") });
    el.style.transform = fanTransform(i, state.rival.hand.length, 4, 3);
    rivalHand.appendChild(el);
  });

  const playerHand = $("player-hand");
  playerHand.innerHTML = "";
  const suitsPlayed = new Set(state.suitsThisTurn);
  state.player.hand.forEach((cardId, i) => {
    const card = CARDS[cardId];
    const el = cardElement(cardId, { keyHint: String(i + 1) });
    el.type = "button";
    el.style.transform = fanTransform(i, state.player.hand.length, 4, 4);
    if (card.cost > state.player.energy || state.phase !== "playing") el.classList.add("unaffordable");
    if (suitsPlayed.has(card.suit)) el.classList.add("resonant"); // pairing this suit resonates
    if (card.dmg && card.suit === state.weakSuit) el.classList.add("exposed"); // weak suit: +3
    if (state.discardMode) el.classList.add("discard-target");
    if (state.justDrew > 0 && i >= state.player.hand.length - state.justDrew) {
      el.classList.add("dealt");
      el.style.animationDelay = `${(i - (state.player.hand.length - state.justDrew)) * 0.07}s`;
    }
    el.addEventListener("click", () => onPlay(i));
    playerHand.appendChild(el);
  });
}

export function renderPlayed(state) {
  const row = $("played-cards");
  row.innerHTML = "";
  if (state.playedThisTurn.length === 0) {
    row.innerHTML = `<div class="played-empty">Play cards from your hand.<br>Pair a suit for <b>Resonance +2</b> — three suits burst for 5!</div>`;
    return;
  }
  state.playedThisTurn.forEach((cardId, i) => {
    const el = cardElement(cardId, { static: true, className: "played" + (i === state.playedThisTurn.length - 1 ? " slammed" : "") });
    row.appendChild(el);
  });
}

export function renderCombo(state) {
  const pips = $("combo-pips");
  pips.innerHTML = "";
  for (const [key, suit] of Object.entries(SUITS)) {
    const pip = document.createElement("div");
    const lit = state.suitsThisTurn.includes(key);
    pip.className = "pip" + (lit ? ` lit-${key}` : "");
    pip.textContent = suit.shape;
    pip.title = suit.name;
    pips.appendChild(pip);
  }
  const distinct = new Set(state.suitsThisTurn).size;
  $("combo-note").innerHTML = state.spectrumFired
    ? "<b>SPECTRUM BURST fired!</b>"
    : distinct === 2
      ? "One more suit = <b>Spectrum burst 5</b>!"
      : state.suitsThisTurn.length >= 2
        ? "<b>Resonance lit!</b> Two more suits = Spectrum."
        : "Pair a suit: <b>Resonance +2</b><br>3 suits: <b>Spectrum burst 5</b>";
}

export function renderHud(state) {
  $("rival-hp").textContent = state.rival.hp;
  $("player-hp").textContent = state.player.hp;
  $("rival-life-fill").style.width = `${(state.rival.hp / state.rival.maxHp) * 100}%`;
  $("player-life-fill").style.width = `${(state.player.hp / state.player.maxHp) * 100}%`;
  for (const who of ["rival", "player"]) {
    const badge = $(`${who}-shield`);
    badge.hidden = state[who].shield <= 0;
    badge.innerHTML = `&#128737; ${state[who].shield}`;
    $(`${who}-piles`).textContent = `Deck ${state[who].deck.length} \u00B7 Discard ${state[who].discard.length}`;
  }
  const orbs = $("energy-orbs");
  orbs.innerHTML = "";
  for (let i = 0; i < state.player.maxEnergy; i++) {
    const orb = document.createElement("span");
    orb.className = "orb" + (i < state.player.energy ? " full" : "");
    orbs.appendChild(orb);
  }
  $("round-number").textContent = state.round;
  if (state.intent) {
    $("intent-icon").textContent = state.chargedSlam ? "\u{1F30A}" : state.intent.icon;
    $("intent-text").textContent = state.chargedSlam ? "TIDAL SLAM for 13!" : state.intent.text;
    $("intent-hint").textContent = state.chargedSlam ? "Shield up NOW — it lands this turn!" : state.intent.hint;
    $("intent-math").textContent = intentMath(state.intent, state.chargedSlam, state.player.shield, state.player.hp);
    $("forecast-chip").textContent = forecastLabel(state.forecast);
  }
  $("end-turn").disabled = state.phase !== "playing";
  const discardButton = $("discard-mode");
  discardButton.disabled = state.phase !== "playing" || state.discardedThisTurn;
  discardButton.classList.toggle("armed", !!state.discardMode);
  discardButton.innerHTML = state.discardedThisTurn
    ? "&#8646; DISCARD USED"
    : state.discardMode ? "&#8646; PICK A CARD TO DISCARD" : "&#8646; DISCARD &rarr; +1&#9889; (D)";
  renderStatuses(state);
  renderTide(state);
  renderRelics(state);
}

// Status badges under each fighter: Burn stacks ticking on Brine, Thorns
// waiting to reflect his next hit. Hidden when nothing is active.
export function renderStatuses(state) {
  const rival = $("rival-status");
  const weak = SUITS[state.weakSuit];
  rival.innerHTML =
    (enraged(state.rival) ? `<span class="status-badge enraged" title="Phase 2: intents hit harder">&#128545; PHASE 2 ENRAGED</span>` : "") +
    `<span class="status-badge weak" title="Exposed: ${weak.name} damage deals +3 this round">&#127919; WEAK: ${weak.shape} ${weak.name} +3</span>` +
    (state.rival.burn > 0
      ? `<span class="status-badge burn" title="Burn ticks at end of your turn">&#128293; BURN x${state.rival.burn}</span>` : "");
  const player = $("player-status");
  player.innerHTML = state.player.thorns > 0
    ? `<span class="status-badge thorns" title="Thorns reflect rival hits">&#127797; THORNS ${state.player.thorns}</span>` : "";
}

// The tide meter fills as you play cards; full tide arms the Unleash button.
export function renderTide(state) {
  $("tide-fill").style.width = `${(state.tide / TIDE_MAX) * 100}%`;
  $("tide-count").textContent = `${state.tide}/${TIDE_MAX}`;
  const button = $("unleash");
  const ready = unleashReady(state.tide) && state.phase === "playing";
  button.disabled = !ready;
  button.classList.toggle("ready", ready);
  button.innerHTML = ready
    ? "&#127754; UNLEASH NOW: 6 pierce + draw (T)"
    : `&#127754; UNLEASH at full tide (T)`;
}

// Owned relics as labelled chips, so a drafted build is visible at a glance.
export function renderRelics(state) {
  const row = $("relic-row");
  row.innerHTML = state.relics.length
    ? state.relics.map((id) => `<span class="relic-chip" title="${RELICS[id].text}">${RELICS[id].icon} ${RELICS[id].name}</span>`).join("")
    : `<span class="relic-none">No relic yet — draft one every 4 rounds</span>`;
}

export function renderLog(text) {
  $("log").textContent = text;
}

export function floatNumber(target, text, color) {
  const layer = $("floaters");
  const el = document.createElement("div");
  el.className = "floater";
  el.textContent = text;
  el.style.color = color;
  el.style.left = target === "rival" ? "18%" : "16%";
  el.style.top = target === "rival" ? "-34%" : "88%";
  layer.appendChild(el);
  setTimeout(() => el.remove(), 1200);
}

export function shakeTable() {
  const table = $("table");
  table.classList.remove("shaking");
  void table.offsetWidth; // restart the animation
  table.classList.add("shaking");
}

export function confettiRain(count = 90) {
  const colors = ["#e63b2e", "#1479c9", "#1d9e57", "#8b3fd9", "#ffb703", "#ff7bac"];
  for (let i = 0; i < count; i++) {
    const bit = document.createElement("div");
    bit.className = "confetti-bit";
    bit.style.left = `${Math.random() * 100}vw`;
    bit.style.background = colors[i % colors.length];
    bit.style.animationDelay = `${Math.random() * 0.7}s`;
    bit.style.borderRadius = i % 3 ? "2px" : "50%";
    document.body.appendChild(bit);
    setTimeout(() => bit.remove(), 3400);
  }
}

export function renderAll(state, onPlay) {
  renderHud(state);
  renderHands(state, onPlay);
  renderPlayed(state);
  renderCombo(state);
}
