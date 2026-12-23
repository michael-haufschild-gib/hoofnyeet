import type { Texture } from 'pixi.js';
import type { WorldId } from '../content';
import replacements from './quiet.json';

/** Shared sets only travel when the player requests the Gentle cast. */
export const quietSheets: Record<`special-quiet-${number}`, string[]> = {};
const pages = new Map<string, Set<keyof typeof quietSheets>>();
const swaps = new Map<string, string>();
for (const [index, key] of replacements.entries()) {
  const sheet = `special-quiet-${Math.floor(index / 9) + 1}` as const;
  const tag = 'quiet-' + key;
  const page = key.slice(0, key.lastIndexOf('-'));
  (quietSheets[sheet] ??= []).push(tag);
  swaps.set('special-' + key, tag);
  const list = pages.get(page) ?? new Set();
  list.add(sheet);
  pages.set(page, list);
}

/** All six encores share the fifth sheet. A second reader reuses it. */
export function quietFor(world: WorldId) {
  return [
    ...new Set([
      ...(pages.get(world) ?? []),
      ...(pages.get('air') ?? []),
      ...(pages.get('ground') ?? []),
    ]),
  ];
}

const standIns = [
  'pastry',
  'swimring',
  'cheese',
  'donut',
  'goose',
  'bouquet',
  'helmet',
  'crate',
  'crown',
];
type Wardrobe = Readonly<Record<string, Texture>>;

/** Keep the motion and contact frames on a missing sheet or a cold switch.
 * No red variant can slip in while the alternate costumes are on their way. */
export function costume(art: Wardrobe, path: string, gentle: boolean) {
  const key = (gentle && swaps.get(path)) || path;
  const texture = art[key];
  if (texture?.source.resource != null) return texture;
  const backup = standIns[path.charCodeAt(path.length - 1) - 48] ?? 'donut';
  return art[backup];
}
