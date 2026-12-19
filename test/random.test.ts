import assert from 'node:assert/strict';
import test from 'node:test';
import { intInRange, mulberry32, pickOne, randomSeed } from '../src/random.ts';

test('mulberry32 is deterministic for the same seed', () => {
  const a = mulberry32(42);
  const b = mulberry32(42);
  const left = Array.from({ length: 20 }, () => a());
  const right = Array.from({ length: 20 }, () => b());
  assert.deepEqual(left, right);
});

test('mulberry32 gives different streams for different seeds', () => {
  const a = mulberry32(1);
  const b = mulberry32(2);
  const left = Array.from({ length: 10 }, () => a());
  const right = Array.from({ length: 10 }, () => b());
  assert.notDeepEqual(left, right);
});

test('mulberry32 values stay in [0, 1)', () => {
  const rng = mulberry32(123456);
  for (let i = 0; i < 1000; i++) {
    const value = rng();
    assert.ok(value >= 0 && value < 1, `out of range: ${value}`);
  }
});

test('intInRange stays within inclusive bounds and reaches the endpoints', () => {
  const rng = mulberry32(7);
  const seen = new Set<number>();
  for (let i = 0; i < 500; i++) {
    const value = intInRange(rng, 3, 5);
    assert.ok(value >= 3 && value <= 5, `out of range: ${value}`);
    seen.add(value);
  }
  assert.deepEqual([...seen].sort(), [3, 4, 5]);
});

test('intInRange rejects an inverted range', () => {
  assert.throws(() => intInRange(mulberry32(1), 5, 3), /must not exceed/);
});

test('intInRange rejects non-integer bounds', () => {
  assert.throws(() => intInRange(mulberry32(1), 0.5, 2), /safe integers/);
});

test('intInRange rejects a span that cannot be represented exactly', () => {
  assert.throws(() => intInRange(mulberry32(1), 0, Number.MAX_SAFE_INTEGER), /range/i);
});

test('pickOne returns list members and rejects an empty list', () => {
  const rng = mulberry32(9);
  const items = ['a', 'b', 'c'];
  const seen = new Set<string>();
  for (let i = 0; i < 100; i++) {
    const value = pickOne(rng, items);
    assert.ok(items.includes(value));
    seen.add(value);
  }
  assert.deepEqual([...seen].sort(), ['a', 'b', 'c']);
  assert.throws(() => pickOne(rng, []), /empty list/);
});

test('randomSeed returns a 32-bit unsigned integer', () => {
  for (let i = 0; i < 20; i++) {
    const seed = randomSeed();
    assert.ok(Number.isInteger(seed) && seed >= 0 && seed < 4294967296, `bad seed: ${seed}`);
  }
});
