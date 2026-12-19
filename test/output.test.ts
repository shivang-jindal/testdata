import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { generate } from '../src/generate.ts';
import { render, toCsv, toJson, toSql } from '../src/output.ts';
import { parseSchema } from '../src/schema.ts';

function datasetOf(text: string, count = 2, seed = 42) {
  return generate(parseSchema(text, 'test.json'), { count, seed });
}

function fixture(name: string) {
  return parseSchema(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'), name);
}

test('json is pretty-printed, newline-terminated and round-trips', () => {
  const dataset = datasetOf('{"users": [{"id": "$uuid", "name": "$name"}]}', 3);
  const output = toJson(dataset);
  assert.ok(output.endsWith('\n'));
  assert.match(output, /\n {2}"users": \[/);
  const parsed = JSON.parse(output) as { users: unknown[] };
  assert.equal(parsed.users.length, 3);
  assert.deepEqual(parsed.users, dataset.rows.users);
});

test('json keeps schema table order', () => {
  const dataset = datasetOf('{"b": [{"id": "$uuid"}], "a": [{"id": "$uuid"}]}', 1);
  assert.deepEqual(Object.keys(JSON.parse(toJson(dataset))), ['b', 'a']);
});

test('csv emits a header and one line per row', () => {
  const dataset = datasetOf('{"users": [{"id": "$uuid", "name": "$name"}]}', 2);
  const lines = toCsv(dataset).trimEnd().split('\n');
  assert.equal(lines.length, 3);
  assert.equal(lines[0], 'id,name');
});

test('csv quotes commas, quotes and newlines', () => {
  const dataset = datasetOf(
    '{"t": [{"a": "plain", "b": "with,comma", "c": "say \\"hi\\"", "d": "line1\\nline2"}]}',
    1,
  );
  assert.equal(toCsv(dataset), 'a,b,c,d\nplain,"with,comma","say ""hi""","line1\nline2"\n');
});

test('csv uses the first table only', () => {
  const dataset = generate(fixture('relational.json'), { count: 2, seed: 1 });
  const header = toCsv(dataset).split('\n')[0];
  assert.equal(header, 'id,name');
});

test('csv renders numbers, booleans and null', () => {
  const dataset = datasetOf('{"t": [{"n": 1, "b": true, "z": null}]}', 1);
  assert.equal(toCsv(dataset), 'n,b,z\n1,true,\n');
});

test('sql emits inserts in dependency order', () => {
  const dataset = generate(fixture('order-child-first.json'), { count: 2, seed: 3 });
  const sql = toSql(dataset);
  assert.ok(sql.indexOf('INSERT INTO "users"') < sql.indexOf('INSERT INTO "orders"'));
  assert.equal((sql.match(/INSERT INTO "orders"/g) ?? []).length, 2);
});

test('sql escapes single quotes in strings', () => {
  const dataset = datasetOf('{"t": [{"s": "O\'Brien"}]}', 1);
  assert.equal(toSql(dataset), `INSERT INTO "t" ("s") VALUES ('O''Brien');\n`);
});

test('sql quotes reserved identifiers', () => {
  const dataset = datasetOf('{"order": [{"select": "x"}]}', 1);
  assert.equal(toSql(dataset), `INSERT INTO "order" ("select") VALUES ('x');\n`);
});

test('sql renders numbers, booleans and null without quotes', () => {
  const dataset = datasetOf('{"t": [{"n": 42, "b": true, "z": null, "s": "hi"}]}', 1);
  assert.equal(toSql(dataset), `INSERT INTO "t" ("n", "b", "z", "s") VALUES (42, TRUE, NULL, 'hi');\n`);
});

test('sql writes one statement per row, newline-terminated', () => {
  const dataset = datasetOf('{"t": [{"n": 1}]}', 3);
  const sql = toSql(dataset);
  assert.equal(sql.split('\n').filter((line) => line.length > 0).length, 3);
  assert.ok(sql.endsWith(';\n'));
});

test('render dispatches on format', () => {
  const dataset = datasetOf('{"t": [{"n": 1}]}', 1);
  assert.equal(render(dataset, 'json'), toJson(dataset));
  assert.equal(render(dataset, 'csv'), toCsv(dataset));
  assert.equal(render(dataset, 'sql'), toSql(dataset));
});
