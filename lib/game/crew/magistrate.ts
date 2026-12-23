import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { RoyalCourt } from '../catalogue/crew';
import { elapsed, smoothStep } from '../weather/clock';
import { INK, inkTitle } from './ink';
import type { GameState } from '../game-state';
import { descentProgress } from '../effects/motion/descent';
import { solid } from '../effects/motion/exit';
import { prize, RIPPLE_GAP, SESSION, TOSS } from './rally';
import type { ArcadeShot } from './sightlines';

const dark = { color: INK.plum, width: 3.7, join: 'round' as const };

/** The guest sheet can arrive after scene creation. Never retain a stale frame. */
export function laundry(
  art: Record<string, Texture>,
  seed: number,
  turn: number,
) {
  return art[(seed ^ turn) & 1 ? 'briefs' : 'knickers'] ?? Texture.EMPTY;
}

/** Seat the court in the lower rail. On descent the middle judge
 * slides towards the right, opening a space for the diving pony. */
export function royalBench(
  shot: ArcadeShot,
  court: RoyalCourt,
  s: GameState,
  reduced: boolean,
) {
  const { w, h, bottom, top } = shot;
  const t = s.phaseTime;
  const size = Math.min(172, w * 0.267, Math.max(36, (bottom - top) * 0.289));
  const gap =
    w < h * 1.42
      ? Math.min(w * 0.301, size * 1.35)
      : Math.min(w * 0.17, Math.max(size * 1.62, w * 0.155));
  const crown = court.hits.find((h) => h.seat === court.queen);
  const age = elapsed(t, crown?.at);
  const leave =
    age >= 0
      ? smoothStep(0.77, 1.07, age)
      : smoothStep(0.08, 0.54, t - court.since - SESSION);
  // Retreat into the distance before the hooves reach the row. A pair
  // already in the air buys the crown its splat and the neighbours a beat.
  const close = descentProgress(s);
  const toss = elapsed(t, court.shot?.at);
  const wave = TOSS + RIPPLE_GAP * 2;
  const hold =
    smoothStep(0, 0.085, toss) *
    (1 - smoothStep(wave + 0.08, wave + 0.47, toss));
  const dip = smoothStep(0.45 + hold * 0.22, 0.81 + hold * 0.17, close);
  const shrink = Math.min(size * 0.49, size - 28);
  const fan = smoothStep(0.015, 0.52, close);
  const scale = size - shrink * fan;
  const dive = reduced ? 0 : dip * (1 - hold * 0.86);
  const sink = reduced ? 0 : leave * 1.2;
  return {
    x: w * 0.517,
    y: bottom - scale * (0.67 - sink - dive * 1.52),
    size: scale,
    dive,
    // Keep the exact line of approach of a tappable guest on short screens.
    floor: leave < 1 ? bottom - size * 0.67 - (size / 100) * 58 : undefined,
    gap: gap * (1 + 0.16 * fan),
    middle: gap * 0.54 * fan,
    age,
    alpha: (reduced ? 1 - leave : solid(1 - leave)) * (1 - dip),
  };
}

function paddle() {
  return new Graphics()
    .moveTo(14, 28)
    .lineTo(0, 0)
    .stroke({ color: INK.plum, width: 10, cap: 'round' })
    .moveTo(14, 28)
    .lineTo(0, 0)
    .stroke({ color: 0xffc868, width: 4, cap: 'round' })
    .roundRect(-22, -21, 44, 42, 9)
    .fill(INK.cream)
    .stroke(dark);
}

// A backfiring cistern and the curling crest of an overenthusiastic flush.
function fountain() {
  return new Graphics()
    .moveTo(-14, 0)
    .bezierCurveTo(-23, -20, -1, -67, -37, -66)
    .bezierCurveTo(-34, -84, -21, -84, -10, -67)
    .bezierCurveTo(-2, -82, -12, -104, -17, -103)
    .bezierCurveTo(-5, -114, 24, -95, 18, -69)
    .bezierCurveTo(31, -85, 44, -71, 39, -62)
    .bezierCurveTo(8, -69, 13, -32, 14, 0)
    .fill(0x35acde)
    .stroke(dark)
    .moveTo(-7, -9)
    .quadraticCurveTo(-15, -67, -29, -71)
    .quadraticCurveTo(-18, -73, -10, -58)
    .quadraticCurveTo(7, -86, -6, -99)
    .quadraticCurveTo(18, -94, 10, -59)
    .quadraticCurveTo(20, -72, 31, -67)
    .quadraticCurveTo(7, -64, 5, -9)
    .fill(INK.blue)
    .moveTo(0, -47)
    .quadraticCurveTo(11, -90, 3, -86)
    .stroke({ color: INK.cream, width: 3, cap: 'round' });
}

function surge() {
  return new Graphics({ label: 'spout' })
    .moveTo(0, 0)
    .bezierCurveTo(16, -93, 93, -83, 100, -17)
    .lineTo(97, -4)
    .bezierCurveTo(82, -55, 28, -66, 6, 6)
    .fill(0x2abbec)
    .stroke(dark)
    .moveTo(6, -11)
    .bezierCurveTo(23, -77, 82, -78, 96, -22)
    .bezierCurveTo(73, -67, 31, -65, 6, -11)
    .fill(INK.cream)
    .ellipse(69, -70, 5, 3)
    .fill(INK.blue)
    .ellipse(84, -66, 4, 3)
    .fill(INK.cream);
}

function crown() {
  return new Graphics()
    .poly([-23, -12, -10, -4, 0, -21, 10, -4, 23, -12, 18, 7, -18, 7])
    .fill(INK.lemon)
    .stroke(dark)
    .circle(0, -5, 4)
    .fill(INK.rose)
    .moveTo(-18, 10)
    .lineTo(18, 10)
    .stroke({ color: INK.plum, width: 7, cap: 'round' })
    .moveTo(-17, 10)
    .lineTo(17, 10)
    .stroke({ color: INK.lemon, width: 3, cap: 'round' });
}

function motion(age: number, reduced: boolean) {
  const dip = reduced ? 0 : Math.sin(Math.PI * smoothStep(0, 0.16, age));
  const u = reduced ? 0 : smoothStep(0.09, 0.87, age);
  const jump = 4 * u * (1 - u);
  const spin = reduced ? 0 : smoothStep(0.22, 0.88, age);
  return { dip, jump, spin };
}

function role(queen: number, seat: number, seed: number) {
  if (seat === queen) return 'pottyQueen';
  const right = seat === (queen + 1) % 3;
  return right === !!(seed & 2) ? 'pottySnob' : 'pottyJudge';
}

/** Each seat is its own little ejection rig. Everything is in hundredths
 * of one judge, with a rotating passenger independent of the porcelain. */
export class Magistrate {
  readonly view = new Container({ label: 'throne-room' });
  private readonly jet = fountain();
  private readonly spout = surge();
  private readonly bowl = new Sprite({ anchor: 0.5, label: 'throne' });
  private readonly figure = new Container();
  private readonly face = new Sprite({ anchor: 0.5, label: 'magistrate' });
  private readonly hat = new Sprite({ anchor: 0.5, label: 'hat' });
  private readonly card = new Container();
  private readonly bounty = new Sprite({ anchor: 0.5, label: 'wanted-pants' });
  private readonly zero = new Graphics()
    .ellipse(0, 0, 8, 12)
    .stroke({ color: INK.plum, width: 6 });
  private readonly star = new Graphics()
    .star(0, 0, 10, 62, 45)
    .fill(INK.lemon)
    .stroke(dark)
    .star(0, 0, 10, 42, 26, 0.26)
    .fill(INK.cream);
  private readonly tiara = crown();
  private readonly minus = new Graphics()
    .moveTo(-15, 0)
    .lineTo(-6, 0)
    .moveTo(2, -6)
    .lineTo(10, -12)
    .lineTo(10, 12)
    .stroke({ color: INK.plum, width: 6, cap: 'round', join: 'round' });
  private readonly gain = inkTitle('+100', 36);
  private readonly seat: number;
  constructor(seat: number) {
    this.seat = seat;
    this.figure.addChild(this.face, this.hat);
    this.card.addChild(
      paddle(),
      this.zero,
      this.minus,
      this.bounty,
      this.tiara,
    );
    this.view.addChild(
      this.spout,
      this.jet,
      this.star,
      this.bowl,
      this.figure,
      this.card,
      this.gain,
    );
    this.tiara.position.set(5, -25);
    this.tiara.scale.set(0.9);
    this.tiara.rotation = -0.17;
  }

  private pressure(
    court: RoyalCourt,
    t: number,
    gap: number,
    reduced: boolean,
  ) {
    const arc = this.spout;
    const source = court.hits.find((h) => h.seat === court.queen);
    const offset = this.seat - court.queen;
    const age = elapsed(t, source?.at) - RIPPLE_GAP * (Math.abs(offset) - 1);
    arc.visible = !reduced && offset !== 0 && age >= 0 && age < 0.33;
    if (!arc.visible) return;
    const span = gap * Math.sign(offset);
    const progress = smoothStep(0, RIPPLE_GAP, age);
    arc.position.set(-span, 5);
    arc.scale.set(span * 0.01 * progress, 0.79 * progress);
    arc.alpha = 1 - smoothStep(0.14, 0.33, age);
  }

  private flush(t: number, age: number, reduced: boolean) {
    const { seat, jet, bowl } = this;
    const { dip, jump, spin } = motion(age, reduced);
    const wave = reduced ? 0 : Math.sin(t * 12 + seat);
    const side = seat === 0 ? -1 : 1;
    jet.position.set(3, 29);
    jet.scale.set(0.83 + jump * 0.23, age < 0 ? -0.5 - wave * 0.03 : jump);
    jet.rotation = jump * side * 0.1;
    bowl.position.set(5 + spin * side * 32, 16 + dip * 6 + spin * 56);
    bowl.rotation = side * spin * 4.8;
    bowl.setSize(94 + dip * 18, 94 - dip * 23);
    bowl.alpha = solid(1 - smoothStep(0.43, 0.76, age));
  }

  private eject(t: number, age: number, reduced: boolean) {
    const { dip, jump, spin } = motion(age, reduced);
    const lean = reduced ? 0 : Math.sin(t * 6 + this.seat * 4);
    const side = this.seat === 2 ? -1 : 1;
    this.figure.position.set(
      -5 + side * jump * 21,
      -9 + 13 * dip - 55 * jump + spin * 26,
    );
    this.figure.rotation = lean * 0.062 + side * spin * Math.PI * 2;
    this.figure.scale.set(
      1 + 0.2 * dip - 0.065 * jump,
      1 - 0.29 * dip + 0.115 * jump,
    );
    this.hat.visible = age >= 0;
    this.hat.position.set(
      this.face.texture.label === 'pottyJudge' ? 12 : 2,
      -25,
    );
    this.hat.rotation = side * (0.17 + jump * 0.14);
    this.hat.setSize(64 + dip * 13, 57 - dip * 6);
  }

  private raise(court: RoyalCourt, t: number, age: number, reduced: boolean) {
    const { seat, card, gain } = this;
    const queen = seat === court.queen;
    const wave = reduced ? 0 : Math.sin(t * 6.6 + seat * 2);
    card.visible = age < 0;
    card.position.set(-44, -13 + wave * 5);
    card.rotation = -0.083 + wave * 0.104;
    this.tiara.visible = queen;
    this.minus.visible = !this.bounty.visible && seat === (court.queen + 1) % 3;
    this.zero.visible = !this.bounty.visible && !this.minus.visible;
    gain.visible = age >= 0;
    if (!gain.visible) return;
    gain.text = '+' + prize(court, seat);
    gain.tint = queen ? INK.lemon : INK.lime;
    gain.position.set(0, 16);
    const pop = reduced ? 0 : Math.sin(Math.PI * smoothStep(0, 0.28, age));
    gain.scale.set(0.79 + 0.24 * pop);
    gain.rotation = reduced ? 0 : -0.12;
  }

  private bob(
    t: number,
    since: number,
    age: number,
    reduced: boolean,
    dive: number,
  ) {
    const { seat } = this;
    const entry = t - since - seat * 0.053;
    const arrive = smoothStep(0, 0.32, entry);
    const sway = reduced ? 0 : Math.sin(t * 4 + seat * 2) * 3;
    const spring = reduced
      ? 0
      : Math.sin(Math.PI * smoothStep(0.19, 0.52, entry));
    this.view.visible = entry >= 0 && age < 0.92;
    // They shoot up from below the rail, in one piece from the start.
    this.view.alpha =
      (reduced ? arrive : 1) * solid(1 - smoothStep(0.68, 0.92, age));
    // The middle bowl drops first. Its neighbours tip over the two
    // outside edges, carrying their signed paddles with them.
    this.view.y =
      sway +
      (reduced ? 0 : 115 * (1 - arrive)) -
      spring * 13 +
      dive * (seat === 1 ? 30 : -15);
    this.view.rotation = (seat - 1) * dive * 0.46;
  }

  /** The gavel and coronet move with the robe. The trousers travel with the head. */
  draw(
    court: RoyalCourt,
    art: Record<string, Texture>,
    seed: number,
    t: number,
    reduced: boolean,
    gap: number,
    wantsPants: boolean,
    dive: number,
  ) {
    const { seat } = this;
    const hit = court.hits.find((h) => h.seat === seat);
    const age = elapsed(t, hit?.at);
    this.bob(t, court.since, age, reduced, dive);
    this.star.visible = age >= 0 && age <= 0.34 && !reduced;
    this.star.position.set(-5, -18);
    this.star.scale.set(0.9 + 0.4 * smoothStep(0, 0.17, age));
    this.star.alpha = 1 - smoothStep(0.13, 0.34, age);
    this.bowl.texture = art.throne ?? Texture.EMPTY;
    this.face.texture = art[role(court.queen, seat, seed)] ?? Texture.EMPTY;
    this.face.setSize(96, 96);
    this.hat.texture = laundry(art, seed, hit?.turn ?? 0);
    // Only geese display marks on the live course. Show the royal
    // target what is about to be flung at its face.
    this.bounty.visible = wantsPants;
    if (wantsPants) {
      this.bounty.texture = laundry(art, seed, court.primed ?? 0);
      this.bounty.setSize(38, 36);
    }
    this.pressure(court, t, gap, reduced);
    this.flush(t, age, reduced);
    this.eject(t, age, reduced);
    this.raise(court, t, age, reduced);
  }

  /** Invalidate the cached lettering along with the original crew captions. */
  restoreGraphics() {
    this.gain.unload();
  }
}
