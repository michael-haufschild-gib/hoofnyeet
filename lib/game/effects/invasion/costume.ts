import { Graphics, Sprite, type Texture } from 'pixi.js';
import { INK } from '../../crew/ink';
import { smoothStep } from '../../weather/clock';
import { snackAt, type Supper } from './supper';

type Passenger = ReturnType<typeof snackAt>;

function trousers(sprite: Sprite, p: Supper, pilot: Passenger) {
  const stuck = p.eaten < 3 ? 0 : p.gulp ? p.pull : 1;
  const hoist = p.finish ? 0.074 * smoothStep(0, 0.061, p.spray) : 0;
  const sway = p.motion * 0.18 * Math.sin(p.clock * 12.7);
  const dangle = (sway - 0.16) * stuck * (1 - p.shorts);
  const snap = p.shorts * (0.134 * p.belch + 0.104 * Math.abs(p.kick));
  const waist = pilot.size * 0.225;
  const x = pilot.x - waist * Math.sin(pilot.angle);
  const y = pilot.y + waist * Math.cos(pilot.angle);
  const wide = 0.227 + 0.539 * p.shorts + snap;
  const hanging = 0.184 + 0.36 * p.shorts - 0.59 * snap;
  const drop = 0.217 + p.shorts * (0.127 - hoist - Math.abs(p.kick) * 0.16);
  const width = pilot.size * 0.683 * (1 - stuck) + wide * stuck;
  sprite.visible = width > 0.008;
  if (!sprite.visible) return;
  sprite.position.set(
    x * (1 - stuck) - stuck * 0.086 * (1 - p.shorts) - dangle * 0.06,
    y + (drop - y) * stuck,
  );
  sprite.rotation = pilot.angle * (1 - stuck) + dangle;
  sprite.setSize(width, pilot.size * 0.482 * (1 - stuck) + hanging * stuck);
}

function snacks(art: Record<string, Texture>) {
  const { slug, beef, pilot, frosty, panicEgg } = art;
  if (!slug || !beef || !pilot || !frosty || !panicEgg)
    throw new Error('Missing interplanetary passengers.');
  const guest = (texture: Texture, substitute: Texture) => ({
    sprite: new Sprite({ label: 'orbiting-snack', anchor: 0.5 }),
    texture,
    substitute,
  });
  return [guest(slug, slug), guest(beef, frosty), guest(pilot, panicEgg)];
}

/** The last visitor is still wearing his shorts as he tumbles in. The teeth
 * catch the elastic, leaving the shorts behind when he is sent back out. */
export class Passengers {
  readonly shorts: Sprite;
  readonly cast: ReturnType<typeof snacks>;

  constructor(art: Record<string, Texture>) {
    this.cast = snacks(art);
    this.shorts = new Sprite({
      label: 'waistband',
      texture: art.bloomers,
      anchor: 0.5,
    });
  }

  draw(p: Supper, gentle: boolean) {
    let meal: Sprite | undefined;
    for (const [i, guest] of this.cast.entries()) {
      const { sprite } = guest;
      const actor = snackAt(p, i);
      if (i === 2) trousers(this.shorts, p, actor);
      sprite.visible = actor.size > 0.005;
      if (!sprite.visible) continue;
      sprite.texture = gentle ? guest.substitute : guest.texture;
      sprite.position.set(actor.x, actor.y);
      sprite.rotation = actor.angle;
      const pull = 1 + actor.stretch;
      sprite.setSize(actor.size * pull, actor.size / pull);
      if (i === p.target) meal = sprite;
    }
    return meal;
  }
}

function splinter(i: number) {
  const shape = new Graphics({ label: 'planet-spray' });
  shape.context.batchMode = 'batch';
  if (i % 3 === 0) shape.star(0, 0, 4, 14, 4.6);
  else {
    shape
      .moveTo(-14, 0)
      .quadraticCurveTo(14, -15, 14, 0)
      .quadraticCurveTo(14, 15, -14, 0);
  }
  return shape
    .fill(0xffffff)
    .stroke({ color: INK.plum, width: 3, join: 'round' })
    .circle(6, -2, 2)
    .fill(0xffffff);
}

function sprayTint(index: number, p: Supper, gentle: boolean) {
  if (index % 3 === 0) return p.score > 0 ? INK.lemon : INK.cream;
  if (gentle) return index % 2 ? INK.blue : 0xd796ff;
  return index % 2 ? 0xfb2e70 : 0xc0ff2b;
}

/** Static outlined shapes in the guest sprite batch. Each arc starts at
 * the mouth and falls under gravity. Nothing survives in a particle list. */
export class Spray {
  readonly drops = Array.from({ length: 10 }, (_, i) => splinter(i));

  draw(p: Supper, gentle: boolean, density: number) {
    const spit = p.release > 0 && p.release < 1;
    const progress = spit ? p.release : p.spray / 0.315;
    const visible = p.motion && progress >= 0 && progress < 1;
    const count = visible ? Math.ceil(this.drops.length * density) : 0;
    const pressure = spit || p.finish ? 1 : 0.8;
    const speed = 1 - (1 - progress) ** 2;
    const scatter =
      smoothStep(0, 0.16, progress) * smoothStep(1, 0.73, progress);
    for (const [i, drop] of this.drops.entries()) {
      drop.visible = i < count;
      if (!drop.visible) continue;
      const angle = 2.4 * i + 0.26 * p.eaten;
      const burst = pressure * (0.72 + 0.206 * Math.sin(7 * i));
      const x = 0.735 * burst * Math.cos(angle);
      const y = 0.524 * burst * Math.sin(angle) - 0.233;
      drop.x = -0.079 + x * speed;
      drop.y = 0.191 + y * progress + 0.173 * progress * progress;
      drop.rotation = Math.atan2(y + 0.346 * progress, 2 * (1 - progress) * x);
      drop.scale.set((0.0026 + 0.0014 * burst) * scatter);
      drop.tint = sprayTint(i, p, gentle);
    }
  }
}
