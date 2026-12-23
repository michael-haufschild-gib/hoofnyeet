import type { XraySubject } from '../effects/radiology';
import { openingFade, shareSky } from '../acts/curtain';
import type { GameState } from '../game-state';
import { elapsed, smoothStep, type Squall } from './clock';

/** All weather actors share the same physical scene and projected pose. */
export interface WeatherCamera extends XraySubject {
  w: number;
  h: number;
  zoom: number;
  world: Position;
  hudInset: number;
  framing?: { subjectZoom?: number } | null;
}

interface Position {
  x: number;
  y: number;
}
interface Joint extends Position {
  rotation: number;
}

/** Apply both local hinges before projecting onto the weather layer. */
export function projectSocket(
  world: Position,
  zoom: number,
  rig: Joint & { scale: Position },
  part: Joint,
  u: number,
  v: number,
) {
  const pc = Math.cos(part.rotation),
    ps = Math.sin(part.rotation);
  const x = (part.x + pc * u - ps * v) * rig.scale.x,
    y = (part.y + ps * u + pc * v) * rig.scale.y;
  const c = Math.cos(rig.rotation),
    s = Math.sin(rig.rotation);
  return {
    x: world.x + (rig.x + c * x - s * y) * zoom,
    y: world.y + (rig.y + s * x + c * y) * zoom,
    angle: rig.rotation + part.rotation,
  };
}

/** Portrait has room under the timing cue. Wide stages leave the
 * oncoming animal and jump flag a clear corridor on the right. */
export function placeCloud(
  w: number,
  h: number,
  inset: number,
  age: number,
  flight: number,
) {
  const portrait = h > w * 1.07;
  const scale = 0.28 + 0.72 * smoothStep(-0.1, 2.18, age);
  const big = portrait
    ? Math.min(w * 0.78, h * 0.58)
    : Math.min(w * 0.35, h * 0.59);
  const width = scale * big * (1 - (portrait ? 0.28 : 0.078) * flight);
  const height = (width * 4) / 9;
  const above = Math.min(inset, h * 0.18);
  const high = Math.max(above, Math.min(h * 0.21, 118));
  const low = Math.min(h * 0.605 - height, high + (portrait ? h * 0.104 : 0));
  const y = height * 0.5 + low + (high - low) * flight;
  const x = w * (portrait ? 0.48 - 0.163 * flight : 0.245 - 0.074 * flight);
  return { x, y, width, height };
}

// Illuminate the set in one slow exposure per exchange. Individual jagged
// segments of the lightning may move much faster than this light does.
function discharge(age: number) {
  return smoothStep(0, 0.082, age) * (1 - smoothStep(0.111, 0.51, age));
}

/** One physical, scene-clock layout drives the rain, costume exchanges,
 * bolt, cloud and burning tail. Seeking to any instant needs no particles. */
export function stormShot(
  r: WeatherCamera,
  s: GameState,
  sky: Squall,
  now: number,
) {
  const age = now - sky.since;
  const ignition = elapsed(now, sky.burning);
  const strike = elapsed(now, sky.strike);
  const returned = elapsed(now, sky.reversal);
  const wet = elapsed(now, sky.soaked);
  const departure = smoothStep(0.76, 2.29, wet);
  const aloft =
    s.phase === 'flight'
      ? smoothStep(0, 0.71, s.phaseTime)
      : Number(sky.strike !== undefined);
  const cloud = placeCloud(r.w, r.h, r.hudInset, age, aloft);
  if (r.h > r.w * 1.07) {
    const room = shareSky(s, r.reduced);
    cloud.x += (r.w * 0.257 - cloud.x) * room;
    cloud.width *= 1 - 0.42 * room;
    cloud.height *= 1 - 0.42 * room;
  }
  const motion = r.reduced ? 0 : 1;
  // Leave the source of the returning bolt in sight. Keep it small
  // through the spring and restore it as the player reaches the gate.
  const yieldToSpring = openingFade(s) * (1 - aloft);
  const retreat = motion * yieldToSpring;
  cloud.x -= cloud.width * 0.22 * retreat;
  cloud.y -= cloud.height * 0.43 * retreat;
  cloud.width *= 1 - 0.44 * retreat;
  cloud.height *= 1 - 0.44 * retreat;
  const sound = elapsed(now, sky.rumble);
  const kick =
    smoothStep(0.01, 0.13, returned) * (1 - smoothStep(0.13, 0.46, returned));
  cloud.x +=
    motion *
    (cloud.width * (Math.sin(age * 2.4) * 0.034 - kick * 0.038) -
      departure * (cloud.x + cloud.width * 0.65));
  cloud.y +=
    motion *
    cloud.height *
    (Math.cos(age * 2.9) * 0.047 - kick * 0.22 - departure * 0.8);
  const { head, tail: root } = r.ponyParts;
  if (!head || !root)
    throw new Error('The weather needs a fully dressed horse.');
  const muzzle = projectSocket(r.world, r.zoom, r.pony, head, 21, 11);
  const crown = projectSocket(r.world, r.zoom, r.pony, head, -3, -26);
  const tail = projectSocket(r.world, r.zoom, r.pony, root, -3, -4);
  if (s.wreck) {
    muzzle.x = crown.x = tail.x = r.world.x + s.wreck.focusX * r.zoom;
    muzzle.y = crown.y = tail.y = r.world.y + s.wreck.focusY * r.zoom;
  }
  const rain = smoothStep(0.56, 2.16, age) * (1 - smoothStep(0.55, 1.66, wet));
  const fire =
    Math.max(smoothStep(0, 0.28, ignition), smoothStep(0, 0.08, strike)) *
    (1 - smoothStep(0, 0.23, wet));
  const opacity = smoothStep(0.025, 0.68, age) * (1 - departure);
  return {
    age,
    strike,
    sound,
    charge: motion * Math.max(discharge(strike), discharge(returned)),
    returned,
    ignition,
    wet,
    kick,
    cloud,
    muzzle,
    crown,
    tail,
    fire,
    rain: rain * (1 - 0.88 * yieldToSpring),
    opacity: opacity * (1 - 0.76 * yieldToSpring),
  };
}

/** Screen-space anchors and cue envelopes for this frame. */
export type StormShot = ReturnType<typeof stormShot>;
