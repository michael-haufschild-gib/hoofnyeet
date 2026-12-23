import { Graphics, type Texture } from 'pixi.js';
import { runningLane } from './running-lane';
import strata from './strata.json';
import { random, worldById, type WorldId } from '../content';
import { SEAT_SPACING } from '../mayhem/toll';

/** Stable world cells. Recycling a sprite never changes the animal at that location. */
export function spectatorCells(left: number, right: number) {
  const stride = Math.max(1, Math.ceil((right - left) / (SEAT_SPACING * 94)));
  const first = Math.floor(left / (SEAT_SPACING * stride));
  const last = Math.ceil(right / (SEAT_SPACING * stride));
  return Array.from(
    { length: Math.max(0, Math.min(96, last - first + 1)) },
    (_, i) => (first + i) * stride,
  );
}

/** World units from the top of the strip to the painting under the road. */
const FACE = 58;

/** What lies under the road, if its painting is on this device. An archived
 * picture keeps its handle, but has given up its pixels. */
export function cutaway(textures: Record<string, Texture>, id: WorldId) {
  const art = textures['ground-' + id];
  return art && art.source.resource !== null ? art : undefined;
}

/** The colour that continues below the strip. */
export function bedrock(id: WorldId, painted: boolean) {
  return painted ? strata[id] : worldById(id).ground;
}

/**
 * A 1024x360 tile of the world's road and the ground it cuts through, drawn
 * once and repeated across the track. The seed is fixed, so the same world
 * always yields the same tile and nothing shimmers between runs.
 */
export function terrainGraphic(id: WorldId, art?: Texture) {
  const g = new Graphics();
  g.rect(0, 0, 1024, 360).fill(worldById(id).ground);
  if (art) g.texture(art, 0xffffff, 0, FACE, 1024, 360 - FACE);
  runningLane(g, id, random(7847));
  return g;
}
