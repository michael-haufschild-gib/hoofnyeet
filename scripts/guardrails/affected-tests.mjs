#!/usr/bin/env node
/**
 * Prints the unit test files that import any of the given files, directly or
 * transitively, one per line. `scripts/verify.sh --diff` runs just these.
 */

import { cruise } from 'dependency-cruiser';
import { repoRootOf } from './ratchet.mjs';

const UNIT_TEST = /^tests\/[^/]+\.test\.ts$/;

const changed = process.argv
  .slice(2)
  .filter((file) => /\.(ts|tsx)$/.test(file));
const direct = changed.filter((file) => UNIT_TEST.test(file));
const sources = changed.filter((file) => !UNIT_TEST.test(file));

const reaching = sources.length === 0 ? [] : await testsReaching(sources);
process.stdout.write(
  [...new Set([...direct, ...reaching])]
    .sort((left, right) => left.localeCompare(right))
    .map((file) => `${file}\n`)
    .join(''),
);

/** Unit tests whose import graph reaches one of `files`. */
async function testsReaching(files) {
  const pattern = files.map((file) => `^${escapeRegExp(file)}$`).join('|');
  const result = await cruise(['tests'], {
    baseDir: repoRootOf([]),
    reaches: pattern,
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
  });
  return result.output.modules
    .map((module) => module.source)
    .filter((source) => UNIT_TEST.test(source));
}

/** Escapes a path for use inside a regular expression. */
function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
