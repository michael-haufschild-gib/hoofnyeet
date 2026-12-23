import { GROUND_Y } from '../art/geometry';
import { SHOULDER } from '../art/running-lane';
import { TRACK } from '../data/course-tuning';
import { Players } from '../effects/gear/players';
import { roll } from '../effects/gear/reels';
import type { GameState } from '../game-state';
import { coasting, falling } from '../mayhem/ballistics';
import type { Offcuts } from '../mayhem/offcuts';
import { partyAt } from '../mayhem/party/cast';
import { Troupe } from '../mayhem/puppet';
import { isFestive } from './season';

const BASE = GROUND_Y - SHOULDER;
const DROP = { gravity: 1300, floor: BASE - 24, spring: 0.42 };
/** Behind the crowd, from the start to a little past the trampoline. */
const AVENUE = { first: -60, gap: 292, count: 9 };
/** Between the flowers. */
const KERB = { first: 330, gap: 472, count: 5 };
const GUESTS = [
  { art: 'mayhem-snowchild', size: 124, exit: 'behead' },
  { art: 'mayhem-gifts', size: 118, exit: 'burst' },
  { art: 'mayhem-snowchild', size: 124, exit: 'behead' },
  { art: 'mayhem-nutcracker', size: 128, exit: 'launch' },
  { art: 'mayhem-pudding', size: 104, exit: 'launch' },
] as const;

/** Every round lines them up differently. */
function visitor(place: number) {
  return GUESTS[place % GUESTS.length] ?? GUESTS[0];
}

interface Lens {
  w: number;
  zoom: number;
  cameraX: number;
  reduced: boolean;
  gentle: boolean;
  budget: { density: number };
}

interface Guest {
  art: string;
  size: number;
  x: number;
  i: number;
}

interface Row {
  first: number;
  gap: number;
  count: number;
}

/** The part of a row that is in the picture. */
function places({ first, gap, count }: Row, { w, zoom, cameraX }: Lens) {
  return Array.from({ length: count }, (_, i) => ({
    x: first + i * gap,
    i,
  })).filter(({ x }) => Math.abs(x - cameraX) < w / 2 / zoom + 160);
}

/** Seconds since the news of the takeoff arrived here. */
function shock(t: number, x: number) {
  return t - Math.abs(x - TRACK.trampoline) / 2600;
}

/** Over it goes, with one bounce on the way to lying down. */
function topple(age: number) {
  if (age <= 0) return 0;
  const fall = Math.min(1, age / 0.62) ** 2.4;
  const bounce = age > 0.62 ? Math.exp(-(age - 0.62) * 5) : 0;
  return 1.5 * fall - 0.22 * bounce * Math.abs(Math.sin((age - 0.62) * 11));
}

/** A run-up lined with lanterns, trees and snow children. It is taken apart
 * by the takeoff, starting at the trampoline. */
export class Street {
  readonly rear: Troupe;
  readonly front: Troupe;
  readonly bits: Players;
  private readonly offcuts: Offcuts;

  constructor(offcuts: Offcuts) {
    this.offcuts = offcuts;
    this.rear = new Troupe(offcuts.art, 'festive-avenue');
    this.front = new Troupe(offcuts.art, 'festive-kerb');
    this.bits = new Players(offcuts.art);
    this.bits.view.label = 'festive-bits';
  }

  draw(lens: Lens, s: GameState) {
    if (!isFestive()) return;
    this.rear.begin();
    this.front.begin();
    this.bits.begin(lens.budget.density, false, 30);
    if (s.phase !== 'title') this.parade(lens, s);
    this.rear.end();
    this.front.end();
    this.bits.end();
  }

  private parade(lens: Lens, s: GameState) {
    const time = s.sceneTime ?? s.time;
    const now = lens.reduced ? 0 : time;
    const t = s.toll && !lens.gentle ? time - s.toll.from : -1;
    const { tree, lamp } = partyAt(s.world);
    for (const { x, i } of places(AVENUE, lens)) {
      const lean = topple(shock(t, x)) * Math.sign(x - TRACK.trampoline);
      this.stand(this.rear, { ...(i % 2 ? lamp : tree), x, i }, now, lean);
    }
    for (const { x, i } of places(KERB, lens))
      this.guest({ ...visitor(s.seed + i), x, i }, now, shock(t, x));
  }

  /** Feet on the kerb, whatever the angle. */
  private stand(cast: Troupe, guest: Guest, now: number, lean = 0) {
    const { art, size, x, i } = guest;
    const picture = this.offcuts.art[art];
    if (!picture) return;
    const longest = Math.max(picture.width, picture.height);
    const half = (size * picture.height) / longest / 2;
    const wide = (size * picture.width) / longest / 2;
    const beat = 1 + 0.045 * Math.sin(now * 8.4 + i * 0.9);
    cast.print(art, {
      x: x + Math.sin(lean) * half,
      y:
        BASE +
        10 -
        Math.cos(lean) * half * beat -
        Math.abs(Math.sin(lean)) * wide,
      size,
      lean,
      squash: beat,
      t: now + i,
      mood: 0.8,
    });
  }

  private guest(guest: Guest & { exit: string }, now: number, age: number) {
    if (age < 0) {
      this.stand(this.front, guest, now);
      return;
    }
    if (guest.exit === 'behead') this.behead(guest, age);
    else if (guest.exit === 'burst') this.burst(guest, age);
    else this.launch(guest, now, age);
  }

  /** Nobody knew that a snowman has arteries. */
  private behead({ art, x, i, size }: Guest, age: number) {
    const body = this.offcuts.piece(art, 'body', [0, 0.56, 1, 0.44]);
    const head = this.offcuts.piece(art, 'head', [0, 0, 1, 0.62]);
    const pump = 1 + 0.1 * Math.sin(age * 31) * Math.exp(-age);
    this.bits.print(body, x, BASE - size * 0.17, size * pump, 0);
    roll(this.bits, 'gush', {
      x,
      y: BASE - size * 0.6,
      size: size * 1.5,
      u: age / 0.9,
    });
    const side = i % 2 ? 380 : 610;
    const y = falling(age, BASE - size * 0.7, -820, DROP);
    this.bits.print(head, x + coasting(age, side, 0.8), y, size, age * 11);
  }

  /** The present had not been told what it was. */
  private burst({ x, size }: Guest, age: number) {
    roll(this.bits, 'gush', {
      x,
      y: BASE - size * 0.4,
      size: size * 1.9,
      u: age / 0.8,
    });
    for (const side of [-1, 1]) {
      const y = falling(age, BASE - 40, -700 - side * 120, DROP);
      const far = x + coasting(age, side * 260 + 140, 0.8);
      this.bits.print('mayhem-bauble', far, y, 62, age * side * 9);
    }
  }

  private launch(guest: Guest, now: number, age: number) {
    const { art, x, size, i } = guest;
    this.front.print(art, {
      x: x + coasting(age, 520, 0.7),
      y: falling(age, BASE - size * 0.5, -900, DROP),
      size,
      lean: age * (i % 2 ? 7 : -9) * Math.exp(-age * 0.5),
      squash: 1,
      t: now + i,
      mood: 1.3,
    });
  }

  dispose() {
    this.rear.dispose();
    this.front.dispose();
    this.bits.dispose();
  }
}
