/**
 * Deterministic 32-bit PRNG (Mulberry32).
 * Guarantees identical simulation timelines for identical (inputs, dataVersion, seed).
 */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic small jitter in [-range, +range] */
export function seededJitter(rng: () => number, range: number): number {
  return (rng() * 2 - 1) * range;
}
