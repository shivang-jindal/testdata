# testdata

A zero-dependency fake data generator for Node 24. Describe your tables in a JSON schema, get deterministic JSON, CSV or SQL back.

Mockaroo's free tier caps rows and hides the useful exports behind a web form; the paid tiers charge a monthly fee for API access and bigger files. `testdata` does the same job from a schema file you keep next to your tests: as many rows as you want, seeded for reproducibility, relational when you need it, and entirely offline.

- **Zero dependencies.** Nothing but Node itself, and Node 24 runs the TypeScript sources directly.
- **Deterministic.** `--seed 42` reproduces the exact same rows on every machine and every run.
- **Relational.** `$ref:users.id` samples foreign keys from generated parent rows, and SQL output follows dependency order.
- **Local.** Your schema and your data never leave the machine.

## Requirements

Node 24 or newer. That is the whole list: there is no build step and nothing to install.

```sh
git clone https://github.com/shivang-jindal/testdata.git
cd testdata
node src/cli.ts --help
```

Optionally link it onto your PATH as `testdata`:

```sh
npm link
testdata --help
```

## Usage

```sh
testdata schema.json --count 100
testdata schema.json --count 1000 --format sql --out seed.sql
testdata schema.json --format csv --table orders
cat schema.json | testdata - --format csv
```

| Option | Meaning |
| --- | --- |
| `--count <n>` | Rows per table (default `10`). |
| `--format <fmt>` | `json` (default), `csv` or `sql`. |
| `--out <file>` | Write to a file instead of stdout. |
| `--seed <n>` | Seed the PRNG. The same schema, count and seed reproduce exactly. |
| `--table <name>` | Only output this table. Also chooses the table for CSV. |
| `--locale <locale>` | Word locale. Only `en` is available. |
| `--config <file>` | Read defaults from a JSON config file. |
| `-h`, `--help` | Show help. |
| `-v`, `--version` | Print the version. |

Output goes to stdout unless `--out` is given. Exit codes: `0` success, `1` bad schema or I/O error, `2` usage error.

### Config file

Defaults can live in a JSON config file instead of being retyped:

```json
{
  "count": 100,
  "format": "csv",
  "seed": 42,
  "table": "orders"
}
```

Lookup order, lowest to highest precedence:

1. `~/.testdatarc.json` (`%USERPROFILE%` on Windows when `HOME` is unset)
2. `./.testdatarc.json` in the working directory
3. `$TESTDATA_CONFIG`
4. `--config <file>`

Only the highest-priority file that exists is read. Keys are `count`, `format`, `out`, `seed`, `locale` and `table`. Flags on the command line override the file. `--help` and `--version` work even when the config file is broken.

## Schema format

```json
{
  "users": [
    {
      "id": "$uuid",
      "name": "$name",
      "email": "$email",
      "age": "$int:18-65",
      "role": "$pick:admin,user",
      "signup": "$date:2024-01-01..2026-12-31",
      "active": "$bool",
      "company": "$company"
    }
  ]
}
```

Each table maps to an array of row templates. `--count` rows are generated per table, cycling through the templates, so you can vary rows:

```json
{
  "users": [
    { "name": "$name", "age": "$int:18-30" },
    { "name": "$name", "age": "$int:31-65" }
  ]
}
```

Every template in a table must have the same fields. Field values are either a generator token (a string starting with `$`) or a scalar literal (`42`, `true`, `null`, `"plain text"`). Write `$$` to emit a literal `$`.

Table and field names must be identifiers (`[A-Za-z_][A-Za-z0-9_]*`) so they can be referenced and quoted safely in SQL. `__proto__` is rejected because JavaScript reserves it.

## Generators

| Token | Produces |
| --- | --- |
| `$name`, `$firstName`, `$lastName` | A person's name, or one part of it. |
| `$email` | `first.last@domain`. |
| `$company` | A company name, e.g. `Chen Labs`. |
| `$city`, `$country` | Names from fixed lists. |
| `$phone` | A US-style number: `+1-555-123-4567`. |
| `$int:18-65` | Uniform integer, inclusive. `$int` alone is `1-100`. |
| `$float:0-100` | Uniform number rounded to 4 decimals. `$float` alone is `0-1`. |
| `$bool` | `true` or `false`. |
| `$pick:admin,user` | One of the comma-separated options (trimmed). |
| `$date:2024-01-01..2026-12-31` | A date in the range, inclusive, as `YYYY-MM-DD`. |
| `$uuid` | A v4 UUID. |
| `$lorem:8` | 8 lorem ipsum words. `$lorem` alone is 5. |
| `$url` | An `https://` URL. |
| `$ipv4` | A dotted IPv4 address. |
| `$color` | A lowercase hex color, e.g. `#3fa2c1`. |
| `$ref:users.id` | A value sampled from a parent table (see below). |

All generators draw from fixed word lists, so output never depends on the network, the clock or the locale.

## Cross-references

`$ref:table.field` samples a value from the generated rows of another table's field. Referenced tables are generated first, even if the schema declares them later, and SQL output follows that same dependency order.

```json
{
  "orders": [
    { "user_id": "$ref:users.id", "total": "$float:10-500" }
  ],
  "users": [
    { "id": "$uuid", "name": "$name" }
  ]
}
```

The referenced field must exist. Sampling is uniform over all generated values, with replacement, so duplicates in the parent field show up as duplicates in the child. Use a unique parent key (`$uuid`, or an `$int` range wider than your row count) when you need unique foreign keys.

Cyclic references, including a table referencing itself, are rejected with the cycle path (`a -> b -> a`): there is no first table to generate.

## Output formats

- **json** - an object of table name to rows, pretty-printed with two spaces, in schema order.
- **csv** - RFC 4180 quoting (comma, quote and line breaks trigger quotes), LF line endings, a header row, and one table: the first in the schema, or the one named by `--table`. Nested values would be an error, but the generators only produce scalars.
- **sql** - one `INSERT` per row, in dependency order, with double-quoted identifiers and single quotes escaped as `''`. Numbers, `TRUE`/`FALSE` and `NULL` are emitted unquoted.

## Examples

Reproducible fixture, byte for byte:

```sh
testdata schema.json --count 20 --seed 42 > fixture.json
```

A relational SQL seed:

```sh
testdata schema.json --format sql --count 500 --out seed.sql
```

Just the users, as CSV:

```sh
testdata schema.json --format csv --count 10
```

## Limits

- Locale `en` only. Other locales are rejected rather than silently ignored.
- Flat rows only: field values are scalars, no nested objects or arrays.
- `$pick` options cannot contain commas (the comma is the separator).
- Dates are date-only and interpreted in UTC.
- Every table is generated and held in memory. That is fine for test data; it is not a streaming loader for millions of rows.
- Refs sample with replacement from all generated values, so uniqueness is a property of the parent field, not of the ref.
- CSV exports one table: the first in the schema, or the one chosen with `--table`.

## Layout

```
src/
  cli.ts        entry point
  run.ts        argument dispatch, file I/O, exit codes
  args.ts       flag parsing and help text
  schema.ts     schema validation and dependency ordering
  generate.ts   table generation and ref pools
  generators.ts token generators
  words.ts      fixed word lists
  refs.ts       $ref parsing
  random.ts     mulberry32 PRNG helpers
  output.ts     JSON, CSV and SQL rendering
test/           node:test suites and fixtures
```

## Development

```sh
node --test            # run the test suite
node src/cli.ts --help # run the CLI
```

Tests use `node:test` and fixture schemas under `test/fixtures/`. The runtime is Node's native type stripping; type checking is optional and needs TypeScript plus `@types/node` installed separately.

## License

MIT - see [LICENSE](LICENSE).
