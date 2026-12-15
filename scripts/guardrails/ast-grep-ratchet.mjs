#!/usr/bin/env node
/**
 * Runs the out-of-band `.ast-grep/rules` and fails on any match the baseline in
 * `.ast-grep/lint-baseline.json` does not already cover.
 *
 * The rules live outside oxlint so no oxlint directive can silence them; the
 * ast-grep suppression comment is rejected by
 * `scripts/lint/lint-config-integrity.mjs`. The baseline is counted per rule and
 * file rather than per line, so edits that move legacy code do not fail it.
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

const argv = process.argv.slice(2);
const repoRoot = repoRootOf(argv);
const matches = scan(repoRoot);

runRatchet(
  entriesGate({
    root: repoRoot,
    name: 'ast-grep ratchet',
    script: 'scripts/guardrails/ast-grep-ratchet.mjs',
    baselinePath: '.ast-grep/lint-baseline.json',
    fields: ['rule', 'file'],
    countField: 'count',
    defaultCeiling: 0,
    describe: describeRegression,
  }),
  tally(matches.map((match) => keyOf(match.ruleId, match.file))),
  argv,
);

/** Runs every rule and returns the matches, failing loudly if ast-grep cannot run. */
function scan(root) {
  const result = spawnSync(
    join(root, 'node_modules', '.bin', 'ast-grep'),
    ['scan', '--json=stream'],
    { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 },
  );
  const parsed = result.stdout
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line));
  if (result.error || (result.status !== 0 && parsed.length === 0)) {
    throw new Error(
      `ast-grep did not run, so no rule was checked: ${result.error?.message ?? result.stderr}`,
    );
  }
  return parsed;
}

/** Lists every match of the rule in the file, under the rule's fix message. */
function describeRegression({ key, count, ceiling }) {
  const [rule, file] = fieldsOf(key);
  const hits = matches.filter(
    (match) => match.ruleId === rule && match.file === file,
  );
  const locations = hits.map(
    (match) =>
      `  ${file}:${match.range.start.line + 1}  ${match.lines.trim().split('\n')[0]}`,
  );
  return [
    `${rule} in ${file}: ${count} match(es), ${ceiling} allowed.`,
    ...locations,
    hits[0].message,
  ].join('\n');
}
