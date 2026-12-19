import { bossContactTarget, bossDeliveries } from '../catalogue/crowd-goals';
import { GRUDGES } from '../data/grudges';
import { polkaPoints } from '../catalogue/encores/polka';
import { worldById } from '../content';
import { heckle } from './comedy/heckle';
import type { CrashShow } from '../catalogue/crash-show';
import type { CrashFrame } from '../catalogue/wreck';
import {
  BOSS_SOUNDS,
  visualSeed,
  type CarnageCue,
  type CarnageFrame,
} from '../catalogue/escalation';
import {
  METAL_PARTS,
  type Combination,
  type CombinationCue,
} from '../catalogue/combinations';
import type { GameEvent, GameState } from '../simulation';
import { pieceWithPart, SCALE, type CrashStage, type Piece } from './stage';

// About a second and a half on screen at the rolling clock's pace.
const RETORT_GAP = 2.28;

/**
 * The running comedy record of one crash: the visual cues the renderer replays,
 * the sounds the mixer plays, the caption on screen, the score, and the set of
 * one-shot beats that have already fired. Times are seconds since impact and
 * every cue is published in world pixels, so `origin` is added on the way out.
 */
export class CarnageLog {
  carnage: CarnageCue[] = [];
  trauma = 0;
  attachments: CarnageFrame['attachments'] = [];
  sketches?: CrashFrame['sketches'];
  gearCues?: readonly import('../equipment/cues').GearCue[];
  combinations: CombinationCue[] = [];
  pendingCombinations: {
    kind: Combination;
    source: Piece;
    target: Piece;
  }[] = [];
  events: GameEvent[] = [];
  private line = 'SHIT’S ABOUT TO GO DOWN.';
  private spokenAt = -1;
  private asideAt = 0;
  flash = 0;
  havoc = 0;
  bossHits = 0;
  readonly bossTarget: number;
  private bossLimit: number;
  bossHit: CrashFrame['bossHit'];
  verdictUntil = 0;
  private beats = new Set<string>();
  private lastGore = -1;
  private serial = 0;
  constructor(
    private s: GameState,
    private stage: CrashStage,
  ) {
    const { act } = worldById(s.world);
    // Automatic powers can take a beat to deliver their own punchline.
    if ((s.contentVersion ?? 0) < 8)
      this.caption = stage.has('ghostly')
        ? 'FOUR KICKS. ONE TERRIBLE IDEA.'
        : 'THREE KICKS. ONE TERRIBLE IDEA.';
    this.bossTarget = bossContactTarget(act, s.contentVersion);
    // Archived challenges still pay for every distinct body on contact.
    this.bossLimit =
      (s.contentVersion ?? 0) < 8
        ? Infinity
        : this.bossTarget - bossDeliveries(act, s.contentVersion);
  }
  private speak(text: string) {
    this.line = text;
    this.spokenAt = this.stage.elapsed;
  }
  /** Late equipment and unscored entrances leave a live verdict alone. */
  get canComment() {
    return (
      (this.s.contentVersion ?? 0) < 10 ||
      this.stage.elapsed >= this.verdictUntil
    );
  }
  get caption() {
    return this.line;
  }
  set caption(text: string) {
    if (this.canComment) this.speak(text);
  }

  /** The crew can earn a dance and the last hit on the same tick.
   * Give the local punchline one beat with the actual partner award.
   * Reading the strip never extends a gameplay or scoring deadline. */
  commentary(show?: CrashShow) {
    const hit = this.bossHit;
    if (
      !show?.antics ||
      show.stomp ||
      !hit ||
      hit.hits !== this.bossTarget ||
      this.s.jumpMiss
    )
      return this.line;
    const swing = show.polka;
    // A rider can arrive a few physics ticks before their luggage
    // lands the last hit. Never replay the old rider after the reveal.
    const dance = swing && Math.abs(swing.at - hit.at) < 0.35 ? swing : null;
    const paidAt = Math.max(hit.at, dance?.at ?? 0);
    if (this.stage.elapsed - hit.at >= 1.62 && this.spokenAt > paidAt)
      return this.line;
    const bonus = dance ? ' +' + polkaPoints(dance.chain) : '';
    return GRUDGES[this.s.world].defeat + bonus;
  }

  /** A set-piece can interrupt a heckle. Never bury a score or repeat its
   * entrance when the very same piano eventually hits the road. */
  narrate(text: string) {
    if ((this.s.contentVersion ?? 0) < 10) return this.announce(text);
    if (this.done(text)) return;
    this.mark(text);
    if (this.stage.elapsed < this.verdictUntil) return;
    this.speak(text);
    this.asideAt = this.stage.elapsed + 1.5;
  }

  /** Low-priority reactions fill the gaps between scripted payoffs. The
   * latest solver tick gets one shot. Never queue stale hits behind it. */
  heckle(show?: CrashShow) {
    if (!show?.antics || show.stomp || show.bank?.state !== 'live') return;
    const now = this.stage.elapsed;
    if (
      now < this.asideAt ||
      now < this.verdictUntil ||
      !this.done('after-arrival')
    )
      return;
    const hit = this.carnage[this.carnage.length - 1];
    if (hit?.at !== now || !hit.contact) return;
    const line = heckle(
      hit.contact.grade,
      show.antics,
      now,
      hit.seed,
      this.beats,
    );
    if (!line) return;
    this.mark(line);
    this.speak(line);
    this.asideAt = now + RETORT_GAP;
  }

  /** Aimed deliveries earn one guaranteed shield point on dispatch. Banking
   * need not wait for luggage to arrive. A later send cannot spend it twice. */
  sendToBoss(id: number | undefined) {
    if (id === undefined || this.bossLimit >= this.bossTarget) return;
    const boss = this.stage.pieces.get(id);
    if (!boss?.boss) return;
    this.bossLimit++;
    this.hitBoss(boss);
  }
  /** The HUD, defeat cue and recording share exactly one hit receipt. */
  hitBoss(boss: Piece) {
    if (this.bossHits >= this.bossLimit) return;
    this.bossHits++;
    // Replace rather than mutate so earlier snapshots keep their own hit.
    this.bossHit = {
      at: this.stage.elapsed,
      id: boss.body.handle,
      hits: this.bossHits,
    };
    if (this.bossHits >= this.bossTarget && !this.done('boss-carnage'))
      this.bossCarnage(boss);
    this.havoc += 120;
    boss.tint = 0xffa2ac;
    this.flash = 0.5;
    const at = boss.body.translation();
    this.emit('metalcrash', at.x * SCALE, at.y * SCALE, 0.7, 0.04);
    if (this.stage.elapsed >= this.verdictUntil) {
      this.caption = this.bossLine();
      this.asideAt = this.stage.elapsed + 1.5;
    }
  }
  private bossLine() {
    if ((this.s.contentVersion ?? 0) < 10)
      return `BOSS LIABILITY: ${this.bossHits} CONFIRMED INCIDENTS.`;
    if (this.bossHits === this.bossTarget) return GRUDGES[this.s.world].defeat;
    if (this.bossTarget - this.bossLimit === 2)
      return 'BOUNCE TWICE. BOTH BARRELS. ONE ARSE.';
    if (this.bossLimit < this.bossTarget)
      return 'BOUNCE TO FIRE A RIDER AT THE BOSS.';
    return 'DIRECT HIT! SEND ANOTHER.';
  }
  private bossCarnage(boss: Piece) {
    this.mark('boss-carnage');
    const p = boss.body.translation();
    const cue = this.gore(
      'boss',
      p.x * SCALE,
      p.y * SCALE,
      2,
      boss.body.handle,
    );
    cue.cutaway = true;
    this.cueSound(cue, BOSS_SOUNDS[this.s.world], 0.06);
  }
  /** True once the named one-shot beat has fired. */
  done(id: string) {
    return this.beats.has(id);
  }
  /** Records that the named one-shot beat has fired. */
  mark(id: string) {
    this.beats.add(id);
  }
  /** Hands over the queued sounds and starts a fresh batch. */
  drain() {
    const out = this.events;
    this.events = [];
    return out;
  }
  /**
   * Records a one-off equipment interaction, sourced from `source` and aimed at
   * `target`, and cues its sound. A kind already recorded is ignored, so the
   * same synergy can never score twice in one incident.
   */
  combination(kind: Combination, source = this.stage.focus, target?: Piece) {
    if (this.combinations.some((cue) => cue.kind === kind)) return;
    const p = source.translation(),
      v = source.linvel(),
      t = target?.body.translation();
    const cue: CombinationCue = {
      id: `${this.s.round}-combo-${kind}`,
      kind,
      at: this.stage.elapsed,
      x: this.stage.origin + p.x * SCALE,
      y: p.y * SCALE,
      vx: v.x * SCALE,
      vy: v.y * SCALE,
      seed: visualSeed(`${this.s.seed}:${kind}`),
      bodyId: source.handle,
      targetId: target?.body.handle,
      targetX: t && this.stage.origin + t.x * SCALE,
      targetY: t && t.y * SCALE,
    };
    this.combinations = [...this.combinations, cue];
    this.events.push({
      kind: 'synergy',
      id: cue.id,
      sound: kind,
      time: this.stage.elapsed,
      x: cue.x,
      y: cue.y,
      value: 0.9,
    });
    this.stage.stir();
  }
  /** Queues whatever synergy this contact pair earns, if any. */
  combinationContact(a: Piece, b: Piece) {
    this.zapContact(a, b);
    this.encoreContact(a, b);
  }
  private queueCombination(kind: Combination, source: Piece, target: Piece) {
    if (
      this.combinations.some((c) => c.kind === kind) ||
      this.pendingCombinations.some((c) => c.kind === kind)
    )
      return;
    this.pendingCombinations.push({ kind, source, target });
  }
  private zapContact(a: Piece, b: Piece) {
    if (!this.stage.has('eyes') || !this.stage.has('magnet')) return;
    const eye = pieceWithPart(a, b, 'eye');
    const metal = eye === a ? b : a;
    if (eye && METAL_PARTS.has(metal.part))
      this.queueCombination('retina-zap', eye, metal);
  }
  private encoreContact(a: Piece, b: Piece) {
    if (!this.stage.has('piano') || !this.stage.has('ghostly')) return;
    const piano = pieceWithPart(a, b, 'piano');
    const horse = piano === a ? b : a;
    if (piano && horse.horse)
      this.queueCombination('haunted-encore', piano, horse);
  }
  /**
   * Runs `action` once, the first tick at or after `at` seconds on the crash
   * clock. Later ticks and repeat ids do nothing.
   */
  beat(id: string, at: number, action: () => void) {
    if (this.stage.elapsed < at || this.beats.has(id)) return;
    this.beats.add(id);
    action();
  }
  /**
   * Queues a sound at a world pixel position, defaulting to the followed body.
   * `value` scales loudness 0-1 and `freeze` is the hit-stop it buys, in
   * seconds.
   */
  emit(
    sound: string,
    x = this.stage.focus.translation().x * SCALE,
    y = this.stage.focus.translation().y * SCALE,
    value = 1,
    freeze = 0,
  ) {
    this.events.push({
      kind: 'crunch',
      sound,
      id: `${this.s.round}-wreck-${this.serial++}`,
      time: this.stage.elapsed,
      x: this.stage.origin + x,
      y,
      value,
      freeze,
    });
  }
  /**
   * Records a visual cue at a world pixel position for the renderer to replay,
   * returning it so the caller can attach a sound or amend it. The oldest
   * decorative cue is dropped once eighty are held.
   */
  gore(
    kind: CarnageCue['kind'],
    x: number,
    y: number,
    power: number,
    bodyId?: number,
    propId?: number,
  ): CarnageCue {
    const id = `${this.s.round}-carnage-${this.serial++}`;
    const cue: CarnageCue = {
      id,
      kind,
      at: this.stage.elapsed,
      x: this.stage.origin + x,
      y,
      seed: visualSeed(`${this.s.seed}:${id}`),
      power,
      bodyId,
      propId,
      world: this.s.world,
    };
    // Only the new cue can change during this tick (e.g. a piano's body id).
    // Published poses share the previous list, including during eviction.
    this.carnage = [...this.carnage, cue];
    // Significant scenes remain; only the oldest decorative contact is retired.
    if (this.carnage.length > 80) {
      const index = this.carnage.findIndex((c) =>
        ['impact', 'ignite', 'confetti', 'release', 'grab'].includes(c.kind),
      );
      if (index >= 0) this.carnage.splice(index, 1);
    }
    return cue;
  }
  /** Plays `sound` at a recorded cue and staples a copy of it to the event. */
  cueSound(cue: CarnageCue, sound: string, freeze = 0) {
    this.emit(
      sound,
      cue.x - this.stage.origin,
      cue.y,
      Math.min(0.9, cue.power),
      freeze,
    );
    this.events[this.events.length - 1].carnage = { ...cue };
  }
  /**
   * Adds an injury stage and a wet cue when a character part is hit at more
   * than 2.5 m/s, at most once every 0.16 s so a pile-up stays readable.
   */
  contactGore(piece: Piece, force: number) {
    if (
      !piece.horse ||
      force < 2.5 ||
      this.stage.elapsed - this.lastGore < 0.16
    )
      return;
    this.lastGore = this.stage.elapsed;
    piece.injury = Math.min(3, (piece.injury ?? 0) + 1);
    const p = piece.body.translation();
    const cue = this.gore(
      'impact',
      p.x * SCALE,
      p.y * SCALE,
      Math.min(2.2, force / 8),
      piece.body.handle,
    );
    this.cueSound(cue, force > 12 ? 'blood-bag' : 'bone-pop');
  }
  /** Only the supported strike of the actual boot can flatten the whole
   * pile. Keep the same one wallop, stun and score as any other finish. */
  wallop(x: number, y: number, energy: number) {
    if ((this.s.contentVersion ?? 0) >= 10) {
      const body = this.stage.focus;
      const cue = this.gore('impact', x, y, 2.1 + 0.45 * energy, body.handle);
      cue.contact = {
        grade: 3,
        nx: 0,
        ny: 1,
        speed: 30 + 12 * energy,
        slide: 0,
        boot: true,
      };
    }
    this.emit('wallop', x, y, 0.95, 0.07);
  }
  /** Puts a verdict on screen and holds it against overwrites for 1.4 s. */
  announce(text: string) {
    this.speak(text);
    this.verdictUntil = this.stage.elapsed + 1.4;
    this.asideAt = this.stage.elapsed + RETORT_GAP;
  }
}
