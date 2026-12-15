import { Container, Sprite } from 'pixi.js';
import { smoothStep } from '../../weather/clock';
import type { EyePose } from './projection';
import type { XraySubject } from '../radiology';

const joints = [
  'tail',
  'backLeg1',
  'frontLeg1',
  'torso',
  'backLeg2',
  'frontLeg2',
  'head',
];

/** A second, reflected impression of the actual rider. Borrow every ink
 * plate at its live hinge. No readback or render target in the flight pass. */
export class Reflection extends Container {
  private readonly parts = joints.map((key) => ({ key, image: new Sprite() }));
  constructor() {
    super({ label: 'cornea' });
    for (const { image } of this.parts) {
      image.tint = 0xb9faff;
      this.addChild(image);
    }
  }
  reflect(r: XraySubject, film: EyePose) {
    const { width, blink, pupil, surprise, open } = film;
    this.alpha =
      0.84 * smoothStep(0.31, 0.78, open) * (1 - surprise) * (1 - blink);
    this.visible = this.alpha > 0.015 && r.budget.density >= 0.55;
    if (!this.visible) return;
    this.position.set(pupil.x, pupil.y);
    this.rotation = -r.pony.rotation;
    const aspect = Math.max(
      0.76,
      Math.min(1.27, r.pony.scale.x / r.pony.scale.y),
    );
    const size = width * (0.000888 + film.pupilSize * 0.00049);
    this.scale.set(-size * aspect, size * (1 - 0.89 * blink));
    for (const { key, image } of this.parts) {
      const part = r.ponyParts[key];
      image.visible = !!part;
      if (!part) continue;
      image.texture = part.texture;
      image.anchor.copyFrom(part.anchor);
      image.position.copyFrom(part.position);
      image.rotation = part.rotation;
      image.scale.copyFrom(part.scale);
      image.tint = part.tint;
    }
  }
}
