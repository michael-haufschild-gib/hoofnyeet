import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { Runaway } from './incident';
import { smoothStep } from '../../weather/clock';

const INK = 0x3d0b2d;
const MILK = 0xfff1bf;
const boot = 0xe72e4b;

function limb(shade: boolean) {
  const leg = new Graphics({ label: 'runner' });
  leg.context.batchMode = 'batch';
  const path = () => leg.moveTo(0, 0).lineTo(5, 16).lineTo(0, 30);
  path().stroke({ color: INK, width: 9, cap: 'round' });
  path().stroke({ color: MILK, width: 3.5, cap: 'round' });
  leg
    .roundRect(-10, 22, 26, 18, 8)
    .fill(boot)
    .stroke({ color: INK, width: 3.7 });
  leg.roundRect(-11, 34, 29, 7, 3).fill(MILK).stroke({ color: INK, width: 3 });
  leg
    .moveTo(1, 25)
    .lineTo(5, 30)
    .moveTo(7, 25)
    .lineTo(10, 30)
    .stroke({ width: 2.6, color: MILK });
  leg.tint = shade ? 0xb27094 : 0xffffff;
  return leg;
}

function luggage() {
  const g = new Graphics({ label: 'weekend-bag' });
  g.context.batchMode = 'batch';
  const rim = { width: 3.5, color: INK };
  g.moveTo(0, 0)
    .lineTo(-18, 12)
    .lineTo(-16, 25)
    .stroke({ width: 7, color: INK, cap: 'round' });
  g.roundRect(-22, 20, 14, 13, 3).stroke(rim);
  g.roundRect(-35, 28, 41, 30, 5).fill(0xf99423).stroke(rim);
  g.roundRect(-33, 44, 37, 12, 3).fill(0xb94426);
  g.rect(-29, 29, 6, 27).rect(-6, 29, 6, 27).fill(0x67342e);
  g.roundRect(-19, 38, 9, 8, 2)
    .fill(0xf9d743)
    .stroke({ color: INK, width: 2.4 });
  g.circle(-14, 18, 6).fill(MILK).stroke(rim);
  return g;
}

function ribbon(tilt: number) {
  const g = new Graphics({ label: 'dental-fairy' });
  g.context.batchMode = 'batch';
  g.moveTo(0, 0)
    .bezierCurveTo(16, -36, 56, -30, 28, -7)
    .bezierCurveTo(48, -4, 35, 11, 21, 9)
    .bezierCurveTo(25, 27, 8, 24, 0, 0)
    .fill(0xe3f8fc)
    .stroke({ color: INK, width: 3.7, miterLimit: 2 });
  g.moveTo(4, 4)
    .lineTo(22, 4)
    .moveTo(15, 10)
    .lineTo(6, 7)
    .stroke({ color: 0x56bed2, width: 2.1 });
  g.scale.x = tilt;
  g.x = tilt * 27;
  return g;
}

function streak(i: number) {
  const g = new Graphics({ label: 'sweat' });
  g.context.batchMode = 'batch';
  g.moveTo(0, 0)
    .quadraticCurveTo(-14, -26, 0, -28)
    .quadraticCurveTo(13, -27, 0, 0)
    .fill(0x40cdff)
    .stroke({ color: INK, width: 3.2 });
  g.circle(-2, -21, 2.1).fill(0xffffff);
  g.rotation = -1.12 + i * 0.44;
  g.position.set(-37 + i * 8, -16 - i * 10);
  return g;
}

const sprinkles = {
  brain: 'donut',
  heart: 'pastry',
  tooth: 'cheese',
  'eyeball-right': 'beachBall',
};

/** An impact throws out a commuting organ. Even the heart remembers
 * its suitcase. A tooth takes the earlier flight, in the fairy's place. */
export class Passenger {
  readonly view = new Container({ label: 'emigrant' });
  private readonly under = limb(true);
  private readonly near = limb(false);
  private readonly bag = luggage();
  private readonly wing = ribbon(-1);
  private readonly pinion = ribbon(1);
  private readonly bead = streak(0);
  private readonly beads = streak(1);
  private readonly body = new Sprite({ label: 'hitchhiker', anchor: 0.5 });
  private readonly art: Record<string, Texture>;
  constructor(art: Record<string, Texture>) {
    this.art = art;
    this.view.addChild(
      this.bead,
      this.beads,
      this.bag,
      this.under,
      this.near,
      this.wing,
      this.pinion,
      this.body,
    );
    this.under.position.set(-12, 26);
    this.near.position.set(9, 26);
    this.bag.position.set(-34, 0);
  }
  draw(p: Runaway, mint: boolean) {
    const { part, age, side, legs, size, arm } = p;
    const guest = mint ? sprinkles[part] : part;
    const art = this.art[guest];
    this.view.visible = !!art;
    if (!art) return;
    const fairy = part === 'tooth';
    const fly = fairy ? smoothStep(0.48, 0.75, age) : 0;
    const flap = fly * Math.cos(age * 22);
    this.view.position.set(p.x, p.y - fly * size * 0.17 * (1 - flap));
    this.view.scale.set((size / 100) * side, size / 100);
    this.view.rotation = p.turn;
    this.body.texture = art;
    const scale = 102 / Math.max(art.width, art.height);
    this.body.scale.set(scale / p.stretch, scale * p.stretch);
    this.near.visible =
      this.under.visible =
      this.bag.visible =
        legs > 0.01 && !fairy;
    this.wing.visible = this.pinion.visible = fly > 0.01;
    this.wing.rotation = -0.58 * flap - 0.34;
    this.pinion.rotation = 0.58 * flap + 0.34;
    this.near.scale.set(legs);
    this.under.scale.set(legs);
    this.under.rotation = arm * 1.02 - 0.13;
    this.near.rotation = -1.05 * arm;
    this.bag.scale.set(legs);
    this.bag.rotation = 0.47 + arm * 0.44;
    const beads =
      smoothStep(0.23, 0.39, age) * (1 - smoothStep(1.95, 2.22, age));
    this.bead.scale.set(beads * (0.91 + 0.12 * arm));
    this.beads.scale.set(beads * (0.62 - 0.13 * arm));
  }
}
