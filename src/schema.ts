import { TestdataError } from './errors.ts';
import { parseRef } from './refs.ts';

export type ScalarValue = string | number | boolean | null;
export type RowTemplate = Record<string, ScalarValue>;
export type Schema = Record<string, RowTemplate[]>;

const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;

/**
 * Validate a schema document and normalize every row template to the
 * column order of its table's first template.
 */
export function parseSchema(text: string, source: string): Schema {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    throw new TestdataError(`${source}: invalid JSON: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (!isPlainObject(raw)) {
    throw new TestdataError(`${source}: schema must be a JSON object mapping table names to arrays of row templates`);
  }
  const tableNames = Object.keys(raw);
  if (tableNames.length === 0) {
    throw new TestdataError(`${source}: schema has no tables; add one like { "users": [ { "id": "$uuid" } ] }`);
  }

  const schema: Schema = {};
  for (const table of tableNames) {
    if (!IDENTIFIER.test(table)) {
      throw new TestdataError(`${source}: invalid table name "${table}"; use letters, digits and underscores, starting with a letter or underscore`);
    }
    if (table === '__proto__') {
      throw new TestdataError(`${source}: invalid table name "__proto__"; this name is reserved by JavaScript, choose another`);
    }
    const rows = raw[table];
    if (!Array.isArray(rows)) {
      throw new TestdataError(`${source}: table "${table}" must be an array of row templates`);
    }
    if (rows.length === 0) {
      throw new TestdataError(`${source}: table "${table}" has no row templates`);
    }

    const templates: RowTemplate[] = [];
    let fieldNames: string[] | undefined;
    for (const [index, row] of rows.entries()) {
      if (!isPlainObject(row)) {
        throw new TestdataError(`${source}: table "${table}" row template ${index + 1} must be an object`);
      }
      const keys = Object.keys(row);
      if (keys.length === 0) {
        throw new TestdataError(`${source}: table "${table}" row template ${index + 1} has no fields`);
      }
      for (const key of keys) {
        if (!IDENTIFIER.test(key)) {
          throw new TestdataError(`${source}: invalid field name "${table}.${key}"; use letters, digits and underscores, starting with a letter or underscore`);
        }
        if (key === '__proto__') {
          throw new TestdataError(`${source}: invalid field name "${table}.${key}"; this name is reserved by JavaScript, choose another`);
        }
        const value = row[key];
        if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean' && value !== null) {
          throw new TestdataError(`${source}: field "${table}.${key}" must be a string template or a scalar literal`);
        }
      }
      if (fieldNames === undefined) {
        fieldNames = keys;
      } else if (keys.length !== fieldNames.length || fieldNames.some((key) => !keys.includes(key))) {
        throw new TestdataError(`${source}: every row template in table "${table}" must have the same fields; row template ${index + 1} has ${keys.join(', ')}`);
      }
      const normalized: RowTemplate = {};
      for (const key of fieldNames) normalized[key] = row[key] as ScalarValue;
      templates.push(normalized);
    }
    schema[table] = templates;
  }

  validateRefs(schema, source);
  return schema;
}

/**
 * Dependency order: every table appears after the tables it references.
 * Cyclic references are rejected with the cycle path.
 */
export function orderTables(schema: Schema): string[] {
  const order: string[] = [];
  const state = new Map<string, 'visiting' | 'done'>();
  const stack: string[] = [];

  const visit = (table: string): void => {
    const status = state.get(table);
    if (status === 'done') return;
    if (status === 'visiting') {
      const cycle = [...stack.slice(stack.indexOf(table)), table];
      throw new TestdataError(`cyclic $ref dependency: ${cycle.join(' -> ')}; break the cycle so a parent table can be generated first`);
    }
    if (!Object.hasOwn(schema, table)) {
      throw new TestdataError(`$ref points at unknown table "${table}"`);
    }
    const templates = schema[table] as RowTemplate[];
    state.set(table, 'visiting');
    stack.push(table);
    for (const template of templates) {
      for (const value of Object.values(template)) {
        if (typeof value !== 'string') continue;
        const target = parseRef(value);
        if (target !== null) visit(target.table);
      }
    }
    stack.pop();
    state.set(table, 'done');
    order.push(table);
  };

  for (const table of Object.keys(schema)) visit(table);
  return order;
}

function validateRefs(schema: Schema, source: string): void {
  for (const [table, templates] of Object.entries(schema)) {
    for (const template of templates) {
      for (const [field, value] of Object.entries(template)) {
        if (typeof value !== 'string') continue;
        if (value !== '$ref' && !value.startsWith('$ref:')) continue;
        const target = parseRef(value);
        if (target === null) {
          throw new TestdataError(`${source}: ${table}.${field}: malformed $ref "${value}"; expected $ref:table.field`);
        }
        if (!Object.hasOwn(schema, target.table)) {
          throw new TestdataError(`${source}: ${table}.${field}: $ref target table "${target.table}" does not exist`);
        }
        const targetRows = schema[target.table] as RowTemplate[];
        const targetFields = Object.keys(targetRows[0] as RowTemplate);
        if (!targetFields.includes(target.field)) {
          throw new TestdataError(`${source}: ${table}.${field}: $ref target field "${target.table}.${target.field}" does not exist; available: ${targetFields.join(', ')}`);
        }
      }
    }
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
