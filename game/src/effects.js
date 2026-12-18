// Status effects and the Tide meter: Burn stacks tick on the rival, Thorns
// reflect his hits back, and every card played raises the tide toward an
// Unleash. Pure rules on plain state, so they unit-test without a browser.

export const TIDE_MAX = 6;
export const UNLEASH_DAMAGE = 6;

// Burn: each stack deals 1 at the end of your turn (Ember Heart adds 1),
// then one stack cools off. Shield does not stop burning.
export function burnTickDamage(stacks, emberHeart) {
  if (stacks <= 0) return 0;
  return stacks + (emberHeart ? 1 : 0);
}

export function cooledBurn(stacks) {
  return Math.max(0, stacks - 1);
}

// Thorns: while your thorns last, every rival hit that reaches you reflects
// this much back through his shield. Thorns fade by 1 each round.
export function thornsReflect(thorns) {
  return Math.max(0, thorns);
}

export function fadedThorns(thorns) {
  return Math.max(0, thorns - 1);
}

// Tide meter: +1 per card played, +1 extra when a Resonance pair lands.
// At full tide the player may Unleash: 6 pierce damage and draw a card.
export function tideGain(resonant) {
  return resonant ? 2 : 1;
}

export function tideAfter(current, gain) {
  return Math.min(TIDE_MAX, current + gain);
}

export function unleashReady(tide) {
  return tide >= TIDE_MAX;
}
