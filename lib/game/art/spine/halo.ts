import { Container, Graphics } from 'pixi.js';

const confetti = [0xff7b8d, 0xffdb63, 0x5cdeb7] as const;

function orbit(junk: boolean) {
  return Array.from({ length: 8 }, (_, i) => {
    const g = new Graphics();
    return junk
      ? g.roundRect(0, 0, 12, 7, 2).fill(0x68879a)
      : g.star(0, 0, 5, 6).fill(confetti[i % 3]);
  });
}

/** Issue one set of drawings per equipped synergy. Only the transforms
 * change mid-flight. No triangulation or drawing work on an empty slot. */
export class Halo extends Container {
  private streak?: Graphics;
  private ring?: Graphics;
  private junk?: Graphics[];
  private stars?: Graphics[];

  fit(combos: readonly string[], time: number, reduced: boolean) {
    this.visible = !reduced && combos.length > 0;
    if (!this.visible) return;
    const meteor = combos.includes('meteor');
    this.pulse(combos.includes('arcade'), time);
    if (meteor && !this.streak)
      this.streak = this.addChild(
        new Graphics()
          .poly([-30, -45, -180, 0, -40, 40, -110, 0])
          .fill({ color: 0xff773d, alpha: 0.5 }),
      );
    if (this.streak) this.streak.visible = meteor;
    this.spin('junk', combos.includes('junk'), time, 90, 70);
    this.spin(
      'stars',
      combos.includes('recital') || combos.includes('party'),
      time,
      95,
      90,
    );
  }

  private pulse(arcade: boolean, time: number) {
    if (arcade && !this.ring)
      this.ring = this.addChild(
        new Graphics()
          .circle(0, 0, 85)
          .stroke({ color: 0x4ceabf, width: 3, alpha: 0.7 }),
      );
    if (this.ring) {
      this.ring.visible = arcade;
      if (arcade) this.ring.scale.set(1 + Math.sin(time * 8) / 17);
    }
  }

  private spin(
    key: 'junk' | 'stars',
    on: boolean,
    time: number,
    x: number,
    y: number,
  ) {
    if (on && !this[key]) {
      const pieces = orbit(key === 'junk');
      this.addChild(...pieces);
      this[key] = pieces;
    }
    const parts = this[key];
    if (!parts) return;
    let a = time * 2;
    for (const item of parts) {
      item.visible = on;
      if (on) item.position.set(x * Math.cos(a), y * Math.sin(a));
      a += Math.PI / 4;
    }
  }
}
