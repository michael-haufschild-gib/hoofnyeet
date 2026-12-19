import { launchPower } from '../catalogue/encores/runway';
import type RAPIER from '@dimforge/rapier2d-compat';
import {
  CRASH_DURATION,
  CRASH_SETTLE_SECONDS,
  NUCLEAR_LIFE,
} from '../catalogue/escalation';
import {
  STOMP_READY,
  stompReady,
  sharedOffer,
  pairedCharges,
  type CrashShow,
} from '../catalogue/crash-show';
import type { Action, GameState } from '../simulation';
import * as banking from '../catalogue/encores/banking';
import { callCrew, rebound } from './crew';
import { beginStomp, stepStomp } from './stomp';
import { Stillness } from './comedy/stillness';
import { SCALE } from './stage';
import { followThrough, upstroke } from './encores/rhythm';
import type { Link } from '../catalogue/encores/link';
import { Thrust } from './encores/boost';
import { OpticNerve } from './optic-nerve';
import { keepSwing, swingJoint } from './encores/polka';
import { Sutures } from './encores/surgery';
import { runTable, flip } from './encores/pinball';
import type { Abilities } from './abilities';
import type { GrabDirector } from './grab';
import type { CarnageLog } from './log';
import type { CrashStage } from './stage';

/**
 * The wreck's forward-motion budget and the clock that decides when the run is
 * over. A kick or a blast buys a boost that decays over 0.65 s; the wreck only
 * counts as settling while it is slow, unheld, and actually resting on
 * something, and the incident ends after `CRASH_SETTLE_SECONDS` of that.
 */
export class Momentum {
  boostUntil = -1;
  private boostSpeed = 0;
  private retired = false;
  private readonly thrust: Thrust;
  private readonly rest = new Stillness();
  private quiet = 0;
  nerve?: OpticNerve;
  private swing?: RAPIER.ImpulseJoint;
  private sutures?: Sutures;
  private offer?: ReturnType<typeof sharedOffer>;
  constructor(
    private s: GameState,
    private stage: CrashStage,
    private log: CarnageLog,
    private grabs: GrabDirector,
    private abilities: Abilities,
  ) {
    this.thrust = new Thrust(
      (s.contentVersion ?? 0) >= 9 ? launchPower(s) : undefined,
      s.seed,
      (s.contentVersion ?? 0) >= 10,
    );
  }
  /** Called once the lead body and scenery are in place. */
  rigPrize(show?: CrashShow) {
    if (this.s.crew?.witness?.verdict?.won && !this.s.failed)
      this.nerve = new OpticNerve(
        this.stage,
        this.log,
        show?.bank ? banking.ringAt(2) + banking.RINGS.green : 2,
      );
  }
  /** A legal kick propels the whole rig and winds any prize still attached. */
  kick() {
    this.stage.propel(8 * this.s.mod.kick, 10 * this.s.mod.kick);
    this.stage.focus.setAngvel(-5, true);
    this.log.emit('kick');
    this.puff();
    this.log.caption = 'A STRONG ARGUMENT AGAINST GRAVITY.';
    this.nerve?.wind();
  }
  private puff() {
    if (!this.stage.has('beans')) return;
    const p = this.stage.focus.translation();
    this.log.gore('ignite', p.x * SCALE - 30, p.y * SCALE, 1.2);
  }
  /** Restarts the settling clock because something loud just happened. */
  stir() {
    this.quiet = 0;
  }
  /** Offer the spent primary pad a final trade of forward speed for impact. */
  startStomp(show: CrashShow, kicks: number) {
    if (
      !this.s.launched ||
      this.s.failed ||
      this.grabs.grab ||
      this.grabs.pending
    )
      return;
    if (
      !stompReady({
        time: this.stage.elapsed,
        show,
        kicks,
        abilityReady: this.abilities.ready,
        abilityPending: this.abilities.pending(),
      })
    )
      return;
    this.stir();
    this.boostUntil = -1;
    return beginStomp(this.stage, this.log, show);
  }
  /** In a wager, one clean press sends the lead and one passenger flying.
   * Judge the original ring before advancing the immutable scorecard. */
  bet(show: CrashShow, action: Action): CrashShow {
    const at = this.stage.elapsed;
    const offer = this.offer;
    if (offer?.at === at) {
      if (show.antics?.last === action) return show;
      this.offer = undefined;
      const next = this.press(offer.show, action);
      return pairedCharges(offer, show, next, action);
    }
    this.offer = sharedOffer(show, at);
    return this.press(show, action);
  }
  private press(show: CrashShow, action: Action) {
    const crew = this.s.crew;
    if (!show.bank || !crew) return show;
    const now = this.stage.elapsed;
    const bank = banking.wager(show.bank, now, action, show);
    if (bank === show.bank) return show;
    const triggered = show.bank.boosts !== bank.boosts;
    const link = this.thrust.rhythm
      ? followThrough(this.stage, action, show.link)
      : undefined;
    if (action === 'primary')
      show = this.bounce(show, crew, !!bank.last?.points);
    if (link) show = this.upstroke(show, link, triggered);
    if (triggered) this.pay(bank, action === 'secondary' ? link : undefined);
    return { ...show, bank };
  }

  private upstroke(show: CrashShow, link: Link, paid: boolean) {
    upstroke(this.log, this.stage, link);
    if (!paid && link.caught) this.thrust.skip(this.stage);
    return { ...show, link };
  }

  private bounce(
    show: CrashShow,
    crew: NonNullable<GameState['crew']>,
    scored: boolean,
  ) {
    show = rebound(show, this.stage, this.log, crew, this.s.mod.kick * 1.22);
    if (scored) {
      show = this.escort(show);
      this.swing = keepSwing(this.stage, this.swing, show);
      this.abilities.kit.bounce(show.bounces);
    }
    return show;
  }

  private pay(bank: NonNullable<CrashShow['bank']>, link?: Link) {
    const paid = banking.lastBoost(bank);
    if (!paid) return;
    this.grabs.breakFree();
    const push = this.abilities.kit.pay(paid, bank.boosts?.length ?? 1);
    const { stage, log } = this;
    this.boostUntil = this.thrust.ignite(stage, log, paid, push, link);
  }
  private escort(show: CrashShow) {
    const { stage, log, s } = this;
    this.grabs.breakFree();
    this.nerve?.wind();
    this.puff();
    if (show.surgery) show = this.stitch(show);
    if (show.pinball) show = flip(show, stage.elapsed, log);
    if (show.waiting.length)
      show = callCrew(show, stage, log, s, stage.elapsed - this.abilities.at);
    if (show.bounces === 1 && stage.has('ghostly')) this.haunt();
    return show;
  }

  /** A free push never consumes a target or a single point of charge. */
  haunt() {
    if (this.retired) return;
    this.boostUntil = Math.max(this.boostUntil, this.thrust.haunt(this.stage));
  }

  /** Let only the followed body exceed the ordinary 32 m/s speed limit.
   * Loose scenery keeps its full impulse. */
  limitVelocity() {
    const focus = this.stage.focus;
    const ceiling = -16 * Math.sqrt(this.s.mod.gravity);
    for (const piece of this.stage.pieces.values()) {
      const body = piece.body;
      if (!piece.horse && body !== focus) continue;
      const v = body.linvel();
      const limit = body === focus ? this.thrust.limit(this.stage.elapsed) : 32;
      if (v.y < ceiling || Math.abs(v.x) > limit)
        body.setLinvel(
          {
            x: Math.max(-32, Math.min(limit, v.x)),
            y: Math.max(ceiling, v.y),
          },
          true,
        );
    }
  }

  /** An airborne wreck can be done once the last decision has played out. */
  finished(show?: CrashShow) {
    return show?.bank
      ? banking.bankSettled(
          show.bank,
          this.stage.elapsed,
          show.stomp,
          this.thrust.rhythm ? 1.01 : undefined,
        )
      : this.settled;
  }

  private expire(show: CrashShow, permit: boolean) {
    const { bank, antics } = show;
    if (!bank || show.stomp) return show;
    const now = this.stage.elapsed;
    const spent = now >= this.thrust.paidUntil;
    const idle = antics && this.rest.idle(this.stage, antics) && spent;
    // A late ghost or a falling instrument can score and hit the pile, but
    // must not start the motor again after the last paid charge runs out.
    if (
      !this.retired &&
      (this.s.contentVersion ?? 0) >= 9 &&
      spent &&
      (idle || now >= banking.brakeAt(bank))
    ) {
      this.retired = true;
      this.boostUntil = -1;
    }
    const ready =
      permit && bank.state !== 'live' && now >= STOMP_READY && spent;
    const paid = this.settleFuel(show, bank, idle);
    if (!idle && !ready) return paid;
    this.grabs.breakFree();
    return beginStomp(this.stage, this.log, paid);
  }

  private settleFuel(
    show: CrashShow,
    before: NonNullable<CrashShow['bank']>,
    idle = false,
  ) {
    const bank = banking.checkDeadline(
      before,
      this.stage.elapsed,
      show,
      idle ? 'idle' : (this.s.contentVersion ?? 0) >= 10 ? 'shoe' : 'dash',
    );
    if (bank === before) return show;
    if (bank.shoe) {
      this.abilities.kit.pay(bank.shoe, (bank.boosts?.length ?? 0) + 1);
      this.log.havoc += bank.shoe.points;
      this.log.announce('UNSPENT GAS. STRAIGHT UP THE BOOT.');
    } else if (before.boosts !== bank.boosts) this.pay(bank);
    if (!bank.untimed) this.log.emit('fumble', undefined, undefined, 0.4);
    return { ...show, bank };
  }

  /** Publish a new seam on the exact input tick, before the next solver step. */
  stitch(show: CrashShow) {
    this.sutures ??= new Sutures();
    return this.sutures.update(this.stage, this.log, show);
  }
  /** Follow the finisher and advance the ordinary settling clock after physics. */
  update(dt: number, show?: CrashShow, permit = true) {
    if (!show && this.s.jumpMiss && this.stage.elapsed >= 0.21) {
      this.grabs.breakFree();
      return beginStomp(this.stage, this.log);
    }
    this.nerve?.check();
    this.swing = swingJoint(this.stage, this.swing, show?.polka, dt);
    if (show?.surgery) show = this.stitch(show);
    if (show?.pinball) show = runTable(show, this.stage, this.log);
    if (show?.bank) show = this.expire(show, permit);
    else this.quiet = this.grounded() ? this.quiet + dt : 0;
    if (show?.stomp && !show.stomp.strike)
      return stepStomp(
        this.stage,
        this.log,
        show,
        show.stomp,
        this.s.contentVersion,
      );
    return show;
  }
  /**
   * Sets the whole connected rig moving at `forward` m/s plus its own forward
   * speed, capped at 32, and at least `lift` m/s upward, then opens a 0.65 s
   * window in which that speed is protected.
   */
  propel(forward: number, lift: number, minimumSpeed = 0) {
    if (this.retired) return;
    this.quiet = 0;
    const v = this.stage.focus.linvel();
    const velocity = {
      x: Math.min(32, Math.max(minimumSpeed, Math.max(0, v.x) + forward)),
      y: Math.max(
        -16 * Math.sqrt(this.s.mod.gravity),
        Math.min(v.y, -lift * Math.sqrt(this.s.mod.gravity)),
      ),
    };
    // Delta velocity makes a kick useful even when possessing a heavy machine.
    // Carry the connected rig together so its joints do not swallow the boost.
    for (const body of this.stage.connectedBodies().values())
      body.setLinvel(velocity, true);
    this.boostSpeed = Math.max(
      this.stage.elapsed < this.boostUntil ? this.boostSpeed : 0,
      velocity.x * 0.7,
    );
    const until = (this.grabs.grab?.until ?? this.stage.elapsed) + 0.65;
    // A guest arriving during a paid burst must not clamp its first frame.
    this.boostUntil = this.thrust.drive(this.stage)
      ? Math.max(this.boostUntil, until)
      : until;
  }
  /** Restores the protected speed a pile-up stole, while the window lasts. */
  recover() {
    if (this.retired) return;
    if (this.thrust.drive(this.stage)) return;
    if (this.grabs.grab || this.stage.elapsed >= this.boostUntil) return;
    const v = this.stage.focus.linvel();
    const minimum =
      this.boostSpeed *
      Math.min(1, (this.boostUntil - this.stage.elapsed) / 0.65);
    if (v.x >= minimum) return;
    // Briefly turn pile-up recoil into a forward hop. This expires, costs no
    // extra action, and never moves a body or adds distance outside physics.
    this.stage.focus.setLinvel(
      { x: minimum, y: Math.min(v.y, -4 * Math.sqrt(this.s.mod.gravity)) },
      true,
    );
  }
  /** True when the wreck is slow, unheld and actually resting on something. */
  grounded() {
    if (
      this.grabs.grab ||
      this.grabs.pending ||
      this.abilities.pending() ||
      this.stage.elapsed < this.boostUntil
    )
      return false;
    const v = this.stage.focus.linvel();
    if (
      Math.hypot(v.x, v.y) >= 0.45 ||
      Math.abs(this.stage.focus.angvel()) >= 0.65
    )
      return false;
    // A walking cube stands on attached legs, not its own collider. Follow
    // only live joints so detached debris cannot make an airborne head land.
    const connected = this.stage.connectedBodies();
    let supported = false;
    for (const body of connected.values())
      if (this.restingOn(connected, body)) supported = true;
    return supported;
  }
  private restingOn(
    connected: Map<number, RAPIER.RigidBody>,
    body: RAPIER.RigidBody,
  ) {
    // Rapier traps on collider(0) for joint anchors such as the fence peg.
    if (body.numColliders() === 0) return false;
    const collider = body.collider(0);
    let supported = false;
    this.stage.world.contactPairsWith(collider, (other) => {
      if (connected.has(other.parent()?.handle ?? -1)) return;
      this.stage.world.contactPair(collider, other, (manifold) => {
        if (manifold.numContacts() && Math.abs(manifold.normal().y) > 0.35)
          supported = true;
      });
    });
    return supported;
  }
  /** True once the incident is over and the run may move on. */
  get settled() {
    const blast = this.log.carnage.find((cue) => cue.kind === 'nuclear');
    return (
      this.stage.elapsed >=
        Math.max(CRASH_DURATION, blast ? blast.at + NUCLEAR_LIFE : 0) &&
      this.quiet >= CRASH_SETTLE_SECONDS
    );
  }
}
