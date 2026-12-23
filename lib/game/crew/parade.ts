import { Passenger } from '../art/spine/passenger';
import { signature } from '../equipment/second';
import { ActLayer } from '../effects/act-layer';
import { RollDial } from './roll-dial';
import { Sprite, Texture } from 'pixi.js';
import {
  arrivingFriend,
  CREW,
  type FlightCrew,
  type Recruitment,
} from '../catalogue/crew';
import { targetQueen } from './rally';
import { descentProgress, peelOff } from '../effects/motion/descent';
import { popped } from '../mayhem/balloon';
import { smoothStep } from '../weather/clock';
import { Tribunal } from './tribunal';
import { beyondFace } from './sightlines';
import { Skipper } from './skipper';
import { PHYSICS, type GameState } from '../simulation';
import {
  INK,
  StarPop,
  inkTitle,
  sticker,
  colorStreak,
  GuestBubble,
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
  return new Sprite({ texture: Texture.EMPTY, anchor: 0.5 });
}

/**
 * The parade sits between the sky and the horse. The target and all its ink
 * are in logical pixels so individual eyes and the cue survive a zoomed-out
 * jetstream shot on a small phone.
 */
export class Parade {
  readonly wake = new ActLayer({ label: 'riding-shotgun' });
  readonly front = new ActLayer({ label: 'incoming-friend' });
  readonly bubble = new GuestBubble();
  readonly dial = new RollDial();
  action?: 'primary' | 'secondary';
  readonly cue = inkTitle('ROLL!', 28);
  private readonly riders = Array.from({ length: 6 }, (_, index) => ({
    index,
    sprite: new Passenger(),
    prop: rider(),
  }));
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
    // Keep the burst behind Buttercup so her reaction reads through the stars.
    this.wake.addChild(this.pop.view);
    this.bubble.addChild(this.dial);
    this.front.addChild(
      this.skipper.view,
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

  private reservation(s: GameState, crew: FlightCrew, open: boolean) {
    if (!open || crew.reserved !== crew.gate) return;
    return s.phaseTime - (s.airAct?.turnAt ?? -1);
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
    this.bubble.ring.visible = !this.dial.visible;
    if (this.dial.visible) this.dial.draw(until, PHYSICS.flipTime * s.mod.flip);
    this.cue.visible = false;
    if (!t.visible) return false;
    this.board(t.boarding);
    const onTarget = t.open && centreShot(s, until);
    const friend = arrivingFriend(crew);
    const age = this.reservation(s, crew, open);
    this.bubble.guest.draw(this.art, friend, s, reduced, age);
    const ink = CREW[friend].color;
    const color = this.bubble.draw(t, ink, onTarget, age, reduced);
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
    const descent = descentProgress(s);
    this.ribbon.visible = crew.streak >= 3;
    if (this.ribbon.visible) {
      this.ribbon.position.set(shot.x, shot.y);
      this.ribbon.alpha = 0.55 * (1 - descent) ** 2;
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
      if (descent) peelOff(p, index, descent, reduced);
      const quiet = reduced || density < 0.5;
      sprite.draw(this.art, seat.friend, s, quiet, time - seat.at, index);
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
    if (!reduced)
      this.pop.draw(
        shot,
        age,
        0.76,
        receipt.stampede,
        density,
        66 * (shot.subjectZoom ?? shot.zoom),
      );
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
    const { note } = this;
    note.visible =
      age >= 0 && age < 0.6 && !this.reward.visible && !this.cue.visible;
    if (!note.visible) return;
    note.rotation = reduced ? 0 : -0.16 + Math.sin(age * 46) * 0.07;
    note.tint = INK.lemon;
    note.alpha = 1;
    const size = Math.min(1.5, shot.w / 380);
    const lane = this.skipper.lettering(shot);
    const drift = reduced ? 0 : age * 90;
    sticker(note, shot, lane.x, shot.y, lane.reach, size);
    const spot = beyondFace(shot, 40 + drift, note);
    if (spot) note.position.copyFrom(spot);
    note.scale.set(note.scale.x * popped(age, 0.6, reduced));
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
    // Fade receipts with their passengers. A lit offer stays tappable.
    const fade = 1 - smoothStep(0.71, 0.98, descentProgress(s));
    this.pop.view.alpha *= fade;
    this.note.alpha *= fade;
    this.reward.alpha *= fade;
    this.tribunal?.clear(shot, this.reward);
    this.tribunal?.clear(shot, this.note, true);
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
    this.bubble.visible = false;
    this.action = undefined;
    this.wake.park();
    this.front.park();
  }
}
