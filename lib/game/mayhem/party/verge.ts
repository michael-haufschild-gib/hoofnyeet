import { Container } from 'pixi.js';
import { GROUND_Y } from '../../art/geometry';
import { SHOULDER } from '../../art/running-lane';
import { noise } from '../../catalogue/escalation';
import { TRACK } from '../../data/course-tuning';
import { Players } from '../../effects/gear/players';
import { roll } from '../../effects/gear/reels';
import { isFestive } from '../../festive/season';
import type { GameState } from '../../game-state';
import { coasting, falling } from '../ballistics';
import type { Offcuts } from '../offcuts';
import { Troupe } from '../puppet';
import { partyAt, type Look, type Trio } from './cast';

const BASE = GROUND_Y - SHOULDER;
const BED = { first: 120, gap: 236, count: 11 };
const FALL = { gravity: 1300, floor: BASE - 20, spring: 0.4 };
/** How far ahead of her everybody sees what is coming. */
const ALARM = 330;
/** She drags the air behind her for this long a stretch. */
const DRAUGHT = 260;

interface Lens {
  w: number;
  zoom: number;
  cameraX: number;
  reduced: boolean;
  budget: { density: number };
}

/** The scene clock, and the seconds since takeoff. Those stay below zero
 * while the world is still nice. */
export interface Scene {
  s: GameState;
  now: number;
  t: number;
}

interface Resident extends Trio {
  x: number;
  i: number;
}

interface Stance {
  lean: number;
  lift: number;
  squash: number;
  t: number;
}

/** One guest stands among every three plants. */
function hosts(i: number) {
  return i % 3 === 2;
}

function clamp(value: number) {
  return Math.max(0, Math.min(1, value));
}

/** How far ahead of the galloping horse somebody is, in world units. */
function ahead(s: GameState, x: number) {
  const charging = s.phase === 'runup' || s.phase === 'approach';
  return charging && s.x > TRACK.start + 12 ? x - s.x : ALARM;
}

/** Being eaten by a trampoline looks bad from both sides of it. */
function bitten(s: GameState) {
  const caught = s.phase === 'approach' || s.phase === 'compression';
  return caught && s.x > TRACK.trampoline - 200;
}

/** Everybody who stands beside the run-up. They dance, they see her coming,
 * they are glad when she has passed, and then she takes off. */
export class Verge {
  readonly view = new Container({ label: 'verge' });
  private readonly offcuts: Offcuts;
  private readonly cast: Troupe;
  private readonly bits: Players;

  constructor(offcuts: Offcuts) {
    this.offcuts = offcuts;
    this.cast = new Troupe(offcuts.art, 'verge-cast');
    this.bits = new Players(offcuts.art, true);
    this.view.addChild(this.cast.view, this.bits.view);
  }

  begin(density: number) {
    this.cast.begin();
    this.bits.begin(density, false, 30);
  }

  end() {
    this.cast.end();
    this.bits.end();
  }

  /** The heads come off in a wave, starting at the trampoline. */
  draw(lens: Lens, scene: Scene) {
    const { s, now, t } = scene;
    const half = lens.w / 2 / lens.zoom + 80;
    const { plant, guest } = partyAt(s.world);
    // Every other bed belongs to somebody made of snow for a while.
    const step = isFestive() ? 2 : 1;
    for (let i = 0; i < BED.count; i += step) {
      const x = BED.first + i * BED.gap + 60 * noise(s.seed + 88, i);
      if (Math.abs(x - lens.cameraX) > half) continue;
      const resident = { ...(hosts(i) ? guest : plant), x, i };
      if (t < 0) this.wait(resident, s, now);
      else this.suffer(resident, scene, lens.reduced);
    }
  }

  private wait(resident: Resident, s: GameState, now: number) {
    if (bitten(s)) {
      this.gawp(resident, resident.x - s.x, now);
      return;
    }
    const gap = ahead(s, resident.x);
    if (gap >= ALARM) this.dance(resident, now);
    else if (gap > 0) this.dread(resident, 1 - gap / ALARM, now);
    else if (hosts(resident.i)) this.tumble(resident, -gap / DRAUGHT, now);
    else this.shiver(resident, -gap, now);
  }

  private suffer(resident: Resident, scene: Scene, reduced: boolean) {
    const { x, i } = resident;
    const { s, now } = scene;
    const t = scene.t - Math.abs(x - TRACK.trampoline) / 2600;
    if (t < 0) this.gawp(resident, x - TRACK.trampoline, now);
    else if (hosts(i)) this.panic(resident, { s, now, t });
    else this.behead(resident, { s, now, t }, reduced);
  }

  private gawp(resident: Resident, gap: number, now: number) {
    const near = Math.exp(-Math.abs(gap) / 420);
    this.dread(resident, near, now, Math.sign(gap));
  }

  private dance({ nice, x, i }: Resident, now: number) {
    const sway = Math.sin(now * 8.4 + i * 0.9);
    this.stand(nice, x, {
      lean: sway * 0.1,
      lift: 0,
      squash: 1 + 0.05 * sway,
      t: now + i,
    });
  }

  /** The closer she gets, the further they lean out of the way. */
  private dread({ fear, x, i }: Resident, near: number, now: number, away = 1) {
    const start = Math.exp(-near * 14);
    this.stand(fear, x, {
      lean: 0.3 * near * away + 0.025 * Math.sin(now * 43 + i),
      lift: 26 * start * near * 14,
      squash: 1 + 0.35 * start - 0.12 * near,
      t: now + i,
    });
  }

  /** A stem swings back and forth in the draught. */
  private shiver({ nice, fear, x, i }: Resident, past: number, now: number) {
    const swing = 0.5 * Math.exp(-past / 190) * Math.cos(past / 44);
    this.stand(past < 90 ? fear : nice, x, {
      lean: swing,
      lift: 0,
      squash: 1 + 0.12 * Math.abs(swing),
      t: now + i,
    });
  }

  /** Feet do not hold on to anything, so guests turn over once. */
  private tumble(resident: Resident, turn: number, now: number) {
    if (turn >= 1.3) {
      this.dance(resident, now);
      return;
    }
    const p = clamp(turn);
    const flat = Math.sin(clamp((turn - 1) / 0.3) * Math.PI);
    this.stand(p < 1 ? resident.fear : resident.nice, resident.x, {
      lean: 0.3 * (1 - p) + p * Math.PI * 2,
      lift: 4 * p * (1 - p) * 96,
      squash: 1 - 0.34 * flat,
      t: now,
    });
  }

  /** Nobody has told the lower half yet. */
  private panic(resident: Resident, { now, t: age }: Scene) {
    const { hell, x, i } = resident;
    const run = 34 * Math.sin(age * 5.2 + i) * clamp(age * 2);
    const burst = Math.exp(-age * 7) * Math.cos(age * 27);
    this.stand(hell, x + run, {
      lean: 0.16 * Math.sin(age * 13 + i),
      lift: 34 * Math.abs(Math.sin(age * 10.4 + i)) * clamp(age * 3),
      squash: 1 + 0.45 * burst,
      t: now + i,
    });
    roll(this.bits, 'gush', {
      x,
      y: BASE - hell.size * 0.6,
      size: hell.size * 1.5,
      u: age / 0.8,
    });
  }

  private behead(
    { hell, nice, x, i }: Resident,
    { s, now, t: age }: Scene,
    reduced: boolean,
  ) {
    const pump = 1 + 0.12 * Math.sin(now * 31 + i) * Math.exp(-age * 0.7);
    this.stand({ ...hell, size: hell.size * pump }, x, {
      lean: Math.sin(now * 17) * 0.05,
      lift: 0,
      squash: 1,
      t: now + i,
    });
    if (reduced || age > 1.5) return;
    const side = noise(s.seed + 89, i) - 0.3;
    this.bits.print(
      this.bloom(nice.art),
      x + coasting(age, side * 1500, 0.8),
      falling(age, BASE - 80, -760 - 300 * side, FALL),
      nice.size * 0.8 * (1 - clamp((age - 1.1) / 0.4)),
      age * 15,
    );
  }

  /** The flower on top of a plant. */
  bloom(plant: string) {
    return this.offcuts.piece(plant, 'bloom', [0, 0, 1, 0.55]);
  }

  /** Feet stay on the ground, whatever the angle. */
  private stand({ art, size }: Look, x: number, stance: Stance) {
    const picture = this.offcuts.art[art];
    if (!picture) return;
    const { lean, lift, squash, t } = stance;
    const longest = Math.max(picture.width, picture.height);
    const half = (size * picture.height * squash) / longest / 2;
    // Somebody in the air turns around their middle, not around their feet.
    const up = Math.abs(lean) > 0.6 ? 1 : Math.cos(lean);
    const over = Math.abs(lean) > 0.6 ? 0 : Math.sin(lean);
    this.cast.print(art, {
      x: x + over * half,
      y: BASE + 16 - up * half - lift,
      size,
      lean,
      squash,
      t,
      mood: 1,
    });
  }

  reset() {
    this.begin(0);
    this.end();
  }

  dispose() {
    this.cast.dispose();
    this.bits.dispose();
    this.view.destroy();
  }
}
