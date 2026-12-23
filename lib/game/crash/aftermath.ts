import { RoadDirector } from './road/director';
import RAPIER from '@dimforge/rapier2d-compat';
import { artFoot, fitArt, GROUND_Y } from '../art/geometry';
import { Clothesline } from './comedy/clothesline';
import { advanceFinale } from './finale';
import { AFTERMATHS } from '../catalogue/landing-timeline';
import type { CrashShow } from '../catalogue/crash-show';
import type { GameState, LandingId } from '../simulation';
import type { CarnageLog } from './log';
import type { PropDrops } from './props';
import { pieceWithPart, SCALE, type CrashStage, type Piece } from './stage';

type AftermathScript = (typeof AFTERMATHS)[LandingId];

/** Splits a contact pair into the scripted aftermath prop and what it struck. */
function afterRolePair(a: Piece, b: Piece) {
  const prop = a.afterRole ? a : b.afterRole ? b : null;
  return { prop, other: prop === a ? b : a };
}

/**
 * The scripted show that plays out after the wreck stops being funny on its
 * own: a warning at 3.8 s, the landing's set piece at 4.2 s, the punchline at
 * 7.4 s (6.4 s for a dignified exit), and the five escalation cues that carry
 * the incident to its verdict.
 */
export class AftermathDirector {
  readonly road?: RoadDirector;
  private readonly quick: boolean;
  private anchor = 0;
  private entryY = 0;
  private laundry?: Clothesline;
  private helmetPunchline = false;
  constructor(
    private s: GameState,
    private stage: CrashStage,
    private log: CarnageLog,
    private props: PropDrops,
    quick = false,
  ) {
    this.quick = quick;
    if (stage.rolling && !s.failed) this.road = new RoadDirector(s, stage, log);
  }
  /** World x, in pixels, the landing's set piece was anchored to. */
  get anchorX() {
    return this.laundry?.snapped ? undefined : this.anchor;
  }
  /** No rescue impulse counts as a player's move or skips the truck. */
  clearLine() {
    if ((this.s.contentVersion ?? 0) >= 10 && this.laundry?.giveWay())
      this.log.emit('woodbreak', this.anchor, -110, 0.74, 0.035);
  }
  /** Plays whichever landing beats this tick of `dt` seconds has reached. */
  update(dt: number, show?: CrashShow) {
    // An early boot owns its target. Don't queue the piano or hand the
    // camera to the departed soul in the middle of that strike.
    if (show?.antics && show.stomp) return;
    if (this.laundry?.taut) this.clearLine();
    const id = this.s.landing,
      script = AFTERMATHS[id];
    this.warning(id, script);
    this.log.beat('after-arrival', 4.2, () => {
      this.landingArrival(id, script);
    });
    this.tractorBeam(id, dt);
    this.log.beat('after-surprise', id === 'dignified' ? 6.4 : 7.4, () => {
      this.landingSurprise(id, script);
    });
    if (id === 'dignified')
      this.log.beat('helmet-arrival', 7.7, () => {
        this.helmetArrival();
      });
    advanceFinale(this.s, this.stage, this.log, this.props, this.quick);
  }
  // Leave a second to read the setup. The warning bell and equipment
  // still land on their original beats. Only the judges can award tens.
  private warning(id: LandingId, script: AftermathScript) {
    if (this.road && id === 'mud') return;
    const current = (this.s.contentVersion ?? 0) >= 10;
    this.log.beat('after-line', current ? 2.7 : 3.8, () => {
      this.log.narrate(
        current && id === 'ballet'
          ? 'BREAK A LEG. FUCK IT, ALL FOUR.'
          : script.warning,
      );
    });
    this.log.beat('after-warning', 3.8, () => {
      this.log.emit('warning', undefined, undefined, 0.3);
    });
  }
  private landingArrival(id: LandingId, script: AftermathScript) {
    this.anchor = this.stage.focus.translation().x * SCALE;
    const hero = this.stage.pieces.get(this.stage.focus.handle)!;
    if (!this.road || id !== 'mud') this.log.narrate(script.arrival);
    switch (id) {
      case 'haystack':
        this.stage.reskin(hero, 'cube', 105, 75);
        this.props.appendage(hero.body, 'straightLeg', -24, 38, 15, 30);
        this.props.appendage(hero.body, 'straightLeg', 24, 38, 15, 30);
        if (!this.stage.rolling)
          hero.body.setLinvel(
            { x: Math.max(13, hero.body.linvel().x), y: -2 },
            true,
          );
        break;
      case 'mud':
        if (!this.road) this.props.rescue();
        break;
      case 'accordion': {
        this.entryY = hero.body.translation().y * SCALE - 500;
        const p = this.stage.spawn(
          'ufo',
          this.anchor,
          Math.min(-780, hero.body.translation().y * SCALE - 500),
          180,
          140,
        );
        p.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
        this.props.prop = p;
        this.log.emit('ufo');
        break;
      }
      case 'cartwheel':
        this.props.fallingPunchline('piano', 175, 175, 'first');
        break;
      case 'fence':
        this.laundry = new Clothesline(
          this.stage,
          this.anchor,
          (this.s.contentVersion ?? 0) >= 10,
        );
        this.log.emit('woodbreak');
        break;
      case 'sheep': {
        const size = fitArt('sheep', 170, 150);
        const sheep = this.stage.spawn(
          'sheep',
          this.anchor + 170,
          GROUND_Y - artFoot('sheep', size.w, size.h),
          size.w,
          size.h,
        );
        sheep.body.setLinvel({ x: -5, y: 0 }, true);
        this.props.prop = sheep;
        this.log.emit('sheep');
        break;
      }
      case 'ballet':
        this.balletArrival();
        break;
      case 'dignified':
        this.props.appendage(this.stage.head, 'crown', 0, -47, 44, 32, true);
        this.log.emit('fanfare');
        break;
    }
  }
  private balletArrival() {
    const head = this.stage.head.translation(),
      focus = this.stage.focus.translation();
    // A nearby head can take the bow; a distant head is an independent
    // performer, never a forced camera/control jump back to the wreck.
    if (Math.hypot(head.x - focus.x, head.y - focus.y) * SCALE < 140)
      this.stage.possess(this.stage.head);
    if (!this.stage.rolling) {
      this.stage.head.setLinvel(
        { x: Math.max(3, this.stage.head.linvel().x), y: -7 },
        true,
      );
      this.stage.head.setAngvel(0.4, true);
    }
    this.props.appendage(this.stage.head, 'crown', 0, -47, 44, 32, true);
    this.log.emit('fanfare');
  }
  private tractorBeam(id: LandingId, dt: number) {
    if (
      id !== 'accordion' ||
      !this.props.prop ||
      this.stage.elapsed < 4.2 ||
      this.stage.elapsed >= 7.4
    )
      return;
    const entryAge = this.stage.elapsed - 4.2;
    if (entryAge < 0.9) this.accordionEntry(this.props.prop, entryAge);
    this.accordionPull(this.props.prop.body.translation(), dt);
  }
  private accordionEntry(prop: Piece, entryAge: number) {
    const progress = Math.min(1, entryAge / 0.85);
    const start = Math.min(-780, this.entryY);
    const target = Math.min(-250, this.entryY + 360);
    prop.body.setNextKinematicTranslation({
      x: this.anchor / SCALE,
      y:
        (start + (target - start) * progress * progress * (3 - 2 * progress)) /
        SCALE,
    });
  }
  private accordionPull(center: { x: number; y: number }, dt: number) {
    for (const piece of this.stage.pieces.values())
      if (this.pulled(piece)) this.pullInto(piece, center, dt);
  }
  private pulled(piece: Piece) {
    return (
      piece.horse &&
      (piece.body !== this.stage.focus ||
        (this.stage.elapsed >= this.stage.boostUntil &&
          piece.body.linvel().x < 4))
    );
  }
  private pullInto(piece: Piece, center: { x: number; y: number }, dt: number) {
    const p = piece.body.translation(),
      v = piece.body.linvel();
    if (Math.abs(p.x - center.x) > 13) return;
    const force = (n: number) =>
      Math.max(-28, Math.min(28, n)) * piece.body.mass() * dt;
    piece.body.applyImpulse(
      {
        x: force((center.x - p.x) * 5 - v.x * 2),
        y: force((center.y + 2 - p.y) * 6 - v.y * 3 - 11 * this.s.mod.gravity),
      },
      true,
    );
  }
  private landingSurprise(id: LandingId, script: AftermathScript) {
    switch (id) {
      case 'haystack':
        this.props.fallingPunchline('baler', 180, 190, 'surprise');
        break;
      case 'mud':
        this.props.fallingPunchline('cabinet', 125, 150, 'surprise');
        break;
      case 'accordion':
        this.props.prop!.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
        this.props.prop!.body.setLinvel({ x: 0, y: 9 }, true);
        this.log.narrate(script.verdict);
        this.log.emit('metalcrash');
        break;
      case 'cartwheel':
        this.props.fallingPunchline('piano', 95, 100, 'surprise');
        break;
      case 'fence':
        this.laundry?.unpeg();
        if (!this.road) this.props.rescue();
        this.log.narrate(script.verdict);
        break;
      case 'sheep':
        if (this.props.prop)
          this.props.appendage(
            this.props.prop.body,
            'helmet',
            this.props.prop.w * 0.21,
            -this.props.prop.h * 0.36,
            64,
            45,
            true,
          );
        this.log.narrate(script.verdict);
        this.log.emit('crowd');
        break;
      case 'ballet':
        this.props.fallingPunchline('glove', 170, 170, 'surprise');
        break;
      case 'dignified': {
        const pos = this.stage.focus.translation();
        const ghost = this.stage.spawn(
          'ghost-head',
          pos.x * SCALE,
          pos.y * SCALE,
          90,
          115,
          true,
        );
        ghost.body.setLinvel(
          { x: Math.max(1, this.stage.focus.linvel().x), y: -9 },
          true,
        );
        // The soul rises on a lighter arc, even if the helmet misses.
        ghost.body.setGravityScale(this.stage.rolling ? 0.52 : -0.1, true);
        this.stage.possess(ghost.body);
        this.props.prop = ghost;
        this.log.narrate(script.arrival);
        this.log.emit('ghost');
        break;
      }
    }
  }
  private helmetArrival() {
    // The soul gets one floaty arc. Restore its weight once the
    // helmet comes for it, even if the player dodges the helmet.
    const { focus } = this.stage;
    if (this.stage.rolling && focus.gravityScale() < 1)
      focus.setGravityScale(1, true);
    const pos = focus.translation();
    const helmet = this.stage.spawn(
      'helmet',
      pos.x * SCALE,
      Math.min(-650, pos.y * SCALE - 650),
      70,
      65,
    );
    helmet.body.setLinvel({ x: 0, y: 25 }, true);
    this.props.prop = helmet;
    this.log.narrate('YOUR HELMET WOULD LIKE A WORD.');
  }
  /** Delivers the verdict when a scripted prop finally hits something awake. */
  contact(a: Piece, b: Piece) {
    if ((this.s.contentVersion ?? 0) >= 10) this.laundry?.snag(a, b);
    const { prop, other } = afterRolePair(a, b);
    if (!prop || !other.activated) return;
    const key = `after-contact-${prop.afterRole}`;
    if (this.log.done(key)) return;
    this.log.mark(key);
    const script = AFTERMATHS[this.s.landing];
    this.log.narrate(
      prop.afterRole === 'first' ? script.arrival : script.verdict,
    );
    if (!this.stage.rolling && prop.afterRole === 'vehicle' && other.horse)
      other.body.setLinvel({ x: 24, y: -8 }, true);
    if (this.s.landing === 'haystack' && other.horse)
      this.stage.reskin(
        other,
        'cube',
        Math.max(35, other.w),
        Math.max(35, other.h),
      );
    this.log.emit(
      script.sound,
      prop.body.translation().x * SCALE,
      prop.body.translation().y * SCALE,
      0.8,
      0.065,
    );
  }
  /** The dignified exit's last word: the helmet catches up with the ghost. */
  helmetGag(pa: Piece, pb: Piece) {
    const ghost = pieceWithPart(pa, pb, 'ghost-head');
    const helmet = pieceWithPart(pa, pb, 'helmet');
    if (!ghost || !helmet || this.helmetPunchline || this.stage.elapsed <= 7.7)
      return;
    this.helmetPunchline = true;
    ghost.body.setGravityScale(1.4, true);
    ghost.body.setLinvel({ x: 4, y: 17 }, true);
    // Stray ghosts can also collide with spare helmets. Only the soul
    // driving the wreck gets the return-to-sender punchline.
    if ((this.s.contentVersion ?? 0) < 10 || ghost.body === this.stage.focus)
      this.log.narrate(AFTERMATHS.dignified.verdict);
    this.log.emit(
      'metalcrash',
      ghost.body.translation().x * SCALE,
      ghost.body.translation().y * SCALE,
      0.85,
      0.1,
    );
  }
}
