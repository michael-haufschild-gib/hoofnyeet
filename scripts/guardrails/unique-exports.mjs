#!/usr/bin/env node
/**
 * Keeps exported function names unique across app/ and lib/.
 *
 * Two exports with one name make auto-import pick at random and let a caller
 * bind the wrong implementation without a type error. Names that were already
 * duplicated are listed in `.guardrails/duplicate-export-names.json`.
 */

import ts from 'typescript';
import { listSourceFiles, parseSource } from './source-files.mjs';
import { entriesGate, keyOf, repoRootOf, runRatchet } from './ratchet.mjs';

const argv = process.argv.slice(2);
const repoRoot = repoRootOf(argv);

const owners = new Map();
for (const file of listSourceFiles(repoRoot, ['app', 'lib'])) {
  for (const name of exportedFunctionNames(parseSource(repoRoot, file))) {
    owners.set(name, [...(owners.get(name) ?? []), file]);
  }
}

runRatchet(
  entriesGate({
    root: repoRoot,
    name: 'Unique export check',
    script: 'scripts/guardrails/unique-exports.mjs',
    baselinePath: '.guardrails/duplicate-export-names.json',
    fields: ['name'],
    countField: 'files',
    defaultCeiling: 1,
    describe: ({ key, count }) =>
      `[AGENT FIX]: exported function \`${key}\` is defined in ${count} modules (${owners.get(key).join(', ')}). ` +
      'Reuse the existing export (check primitives.yaml), or give the new function a name that says how it differs.',
  }),
  new Map([...owners].map(([name, files]) => [keyOf(name), files.length])),
  argv,
);

/** Names of exported function declarations and exported function-valued consts. */
function exportedFunctionNames(sourceFile) {
  const names = [];
  for (const statement of sourceFile.statements) {
    if (!isExported(statement)) continue;
    if (ts.isFunctionDeclaration(statement) && statement.name)
      names.push(statement.name.text);
    if (ts.isVariableStatement(statement))
      names.push(...functionConstNames(statement));
  }
  return names;
}

/** Names bound to arrow functions or function expressions in one statement. */
function functionConstNames(statement) {
  return statement.declarationList.declarations
    .filter(
      (declaration) =>
        ts.isIdentifier(declaration.name) &&
        declaration.initializer &&
        (ts.isArrowFunction(declaration.initializer) ||
          ts.isFunctionExpression(declaration.initializer)),
    )
    .map((declaration) => declaration.name.text);
}

/** True when the statement carries an `export` modifier. */
function isExported(statement) {
  return (
    (ts.getCombinedModifierFlags(statement) & ts.ModifierFlags.Export) !== 0
  );
}
