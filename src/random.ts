import { randomInt } from 'node:crypto';

export type Rng = () => number;

/**
 * mulberry32: a tiny, fast, seedable 32-bit PRNG.
 * The same seed always produces the same stream, which is what makes
 * `--seed` reproducible.
 */
export function mulberry32(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Uniform integer in [min, max], both inclusive. */
export function intInRange(rng: Rng, min: number, max: number): number {
  if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max)) {
    throw new RangeError(`intInRange: bounds must be safe integers, got ${min} and ${max}`);
  }
  if (min > max) {
    throw new RangeError(`intInRange: min (${min}) must not exceed max (${max})`);
  }
  const span = max - min + 1;
  if (!Number.isSafeInteger(span)) {
    throw new RangeError(`intInRange: range ${min}..${max} is too large to sample exactly`);
  }
  return min + Math.floor(rng() * span);
}

/** Uniform choice from a non-empty list. */
export function pickOne<T>(rng: Rng, items: readonly T[]): T {
  if (items.length === 0) {
    throw new RangeError('pickOne: cannot pick from an empty list');
  }
  return items[Math.floor(rng() * items.length)] as T;
}

/** A fresh 32-bit seed for runs without `--seed`. */
export function randomSeed(): number {
  return randomInt(0, 4294967296);
}
