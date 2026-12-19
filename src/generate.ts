import { TestdataError } from './errors.ts';
import { generateValue } from './generators.ts';
import { mulberry32, pickOne } from './random.ts';
import { orderTables, type Schema } from './schema.ts';

export type Row = Record<string, unknown>;

export interface Dataset {
  schema: Schema;
  /** Tables in dependency order (parents before children). */
  tableOrder: string[];
  rows: Record<string, Row[]>;
}

export interface GenerateOptions {
  /** Rows per table. */
  count: number;
  seed: number;
}

/**
 * Generate `count` rows for every table. Tables are filled in dependency
 * order and every `$ref` samples from values already generated, so the
 * whole run stays deterministic for a given schema, count and seed.
 */
export function generate(schema: Schema, options: GenerateOptions): Dataset {
  const { count, seed } = options;
  if (!Number.isSafeInteger(count) || count < 1) {
    throw new TestdataError(`count must be a positive integer, got ${count}`);
  }

  const rng = mulberry32(seed);
  const tableOrder = orderTables(schema);
  const rows: Record<string, Row[]> = {};
  const columns = new Map<string, unknown[]>();

  for (const table of tableOrder) {
    const templates = schema[table] as Schema[string];
    const tableRows: Row[] = [];
    rows[table] = tableRows;

    for (let index = 0; index < count; index++) {
      const template = templates[index % templates.length] as (typeof templates)[number];
      const row: Row = {};
      for (const field of Object.keys(template)) {
        const value = generateValue(
          template[field] as string | number | boolean | null,
          {
            rng,
            resolveRef: (refTable, refField) => {
              const pool = columns.get(`${refTable}.${refField}`);
              if (pool === undefined || pool.length === 0) {
                throw new TestdataError(`$ref:${refTable}.${refField} has no generated values to sample from`);
              }
              return pickOne(rng, pool);
            },
          },
          `${table}.${field} (row ${index + 1})`,
        );
        row[field] = value;

        const key = `${table}.${field}`;
        let pool = columns.get(key);
        if (pool === undefined) {
          pool = [];
          columns.set(key, pool);
        }
        pool.push(value);
      }
      tableRows.push(row);
    }
  }

  return { schema, tableOrder, rows };
}
