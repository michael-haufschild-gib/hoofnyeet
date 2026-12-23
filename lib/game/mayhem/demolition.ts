import { smoothStep } from '../weather/clock';
import { Container } from 'pixi.js';
import { noise } from '../catalogue/escalation';
import { Players } from '../effects/gear/players';
import { roll } from '../effects/gear/reels';
import type { GameState } from '../game-state';
import { coasting, falling } from './ballistics';
import { Fracture, SPLINTERS } from './fracture';
import type { Offcuts } from './offcuts';
import { CURB, PERFORMANCES, type Act } from './performances';
import { audible, lips, type Speech } from './lines';
import { Troupe } from './puppet';
import { leaks } from './rig';
import { bulk, type Stop } from './route';

const LIFE = 3.6;
/** Scene seconds the wall resists. The hit-stop holds this pose. */
const DENT = 0.035;
/** How far ahead of her they notice. */
const SIGHT = 1080;
const RUBBLE = { gravity: 1900, floor: CURB, spring: 0.3 };
const DROPS = { gravity: 1500, floor: CURB + 30, spring: 0 };
/** Scene seconds of cloud and splash. */
const BLAST = 0.6;

interface Lens {
  w: number;
  zoom: number;
  cameraX: number;
  world: { x: number; y: number };
  reduced: boolean;
  gentle: boolean;
  budget: { density: number };
}

/** The one attraction everybody is looking at. */
export interface Star {
  stop: Stop;
  t: number;
  /** Width and height of the drawing on the course. */
  wide: number;
  high: number;
  pose: { x: number; y: number; lean: number };
}

/** Buildings and aircraft that were having a nice day. Each one stands there,
 * sees the horse, breaks, and then has a short scene of its own. */
export class Demolition {
  /** Intact places, behind the front row. */
  readonly rear: Troupe;
  /** Wrecks, splinters and splashes, directly behind her. */
  readonly front = new Container({ label: 'mayhem-front' });
  readonly fracture = new Fracture();
  private readonly wrecks: Troupe;
  private readonly effects: Players;
  private readonly offcuts: Offcuts;

  constructor(offcuts: Offcuts) {
    this.offcuts = offcuts;
    this.rear = new Troupe(offcuts.art, 'mayhem-places');
    this.wrecks = new Troupe(offcuts.art, 'mayhem-wrecks');
    this.effects = new Players(offcuts.art);
    this.front.addChild(
      this.wrecks.view,
      this.fracture.view,
      this.effects.view,
    );
  }

  draw(lens: Lens, s: GameState): Star | undefined {
    this.rear.begin();
    this.wrecks.begin();
    this.effects.begin(lens.budget.density, false, 40);
    this.fracture.begin();
    const now = s.sceneTime ?? s.time;
    const ahead = lens.cameraX + lens.w / 2 / lens.zoom + 400;
    const near = (s.toll?.stops ?? []).filter(
      ({ x, hit }) => x < ahead && (!hit || now - hit.at < LIFE),
    );
    const stars = near.map((stop) => this.perform(lens, s, stop, now));
    this.rear.end();
    this.wrecks.end();
    this.effects.end();
    this.fracture.end();
    return stars.reduce((last, star) => star ?? last, undefined);
  }

  private perform(
    lens: Lens,
    s: GameState,
    stop: Stop,
    now: number,
  ): Star | undefined {
    const t = stop.hit ? now - stop.hit.at : -1;
    if (t >= 0) return this.stage(lens, s, stop, t);
    this.idyll(lens, s, stop, now);
    return undefined;
  }

  private stage(
    lens: Lens,
    s: GameState,
    stop: Stop,
    t: number,
  ): Star | undefined {
    const ruin = 'mayhem-' + stop.venue + '-ruin';
    const art = this.offcuts.art[ruin];
    if (!art || !stop.hit) return;
    const { x, hit } = stop;
    const tall = art.height / Math.max(art.width, art.height);
    const act: Act = {
      t,
      x,
      y: hit.y,
      vx: hit.vx,
      size: bulk(stop),
      tall,
      rider: { x: s.wreck?.focusX ?? s.x, y: s.wreck?.focusY ?? s.y },
      left: -lens.world.x / lens.zoom,
      top: -lens.world.y / lens.zoom,
    };
    if (lens.gentle) return this.shoo(stop, act);
    if (lens.reduced) return this.still(stop, act, ruin);
    this.splash(act);
    if (t < DENT) return this.dent(stop, act);
    this.splinter(stop, act, s.seed);
    const speech = audible(s) < 1 ? undefined : lips(stop, s.seed, t);
    return this.act(stop, act, ruin, speech);
  }

  private act(stop: Stop, act: Act, ruin: string, speech?: Speech): Star {
    const { t, size } = act;
    const pose = PERFORMANCES[stop.venue](act);
    const pop = 1 - 0.45 * Math.exp(-t * 16) * Math.cos(t * 34);
    this.wrecks.print(ruin, {
      ...pose,
      size: size * pose.grow * pop,
      t,
      mood: 1 + 0.6 * Math.exp(-t * 3),
      speech,
    });
    this.leak(ruin, { ...act, x: pose.x, y: pose.y, size: size * pose.grow });
    return { stop, t, pose, ...this.extent(ruin, size * pose.grow) };
  }

  private extent(drawing: string, size: number) {
    const { width, height } = this.offcuts.art[drawing] ?? {
      width: 1,
      height: 1,
    };
    const unit = size / Math.max(width, height);
    return { wide: width * unit, high: height * unit };
  }

  /** For people who asked for less motion. The joke is still there. */
  private still(stop: Stop, act: Act, ruin: string): Star {
    const pose = PERFORMANCES[stop.venue]({ ...act, t: 0.5 });
    const { t, size } = act;
    pose.lean = 0;
    this.wrecks.print(ruin, { ...pose, squash: 1, size, t: 0, mood: 0 });
    return { stop, t, pose, ...this.extent(ruin, size) };
  }

  /** Nobody has noticed the horse. Then everybody has. */
  private idyll(lens: Lens, s: GameState, stop: Stop, now: number) {
    const size = bulk(stop);
    const gap = stop.x - (s.wreck?.focusX ?? s.x);
    const sight = 1 - gap / SIGHT;
    const calm = sight < 0 || lens.gentle || lens.reduced;
    const act = {
      x: stop.x,
      size,
      lean: 0,
      t: lens.reduced ? 0 : now + stop.slot * 1.7,
      mood: 0.75,
      squash: 1,
    };
    if (calm) {
      this.rear.print('mayhem-' + stop.venue, {
        ...act,
        y: this.seat(s, stop, now),
      });
      return;
    }
    // Down first, then up out of the shoes.
    const take = sight - 0.07;
    const jump = 0.3 * Math.exp(-take * 9) * Math.cos(take * 30);
    const y = this.seat(s, stop, now);
    const pose =
      take < 0
        ? { ...act, y: y + size * 0.05, squash: 0.86 }
        : { ...act, y: y - size * 0.5 * jump, squash: 1 + jump, mood: 1.1 };
    const face = take < 0 ? '' : '-fear';
    this.rear.print('mayhem-' + stop.venue + face, pose);
  }

  /** Feet on the road, or up at her height by the time she gets there. */
  private seat(s: GameState, stop: Stop, now: number) {
    const size = bulk(stop);
    if (!stop.sky) return this.standing(stop.venue, size);
    const gap = stop.x - (s.wreck?.focusX ?? s.x);
    const rider = Math.min(-150, s.wreck?.focusY ?? s.y);
    const cruise = -470 - 90 * noise(s.seed + 85, stop.slot);
    const bob = Math.sin(now * 2.6 + stop.slot) * 12;
    return cruise + (rider - cruise) * smoothStep(0, 1, 1.3 - gap / 1000) + bob;
  }

  private standing(venue: string, size: number) {
    const art = this.offcuts.art['mayhem-' + venue];
    if (!art) return CURB;
    const height = (art.height * size) / Math.max(art.width, art.height);
    return CURB + 12 - height / 2;
  }

  /** The instant of contact. It gives way around her before it breaks. */
  private dent(stop: Stop, { t, x, y, size }: Act) {
    const at = stop.sky ? y : this.standing(stop.venue, size);
    this.wrecks.print('mayhem-' + stop.venue + '-fear', {
      x: x + 12,
      y: at,
      size,
      lean: 0.05,
      squash: 1.04,
      t: 7 + t,
      mood: 1.6,
      punch: { x: -0.24, y: (y - at) / size, depth: 0.34 + 4 * t },
    });
    return undefined;
  }

  /** The squeamish version flies away in one piece. */
  private shoo(stop: Stop, { t, x, y, vx, size }: Act) {
    this.wrecks.print('mayhem-' + stop.venue, {
      x: x + vx * 0.5 * t,
      y: Math.min(y, CURB - size / 2) - 520 * t,
      size,
      lean: Math.sin(t * 7) * 0.3,
      squash: 1,
      t,
      mood: 1,
    });
    return undefined;
  }

  /** Whatever was in there comes out in drawings, not in particles. */
  private splash({ t, x, y, vx, size }: Act) {
    const at = x + coasting(t, vx * 0.5, 2);
    const u = t / BLAST;
    const cloud = { x: at, y: CURB - size * 0.36, size: size * 1.02, u };
    roll(this.effects, 'dust', cloud);
    const wet = { x: at + 40, y, size: size * 0.92, u, angle: 0.2 };
    roll(this.effects, 'gush', wet);
  }

  private leak(ruin: string, { t, x, y, size, tall }: Act) {
    for (const drop of leaks(ruin, t)) {
      const fall = drop.age;
      if (fall > 0.6 || t < fall + 0.2) continue;
      const from = y + (drop.y - 0.5) * size * tall;
      const at = falling(fall, from, 0, DROPS);
      if (at >= DROPS.floor) continue;
      const stretch = 1 + Math.min(0.7, fall * 2);
      this.effects.print(
        'droplet',
        x + (drop.x - 0.5) * size,
        at,
        size * drop.reach * 0.55,
        Math.PI,
        1,
        1,
        stretch,
      );
    }
  }

  /** The drawing itself breaks. Heavy pieces, down fast and left behind. */
  private splinter(stop: Stop, act: Act, salt: number) {
    const { t, x, y, vx, size } = act;
    const art = this.offcuts.art['mayhem-' + stop.venue + '-fear'];
    if (!art || t > 0.95) return;
    const seed = salt + stop.slot * 613;
    const middle = stop.sky ? y : this.standing(stop.venue, size);
    const punch = Math.max(-0.5, Math.min(0.5, (y - middle) / size));
    const sheet = this.fracture.take(art, x, size);
    for (const piece of SPLINTERS) {
      const n = noise(seed, 10 + piece.seed);
      const m = noise(seed, 130 + piece.seed);
      const push = vx * (0.12 + 0.5 * n) + piece.x * 700;
      const lift = (piece.y - punch) * 1100 - 180 - 420 * m;
      sheet.place(
        piece,
        piece.x * size + coasting(t, push, 1.2),
        falling(t, middle + piece.y * size, lift, RUBBLE),
        1 - smoothStep(0, 1, (t - 0.45) / 0.5),
        (n - 0.5) * 13 * t,
      );
    }
    sheet.close();
  }

  reset() {
    for (const cast of [this.rear, this.wrecks]) {
      cast.begin();
      cast.end();
    }
    this.effects.begin(0, false);
    this.effects.end();
  }

  dispose() {
    this.rear.dispose();
    this.wrecks.dispose();
    this.effects.dispose();
    this.fracture.dispose();
    this.front.destroy();
  }
}
