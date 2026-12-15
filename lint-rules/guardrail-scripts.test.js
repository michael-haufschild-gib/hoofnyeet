/**
 * Tests for the guardrail ratchets in scripts/guardrails/ and the doc-reference
 * check in scripts/check-doc-refs.mjs.
 *
 * A ratchet only matters when it fails, so these pin that each one rejects a
 * new violation, tolerates recorded debt, demands tightening once debt is
 * paid, and that neither --tighten nor --init can admit a new violation.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  compareCounts,
  snapshotCounts,
  tightenCounts,
} from '../scripts/guardrails/ratchet.mjs';
import { cruise } from 'dependency-cruiser';
import { runScript, withTempDirectory } from './test-support.js';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const fileSizeScript = join(repoRoot, 'scripts', 'guardrails', 'file-size.mjs');
const docRefsScript = join(repoRoot, 'scripts', 'check-doc-refs.mjs');
const wiringScript = join(
  repoRoot,
  'scripts',
  'guardrails',
  'check-wiring.mjs',
);
const ALLOWLIST = '.guardrails/file-size-allowlist.json';

/** Writes a file below the fixture root, creating its folders. */
function put(directory, path, text) {
  mkdirSync(dirname(join(directory, path)), { recursive: true });
  writeFileSync(join(directory, path), text);
}

/** Source text with `count` code lines, each its own declaration. */
function codeLines(count) {
  return Array.from(
    { length: count },
    (_, index) => `export const v${index} = ${index};\n`,
  ).join('');
}

/** Runs the file-size gate against a fixture root. */
function checkSize(directory, ...flags) {
  return runScript(fileSizeScript, ['--root', directory, ...flags]);
}

void test('a count above its ceiling is a regression while a count equal to it passes', () => {
  const baseline = new Map([['rule\ta.ts', 2]]);
  const current = new Map([
    ['rule\ta.ts', 2],
    ['rule\tb.ts', 1],
  ]);
  const { regressions, stale } = compareCounts(current, baseline, 0);
  assert.deepEqual(regressions, [{ key: 'rule\tb.ts', count: 1, ceiling: 0 }]);
  assert.deepEqual(stale, []);
});

void test('a baselined count that dropped or vanished is reported stale so the baseline must shrink', () => {
  const baseline = new Map([
    ['a.ts', 5],
    ['gone.ts', 3],
  ]);
  const { stale } = compareCounts(new Map([['a.ts', 4]]), baseline, 0);
  assert.deepEqual(stale, [
    { key: 'a.ts', count: 4, ceiling: 5 },
    { key: 'gone.ts', count: 0, ceiling: 3 },
  ]);
});

void test('tightening lowers ceilings and drops paid-off keys but never adds a key or raises a ceiling', () => {
  const baseline = new Map([
    ['a.ts', 400],
    ['b.ts', 380],
    ['c.ts', 360],
  ]);
  const current = new Map([
    ['a.ts', 390],
    ['b.ts', 340],
    ['c.ts', 999],
    ['new.ts', 500],
  ]);
  assert.deepEqual(
    [...tightenCounts(current, baseline, 350)],
    [
      ['a.ts', 390],
      ['c.ts', 360],
    ],
  );
});

void test('the first snapshot records only the keys whose count exceeds the default ceiling', () => {
  const current = new Map([
    ['small.ts', 350],
    ['large.ts', 351],
  ]);
  assert.deepEqual([...snapshotCounts(current, 350)], [['large.ts', 351]]);
});

void test('a new file over 350 code lines fails and the message tells the agent to split it', () => {
  withTempDirectory((directory) => {
    put(directory, 'lib/big.ts', codeLines(351));
    const result = checkSize(directory);
    assert.equal(result.code, 1);
    assert.match(
      result.output,
      /\[AGENT FIX\]: lib\/big\.ts has 351 code lines; the ceiling is 350\./,
    );
    assert.match(result.output, /Split it along a responsibility boundary/);
  });
});

void test('comments, TSDoc and blank lines do not count toward the code-line limit of a file', () => {
  withTempDirectory((directory) => {
    const documentation =
      '/**\n * Explains the module.\n */\n// note\n\n'.repeat(40);
    put(directory, 'lib/documented.ts', documentation + codeLines(350));
    assert.equal(checkSize(directory).code, 0);
  });
});

void test('an allowlisted file may not grow past its recorded size, not even by one line', () => {
  withTempDirectory((directory) => {
    put(
      directory,
      ALLOWLIST,
      JSON.stringify([{ file: 'lib/big.ts', lines: 360 }]),
    );
    put(directory, 'lib/big.ts', codeLines(361));
    const result = checkSize(directory);
    assert.equal(result.code, 1);
    assert.match(
      result.output,
      /has 361 code lines; the ceiling is 360 \(allowlisted/,
    );
  });
});

void test('a file that shrank below its allowlisted size fails until --tighten lowers the ceiling', () => {
  withTempDirectory((directory) => {
    put(
      directory,
      ALLOWLIST,
      JSON.stringify([{ file: 'lib/big.ts', lines: 360 }]),
    );
    put(directory, 'lib/big.ts', codeLines(355));
    const stale = checkSize(directory);
    assert.equal(stale.code, 1);
    assert.match(stale.output, /lib\/big\.ts: baseline 360, now 355/);
    assert.match(stale.output, /--tighten/);
    assert.equal(checkSize(directory, '--tighten').code, 0);
    assert.deepEqual(
      JSON.parse(readFileSync(join(directory, ALLOWLIST), 'utf8')),
      [{ file: 'lib/big.ts', lines: 355 }],
    );
    assert.equal(checkSize(directory).code, 0);
  });
});

void test('tighten refuses to run while a file exceeds its ceiling, so it cannot absorb growth', () => {
  withTempDirectory((directory) => {
    put(
      directory,
      ALLOWLIST,
      JSON.stringify([{ file: 'lib/big.ts', lines: 360 }]),
    );
    put(directory, 'lib/big.ts', codeLines(370));
    assert.equal(checkSize(directory, '--tighten').code, 1);
    assert.match(
      readFileSync(join(directory, ALLOWLIST), 'utf8'),
      /"lines":360/,
    );
  });
});

void test('init refuses to overwrite an existing baseline so a snapshot cannot re-admit violations', () => {
  withTempDirectory((directory) => {
    put(directory, ALLOWLIST, '[]');
    put(directory, 'lib/big.ts', codeLines(400));
    const result = checkSize(directory, '--init');
    assert.equal(result.code, 1);
    assert.match(
      result.output,
      /already exists\. --init only creates a baseline/,
    );
    assert.equal(readFileSync(join(directory, ALLOWLIST), 'utf8'), '[]');
  });
});

void test('a backticked path to a missing file in agent docs fails and names the document line', () => {
  withTempDirectory((directory) => {
    put(directory, 'lib/kept.ts', '');
    put(directory, 'AGENTS.md', 'Read `lib/kept.ts`.\nThen `lib/gone.ts`.\n');
    const result = runScript(docRefsScript, ['--root', directory]);
    assert.equal(result.code, 1);
    assert.match(
      result.output,
      /\[AGENT FIX\]: AGENTS\.md:2 references `lib\/gone\.ts`, which does not exist/,
    );
    assert.equal(/AGENTS\.md:1/.test(result.output), false);
  });
});

void test('rule ids, commands and gitignored build output in backticks are not taken for paths', () => {
  withTempDirectory((directory) => {
    put(directory, 'lib/kept.ts', '');
    put(directory, '.gitignore', '/dist/\n');
    put(directory, 'dist/.keep', '');
    put(
      directory,
      'AGENTS.md',
      '`hoof/require-tsdoc`, `pnpm lint`, `dist/index.html`, `lib/*.ts`\n',
    );
    assert.equal(runScript(docRefsScript, ['--root', directory]).code, 0);
  });
});

void test('a primitives anchor in a rule message must name a registered primitive', () => {
  withTempDirectory((directory) => {
    put(directory, 'primitives.yaml', 'primitives:\n  - name: seeded-random\n');
    put(
      directory,
      '.ast-grep/rules/a.yml',
      'message: see primitives.yaml#seeded-random\n',
    );
    put(
      directory,
      '.ast-grep/rules/b.yml',
      'message: see primitives.yaml#missing\n',
    );
    const result = runScript(docRefsScript, ['--root', directory]);
    assert.equal(result.code, 1);
    assert.match(
      result.output,
      /b\.yml:1 references `primitives\.yaml#missing`, but no primitive has that name/,
    );
    assert.equal(/a\.yml/.test(result.output), false);
  });
});

/** Copies the repository's real wiring into a fixture root. */
function copyWiring(directory) {
  for (const path of [
    'package.json',
    'pnpm-workspace.yaml',
    'tsconfig.json',
    'tsconfig.strict.json',
    '.dependency-cruiser.cjs',
    '.githooks',
    '.github/workflows',
    '.ast-grep',
    'scripts/verify.sh',
  ]) {
    cpSync(join(repoRoot, path), join(directory, path), { recursive: true });
  }
}

/** Rewrites one copied file through `change`. */
function rewrite(directory, path, change) {
  const full = join(directory, path);
  writeFileSync(full, change(readFileSync(full, 'utf8')));
}

void test('the shipped hook, CI workflow, verify script and compiler flags pass the wiring check', () => {
  withTempDirectory((directory) => {
    copyWiring(directory);
    const result = runScript(wiringScript, ['--root', directory]);
    assert.equal(result.code, 0, result.output);
  });
});

void test('dropping a verify step, adding a baseline-rewriting flag or unhooking CI fails the wiring check', () => {
  withTempDirectory((directory) => {
    copyWiring(directory);
    rewrite(directory, 'scripts/verify.sh', (text) =>
      text
        .replaceAll(
          'step duplication node scripts/guardrails/duplication.mjs',
          'true',
        )
        .replace('file-size.mjs\n', 'file-size.mjs --tighten\n'),
    );
    rewrite(directory, '.github/workflows/ci.yml', (text) =>
      text.replace('scripts/verify.sh --all', 'pnpm test'),
    );
    const result = runScript(wiringScript, ['--root', directory]);
    assert.equal(result.code, 1);
    assert.match(
      result.output,
      /no longer runs `scripts\/guardrails\/duplication\.mjs`/,
    );
    assert.match(result.output, /passes `--tighten`/);
    assert.match(
      result.output,
      /ci\.yml must contain `scripts\/verify\.sh --all`/,
    );
  });
});

void test('switching off a strict compiler flag or shortening the release cooldown fails the wiring check', () => {
  withTempDirectory((directory) => {
    copyWiring(directory);
    rewrite(directory, 'tsconfig.strict.json', (text) =>
      text.replace('"erasableSyntaxOnly": true', '"erasableSyntaxOnly": false'),
    );
    rewrite(directory, 'pnpm-workspace.yaml', (text) =>
      text.replace(/minimumReleaseAge: \d+/, 'minimumReleaseAge: 60'),
    );
    const result = runScript(wiringScript, ['--root', directory]);
    assert.equal(result.code, 1);
    assert.match(
      result.output,
      /tsconfig\.strict\.json must set `"erasableSyntaxOnly": true`/,
    );
    assert.match(result.output, /minimumReleaseAge` at 10080 minutes/);
  });
});

/** Cruises one real module under a single boundary rule re-aimed at it. */
async function ruleNamesFiredBy(ruleName, source) {
  const { forbidden, options } = createRequire(import.meta.url)(
    join(repoRoot, '.dependency-cruiser.cjs'),
  );
  const rule = forbidden.find((candidate) => candidate.name === ruleName);
  const { tsConfig: _unused, ...cruiseOptions } = options;
  const result = await cruise([source], {
    ...cruiseOptions,
    baseDir: repoRoot,
    validate: true,
    ruleSet: {
      forbidden: [
        { ...rule, from: { path: `^${source.replaceAll('.', '\\.')}$` } },
      ],
    },
  });
  return [
    ...new Set(
      result.output.summary.violations.map((violation) => violation.rule.name),
    ),
  ];
}

void test('the package boundary rules match pnpm install paths, so pixi or react imports are caught', async () => {
  assert.deepEqual(
    await ruleNamesFiredBy('headless-simulation', 'lib/game/renderer.ts'),
    ['headless-simulation'],
  );
  assert.deepEqual(
    await ruleNamesFiredBy('lib-is-framework-free', 'hooks/use-mobile.ts'),
    ['lib-is-framework-free'],
  );
});
