import { signature } from '../equipment/second';
import { ActLayer } from '../effects/act-layer';
import { RollDial } from './roll-dial';
import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import {
  arrivingFriend,
  CREW,
  type FlightCrew,
  type Recruitment,
} from '../catalogue/crew';
import { targetQueen } from './rally';
import { Tribunal } from './tribunal';
import { Skipper } from './skipper';
import { PHYSICS, type GameState } from '../simulation';
import {
  INK,
  StarPop,
  inkTitle,
  sticker,
  colorStreak,
  bubbleRing,
} from './ink';
import {
  centreShot,
  deliberate,
  openBoarding,
  carriesGuest,
  duetCue,
  hornDelay,
  pickupTime,
} from './flight';
import { flightTarget, formation, wingPose, type ArcadeShot } from './staging';

function pickupName(receipt: Recruitment) {
  if (receipt.stampede) return 'STAMPEDE!';
  if (receipt.honked) return 'DUET!';
  if (receipt.perfect) return 'PERFECT!';
  return CREW[receipt.friend].name.toUpperCase() + '!';
}

function rider() {
  const sprite = new Sprite({ texture: Texture.EMPTY, anchor: 0.5 });
  return sprite;
}

/**
 * The parade sits between the sky and the horse. The target and all its ink
 * are in logical pixels so individual eyes and the cue survive a zoomed-out
 * jetstream shot on a small phone.
 */
export class Parade {
  readonly wake = new ActLayer({ label: 'riding-shotgun' });
  readonly front = new ActLayer({ label: 'incoming-friend' });
  readonly bubble = new Container();
  readonly dial = new RollDial();
  action?: 'primary' | 'secondary';
  readonly cue = inkTitle('ROLL!', 28);
  private readonly riders = Array.from({ length: 6 }, (_, index) => ({
    index,
    sprite: rider(),
    prop: rider(),
  }));
  private readonly frame = bubbleRing();
  private readonly circle = new Graphics()
    .circle(0, 0, 59)
    .stroke({ color: 0xffffff, width: 3, alpha: 0.85 });
  private readonly guest = rider();
  private readonly ribbon = colorStreak();
  private readonly reward = inkTitle('', 36);
  private readonly pop = new StarPop();
  private readonly note = inkTitle('HONK!', 23);
  private readonly art: Record<string, Texture>;
  private readonly skipper = new Skipper();
  private tribunal?: Tribunal;
  constructor(art: Record<string, Texture>) {
    this.art = art;
    this.wake.addChild(this.ribbon);
    for (const { prop } of this.riders) this.wake.addChild(prop);
    for (const { sprite } of this.riders) this.wake.addChild(sprite);
    this.bubble.addChild(this.circle, this.frame, this.guest, this.dial);
    this.front.addChild(
      this.skipper.view,
      this.pop.view,
      this.reward,
      this.note,
      this.bubble,
      this.cue,
    );
    this.reset();
  }

  private invitation(s: GameState, until: number) {
    const move = signature(s);
    if (move) return move.air + '!';
    const invite = s.crew?.witness && !s.crew.witness.verdict;
    return invite && centreShot(s, until) ? 'EYE ROLL!' : 'ROLL!';
  }

  private targetLabel(s: GameState, until: number, open: boolean) {
    if (!open) return 'GET READY';
    if (!s.flipActive && !carriesGuest(s, until))
      return this.invitation(s, until);
    if (!carriesGuest(s, until)) return '';
    // A premature HONK would throw towards a different judge.
    if (targetQueen(s)) return 'GOT IT!';
    const cue = duetCue(s, until, hornDelay(s));
    if (cue === 'now') return 'HONK!';
    if (cue === 'soon') return 'DUET…';
    return 'GOT IT!';
  }

  private poseGuest(
    t: ReturnType<typeof flightTarget>,
    crew: FlightCrew,
    onTarget: boolean,
    reduced: boolean,
  ) {
    const friend = arrivingFriend(crew);
    this.bubble.alpha = t.alpha;
    this.bubble.position.set(t.x, t.y);
    this.bubble.scale.set(t.size / 100);
    this.guest.texture = this.art[friend] ?? Texture.EMPTY;
    this.guest.rotation = t.angle;
    this.guest.setSize(94, 94);
    this.guest.scale.x = -Math.abs(this.guest.scale.x);
    const frameColor = t.open ? INK.lime : INK.cream;
    const cueColor = onTarget ? INK.lemon : frameColor;
    this.frame.tint = frameColor;
    this.circle.tint = t.open ? cueColor : CREW[friend].color;
    this.circle.scale.set(reduced ? 1 : 1 + 0.55 * (1 - t.progress));
    return cueColor;
  }

  private touchAction(s: GameState, until: number) {
    if (targetQueen(s)) return 'secondary';
    return duetCue(s, until, hornDelay(s)) === 'now' ? 'primary' : 'secondary';
  }

  // Both layers use screen pixels. Dive behind the rig for contact without
  // moving the tappable centre or hiding the guest during its approach.
  private board(behind: boolean) {
    if (behind) {
      if (this.bubble.parent !== this.wake) this.wake.addChild(this.bubble);
    } else if (this.bubble.parent !== this.front) {
      this.front.addChildAt(this.bubble, this.front.getChildIndex(this.cue));
    }
  }

  private target(
    shot: ArcadeShot,
    s: GameState,
    crew: FlightCrew,
    reduced: boolean,
  ) {
    const until = pickupTime(s);
    const open = openBoarding(s);
    const t = flightTarget(
      this.tribunal?.approach(shot) ?? shot,
      s.phaseTime,
      until,
      PHYSICS.flipTime * s.mod.flip,
      reduced,
      open,
    );
    this.bubble.visible = t.visible;
    this.dial.visible = t.visible && !open && deliberate(s) && !s.flipActive;
    this.action = open && t.visible ? this.touchAction(s, until) : undefined;
    this.circle.visible = !this.dial.visible;
    if (this.dial.visible) this.dial.draw(until, PHYSICS.flipTime * s.mod.flip);
    this.cue.visible = false;
    if (!t.visible) return false;
    this.board(t.boarding);
    const onTarget = t.open && centreShot(s, until);
    const color = this.poseGuest(t, crew, onTarget, reduced);
    if (!shot.live)
      this.targetWords(shot, s, t, crew.gate, until, color, reduced);
    return t.boarding;
  }

  private targetWords(
    shot: ArcadeShot,
    s: GameState,
    t: ReturnType<typeof flightTarget>,
    gate: number,
    until: number,
    color: number,
    reduced: boolean,
  ) {
    if (!t.open && (gate > 0 || s.phaseTime < 0.18)) return;
    const label = this.targetLabel(s, until, t.open);
    if (!label) return;
    this.cue.text = label;
    this.cue.tint = label === 'HONK!' ? INK.lime : color;
    this.cue.alpha = t.alpha;
    const pulse = reduced ? 1 : 1 + Math.sin(t.progress * Math.PI) * 0.12;
    sticker(
      this.cue,
      shot,
      t.x,
      t.y,
      t.size * (this.dial.visible ? 0.78 : 0.61),
      Math.min(1.28, t.size / 86 + 0.12) * pulse,
    );
  }

  private juggle(
    prop: Sprite,
    p: ReturnType<typeof wingPose>,
    density: number,
  ) {
    prop.visible = density >= 0.55 && p.propSize >= 5;
    if (!prop.visible) return;
    prop.texture = this.art[p.prop] ?? Texture.EMPTY;
    prop.position.set(p.propX, p.propY);
    prop.setSize(p.propSize, p.propSize);
    prop.rotation = p.propAngle;
    prop.alpha = p.alpha;
  }

  private queue(
    shot: ArcadeShot,
    s: GameState,
    crew: FlightCrew,
    reduced: boolean,
    density: number,
  ) {
    const time = s.phaseTime;
    this.ribbon.visible = crew.streak >= 3;
    if (this.ribbon.visible) {
      this.ribbon.position.set(shot.x, shot.y);
      this.ribbon.alpha = 0.55;
      this.ribbon.scale.set(
        Math.max(0.4, shot.x / 550),
        Math.max(0.6, shot.subjectZoom ?? shot.zoom),
      );
      this.ribbon.rotation = reduced ? 0 : Math.sin(time * 7) * 0.035;
    }
    const group = formation(shot, reduced, s);
    for (const { index, sprite, prop } of this.riders) {
      const seat = crew.team[index];
      sprite.visible = !!seat;
      if (!seat) {
        prop.visible = false;
        continue;
      }
      const p = wingPose(shot, index, seat.at, time, reduced, group);
      sprite.texture = this.art[seat.friend] ?? Texture.EMPTY;
      sprite.position.set(p.x, p.y);
      sprite.setSize(p.width, p.height);
      sprite.rotation = p.angle;
      sprite.alpha = p.alpha;
      this.juggle(prop, p, density);
    }
  }

  private catch(
    shot: ArcadeShot,
    s: GameState,
    crew: FlightCrew,
    reduced: boolean,
    density: number,
  ) {
    const receipt = crew.last;
    this.pop.view.visible = this.reward.visible = false;
    const early = crew.early;
    if (
      !shot.live &&
      early &&
      s.phaseTime >= early.at &&
      s.phaseTime < early.at + 0.52
    ) {
      const lane = this.skipper.lettering(shot);
      this.reward.alpha = Math.min(1, (early.at + 0.52 - s.phaseTime) * 8);
      this.reward.rotation = 0;
      this.reward.text = 'TOO EARLY!';
      this.reward.tint = INK.rose;
      sticker(
        this.reward,
        shot,
        lane.x,
        shot.y,
        lane.reach,
        Math.min(lane.width / this.reward.bounds.width, lane.scale),
      );
      return;
    }
    if (!receipt?.points) return;
    const age = s.phaseTime - receipt.at;
    if (age < 0 || age > 0.82) return;
    if (!reduced) this.pop.draw(shot, age, 0.76, receipt.stampede, density);
    if (shot.live) return;
    this.catchLabel(shot, receipt, age, reduced);
  }

  private catchLabel(
    shot: ArcadeShot,
    receipt: NonNullable<FlightCrew['last']>,
    age: number,
    reduced: boolean,
  ) {
    this.reward.text = pickupName(receipt) + ' +' + receipt.points;
    this.reward.tint =
      receipt.stampede || receipt.perfect ? INK.lemon : INK.cream;
    this.reward.rotation = reduced ? 0 : -0.052;
    const squash = reduced
      ? 1
      : 1 + Math.sin(Math.min(1, age * 4) * Math.PI) * 0.16;
    const lane = this.skipper.lettering(shot);
    const fit = lane.width / this.reward.bounds.width;
    this.reward.alpha = Math.min(1, (0.82 - age) * 4.5);
    sticker(
      this.reward,
      shot,
      lane.x,
      shot.y,
      lane.reach + (reduced ? 0 : age * 10),
      Math.min(fit, lane.scale * squash),
    );
  }

  private horn(shot: ArcadeShot, age: number, reduced: boolean) {
    this.note.visible =
      age >= 0 && age < 0.45 && !this.reward.visible && !this.cue.visible;
    if (!this.note.visible) return;
    this.note.alpha = Math.min(1, (0.45 - age) * 5);
    this.note.rotation = reduced ? 0 : -0.16;
    this.note.tint = INK.lemon;
    const lane = this.skipper.lettering(shot);
    sticker(
      this.note,
      shot,
      lane.x,
      shot.y,
      lane.reach + (reduced ? 0 : age * 28),
      Math.min(1.06, shot.w / 448),
    );
  }

  /** Reconstruct a complete shot, even on the first visible replay frame. */
  draw(shot: ArcadeShot, s: GameState, reduced: boolean, density: number) {
    const crew = s.crew;
    if (!crew || s.phase !== 'flight') return this.reset();
    this.wake.resume();
    this.front.resume();
    this.front.visible = true;
    if (crew.rally && this.art.throne && !this.tribunal) {
      this.tribunal = new Tribunal(this.art);
      this.wake.addChild(this.tribunal.view);
      this.front.addChildAt(this.tribunal.sling, 0);
    }
    this.tribunal?.draw(shot, s, reduced, density);
    // Seeking to first contact exposes the wake again. Clear any passengers
    // left from the previous frame even if nobody has boarded yet.
    const diving = this.target(shot, s, crew, reduced);
    this.wake.visible =
      diving || crew.team.length > 0 || !!this.tribunal?.view.visible;
    if (this.wake.visible) this.queue(shot, s, crew, reduced, density);
    this.skipper.draw(shot, s, reduced, density, this.art.herring);
    this.catch(shot, s, crew, reduced, density);
    this.horn(shot, s.phaseTime - crew.honkAt, reduced);
    this.tribunal?.clear(shot, this.reward);
    this.tribunal?.clear(shot, this.note);
    this.tribunal?.clear(shot, this.cue, true);
  }

  /** Release rasterized labels on graphics restoration. */
  restoreGraphics() {
    this.cue.unload();
    this.reward.unload();
    this.note.unload();
    this.tribunal?.restoreGraphics();
  }

  /** No per-flight history is kept between views. */
  reset() {
    this.action = undefined;
    this.wake.park();
    this.front.park();
  }
}
