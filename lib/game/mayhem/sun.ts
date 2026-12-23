import { Container, Graphics } from 'pixi.js';
import { GROUND_Y } from '../art/geometry';
import { SHOULDER } from '../art/running-lane';
import { noise } from '../catalogue/escalation';
import { TRACK } from '../data/course-tuning';
import type { WorldId } from '../content';
import { Players } from '../effects/gear/players';
import { roll } from '../effects/gear/reels';
import type { GameState } from '../game-state';
import type { Offcuts } from './offcuts';
import { heavenAt, type Mood } from './party/heavens';
import { Troupe } from './puppet';

const FLOOR = GROUND_Y - SHOULDER;
/** Scene seconds after takeoff at which it lets go of the sky. */
const SUNSET = 3.1;
/** How far from the trampoline she is when it understands the plan. */
const HUNCH = 430;
const GIBS = ['eye', 'brain', 'sausage', 'heart', 'bone'] as const;

interface Lens {
  w: number;
  h: number;
  zoom: number;
  world: { x: number; y: number };
  reduced: boolean;
  gentle: boolean;
  budget: { density: number };
}

interface Seat {
  x: number;
  y: number;
  size: number;
}

/** What it looks like and since when. */
function look(s: GameState, t: number): [Mood, number] {
  if (t < 0) {
    const close = TRACK.trampoline - s.x < HUNCH;
    return [close ? 'nervous' : 'happy', 9];
  }
  if (t < 0.9) return ['scream', t];
  if (t < 2.1) return ['melting', t - 0.9];
  return ['burnt', t - 2.1];
}

/** It shines on the nicest morning anybody ever had, and it is the first to
 * see where the horse is going. Screen space, behind the road. */
export class Sun {
  readonly view = new Container({ label: 'mayhem-sun' });
  private readonly face: Troupe;
  private readonly bits: Players;
  private readonly cord = new Graphics();
  private world: WorldId = 'farm';
  private heaven = heavenAt('farm');

  constructor({ art }: Offcuts) {
    this.face = new Troupe(art, 'sun-face');
    this.bits = new Players(art);
    this.view.addChild(this.cord, this.face.view, this.bits.view);
  }

  begin(lens: Lens) {
    this.cord.clear();
    this.face.begin();
    this.bits.begin(lens.budget.density, false, 24, lens);
  }

  end() {
    this.face.end();
    this.bits.end();
  }

  /** `t` counts from takeoff and is negative while the world is still nice. */
  draw(lens: Lens, s: GameState, now: number, t: number) {
    if (s.world !== this.world) {
      this.world = s.world;
      this.heaven = heavenAt(s.world);
    }
    const aside = 0.09 * (noise(s.seed + 85, 1) - 0.5);
    const seat = {
      x: lens.w * ((lens.w > lens.h ? 0.6 : 0.68) + aside),
      y: lens.h * 0.2,
      size: Math.min(lens.w, lens.h) * 0.34,
    };
    if (t < SUNSET) this.shine(seat, s, now, t);
    else if (!lens.reduced) this.sunset(lens, s, seat, t - SUNSET);
  }

  private shine({ x, y, size }: Seat, s: GameState, now: number, t: number) {
    const [id, since] = look(s, t);
    const calm = id === 'happy' ? 1 : 0;
    const shake = calm ? 0 : Math.sin(now * 61) * size * (t < 0 ? 0.006 : 0.02);
    const shock = 1 + 0.5 * Math.exp(-since * 7) * Math.cos(since * 30);
    const beat = 1 + 0.045 * Math.sin(now * 8.4) * calm;
    const lean = Math.sin(now * (calm ? 1.7 : 5)) * (calm ? 0.12 : 0.06);
    const at = {
      x: x + shake,
      y: y + Math.max(0, t) * size * 0.05,
      size: size * beat * shock,
      lean,
      squash: id === 'melting' ? 1 + 0.12 * since : 1,
      now,
    };
    if (this.heaven.hangs) this.hang(at, size);
    this.pose(id, at);
    if (this.heaven.bursts && id === 'melting')
      roll(this.bits, 'gush', { x, y, size: size * 1.9, u: since / 0.8 });
  }

  /** The cord ends inside the lamp and swings with it. */
  private hang({ x, y, lean }: Seat & { lean: number }, size: number) {
    this.cord
      .moveTo(x - lean * size * 0.5, -8)
      .quadraticCurveTo(x, y * 0.3, x + lean * size * 0.3, y - size * 0.3)
      .stroke({ width: size * 0.034, color: '#2b1230' })
      .stroke({ width: size * 0.014, color: '#6d5a70' });
  }

  private pose(
    id: Mood,
    p: Seat & { lean: number; squash: number; now: number },
  ) {
    const { art, grow, x, y } = this.heaven.looks[id];
    const size = p.size * grow;
    this.face.print(art, {
      x: p.x - x * size,
      y: p.y - y * size,
      size,
      lean: p.lean,
      squash: p.squash,
      t: p.now,
      mood: 1,
    });
  }

  /** It falls behind the grandstand. The sun is served sunny side up. */
  private sunset(lens: Lens, s: GameState, { x, y, size }: Seat, t: number) {
    const floor = lens.world.y + FLOOR * lens.zoom - size * 0.3;
    const gravity = lens.h * 2.6;
    const land = Math.sqrt((2 * Math.max(1, floor - y)) / gravity);
    if (t < land) {
      this.pose('burnt', {
        x: x + t * size,
        y: y + 0.5 * gravity * t * t,
        size,
        lean: t * 5,
        squash: 1 + t * 0.3,
        now: t,
      });
      return;
    }
    this.breakfast(lens, s, { x: x + land * size, y: floor, size }, t - land);
  }

  /** The horse is long gone, so the plate is left behind with the scenery. */
  private breakfast(lens: Lens, s: GameState, seat: Seat, age: number) {
    const { y, size } = seat;
    const x = seat.x - lens.w * 0.3 * Math.max(0, age - 0.4) ** 1.2;
    const { plate } = this.heaven;
    const wide = size * plate.wide;
    if (x < -wide / plate.flat) return;
    const slap = Math.exp(-age * 6) * Math.cos(age * 23);
    this.face.print(plate.art, {
      x,
      y: y - size * 0.1,
      size: wide * (1 - 0.35 * Math.exp(-age * 16)),
      lean: 0,
      squash: plate.flat * (1 - 0.45 * slap),
      t: age + 1,
      mood: 1,
    });
    if (age < 1.6) this.toppings(lens, s, { x: seat.x, y, size }, age);
  }

  private toppings(
    lens: Lens,
    s: GameState,
    { x, y, size }: Seat,
    age: number,
  ) {
    const gravity = lens.h * 1.1;
    for (let i = 0; i < 14; i++) {
      const key = GIBS[i % GIBS.length] ?? 'eye';
      const n = noise(s.seed + 86, i);
      this.bits.print(
        key,
        x + (n - 0.5) * lens.w * 0.9 * age,
        y - lens.h * (0.5 + 0.9 * n) * age + gravity * age * age,
        size * (0.16 + 0.16 * noise(s.seed + 87, i)),
        age * (6 + i),
      );
    }
  }

  reset() {
    this.face.begin();
    this.bits.begin(0, false);
    this.end();
  }

  dispose() {
    this.cord.destroy();
    this.face.dispose();
    this.bits.dispose();
    this.view.destroy();
  }
}
