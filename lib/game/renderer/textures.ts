import { EXPRESSIONS } from '../equipment/expressions';
import {
  Container,
  Rectangle,
  RenderTexture,
  Sprite,
  type GenerateTextureOptions,
  type Texture,
} from 'pixi.js';
import { terrainGraphic } from '../art/terrain';
import { ponyPalette } from '../effects/shaders/pony-palette';
import { Headwear } from '../art/headwear';
import { PONIES, type PonyId } from '../catalogue/cosmetics';
import { worldById, type WorldId } from '../content';
import type { Hat } from '../simulation';
import type { RenderStage } from './layers';

/**
 * Sprite keys that carry a per-pony recolour. Every other key resolves to the
 * one shared source texture, whichever pony is selected.
 */
export const PALETTED_PARTS = [
  ...EXPRESSIONS,
  'head',
  'surprisedHead',
  'offended-head',
  'tail',
  'torso',
  'straightLeg',
  'cube',
];

// These pictures are drawn once, then only sampled. Pixi keeps four
// antialias samples alongside every resolved pixel in WebGL2. Keep the
// resolved pixels on the GPU and retire the extra buffers after printing.
function printTexture(r: RenderStage, options: GenerateTextureOptions) {
  const renderer = r.app.renderer;
  const scratch = renderer.generateTexture(options);
  const { source } = scratch;
  if (
    !source.antialias ||
    !('gl' in renderer) ||
    !renderer.context.supports.msaa
  )
    return scratch;
  let print: RenderTexture | undefined;
  try {
    print = RenderTexture.create({
      width: scratch.width,
      height: scratch.height,
      resolution: source.resolution,
    });
    const targets = renderer.renderTarget;
    targets.copyToTexture(
      targets.getRenderTarget(scratch),
      print,
      { x: 0, y: 0 },
      { width: source.pixelWidth, height: source.pixelHeight },
      { x: 0, y: 0 },
    );
    return print;
  } catch (error) {
    print?.destroy(true);
    throw error;
  } finally {
    scratch.destroy(true);
  }
}

// Retain the current picture and two recent stops. Unloading a source
// affects every WebGL context, so a simultaneous clip takes precedence.
function keepRecent(r: RenderStage, id: WorldId, backdrop: Texture) {
  const gallery = r.backgrounds;
  gallery.delete(id);
  gallery.set(id, backdrop);
  const others = [...gallery].filter(
    ([world, print]) =>
      world !== r.lastWorld && print !== r.bgSprites[0].texture,
  );
  for (const [old, picture] of others.slice(0, -2)) {
    if (r.artwork.exclusive(worldById(old).art)) r.uploads.retire(picture);
  }
}

/**
 * Returns the cached 1024x360 ground strip for a world, rendering it on first
 * use from the world's vector terrain.
 *
 * A failed GPU allocation destroys the scratch graphic and caches nothing, so
 * the next call retries rather than serving a broken texture.
 */
export function terrainTexture(r: RenderStage, id: WorldId) {
  let texture = r.terrainTextures.get(id);
  if (!texture) {
    const g = terrainGraphic(id);
    try {
      texture = printTexture(r, {
        target: g,
        resolution: r.terrainTextures.resolution(id),
        frame: new Rectangle(0, 0, 1024, 360),
      });
    } finally {
      g.destroy();
    }
    r.terrainTextures.set(id, texture);
  }
  return texture;
}

/**
 * Resolves one body-part texture for a pony, generating and caching the
 * recolour on first use.
 *
 * Returns the source texture unchanged for the default pony and for any part
 * outside `PALETTED_PARTS`. The scratch sprite and its filter are released
 * even when the GPU allocation throws.
 */
export function ponyTexture(r: RenderStage, part: string, id: PonyId): Texture {
  const base = r.textures[part];
  if (id === 'buttercup' || !PALETTED_PARTS.includes(part)) return base;
  const key = `${id}:${part}`;
  let texture = r.paletteTextures.get(key);
  if (!texture) {
    const sprite = new Sprite(base);
    const filter = ponyPalette(id);
    sprite.filters = [filter];
    try {
      texture = printTexture(r, {
        target: sprite,
        resolution: 1,
      });
    } finally {
      sprite.destroy();
      filter.destroy();
    }
    r.paletteTextures.set(key, texture);
  }
  return texture;
}

/** Print the terrain and recolours directly on this GPU. They are already
 * resident, so they never need to spend a slot in the deferred image queue. */
export function preparePrints(
  r: RenderStage,
  id: WorldId,
  pony: PonyId,
  backdrop: Texture,
) {
  terrainTexture(r, id);
  for (const part of PALETTED_PARTS) ponyTexture(r, part, pony);
  r.terrainTextures.retain(id, r.lastWorld);
  keepRecent(r, id, backdrop);
}

/** Extracts one wardrobe preview as a PNG data URL, or '' when unsupported. */
function renderPortrait(
  r: RenderStage,
  portraits: Record<string, string>,
  id: PonyId,
  hat: Hat,
) {
  const texture = ponyTexture(r, 'head', id);
  const target = new Container();
  const sprite = new Sprite({
    texture,
    anchor: 0.5,
  });
  sprite.width = 71;
  sprite.height = 87;
  const headwear = new Headwear(r.textures);
  target.addChild(sprite, headwear.view);
  try {
    headwear.fit(hat, sprite, 'head', false, 0, true, r.gentle);
    const canvas = r.app.renderer.extract.canvas({
      target,
      frame: new Rectangle(-56, -90, 136, 150),
      resolution: 1,
    });
    portraits[id] = canvas.toDataURL?.('image/png') ?? '';
  } finally {
    headwear.dispose();
    target.destroy({ children: true });
  }
}

/**
 * Renders one wardrobe preview per pony wearing `hat`, keyed by pony id.
 *
 * Results are cached per hat and gore setting, and an unloaded renderer
 * returns nothing rather than an empty picture.
 */
export function ponyPortraits(r: RenderStage, hat: Hat) {
  if (!r.ready) return {};
  const key = `${hat}:${r.gentle}`;
  const cached = r.portraits.get(key);
  if (cached) return cached;
  const portraits: Record<string, string> = {};
  for (const pony of PONIES) renderPortrait(r, portraits, pony.id, hat);
  r.portraits.set(key, portraits);
  return portraits;
}
