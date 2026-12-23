import { shortCut, cueAt, sceneAge } from '../../catalogue/encores/pace';
import {
  Container,
  Graphics,
  type Renderer,
  type Sprite,
  type Texture,
} from 'pixi.js';
import { Getaway } from '../escape/stage';
import { GROUND_Y } from '../../art/geometry';
import {
  noise,
  type CarnageCue,
  type CarnageFrame,
} from '../../catalogue/escalation';
import { isKitWorld } from '../../catalogue/kits';
import { tourBurst } from './tour-burst';
import { landingStage } from '../../catalogue/encores/procession';
import { bandwagon } from './bandwagon';
import type { BodyPose, CrashFrame } from '../../crash';
import type { GameState } from '../../simulation';
import { SpectatorShow, type Illustration } from '../shows/spectator-show';
import { EncoreShow } from '../shows/encore-show';
import { CombustionEffects } from '../combustion';
import { Spill } from '../viscera/spill';
import { SprayEffects } from '../spray-effects';
import { BossShow } from '../shows/boss-show';
import { ease } from '../motion/easing';
import { CarnageBrush } from './carnage-brush';
import { CarnageAnatomyShow } from './carnage-anatomy-show';
import { CarnageLandingScenes } from './carnage-landing-scenes';
import { carnageLaundry, carnageSpectators } from './carnage-landing-acts';
import { RoadInk, type RoadLens } from './road-ink';

interface Lens extends RoadLens {
  cameraX: number;
}

// Pixi's round steps span at most π / (15√radius) radians. Each chord
// falls short by at most π² / 1800 local units. Keep unit × zoom ≤ 4.5
// for <0.05 device pixels even at RenderBudget's 2× ceiling. Powers of
// two preserve the exact centre line when switching shots or seeking.
function tissueUnit(zoom: number) {
  if (zoom <= 1.125) return 4;
  return zoom <= 2.25 ? 2 : 1;
}

/** Cue kinds that throw fluid, and so run through the spray emitters. */
const SPRAY_KINDS = ['impact', 'ignite', 'confetti', 'release'];

/** An illustrated, additive layer. Every pose is a pure sample of CrashFrame;
 * no tickers, random calls, collision callbacks or audio live in the renderer. */
export class CarnageEffects {
  readonly behind = new Container({ label: 'carnage-ground-and-tissue' });
  readonly front = new Container({ label: 'carnage-illustrated-scenes' });
  readonly getaway: Getaway;
  readonly road: RoadInk;
  private readonly troupe = new Container({ label: 'travelling-theatre' });
  private combustion = new CombustionEffects();
  private readonly spill: Spill;
  private spray: SprayEffects;
  private stains = new Graphics({ label: 'persistent-blood-smears' });
  private spectatorInk = new Graphics({ label: 'spectator-sideshow' });
  private encoreInk = new Graphics({ label: 'spectator-encore' });
  private brush: CarnageBrush;
  private pool: Sprite[];
  private drawings: Graphics;
  private anatomy: CarnageAnatomyShow;
  private scenes: CarnageLandingScenes;
  private sideshow: SpectatorShow;
  private encore: EncoreShow;
  private bossShow: BossShow;
  private density = 1;
  constructor(textures: Record<string, Texture>) {
    this.spill = new Spill(textures);
    this.road = new RoadInk(textures);
    this.spray = new SprayEffects(textures);
    this.getaway = new Getaway(textures);
    // Culling can move small stains across Pixi’s batching threshold. Keep
    // the same transform as they grow, especially at the camera edge.
    this.stains.context.batchMode = 'no-batch';
    const brush = new CarnageBrush(textures);
    this.brush = brush;
    this.pool = brush.pool;
    this.drawings = brush.drawings;
    const illustrate: Illustration = (...args) => brush.art(...args);
    this.anatomy = new CarnageAnatomyShow(brush);
    this.scenes = new CarnageLandingScenes(brush);
    this.sideshow = new SpectatorShow(this.spectatorInk, illustrate);
    this.encore = new EncoreShow(this.encoreInk, illustrate);
    this.bossShow = new BossShow(
      this.drawings,
      illustrate,
      (...args) => brush.mouth(...args),
      (...args) => brush.organ(...args),
      (...args) => brush.ribbon(...args),
    );
    this.behind.addChild(
      this.stains,
      this.spray.ground,
      this.spill.track.view,
      this.spill.wet.view,
      this.spill.spray.view,
      this.combustion.view,
      brush.tissue.mount(),
    );
    this.front.addChild(this.spray.air, this.troupe, this.spill.meat.view);
    this.troupe.addChild(
      this.encore.behind,
      brush.actors,
      this.drawings,
      this.spectatorInk,
      this.encoreInk,
    );
  }
  update(s: GameState, lens: Lens) {
    const {
      gentle,
      reduced,
      budget: { density },
      cameraX,
      w: width,
      zoom,
    } = lens;
    this.stains.visible = !this.road.draw(s, lens);
    this.spill.draw(s.wreck, lens, this.stains.visible);
    this.getaway.draw(s, lens, gentle, reduced, density);
    this.beginFrame(gentle, reduced, density);
    const w = s.wreck,
      frame = w?.carnage;
    this.behind.visible = this.front.visible = !!frame;
    if (w && frame) this.drawFrame(s, w, frame, cameraX, width, zoom);
    else this.spray.reset();
    this.brush.hideUnused();
  }
  reset() {
    this.getaway.view.visible = false;
    this.road.reset();
    this.spill.reset();
    this.encore.reset();
    this.spray.reset();
    this.combustion.reset();
    this.stains.clear();
    this.brush.clear();
    this.spectatorInk.clear();
    this.brush.releaseAll();
  }
  dispose() {
    this.getaway.dispose();
    this.road.dispose();
    this.spill.dispose();
    this.brush.dispose();
    this.spray.dispose();
    this.combustion.dispose();
  }
  prepare(renderer: Renderer, force = false) {
    this.combustion.prepare(renderer, force, this.brush.tissue);
    this.getaway.prepare(renderer, force);
  }
  stats() {
    return {
      allocatedSprites: this.pool.length,
      visibleSprites: this.brush.visible,
      spray: this.spray.stats(),
    };
  }
  /** Empties every layer this class owns and adopts the frame's settings. */
  private beginFrame(gentle: boolean, reduced: boolean, density: number) {
    this.brush.rewind();
    this.combustion.reset();
    this.stains.clear();
    this.brush.clear();
    this.spectatorInk.clear();
    this.encore.reset();
    this.brush.gentle = gentle;
    this.brush.reduced = reduced;
    this.density = density;
  }
  private outside(scene?: CarnageCue) {
    if (scene?.runout === undefined) return false;
    return scene.x < this.brush.left - 661 || scene.x > this.brush.right + 661;
  }
  /** One wreck frame, in the draw order the finished picture depends on. */
  private drawFrame(
    s: GameState,
    w: CrashFrame,
    frame: CarnageFrame,
    cameraX: number,
    width: number,
    zoom: number,
  ) {
    const brush = this.brush;
    brush.time = w.time;
    brush.left = cameraX - width / zoom / 2 - 80;
    brush.right = cameraX + width / zoom / 2 + 80;
    this.spray.begin(
      brush.gentle,
      brush.reduced,
      this.density,
      brush.left,
      brush.right,
    );
    this.combustion.update(
      frame.cues,
      w.time,
      brush.left,
      brush.right,
      brush.reduced,
      brush.gentle,
      this.density,
    );
    const magnet = s.equipment.includes('magnet')
      ? w.bodies.find((b) => b.id === w.focusId)
      : undefined;
    // Large illustrations get first claim on the pool. Optional particles
    // never crowd out the punchline when the renderer reduces its budget.
    const cart = landingStage(w);
    const offscreen = this.outside(cart);
    const scene = offscreen ? undefined : cart;
    const age = scene ? sceneAge(w.time - scene.at, shortCut(w.show)) : 0;
    // While travelling, the controlled piece and physical props belong in
    // front of the performers. Previous films keep their original layering.
    const layer = scene?.carriage ? this.behind : this.front;
    if (this.troupe.parent !== layer) layer.addChild(this.troupe);
    brush.tissue.scale.set(tissueUnit(zoom));
    bandwagon(brush, w, scene, age);
    if (!offscreen) this.stage(s, w, age, scene);
    this.bosses(frame, w);
    this.anatomy.draw(s);
    if (scene)
      this.encore.draw(
        scene,
        scene.at + age,
        brush.gentle,
        brush.reduced,
        this.density,
        brush.left,
        brush.right,
      );
    this.sprayCues(frame, w, magnet);
    this.spray.end();
  }
  /** The landing tableau and its front row, or the washing left behind once
   * the fence's own set has finished playing. */
  private stage(s: GameState, w: CrashFrame, age: number, scene?: CarnageCue) {
    const brush = this.brush;
    if (scene) {
      this.scenes.draw(scene, age, s);
      carnageSpectators(brush, scene, age);
      this.sideshow.draw(scene, scene.at + age, brush.gentle, brush.reduced, {
        left: brush.left,
        right: brush.right,
      });
      return;
    }
    if (w.aftermath?.id === 'fence' && w.time >= cueAt(4.2, shortCut(w.show)))
      carnageLaundry(brush, w.aftermath.anchorX, w.time);
  }
  /** Every recorded boss defeat, each still bound to the body it happened to. */
  private bosses(frame: CarnageFrame, w: CrashFrame) {
    for (const c of frame.cues) {
      if (c.kind !== 'boss') continue;
      this.bossShow.draw(
        c,
        w.time,
        w.bodies.find((b) => b.id === c.bodyId),
        this.brush.gentle,
        this.brush.reduced,
      );
    }
  }
  /** Fluid cues, newest first, so recent spray covers older stains. */
  private sprayCues(frame: CarnageFrame, w: CrashFrame, magnet?: BodyPose) {
    for (let i = frame.cues.length - 1; i >= 0; i--) {
      const c = frame.cues[i];
      if (c && SPRAY_KINDS.includes(c.kind))
        this.sprays(c, w.time - c.at, magnet);
    }
  }
  /** One fluid cue `age` seconds old, with `magnet` as the optional attractor. */
  private sprays(cue: CarnageCue, age: number, magnet?: BodyPose) {
    if (age < 0) return;
    this.spray.cue(cue, age, magnet);
    // Moving droplets can remain visible after their emitter leaves the camera.
    // Only source-local effects use the narrow emitter cull.
    if (cue.x < this.brush.left - 230 || cue.x > this.brush.right + 230) return;
    if (this.stains.visible && age > 0.2 && !cue.contact)
      this.groundStains(cue, age);
    if (cue.kind === 'confetti' && age < 2) this.confettiBurst(cue, age);
  }
  /** Permanent smears at ground level, growing for the first half second. */
  private groundStains(cue: CarnageCue, age: number) {
    const growth = ease((age - 0.2) * 2);
    const g = this.stains;
    for (let i = 0; i < (this.brush.reduced ? 2 : 5); i++) {
      const xx = cue.x + (noise(cue.seed, i + 101) - 0.5) * 150 * cue.power;
      const yy = GROUND_Y + 2 + noise(cue.seed, i + 112) * 13;
      const rx = (12 + noise(cue.seed, i + 120) * 38) * growth;
      const ry = (3 + noise(cue.seed, i + 128) * 6) * growth;
      this.spray.smear(xx, yy, rx * 2.5, ry * 2.8);
      // The offset highlight can reach 3 + 8 units left of a fresh drop.
      const reach = Math.max(11, rx);
      if (xx + reach < this.brush.left || xx - reach > this.brush.right)
        continue;
      g.ellipse(xx, yy, rx, ry).fill({ color: this.brush.red, alpha: 0.8 });
      g.ellipse(xx - 3, GROUND_Y + 1, 8 * growth, 1.6).fill({
        color: this.brush.pink,
        alpha: 0.65,
      });
    }
  }
  /** An earned stunt swaps the usual nine pieces for local souvenirs. */
  private confettiBurst(cue: CarnageCue, age: number) {
    if (cue.special && isKitWorld(cue.world))
      return tourBurst(this.brush, cue, cue.world, age, this.density);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      this.brush.art(
        i % 2 ? 'eye' : 'bone',
        cue.x + Math.cos(a) * age * 150,
        cue.y - 120 * age + age * age * 70,
        18,
        20,
        age * 6 + a,
      );
    }
  }
}
