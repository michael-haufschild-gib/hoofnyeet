import { Container, Graphics, Sprite, type Texture, type Text } from 'pixi.js';
import type { RoyalCourt } from '../catalogue/crew';
import type { GameState } from '../game-state';
import { elapsed, smoothStep } from '../weather/clock';
import { INK } from './ink';
import { laundry, Magistrate } from './magistrate';
import { SESSION, TOSS, targetQueen } from './rally';
import type { ArcadeShot } from './sightlines';

function seats(shot: ArcadeShot, court: RoyalCourt, t: number) {
  const { w, h, bottom, top } = shot;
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
  return {
    x: w * 0.517,
    y: bottom - size * 0.67,
    size,
    gap,
    age,
    alpha: 1 - leave,
  };
}

type Row = ReturnType<typeof seats>;

function pull(shot: ArcadeShot, angle: number, version = 0) {
  const z = shot.subjectZoom ?? shot.zoom;
  const face = version >= 10 ? shot.face : undefined;
  const width = Math.max(12, Math.min(80 * z, Math.max(26, 66 * z)));
  const back = face ? 58 : 32;
  const hem = face ? 12 : 7;
  return {
    x: shot.x - (back * Math.cos(angle) + hem * Math.sin(angle)) * z,
    y: shot.y - (back * Math.sin(angle) - hem * Math.cos(angle)) * z,
    width: face ? width * 0.87 : width,
    angle,
    face,
    shot,
  };
}

// Project the cloth away from the turning head. If a rail blocks the
// last few pixels of clearance, tuck the corners of the cloth in.
function clearCheeks(
  shot: ArcadeShot,
  face: NonNullable<ArcadeShot['face']>,
  x: number,
  y: number,
  width: number,
  angle: number,
  arch: number,
) {
  const span = (Math.abs(Math.cos(angle)) + Math.abs(Math.sin(angle))) / 2;
  const r = width * span + 1.5;
  const cx = (face.left + face.right) / 2;
  const cy = (face.top + face.bottom) / 2;
  const rx = face.right - cx;
  const ry = face.bottom - cy;
  const reach = Math.max(
    Math.abs(x - cx) / (rx + r),
    Math.abs(y - cy) / (ry + r),
  );
  if (reach < 1) {
    x = reach ? cx + (x - cx) / reach : cx - rx - r;
    y = reach ? cy + (y - cy) / reach : cy;
  }
  x = Math.max(r, Math.min(shot.w - r, x));
  y = Math.max(shot.top + r, Math.min(shot.bottom - r, y));
  const gap = Math.max(Math.abs(x - cx) - rx, Math.abs(y - cy) - ry);
  return { x, y, width: Math.min(width, Math.max(0, gap) / span), arch };
}

// Peel off the rump, balloon around the outside of the roll and snap
// back to the same crown. Keep the preview on the queen's side through
// a full turn so six beads don't whip from one flank to the other.
function sling(
  row: Row,
  start: ReturnType<typeof pull>,
  lane: number,
  u: number,
  preview: boolean,
) {
  const { face, shot } = start;
  if (!face) return;
  const z = shot.subjectZoom ?? shot.zoom;
  const arch = 4 * u * (1 - u);
  const width = start.width * (1 - u) + row.size * (0.64 * u + 0.24 * arch);
  const r = width * 0.71 + 2;
  const endX = row.x + row.gap * (lane - 1);
  const endY = row.y - 0.34 * row.size;
  const right = preview ? lane === 2 : start.x >= shot.x;
  const side = right ? 1 : -1;
  const sx = preview ? shot.x + side * 58 * z : start.x;
  const sy = preview ? shot.y + 32 * z : start.y;
  const reach = Math.min(shot.w * 0.33, z * 156);
  const swivel = shot.x + side * reach;
  const out = 1 - Math.max(0, 1 - u / 0.45) ** 2;
  const snap = smoothStep(0.45, 1, u);
  const x = sx + (swivel - sx) * out + (endX - swivel) * snap;
  // Clear the other hats when the three seats fill the width of a phone.
  const hats = row.size * (shot.h > shot.w ? 0.52 : 0.1);
  const dip = Math.min(endY - hats, shot.y + 126 * z + r);
  const y = sy + (endY - sy) * u + arch * Math.max(0, dip - (sy + endY) / 2);
  const angle = start.angle + (Math.PI * 2 - start.angle) * u;
  return clearCheeks(shot, face, x, y, width, angle, arch);
}

function arc(
  row: Row,
  start: ReturnType<typeof pull>,
  lane: number,
  u: number,
  preview = false,
) {
  const fanned = sling(row, start, lane, u, preview);
  if (fanned) return fanned;
  const fall = row.y - 0.34 * row.size - start.y;
  const arch = 4 * u * (1 - u);
  const end = Math.round(lane);
  const x = lane + (end - lane) * smoothStep(0.47, 1, u);
  const dx = row.x + row.gap * (x - 1) - start.x;
  return {
    x: start.x + dx * u + arch * row.size * 0.29 * Math.sin(start.angle),
    y: start.y + fall * u - arch * Math.max(0, Math.min(48, fall * 0.26)),
    arch,
    width:
      start.width +
      u * (row.size * 0.68 - start.width) +
      arch * row.size * 0.52,
  };
}

function halo() {
  return new Graphics({ label: 'crown-ready' })
    .star(0, 0, 14, 70, 58)
    .fill(INK.lime)
    .stroke({ color: INK.plum, width: 4, join: 'round' })
    .circle(0, 0, 42)
    .fill(INK.cream);
}

function bead() {
  return new Graphics()
    .circle(0, 0, 5)
    .fill(0xffffff)
    .stroke({ color: INK.plum, width: 2 });
}

// Each pair follows one ballistic arc in screen space. They spread out
// like a fan of doves before the collective failure of their waistbands.
function soar(p: Sprite, i: number, row: Row, shot: ArcadeShot, royal: number) {
  const { w, bottom, top } = shot;
  const u = (row.age - 0.032 * (i % 6)) / 0.84;
  p.visible = u >= 0 && u < 1;
  if (!p.visible) return;
  const side = i % 2 ? -1 : 1;
  const sail = 0.055 + (0.89 * ((i * 11 + royal * 3) % 18)) / 17;
  const rise = 0.26 + 0.282 * (0.5 + 0.5 * Math.sin(11 * i));
  const start = row.x + row.gap * (royal - 1);
  const x =
    start + (sail * w - start) * smoothStep(0, 0.74, u) + side * 0.09 * u * w;
  const y = row.y - (bottom - top) * u * (rise * 4 * (1 - u) - u * 0.36);
  const size =
    row.size *
    (0.29 + (0.22 * (i % 3)) / 2) *
    (0.6 + 0.4 * Math.sin(Math.PI * u));
  p.position.set(x, y);
  p.setSize(size, size * (1 + 0.12 * Math.sin(i + u * 9)));
  p.rotation = side * (u * ((i % 3) + 1) * 3.4 - 0.5);
  p.alpha = smoothStep(0.06, 0.285, u) * (1 - smoothStep(0.74, 1, u));
}

/** All the evidence for one court comes from the recorded flight.
 * No particles, tween state or timers survive a seek. */
export class Tribunal {
  readonly view = new Container({ label: 'royal-flush' });
  readonly sling = new Container({ label: 'elastic' });
  private readonly bench = new Container();
  private readonly panel = [
    new Magistrate(0),
    new Magistrate(1),
    new Magistrate(2),
  ];
  private readonly ring = halo();
  private readonly guide = Array.from({ length: 6 }, bead);
  private readonly pants = new Sprite({ label: 'trousers', anchor: 0.5 });
  private readonly flock = Array.from(
    { length: 18 },
    () => new Sprite({ label: 'air-mail', anchor: 0.5 }),
  );
  private readonly art: Record<string, Texture>;
  private right = 0;
  private hornRelease = false;
  constructor(art: Record<string, Texture>) {
    this.art = art;
    this.bench.addChild(this.ring);
    for (const judge of this.panel) this.bench.addChild(judge.view);
    this.view.addChild(...this.flock, this.bench);
    this.sling.addChild(...this.guide, this.pants);
  }

  private jury(row: Row, court: RoyalCourt, s: GameState, reduced: boolean) {
    this.bench.position.set(row.x, row.y);
    this.right = row.x + row.gap + row.size * 0.63;
    this.bench.scale.set(row.size / 100);
    const stride = (row.gap * 100) / row.size;
    this.ring.x = (court.queen - 1) * stride;
    this.ring.y = -11;
    for (const [index, judge] of this.panel.entries()) {
      judge.view.x = (index - 1) * stride;
      judge.draw(
        court,
        this.art,
        s.seed,
        s.phaseTime,
        reduced,
        stride,
        (s.contentVersion ?? 0) >= 10,
      );
    }
  }

  private trace(shot: ArcadeShot, row: Row, s: GameState) {
    const aim = targetQueen(s);
    const start = pull(shot, s.rotation, s.contentVersion);
    this.ring.visible = !!aim?.open;
    for (const [i, dot] of this.guide.entries()) {
      dot.visible = !!aim;
      if (!aim) continue;
      const u = (i + 1) / 7;
      const p = arc(row, start, aim.lane, u, true);
      dot.position.set(p.x, p.y);
      dot.scale.set(Math.min(1.8, Math.max(0.53, row.size / 83)) * u ** 0.26);
      dot.tint = aim.open ? INK.lime : INK.cream;
    }
    if (!aim) return;
    this.pants.visible = true;
    this.pants.texture = laundry(this.art, s.seed, s.flips);
    const p = arc(row, start, aim.lane, 0);
    this.pants.position.set(p.x, p.y);
    this.pants.setSize(p.width, p.width);
    this.pants.rotation = start.angle;
  }

  private throw(
    shot: ArcadeShot,
    row: Row,
    court: RoyalCourt,
    s: GameState,
    reduced: boolean,
  ) {
    const flight = court.shot;
    if (!flight) return;
    const u = (s.phaseTime - flight.at) / TOSS;
    if (u < 0 || u + 1e-8 >= 1) return;
    const start = pull(shot, flight.angle, s.contentVersion);
    const p = arc(row, start, flight.lane, u);
    this.pants.visible = true;
    this.pants.texture = laundry(this.art, s.seed, flight.turn);
    this.pants.position.set(p.x, p.y);
    this.pants.setSize(p.width, p.width * (1 - p.arch * 0.22));
    this.pants.rotation = reduced
      ? 0
      : flight.angle + (Math.PI * 2 - flight.angle) * u;
  }

  private flush(
    shot: ArcadeShot,
    row: Row,
    court: RoyalCourt,
    s: GameState,
    density: number,
  ) {
    const count = Math.round(this.flock.length * density);
    for (const [i, p] of this.flock.entries()) {
      p.visible = row.age >= 0 && i < count;
      if (!p.visible) continue;
      p.texture = laundry(this.art, s.seed, i);
      soar(p, i, row, shot, court.queen);
    }
  }

  /** Reconstruct the bench even when the first decoded frame is the ejection. */
  draw(shot: ArcadeShot, s: GameState, reduced: boolean, density: number) {
    const court = s.crew?.rally;
    if (!court || s.phase !== 'flight') {
      this.view.visible = this.sling.visible = false;
      return;
    }
    const row = seats(shot, court, s.phaseTime);
    this.view.visible = this.sling.visible = row.alpha > 0;
    if (!this.view.visible) return;
    this.view.alpha = this.sling.alpha = row.alpha;
    this.hornRelease =
      (s.contentVersion ?? 0) >= 10 &&
      !!shot.live &&
      !!court.shot &&
      court.shot.at === s.crew?.honkAt;
    this.pants.visible = false;
    this.jury(row, court, s, reduced);
    this.trace(shot, row, s);
    this.throw(shot, row, court, s, reduced);
    this.flush(shot, row, court, s, reduced ? 0 : density);
  }

  /** The guest bubble still finishes on the pony. Limit its bow above
   * a judge on the narrowest stretches of a landscape flight. */
  approach(shot: ArcadeShot) {
    if (!this.view.visible || shot.bottom - shot.top > 170) return shot;
    return { ...shot, bottom: this.bench.y - this.bench.scale.y * 58 };
  }

  // A horn can release the elastic on the same tick. Keep its shout
  // under the chin or, on short phones, beside the whole swing.
  private column(
    shot: ArcadeShot,
    text: Text,
    wide: boolean,
    follows: boolean,
  ) {
    if (wide) return Math.max(1, shot.w - this.right - 10);
    if (!this.hornRelease || follows) return shot.w * 0.35;
    if (shot.face && text.y > shot.y) {
      const roll = shot.y + (shot.subjectZoom ?? shot.zoom) * 124;
      const chin = Math.max(roll, shot.face.bottom);
      text.y = Math.max(text.y, chin + text.height * 0.75 + 3);
    }
    return shot.w / 7;
  }

  /** On a wide stage catch receipts can sit to the right of the
   * porcelain. Leave the approaching guest in the upper half. */
  clear(shot: ArcadeShot, text: Text, follows = false) {
    if (!this.view.visible || !text.visible) return;
    const wide = shot.w >= shot.h * 1.42;
    const free = this.column(shot, text, wide, follows);
    const edge = this.bench.y - 72 * this.bench.scale.y;
    if ((follows || !wide) && text.y + text.height * 0.56 < edge) return;
    if (text.width > free) text.scale.set((text.scale.x * free) / text.width);
    const x = shot.w - free * 0.5 - 8;
    const y = wide ? this.bench.y - 3 : edge - text.height * 0.55 - 5;
    text.position.set(x, Math.min(y, shot.bottom - 4 - text.height * 0.6));
  }

  /** The next context will prepare its own score cards. */
  restoreGraphics() {
    for (const judge of this.panel) judge.restoreGraphics();
  }
}
