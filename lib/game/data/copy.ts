/**
 * Copies the arrays and plain records used for checkpoints and footage.
 * Older WebKit can lack structuredClone. Preserve undefined fields, numeric
 * precision and repeated references in that case as well.
 */
export function copyData<T>(value: T): T {
  return typeof structuredClone === 'function'
    ? structuredClone(value)
    : visit(value, new Map());
}

function visit<T>(value: T, seen: Map<object, object>): T;
function visit(value: unknown, seen: Map<object, object>): unknown {
  if (typeof value !== 'object' || value === null) return value;
  const prior = seen.get(value);
  if (prior) return prior;
  if (Array.isArray(value)) {
    const entries: unknown[] = [];
    seen.set(value, entries);
    for (const item of value) entries.push(visit(item, seen));
    return entries;
  }
  const out: Record<string, unknown> = {};
  seen.set(value, out);
  for (const [key, item] of Object.entries(value)) {
    if (key === '__proto__') continue;
    out[key] = visit(item, seen);
  }
  return out;
}
