import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const CLI = fileURLToPath(new URL('../src/cli.ts', import.meta.url));
const USERS = fileURLToPath(new URL('./fixtures/users.json', import.meta.url));
const RELATIONAL = fileURLToPath(new URL('./fixtures/relational.json', import.meta.url));
const INVALID = fileURLToPath(new URL('./fixtures/invalid-json.json', import.meta.url));

function runCli(args: string[], input?: string) {
  return spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', input });
}

test('--help exits 0 and documents the flags', () => {
  const result = runCli(['--help']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /Usage:/);
  assert.match(result.stdout, /--count/);
  assert.match(result.stdout, /--format/);
  assert.match(result.stdout, /--seed/);
  assert.match(result.stdout, /--table/);
});

test('--version prints a semver version', () => {
  const result = runCli(['--version']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /^\d+\.\d+\.\d+\n$/);
});

test('a missing schema argument is a usage error', () => {
  const result = runCli([]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /missing schema file/);
});

test('an unknown option is a usage error', () => {
  const result = runCli([USERS, '--wat']);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /unknown option "--wat"/);
});

test('a flag without a value is a usage error', () => {
  const result = runCli([USERS, '--count']);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /--count needs a value/);
});

test('an invalid count is a usage error', () => {
  const result = runCli([USERS, '--count', '0']);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /--count must be a positive integer/);
});

test('an invalid format is a usage error', () => {
  const result = runCli([USERS, '--format', 'yaml']);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /--format must be one of json, csv, sql/);
});

test('an unsupported locale is a usage error', () => {
  const result = runCli([USERS, '--locale', 'fr']);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /unsupported locale "fr"/);
});

test('a missing schema file is an I/O error', () => {
  const result = runCli(['does-not-exist.json']);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /cannot read schema "does-not-exist\.json": no such file/);
});

test('an invalid schema file is an error', () => {
  const result = runCli([INVALID]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /invalid JSON/);
});

test('the same seed produces the same output across runs', () => {
  const first = runCli([USERS, '--count', '5', '--seed', '42']);
  const second = runCli([USERS, '--count', '5', '--seed', '42']);
  const other = runCli([USERS, '--count', '5', '--seed', '43']);
  assert.equal(first.status, 0);
  assert.equal(first.stdout, second.stdout);
  assert.notEqual(first.stdout, other.stdout);
});

test('generated rows have the expected shapes', () => {
  const result = runCli([USERS, '--count', '5', '--seed', '42']);
  assert.equal(result.status, 0);
  const parsed = JSON.parse(result.stdout) as {
    users: Array<{ id: string; name: string; email: string; age: number; role: string; signup: string; active: boolean; company: string }>;
  };
  assert.equal(parsed.users.length, 5);
  for (const user of parsed.users) {
    assert.match(user.id, /^[0-9a-f-]{36}$/);
    assert.ok(user.name.includes(' '));
    assert.ok(user.email.includes('@'));
    assert.ok(Number.isInteger(user.age) && user.age >= 18 && user.age <= 65);
    assert.ok(['admin', 'user'].includes(user.role));
    assert.match(user.signup, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(typeof user.active, 'boolean');
    assert.ok(user.company.length > 0);
  }
});

test('--out writes the same bytes as stdout', () => {
  const dir = mkdtempSync(join(tmpdir(), 'testdata-'));
  try {
    const out = join(dir, 'users.json');
    const written = runCli([USERS, '--count', '3', '--seed', '7', '--out', out]);
    const direct = runCli([USERS, '--count', '3', '--seed', '7']);
    assert.equal(written.status, 0);
    assert.equal(written.stdout, '');
    assert.equal(readFileSync(out, 'utf8'), direct.stdout);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('--out to a missing directory is an I/O error', () => {
  const out = join(tmpdir(), 'testdata-no-such-dir', 'nested', 'out.json');
  const result = runCli([USERS, '--out', out]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /cannot write output/);
});

test('csv output works end to end', () => {
  const result = runCli([USERS, '--count', '2', '--format', 'csv', '--seed', '1']);
  assert.equal(result.status, 0);
  const lines = result.stdout.trimEnd().split('\n');
  assert.equal(lines.length, 3);
  assert.equal(lines[0], 'id,name,email,age,role,signup,active,company');
});

test('--table selects one table for JSON and CSV', () => {
  const csv = runCli([RELATIONAL, '--table', 'orders', '--format', 'csv', '--count', '2', '--seed', '1']);
  assert.equal(csv.status, 0, csv.stderr);
  assert.equal(csv.stdout.split('\n')[0], 'id,user_id,total,created');

  const json = runCli([RELATIONAL, '--table', 'orders', '--count', '2', '--seed', '1']);
  assert.equal(json.status, 0, json.stderr);
  assert.deepEqual(Object.keys(JSON.parse(json.stdout) as object), ['orders']);

  const missing = runCli([RELATIONAL, '--table', 'ghosts', '--count', '1']);
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /unknown table "ghosts"/);
});

test('sql output works end to end', () => {
  const result = runCli([USERS, '--count', '2', '--format', 'sql', '--seed', '1']);
  assert.equal(result.status, 0);
  assert.equal((result.stdout.match(/INSERT INTO "users"/g) ?? []).length, 2);
  assert.ok(result.stdout.endsWith(';\n'));
});

test('reads the schema from stdin with -', () => {
  const result = runCli(['-', '--count', '2', '--seed', '5'], readFileSync(USERS, 'utf8'));
  assert.equal(result.status, 0);
  const parsed = JSON.parse(result.stdout) as { users: unknown[] };
  assert.equal(parsed.users.length, 2);
});
