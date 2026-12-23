import { Container, Graphics, type Text } from 'pixi.js';
import {
  nextRebound,
  stompReady,
  stompMeter,
  type CrashShow,
} from '../catalogue/crash-show';
import { lastBoost, boostSpan, type Bank } from '../catalogue/encores/banking';
import { CREW } from '../catalogue/crew';
import { stitchCue } from '../catalogue/encores/surgery';
import type { CrashFrame } from '../catalogue/wreck';
import { aimingRing, INK, inkTitle, sticker, StarPop } from './ink';
import { besideFace, aboveVan } from './sightlines';
import type { ArcadeShot } from './staging';
import { danceAward, danceCue, PolkaBow } from './polka';

/** Screen radius shared by the timing ring and the player's locator tab. */
export function reboundRadius(width: number, zoom: number, loupe = 0) {
  return Math.max(35, loupe + 7, Math.min(74 * zoom, 118, width * 0.22));
}

function reboundTitle(grade: 'early' | 'good' | 'perfect') {
  if (grade === 'perfect') return 'PERFECT! +100';
  if (grade === 'good') return 'BOING! +35';
  return 'TOO SOON';
}

/** Share the last three rebound scores with the locator to leave room for
 * other prizes and the featured act on small screens. */
export function scoreTag(w: CrashFrame) {
  const show = w.show;
  if (show?.bank) return;
  const tap = show?.lastTap;
  if (!tap || !(show?.duet || show?.surgery || show?.pinball) || tap.index < 4)
    return;
  const age = w.time - tap.at;
  if (age < 0 || age >= (tap.grade === 'early' ? 0.25 : 0.62)) return;
  if (tap.grade === 'perfect') return 'ACE! +100';
  if (tap.grade === 'good') return 'NICE! +35';
  return 'TOO SOON';
}

function buttonInset({ buttons }: ArcadeShot, y: number, height: number) {
  if (
    !buttons ||
    y + height * 0.5 < buttons.top ||
    y - height * 0.5 > buttons.bottom
  )
    return 0;
  return buttons.inset;
}

/** Screen-space cues stay legible on top of the busier crash set pieces. */
export class Encore {
  readonly view = new Container({ label: 'seven-bounces' });
  readonly timing = inkTitle('BOUNCE!', 27);
  private readonly award = inkTitle('', 36);
  private readonly ring = aimingRing();
  readonly bow = new PolkaBow();
  private readonly pulse = new Graphics({ label: 'rebound-pulse' })
    .circle(0, 0, 60)
    .stroke({ color: 0xffffff, width: 2.5, alpha: 0.7 });
  readonly pop = new StarPop();
  private tabAbove = false;
  private tableEdge = 0;
  private tabLeft = 0;
  private tabRight = 0;

  constructor() {
    this.view.addChild(
      this.ring,
      this.pulse,
      this.bow.view,
      this.pop.view,
      this.timing,
      this.award,
    );
    this.view.visible = false;
  }

  /** The locator paints first. Reserve its horizontal span for this frame only. */
  reserveTab(center: number, halfWidth: number, above = false) {
    this.tabAbove = above;
    this.tabLeft = center - halfWidth;
    this.tabRight = center + halfWidth;
  }

  // A short landscape canvas may have no line above or below the target.
  // In that case choose the larger free strip beside the ring and locator.
  private avoidRing(label: Text, shot: ArcadeShot, radius: number) {
    const { x, y, w, top, bottom } = shot;
    if (this.tabAbove && label.y < y && y + radius + label.height + 12 < bottom)
      label.y = y + radius + label.height / 2 + 12;
    if (Math.abs(label.y - y) >= radius + label.height / 2 + 6) return;
    if (label === this.award && this.timing.visible) {
      label.visible = false;
      return;
    }
    let left = x - radius - 12;
    let right = x + radius + 12;
    if (this.tabRight > 0 && this.tabRight < x)
      left = Math.min(left, this.tabLeft - 9);
    if (this.tabLeft > x) right = Math.max(right, this.tabRight + 9);
    const inset = buttonInset(shot, y, label.height);
    const room = left - Math.max(this.tableEdge, inset);
    const other = w - right - inset;
    const space = Math.max(1, Math.max(room, other) - 9);
    const fit = Math.min(
      1,
      space / label.width,
      Math.max(1, bottom - top) / label.height,
    );
    label.rotation = 0;
    label.scale.set(label.scale.x * fit);
    const half = label.height / 2;
    label.position.set(
      room > other ? left - label.width / 2 : right + label.width / 2,
      Math.max(top + half, Math.min(y, bottom - half)),
    );
  }

  private cue(shot: ArcadeShot, radius: number, label: string, color: number) {
    const t = this.timing;
    t.text = label;
    t.tint = color;
    const scale = Math.min(1.22, shot.w / 440 + 0.15);
    t.scale.set(scale);
    const place = besideFace(shot, radius, t.width + 6, t.height);
    if (place) {
      t.scale.set(scale * place.fit);
      t.position.set(place.x, place.y);
      t.visible = true;
      return;
    }
    sticker(t, shot, shot.x, shot.y, radius + 6, scale);
    this.avoidRing(t, shot, radius);
  }

  private stompCue(shot: ArcadeShot, radius: number, wreck: CrashFrame) {
    const {
      charge: { apex },
      rising,
      soon,
    } = stompMeter(wreck);
    const label = soon
      ? 'GET READY'
      : rising
        ? 'STOMP AT PEAK'
        : apex
          ? 'STOMP NOW!'
          : 'STOMP!';
    this.cue(shot, radius, label, apex ? INK.lime : INK.lemon);
  }

  private drawRing(
    shot: ArcadeShot,
    time: number,
    beat: NonNullable<ReturnType<typeof nextRebound>>,
    radius: number,
    reduced: boolean,
  ) {
    const { x, y } = shot;
    const approach = Math.max(0, Math.min(1, beat.until));
    this.ring.position.set(x, y);
    this.ring.visible = true;
    this.ring.scale.set(radius / 60);
    this.ring.alpha = beat.open ? 1 : 0.3 + 0.38 * (1 - approach);
    this.ring.tint = beat.perfect
      ? INK.lemon
      : beat.open
        ? INK.lime
        : INK.cream;
    this.ring.rotation = reduced ? 0 : time * 1.3;
    this.pulse.visible = !reduced && beat.until >= 0 && beat.until < 1;
    this.pulse.position.set(x, y);
    this.pulse.scale.set((radius + Math.min(radius, 40) * approach) / 60);
    this.pulse.alpha = 1 - approach;
    this.pulse.tint = beat.open ? INK.lime : INK.cream;
  }

  private beat(
    shot: ArcadeShot,
    wreck: CrashFrame,
    show: CrashShow,
    radius: number,
    reduced: boolean,
  ) {
    if (stompReady(wreck)) return this.stompCue(shot, radius, wreck);
    const beat = nextRebound(show, wreck.time);
    if (!beat || wreck.kicks) return;
    const step = danceCue(wreck);
    if (step) beat.open = step.now;
    this.drawRing(shot, wreck.time, beat, radius, reduced);
    if (step) return this.cue(shot, radius, step.label, step.tint);
    if (!beat.ready || !beat.open) return;
    const label = stitchCue(show.surgery, beat.index, wreck.time) ?? 'BOUNCE';
    this.cue(shot, radius, label + '!', beat.perfect ? INK.lemon : INK.lime);
  }

  private caption(show: CrashShow, tapAge: number, callAge: number) {
    const swing = danceAward(this.award, show, tapAge, callAge);
    if (swing) return swing;
    const { lastCall, lastTap } = show;
    if (
      lastTap &&
      tapAge <= callAge &&
      tapAge < 0.62 &&
      lastTap.grade !== 'early'
    ) {
      this.award.text = reboundTitle(lastTap.grade);
      this.award.tint = lastTap.grade === 'perfect' ? INK.lemon : INK.cream;
      return 'tap';
    }
    if (lastCall && callAge < 0.86) {
      const title = CREW[lastCall.friend];
      this.award.text = title.call;
      this.award.tint = title.color;
      return 'call';
    }
    if (!this.timing.visible && lastTap?.grade === 'early' && tapAge < 0.25) {
      this.award.text = reboundTitle('early');
      this.award.tint = INK.rose;
      return 'early';
    }
    return undefined;
  }

  private praise(
    shot: ArcadeShot,
    wreck: CrashFrame,
    show: CrashShow,
    radius: number,
    reduced: boolean,
    density: number,
  ) {
    const tapAge = wreck.time - (show.lastTap?.at ?? -10);
    const callAge = wreck.time - (show.lastCall?.at ?? -10);
    const kind = this.caption(show, tapAge, callAge);
    if (!kind) return;
    const age = kind === 'call' ? callAge : tapAge;
    if (!reduced && kind !== 'early') {
      const excited = kind === 'call' || show.lastTap?.grade === 'perfect';
      this.pop.draw(shot, age, 0.62, excited, density);
    }
    if (kind !== 'call' && scoreTag(wreck)) return;
    this.positionAward(shot, radius, reduced, age);
  }

  private positionAward(
    shot: ArcadeShot,
    radius: number,
    reduced: boolean,
    age: number,
  ) {
    const award = this.award;
    award.rotation = reduced ? 0 : -0.08;
    const scale = Math.min(
      1.26,
      shot.w / 563 + 0.06,
      (shot.bottom - shot.top) / 361 + 0.2,
    );
    const pop = reduced
      ? 1
      : 1 + 0.27 * Math.sin(Math.min(1, age * 5) * Math.PI);
    const side = this.timing.visible ? (shot.x > shot.w * 0.5 ? -1 : 1) : 0;
    const x = shot.x + side * Math.min(shot.w * 0.32, 250);
    if (this.timing.visible && (shot.w < 725 || shot.bottom - shot.top < 240))
      return;
    sticker(award, shot, x, shot.y, radius + 11, scale * pop);
    this.avoidRing(award, shot, radius);
  }

  private turbo(
    shot: ArcadeShot,
    wreck: CrashFrame,
    bank: Bank,
    radius: number,
    reduced: boolean,
    density: number,
  ) {
    const beat = wreck.show && nextRebound(wreck.show, wreck.time);
    if (beat && !bank.untimed)
      this.drawRing(shot, wreck.time, beat, radius, reduced);
    const press = bank.last;
    const since = press ? wreck.time - press.at : Infinity;
    if (!reduced && press?.points && since < 0.55) {
      // When the jaw drives, start the stars around its silhouette.
      // StarPop reserves at least half of the flight for the outward burst.
      const face = wreck.headId === wreck.focusId && shot.face;
      const start = face
        ? Math.max(face.right - face.left, face.bottom - face.top)
        : 0;
      this.pop.draw(
        shot,
        since,
        0.55,
        press.grade === 'perfect',
        density,
        start,
      );
    }
    const boost = this.burn(shot, bank, wreck, radius, reduced);
    if (!shot.live) this.verdict(shot, radius, boost, press, since);
  }

  private burn(
    shot: ArcadeShot,
    bank: Bank,
    wreck: CrashFrame,
    radius: number,
    reduced: boolean,
  ) {
    const boost = lastBoost(bank);
    const age = boost ? wreck.time - boost.at : Infinity;
    if (!boost || age < 0 || age >= boostSpan(boost.points)) return;
    // The rolling rig reacts to the jet itself. A pulse at the solver
    // centre cuts across its eyes as the head swings away.
    if (!reduced && !wreck.tumble) {
      this.pulse.visible = true;
      this.pulse.position.set(shot.x, shot.y);
      this.pulse.scale.set((radius + age * 80) / 60);
      this.pulse.alpha = Math.max(0, 1 - age * 2);
      this.pulse.tint = INK.lemon;
    }
    return boost;
  }

  private verdict(
    shot: ArcadeShot,
    radius: number,
    boost: ReturnType<typeof lastBoost>,
    press: Bank['last'],
    since: number,
  ) {
    if (boost && boost.at >= (press?.at ?? -Infinity))
      return this.cue(shot, radius, 'BOOST! +' + boost.points, INK.lemon);
    if (!press || since > 0.54) return;
    const label = press.points
      ? (press.grade === 'perfect' ? 'GOLD ' : 'BOING ') + '+' + press.points
      : press.grade.toUpperCase() + '!';
    this.cue(shot, radius, label, press.points ? INK.cream : INK.rose);
  }

  /** The same choreography runs in live play and at random-access replay times. */
  draw(
    shot: ArcadeShot,
    wreck: CrashFrame | null,
    reduced: boolean,
    density: number,
    tableEdge = 0,
  ) {
    this.tableEdge = tableEdge;
    const show = wreck?.show;
    this.view.visible = !!show;
    if (!wreck || !show) return;
    this.award.visible =
      this.timing.visible =
      this.pulse.visible =
      this.ring.visible =
      this.pop.view.visible =
        false;
    const radius = reboundRadius(shot.w, shot.zoom, shot.loupe);
    this.bow.draw(shot, wreck, reduced);
    if (show.stomp) return;
    if (show.bank) this.turbo(shot, wreck, show.bank, radius, reduced, density);
    else {
      this.beat(shot, wreck, show, radius, reduced);
      this.praise(shot, wreck, show, radius, reduced, density);
    }
    if (this.timing.visible && !shot.live) aboveVan(this.timing, shot, wreck);
    this.tabAbove = false;
    this.tabLeft = this.tabRight = 0;
  }
  /** Clear canvas text resources invalidated by context loss. */
  restoreGraphics() {
    this.timing.unload();
    this.award.unload();
  }
}
