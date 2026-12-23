import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import type { WorldId } from '../content';
import type { GameState } from '../game-state';
import type { BootClue } from '../acts/casting';
import {
  isWildFoot,
  type Foot,
  type WildFoot,
} from '../catalogue/shoes/footwear';
import { openHatch } from './culprit';
import { supportedStomp, type CrashFrame } from '../catalogue/wreck';
import { STOMP_WINDUP, type LastStomp } from '../catalogue/crash-show';
import { Players } from '../effects/gear/players';
import { Offcut } from '../effects/viscera/offcut';
import { Splash } from '../effects/viscera/shoes/splash';
import {
  dust,
  slamFan,
  speedLines,
  soleRush,
  puff,
} from '../effects/viscera/shoes/impact';
import { Surge, icing } from '../effects/viscera/shoes/surge';
import { Pressed, type Imprint } from '../effects/viscera/pressed';
import { FootStage } from '../effects/viscera/foot-stage';
import { stompCall } from '../effects/viscera/foot-caption';
import { shoePaste } from '../effects/viscera/spill';
import { bootPose, type ArcadeShot } from './staging';
import { INK, inkTitle, StarPop } from './ink';

function strikeValue(wreck: CrashFrame, points: number) {
  return wreck.show?.bank ? 0 : points;
}

type SoleShot = ArcadeShot & { missFloor?: number; slam?: boolean };

/** A false start can land on a pile of limbs. They disappear on the
 * strike tick, so the first frozen frame must already be on the road. */
export function stompShot(shot: ArcadeShot, s: GameState): SoleShot {
  const w = s.wreck;
  if (!w?.jumpMiss || (s.contentVersion ?? 0) < 11) return shot;
  const missFloor = supportedStomp(w)
    ? shot.y - w.focusY * shot.zoom
    : undefined;
  return { ...shot, slam: true, missFloor };
}

/** Resolve the screen anchor once from the true support or falling body. */
export function bootFrame(
  shot: SoleShot,
  wreck: CrashFrame,
  receipt: LastStomp,
) {
  const body =
    receipt.strike ??
    wreck.bodies.find((b) => b.id === receipt.bodyId) ??
    receipt;
  const x = shot.x + (body.x - wreck.focusX) * shot.zoom;
  const y = shot.missFloor ?? shot.y + (body.y - wreck.focusY) * shot.zoom;
  return { ...shot, x, y };
}

interface Printing {
  foot: Foot;
  world: WorldId;
  texture: Texture;
  frame: ArcadeShot;
  pose: ReturnType<typeof bootPose>;
  stamp: ReturnType<typeof supportedStomp>;
  slam: boolean;
  act: boolean;
  since?: number;
  plant?: number;
  age: number;
}

function choose(
  art: Record<string, Texture>,
  world: WorldId,
  guest: WildFoot | undefined,
  eligible: boolean,
) {
  return eligible && isWildFoot(guest) && art['stomp-' + guest]?.source.resource
    ? guest
    : world;
}

// The short miss ends before the encore can stamp back down. Hold
// the compressed tread while the print and spray finish their tracks.
function plantTime(shot: SoleShot, since?: number) {
  if (shot.missFloor === undefined || since === undefined) return since;
  return Math.min(since, 0.1);
}

function fitting(
  art: Record<string, Texture>,
  shot: SoleShot,
  world: WorldId,
  wreck: CrashFrame,
  receipt: LastStomp,
  reduced: boolean,
  clue?: BootClue,
  guest?: WildFoot,
): Printing | undefined {
  const { strike } = receipt;
  const age = wreck.time - receipt.at;
  const since = strike && wreck.time - strike.at;
  if (since !== undefined && since >= 1.08) return;
  const eligible = !clue && !wreck.jumpMiss;
  const foot = choose(art, world, guest, eligible);
  const texture = art['stomp-' + foot];
  if (!texture || age < 0 || (reduced && !strike)) return;
  const frame = bootFrame(shot, wreck, receipt);
  const plant = plantTime(shot, since);
  const slam = !!(wreck.show?.rolling || shot.slam);
  const pose = bootPose(
    frame,
    age,
    STOMP_WINDUP,
    plant,
    receipt.charge.energy,
    reduced,
    foot,
    slam,
  );
  const stamp = supportedStomp(wreck);
  const act = eligible && (!strike || !!stamp);
  return {
    foot,
    world,
    texture,
    frame,
    pose,
    stamp,
    act,
    age,
    since,
    plant,
    slam,
  };
}

/** Oversized footwear, with a separate strike pose so scrubbing never
 * re-aims the shoe at a piece already bouncing away from the collision.
 */
export class BigFinish {
  readonly view = new Container({ label: 'big-finish' });
  readonly injury = new Container({ label: 'shoe-injury' });
  readonly award = inkTitle('', 40);
  private readonly pony = new Pressed();
  private readonly splash = new Splash();
  private readonly surge: Surge;
  private readonly fan = slamFan();
  private readonly boot = new Sprite();
  private readonly streak = speedLines();
  private readonly rush = soleRush();
  private readonly cloud = dust();
  private readonly shadow = new Graphics().ellipse(0, 0, 42, 9).fill(INK.plum);
  private readonly wet: Players;
  private readonly mist: Players;
  private readonly offcut: Offcut;
  private readonly stage: FootStage;
  private readonly hatch: Players;
  private readonly pop = new StarPop();
  private readonly art: Record<string, Texture>;

  constructor(art: Record<string, Texture>) {
    this.art = art;
    this.wet = new Players(art);
    this.mist = new Players(art);
    this.surge = new Surge(art);
    this.offcut = new Offcut(art);
    this.stage = new FootStage(art);
    this.hatch = new Players(art);
    this.boot.anchor.set(0.5, 31 / 32);
    this.view.addChild(
      this.shadow,
      this.streak,
      this.rush,
      this.cloud,
      this.fan,
      this.mist.view,
      this.surge.rear,
      this.splash.view,
      this.surge.runoff,
      this.offcut.view,
      this.boot,
      this.stage.view,
      this.wet.view,
      this.stage.overlay,
      this.pony.view,
      this.surge.near,
      this.injury,
      this.hatch.view,
      this.pop.view,
      this.award,
    );
  }

  private confetti(print: Printing, since: number, density: number) {
    const { frame, pose, stamp, slam } = print;
    this.pop.draw(
      frame,
      since,
      0.74,
      true,
      density,
      slam ? pose.unit * 0.44 : 0,
    );
    if (slam && stamp)
      icing(this.mist, frame, pose.unit, since, density, stamp);
    else puff(this.cloud, frame, since, density);
  }

  /** The current recording owns the booking. During a network miss the
   * resident shoe still lands on exactly the same physical support. */
  draw(
    shot: SoleShot,
    world: WorldId,
    wreck: CrashFrame | null,
    reduced: boolean,
    density: number,
    gentle = false,
    clue?: BootClue,
    guest?: WildFoot,
    imprint?: Imprint,
  ) {
    this.view.visible = this.offcut.view.visible = false;
    this.surge.clear();
    this.injury.visible =
      this.pony.view.visible =
      this.splash.view.visible =
        false;
    const receipt = wreck?.show?.stomp;
    if (!wreck || !receipt) return;
    const print = fitting(
      this.art,
      shot,
      world,
      wreck,
      receipt,
      reduced,
      clue,
      guest,
    );
    if (!print) return;
    this.drop(print, reduced, density);
    if (!reduced) this.press(print, density, gentle, clue, imprint);
    const { foot, frame, pose, act } = print;
    if (!receipt.strike) return;
    const since = wreck.time - receipt.strike.at;
    if (print.stamp)
      this.pony.draw(
        this.art,
        frame,
        pose.unit,
        since,
        gentle,
        reduced,
        imprint,
        print.slam,
      );
    if (clue) {
      this.hatch.begin(density, gentle);
      openHatch(this.hatch, frame, pose.unit, clue, since, reduced);
      this.hatch.end();
      this.hatch.view.visible = true;
      return;
    }
    if (!reduced && !this.wet.view.visible)
      this.confetti(print, since, density);
    stompCall(this.award, frame, pose.unit, since, {
      foot,
      reduced,
      points: strikeValue(wreck, receipt.strike.points),
      respond: act && !reduced && !gentle,
      jets: this.splash.view.visible,
    });
  }

  private press(
    print: Printing,
    density: number,
    gentle: boolean,
    clue?: BootClue,
    imprint?: Imprint,
  ) {
    const { foot, world, texture, frame, pose, stamp, act, age, since } = print;
    const grips = this.stage.draw(
      foot,
      texture,
      frame,
      pose,
      age,
      print.plant,
      density,
      gentle,
      act,
    );
    if (!stamp || gentle || since === undefined) return;
    const flood =
      print.slam && this.surge.draw(frame, pose.unit, since, density, stamp);
    const jets = clue ? undefined : imprint?.jets;
    if (jets) {
      if (!print.slam) this.fan.visible = false;
      this.splash.draw(frame, pose.unit, pose.shallow, since, jets);
    }
    this.injury.visible = act;
    this.mist.view.visible = this.wet.view.visible = true;
    shoePaste(
      this.wet,
      stamp,
      frame,
      pose,
      since,
      density,
      grips,
      this.mist,
      jets?.id,
      flood,
    );
    if (act && foot === world && this.offcut.available(world))
      this.offcut.draw(frame, world, since, density, pose.unit, stamp.seed);
  }

  private drop(print: Printing, reduced: boolean, density: number) {
    const {
      texture,
      frame: { x, y },
      pose,
    } = print;
    const falling = print.since === undefined;
    this.view.visible = true;
    this.stage.view.visible = this.stage.overlay.visible = !reduced;
    this.boot.visible = reduced;
    if (reduced) {
      this.boot.texture = texture;
      this.boot.position.set(x, y);
      this.boot.setSize(pose.width, pose.height);
    }
    this.shadow.position.set(x, y);
    this.shadow.alpha = falling ? 0.28 : 0.51;
    this.shadow.scale.set(pose.width / 90, pose.width / 136);
    const fallingFast = !reduced && falling && print.age > STOMP_WINDUP * 0.56;
    this.rush.visible = fallingFast && print.slam;
    this.streak.visible =
      !reduced && falling && !print.slam && print.age > STOMP_WINDUP * 0.602;
    this.streak.alpha = density > 0.4 ? 0.97 : 0.77;
    const flash =
      print.stamp && print.since !== undefined
        ? Math.max(0, 1 - print.since / 0.124)
        : 0;
    this.fan.visible = !reduced && flash > 0;
    this.fan.position.set(x, y);
    this.fan.scale.set(
      (pose.unit / 100) * (1.1 - 0.1 * flash),
      pose.unit / (pose.shallow ? 130 : 100),
    );
    this.fan.alpha = flash;
    this.streak.position.set(x, y + pose.offset);
    this.streak.scale.set(pose.width / 100);
    this.rush.position.copyFrom(this.streak.position);
    this.rush.scale.set(pose.width / 100, pose.height / 100);
    this.award.visible = this.cloud.visible = this.pop.view.visible = false;
    this.wet.view.visible =
      this.hatch.view.visible =
      this.mist.view.visible =
        false;
  }
}
