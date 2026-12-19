import { TestdataError } from './errors.ts';
import { parseRef } from './refs.ts';
import { intInRange, pickOne, type Rng } from './random.ts';
import {
  CITIES,
  COMPANY_SUFFIXES,
  COUNTRIES,
  DOMAIN_WORDS,
  EMAIL_DOMAINS,
  FIRST_NAMES,
  LAST_NAMES,
  LOREM_WORDS,
  TLDS,
} from './words.ts';

export type ScalarValue = string | number | boolean | null;

export interface GeneratorContext {
  rng: Rng;
  /** Sample a value from the already-generated rows of `table.field`. */
  resolveRef: (table: string, field: string) => unknown;
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const RANGE_PATTERN = /^(-?\d+)-(-?\d+)$/;
const DAY_MS = 86_400_000;

const SUPPORTED = [
  '$name', '$firstName', '$lastName', '$email', '$company', '$city',
  '$country', '$phone', '$int:min-max', '$float:min-max', '$bool',
  '$pick:a,b', '$date:start..end', '$uuid', '$lorem:n', '$url', '$ipv4',
  '$color', '$ref:table.field',
].join(', ');

/**
 * Turn one schema field value into data.
 * Non-string literals pass through; strings starting with `$` are
 * generator tokens; `$$` escapes a literal dollar sign.
 */
export function generateValue(template: ScalarValue, context: GeneratorContext, location: string): unknown {
  if (typeof template !== 'string') return template;
  if (template.startsWith('$$')) return template.slice(1);
  if (!template.startsWith('$')) return template;

  const colon = template.indexOf(':');
  const name = colon === -1 ? template.slice(1) : template.slice(1, colon);
  const args = colon === -1 ? undefined : template.slice(colon + 1);
  const { rng } = context;

  switch (name) {
    case 'name':
      noArgs(name, args, location);
      return `${pickOne(rng, FIRST_NAMES)} ${pickOne(rng, LAST_NAMES)}`;
    case 'firstName':
      noArgs(name, args, location);
      return pickOne(rng, FIRST_NAMES);
    case 'lastName':
      noArgs(name, args, location);
      return pickOne(rng, LAST_NAMES);
    case 'email': {
      noArgs(name, args, location);
      const first = pickOne(rng, FIRST_NAMES).toLowerCase();
      const last = pickOne(rng, LAST_NAMES).toLowerCase();
      return `${first}.${last}@${pickOne(rng, EMAIL_DOMAINS)}`;
    }
    case 'company':
      noArgs(name, args, location);
      return `${pickOne(rng, LAST_NAMES)} ${pickOne(rng, COMPANY_SUFFIXES)}`;
    case 'city':
      noArgs(name, args, location);
      return pickOne(rng, CITIES);
    case 'country':
      noArgs(name, args, location);
      return pickOne(rng, COUNTRIES);
    case 'phone': {
      noArgs(name, args, location);
      const area = intInRange(rng, 201, 989);
      const exchange = intInRange(rng, 200, 999);
      const line = intInRange(rng, 0, 9999).toString().padStart(4, '0');
      return `+1-${area}-${exchange}-${line}`;
    }
    case 'int': {
      const [min, max] = parseRange(name, args, location, 1, 100);
      if (!Number.isSafeInteger(max - min + 1)) {
        throw new TestdataError(`${location}: $int range ${min}..${max} is too large; use a narrower range`);
      }
      return intInRange(rng, min, max);
    }
    case 'float': {
      const [min, max] = parseRange(name, args, location, 0, 1);
      return Math.round((min + rng() * (max - min)) * 10_000) / 10_000;
    }
    case 'bool':
      noArgs(name, args, location);
      return rng() < 0.5;
    case 'pick': {
      if (args === undefined) {
        throw new TestdataError(`${location}: $pick needs options, e.g. $pick:admin,user`);
      }
      const options = args.split(',').map((option) => option.trim());
      if (options.some((option) => option.length === 0)) {
        throw new TestdataError(`${location}: $pick has an empty option: "${template}"`);
      }
      return pickOne(rng, options);
    }
    case 'date': {
      if (args === undefined) {
        throw new TestdataError(`${location}: $date needs a range, e.g. $date:2024-01-01..2026-12-31`);
      }
      const parts = args.split('..');
      const startText = parts[0];
      const endText = parts[1];
      if (startText === undefined || endText === undefined || parts.length > 2) {
        throw new TestdataError(`${location}: $date expects "start..end", e.g. $date:2024-01-01..2026-12-31; got "${template}"`);
      }
      const start = parseDate(startText.trim(), location);
      const end = parseDate(endText.trim(), location);
      if (end < start) {
        throw new TestdataError(`${location}: $date range ends before it starts: "${args}"`);
      }
      const days = Math.round((end - start) / DAY_MS);
      return new Date(start + intInRange(rng, 0, days) * DAY_MS).toISOString().slice(0, 10);
    }
    case 'uuid':
      noArgs(name, args, location);
      return uuidV4(rng);
    case 'lorem': {
      const count = args === undefined ? 5 : parsePositiveInt(args, location, '$lorem');
      const words: string[] = [];
      for (let i = 0; i < count; i++) words.push(pickOne(rng, LOREM_WORDS));
      const sentence = words.join(' ');
      return sentence.charAt(0).toUpperCase() + sentence.slice(1);
    }
    case 'url':
      noArgs(name, args, location);
      return `https://${pickOne(rng, DOMAIN_WORDS)}.${pickOne(rng, TLDS)}`;
    case 'ipv4':
      noArgs(name, args, location);
      return `${intInRange(rng, 1, 254)}.${intInRange(rng, 0, 255)}.${intInRange(rng, 0, 255)}.${intInRange(rng, 0, 255)}`;
    case 'color':
      noArgs(name, args, location);
      return `#${hexByte(rng)}${hexByte(rng)}${hexByte(rng)}`;
    case 'ref': {
      const target = parseRef(template);
      if (target === null) {
        throw new TestdataError(`${location}: $ref needs a target like $ref:users.id`);
      }
      return context.resolveRef(target.table, target.field);
    }
    default:
      throw new TestdataError(`${location}: unknown generator "$${name}"; supported: ${SUPPORTED}`);
  }
}

function noArgs(name: string, args: string | undefined, location: string): void {
  if (args !== undefined) {
    throw new TestdataError(`${location}: $${name} takes no arguments, got "$${name}:${args}"`);
  }
}

function parseRange(
  name: string,
  args: string | undefined,
  location: string,
  defaultMin: number,
  defaultMax: number,
): [number, number] {
  if (args === undefined) return [defaultMin, defaultMax];
  const match = RANGE_PATTERN.exec(args);
  if (match === null) {
    throw new TestdataError(`${location}: $${name} expects "min-max", e.g. $${name}:1-10; got "$${name}:${args}"`);
  }
  const min = Number(match[1]);
  const max = Number(match[2]);
  if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max)) {
    throw new TestdataError(`${location}: $${name} bounds must be integers: "${args}"`);
  }
  if (min > max) {
    throw new TestdataError(`${location}: $${name} min (${min}) must not exceed max (${max})`);
  }
  return [min, max];
}

function parsePositiveInt(text: string, location: string, name: string): number {
  if (!/^\d+$/.test(text)) {
    throw new TestdataError(`${location}: ${name} expects a positive integer, got "${text}"`);
  }
  const value = Number(text);
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new TestdataError(`${location}: ${name} expects a positive integer, got "${text}"`);
  }
  return value;
}

function parseDate(text: string, location: string): number {
  const match = DATE_PATTERN.exec(text);
  if (match === null) {
    throw new TestdataError(`${location}: invalid date "${text}"; expected YYYY-MM-DD`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const ms = Date.UTC(year, month - 1, day);
  const date = new Date(ms);
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw new TestdataError(`${location}: invalid calendar date "${text}"`);
  }
  return ms;
}

function uuidV4(rng: Rng): string {
  const bytes: number[] = [];
  for (let i = 0; i < 16; i++) bytes.push(intInRange(rng, 0, 255));
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = bytes.map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function hexByte(rng: Rng): string {
  return intInRange(rng, 0, 255).toString(16).padStart(2, '0');
}
