// Card catalogue for Tidebound Duels: four suits told apart by colour AND shape,
// every card readable from its big power number, cost gem and one-line effect.

export const SUITS = {
  ember: { name: "Ember", shape: "\u25B2", color: "#e63b2e" },
  tide: { name: "Tide", shape: "\u25CF", color: "#1479c9" },
  grove: { name: "Grove", shape: "\u25C6", color: "#1d9e57" },
  gale: { name: "Gale", shape: "\u2726", color: "#8b3fd9" },
};

export const CARDS = {
  // Ember: raw damage, one shield-piercing slam.
  cinderJab: { name: "Cinder Jab", suit: "ember", cost: 1, power: 4, icon: "\u{1F525}", dmg: 4, burn: 1, text: "Deal 4. Burn 1." },
  flameArc: { name: "Flame Arc", suit: "ember", cost: 2, power: 7, icon: "\u{1F30B}", dmg: 7, burn: 2, text: "Deal 7. Burn 2." },
  magmaSlam: { name: "Magma Slam", suit: "ember", cost: 3, power: 11, icon: "\u2604\uFE0F", dmg: 11, pierce: true, burn: 1, text: "Deal 11 pierce. Burn 1." },
  kindling: { name: "Kindling", suit: "ember", cost: 0, power: 2, icon: "\u{1FAB5}", dmg: 2, draw: 1, text: "Deal 2. Draw 1 card." },
  // Tide: shield, healing, tempo.
  waveGuard: { name: "Wave Guard", suit: "tide", cost: 1, power: 6, icon: "\u{1F30A}", shield: 6, text: "Gain 6 shield." },
  riptide: { name: "Riptide", suit: "tide", cost: 2, power: 5, icon: "\u{1F300}", dmg: 5, draw: 1, text: "Deal 5. Draw 1 card." },
  deepMend: { name: "Deep Mend", suit: "tide", cost: 2, power: 7, icon: "\u{1F41A}", heal: 7, text: "Heal 7 life." },
  tsunami: { name: "Tsunami", suit: "tide", cost: 3, power: 8, icon: "\u{1F988}", dmg: 8, shield: 4, text: "Deal 8. Gain 4 shield." },
  // Grove: sustain and weakening the rival's telegraphed move.
  thornwall: { name: "Thornwall", suit: "grove", cost: 1, power: 5, icon: "\u{1F335}", shield: 5, thorns: 3, text: "Shield 5. Thorns 3." },
  sapling: { name: "Sapling", suit: "grove", cost: 0, power: 3, icon: "\u{1F331}", heal: 3, text: "Heal 3 life." },
  rootbind: { name: "Rootbind", suit: "grove", cost: 2, power: 8, icon: "\u{1FAB4}", shield: 8, thorns: 2, weaken: 3, text: "Shield 8, Thorns 2. Intent -3." },
  elderBloom: { name: "Elder Bloom", suit: "grove", cost: 3, power: 9, icon: "\u{1F338}", heal: 9, draw: 1, text: "Heal 9. Draw 1 card." },
  // Gale: cheap, fast, card draw.
  quickGust: { name: "Quick Gust", suit: "gale", cost: 0, power: 3, icon: "\u{1F4A8}", dmg: 3, text: "Deal 3 damage." },
  tailwind: { name: "Tailwind", suit: "gale", cost: 1, power: 2, icon: "\u{1F343}", draw: 2, text: "Draw 2 cards." },
  cyclone: { name: "Cyclone", suit: "gale", cost: 2, power: 6, icon: "\u{1F32A}\uFE0F", dmg: 6, weaken: 2, text: "Deal 6. Rival intent -2." },
  skyfall: { name: "Skyfall", suit: "gale", cost: 3, power: 10, icon: "\u26A1", dmg: 10, draw: 1, text: "Deal 10. Draw 1 card." },
  // Draft-only finishers: each bends a different system (burn, thorns,
  // weaken, energy), so the 1-of-3 pick is a build choice, not just bigger.
  phoenixBrand: { name: "Phoenix Brand", suit: "ember", cost: 2, power: 6, icon: "\u{1F426}\u200D\u{1F525}", dmg: 6, burn: 3, draw: 1, text: "Deal 6. Burn 3. Draw 1." },
  mirrorReef: { name: "Mirror Reef", suit: "tide", cost: 2, power: 7, icon: "\u{1FAB8}", shield: 7, thorns: 4, text: "Shield 7. Thorns 4." },
  sporeBurst: { name: "Spore Burst", suit: "grove", cost: 1, power: 4, icon: "\u{1F344}", dmg: 4, heal: 4, weaken: 2, text: "Deal 4, heal 4. Intent -2." },
  secondWind: { name: "Second Wind", suit: "gale", cost: 0, power: 2, icon: "\u{1F32C}\uFE0F", draw: 1, energy: 1, text: "Draw 1. Gain 1 energy." },
};

export const STARTER_DECK = [
  "cinderJab", "cinderJab", "flameArc", "kindling",
  "waveGuard", "waveGuard", "riptide", "deepMend",
  "thornwall", "sapling", "rootbind",
  "quickGust", "quickGust", "tailwind", "cyclone",
  "flameArc", "waveGuard", "thornwall",
];

export const DRAFT_POOL = [
  "magmaSlam", "tsunami", "elderBloom", "skyfall",
  "phoenixBrand", "mirrorReef", "sporeBurst", "secondWind",
  "flameArc", "riptide", "rootbind", "cyclone",
  "deepMend", "tailwind", "kindling", "thornwall",
];

export const RIVAL_DECK = [
  "cinderJab", "flameArc", "waveGuard", "thornwall",
  "quickGust", "riptide", "deepMend", "cyclone",
  "cinderJab", "waveGuard", "sapling", "flameArc",
  "thornwall", "quickGust", "rootbind", "riptide",
];

// Deterministic shuffle so a seeded game (and every screenshot) is reproducible.
export function makeRng(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffledDeck(ids, rng) {
  const deck = ids.slice();
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

// Relics: passive treasures the Tide Draft sometimes offers instead of a card.
// Owning one changes every later turn, so the draft is a build decision.
export const RELICS = {
  emberHeart: { name: "Ember Heart", icon: "\u2764\uFE0F\u200D\u{1F525}", text: "Your Burn ticks +1 harder." },
  tideCharm: { name: "Tide Charm", icon: "\u{1F41A}", text: "Gain 3 shield every turn." },
  galeFeather: { name: "Gale Feather", icon: "\u{1FAB6}", text: "Draw 1 extra card every turn." },
  groveSeed: { name: "Grove Seed", icon: "\u{1F331}", text: "Heal 2 life every turn." },
};
