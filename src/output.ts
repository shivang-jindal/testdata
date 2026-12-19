import { TestdataError } from './errors.ts';
import type { Dataset, Row } from './generate.ts';

export type Format = 'json' | 'csv' | 'sql';

export function render(dataset: Dataset, format: Format): string {
  switch (format) {
    case 'json':
      return toJson(dataset);
    case 'csv':
      return toCsv(dataset);
    case 'sql':
      return toSql(dataset);
  }
}

/** All tables, in the order the schema declared them. */
export function toJson(dataset: Dataset): string {
  const output: Record<string, Row[]> = {};
  for (const table of Object.keys(dataset.schema)) {
    output[table] = dataset.rows[table] as Row[];
  }
  return `${JSON.stringify(output, null, 2)}\n`;
}

/**
 * CSV of the first table in the schema. Fields are quoted RFC 4180 style
 * only when they contain a comma, quote or line break.
 */
export function toCsv(dataset: Dataset): string {
  const table = Object.keys(dataset.schema)[0];
  if (table === undefined) {
    throw new TestdataError('cannot write CSV: the schema has no tables');
  }
  const template = dataset.schema[table]?.[0];
  const tableRows = dataset.rows[table] ?? [];
  if (template === undefined) {
    throw new TestdataError(`cannot write CSV: table "${table}" has no row template`);
  }
  const columns = Object.keys(template);
  const lines = [columns.map(csvField).join(',')];
  for (const row of tableRows) {
    lines.push(columns.map((column) => csvField(row[column])).join(','));
  }
  return `${lines.join('\n')}\n`;
}

/** INSERT statements in dependency order, with quoted identifiers and escaped strings. */
export function toSql(dataset: Dataset): string {
  const statements: string[] = [];
  for (const table of dataset.tableOrder) {
    const template = dataset.schema[table]?.[0];
    if (template === undefined) continue;
    const columns = Object.keys(template).map(quoteIdentifier).join(', ');
    for (const row of dataset.rows[table] ?? []) {
      const values = Object.keys(template).map((column) => sqlLiteral(row[column])).join(', ');
      statements.push(`INSERT INTO ${quoteIdentifier(table)} (${columns}) VALUES (${values});`);
    }
  }
  return statements.length === 0 ? '' : `${statements.join('\n')}\n`;
}

function csvField(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') {
    throw new TestdataError('cannot write CSV: nested objects and arrays are not supported');
  }
  const text = String(value);
  if (/[",\r\n]/.test(text)) {
    return `"${text.replaceAll('"', '""')}"`;
  }
  return text;
}

function quoteIdentifier(name: string): string {
  return `"${name.replaceAll('"', '""')}"`;
}

function sqlLiteral(value: unknown): string {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new TestdataError(`cannot write SQL: non-finite number ${value}`);
    }
    return String(value);
  }
  if (typeof value === 'string') {
    return `'${value.replaceAll("'", "''")}'`;
  }
  throw new TestdataError('cannot write SQL: nested objects and arrays are not supported');
}
