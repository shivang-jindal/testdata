import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const CLI = fileURLToPath(new URL('../src/cli.ts', import.meta.url));
const USERS = fileURLToPath(new URL('./fixtures/users.json', import.meta.url));

interface Sandbox {
  root: string;
  home: string;
  work: string;
  write(relative: string, content: unknown): string;
}

function sandbox(t: { after(fn: () => void): void }): Sandbox {
  const root = mkdtempSync(join(tmpdir(), 'testdata-config-'));
  const home = join(root, 'home');
  const work = join(root, 'work');
  mkdirSync(home);
  mkdirSync(work);
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return {
    root,
    home,
    work,
    write(relative, content) {
      const target = join(root, relative);
      writeFileSync(target, typeof content === 'string' ? content : JSON.stringify(content));
      return target;
    },
  };
}

function runCli(
  box: Sandbox,
  args: string[],
  env: NodeJS.ProcessEnv = {},
): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync(process.execPath, [CLI, ...args], {
    cwd: box.work,
    encoding: 'utf8',
    env: { ...process.env, HOME: box.home, USERPROFILE: box.home, TESTDATA_CONFIG: '', ...env },
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function rows(stdout: string, table = 'users'): number {
  return (JSON.parse(stdout) as Record<string, unknown[]>)[table]!.length;
}

test('~/.testdatarc.json supplies defaults', (t) => {
  const box = sandbox(t);
  box.write('home/.testdatarc.json', { count: 2 });
  const result = runCli(box, [USERS]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(rows(result.stdout), 2);
});

test('a project rc file wins over the home rc file', (t) => {
  const box = sandbox(t);
  box.write('home/.testdatarc.json', { count: 2 });
  box.write('work/.testdatarc.json', { count: 1 });
  assert.equal(rows(runCli(box, [USERS]).stdout), 1);
});

test('--config wins over the project rc file, $TESTDATA_CONFIG over both', (t) => {
  const box = sandbox(t);
  box.write('work/.testdatarc.json', { count: 1 });
  const explicit = box.write('explicit.json', { count: 3 });
  assert.equal(rows(runCli(box, [USERS, '--config', explicit]).stdout), 3);

  const fromEnv = box.write('env.json', { count: 2 });
  assert.equal(rows(runCli(box, [USERS], { TESTDATA_CONFIG: fromEnv }).stdout), 2);
});

test('command-line flags override the config file', (t) => {
  const box = sandbox(t);
  box.write('work/.testdatarc.json', { count: 2, format: 'csv' });
  const result = runCli(box, [USERS, '--count', '4', '--format', 'json']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(rows(result.stdout), 4);
});

test('a config seed makes runs reproducible', (t) => {
  const box = sandbox(t);
  box.write('work/.testdatarc.json', { seed: 42, count: 3 });
  const first = runCli(box, [USERS]).stdout;
  const second = runCli(box, [USERS]).stdout;
  assert.equal(first, second);
});

test('config can set table and out', (t) => {
  const box = sandbox(t);
  const target = join(box.work, 'data.json');
  box.write('work/.testdatarc.json', { table: 'users', out: target });
  const result = runCli(box, [USERS]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, '');
  assert.equal(rows(readFileSync(target, 'utf8')), 10);
});

test('a missing explicit config file is an error', (t) => {
  const box = sandbox(t);
  const result = runCli(box, [USERS, '--config', join(box.root, 'nope.json')]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /config file not found/);
});

test('broken config files are usage errors with the path', (t) => {
  const box = sandbox(t);
  const path = box.write('work/.testdatarc.json', '{ nope');
  const invalid = runCli(box, [USERS]);
  assert.equal(invalid.status, 2);
  assert.match(invalid.stderr, /invalid JSON in config /);
  assert.ok(invalid.stderr.includes(path));

  box.write('work/.testdatarc.json', { nope: true });
  assert.match(runCli(box, [USERS]).stderr, /unknown option "nope" in config/);

  box.write('work/.testdatarc.json', { count: 'ten' });
  assert.match(runCli(box, [USERS]).stderr, /"count" must be a number/);

  box.write('work/.testdatarc.json', { count: 0 });
  assert.match(runCli(box, [USERS]).stderr, /--count must be a positive integer/);

  box.write('work/.testdatarc.json', { format: 'yaml' });
  assert.match(runCli(box, [USERS]).stderr, /--format must be one of/);

  box.write('work/.testdatarc.json', { locale: 'fr' });
  assert.match(runCli(box, [USERS]).stderr, /unsupported locale "fr"/);
});

test('--help works with a broken config and documents --config', (t) => {
  const box = sandbox(t);
  box.write('work/.testdatarc.json', '{ nope');
  const result = runCli(box, ['--help']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /--config <file>/);
  assert.match(result.stdout, /\.testdatarc\.json/);
});
