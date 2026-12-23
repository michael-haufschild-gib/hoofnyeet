import { warmLabels } from './shaders/texture-print';
import {
  type Container,
  Mesh,
  type MeshGeometry,
  type Renderer,
  type Text,
} from 'pixi.js';
import { nextRebound, stompReady } from '../catalogue/crash-show';
import type { ArcadeShot } from '../crew/sightlines';
import { inkTitle, INK } from '../crew/ink';
import type { GameEvent, GameState } from '../simulation';
import { comicBurst } from './comic-burst';
import { fitImpact } from './shaders/scene-mesh';
import { carriesPunchline } from './gallop/grade';
import { BURST_LABELS } from './impact-debris';
import { shrink, solid } from './motion/exit';
import { eventSceneTime } from './motion/impact-motion';
import { propulsionPuff } from './motion/perk-motion';

const launchLife = 0.7;

/** Pixel bounds of the live shot or export, including the already posed locator. */
export interface ImpactShot {
  cast?: { lastShot?: ArcadeShot };
  world: Container;
  w: number;
  h: number;
  hudInset: number;
  captionInset: number;
  framing: { safeTop: number; subjectZoom?: number } | null;
  pony: { x: number; y: number };
  playerMarker: {
    x: number;
    y: number;
    visible: boolean;
    scale: { x: number };
  };
}

// A cue to act or a score receipt beats any scenery noise. Receipts use
// wreck seconds, which can be many seconds behind the impact's scene clock.
function occupied({ wreck }: GameState, age: number) {
  const show = wreck?.show;
  if (!wreck || !show) return false;
  // Suppress the whole syllable when it began under a score. Checking only
  // the current frame would reveal its last few letters as the receipt leaves.
  const contact = wreck.time - age;
  const callAge = contact - (show.lastCall?.at ?? -Infinity);
  const tapAge = contact - (show.lastTap?.at ?? -Infinity);
  if (callAge < 0.86 || tapAge < 0.62) return true;
  if (show.stomp || stompReady(wreck)) return true;
  return !wreck.kicks && nextRebound(show, wreck.time)?.open;
}

// Keep a strip beside the actor, or rise above both the actor and the tab
// on a narrow shot. Never chase a camera cut all the way across the screen.
function clearance(shot: ImpactShot, s: GameState, x: number) {
  const { world } = shot;
  const tab = shot.playerMarker;
  const zoom = world.scale.x;
  const cx = world.x + (s.wreck?.focusX ?? shot.pony.x) * zoom;
  const cy = world.y + (s.wreck?.focusY ?? shot.pony.y) * zoom;
  // The close-up rig can move independently of the track after launch.
  const unit = s.wreck ? zoom : (shot.framing?.subjectZoom ?? zoom);
  const radius = Math.max(40, 106 * unit);
  const side = x <= cx ? -1 : 1;
  const left = Math.min(
    cx - radius,
    tab.visible ? tab.x - 60 * tab.scale.x : Infinity,
  );
  const right = Math.max(
    cx + radius,
    tab.visible ? tab.x + 60 * tab.scale.x : -Infinity,
  );
  const roof = Math.min(
    cy - radius,
    tab.visible ? tab.y - 29 * tab.scale.x : Infinity,
  );
  // The first close-up can close the entire left lane within three frames.
  // In portrait start above it so the word never has to switch sides.
  return { side: shot.h > shot.w ? 0 : side, left, right, roof };
}

/** Reserve the rotated type, its skew and enough space for the pressure wave.
 * Read Pixi's cached local bounds so zoom never changes the canvas font. */
function lettering(label: Text, shot: ImpactShot, big: boolean, p: number) {
  const { width, height } = label.bounds;
  const tilt = Math.abs(label.rotation);
  const reach = width + height * (tilt + Math.abs(label.skew.x));
  const size = Math.max(0.61, Math.min(1.09, shot.w / 636, shot.h / 468));
  const unit = Math.min(big ? size : 0.8 * size, (shot.w * 0.5) / reach);
  const pop = 0.8 + Math.sin((Math.min(1, p * 4) * Math.PI) / 2) * 0.2;
  label.scale.set((unit * pop) / shot.world.scale.x);
  return {
    padX: 12 + (reach * unit) / 2,
    padY: 12 + ((height + width * tilt) * unit) / 2,
  };
}

// Keep the prompt on the same side of the horse. A comic word can rise
// over it or fall below, but must still clear the face and the HUD.
function clearCommand(
  shot: ImpactShot,
  x: number,
  y: number,
  top: number,
  padX: number,
  padY: number,
) {
  const word = shot.cast?.lastShot?.wager;
  if (!word || x + padX <= word.left || x - padX >= word.right) return y;
  const above = word.top - padY;
  const below = word.bottom + padY;
  if (y <= above || y >= below) return y;
  return above >= top ? above : below;
}

/** Place one impact or propulsion word at a projected contact, preserving
 * its own scene-clock progress through pauses, seeks and camera cuts. */
function placeImpactWord(
  label: Text,
  shot: ImpactShot,
  s: GameState,
  at: { x: number; y: number },
  p: number,
  big = false,
) {
  const { world } = shot;
  const zoom = world.scale.x;
  const origin = world.x + at.x * zoom;
  const row = world.y + at.y * zoom;
  const edge = 1 + Math.min(origin, shot.w - origin, row, shot.h - row) / 36;
  if (edge <= 0) return false;
  const { padX, padY } = lettering(label, shot, big, p);
  const { side, left, right, roof } = clearance(shot, s, origin);
  const top = (shot.framing?.safeTop ?? shot.hudInset) + padY;
  let bottom = shot.h - shot.captionInset - padY;
  let x = Math.max(padX, Math.min(shot.w - padX, origin));
  let y = Math.max(
    top,
    Math.min(bottom, row - (big ? 108 : 72) * zoom - p * 12),
  );
  if (side < 0 && left >= 2 * padX) x = Math.min(x, left - padX);
  else if (side > 0 && right <= shot.w - 2 * padX)
    x = Math.max(x, right + padX);
  else {
    bottom = Math.min(bottom, roof - padY);
    y = Math.min(y, bottom);
  }
  y = clearCommand(shot, x, y, top, padX, padY);
  if (y < top || y > bottom || 2 * padX > shot.w) return false;
  label.position.set((x - world.x) / zoom, (y - world.y) / zoom);
  const stay = Math.min(1, (1 - p) * 4) * Math.min(1, edge);
  label.scale.set(label.scale.x * shrink(stay));
  label.alpha = solid(stay);
  return true;
}

/** Let the launch, a honk or a recruitment score finish its line. The puff
 * keeps moving with the original nozzle even when it has no lettering. */
export function drawBoostWord(
  label: Text,
  event: GameEvent,
  time: number,
  shot: ImpactShot,
  s: GameState,
) {
  const age = time - eventSceneTime(event);
  const contact = s.phaseTime - age;
  if (!event.propulsion || age >= 0.85 || contact < launchLife) return false;
  const crew = s.crew;
  if (crew && contact - crew.honkAt < 0.45) return false;
  if (crew?.last?.points && contact - crew.last.at < 0.82) return false;
  const at = propulsionPuff(event, 0, time);
  if (!at) return false;
  label.text = event.propulsion.power > 1 ? 'BRRRAAAP!' : 'PFFT!';
  return placeImpactWord(label, shot, s, at, (age - 0.08) / 0.77);
}

/** A single reusable ray mesh behind the action and one counter-scaled
 * word in front. An explosion may cut a word short at a recorded tick. */
export class ImpactBurst {
  readonly shader = comicBurst();
  readonly rays;
  private readonly contact = { x: 0, y: 0 };
  readonly label = inkTitle('', 36);
  born = -Infinity;
  until = -Infinity;
  age = 0;
  private life = launchLife;
  private big = false;
  private scored = false;
  private launch = false;
  private wet = false;

  constructor(geometry: MeshGeometry) {
    this.rays = new Mesh({
      geometry,
      shader: this.shader,
      label: 'impact-rays',
    });
    this.label.tint = INK.cream;
    this.reset();
  }

  /** The bounce caption is known before takeoff. Print the actual label on a
   * tiny target while the course loads. Only the temporary parent becomes a
   * render group, so the restored label still batches with the other sprites. */
  prepareLaunch(renderer: Renderer) {
    const { label } = this;
    if (!label.parent || label.text || !BURST_LABELS.bounce) return;
    try {
      label.text = BURST_LABELS.bounce;
      warmLabels(renderer, [label]);
    } catch (error) {
      label.text = '';
      throw error;
    }
  }

  cut(time: number) {
    this.until = Math.min(this.until, time);
    this.rays.visible = this.label.visible = false;
  }

  reset() {
    this.born = -Infinity;
    this.cut(-Infinity);
    this.age = 0;
  }

  /** `wet` when liquid may fly. The bed then splashes instead of shining. */
  start(
    e: GameEvent,
    sound: string,
    tilt: number,
    big: boolean,
    born: number,
    wet = false,
  ) {
    this.born = born;
    this.wet = wet;
    this.age = 0;
    this.life = big ? launchLife : 0.55;
    this.until = born + this.life;
    this.big = big;
    this.scored = sound === 'bounce' && e.kind === 'crunch';
    this.launch = e.kind === 'bounce';
    this.contact.x = e.x;
    this.contact.y = e.y - 20;
    this.rays.visible = true;
    this.label.visible = !this.scored;
    this.label.text = BURST_LABELS[sound] ?? 'CRUNCH!';
    this.label.rotation = tilt;
  }

  draw(time: number, s: GameState, reduced: boolean, shot?: ImpactShot) {
    this.age = time - this.born;
    this.rays.visible = !reduced && this.age >= 0 && time < this.until;
    if (!this.rays.visible) {
      this.label.visible = false;
      return;
    }
    const p = this.age / this.life;
    this.shader.resources.burst.uniforms.uProgress = p;
    const span = this.big && !this.scored ? 370 : 240;
    const room = shot
      ? Math.min(shot.w * 0.78, shot.h - shot.captionInset - shot.hudInset)
      : Infinity;
    const size = Math.min(span, Math.max(1, room) / (shot?.world.scale.x ?? 1));
    fitImpact(this.rays, this.contact.x, this.contact.y, size, shot);
    // The liquid from the bed takes the place of the burst.
    const splashed = this.launch && this.wet && (s.contentVersion ?? 0) >= 11;
    if (splashed) this.rays.renderable = false;
    this.label.visible = !!shot && this.caption(shot, s, p);
  }

  private caption(shot: ImpactShot, s: GameState, p: number) {
    if (this.scored || occupied(s, this.age)) return false;
    if (this.launch && shot.cast && carriesPunchline(shot, s)) return false;
    return placeImpactWord(this.label, shot, s, this.contact, p, this.big);
  }
}
