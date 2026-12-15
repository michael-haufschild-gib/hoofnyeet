#!/usr/bin/env node
/**
 * Fails when jscpd finds a duplicated block that `.guardrails/jscpd-baseline.json`
 * does not already list. Detection settings live in `.jscpd.json`.
 *
 * jscpd fingerprints a clone by its content, so moving legacy code does not
 * fail the check, and the shared ratchet makes the baseline shrink as clones
 * are removed. The baseline keeps jscpd's own format so jscpd can read it.
 */

import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { repoRootOf, runRatchet } from './ratchet.mjs';

const BASELINE = '.guardrails/jscpd-baseline.json';

const argv = process.argv.slice(2);
const repoRoot = repoRootOf(argv);
const baselinePath = resolve(repoRoot, BASELINE);
const work = mkdtempSync(join(tmpdir(), 'hoof-jscpd-'));

try {
  runRatchet(
    {
      name: 'Duplication check',
      script: 'scripts/guardrails/duplication.mjs',
      baselinePath: BASELINE,
      defaultCeiling: 0,
      exists: () => existsSync(baselinePath),
      load: () => readFingerprints(baselinePath),
      save: writeFingerprints,
      describeAll: describeNewClones,
    },
    currentFingerprints(),
    argv,
  );
} finally {
  rmSync(work, { recursive: true, force: true });
}

/** Runs jscpd with the repository's `.jscpd.json` plus `extra` arguments. */
function jscpd(extra) {
  const result = spawnSync(
    join(repoRoot, 'node_modules', '.bin', 'jscpd'),
    ['--silent', ...extra],
    { cwd: repoRoot, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  if (result.error || result.status !== 0) {
    throw new Error(
      `jscpd did not run, so duplication was not checked: ${result.error?.message ?? result.stderr}`,
    );
  }
}

/** Fingerprints of every clone in the tree as it is now. */
function currentFingerprints() {
  const snapshot = join(work, 'current.json');
  jscpd(['--baseline', snapshot, '--update-baseline']);
  return readFingerprints(snapshot);
}

/** Reads a jscpd baseline into a fingerprint-to-count map; absent is empty. */
function readFingerprints(path) {
  if (!existsSync(path)) return new Map();
  return new Map(
    Object.entries(JSON.parse(readFileSync(path, 'utf8')).fingerprints ?? {}),
  );
}

/** Writes fingerprints back in jscpd's baseline format, sorted for stable diffs. */
function writeFingerprints(counts) {
  const fingerprints = Object.fromEntries(
    [...counts].sort(([left], [right]) => left.localeCompare(right)),
  );
  mkdirSync(dirname(baselinePath), { recursive: true });
  writeFileSync(
    baselinePath,
    `${JSON.stringify({ version: 1, fingerprints }, null, 2)}\n`,
  );
}

/** Lists the clones jscpd marks new against the committed baseline. */
function describeNewClones() {
  jscpd(['--baseline', baselinePath, '--reporters', 'json', '--output', work]);
  const report = JSON.parse(
    readFileSync(join(work, 'jscpd-report.json'), 'utf8'),
  );
  const fresh = report.duplicates.filter((clone) => clone.isNew);
  return [
    `[AGENT FIX]: ${fresh.length} new duplicated block(s). Extract the shared logic into one function in the module that owns it (check primitives.yaml first) and call it from both places (see .repo-policies/reuse-existing-primitives.md).`,
    ...fresh.map(
      (clone) =>
        `  ${clone.firstFile.name}:${clone.firstFile.start}-${clone.firstFile.end} == ` +
        `${clone.secondFile.name}:${clone.secondFile.start}-${clone.secondFile.end} (${clone.lines} lines)`,
    ),
  ].join('\n');
}
