import {
  Container,
  Graphics,
  Mesh,
  type MeshGeometry,
  type Renderer,
  type Shader,
  Texture,
} from 'pixi.js';
import { FaceInk } from './wreck/face-ink';
import type { Playbill } from '../acts/casting';
import { weatherCast } from '../weather/stage';
import { Soprano } from '../effects/opera/face';
import { Monocle } from '../effects/opera/monocle';
import { StageScenery } from '../effects/scenery/stage';
import { WorldAtmosphere } from '../effects/shaders/world-atmosphere';
import { portraitMesh } from '../effects/eyewitness/eye';
import { CombustionEffects } from '../effects/combustion';
import { comicBurst } from '../effects/comic-burst';
import { ImpactLens } from '../effects/impact-lens';
import { RocketExhaust } from '../effects/rocket-exhaust';
import { portalVortex } from '../effects/shaders/portal-vortex';
import { prepareFilters } from '../effects/shaders/prepare-pipelines';
import { prepareSpray } from '../effects/spray-effects';
import { Jam } from '../effects/escape/jam';
import { Plasma } from '../effects/shaders/plasma';
import { Bolt } from '../weather/bolt';
import { Combustion } from '../weather/combustion';
import { Downpour } from '../weather/downpour';
import { Inspector } from '../weather/inspector';
import { WetLane } from '../weather/wet-lane';

function prepareTargets(renderer: Renderer) {
  for (const build of [
    comicBurst,
    portalVortex,
    () => new ImpactLens().filter,
  ]) {
    const filter = build();
    try {
      prepareFilters(renderer, [filter]);
    } finally {
      filter.destroy();
    }
  }
  for (const Effect of [CombustionEffects, RocketExhaust]) {
    const effect = new Effect();
    try {
      effect.prepare(renderer);
    } finally {
      effect.dispose();
      effect.view.destroy({ children: true });
    }
  }
}

/** Pixi caches programs by shader source. Drivers can additionally specialise
 * them by render target, blend state and vertex layout. Submit a small pass on
 * the hidden course canvas while the illustrations download. No game frame,
 * live effect or random number stream is touched. */
export function prepareDisplay(renderer: Renderer, bill?: Playbill) {
  if (!('gl' in renderer)) return;
  const container = new Container({ alpha: 1 / 4096 });
  const cast = weatherCast(bill);
  const textures = { barometer: Texture.WHITE, singed: Texture.WHITE };
  const meshes: Mesh<MeshGeometry, Shader>[] = [];
  let atmosphere: WorldAtmosphere | undefined;
  let scenery: StageScenery | undefined;
  try {
    const ground = new WetLane({
      terrain: container,
      crowdLayer: container,
      textures,
    }).view;
    meshes.push(ground);
    // A strike normally starts with a zero-area bolt. Borrow the wet lane's
    // quad for the weather and the witness, as on the opening frame.
    const patch = (source: typeof ground) => {
      const mesh = new Mesh({
        geometry: ground.geometry,
        shader: source.shader,
      });
      mesh.position.set(5, 5);
      mesh.scale.set(6);
      container.addChild(mesh);
    };
    const actor = (mesh: typeof ground) => {
      meshes.push(mesh);
      patch(mesh);
    };
    if (cast.inspector || cast.saucer) actor(new Combustion().view);
    if (cast.inspector) {
      actor(new Downpour().view);
      actor(new Bolt().view);
    }
    if (cast.saucer) actor(new Plasma().view);
    actor(new Jam().view);
    actor(new FaceInk(Texture.WHITE).view);
    if (cast.inspector) actor(new Inspector(textures).view);
    if (cast.witness) actor(portraitMesh(Texture.WHITE));
    scenery = StageScenery.sample(container, Texture.WHITE);
    atmosphere = new WorldAtmosphere();
    patch(atmosphere.view);
    // The frame behind the first kick and the later duet are both live
    // display draws. Linking these shaders alone can still stall mid-play.
    actor(new Soprano(Texture.WHITE).view);
    actor(new Monocle().view);
    const field = new Graphics().rect(0, 0, 6, 6).fill('white');
    field.context.batchMode = 'no-batch';
    container.addChild(field);
    if (cast.inspector) patch(ground);
    prepareSpray(container);
    renderer.render({ container, clear: false });
    // WebGL1 has no later fence. Submit the display pass before switching
    // targets so the driver can work while the illustrations arrive.
    if (!renderer.gl.fenceSync) renderer.gl.flush();
    prepareTargets(renderer);
    atmosphere.prepare(renderer);
    // A hidden canvas may not submit until the next visible composite.
    renderer.gl.flush();
  } finally {
    scenery?.dispose();
    atmosphere?.dispose();
    container.destroy({ children: true });
    for (const mesh of meshes) {
      mesh.shader?.destroy();
      mesh.geometry.destroy(true);
      mesh.destroy();
    }
  }
}
