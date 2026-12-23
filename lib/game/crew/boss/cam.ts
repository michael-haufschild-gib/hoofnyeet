import { Audience } from '../../art/spine/audience';
import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { BodyPose, CrashFrame } from '../../crash/frame';
import { isCrewCargo, type ArcadeShot } from '../staging';
import { INK, inkTitle } from '../ink';
import type { WorldId } from '../../content';
import { BOSS_FLINCH } from '../../catalogue/crowd-goals';
import { bossEase } from '../../effects/motion/boss-motion';
import { bossPortrait, bossQuota } from './portrait';
import { LastRites } from './last-rites';
import { bossSeat } from './seat';
import { BossStamp, recentHit, winner, type BossHit } from './hit';

/** Reserve the full, tilted case before a call. A moving TV must never
 * push a live pinball onto a different line during a long bank shot. */
export function bossScreen(shot: ArcadeShot) {
  const { buttons } = shot;
  const available = Math.min(
    shot.w * 0.35,
    (shot.bottom - shot.top) * 0.82,
    214,
  );
  const inset =
    buttons &&
    shot.top < buttons.bottom &&
    shot.top + available * 0.87 + 7 > buttons.top
      ? buttons.inset
      : 0;
  const width = Math.min(available, shot.w * 0.5 - inset - 20);
  if (width < 86) return;
  return {
    width,
    inset,
    right: width * 1.03 + 11 + inset,
    bottom: shot.top + width * 0.87 + 7,
  };
}

function inDelivery(body: BodyPose, boss: BodyPose) {
  return (
    body !== boss &&
    isCrewCargo(body.part) &&
    Math.abs(body.x - boss.x) <= 420 &&
    Math.abs(body.y - boss.y) <= 360
  );
}

function incoming(wreck: CrashFrame) {
  const call = wreck.show?.lastCall;
  if (!call || call.bossId === undefined) return;
  if (wreck.bossHit && call.at <= wreck.bossHit.at) return;
  const age = wreck.time - call.at;
  // The longest toss takes 0.495s. Leave the next ring to the player.
  const brief = !!wreck.show?.bank;
  const life = brief ? 0.62 : 1.65;
  if (age < 0 || age >= life) return;
  const boss = wreck.bodies.find((b) => b.id === call.bossId);
  return boss ? { boss, age, life, brief } : undefined;
}

/** The television draws the recorded boss and actual pieces of incoming cargo.
 * There is no second render pass, secondary simulation or delayed explosion.
 */
export class BossCam {
  readonly view = new Container({ label: 'boss-cam' });
  readonly stamp = new BossStamp();
  readonly sendoff = new LastRites();
  private readonly counter = inkTitle('BOSS CAM', 19);
  private readonly lens = new Container();
  private readonly casework: Graphics;
  private readonly subject = new Sprite({ anchor: 0.5 });
  private readonly reaction = new Audience('machine');
  private current?: Texture;
  private readonly props = Array.from(
    { length: 8 },
    () => new Sprite({ anchor: 0.5 }),
  );
  private readonly art: Record<string, Texture>;

  constructor(art: Record<string, Texture>) {
    this.art = art;
    const casework = new Graphics()
      .roundRect(-107, -81, 214, 170, 20)
      .fill(INK.plum)
      .roundRect(-107, -85, 214, 168, 20)
      .fill(INK.lemon)
      .stroke({ color: INK.plum, width: 5 })
      .roundRect(-98, -55, 196, 130, 12)
      .fill(0x75366a)
      .stroke({ color: INK.plum, width: 4 })
      .circle(-82, -70, 6)
      .fill(0xff354b)
      .stroke({ color: INK.plum, width: 3 });
    const lens = new Graphics().rect(-96, -52, 192, 125).fill(0xffffff);
    this.counter.position.set(9, -70);
    this.lens.addChild(this.subject, this.reaction, ...this.props);
    this.lens.mask = lens;
    this.casework = casework;
    this.view.addChild(casework, lens, this.lens, this.counter);
    this.view.visible = false;
  }

  private stylize(sprite: Sprite, b: BodyPose, boss: BodyPose) {
    const scale = 0.29;
    sprite.visible = true;
    sprite.texture =
      (b === boss && this.current) || this.art[b.part] || Texture.EMPTY;
    sprite.position.set((b.x - boss.x) * scale, (b.y - boss.y) * scale + 28);
    sprite.setSize(b.w * scale, b.h * scale);
    sprite.tint = b === boss && this.current ? 0xffffff : b.tint;
    sprite.rotation = b.angle;
    sprite.alpha = b.alpha;
  }

  private subjects(wreck: CrashFrame, boss: BodyPose) {
    // Reserve the subject before a stampede fills the eight remaining slots.
    this.stylize(this.subject, boss, boss);
    let spot = 0;
    for (const body of wreck.bodies) {
      if (!inDelivery(body, boss)) continue;
      const sprite = this.props[spot++];
      if (!sprite) break;
      this.stylize(sprite, body, boss);
    }
    for (; spot < this.props.length; spot++) {
      const unused = this.props[spot];
      if (unused) unused.visible = false;
    }
  }

  private besideGauge(shot: ArcadeShot, width: number, reduced: boolean) {
    // Include the tilted case. On the shortest screens a legible check
    // takes precedence over a miniature broadcast.
    const edge = shot.x >= shot.w / 2 ? 0 : shot.w;
    const seat = bossSeat(shot, edge, shot.top, width * 1.08, 0.84);
    const span = seat.size / 1.08;
    this.view.visible = span >= 86;
    this.view.scale.set(span / 214);
    this.view.position.set(seat.x, seat.y);
    this.view.rotation = reduced ? 0 : seat.x < shot.w / 2 ? -0.035 : 0.035;
  }

  // In phone landscape the live bar can leave less than 60px above it.
  // Flatten the frame alone, keeping both faces and the check in proportion.
  private strip(shot: ArcadeShot) {
    const edge = shot.x >= shot.w / 2 ? 0 : shot.w;
    const seat = bossSeat(shot, edge, shot.top, 172, 0.43);
    if (seat.size < 60) return;
    this.casework.scale.y = 0.5;
    this.counter.visible = false;
    this.view.visible = true;
    this.view.scale.set(seat.size / 230);
    this.view.position.set(seat.x, seat.y);
    this.view.rotation = 0;
  }

  private place(
    shot: ArcadeShot,
    age: number | undefined,
    screen: NonNullable<ReturnType<typeof bossScreen>>,
    reduced: boolean,
  ) {
    const { width, inset } = screen;
    if (shot.wager) return this.besideGauge(shot, width, reduced);
    const left = shot.x >= shot.w / 2;
    this.view.visible = true;
    this.view.scale.set(width / 214);
    const enter =
      reduced || inset || age === undefined
        ? 1
        : Math.min(1, age * 9, (1.65 - age) * 5);
    const edge = width / 2 + 10 + inset - (1 - enter) * (width + 16);
    this.view.position.set(
      left ? edge : shot.w - edge,
      shot.top + width * 0.42 + 5,
    );
    this.view.rotation = reduced ? 0 : left ? -0.035 : 0.035;
  }

  // Close in on the actual hit. Keep one free cargo slot for the actor
  // who answers the winning blow, without painting a second world.
  private impact(
    hit: BossHit,
    world: WorldId,
    reduced: boolean,
    gentle: boolean,
  ) {
    const { boss, won, age } = hit;
    this.stylize(this.subject, boss, boss);
    const reply = won
      ? reduced
        ? 1
        : bossEase((age - BOSS_FLINCH) / 0.41)
      : 0;
    const strip = !this.counter.visible;
    const size = (strip ? 60 : 116 - 18 * reply) / Math.max(boss.w, boss.h);
    this.subject.setSize(boss.w * size, boss.h * size);
    if (strip) this.subject.position.set(-28 - 24 * reply, 4);
    else this.subject.position.set(-34 * reply, 10 + 7 * reply);
    this.reaction.recoil(this.subject, age, age, reduced);
    const key = hit.guest ?? winner(world, gentle);
    this.reply(key, reply, reduced, strip);
  }

  private reply(key: string, reply: number, reduced: boolean, strip: boolean) {
    for (const prop of this.props) prop.visible = false;
    const actor = this.props[0],
      texture = this.art[key];
    if (!actor || !texture || !reply) return;
    actor.visible = true;
    actor.texture = texture;
    actor.tint = 0xffffff;
    actor.alpha = 1;
    actor.rotation = reduced ? 0 : -0.42 + 0.58 * reply;
    if (strip) actor.position.set(6, 4);
    else
      actor.position.set(
        35 * reply,
        20 - 35 * reply - 22 * Math.sin(reply * Math.PI),
      );
    const fit =
      ((strip ? 54 : 81) * reply) / Math.max(texture.width, texture.height);
    actor.setSize(texture.width * fit, texture.height * fit);
  }

  private showHit(
    shot: ArcadeShot,
    hit: BossHit,
    world: WorldId,
    reduced: boolean,
    gentle: boolean,
  ) {
    const screen = hit.here ? undefined : bossScreen(shot);
    if (screen) this.place(shot, undefined, screen, reduced);
    if (screen && !this.view.visible && hit.won) this.strip(shot);
    if (this.view.visible) {
      this.counter.text = 'BOSS • ' + hit.hits + '/' + hit.goal;
      this.impact(hit, world, reduced, gentle);
    }
    this.stamp.draw(
      shot,
      hit,
      reduced,
      this.view.visible ? this.view : undefined,
    );
    if (!this.counter.visible)
      this.stamp.position.set(
        this.view.x + 65 * this.view.scale.x,
        this.view.y,
      );
    this.view.alpha = this.stamp.alpha;
  }

  /** All layers disappear on a non-boss frame, including a backward seek. */
  reset() {
    this.sendoff.visible = this.view.visible = this.stamp.visible = false;
    this.view.alpha = 1;
    if (!this.counter.visible) {
      this.counter.visible = true;
      this.casework.scale.y = 1;
    }
  }

  // A booked knockout replaces the check and broadcast together. The
  // contact stays in the recording after the target and debris retire.
  private curtain(
    shot: ArcadeShot,
    wreck: CrashFrame,
    world: WorldId,
    reduced: boolean,
    version?: number,
  ) {
    const crown = this.art.bossCrown;
    if (!this.current || !crown) return false;
    const hit = wreck.bossHit;
    const quota = bossQuota(world, version);
    if (hit && hit.hits === quota) {
      this.sendoff.fly(shot, wreck, hit.at, this.current, this.art, reduced);
      return true;
    }
    // The tear already shows the wounded opponent at full size.
    if (shot.cutaway !== undefined) return true;
    this.sendoff.crown(shot, wreck, crown, reduced, quota);
    return this.sendoff.visible;
  }

  /** Display each recorded hit. An old film only has the delivery window. */
  draw(
    shot: ArcadeShot,
    wreck: CrashFrame,
    reduced: boolean,
    world?: WorldId,
    gentle = false,
    contentVersion?: number,
  ) {
    this.reset();
    const key = world && bossPortrait(world, wreck, gentle, contentVersion);
    this.current = key ? this.art[key] : undefined;
    if (world && this.curtain(shot, wreck, world, reduced, contentVersion))
      return;
    if (world && wreck.bossHit) {
      const hit = recentHit(shot, wreck, world, contentVersion);
      if (hit) {
        return this.showHit(shot, hit, world, reduced, gentle);
      }
    }
    this.delivery(shot, wreck, reduced);
  }

  private delivery(shot: ArcadeShot, wreck: CrashFrame, reduced: boolean) {
    const detail = incoming(wreck);
    if (!detail) return;
    const { boss, age, life, brief } = detail;
    const x = shot.x + (boss.x - wreck.focusX) * shot.zoom;
    if (x >= -50 && x <= shot.w + 50) return;
    const screen = bossScreen(shot);
    if (!screen) return;
    this.place(shot, brief ? undefined : age, screen, reduced);
    if (!this.view.visible) return;
    if (brief && !reduced) this.view.alpha = bossEase((life - age) / 0.13);
    this.counter.text = 'BOSS CAM  •  ' + wreck.bossHits;
    this.subjects(wreck, boss);
    this.reaction.recoil(this.subject, wreck.time, -1, reduced);
  }

  /** Re-rasterize the contact count after a GPU reset. */
  restoreGraphics() {
    this.counter.unload();
  }
}
