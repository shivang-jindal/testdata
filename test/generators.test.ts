import assert from 'node:assert/strict';
import test from 'node:test';
import { generateValue, type GeneratorContext } from '../src/generators.ts';
import { mulberry32 } from '../src/random.ts';

function context(): GeneratorContext {
  return {
    rng: mulberry32(123),
    resolveRef: (table, field) => `${table}.${field}#1`,
  };
}

function generate(template: string, ctx: GeneratorContext = context()): unknown {
  return generateValue(template, ctx, 'test.field (row 1)');
}

test('name, firstName and lastName produce words', () => {
  const ctx = context();
  assert.match(generate('$name', ctx) as string, /^[A-Za-z]+ [A-Za-z]+$/);
  assert.match(generate('$firstName', ctx) as string, /^[A-Za-z]+$/);
  assert.match(generate('$lastName', ctx) as string, /^[A-Za-z]+$/);
});

test('email looks like an email', () => {
  const email = generate('$email') as string;
  assert.match(email, /^[a-z]+\.[a-z]+@[a-z.]+$/);
  assert.ok(email.includes('@'));
});

test('company, city, country and phone are non-empty', () => {
  const ctx = context();
  for (const token of ['$company', '$city', '$country']) {
    const value = generate(token, ctx) as string;
    assert.equal(typeof value, 'string');
    assert.ok(value.length > 0, `${token} was empty`);
  }
  assert.match(generate('$phone', ctx) as string, /^\+1-\d{3}-\d{3}-\d{4}$/);
});

test('int respects the range and defaults to 1-100', () => {
  const ctx = context();
  for (let i = 0; i < 100; i++) {
    const value = generate('$int:18-65', ctx) as number;
    assert.ok(Number.isInteger(value) && value >= 18 && value <= 65, `out of range: ${value}`);
  }
  for (let i = 0; i < 100; i++) {
    const value = generate('$int', ctx) as number;
    assert.ok(value >= 1 && value <= 100, `out of range: ${value}`);
  }
});

test('int handles negative bounds', () => {
  const ctx = context();
  for (let i = 0; i < 100; i++) {
    const value = generate('$int:-10--1', ctx) as number;
    assert.ok(value >= -10 && value <= -1, `out of range: ${value}`);
  }
});

test('float respects the range and defaults to 0-1', () => {
  const ctx = context();
  for (let i = 0; i < 100; i++) {
    const value = generate('$float', ctx) as number;
    assert.ok(value >= 0 && value <= 1, `out of range: ${value}`);
  }
  for (let i = 0; i < 100; i++) {
    const value = generate('$float:10-20', ctx) as number;
    assert.ok(value >= 10 && value <= 20, `out of range: ${value}`);
  }
});

test('bool produces booleans, both values over many draws', () => {
  const ctx = context();
  const seen = new Set<unknown>();
  for (let i = 0; i < 100; i++) {
    const value = generate('$bool', ctx);
    assert.equal(typeof value, 'boolean');
    seen.add(value);
  }
  assert.deepEqual([...seen].sort(), [false, true]);
});

test('pick chooses from the given options', () => {
  const ctx = context();
  const seen = new Set<unknown>();
  for (let i = 0; i < 200; i++) seen.add(generate('$pick:admin,user', ctx));
  assert.deepEqual([...seen].sort(), ['admin', 'user']);
});

test('pick trims spaces around options', () => {
  const ctx = context();
  for (let i = 0; i < 50; i++) {
    assert.ok(['admin', 'user'].includes(generate('$pick:admin, user', ctx) as string));
  }
});

test('date stays inside the range and formats as YYYY-MM-DD', () => {
  const ctx = context();
  for (let i = 0; i < 100; i++) {
    const value = generate('$date:2024-01-01..2026-12-31', ctx) as string;
    assert.match(value, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(value >= '2024-01-01' && value <= '2026-12-31', `out of range: ${value}`);
  }
});

test('date handles a single-day range', () => {
  assert.equal(generate('$date:2025-06-15..2025-06-15'), '2025-06-15');
});

test('uuid is a v4 UUID', () => {
  const ctx = context();
  for (let i = 0; i < 20; i++) {
    assert.match(
      generate('$uuid', ctx) as string,
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  }
});

test('lorem emits the requested word count and defaults to 5', () => {
  const ctx = context();
  assert.equal((generate('$lorem:3', ctx) as string).split(' ').length, 3);
  assert.equal((generate('$lorem', ctx) as string).split(' ').length, 5);
  assert.match(generate('$lorem:4', ctx) as string, /^[A-Z][a-z]/);
});

test('url is a parseable https URL', () => {
  const value = generate('$url') as string;
  const url = new URL(value);
  assert.equal(url.protocol, 'https:');
  assert.ok(url.hostname.includes('.'));
});

test('ipv4 has four octets in range', () => {
  const ctx = context();
  for (let i = 0; i < 50; i++) {
    const octets = (generate('$ipv4', ctx) as string).split('.').map(Number);
    assert.equal(octets.length, 4);
    assert.ok(octets[0]! >= 1 && octets[0]! <= 254);
    for (const octet of octets) assert.ok(octet >= 0 && octet <= 255, `bad octet: ${octet}`);
  }
});

test('color is a lowercase hex color', () => {
  const ctx = context();
  for (let i = 0; i < 20; i++) {
    assert.match(generate('$color', ctx) as string, /^#[0-9a-f]{6}$/);
  }
});

test('literal strings and non-string scalars pass through', () => {
  const ctx = context();
  assert.equal(generate('hello', ctx), 'hello');
  assert.equal(generateValue(42, ctx, 'x'), 42);
  assert.equal(generateValue(true, ctx, 'x'), true);
  assert.equal(generateValue(null, ctx, 'x'), null);
});

test('$$ escapes a literal dollar sign', () => {
  assert.equal(generate('$$name'), '$name');
  assert.equal(generate('$$'), '$');
});

test('ref resolves through the context', () => {
  assert.equal(generate('$ref:users.id'), 'users.id#1');
});

test('an unknown generator reports the token and the supported list', () => {
  assert.throws(() => generate('$nope'), (error: Error) => {
    assert.match(error.message, /unknown generator "\$nope"/);
    assert.match(error.message, /supported: \$name/);
    assert.match(error.message, /test\.field \(row 1\)/);
    return true;
  });
});

test('bad int ranges are rejected with the range in the message', () => {
  assert.throws(() => generate('$int:10-5'), /min \(10\) must not exceed max \(5\)/);
  assert.throws(() => generate('$int:x-y'), /expects "min-max"/);
});

test('pick rejects empty options', () => {
  assert.throws(() => generate('$pick:a,,b'), /empty option/);
  assert.throws(() => generate('$pick'), /needs options/);
});

test('date rejects impossible calendar dates and reversed ranges', () => {
  assert.throws(() => generate('$date:2024-02-30..2024-03-01'), /invalid calendar date/);
  assert.throws(() => generate('$date:2026-01-01..2024-01-01'), /ends before it starts/);
  assert.throws(() => generate('$date:2024-01-01'), /expects "start\.\.end"/);
});

test('lorem rejects a non-positive count', () => {
  assert.throws(() => generate('$lorem:0'), /positive integer/);
  assert.throws(() => generate('$lorem:abc'), /positive integer/);
});

test('a malformed ref is rejected', () => {
  assert.throws(() => generate('$ref:users'), /needs a target/);
});

test('generators that take no arguments reject arguments', () => {
  assert.throws(() => generate('$uuid:1'), /takes no arguments/);
});
