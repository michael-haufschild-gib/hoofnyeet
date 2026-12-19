// Adapted with user authorization from Slot pixi-runtime kapowBurstFilter.ts.
// Same ray/halftone shader; standalone transparent effect, manual event clock.
import { SceneShader } from './shaders/procedural-program';
import { SCENE_MESH_VERTEX } from './shaders/scene-mesh';
const fragment = `
in vec2 vUV;
in vec4 vColor;
out vec4 finalColor;

uniform float uDotScale;
uniform float uIntensity;
uniform float uOpacity;
uniform float uProgress;
uniform float uRayCount;
uniform vec3 uPrimaryColor;
uniform vec3 uAccentColor;

const float TAU = 6.28318530718;

void main() {
    vec2 centered = vUV - 0.5;
    float r = length(centered);
    float ang = r > 0.0 ? atan(centered.y, centered.x) : 0.0;

    float grow = uProgress < 0.55
        ? mix(0.45, 1.1, smoothstep(0.0, 0.55, uProgress))
        : mix(1.1, 1.0, smoothstep(0.55, 0.8, uProgress));
    float fade = 1.0 - smoothstep(0.72, 1.0, uProgress);

    float rays = step(0.5, fract(ang / TAU * uRayCount + 0.25));
    float rayInner = 0.16 * grow;
    float rayOuter = 0.52 * grow;
    float starburst = rays * smoothstep(rayInner, rayInner + 0.05, r) * (1.0 - smoothstep(rayOuter - 0.06, rayOuter, r));

    float ringR = 0.5 * grow;
    vec2 dotCell = fract(vUV * uDotScale) - 0.5;
    float dots = 1.0 - smoothstep(0.14, 0.3, length(dotCell));
    float dotRing = dots * smoothstep(ringR - 0.1, ringR - 0.02, r) * (1.0 - smoothstep(ringR + 0.02, ringR + 0.1, r));

    vec3 rayColor = mix(uPrimaryColor, uAccentColor, smoothstep(0.2, 0.5, r));
    vec3 color = mix(vec3(0.0), rayColor, starburst * fade * uIntensity * uOpacity);
    color = mix(color, uAccentColor, dotRing * fade * 0.9 * uIntensity * uOpacity);
    float alpha = clamp((starburst + dotRing) * fade * uIntensity, 0.0, 1.0) * uOpacity;
    finalColor = vec4(color * alpha, alpha) * vColor;
}
`;
/** Rays and halftone dots behind the impact. Progress drives a short
 * overshoot and a fade from 0.72, sampled on the scene clock. */
export function comicBurst() {
  return new SceneShader({
    gl: { vertex: SCENE_MESH_VERTEX, fragment },
    resources: {
      burst: {
        uAccentColor: { value: [1, 0.39, 0.22], type: 'vec3<f32>' },
        uPrimaryColor: { value: [1, 0.88, 0.34], type: 'vec3<f32>' },
        uDotScale: { value: 22, type: 'f32' },
        uIntensity: { value: 1, type: 'f32' },
        uOpacity: { value: 1, type: 'f32' },
        uProgress: { value: 0, type: 'f32' },
        uRayCount: { value: 11, type: 'f32' },
      },
    },
  });
}
