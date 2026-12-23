import { Container, Graphics, GraphicsContext } from 'pixi.js';
import { noise } from '../catalogue/escalation';
import { isFestive } from './season';

const COUNT = 58;
const TALLEST = 1.12;

interface Lens {
  w: number;
  h: number;
  zoom: number;
  cameraX: number;
  reduced: boolean;
  budget: { density: number };
}

function wrap(value: number, span: number) {
  return ((value % span) + span) % span;
}

/** Fat, slow flakes between the painted sky and the road. Nothing falls in
 * front of the action. */
export class Snowfall {
  readonly view = new Container({ label: 'snowfall', visible: false });
  private readonly shape = new GraphicsContext()
    .circle(0, 0, 10)
    .fill({ color: 0xffffff });
  private readonly flakes: Graphics[] = [];

  draw(lens: Lens, time: number) {
    this.view.visible = isFestive();
    if (!this.view.visible) return;
    const count = Math.round(COUNT * Math.max(0.4, lens.budget.density));
    for (let i = 0; i < Math.max(count, this.flakes.length); i++) {
      const flake = (this.flakes[i] ??= this.view.addChild(
        new Graphics(this.shape),
      ));
      flake.visible = i < count;
      if (flake.visible) this.drift(flake, lens, lens.reduced ? 0 : time, i);
    }
  }

  // Near flakes are larger, fall faster and slide further with the camera.
  private drift(flake: Graphics, lens: Lens, time: number, i: number) {
    const near = noise(7001, i) ** 2;
    const span = { x: lens.w * 1.1, y: lens.h * TALLEST };
    const sway = Math.sin(time * (0.7 + near) + i) * 16;
    const slide = lens.cameraX * lens.zoom * (0.05 + 0.24 * near);
    const fall = time * lens.h * (0.06 + 0.13 * near);
    flake.position.set(
      wrap(noise(7002, i) * span.x - slide + sway, span.x) - lens.w * 0.05,
      wrap(noise(7003, i) * span.y + fall, span.y) - lens.h * 0.06,
    );
    flake.scale.set((0.14 + 0.36 * near) * Math.min(1.3, lens.h / 620));
    flake.alpha = 0.62 + 0.38 * near;
  }

  dispose() {
    this.view.destroy({ children: true });
    this.shape.destroy();
  }
}
