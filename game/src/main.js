// Tidebound Duels — turn flow: read the intent, play cards, pair suits for
// Resonance, fire the Spectrum, draft every 4 rounds, sink Captain Brine.

import { CARDS, RELICS, STARTER_DECK, DRAFT_POOL, RIVAL_DECK, makeRng, shuffledDeck } from "./cards.js";
import { burnTickDamage, cooledBurn, fadedThorns, tideGain, tideAfter, unleashReady, UNLEASH_DAMAGE } from "./effects.js";
import { planIntent, intentAfterWeaken, executeIntent } from "./ai.js";
import { weakSuitForRound, exposedBonus, enraged, enrageIntent } from "./forecast.js";
import { renderAll, renderLog, floatNumber, shakeTable, confettiRain, cardElement } from "./render.js";
import { sounds, toggleMute } from "./audio.js";

const $ = (id) => document.getElementById(id);
const HAND_LIMIT = 7;
const DRAFT_EVERY = 4;

let rng = makeRng(20261218);
let state = null;

function newFighter(hp, deckIds) {
  return { hp, maxHp: hp, shield: 0, energy: 0, maxEnergy: 3, burn: 0, thorns: 0, hand: [], deck: shuffledDeck(deckIds, rng), discard: [] };
}

function newGame(seed) {
  rng = makeRng(seed);
  state = {
    phase: "title", // title | playing | rival | draft | win | loss
    round: 1,
    player: newFighter(30, STARTER_DECK),
    rival: newFighter(34, RIVAL_DECK),
    intent: null,
    forecast: null,
    weakSuit: weakSuitForRound(1),
    discardMode: false,
    discardedThisTurn: false,
    chargedSlam: false,
    suitsThisTurn: [],
    playedThisTurn: [],
    spectrumFired: false,
    justDrew: 0,
    tide: 0,
    relics: [],
    stats: { cardsPlayed: 0, resonances: 0, spectrums: 0, damageDealt: 0, drafts: 0, burnDamage: 0, unleashes: 0, exposedHits: 0 },
  };
  drawCards(state.player, 5);
  drawCards(state.rival, 5);
  state.intent = planIntent(state.round, state.rival.hp, state.rival.maxHp, rng);
  state.forecast = planIntent(state.round + 1, state.rival.hp, state.rival.maxHp, rng);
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

// Discard-for-energy: once per turn, bin a dead card for +1 energy.
// The choice (which card is dead?) is the decision.
function discardForEnergy(index) {
  const cardId = state.player.hand[index];
  if (!cardId || state.discardedThisTurn) return;
  state.player.hand.splice(index, 1);
  state.player.discard.push(cardId);
  state.player.energy += 1;
  state.discardMode = false;
  state.discardedThisTurn = true;
  sounds.deal();
  renderLog(`${CARDS[cardId].name} discarded — +1 energy.`);
  renderAll(state, playCard);
}

function playCard(index) {
  if (!state || state.phase !== "playing") return;
  if (state.discardMode) { discardForEnergy(index); return; }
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
  const exposed = exposedBonus(card, state.weakSuit);
  if (exposed) { state.stats.exposedHits++; notes.push("EXPOSED +3!"); }
  if (card.dmg) damageRival(card.dmg + bonus + exposed, card.pierce);
  if (card.energy) { state.player.energy += card.energy; notes.push(`+${card.energy} energy`); }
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
  if (card.burn) {
    state.rival.burn += card.burn + (resonant ? 1 : 0);
    notes.push(`Burn x${state.rival.burn} ticking`);
  }
  if (card.thorns) {
    state.player.thorns += card.thorns + bonus;
    notes.push(`Thorns ${state.player.thorns} up`);
  }
  state.tide = tideAfter(state.tide, tideGain(resonant));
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

// Full tide: spend it on a piercing wave and a fresh card. Timing it
// through a shield wall (or before a mend) is the decision.
function unleashTide() {
  if (!state || state.phase !== "playing" || !unleashReady(state.tide)) return;
  state.tide = 0;
  state.stats.unleashes++;
  sounds.spectrum();
  damageRival(UNLEASH_DAMAGE, true);
  state.justDrew = drawCards(state.player, 1);
  renderLog(`UNLEASH! The tide crashes through for ${UNLEASH_DAMAGE} pierce.`);
  renderAll(state, playCard);
  checkEnd();
}

function startPlayerTurn() {
  state.phase = "playing";
  state.discardMode = false;
  state.discardedThisTurn = false;
  state.weakSuit = weakSuitForRound(state.round);
  state.suitsThisTurn = [];
  state.playedThisTurn = [];
  state.spectrumFired = false;
  state.player.maxEnergy = Math.min(5, 3 + Math.floor((state.round - 1) / 3));
  state.player.energy = state.player.maxEnergy;
  state.player.shield = Math.floor(state.player.shield / 2); // shields halve, never vanish outright
  if (state.relics.includes("tideCharm")) state.player.shield += 3;
  if (state.relics.includes("groveSeed")) state.player.hp = Math.min(state.player.maxHp, state.player.hp + 2);
  state.justDrew = drawCards(state.player, Math.max(0, 5 - state.player.hand.length));
  if (state.relics.includes("galeFeather")) state.justDrew += drawCards(state.player, 1);
  if (state.justDrew) sounds.deal();
  // Forecast queue: last turn's NEXT becomes this turn's intent (enrage
  // may harden it), and a fresh NEXT is rolled for you to plan against.
  state.intent = enrageIntent(
    state.forecast || planIntent(state.round, state.rival.hp, state.rival.maxHp, rng),
    enraged(state.rival));
  state.forecast = planIntent(state.round + 1, state.rival.hp, state.rival.maxHp, rng);
  renderLog(state.chargedSlam
    ? "The tidal slam lands at the end of this turn — shield up!"
    : `Round ${state.round}: Brine intends — ${state.intent.text}.`);
  renderAll(state, playCard);
}

function endTurn() {
  if (!state || state.phase !== "playing") return;
  // Burn ticks before Brine moves; then a stack cools and thorns fade.
  const burnDamage = burnTickDamage(state.rival.burn, state.relics.includes("emberHeart"));
  if (burnDamage > 0) {
    state.rival.hp = Math.max(0, state.rival.hp - burnDamage);
    state.stats.burnDamage += burnDamage;
    state.stats.damageDealt += burnDamage;
    floatNumber("rival", `\u{1F525}-${burnDamage}`, "#f97316");
    renderLog(`Burn ticks for ${burnDamage}!`);
    state.rival.burn = cooledBurn(state.rival.burn);
    renderAll(state, playCard);
    if (checkEnd()) return;
  }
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
    // Brine plays his strongest FACE-UP card (the ringed one you could
    // read all turn) at half strength, then draws back up.
    if (state.rival.hand.length && state.player.hp > 0) {
      let best = 0;
      state.rival.hand.forEach((id, i) => { if (CARDS[id].power > CARDS[state.rival.hand[best]].power) best = i; });
      const playedId = state.rival.hand.splice(best, 1)[0];
      const played = CARDS[playedId];
      state.rival.discard.push(playedId);
      drawCards(state.rival, 1);
      if (played.dmg) {
        const hit = Math.ceil(played.dmg / 2);
        const absorbed = Math.min(state.player.shield, hit);
        state.player.shield -= absorbed;
        state.player.hp = Math.max(0, state.player.hp - (hit - absorbed));
        floatNumber("player", `-${hit - absorbed}`, "#f87171");
        renderLog(`Brine plays ${played.name} for ${hit}!`);
      } else if (played.shield) {
        state.rival.shield += Math.ceil(played.shield / 2);
        renderLog(`Brine plays ${played.name} — shield up.`);
      } else if (played.heal) {
        state.rival.hp = Math.min(state.rival.maxHp, state.rival.hp + Math.ceil(played.heal / 2));
        renderLog(`Brine plays ${played.name} and mends.`);
      }
    }
    state.player.thorns = fadedThorns(state.player.thorns);
    renderAll(state, playCard);
    if (checkEnd()) return;
    state.round++;
    if (state.round % DRAFT_EVERY === 1 && state.round > 1) openDraft();
    else startPlayerTurn();
  }, 850);
}

function relicElement(relicId) {
  const relic = RELICS[relicId];
  const el = document.createElement("button");
  el.type = "button";
  el.className = "card relic-card";
  el.innerHTML = `<div class="band"><span class="suit-shape">\u2726</span><span class="card-name">${relic.name}</span></div>
    <div class="art" aria-hidden="true">${relic.icon}</div>
    <div class="relic-tag">RELIC</div>
    <div class="effect relic-effect">${relic.text}</div>`;
  el.setAttribute("aria-label", `Relic ${relic.name}. ${relic.text}`);
  return el;
}

function openDraft() {
  state.phase = "draft";
  // Two stronger cards and (while any remain) one relic: build wide or deep.
  const unowned = Object.keys(RELICS).filter((id) => !state.relics.includes(id));
  const cardChoices = shuffledDeck(DRAFT_POOL, rng).slice(0, unowned.length ? 2 : 3);
  const row = $("draft-choices");
  row.innerHTML = "";
  cardChoices.forEach((cardId) => {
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
  if (unowned.length) {
    const relicId = unowned[Math.floor(rng() * unowned.length)];
    const el = relicElement(relicId);
    el.addEventListener("click", () => {
      state.relics.push(relicId);
      state.stats.drafts++;
      sounds.draft();
      $("draft-screen").hidden = true;
      renderLog(`${RELICS[relicId].name} is yours — it works every turn now.`);
      startPlayerTurn();
    });
    row.appendChild(el);
  }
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
    [state.stats.exposedHits || 0, "EXPOSED HITS"],
    [state.stats.unleashes, "TIDE UNLEASHES"],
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
    state.rival.burn = 2; state.player.thorns = 3; state.tide = 4;
    state.relics = ["tideCharm"];
    state.rival.hand = ["flameArc", "waveGuard", "deepMend", "cyclone", "thornwall"];
    state.weakSuit = "ember";
    state.intent = { kind: "strike", icon: "\u2694\uFE0F", value: 8, text: "Heavy Strike for 8", hint: "Guard up, or race him down?", weakened: 0 };
    state.forecast = { kind: "wall", icon: "\u{1F6E1}\uFE0F", value: 10, text: "Raises a 10 shield wall", hint: "Pierce it.", weakened: 0 };
    renderAll(state, playCard);
    renderLog("Round 4: Brine intends — Heavy Strike for 8.");
    return;
  }
  $("title-screen").hidden = true;
  if (name === "duel") {
    state.phase = "playing";
    state.round = 6;
    state.rival.hp = 16; state.rival.shield = 8; state.rival.burn = 3;
    state.player.hp = 21; state.player.shield = 6; state.player.thorns = 3;
    state.player.energy = 3; state.player.maxEnergy = 4;
    state.tide = 6;
    state.relics = ["emberHeart", "tideCharm"];
    state.weakSuit = "gale";
    state.rival.hand = ["deepMend", "flameArc", "waveGuard", "cyclone", "sapling"];
    state.player.hand = ["flameArc", "skyfall", "sapling", "riptide", "thornwall"];
    state.playedThisTurn = ["cinderJab", "kindling", "waveGuard"];
    state.suitsThisTurn = ["ember", "ember", "tide"];
    state.intent = { kind: "barrage", icon: "\u{1F4A5}", value: 3, text: "Barrage: 3 hits of 3", hint: "Shield + Thorns eat every hit!", weakened: 0 };
    state.forecast = { kind: "mend", icon: "\u{1F41A}", value: 8, text: "Mends himself for 8", hint: "Burst him now!", weakened: 0 };
    renderAll(state, playCard);
    renderLog("Skyfall is EXPOSED +3, tide is FULL — burst him before he mends!");
    return;
  }
  if (name === "draft") {
    state.phase = "draft";
    state.round = 5;
    state.rival.hp = 22; state.player.hp = 23; state.player.shield = 4;
    state.player.energy = 4; state.player.maxEnergy = 4;
    state.player.hand = ["flameArc", "waveGuard", "quickGust", "deepMend"];
    state.intent = { kind: "wall", icon: "\u{1F6E1}\uFE0F", value: 10, text: "Raises a 10 shield wall", hint: "Pierce it with Magma Slam, or build up.", weakened: 0 };
    state.forecast = { kind: "barrage", icon: "\u{1F4A5}", value: 3, text: "Barrage: 3 hits of 3", hint: "Stack shield!", weakened: 0 };
    state.rival.hand = ["deepMend", "flameArc", "waveGuard", "thornwall"];
    state.weakSuit = "grove";
    const row = $("draft-choices");
    row.innerHTML = "";
    ["magmaSlam", "skyfall"].forEach((cardId) => {
      const el = cardElement(cardId);
      el.type = "button";
      row.appendChild(el);
    });
    row.appendChild(relicElement("emberHeart"));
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
    state.stats = { cardsPlayed: won ? 23 : 27, resonances: won ? 6 : 4, spectrums: won ? 3 : 2, damageDealt: won ? 41 : 29, drafts: 2, burnDamage: won ? 9 : 5, unleashes: won ? 2 : 1, exposedHits: won ? 4 : 2 };
    state.rival.hand = ["flameArc", "waveGuard", "deepMend", "cyclone"];
    state.weakSuit = "tide";
    state.forecast = { kind: "strike", icon: "\u2694\uFE0F", value: 10, text: "Heavy Strike for 10", hint: "Guard up!", weakened: 0 };
    state.rival.burn = won ? 2 : 1; state.player.thorns = won ? 3 : 0; state.tide = won ? 6 : 3; state.relics = ["emberHeart", "tideCharm"];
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
  $("unleash").addEventListener("click", unleashTide);
  $("discard-mode").addEventListener("click", () => {
    if (!state || state.phase !== "playing" || state.discardedThisTurn) return;
    state.discardMode = !state.discardMode;
    renderLog(state.discardMode ? "Pick a card to discard for +1 energy." : "Discard cancelled.");
    renderAll(state, playCard);
  });
  document.addEventListener("keydown", (event) => {
    if (!state) return;
    if (event.key === "m" || event.key === "M") { renderLog(toggleMute() ? "Sound off." : "Sound on."); return; }
    if (state.phase === "title" && (event.key === "Enter" || event.key === " ")) { startDuel(); return; }
    if ((state.phase === "win" || state.phase === "loss") && (event.key === "r" || event.key === "R")) { rematch(); return; }
    if (state.phase !== "playing") return;
    if (event.key === "Enter" || event.key === "e" || event.key === "E") endTurn();
    if (event.key === "t" || event.key === "T") unleashTide();
    if ((event.key === "d" || event.key === "D") && !state.discardedThisTurn) {
      state.discardMode = !state.discardMode;
      renderAll(state, playCard);
    }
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
