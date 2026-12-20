import { readFileSync, writeFileSync } from 'node:fs';
import { HELP, parseArgs } from './args.ts';
import { findConfigPath, loadConfig } from './config.ts';
import { TestdataError, UsageError } from './errors.ts';
import { generate, type Dataset } from './generate.ts';
import { render } from './output.ts';
import { randomSeed } from './random.ts';
import { parseSchema } from './schema.ts';

/** Run the CLI and return its exit code. */
export async function run(argv: readonly string[]): Promise<number> {
  let options;
  try {
    // --help and --version work even when a config file is broken.
    const early = argv.some((arg) => arg === '-h' || arg === '--help' || arg === '-v' || arg === '--version');
    const config = early ? undefined : loadConfig(findConfigPath(argv), process.env, process.cwd());
    options = parseArgs(argv, config ?? {});
  } catch (error) {
    if (error instanceof UsageError) return fail(error.message, 2);
    throw error;
  }

  if (options.help) {
    process.stdout.write(HELP);
    return 0;
  }
  if (options.version) {
    process.stdout.write(`${readVersion()}\n`);
    return 0;
  }

  const source = options.schemaPath === '-' ? 'stdin' : options.schemaPath;
  let schemaText: string;
  try {
    schemaText = options.schemaPath === '-' ? readFileSync(0, 'utf8') : readFileSync(options.schemaPath, 'utf8');
  } catch (error) {
    return fail(describeFsError(`read schema "${options.schemaPath}"`, error), 1);
  }

  try {
    const schema = parseSchema(schemaText, source);
    if (options.table !== undefined && !Object.hasOwn(schema, options.table)) {
      return fail(
        `unknown table "${options.table}"; available: ${Object.keys(schema).join(', ') || '(none)'}`,
        1,
      );
    }
    const dataset = generate(schema, { count: options.count, seed: options.seed ?? randomSeed() });
    const output = render(selectTable(dataset, options.table), options.format);

    if (options.out !== undefined) {
      try {
        writeFileSync(options.out, output);
      } catch (error) {
        return fail(describeFsError(`write output "${options.out}"`, error), 1);
      }
    } else {
      process.stdout.write(output);
    }
    return 0;
  } catch (error) {
    if (error instanceof TestdataError) return fail(error.message, 1);
    throw error;
  }
}

/** Keep one table in the output; generation already ran for the whole schema. */
function selectTable(dataset: Dataset, table: string | undefined): Dataset {
  if (table === undefined) return dataset;
  return {
    schema: { [table]: dataset.schema[table]! },
    tableOrder: dataset.tableOrder.filter((name) => name === table),
    rows: { [table]: dataset.rows[table]! },
  };
}

function fail(message: string, code: number): number {
  process.stderr.write(`testdata: ${message}\n`);
  return code;
}

function describeFsError(action: string, error: unknown): string {
  const code = typeof error === 'object' && error !== null && 'code' in error ? String((error as { code: unknown }).code) : '';
  switch (code) {
    case 'ENOENT':
      return `cannot ${action}: no such file or directory`;
    case 'EACCES':
    case 'EPERM':
      return `cannot ${action}: permission denied`;
    case 'EISDIR':
      return `cannot ${action}: it is a directory`;
    default:
      return `cannot ${action}: ${error instanceof Error ? error.message : String(error)}`;
  }
}

function readVersion(): string {
  const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version?: string };
  return manifest.version ?? '0.0.0';
}
