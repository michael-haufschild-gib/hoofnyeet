import type { Container, Renderer, Sprite, Texture } from 'pixi.js';
import type { GameState } from '../game-state';
import { supporter } from '../renderer/grandstand';
import { Runoff } from '../effects/splatter/runoff';
import { Snowfall } from '../festive/snowfall';
import { Street } from '../festive/street';
import { Bubble } from './bubble';
import { Demolition } from './demolition';
import { Massacre } from './massacre/massacre';
import { Offcuts } from './offcuts';
import { Paradise } from './paradise';

interface Scene {
  /** Text stays readable while the lens recoils. */
  cast: { overlay: Container; speech?: Bubble['area'] };
  background: Container;
  bgSprites: readonly [Sprite];
  world: Container;
  crowdLayer: Container;
  track: Container;
  actors: Container;
  textures: Record<string, Texture>;
}

interface Lens {
  w: number;
  h: number;
  zoom: number;
  cameraX: number;
  world: Container;
  reduced: boolean;
  gentle: boolean;
  budget: { density: number };
}

/** Everything that dies or breaks. It reads the finished
 * pose of the rest of the scene and never moves any of it. */
export class Mayhem {
  private readonly offcuts: Offcuts;
  private readonly massacre: Massacre;
  private readonly demolition: Demolition;
  private readonly paradise: Paradise;
  private readonly cast: Scene['cast'];
  private readonly bubble = new Bubble();
  private readonly snow = new Snowfall();
  private readonly street: Street;
  private readonly runoff: Runoff;
  private prepared = false;

  constructor(scene: Scene) {
    const { background, world, textures } = scene;
    this.cast = scene.cast;
    this.offcuts = new Offcuts(textures);
    this.massacre = new Massacre(this.offcuts);
    this.demolition = new Demolition(this.offcuts);
    this.paradise = new Paradise(this.offcuts);
    this.street = new Street(this.offcuts);
    this.runoff = new Runoff(this.offcuts.art);
    const under = (view: Container, layer: Container) =>
      world.addChildAt(view, world.getChildIndex(layer));
    const paper = background.getChildIndex(scene.bgSprites[0]);
    background.addChildAt(this.paradise.sun.view, paper + 1);
    background.addChild(this.snow.view);
    under(this.runoff.view, scene.crowdLayer);
    under(this.street.rear.view, scene.crowdLayer);
    under(this.demolition.rear.view, scene.crowdLayer);
    under(this.paradise.meadow, scene.track);
    under(this.street.front.view, scene.track);
    under(this.street.bits.view, scene.track);
    under(this.massacre.slab.ground.view, scene.track);
    under(this.massacre.slab.corpses.view, scene.track);
    under(this.demolition.front, scene.actors);
    under(this.massacre.slab.air.view, scene.actors);
    under(this.massacre.slab.flyers.view, scene.actors);
    scene.cast.overlay.addChildAt(this.bubble.view, 0);
  }

  /** Compile everything a first impact needs, while the course loads. */
  prepare(renderer: Renderer) {
    if (this.prepared || !('gl' in renderer)) return;
    this.demolition.fracture.prepare(renderer);
    this.prepared = true;
  }

  restoreGraphics() {
    this.prepared = false;
  }

  draw(lens: Lens, s: GameState) {
    this.snow.draw(lens, s.sceneTime ?? s.time);
    this.paradise.draw(lens, s);
    this.street.draw(lens, s);
    this.runoff.draw(lens, s);
    this.bubble.draw(lens, s, this.demolition.draw(lens, s));
    this.cast.speech = this.bubble.area;
    this.massacre.draw(lens, s, (cell) => supporter(s, cell));
  }

  reset() {
    this.paradise.reset();
    this.massacre.reset();
    this.demolition.reset();
    this.bubble.view.visible = false;
    this.cast.speech = undefined;
  }

  dispose() {
    this.paradise.dispose();
    this.demolition.dispose();
    this.bubble.dispose();
    this.snow.dispose();
    this.street.dispose();
    this.runoff.dispose();
    this.massacre.dispose();
    this.offcuts.dispose();
  }
}
