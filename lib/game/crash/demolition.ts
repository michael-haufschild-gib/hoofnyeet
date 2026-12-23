import type { GameState } from '../simulation';
import type { CrashShow } from '../catalogue/crash-show';
import { LooseHead } from './comedy/loose-head';
import type { CarnageLog } from './log';
import { hasFuse } from './pieces';
import { SCALE, type CrashStage, type Piece } from './stage';

const eyes = ['eyeball-right', 'eyeball-up'];

// Fan out behind the moving ribs. Dropping every morsel in the same
// patch of road made a solid plug that could catapult the driver.
function spread(stage: CrashStage) {
  if (!stage.rolling) return { vx: 0, vy: 0, stride: 0 };
  const v = stage.focus.linvel();
  return { vx: v.x * 0.72, vy: v.y * 0.58, stride: (Math.sign(v.x) || 1) * 17 };
}

/**
 * How the wreck comes apart: blast waves, armed explosives, and the one-way
 * skeletonising that turns the intact pony into loose parts. `broken` flips
 * true the first time the rig is taken apart and never flips back. Blast
 * positions are pixels, fuses and ages are seconds on the crash clock.
 */
export class Demolition {
  broken = false;
  private loose?: LooseHead;
  private pilingUp = false;
  constructor(
    private s: GameState,
    private stage: CrashStage,
    private log: CarnageLog,
    private rng: () => number,
  ) {}
  aftershock() {
    this.log.beat('aftershock', 2, () => {
      if (!this.stage.has('aftershock')) return;
      const at = this.stage.focus.translation();
      this.burst(at.x * SCALE, at.y * SCALE, 15);
    });
  }
  /**
   * Explodes at a world pixel position: nearby scenery is thrown outward and
   * lit, the wreck rides the blast down-track, and anything close is scorched.
   */
  burst(x: number, y: number, power = 10, source?: 'move') {
    const focus = this.stage.focus.translation();
    const reach = Math.hypot(focus.x - x / SCALE, focus.y - y / SCALE);
    this.scatter(x, y, power);
    // Scenery scatters radially; the playable wreck rides the blast down-track.
    // A blast at its own centre must still provide horizontal propulsion.
    if (reach < 11)
      this.stage.propel(
        (5 + power * 0.45) / (1 + reach * 0.15),
        7 + power * 0.2,
      );
    this.log.gore('ignite', x, y, Math.min(2.2, power / 9));
    this.charScorch(x, y);
    if (this.stage.has('confetti')) this.log.gore('confetti', x, y, 1.5);
    this.log.emit('explosion', x, y, 0.8, 0.065, source);
  }
  private scatter(x: number, y: number, power: number) {
    for (const p of this.stage.pieces.values()) {
      if (p.boss) continue;
      const v = p.body.translation(),
        dx = v.x - x / SCALE,
        dy = v.y - y / SCALE,
        len = Math.max(0.6, Math.hypot(dx, dy));
      if (len >= 11) continue;
      p.activated = true;
      this.ignite(p, 0.12 + len * 0.018);
      if (p.body === this.stage.focus || (!this.broken && p.horse)) continue;
      p.body.applyImpulse(
        {
          x: ((dx / len) * power) / (1 + len * 0.2),
          y: ((dy / len - 0.55) * power) / (1 + len * 0.2),
        },
        true,
      );
    }
  }
  private charScorch(x: number, y: number) {
    for (const p of this.stage.pieces.values())
      if (
        p.horse &&
        Math.hypot(
          p.body.translation().x * SCALE - x,
          p.body.translation().y * SCALE - y,
        ) < 190
      )
        p.charred = true;
  }
  /** True when this part goes off rather than merely being thrown around. */
  explosive(p: Piece) {
    // The Pianomancer shares its art with the ordinary confetti pianos.
    return (
      hasFuse(p.part, p.boss) &&
      (p.part !== 'piano' || this.stage.has('confetti'))
    );
  }
  /** Arms an explosive so it goes off `fuse` seconds from now. */
  ignite(p: Piece, fuse = 0.16) {
    if (!this.explosive(p) || p.detonateAt !== undefined) return;
    p.detonateAt = this.stage.elapsed + fuse;
    p.activated = true;
    p.tint = 0xff8050;
  }
  /**
   * Retires an armed piece and replaces it with a blast: the score is credited
   * once, and a possessed explosive hands control back to the offended head so
   * the camera never follows a body that has left the world.
   */
  private detonate(p: Piece) {
    const position = p.body.translation();
    const x = position.x * SCALE,
      y = position.y * SCALE;
    if (!p.scored) this.log.havoc += Math.round(60 * this.s.mod.havoc);
    p.scored = true;
    if (this.stage.focus === p.body) {
      this.stage.possess(this.stage.head);
      if (this.loose) this.loose.release();
      else this.stage.head.setTranslation(position, true);
      this.stage.head.setLinvel(p.body.linvel(), true);
    }
    this.stage.retire(p);
    this.burst(x, y, 15, p.moveBlast ? 'move' : undefined);
  }
  /** Blows up every piece whose fuse has run out on this tick. */
  detonateDue() {
    for (const p of this.stage.pieces.values())
      if (p.detonateAt !== undefined && this.stage.elapsed >= p.detonateAt)
        this.detonate(p);
  }

  /** Before the live solver, let the last bloody strand catch the head.
   * A borrowed explosive can light up even before the first breakup. */
  swingHead(dt: number, show: CrashShow, braking: boolean) {
    if ((this.s.contentVersion ?? 0) < 10) return;
    const fuse = this.stage.pieces.get(this.stage.focus.handle)?.detonateAt;
    if (fuse !== undefined && !this.broken) this.disassemble();
    if (!this.broken) return;
    this.pilingUp = braking && !show.stomp;
    this.loose ??= new LooseHead(this.stage, this.log, this.s.mod.gravity);
    this.loose.step(dt, show, fuse);
  }
  fallingCargo(a?: Piece, b?: Piece) {
    if (this.pilingUp) this.loose?.flinch(a, b);
  }
  /**
   * Cuts the rig apart for good: joints are removed, the parts are repainted as
   * a skeleton, and the landing's own breakup plays out. Only the first call
   * does anything.
   */
  disassemble() {
    if (this.broken) return;
    this.broken = true;
    const at = this.stage.focus.translation();
    this.log.gore(
      'impact',
      at.x * SCALE,
      at.y * SCALE,
      2,
      this.stage.focus.handle,
    );
    for (const piece of this.stage.pieces.values())
      if (piece.horse) piece.injury = 2;
    this.stage.clearJoints();
    const torso = this.stage.pieces.get(this.stage.torso.handle);
    if (torso) {
      this.skeletonise(torso);
      this.landingBreakup();
    }
    this.spillGuts();
    // Automatic powers have a punchline on the same beat. Keep it
    // through the breakup instead of flashing a generic caption.
    if ((this.s.contentVersion ?? 0) < 10)
      this.log.caption = 'SOME ASSEMBLY REQUIRED.';
    this.log.emit(
      'boneclatter',
      this.stage.focus.translation().x * SCALE,
      this.stage.focus.translation().y * SCALE,
      0.8,
      0.08,
    );
    if (this.stage.has('confetti')) {
      const blast = this.stage.focus.translation();
      this.burst(blast.x * SCALE, blast.y * SCALE, 12);
    }
  }
  private skeletonise(torso: Piece) {
    this.stage.reskin(
      torso,
      this.s.landing === 'haystack' ? 'cube' : 'skeletal-torso',
      108,
      75,
    );
    const head = this.stage.pieces.get(this.stage.head.handle);
    if (head) this.stage.reskin(head, 'offended-head', 72, 76);
    let legIndex = 0;
    for (const piece of this.stage.pieces.values())
      if (piece.horse && piece.part === 'straightLeg') {
        this.stage.reskin(
          piece,
          [
            'skeletal-front-leg-bent',
            'skeletal-front-leg-straight',
            'skeletal-hind-leg',
            'skeletal-hind-leg-flailing',
          ][legIndex++ % 4],
          33,
          58,
        );
      }
  }
  private archivedBreakup() {
    const { torso } = this.stage;
    const vx = torso.linvel().x;
    if (this.s.landing === 'accordion')
      torso.setLinvel({ x: Math.max(12, vx), y: -15 }, true);
    if (this.s.landing === 'mud')
      torso.setLinvel({ x: Math.max(25, vx), y: 0 }, true);
    if (this.s.landing === 'ballet') {
      torso.setAngvel(9, true);
      torso.setLinvel({ x: Math.max(4, vx), y: -8 }, true);
    }
  }
  private landingBreakup() {
    if (!this.stage.rolling) this.archivedBreakup();
    if (this.s.landing === 'mud') {
      const at = this.stage.rolling
        ? this.stage.torso.translation().x * SCALE - 65
        : 0;
      for (let i = 0; i < 5; i++)
        this.stage.spawn('jam', at + i * 45, 18, 95, 15);
    }
    if (this.s.landing === 'sheep') {
      for (let i = 0; i < 3; i++) {
        const sheep = this.stage.spawn(
          'sheep',
          this.stage.head.translation().x * SCALE + i * 45,
          -150,
          80,
          72,
        );
        sheep.body.setLinvel({ x: -5, y: 8 }, true);
      }
    }
  }
  private spillGuts() {
    const casting = (this.s.contentVersion ?? 0) >= 11 && this.s.bill?.wipeout;
    const rolling = this.stage.rolling;
    const pieces: number[] | undefined = casting || rolling ? [] : undefined;
    const origin = this.stage.focus.translation();
    const { vx, vy, stride } = spread(this.stage);
    for (let i = 0; i < 7; i++) {
      const floor = Math.min(-21, origin.y * SCALE - 33 - (i % 2) * 25);
      const p = this.stage.spawn(
        eyes[i] ?? 'jam',
        origin.x * SCALE - stride * (i - 2),
        rolling ? floor : -70,
        20 + this.rng() * 15,
        22,
      );
      pieces?.push(p.body.handle);
      p.body.setLinvel(
        { x: vx + (this.rng() - 0.5) * 12, y: vy - this.rng() * 9 },
        true,
      );
    }
    if (pieces) this.log.spill = { at: this.stage.elapsed, pieces };
  }
}
