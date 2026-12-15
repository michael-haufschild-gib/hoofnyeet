import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { SkyFish } from '../catalogue/crew';
import type { GameState } from '../game-state';
import { smoothStep } from '../weather/clock';
import { INK } from './ink';
import { diveCue, shoal } from './mackerel';
import { awardLane, type ArcadeShot } from './staging';

// Airborne whitecaps. One painted curl, reused under the belly of every fish.
function whitewater() {
  return new Graphics()
    .moveTo(-73, 9)
    .bezierCurveTo(-26, 19, -27, -13, -12, -19)
    .quadraticCurveTo(-21, 1, -4, -5)
    .bezierCurveTo(8, -7, 30, 3, 38, -10)
    .quadraticCurveTo(49, -23, 55, -12)
    .bezierCurveTo(42, -17, 56, 9, 28, 15)
    .quadraticCurveTo(-3, 21, -73, 9)
    .fill(0x18cce3)
    .stroke({ color: INK.plum, width: 3.5, join: 'round' })
    .moveTo(-47, 10)
    .quadraticCurveTo(-26, 6, -19, -7)
    .quadraticCurveTo(-26, 10, 3, 3)
    .bezierCurveTo(27, -2, 34, 8, 44, -10)
    .quadraticCurveTo(42, 12, 11, 10)
    .fill(INK.cream);
}

function marker() {
  return new Graphics({ label: 'dive-now' })
    .poly([-7, -12, 7, -12, 7, 0, 17, 0, 0, 15, -17, 0, -7, 0])
    .fill(INK.lime)
    .stroke({ color: INK.plum, width: 4, join: 'round' })
    .moveTo(-3, -8)
    .lineTo(-3, 4)
    .stroke({ color: INK.cream, width: 2, cap: 'round' });
}

function whirl() {
  return new Graphics()
    .circle(0, 0, 9)
    .fill(INK.cream)
    .stroke({ color: INK.plum, width: 1.8 })
    .moveTo(-7, 2)
    .bezierCurveTo(-9, -9, 8, -10, 7, 1)
    .bezierCurveTo(6, 8, -3, 8, -4, 1)
    .bezierCurveTo(-5, -3, 2, -5, 2, 1)
    .stroke({ color: INK.plum, width: 2.3, cap: 'round' });
}

function aboard(f: SkyFish, t: number, reduced: boolean) {
  const age = t - (f.ride?.at ?? Infinity);
  const power = Math.min(1, (f.ride?.push ?? 0) / 112);
  const passed = t - f.at;
  const release = smoothStep(0.79, 1.11, age);
  const ride = smoothStep(0, 0.19, age);
  const spring = smoothStep(0.016, 0.34, age);
  const off = f.ride ? release : smoothStep(0.09, 0.44, passed);
  const alpha = smoothStep(0, 0.12, t - f.since) * (1 - off);
  const wave = reduced ? 0 : Math.sin(t * 16);
  const press = reduced ? 0 : Math.sin(Math.PI * smoothStep(0, 0.13, age));
  const swell = reduced ? ride : smoothStep(0.2, 0.41, age);
  const turn = reduced ? 0 : Math.PI * spring + 0.14 * wave - 0.035;
  return { age, alpha, release, ride, swell, power, wave, press, turn };
}

// Fold the distant approach into the spare room behind the rider. Preserve
// the exact slope of the physical path as the fish reaches the hooves.
function frame(
  shot: ArcadeShot,
  s: GameState,
  fish: SkyFish,
  reduced: boolean,
) {
  const a = aboard(fish, s.phaseTime, reduced);
  if (a.alpha <= 0) return;
  const { x, y } = shoal(s, fish);
  const z = shot.subjectZoom ?? shot.zoom;
  const room = shot.bottom - shot.top;
  const base = Math.min(136, shot.w * 0.21, room * 0.51, Math.max(53, 115 * z));
  const ski = Math.min(248, shot.w * 0.42, room * 0.8, Math.max(68, 193 * z));
  const size = base + (ski - base) * a.swell * (0.75 + 0.25 * a.power);
  const width = size * (1 - 0.24 * a.press);
  const height = 0.61 * size * (1 + 0.3 * a.press);
  const c = Math.abs(Math.cos(a.turn)),
    r = Math.abs(Math.sin(a.turn));
  const top = (r * width + c * height) * 0.5 + 3;
  const edge = (c * width + r * height) * 0.5 + 3;
  const space = Math.max(1, shot.x - edge);
  const tail = space * Math.tanh((x * shot.zoom) / space);
  const off = reduced ? 0 : a.release;
  const shift = tail * (1 - a.ride) + width * (a.ride * 0.12 + off * 0.58);
  const drop = (y * (a.ride - 1) + off * 117) * shot.zoom;
  const leap = smoothStep(0.1, 0.46, fish.at - s.phaseTime);
  const foot =
    shot.y + z * (67 + a.wave * 3) + size * (0.1 + 0.5 * leap) + drop;
  return {
    ...a,
    width,
    height,
    x: Math.max(edge, Math.min(shot.w - edge, shot.x - shift)),
    y: Math.max(shot.top + top, Math.min(shot.bottom - top, foot)),
  };
}

type Pose = NonNullable<ReturnType<typeof frame>>;

/** A bowler-hatted herring overtakes from behind, absorbs one
 * actual hoof strike and plays a briefly dazed hydrofoil. */
export class Skipper {
  readonly view = new Container({ label: 'horse-mackerel' });
  private readonly hull = new Container();
  private readonly spray = whitewater();
  private readonly arrow = marker();
  private readonly fish: Sprite;
  private readonly eye = whirl();
  private readonly dazed = new Container({ label: 'dazed' });
  private readonly stars = Array.from({ length: 3 }, (_, i) =>
    new Graphics()
      .star(0, 0, 5, 7, 3, -0.4)
      .fill(i === 1 ? INK.cream : INK.lemon)
      .stroke({ color: INK.plum, width: 2, join: 'round' }),
  );
  private readonly drops = Array.from({ length: 7 }, (_, i) =>
    new Graphics()
      .ellipse(0, 0, 5, 3.3)
      .fill(i % 2 ? INK.blue : INK.cream)
      .stroke({ color: INK.plum, width: 1.5 }),
  );
  constructor() {
    this.fish = new Sprite({
      label: 'sky-herring',
      texture: Texture.EMPTY,
      anchor: 0.5,
    });
    this.hull.addChild(this.fish, this.eye);
    this.dazed.addChild(...this.stars);
    this.view.addChild(
      this.spray,
      ...this.drops,
      this.hull,
      this.dazed,
      this.arrow,
    );
  }

  private stun(p: Pose, reduced: boolean) {
    this.eye.visible = this.dazed.visible = p.age > 0.21;
    if (!this.dazed.visible) return;
    const { height, width, turn } = p;
    this.eye.position.set(0.34 * width, -0.237 * height);
    this.eye.scale.set(Math.max(0.6, width / 130));
    this.eye.rotation = reduced ? 0 : p.age * 11;
    const orbit = reduced ? 0 : p.age * 5;
    this.dazed.position.set(
      this.eye.x * Math.cos(turn) - this.eye.y * Math.sin(turn),
      -height * 0.38,
    );
    for (const [i, star] of this.stars.entries()) {
      const u = orbit + (i * Math.PI * 2) / 3;
      star.position.set(
        Math.cos(u) * width * 0.18,
        Math.sin(u) * height * 0.12,
      );
      star.rotation = 0.4 * Math.sin(u);
      star.scale.set(Math.max(0.55, width / 165));
    }
  }

  private splash(p: Pose, time: number, density: number) {
    const count = Math.ceil(this.drops.length * density);
    this.spray.position.set(-p.width * 0.11, p.height * 0.23);
    this.spray.scale.set(p.width * 0.011, p.width * 0.009 * (1 + p.press));
    for (const [i, d] of this.drops.entries()) {
      d.visible = i < count;
      if (!d.visible) continue;
      const u = (time * 2.77 + i * 0.43) % 1;
      const left = 0.37 + u * (0.45 + 0.18 * Math.sin(i));
      const arc = 4 * u * (1 - u) * (0.28 + 0.12 * (i % 3) + p.press * 0.45);
      d.position.set(-p.width * left, p.height * (0.32 - arc));
      d.rotation = 1.3 - 2 * u;
      d.alpha = (1 - u) * 0.92;
      d.scale.set(Math.max(0.44, p.width / 126));
    }
  }

  /** Reserve room beneath the surfboard on phones, or to its right when
   * a low ceiling would force a caption straight through the skipper. */
  lettering(shot: ArcadeShot) {
    const lane = awardLane(shot);
    if (!this.view.visible) return lane;
    const f = this.view.alpha;
    if (shot.h > shot.w) {
      const below = this.view.y - shot.y + this.fish.width * 0.39;
      lane.reach += f * Math.max(0, below - lane.reach);
    } else {
      lane.x += shot.w * 0.18 * f;
      lane.width -= Math.max(0, lane.width - shot.w * 0.262) * f;
    }
    return lane;
  }

  draw(
    shot: ArcadeShot,
    s: GameState,
    reduced: boolean,
    density: number,
    texture?: Texture,
  ) {
    const visit = s.crew?.fish;
    this.view.visible = false;
    if (!visit || !texture) return;
    const p = frame(shot, s, visit, reduced);
    if (!p) return;
    this.view.visible = true;
    this.view.position.set(p.x, p.y);
    this.view.alpha = p.alpha;
    this.fish.texture = texture;
    this.fish.setSize(p.width, p.height);
    this.hull.rotation = p.turn;
    this.stun(p, reduced);
    this.splash(p, s.phaseTime, reduced ? 0 : density);
    this.arrow.visible = diveCue(s) === 'now';
    this.arrow.scale.set(Math.min(1.4, Math.max(0.62, p.width / 100)));
    const limit = shot.bottom - p.y - 18 * this.arrow.scale.y;
    this.arrow.position.set(
      -p.width * 0.21,
      Math.min(limit, p.height * 0.56 + p.wave * 2),
    );
  }
}
