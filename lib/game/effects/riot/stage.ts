import { Container, type Texture, type Renderer } from 'pixi.js';
import { touchesView, type WorldView } from '../../art/visibility';
import type { Direction } from '../../catalogue/encores/riot';
import type { CrashFrame } from '../../catalogue/wreck';
import { smoothStep } from '../../weather/clock';
import { Airshow } from '../viscera/airshow';
import { Players } from '../gear/players';
import { cheapShots } from './cheap-shots';
import { toothFairy } from './tooth';
import { ACTIONS } from './paint';
import { Lights } from './lights';

interface Frame extends WorldView {
  gentle: boolean;
  reduced: boolean;
  budget: { density: number };
}

/** A travelling prop can leave the view without its actual consequences.
 * Its socket is looked up in this frame, never cached across film cuts. */
function seen(r: Frame, w: CrashFrame, cue: Direction) {
  if (touchesView(r, cue.x, cue.y, cue.size * 2.8)) return true;
  for (const id of cue.sockets) {
    const b = w.bodies.find((p) => p.id === id);
    if (b && touchesView(r, b.x, b.y, cue.size * 2.2)) return true;
  }
  return false;
}

/** Own both paint layers of the crash show and their local shader patches. */
export class Riot {
  readonly wings = new Container({ label: 'stunt-company' });
  readonly apron = new Container({ label: 'stunt-props' });
  readonly air: Airshow;
  private readonly lights = new Lights();
  private readonly back: Players;
  private readonly front: Players;
  constructor(art: Record<string, Texture>) {
    this.air = new Airshow(art);
    this.back = new Players(art, true);
    this.front = new Players(art, true);
    this.wings.addChild(this.lights.back, this.back.view);
    this.apron.addChild(this.lights.front, this.front.view, this.lights.gloss);
    this.reset();
  }
  prepare(
    renderer: Renderer,
    { gentle, reduced }: Pick<Frame, 'gentle' | 'reduced'>,
  ) {
    // Reduced motion freezes the passenger's tether, it still draws.
    if (!gentle) this.air.prepare(renderer);
    if (!reduced) this.lights.prepare(renderer);
  }
  private perform(r: Frame, w: CrashFrame, cue: Direction) {
    const since = w.time - cue.at;
    if (since < 0 || since >= cue.duration || !seen(r, w, cue)) return;
    const action = ACTIONS[cue.effect];
    if (!action) return;
    const t = r.reduced ? 0.47 : since / cue.duration;
    const age = r.reduced ? 0.47 * cue.duration : since;
    const alpha = smoothStep(0, 0.043, t) * (1 - smoothStep(0.77, 1, t));
    action({
      cue,
      x: cue.x,
      y: cue.y,
      r: cue.size,
      t,
      age,
      alpha,
      zoom: r.zoom,
      bodies: w.bodies,
      lights: this.lights,
      back: this.back,
      front: this.front,
    });
  }
  draw(r: Frame, w?: CrashFrame | null, hole = false) {
    if (hole && !w?.show?.antics) return this.reset();
    const cues = w?.sketches;
    if (!w || (!cues?.length && !w.show?.link && !w.show?.antics))
      return this.reset();
    const density = r.budget.density;
    this.wings.visible = true;
    this.apron.visible = true;
    this.back.begin(density, r.gentle, 55);
    this.front.begin(density, r.gentle);
    this.lights.reset(r.reduced || density < 0.49 ? 0 : density < 0.79 ? 1 : 4);
    cheapShots(this.front, w, r.zoom, r.reduced);
    if (!hole) this.company(r, w);
    this.back.end();
    this.front.end();
  }
  private company(r: Frame, w: CrashFrame) {
    toothFairy(this.front, w, r.zoom, r.reduced);
    if (w.sketches) for (const cue of w.sketches) this.perform(r, w, cue);
  }
  reset() {
    this.wings.visible = false;
    this.apron.visible = false;
    this.lights.reset();
  }
  restoreGraphics() {
    this.air.restoreGraphics();
    this.lights.restoreGraphics();
  }
  dispose() {
    this.air.dispose();
    this.lights.dispose();
    this.back.dispose();
    this.front.dispose();
    this.wings.destroy();
    this.apron.destroy();
  }
}
