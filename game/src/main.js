// Tidebound Duels — turn flow: read the intent, play cards, pair suits for
// Resonance, fire the Spectrum, draft every 4 rounds, sink Captain Brine.

import { CARDS, STARTER_DECK, DRAFT_POOL, RIVAL_DECK, makeRng, shuffledDeck } from "./cards.js";
import { planIntent, intentAfterWeaken, executeIntent } from "./ai.js";
import { renderAll, renderLog, floatNumber, shakeTable, confettiRain, cardElement } from "./render.js";
import { sounds, toggleMute } from "./audio.js";

const $ = (id) => document.getElementById(id);
const HAND_LIMIT = 7;
const DRAFT_EVERY = 4;

let rng = makeRng(20261218);
let state = null;

function newFighter(hp, deckIds) {
  return { hp, maxHp: hp, shield: 0, energy: 0, maxEnergy: 3, hand: [], deck: shuffledDeck(deckIds, rng), discard: [] };
}

function newGame(seed) {
  rng = makeRng(seed);
  state = {
    phase: "title", // title | playing | rival | draft | win | loss
    round: 1,
    player: newFighter(30, STARTER_DECK),
    rival: newFighter(34, RIVAL_DECK),
    intent: null,
    chargedSlam: false,
    suitsThisTurn: [],
    playedThisTurn: [],
    spectrumFired: false,
    justDrew: 0,
    stats: { cardsPlayed: 0, resonances: 0, spectrums: 0, damageDealt: 0, drafts: 0 },
  };
  drawCards(state.player, 5);
  drawCards(state.rival, 5);
  state.intent = planIntent(state.round, state.rival.hp, state.rival.maxHp, rng);
  return state;
}

function drawCards(fighter, count) {
  let drawn = 0;
  for (let i = 0; i < count && fighter.hand.length < HAND_LIMIT; i++) {
    if (fighter.deck.length === 0) {
      fighter.deck = shuffledDeck(fighter.discard, rng);
      fighter.discard = [];
    }
    if (fighter.deck.length === 0) break;
    fighter.hand.push(fighter.deck.pop());
    drawn++;
  }
  return drawn;
}

function damageRival(amount, pierce) {
  let left = amount;
  if (!pierce && state.rival.shield > 0) {
    const absorbed = Math.min(state.rival.shield, left);
    state.rival.shield -= absorbed;
    left -= absorbed;
    floatNumber("rival", `-${absorbed} shield`, "#38bdf8");
  }
  if (left > 0) {
    state.rival.hp = Math.max(0, state.rival.hp - left);
    state.stats.damageDealt += left;
    floatNumber("rival", `-${left}`, "#ff5a4e");
    shakeTable();
    sounds.hit();
  }
}

function checkEnd() {
  if (state.rival.hp <= 0) { endGame(true); return true; }
  if (state.player.hp <= 0) { endGame(false); return true; }
  return false;
}

function playCard(index) {
  if (!state || state.phase !== "playing") return;
  const cardId = state.player.hand[index];
  if (!cardId) return;
  const card = CARDS[cardId];
  if (card.cost > state.player.energy) {
    sounds.denied();
    renderLog(`Not enough energy for ${card.name} (cost ${card.cost}).`);
    return;
  }
  state.player.energy -= card.cost;
  state.player.hand.splice(index, 1);
  state.player.discard.push(cardId);
  state.playedThisTurn.push(cardId);
  state.stats.cardsPlayed++;
  state.justDrew = 0;

  // Resonance: the second (and later) card of a suit this turn hits +2 harder.
  const resonant = state.suitsThisTurn.includes(card.suit);
  const bonus = resonant ? 2 : 0;
  if (resonant) state.stats.resonances++;
  state.suitsThisTurn.push(card.suit);

  const notes = [];
  if (card.dmg) damageRival(card.dmg + bonus, card.pierce);
  if (card.shield) {
    state.player.shield += card.shield + bonus;
    floatNumber("player", `+${card.shield + bonus} shield`, "#38bdf8");
    sounds.guard();
  }
  if (card.heal) {
    const healed = Math.min(card.heal + bonus, state.player.maxHp - state.player.hp);
    state.player.hp += healed;
    floatNumber("player", `+${healed}`, "#4ade80");
    sounds.heal();
  }
  if (card.weaken && state.intent) {
    state.intent = intentAfterWeaken(state.intent, card.weaken);
    notes.push(`intent weakened by ${card.weaken}`);
  }
  if (card.draw) state.justDrew = drawCards(state.player, card.draw);
  sounds.play();
  if (resonant) { sounds.combo(); notes.unshift("RESONANCE +2!"); }

  // Spectrum: three different suits in one turn burst for 5 and draw a card.
  if (!state.spectrumFired && new Set(state.suitsThisTurn).size >= 3) {
    state.spectrumFired = true;
    state.stats.spectrums++;
    sounds.spectrum();
    damageRival(5, false);
    state.justDrew += drawCards(state.player, 1);
    notes.unshift("SPECTRUM BURST 5!");
  }

  renderLog(`${card.name} played${notes.length ? " — " + notes.join(" ") : "."}`);
  renderAll(state, playCard);
  checkEnd();
}

function startPlayerTurn() {
  state.phase = "playing";
  state.suitsThisTurn = [];
  state.playedThisTurn = [];
  state.spectrumFired = false;
  state.player.maxEnergy = Math.min(5, 3 + Math.floor((state.round - 1) / 3));
  state.player.energy = state.player.maxEnergy;
  state.player.shield = Math.floor(state.player.shield / 2); // shields halve, never vanish outright
  state.justDrew = drawCards(state.player, Math.max(0, 5 - state.player.hand.length));
  if (state.justDrew) sounds.deal();
  state.intent = planIntent(state.round, state.rival.hp, state.rival.maxHp, rng);
  renderLog(state.chargedSlam
    ? "The tidal slam lands at the end of this turn — shield up!"
    : `Round ${state.round}: Brine intends — ${state.intent.text}.`);
  renderAll(state, playCard);
}

function endTurn() {
  if (!state || state.phase !== "playing") return;
  state.phase = "rival";
  renderAll(state, playCard);
  renderLog("Captain Brine moves\u2026");
  setTimeout(() => {
    const events = executeIntent(state.intent, state);
    for (const event of events) {
      if (event.log) renderLog(event.log);
      if (event.target) floatNumber(event.target, event.text, event.color);
    }
    if (events.some((e) => e.target === "player")) { shakeTable(); sounds.hurt(); }
    // Brine also plays a card from his hand for flavour and pressure.
    if (state.rival.hand.length) {
      const played = state.rival.hand.splice(Math.floor(rng() * state.rival.hand.length), 1)[0];
      state.rival.discard.push(played);
      drawCards(state.rival, 1);
    }
    renderAll(state, playCard);
    if (checkEnd()) return;
    state.round++;
    if (state.round % DRAFT_EVERY === 1 && state.round > 1) openDraft();
    else startPlayerTurn();
  }, 850);
}

function openDraft() {
  state.phase = "draft";
  const choices = shuffledDeck(DRAFT_POOL, rng).slice(0, 3);
  const row = $("draft-choices");
  row.innerHTML = "";
  choices.forEach((cardId) => {
    const el = cardElement(cardId);
    el.type = "button";
    el.addEventListener("click", () => {
      state.player.deck.push(cardId);
      if (state.player.hand.length < HAND_LIMIT) state.player.hand.push(cardId);
      state.stats.drafts++;
      sounds.draft();
      $("draft-screen").hidden = true;
      renderLog(`${CARDS[cardId].name} joins your deck!`);
      startPlayerTurn();
    });
    row.appendChild(el);
  });
  $("draft-screen").hidden = false;
  renderAll(state, playCard);
}

function endGame(won) {
  state.phase = won ? "win" : "loss";
  $("end-screen").hidden = false;
  $("end-screen").querySelector(".end-panel").classList.toggle("loss", !won);
  $("end-emblem").textContent = won ? "\u{1F3C6}" : "\u{1F30A}";
  $("end-title").textContent = won ? "VICTORY!" : "SUNK\u2026";
  $("end-line").textContent = won
    ? `Captain Brine goes down with the tide in ${state.round} rounds.`
    : `Brine wins this tide. Read his intent, guard the slam, draft bigger.`;
  $("end-stats").innerHTML = [
    [state.round, "ROUNDS"],
    [state.stats.cardsPlayed, "CARDS PLAYED"],
    [state.stats.resonances, "RESONANCES"],
    [state.stats.spectrums, "SPECTRUMS"],
    [state.stats.damageDealt, "DAMAGE DEALT"],
  ].map(([value, label]) => `<div class="stat-box"><b>${value}</b><span>${label}</span></div>`).join("");
  if (won) { sounds.win(); confettiRain(); } else sounds.lose();
  renderAll(state, playCard);
}

function startDuel() {
  $("title-screen").hidden = true;
  $("end-screen").hidden = true;
  state.player.energy = state.player.maxEnergy;
  startPlayerTurn();
}

function rematch() {
  newGame(Math.floor(Math.random() * 1e9));
  $("end-screen").hidden = true;
  startDuel();
}

// ---- Screenshot staging: ?shot=title|duel|draft|win|loss renders a real,
// deterministic mid-game state of this same code for the entry screenshots.
function stageShot(name) {
  document.body.classList.add("shot-mode");
  newGame(20261218);
  if (name === "title") {
    // A lively table behind the title: both hands dealt, intent showing.
    state.player.hand = ["magmaSlam", "waveGuard", "kindling", "cyclone", "elderBloom"];
    state.player.energy = 3;
    state.rival.hp = 27;
    state.player.hp = 24;
    state.player.shield = 6;
    state.intent = { kind: "strike", icon: "\u2694\uFE0F", value: 8, text: "Heavy Strike for 8", hint: "Guard up, or race him down?", weakened: 0 };
    renderAll(state, playCard);
    renderLog("Round 4: Brine intends — Heavy Strike for 8.");
    return;
  }
  $("title-screen").hidden = true;
  if (name === "duel") {
    state.phase = "playing";
    state.round = 5;
    state.rival.hp = 19; state.rival.shield = 8;
    state.player.hp = 21; state.player.shield = 6;
    state.player.energy = 2; state.player.maxEnergy = 4;
    state.player.hand = ["flameArc", "waveGuard", "skyfall", "sapling", "riptide"];
    state.playedThisTurn = ["cinderJab", "kindling"];
    state.suitsThisTurn = ["ember", "ember"];
    state.intent = { kind: "barrage", icon: "\u{1F4A5}", value: 3, text: "Barrage: 3 hits of 3", hint: "Shield eats every hit. Stack it!", weakened: 0 };
    renderAll(state, playCard);
    renderLog("RESONANCE +2! Pair again, or chase the Spectrum burst.");
    return;
  }
  if (name === "draft") {
    state.phase = "draft";
    state.round = 5;
    state.rival.hp = 22; state.player.hp = 23; state.player.shield = 4;
    state.player.energy = 4; state.player.maxEnergy = 4;
    state.player.hand = ["flameArc", "waveGuard", "quickGust", "deepMend"];
    state.intent = { kind: "wall", icon: "\u{1F6E1}\uFE0F", value: 10, text: "Raises a 10 shield wall", hint: "Pierce it with Magma Slam, or build up.", weakened: 0 };
    const row = $("draft-choices");
    row.innerHTML = "";
    ["magmaSlam", "elderBloom", "skyfall"].forEach((cardId) => {
      const el = cardElement(cardId);
      el.type = "button";
      row.appendChild(el);
    });
    $("draft-screen").hidden = false;
    renderAll(state, playCard);
    renderLog("Round 5: the tide offers you a stronger deck.");
    return;
  }
  if (name === "win" || name === "loss") {
    const won = name === "win";
    state.round = won ? 9 : 11;
    state.rival.hp = won ? 0 : 14;
    state.player.hp = won ? 17 : 0;
    state.player.shield = won ? 5 : 0;
    state.player.energy = 1; state.player.maxEnergy = 5;
    state.player.hand = ["tsunami", "waveGuard", "kindling", "cyclone"];
    state.playedThisTurn = won ? ["magmaSlam", "flameArc"] : ["waveGuard"];
    state.suitsThisTurn = won ? ["ember", "ember"] : ["tide"];
    state.stats = { cardsPlayed: won ? 23 : 27, resonances: won ? 6 : 4, spectrums: won ? 3 : 2, damageDealt: won ? 41 : 29, drafts: 2 };
    state.intent = { kind: "strike", icon: "\u2694\uFE0F", value: 9, text: "Heavy Strike for 9", hint: "Guard up, or race him down?", weakened: 0 };
    renderAll(state, playCard);
    endGame(won);
    document.querySelectorAll(".confetti-bit").forEach((bit, i) => {
      bit.style.animationDelay = "0s";
      bit.style.top = `${(i * 37) % 70}vh`;
    });
  }
}

function boot() {
  const shot = new URLSearchParams(location.search).get("shot");
  $("start-button").addEventListener("click", startDuel);
  $("rematch-button").addEventListener("click", rematch);
  $("end-turn").addEventListener("click", endTurn);
  document.addEventListener("keydown", (event) => {
    if (!state) return;
    if (event.key === "m" || event.key === "M") { renderLog(toggleMute() ? "Sound off." : "Sound on."); return; }
    if (state.phase === "title" && (event.key === "Enter" || event.key === " ")) { startDuel(); return; }
    if ((state.phase === "win" || state.phase === "loss") && (event.key === "r" || event.key === "R")) { rematch(); return; }
    if (state.phase !== "playing") return;
    if (event.key === "Enter" || event.key === "e" || event.key === "E") endTurn();
    const slot = Number(event.key);
    if (slot >= 1 && slot <= HAND_LIMIT) playCard(slot - 1);
  });
  if (shot) { stageShot(shot); return; }
  newGame(Math.floor(Math.random() * 1e9));
  state.player.energy = state.player.maxEnergy;
  renderAll(state, playCard);
  renderLog("Captain Brine is waiting. Read his intent, then strike.");
}

boot();
