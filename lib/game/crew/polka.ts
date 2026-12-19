import { Container, Graphics, type Text } from 'pixi.js';
import type { CrashShow } from '../catalogue/crash-show';
import type { CrashFrame } from '../catalogue/wreck';
import { polkaCue, polkaPoints } from '../catalogue/encores/polka';
import { INK } from './ink';
import { bowPose, type ArcadeShot } from './staging';

/** One reusable spotted silk bow, centered on the knot between the dancers. */
function polkaBow() {
  const bow = new Graphics({ label: 'polka-silk' });
  for (const side of [-1, 1]) {
    bow
      .moveTo(0, -5)
      .bezierCurveTo(19 * side, -18, 46 * side, -45, 49 * side, -19)
      .lineTo(49 * side, 19)
      .bezierCurveTo(47 * side, 40, 23 * side, 20, 0, 5)
      .closePath()
      .fill(INK.rose)
      .stroke({ color: INK.plum, width: 5, join: 'round' })
      .moveTo(6 * side, -2)
      .lineTo(36 * side, -9)
      .lineTo(14 * side, 2)
      .lineTo(32 * side, 10)
      .lineTo(6 * side, 6)
      .fill(0xac235c)
      .circle(38 * side, -18, 4)
      .circle(26 * side, -11, 2.8)
      .circle(42 * side, -2, 3)
      .circle(30 * side, 2, 3.6)
      .circle(37 * side, 16, 4.2)
      .fill(INK.cream);
  }
  return bow
    .moveTo(0, 15)
    .bezierCurveTo(-29, -4, -10, -22, 0, -10)
    .bezierCurveTo(10, -22, 29, -4, 0, 15)
    .fill(INK.lemon)
    .stroke({ color: INK.plum, width: 4, join: 'round' })
    .circle(-7, -7, 3.4)
    .fill(INK.cream);
}

/** A single heart-shaped bow stretches across the spring, under the cue. */
export class PolkaBow {
  readonly view = new Container({ label: 'polka-dot-bow' });
  private readonly cord = this.view.addChild(
    new Graphics({ label: 'polka-cord' })
      .rect(-50, -5, 100, 10)
      .fill(INK.plum)
      .rect(-50, -2.5, 100, 5)
      .fill(INK.rose),
  );
  private readonly silk = this.view.addChild(polkaBow());

  /** The recorded pair fixes both ends, even after a replay scrub. */
  draw(shot: ArcadeShot, wreck: CrashFrame, reduced: boolean) {
    const pose = bowPose(shot, wreck, reduced);
    const bow = this.view;
    bow.visible = !!pose;
    if (!pose) return;
    bow.position.set(pose.x, pose.y);
    bow.rotation = pose.angle;
    // A close-up can pull the pair apart. Stretch only the cord once
    // the spotted silk reaches its limit, keeping the heart in the middle.
    const width = wreck.show?.antics
      ? Math.min(pose.width, pose.height * 2.4)
      : pose.width;
    this.cord.visible = width < pose.width;
    if (this.cord.visible)
      this.cord.scale.set(pose.width / 100, pose.height / 60);
    this.silk.scale.set(width / 100, pose.height / 60);
    bow.alpha = pose.alpha;
  }
}

/** Mirror the numbered pads, showing the exact moment to press in green. */
export function danceCue(wreck: CrashFrame) {
  const cue = polkaCue(wreck);
  if (!cue) return;
  const move = cue.move === 'call' ? 'CALL' : 'BOUNCE';
  const label = cue.step + '. ' + move + (cue.now ? ' NOW!' : '...');
  return { label, now: cue.now, tint: cue.now ? INK.lime : INK.lemon };
}

/** The award belongs to the second press and yields to a later move. */
export function danceAward(
  label: Text,
  show: CrashShow,
  tapAge: number,
  callAge: number,
) {
  const { polka, lastTap, lastCall } = show;
  if (!polka || !lastTap || !lastCall || Math.min(tapAge, callAge) >= 0.86)
    return;
  if (polka.at !== Math.max(lastTap.at, lastCall.at)) return;
  const title = polka.chain === 1 ? 'POLKA!' : 'POLKA ×' + polka.chain;
  label.text = title + ' +' + polkaPoints(polka.chain);
  label.tint = INK.rose;
  return tapAge <= callAge ? 'tap' : 'call';
}
