import {
  Container,
  Graphics,
  Sprite,
  type Texture,
  type Renderer,
} from 'pixi.js';
import { deliveryRings } from '../data/course-tuning';
import type { GameEvent, GameState } from '../simulation';
import type { CrashFrame } from '../catalogue/wreck';
import { inkTitle } from '../crew/ink';
import { drawBoostWord, type ImpactShot } from './impact-caption';
import { eventSceneTime } from './motion/impact-motion';
import { propulsionPuff, PUFF_LIFE } from './motion/perk-motion';
import { Tack } from './gear/tack';
import { RocketExhaust } from './rocket-exhaust';

import {
  drawGust,
  drawReactionRing,
  gold,
  ink,
  MAGNETIC_PARTS,
  posePuff,
} from './perk-accents';

/** Equipment feedback has no ticker, timers or physics. All motion is sampled
 * from the same recorded simulation clock as the articulated pony. */
export class PerkEffects {
  readonly behind = new Container({ label: 'perk-trails' });
  readonly attached = new Container({ label: 'perk-equipment' });
  readonly front = new Container({ label: 'perk-feedback' });
  private wind = new Graphics({ label: 'tailwind-gusts' });
  private trails = new Graphics({ label: 'flight-perk-trails' });
  private wear = new Tack({ label: 'passive-equipment' });
  private exhaust = new RocketExhaust();
  private weather = new Container({ label: 'pocket-weather' });
  private puffs: Sprite[] = [];
  private bursts: GameEvent[] = [];
  private seen = new Set<string>();
  private reactions: GameEvent[] = [];
  private label = inkTitle('', 36);

  constructor(cloud: Texture) {
    this.behind.addChild(this.wind, this.trails, this.exhaust.view);
    // Fixed pool: repeated taps, replays and long flights cannot grow the scene.
    for (let i = 0; i < 32; i++) {
      const puff = new Sprite({
        texture: cloud,
        anchor: 0.5,
        label: 'propulsion-puff',
        visible: false,
      });
      this.behind.addChild(puff);
      this.puffs.push(puff);
    }
    const face = new Graphics();
    face
      .moveTo(-38, 10)
      .bezierCurveTo(-55, -6, -35, -26, -20, -20)
      .bezierCurveTo(-20, -45, 13, -45, 20, -22)
      .bezierCurveTo(49, -31, 60, 0, 43, 12)
      .bezierCurveTo(23, 25, -16, 23, -38, 10)
      .closePath()
      .fill(0xf5fff0)
      .stroke({ color: ink, width: 3.5 });
    // An overworked little cloud: puffed cheeks, narrowed eyes, pursed lips.
    face
      .ellipse(23, -1, 10, 9)
      .fill(0xc8e7d8)
      .moveTo(0, -14)
      .lineTo(10, -11)
      .moveTo(22, -14)
      .lineTo(30, -11)
      .stroke({ color: ink, width: 3 })
      .ellipse(34, 1, 4, 6)
      .fill(ink)
      .moveTo(-18, -27)
      .quadraticCurveTo(-10, -38, 0, -28)
      .stroke({ color: 0xffffff, width: 4 });
    this.weather.addChild(face);
    this.behind.addChild(this.weather);
    this.attached.addChild(this.wear);
    this.label.tint = 0xf3ffc9;
    this.label.rotation = -0.095;
    this.front.addChild(this.label);
    this.label.visible = false;
  }

  event(event: GameEvent) {
    if (!event.propulsion && !['ring', 'flip'].includes(event.kind)) return;
    const id =
      event.id ??
      `${event.kind}:${event.sceneTime ?? event.time}:${event.x}:${event.y}`;
    if (this.seen.has(id)) return;
    this.seen.add(id);
    if (this.seen.size > 64) this.seen.delete(this.seen.values().next().value!);
    if (event.propulsion) this.bursts = [...this.bursts.slice(-3), event];
    else this.reactions = [...this.reactions.slice(-3), event];
  }

  update(
    s: GameState,
    time: number,
    pony: Container,
    zoom: number,
    reduced: boolean,
    density: number,
    jetpack: Sprite,
    shot?: ImpactShot,
  ) {
    const has = (id: string) => s.equipment.includes(id);
    const air = s.phase === 'flight';
    // Keep an effect readable when the camera widens; never grow it over the HUD.
    const readable = Math.min(1.55, Math.max(1, 0.72 / zoom));
    const x = pony.x,
      y = pony.y;
    this.drawWear(s, reduced ? 0 : time, pony);
    this.wind.clear();
    this.trails.clear();
    this.weather.visible = air && s.y < -170 && has('tailwind');
    if (this.weather.visible)
      this.drawWeather(has('beans'), x, y, time, readable, reduced, density);
    this.exhaust.update(
      pony,
      jetpack,
      time,
      air && has('rocket'),
      reduced,
      density,
    );
    this.flightAccents(s, time, x, y, readable, reduced);
    const boost = this.drawPuffs(time, readable, reduced, density);
    this.label.visible =
      !!shot &&
      air &&
      !reduced &&
      !!boost &&
      drawBoostWord(this.label, boost, time, shot, s);
    if (s.phase === 'landing' && s.wreck && has('magnet'))
      this.drawMagnetField(s.wreck, time, reduced);
  }

  /** Places the overworked storm cloud beside the pony and blows the gust
   * streaks past it. `storm` is the beans upgrade, which inflates the cloud
   * and tints its wind; `density` scales the streak count between 3 and 6. */
  private drawWeather(
    storm: boolean,
    x: number,
    y: number,
    time: number,
    readable: number,
    reduced: boolean,
    density: number,
  ) {
    this.weather.position.set(
      x - 137 * readable,
      y - 12 + (reduced ? 0 : Math.sin(time * 5) * 9),
    );
    this.weather.scale.set(readable * (storm ? 1.03 : 0.82));
    this.weather.rotation = reduced ? 0 : Math.sin(time * 3) * 0.055;
    const count = reduced ? 2 : Math.max(3, Math.ceil(6 * density));
    for (let i = 0; i < count; i++)
      drawGust(this.wind, i, count, x, y, time, readable, reduced, storm);
  }

  /** A visible magnetic field connects the wreck to the metal it is pulling.
   * Only the first three heavy parts within 630 world units are tethered, and
   * nothing is drawn unless the magnet is equipped during a landing. */
  private drawMagnetField(w: CrashFrame, time: number, reduced: boolean) {
    let left = reduced ? 1 : 3;
    const alpha = reduced ? 0.45 : 0.45 + Math.sin(time * 12) * 0.2;
    for (const b of w.bodies) {
      if (!MAGNETIC_PARTS.includes(b.part)) continue;
      if (!(Math.hypot(b.x - w.focusX, b.y - w.focusY) < 630)) continue;
      this.trails
        .moveTo(w.focusX, w.focusY)
        .quadraticCurveTo(
          (w.focusX + b.x) / 2,
          Math.min(w.focusY, b.y) - 70,
          b.x,
          b.y,
        )
        .stroke({ color: 0xa4ffdc, width: 2.5, alpha });
      if (--left === 0) break;
    }
  }

  private drawPuffs(
    time: number,
    readable: number,
    reduced: boolean,
    density: number,
  ) {
    if (!this.bursts.length && !this.puffs[0]?.parent) return;
    let cursor = 0;
    let kept = 0;
    let boost: GameEvent | undefined;
    for (const event of this.bursts) {
      const age = time - eventSceneTime(event);
      if (age >= PUFF_LIFE + 0.4) continue;
      this.bursts[kept++] = event;
      cursor = this.placePuffs(event, time, readable, reduced, density, cursor);
      if (age >= 0.08) boost = event;
    }
    this.bursts.length = kept;
    this.mountPuffs(cursor > 0);
    let puff = this.puffs[cursor];
    while (puff?.visible) {
      puff.visible = false;
      puff = this.puffs[++cursor];
    }
    return boost;
  }

  // Keep one fixed pool through a burst, even when Reduced toggles. Move it
  // off the camera tree as a unit when the last cloud has evaporated.
  private mountPuffs(active: boolean) {
    if (active === !!this.puffs[0]?.parent) return;
    if (active) this.behind.addChild(...this.puffs, this.weather);
    else for (const puff of this.puffs) puff.removeFromParent();
  }

  /** Poses this burst's puffs starting at pool index `cursor` and returns the
   * next free index. Puffs past the end of the fixed pool are skipped rather
   * than allocated, so the burst simply thins out under load. */
  private placePuffs(
    event: GameEvent,
    time: number,
    readable: number,
    reduced: boolean,
    density: number,
    cursor: number,
  ) {
    const count = reduced
      ? 1
      : Math.ceil((event.propulsion!.power > 1 ? 8 : 6) * density);
    for (let i = 0; i < count; i++) {
      const at = propulsionPuff(event, i, time);
      const puff = this.puffs[cursor];
      if (!at || !puff) continue;
      posePuff(puff, at, readable, reduced);
      cursor++;
    }
    return cursor;
  }

  private flightAccents(
    s: GameState,
    time: number,
    x: number,
    y: number,
    scale: number,
    reduced: boolean,
  ) {
    if (s.phase !== 'flight') return;
    if (s.equipment.includes('feather'))
      this.featherTrail(x, y, time, scale, reduced);
    if (s.equipment.includes('acrobat') && s.flipActive)
      this.acrobatArc(s, x, y, scale, reduced);
    if (s.equipment.includes('honey')) this.honeyThreads(s, x, y);
    this.reactionStars(s, time, x, y, reduced);
  }

  /** Four feathers shed behind the pony on a repeating 1/0.48 s drift. */
  private featherTrail(
    x: number,
    y: number,
    time: number,
    scale: number,
    reduced: boolean,
  ) {
    const g = this.trails;
    for (let i = 0; i < (reduced ? 1 : 4); i++) {
      const p = reduced ? 0.5 : (time * 0.48 + i / 4) % 1;
      const xx = x - (50 + p * 140) * scale;
      const yy = y + (Math.sin(p * 6 + i) * 36 + p * 45) * scale;
      g.moveTo(xx - 13, yy + 9)
        .quadraticCurveTo(xx - 22, yy - 17, xx + 15, yy - 18)
        .quadraticCurveTo(xx + 19, yy + 2, xx - 13, yy + 9)
        .fill({ color: 0xfffbea, alpha: 1 - p * 0.6 })
        .stroke({ color: ink, width: 1.5, alpha: 0.7 })
        .moveTo(xx - 18, yy + 14)
        .lineTo(xx + 10, yy - 14)
        .stroke({ color: 0xb39c68, width: 1.5 });
    }
  }

  /** Three trailing arcs and a lead star that follow the flip's own progress,
   * so the streak always ends where the pony currently points. */
  private acrobatArc(
    s: GameState,
    x: number,
    y: number,
    scale: number,
    reduced: boolean,
  ) {
    const g = this.trails;
    const turn = s.flipProgress * Math.PI * 2;
    for (let i = 0; i < (reduced ? 1 : 3); i++) {
      const r = (81 + i * 7) * scale;
      g.arc(x, y, r, turn - Math.PI * 0.95, turn).stroke({
        color: [0xffba7c, 0xffe980, 0xa9f2d7][i],
        width: 5 - i,
        alpha: 0.85,
      });
    }
    g.star(
      x + Math.cos(turn) * 84 * scale,
      y + Math.sin(turn) * 84 * scale,
      4,
      12,
      4,
    ).fill(gold);
  }

  /** Sticky threads reaching toward every uncollected ring within 220 world
   * units, which is how the honey upgrade advertises its pull. */
  private honeyThreads(s: GameState, x: number, y: number) {
    const g = this.trails;
    const rings = deliveryRings(s);
    for (let i = 0; i < rings.length; ++i) {
      const ring = rings[i];
      if (!ring || s.rings.includes(i)) continue;
      if (Math.hypot(s.x - ring.x, s.y - ring.y) > 220) continue;
      g.moveTo(x + 20, y + 10)
        .quadraticCurveTo((x + ring.x) / 2, y - 70, ring.x, ring.y)
        .stroke({ color: gold, width: 4, alpha: 0.75 });
    }
  }

  /** Star bursts for the recorded ring and flip reactions of the last 0.8 s.
   * A reaction only pays out while its matching upgrade is equipped, and
   * reduced motion suppresses the burst without dropping the recording. */
  private reactionStars(
    s: GameState,
    time: number,
    x: number,
    y: number,
    reduced: boolean,
  ) {
    this.reactions = this.reactions.filter(
      (e) => time - (e.sceneTime ?? e.time ?? 0) < 0.8,
    );
    for (const e of this.reactions) {
      const age = time - (e.sceneTime ?? e.time ?? 0);
      if (
        age < 0 ||
        reduced ||
        !(e.kind === 'ring'
          ? s.equipment.includes('honey')
          : s.equipment.includes('acrobat'))
      )
        continue;
      drawReactionRing(this.trails, x, y, age);
    }
  }

  private drawWear(s: GameState, time: number, pony: Container) {
    this.attached.visible =
      pony.visible && s.phase !== 'title' && s.phase !== 'results';
    if (!this.attached.visible) return;
    this.attached.position.copyFrom(pony.position);
    this.attached.rotation = pony.rotation;
    this.attached.scale.copyFrom(pony.scale);
    this.wear.draw(s, time, pony);
  }

  reset() {
    this.bursts = [];
    this.reactions = [];
    this.seen.clear();
    for (const p of this.puffs) p.visible = false;
    this.label.visible = this.weather.visible = false;
    this.wind.clear();
    this.trails.clear();
    this.exhaust.reset();
    this.wear.clear();
  }

  restoreGraphics(renderer: Renderer) {
    this.exhaust.restoreGraphics(renderer);
  }

  prepare(renderer: Renderer, equipment?: readonly string[]) {
    if (!equipment || equipment.includes('rocket'))
      this.exhaust.prepare(renderer);
  }

  dispose() {
    for (const puff of this.puffs) puff.destroy();
    this.exhaust.dispose();
  }
}
