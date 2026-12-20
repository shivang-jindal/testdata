/**
 * Config-file defaults for testdata.
 *
 * One JSON file supplies defaults for a run. Precedence, lowest to highest:
 * ~/.testdatarc.json, ./.testdatarc.json, $TESTDATA_CONFIG, --config. Only the
 * highest-priority file that exists is read; command-line flags win over it.
 */

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseCount, parseFormat, parseSeed, type ConfigDefaults } from './args.ts';
import { UsageError } from './errors.ts';

const KNOWN_KEYS = ['count', 'format', 'out', 'seed', 'locale', 'table'] as const;

function readConfig(path: string): ConfigDefaults {
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch (error) {
    throw new UsageError(`cannot read config ${path}: ${error instanceof Error ? error.message : String(error)}`);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new UsageError(`invalid JSON in config ${path}: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new UsageError(`config ${path} must be a JSON object`);
  }

  const defaults: ConfigDefaults = {};
  for (const [key, value] of Object.entries(parsed)) {
    if (!(KNOWN_KEYS as readonly string[]).includes(key)) {
      throw new UsageError(`unknown option "${key}" in config ${path} (known: ${KNOWN_KEYS.join(', ')})`);
    }
    if (key === 'count') {
      if (typeof value !== 'number') throw new UsageError(`config ${path}: "count" must be a number`);
      defaults.count = parseCount(String(value));
    } else if (key === 'seed') {
      if (typeof value !== 'number') throw new UsageError(`config ${path}: "seed" must be a number`);
      defaults.seed = parseSeed(String(value));
    } else if (key === 'format') {
      if (typeof value !== 'string') throw new UsageError(`config ${path}: "format" must be a string`);
      defaults.format = parseFormat(value);
    } else if (key === 'locale') {
      if (typeof value !== 'string' || value.length === 0) {
        throw new UsageError(`config ${path}: "locale" must be a non-empty string`);
      }
      defaults.locale = value;
    } else if (key === 'table') {
      if (typeof value !== 'string' || value.length === 0) {
        throw new UsageError(`config ${path}: "table" must be a non-empty string`);
      }
      defaults.table = value;
    } else {
      if (typeof value !== 'string' || value.length === 0) {
        throw new UsageError(`config ${path}: "out" must be a non-empty string`);
      }
      defaults.out = value;
    }
  }
  return defaults;
}

/** Reads the --config value from argv without fully parsing it. */
export function findConfigPath(argv: readonly string[]): string | undefined {
  let endOfOptions = false;
  for (let index = 0; index < argv.length; index++) {
    const argument = argv[index] as string;
    if (endOfOptions) continue;
    if (argument === '--') {
      endOfOptions = true;
      continue;
    }
    if (argument === '--config') return argv[index + 1];
    if (argument.startsWith('--config=')) return argument.slice('--config='.length);
  }
  return undefined;
}

/**
 * Finds and reads the config file. An explicitly named file (--config or
 * $TESTDATA_CONFIG) must exist; the user and project rc files are optional.
 */
export function loadConfig(
  explicitPath: string | undefined,
  env: NodeJS.ProcessEnv,
  cwd: string,
): ConfigDefaults | undefined {
  const home = env.HOME ?? env.USERPROFILE;
  const candidates: string[] = [];
  if (home) candidates.push(join(home, '.testdatarc.json'));
  candidates.push(join(cwd, '.testdatarc.json'));

  const fromEnv = env.TESTDATA_CONFIG;
  if (fromEnv) {
    if (!existsSync(fromEnv)) throw new UsageError(`config file from TESTDATA_CONFIG not found: ${fromEnv}`);
    candidates.push(fromEnv);
  }
  if (explicitPath !== undefined) {
    if (!existsSync(explicitPath)) throw new UsageError(`config file not found: ${explicitPath}`);
    candidates.push(explicitPath);
  }

  for (let index = candidates.length - 1; index >= 0; index--) {
    const candidate = candidates[index] as string;
    if (existsSync(candidate)) return readConfig(candidate);
  }
  return undefined;
}
