#!/usr/bin/env bash
# The single verification entry point. The pre-commit hook runs --diff and CI
# runs --all; both call this file, so local checks and CI cannot drift.
#
#   --diff  for changed files: format, type-check and strict ratchet (when
#           TypeScript inputs changed), lint, the AST, duplication, size,
#           export and architecture checks, doc references, and the unit tests
#           that import a changed module. The cheap checks run whole-tree.
#   --all   every gate, plus the rule tests, the full unit suite and the
#           production build
#
# Step output goes to .logs/verify-latest.log; the console gets one line per
# step and a PASS or FAIL footer. Set VERIFY_BASE=<ref> to diff against a ref.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."

MODE="${1:---all}"
if [[ "$MODE" != "--all" && "$MODE" != "--diff" ]]; then
  echo "usage: scripts/verify.sh [--all|--diff]" >&2
  exit 2
fi

LOG=.logs/verify-latest.log
BIN=node_modules/.bin
STEPS=0
mkdir -p .logs
: >"$LOG"

if [[ ! -x "$BIN/tsc" ]]; then
  printf 'FAIL: dependencies | log: %s\nRun pnpm install first.\n' "$LOG"
  exit 1
fi

# Runs one gate with its output in the log. On failure prints the tail of that
# output and the footer, then stops.
step() {
  local name="$1"
  shift
  local start
  start=$(($(wc -l <"$LOG") + 1))
  printf '=== %s: %s\n' "$name" "$*" >>"$LOG"
  STEPS=$((STEPS + 1))
  if "$@" >>"$LOG" 2>&1; then
    printf 'ok    %s\n' "$name"
    return
  fi
  printf 'FAIL  %s\n\n' "$name"
  tail -n +"$start" "$LOG" | tail -n 80
  printf '\nFAIL: %s | log: %s\n' "$name" "$LOG"
  exit 1
}

# Module boundaries; cycles that predate the rules are listed as known.
architecture() {
  "$BIN/depcruise" app lib components hooks tests scripts lint-rules \
    --config .dependency-cruiser.cjs --ignore-known .guardrails/depcruise-known-violations.json
}

# Files added, copied, modified or renamed relative to HEAD (or VERIFY_BASE),
# plus untracked files.
changed_files() {
  if [[ -n "${VERIFY_BASE:-}" ]]; then
    git diff --name-only --diff-filter=ACMR "$VERIFY_BASE...HEAD"
  elif git rev-parse -q --verify HEAD >/dev/null; then
    git diff --name-only --diff-filter=ACMR HEAD
    git ls-files --others --exclude-standard
  else
    git ls-files --cached --others --exclude-standard
  fi
}

# Changed files matching an extended regex, one per line; no match is not an error.
pick() {
  grep -E "$1" "$CHANGED_LIST" || [[ $? -eq 1 ]]
}

# Patterns for pick. Kept in variables: bash 3.2 cannot parse a parenthesised
# regex literal inside a process substitution.
FORMATTED='\.(ts|tsx|js|jsx|mjs|cjs|json|md|ya?ml|css)$'
TYPE_INPUTS='\.(ts|tsx)$|^tsconfig[^/]*\.json$|^package\.json$|^pnpm-lock\.yaml$'
TYPESCRIPT='\.(ts|tsx)$'
RULE_TOOLING='^(lint-rules|scripts/lint|scripts/guardrails)/'
AST_RULES='^(\.ast-grep/|sgconfig\.yml$)'

run_diff() {
  CHANGED_LIST=$(mktemp)
  trap 'rm -f "$CHANGED_LIST"' EXIT
  changed_files | sort -u >"$CHANGED_LIST"

  local format=() typed=() typescript=() tests=() file
  while IFS= read -r file; do
    if [[ "$file" != pnpm-lock.yaml ]]; then format+=("$file"); fi
  done < <(pick "$FORMATTED")
  while IFS= read -r file; do typed+=("$file"); done < <(pick "$TYPE_INPUTS")
  while IFS= read -r file; do typescript+=("$file"); done < <(pick "$TYPESCRIPT")

  if ((${#format[@]})); then step format "$BIN/oxfmt" --check "${format[@]}"; fi
  if ((${#typed[@]})); then
    step typecheck "$BIN/tsc" --noEmit
    step strict-ratchet node scripts/guardrails/tsc-ratchet.mjs
  fi
  # The whole-tree lint, as in --all: oxlint applies type-aware rules to .mjs
  # files differently when they are passed one by one.
  step lint pnpm -s lint
  if [[ -n "$(pick "$RULE_TOOLING")" ]]; then
    step lint-rule-tests node --test lint-rules/*.test.js
  fi
  if [[ -n "$(pick "$AST_RULES")" ]]; then
    step ast-grep-rule-tests "$BIN/ast-grep" test --skip-snapshot-tests
  fi
  step ast-grep-ratchet node scripts/guardrails/ast-grep-ratchet.mjs
  step duplication node scripts/guardrails/duplication.mjs
  step file-size node scripts/guardrails/file-size.mjs
  step unique-exports node scripts/guardrails/unique-exports.mjs
  step architecture architecture
  step doc-refs node scripts/check-doc-refs.mjs
  if ((${#typescript[@]})); then
    while IFS= read -r file; do tests+=("$file"); done < <(node scripts/guardrails/affected-tests.mjs "${typescript[@]}")
  fi
  if ((${#tests[@]})); then step unit-tests "$BIN/tsx" --test "${tests[@]}"; fi
}

run_all() {
  step format "$BIN/oxfmt" --check
  step typecheck "$BIN/tsc" --noEmit
  step strict-ratchet node scripts/guardrails/tsc-ratchet.mjs
  step lint pnpm -s lint
  step lint-rule-tests pnpm -s lint:rules
  step ast-grep-rule-tests "$BIN/ast-grep" test --skip-snapshot-tests
  step ast-grep-ratchet node scripts/guardrails/ast-grep-ratchet.mjs
  step duplication node scripts/guardrails/duplication.mjs
  step file-size node scripts/guardrails/file-size.mjs
  step unique-exports node scripts/guardrails/unique-exports.mjs
  step architecture architecture
  step doc-refs node scripts/check-doc-refs.mjs
  step unit-tests pnpm -s test
  step build pnpm -s build
}

if [[ "$MODE" == "--diff" ]]; then run_diff; else run_all; fi

printf '\nPASS: verify %s (%d steps) | log: %s\n' "$MODE" "$STEPS" "$LOG"
