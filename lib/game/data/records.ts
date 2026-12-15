/** A keyed record from an untrusted checkpoint or incident. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A real number which survives both JSON and structured cloning. */
export function finiteValue(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}
