import { Texture } from 'pixi.js';

/** Texture lookup shared by the waiting obstacles and their broken pieces. */
export interface DebrisArt {
  gentle: boolean;
  ponyTexture(part: string): Texture;
  textures: Record<string, Texture>;
}

/** Debris parts the gentle setting redraws as skeletal stand-ins. */
const TAME_PARTS = ['jam', 'skeleton', 'bone'];

/** Sprite substitutes for debris the pony atlas has no artwork for. */
const BODY_ALIASES: Record<string, string> = {
  donut: 'jaws',
  tnt: 'cube',
  lollipop: 'bone',
  glove: 'helmet',
  officeGoose: 'goose',
  ufo: 'helmet',
  reaper: 'ghost',
  rescue: 'baler',
};

/** Chooses the artwork key for one debris part under the gentle setting. */
export function bodyArt(r: Pick<DebrisArt, 'gentle'>, part: string) {
  if (!r.gentle) return part;
  if (part === 'teeth') return 'jaws';
  if (part === 'sausage') return 'wedge';
  if (part === 'eye' || part.startsWith('eyeball-')) return 'beachBall';
  if (!part.startsWith('skeletal') && !TAME_PARTS.includes(part)) return part;
  return part.includes('leg') ? 'straightLeg' : 'cube';
}

/** Look up each hazard through the same wardrobe before and after first contact. */
export function partTexture(r: DebrisArt, part: string, face?: string) {
  const key = face ?? bodyArt(r, part);
  return (
    r.ponyTexture(key) ??
    r.textures[BODY_ALIASES[key] ?? 'cube'] ??
    Texture.EMPTY
  );
}
