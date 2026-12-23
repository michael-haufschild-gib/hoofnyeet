import { Container, Sprite, Texture, type Renderer } from 'pixi.js';
import { noise, type CarnageCue } from '../../catalogue/escalation';
import { smoothStep } from '../../weather/clock';
import { solid } from '../motion/exit';
import { prepareMesh } from '../shaders/prepare-pipelines';
import { Fluid } from '../splatter/fluid';
import type { Liquid } from '../splatter/liquids';
import { Pour } from '../splatter/pour';
import { glassSplat } from '../splatter/stain';
import { Gesture } from './gesture';

interface Glass {
  w: number;
  h: number;
  zoom: number;
  world: { x: number; y: number };
}

/** Seconds from the blow until the chunk meets the glass. */
const CONTACT = 0.1;
const LIFE = 1.56;
/** Reach of one stain in its own units. */
const REACH = 138;

/** Only an unbroken hit of the top grade reaches the lens. The screaming
 * chop slides off, leaving the mark in screen space as the camera moves. */
export class Windscreen {
  readonly view = new Container({ label: 'pulp-on-glass', visible: false });
  private readonly splash = new Fluid();
  private readonly pour = new Pour();
  private readonly chunk = new Sprite({ anchor: 0.5, label: 'meatball' });
  private readonly art: Record<string, Texture>;
  private ready = false;
  private arms?: Gesture;

  constructor(art: Record<string, Texture>) {
    this.art = art;
    this.view.addChild(this.splash.view, this.chunk);
  }

  prepare(renderer: Renderer, force: boolean) {
    if (!('gl' in renderer) || (this.ready && !force)) return;
    prepareMesh(renderer, this.splash.view);
    this.ready = true;
  }

  draw(cue: CarnageCue, t: number, frame: Glass, liquid: Liquid) {
    const { w, h } = frame;
    // A supported boot can also earn the glass. Let the first splash
    // land, then clear the lettering as the new body springs up.
    this.view.alpha = cue.contact?.boot
      ? solid(1 - smoothStep(0.221, 0.37, t))
      : 1;
    this.view.visible = t >= 0.005 && t < LIFE && this.view.alpha > 0;
    if (!this.view.visible) return;
    const side = noise(cue.seed, 345) > 0.46 ? 1 : -1;
    const full = Math.min(279, w * 0.41, h * 0.408);
    const x = w * (0.5 + side * (0.28 + 0.092 * noise(cue.seed, 140)));
    const y = h * (0.29 + 0.21 * noise(cue.seed, 633));
    this.stain(cue, t - CONTACT, { x, y, zoom: full / REACH }, liquid);
    const print = noise(cue.seed, 774) < 0.53 ? 'angrySteak' : 'bloodshot';
    this.chunk.texture = this.art[print] ?? Texture.EMPTY;
    this.slide(cue, t, frame, { x, y, side, full });
    if (this.arms) this.arms.visible = false;
    if (cue.contact?.boot || !this.art.elbowBone) return;
    const arms = (this.arms ??= this.view.addChild(new Gesture()));
    arms.hang(this.art, this.chunk, t, side, full, print === 'angrySteak');
  }

  private stain(
    cue: CarnageCue,
    t: number,
    at: { x: number; y: number; zoom: number },
    liquid: Liquid,
  ) {
    this.pour.clear();
    if (t > 0) glassSplat(this.pour, t, cue.seed);
    this.splash.draw(this.pour, liquid, { ...at, time: t });
  }

  /** It hits, slides, loses its grip and drops out of the picture. */
  private slide(
    cue: CarnageCue,
    t: number,
    { h, world, zoom }: Glass,
    at: { x: number; y: number; side: number; full: number },
  ) {
    const { side, full } = at;
    const smash = smoothStep(0.072, 0.123, t) - smoothStep(0.109, 0.19, t);
    const fall = smoothStep(0.19, 1.15, t);
    const loose = Math.max(0, t - 0.7);
    const reach = smoothStep(0, 0.117, t);
    const startX = world.x + cue.x * zoom;
    const startY = world.y + cue.y * zoom;
    this.chunk.position.set(
      startX + (at.x - startX - side * full * 0.064) * reach,
      startY +
        (at.y - startY + full * (0.61 * fall - 0.054)) * reach -
        h * 0.34 * reach * (1 - reach) +
        h * 1.9 * loose * loose,
    );
    const radius = full * (0.09 + 0.42 * reach);
    this.chunk.setSize(
      radius * (1 + 0.41 * smash),
      radius / (1 + 0.41 * smash),
    );
    this.chunk.rotation =
      side * (3.29 - 3.61 * reach + fall * 1.36 + loose * 5);
  }

  dispose() {
    this.splash.dispose();
    this.view.destroy({ children: true });
  }
}
