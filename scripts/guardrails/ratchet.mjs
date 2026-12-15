/**
 * Ceiling ratchet shared by the brownfield guardrails.
 *
 * A baseline records, per key (a rule in a file, a file, an exported name),
 * the count the repository already had when the gate arrived. A key absent
 * from it is held to the gate's default ceiling. A count above its ceiling
 * fails. A ceiling above its count is stale and fails too, until `--tighten`
 * lowers it, so a baseline only ever shrinks and fixed debt cannot return.
 *
 * Modes: no flag checks; `--tighten` lowers stale ceilings and never raises
 * one; `--init` writes the first snapshot and refuses to overwrite a baseline.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const KEY_SEPARATOR = '\t';

const defaultRoot = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
);

/**
 * The repository root, or the directory after `--root`. The flag exists for
 * the fixture tests in `lint-rules/guardrail-scripts.test.js`;
 * `scripts/guardrails/check-wiring.mjs` rejects it in `scripts/verify.sh`.
 */
export function repoRootOf(argv) {
  const index = argv.indexOf('--root');
  if (index === -1) return defaultRoot;
  const value = argv[index + 1];
  if (!value) throw new Error('--root requires a directory argument');
  return resolve(value);
}

/** Joins the fields of a composite key. */
export function keyOf(...fields) {
  return fields.join(KEY_SEPARATOR);
}

/** Splits a composite key back into its fields. */
export function fieldsOf(key) {
  return key.split(KEY_SEPARATOR);
}

/** Counts occurrences of each key in a list. */
export function tally(keys) {
  const counts = new Map();
  for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);
  return counts;
}

/**
 * Splits current counts into regressions (above their ceiling) and stale
 * ceilings (above what the code now needs), each sorted by key.
 */
export function compareCounts(current, baseline, defaultCeiling) {
  const regressions = [];
  for (const [key, count] of current) {
    const ceiling = baseline.get(key) ?? defaultCeiling;
    if (count > ceiling) regressions.push({ key, count, ceiling });
  }
  const stale = [];
  for (const [key, ceiling] of baseline) {
    const count = current.get(key) ?? 0;
    if (count < ceiling) stale.push({ key, count, ceiling });
  }
  return { regressions: sortByKey(regressions), stale: sortByKey(stale) };
}

/**
 * Lowers each ceiling to its current count and drops entries the default
 * ceiling now covers. It never adds a key and never raises a ceiling.
 */
export function tightenCounts(current, baseline, defaultCeiling) {
  const next = new Map();
  for (const [key, ceiling] of baseline) {
    const count = Math.min(ceiling, current.get(key) ?? 0);
    if (count > defaultCeiling) next.set(key, count);
  }
  return next;
}

/** Keeps every key whose count exceeds the default ceiling. */
export function snapshotCounts(current, defaultCeiling) {
  return new Map([...current].filter(([, count]) => count > defaultCeiling));
}

/** Reads a baseline stored as a JSON array of flat objects; absent is empty. */
export function readEntries(path, fields, countField) {
  if (!existsSync(path)) return new Map();
  const entries = JSON.parse(readFileSync(path, 'utf8'));
  return new Map(
    entries.map((entry) => [
      keyOf(...fields.map((field) => entry[field])),
      entry[countField],
    ]),
  );
}

/** Writes a baseline as a key-sorted JSON array of flat objects. */
export function writeEntries(path, counts, fields, countField) {
  const entries = [...counts]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, count]) => {
      const values = fieldsOf(key);
      return Object.fromEntries([
        ...fields.map((field, index) => [field, values[index]]),
        [countField, count],
      ]);
    });
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(entries, null, 2)}\n`);
}

/**
 * Runs one gate in the mode `argv` selects and sets the exit code.
 *
 * `gate` supplies `name`, `script` and `baselinePath` (both repo-relative, for
 * messages), `defaultCeiling`, `exists()`, `load()`, `save(counts)`, and either
 * `describe(regression)` or `describeAll(regressions)` to render failures in
 * `[AGENT FIX]` form.
 */
export function runRatchet(gate, current, argv) {
  if (argv.includes('--init')) return initBaseline(gate, current);
  const baseline = gate.load();
  const { regressions, stale } = compareCounts(
    current,
    baseline,
    gate.defaultCeiling,
  );
  if (regressions.length > 0)
    return fail(gate, describeAll(gate, regressions), true);
  if (argv.includes('--tighten')) {
    gate.save(tightenCounts(current, baseline, gate.defaultCeiling));
    return say(
      `${gate.name}: tightened ${gate.baselinePath} (${stale.length} stale entries lowered or removed).`,
    );
  }
  if (stale.length > 0) return fail(gate, [staleProblem(gate, stale)]);
  return say(
    `${gate.name} passed: nothing above its ceiling; ${baseline.size} baselined entries left to burn down.`,
  );
}

/** Renders regressions one by one, or all at once when the gate prefers. */
function describeAll(gate, regressions) {
  return gate.describeAll
    ? [gate.describeAll(regressions)]
    : regressions.map(gate.describe);
}

/** Writes the first snapshot, refusing to replace an existing baseline. */
function initBaseline(gate, current) {
  if (gate.exists()) {
    return fail(gate, [
      `${gate.baselinePath} already exists. --init only creates a baseline; use --tighten to shrink it. A baseline is never regenerated to admit new violations.`,
    ]);
  }
  const snapshot = snapshotCounts(current, gate.defaultCeiling);
  gate.save(snapshot);
  return say(
    `${gate.name}: wrote ${gate.baselinePath} with ${snapshot.size} entries.`,
  );
}

/** Explains stale ceilings and the command that removes them. */
function staleProblem(gate, stale) {
  const lines = stale.map(
    ({ key, count, ceiling }) =>
      `  ${fieldsOf(key).join(' ')}: baseline ${ceiling}, now ${count}`,
  );
  return [
    `The baseline allows more than the code now has, so fixed debt could return unnoticed:`,
    ...lines,
    `Run \`node ${gate.script} --tighten\` and commit ${gate.baselinePath}.`,
  ].join('\n');
}

/** Prints the failures and marks the run failed. */
function fail(gate, problems, regressed = false) {
  const footer = regressed
    ? `\n\nFix the code. Do not edit ${gate.baselinePath} to admit new violations.`
    : '';
  process.stderr.write(
    `${gate.name} failed:\n\n${problems.join('\n\n')}${footer}\n`,
  );
  process.exitCode = 1;
}

/** Prints a one-line verdict. */
function say(line) {
  process.stdout.write(`${line}\n`);
}

/** Orders findings by key so output is stable across runs. */
function sortByKey(items) {
  return items.sort((left, right) => left.key.localeCompare(right.key));
}

/**
 * Builds a gate whose baseline is a JSON array of flat objects with the given
 * key `fields` and `countField`.
 */
export function entriesGate({ fields, countField, root, ...gate }) {
  const path = resolve(root, gate.baselinePath);
  return {
    ...gate,
    exists: () => existsSync(path),
    load: () => readEntries(path, fields, countField),
    save: (counts) => writeEntries(path, counts, fields, countField),
  };
}
