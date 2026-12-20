import { UsageError } from './errors.ts';
import type { Format } from './output.ts';

export interface CliOptions {
  schemaPath: string;
  count: number;
  format: Format;
  out: string | undefined;
  seed: number | undefined;
  locale: string;
  table: string | undefined;
  configPath: string | undefined;
  help: boolean;
  version: boolean;
}

/** Values a config file can supply as defaults. */
export interface ConfigDefaults {
  count?: number;
  format?: Format;
  out?: string;
  seed?: number;
  locale?: string;
  table?: string;
}

const FORMATS: readonly Format[] = ['json', 'csv', 'sql'];

export const HELP = `testdata - deterministic fake data from a JSON schema

Usage:
  testdata schema.json [options]
  testdata - [options]                  read the schema from stdin

Options:
  --count <n>        rows per table (default: 10)
  --format <fmt>     output format: json, csv or sql (default: json)
  --out <file>       write the output to a file instead of stdout
  --seed <n>         seed the PRNG; the same seed and schema reproduce exactly
  --table <name>     only output this table (also picks the CSV table)
  --locale <locale>  word locale (only "en" is available)
  --config <file>    read defaults from a JSON config file
  -h, --help         show this help
  -v, --version      print the version

Generators (use as a field value):
  $name  $firstName  $lastName  $email  $company  $city  $country  $phone
  $int:18-65  $float:0-100  $bool  $pick:admin,user
  $date:2024-01-01..2026-12-31  $uuid  $lorem:8  $url  $ipv4  $color
  $ref:users.id

  A literal value is copied as-is. Write $$ to emit a literal $.

Schema:
  {
    "users": [
      { "id": "$uuid", "name": "$name", "age": "$int:18-65" },
      { "id": "$uuid", "name": "$name", "age": "$int:65-99" }
    ]
  }

  Each table maps to an array of row templates and rows cycle through
  them. $ref:table.field samples a value from a parent table, which is
  generated first.

Config:
  Defaults can come from a JSON file: ~/.testdatarc.json, ./.testdatarc.json,
  $TESTDATA_CONFIG or --config <file> (the most specific one that exists wins).
  Keys: count, format, out, seed, locale, table. Flags on the command line
  override the file.

Exit codes:
  0 success   1 bad schema or I/O error   2 usage error
`;

export function parseArgs(argv: readonly string[], defaults: ConfigDefaults = {}): CliOptions {
  const options: CliOptions = {
    schemaPath: '',
    count: defaults.count ?? 10,
    format: defaults.format ?? 'json',
    out: defaults.out,
    seed: defaults.seed,
    locale: defaults.locale ?? 'en',
    table: defaults.table,
    configPath: undefined,
    help: false,
    version: false,
  };
  const positionals: string[] = [];
  let endOfOptions = false;

  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index] as string;
    if (endOfOptions || !arg.startsWith('-') || arg === '-') {
      positionals.push(arg);
      continue;
    }
    if (arg === '--') {
      endOfOptions = true;
      continue;
    }

    const equals = arg.startsWith('--') ? arg.indexOf('=') : -1;
    const flag = equals === -1 ? arg : arg.slice(0, equals);
    const inline = equals === -1 ? undefined : arg.slice(equals + 1);
    const nextValue = (): string => {
      if (inline !== undefined) return inline;
      index++;
      const value = argv[index];
      if (value === undefined) throw new UsageError(`${flag} needs a value`);
      return value;
    };

    switch (flag) {
      case '-h':
      case '--help':
        options.help = true;
        break;
      case '-v':
      case '--version':
        options.version = true;
        break;
      case '--count':
        options.count = parseCount(nextValue());
        break;
      case '--format':
        options.format = parseFormat(nextValue());
        break;
      case '--out': {
        const out = nextValue();
        if (out.length === 0) throw new UsageError('--out needs a file path');
        options.out = out;
        break;
      }
      case '--seed':
        options.seed = parseSeed(nextValue());
        break;
      case '--table': {
        const table = nextValue();
        if (table.length === 0) throw new UsageError('--table needs a table name');
        options.table = table;
        break;
      }
      case '--locale':
        options.locale = nextValue();
        break;
      case '--config': {
        const path = nextValue();
        if (path.length === 0) throw new UsageError('--config needs a file path');
        options.configPath = path;
        break;
      }
      default:
        throw new UsageError(`unknown option "${flag}"; run testdata --help for usage`);
    }
  }

  if (options.locale !== 'en') {
    throw new UsageError(`unsupported locale "${options.locale}"; only "en" is available`);
  }

  if (!options.help && !options.version) {
    if (positionals.length === 0) {
      throw new UsageError('missing schema file; usage: testdata schema.json [options]');
    }
    if (positionals.length > 1) {
      throw new UsageError(`expected one schema file, got ${positionals.length}: ${positionals.join(', ')}`);
    }
    options.schemaPath = positionals[0] as string;
  }

  return options;
}

export function parseCount(text: string): number {
  const value = Number(text);
  if (!/^\d+$/.test(text) || !Number.isSafeInteger(value) || value < 1) {
    throw new UsageError(`--count must be a positive integer, got "${text}"`);
  }
  return value;
}

export function parseSeed(text: string): number {
  const value = Number(text);
  if (!/^-?\d+$/.test(text) || !Number.isSafeInteger(value)) {
    throw new UsageError(`--seed must be an integer, got "${text}"`);
  }
  return value;
}

export function parseFormat(text: string): Format {
  if (!FORMATS.includes(text as Format)) {
    throw new UsageError(`--format must be one of ${FORMATS.join(', ')}; got "${text}"`);
  }
  return text as Format;
}
