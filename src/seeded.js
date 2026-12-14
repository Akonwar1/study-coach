// Seeded randomness for decoration that must look different from card to card but stay the same every time a card is
// drawn (the shelf on a practice card's top edge, an idea's constellation and aurora). Plain code, no state.

/** A whole number from text (FNV-1a), the same every time, so a card or an idea keeps its look. */
export function hashOf(text) {
  let hash = 2166136261;
  for (const char of String(text)) hash = Math.imul(hash ^ char.codePointAt(0), 16777619) >>> 0;
  return hash;
}

/** A stream of numbers from 0 up to 1 that always comes out the same for the same seed. */
export function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state ^ (state >>> 15), 2246822507) + 0x6d2b79f5) >>> 0;
    return (state % 10000) / 10000;
  };
}

/** A shuffled copy of `list` (Fisher–Yates), using the seeded stream `next`. */
export function shuffled(list, next) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(next() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
