import { Container, type Renderer, type Texture } from 'pixi.js';
import type { GameState } from '../../game-state';
import { smoothStep } from '../../weather/clock';
import { glass, hatch } from './incident';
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
  private readonly runner: Passenger;
  private prepared = false;

  constructor(art: Record<string, Texture>) {
    this.runner = new Passenger(art);
    this.view.addChild(this.left.view, this.right.view, this.runner.view);
  }
  prepare(renderer: Renderer, force: boolean) {
    if ((this.prepared && !force) || !('gl' in renderer)) return;
    const shader = this.left.view.shader;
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
    if (!s.bill || !w?.carnage || reduced) return;
    const incident = glass(w.carnage.cues, w.time);
    if (!incident) return;
    this.view.visible = true;
    const pose = hatch(incident, frame);
    const dx = pose.x - (frame.world.x + w.focusX * frame.zoom);
    const dy = pose.y - (frame.world.y + w.focusY * frame.zoom);
    const distance = Math.hypot(dx, dy);
    this.view.alpha =
      0.1 + 0.9 * smoothStep(pose.size * 0.58, pose.size * 1.58, distance);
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
  dispose() {
    this.left.dispose();
    this.right.dispose();
    this.view.destroy({ children: true });
  }
}
