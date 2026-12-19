import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import type { WorldId } from '../content';
import type { BootClue } from '../acts/casting';
import { openHatch } from './culprit';
import type { CrashFrame } from '../catalogue/wreck';
import { STOMP_WINDUP, type LastStomp } from '../catalogue/crash-show';
import { Players } from '../effects/gear/players';
import { shoePaste } from '../effects/viscera/spill';
import { bootPose, type ArcadeShot } from './staging';
import { INK, inkTitle, StarPop, sticker } from './ink';

const soundWords: Record<WorldId, string> = {
  farm: 'KERSPLAT!',
  candy: 'SQUISH!',
  carnival: 'HONK!',
  office: 'FIRED!',
  moon: 'IMPACT!',
  afterlife: 'POOF!',
  reef: 'FLUSH!',
  feast: 'BURP!',
  jurassic: 'GRONK!',
  opera: 'BRAVA!',
  gut: 'GLORP!',
  clock: 'DONG!',
  glue: 'SCHLOP!',
  chapel: 'I DO!',
  vault: 'KACHING!',
  radio: 'BWAARP!',
  hatchery: 'CRACK!',
  uranus: 'PFFFRRT!',
};

function strikeValue(wreck: CrashFrame, points: number) {
  return wreck.show?.bank ? 0 : points;
}

function bootFrame(shot: ArcadeShot, wreck: CrashFrame, receipt: LastStomp) {
  const body =
    receipt.strike ??
    wreck.bodies.find((b) => b.id === receipt.bodyId) ??
    receipt;
  const x = shot.x + (body.x - wreck.focusX) * shot.zoom;
  const y = shot.y + (body.y - wreck.focusY) * shot.zoom;
  return { ...shot, x, y };
}

function speedLines() {
  const lines = new Graphics();
  for (let i = -4; i <= 4; i++) {
    const x = i * 11;
    const y = i % 2 === 0 ? -36 : -53;
    const reach = 65 + Math.cos(8.3 * i) * 27;
    lines
      .poly([x - 2, y, x, y - reach, x + 2, y])
      .fill(i % 2 === 0 ? INK.cream : INK.lemon);
  }
  return lines;
}

function dust() {
  const cloud = new Graphics();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5;
    const x = Math.cos(a) * 44;
    const y = Math.sin(a) * 12;
    cloud.circle(x, y - 5, i % 2 ? 12 : 19);
  }
  cloud.fill(INK.cream).stroke({ width: 1.8, color: INK.plum });
  return cloud;
}

/** Oversized footwear, with a separate strike pose so scrubbing never
 * re-aims the shoe at a piece already bouncing away from the collision.
 */
export class BigFinish {
  readonly view = new Container({ label: 'big-finish' });
  readonly award = inkTitle('', 40);
  private readonly boot = new Sprite();
  private readonly streak = speedLines();
  private readonly cloud = dust();
  private readonly shadow = new Graphics().ellipse(0, 0, 42, 9).fill(INK.plum);
  private readonly wet: Players;
  private readonly hatch: Players;
  private readonly pop = new StarPop();
  private readonly art: Record<string, Texture>;

  constructor(art: Record<string, Texture>) {
    this.art = art;
    this.wet = new Players(art);
    this.hatch = new Players(art);
    this.boot.anchor.set(0.5, 31 / 32);
    this.view.addChild(
      this.shadow,
      this.streak,
      this.cloud,
      this.boot,
      this.wet.view,
      this.hatch.view,
      this.pop.view,
      this.award,
    );
  }

  private strike(
    shot: ArcadeShot,
    since: number,
    world: WorldId,
    energy: number,
    points: number,
    reduced: boolean,
    density: number,
  ) {
    const { x, y, w, h } = shot;
    if (!reduced && !this.wet.view.visible) {
      this.pop.draw(shot, since, 0.74, true, density);
      const puff = Math.min(1, since * 2.7);
      const size = Math.min(w / 172, h / 93, 2.9);
      this.cloud.visible = density > 0.45 && puff < 1;
      this.cloud.position.set(x, y);
      this.cloud.scale.set(
        size * (1.05 + 0.6 * puff),
        size * (0.5 + 0.44 * puff),
      );
      this.cloud.alpha = (1 - puff) * 0.96;
    }
    const words = this.award;
    words.text = soundWords[world] + (points ? ' +' + points : '');
    words.rotation = reduced ? 0 : -0.095;
    words.tint = energy > 0.65 ? INK.lemon : INK.cream;
    const pop = reduced
      ? 1
      : 1 + 0.32 * Math.sin(Math.min(1, since * 5.6) * Math.PI);
    words.alpha = Math.max(0, Math.min(1, (1.02 - since) * 5));
    sticker(
      words,
      shot,
      x,
      y,
      Math.min(0.21 * h, 123),
      Math.min(w / 414, h / 260, 1.6) * pop,
    );
  }

  /** The local boot and any booked pilot share the normal sprite pass. */
  draw(
    shot: ArcadeShot,
    world: WorldId,
    wreck: CrashFrame | null,
    reduced: boolean,
    density: number,
    gentle = false,
    clue?: BootClue,
  ) {
    this.view.visible = false;
    const receipt = wreck?.show?.stomp;
    if (!wreck || !receipt) return;
    const { strike } = receipt;
    const age = wreck.time - receipt.at;
    const since = strike && wreck.time - strike.at;
    const texture = this.art['stomp-' + world];
    if (!texture || age < 0 || (since ?? 0) >= 1.02) return;
    const frame = bootFrame(shot, wreck, receipt);
    const pose = bootPose(
      frame,
      age,
      STOMP_WINDUP,
      since,
      receipt.charge.energy,
      reduced,
    );
    this.drop(
      texture,
      frame,
      pose,
      since === undefined,
      !reduced && density > 0.4,
    );
    this.wet.view.visible = false;
    this.hatch.view.visible = false;
    if (!strike || since === undefined) return;
    this.squash(wreck, frame, pose, since, density, reduced, gentle);
    if (clue) {
      this.hatch.begin(density, gentle);
      openHatch(this.hatch, frame, pose.unit, clue, since, reduced);
      this.hatch.end();
      this.hatch.view.visible = true;
      return;
    }
    this.strike(
      frame,
      since,
      world,
      strike.energy,
      strikeValue(wreck, strike.points),
      reduced,
      density,
    );
  }

  private squash(
    w: CrashFrame,
    frame: ArcadeShot,
    pose: ReturnType<typeof bootPose>,
    age: number,
    density: number,
    reduced: boolean,
    gentle: boolean,
  ) {
    if (reduced || gentle) return;
    const stamp = w.carnage?.cues.find((c) => c.contact?.boot);
    if (!stamp || stamp.at !== w.show?.stomp?.strike?.at) return;
    this.wet.view.visible = true;
    shoePaste(this.wet, stamp, frame, pose, age, density);
  }

  private drop(
    texture: Texture,
    { x, y }: ArcadeShot,
    pose: ReturnType<typeof bootPose>,
    falling: boolean,
    showLines: boolean,
  ) {
    this.view.visible = true;
    this.boot.texture = texture;
    this.boot.position.set(x, y + pose.offset);
    this.boot.width = pose.width;
    this.boot.height = pose.height;
    this.boot.rotation = pose.angle;
    this.boot.alpha = pose.opacity;
    this.shadow.visible = falling;
    this.shadow.position.set(x, y);
    this.shadow.alpha = 0.36;
    this.shadow.scale.set(pose.width / 100);
    this.streak.visible = showLines && falling;
    this.streak.position.copyFrom(this.boot.position);
    this.streak.scale.set(pose.width / 100);
    this.award.visible = this.cloud.visible = this.pop.view.visible = false;
  }
}
