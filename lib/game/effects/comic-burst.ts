import { SceneShader } from './shaders/procedural-program';
import { SCENE_MESH_VERTEX } from './shaders/scene-mesh';

// An inked star with uneven points. It pops open, then a second star eats
// it from the inside until only the tips are left. Nothing fades.
const fragment = `
in vec2 vUV;
in vec4 vColor;
out vec4 finalColor;

uniform float uProgress;
uniform float uRayCount;
uniform vec3 uPrimaryColor;
uniform vec3 uAccentColor;

const float TAU = 6.28318530718;
const float SOFT = 0.014;

void main() {
    vec2 p = vUV - 0.5;
    float r = length(p) * 2.0;
    float turn = r > 0.0 ? (atan(p.y, p.x) / TAU + 0.5) * uRayCount : 0.0;
    float ray = mod(floor(turn), uRayCount);
    float valley = abs(fract(turn) - 0.5) * 2.0;
    float tall = 0.62 + 0.27 * fract(ray * 0.618 + 0.21);
    float rim = mix(tall, 0.39, valley);

    float pop = 1.0 - exp(-19.0 * uProgress) * cos(26.0 * uProgress);
    float hole = mix(-0.7, 1.2, smoothstep(0.08, 1.0, uProgress));
    float d = min(rim * pop - r, r - hole * mix(0.94, 0.6, valley));

    vec3 fill = mix(uAccentColor, uPrimaryColor, smoothstep(0.12, 0.12 + SOFT, d));
    fill = mix(fill, vec3(1.0, 0.97, 0.84), smoothstep(0.27, 0.27 + SOFT, d));
    vec3 color = mix(vec3(0.17, 0.03, 0.15), fill, smoothstep(0.034, 0.034 + SOFT, d));
    float alpha = smoothstep(0.0, SOFT, d);
    finalColor = vec4(color * alpha, alpha) * vColor;
}
`;
/** Shared by the launch linker and the live burst material. */
export const burstProgram = { vertex: SCENE_MESH_VERTEX, fragment };

/** The star behind an impact, sampled on the scene clock. */
export function comicBurst() {
  return new SceneShader({
    gl: burstProgram,
    resources: {
      burst: {
        uAccentColor: { value: [1, 0.33, 0.16], type: 'vec3<f32>' },
        uPrimaryColor: { value: [1, 0.8, 0.2], type: 'vec3<f32>' },
        uProgress: { value: 0, type: 'f32' },
        uRayCount: { value: 13, type: 'f32' },
      },
    },
  });
}
