import { Container, Rectangle, Sprite, Texture } from 'pixi.js';
import { cutaway, terrainGraphic } from '../art/terrain';
import { recolour } from '../effects/shaders/pony-palette';
import { printTexture } from '../effects/shaders/texture-print';
import { Headwear } from '../art/headwear';
import { PONIES, type PonyId } from '../catalogue/cosmetics';
import { worldById, type WorldId } from '../content';
import type { Hat } from '../simulation';
import type { RenderStage } from './layers';
import { faceFrames, frameAtlas } from './atlas';
import { venuePictures } from './visitors';
import { WORN_EARS } from '../festive/worn';

const LEG_SHAPES = ['straightLeg', 'bentLeg', 'nearStraight', 'nearBent'];

/**
 * Sprite keys that carry a per-pony recolour. Every other key resolves to the
 * one shared source texture, whichever pony is selected.
 */
export const PALETTED_PARTS = new Set([
  ...Object.keys(faceFrames),
  'head',
  'surprisedHead',
  'offended-head',
  'tail',
  'torso',
  'flatButtercup',
  ...LEG_SHAPES,
  'cube',
]);

/** A launch can still be waiting on a hat or a shader when another course
 * arrives. Release each claim separately, even on cancellation or failure. */
export function retainBackdrop(r: RenderStage, id: WorldId) {
  const readers = r.backdropReaders;
  readers.set(id, (readers.get(id) ?? 0) + 1);
  return () => {
    const remaining = (readers.get(id) ?? 1) - 1;
    if (remaining) return void readers.set(id, remaining);
    readers.delete(id);
    if (r.disposed) return;
    const backdrop = r.backgrounds.get(id);
    if (backdrop) keepRecent(r, id, backdrop);
    else if (id !== r.lastWorld) retireVenue(r, id, true);
  };
}

function retirePicture(
  r: RenderStage,
  path: string,
  picture: Texture | undefined,
  archive: boolean,
) {
  if (!picture) return false;
  if (archive && r.artwork.archive(path)) return true;
  if (r.artwork.exclusive(path)) r.uploads.retire(picture);
  return false;
}

function uploading(r: RenderStage, picture: Texture | undefined) {
  if (!picture) return false;
  if (r.uploads.uploading(picture)) return true;
  // Pixi can still be draining a queue started before restoreGraphics
  // replaced the uploader. Do not close those bitmaps under the old batch.
  return (
    r.appCreated && r.app.renderer.prepare.getQueue?.().includes(picture.source)
  );
}

/** Pictures that a course still in the gallery shares with this one. */
function lent(r: RenderStage, id: WorldId) {
  const others = new Set([
    ...r.backgrounds.keys(),
    ...r.backdropReaders.keys(),
  ]);
  others.delete(id);
  return new Set(
    [...others].flatMap((world) => venuePictures(world).map((p) => p.path)),
  );
}

// An upload of any frame still needs the pixels behind the entire sheet.
// Keep the group together until it can be retired without a partial cast.
function retireVenue(r: RenderStage, id: WorldId, archive: boolean) {
  const pictures = venuePictures(id);
  if (pictures.some(({ key }) => uploading(r, r.textures[key]))) return;
  const kept = lent(r, id);
  for (const { key, path } of pictures) {
    if (kept.has(path)) continue;
    if (retirePicture(r, path, r.textures[key], archive))
      r.dormantVenues.add(id);
  }
  if (retirePicture(r, worldById(id).art, r.backgrounds.get(id), archive))
    r.backgrounds.delete(id);
}

/** Keep two recent stops on the GPU and one extra decoded for a quick return.
 * A transition can still be displaying the previous course as a fallback. */
export function keepRecent(r: RenderStage, id: WorldId, backdrop: Texture) {
  const gallery = r.backgrounds;
  gallery.delete(id);
  gallery.set(id, backdrop);
  const displayed = r.scenery?.print ?? r.bgSprites[0].texture;
  const others = [...gallery].filter(
    ([world, print]) => world !== r.lastWorld && print !== displayed,
  );
  for (const [index, [old, picture]] of others.slice(0, -2).entries()) {
    if (r.backdropReaders.has(old) || uploading(r, picture)) continue;
    retireVenue(r, old, index < others.length - 3);
  }
}

/**
 * Returns the cached 1024x360 ground strip for a world, rendering it on first
 * use from the world's vector road and the painting below it.
 *
 * A failed GPU allocation destroys the scratch graphic and caches nothing, so
 * the next call retries rather than serving a broken texture.
 */
export function terrainTexture(r: RenderStage, id: WorldId) {
  const art = cutaway(r.textures, id);
  let texture = r.terrainTextures.current(id, art);
  if (!texture) {
    const g = terrainGraphic(id, art);
    try {
      texture = printTexture(r.app.renderer, {
        target: g,
        antialias: true,
        resolution: r.terrainTextures.resolution(id),
        frame: new Rectangle(0, 0, 1024, 360),
      });
    } finally {
      g.destroy();
    }
    r.terrainTextures.keep(id, texture, art);
  }
  return texture;
}

// Only the framed views keep the print alive until a context reset.
function sharePrint(
  r: RenderStage,
  id: PonyId,
  layout: Parameters<typeof frameAtlas>[1],
  print: Texture,
) {
  const frames: Record<string, Texture> = {};
  frameAtlas(frames, layout, print);
  print.destroy(false);
  for (const [name, frame] of Object.entries(frames))
    r.paletteTextures.set(`${id}:${name}`, frame);
}

// One filter pass per pony, even if a new row of expressions is added.
function printFaces(r: RenderStage, base: Texture, id: PonyId) {
  const sheet = new Texture({ source: base.source });
  try {
    sharePrint(
      r,
      id,
      faceFrames,
      recolour(r.app.renderer, new Sprite(sheet), id, true),
    );
  } finally {
    sheet.destroy(false);
  }
}

// The four legs come from different prop sheets. Stack only their native
// texels with a clear gutter, preserving the logical sizes used by the rig.
function printLegs(r: RenderStage, id: PonyId) {
  const legs = LEG_SHAPES.map((name) => {
    const art = r.textures[name];
    if (!art) throw new Error('Missing pony part ' + name);
    return { name, art };
  });
  const pair = new Container();
  const frame = new Rectangle();
  const layout: Parameters<typeof frameAtlas>[1] = {};
  for (const { name, art } of legs) {
    const { width, height } = art.frame;
    const top = frame.height ? frame.height + 4 : 0;
    const leg = pair.addChild(new Sprite(art));
    leg.setSize(width, height);
    leg.y = top;
    layout[name] = {
      left: 0,
      top,
      width,
      height,
      logicalWidth: art.width,
      logicalHeight: art.height,
    };
    frame.width = Math.max(frame.width, width);
    frame.height = top + height;
  }
  sharePrint(r, id, layout, recolour(r.app.renderer, pair, id, false, frame));
}

/** Detach each frame before destroying its shared GPU source once. */
export function releasePalettes(r: RenderStage) {
  const sources = new Set<Texture['source']>();
  for (const picture of r.paletteTextures.values()) {
    sources.add(picture.source);
    picture.destroy(false);
  }
  r.paletteTextures.clear();
  for (const source of sources) source.destroy();
}

/** Resolve a cached recolour on first use. The default pony and parts
 * outside the palette always share the unmodified source texture. */
export function ponyTexture(r: RenderStage, part: string, id: PonyId): Texture {
  const base = r.textures[part];
  if (
    id === 'buttercup' ||
    !(PALETTED_PARTS.has(part) || (part === WORN_EARS && base))
  )
    return base;
  const key = `${id}:${part}`;
  const cached = r.paletteTextures.get(key);
  if (cached) return cached;
  if (!base) throw new Error('Missing pony part ' + part);
  if (Object.prototype.hasOwnProperty.call(faceFrames, part))
    printFaces(r, base, id);
  else if (LEG_SHAPES.includes(part)) printLegs(r, id);
  else
    r.paletteTextures.set(key, recolour(r.app.renderer, new Sprite(base), id));
  const print = r.paletteTextures.get(key);
  if (!print) throw new Error('Missing palette print ' + key);
  return print;
}

/** Print the terrain and recolours directly on this GPU. They are already
 * resident, so they never need to spend a slot in the deferred image queue. */
export function preparePrints(r: RenderStage, id: WorldId, pony: PonyId) {
  terrainTexture(r, id);
  for (const part of [...PALETTED_PARTS, WORN_EARS]) ponyTexture(r, part, pony);
  r.terrainTextures.retain(id, r.lastWorld);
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
  const headwear = new Headwear(r.textures, (part) => ponyTexture(r, part, id));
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
