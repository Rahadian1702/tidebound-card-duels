// Forecast + Exposed: Brine's NEXT intent is shown a turn early, and one
// rotating suit is his weakness — hitting it deals +3. Both turn every
// hand into a two-turn plan instead of a one-turn reaction.

export const SUIT_ORDER = ["ember", "tide", "grove", "gale"];
export const EXPOSED_BONUS = 3;

// The weakness rotates each round, so the suit you saved may not stay hot.
export function weakSuitForRound(round) {
  return SUIT_ORDER[(round - 1) % SUIT_ORDER.length];
}

export function exposedBonus(card, weakSuit) {
  return card && card.dmg && card.suit === weakSuit ? EXPOSED_BONUS : 0;
}

// Total damage the telegraphed intent will deal before shield, so the
// banner can show the exact maths: incoming vs shield vs life lost.
export function incomingDamage(intent, chargedSlam) {
  if (chargedSlam) return 13;
  if (!intent) return 0;
  if (intent.kind === "strike") return intent.value;
  if (intent.kind === "barrage") return intent.value * 3;
  return 0;
}

export function intentMath(intent, chargedSlam, shield, hp) {
  const incoming = incomingDamage(intent, chargedSlam);
  if (!incoming) {
    if (intent && intent.kind === "wall") return `No damage — pierce his ${intent.value} wall or build up`;
    if (intent && intent.kind === "mend") return `No damage — burst ${intent.value}+ before he mends`;
    if (intent && intent.kind === "charge") return "No damage now — 13 lands next turn";
    return "";
  }
  const through = Math.max(0, incoming - shield);
  const lethal = through >= hp ? "  ⚠ LETHAL!" : "";
  return `Incoming ${incoming} · your shield ${shield} · life lost ${through}${lethal}`;
}

// Short label for the NEXT-turn forecast chip.
export function forecastLabel(intent) {
  if (!intent) return "NEXT: ?";
  return `NEXT: ${intent.icon} ${intent.text}`;
}

// Phase 2: at half life Brine enrages and his intents hit harder.
export function enraged(rival) {
  return rival.hp > 0 && rival.hp <= Math.ceil(rival.maxHp / 2);
}

export function enrageIntent(intent, isEnraged) {
  if (!intent || !isEnraged || intent.kind === "charge") return intent;
  const next = { ...intent };
  if (intent.kind === "barrage") {
    next.value = intent.value + 1;
    next.text = `Barrage: ${next.value} hits of 3`;
  } else {
    next.value = intent.value + 2;
    const words = {
      strike: `Heavy Strike for ${next.value}`,
      wall: `Raises a ${next.value} shield wall`,
      mend: `Mends himself for ${next.value}`,
    };
    next.text = words[intent.kind];
  }
  next.hint = `ENRAGED! ${intent.hint}`;
  return next;
}
