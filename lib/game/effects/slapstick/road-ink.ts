import type { Texture } from 'pixi.js';
import { commentaryDepth } from '../../art/framing';
import type { CarnageCue } from '../../catalogue/escalation';
import type { CrashFrame } from '../../catalogue/wreck';
import { SCALE } from '../../crash/stage';
import type { GameState } from '../../game-state';
import { Players } from '../gear/players';
import { ease } from '../motion/easing';
import { roadGag } from './road-gags';
import { rain, RoadMark, rub, skid } from './road-skid';

/** Screen size, world offset and commentary depth in CSS pixels, with the
 * current scene zoom, mobile density and presentation preferences. */
export interface RoadLens {
  w: number;
  h: number;
  zoom: number;
  world: { x: number; y: number };
  budget: { density: number };
  reduced: boolean;
  gentle: boolean;
  captionInset?: number;
}

// Preserve the previous paint for material without a solved contact,
// including the stand-alone confetti, flight gags and missed jumps.
function active(s: GameState, w: CrashFrame, lens: RoadLens) {
  if (w.jumpMiss || lens.gentle || (s.contentVersion ?? 0) < 11) return false;
  return w.carnage?.cues.some((c) => c.contact && c.at <= w.time);
}

function capacity(still: boolean, density: number) {
  if (still || density < 0.5) return 3;
  return density < 1 ? 4 : 6;
}

/** Paint onto the front lip of the road, below the distance type and the
 * real cast. Retain only scalar scratch slots, never a previous crash. */
export class RoadInk extends Players {
  private readonly marks = Array.from({ length: 6 }, () => new RoadMark());
  private spare = new RoadMark();
  private falling = new RoadMark();
  private count = 0;
  private left = 0;
  private right = 0;
  private minimum = 0;

  constructor(textures: Record<string, Texture>) {
    super(textures);
    this.view.label = 'carnage-road';
    this.view.visible = false;
  }

  draw(s: GameState, lens: RoadLens) {
    const w = s.wreck;
    const cues = w?.carnage?.cues;
    if (!w || !cues || !active(s, w, lens)) {
      this.reset();
      return false;
    }
    this.begin(lens.budget.density, false);
    const rail = Math.max(
      lens.captionInset ?? 0,
      commentaryDepth(lens.w, lens.h),
    );
    const room = (lens.h - lens.world.y - rail) / lens.zoom;
    if (this.density > 0 && room > -34 && lens.world.y > -140 * lens.zoom) {
      // Keep faces legible when the landscape camera pulls out. Only
      // enlarge the hanging actor, leaving its mark fixed to the course.
      this.minimum = lens.reduced
        ? 0
        : Math.min(144, (room - 14) * 0.64, 31 / lens.zoom);
      this.collect(w.time, cues, lens, 21 * SCALE * s.mod.gravity);
      this.paint(w, lens, room);
    }
    this.end();
    this.view.visible = this.view.children.length > 0;
    return true;
  }

  private collect(
    time: number,
    cues: CarnageCue[],
    lens: RoadLens,
    gravity: number,
  ) {
    this.left = -lens.world.x / lens.zoom;
    this.right = this.left + lens.w / lens.zoom;
    this.falling.age = this.count = 0;
    for (const c of cues) {
      if (!c.contact || time < c.at) continue;
      const m = this.spare;
      m.load(c, c.contact, time - c.at, gravity, lens.reduced);
      if (m.age < 0) this.catchDrop(m);
      else if (this.touches(m)) this.keep(m);
    }
  }

  private touches(m: RoadMark) {
    const lip = m.weight > 1 && m.age < 1.04 ? this.minimum * 1.8 : 0;
    const edge = Math.max(102, lip);
    return (
      m.age < 8 &&
      m.x + Math.max(0, m.run) >= this.left - edge &&
      m.x + Math.min(0, m.run) <= this.right + edge
    );
  }

  private catchDrop(m: RoadMark) {
    const x = m.x + m.age * m.vx;
    if (m.age < -0.24 || x < this.left - 26 || x > this.right + 26) return;
    if (this.falling.age && this.falling.age >= m.age) return;
    this.spare = this.falling;
    this.falling = m;
  }

  // A later hit can reach the floor first. Keep the freshest touchdowns
  // in order with a single scratch slot and no per-frame texture churn.
  private keep(mark: RoadMark) {
    for (let i = 0; i < this.marks.length; i++) {
      const old = this.marks[i];
      if (!old) break;
      if (i < this.count && mark.age > old.age) continue;
      this.marks[i] = mark;
      mark = old;
      if (i === this.count) {
        this.count++;
        break;
      }
    }
    this.spare = mark;
  }

  // Neighbouring puddles bleed into one another. Keep the tail visible
  // when a second impact sends Buttercup skidding the opposite way.
  private ink(mark: RoadMark, i: number) {
    let wet = 1 - ease((mark.age - 4.6) / 3.4);
    for (let j = 0; j < i; j++) {
      const newer = this.marks[j];
      if (!newer) break;
      const span =
        Math.abs(newer.x - mark.x) + Math.abs(newer.run - mark.run) * 0.33;
      const fill = Math.min(1, newer.weight / mark.weight);
      wet *= 1 - fill * ease((79 - span) / 53) * ease(newer.age / 0.22);
    }
    return wet;
  }

  private stains(still: boolean, lead = -1) {
    // A drop in detail can remove the oldest stains. Reserve one for
    // the current joke so its actor never has to grab an empty ledge.
    const last = Math.min(this.count, capacity(still, this.density)) - 1;
    for (let i = last; i >= 0; i--) {
      const m = this.marks[i === last ? Math.max(lead, i) : i];
      if (!m) continue;
      const wet = this.ink(m, i);
      if (wet > 0.012) skid(this, m, still, wet);
    }
  }

  private paint(w: CrashFrame, lens: RoadLens, room: number) {
    if (lens.reduced) return this.stains(true);
    if (this.falling.age < 0) rain(this, this.falling);
    const lead = room > 32 ? this.occupant() : -1;
    this.stains(false, lead);
    if (w.focusX >= this.left - 310 && w.focusX <= this.right + 310)
      rub(this, w, lens.zoom);
    if (lead < 0) return;
    const mark = this.marks[lead];
    const finish = w.show?.stomp;
    const exit = finish ? ease((w.time - finish.at) / 0.16) : 0;
    if (mark && exit < 1) this.perform(mark, room, 1 - exit);
  }

  private occupant() {
    // Give one body part the joke. Two near-simultaneous hits must not
    // exchange actors halfway through the gag, even on a backwards seek.
    let older = Infinity;
    for (let i = this.count - 1; i >= 0; i--) {
      const m = this.marks[i];
      if (!m || m.boot || m.weight < 2) continue;
      const gap = older - m.age;
      older = m.age;
      if (gap >= 1.04 && m.age < 1.04) return i;
    }
    return -1;
  }

  private perform(m: RoadMark, room: number, opacity: number) {
    const { age, side, seed, gravity } = m;
    const fit = ease((room - 32) / 13);
    const wet =
      ease(age / 0.114) * (1 - ease((age - 0.76) / 0.28)) * fit * opacity;
    if (wet < 0.01) return;
    const unit = Math.max(
      this.minimum,
      Math.min(room * 0.72, 56 + m.weight * 6),
    );
    // The first splash has enough speed to carry its passenger out from
    // under the jump flag. Surf the same wet edge all the way to rest.
    const offset = m.entry
      ? m.run * 0.93
      : side * Math.min(37, Math.abs(m.vx) * 0.064);
    const x = m.x + offset;
    if (x + unit * 2 < this.left || x - unit * 2 > this.right) return;
    const ledge = Math.min(21, room * 0.24);
    roadGag(this, { x, ledge, age, side, seed, unit, wet, gravity });
  }

  reset() {
    if (!this.view.visible) return;
    this.begin(0, false);
    this.end();
    this.view.visible = false;
  }
}
