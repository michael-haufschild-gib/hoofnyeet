import measurements from '../art-metrics.json';
import cargo from '../art/cargo-frames.json';
import crew from '../art/crew-frames.json';
import propFrames from '../art/prop-frames.json';
import { COMPANY } from '../catalogue/encores/company';
import { HATS } from '../catalogue/cosmetics';
import { KITS } from '../catalogue/kits';

const packed = new Set(Object.values(propFrames).flatMap(Object.keys));

/**
 * Hats shared by regular gags ride in the prop sheets. The wardrobe
 * fetches these remaining prints on demand.
 */
export const looseHats = new Set(
  HATS.map((hat) => hat.art).filter((key) => !packed.has(key)),
);

const localActors = new Set<string>([
  ...Object.values(KITS).flatMap((kit) => Object.values(kit)),
  ...Object.values(COMPANY).flatMap((sheet) => Array.from<string>(sheet.cells)),
]);

/** The original manifest still includes art packed into the course atlases. */
export const requiredSprites = Object.keys(measurements).filter(
  (key) => !(key in crew || key in cargo || localActors.has(key)),
);

/** Check every original, including packed frames, before selecting the
 * standalone files for the build or a fresh development request. */
export function looseSpritePaths(paths: unknown, message: string) {
  if (!paths || typeof paths !== 'object' || Array.isArray(paths))
    throw new Error(message);
  const keys = Object.keys(paths);
  if (!requiredSprites.every((key) => keys.includes(key)))
    throw new Error(message);
  const checked = keys.map((key) => {
    const path = '/art/sprites/' + key + '.webp';
    if (!/^[A-Za-z0-9-]+$/.test(key) || Reflect.get(paths, key) !== path)
      throw new Error(message);
    return [key, path] as const;
  });
  return checked.filter(([key]) => !packed.has(key) && !looseHats.has(key));
}
