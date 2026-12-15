/** Folds any real number into the closed 0..1 range. */
export const clamp = (n: number) => Math.max(0, Math.min(1, n));

/** Smoothstep over 0..1, so a beat opens and closes without a linear edge. */
export const ease = (n: number) => {
  const t = clamp(n);
  return t * t * (3 - 2 * t);
};
