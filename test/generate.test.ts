import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { generate } from '../src/generate.ts';
import { parseSchema } from '../src/schema.ts';

function fixture(name: string) {
  return parseSchema(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'), name);
}

function schemaOf(text: string) {
  return parseSchema(text, 'schema.json');
}

test('the same schema, count and seed reproduce exactly', () => {
  const schema = fixture('relational.json');
  const first = generate(schema, { count: 25, seed: 42 });
  const second = generate(schema, { count: 25, seed: 42 });
  assert.deepEqual(first.rows, second.rows);
});

test('a different seed changes the data', () => {
  const schema = fixture('users.json');
  const first = generate(schema, { count: 10, seed: 1 });
  const second = generate(schema, { count: 10, seed: 2 });
  assert.notDeepEqual(first.rows, second.rows);
});

test('count rows are generated per table', () => {
  const dataset = generate(fixture('relational.json'), { count: 7, seed: 5 });
  assert.equal(dataset.rows.users!.length, 7);
  assert.equal(dataset.rows.orders!.length, 7);
});

test('row templates cycle in order', () => {
  const schema = schemaOf('{"users": [{"kind": "a"}, {"kind": "b"}]}');
  const dataset = generate(schema, { count: 5, seed: 1 });
  assert.deepEqual(dataset.rows.users!.map((row) => row.kind), ['a', 'b', 'a', 'b', 'a']);
});

test('refs sample from the generated parent values', () => {
  const dataset = generate(fixture('relational.json'), { count: 50, seed: 9 });
  const userIds = new Set(dataset.rows.users!.map((row) => row.id));
  assert.equal(userIds.size, 50);
  for (const order of dataset.rows.orders!) {
    assert.ok(userIds.has(order.user_id), `order references unknown user: ${String(order.user_id)}`);
  }
});

test('ref chains resolve in dependency order', () => {
  const schema = schemaOf(`{
    "c": [{ "b_id": "$ref:b.id" }],
    "b": [{ "id": "$uuid", "a_id": "$ref:a.id" }],
    "a": [{ "id": "$int:1-1000000" }]
  }`);
  const dataset = generate(schema, { count: 30, seed: 11 });
  const aIds = new Set(dataset.rows.a!.map((row) => row.id));
  const bIds = new Set(dataset.rows.b!.map((row) => row.id));
  for (const b of dataset.rows.b!) assert.ok(aIds.has(b.a_id));
  for (const c of dataset.rows.c!) assert.ok(bIds.has(c.b_id));
  assert.deepEqual(dataset.tableOrder, ['a', 'b', 'c']);
});

test('literal scalars survive generation', () => {
  const dataset = generate(
    schemaOf('{"t": [{"n": 42, "b": true, "z": null, "s": "plain"}]}'),
    { count: 2, seed: 1 },
  );
  assert.deepEqual(dataset.rows.t![0], { n: 42, b: true, z: null, s: 'plain' });
  assert.deepEqual(dataset.rows.t![1], { n: 42, b: true, z: null, s: 'plain' });
});

test('count 1 is allowed', () => {
  const dataset = generate(fixture('users.json'), { count: 1, seed: 1 });
  assert.equal(dataset.rows.users!.length, 1);
});

test('count 0 or negative is rejected', () => {
  const schema = fixture('users.json');
  assert.throws(() => generate(schema, { count: 0, seed: 1 }), /count must be a positive integer/);
  assert.throws(() => generate(schema, { count: -3, seed: 1 }), /count must be a positive integer/);
});
