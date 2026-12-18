import { thornsReflect } from "./effects.js";

// Captain Brine's brain: his next move is telegraphed as a readable intent,
// so the player can always counter it — guard the slam, race the heal, pierce the wall.

const INTENT_KINDS = [
  { kind: "strike", icon: "\u2694\uFE0F", label: (v) => `Heavy Strike for ${v}`, hint: "Guard up, or race him down?" },
  { kind: "barrage", icon: "\u{1F4A5}", label: (v) => `Barrage: ${v} hits of 3`, hint: "Shield eats every hit. Stack it!" },
  { kind: "wall", icon: "\u{1F6E1}\uFE0F", label: (v) => `Raises a ${v} shield wall`, hint: "Pierce it with Magma Slam, or build up." },
  { kind: "mend", icon: "\u{1F41A}", label: (v) => `Mends himself for ${v}`, hint: "Burst him now before he heals!" },
  { kind: "charge", icon: "\u26A1", label: () => "Charging a tidal slam\u2026", hint: "Next turn hits for 13. Prepare!" },
];

export function planIntent(round, rivalHp, rivalMaxHp, rng) {
  // He mends when hurt, walls up when you are ahead, charges sometimes, else hits.
  let pick;
  const roll = rng();
  if (rivalHp <= rivalMaxHp * 0.45 && roll < 0.55) pick = INTENT_KINDS[3];
  else if (roll < 0.14) pick = INTENT_KINDS[4];
  else if (roll < 0.34) pick = INTENT_KINDS[2];
  else if (roll < 0.58) pick = INTENT_KINDS[1];
  else pick = INTENT_KINDS[0];

  const scale = Math.floor((round - 1) / 3); // pressure grows every three rounds
  const values = { strike: 7 + scale, barrage: 2 + (round >= 7 ? 1 : 0), wall: 8 + scale * 2, mend: 6 + scale, charge: 0 };
  const value = values[pick.kind];
  return { kind: pick.kind, icon: pick.icon, value, text: pick.label(value), hint: pick.hint, weakened: 0 };
}

export function intentAfterWeaken(intent, amount) {
  if (!intent || intent.kind === "charge") return intent;
  const next = { ...intent, weakened: intent.weakened + amount };
  if (intent.kind === "barrage") {
    next.value = Math.max(1, intent.value - (amount >= 3 ? 1 : 0));
    next.text = `Barrage: ${next.value} hits of 3`;
  } else {
    next.value = Math.max(0, intent.value - amount);
    const words = { strike: `Heavy Strike for ${next.value}`, wall: `Raises a ${next.value} shield wall`, mend: `Mends himself for ${next.value}` };
    next.text = words[intent.kind];
  }
  next.hint = `Weakened by ${next.weakened}! ${intent.hint}`;
  return next;
}

// Executes the telegraphed intent against a plain state object; returns log lines
// and floating-number events so the renderer can show exactly what happened.
export function executeIntent(intent, state) {
  const events = [];
  const { player, rival } = state;
  const hitPlayer = (amount, pierce = false) => {
    let left = amount;
    if (!pierce && player.shield > 0) {
      const absorbed = Math.min(player.shield, left);
      player.shield -= absorbed;
      left -= absorbed;
      events.push({ target: "player", text: `-${absorbed} shield`, color: "#38bdf8" });
    }
    if (left > 0) {
      player.hp = Math.max(0, player.hp - left);
      events.push({ target: "player", text: `-${left}`, color: "#f87171" });
    }
    // Thorns: a hit that lands (shield or flesh) bites Brine back, pierce.
    const reflect = thornsReflect(player.thorns || 0);
    if (reflect > 0 && amount > 0) {
      rival.hp = Math.max(0, rival.hp - reflect);
      events.push({ target: "rival", text: `\u{1F335}-${reflect}`, color: "#4ade80" });
    }
  };

  if (state.chargedSlam) {
    state.chargedSlam = false;
    hitPlayer(13);
    events.push({ log: "The tidal slam lands for 13!" });
    return events;
  }
  switch (intent.kind) {
    case "strike":
      hitPlayer(intent.value);
      events.push({ log: `Brine strikes for ${intent.value}.` });
      break;
    case "barrage":
      for (let i = 0; i < intent.value; i++) hitPlayer(3);
      events.push({ log: `Brine's barrage rattles your shield.` });
      break;
    case "wall":
      rival.shield += intent.value;
      events.push({ target: "rival", text: `+${intent.value} shield`, color: "#38bdf8" });
      events.push({ log: `Brine hides behind a ${intent.value} shield wall.` });
      break;
    case "mend": {
      const healed = Math.min(intent.value, rival.maxHp - rival.hp);
      rival.hp += healed;
      events.push({ target: "rival", text: `+${healed}`, color: "#4ade80" });
      events.push({ log: `Brine mends ${healed} life.` });
      break;
    }
    case "charge":
      state.chargedSlam = true;
      events.push({ log: "Brine is charging a tidal slam for next turn!" });
      break;
  }
  return events;
}
