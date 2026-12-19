import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { orderTables, parseSchema } from '../src/schema.ts';

function fixture(name: string): string {
  return readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
}

function schemaOf(text: string) {
  return parseSchema(text, 'schema.json');
}

test('parses the users fixture', () => {
  const schema = schemaOf(fixture('users.json'));
  assert.deepEqual(Object.keys(schema), ['users']);
  assert.deepEqual(Object.keys(schema.users![0]!), [
    'id', 'name', 'email', 'age', 'role', 'signup', 'active', 'company',
  ]);
});

test('invalid JSON names the source', () => {
  assert.throws(() => schemaOf(fixture('invalid-json.json')), /schema\.json: invalid JSON/);
});

test('the top level must be an object', () => {
  assert.throws(() => schemaOf('[]'), /must be a JSON object/);
  assert.throws(() => schemaOf('"users"'), /must be a JSON object/);
});

test('at least one table is required', () => {
  assert.throws(() => schemaOf('{}'), /schema has no tables/);
});

test('a table must be a non-empty array of templates', () => {
  assert.throws(() => schemaOf('{"users": {}}'), /must be an array of row templates/);
  assert.throws(() => schemaOf('{"users": []}'), /has no row templates/);
});

test('a row template must be a non-empty object', () => {
  assert.throws(() => schemaOf('{"users": [1]}'), /row template 1 must be an object/);
  assert.throws(() => schemaOf('{"users": [{}]}'), /row template 1 has no fields/);
});

test('field values must be scalars', () => {
  assert.throws(() => schemaOf('{"users": [{"tags": ["a"]}]}'), /must be a string template or a scalar literal/);
  assert.throws(() => schemaOf('{"users": [{"meta": {"a": 1}}]}'), /must be a string template or a scalar literal/);
});

test('table and field names must be identifiers', () => {
  assert.throws(() => schemaOf('{"user table": []}'), /invalid table name "user table"/);
  assert.throws(() => schemaOf('{"users": [{"first-name": "$name"}]}'), /invalid field name "users\.first-name"/);
});

test('__proto__ is rejected as a table or field name', () => {
  assert.throws(() => schemaOf('{"__proto__": [{"id": "$uuid"}]}'), /__proto__.*reserved/);
  assert.throws(() => schemaOf('{"users": [{"__proto__": "$uuid"}]}'), /__proto__.*reserved/);
});

test('every row template in a table must have the same fields', () => {
  assert.throws(
    () => schemaOf('{"users": [{"a": "$name"}, {"b": "$name"}]}'),
    /must have the same fields/,
  );
});

test('row templates are normalized to the first template field order', () => {
  const schema = schemaOf('{"users": [{"a": "$name", "b": "$city"}, {"b": "$city", "a": "$name"}]}');
  assert.deepEqual(Object.keys(schema.users![1]!), ['a', 'b']);
});

test('refs must point at an existing table', () => {
  assert.throws(() => schemaOf(fixture('bad-ref.json')), /\$ref target table "users" does not exist/);
});

test('refs must point at an existing field', () => {
  assert.throws(
    () => schemaOf(fixture('bad-ref-field.json')),
    /\$ref target field "users\.nope" does not exist; available: id/,
  );
});

test('refs cannot target inherited object properties', () => {
  assert.throws(
    () => schemaOf('{"users": [{"id": "$ref:toString.id"}]}'),
    /\$ref target table "toString" does not exist/,
  );
});

test('malformed refs are rejected', () => {
  assert.throws(() => schemaOf('{"users": [{"id": "$ref:users"}]}'), /malformed \$ref/);
  assert.throws(() => schemaOf('{"users": [{"id": "$ref"}]}'), /malformed \$ref/);
});

test('orderTables puts parents before children', () => {
  const schema = schemaOf(fixture('order-child-first.json'));
  assert.deepEqual(orderTables(schema), ['users', 'orders']);
});

test('orderTables keeps unrelated tables in schema order', () => {
  const schema = schemaOf('{"z": [{"id": "$uuid"}], "a": [{"id": "$uuid"}]}');
  assert.deepEqual(orderTables(schema), ['z', 'a']);
});

test('cyclic references are rejected with the cycle path', () => {
  assert.throws(() => orderTables(schemaOf(fixture('cycle.json'))), /cyclic \$ref dependency: a -> b -> a/);
});

test('self references are rejected as a cycle', () => {
  assert.throws(
    () => orderTables(schemaOf('{"a": [{"id": "$uuid", "parent": "$ref:a.id"}]}')),
    /cyclic \$ref dependency: a -> a/,
  );
});
