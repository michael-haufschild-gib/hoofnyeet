import { Container, Graphics } from 'pixi.js';
import { GATE } from '../catalogue/crew';
import { rollZones } from './flight';
import { INK } from './ink';

const start = Math.PI * 0.84;
const arc = Math.PI * 1.32;
const radius = 57;

/** Angle on the shared catch dial in radians for a signed lead time in seconds. */
export function handAngle(until: number) {
  const fraction = (GATE.warning - until) / (GATE.warning + GATE.grace);
  return start + arc * Math.max(0, Math.min(1, fraction));
}

/** An enamel speedometer. Rebuild the dial only on a change of acrobat
 * equipment. The clock hand is a single transform on the simulation clock. */
export class RollDial extends Container {
  private dial = new Graphics();
  private hand = new Graphics()
    .moveTo(-5, -7)
    .lineTo(5, -7)
    .lineTo(0, 11)
    .closePath()
    .fill(INK.cream)
    .stroke({ color: INK.plum, width: 3, join: 'round' })
    .circle(0, -9, 10)
    .fill(0xffffff)
    .stroke({ color: INK.plum, width: 3.7 })
    .circle(0, -8, 6.5)
    .fill(0x35cbff)
    .circle(0, -7, 4.5)
    .fill(INK.plum)
    .circle(-2, -10, 2.2)
    .fill(0xffffff);
  private duration = 0;

  constructor() {
    super({ label: 'guest-dial' });
    this.addChild(this.dial, this.hand);
    this.visible = false;
  }

  private print(duration: number) {
    this.duration = duration;
    const zones = rollZones(duration);
    const go = handAngle(zones.green);
    const left = handAngle(zones.goldStart);
    const right = handAngle(zones.goldEnd);
    const center = (left + right) * 0.5;
    this.dial.clear();
    const band = (lo: number, hi: number, width: number, color: number) => {
      this.dial
        .moveTo(Math.cos(lo) * radius, Math.sin(lo) * radius)
        .arc(0, 0, radius, lo, hi)
        .stroke({ color, width, cap: 'butt' });
    };
    band(start - 0.04, start + arc + 0.04, 20, INK.plum);
    band(start, go - 0.029, 13, 0xf94773);
    band(go + 0.029, start + arc, 13, 0x84fa46);
    band(left - 0.038, right + 0.038, 17, INK.plum);
    band(left, right, 14, 0xffeb2a);
    this.dial
      .star(Math.cos(center) * radius, Math.sin(center) * radius, 5, 6.7, 3.7)
      .fill(INK.plum);
  }

  draw(until: number, duration: number) {
    if (this.duration !== duration) this.print(duration);
    const angle = handAngle(until);
    this.hand.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius);
    this.hand.rotation = angle + Math.PI / 2;
  }
}
