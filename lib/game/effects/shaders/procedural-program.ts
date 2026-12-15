import { getMaxFragmentPrecision } from 'pixi.js';

// Keep the inputs to fract small. Large multipliers overflow mediump or
// round to whole numbers, leaving flames, pollen and sparks with no noise.
const MEDIUM_HASH = `
float hash(vec2 p) {
  vec2 q = fract(p * vec2(0.1031, 0.11369));
  float h = fract(dot(q, q.yx + vec2(3.17, 4.37)));
  return fract(h * (h + 7.31));
}
`;

/**
 * Use Pixi's cached capability probe at shader creation. Pixi supplies the
 * single float precision declaration. If the shader samples noise, prepend
 * either its original hash or the bounded variant for older WebGL1 devices.
 */
export function proceduralProgram(vertex: string, fragment: string, hash = '') {
  const preferredFragmentPrecision = getMaxFragmentPrecision();
  const noise =
    hash && preferredFragmentPrecision !== 'highp' ? MEDIUM_HASH : hash;
  return {
    vertex,
    fragment: noise + fragment,
    preferredFragmentPrecision,
  };
}
