export interface RefTarget {
  table: string;
  field: string;
}

/**
 * Parse `$ref:table.field`. Returns null for anything that is not a
 * well-formed ref token. Table and field names cannot contain dots.
 */
export function parseRef(value: string): RefTarget | null {
  if (!value.startsWith('$ref:')) return null;
  const target = value.slice('$ref:'.length);
  const dot = target.indexOf('.');
  if (dot <= 0 || dot === target.length - 1) return null;
  return { table: target.slice(0, dot), field: target.slice(dot + 1) };
}
