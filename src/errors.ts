/** Bad command-line arguments: exit code 2. */
export class UsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UsageError';
  }
}

/** Bad schema, generator or output: exit code 1. */
export class TestdataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TestdataError';
  }
}
