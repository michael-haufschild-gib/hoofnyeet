import { Texture, TextureSource } from 'pixi.js';
import { sheets } from '../../lib/game/renderer/atlas';

/** One labelled texture for each prop in the air and crash acts. */
export function hecklers() {
  return Object.fromEntries(
    ['kit-heckle', 'kit-dental']
      .flatMap((sheet) => Object.keys(sheets[sheet] ?? {}))
      .map((key) => [
        key,
        new Texture({
          source: new TextureSource({ width: 160, height: 160, label: key }),
        }),
      ]),
  );
}
