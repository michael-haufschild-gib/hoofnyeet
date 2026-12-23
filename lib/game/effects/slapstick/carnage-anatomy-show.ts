import { GROUND_Y } from '../../art/geometry';
import type { BodyPose, CrashFrame } from '../../crash';
import type { GameState } from '../../simulation';
import {
  anatomyAntic,
  anatomyIncident,
  anatomyPoint,
  tissueSocket,
} from '../motion/anatomy-motion';
import type { CarnageBrush } from './carnage-brush';
import { ANTICS, type Antic } from './anatomy-acts';
/** Bodies of the current frame, indexed so an attachment can find both ends. */
type Bodies = Map<number, BodyPose>;

/** One elastic strand recorded between two bodies of the same wreck. */
type Attachment = NonNullable<CrashFrame['carnage']>['attachments'][number];

/**
 * Every wound in one recorded frame: the elastic strands between attached
 * bodies, the organs and char marks on each injured part, the gag a fresh
 * contact sprouts, and the lasso holding a grabbed prop. Draws only; the
 * caller supplies the frame and has already confirmed its carnage exists.
 */
export class CarnageAnatomyShow {
  constructor(private brush: CarnageBrush) {}

  draw(s: GameState) {
    const w = s.wreck;
    if (!w?.carnage) return;
    const byId: Bodies = new Map(w.bodies.map((b) => [b.id, b]));
    // The torn coat has its own animated neck, flanks and leashes.
    // A second set of attachments would run back to the discarded bones.
    if (w.tumble) return this.lasso(w, byId);
    for (const a of w.carnage.attachments) this.strand(a, byId);
    for (const b of w.bodies) this.wound(b, s);
    this.lasso(w, byId);
  }

  /** One strand between two attached bodies, dropped once they drift apart. */
  private strand(a: Attachment, byId: Bodies) {
    const from = byId.get(a.from),
      to = byId.get(a.to);
    if (
      !from ||
      !to ||
      Math.hypot(from.x - to.x, from.y - to.y) > (a.elastic ? 650 : 310)
    )
      return;
    const start = tissueSocket(from, true),
      end = tissueSocket(to, false);
    this.brush.ribbon(
      start.x,
      start.y,
      end.x,
      end.y,
      this.brush.time,
      a.elastic ? 11 : 6,
      this.brush.red,
      a.elastic ? 95 : 30,
    );
  }

  /** Everything one injured body carries, skipped when it is off camera. */
  private wound(b: BodyPose, s: GameState) {
    if (!b.injury || b.part === 'eye' || b.part === 'tail') return;
    if (b.x < this.brush.left - 100 || b.x > this.brush.right + 100) return;
    if (b.charred && !this.brush.gentle) this.charring(b, s);
    if (!this.softTissue(b)) return;
    this.character(b, s);
  }

  /** Draws the wound a torso or a head carries, and reports which it was. */
  private softTissue(b: BodyPose): boolean {
    if (b.part.includes('torso') || b.part === 'cube') {
      this.torsoWound(b);
      return true;
    }
    if (b.part.includes('head') || b.part === 'surprisedHead') {
      this.headWound(b);
      return true;
    }
    return false;
  }

  /** A scorched repaint of the sprite, with two embers where the eyes were. */
  private charring(b: BodyPose, s: GameState) {
    const expressive =
      (s.contentVersion ?? 0) >= 9 && s.wreck?.show?.bank?.untimed;
    if (expressive && s.wreck?.headId === b.id) return;
    const soot = expressive && b.id === s.wreck?.focusId ? 0.2 : 0.62;
    this.brush.art(b.part, b.x, b.y, b.w, b.h, b.angle, soot, 0x321f36);
    const a = anatomyPoint(b, -0.12, -0.12),
      z = anatomyPoint(b, 0.12, -0.12);
    this.brush.drawings.circle(a.x, a.y, 4).circle(z.x, z.y, 4).fill(0xfff0c4);
  }

  /** A liver and three trailing strands hanging out of a torso's flank. */
  private torsoWound(b: BodyPose) {
    const brush = this.brush;
    const liver = anatomyPoint(b, -0.1, 0.23);
    brush.organ(liver.x, liver.y, b.w * 0.23, brush.time, b.angle);
    for (let i = 0; i < 3; i++) {
      const root = anatomyPoint(b, -0.18 + i * 0.14, 0.24);
      brush.ribbon(
        root.x,
        root.y,
        root.x + Math.sin(brush.time * 3 + i) * 10,
        Math.min(GROUND_Y - 6, root.y + 35 + i * 8),
        brush.time + i,
        6,
      );
    }
  }

  /** A neck stump, with a strand only once the head is badly injured. */
  private headWound(b: BodyPose) {
    const brush = this.brush;
    const wound = anatomyPoint(b, -0.13, 0.28);
    const yy = Math.min(GROUND_Y - 6, wound.y);
    brush
      .localDrawing(wound.x, yy, b.angle)
      .ellipse(0, 0, 10, 4)
      .fill(brush.red)
      .restore();
    if ((b.injury ?? 0) >= 2)
      brush.ribbon(
        wound.x,
        yy,
        wound.x - 12,
        yy + 20 + Math.sin(brush.time * 5) * 6,
        brush.time,
        5,
      );
  }

  /** The grabbed prop's tether, its target ring and the queued input pips. */
  private lasso(w: CrashFrame, byId: Bodies) {
    const brush = this.brush;
    const grab = w.carnage?.grab;
    if (!grab) return;
    const body = byId.get(grab.bodyId),
      prop = byId.get(grab.propId);
    if (!body || !prop) return;
    brush.ribbon(prop.x, prop.y, body.x, body.y, brush.time, 15);
    brush.drawings
      .circle(body.x, body.y, 52)
      .stroke({ color: 0xffdc83, width: 3, alpha: 0.7 });
    for (let i = 0; i < grab.queued.length; i++)
      brush.art(
        'straightLeg',
        body.x - 24 + i * 16,
        body.y - 57,
        12,
        24,
        -0.3 + Math.sin(brush.time * 8) * 0.2,
      );
  }

  /**
   * The persistent liver and strands remain. A distinct expressive organ
   * sprouts from the same wound, with a stem connecting it throughout its
   * antics. A head only performs once it is badly injured.
   */
  private character(b: BodyPose, s: GameState) {
    const brush = this.brush;
    const head = b.part.toLowerCase().includes('head');
    const cue = anatomyIncident(s.wreck?.carnage?.cues ?? [], b.id, brush.time);
    const pose = cue && anatomyAntic(b, cue, brush.time, brush.reduced);
    if (head && (!pose || (b.injury ?? 0) < 2)) return;
    if (pose) this.antic(head, pose);
    else this.resting(b, head);
  }

  /** The organ sitting in its wound, with no contact cue running. */
  private resting(b: BodyPose, head: boolean) {
    const root = anatomyPoint(b, 0.13, 0.08);
    const size = Math.max(30, Math.min(54, b.w * 0.5));
    const y = Math.min(root.y, GROUND_Y - size * 0.5 - 2);
    this.sprout(head, root, root.x, y, size, b.angle, 1, 1);
  }

  /** The organ mid-gag, plus the prop the recorded antic calls for. */
  private antic(head: boolean, pose: Antic) {
    const y = Math.min(pose.y, GROUND_Y - pose.size * pose.scaleY * 0.5 - 2);
    this.sprout(
      head,
      pose.root,
      pose.x,
      y,
      pose.size,
      pose.angle,
      pose.scaleX,
      pose.scaleY,
    );
    if (this.brush.reduced) return;
    ANTICS[pose.kind](this.brush, pose, pose.x, y, pose.size);
  }

  /** Stem, organ sprite and its gentle-palette eyes, in that draw order. */
  private sprout(
    head: boolean,
    root: { x: number; y: number },
    x: number,
    y: number,
    size: number,
    angle: number,
    sx: number,
    sy: number,
  ) {
    const brush = this.brush;
    brush.ribbon(
      root.x,
      root.y,
      x,
      y + size * 0.22,
      brush.time,
      head ? 4 : 5,
      brush.red,
      12,
    );
    const actor = brush.art(
      head ? 'brain' : 'heart',
      x,
      y,
      head ? size : size * 0.68,
      size,
      angle,
    );
    if (actor) {
      actor.scale.x *= sx;
      actor.scale.y *= sy;
    }
    if (brush.gentle) brush.eyes(x + size * 0.06, y, size * 0.12, brush.time);
  }
}
