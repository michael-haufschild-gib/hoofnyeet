import { smoothStep } from '../weather/clock';
import { LandingKit } from '../equipment/landing';
import { CRASH_DURATION } from '../catalogue/escalation';
import type { GameState } from '../simulation';
import type { Demolition } from './demolition';
import type { CarnageLog } from './log';
import { SCALE, type CrashStage, type Piece } from './stage';

const SPRING_LINE = 'SPINAL TAP. THE SEQUEL.';

/**
 * The run's one signature move and everything it sets in motion afterwards.
 * `ready` is false once the move is spent, `at` is the crash-clock second it
 * fired (-10 before then, so ages read as long past), and the per-frame
 * releases finish the moves that resolve a beat or a second later.
 */
export class Abilities {
  readonly kit: LandingKit;
  ready = true;
  at = -10;
  private springSpeed = 0;
  constructor(
    private s: GameState,
    private stage: CrashStage,
    private log: CarnageLog,
    private demolition: Demolition,
  ) {
    this.kit = new LandingKit({ s, stage, log });
  }
  /** Only archived kicks use the stock of three or four. When
   * rehearsing the signature art, open it immediately offstage. */
  open(quick: boolean, practice: boolean) {
    if (!quick && !this.s.jumpMiss) return this.stage.has('ghostly') ? 4 : 3;
    if (!this.stage.rolling || practice) this.use();
    return 0;
  }
  /** Show the first compression before the spring, horn or fuse answers it. */
  touchDown() {
    if (this.stage.rolling && this.ready && this.stage.elapsed >= 0.125)
      this.use();
  }
  /** Spends the signature move and plays it out from the wreck's position. */
  use() {
    if (!this.ready) return;
    this.ready = false;
    this.kit.open(this.demolition);
    this.at = this.stage.elapsed;
    const pos = this.stage.focus.translation();
    const at = { x: pos.x, y: pos.y };
    switch (this.s.ability) {
      case 'eject':
        this.abilityEject(at);
        break;
      case 'honk':
        this.abilityHonk();
        break;
      case 'ghost':
        this.abilityGhost(at);
        break;
      case 'blackhole':
        this.abilityBlackhole();
        break;
      case 'spring':
        this.abilitySpring();
        break;
      case 'dynamite':
        this.abilityDynamite(at);
        break;
    }
  }
  private abilityEject(at: { x: number; y: number }) {
    this.demolition.disassemble();
    this.stage.possess(this.stage.head);
    if (!this.stage.rolling) this.positionHead(at);
    this.stage.propel(8, 16, 25);
    this.log.caption = 'FORWARD ALL MAIL TO MY HEAD.';
    this.log.emit('eject');
  }
  private positionHead(at: { x: number; y: number }) {
    const head = this.stage.head.translation();
    const dx = Math.max(at.x, head.x) - head.x;
    const dy = at.y - 0.8 - head.y;
    // Carry attached headwear too; an old crown joint otherwise drags
    // the ejected head all the way back to its previous resting place.
    for (const body of this.stage.connectedBodies().values()) {
      const to = body.translation();
      body.setTranslation({ x: to.x + dx, y: to.y + dy }, true);
    }
  }
  private abilityHonk() {
    for (const p of this.stage.pieces.values())
      if (!p.boss && p.body !== this.stage.focus) {
        p.activated = true;
        p.body.applyImpulse({ x: 22, y: -4 }, true);
      }
    this.stage.propel(12, 6);
    this.log.caption = 'HONK IF YOU REQUIRE MEDICAL ATTENTION.';
    this.log.emit('honk');
  }
  private abilityGhost(at: { x: number; y: number }) {
    const x = at.x * SCALE,
      y = at.y * SCALE;
    const speed = this.stage.focus.linvel();
    const target = this.nearestProp(at);
    const body =
      target?.body ?? this.stage.spawn('ghost', x, y, 80, 100, true).body;
    this.stage.possess(body);
    if (this.stage.rolling) {
      // A stray spirit keeps its flight. A stolen body contributes
      // a little of its own momentum to the new trajectory.
      const v = body.linvel();
      const share = target ? 0.12 : 0;
      body.setLinvel(
        {
          x: speed.x + share * (v.x - speed.x),
          y: speed.y + share * (v.y - speed.y),
        },
        true,
      );
    }
    if (target) {
      target.activated = true;
      target.tint = 0x91fff0;
    }
    this.stage.propel(8, 14, target && this.stage.has('ghostly') ? 25 : 18);
    this.stage.spawn('ghost', x, y - 100, 80, 100, true);
    this.log.caption = 'NEW BODY. SAME TERRIBLE DRIVER.';
    this.log.emit('ghost');
  }
  private nearestProp(at: { x: number; y: number }) {
    return [...this.stage.pieces.values()]
      .filter(
        (p) =>
          !p.horse &&
          !p.boss &&
          p.body.isDynamic() &&
          Math.hypot(
            p.body.translation().x - at.x,
            p.body.translation().y - at.y,
          ) < 15,
      )
      .sort((a, b) => {
        const distance = (piece: Piece) => {
          const to = piece.body.translation();
          return (
            Math.hypot(to.x - at.x, to.y - at.y) + (to.x < at.x - 1 ? 15 : 0)
          );
        };
        return distance(a) - distance(b);
      })
      .find((p) => {
        const d = p.body.translation();
        return (
          (!this.stage.rolling || Math.hypot(d.x - at.x, d.y - at.y) < 2.4) &&
          !this.pinned(p)
        );
      });
  }
  // A dynamic suit can still be pegged to the fence. It is fair game once
  // the peg releases, as are loose props reserved for later punchlines.
  private pinned(p: Piece) {
    const joints = this.stage.world.impulseJoints;
    let pinned = false;
    joints.forEachJointHandleAttachedToRigidBody(p.body.handle, (handle) => {
      const joint = joints.get(handle);
      if (joint?.body1().isFixed() || joint?.body2().isFixed()) pinned = true;
    });
    return pinned;
  }
  private abilityBlackhole() {
    this.log.caption = 'PLEASE KEEP ALL LIMBS INSIDE THE SINGULARITY.';
    this.log.emit('blackhole');
  }
  private abilitySpring() {
    this.springSpeed = Math.max(0, this.stage.focus.linvel().x);
    if (!this.stage.rolling)
      this.stage.focus.setLinvel({ x: this.springSpeed * 0.6, y: 0 }, true);
    // The spring releases after only 0.22s. Give it one line from impact.
    this.log.caption =
      (this.s.contentVersion ?? 0) < 10
        ? 'YOUR SPINE IS BUFFERING…'
        : SPRING_LINE;
  }
  private abilityDynamite(at: { x: number; y: number }) {
    const x = at.x * SCALE,
      y = at.y * SCALE;
    this.demolition.disassemble();
    this.demolition.burst(x, y, this.stage.has('loose') ? 30 : 22);
    this.log.cueSound(
      this.log.gore('nuclear', x, y, 1, this.stage.focus.handle),
      'nuclear',
    );
    this.log.caption = 'THE DIAPER WAS LOAD-BEARING.';
  }
  /** Fires the coiled spring 0.22 s after it was wound, once. */
  releaseSpring() {
    if (
      this.s.ability !== 'spring' ||
      this.at < 0 ||
      this.stage.elapsed - this.at < 0.22 ||
      this.log.done('spring-release')
    )
      return;
    this.log.mark('spring-release');
    const turns =
      (this.s.contentVersion ?? 0) >= 9 ? Math.min(this.s.flips, 4) : 0;
    this.stage.propel(
      (this.stage.has('beans') ? 14 : 8) + turns * 2,
      15 + turns,
      Math.max(
        (this.stage.has('beans') ? 30 : 24) + 2 * turns,
        this.springSpeed,
      ),
    );
    if (this.stage.has('beans')) this.log.combination('gas-spring');
    if ((this.s.contentVersion ?? 0) < 10) this.log.caption = SPRING_LINE;
    this.log.emit('rebound', undefined, undefined, 0.9, 0.04);
  }
  private attracting() {
    return (
      (this.stage.has('magnet') &&
        (this.stage.elapsed < CRASH_DURATION ||
          this.stage.elapsed < this.stage.boostUntil)) ||
      (this.s.ability === 'blackhole' && this.stage.elapsed - this.at < 1)
    );
  }
  /** Pulls loose scenery toward the wreck for one tick of `dt` seconds. */
  applyAttraction(dt: number) {
    this.kit.step(dt);
    if (!this.attracting()) return;
    const center = this.stage.focus.translation();
    const reach = this.stage.has('magnet') ? 15 : 10;
    const position = { x: 0, y: 0 };
    for (const p of this.stage.pieces.values()) {
      if (p.horse || p.boss) continue;
      const v = p.body.translation(position),
        dx = center.x - v.x,
        dy = center.y - v.y,
        len = Math.max(1, Math.hypot(dx, dy));
      if (len >= reach) continue;
      this.pull(p, dx, dy, len, dt);
    }
  }
  private pull(p: Piece, dx: number, dy: number, len: number, dt: number) {
    if (!this.stage.rolling) {
      p.body.applyImpulse(
        { x: (dx / len) * dt * 25, y: (dy / len) * dt * 25 },
        true,
      );
      return;
    }
    // An eye is lighter than a piano. Don't fire it through the ribs
    // like a bullet or keep driving a heap of jam up into the belly.
    const pull =
      (dt * Math.min(25, p.body.mass() * 19) * smoothStep(1.55, 3.8, len)) /
      len;
    if (pull) p.body.applyImpulse({ x: dx * pull, y: dy * pull }, true);
  }
  /** Collapses the singularity one second after it opened, once. */
  releaseBlackhole() {
    if (
      this.s.ability !== 'blackhole' ||
      this.at < 0 ||
      this.stage.elapsed - this.at < 1 ||
      this.log.done('blackhole-release')
    )
      return;
    this.log.mark('blackhole-release');
    const p = this.stage.focus.translation();
    this.demolition.burst(
      p.x * SCALE,
      p.y * SCALE,
      this.stage.has('magnet') ? 30 : 22,
    );
    this.log.caption = 'GRAVITY HAS BEEN REVOKED.';
  }
  /** True while a move has fired but its delayed release has not. */
  pending() {
    return (
      this.at >= 0 &&
      ((this.s.ability === 'spring' && !this.log.done('spring-release')) ||
        (this.s.ability === 'blackhole' && !this.log.done('blackhole-release')))
    );
  }
}
