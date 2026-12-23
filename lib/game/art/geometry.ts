import measurements from '../art-metrics.json';

/** World coordinates: y=0 is both the visible contact line and the collider surface. */
export const GROUND_Y = 0;
/**
 * World y of the pony's body origin while airborne, above the GROUND_Y contact
 * line. Grounded poses solve for hoof contact instead of using it.
 */
export const PONY_BODY_Y = -57;
/** Long-neck shoulder joint and offset from it to the jaw centre.
 * Both the animated head and the crash hinge use torso-local pixels. */
export const LONG_NECK = { x: 65, y: -60, dx: 20, dy: -13 };

/**
 * Leg sprite size in world units. `anchorY` is the fraction down the sprite
 * that pivots at the hip, so most of the leg hangs below the joint.
 */
export const LEG_SIZE = { width: 23, height: 58, anchorY: 0.1 };
/** Trimmed knee painting. Both legs keep the same hip and pivot fraction. */
export const BENT_LEG = { ...LEG_SIZE, height: 53 };

/** Height to the heel in the leg's own coordinates, after changing skins. */
export function heel({ height }: { height: number }) {
  return height * (0.985 - LEG_SIZE.anchorY);
}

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

interface Silhouette {
  width: number;
  height: number;
  hull: [number, number][];
}

const silhouettes = new Map<string, Silhouette>();

// The first pair is an absolute pixel. The rest walk the perimeter.
// Preserve five-place UVs so replay contacts and collider vertices agree
// with the original prints, regardless of the texture resolution in use.
function outline({
  width,
  height,
  steps,
}: typeof measurements.crate): Silhouette {
  const hull: Silhouette['hull'] = [];
  let x = 0,
    y = 0;
  for (let i = 0; i < steps.length; i += 2) {
    const dx = steps[i],
      dy = steps[i + 1];
    if (dx === undefined || dy === undefined)
      throw new Error('Incomplete silhouette step');
    x += dx;
    y += dy;
    hull.push([
      Math.round((x * 1e5) / width) / 1e5,
      Math.round((y * 1e5) / height) / 1e5,
    ]);
  }
  return { width, height, hull };
}

/**
 * Authored metrics for one art part: pixel `width` and `height` plus a `hull`
 * of 0..1 UV points. An unknown part falls back to the crate, so missing
 * metrics degrade to a box rather than throwing.
 */
export function artGeometry(part: string): Silhouette {
  const known = silhouettes.get(part);
  if (known) return known;
  const pixels = measurements[part as keyof typeof measurements];
  if (!pixels?.steps) return artGeometry('crate');
  const art = outline(pixels);
  silhouettes.set(part, art);
  return art;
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
  const sin = Math.sin(angle),
    cos = Math.cos(angle);
  let deepest = -Infinity;
  for (const point of artGeometry(part).hull) {
    const u = point[0],
      v = point[1];
    // Preserve the original multiplication order, NaN and signed zero.
    const y = sin * (u - 0.5) * width + cos * (v - anchorY) * height;
    deepest = Math.max(deepest, y);
  }
  return deepest;
}

// Local painted outline, measured once in leg coordinates. A rotated hoof
// can land on its toe, heel or edge, so keep the complete outline.
function pads(part: 'straightLeg' | 'bentLeg', height: number) {
  return artGeometry(part).hull.map(([u, v]) => {
    return {
      x: (u - 0.5) * LEG_SIZE.width,
      y: (v - LEG_SIZE.anchorY) * height,
    };
  });
}
const shoe = pads('straightLeg', LEG_SIZE.height);
const flexed = pads('bentLeg', BENT_LEG.height);

/** The complete painted silhouette about the hip, before leg rotation. */
export function hoofOutline(bent: boolean) {
  return bent ? flexed : shoe;
}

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
  folded = 0,
) {
  const sin = Math.sin(bodyAngle),
    cos = Math.cos(bodyAngle);
  let deepest = -Infinity,
    soleX = 0,
    index = 0;
  for (const hip of LEG_HIPS) {
    const print = hoofOutline(!!(folded & (1 << index)));
    const angle = angles[index++];
    if (angle === undefined) continue;
    const s = Math.sin(angle),
      c = Math.cos(angle);
    for (const tip of print) {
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
