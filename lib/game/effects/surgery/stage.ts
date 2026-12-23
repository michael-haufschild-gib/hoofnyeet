import { Container, Sprite, type Texture } from 'pixi.js';
import type { ArcadeShot } from '../../crew/sightlines';
import type { CrashFrame } from '../../catalogue/wreck';
import { TIES } from '../../catalogue/encores/surgery';
import { smoothStep } from '../../weather/clock';
import { ActLayer } from '../act-layer';
import { solid } from '../motion/exit';
import {
  operatingPose,
  onCoat,
  projectTie,
  wrist,
  type Operation,
} from './blocking';
import { Surgeon, surgicalKit, trolley, type SewingKit } from './surgeon';
import { Thread } from './thread';

interface Point {
  x: number;
  y: number;
}

function chain(shot: ArcadeShot, w: CrashFrame, p: Operation, thread: Thread) {
  const { s } = p;
  let end: Point | undefined = p.cut < 0 ? shot : undefined;
  for (const link of s.links) {
    const b = w.bodies.find((body) => body.id === link.bodyId);
    if (!b) break;
    const at = projectTie(shot, w, b, TIES.from);
    if (end) thread.join(end, at, Math.min(16, b.w * shot.zoom * 0.08));
    end = projectTie(shot, w, b, TIES.to);
  }
  if (s.yank && end) thread.join(end, p, 9 * p.finish);
  return end ?? shot;
}

// Drop the bobbin on the doctor's head if he can't find a patient.
// Otherwise leave it bouncing behind on the abandoned surgery trolley.
function spool(sprite: Sprite, p: Operation) {
  const { seat, motion, turn, blunder, transfer } = p;
  const travel = Math.max(blunder, transfer);
  const arc = 4 * travel * (1 - travel) * motion;
  const wobble = motion * Math.sin(p.time * 8) * 0.024;
  const x = seat.x + seat.size * (-0.502 + 0.524 * blunder + 0.27 * transfer);
  const y =
    seat.y +
    seat.size *
      (-0.168 + wobble - 0.38 * blunder + 0.355 * transfer - 0.4 * arc);
  const size = seat.size * (0.413 + blunder * 0.147 - motion * turn * 0.05);
  const angle = motion * (turn * 2.8 + arc * 3.4 + 0.14 * p.time) - 0.24;
  sprite.position.set(x, y);
  sprite.setSize(size);
  sprite.rotation = angle;
  return {
    x: x + 0.3 * size * Math.cos(angle),
    y: y + 0.3 * size * Math.sin(angle),
  };
}

// The eye and point occupy different corners of the square cell. Keep the
// thread threaded while the claw throws the needle into the latest knot.
function sew(
  sprite: Sprite,
  p: Operation,
  knot: Point,
  thread: Thread,
  start: Point,
) {
  const hand = wrist(p, 1);
  const cuff = onCoat(
    p,
    hand.x + 53 * Math.cos(hand.angle),
    hand.y - 26 + 53 * Math.sin(hand.angle),
  );
  const angle = Math.atan2(knot.y - cuff.y, knot.x - cuff.x);
  const reach = 0.9 * p.turn * p.motion;
  const size = p.size * 0.4;
  const point = {
    x: cuff.x + (knot.x - cuff.x) * reach,
    y: cuff.y + (knot.y - cuff.y) * reach,
  };
  const eye = {
    x: point.x - size * 0.89 * Math.cos(angle) * reach,
    y: point.y - size * 0.89 * Math.sin(angle) * reach,
  };
  sprite.position.set(eye.x, eye.y);
  sprite.rotation = angle - 2.23;
  sprite.setSize(size);
  thread.join(start, eye, p.size * (0.296 - 0.178 * p.reach));
  if (p.s.links.length) thread.join(eye, knot, p.size * 0.088 * (1 - reach));
}

class Ward {
  private readonly surgeon: Surgeon;
  private readonly tray = trolley();
  private readonly spool: Sprite;
  private readonly needle: Sprite;
  readonly thread = new Thread();
  constructor(root: Container, art: SewingKit) {
    this.surgeon = new Surgeon(art);
    this.spool = new Sprite({ texture: art.bobbin, anchor: 0.5 });
    this.needle = new Sprite({
      texture: art.needle,
      anchor: { x: 0.666, y: 0.24 },
    });
    root.addChild(
      this.thread.view,
      this.surgeon.view,
      this.tray,
      this.spool,
      this.needle,
    );
  }
  draw(shot: ArcadeShot, w: CrashFrame, p: Operation) {
    this.surgeon.draw(p);
    const { seat, finish, motion } = p;
    const box = motion ? 1 : finish * smoothStep(1.0, 0.3, p.transfer);
    this.tray.alpha = this.spool.alpha = box;
    this.tray.scale.set(seat.size / 256);
    this.tray.position.set(seat.x, seat.y - seat.size * p.rattle);
    this.tray.rotation =
      motion * (Math.sin(p.time * 12) * 0.016 - 0.12 * p.turn);
    this.thread.view.alpha = solid(finish);
    this.thread.begin(seat.size);
    const end = chain(shot, w, p, this.thread);
    const start = spool(this.spool, p);
    this.needle.visible = !p.s.yank && p.blunder < 0.25;
    if (this.needle.visible) sew(this.needle, p, end, this.thread, start);
    this.thread.end();
  }
}

/** Assemble the operating table only on its first actual performance.
 * Geometry stays bounded and all motion is random-access crash time. */
export class OperatingTheatre {
  readonly view = new ActLayer({ label: 'stitch-up' });
  private readonly art: Record<string, Texture>;
  private kit?: SewingKit;
  private ward?: Ward;
  constructor(art: Record<string, Texture>) {
    this.art = art;
    this.reset();
  }

  private arrange() {
    if (this.ward) {
      this.ward.thread.dispose();
      for (const prop of this.view.removeChildren())
        prop.destroy({ children: true });
      this.ward = undefined;
    }
    this.kit = surgicalKit(this.art);
    if (this.kit) this.ward = new Ward(this.view, this.kit);
  }

  draw(shot: ArcadeShot, w: CrashFrame | null, reduced: boolean, reserved = 0) {
    if (!w?.show?.surgery) return this.reset();
    const p = operatingPose(shot, w, reduced, reserved);
    if (!p) return this.reset();
    // A replacement kit must retire the old props, even after an idle spell.
    this.view.resume();
    if (!this.ward || this.kit?.surgeon !== this.art.surgeon) this.arrange();
    if (!this.ward) return this.reset();
    this.view.visible = true;
    this.view.alpha = p.fade;
    this.ward.draw(shot, w, p);
  }

  reset() {
    this.view.park();
  }

  dispose() {
    this.ward?.thread.dispose();
  }
}
