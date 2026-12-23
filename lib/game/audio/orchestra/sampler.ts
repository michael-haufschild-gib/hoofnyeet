const cache = new Map<string, Float32Array>();

/** Expand a signed logarithmic take once. All twelve together occupy
 * under 145 KiB, and no other instrument is expanded when a course starts. */
export function unpackTake(encoded: string) {
  const known = cache.get(encoded);
  if (known) return known;
  const bytes = atob(encoded);
  const samples = new Float32Array(bytes.length);
  for (let i = 0; i < samples.length; i++) {
    const t = (bytes.charCodeAt(i) - 128) / 127;
    samples[i] = (Math.sign(t) * Math.expm1(Math.abs(t) * Math.log(256))) / 255;
  }
  cache.set(encoded, samples);
  return samples;
}

/** Fractional sample position at the natural or a transposed pitch.
 * Sustaining notes wrap back to their crossfaded section. */
export function soundAt(source: Float32Array, at: number, loop = 0) {
  const left = Math.floor(at);
  const a = source[left] ?? 0;
  const b = source[left + 1] ?? source[source.length - loop] ?? 0;
  return a + (at - left) * (b - a);
}
