import { linkLights } from '../effects/riot/lights';
import {
  Container,
  Graphics,
  Mesh,
  type MeshGeometry,
  Rectangle,
  type Renderer,
  type Shader,
  Texture,
} from 'pixi.js';
import { FaceInk } from './wreck/face-ink';
import { isMatinee } from '../acts/openings';
import { openingMesh } from '../weather/opening/show';
import type { WorldId } from '../content';
import type { CourseKit, RenderStage } from './layers';
import { weatherCast } from '../weather/stage';
import { Soprano } from '../effects/opera/face';
import { Monocle } from '../effects/opera/monocle';
import { StageScenery } from '../effects/scenery/stage';
import {
  linkScene,
  proceduralProgram,
  selectProgram,
} from '../effects/shaders/procedural-program';
import {
  linkAtmosphere,
  WorldAtmosphere,
} from '../effects/shaders/world-atmosphere';
import { linkJet } from '../effects/shaders/coin-jet';
import { SCENE_MESH_VERTEX } from '../effects/shaders/scene-mesh';
import { warmTexture } from '../effects/shaders/texture-print';
import { bolus } from '../effects/viscera/bolus';
import { hasPlate } from '../effects/gear/motion';
import { PLATES } from '../effects/gear/plates';
import { burstProgram } from '../effects/comic-burst';
import { linkFluid } from '../effects/splatter/fluid';
import { lensProgram } from '../effects/ability-lens';
import { combustionProgram } from '../effects/combustion';
import { tissueProgram } from '../effects/slapstick/tissue';
import { portraitMesh } from '../effects/eyewitness/eye';
import { prepareSpray } from '../effects/spray-effects';
import { Jam } from '../effects/escape/jam';
import { Plasma } from '../effects/shaders/plasma';
import { Bolt } from '../weather/bolt';
import { Combustion } from '../weather/combustion';
import { Downpour } from '../weather/downpour';
import { Inspector } from '../weather/inspector';
import { WetLane } from '../weather/wet-lane';

/** A cold launch can share assembly with a wardrobe preview or another course. */
export interface CourseLaunch {
  id: WorldId;
  signal: AbortSignal;
  kit?: CourseKit;
}

type Effects = Pick<
  RenderStage,
  'impactEffects' | 'carnageEffects' | 'perkEffects' | 'atmosphere'
>;

// TextureUploads is replaced even when the browser restores the same GL
// object. A previous context's successful submission cannot warm this one.
const landingReady = new WeakSet<RenderStage['uploads']>();

/** True once this context has drawn the unbatched field, spray and face.
 * A course can then cull offscreen ground even on its first frame. */
export function hasLandingDisplay(stage: RenderStage) {
  return landingReady.has(stage.uploads);
}

function landingBatches(container: Container) {
  const field = new Graphics().rect(0, 0, 6, 6).fill('white');
  field.context.batchMode = 'no-batch';
  container.addChild(field);
  prepareSpray(container);
}

/** A wardrobe preview, cancelled launch or restored context can miss the
 * hidden display pass. Exercise its two Pixi layouts and the detached head
 * on a small temporary target without touching the visible, paused pose. */
export function prepareLandingDisplay(
  stage: RenderStage,
  id: WorldId,
  kit: CourseKit,
) {
  const { renderer } = stage.app;
  if (!('gl' in renderer) || hasLandingDisplay(stage)) return;
  linkEffects(renderer, stage, { id, kit });
  const target = new Container();
  const { view } = new FaceInk(Texture.WHITE);
  try {
    selectProgram(renderer, view.shader);
    view.position.set(4, 4);
    view.scale.set(6);
    target.addChild(view);
    landingBatches(target);
    warmTexture(renderer, {
      target,
      frame: new Rectangle(0, 0, 8, 8),
      resolution: 1,
    });
    landingReady.add(stage.uploads);
  } finally {
    releaseDisplay([view]);
    target.destroy({ children: true });
  }
}

/** Probe each live target once, even when assembly overlaps a course change.
 * Effects own their warmed state and check for newly arrived art on reuse. */
export function prepareTargets(
  renderer: Renderer,
  effects: Effects,
  id: WorldId,
  kit?: CourseKit,
) {
  effects.impactEffects.prepare(renderer, kit?.ability);
  effects.carnageEffects.prepare(renderer);
  effects.perkEffects.prepare(renderer, kit?.equipment);
  effects.atmosphere.prepare(renderer, id);
}

function bookDisplay(
  bill: CourseKit['bill'],
  actor: (mesh: WetLane['view']) => void,
  textures: { barometer: Texture; singed: Texture },
) {
  const cast = weatherCast(bill);
  if (isMatinee(bill?.opening)) actor(openingMesh(bill.opening));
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
  return cast;
}

/** Pixi caches programs by shader source. Drivers can additionally specialise
 * them by render target, blend state and vertex layout. Submit a small pass on
 * the hidden course canvas while the illustrations download. No game frame,
 * live effect or random number stream is touched. */
export async function prepareDisplay(
  stage: RenderStage,
  launch: CourseLaunch,
  submit: <T>(work: () => T) => T,
) {
  const active = () => !stage.disposed && !launch.signal.aborted;
  if (!active()) return;
  const { renderer } = stage.app;
  if (!('gl' in renderer)) return;
  const bill = launch.kit?.bill;
  const container = new Container({ alpha: 1 / 4096 });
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
      selectProgram(renderer, source.shader);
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
    const cast = bookDisplay(bill, actor, textures);
    scenery = StageScenery.sample(container, Texture.WHITE);
    selectProgram(renderer, scenery.view.shader);
    atmosphere = new WorldAtmosphere();
    patch(atmosphere.view);
    // The frame behind the first kick and the later duet are both live
    // display draws. Linking these shaders alone can still stall mid-play.
    if (cast.singer) actor(new Soprano(Texture.WHITE).view);
    actor(new Monocle().view);
    if (cast.inspector) patch(ground);
    landingBatches(container);
    const pending = submit(() =>
      queuePrograms(stage, container, launch, active),
    );
    if (pending) await pending;
    if (active()) {
      submit(() => {
        renderer.render({ container, clear: false });
        // A hidden canvas may not submit until the next visible composite.
        renderer.gl.flush();
      });
      landingReady.add(stage.uploads);
    }
  } finally {
    scenery?.dispose();
    atmosphere?.dispose();
    container.destroy({ children: true });
    releaseDisplay(meshes);
  }
}

function releaseDisplay(meshes: Mesh<MeshGeometry, Shader>[]) {
  for (const mesh of meshes) {
    mesh.shader?.destroy();
    mesh.geometry.destroy(true);
    mesh.destroy();
  }
}

// Our Pixi 8.16 precompile patch retains the native handles until the
// first draw. Only the shader system owns their deletion and link checks.
interface LinkQueue {
  _linking?: ReadonlyMap<number, { webGLProgram: WebGLProgram }>;
}

function queuePrograms(
  stage: RenderStage,
  container: Container,
  launch: CourseLaunch,
  active: () => boolean,
) {
  const { renderer } = stage.app;
  if (!('gl' in renderer)) return;
  const { gl } = renderer;
  const status = gl.getExtension?.(
    'KHR_parallel_shader_compile',
  )?.COMPLETION_STATUS_KHR;
  const shader: typeof renderer.shader & LinkQueue = renderer.shader;
  for (const mesh of container.children) {
    if (mesh instanceof Mesh && mesh.shader?.glProgram)
      shader?.precompile(mesh.shader.glProgram);
  }
  linkEffects(renderer, stage, launch);
  if (status === undefined || !shader?._linking?.size) return;
  gl.flush();
  const pending = Array.from(shader._linking.values(), (p) => p.webGLProgram);
  return waitForPrograms(gl, pending, status, active);
}

// The scene's first offscreen passes can otherwise stop the guide
// again for each filter as soon as the illustrations finish.
function linkEffects(
  renderer: Renderer,
  stage: RenderStage,
  launch: Pick<CourseLaunch, 'id' | 'kit'>,
) {
  linkScene(renderer, burstProgram);
  linkScene(renderer, lensProgram());
  linkScene(renderer, combustionProgram());
  linkScene(renderer, tissueProgram);
  linkAtmosphere(renderer, launch.id);
  linkJet(renderer);
  if (!stage.reduced && !stage.gentle) linkFluid(renderer);
  if (!stage.gentle)
    linkScene(renderer, proceduralProgram(SCENE_MESH_VERTEX, bolus));
  if (!stage.reduced) {
    const power = launch.kit?.ability;
    if (power && hasPlate(power))
      linkScene(renderer, proceduralProgram(SCENE_MESH_VERTEX, PLATES[power]));
    linkLights(renderer);
  }
}

// Give the guide and Back a turn while the driver compiles. Reading
// LINK_STATUS here can stall WebKit for a second. Keep the normal Pixi
// draw and its real error checks even if a driver never reports completion.
async function waitForPrograms(
  gl: WebGLRenderingContext,
  pending: WebGLProgram[],
  status: number,
  active: () => boolean,
) {
  let expired = false;
  const timeout = setTimeout(() => {
    expired = true;
  }, 1200);
  // Stop at the first unfinished link. A timer tick only needs one
  // trip to the GPU process if the whole queue is still busy.
  try {
    for (const program of pending) {
      while (true) {
        if (expired || !active() || gl.isContextLost()) return;
        if (gl.getProgramParameter(program, status) !== false) break;
        await new Promise((resume) => setTimeout(resume, 8));
      }
    }
  } finally {
    clearTimeout(timeout);
  }
}
