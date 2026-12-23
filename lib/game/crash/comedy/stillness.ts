import { ARCHIVE_RATE } from '../../catalogue/encores/link';
import type { Antics } from '../../catalogue/encores/antics';
import type { CrashStage, Piece } from '../stage';

const WAIT = 1.3 * ARCHIVE_RATE;

/** Return the machine physically holding the driver. A broad-phase
 * overlap alone cannot pin the horse or redirect a jam-clearing kick. */
export function blockingBoss({ focus, pieces, world }: CrashStage) {
  if (!focus.numColliders()) return undefined;
  const driver = focus.collider(0);
  let held: Piece | undefined;
  world.contactPairsWith(driver, (other) => {
    const body = other?.parent();
    const piece = body && pieces.get(body.handle);
    if (!piece?.boss || !piece.body.isKinematic()) return;
    world.contactPair(driver, other, (pair) => {
      if (pair.numSolverContacts()) held = piece;
    });
  });
  return held;
}

/** A jam can show plenty of velocity against a wall. Measure where the
 * driver got to after physics, even when perched high above the floor. */
export class Stillness {
  private driver?: CrashStage['focus'];
  private x = 0;
  private y = 0;
  private since = 0;
  private near = 0;
  private front = 0;
  private advanced = 0;
  private probeAt = 0;
  private pinnedAt = -Infinity;

  // Listen only after half a wait without a press or six pixels of
  // forward progress. Require repeated contact across separate shoves.
  private pinned(stage: CrashStage, x: number, pressed: number) {
    const now = stage.elapsed;
    if (stage.focus !== this.driver || x > this.front + 0.15) {
      this.front = x;
      this.advanced = now;
    }
    const stalled = now - Math.max(pressed, this.advanced);
    if (stalled < WAIT / 2 || now < this.probeAt) return false;
    this.probeAt = now + 0.16;
    if (!blockingBoss(stage)) return false;
    const repeated = now - this.pinnedAt <= 0.5;
    this.pinnedAt = now;
    return repeated && stalled >= WAIT;
  }

  idle(stage: CrashStage, hands: Antics) {
    const driver = stage.focus;
    const { x, y } = driver.translation();
    const pressed = Math.max(hands.leftAt, hands.rightAt);
    if (this.pinned(stage, x, pressed)) return true;
    const dx = Math.abs(x - this.x);
    const dy = Math.abs(y - this.y);
    // A fixed anchor ignores the rattle of the pile but catches a slow roll.
    if (driver !== this.driver || dx > 0.6 || dy > 0.67) {
      // A jam-clearing kick can shove the ribs out and right back in.
      // Hold the boot during that jolt without restarting the whole wait.
      if (
        driver === this.driver &&
        dx < 1 &&
        dy < 1 &&
        stage.elapsed - this.near < 0.12
      )
        return false;
      this.driver = driver;
      this.x = x;
      this.y = y;
      this.since = stage.elapsed;
    }
    this.near = stage.elapsed;
    // About 1.3 seconds of play. Both the full-price and free moves count.
    return stage.elapsed - Math.max(this.since, pressed) >= WAIT;
  }
}

/** Test for a stationary rig with at least one external support. */
export function rigSupported(stage: CrashStage) {
  const v = stage.focus.linvel();
  if (Math.hypot(v.x, v.y) >= 0.45 || Math.abs(stage.focus.angvel()) >= 0.65)
    return false;
  return hasSupport(stage);
}

/** Follow the live body to a real contact, including the top of a heap. */
function hasSupport(stage: CrashStage) {
  // A walking cube stands on attached legs, not its own collider. Follow
  // only live joints so detached debris cannot make an airborne head land.
  const connected = stage.connectedBodies();
  for (const body of connected.values())
    if (restingOn(stage, connected, body)) return true;
  return false;
}
function restingOn(
  stage: CrashStage,
  connected: ReturnType<CrashStage['connectedBodies']>,
  body: CrashStage['focus'],
) {
  // Rapier traps on collider(0) for joint anchors such as the fence peg.
  if (body.numColliders() === 0) return false;
  const collider = body.collider(0);
  let supported = false;
  stage.world.contactPairsWith(collider, (other) => {
    if (!other || connected.has(other.parent()?.handle ?? -1)) return;
    stage.world.contactPair(collider, other, (manifold) => {
      if (manifold.numContacts() && Math.abs(manifold.normal().y) > 0.35)
        supported = true;
    });
  });
  return supported;
}
