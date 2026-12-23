import { Container, type Texture } from 'pixi.js';
import type { CameraFrame } from '../../art/framing';
import { PONY_BODY_Y } from '../../art/geometry';
import type { StormShot } from '../../weather/framing';
import type { WorldId } from '../../content';
import { isKitWorld } from '../../catalogue/kits';
import { PHYSICS, type GameState } from '../../game-state';
import { descentProgress } from '../../effects/motion/descent';
import { smoothStep } from '../../weather/clock';
import { ease } from '../../effects/motion/easing';
import { SkyBeat, type SkyAct, type SkyArt } from './rig';
import { runningCoop, sugarWhiskers } from './farm-sweets';
import { disappearingGoose, emergencyChair } from './geese';
import { tourActs } from './tour';
import { reverseAbduction, secondHalo } from './beyond';

const acts: Record<WorldId, (art: SkyArt) => SkyAct> = {
  farm: runningCoop,
  candy: sugarWhiskers,
  carnival: disappearingGoose,
  office: emergencyChair,
  moon: reverseAbduction,
  afterlife: secondHalo,
  ...tourActs,
};

type Framing = Pick<
  CameraFrame,
  'ground' | 'x' | 'zoom' | 'safeTop' | 'subjectZoom'
>;
type Front = Pick<StormShot, 'cloud' | 'opacity'>;

const takeoff = { u: 0.83, v: 0.625, drift: 0.1, width: 0.27, height: 0.26 };
const tall = { u: 0.765, v: 0.18, drift: 0.47, width: 0.28, height: 0.26 };
const wide = { u: 0.82, v: 0.665, drift: 0.085, width: 0.24, height: 0.31 };
const square = { u: 0.88, v: 0.755, drift: 0.018, width: 0.205, height: 0.29 };
const compact = { u: 0.88, v: 0.145, drift: 0.018, width: 0.205, height: 0.24 };
const ponyRadius = 110;
const highPoint = ponyRadius - PONY_BODY_Y - PHYSICS.jetstreamAltitude;

// The tall lane clears the jetstream, rider and the taller score captions.
// Otherwise the compact act stays outside the central 56% caption column.
function lane(w: number, h: number) {
  if (h * 0.69 >= highPoint * Math.min(1.15, w / 620) + 12) return tall;
  if (w > h * 1.7) return wide;
  return w > h * 1.2 ? square : compact;
}

// During a close-up the incoming guest occupies the upper right. On
// a short playfield the front row also reaches up into the usual lane.
function closeUp(rail: typeof compact) {
  if (rail === square) return 0.61;
  return rail === compact ? 0.655 : rail.v;
}

function blend(from: number, to: number, amount: number) {
  return from + amount * (to - from);
}

interface SkyStage {
  w: number;
  framing: Framing | null;
  world: Container;
  pony: Container;
  budget: { density: number };
  reduced: boolean;
  gentle: boolean;
  cast: { parade: { front: Container; bubble: Container; cue: Container } };
  ringSprites: readonly Container[];
  backgrounds: ReadonlyMap<WorldId, Texture>;
}

function onAir(s: GameState) {
  if (s.phase === 'flight') return !!s.crew;
  if ((s.contentVersion ?? 0) < 7) return false;
  return (
    s.phase === 'countdown' ||
    s.phase === 'runup' ||
    s.phase === 'approach' ||
    s.phase === 'compression'
  );
}

/**
 * One airborne sight gag above the painted backdrop and below the weather.
 * A course may finish preparing after another was selected. Keep the
 * small rigs by world so a late load can never replace the current one.
 */
export class WorldSideshow extends Container {
  private readonly beat = new SkyBeat();
  private readonly shows = new Map<WorldId, SkyAct>();
  private current?: SkyAct;
  private standby?: SkyAct;

  constructor() {
    super({ label: 'world-sideshow', visible: false, eventMode: 'none' });
  }

  /** Build after the atlas loads. The renderer owns every texture. */
  prepare(world: WorldId, art: SkyArt) {
    if (this.destroyed) return;
    let show = this.shows.get(world);
    if (!show) {
      show = acts[world](art);
      this.shows.set(world, show);
    }
    if (show.view.parent) return;
    // A late download may replace the standby, never the current picture.
    this.standby?.view.removeFromParent();
    this.standby = show;
    show.view.visible = false;
    this.addChild(show.view);
  }

  /** Resolve after the parade so the actual incoming bubble reserves space. */
  draw(r: SkyStage, s: GameState, time: number, storm?: Front) {
    const show = this.shows.get(s.world);
    const frame = r.framing;
    if (
      !show ||
      !frame ||
      !onAir(s) ||
      r.budget.density < 0.55 ||
      !r.backgrounds.has(s.world)
    ) {
      this.visible = false;
      return;
    }
    const size = this.place(r, frame, s);
    if (size < 44 || this.x + size * 0.5 < 0 || this.x - size * 0.5 > r.w) {
      this.visible = false;
      return;
    }
    const exit = smoothStep(0.13, 0.76, descentProgress(s));
    if (exit && !r.reduced) {
      this.x += (this.x - r.w / 2) * 0.22 * exit;
      this.y -= size * 0.43 * exit;
      this.scale.set(this.scale.x * (1 - 0.51 * exit));
    }
    const air = this.dodge(r.w, size, storm);
    const space = air * this.clearance(r, frame.zoom, size * 0.45) * (1 - exit);
    this.visible = space > 0.04;
    if (!this.visible) return;
    this.alpha = space * (r.reduced ? 0.72 : 0.94);
    this.perform(show, r, s, time);
  }

  private perform(show: SkyAct, r: SkyStage, s: GameState, time: number) {
    if (show !== this.current) {
      this.current?.view.removeFromParent();
      this.current = show;
      if (this.standby === show) this.standby = undefined;
      else this.addChild(show.view);
      show.view.visible = true;
    }
    this.beat.sample(s, time, r.reduced, r.budget.density, r.gentle);
    show.pose(this.beat);
    const hop = this.beat.horn;
    show.view.scale.set(1 + hop * 0.07, 1 - hop * 0.09);
    show.view.rotation = 0.032 * this.beat.sway - 0.08 * hop;
    show.view.y = 3 * this.beat.sway - 6 * hop;
  }

  // Only choose a lane from available headroom. The rider can bank and roll
  // without causing scenery to teleport from one edge of the shot to another.
  private place(r: SkyStage, frame: Framing, s: GameState) {
    const h = frame.ground - frame.safeTop;
    const q = r.reduced ? 0 : Math.sin(frame.x / 4200);
    const rail = lane(r.w, h);
    const seat =
      frame.subjectZoom && isKitWorld(s.world) ? closeUp(rail) : rail.v;
    // Countdown and jump prompts own the sky until launch.
    const onPhone = rail === tall || rail === compact;
    const rise = r.reduced ? 1 : ease(s.phaseTime / 0.75);
    const lift = onPhone ? 1 - (s.phase === 'flight' ? rise : 0) : 0;
    const size = Math.min(
      190,
      r.w * blend(rail.width, takeoff.width, lift),
      h * blend(rail.height, takeoff.height, lift),
    );
    const x = blend(
      rail.u - rail.drift * q,
      takeoff.u - takeoff.drift * q,
      lift,
    );
    this.position.set(
      r.w * x,
      frame.safeTop + h * blend(seat, takeoff.v, lift),
    );
    this.scale.set(size / 200);
    return size;
  }

  // A tight shot sends the airborne act scurrying to the right. If there isn't
  // even a wing's breadth left, tuck it behind the curtain until the sky clears.
  private dodge(w: number, size: number, storm?: Front) {
    if (!storm?.opacity) return 1;
    const { cloud, opacity } = storm;
    const overlap =
      cloud.height * 0.6 + size * 0.51 - Math.abs(cloud.y - this.y);
    const encounter = opacity * ease(1 + overlap / 55);
    const edge = cloud.x + cloud.width * 0.5 + size * 0.5 + 5;
    const boundary = w - 0.5 * size - 4;
    const safe = Math.min(boundary, edge);
    this.x += Math.max(0, safe - this.x) * encounter;
    return 1 - ease((edge - boundary) / 25) * encounter;
  }

  private room(x: number, y: number, radius: number) {
    const dx = x - this.x,
      dy = y - this.y;
    return ease((Math.sqrt(dx * dx + dy * dy) - radius + 8) / 32);
  }

  private clearance(r: SkyStage, zoom: number, radius: number) {
    const x = r.world.x + r.pony.x * zoom;
    const y = r.world.y + r.pony.y * zoom;
    const player = this.room(
      x,
      y,
      radius + ponyRadius * (r.framing?.subjectZoom ?? zoom),
    );
    let clear = Math.min(player, this.paradeRoom(r, radius, x, y));
    for (let i = 0; i < r.ringSprites.length; i++) {
      const ring = r.ringSprites[i];
      if (!ring?.visible) continue;
      clear = Math.min(
        clear,
        this.room(
          r.world.x + ring.x * zoom,
          r.world.y + ring.y * zoom,
          radius + 76 * zoom,
        ),
      );
    }
    return clear;
  }

  private paradeRoom(r: SkyStage, radius: number, x: number, y: number) {
    const { front, bubble, cue } = r.cast.parade;
    if (!front.visible) return 1;
    const riders = this.x < x ? this.room(this.x, y, radius + 58) : 1;
    return Math.min(
      riders,
      this.yieldTo(bubble, radius, 73),
      this.yieldTo(cue, radius, 60),
    );
  }

  private yieldTo(node: Container, radius: number, extent: number) {
    if (!node.visible) return 1;
    const room = this.room(node.x, node.y, radius + extent * node.scale.x);
    return 1 - node.alpha * (1 - room);
  }

  /** Drop pose closures as well as Pixi children when the renderer is released. */
  override destroy() {
    for (const { view } of this.shows.values())
      if (!view.parent) view.destroy({ children: true, context: true });
    this.shows.clear();
    this.standby = this.current = undefined;
    super.destroy({ children: true, context: true });
  }
}
