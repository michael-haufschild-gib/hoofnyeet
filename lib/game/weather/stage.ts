import {
  Container,
  Mesh,
  type MeshGeometry,
  type Renderer,
  type Shader,
  type Texture,
} from 'pixi.js';
import type { Playbill } from '../acts/casting';
import { isMatinee } from '../acts/openings';
import { selectProgram } from '../effects/shaders/procedural-program';
import { Eyewitness } from '../effects/eyewitness/stage';
import type { ArcadeCast } from '../crew/cast';
import { Radiograph } from '../effects/radiology';
import { TRACK } from '../game-state';
import type { GameState } from '../game-state';
import { stormShot, type StormShot, type WeatherCamera } from './framing';
import { elapsed } from './clock';
import { Bolt } from './bolt';
import { Combustion } from './combustion';
import { Downpour } from './downpour';
import { Martians } from './martians';
import { Inspector } from './inspector';
import { WetLane } from './wet-lane';
import { Windfall } from './windfall';
import { OpeningShow } from './opening/show';

/**
 * Both the hidden display and the first course frame use this selection.
 * Legacy recordings without a playbill can feature any of these actors.
 */
export function weatherCast(bill?: Playbill) {
  return {
    inspector: !bill || bill.opening === 'inspector',
    saucer: !bill || bill.opening === 'saucer',
    witness: !bill || bill.apex === 'witness',
    singer: !bill || 'wipeout' in bill || bill.finale === 'opera',
  };
}

type WeatherMesh = Mesh<MeshGeometry, Shader>;

interface Stage extends WeatherCamera {
  cast: ArcadeCast;
  textures: Record<string, Texture>;
  scene: Container;
  world: Container;
  actors: Container;
  track: Container;
  terrain: Container;
  crowdLayer: Container;
}

/** A sustained note from compression through the first beat of flight. */
function singingTime(s: GameState) {
  if (s.phase === 'compression') return s.phaseTime;
  if (s.phase === 'flight') return s.phaseTime + TRACK.compressionTime;
  return -1;
}

/** Screen space for the cloud and its clothing. The skeleton needs the exact
 * live camera transform so it sits beside the pony in the actors layer. */
export class WeatherStage {
  private readonly back = new Container({ label: 'weather' });
  private readonly burn = new Combustion();
  private readonly rain = new Downpour();
  private readonly bolt = new Bolt();
  private readonly cloud: Inspector;
  private readonly invasion: Martians;
  private readonly witness: Eyewitness;
  private readonly surface: WetLane;
  private readonly wind: Windfall;
  private readonly cutaway: Radiograph;
  private readonly openings: OpeningShow;
  private bound = new WeakSet<WeatherMesh>();
  private painted = new WeakSet<WeatherMesh>();
  private pending: WeatherMesh[] = [];

  constructor(r: Stage) {
    this.openings = new OpeningShow(r.textures);
    this.cloud = new Inspector(r.textures);
    this.invasion = new Martians(r.textures);
    this.surface = new WetLane(r);
    this.wind = new Windfall(r.textures);
    this.cutaway = new Radiograph(r.textures);
    this.witness = new Eyewitness(r.textures);
    r.cast.witness = this.witness;
    r.scene.addChildAt(this.witness.sky, r.scene.getChildIndex(r.world));
    r.world.addChildAt(
      this.witness.leash,
      r.world.getChildIndex(r.cast.parade.wake),
    );
    this.back.addChild(
      this.rain.view,
      this.cloud.view,
      this.invasion.view,
      this.burn.view,
      this.bolt.view,
    );
    r.world.addChildAt(this.surface.view, r.world.getChildIndex(r.track));
    r.scene.addChildAt(this.back, r.scene.getChildIndex(r.world));
    r.scene.addChildAt(this.openings.view, r.scene.getChildIndex(r.world));
    r.scene.addChildAt(this.wind.view, r.scene.getChildIndex(r.world) + 1);
    r.actors.addChildAt(this.cutaway.view, r.actors.getChildIndex(r.pony) + 1);
    this.reset();
  }
  private meshes(bill?: Playbill, soloist?: WeatherMesh) {
    const { inspector, saucer, witness, singer } = weatherCast(bill);
    const cast: WeatherMesh[] = [];
    if (isMatinee(bill?.opening))
      cast.push(this.openings.meshFor(bill.opening));
    if (inspector || saucer) cast.push(this.burn.view);
    if (inspector) cast.push(this.rain.view, this.bolt.view, this.cloud.view);
    if (saucer) cast.push(this.invasion.ray.view);
    if (witness) cast.push(this.witness.iris);
    // OperaTheatre lends the mesh for this pass and owns its lifetime.
    if (singer && soloist) cast.push(soloist);
    if (inspector) cast.push(this.surface.view);
    return cast;
  }

  prepare(renderer: Renderer, bill?: Playbill, singer?: WeatherMesh) {
    if (!('gl' in renderer)) return;
    const cast = this.meshes(bill, singer);
    for (const mesh of cast) {
      if (mesh.shader && !this.bound.has(mesh)) {
        selectProgram(renderer, mesh.shader);
        renderer.shader.bind(mesh.shader, true);
      }
    }
    // A cancelled launch can finish binding without reaching its first paint.
    // Keep that work but only submit draws for the current cast.
    for (const mesh of cast) this.bound.add(mesh);
    this.pending = cast.filter((mesh) => !this.painted.has(mesh));
  }
  /** The driver specializes for the display surface and textures bound at
   * first draw. Match the order of the live scene, with the wet lane after
   * a course batch. The bolt has no area until a strike, so these borrow
   * one tiny quad. */
  firstPaint(scene: Container) {
    if (!this.pending.length) return;
    const sky = new Container({ label: 'sky-proof' });
    const ground = new Container({ label: 'ground-proof' });
    const geometry = this.cloud.view.geometry;
    for (const { shader } of this.pending) {
      if (!shader) continue;
      const patch = new Mesh({ geometry, shader });
      patch.position.set(5, 5);
      patch.scale.set(6);
      const layer = shader === this.surface.view.shader ? ground : sky;
      layer.addChild(patch);
    }
    // Pixi culls a zero-alpha container. This reaches the GPU, but rounds
    // to transparent black in Pixi's premultiplied 8-bit mesh colour.
    ground.alpha = 1 / 4096;
    scene.addChildAt(sky, 0);
    scene.addChild(ground);
    for (const mesh of this.pending) this.painted.add(mesh);
    this.pending.length = 0;
    return {
      sky,
      ground,
      destroy() {
        sky.destroy({ children: true });
        ground.destroy({ children: true });
      },
    };
  }

  restoreGraphics() {
    this.bound = new WeakSet();
    this.painted = new WeakSet();
    this.pending.length = 0;
  }
  reset() {
    this.openings.view.visible = false;
    this.parkCloud();
  }
  private parkCloud() {
    this.surface.reset();
    this.back.visible = this.wind.view.visible = false;
    this.cutaway.view.park();
  }

  private drawSaucer(r: WeatherCamera, shot: StormShot) {
    this.wind.view.visible =
      this.bolt.view.visible =
      this.rain.view.visible =
        false;
    this.surface.reset();
    if (this.back.visible) {
      this.invasion.draw(r, shot);
      this.burn.draw(
        shot,
        r.framing?.subjectZoom ?? r.zoom,
        r.reduced,
        r.budget.density,
      );
    }
  }
  private drawStorm(
    r: WeatherCamera,
    shot: StormShot,
    s: GameState,
    ground: number,
  ) {
    if (this.back.visible) {
      const { reduced, budget } = r;
      this.cloud.draw(shot, singingTime(s), reduced);
      const foot = this.rain.draw(
        shot,
        Math.min(ground, r.h + 12),
        reduced,
        budget.density,
      );
      this.surface.draw(
        r,
        shot,
        this.cloud.print(shot),
        foot,
        s.phase === 'runup',
      );
      this.burn.draw(
        shot,
        r.framing?.subjectZoom ?? r.zoom,
        reduced,
        budget.density,
      );
      this.bolt.draw(shot, reduced);
    } else this.surface.reset();
  }

  draw(r: WeatherCamera, s: GameState, now: number, ground: number) {
    if (isMatinee(s.bill?.opening)) {
      this.parkCloud();
      this.openings.draw(r, s, now, s.bill.opening);
      return;
    }
    this.openings.view.visible = false;
    const sky = s.weather;
    const wet = elapsed(now, sky?.soaked);
    if (
      !sky ||
      s.phase === 'title' ||
      (wet > 2.92 && (!sky.reversal || s.wreck))
    ) {
      this.reset();
      return;
    }
    const shot = stormShot(r, s, sky, now);
    const saucer = s.bill?.opening === 'saucer';
    this.invasion.view.visible = saucer;
    this.cloud.view.visible = !saucer;
    this.back.visible = wet < 2.3;
    if (saucer) this.drawSaucer(r, shot);
    else this.drawStorm(r, shot, s, ground);
    this.cutaway.draw(r, shot.strike);
    if (!saucer) {
      this.wind.view.visible = true;
      this.wind.draw(shot, r, s.failed);
    }
    return this.back.visible ? shot : undefined;
  }

  dispose() {
    this.restoreGraphics();
    this.openings.dispose();
    this.witness.dispose();
    for (const mesh of this.meshes()) {
      mesh.shader?.destroy();
      mesh.geometry.destroy(true);
      mesh.destroy();
    }
  }
}
