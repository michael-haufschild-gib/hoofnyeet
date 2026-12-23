import type RAPIER from '@dimforge/rapier2d-compat';
import type { Avalanche } from './encores/avalanche';
import type { Catastrophe } from '../catalogue/catastrophes';
import type { GameState } from '../simulation';
import type { AftermathDirector } from './aftermath';
import type { Demolition } from './demolition';
import type { GrabDirector } from './grab';
import type { HazardDirector } from './hazards';
import { ContactPass } from './contact-load';
import type { CarnageLog } from './log';
import { SCALE, type CrashStage, type Piece } from './stage';

/**
 * Contact speed in metres per second: the larger of the speed recorded just
 * before the solver ran and the speed it left behind, so a body stopped dead by
 * the impact is still scored on how hard it arrived.
 */
function speedOf(p: Piece) {
  const v = p.body.linvel();
  return Math.max(p.impactSpeed, Math.hypot(v.x, v.y));
}

/** Impact sound per debris part; anything unlisted clatters as wood. */
const DEBRIS_SOUNDS: Record<string, string> = {
  cabinet: 'metalcrash',
  drum: 'boing',
  pastry: 'squish',
  cheese: 'splat',
  swimring: 'water',
  piano: 'piano',
  helmet: 'metalcrash',
  officeGoose: 'stamp',
  goose: 'goose',
  sheep: 'sheep',
  ufo: 'ufo',
  ghost: 'ghost',
  donut: 'teethchomp',
  jaws: 'teethchomp',
  baler: 'baler',
  rescue: 'honk',
  jam: 'splat',
  pearl: 'water',
  stopper: 'boing',
  pudding: 'squish',
  butter: 'splat',
  fossil: 'boneclatter',
  truffle: 'squish',
  bell: 'metalcrash',
  rose: 'bouquet-chomp',
  germ: 'blood-bag',
  pill: 'vacuum-pack',
  cog: 'metalcrash',
  alarm: 'tooth-plink',
  flytrap: 'boing',
  squeezer: 'wringer',
  band: 'tooth-plink',
  tiers: 'splat',
  bloodbag: 'blood-bag',
  aorta: 'meat-slap',
  record: 'shave',
  mic: 'metalcrash',
  bootegg: 'bone-pop',
  spur: 'metalcrash',
  turd: 'squish',
  corn: 'boing',
};

/** Names the crunch a scored piece of scenery makes when it is written off. */
function debrisSound(part: string) {
  return ['bone', 'skeleton', 'bonepile'].includes(part)
    ? 'boneclatter'
    : (DEBRIS_SOUNDS[part] ?? 'woodbreak');
}

/**
 * Turns one Rapier contact into consequences: gore, ignition, scored debris,
 * boss damage, the machine grab and the caption. Contacts below 1.5 m/s or
 * between two bodies nothing has woken yet are ignored, and `contactBreak`
 * records that the rig has to come apart once the contact pass is over.
 */
export class CollisionRouter {
  contactBreak = false;
  private load?: ContactPass;
  private bossPairs = new Set<string>();
  constructor(
    private s: GameState,
    private stage: CrashStage,
    private log: CarnageLog,
    private demolition: Demolition,
    private after: AftermathDirector,
    private hazards: HazardDirector,
    private grabs: GrabDirector,
  ) {
    if ((s.contentVersion ?? 0) >= 10)
      this.load = new ContactPass(stage, Math.max(0, s.vy) / SCALE);
  }
  private markImpactSpeeds() {
    for (const p of this.stage.pieces.values()) {
      const velocity = p.body.linvel(p.arrival);
      p.arrival = velocity;
      p.impactSpeed = Math.hypot(velocity.x, velocity.y);
      if (p.detonateAt !== undefined)
        p.tint = Math.floor(this.stage.elapsed * 24) % 2 ? 0xff7050 : 0xfff0a0;
    }
  }
  /** Capture pre-impact speeds and drain both queues before any prop can retire. */
  solve(
    spec: Catastrophe,
    queue: RAPIER.EventQueue,
    colliders: ReadonlyMap<number, Piece>,
    avalanche?: Avalanche,
  ) {
    this.markImpactSpeeds();
    this.stage.world.step(queue);
    queue.drainCollisionEvents((a, b, started) => {
      if (!started) return;
      const pa = colliders.get(a),
        pb = colliders.get(b);
      this.load?.observe(pa, pb);
      avalanche?.contact(pa, pb);
      this.contact(spec, pa, pb);
    });
    this.load?.flush(this.log);
    queue.drainContactForceEvents((event) => {
      this.forces(
        colliders.get(event.collider1()),
        colliders.get(event.collider2()),
      );
    });
  }

  /**
   * Routes one started Rapier contact. Either side may be missing when a body
   * struck the ground rather than another piece.
   */
  contact(spec: Catastrophe, pa: Piece | undefined, pb: Piece | undefined) {
    if (!pa || !pb) {
      this.singleContact(pa ?? pb);
      return;
    }
    this.after.contact(pa, pb);
    if (!this.load) {
      const impact = Math.max(speedOf(pa), speedOf(pb));
      this.log.contactGore(pa, impact);
      this.log.contactGore(pb, impact);
    }
    this.machineGrab(spec, pa, pb);
    this.after.helmetGag(pa, pb);
    if (!pa.activated && !pb.activated) return;
    // The departing helmet can change the ghost's velocity on contact.
    const speed = Math.max(speedOf(pa), speedOf(pb));
    if (speed < 1.5) return;
    this.log.combinationContact(pa, pb);
    this.breakOnContact(pa, pb, speed);
    this.spreadContact(spec, pa, pb);
    this.scoreDebris(pa, pb);
    this.bossHit(pa, pb);
  }
  /** After both event queues drain, apply the combinations in impact
   * order. A haunted piano can still spend the controller's free kick. */
  resolveCombinations(encore: () => void) {
    if (!this.log.pendingCombinations.length) return;
    for (const combo of this.log.pendingCombinations) {
      this.log.combination(combo.kind, combo.source.body, combo.target);
      if (combo.kind === 'retina-zap') this.stage.propel(9, 8, 20);
      if (combo.kind === 'haunted-encore') {
        encore();
        this.log.verdictUntil = Math.max(
          this.log.verdictUntil,
          this.stage.elapsed + 1.5,
        );
      }
    }
    this.log.pendingCombinations = [];
  }
  private singleContact(piece: Piece | undefined) {
    if (!piece) return;
    const speed = speedOf(piece);
    if (piece.activated && speed > 1.5) this.demolition.ignite(piece);
    if (!this.load) this.log.contactGore(piece, speed);
  }
  private machineGrab(spec: Catastrophe, pa: Piece, pb: Piece) {
    const machine = this.hazards.find(pa, pb);
    if (
      machine &&
      (pa.body === this.stage.focus || pb.body === this.stage.focus) &&
      ['press', 'chomp', 'roller', 'shredder'].includes(spec.mechanism) &&
      this.stage.elapsed < 3
    )
      this.grabs.offer(machine);
  }
  private breakOnContact(pa: Piece, pb: Piece, speed: number) {
    if (
      this.demolition.broken ||
      this.stage.elapsed <= 0.1 ||
      pa.horse === pb.horse
    )
      return;
    if (speed > 4) this.contactBreak = true;
  }
  private spreadContact(spec: Catastrophe, pa: Piece, pb: Piece) {
    if (
      !this.load &&
      this.stage.elapsed >= this.log.verdictUntil &&
      this.hazards.holds(pa, pb)
    )
      this.log.caption = spec.punchline;
    if (pa.activated && !pb.boss) pb.activated = true;
    if (pb.activated && !pa.boss) pa.activated = true;
    this.demolition.ignite(pa);
    this.demolition.ignite(pb);
  }
  private scoreDebris(pa: Piece, pb: Piece) {
    for (const p of [pa, pb]) {
      if (p.horse || p.boss || p.scored) continue;
      p.scored = true;
      this.log.havoc += Math.round(60 * this.s.mod.havoc);
      if (this.demolition.explosive(p)) continue;
      const at = p.body.translation();
      this.log.emit(debrisSound(p.part), at.x * SCALE, at.y * SCALE, 0.5);
    }
  }
  private bossHit(pa: Piece, pb: Piece) {
    const boss = pa.boss ? pa : pb.boss ? pb : null;
    const other = pa.boss ? pb : pa;
    if (!boss) return;
    const key = String(other.body.handle);
    if (this.bossPairs.has(key)) return;
    this.bossPairs.add(key);
    this.log.hitBoss(boss);
  }
  /** Lights an explosive that took a hard shove without a fresh contact. */
  forces(a: Piece | undefined, b: Piece | undefined) {
    if (
      !(a?.activated || b?.activated) ||
      Math.max(a ? speedOf(a) : 0, b ? speedOf(b) : 0) < 1.5
    )
      return;
    if (a) this.demolition.ignite(a);
    if (b) this.demolition.ignite(b);
  }
}
