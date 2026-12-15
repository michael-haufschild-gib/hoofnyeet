import { booksCloud } from '../acts/delivery';
import { Container, Sprite, Texture } from 'pixi.js';
import { sheets, packed, frameAtlas, releaseAtlases } from './atlas';
export { releaseAtlases } from './atlas';
import { Headwear } from '../art/headwear';
import { preparePrints } from './textures';
import type { PonyId } from '../catalogue/cosmetics';
import { worldById, type WorldId } from '../content';
import { SIDESHOW_ART } from '../effects/motion/spectator-motion';
import { Invasion } from '../effects/invasion/stage';
import { hatAsset, hatById } from '../catalogue/cosmetics';
import type { Playbill } from '../acts/casting';
import type { Hat } from '../simulation';
import type { CourseKit, RenderStage } from './layers';
import { courseCast, loadGuests, loadVenue } from './visitors';
import { spritePaths } from './asset-loading';
import { loadStep } from '../load-step';

/** Gore artwork every world shares, loaded once before the first course. */
const CARNAGE_KEYS = [
  'sausage',
  'bouquet',
  'skin',
  'heart',
  'brain',
  'turnstile',
  'droplet',
  'splat',
  'tooth',
];

/** Decode the complete cast and both label faces once before scene assembly. */
export async function loadArtwork(
  r: RenderStage,
  preparing?: () => void,
): Promise<Record<string, Texture>> {
  const art = r.artwork;
  const paths = await loadStep('Sprite list', spritePaths, art.signal);
  const [sprites, atlases] = await Promise.all([
    Promise.all(
      paths.map(async ([key, path]) => [key, await art.load(path)] as const),
    ),
    Promise.all(
      Object.entries(sheets).map(async ([name, frames]) => ({
        frames,
        sheet: await art.load('/arcade/' + name + '.webp'),
      })),
    ),
    fetchHat(r, r.hat),
    loadStep(
      'Course lettering',
      () =>
        Promise.all([
          document.fonts.load('20px "Lilita One"'),
          document.fonts.load('700 20px "Nunito"'),
        ]),
      art.signal,
    ),
    // Start every download before submitting GPU work. Keep any failure in
    // the same retryable operation, even if its pictures arrive later.
    Promise.resolve().then(preparing),
  ]);
  const textures = Object.fromEntries(sprites);
  try {
    for (const { frames, sheet } of atlases)
      frameAtlas(textures, frames, sheet);
    return textures;
  } catch (error) {
    releaseAtlases(textures);
    throw error;
  }
}

/**
 * Loads the shared gore artwork into the renderer's texture table.
 *
 * A renderer disposed mid-flight keeps its table untouched, so a late arrival
 * cannot resurrect destroyed graphics.
 */
function loadCarnageArt(r: RenderStage): Promise<void> {
  return Promise.all(
    CARNAGE_KEYS.map(async (key) => {
      if (packed.has(key)) return;
      const texture = await r.artwork.load(`/art/carnage/${key}.webp`);
      if (!r.disposed) r.textures[key] = texture;
    }),
  ).then(() => {});
}

/**
 * Compiles the headwear glint shader against a throwaway head.
 *
 * Run before a newly chosen hat becomes visible, so the first frame wearing it
 * does not stall on shader compilation. The scratch container and its
 * generated texture are always released.
 */
function warmHatShader(r: RenderStage, hat: Hat) {
  const target = new Container();
  const head = new Sprite({ texture: r.textures.head, anchor: 0.5 });
  head.width = 71;
  head.height = 87;
  const headwear = new Headwear(r.textures);
  target.addChild(head, headwear.view);
  try {
    headwear.fit(hat, head, 'head', false, 0, r.reduced, r.gentle);
    const warmed = r.app.renderer.generateTexture({
      target,
      resolution: 1,
    });
    warmed.destroy(true);
  } finally {
    headwear.dispose();
    target.destroy({ children: true });
  }
}

/**
 * Collects every texture one course needs on the GPU before it starts.
 *
 * Generating the ground strip and the pony recolours is part of the call, so
 * it runs while the loading overlay is still up rather than on the first
 * frame. The world background must already be loaded.
 */
export function levelArtwork(
  r: RenderStage,
  id: WorldId,
  pony: PonyId,
  ability: string,
  bill?: Playbill,
  equipment?: readonly string[],
): Texture[] {
  const backdrop = r.backgrounds.get(id);
  if (!backdrop) throw new Error('Course backdrop unavailable. Try again.');
  preparePrints(r, id, pony, backdrop);
  return [...courseCast(r, id, ability, bill, equipment), backdrop];
}

/** Compiles every effect shader the course uses against the live renderer. */
export function preparePipelines(
  r: RenderStage,
  bill?: Playbill,
  id?: WorldId,
  ability = 'spring',
) {
  r.impactEffects.prepare(r.app.renderer);
  r.carnageEffects.prepare(r.app.renderer);
  r.perkEffects.prepare(r.app.renderer);
  r.combinationShow.prepare(r.app.renderer);
  r.cast?.opera?.prepare(r.app.renderer);
  if (bill?.finale === 'invasion') {
    const show = (r.cast.invasion ??= r.own(new Invasion(r.textures)));
    show.prepare(r.app.renderer, r.scene, r.world);
  }
  r.monocle?.prepare(r.app.renderer);
  r.jet?.prepare(r.app.renderer);
  if (!r.reduced) {
    r.gearShow?.prepare(r.app.renderer, ability);
    r.riot?.prepare(r.app.renderer);
  }
  r.weather?.prepare(r.app.renderer, bill);
  r.projection.prepare(r, r.app.renderer, bill);
  r.scenery?.prepare(r.app.renderer);
  r.atmosphere.prepare(r.app.renderer, id);
}

/** Share a request when preview and game choose the same new hat. */
export async function fetchHat(r: RenderStage, hat: Hat) {
  const definition = hatById(hat);
  if (!definition.extra || r.textures[definition.art]) return;
  const texture = await r.artwork.load(hatAsset(hat));
  if (!r.disposed) r.textures[definition.art] = texture;
}

async function readyExtraHat(r: RenderStage, hat: Hat) {
  const context = r.uploads;
  await fetchHat(r, hat);
  if (r.disposed) return;
  const art = r.textures[hatById(hat).art];
  if (!art) throw new Error('Hat illustration unavailable. Try again.');
  await context.warm(r.app.renderer.prepare, [art]);
  if (r.disposed || context !== r.uploads) return;
  warmHatShader(r, hat);
  r.preparedHats.add(hat);
}

/** Wardrobe previews and a launch can ask for the same extra at once. */
export function prepareHeadwear(r: RenderStage, hat: Hat) {
  if (r.disposed || r.hatReady(hat)) return Promise.resolve();
  const pending = r.hatLoading.get(hat);
  if (pending) return pending;
  const request: Promise<void> = readyExtraHat(r, hat).finally(() => {
    if (r.hatLoading.get(hat) === request) r.hatLoading.delete(hat);
  });
  r.hatLoading.set(hat, request);
  return request;
}

/** Pull in the stage art, one copy of shared parts and a per-level sideshow. */
export async function loadBackdrop(
  r: RenderStage,
  id: WorldId,
  kit?: CourseKit | 'preview',
) {
  // Inspection tools can pose a character on a print without a live course.
  if (kit === 'preview') {
    const print = await r.artwork.load(worldById(id).art);
    if (r.disposed) return;
    r.backgrounds.set(id, print);
    r.bgSprites[0].texture = print;
    return;
  }
  if (!r.carnageLoading) {
    r.carnageLoading = loadCarnageArt(r).catch((error) => {
      r.carnageLoading = undefined;
      throw error;
    });
  }
  await Promise.all([
    r.carnageLoading,
    loadStageArt(r, id),
    loadVenue(r, id),
    kit && r.loadAbility(kit.ability, kit.bill),
    kit && loadGuests(r, kit.ability, kit.bill, kit.equipment),
  ]);
}

function loadStageArt(r: RenderStage, id: WorldId) {
  const props = SIDESHOW_ART[id];
  const boot = 'stomp-' + id;
  const loaded =
    r.backgrounds.has(id) &&
    r.textures[boot] &&
    props.every((key) => r.textures[key]);
  if (r.disposed || loaded) return;
  const pending = r.loading.get(id);
  if (pending) return pending;
  const request = fetchBackdrop(r, id, boot, props).finally(() =>
    r.loading.delete(id),
  );
  r.loading.set(id, request);
  return request;
}

async function fetchBackdrop(
  r: RenderStage,
  id: WorldId,
  boot: string,
  props: readonly string[],
) {
  const [texture, shoe, ...illustrations] = await Promise.all([
    r.artwork.load(worldById(id).art),
    r.artwork.load(`/arcade/${boot}.webp`),
    ...props.map(async (key) => ({
      key,
      illustration: await r.artwork.load(`/art/carnage/${key}.webp`),
    })),
  ]);
  if (r.disposed) return;
  r.backgrounds.set(id, texture);
  r.textures[boot] = shoe;
  for (const { key, illustration } of illustrations)
    r.textures[key] = illustration;
}

/** Load the cloud for equipped and visiting blasts alike. */
export async function loadMushroom(
  r: RenderStage,
  ability: string,
  bill?: Playbill,
) {
  if (!booksCloud(ability, bill) || r.textures['nuclear-cloud']) return;
  const texture = await r.artwork.load('/art/carnage/nuclear-cloud.webp');
  if (!r.disposed) r.textures['nuclear-cloud'] = texture;
}
