import { SCENE_MESH_VERTEX } from './scene-mesh';
import { proceduralProgram, SceneShader } from './procedural-program';

/** Only these displacement moves can open a vortex. */
export function usesPortal(ability: string) {
  return ability === 'blackhole' || ability === 'ghost';
}

const PORTAL_HASH = `
float hash(vec2 p) {
  p = fract(p * vec2(217.17, 311.41));
  p += dot(p, p + 43.27);
  return fract(p.x * p.y);
}
`;

const FRAGMENT = `
in vec2 vUV;
in vec4 vColor;
out vec4 finalColor;
uniform float uAge;
uniform float uTime;
uniform float uOpacity;
uniform float uGhost;
const float TAU = 6.28318530718;
void main() {
  vec2 p = vUV - 0.5;
  float r = length(p);
  float a = r > 0.0 ? atan(p.y, p.x) : 0.0;
  float release = max(0.0, uAge - 1.0);
  float charge = min(1.0, uAge);
  float ringRadius = 0.30 - charge * charge * 0.11 + release * 0.9;
  ringRadius = mix(ringRadius, 0.29, uGhost);
  float wobble = sin(a * 7.0 + uTime * 8.0) * 0.007;
  float ringOffset = (r - ringRadius - wobble) / 0.014;
  float ring = exp(-ringOffset * ringOffset);
  float spin = uTime * (9.0 + charge * 7.0) - release * 70.0;
  float phase = a * 4.0 + r * 36.0 + spin;
  float arms = pow(max(0.0, 0.5 + 0.5 * sin(phase)), 3.0);
  float aperture = smoothstep(0.055, 0.14, r) * (1.0 - smoothstep(0.33, 0.48, r));
  float spiral = arms * aperture;
  float cell = floor((a / TAU + 0.5) * 34.0);
  float sparkRadius = fract(hash(vec2(cell, 6.2)) - uTime * 0.55) * 0.42;
  float sparkOffset = (r - sparkRadius) / 0.006;
  float spark = exp(-sparkOffset * sparkOffset);
  spark *= pow(max(0.0, cos(a * 34.0)), 24.0) * aperture;
  vec3 purple = vec3(0.56, 0.29, 0.92);
  vec3 mint = vec3(0.36, 1.0, 0.79);
  vec3 color = mix(purple, mint, clamp(arms * 0.65 + ring * 0.5 + uGhost * 0.7, 0.0, 1.0));
  color = mix(color, vec3(1.0, 0.98, 0.76), clamp(spark + ring * 0.5, 0.0, 1.0));
  float alpha = clamp(spiral * 0.7 + ring * 0.9 + spark * 0.9, 0.0, 1.0) * uOpacity;
  finalColor = vec4(color * alpha, alpha) * vColor;
}
`;

// Polar arms/ring noise adapted with permission from Slot's featurePortalVortexFilter.
// The one-second collapse matches the existing black-hole release physics.
/** The arms wind in for one second and collapse outward on release.
 * Ghost Shift uses the mint edge of the same local effect. */
export function portalVortex() {
  return new SceneShader({
    gl: proceduralProgram(SCENE_MESH_VERTEX, FRAGMENT, PORTAL_HASH),
    resources: {
      portal: {
        uAge: { value: 0, type: 'f32' },
        uTime: { value: 0, type: 'f32' },
        uOpacity: { value: 0, type: 'f32' },
        uGhost: { value: 0, type: 'f32' },
      },
    },
  });
}
