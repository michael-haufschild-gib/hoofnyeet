import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { Plasma } from '../effects/shaders/plasma';
import { smoothStep } from './clock';
import type { StormShot, WeatherCamera } from './framing';

type Drawings = Record<string, Texture>;

function part(label: string) {
  return new Sprite({ label, anchor: 0.5 });
}

function puppet(sprite: Sprite, texture: Texture | undefined, size: number) {
  sprite.texture = texture ?? Texture.EMPTY;
  sprite.setSize(size, size);
}

function pupils() {
  const g = new Graphics({ label: 'pilot-lights' });
  for (const [x, y] of [
    [-27, -32],
    [14, -20],
  ] as const) {
    g.ellipse(x, y, 6.5, 8).fill(0xfc3381);
    g.circle(x + 1, y - 1, 3.8).fill(0xfffbde);
  }
  return g;
}

function cords() {
  const g = new Graphics({ label: 'suspenders' });
  for (const side of [-1, 1]) {
    g.moveTo(side * 14, 4).lineTo(side * 33, -51);
    g.moveTo(side * 14, 4).lineTo(side * 5, -46);
  }
  return g
    .stroke({ width: 4.6, color: 0x3a1331 })
    .stroke({ width: 1.9, color: 0xffefaf });
}

function flash(at: number) {
  return smoothStep(-0.02, 0.04, at) * (1 - smoothStep(0.068, 0.346, at));
}

function port(
  x: number,
  y: number,
  diameter: number,
  tilt: number,
  empty: boolean,
) {
  const forward = empty ? 0 : -0.056;
  const down = empty ? 0.32 : 0.36;
  return {
    x: x + diameter * (Math.cos(tilt) * forward - Math.sin(tilt) * down),
    y: y + diameter * (Math.sin(tilt) * forward + Math.cos(tilt) * down),
  };
}

function origin(r: WeatherCamera, shot: StormShot) {
  const { age, cloud, returned, ignition, strike } = shot;
  const shake = r.reduced ? 0 : 1;
  const height = Math.min(r.h * 0.36, cloud.width * 0.65);
  const size = Math.max(38, height);
  const wide = r.w > r.h;
  const sailing = smoothStep(0, 0.71, strike);
  const turn = Math.max(0, returned - 0.255);
  const eject = smoothStep(0.0, 0.5, turn);
  const recoil = shake * Math.max(flash(ignition), flash(strike));
  const hold = smoothStep(0.97, 1.74, shot.wet);
  const x =
    cloud.x +
    size * (wide ? 0.06 : 0.18 - 0.41 * sailing) +
    size * shake * 0.079 * Math.cos(age * 4.05);
  const y = cloud.y + size * ((wide ? 0 : 0.012) - 0.083 * recoil);
  const tilt = -0.17 + shake * (Math.cos(age * 4) * 0.16 + recoil * 0.19);
  const drop = shake * (r.h * 0.63 * turn * turn - size * 1.68 * turn);
  const roll = tilt + shake * turn * 6.24;
  const diameter = size * (1 - 0.52 * eject);
  const empty = returned >= 0.255;
  const originX = x - shake * size * 0.72 * turn;
  return {
    port: port(originX, y + drop, diameter, roll, empty),
    x: originX,
    y: y + drop,
    diameter,
    roll,
    empty,
    eye: Math.sin(3.6 * age) * shake,
    size,
    chuteX: x + shake * size * (0.16 * eject + 0.18 * Math.sin(turn * 4.4)),
    chuteY:
      y +
      size *
        (0.26 * eject +
          shake * (turn * 0.43 - 3.1 * turn * Math.exp(-turn * 6))) +
      r.h * 0.2 * hold,
    turn,
  };
}

function transmission(shot: StormShot, reduced: boolean) {
  const { strike, ignition, age, returned, wet } = shot;
  const first = Math.max(flash(ignition), flash(strike));
  const answer =
    smoothStep(-0.008, 0.06, returned) *
    (1 - smoothStep(0.245, 0.46, returned));
  const active =
    smoothStep(0.02, 0.21, ignition) * (1 - smoothStep(0.36, 0.78, ignition));
  const lock =
    smoothStep(0.0, 0.3, strike) * (1 - smoothStep(0.89, 1.25, strike));
  const power = Math.max(0.98 * answer, first, 0.65 * active, 0.64 * lock);
  const scan =
    smoothStep(0.47, 1.19, age) *
    (1 - smoothStep(0.0, 0.18, ignition)) *
    (1 - smoothStep(-0.03, 0.16, strike));
  const target = strike < 0 ? shot.tail : shot.crown;
  return {
    target: {
      x: target.x + (reduced ? 0 : scan * 37 * Math.sin(age * 7)),
      y: target.y + (reduced ? 0 : scan * 12 * Math.cos(age * 5)),
    },
    band: returned >= 0 ? 2 : strike >= 0 || ignition >= 0 ? 0 : 1,
    clock: reduced ? 0.58 : age,
    power:
      (reduced ? 0.62 : 1) *
      (1 - smoothStep(0.0, 0.31, wet)) *
      Math.max(0.33 * scan, power),
  };
}

/** One pilot. A very unfortunate choice of emergency parachute. */
export class Martians {
  readonly view = new Container({ label: 'private-invasion', visible: false });
  readonly ray = new Plasma();
  private readonly cockpit = new Container({ label: 'alien-cockpit' });
  private readonly saucer = part('martian');
  private readonly eyes = pupils();
  private readonly escape = new Container({ label: 'escape' });
  private readonly aviator = part('pilot');
  private readonly silk = part('bloomers');
  private readonly lines = cords();
  private readonly art: Drawings;

  constructor(art: Drawings) {
    this.art = art;
    this.cockpit.addChild(this.saucer, this.eyes);
    this.escape.addChild(this.lines, this.silk, this.aviator);
    this.view.addChild(this.cockpit, this.ray.view, this.escape);
  }

  draw(r: WeatherCamera, shot: StormShot) {
    const pose = origin(r, shot);
    const { empty, diameter, x, y, roll, turn } = pose;
    const powered = transmission(shot, r.reduced);
    const { target, band, clock, power } = powered;
    this.view.alpha = shot.opacity;
    this.cockpit.position.set(x, y);
    this.cockpit.scale.set(diameter / 379);
    this.cockpit.rotation = roll;
    this.cockpit.visible = y < r.h + diameter;
    this.saucer.texture =
      (empty ? this.art.vacant : this.art.ufo) ?? Texture.EMPTY;
    this.saucer.setSize(379, empty ? 379 : 357);
    this.eyes.visible = !empty;
    this.eyes.position.set(2 * pose.eye, 1);
    this.eyes.scale.y = 0.927 + 0.106 * pose.eye;
    this.eyes.tint = band === 0 ? 0xffffff : 0x99ffff;
    const from = band === 2 ? target : pose.port;
    const to = band === 2 ? pose.port : target;
    const spill =
      Math.max(44, Math.min(126, pose.size * 0.66)) * (0.65 + power * 0.43);
    this.ray.draw(from, to, spill, clock, power, band, r.budget.density);
    this.escape.visible = empty;
    if (!empty) return;

    const open = r.reduced ? 1 : smoothStep(0.115, 0.43, turn);
    const bob = r.reduced ? 0 : Math.sin(7.5 * turn) * 0.18;
    const canopy = (1 + Math.sin(open * Math.PI) * 0.26) * open;
    this.escape.position.set(pose.chuteX, pose.chuteY);
    this.escape.scale.set(pose.size * 0.0086);
    this.escape.rotation = bob + 0.09;
    this.lines.scale.set(canopy);
    this.lines.visible = canopy > 0.03;
    this.silk.y = -71 * canopy;
    puppet(this.silk, this.art.bloomers, canopy * 95);
    puppet(this.aviator, this.art.pilot, 73 + 11 * (1 - open));
    this.aviator.rotation = bob * 0.78 + (r.reduced ? 0 : 6.28 * (1 - open));
    this.aviator.y = open * 13;
  }
}
