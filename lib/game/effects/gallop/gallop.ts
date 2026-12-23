import { Container, Graphics, type Texture } from 'pixi.js';
import { GROUND_Y } from '../../art/geometry';
import type { WorldId } from '../../content';
import { PHYSICS, TRACK, type GameState } from '../../game-state';
import { ActLayer } from '../act-layer';
import { shrink, solid } from '../motion/exit';
import { heelFlare, hoofFlash, roadCloud, SURFACE, windCut } from './road';
import { Runaway } from './runaway';

const span = PHYSICS.maxSpeed - PHYSICS.minSpeed;
const puffSpacing = 34;
const trailLength = puffSpacing * 3;

function clamp(n: number) {
  return Math.max(0, Math.min(1, n));
}

// A tap stays readable for four frames at 15 Hz. An overlapping tap gets
// its own origin instead of dragging the previous plume along the road.
class Skid {
  readonly view: Graphics;
  x = 0;
  at = -Infinity;
  constructor(label: string) {
    this.view = new Graphics({ label });
  }

  pose(time: number, origin: number, speed: number, tint: number) {
    const age = (time - this.at) / 0.29;
    const p = this.view;
    p.visible = age >= 0 && age < 1 && this.x <= origin + 1;
    if (!p.visible) return;
    const pop = clamp(age * 4);
    p.position.set(this.x - origin - 32 - age * 32, -1 - 6 * age * age);
    p.scale.set(0.35 + 0.4 * pop + 0.28 * speed, 0.6 + pop * (1 - age) * 0.72);
    p.tint = tint;
    p.alpha = solid(1 - age * age);
  }
}

function puff(p: Graphics, age: number, speed: number, kick: number) {
  const swell = Math.sin(Math.PI * age);
  const growth = (0.5 + swell * 0.69) * (0.8 + 0.45 * speed);
  p.position.set(-41 - age * 132, -2 - age * age * (18 + speed * 25));
  p.scale.set(growth * (1 + kick * 0.23), growth * (0.74 + age * 0.67));
  p.alpha = solid(1 - age * age);
}

function cut(p: Graphics, age: number, speed: number, kick: number, y: number) {
  p.position.set(-38 - 30 * age, y + age * 3);
  p.rotation = -0.04;
  p.scale.set(0.63 + speed * 0.57 + kick * 0.34, 0.76 + 0.42 * speed);
  p.alpha = Math.sin(age * Math.PI) * (0.24 + 0.55 * speed + 0.21 * kick);
}

/** A trackside layer behind the rig. All transforms are sampled from
 * distance, the two latest taps and scene time. No ticker or emitted sprites. */
export class GallopEffects extends ActLayer {
  soleX = 0;
  private readonly runner: Runaway;
  private readonly spark = new Graphics({ label: 'hoof-spark' });
  private readonly current = new Skid('heel-pop');
  private readonly previous = new Skid('heel-echo');
  private readonly clouds = [roadCloud(), roadCloud(), roadCloud()];
  private readonly wake = new Container({ label: 'dust-wake' });
  private readonly chips = new Container({ label: 'road-flecks' });
  private readonly low = new Graphics();
  private readonly high = new Graphics();
  private readonly loose = [
    this.previous.view,
    ...this.clouds,
    this.current.view,
    this.low,
    this.high,
  ];
  private readonly wind = new Container({ label: 'speed-slashes' });
  private readonly top = windCut();
  private readonly middle = windCut();
  private readonly bottom = windCut();
  private course?: WorldId;

  constructor(art: Readonly<Record<string, Texture>>) {
    super({ label: 'gallop', visible: false, eventMode: 'none' });
    this.runner = new Runaway(art);
    this.wind.addChild(this.top, this.middle, this.bottom);
    this.low.context.batchMode = this.high.context.batchMode = 'batch';
    this.chips.addChild(this.low, this.high);
    this.wake.addChild(
      this.previous.view,
      ...this.clouds,
      this.current.view,
      this.chips,
    );
    this.addChild(this.wind, this.wake, this.runner, this.spark);
    this.y = GROUND_Y - 1;
  }

  kick(x: number, time: number) {
    if (time === this.current.at && x === this.current.x) return;
    this.previous.at = this.current.at;
    this.previous.x = this.current.x;
    this.current.at = time;
    this.current.x = x;
  }

  reset() {
    this.park();
    this.current.at = this.previous.at = -Infinity;
    this.soleX = 0;
  }

  private surface(world: WorldId) {
    if (this.course === world) return;
    this.course = world;
    const zone = SURFACE[world];
    for (const p of this.clouds) p.tint = zone.dust;
    hoofFlash(this.spark.clear(), zone.spark);
    heelFlare(this.previous.view.clear(), zone.spark);
    heelFlare(this.current.view.clear(), zone.spark);
    this.middle.tint = zone.spark;
    this.bottom.tint = zone.dust;
    zone.fleck(this.low.clear());
    zone.fleck(this.high.clear());
  }

  draw(
    s: GameState,
    time: number,
    world: Container,
    reduced: boolean,
    density: number,
    gentle: boolean,
  ) {
    const leap = s.phase === 'approach' ? s.phaseTime : 0;
    const running = s.phase === 'runup';
    if (!running && !(s.phase === 'approach' && leap < 0.24 && !reduced))
      return this.park();
    this.show();
    this.x = s.x - s.vx * leap;
    const rest = 1 - leap / 0.24;
    const speed = clamp((s.speed - PHYSICS.minSpeed) / span);
    const age = time - this.current.at;
    const kick = age < 0 ? 0 : clamp(1 - age / 0.23);
    this.surface(s.world);
    const tint = gentle ? 0xffbeda : 0xffffff;
    this.spark.tint = tint;
    this.flash(running, speed, kick, reduced);
    if (reduced) return;
    if (density >= 0.55) this.previous.pose(time, this.x, speed, tint);
    else this.previous.view.visible = false;
    this.current.pose(time, this.x, speed, tint);
    this.trail(Math.max(0, s.x - TRACK.start), speed, kick, density);
    const room = this.x + world.x / world.scale.x;
    this.runner.chase(
      s.world,
      s.x,
      room,
      clamp((speed - 0.66) / 0.22) * rest,
      kick,
      density === 1,
    );
    this.settle(rest);
  }

  /** Once she has jumped, her dust stays behind and shrinks on the spot. */
  private settle(rest: number) {
    this.wind.alpha = rest;
    this.spark.alpha *= rest;
    const size = shrink(rest);
    for (const p of this.loose) {
      p.scale.set(p.scale.x * size, p.scale.y * size);
      p.alpha *= solid(rest);
    }
  }

  private flash(
    running: boolean,
    speed: number,
    kick: number,
    reduced: boolean,
  ) {
    this.wind.visible = this.wake.visible = !reduced;
    this.spark.position.set(running ? this.soleX : -35, -1);
    if (reduced) {
      this.runner.visible = false;
      this.spark.scale.set(0.28 + speed * 0.11 + kick * 0.06);
      this.spark.alpha = 0.62;
      return;
    }
    this.spark.scale.set(0.48 + speed * 0.3 + kick * 0.46);
    this.spark.alpha = 0.6 + speed * 0.18 + kick * 0.22;
  }

  private trail(
    distance: number,
    speed: number,
    kick: number,
    density: number,
  ) {
    const full = density === 1;
    const normal = density >= 0.55;
    const phase = distance / trailLength;
    this.top.visible = normal;
    this.bottom.visible = full;
    cut(this.middle, phase % 1, speed, kick, -70);
    if (normal) cut(this.top, (phase + 0.39) % 1, speed, kick, -91);
    if (full) cut(this.bottom, (phase + 0.68) % 1, speed, kick, -46);
    let count = 1 + Number(normal) + Number(full);
    let start = distance;
    for (const cloud of this.clouds) {
      cloud.visible = count > 0 && start >= 0;
      if (cloud.visible)
        puff(cloud, (start % trailLength) / trailLength, speed, kick);
      start -= puffSpacing;
      count--;
    }
    this.chips.visible = normal;
    if (normal) this.fling((phase + 0.1) % 1, (phase + 0.55) % 1, speed, full);
  }

  private fling(u: number, v: number, speed: number, full: boolean) {
    this.low.position.set(
      -49 - u * 104,
      -12 - Math.sin(Math.PI * u) * (18 + speed * 22),
    );
    this.low.rotation = u * 6;
    this.low.alpha = Math.sin(Math.PI * u);
    this.low.scale.set(0.5 + speed * 0.36);
    this.high.visible = full;
    if (!full) return;
    this.high.position.set(
      -58 - v * 132,
      -11 - Math.sin(Math.PI * v) * (26 + speed * 44),
    );
    this.high.rotation = 2 - v * 8;
    this.high.alpha = Math.sin(Math.PI * v);
    this.high.scale.set(0.44 + speed * 0.26);
  }
}
