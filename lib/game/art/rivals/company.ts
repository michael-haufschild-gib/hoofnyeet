import type { WorldId } from '../../content';
import type { Regions } from '../spine/regions';

type Film = ConstructorParameters<typeof Regions>[0];
const scripts = new Map<WorldId, Film>();

/** The pitch, recoil and idle belong to a single venue. A second run,
 * context recovery and a concurrent export can share the same keyframes. */
export async function bookRival(world: WorldId) {
  if (scripts.has(world)) return;
  const source: { default: Film } = await import(
    `../../../../assets/source-art/fury/rigs/${world}.json`
  );
  scripts.set(world, source.default);
}

/** Return the selected venue’s Spine data after its booking completes. */
export function rivalRig(world: WorldId) {
  return scripts.get(world);
}

/** Atlas name shared by the cast and its locally packed props. */
export function rivalPart(id: WorldId, cell: number) {
  return 'rival-' + id + '-' + cell;
}
