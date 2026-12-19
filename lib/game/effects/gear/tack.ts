import { type Container, Graphics } from 'pixi.js';
import type { GameState } from '../../game-state';
import { heel } from '../../art/geometry';
import { gold, ink } from '../perk-accents';

/** Wearable kit is drawn in the existing pony layer from the posed joints. */
export class Tack extends Graphics {
  draw(s: GameState, time: number, pony: Container) {
    this.clear();
    this.drawHarness(s, time);
    this.drawGear(s, pony);
    this.drawTrinkets(s, time);
  }

  /** Kit strapped to the barrel and rump: the bean tin, the tail windsock and
   * the ballast brick. `time` is the recorded clock in seconds, already frozen
   * to 0 by the caller under reduced motion. */
  private drawHarness(s: GameState, time: number) {
    if (s.equipment.includes('beans')) {
      // A tin strapped to the rump; the gas is emitted separately into the world.
      this.roundRect(-49, -19, 23, 29, 4)
        .fill(0xd88654)
        .stroke({ color: ink, width: 2 })
        .rect(-47, -12, 19, 16)
        .fill(0xffe0a0)
        .ellipse(-37.5, -18, 11, 3)
        .fill(0xe7e0b8)
        .stroke({ color: ink, width: 1.5 })
        .ellipse(-37, -4, 4, 6)
        .fill(0x9d5635)
        .moveTo(-37, -8)
        .quadraticCurveTo(-32, -3, -38, 1)
        .stroke({ color: 0xf2aa66, width: 2 });
    }
    if (s.equipment.includes('tailwind')) {
      const flutter = Math.sin(time * 10) * 3;
      this.moveTo(-13, -25)
        .lineTo(-13, -65)
        .stroke({ color: ink, width: 3 })
        .poly([-12, -66, -40, -61 + flutter, -40, -54 + flutter, -12, -49])
        .fill(0xff8463)
        .stroke({ color: ink, width: 2 })
        .poly([-23, -64, -30, -63, -30, -54, -23, -52])
        .fill(0xfff5cb);
    }
    if (s.equipment.includes('heavy'))
      this.roundRect(-17, 14, 38, 20, 5)
        .fill(0x668290)
        .stroke({ color: ink, width: 2 })
        .circle(-10, 21, 2)
        .circle(14, 21, 2)
        .fill(0xe2ece0);
  }

  // Read the posed limb directly so the boot follows the shorter skin
  // and the strike still lines up with a frozen or reduced-motion rider.
  private spikes(leg: Container | null) {
    if (!leg) return;
    const s = Math.sin(leg.rotation),
      c = Math.cos(leg.rotation);
    const distance = heel(leg) - 1;
    const x = leg.x - s * distance;
    const y = leg.y + c * distance;
    this.poly([
      x - 13 * c,
      y - 13 * s,
      x - 5 * c + 7 * s,
      y - 5 * s - 7 * c,
      x - 2 * s,
      y + 2 * c,
      x + 7 * c + 7 * s,
      y + 7 * s - 7 * c,
      x + 14 * c,
      y + 14 * s,
    ])
      .fill(0xe0e9e4)
      .stroke({ color: ink, width: 2 });
  }

  /** Kit worn on the legs and back: bounce bands, hoof spikes, the honey pot
   * and the ghostly halo. The spikes track the articulated hind hooves. */
  private drawGear(s: GameState, pony: Container) {
    if (s.equipment.includes('rubber'))
      for (let i = 0; i < 3; i++)
        this.ellipse(-5, 17 + i * 5, 33, 8).stroke({
          color: 0x68cba9,
          width: 2.5,
        });
    if (s.equipment.includes('spikes')) {
      this.spikes(pony.getChildByLabel('backLeg2'));
      this.spikes(pony.getChildByLabel('frontLeg2'));
    }
    if (s.equipment.includes('honey'))
      this.roundRect(-8, 6, 21, 23, 6)
        .fill(0xe5a541)
        .stroke({ color: ink, width: 2 })
        .ellipse(2, 8, 11, 4)
        .fill(gold)
        .moveTo(6, 9)
        .lineTo(6, 19)
        .stroke({ color: 0xffe895, width: 4, cap: 'round' });
    if (s.equipment.includes('ghostly'))
      this.ellipse(8, -67, 24, 6).stroke({ color: 0xa4ffe5, width: 3 });
  }

  /** The small charms pinned over the body: bumper star, confetti scraps, the
   * ticking aftershock dial and the loose horseshoes. */
  private drawTrinkets(s: GameState, time: number) {
    if (s.equipment.includes('pinball'))
      this.star(0, -4, 5, 18, 9).fill(gold).stroke({ color: ink, width: 2 });
    if (s.equipment.includes('confetti'))
      for (let i = 0; i < 6; i++)
        this.rect(-25 + i * 8, -24 + (i % 2) * 9, 4, 6).fill(
          [0xff8395, gold, 0x85e9c7][i % 3],
        );
    if (s.equipment.includes('aftershock'))
      this.circle(5, -10, 14)
        .fill(0xffedbf)
        .stroke({ color: ink, width: 2 })
        .moveTo(5, -10)
        .lineTo(5 + Math.cos(time * 5) * 9, -10 + Math.sin(time * 5) * 9)
        .stroke({ color: 0xc45a40, width: 2 });
    if (s.equipment.includes('loose'))
      for (const x of [-35, 32])
        this.circle(x, 10, 5)
          .stroke({ color: 0x674530, width: 2 })
          .moveTo(x - 3, 7)
          .lineTo(x + 3, 13)
          .stroke({ color: 0xffdf88, width: 2 });
  }
}
