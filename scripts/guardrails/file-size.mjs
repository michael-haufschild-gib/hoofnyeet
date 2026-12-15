#!/usr/bin/env node
/**
 * Holds every authored source file to 350 code lines.
 *
 * Files that were already longer when the gate arrived are listed in
 * `.guardrails/file-size-allowlist.json` at their size then. They may shrink,
 * never grow, and the list must be tightened as they do.
 */

import {
  countCodeLines,
  listSourceFiles,
  parseSource,
} from './source-files.mjs';
import { entriesGate, keyOf, repoRootOf, runRatchet } from './ratchet.mjs';

const MAX_CODE_LINES = 350;

const argv = process.argv.slice(2);
const repoRoot = repoRootOf(argv);

const current = new Map(
  listSourceFiles(repoRoot).map((file) => [
    keyOf(file),
    countCodeLines(parseSource(repoRoot, file)),
  ]),
);

runRatchet(
  entriesGate({
    root: repoRoot,
    name: 'File size check',
    script: 'scripts/guardrails/file-size.mjs',
    baselinePath: '.guardrails/file-size-allowlist.json',
    fields: ['file'],
    countField: 'lines',
    defaultCeiling: MAX_CODE_LINES,
    describe: ({ key, count, ceiling }) =>
      `[AGENT FIX]: ${key} has ${count} code lines; the ceiling is ${ceiling}` +
      `${ceiling > MAX_CODE_LINES ? ` (allowlisted; new files get ${MAX_CODE_LINES})` : ''}. ` +
      'Split it along a responsibility boundary into sibling modules in the same feature folder ' +
      '(docs/lint-rules.md lists which folder owns what). Do not raise the ceiling.',
  }),
  current,
  argv,
);
