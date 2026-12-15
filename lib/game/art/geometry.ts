import measurements from '../art-metrics.json';

/** World coordinates: y=0 is both the visible contact line and the collider surface. */
export const GROUND_Y = 0;
export { PONY_BODY_Y } from './pose';
/**
 * Leg sprite size in world units. `anchorY` is the fraction down the sprite
 * that pivots at the hip, so most of the leg hangs below the joint.
 */
export const LEG_SIZE = { width: 23, height: 58, anchorY: 0.1 };
/**
 * Hip joints in body-local world units, in the order a pose supplies its leg
 * angles; `key` names the sprite each joint drives.
 */
export const LEG_HIPS = [
  { key: 'backLeg1', x: -31, y: 5 },
  { key: 'backLeg2', x: -40, y: 5 },
  { key: 'frontLeg1', x: 27, y: 5 },
  { key: 'frontLeg2', x: 36, y: 5 },
] as const;

/**
 * Authored metrics for one art part: pixel `width` and `height` plus a `hull`
 * of 0..1 UV points. An unknown part falls back to the crate, so missing
 * metrics degrade to a box rather than throwing.
 */
export function artGeometry(part: string) {
  return measurements[part as keyof typeof measurements] ?? measurements.crate;
}

/**
 * The size the part's art takes when scaled to fill a `width` by `height` box
 * without distortion; the result is in the units of that box.
 */
export function fitArt(part: string, width: number, height: number) {
  const art = artGeometry(part),
    scale = Math.min(width / art.width, height / art.height);
  return { w: art.width * scale, h: art.height * scale };
}

/**
 * The part's hull as flat x, y pairs centred on the sprite and sized to
 * `width` by `height`. `units` divides the result: pass the pixels per physics
 * unit to build a collider, or leave it at 1 to stay in art units.
 */
export function collisionOutline(
  part: string,
  width: number,
  height: number,
  units = 1,
) {
  return new Float32Array(
    artGeometry(part).hull.flatMap(([x, y]) => [
      ((x - 0.5) * width) / units,
      ((y - 0.5) * height) / units,
    ]),
  );
}

/**
 * How far the lowest hull point falls below the anchor row once the art is
 * rotated by `angle` radians, in the units of `width` and `height`. Placing art
 * at `GROUND_Y - artFoot(...)` stands it on the track at any tilt.
 */
export function artFoot(
  part: string,
  width: number,
  height: number,
  angle = 0,
  anchorY = 0.5,
) {
  return Math.max(
    ...artGeometry(part).hull.map(
      ([u, v]) =>
        Math.sin(angle) * (u - 0.5) * width +
        Math.cos(angle) * (v - anchorY) * height,
    ),
  );
}

// Local painted outline, measured once in leg coordinates. A rotated hoof
// can land on its toe, heel or edge, so keep the complete outline.
const shoe = measurements.straightLeg.hull.map(([u, v]) => {
  if (u === undefined || v === undefined)
    throw new Error('Missing hoof outline coordinate');
  return {
    x: (u - 0.5) * LEG_SIZE.width,
    y: (v - LEG_SIZE.anchorY) * LEG_SIZE.height,
  };
});

/**
 * Distance below the torso to the lowest painted sole. The four leg angles
 * follow LEG_HIPS. Also write the lateral offset of that exact contact into
 * an optional output slot so a spark can land on the supporting hoof.
 */
export function hoofSupport(
  angles: number[],
  xScale: number,
  yScale: number,
  bodyAngle: number,
  contact?: { soleX: number },
) {
  const sin = Math.sin(bodyAngle),
    cos = Math.cos(bodyAngle);
  let deepest = -Infinity,
    soleX = 0,
    index = 0;
  for (const hip of LEG_HIPS) {
    const angle = angles[index++];
    if (angle === undefined) continue;
    const s = Math.sin(angle),
      c = Math.cos(angle);
    for (const tip of shoe) {
      const x = (hip.x + c * tip.x - s * tip.y) * xScale;
      const y = (hip.y + s * tip.x + c * tip.y) * yScale;
      const height = sin * x + cos * y;
      if (height <= deepest) continue;
      deepest = height;
      soleX = cos * x - sin * y;
    }
  }
  if (contact) contact.soleX = soleX;
  return deepest;
}
