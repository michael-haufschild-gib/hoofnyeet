#!/usr/bin/env node
/**
 * Guards the wiring of the guardrails themselves.
 *
 * Every gate is only as strong as the path that runs it. This fails when the
 * pre-commit hook or CI stops calling `scripts/verify.sh`, when that script
 * drops a step or gains a flag that rewrites a baseline, when a compiler flag
 * is switched off, when an ast-grep rule loses its error severity or its
 * tests, or when the package release cooldown is shortened.
 * `pnpm lint` runs it, and `scripts/lint/lint-config-integrity.mjs` checks
 * that it stays in `pnpm lint`.
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { repoRootOf } from './ratchet.mjs';

/** Commands `scripts/verify.sh` must run; each names its gate. */
const REQUIRED_VERIFY_STEPS = [
  'oxfmt',
  'tsc',
  'scripts/guardrails/tsc-ratchet.mjs',
  'pnpm -s lint',
  'pnpm -s lint:rules',
  'node --test lint-rules/*.test.js',
  'test --skip-snapshot-tests',
  'scripts/guardrails/ast-grep-ratchet.mjs',
  'scripts/guardrails/duplication.mjs',
  'scripts/guardrails/file-size.mjs',
  'scripts/guardrails/unique-exports.mjs',
  'depcruise',
  'scripts/check-doc-refs.mjs',
  'scripts/guardrails/affected-tests.mjs',
  'pnpm -s test',
  'pnpm -s build',
];

/** Flags that rewrite a baseline or aim a check elsewhere; none belongs in a gate run. */
const FORBIDDEN_VERIFY_FLAGS = [
  '--root',
  '--init',
  '--tighten',
  '--update-baseline',
];

const REQUIRED_COMPILER_FLAGS = {
  'tsconfig.json': [
    'strict',
    'noImplicitOverride',
    'noImplicitReturns',
    'noFallthroughCasesInSwitch',
    'noUnusedParameters',
  ],
  'tsconfig.strict.json': ['noUncheckedIndexedAccess', 'erasableSyntaxOnly'],
};

/** Shortest accepted package release cooldown, in minutes (7 days). */
const MIN_RELEASE_AGE = 7 * 24 * 60;

const repoRoot = repoRootOf(process.argv.slice(2));

const problems = [
  ...checkEntryPoints(),
  ...checkVerifyScript(),
  ...checkCompilerFlags(),
  ...checkAstGrepRules(),
  ...checkDependencyRules(),
  ...checkReleaseCooldown(),
];

if (problems.length > 0) {
  process.stderr.write(
    `Guardrail wiring check failed (${problems.length}):\n\n${problems.map((line) => `- ${line}`).join('\n')}\n\n` +
      'Restore the wiring. Each gate catches defects only while something runs it.\n',
  );
  process.exitCode = 1;
} else {
  process.stdout.write(
    'Guardrail wiring check passed: hook and CI run scripts/verify.sh with every step, compiler flags and rule severities intact.\n',
  );
}

/** Reads a repository file, or null when it is absent. */
function read(path) {
  const full = join(repoRoot, path);
  return existsSync(full) ? readFileSync(full, 'utf8') : null;
}

/** Reports `[AGENT FIX]` text for a file that must contain `needle`. */
function requireText(path, needle, why) {
  const text = read(path);
  if (text?.includes(needle)) return [];
  return [`[AGENT FIX]: ${path} must contain \`${needle}\`: ${why}`];
}

/** The hook, CI and the package scripts must all route through verify.sh. */
function checkEntryPoints() {
  const scripts = JSON.parse(read('package.json') ?? '{}').scripts ?? {};
  const problems = [
    ...requireText(
      '.githooks/pre-commit',
      'scripts/verify.sh --diff',
      'the pre-commit hook runs the fast gate.',
    ),
    ...requireText(
      '.github/workflows/ci.yml',
      'scripts/verify.sh --all',
      'CI runs the full gate, which is what catches --no-verify commits.',
    ),
  ];
  if (!scripts.prepare?.includes('core.hooksPath .githooks')) {
    problems.push(
      '[AGENT FIX]: package.json `prepare` must run `git config core.hooksPath .githooks` so every install activates the pre-commit hook.',
    );
  }
  if (scripts.verify !== 'scripts/verify.sh --all') {
    problems.push(
      '[AGENT FIX]: package.json `verify` must be exactly `scripts/verify.sh --all`, the command CI runs.',
    );
  }
  return problems;
}

/** verify.sh keeps every step and never rewrites a baseline. */
function checkVerifyScript() {
  const text = read('scripts/verify.sh');
  if (text === null)
    return [
      '[AGENT FIX]: scripts/verify.sh is missing; restore it from git history.',
    ];
  const problems = REQUIRED_VERIFY_STEPS.filter(
    (step) => !text.includes(step),
  ).map(
    (step) =>
      `[AGENT FIX]: scripts/verify.sh no longer runs \`${step}\`; restore the step.`,
  );
  for (const flag of FORBIDDEN_VERIFY_FLAGS.filter((flag) =>
    text.includes(flag),
  )) {
    problems.push(
      `[AGENT FIX]: scripts/verify.sh passes \`${flag}\`, which rewrites a baseline or points a check elsewhere. Remove it; tighten baselines by hand and commit them.`,
    );
  }
  if (!text.includes('set -euo pipefail')) {
    problems.push(
      '[AGENT FIX]: scripts/verify.sh must run under `set -euo pipefail` so a failing command cannot be skipped.',
    );
  }
  return problems;
}

/** Strictness flags stay on in both TypeScript configs. */
function checkCompilerFlags() {
  return Object.entries(REQUIRED_COMPILER_FLAGS).flatMap(([path, flags]) => {
    const options = JSON.parse(read(path) ?? '{}').compilerOptions ?? {};
    return flags
      .filter((flag) => options[flag] !== true)
      .map(
        (flag) =>
          `[AGENT FIX]: ${path} must set \`"${flag}": true\`. Fix the code the flag reports instead of turning it off.`,
      );
  });
}

/** Each ast-grep rule fails the build and has its own fixture tests. */
function checkAstGrepRules() {
  const directory = join(repoRoot, '.ast-grep', 'rules');
  if (!existsSync(directory))
    return [
      '[AGENT FIX]: .ast-grep/rules is missing; restore it from git history.',
    ];
  return readdirSync(directory)
    .filter((name) => name.endsWith('.yml'))
    .flatMap((name) => {
      const text = readFileSync(join(directory, name), 'utf8');
      const id = /^id:\s*(\S+)/m.exec(text)?.[1] ?? name;
      const problems = [];
      if (!/^severity:\s*error\s*$/m.test(text))
        problems.push(
          `[AGENT FIX]: .ast-grep/rules/${name} must keep \`severity: error\`.`,
        );
      if (!text.includes('[AGENT FIX]:'))
        problems.push(
          `[AGENT FIX]: .ast-grep/rules/${name} needs a message starting \`[AGENT FIX]:\` that names the replacement.`,
        );
      if (read(`.ast-grep/rule-tests/${id}-test.yml`) === null)
        problems.push(
          `[AGENT FIX]: rule \`${id}\` has no .ast-grep/rule-tests/${id}-test.yml with valid and invalid cases.`,
        );
      return problems;
    });
}

/** Every dependency-cruiser rule is an error with a remediation message. */
function checkDependencyRules() {
  const path = join(repoRoot, '.dependency-cruiser.cjs');
  if (!existsSync(path))
    return [
      '[AGENT FIX]: .dependency-cruiser.cjs is missing; restore it from git history.',
    ];
  const config = createRequire(import.meta.url)(path);
  return (config.forbidden ?? [])
    .filter(
      (rule) =>
        rule.severity !== 'error' || !rule.comment?.startsWith('[AGENT FIX]:'),
    )
    .map(
      (rule) =>
        `[AGENT FIX]: .dependency-cruiser.cjs rule \`${rule.name}\` must have severity "error" and a comment starting \`[AGENT FIX]:\`.`,
    );
}

/** pnpm keeps refusing package versions younger than the cooldown. */
function checkReleaseCooldown() {
  const minutes = Number(
    /^minimumReleaseAge:\s*(\d+)/m.exec(
      read('pnpm-workspace.yaml') ?? '',
    )?.[1] ?? 0,
  );
  if (minutes >= MIN_RELEASE_AGE) return [];
  return [
    `[AGENT FIX]: pnpm-workspace.yaml must keep \`minimumReleaseAge\` at ${MIN_RELEASE_AGE} minutes (7 days) or more. Wait for the release to age instead of shortening the cooldown.`,
  ];
}
