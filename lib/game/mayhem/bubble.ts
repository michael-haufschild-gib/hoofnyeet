import { smoothStep } from '../weather/clock';
import type { GameState } from '../game-state';
import type { Star } from './demolition';
import { Balloon, popped } from './balloon';
import { audible, CUE, HEADS, remark } from './lines';

const LIFE = 3.3;
/** Pixels the distance counter keeps for itself. */
const COUNTER = 58;
/** Buttercup and everything stuck to her, in track units around her. */
const PONY = { half: 155, high: 120 };

interface Lens {
  w: number;
  h: number;
  zoom: number;
  world: { x: number; y: number };
  reduced: boolean;
}

function clamp(v: number, low: number, high: number) {
  return Math.max(low, Math.min(high, v));
}

/** The talking head on the course, wherever its house is flying. */
function mouthpiece({ stop, pose, wide, high }: Star) {
  const [u, v] = HEADS[stop.venue];
  const x = (u - 0.5) * wide;
  const y = (v - 0.5) * high;
  const c = Math.cos(pose.lean);
  const n = Math.sin(pose.lean);
  return { x: pose.x + x * c - y * n, y: pose.y + x * n + y * c };
}

/** A speaker who has left the picture takes the balloon along. */
function onStage({ w, zoom, world }: Lens, x: number) {
  const at = world.x + x * zoom;
  return 1 - smoothStep(10, 90, Math.max(-at, at - w));
}

/** Over the speaker and on the screen. The paper slides along its own tail
 * to stay clear of Buttercup, so it never jumps. Without room beside her it
 * goes up over her head. */
function place(
  { w, h, zoom, world }: Lens,
  s: GameState,
  head: { x: number; y: number },
  room: Balloon['room'],
) {
  const size = clamp(w / 1050, 0.68, 1.1);
  const half = room.half * size;
  const x = clamp(world.x + head.x * zoom, 50 * size, w - 50 * size);
  const y = clamp(world.y + head.y * zoom, COUNTER + room.tall * size, h * 0.7);
  const pony = {
    x: world.x + (s.wreck?.focusX ?? s.x) * zoom,
    y: world.y + (s.wreck?.focusY ?? s.y) * zoom,
  };
  const above = pony.y - PONY.high * zoom - y;
  const below = y - room.tall * size - pony.y - PONY.high * zoom;
  const near = 1 - smoothStep(-40, 20, Math.max(above, below));
  const clear = Math.min(x, pony.x - PONY.half * zoom - half);
  const middle = clamp(x + (clear - x) * near, half + 6, w - half - 6);
  const tight = near * smoothStep(0, 40, half + 6 - clear);
  const lift = tight * Math.min(-above, y - COUNTER - room.tall * size);
  const reach = Math.max(1, room.travel * size);
  return {
    x,
    y: y - Math.max(0, lift),
    size,
    shift: clamp((middle - x) / reach, -1, 1),
  };
}

/** One speech balloon for whoever is still able to talk. */
export class Bubble {
  private readonly balloon = new Balloon();

  get view() {
    return this.balloon.view;
  }

  /** Paper on the screen that nobody should write across. */
  get area() {
    return this.balloon.area;
  }

  draw(lens: Lens, s: GameState, star: Star | undefined) {
    const { balloon } = this;
    const t = (star?.t ?? -1) - CUE;
    if (!star || t < 0 || t >= LIFE - CUE) return balloon.hide();
    const head = mouthpiece(star);
    const present = onStage(lens, head.x) * audible(s);
    if (present <= 0) return balloon.hide();
    balloon.write(remark(star.stop, s.seed).text);
    const { reduced } = lens;
    balloon.hang({
      ...place(lens, s, head, balloon.room),
      lean: reduced ? 0 : Math.sin(t * 5) * 0.025 - 0.03,
      open: popped(t, LIFE - CUE, reduced) * present,
    });
  }

  dispose() {
    this.balloon.dispose();
  }
}
