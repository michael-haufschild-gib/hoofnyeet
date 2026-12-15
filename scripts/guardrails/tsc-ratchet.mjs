#!/usr/bin/env node
/**
 * Type-checks with `tsconfig.strict.json` (`noUncheckedIndexedAccess`,
 * `erasableSyntaxOnly`) and fails on any error the baseline in
 * `.guardrails/tsc-strict-baseline.json` does not already cover.
 *
 * The flags cannot go into `tsconfig.json` until the legacy errors are fixed,
 * so this holds new code to them now and counts per file and error code.
 * `components/ui` and `hooks` are skipped: the shadcn CLI regenerates them.
 */

import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import {
  entriesGate,
  fieldsOf,
  keyOf,
  repoRootOf,
  runRatchet,
  tally,
} from './ratchet.mjs';

const GENERATED = /^(components\/ui|hooks)\//;
const DIAGNOSTIC = /^(.+?)\((\d+),\d+\): error (TS\d+): (.*)$/;

const HINTS = {
  TS1294:
    'erasableSyntaxOnly: declare the field and assign it in the constructor instead of a parameter property, and use an `as const` object with a union type instead of an enum.',
};
const INDEXED_ACCESS_HINT =
  'noUncheckedIndexedAccess: an indexed read can be undefined. Bind it and handle the miss (`const item = list[i]; if (item === undefined) return;`) or iterate with for...of / .entries(). Do not add `!` or `as`.';

const argv = process.argv.slice(2);
const repoRoot = repoRootOf(argv);
const diagnostics = typeCheck(repoRoot);

runRatchet(
  entriesGate({
    root: repoRoot,
    name: 'Strict type-check ratchet',
    script: 'scripts/guardrails/tsc-ratchet.mjs',
    baselinePath: '.guardrails/tsc-strict-baseline.json',
    fields: ['file', 'code'],
    countField: 'count',
    defaultCeiling: 0,
    describe: describeRegression,
  }),
  tally(diagnostics.map((entry) => keyOf(entry.file, entry.code))),
  argv,
);

/** Runs tsc and parses its diagnostics, failing loudly if it could not check. */
function typeCheck(root) {
  const result = spawnSync(
    join(root, 'node_modules', '.bin', 'tsc'),
    ['-p', 'tsconfig.strict.json', '--pretty', 'false'],
    { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 },
  );
  const lines = result.stdout.split('\n');
  const parsed = lines.map((line) => DIAGNOSTIC.exec(line)).filter(Boolean);
  const unplaced = lines.filter(
    (line) => /error TS\d+/.test(line) && !DIAGNOSTIC.test(line),
  );
  if (
    result.error ||
    unplaced.length > 0 ||
    (result.status !== 0 && parsed.length === 0)
  ) {
    throw new Error(
      `tsc could not type-check tsconfig.strict.json: ${result.error?.message ?? [...unplaced, result.stderr].join('\n')}`,
    );
  }
  return parsed
    .map(([, file, line, code, message]) => ({ file, line, code, message }))
    .filter((entry) => !GENERATED.test(entry.file));
}

/** Lists the file's errors of that code under the matching fix. */
function describeRegression({ key, count, ceiling }) {
  const [file, code] = fieldsOf(key);
  const hits = diagnostics.filter(
    (entry) => entry.file === file && entry.code === code,
  );
  return [
    `[AGENT FIX]: ${file} has ${count} ${code} error(s) under tsconfig.strict.json; ${ceiling} allowed.`,
    ...hits.map((entry) => `  ${file}:${entry.line}  ${entry.message}`),
    HINTS[code] ?? INDEXED_ACCESS_HINT,
  ].join('\n');
}
