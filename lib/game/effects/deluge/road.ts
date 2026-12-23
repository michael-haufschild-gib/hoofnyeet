import { Container, type Texture } from 'pixi.js';
import { VAN, type Chase, type Missile } from '../../catalogue/encores/road';
import type { CrashFrame } from '../../catalogue/wreck';
import type { ArcadeShot } from '../../crew/sightlines';
import { smoothStep } from '../../weather/clock';
import { Players } from '../gear/players';
import { collide } from '../ricochet/actors';
import { FluidPool } from '../splatter/pool';
import { axleLoad } from '../rescue/load';
import { spatter, type View } from '../rescue/spray';
import { RescueVan } from '../rescue/van';
import type { DelugeFrame } from './balcony';

function project(p: Missile, v: View, t: number, seed: number) {
  const h = p.hit?.victim !== undefined ? p.hit : undefined;
  const z = v.z;
  return {
    role: p.role,
    x: v.x + p.x * z,
    y: v.y + p.y * z,
    size: p.size * z,
    age: t - p.at,
    angle: p.angle,
    floor: v.y,
    seed: seed + p.index * 809,
    vx: p.vx * z,
    vy: p.vy * z,
    hit: h && {
      age: t - h.at,
      power: h.power,
      nx: h.nx,
      ny: h.ny,
      angle: h.angle,
      x: v.x + h.x * z,
      y: v.y + h.y * z,
      cx: v.x + h.cx * z,
      cy: v.y + h.cy * z,
    },
  };
}

/** The projectile passes behind the body. The van has to pass over the
 * body, including the head and the torn coat when their layer breaks out. */
export class Road {
  readonly back = new Container({ label: 'behind-the-pony', visible: false });
  private readonly props: Players;
  readonly front = new Container({ label: 'over-the-pony', visible: false });
  private readonly spray: Players;
  private readonly wet = new FluidPool(1);
  private van?: RescueVan;

  private readonly art: Record<string, Texture>;
  constructor(art: Record<string, Texture>) {
    this.art = art;
    this.props = new Players(art, true);
    this.back.addChild(this.wet.view, this.props.view);
    this.spray = new Players(art);
    this.front.addChild(this.spray.view);
  }

  private drive(
    a: Chase,
    w: CrashFrame,
    v: View,
    r: DelugeFrame,
    seed: number,
  ) {
    if (!this.van && this.art.rescue) {
      this.van = new RescueVan(this.art);
      this.front.addChildAt(this.van.view, 0);
    }
    const car = this.van;
    if (!car) return;
    const width = VAN.width;
    const x = v.x + v.z * a.x;
    car.view.visible = true;
    car.view.position.set(x, v.y);
    car.view.scale.set((width * v.z) / 256);
    car.view.alpha =
      smoothStep(0, 0.088, w.time - a.at) *
      (a.clear ? 1 - smoothStep(0.59, 0.83, w.time - a.clear) : 1);
    car.draw({
      age: w.time - a.at,
      travel: (a.x - a.start) / width,
      nose: axleLoad(a, w, VAN.front, a.front),
      tail: axleLoad(a, w, VAN.rear, a.rear),
      frontAge: a.front ? w.time - a.front.at : -1,
      rearAge: a.rear ? w.time - a.rear.at : -1,
      frontTravel: a.front ? (a.x - a.front.axle) / width + VAN.front : 0,
      rearTravel: a.rear ? (a.x - a.rear.axle) / width + VAN.rear : 0,
      gentle: r.gentle,
      reduced: r.reduced,
    });
    if (!r.reduced) spatter(this.spray, v, a, w, seed);
  }

  draw(
    r: DelugeFrame,
    w: CrashFrame | null | undefined,
    shot: ArcadeShot | undefined,
    seed: number,
  ) {
    const a = w?.road?.van,
      p = w?.road?.guest;
    if (!w || !shot || w.show?.stomp || !(a || p)) {
      this.front.visible = this.back.visible = false;
      return;
    }
    this.front.visible = true;
    this.back.visible = !!p;
    const v = { x: r.world.x, y: r.world.y, z: shot.zoom };
    this.back.position.set(-v.x / v.z, -v.y / v.z);
    this.back.scale.set(1 / v.z);
    const density = r.reduced ? 0 : r.budget.density;
    this.spray.begin(density, r.gentle, 0, shot);
    if (p) {
      this.props.begin(density, r.gentle, 0, shot);
      this.wet.begin();
      const pose = project(p, v, w.time, seed);
      const age = p.hit ? w.time - p.hit.at : pose.age - 0.84;
      this.back.alpha =
        smoothStep(0, 0.084, pose.age) * (1 - smoothStep(0.73, 1.03, age));
      collide(this.props, this.spray, this.wet, pose);
      this.wet.end();
      this.props.end();
    }
    if (a) this.drive(a, w, v, r, seed);
    else if (this.van) this.van.view.visible = false;
    this.spray.end();
  }

  dispose() {
    this.wet.dispose();
    this.props.dispose();
    this.back.destroy();
    this.van?.dispose();
    this.spray.dispose();
    this.front.destroy();
  }
}
