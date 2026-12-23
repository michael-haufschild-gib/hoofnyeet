import { Riot } from '../effects/riot/stage';
import { GearShow } from '../effects/gear/stage';
import { Deluge } from '../effects/deluge/stage';
import { Graphics, Rectangle, Sprite, Texture } from 'pixi.js';
import { CoinJet } from '../effects/shaders/coin-jet';
import { Monocle } from '../effects/opera/monocle';
import { OperaTheatre } from '../effects/opera/stage';
import { OperatingTheatre } from '../effects/surgery/stage';
import { StageScenery } from '../effects/scenery/stage';
import { WeatherStage } from '../weather/stage';
import { Gnashers } from '../art/jaws/gnashers';
import { Headwear } from '../art/headwear';
import { CarnageEffects } from '../effects/slapstick/carnage-effects';
import { ImpactEffects } from '../effects/impact-effects';
import { PerkEffects } from '../effects/perk-effects';
import { RoutineShow } from '../effects/shows/routine-show';
import { CombinationShow } from '../effects/shows/combination-show';
import { WorldAtmosphere } from '../effects/shaders/world-atmosphere';
import { ROCKET_ART } from '../art/rocket-rig';
import { Surrender } from '../art/spine/surrender';
import { Coat } from '../art/spine/coat';
import { LEG_SIZE } from '../art/geometry';
import type { RenderStage } from './layers';
import { prepareTargets, type CourseLaunch } from './display-pipelines';
import { FocusMarker } from './focus-marker';
import { Mayhem } from '../mayhem/stage';

/** Pony sprites in painting order, back to front. */
const PONY_PART_ORDER = [
  'tail',
  'backLeg1',
  'frontLeg1',
  'torso',
  'backLeg2',
  'frontLeg2',
  'head',
];

/** Accessory sprites, created hidden and revealed by the per-frame pose. */
const GEAR_KEYS = [
  'jetpack',
  'wing-left',
  'wing-right',
  'magnetic-horseshoe',
  'ghost-portal-ring',
  'tnt',
];

/** Accessory anchors that differ from the centred default. */
const GEAR_ANCHORS: Record<string, readonly [number, number]> = {
  jetpack: [ROCKET_ART.anchor.x, ROCKET_ART.anchor.y],
  'wing-left': [0.83, 0.76],
  'wing-right': [0.17, 0.76],
  'magnetic-horseshoe': [0.5, 0.95],
};

/**
 * Attaches the layer containers to the stage in painting order.
 *
 * The order set here is the scene's depth order and every later insertion is
 * positioned relative to it, so changing it changes what covers what.
 */
export function buildSceneGraph(r: RenderStage) {
  r.app.stage.addChild(r.scene, r.cast.overlay);
  r.scene.addChild(r.background, r.world);
  r.world.addChild(
    r.terrain,
    r.crowdLayer,
    r.track,
    r.decor,
    r.shadow,
    r.waitingProps,
    r.cast.parade.wake,
    r.special.back,
    r.actors,
    r.fx,
    r.special.front,
  );
}

/**
 * Creates the effect owners and splices their layers around the actors.
 *
 * Requires the sprite atlas to be loaded, because each owner keeps the
 * textures it was handed. The full-scene lens filter is installed here, so the
 * filter area must be resized with the canvas afterwards.
 */
function buildEffects(r: RenderStage) {
  const impactEffects = r.own(new ImpactEffects(r.app.renderer, r.textures));
  r.scene.filters = [impactEffects.lens.filter, impactEffects.breach.filter];
  r.scene.filterArea = new Rectangle(0, 0, r.w, r.h);
  const cloud = r.textures['bean-propulsion-cloud'];
  if (!cloud) throw new Error('Propulsion artwork missing. Try again.');
  const perkEffects = r.own(new PerkEffects(cloud));
  const carnageEffects = r.own(new CarnageEffects(r.textures));
  const routineShow = new RoutineShow(r.textures);
  const combinationShow = new CombinationShow(r.textures);
  const atmosphere = r.own(new WorldAtmosphere());
  r.world.addChildAt(routineShow.behind, r.world.getChildIndex(r.actors));
  // Don't bury the verdict under a foreground kidney or a blood spray.
  // Controls and the active rider marker still take precedence.
  r.app.stage.addChildAt(
    routineShow.front,
    r.app.stage.getChildIndex(r.cast.overlay),
  );
  r.app.stage.addChildAt(
    r.breakout,
    r.app.stage.getChildIndex(routineShow.front),
  );
  // The front of the road can bleed under a distance sign or the rider.
  r.world.addChildAt(carnageEffects.road.view, r.world.getChildIndex(r.decor));
  r.world.addChildAt(carnageEffects.behind, r.world.getChildIndex(r.actors));
  r.fx.addChild(carnageEffects.front);
  r.fx.addChild(combinationShow.view);
  r.scene.addChild(carnageEffects.getaway.view);
  // Let the real head, hat and paddles interrupt the funeral.
  r.scene.addChild(r.cast.boss.sendoff);
  r.world.addChildAt(perkEffects.behind, r.world.getChildIndex(r.actors));
  r.world.addChildAt(impactEffects.backdrop, r.world.getChildIndex(r.actors));
  r.fx.addChild(impactEffects.container);
  return {
    impactEffects,
    perkEffects,
    carnageEffects,
    routineShow,
    combinationShow,
    atmosphere,
  };
}

/** Publish the assembled effects together only after every constructor succeeds. */
export function assembleScene(r: RenderStage, launch?: CourseLaunch) {
  const effects = buildEffects(r);
  r.terrain.addChild(r.groundBase);
  // The distance is painted on the near rail, in front of ground splashes.
  r.world.addChildAt(r.landingLabel, r.world.getChildIndex(r.actors));
  // Assign the real print at draw time. Assembly can finish before a course
  // arrives, or without any course at all for the wardrobe.
  const scenery = r.own(new StageScenery(r, Texture.WHITE));
  buildActors(r, effects.perkEffects);
  buildDecor(r);
  buildEquipment(r);
  const head = r.ponyParts.head;
  if (head)
    r.surrender = r.pony.addChildAt(
      new Surrender(r.textures),
      r.pony.getChildIndex(head),
    );
  const paint = (part: string) => r.ponyTexture(part);
  const headwear = r.own(new Headwear(r.textures, paint));
  const crashHeadwear = r.own(new Headwear(r.textures, paint));
  r.pony.addChild(headwear.view);
  r.actors.addChild(crashHeadwear.view);
  const gnashers = r.own(new Gnashers(r.textures));
  r.world.addChildAt(gnashers.view, r.world.getChildIndex(r.decor));
  const opera = r.own(new OperaTheatre(r.textures));
  r.cast.opera = opera;
  r.scene.addChildAt(opera.view, r.scene.getChildIndex(r.world));
  r.cast.overlay.addChildAt(opera.response, 0);
  r.cast.overlay.addChildAt(opera.words, 0);
  const deluge = r.own(new Deluge(r.textures));
  r.world.addChildAt(deluge.road.back, r.world.getChildIndex(r.actors));
  r.app.stage.addChildAt(
    deluge.road.front,
    r.app.stage.getChildIndex(effects.routineShow.front),
  );
  r.world.addChildAt(deluge.view, r.world.getChildIndex(deluge.road.back));
  r.world.addChildAt(deluge.balcony.lens, r.world.getChildIndex(r.fx));
  const gearShow = r.own(new GearShow(r.textures));
  r.world.addChildAt(gearShow.view, r.world.getChildIndex(r.actors));
  // Keep the riders above the rear stunt art and boost cloud, still
  // behind Buttercup and the foreground hand of every trick.
  r.world.setChildIndex(
    r.cast.parade.wake,
    r.world.getChildIndex(r.actors) - 1,
  );
  r.world.addChildAt(gearShow.props.view, r.world.getChildIndex(r.fx));
  const riot = r.own(new Riot(r.textures));
  r.world.addChildAt(riot.wings, r.world.getChildIndex(r.actors));
  r.world.addChildAt(riot.air.view, r.world.getChildIndex(r.fx));
  r.world.addChildAt(riot.apron, r.world.getChildIndex(r.fx));
  const jet = r.own(new CoinJet());
  r.world.addChildAt(jet.view, r.world.getChildIndex(r.actors));
  const monocle = r.own(new Monocle());
  r.world.addChildAt(monocle.view, r.world.getChildIndex(r.actors));
  const mayhem = r.own(new Mayhem(r));
  // The surgeon keeps operating in front of whatever has just collapsed.
  const ward = r.own(new OperatingTheatre(r.textures));
  r.cast.surgery = ward;
  r.world.addChildAt(ward.view, r.world.getChildIndex(r.actors));
  const weather = r.own(new WeatherStage(r));
  if (launch && !launch.signal.aborted) {
    // The real filters are now available. Submit before the upload queue
    // starts. WebGL1 has no later fence to flush these offscreen draws.
    const renderer = r.app.renderer;
    prepareTargets(renderer, effects, launch.id, launch.kit);
    if ('gl' in renderer && !renderer.gl.fenceSync) renderer.gl.flush();
  }
  return {
    ...effects,
    scenery,
    headwear,
    crashHeadwear,
    weather,
    gnashers,
    monocle,
    jet,
    gearShow,
    riot,
    deluge,
    mayhem,
  };
}

// A cut in mid-wreck can leave the intact horse and distant props detached.
// Return the rig to Pixi for the usual costume and geometry cleanup.
function releaseActors(r: RenderStage) {
  if (!r.pony.parent) r.actors.addChild(r.pony);
  for (const body of r.bodySprites.values()) body.destroy();
  r.bodySprites.clear();
}

/**
 * Assembles the pony rig and the marker that names it during a wreck.
 *
 * Legs start straight and swap paintings at the knee. Tint the far pair so the
 * near pair reads in front of the body.
 */
export function buildActors(r: RenderStage, perks = r.perkEffects) {
  for (const key of PONY_PART_ORDER) {
    const part = key.includes('Leg') ? 'straightLeg' : key;
    const sprite = new Sprite({ texture: r.textures[part], label: key });
    sprite.anchor.set(0.5, key.includes('Leg') ? LEG_SIZE.anchorY : 0.5);
    if (key.endsWith('Leg1')) sprite.tint = 0xc6bca5;
    r.pony.addChild(sprite);
    r.ponyParts[key] = sprite;
  }
  r.coat = new Coat(r.pony, r.ponyParts, (name) => r.ponyTexture(name));
  r.pony.addChildAt(r.aura, 0);
  const locator = new FocusMarker(r.playerMarker, r.playerLabel);
  r.actors.addChild(r.pony, perks.attached, locator.outline);
  r.own({ dispose: () => releaseActors(r) });
  r.fx.addChild(perks.front);
  // Keep the label crisp through camera moves and impact filters. Crew
  // reactions and timing prompts still have the last word.
  r.app.stage.addChildAt(locator, r.app.stage.getChildIndex(r.cast.overlay));
}

/** Creates the reusable scoring rings and roadside hazard props. */
export function buildDecor(r: RenderStage) {
  for (let i = 0; i < 3; i++) {
    const ring = new Graphics()
      .circle(0, 0, 65)
      .stroke({ color: 0x755d2b, width: 12 })
      .circle(0, 0, 65)
      .stroke({ color: 0xffd56b, width: 8 })
      .arc(0, 0, 65, Math.PI, Math.PI * 1.85)
      .stroke({ color: 0xfff7d0, width: 3 })
      .circle(0, 0, 76)
      .stroke({ color: 0xfff2ca, width: 2, alpha: 0.6 })
      .star(0, 0, 4, 17, 6)
      .fill({ color: 0xffeb9d, alpha: 0.9 });
    r.decor.addChild(ring);
    r.ringSprites.push(ring);
  }
  for (let i = 0; i < 12; i++) {
    const sprite = new Sprite(r.textures.cube);
    sprite.anchor.set(0.5, 1);
    r.decor.addChild(sprite);
    r.courseProps.push(sprite);
  }
  r.decor.addChild(r.roadshow);
}

/** Inserts one accessory at the depth its silhouette needs within the rig. */
function addGear(r: RenderStage, key: string, sprite: Sprite) {
  // The ghosts orbit behind the entire horse. Their painted rim swings
  // straight through the eyes if it shares the foreground accessory layer.
  if (key === 'ghost-portal-ring') r.pony.addChildAt(sprite, 0);
  else if (key === 'wing-right' && r.ponyParts.torso)
    r.pony.addChildAt(sprite, r.pony.getChildIndex(r.ponyParts.torso));
  // A tucked forehoof swings the shoe across her face during a bite.
  else if (
    (key === 'wing-left' || key === 'magnetic-horseshoe') &&
    r.ponyParts.head
  )
    r.pony.addChildAt(sprite, r.pony.getChildIndex(r.ponyParts.head));
  else r.pony.addChild(sprite);
}

/**
 * Creates every accessory sprite hidden, so the per-frame pose only has to
 * toggle visibility rather than allocate.
 *
 * Must run after the pony rig exists, because the wings are inserted relative
 * to the torso and head.
 */
export function buildEquipment(r: RenderStage) {
  for (const key of GEAR_KEYS) {
    const sprite = new Sprite(r.textures[key]);
    const anchor = GEAR_ANCHORS[key] ?? [0.5, 0.5];
    sprite.anchor.set(anchor[0], anchor[1]);
    sprite.visible = false;
    addGear(r, key, sprite);
    r.gear[key] = sprite;
  }
}

/** Rebuild and re-arm the same owners that were assembled on this canvas. */
export function restoreEffects(r: RenderStage) {
  r.impactEffects.restoreGraphics(r.app.renderer);
  r.carnageEffects.prepare(r.app.renderer, true);
  r.perkEffects.restoreGraphics(r.app.renderer);
  r.routineShow.restoreGraphics();
  r.cast.restoreGraphics();
  r.combinationShow.restoreGraphics();
  r.scenery?.restoreGraphics();
  r.weather?.restoreGraphics();
  r.projection.restore(r.app.renderer);
  r.monocle?.restoreGraphics();
  r.jet?.restoreGraphics();
  r.gearShow?.restoreGraphics();
  r.riot?.restoreGraphics();
  r.mayhem?.restoreGraphics();
  r.deluge?.balcony.splatter.restoreGraphics();
  r.gnashers?.sign.restoreGraphics();
  r.atmosphere.restoreGraphics();
}
