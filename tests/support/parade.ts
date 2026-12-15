import { Texture, TextureSource } from 'pixi.js';
import { Parade } from '../../lib/game/crew/parade';

/** Share the source like a real optional sheet, with a late delivery
 * available to exercise the visit after the base cast was created. */
export function paradeRig(keys: string[], size: number, late = false) {
  const source = new TextureSource({ width: size, height: size });
  const art: Record<string, Texture> = {};
  const waiting = late ? new Parade(art) : undefined;
  for (const key of keys) art[key] = new Texture({ source, label: key });
  const parade = waiting ?? new Parade(art);
  function close() {
    parade.wake.destroy({ children: true });
    parade.front.destroy({ children: true });
    for (const texture of Object.values(art)) texture.destroy(false);
    source.destroy();
  }
  return { parade, close };
}
