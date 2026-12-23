import { Container, type Renderer } from 'pixi.js';
import { splashAt } from '../../acts/splashes';
import { noise } from '../../catalogue/escalation';
import { TRACK, type GameState } from '../../game-state';
import { prepareMesh } from '../shaders/prepare-pipelines';
import { Fluid } from './fluid';
import { landing } from './landing';
import { liquidOf, type Liquid } from './liquids';
import { Pour } from './pour';
import type { Impact, Shape } from './bed';
import { SHAPES } from './shapes';

const BED_LIFE = 1.5;
const HIT_LIFE = 1.05;

/** A point on the road on the screen, and how large a track unit is. */
interface Spot {
  x: number;
  y: number;
  zoom: number;
}

/** The road under the bed, and the hooves in track units from there. */
export interface BedShot extends Spot {
  feet: Impact['feet'];
}

/** One blow of the crash, in screen pixels. */
export interface Blow extends Spot {
  /** Height over the road. */
  high: number;
  age: number;
  seed: number;
}

/** Seconds since the hooves met the bed. */
function bedAge({ phase, phaseTime }: GameState) {
  if (phase === 'compression') return phaseTime;
  return phase === 'flight' ? phaseTime + TRACK.compressionTime : -1;
}

/** One splash at a time: first from the bed, later from Buttercup. */
export class Splatter {
  readonly view = new Container({ label: 'splatter', visible: false });
  private readonly halves = ([-1, 1] as const).map((dir) => ({
    dir,
    pour: new Pour(),
    fluid: new Fluid(),
  }));

  private prepared = false;

  constructor() {
    for (const { fluid } of this.halves) this.view.addChild(fluid.view);
  }

  /** Once for each graphics context. */
  prepare(renderer: Renderer) {
    if (this.prepared) return;
    this.prepared = true;
    prepareMesh(
      renderer,
      this.halves.map(({ fluid }) => fluid.view),
    );
  }

  restoreGraphics() {
    this.prepared = false;
  }

  hide() {
    this.view.visible = false;
  }

  /** The course decides what she lands in, the booking how it leaves. */
  bed(s: GameState, shot: BedShot) {
    const t = bedAge(s);
    if (t <= 0 || t >= BED_LIFE) return this.hide();
    const { seed, quality } = s;
    const power = 0.86 + 0.26 * quality;
    const shape = SHAPES[s.bill?.splash ?? splashAt(seed, 0)];
    this.fill(
      shape,
      liquidOf(s.world),
      { t, seed, power, feet: shot.feet },
      shot,
    );
  }

  /** False when this blow is over and an older drawing may still show. */
  blow({ world }: GameState, hit: Blow) {
    const { age, seed, high, zoom } = hit;
    if (age <= 0 || age >= HIT_LIFE) return false;
    const airborne = high > 46 * zoom;
    const from = { x: 0, y: airborne ? -high / zoom : -7 };
    const local = noise(seed, 12) < 0.4 ? world : 'farm';
    this.fill(
      landing(seed, airborne),
      liquidOf(local),
      { t: age, seed, power: 0.9 + 0.3 * noise(seed, 31), feet: [from, from] },
      hit,
    );
    return true;
  }

  private fill(shape: Shape, liquid: Liquid, hit: Impact, at: Spot) {
    this.view.visible = true;
    for (const { dir, pour, fluid } of this.halves) {
      pour.clear();
      shape({ pour, dir, seed: hit.seed + (dir > 0 ? 97 : 0) }, hit);
      fluid.draw(pour, liquid, { ...at, time: hit.t });
    }
  }

  dispose() {
    for (const { fluid } of this.halves) fluid.dispose();
    this.view.destroy();
  }
}
