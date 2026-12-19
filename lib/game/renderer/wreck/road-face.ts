import { RenderLayer, type Container, type Sprite } from 'pixi.js';
import type { Encore } from '../../crew/encore';
import { lastBoost, THRUST_RISE } from '../../catalogue/encores/banking';
import type { CrashFrame } from '../../catalogue/wreck';
import { smoothStep } from '../../weather/clock';
import { jawSize } from '../../art/optics';
import type { WorldView } from '../../art/visibility';

type PortraitArt = Pick<Sprite, 'texture' | 'scale' | 'rotation'>;

interface Portrait extends WorldView {
  hudInset: number;
  captionInset: number;
  reduced: boolean;
}

interface Cast {
  bodySprites: ReadonlyMap<number, Container>;
  crashHeadwear: { view: Container };
  jet?: { view: Container };
  riot?: { apron: Container };
}

function pulse(age: number, peak: number, end: number) {
  return smoothStep(0, peak, age) * (1 - smoothStep(peak, end, age));
}

// Follow the actual swing through the smaller squeeze on repeat taps.
// Close against the glove, then let the lower jaw flop past its rest.
function jawSwing(w: CrashFrame, jab: number, gasp: number) {
  const lift = pulse(jab, 0.1, 0.2) - 0.34 * pulse(jab - 0.2, 0.066, 0.166);
  const blow = pulse(gasp, 0.15, 0.35) - 0.23 * pulse(gasp - 0.35, 0.056, 0.15);
  const bounce = pulse(
    w.time - (w.show?.lastTap?.at ?? -1) - 0.094,
    0.18,
    0.46,
  );
  const boost = w.show?.bank && lastBoost(w.show.bank);
  const jet = pulse(w.time - (boost?.at ?? -1) - 0.1, THRUST_RISE, 0.58);
  return Math.min(1, Math.max(-1, blow - lift + 0.55 * bounce + 0.58 * jet));
}

/** Resolve the passing air into the rolling head's axes, using the
 * recorded velocity of the chase. Body pressure takes precedence. */
export function tossManeAndChin(
  offsets: Float32Array,
  w: CrashFrame,
  angle: number,
  squeeze: number,
) {
  const a = w.show?.antics;
  if (!a || w.settled || w.show?.stomp?.strike) {
    offsets.fill(0);
    return;
  }
  const jaw = jawSwing(w, w.time - a.gloveAt, w.time - a.devilAt);
  const vx = w.velocityX ?? 0,
    vy = w.velocityY ?? 0;
  if (!jaw && !vx && !vy) {
    offsets.fill(0);
    return;
  }
  const c = Math.cos(angle),
    s = Math.sin(angle);
  const speed2 = vx * vx + vy * vy;
  const span = Math.sqrt(speed2 + 880 * 880);
  const x = -(vx * c + vy * s) / span,
    y = (vx * s - vy * c) / span;
  // A violent reversal changes the drag immediately. The loose lock
  // keeps lifting through it, on the same clock even when rewinding.
  const gust = speed2 / (speed2 + 610 * 610);
  const wave = gust * Math.sin(16 * w.time);
  const room = 1 - Math.abs(squeeze);
  offsets[0] = room * (0.032 * x - 0.012 * jaw);
  offsets[1] = room * (0.024 * y + 0.055 * wave - 0.024 * jaw);
  offsets[2] = room * (0.025 * x + 0.02 * jaw);
  offsets[3] = room * (0.016 * y + 0.077 * jaw);
}

// The free hand can interrupt the cheeks at any point, but the second
// half of a paid jet still pulls the mane forward. Use the same clock as
// the motor so the recoil is visible before reaching top speed.
function react(head: PortraitArt, w: CrashFrame) {
  const a = w.show?.antics;
  if (!a) return;
  const jab = pulse(w.time - a.punchAt, 0.092, 0.31);
  const puff = pulse(w.time - a.gasAt, 0.115, 0.38);
  const boost = w.show?.bank && lastBoost(w.show.bank);
  const age = w.time - (boost?.at ?? -2);
  const inhale = pulse(age, THRUST_RISE * 0.33, THRUST_RISE * 0.71);
  const fire = pulse(age - 0.14, THRUST_RISE - 0.14, 0.5);
  const bounce = pulse(w.time - (w.show?.lastTap?.at ?? -2), 0.098, 0.34);
  const squash = 0.23 * inhale + 0.13 * bounce - 0.086 * fire;
  // Both hands can fire during the same jet. Keep a single flinch
  // instead of multiplying three stretches through another collision.
  head.scale.x *=
    1 - Math.min(0.22, squash - 0.11 * puff + 0.09 * jab - 0.064 * fire);
  head.scale.y *= 1 + Math.min(0.22, squash + 0.16 * puff + 0.11 * jab);
  head.rotation += 0.28 * jab - 0.14 * puff - 0.18 * fire;
}

/** A severed jaw is a tiny target after the camera pulls out. Give
 * the actual sprite a readable width, never a second face. The hat is
 * fitted afterwards. One new pose starts from the original atlas size. */
export function dressJaw(r: Portrait, w: CrashFrame, head: PortraitArt) {
  if (!w.show?.antics) return;
  const available = r.h - r.hudInset - r.captionInset;
  const minimum = jawSize(r.w, available);
  const gain = Math.max(
    1,
    minimum /
      (Math.max(
        1,
        head.texture.width * head.scale.x,
        head.texture.height * head.scale.y,
      ) *
        r.zoom),
  );
  head.scale.set(head.scale.x * gain, head.scale.y * gain);
  if (!r.reduced) react(head, w);
}

function piece(r: Cast, id?: number) {
  return id === undefined ? undefined : r.bodySprites.get(id);
}

/** The physical head and its costume pierce the torn wallpaper. The
 * hands, body and jet follow through the hole. They remain children of
 * the original stage for transforms, hit positions and scene teardown. */
export class Breakout extends RenderLayer {
  private face?: Container;
  private driver?: Container;
  private open = false;

  constructor() {
    super({ sortableChildren: true });
  }

  // Changing a render layer forces a new Pixi instruction set. Rebind
  // only on a real handoff, the edge of a tear or a scene transition.
  follow(
    r: Cast,
    w: CrashFrame | null,
    hole: boolean,
    encore: Pick<Encore, 'bow' | 'pop'>,
  ) {
    const live = w?.show?.antics && !w.show.stomp?.strike ? w : null;
    const head = piece(r, live?.headId);
    const open = !!live && hole;
    const body = open ? piece(r, live?.focusId) : undefined;
    if (this.face === head && this.open === open && this.driver === body)
      return;
    this.face = head;
    this.driver = body;
    this.open = open;
    this.detach(...this.renderLayerChildren);
    if (open) this.charge(r, body);
    // The spring and bounce stars clear the pile without covering the eyes.
    else if (head) this.attach(encore.bow.view, encore.pop.view);
    if (head) this.attach(head, r.crashHeadwear.view);
  }

  private charge(r: Cast, body?: Container) {
    if (r.jet) this.attach(r.jet.view);
    if (r.riot) this.attach(r.riot.apron);
    if (body) this.attach(body);
  }
}
