import { Point, type Container } from 'pixi.js';
import type { GameEvent, GameState } from '../simulation';
import { FILTER_VERTEX } from './shaders/filter-vertex';
import { usesPortal } from './shaders/portal-vortex';
import { proceduralProgram, SceneFilter } from './shaders/procedural-program';
import {
  eventSceneTime,
  pressureWave,
  type PressureWave,
} from './motion/impact-motion';

// Wave falloff and polar twist adapted with authorization from Slot's
// winShockwaveFilter / featurePortalVortexFilter. This pass refracts the game
// image; UI remains outside the canvas. One filter, three bounded contact waves.
const fragment = `
in vec4 vFilterSize;
in vec2 vFilterCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform vec4 uInputClamp;
uniform vec4 uWave0;
uniform vec4 uWave1;
uniform vec4 uWave2;
uniform vec4 uVortex;
uniform float uTime;
// Squaring screen-space pixels directly can overflow mediump in length().
float pixelLength(vec2 delta) {
  return length(delta * (1.0 / 128.0)) * 128.0;
}
void main() {
  vec2 pixel = vFilterCoord * vFilterSize.xy;
  vec2 offset = vec2(0.0);
  float light = 0.0;
  for (int i = 0; i < 3; i++) {
    vec4 wave = i == 0 ? uWave0 : (i == 1 ? uWave1 : uWave2);
    if (wave.w == 0.0) continue;
    vec2 delta = pixel - wave.xy;
    float distance = pixelLength(delta);
    float width = max(9.0, wave.z * 0.075);
    float d = clamp((distance - wave.z) / width, -8.0, 8.0);
    float band = exp(-d * d) * wave.w;
    offset += delta / max(1.0, distance) * sin(d * 2.0) * band * 7.0;
    light += band * 0.12;
  }
  if (uVortex.w != 0.0) {
    vec2 fromCore = pixel - uVortex.xy;
    float reach = pixelLength(fromCore) / max(1.0, uVortex.z);
    if (reach < 1.0) {
      float inside = 1.0 - reach;
      float twist = inside * inside * uVortex.w * (0.34 + sin(uTime * 4.0) * 0.08);
      float c = cos(twist), s = sin(twist);
      vec2 warped = mat2(c, -s, s, c) * fromCore;
      offset += (warped - fromCore) * smoothstep(0.05, 0.4, reach);
    }
  }
  vec2 uv = clamp((pixel + offset) * vFilterSize.zw, uInputClamp.xy, uInputClamp.zw);
  vec4 source = texture(uTexture, uv);
  // A warm leading edge makes the pressure front visible without a white flash.
  finalColor = vec4(source.rgb + vec3(1.0, 0.73, 0.36) * light * source.a, source.a);
}
`;

// Every live slot has a positive radius. Clear it once on release.
// Some drivers keep traversing all three waves even in an empty slot.
function clearRing(slot: Float32Array) {
  if (slot[2]) slot.fill(0);
}

function stamp(
  slot: Float32Array,
  center: Point,
  radius: number,
  power: number,
) {
  slot[0] = center.x;
  slot[1] = center.y;
  slot[2] = radius;
  slot[3] = power;
}

/**
 * Writes up to three live waves into the filter's vec4 slots, in screen pixels,
 * clearing any slot with no wave. Returns true when at least one slot painted.
 */
function writeWaves(
  waves: PressureWave[],
  slots: Float32Array[],
  screen: Point,
  world: Container,
  time: number,
): boolean {
  let active = false;
  let index = 0;
  for (const slot of slots) {
    const ring = waves[index++];
    const wave = ring && pressureWave(ring, time);
    if (!wave) {
      clearRing(slot);
      continue;
    }
    world.toGlobal(wave, screen);
    stamp(slot, screen, wave.radius * world.scale.x, wave.power);
    active = true;
  }
  return active;
}

/**
 * Signed twist in radians at `age` seconds into a displacement ability. The
 * black hole winds in for its first second then unwinds; the ghost gives a
 * single softer swirl across the whole 1.3 s window.
 */
function vortexTwist(ability: GameState['ability'], age: number): number {
  if (ability === 'blackhole') {
    return age < 1 ? Math.sin(age * Math.PI) : -(1.3 - age) * 2;
  }
  return Math.sin((age / 1.3) * Math.PI) * 0.45;
}

/**
 * Writes the ability vortex into its vec4 slot. Clears it on release. Returns true
 * only while a displacement ability is inside its 1.3 s window.
 */
function writeVortex(
  core: Float32Array,
  center: Point,
  s: GameState,
  world: Container,
): boolean {
  const w = s.wreck;
  const age = w?.abilityAge ?? 10;
  if (!w || w.abilityReady || !usesPortal(s.ability) || age < 0 || age >= 1.3) {
    clearRing(core);
    return false;
  }
  center.set(w.focusX, w.focusY);
  world.toGlobal(center, center);
  stamp(core, center, 210 * world.scale.x, vortexTwist(s.ability, age));
  return true;
}

/**
 * A full-screen refraction pass over the game canvas: up to three bounded
 * contact waves plus one ability vortex. Enabled only while something is
 * painting and the renderer still has the budget for an extra pass; the UI
 * lives outside the canvas and is never distorted.
 */
export class ImpactLens {
  readonly filter = new SceneFilter({
    gl: proceduralProgram(FILTER_VERTEX, fragment),
    resolution: 'inherit',
    padding: 0,
    resources: {
      lens: {
        uWave0: { value: new Float32Array(4), type: 'vec4<f32>' },
        uWave1: { value: new Float32Array(4), type: 'vec4<f32>' },
        uWave2: { value: new Float32Array(4), type: 'vec4<f32>' },
        uVortex: { value: new Float32Array(4), type: 'vec4<f32>' },
        uTime: { value: 0, type: 'f32' },
      },
    },
  });
  private readonly waves: PressureWave[] = [];
  private readonly screen = new Point();
  private readonly uniforms = this.filter.resources.lens.uniforms;
  private readonly slots: Float32Array[] = [
    this.uniforms.uWave0,
    this.uniforms.uWave1,
    this.uniforms.uWave2,
  ];
  private readonly core: Float32Array = this.uniforms.uVortex;
  constructor() {
    this.filter.enabled = false;
  }

  event(e: GameEvent, fallback: number) {
    const sound = e.sound ?? e.kind;
    if (
      ![
        'bounce',
        'land',
        'explosion',
        'piano',
        'metalcrash',
        'baler',
        'gut-bomb',
      ].includes(sound)
    )
      return;
    const born = eventSceneTime(e, fallback);
    if (
      this.waves.some(
        (w) =>
          Math.abs(w.born - born) < 0.09 &&
          Math.hypot(w.x - e.x, w.y - e.y) < 80,
      )
    )
      return;
    const big =
      sound === 'explosion' || sound === 'bounce' || sound === 'gut-bomb';
    this.waves.push({
      born,
      x: e.x,
      y: e.y,
      life: big ? 0.78 : 0.55,
      radius: big ? 340 : 220,
      power: big ? 1 : 0.65,
    });
    if (this.waves.length > 3) this.waves.shift();
  }

  update(
    time: number,
    s: GameState,
    world: Container,
    reduced: boolean,
    density: number,
  ) {
    // Age on the replay clock even while a production covers the lens.
    // Keep future waves and their order. A light ring can expire first.
    const { waves, slots, screen, core } = this;
    let live = 0;
    for (const wave of waves)
      if (time < wave.born + wave.life) waves[live++] = wave;
    if (live < waves.length) waves.length = live;

    if (reduced || density <= 0.99) {
      this.filter.enabled = false;
      return;
    }
    const vortex = writeVortex(core, screen, s, world);
    // On current crash courses only a displacement power can carry
    // contact rings. Skip their world transforms the rest of the time.
    if (!vortex && (!live || s.wreck?.show?.bank?.untimed)) {
      this.filter.enabled = false;
      return;
    }
    const rings = writeWaves(waves, slots, screen, world, time);
    this.uniforms.uTime = time;
    this.filter.enabled = rings || vortex;
  }

  reset() {
    this.waves.length = 0;
    this.filter.enabled = false;
    for (const slot of this.slots) clearRing(slot);
    clearRing(this.core);
    this.uniforms.uTime = 0;
  }

  dispose() {
    this.reset();
    this.filter.destroy();
  }
}
