/**
 * Source discovery and code-line counting shared by the guardrail scripts.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import ts from 'typescript';

/** Authored trees the guardrails scan. */
export const SOURCE_ROOTS = ['app', 'lib', 'tests', 'scripts', 'lint-rules'];

const SOURCE_EXTENSIONS = new Map([
  ['.ts', ts.ScriptKind.TS],
  ['.tsx', ts.ScriptKind.TSX],
  ['.js', ts.ScriptKind.JS],
  ['.jsx', ts.ScriptKind.JSX],
  ['.mjs', ts.ScriptKind.JS],
  ['.cjs', ts.ScriptKind.JS],
]);

const IGNORED_DIRECTORIES = new Set([
  '.git',
  'coverage',
  'dist',
  'logs',
  'node_modules',
  'output',
]);

/** Lists source files under `roots` as sorted repo-relative paths. */
export function listSourceFiles(repoRoot, roots = SOURCE_ROOTS) {
  const files = [];
  for (const root of roots) {
    for (const full of walk(join(repoRoot, root))) {
      files.push(relative(repoRoot, full).split('\\').join('/'));
    }
  }
  return files.sort((left, right) => left.localeCompare(right));
}

/** Parses a file with the TypeScript parser, choosing JSX by extension. */
export function parseSource(repoRoot, file) {
  const text = readFileSync(join(repoRoot, file), 'utf8');
  const kind = SOURCE_EXTENSIONS.get(extname(file)) ?? ts.ScriptKind.TS;
  return ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind);
}

/**
 * Counts lines that carry at least one token. Blank lines, comments and TSDoc
 * do not count, so documenting a file never pushes it over a size limit.
 */
export function countCodeLines(sourceFile) {
  const lines = new Set();
  const visit = (node) => {
    if (isTrivia(node, sourceFile)) return;
    const children = node.getChildren(sourceFile);
    if (children.length > 0) return children.forEach(visit);
    const first = lineOf(sourceFile, node.getStart(sourceFile));
    const last = lineOf(
      sourceFile,
      Math.max(node.getStart(sourceFile), node.end - 1),
    );
    for (let line = first; line <= last; line += 1) lines.add(line);
  };
  visit(sourceFile);
  return lines.size;
}

/** True for nodes that occupy lines without being code. */
function isTrivia(node, sourceFile) {
  if (node.kind === ts.SyntaxKind.EndOfFileToken) return true;
  if (
    node.kind >= ts.SyntaxKind.FirstJSDocNode &&
    node.kind <= ts.SyntaxKind.LastJSDocNode
  )
    return true;
  return (
    node.kind === ts.SyntaxKind.JsxText &&
    node.getText(sourceFile).trim() === ''
  );
}

/** Zero-based line of a character offset. */
function lineOf(sourceFile, position) {
  return sourceFile.getLineAndCharacterOfPosition(position).line;
}

/** Yields every source file below a directory; a missing directory yields none. */
function* walk(directory) {
  let entries;
  try {
    entries = readdirSync(directory, { withFileTypes: true });
  } catch (error) {
    if (error.code === 'ENOENT') return;
    throw error;
  }
  for (const entry of entries) {
    const full = join(directory, entry.name);
    if (entry.isDirectory() && !IGNORED_DIRECTORIES.has(entry.name))
      yield* walk(full);
    else if (entry.isFile() && SOURCE_EXTENSIONS.has(extname(entry.name)))
      yield full;
  }
}
