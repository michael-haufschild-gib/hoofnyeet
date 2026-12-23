import { Container, type Renderer, type Texture } from 'pixi.js';
import type { WorldId } from '../../content';
import type { GameState } from '../../game-state';
import { noise } from '../../catalogue/escalation';
import { smoothStep } from '../../weather/clock';
import { solid } from '../motion/exit';
import { liquidOf } from '../splatter/liquids';
import { glass, hatch } from './incident';
import { Windscreen } from '../viscera/windscreen';
import { selectProgram } from '../shaders/procedural-program';
import { Jam } from './jam';
import { Passenger } from './passenger';

interface Screen {
  w: number;
  h: number;
  zoom: number;
  world: { x: number; y: number };
}

/** Everything sticks to the screen except the runner's starting position.
 * Two tight quads and ordinary sprite-batched limbs on a collision only. */
export class Getaway {
  readonly view = new Container({ label: 'getaway', visible: false });
  private readonly left = new Jam();
  private readonly right = new Jam();
  private readonly sprint = new Container();
  private readonly splat: Windscreen;
  private readonly runner: Passenger;
  private prepared = false;

  constructor(art: Record<string, Texture>) {
    this.runner = new Passenger(art);
    this.splat = new Windscreen(art);
    this.sprint.addChild(this.left.view, this.right.view, this.runner.view);
    this.view.addChild(this.sprint, this.splat.view);
  }
  prepare(renderer: Renderer, force: boolean) {
    if ((this.prepared && !force) || !('gl' in renderer)) return;
    this.splat.prepare(renderer, force);
    const shader = this.left.view.shader;
    selectProgram(renderer, shader);
    selectProgram(renderer, this.right.view.shader);
    if (shader) renderer.shader.bind(shader, true);
    this.prepared = true;
  }
  draw(
    s: GameState,
    frame: Screen,
    gentle: boolean,
    reduced: boolean,
    density: number,
  ) {
    this.view.visible = false;
    const w = s.wreck;
    const graded = !!w?.show?.antics;
    if ((!s.bill && !graded) || !w?.carnage || reduced) return;
    const incident = glass(w.carnage.cues, w.time, graded);
    if (!incident) return;
    this.view.visible = true;
    this.splat.view.visible = false;
    this.sprint.visible = true;
    if (graded && !gentle && this.smear(incident, frame, s.world)) return;
    const pose = hatch(incident, frame);
    const dx = pose.x - (frame.world.x + w.focusX * frame.zoom);
    const dy = pose.y - (frame.world.y + w.focusY * frame.zoom);
    const distance = Math.hypot(dx, dy);
    this.view.alpha = solid(
      0.1 + 0.9 * smoothStep(pose.size * 0.58, pose.size * 1.58, distance),
    );
    this.left.draw(pose, gentle, density);
    this.runner.draw(pose, gentle);
    if (density < 0.6) this.right.view.visible = false;
    else
      this.right.draw(
        {
          ...pose,
          stainX:
            pose.side === -1
              ? frame.w - pose.radius * 0.18
              : pose.radius * 0.18,
          stainY: pose.stainY + pose.radius * 0.72,
          radius: pose.radius * 0.64,
          side: -pose.side,
        },
        gentle,
        density,
        true,
      );
  }
  /** The first big hit lands meat on glass. Give one of the next hits to
   * an escaping organ, with no second decal behind its feet. */
  private smear(
    { cue, age }: NonNullable<ReturnType<typeof glass>>,
    frame: Screen,
    world: WorldId,
  ) {
    if (Math.floor(cue.at / 2.4) % 2) return false;
    this.sprint.visible = false;
    this.view.alpha = 1;
    const local = noise(cue.seed, 12) < 0.4 ? world : 'farm';
    this.splat.draw(cue, age, frame, liquidOf(local));
    return true;
  }
  dispose() {
    this.splat.dispose();
    this.left.dispose();
    this.right.dispose();
    this.view.destroy({ children: true });
  }
}
