// Shared three-octave fire turbulence adapted from the authorized Slot effect.
/** Full-precision lattice hash shared by combustion and rocket exhaust. */
export const FIRE_HASH = `
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
`;

/** Three octaves of value noise using the program's selected lattice hash. */
export const FIRE_NOISE = `
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float n = 0.0, a = 0.56;
  for (int i = 0; i < 3; i++) {
    n += a * noise(p);
    p = p * 2.7 + vec2(3.1, 8.7);
    a *= 0.47;
  }
  return n;
}
`;
