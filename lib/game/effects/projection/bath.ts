import { Container, Sprite, type Texture } from 'pixi.js';
import { openingFade, shareSky } from '../../acts/curtain';
import type { GameState } from '../../game-state';
import { smoothStep } from '../../weather/clock';
import { BREATH, soapWindow } from '../../acts/shampoo';
import { shrink, solid } from '../motion/exit';
import { FILTER_VERTEX } from '../shaders/filter-vertex';
import { proceduralProgram, SceneFilter } from '../shaders/procedural-program';
import { SOAP } from './refraction';
import { projecting, type Picture } from './picture';

function pop(s: GameState, opening: number, flight: boolean) {
  if (!flight) return { elapsed: -1, spit: -1, won: false };
  const cue = s.crew?.bubble;
  const burst = opening + BREATH;
  // A late fart spits out the swallowed dentures. Keep the whale and
  // full-screen refraction on their original clock, even on a rewind.
  const stored = cue?.won && cue.at > burst;
  const elapsed = s.phaseTime - Math.min(burst, cue?.at ?? burst);
  const spit = stored ? s.phaseTime - cue.at : -1;
  if (elapsed > 1.44 && (spit < 0 || spit >= 0.76)) return;
  return { elapsed, spit, won: !!cue?.won && !stored };
}

function film(s: GameState) {
  const flight = s.phase === 'flight';
  const running = s.phase === 'runup';
  if (!projecting(s.phase)) return;
  const age = running ? s.phaseTime : 4;
  const opening = soapWindow(s);
  const shot = pop(s, opening, flight);
  if (!shot) return;
  // The bubble becomes a real flap opportunity. Bring its rim back with
  // the seal, before the earliest playable breath at 0.36 seconds.
  const seal = flight ? smoothStep(0, 0.29, s.phaseTime) : 0;
  const arrival =
    smoothStep(0.0, 0.69, age) * (1 - openingFade(s) * (1 - seal));
  return {
    ...shot,
    charge: Number(flight && s.phaseTime >= opening),
    flight,
    arrival,
    seal,
    fill: running ? smoothStep(0.7, 3.8, age) : 1,
    fade: 1 - smoothStep(0.89, 1.43, shot.elapsed),
  };
}

type Lather = NonNullable<ReturnType<typeof film>>;

function tub(r: Picture, p: Lather, t: number, room: number) {
  const tall = r.h > r.w;
  const hang = r.reduced ? 1 : smoothStep(0, 0.75, p.elapsed);
  const out = r.reduced ? 0 : 1 - p.fade;
  const split = tall ? room : 0;
  const scale = Math.min(
    r.w * (tall ? 0.44 - 0.17 * split : 0.21),
    r.h * 0.361,
  );
  const size = scale * (0.68 + 0.32 * p.arrival) * (1 - 0.42 * p.seal);
  const x =
    (tall
      ? r.w * (0.3 - 0.113 * p.seal - 0.135 * split * (1 - p.seal))
      : r.w * 0.165) +
    size * 0.064 * Math.sin(t * 3) -
    out * size;
  const y =
    Math.min(r.h * 0.397, r.hudInset + size * (tall ? 0.9 : 0.63)) +
    size * (Math.cos(t * 4) * 0.039 - 0.15 * hang);
  const element = r.framing?.subjectZoom ?? r.world.scale.x;
  const px = r.world.x + r.world.scale.x * r.pony.x;
  const py = r.world.y + r.world.scale.y * r.pony.y - 4 * element;
  const startX = x + size * (0.31 + p.fill * 0.48);
  const startY = y - size * 0.05;
  const cx = startX + (px - startX) * p.seal;
  const cy = startY + (py - startY) * p.seal;
  const radius = Math.min(r.w * 0.39, r.h * 0.35, 121 * element);
  const live = size * (0.063 + 0.397 * p.fill);
  return { tall, x, y, size, cx, cy, rad: live + p.seal * (radius - live) };
}

type Bowl = ReturnType<typeof tub>;

function button(
  slot: Float32Array,
  base: Bowl,
  t: number,
  u: number,
  index: number,
  lite: boolean,
) {
  const dy = base.size;
  const root = (t * 0.48 + 0.31 * index) % 1;
  const birth = smoothStep(0.0, 0.21, root);
  const age = 1 - smoothStep(0.78, 1, root);
  const dx = base.tall ? 0.72 : 1.52;
  const x = base.x + dy * (0.27 + root * dx);
  const y =
    base.y +
    dy *
      (0.58 * Math.sin(4 * root + index * 0.42) - 0.1 * root + 0.067 * index);
  const radius = dy * (0.124 + 0.035 * index) * birth;
  slot[0] = x / u;
  slot[1] = y / u;
  slot[2] = radius / u;
  slot[3] = lite ? 0 : age;
}

/** A whale conducts a bubble bath in the sky. The first flap can knock
 * out its false teeth, even while the horse is upside down. */
export class Bath {
  readonly view = new Container({ label: 'bath-night' });
  readonly filter = new SceneFilter({
    gl: proceduralProgram(FILTER_VERTEX, SOAP),
    resolution: 'inherit',
    padding: 0,
    resources: {
      shampoo: {
        uSphere: {
          value: new Float32Array([0.5, 0.5, 0.32, 1]),
          type: 'vec4<f32>',
        },
        uOne: { value: new Float32Array(4), type: 'vec4<f32>' },
        uTwo: { value: new Float32Array(4), type: 'vec4<f32>' },
        uThree: { value: new Float32Array(4), type: 'vec4<f32>' },
        uState: {
          value: new Float32Array([0.5, 0.5, -1, 1]),
          type: 'vec4<f32>',
        },
        uStill: { value: 0, type: 'f32' },
        uDetail: { value: 1, type: 'f32' },
      },
    },
  });
  private readonly whale = new Sprite({ anchor: 0.5, label: 'whale' });
  private readonly passenger = new Sprite({
    anchor: 0.5,
    label: 'bath-passenger',
  });
  private readonly prize = new Sprite({ anchor: 0.5, label: 'bubble-prize' });
  private readonly art: Record<string, Texture>;

  constructor(art: Record<string, Texture>) {
    this.art = art;
    this.view.addChild(this.whale, this.passenger, this.prize);
  }

  draw(r: Picture, s: GameState, now: number) {
    const shot = film(s);
    if (!shot) return;
    const clock = r.reduced ? 1.5 : now;
    const pose = tub(r, shot, clock, shareSky(s, r.reduced));
    this.view.visible = true;
    this.view.alpha = r.reduced ? shot.arrival : solid(shot.arrival);
    this.blow(pose, shot, clock, r.reduced);
    if (shot.spit >= 0) this.spit(pose, shot.spit, r.reduced, r.gentle);
    else this.float(pose, shot, clock, r.gentle, s.seed);
    this.bite(pose, shot, r.reduced, r.gentle);
    if (shot.elapsed >= 0.43 || shot.arrival <= 0) return;
    const { cx, cy, rad } = pose;
    const { charge, elapsed } = shot,
      unit = Math.min(r.w, r.h);
    const u = this.filter.resources.shampoo.uniforms;
    const density = r.budget.density;
    u.uState.set([clock, charge, elapsed, shot.arrival]);
    u.uSphere.set([cx / unit, cy / unit, rad / unit, 1]);
    button(u.uOne, pose, clock, unit, 0, false);
    button(u.uTwo, pose, clock, unit, 1, false);
    button(u.uThree, pose, clock, unit, 2, density < 0.62);
    u.uStill = Number(r.reduced);
    u.uDetail = density;
    this.filter.resolution = density < 0.9 ? 1 : 'inherit';
    this.filter.enabled = true;
  }

  private blow(b: Bowl, p: Lather, t: number, still: boolean) {
    const { x, y, size } = b;
    const { elapsed, won } = p;
    this.whale.visible = p.fade > 0;
    if (!this.whale.visible) return;
    this.whale.alpha = still ? p.fade : solid(p.fade);
    const whole = still ? 1 : shrink(p.arrival * p.fade);
    const pop = won && elapsed > 0.035;
    const tex = this.art[pop ? 'deflated' : 'whale'];
    if (tex) this.whale.texture = tex;
    const breath = 0.051 * Math.sin(8.1 * t);
    const surprise =
      smoothStep(0.02, 0.14, elapsed) * (1 - smoothStep(0.14, 0.62, elapsed));
    this.whale.position.set(
      x - size * 0.16 * surprise,
      y + size * surprise * 0.17,
    );
    this.whale.setSize(
      size * whole * (1 - breath + surprise * 0.28),
      size * whole * (1 + breath + surprise * 0.23),
    );
    this.whale.rotation = 0.068 * Math.cos(t * 3.72) - 0.26 * surprise;
  }

  private float(b: Bowl, p: Lather, t: number, gentle: boolean, seed: number) {
    const emerge = smoothStep(0.32, 0.72, p.fill);
    this.passenger.visible = !p.flight && emerge > 0.03;
    if (!this.passenger.visible) return;
    const key = gentle || seed % 2 ? 'sudsy' : 'chef';
    const tex = this.art[key];
    if (tex) this.passenger.texture = tex;
    this.passenger.alpha = 1;
    this.passenger.position.set(b.cx, b.cy);
    this.passenger.setSize(b.rad * 1.03 * emerge);
    this.passenger.rotation = 0.18 * Math.cos(4.4 * t);
  }

  // The passenger sprite is free once the bubble leaves the tub.
  private spit(b: Bowl, age: number, still: boolean, gentle: boolean) {
    const teeth = this.passenger;
    teeth.visible = age < 0.76;
    if (!teeth.visible) return;
    const art = this.art[gentle ? 'sudsy' : 'dentures'];
    if (art) teeth.texture = art;
    const t = still ? 0.35 : age / 0.76;
    const size = Math.min(b.size, b.cx * 0.55);
    teeth.position.set(
      b.cx - size * (0.32 + 2.14 * t),
      b.cy + size * (0.14 - 3.5 * t + 4.3 * t * t),
    );
    teeth.setSize(size * (0.32 + 0.48 * smoothStep(0, 0.16, t)));
    teeth.rotation = still ? 0 : -9.4 * t;
    teeth.alpha = solid(1 - smoothStep(0.58, 0.76, age));
  }

  private bite(b: Bowl, p: Lather, still: boolean, gentle: boolean) {
    const t = p.elapsed;
    this.prize.visible = t >= 0 && t < 1.276;
    if (!this.prize.visible) return;
    const key = p.won ? (gentle ? 'sudsy' : 'dentures') : 'plug';
    const tex = this.art[key];
    if (tex) this.prize.texture = tex;
    const take = still ? 1 : smoothStep(0, 0.48, t);
    const leave = still ? 0 : smoothStep(0.54, 1.27, t);
    const end = b.x + b.size * 0.61;
    const up = still ? 0 : Math.sin(take * Math.PI) * b.size * 0.46;
    this.prize.position.set(
      b.cx + (end - b.cx) * take - b.size * leave * 2.7,
      b.cy + (b.y - b.cy) * take - up + b.size * leave * 0.87,
    );
    const size = b.size * (0.38 + 0.43 * take);
    this.prize.setSize(size * (1 + up / b.size));
    this.prize.rotation = still ? 0 : -5.94 * (1 - take) - leave * 6.9;
    this.prize.alpha = solid(p.fade * (1 - smoothStep(0.7, 1.33, t)));
  }
}
