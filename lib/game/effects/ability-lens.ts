import { Point, type Container } from 'pixi.js';
import type { GameState } from '../simulation';
import { FILTER_VERTEX } from './shaders/filter-vertex';
import { usesPortal } from './shaders/portal-vortex';
import { proceduralProgram, SceneFilter } from './shaders/procedural-program';

// Polar twist adapted with authorization from Slot's
// featurePortalVortexFilter. It bends the finished picture around her.
const fragment = `
in vec4 vFilterSize;
in vec2 vFilterCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform vec4 uInputClamp;
uniform vec4 uVortex;
uniform float uTime;
// Squaring screen-space pixels directly can overflow mediump in length().
float pixelLength(vec2 delta) {
  return length(delta * (1.0 / 128.0)) * 128.0;
}
void main() {
  vec2 pixel = vFilterCoord * vFilterSize.xy;
  vec2 offset = vec2(0.0);
  vec2 fromCore = pixel - uVortex.xy;
  float reach = pixelLength(fromCore) / max(1.0, uVortex.z);
  if (reach < 1.0) {
    float inside = 1.0 - reach;
    float twist = inside * inside * uVortex.w * (0.34 + sin(uTime * 4.0) * 0.08);
    float c = cos(twist), s = sin(twist);
    vec2 warped = mat2(c, -s, s, c) * fromCore;
    offset = (warped - fromCore) * smoothstep(0.05, 0.4, reach);
  }
  vec2 uv = clamp((pixel + offset) * vFilterSize.zw, uInputClamp.xy, uInputClamp.zw);
  finalColor = texture(uTexture, uv);
}
`;

/** Use the same device precision for the queued and live filter. */
export function lensProgram() {
  return proceduralProgram(FILTER_VERTEX, fragment);
}

/** Seconds a displacement ability bends the picture. */
const LIFE = 1.3;

/**
 * Signed twist in radians at `age` seconds into a displacement ability. The
 * black hole winds in for its first second then unwinds; the ghost gives a
 * single softer swirl across the whole window.
 */
function vortexTwist(ability: GameState['ability'], age: number): number {
  if (ability === 'blackhole') {
    return age < 1 ? Math.sin(age * Math.PI) : -(LIFE - age) * 2;
  }
  return Math.sin((age / LIFE) * Math.PI) * 0.45;
}

/**
 * A full-screen pass that swirls the game picture around the pony while a
 * displacement ability runs, if the renderer still has the budget for it.
 * The UI lives outside the canvas and is never distorted.
 */
export class AbilityLens {
  readonly filter = new SceneFilter({
    gl: lensProgram(),
    resolution: 'inherit',
    padding: 0,
    resources: {
      lens: {
        uVortex: { value: new Float32Array(4), type: 'vec4<f32>' },
        uTime: { value: 0, type: 'f32' },
      },
    },
  });
  private readonly center = new Point();
  constructor() {
    this.filter.enabled = false;
  }

  update(
    time: number,
    s: GameState,
    world: Container,
    reduced: boolean,
    density: number,
  ) {
    this.filter.enabled = false;
    const w = s.wreck;
    if (reduced || density <= 0.99 || !w || w.abilityReady) return;
    const age = w.abilityAge ?? LIFE;
    if (!usesPortal(s.ability) || age < 0 || age >= LIFE) return;
    const { center } = this;
    center.set(w.focusX, w.focusY);
    world.toGlobal(center, center);
    const { uniforms } = this.filter.resources.lens;
    uniforms.uVortex.set([
      center.x,
      center.y,
      210 * world.scale.x,
      vortexTwist(s.ability, age),
    ]);
    uniforms.uTime = time;
    this.filter.enabled = true;
  }

  dispose() {
    this.filter.destroy();
  }
}
